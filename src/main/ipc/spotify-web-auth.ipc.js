"use strict";

const { BrowserWindow, ipcMain, session } = require('electron');
const https = require('https');

const SPOTIFY_PARTITION = 'persist:ailu-spotify';
const SPOTIFY_LOGIN_URL = 'https://accounts.spotify.com/en/login?continue=https%3A%2F%2Fopen.spotify.com%2F';
const SPOTIFY_WEB_PLAYER_URL = 'https://open.spotify.com/';
const SPOTIFY_PATHFINDER_URL = 'https://api-partner.spotify.com/pathfinder/v1/query';
const CLEAN_CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const DEFAULT_PATHFINDER_HASHES = {
  profileAttributes: '08ffb4730af3746e04a8301396f20875dbbce10c75243803091a9274eacc8ac0',
  libraryV3: '390c78e5b951029bad359785e69b07b536a509c581cbcd0aded5e5067f187455',
  fetchLibraryTracks: '087278b20b743578a6262c2b0b4bcd20d879c503cc359a2285baf083ef944240',
  fetchPlaylist: '21ea11a6ac75a5f3e01fd365d29c18e0a4a8b7dc09f89bbb5d73910190c6acaf',
  fetchPlaylistContents: '130589ef0ac5ffc096b08ab11c031292812f91620665af1a339112ca3016c5c1'
};

