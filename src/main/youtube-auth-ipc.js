const { BrowserWindow, Menu, session, ipcMain, nativeImage, shell, app, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { cookieJarHasYtLogin } = require('../shared/platform');
const {
  createCodeVerifier,
  createCodeChallenge,
  createOAuthState,
  createAuthorizationUrl,
  exchangeAuthorizationCode,
  refreshAccessToken
} = require('./google-oauth');
const { fetchYouTubeLibrary } = require('./youtube-data');

function registerYouTubeAuthIPC({ DATA_DIR, getMainWindow, safeSend }) {
      const YT_COOKIES_FILE = path.join(DATA_DIR, 'yt-cookies.txt');
      const YT_LOGOUT_FLAG = path.join(DATA_DIR, '.yt-logged-out');
      const YT_PROFILE_FILE = path.join(DATA_DIR, 'yt_profile.json');
      let youtubeCookieImportPromise = null;
      let youtubePlaybackWindow = null;

      function readCachedYoutubeProfile() {
        try {
          if (fs.existsSync(YT_PROFILE_FILE)) {
            const data = JSON.parse(fs.readFileSync(YT_PROFILE_FILE, 'utf8'));
            if (data && (data.name || data.handle || data.avatar)) return data;
          }
        } catch (_) {}
        return null;
      }

      function saveCachedYoutubeProfile(profile) {
        try {
          if (profile) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(YT_PROFILE_FILE, JSON.stringify(profile), 'utf8');
          }
        } catch (_) {}
      }

      async function fetchYoutubeUserProfile() {
        try {
          const s = session.fromPartition('persist:ailu-google');
          const cookies = await s.cookies.get({});
          const sapisidCookie = Array.isArray(cookies) ? (
            cookies.find(c => c && c.name === 'SAPISID' && c.value) ||
            cookies.find(c => c && c.name === '__Secure-3PAPISID' && c.value) ||
            cookies.find(c => c && c.name === '__Secure-1PAPISID' && c.value)
          ) : null;
          if (!sapisidCookie) return null;
          const sapisid = sapisidCookie.value;
          const origin = 'https://www.youtube.com';
          const ts = Math.floor(Date.now() / 1000);
          const hash = crypto.createHash('sha1').update(`${ts} ${sapisid} ${origin}`).digest('hex');
          const cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ');

          const resp = await fetch('https://www.youtube.com/youtubei/v1/account/account_menu?prettyPrint=false', {
            method: 'POST',
            headers: {
              'Authorization': `SAPISIDHASH ${ts}_${hash}`,
              'Content-Type': 'application/json',
              'Origin': origin,
              'Referer': `${origin}/`,
              'X-Origin': origin,
              'X-Goog-AuthUser': '0',
              'Cookie': cookieHeader
            },
            body: JSON.stringify({
              context: {
                client: {
                  clientName: 'WEB',
                  clientVersion: '2.20240401.01.00',
                  hl: 'en',
                  gl: 'US'
                }
              }
            }),
            signal: AbortSignal.timeout(7000)
          });
          if (!resp.ok) return null;
          const data = await resp.json();
          let header = null;
          const walk = (node) => {
            if (!node || typeof node !== 'object' || header) return;
            if (node.activeAccountHeaderRenderer) {
              header = node.activeAccountHeaderRenderer;
              return;
            }
            for (const k of Object.keys(node)) {
              walk(node[k]);
            }
          };
          walk(data);
          if (!header) return null;
          const name = header.accountName?.simpleText || (header.accountName?.runs && header.accountName.runs[0]?.text) || '';
          const handle = (header.channelHandle?.runs && header.channelHandle.runs[0]?.text) || header.email?.simpleText || '';
          const thumbs = header.accountPhoto?.thumbnails;
          const avatar = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1].url : '';
          const profile = { name, handle, avatar, avatarUrl: avatar };
          if (name || handle || avatar) {
            saveCachedYoutubeProfile(profile);
            return profile;
          }
        } catch (_) {}
        return readCachedYoutubeProfile();
      }

      function hasValidYtCookiesFile(file = YT_COOKIES_FILE) {
        try {
          if (!fs.existsSync(file)) return false;
          return cookieJarHasYtLogin(fs.readFileSync(file, 'utf8'));
        } catch (_) {
          return false;
        }
      }

      async function importYoutubeCookiesToSession() {
        if (youtubeCookieImportPromise) return youtubeCookieImportPromise;
        youtubeCookieImportPromise = (async () => {
          const txt = fs.readFileSync(YT_COOKIES_FILE, 'utf8');
          const googleSession = session.fromPartition('persist:ailu-google');
          await googleSession.clearStorageData({ storages: ['cookies'] });
          const rows = txt.split(/\r?\n/);
          for (const row of rows) {
            const line = row.startsWith('#HttpOnly_') ? row.slice(10) : row;
            if (!line || line.startsWith('#')) continue;
            const fields = line.split('\t');
            if (fields.length < 7) continue;
            const [domain, , cookiePath, secure, expires, name, ...valueParts] = fields;
            if (!domain || !name || valueParts.length === 0) continue;
            const host = domain.replace(/^\./, '');
            if (host !== 'google.com' && !host.endsWith('.google.com') &&
                host !== 'youtube.com' && !host.endsWith('.youtube.com')) continue;
            const details = {
              url: `https://${host}${cookiePath.startsWith('/') ? cookiePath : '/'}`,
              name,
              value: valueParts.join('\t'),
              domain,
              path: cookiePath || '/',
              secure: secure.toUpperCase() === 'TRUE',
              httpOnly: row.startsWith('#HttpOnly_')
            };
            const expiration = Number(expires);
            if (Number.isFinite(expiration) && expiration > 0) details.expirationDate = expiration;
            await googleSession.cookies.set(details);
          }
        })();
        try {
          await youtubeCookieImportPromise;
        } finally {
          youtubeCookieImportPromise = null;
        }
      }

      function isYoutubeAuthUrl(value) {
        try {
          const parsed = new URL(value);
          return parsed.protocol === 'https:' &&
            (parsed.hostname === 'youtube.com' || parsed.hostname.endsWith('.youtube.com') ||
              parsed.hostname === 'google.com' || parsed.hostname.endsWith('.google.com'));
        } catch (_) {
          return false;
        }
      }

      async function saveYoutubePlaybackCookies() {
        const googleSession = session.fromPartition('persist:ailu-google');
        const cookies = await googleSession.cookies.get({});
        const youtubeCookies = cookies.filter(cookie => {
          const domain = String(cookie.domain || '').replace(/^\./, '').toLowerCase();
          return domain === 'youtube.com' || domain.endsWith('.youtube.com') ||
            domain === 'google.com' || domain.endsWith('.google.com');
        });
        const hasAuthCookie = youtubeCookies.some(cookie =>
          ['SAPISID', '__Secure-3PAPISID', '__Secure-1PAPISID', 'LOGIN_INFO', 'SID'].includes(cookie.name)
        );
        if (!hasAuthCookie) {
          return {
            success: false,
            error: 'YouTube sign-in was not detected. Finish signing in, then close the window.'
          };
        }

        const lines = ['# Netscape HTTP Cookie File'];
        for (const cookie of youtubeCookies) {
          if (!cookie.domain || !cookie.name) continue;
          const domain = cookie.domain;
          const includeSubdomains = domain.startsWith('.') ? 'TRUE' : 'FALSE';
          const httpOnlyDomain = cookie.httpOnly ? `#HttpOnly_${domain}` : domain;
          const secure = cookie.secure ? 'TRUE' : 'FALSE';
          const expires = Number.isFinite(cookie.expirationDate) ? Math.floor(cookie.expirationDate) : 0;
          lines.push(`${httpOnlyDomain}\t${includeSubdomains}\t${cookie.path || '/'}\t${secure}\t${expires}\t${cookie.name}\t${cookie.value}`);
        }

        fs.mkdirSync(DATA_DIR, { recursive: true });
        const tempFile = `${YT_COOKIES_FILE}.${process.pid}.tmp`;
        await fs.promises.writeFile(tempFile, `${lines.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
        await fs.promises.rm(YT_COOKIES_FILE, { force: true });
        await fs.promises.rename(tempFile, YT_COOKIES_FILE);
        try { fs.unlinkSync(YT_LOGOUT_FLAG); } catch (_) {}

        if (!hasValidYtCookiesFile()) {
          await fs.promises.rm(YT_COOKIES_FILE, { force: true });
          return { success: false, error: 'The YouTube session could not be saved.' };
        }
        return { success: true, loggedIn: true };
      }

      const CLEAN_LOGIN_UA = process.platform === 'darwin'
        ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:135.0) Gecko/20100101 Firefox/135.0'
        : process.platform === 'win32'
        ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:135.0) Gecko/20100101 Firefox/135.0'
        : 'Mozilla/5.0 (X11; Linux x86_64; rv:135.0) Gecko/20100101 Firefox/135.0';

      let googleSessionHeadersHooked = false;
      function ensureCleanGoogleSession(googleSession) {
        googleSession.setUserAgent(CLEAN_LOGIN_UA);
        if (googleSessionHeadersHooked) return;
        googleSessionHeadersHooked = true;
        try {
          googleSession.webRequest.onBeforeSendHeaders((details, callback) => {
            const headers = details.requestHeaders || {};
            headers['User-Agent'] = CLEAN_LOGIN_UA;
            for (const k of Object.keys(headers)) {
              if (/^sec-ch-ua/i.test(k)) {
                delete headers[k];
              }
            }
            callback({ requestHeaders: headers });
          });
        } catch (_) {}
      }

      async function openYoutubeSignInWindow(force = false) {
        if (!force && !fs.existsSync(YT_LOGOUT_FLAG)) {
          const imported = await exportYoutubeCookiesToDisk().catch(() => false);
          if (imported && hasValidYtCookiesFile()) {
            const user = await fetchYoutubeUserProfile().catch(() => null);
            safeSend(mainWindow, 'youtube-playback-auth', { success: true, loggedIn: true, user });
            return { success: true, loggedIn: true, user };
          }
        }
        try {
          if (fs.existsSync(YT_LOGOUT_FLAG)) fs.unlinkSync(YT_LOGOUT_FLAG);
        } catch (_) {}

        if (youtubePlaybackWindow && !youtubePlaybackWindow.isDestroyed()) {
          youtubePlaybackWindow.show();
          youtubePlaybackWindow.focus();
          return new Promise((resolve) => {
            youtubePlaybackWindow.once('closed', async () => {
              const loggedIn = hasValidYtCookiesFile();
              const user = loggedIn ? await fetchYoutubeUserProfile().catch(() => null) : null;
              resolve({ success: loggedIn, loggedIn, user });
            });
          });
        }

        const googleSession = session.fromPartition('persist:ailu-google');
        ensureCleanGoogleSession(googleSession);

        return new Promise((resolve) => {
          const loginWindow = new BrowserWindow({
            width: 520,
            height: 680,
            title: 'Sign in to YouTube Music',
            autoHideMenuBar: true,
            parent: (typeof getMainWindow === 'function' && getMainWindow() && !getMainWindow().isDestroyed()) ? getMainWindow() : undefined,
            webPreferences: {
              session: googleSession,
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
               preload: undefined
            }
          });
          youtubePlaybackWindow = loginWindow;
          loginWindow.webContents.setUserAgent(CLEAN_LOGIN_UA);

          const spoofPageEnv = () => {
            if (!loginWindow || loginWindow.isDestroyed()) return;
            loginWindow.webContents.executeJavaScript(`
              try {
                Object.defineProperty(navigator, 'webdriver', { get: () => false });
                if ('chrome' in window) { try { delete window.chrome; } catch (_) {} }
              } catch (_) {}
            `).catch(() => {});
          };
          loginWindow.webContents.on('dom-ready', spoofPageEnv);
          loginWindow.webContents.on('did-navigate', spoofPageEnv);

          let pollTimer = null;
          let settled = false;
          const finishAuth = async () => {
            if (settled) return;
            settled = true;
            if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
            const result = await saveYoutubePlaybackCookies().catch(error => ({
              success: false,
              loggedIn: false,
              error: error && error.message ? error.message : 'Could not save the YouTube session.'
            }));
            if (result && result.loggedIn) {
              result.user = await fetchYoutubeUserProfile().catch(() => null);
            }
            safeSend(mainWindow, 'youtube-playback-auth', result);
            resolve(result);
          };

          pollTimer = setInterval(async () => {
            if (!loginWindow || loginWindow.isDestroyed()) {
              clearInterval(pollTimer);
              return;
            }
            try {
              const curUrl = loginWindow.webContents.getURL() || '';
              const onYoutube = /^https:\/\/(?:music\.|www\.)?youtube\.com\//i.test(curUrl);
              const cookies = await googleSession.cookies.get({});
              const hasAuth = cookies.some(c =>
                ['SAPISID', '__Secure-3PAPISID', '__Secure-1PAPISID', 'LOGIN_INFO'].includes(c.name) &&
                String(c.domain || '').includes('youtube.com')
              );
              if (hasAuth && onYoutube) {
                clearInterval(pollTimer);
                pollTimer = null;
                await finishAuth();
                if (!loginWindow.isDestroyed()) loginWindow.close();
              }
            } catch (_) {}
          }, 1000);

          loginWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
            if (isYoutubeAuthUrl(targetUrl)) {
              loginWindow.loadURL(targetUrl, { userAgent: CLEAN_LOGIN_UA }).catch(() => {});
              return { action: 'deny' };
            }
            shell.openExternal(targetUrl);
            return { action: 'deny' };
          });

          loginWindow.once('closed', async () => {
            if (youtubePlaybackWindow === loginWindow) youtubePlaybackWindow = null;
            await finishAuth();
          });

          loginWindow.loadURL('https://accounts.google.com/ServiceLogin?service=youtube&uilel=3&passive=true&continue=https%3A%2F%2Fmusic.youtube.com%2F', {
            userAgent: CLEAN_LOGIN_UA
          }).then(() => {
            if (!loginWindow.isDestroyed()) loginWindow.show();
          }).catch(() => {
            if (!loginWindow.isDestroyed()) loginWindow.loadURL('https://music.youtube.com/', { userAgent: CLEAN_LOGIN_UA }).catch(() => {});
          });
        });
      }

      ipcMain.handle('youtube-playback-status', () => ({
        loggedIn: hasValidYtCookiesFile()
      }));

      ipcMain.handle('youtube-playback-login', async () => {
        return await openYoutubeSignInWindow(true);
      });

      ipcMain.handle('youtube-playback-logout', async () => {
        try {
          fs.mkdirSync(DATA_DIR, { recursive: true });
          await fs.promises.writeFile(YT_LOGOUT_FLAG, '1', 'utf8');
          await fs.promises.rm(YT_COOKIES_FILE, { force: true });
          await session.fromPartition('persist:ailu-google').clearStorageData({ storages: ['cookies'] });
          return { success: true, loggedIn: false };
        } catch (error) {
          return { success: false, error: error && error.message ? error.message : 'Could not sign out of YouTube.' };
        }
      });

      let exportCookiesPromise = null;
      function exportYoutubeCookiesToDisk() {
        if (exportCookiesPromise) return exportCookiesPromise;
        exportCookiesPromise = (async () => {
          fs.mkdirSync(DATA_DIR, { recursive: true });
          if (hasValidYtCookiesFile()) {
            await importYoutubeCookiesToSession();
            return true;
          }
          return false;
        })().finally(() => { exportCookiesPromise = null; });
        return exportCookiesPromise;
      }

      const GOOGLE_OAUTH_FILE = path.join(DATA_DIR, 'google-oauth.enc');

      function readGoogleOAuthData() {
        if (!fs.existsSync(GOOGLE_OAUTH_FILE)) return null;
        if (!safeStorage.isEncryptionAvailable()) {
          throw new Error('Secure storage is unavailable on this system');
        }
        return JSON.parse(safeStorage.decryptString(fs.readFileSync(GOOGLE_OAUTH_FILE)));
      }

      function writeGoogleOAuthData(data) {
        if (!safeStorage.isEncryptionAvailable()) {
          throw new Error('Secure storage is unavailable on this system');
        }
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(GOOGLE_OAUTH_FILE, safeStorage.encryptString(JSON.stringify(data)));
      }

      async function getGoogleAccessToken() {
        const auth = readGoogleOAuthData();
        if (!auth || !auth.refreshToken) {
          throw new Error('Sign in to Google before importing your YouTube library');
        }
        if (auth.accessToken && auth.expiresAt > Date.now() + 60000) {
          return auth.accessToken;
        }
        const refreshed = await refreshAccessToken(auth.refreshToken);
        auth.accessToken = refreshed.access_token;
        auth.expiresAt = Date.now() + (Number(refreshed.expires_in) || 3600) * 1000;
        if (refreshed.refresh_token) auth.refreshToken = refreshed.refresh_token;
        writeGoogleOAuthData(auth);
        return auth.accessToken;
      }

      async function startGoogleOAuthLogin() {
        if (!safeStorage.isEncryptionAvailable()) {
          throw new Error('Secure storage is unavailable on this system');
        }
        const codeVerifier = createCodeVerifier();
        const state = createOAuthState();
        const server = http.createServer();
        await new Promise((resolve, reject) => {
          server.once('error', reject);
          server.listen(0, '127.0.0.1', resolve);
        });
        const address = server.address();
        const redirectUri = `http://127.0.0.1:${address.port}`;
        const authUrl = createAuthorizationUrl({
          redirectUri,
          state,
          codeChallenge: createCodeChallenge(codeVerifier)
        });
        let cancelCallback;
        try {
          const callback = new Promise((resolve, reject) => {
            let settled = false;
            const timeout = setTimeout(() => {
              finish(new Error('Google sign-in timed out. Complete the authorization in your browser and try again.'));
            }, 180000);
            const finish = (error, value) => {
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              server.removeListener('request', onRequest);
              if (error) reject(error);
              else resolve(value);
            };
            cancelCallback = () => finish(new Error('Google sign-in could not be completed'));
            const onRequest = (req, res) => {
              const isLoopback = req.socket.remoteAddress === '127.0.0.1' ||
                req.socket.remoteAddress === '::ffff:127.0.0.1';
              if (!isLoopback) {
                res.writeHead(403);
                res.end();
                return;
              }
              const requestUrl = new URL(req.url || '/', redirectUri);
              if (req.method !== 'GET' || requestUrl.pathname !== '/') {
                res.writeHead(404);
                res.end();
                return;
              }
              const returnedState = requestUrl.searchParams.get('state') || '';
              const expected = Buffer.from(state);
              const actual = Buffer.from(returnedState);
              if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Authorization could not be verified. Return to Ailu and try again.');
                finish(new Error('Google authorization state did not match'));
                return;
              }
              const providerError = requestUrl.searchParams.get('error');
              if (providerError) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
                res.end('<!doctype html><title>Ailu</title><p>Google sign-in was cancelled. You can close this tab and return to Ailu.</p>');
                finish(new Error(providerError === 'access_denied'
                  ? 'Google sign-in was cancelled'
                  : `Google authorization failed: ${providerError}`));
                return;
              }
              const code = requestUrl.searchParams.get('code');
              if (!code) {
                res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Google did not return an authorization code. Return to Ailu and try again.');
                finish(new Error('Google did not return an authorization code'));
                return;
              }
              res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
              res.end('<!doctype html><title>Ailu</title><p>Google account connected. You can close this tab and return to Ailu.</p>');
              finish(null, { code });
            };
            server.on('request', onRequest);
          });
          await shell.openExternal(authUrl);
          const result = await callback;
          const tokens = await exchangeAuthorizationCode({
            code: result.code,
            redirectUri,
            codeVerifier
          });
          if (!tokens.refresh_token) {
            throw new Error('Google did not provide a refresh token. Revoke Ailu access in your Google account and try again.');
          }
          writeGoogleOAuthData({
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresAt: Date.now() + (Number(tokens.expires_in) || 3600) * 1000,
            scope: tokens.scope || ''
          });
        } finally {
          if (cancelCallback) cancelCallback();
          if (server.listening) {
            await new Promise(resolve => server.close(resolve));
          }
        }
      }

      ipcMain.handle('google-auth-status', async () => {
        const hasCookies = hasValidYtCookiesFile();
        if (hasCookies) {
          await importYoutubeCookiesToSession().catch(() => {});
          let profile = readCachedYoutubeProfile();
          if (!profile) {
            profile = await fetchYoutubeUserProfile().catch(() => null);
          }
          return { loggedIn: true, user: profile };
        }
        return { loggedIn: false };
      });

      ipcMain.handle('google-account-info', async () => {
        let profile = readCachedYoutubeProfile();
        if (!profile) {
          profile = await fetchYoutubeUserProfile().catch(() => null);
        }
        return profile;
      });

      ipcMain.handle('google-logout', async () => {
        let revokeToken = '';
        let warning = '';
        try {
          const auth = readGoogleOAuthData();
          revokeToken = auth && auth.refreshToken ? auth.refreshToken : '';
        } catch (e) {
          warning = e && e.message ? e.message : 'Could not read the saved Google account';
        }
        try {
          fs.mkdirSync(DATA_DIR, { recursive: true });
          fs.writeFileSync(YT_LOGOUT_FLAG, '1', 'utf8');
          if (fs.existsSync(GOOGLE_OAUTH_FILE)) fs.unlinkSync(GOOGLE_OAUTH_FILE);
          if (fs.existsSync(YT_COOKIES_FILE)) fs.unlinkSync(YT_COOKIES_FILE);
          if (fs.existsSync(YT_PROFILE_FILE)) fs.unlinkSync(YT_PROFILE_FILE);
          const s = session.fromPartition('persist:ailu-google');
          await s.clearStorageData();
        } catch (e) {
          return { success: false, error: e && e.message ? e.message : 'Logout failed' };
        }
        if (revokeToken) {
          try {
            const response = await fetch('https://oauth2.googleapis.com/revoke', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ token: revokeToken }),
              signal: AbortSignal.timeout(10000)
            });
            if (!response.ok) warning = 'Signed out locally, but Google did not confirm token revocation.';
          } catch (_) {
            warning = 'Signed out locally, but Google could not be reached to revoke the token.';
          }
        }
        return { success: true, warning };
      });

      ipcMain.handle('google-login', async () => {
        return await openYoutubeSignInWindow(true);
      });

      ipcMain.handle('google-import-library', async (event, opts) => {
        const platform = (opts && opts.platform === 'ytmusic') ? 'ytmusic' : 'youtube';
        const doLikes = !opts || opts.doLikes !== false;
        const doPlaylists = !opts || opts.doPlaylists !== false;

        if (hasValidYtCookiesFile()) {
          await importYoutubeCookiesToSession().catch(() => {});
        }

        const s = session.fromPartition('persist:ailu-google');
        const cookies = await s.cookies.get({});
        const sapisidCookie = Array.isArray(cookies) ? (
          cookies.find(c => c && c.name === 'SAPISID' && c.value) ||
          cookies.find(c => c && c.name === '__Secure-3PAPISID' && c.value) ||
          cookies.find(c => c && c.name === '__Secure-1PAPISID' && c.value)
        ) : null;
        if (!sapisidCookie) {
          return { success: false, error: 'YouTube import requires an active YouTube browser session.' };
        }
        const sapisid = sapisidCookie.value;

        const isYtm = platform === 'ytmusic';
        const browseUrl = isYtm
          ? 'https://music.youtube.com/youtubei/v1/browse?prettyPrint=false'
          : 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false';
        const origin = isYtm ? 'https://music.youtube.com' : 'https://www.youtube.com';
        const clientName = isYtm ? 'WEB_REMIX' : 'WEB';
        const clientVersion = isYtm ? '1.20240401.01.00' : '2.20240401.01.00';
        const likedBrowseId = isYtm ? 'VLLM' : 'VLLL';
        const playlistsBrowseId = isYtm ? 'FEmusic_liked_playlists' : 'FEplaylist_aggregation';

        function extractText(node) {
          if (!node) return '';
          if (typeof node === 'string') return node;
          if (typeof node.simpleText === 'string') return node.simpleText;
          if (Array.isArray(node.runs)) return node.runs.map(r => (r && r.text) || '').join('');
          return '';
        }

        function parseDurationSec(val) {
          if (!val) return 0;
          if (typeof val === 'number') return val;
          const str = String(val).trim();
          const m = str.match(/(?:(\d+):)?(\d+):(\d+)/);
          if (m) {
            const h = m[1] ? parseInt(m[1], 10) : 0;
            const min = parseInt(m[2], 10);
            const sec = parseInt(m[3], 10);
            return h * 3600 + min * 60 + sec;
          }
          const num = parseInt(str, 10);
          return Number.isFinite(num) ? num : 0;
        }

        function findContinuationToken(node, visited = new Set()) {
          if (!node || typeof node !== 'object') return null;
          if (visited.has(node)) return null;
          visited.add(node);
          if (typeof node.continuation === 'string' && node.continuation) return node.continuation;
          if (typeof node.token === 'string' && node.token) return node.token;
          if (node.continuationCommand && typeof node.continuationCommand.token === 'string') {
            return node.continuationCommand.token;
          }
          if (node.nextContinuationData && typeof node.nextContinuationData.continuation === 'string') {
            return node.nextContinuationData.continuation;
          }
          for (const k of Object.keys(node)) {
            const res = findContinuationToken(node[k], visited);
            if (res) return res;
          }
          return null;
        }

        function extractTracksGeneric(root) {
          const tracks = [];
          const seenIds = new Set();
          function walk(node, visited = new Set()) {
            if (!node || typeof node !== 'object') return;
            if (visited.has(node)) return;
            visited.add(node);
            if (node.musicResponsiveListItemRenderer) {
              const r = node.musicResponsiveListItemRenderer;
              let videoId = (r.playlistItemData && r.playlistItemData.videoId) ? r.playlistItemData.videoId : null;
              if (!videoId) {
                const findVid = (obj) => {
                  if (!obj || typeof obj !== 'object') return null;
                  if (obj.watchEndpoint && typeof obj.watchEndpoint.videoId === 'string') return obj.watchEndpoint.videoId;
                  for (const k of Object.keys(obj)) {
                    const v = findVid(obj[k]);
                    if (v) return v;
                  }
                  return null;
                };
                videoId = findVid(r);
              }
              if (videoId && !seenIds.has(videoId)) {
                seenIds.add(videoId);
                const title = extractText(r.flexColumns && r.flexColumns[0] && r.flexColumns[0].musicResponsiveListItemFlexColumnRenderer && r.flexColumns[0].musicResponsiveListItemFlexColumnRenderer.text) || 'untitled';
                let artist = '';
                if (r.flexColumns && r.flexColumns[1]) {
                  const runs = r.flexColumns[1].musicResponsiveListItemFlexColumnRenderer && r.flexColumns[1].musicResponsiveListItemFlexColumnRenderer.text && r.flexColumns[1].musicResponsiveListItemFlexColumnRenderer.text.runs;
                  if (Array.isArray(runs) && runs.length > 0) {
                    artist = runs[0].text || '';
                  } else {
                    artist = extractText(r.flexColumns[1].musicResponsiveListItemFlexColumnRenderer && r.flexColumns[1].musicResponsiveListItemFlexColumnRenderer.text);
                  }
                }
                let duration = 0;
                const findDur = (obj) => {
                  if (!obj || typeof obj !== 'object') return;
                  if (Array.isArray(obj.runs)) {
                    for (const ru of obj.runs) {
                      if (ru && ru.text && /^\d+:\d+(:\d+)?$/.test(ru.text.trim())) {
                        duration = parseDurationSec(ru.text.trim());
                        return;
                      }
                    }
                  }
                  for (const k of Object.keys(obj)) {
                    if (!duration) findDur(obj[k]);
                  }
                };
                findDur(r);
                const thumbs = r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
                const cover = (Array.isArray(thumbs) && thumbs.length > 0) ? thumbs[thumbs.length - 1].url : '';
                tracks.push({ videoId, title, artist, duration, cover });
              }
            } else if (node.playlistVideoRenderer || node.videoRenderer || node.compactVideoRenderer) {
              const r = node.playlistVideoRenderer || node.videoRenderer || node.compactVideoRenderer;
              const videoId = r.videoId;
              if (videoId && !seenIds.has(videoId)) {
                seenIds.add(videoId);
                const title = extractText(r.title) || 'untitled';
                const artist = extractText(r.shortBylineText) || extractText(r.ownerText) || '';
                const duration = r.lengthSeconds ? parseInt(r.lengthSeconds, 10) : parseDurationSec(extractText(r.lengthText));
                const thumbs = (r.thumbnail && r.thumbnail.thumbnails) || (r.thumbnails && r.thumbnails[0] && r.thumbnails[0].thumbnails);
                const cover = (Array.isArray(thumbs) && thumbs.length > 0) ? thumbs[thumbs.length - 1].url : '';
                tracks.push({ videoId, title, artist, duration, cover });
              }
            }
            if (Array.isArray(node)) {
              for (const item of node) walk(item, visited);
            } else {
              for (const k of Object.keys(node)) walk(node[k], visited);
            }
          }
          walk(root);
          return tracks;
        }

        function extractPlaylistsGeneric(root) {
          const playlists = [];
          const seenIds = new Set();
          function walk(node, visited = new Set()) {
            if (!node || typeof node !== 'object') return;
            if (visited.has(node)) return;
            visited.add(node);
            if (node.musicTwoRowItemRenderer) {
              const r = node.musicTwoRowItemRenderer;
              const title = extractText(r.title);
              let browseId = r.navigationEndpoint && r.navigationEndpoint.browseEndpoint && r.navigationEndpoint.browseEndpoint.browseId;
              if (!browseId) {
                const findBrowse = (obj) => {
                  if (!obj || typeof obj !== 'object') return null;
                  if (obj.browseEndpoint && typeof obj.browseEndpoint.browseId === 'string') return obj.browseEndpoint.browseId;
                  for (const k of Object.keys(obj)) {
                    const b = findBrowse(obj[k]);
                    if (b) return b;
                  }
                  return null;
                };
                browseId = findBrowse(r);
              }
              if (browseId && !seenIds.has(browseId) && (browseId.startsWith('VL') || browseId.startsWith('PL') || browseId.startsWith('MPREb_') || browseId.includes('playlist') || browseId.startsWith('RD'))) {
                seenIds.add(browseId);
                const thumbs = r.thumbnailRenderer && r.thumbnailRenderer.musicThumbnailRenderer && r.thumbnailRenderer.musicThumbnailRenderer.thumbnail && r.thumbnailRenderer.musicThumbnailRenderer.thumbnail.thumbnails;
                const cover = (Array.isArray(thumbs) && thumbs.length > 0) ? thumbs[thumbs.length - 1].url : '';
                playlists.push({ id: browseId, name: title || 'Playlist', cover });
              }
            } else if (node.gridPlaylistRenderer || node.playlistRenderer || node.compactPlaylistRenderer) {
              const r = node.gridPlaylistRenderer || node.playlistRenderer || node.compactPlaylistRenderer;
              const id = r.playlistId || (r.navigationEndpoint && r.navigationEndpoint.browseEndpoint && r.navigationEndpoint.browseEndpoint.browseId);
              const title = extractText(r.title);
              if (id && !seenIds.has(id)) {
                seenIds.add(id);
                const thumbs = (r.thumbnail && r.thumbnail.thumbnails) || (r.thumbnails && r.thumbnails[0] && r.thumbnails[0].thumbnails);
                const cover = (Array.isArray(thumbs) && thumbs.length > 0) ? thumbs[thumbs.length - 1].url : '';
                playlists.push({ id, name: title || 'Playlist', cover });
              }
            }
            if (Array.isArray(node)) {
              for (const item of node) walk(item, visited);
            } else {
              for (const k of Object.keys(node)) walk(node[k], visited);
            }
          }
          walk(root);
          return playlists;
        }

        async function fetchInnertube(browseId, continuationToken = null) {
          const ts = Math.floor(Date.now() / 1000);
          const hash = crypto.createHash('sha1').update(`${ts} ${sapisid} ${origin}`).digest('hex');
          const headers = {
            'Authorization': `SAPISIDHASH ${ts}_${hash}`,
            'Content-Type': 'application/json',
            'Origin': origin,
            'Referer': `${origin}/`,
            'X-Origin': origin,
            'X-Goog-AuthUser': '0'
          };
          const body = {
            context: {
              client: {
                clientName,
                clientVersion,
                hl: 'en'
              }
            }
          };
          let targetUrl = browseUrl;
          if (continuationToken) {
            body.continuation = continuationToken;
            targetUrl = `${browseUrl}&continuation=${encodeURIComponent(continuationToken)}`;
          } else if (browseId) {
            body.browseId = browseId;
          }
          const res = await s.fetch(targetUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
          });
          if (!res.ok) {
            throw new Error(`Innertube request failed: ${res.status}`);
          }
          return await res.json();
        }

        async function fetchAllTracks(browseId) {
          let initial = await fetchInnertube(browseId);
          let tracks = extractTracksGeneric(initial);
          let token = findContinuationToken(initial);
          let safety = 0;
          while (token && safety < 30) {
            safety++;
            const contData = await fetchInnertube(null, token);
            const newTracks = extractTracksGeneric(contData);
            if (!newTracks.length) break;
            tracks = tracks.concat(newTracks);
            const nextToken = findContinuationToken(contData);
            if (!nextToken || nextToken === token) break;
            token = nextToken;
          }
          return tracks;
        }

        async function fetchAllPlaylists(browseId) {
          let initial = await fetchInnertube(browseId);
          let playlists = extractPlaylistsGeneric(initial);
          let token = findContinuationToken(initial);
          let safety = 0;
          while (token && safety < 20) {
            safety++;
            const contData = await fetchInnertube(null, token);
            const newPlaylists = extractPlaylistsGeneric(contData);
            if (!newPlaylists.length) break;
            playlists = playlists.concat(newPlaylists);
            const nextToken = findContinuationToken(contData);
            if (!nextToken || nextToken === token) break;
            token = nextToken;
          }
          return playlists;
        }

        try {
          let likes = [];
          if (doLikes) {
            const rawLikes = await fetchAllTracks(likedBrowseId);
            likes = rawLikes.map(t => ({
              title: t.title,
              artist: t.artist,
              duration: t.duration,
              id: t.videoId,
              url: `https://www.youtube.com/watch?v=${t.videoId}`,
              platform,
              thumbnail: t.cover,
              cover: t.cover
            }));
          }

          let playlists = [];
          if (doPlaylists) {
            const rawPlaylists = await fetchAllPlaylists(playlistsBrowseId);
            for (const pl of rawPlaylists) {
              try {
                const plBrowseId = pl.id.startsWith('VL') ? pl.id : `VL${pl.id}`;
                const plTracks = await fetchAllTracks(plBrowseId);
                playlists.push({
                  id: pl.id,
                  name: pl.name,
                  cover: pl.cover,
                  tracks: plTracks.map(t => ({
                    title: t.title,
                    artist: t.artist,
                    duration: t.duration,
                    id: t.videoId,
                    url: `https://www.youtube.com/watch?v=${t.videoId}`,
                    platform,
                    thumbnail: t.cover,
                    cover: t.cover
                  }))
                });
              } catch (e) {
                playlists.push({
                  id: pl.id,
                  name: pl.name,
                  cover: pl.cover,
                  tracks: []
                });
              }
            }
          }

          return { success: true, likes, playlists };
        } catch (err) {
          return { success: false, error: (err && err.message) ? err.message : 'Failed to fetch library' };
        }
      });


  return {
    exportYoutubeCookiesToDisk,
    hasValidYtCookiesFile,
    YT_LOGOUT_FLAG
  };
}

module.exports = { registerYouTubeAuthIPC };