function fetchSpotifyPathfinderProfile(token, clientToken = '', hash = DEFAULT_PATHFINDER_HASHES.profileAttributes) {
  return new Promise((resolve) => {
    if (!token) return resolve(null);
    const payload = JSON.stringify({
      variables: {},
      operationName: 'profileAttributes',
      extensions: {
        persistedQuery: {
          version: 1,
          sha256Hash: hash || DEFAULT_PATHFINDER_HASHES.profileAttributes
        }
      }
    });
    const headers = {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json;charset=UTF-8',
      'App-Platform': 'WebPlayer',
      'Origin': 'https://open.spotify.com',
      'Referer': 'https://open.spotify.com/',
      'User-Agent': CLEAN_CHROME_UA,
      'Content-Length': Buffer.byteLength(payload)
    };
    if (clientToken) headers['client-token'] = clientToken;

    const req = https.request(SPOTIFY_PATHFINDER_URL, {
      method: 'POST',
      headers,
      timeout: 8000
    }, (resp) => {
      let body = '';
      resp.on('data', (c) => { body += c; });
      resp.on('end', () => {
        if (resp.statusCode !== 200) return resolve(null);
        try {
          const parsed = JSON.parse(body);
          if (Array.isArray(parsed?.errors) && parsed.errors.some(e => /PersistedQueryNotFound/i.test(e?.message || ''))) {
            return resolve({ __hashStale: true });
          }
          const profile = parsed?.data?.me?.profile;
          if (!profile || (!profile.username && !profile.uri)) return resolve(null);
          const idFromUri = typeof profile.uri === 'string'
            ? profile.uri.replace(/^spotify:user:/i, '')
            : '';
          const sources = Array.isArray(profile.avatar?.sources) ? profile.avatar.sources : [];
          const avatar = sources.length > 0 ? String(sources[sources.length - 1]?.url || sources[0]?.url || '') : '';
          resolve({
            id: String(profile.username || idFromUri || 'spotify_user'),
            name: String(profile.name || profile.username || idFromUri || 'Spotify Account'),
            avatar
          });
        } catch (_) {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      try { req.destroy(); } catch (_) {}
      resolve(null);
    });
    req.write(payload);
    req.end();
  });
}

function registerSpotifyWebAuthIPC(deps) {
  const { getMainWindow, safeSend } = deps;

  let loginWindow = null;
  let activeLoginPromise = null;
  let activeRefreshPromise = null;
  let webHookInstalled = false;
  let lastCapturedClientToken = '';
  const livePathfinderHashes = { ...DEFAULT_PATHFINDER_HASHES };
  const tokenListeners = new Set();

  function getSpotifySession() {
    const sess = session.fromPartition(SPOTIFY_PARTITION);
    if (sess && !webHookInstalled) {
      webHookInstalled = true;
      try {
        sess.setUserAgent(CLEAN_CHROME_UA);
        sess.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
        sess.setPermissionCheckHandler(() => false);
      } catch (_) {}

      try {
        sess.webRequest.onBeforeSendHeaders(
          { urls: ['*://*.spotify.com/*'] },
          (details, callback) => {
            try {
              if (details.method !== 'OPTIONS') {
                const h = details.requestHeaders || {};
                const authHeader = h['Authorization'] || h['authorization'] || '';
                const ctHeader = h['client-token'] || h['Client-Token'] || '';
                if (ctHeader && typeof ctHeader === 'string') {
                  lastCapturedClientToken = ctHeader.trim();
                }
                if (typeof authHeader === 'string' && /^Bearer\s+\S{40,}$/i.test(authHeader.trim())) {
                  const capturedToken = authHeader.trim().replace(/^Bearer\s+/i, '').trim();
                  const capturedCt = ctHeader ? String(ctHeader).trim() : lastCapturedClientToken;
                  for (const fn of Array.from(tokenListeners)) {
                    try { fn({ token: capturedToken, clientToken: capturedCt }); } catch (_) {}
                  }
                }
              }
            } catch (_) {}
            callback({ requestHeaders: details.requestHeaders });
          }
        );
      } catch (_) {}
    }
    return sess;
  }

  async function hasSpDcCookie() {
    try {
      const sess = getSpotifySession();
      const cookies = await sess.cookies.get({ name: 'sp_dc' });
      const nowSec = Date.now() / 1000;
      return cookies.some((c) => (
        c &&
        c.value &&
        String(c.domain || '').includes('spotify.com') &&
        (!c.expirationDate || c.expirationDate > nowSec + 30)
      ));
    } catch (_) {
      return false;
    }
  }

  async function extractHashesFromWebContents(wc) {
    if (!wc || wc.isDestroyed()) return null;
    try {
      const found = await wc.executeJavaScript(`
        (async () => {
          const scripts = Array.from(document.querySelectorAll('script[src]'))
            .map(s => s.src)
            .filter(u => u.includes('spotifycdn.com'));
          const out = {};
          const ops = ['profileAttributes', 'libraryV3', 'fetchLibraryTracks', 'fetchPlaylist', 'fetchPlaylistContents'];
          for (const src of scripts.slice(0, 14)) {
            try {
              const txt = await fetch(src).then(r => r.text());
              for (const op of ops) {
                if (out[op]) continue;
                const re1 = new RegExp('"' + op + '"[^}]{0,220}"([a-f0-9]{64})"', 'i');
                const re2 = new RegExp('"([a-f0-9]{64})"[^}]{0,220}"' + op + '"', 'i');
                const m = txt.match(re1) || txt.match(re2);
                if (m && m[1]) out[op] = m[1];
              }
            } catch (_) {}
          }
          return out;
        })()
      `);
      if (found && typeof found === 'object') {
        Object.assign(livePathfinderHashes, found);
        return { ...livePathfinderHashes };
      }
    } catch (_) {}
    return null;
  }

  function pushSessionToServer(payload) {
    try {
      const spotifyAuthController = require('../../server/controllers/spotify-auth.controller');
      if (typeof spotifyAuthController.setSpotifyWebSession === 'function') {
        spotifyAuthController.setSpotifyWebSession({
          ...payload,
          pathfinderHashes: { ...livePathfinderHashes }
        });
      }
    } catch (_) {}
  }

  function hardenWebContents(wc) {
    if (!wc) return;
    try { wc.setUserAgent(CLEAN_CHROME_UA); } catch (_) {}
    try { wc.setAudioMuted(true); } catch (_) {}
    wc.on('dom-ready', () => {
      try {
        wc.executeJavaScript("Object.defineProperty(navigator, 'webdriver', { get: () => false });").catch(() => {});
      } catch (_) {}
    });
  }

  async function verifyAuthenticatedToken(candidateToken, clientToken, wcForHashFallback) {
    let profile = await fetchSpotifyPathfinderProfile(
      candidateToken,
      clientToken,
      livePathfinderHashes.profileAttributes
    );
    if (profile && profile.__hashStale && wcForHashFallback && !wcForHashFallback.isDestroyed()) {
      await extractHashesFromWebContents(wcForHashFallback);
      profile = await fetchSpotifyPathfinderProfile(
        candidateToken,
        clientToken,
        livePathfinderHashes.profileAttributes
      );
    }
    if (!profile || profile.__hashStale) return null;
    if (wcForHashFallback && !wcForHashFallback.isDestroyed()) {
      extractHashesFromWebContents(wcForHashFallback).catch(() => {});
    }
    return profile;
  }

  async function refreshSpotifyWebToken(options = {}) {
    if (activeRefreshPromise) return activeRefreshPromise;
    activeRefreshPromise = (async () => {
      const hasCookie = await hasSpDcCookie();
      if (!hasCookie) {
        throw new Error('Spotify session expired. Connect your account again.');
      }

      getSpotifySession();
      let hiddenWin = null;

      try {
        hiddenWin = new BrowserWindow({
          width: 900,
          height: 640,
          show: false,
          webPreferences: {
            partition: SPOTIFY_PARTITION,
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            preload: undefined,
            backgroundThrottling: false
          }
        });
        hardenWebContents(hiddenWin.webContents);
        hiddenWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

        const resolvedSession = await new Promise((resolve, reject) => {
          let settled = false;
          const checkedTokens = new Set();

          const finish = (err, val) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeoutId);
            tokenListeners.delete(onCaptured);
            if (err) reject(err);
            else resolve(val);
          };

          const onCaptured = ({ token, clientToken }) => {
            if (settled || !token || checkedTokens.has(token)) return;
            checkedTokens.add(token);
            (async () => {
              if (options.refreshHashes && hiddenWin && !hiddenWin.isDestroyed()) {
                await extractHashesFromWebContents(hiddenWin.webContents);
              }
              const profile = await verifyAuthenticatedToken(token, clientToken, hiddenWin?.webContents);
              if (!profile) return;
              finish(null, {
                token,
                clientToken: clientToken || lastCapturedClientToken || '',
                expiresAt: Date.now() + 50 * 60 * 1000,
                user: profile,
                pathfinderHashes: { ...livePathfinderHashes }
              });
            })().catch(() => {});
          };
          tokenListeners.add(onCaptured);

          const timeoutId = setTimeout(() => {
            finish(new Error('Could not verify Spotify web session. Please sign in again.'));
          }, 12000);

          hiddenWin.loadURL(SPOTIFY_WEB_PLAYER_URL).catch((err) => {
            finish(err || new Error('Failed to load Spotify web session.'));
          });
        });

        pushSessionToServer(resolvedSession);
        return resolvedSession;
      } finally {
        if (hiddenWin && !hiddenWin.isDestroyed()) {
          try { hiddenWin.destroy(); } catch (_) {}
        }
      }
    })().finally(() => {
      activeRefreshPromise = null;
    });

    return activeRefreshPromise;
  }

  async function clearSpotifyWebSession(options = {}) {
    try {
      const sess = getSpotifySession();
      await sess.clearStorageData({
        storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage']
      });
    } catch (_) {}
    lastCapturedClientToken = '';
    if (!options.fromServer) {
      try {
        const spotifyAuthController = require('../../server/controllers/spotify-auth.controller');
        if (typeof spotifyAuthController.clearSpotifyWebSessionState === 'function') {
          spotifyAuthController.clearSpotifyWebSessionState();
        }
      } catch (_) {}
    }
    safeSend(getMainWindow(), 'spotify-web-auth', { connected: false, user: null });
    return { success: true };
  }

  const webAdapter = {
    refreshWebToken: refreshSpotifyWebToken,
    discoverPathfinderHashes: async () => {
      const res = await refreshSpotifyWebToken({ refreshHashes: true });
      return res?.pathfinderHashes || { ...livePathfinderHashes };
    },
    clearWebSession: () => clearSpotifyWebSession({ fromServer: true }),
    hasWebSessionCookie: hasSpDcCookie
  };
  global.__ailuSpotifyWebAdapter = webAdapter;
  try {
    const spotifyAuthController = require('../../server/controllers/spotify-auth.controller');
    if (typeof spotifyAuthController.registerSpotifyWebAdapter === 'function') {
      spotifyAuthController.registerSpotifyWebAdapter(webAdapter);
    }
  } catch (_) {}

  ipcMain.handle('spotify-web-login', async () => {
    if (loginWindow && !loginWindow.isDestroyed() && activeLoginPromise) {
      loginWindow.focus();
      return activeLoginPromise;
    }

    // Fast path: if sp_dc cookie already exists in persist:ailu-spotify, try silent Pathfinder verification first
    if (await hasSpDcCookie()) {
      try {
        const refreshed = await refreshSpotifyWebToken();
        if (refreshed && refreshed.token) {
          safeSend(getMainWindow(), 'spotify-web-auth', { connected: true, user: refreshed.user || null });
          return { success: true, connected: true, mode: 'web', user: refreshed.user || null };
        }
      } catch (_) {
        // Stale cookie — clear it and proceed to interactive login window instead of failing!
        try {
          const sess = getSpotifySession();
          await sess.cookies.remove('https://open.spotify.com', 'sp_dc');
          await sess.cookies.remove('https://accounts.spotify.com', 'sp_dc');
        } catch (_) {}
      }
    }

    const sess = getSpotifySession();
    const mainWin = getMainWindow();

    activeLoginPromise = new Promise((resolve) => {
      let settled = false;
      let redirectingToPlayer = false;
      const checkedTokens = new Set();

      loginWindow = new BrowserWindow({
        width: 520,
        height: 700,
        parent: mainWin && !mainWin.isDestroyed() ? mainWin : undefined,
        modal: false,
        show: true,
        autoHideMenuBar: true,
        title: 'Continue with Spotify — Ailu',
        backgroundColor: '#121212',
        webPreferences: {
          partition: SPOTIFY_PARTITION,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          preload: undefined
        }
      });

      hardenWebContents(loginWindow.webContents);

      loginWindow.webContents.setWindowOpenHandler(({ url }) => {
        try {
          const parsed = new URL(url);
          if (parsed.protocol === 'https:') {
            return {
              action: 'allow',
              overrideBrowserWindowOptions: {
                width: 500,
                height: 660,
                autoHideMenuBar: true,
                webPreferences: {
                  partition: SPOTIFY_PARTITION,
                  nodeIntegration: false,
                  contextIsolation: true,
                  sandbox: true,
                  preload: undefined
                }
              }
            };
          }
        } catch (_) {}
        return { action: 'deny' };
      });

      const maybeAdvanceToPlayer = async () => {
        if (settled || !loginWindow || loginWindow.isDestroyed()) return;
        if (!(await hasSpDcCookie())) return;
        const currentUrl = loginWindow.webContents.getURL() || '';
        if (!redirectingToPlayer && !currentUrl.startsWith('https://open.spotify.com')) {
          redirectingToPlayer = true;
          try { loginWindow.setTitle('Connecting your Spotify library...'); } catch (_) {}
          loginWindow.loadURL(SPOTIFY_WEB_PLAYER_URL).catch(() => {});
        }
      };

      const onCookieChanged = (_event, cookie, _cause, removed) => {
        if (!removed && cookie && cookie.name === 'sp_dc') {
          maybeAdvanceToPlayer().catch(() => {});
        }
      };
      try { sess.cookies.on('changed', onCookieChanged); } catch (_) {}

      const cleanupAndResolve = (payload) => {
        if (settled) return;
        settled = true;
        clearInterval(cookiePoll);
        tokenListeners.delete(onCaptured);
        try { sess.cookies.removeListener('changed', onCookieChanged); } catch (_) {}
        const win = loginWindow;
        loginWindow = null;
        activeLoginPromise = null;
        if (win && !win.isDestroyed()) {
          try { win.close(); } catch (_) {}
        }
        resolve(payload);
      };

      const onCaptured = ({ token, clientToken }) => {
        if (settled || !token || checkedTokens.has(token)) return;
        (async () => {
          if (!(await hasSpDcCookie())) return;
          checkedTokens.add(token);
          const profile = await verifyAuthenticatedToken(token, clientToken, loginWindow?.webContents);
          if (!profile) {
            checkedTokens.delete(token);
            return;
          }
          const sessionPayload = {
            token,
            clientToken: clientToken || lastCapturedClientToken || '',
            expiresAt: Date.now() + 50 * 60 * 1000,
            user: profile,
            pathfinderHashes: { ...livePathfinderHashes }
          };
          pushSessionToServer(sessionPayload);
          safeSend(getMainWindow(), 'spotify-web-auth', { connected: true, user: profile });
          cleanupAndResolve({
            success: true,
            connected: true,
            mode: 'web',
            user: profile
          });
        })().catch(() => {});
      };
      tokenListeners.add(onCaptured);

      const cookiePoll = setInterval(() => {
        maybeAdvanceToPlayer().catch(() => {});
      }, 600);

      loginWindow.webContents.on('did-navigate', () => {
        maybeAdvanceToPlayer().catch(() => {});
      });

      loginWindow.on('closed', () => {
        loginWindow = null;
        cleanupAndResolve({ success: false, cancelled: true });
      });

      loginWindow.loadURL(SPOTIFY_LOGIN_URL).catch((err) => {
        cleanupAndResolve({ success: false, error: err?.message || 'Failed to open Spotify login' });
      });
    });

    return activeLoginPromise;
  });

  ipcMain.handle('spotify-web-refresh', async () => {
    try {
      const refreshed = await refreshSpotifyWebToken();
      return { success: true, connected: true, mode: 'web', user: refreshed.user || null };
    } catch (err) {
      return { success: false, connected: false, error: err?.message || 'Spotify session expired' };
    }
  });

  ipcMain.handle('spotify-web-logout', async () => {
    return clearSpotifyWebSession();
  });

  return {
    refreshSpotifyWebToken,
    clearSpotifyWebSession,
    hasSpDcCookie
  };
}

module.exports = { registerSpotifyWebAuthIPC };
