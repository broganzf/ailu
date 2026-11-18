"use strict";

const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('../../shared/platform');

let getActivePort = () => 38472;
let webAdapter = null;

const SPOTIFY_PATHFINDER_URL = 'https://api-partner.spotify.com/pathfinder/v1/query';
const DEFAULT_PATHFINDER_HASHES = {
  profileAttributes: '08ffb4730af3746e04a8301396f20875dbbce10c75243803091a9274eacc8ac0',
  libraryV3: '390c78e5b951029bad359785e69b07b536a509c581cbcd0aded5e5067f187455',
  fetchLibraryTracks: '087278b20b743578a6262c2b0b4bcd20d879c503cc359a2285baf083ef944240',
  fetchPlaylist: '21ea11a6ac75a5f3e01fd365d29c18e0a4a8b7dc09f89bbb5d73910190c6acaf',
  fetchPlaylistContents: '130589ef0ac5ffc096b08ab11c031292812f91620665af1a339112ca3016c5c1'
};
let pathfinderHashes = { ...DEFAULT_PATHFINDER_HASHES };

function getWebAdapter() {
  return webAdapter || global.__ailuSpotifyWebAdapter || null;
}

function registerSpotifyWebAdapter(adapter) {
  webAdapter = adapter || null;
}

function getDataDir() {
  return process.env.AILU_DATA_DIR || DATA_DIR;
}

const SPOTIFY_SCOPES = 'user-library-read playlist-read-private playlist-read-collaborative';
const EMPTY_AUTH = () => ({
  mode: '',
  verifier: '',
  state: '',
  clientId: '',
  token: '',
  clientToken: '',
  refreshToken: '',
  expiresAt: 0,
  user: null
});

let spotifyAuth = EMPTY_AUTH();
let spotifyAuthError = '';
let spotifyAuthLoaded = false;

let spotifyRefreshPromise = null;
function getSpotifyAuthPath() { return path.join(getDataDir(), 'spotify-auth.enc'); }
const spotifySafeStorage = process.versions.electron ? require('electron').safeStorage : null;

function canStoreSpotifyAuth() {
  return spotifySafeStorage?.isEncryptionAvailable() &&
    (process.platform !== 'linux' || spotifySafeStorage.getSelectedStorageBackend() !== 'basic_text');
}

function loadSpotifyAuth() {
  if (spotifyAuthLoaded) return;
  if (!canStoreSpotifyAuth()) return;
  spotifyAuthLoaded = true;
  try {
    const saved = JSON.parse(spotifySafeStorage.decryptString(fs.readFileSync(getSpotifyAuthPath())));
    if (saved && saved.mode === 'web') {
      if (saved.pathfinderHashes && typeof saved.pathfinderHashes === 'object') {
        pathfinderHashes = { ...pathfinderHashes, ...saved.pathfinderHashes };
      }
      spotifyAuth = {
        ...spotifyAuth,
        mode: 'web',
        user: saved.user && typeof saved.user === 'object' ? saved.user : null
      };
    } else if (/^[a-f0-9]{32}$/i.test(saved?.clientId) && typeof saved?.refreshToken === 'string' && saved.refreshToken) {
      spotifyAuth = {
        ...spotifyAuth,
        mode: 'pkce',
        clientId: saved.clientId,
        refreshToken: saved.refreshToken
      };
    }
  } catch (e) {
    if (e.code !== 'ENOENT') spotifyAuthError = 'Stored Spotify login could not be read. Please connect again.';
  }
}

function saveSpotifyAuth() {
  if (!canStoreSpotifyAuth()) return false;
  const tmp = `${getSpotifyAuthPath()}.tmp`;
  try {
    fs.mkdirSync(getDataDir(), { recursive: true });
    const payload = spotifyAuth.mode === 'web'
      ? { mode: 'web', user: spotifyAuth.user || null, pathfinderHashes }
      : { clientId: spotifyAuth.clientId, refreshToken: spotifyAuth.refreshToken };
    fs.writeFileSync(tmp, spotifySafeStorage.encryptString(JSON.stringify(payload)), { mode: 0o600 });
    fs.renameSync(tmp, getSpotifyAuthPath());
    return true;
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch (_) {}
    return false;
  }
}

function clearStoredSpotifyAuth() {
  fs.rmSync(getSpotifyAuthPath(), { force: true });
}

function setSpotifyWebSession(sessionData = {}) {
  const token = typeof sessionData.token === 'string' ? sessionData.token.trim() : '';
  if (!token) return false;
  if (sessionData.pathfinderHashes && typeof sessionData.pathfinderHashes === 'object') {
    pathfinderHashes = { ...pathfinderHashes, ...sessionData.pathfinderHashes };
  }
  spotifyAuthLoaded = true;
  spotifyAuth = {
    ...EMPTY_AUTH(),
    mode: 'web',
    token,
    clientToken: typeof sessionData.clientToken === 'string' ? sessionData.clientToken.trim() : '',
    expiresAt: Number.isFinite(sessionData.expiresAt) && sessionData.expiresAt > Date.now()
      ? sessionData.expiresAt
      : Date.now() + 50 * 60 * 1000,
    user: sessionData.user && typeof sessionData.user === 'object' ? sessionData.user : spotifyAuth.user
  };
  spotifyAuthError = '';
  saveSpotifyAuth();
  return true;
}

function clearSpotifyWebSessionState() {
  try { clearStoredSpotifyAuth(); } catch (_) {}
  spotifyAuth = EMPTY_AUTH();
  spotifyAuthError = '';
}

function getSpotifyRedirectUri() {
  const port = getActivePort();
  return `http://127.0.0.1:${port}/api/spotify-callback`;
}

function requestSpotifyToken(params) {
  return new Promise((resolve, reject) => {
    const postData = new URLSearchParams(params).toString();

    const req = https.request('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 15000
    }, (resp) => {
      let body = '';
      resp.on('data', c => body += c);
      resp.on('end', () => {
        try {
          const data = JSON.parse(body);
          resolve({ status: resp.statusCode, data });
        } catch (e) {
          resolve({ status: resp.statusCode, error: e });
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Token exchange timed out')); });
    req.write(postData);
    req.end();
  });
}

async function getSpotifyAccessToken(forceRefresh = false) {
  loadSpotifyAuth();
  if (!forceRefresh && spotifyAuth.token && (!spotifyAuth.expiresAt || Date.now() < spotifyAuth.expiresAt - 60000)) {
    return spotifyAuth.token;
  }

  if (spotifyAuth.mode === 'web' && !spotifyAuth.refreshToken) {
    if (!spotifyRefreshPromise) {
      spotifyRefreshPromise = (async () => {
        const adapter = getWebAdapter();
        if (!adapter || typeof adapter.refreshWebToken !== 'function') {
          spotifyAuth.token = '';
          spotifyAuth.mode = '';
          spotifyAuth.expiresAt = 0;
          try { clearStoredSpotifyAuth(); } catch (_) {}
          throw new Error('Spotify session expired. Connect your account again.');
        }
        try {
          const refreshed = await adapter.refreshWebToken();
          if (!refreshed || typeof refreshed.token !== 'string' || !refreshed.token) {
            throw new Error('Spotify session expired. Connect your account again.');
          }
          if (refreshed.pathfinderHashes && typeof refreshed.pathfinderHashes === 'object') {
            pathfinderHashes = { ...pathfinderHashes, ...refreshed.pathfinderHashes };
          }
          spotifyAuth.mode = 'web';
          spotifyAuth.token = refreshed.token;
          if (typeof refreshed.clientToken === 'string') spotifyAuth.clientToken = refreshed.clientToken;
          spotifyAuth.expiresAt = Number.isFinite(refreshed.expiresAt) && refreshed.expiresAt > Date.now()
            ? refreshed.expiresAt
            : Date.now() + 50 * 60 * 1000;
          if (refreshed.user && typeof refreshed.user === 'object') {
            spotifyAuth.user = refreshed.user;
          }
          spotifyAuthError = '';
          saveSpotifyAuth();
          return spotifyAuth.token;
        } catch (err) {
          if (/expired|sign in again/i.test(err?.message || '')) {
            spotifyAuth.token = '';
            spotifyAuth.mode = '';
            spotifyAuth.expiresAt = 0;
            try { clearStoredSpotifyAuth(); } catch (_) {}
          }
          throw err;
        }
      })().finally(() => { spotifyRefreshPromise = null; });
    }
    return spotifyRefreshPromise;
  }

  if (!spotifyAuth.refreshToken) throw new Error('Spotify session expired. Connect your account again.');
  if (!spotifyRefreshPromise) {
    spotifyRefreshPromise = (async () => {
      const session = spotifyAuth;
      let result;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          result = await requestSpotifyToken({ grant_type: 'refresh_token', refresh_token: session.refreshToken, client_id: session.clientId });
        } catch (err) {
          result = undefined;
          if (attempt === 2) throw err;
        }
        if (result && result.status !== 429 && result.status < 500) break;
        if (attempt < 2) await new Promise(r => setTimeout(r, 250 * (attempt + 1)));
      }
      if (spotifyAuth !== session) throw new Error('Spotify session changed. Try again.');
      if (result.data?.error === 'invalid_grant') {
        spotifyAuth.token = '';
        spotifyAuth.refreshToken = '';
        spotifyAuth.expiresAt = 0;
        clearStoredSpotifyAuth();
        throw new Error('Spotify login expired. Connect your account again.');
      }
      if (result.status !== 200 || typeof result.data?.access_token !== 'string' || !result.data.access_token || !Number.isFinite(result.data.expires_in) || result.data.expires_in <= 0) {
        throw new Error(`Spotify token refresh failed (HTTP ${result.status}). Try again later.`);
      }
      spotifyAuth.token = result.data.access_token;
      spotifyAuth.expiresAt = Date.now() + result.data.expires_in * 1000;
      spotifyAuthError = '';
      if (typeof result.data.refresh_token === 'string' && result.data.refresh_token) {
        spotifyAuth.refreshToken = result.data.refresh_token;
        if (!saveSpotifyAuth()) spotifyAuthError = 'Spotify login could not be saved securely; reconnect after restarting Ailu.';
      }
      return spotifyAuth.token;
    })().finally(() => { spotifyRefreshPromise = null; });
  }
  return spotifyRefreshPromise;
}

function spotifyApiGet(requestUrl, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(requestUrl);
    if (u.protocol !== 'https:' || u.hostname !== 'api.spotify.com') return reject(new Error('Invalid Spotify API URL'));
    const headers = {
      'Authorization': `Bearer ${token}`,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    };
    if (spotifyAuth.mode === 'web' && spotifyAuth.clientToken) {
      headers['client-token'] = spotifyAuth.clientToken;
    }
    const req = https.get(u, {
      headers,
      timeout: 15000
    }, (resp) => {
      let body = '';
      resp.on('data', c => body += c);
      resp.on('end', () => {
        resolve({ status: resp.statusCode, headers: resp.headers, body });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Spotify API timed out')); });
  });
}

async function spotifyGetWithRetry(requestUrl) {
  let token = await getSpotifyAccessToken();
  let resp = await spotifyApiGet(requestUrl, token);
  if (resp.status === 401 && (spotifyAuth.refreshToken || spotifyAuth.mode === 'web')) {
    token = await getSpotifyAccessToken(true);
    resp = await spotifyApiGet(requestUrl, token);
  }
  for (let attempt = 0; resp.status === 429 && attempt < 3; attempt++) {
    const retryAfter = spotifyRetryAfterSeconds(resp);
    if (retryAfter > 30) return resp;
    await new Promise(r => setTimeout(r, retryAfter * 1000));
    resp = await spotifyApiGet(requestUrl, token);
  }
  return resp;
}

function spotifyRetryAfterSeconds(resp) {
  const raw = resp.headers?.['retry-after'];
  const seconds = Number(raw);
  if (raw !== undefined && Number.isFinite(seconds) && seconds >= 0) return seconds;
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, (date - Date.now()) / 1000) : 1;
}

function spotifyApiFailure(resp, endpoint) {
  let detail = '';
  try {
    const error = JSON.parse(resp.body).error;
    detail = typeof error === 'string' ? error : (error?.message || '');
  } catch (e) {}
  const failure = new Error(resp.status === 429
    ? 'Spotify rate limited the request. Try again later.'
    : `Spotify ${endpoint} returned HTTP ${resp.status}${detail ? `: ${detail}` : ''}`);
  failure.status = resp.status;
  return failure;
}

function rawPathfinderPost(token, clientToken, operationName, sha256Hash, variables) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      variables,
      operationName,
      extensions: {
        persistedQuery: {
          version: 1,
          sha256Hash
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
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Content-Length': Buffer.byteLength(payload)
    };
    if (clientToken) headers['client-token'] = clientToken;

    const req = https.request(SPOTIFY_PATHFINDER_URL, {
      method: 'POST',
      headers,
      timeout: 15000
    }, (resp) => {
      let body = '';
      resp.on('data', (c) => { body += c; });
      resp.on('end', () => {
        resolve({ status: resp.statusCode, headers: resp.headers, body });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      try { req.destroy(); } catch (_) {}
      reject(new Error('Spotify Pathfinder request timed out'));
    });
    req.write(payload);
    req.end();
  });
}

async function spotifyPathfinderQuery(operationName, variables = {}) {
  let token = await getSpotifyAccessToken();
  const getHash = () => pathfinderHashes[operationName] || DEFAULT_PATHFINDER_HASHES[operationName];

  let resp = await rawPathfinderPost(token, spotifyAuth.clientToken, operationName, getHash(), variables);
  if (resp.status === 401 && spotifyAuth.mode === 'web') {
    token = await getSpotifyAccessToken(true);
    resp = await rawPathfinderPost(token, spotifyAuth.clientToken, operationName, getHash(), variables);
  }
  for (let attempt = 0; resp.status === 429 && attempt < 2; attempt++) {
    const retryAfter = spotifyRetryAfterSeconds(resp);
    if (retryAfter > 15) break;
    await new Promise(r => setTimeout(r, Math.max(400, retryAfter * 1000)));
    resp = await rawPathfinderPost(token, spotifyAuth.clientToken, operationName, getHash(), variables);
  }
  if (resp.status < 200 || resp.status >= 300) {
    throw spotifyApiFailure(resp, operationName);
  }

  let parsed = JSON.parse(resp.body);
  if (Array.isArray(parsed?.errors) && parsed.errors.some(e => /PersistedQueryNotFound/i.test(e?.message || ''))) {
    const adapter = getWebAdapter();
    if (adapter && typeof adapter.discoverPathfinderHashes === 'function') {
      const updated = await adapter.discoverPathfinderHashes();
      if (updated && typeof updated === 'object') {
        pathfinderHashes = { ...pathfinderHashes, ...updated };
        saveSpotifyAuth();
      }
      token = await getSpotifyAccessToken();
      resp = await rawPathfinderPost(token, spotifyAuth.clientToken, operationName, getHash(), variables);
      if (resp.status >= 200 && resp.status < 300) {
        parsed = JSON.parse(resp.body);
      }
    }
  }
  if (Array.isArray(parsed?.errors) && parsed.errors.some(e => /User is not authorized/i.test(e?.message || '')) && !parsed?.data?.me) {
    token = await getSpotifyAccessToken(true);
    resp = await rawPathfinderPost(token, spotifyAuth.clientToken, operationName, getHash(), variables);
    if (resp.status >= 200 && resp.status < 300) {
      parsed = JSON.parse(resp.body);
    }
  }
  return parsed;
}

function extractSpotifyEntityId(uriOrId, expectedType = 'track') {
  const raw = typeof uriOrId === 'string' ? uriOrId.trim() : '';
  if (/^[A-Za-z0-9]{22}$/.test(raw)) return raw;
  const re = new RegExp(`^spotify:${expectedType}:([A-Za-z0-9]{22})$`, 'i');
  const m = raw.match(re);
  return m ? m[1] : '';
}

function extractSpotifyTrackId(t) {
  return extractSpotifyEntityId(t?.id || t?.uri || t?._uri, 'track');
}

function pickBestSpotifyImageUrl(sources) {
  if (!Array.isArray(sources) || sources.length === 0) return '';
  let best = sources[0];
  for (const s of sources) {
    if (s && s.url && ((s.width || 0) >= (best?.width || 0))) {
      best = s;
    }
  }
  return best?.url ? String(best.url) : '';
}

function normalizePathfinderTrackNode(trackWrapperOrData, fallbackUri = '') {
  const t = trackWrapperOrData?.data || trackWrapperOrData;
  if (!t || (t.__typename && t.__typename !== 'Track')) return null;
  if (t.isLocal || t.is_local) return null;
  const title = String(t.name || '').trim();
  if (!title) return null;

  const artistItems = Array.isArray(t.artists?.items) && t.artists.items.length > 0
    ? t.artists.items
    : (Array.isArray(t.albumOfTrack?.artists?.items) ? t.albumOfTrack.artists.items : []);
  const artistNames = artistItems
    .map(a => a?.profile?.name || a?.name || '')
    .filter(Boolean);
  const artist = artistNames[0] || '';
  const album = String(t.albumOfTrack?.name || t.album?.name || '').trim();
  const thumbnail = pickBestSpotifyImageUrl(t.albumOfTrack?.coverArt?.sources || t.album?.images || []);
  const durMs = t.duration?.totalMilliseconds || t.trackDuration?.totalMilliseconds || t.duration_ms || 0;
  const duration = durMs > 0 ? Math.round(durMs / 1000) : undefined;
  const explicit = Boolean(
    t.explicit ||
    t.contentRating?.label === 'EXPLICIT' ||
    t.contentRating?.label === '19_PLUS'
  );
  const spotifyId = extractSpotifyEntityId(t.uri || t.id || fallbackUri, 'track');

  const normalized = {
    title,
    artist,
    album,
    thumbnail,
    explicit,
    duration
  };
  if (spotifyId) {
    normalized.id = spotifyId;
    normalized.spotifyId = spotifyId;
    normalized.spotifyUrl = `https://open.spotify.com/track/${spotifyId}`;
  }
  return normalized;
}

function normalizeSpotifyApiTrack(t) {
  if (!t || t.is_local || t.type === 'episode') return null;
  const title = (t.name || '').trim();
  if (!title) return null;
  const artist = (Array.isArray(t.artists) && t.artists[0]?.name) || '';
  const album = (t.album?.name || '').trim();
  const thumbnail = (Array.isArray(t.album?.images) && t.album.images[0]?.url) || '';
  const duration = t.duration_ms ? Math.round(t.duration_ms / 1000) : undefined;
  const spotifyId = extractSpotifyTrackId(t);
  const normalized = {
    title,
    artist,
    album,
    thumbnail,
    explicit: Boolean(t.explicit),
    duration
  };
  if (spotifyId) {
    normalized.id = spotifyId;
    normalized.spotifyId = spotifyId;
    normalized.spotifyUrl = `https://open.spotify.com/track/${spotifyId}`;
  }
  return normalized;
}

async function fetchPlaylistViaPathfinderAuth(playlistId) {
  const uri = `spotify:playlist:${playlistId}`;
  const first = await spotifyPathfinderQuery('fetchPlaylist', {
    uri,
    offset: 0,
    limit: 100,
    enableWatchFeedEntrypoint: false
  });
  const plV2 = first?.data?.playlistV2;
  const content = plV2?.content;
  if (!plV2 || !content || !Array.isArray(content.items)) {
    throw new Error('Playlist unavailable via Pathfinder');
  }
  const name = String(plV2.name || 'Spotify Playlist');
  const snapshotId = typeof plV2.revisionId === 'string' ? plV2.revisionId : '';
  const imgSources = plV2.images?.items?.[0]?.sources || plV2.visualIdentity?.squareCoverImage?.image?.data?.sources || [];
  const cover = pickBestSpotifyImageUrl(imgSources);
  const total = Number(content.totalCount) || content.items.length;

  const rawItems = content.items.slice();
  let offset = rawItems.length;
  let guard = 0;
  while (offset < total && guard++ < 50) {
    const page = await spotifyPathfinderQuery('fetchPlaylist', {
      uri,
      offset,
      limit: 100,
      enableWatchFeedEntrypoint: false
    });
    const pageItems = page?.data?.playlistV2?.content?.items;
    if (!Array.isArray(pageItems) || pageItems.length === 0) break;
    rawItems.push(...pageItems);
    offset += pageItems.length;
  }

  const tracks = [];
  for (const it of rawItems) {
    const wrapper = it?.itemV2 || it?.item;
    const norm = normalizePathfinderTrackNode(wrapper, wrapper?._uri || wrapper?.uri || '');
    if (norm) {
      norm.cover = norm.thumbnail || '';
      tracks.push(norm);
    }
  }
  return {
    success: true,
    id: playlistId,
    name,
    snapshotId,
    cover,
    tracks,
    total: tracks.length
  };
}

async function mapConcurrent(items, concurrency, mapper) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await mapper(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

async function handleWebSessionPathfinderLibrary(wantLikes, wantPlaylists, knownSnapshots, knownLikeSet) {
  const likes = [];
  const playlists = [];
  const skippedPlaylists = [];
  let unchangedPlaylistsCount = 0;

  if (wantLikes) {
    let offset = 0;
    const limit = 50;
    let consecutiveKnownLikes = 0;
    likesLoop: while (likes.length < 5000) {
      const gql = await spotifyPathfinderQuery('fetchLibraryTracks', { offset, limit });
      const trackPage = gql?.data?.me?.library?.tracks;
      if (!trackPage || !Array.isArray(trackPage.items)) {
        throw new Error('Could not read Liked Songs from Spotify session');
      }
      const pageItems = trackPage.items;
      if (pageItems.length === 0) break;
      for (const entry of pageItems) {
        const trackRef = entry?.track;
        const normalized = normalizePathfinderTrackNode(trackRef?.data || trackRef, trackRef?._uri || trackRef?.uri || '');
        if (!normalized) continue;
        if (knownLikeSet && normalized.spotifyId && knownLikeSet.has(normalized.spotifyId)) {
          consecutiveKnownLikes++;
          if (consecutiveKnownLikes >= 5) break likesLoop;
          continue;
        }
        consecutiveKnownLikes = 0;
        likes.push(normalized);
        if (likes.length >= 5000) break likesLoop;
      }
      offset += pageItems.length;
      const totalCount = Number(trackPage.totalCount) || 0;
      if (offset >= totalCount || pageItems.length < limit) break;
    }
  }

  if (wantPlaylists) {
    const userPlaylists = [];
    let offset = 0;
    const limit = 50;
    while (userPlaylists.length < 500) {
      const gql = await spotifyPathfinderQuery('libraryV3', {
        filters: ['Playlists'],
        order: null,
        textFilter: '',
        features: ['LIKED_SONGS', 'YOUR_EPISODES_V2', 'PRERELEASES', 'EVENTS'],
        limit,
        offset,
        flatten: true,
        expandedFolders: [],
        folderUri: null,
        includeFoldersWhenFlattening: false
      });
      const libPage = gql?.data?.me?.libraryV3;
      if (!libPage || !Array.isArray(libPage.items)) {
        throw new Error('Could not read playlists from Spotify session');
      }
      const pageItems = libPage.items;
      if (pageItems.length === 0) break;
      for (const entry of pageItems) {
        const item = entry?.item;
        const plData = item?.data;
        if (item?.__typename !== 'PlaylistResponseWrapper' || plData?.__typename !== 'Playlist') continue;
        const plId = extractSpotifyEntityId(plData.uri || item._uri || '', 'playlist');
        if (!plId || !plData.name) continue;
        const cover = pickBestSpotifyImageUrl(plData.images?.items?.[0]?.sources || []);
        userPlaylists.push({
          id: plId,
          name: String(plData.name),
          snapshotId: typeof plData.revisionId === 'string' ? plData.revisionId : '',
          cover
        });
      }
      offset += pageItems.length;
      const totalCount = Number(libPage.totalCount) || 0;
      if (offset >= totalCount || pageItems.length < limit) break;
    }

    // Fetch changed playlists in parallel (concurrency = 5) while instantly skipping unchanged ones
    const resolvedPlaylists = await mapConcurrent(userPlaylists, 5, async (pl) => {
      if (knownSnapshots && pl.snapshotId && knownSnapshots[pl.id] === pl.snapshotId) {
        unchangedPlaylistsCount++;
        return {
          id: pl.id,
          name: pl.name,
          snapshotId: pl.snapshotId,
          cover: pl.cover,
          unchanged: true,
          tracks: []
        };
      }
      try {
        const fetched = await fetchPlaylistViaPathfinderAuth(pl.id);
        return {
          id: pl.id,
          name: pl.name || fetched.name,
          snapshotId: pl.snapshotId || fetched.snapshotId || '',
          cover: pl.cover || fetched.cover || '',
          tracks: fetched.tracks
        };
      } catch (err) {
        skippedPlaylists.push({ name: pl.name, error: err?.message || 'Unavailable' });
        return null;
      }
    });

    for (const item of resolvedPlaylists) {
      if (item) playlists.push(item);
    }
  }

  return {
    success: true,
    partial: skippedPlaylists.length > 0,
    unchangedPlaylistsCount,
    likes,
    playlists,
    skippedPlaylists
  };
}

function readJsonRequestBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      body += chunk;
      if (body.length > maxBytes) {
        aborted = true;
        const err = new Error('Payload too large');
        err.status = 413;
        req.resume();
        reject(err);
      }
    });
    req.on('end', () => {
      if (aborted) return;
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (_) {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

async function handleSpotifyLibrary(req, res, query, syncOptions = {}) {
  loadSpotifyAuth();
  if (!spotifyAuth.token && !spotifyAuth.refreshToken && spotifyAuth.mode !== 'web') {
    const adapter = getWebAdapter();
    if (adapter && typeof adapter.hasWebSessionCookie === 'function') {
      try {
        if (await adapter.hasWebSessionCookie()) spotifyAuth.mode = 'web';
      } catch (_) {}
    }
  }
  if (!spotifyAuth.token && !spotifyAuth.refreshToken && spotifyAuth.mode !== 'web') {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, error: 'Unauthorized' }));
  }

  const wantLikes = syncOptions.likes !== undefined
    ? Boolean(syncOptions.likes)
    : (query.likes === '1' || query.likes === 'true');
  const wantPlaylists = syncOptions.playlists !== undefined
    ? Boolean(syncOptions.playlists)
    : (query.playlists === '1' || query.playlists === 'true');

  const knownSnapshots = (syncOptions.knownSnapshots && typeof syncOptions.knownSnapshots === 'object')
    ? syncOptions.knownSnapshots
    : null;
  const knownLikeSet = Array.isArray(syncOptions.knownLikeIds) && syncOptions.knownLikeIds.length > 0
    ? new Set(syncOptions.knownLikeIds.filter(id => typeof id === 'string' && id))
    : null;

  try {
    if (spotifyAuth.mode === 'web' && !spotifyAuth.refreshToken) {
      const payload = await handleWebSessionPathfinderLibrary(wantLikes, wantPlaylists, knownSnapshots, knownLikeSet);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
      return true;
    }

    let likes = [];
    let playlists = [];
    let unchangedPlaylistsCount = 0;
    const skippedPlaylists = [];

    if (wantLikes) {
      let nextUrl = 'https://api.spotify.com/v1/me/tracks?limit=50';
      let consecutiveKnownLikes = 0;
      likesPageLoop: while (nextUrl && likes.length < 5000) {
        const resp = await spotifyGetWithRetry(nextUrl);
        if (resp.status < 200 || resp.status >= 300) throw spotifyApiFailure(resp, 'saved tracks');
        const data = JSON.parse(resp.body);
        if (!Array.isArray(data.items)) throw new Error('Invalid Spotify saved tracks response');
        const items = data.items;
        for (const it of items) {
          const t = it?.item || it?.track;
          const normalized = normalizeSpotifyApiTrack(t);
          if (!normalized) continue;
          if (knownLikeSet && normalized.spotifyId && knownLikeSet.has(normalized.spotifyId)) {
            consecutiveKnownLikes++;
            if (consecutiveKnownLikes >= 5) {
              break likesPageLoop;
            }
            continue;
          }
          consecutiveKnownLikes = 0;
          likes.push(normalized);
          if (likes.length >= 5000) break likesPageLoop;
        }
        nextUrl = data.next || null;
      }
    }

    if (wantPlaylists) {
      let userPlaylists = [];
      let plNext = 'https://api.spotify.com/v1/me/playlists?limit=50';
      while (plNext) {
        const resp = await spotifyGetWithRetry(plNext);
        if (resp.status < 200 || resp.status >= 300) throw spotifyApiFailure(resp, 'playlists');
        const data = JSON.parse(resp.body);
        if (!Array.isArray(data.items)) throw new Error('Invalid Spotify playlists response');
        const items = data.items;
        for (const pl of items) {
          if (pl && pl.id && pl.name) {
            userPlaylists.push({
              id: String(pl.id),
              name: String(pl.name),
              snapshotId: typeof pl.snapshot_id === 'string' ? pl.snapshot_id : '',
              cover: (Array.isArray(pl.images) && pl.images[0]?.url) ? String(pl.images[0].url) : ''
            });
          }
        }
        plNext = data.next || null;
      }

      playlistLoop: for (const pl of userPlaylists) {
        if (knownSnapshots && pl.snapshotId && knownSnapshots[pl.id] === pl.snapshotId) {
          unchangedPlaylistsCount++;
          playlists.push({
            id: pl.id,
            name: pl.name,
            snapshotId: pl.snapshotId,
            cover: pl.cover,
            unchanged: true,
            tracks: []
          });
          continue;
        }

        const plTracks = [];
        let itemUrl = `https://api.spotify.com/v1/playlists/${encodeURIComponent(pl.id)}/items?limit=50`;
        let resp = await spotifyGetWithRetry(itemUrl);
        if (resp.status === 404 || resp.status === 400) {
          itemUrl = `https://api.spotify.com/v1/playlists/${encodeURIComponent(pl.id)}/tracks?limit=50`;
          resp = await spotifyGetWithRetry(itemUrl);
        }

        if (resp.status === 403) {
          skippedPlaylists.push({ name: pl.name, error: spotifyApiFailure(resp, `playlist items (${pl.name})`).message });
          continue;
        }
        if (resp.status < 200 || resp.status >= 300) throw spotifyApiFailure(resp, `playlist items (${pl.name})`);

        const pageData = JSON.parse(resp.body);
        if (!Array.isArray(pageData.items)) throw new Error(`Invalid Spotify playlist items (${pl.name}) response`);
        for (const it of pageData.items) {
          const normalized = normalizeSpotifyApiTrack(it?.item || it?.track);
          if (normalized) plTracks.push(normalized);
        }
        let trackNext = pageData.next || null;
        while (trackNext) {
          const nextResp = await spotifyGetWithRetry(trackNext);
          if (nextResp.status === 403) {
            skippedPlaylists.push({ name: pl.name, error: spotifyApiFailure(nextResp, `playlist items (${pl.name})`).message });
            continue playlistLoop;
          }
          if (nextResp.status < 200 || nextResp.status >= 300) throw spotifyApiFailure(nextResp, `playlist items (${pl.name})`);
          const nextData = JSON.parse(nextResp.body);
          if (!Array.isArray(nextData.items)) throw new Error(`Invalid Spotify playlist items (${pl.name}) response`);
          for (const it of nextData.items) {
            const normalized = normalizeSpotifyApiTrack(it?.item || it?.track);
            if (normalized) plTracks.push(normalized);
          }
          trackNext = nextData.next || null;
        }
        playlists.push({
          id: pl.id,
          name: pl.name,
          snapshotId: pl.snapshotId,
          cover: pl.cover,
          tracks: plTracks
        });
      }
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      partial: skippedPlaylists.length > 0,
      unchangedPlaylistsCount,
      likes,
      playlists,
      skippedPlaylists
    }));
    return true;
  } catch (err) {
    res.writeHead(err.status === 403 ? 403 : err.status === 429 ? 429 : 500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: err.message }));
    return true;
  }
}

async function handleSpotifyAuthRoute(req, res, parsedUrl) {
  if (parsedUrl.pathname === '/api/spotify-auth-start') {
    loadSpotifyAuth();
    spotifyAuthLoaded = true;
    const clientId = parsedUrl.query.clientId || '';
    if (!/^[a-f0-9]{32}$/i.test(clientId)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Invalid Client ID' }));
      return true;
    }
    const verifier = crypto.randomBytes(48).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const state = crypto.randomBytes(16).toString('hex');
    spotifyAuth = { ...EMPTY_AUTH(), mode: 'pkce', verifier, state, clientId };
    spotifyAuthError = '';
    const redirectUri = getSpotifyRedirectUri();
    const authUrl = `https://accounts.spotify.com/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&scope=${encodeURIComponent(SPOTIFY_SCOPES)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}&code_challenge_method=S256&code_challenge=${encodeURIComponent(challenge)}`;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, url: authUrl, redirectUri }));
    return true;
  }

  if (parsedUrl.pathname === '/api/spotify-callback') {
    const code = parsedUrl.query.code;
    const state = parsedUrl.query.state;
    const errParam = parsedUrl.query.error;
    if (!spotifyAuth.state || !state || state !== spotifyAuth.state) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body><p>Invalid Spotify login session.</p></body></html>');
      return true;
    }
    if (errParam || !code) {
      spotifyAuthError = errParam === 'access_denied' ? 'Spotify authorization was denied.' : 'Spotify login failed. Check the Client ID, allowed account and redirect URI.';
      spotifyAuth.state = '';
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body><p>Spotify login failed. Return to Ailu for details.</p></body></html>');
      return true;
    }
    const redirectUri = getSpotifyRedirectUri();
    try {
      const session = spotifyAuth;
      const tokenResult = await requestSpotifyToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: spotifyAuth.clientId, code_verifier: spotifyAuth.verifier });
      if (spotifyAuth !== session) {
        res.writeHead(409, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!DOCTYPE html><html><body><p>Spotify login session changed. Return to Ailu and try again.</p></body></html>');
        return true;
      }
      spotifyAuth.state = '';
      if (tokenResult.status >= 200 && tokenResult.status < 300 && typeof tokenResult.data?.access_token === 'string' && tokenResult.data.access_token) {
        spotifyAuth.mode = 'pkce';
        spotifyAuth.token = tokenResult.data.access_token;
        spotifyAuth.refreshToken = typeof tokenResult.data.refresh_token === 'string' ? tokenResult.data.refresh_token : '';
        spotifyAuth.expiresAt = Date.now() + (Number.isFinite(tokenResult.data.expires_in) && tokenResult.data.expires_in > 0 ? tokenResult.data.expires_in : 3600) * 1000;
        if (!spotifyAuth.refreshToken) spotifyAuthError = 'Spotify did not provide a refresh token; reconnect when this session expires.';
        else if (!saveSpotifyAuth()) spotifyAuthError = 'Spotify login could not be saved securely; reconnect after restarting Ailu.';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!DOCTYPE html><html><body><p>Ailu is connected to Spotify. You can close this tab.</p></body></html>');
        return true;
      } else {
        const reason = tokenResult.data?.error_description || tokenResult.data?.error || `HTTP ${tokenResult.status}`;
        spotifyAuthError = `Spotify token exchange failed: ${reason}`;
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!DOCTYPE html><html><body><p>Spotify login failed. Return to Ailu for details.</p></body></html>');
        return true;
      }
    } catch (err) {
      spotifyAuth.state = '';
      spotifyAuthError = `Could not reach Spotify: ${err.message}`;
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body><p>Spotify login failed. Return to Ailu for details.</p></body></html>');
      return true;
    }
  }

  if (parsedUrl.pathname === '/api/spotify-status') {
    loadSpotifyAuth();
    if (!spotifyAuth.token && !spotifyAuth.refreshToken && spotifyAuth.mode !== 'web') {
      const adapter = getWebAdapter();
      if (adapter && typeof adapter.hasWebSessionCookie === 'function') {
        try {
          if (await adapter.hasWebSessionCookie()) {
            spotifyAuth.mode = 'web';
          }
        } catch (_) {}
      }
    }
    if (spotifyAuth.refreshToken || spotifyAuth.mode === 'web') {
      try { await getSpotifyAccessToken(); }
      catch (e) { spotifyAuthError = e.message; }
    }
    const connected = Boolean(spotifyAuth.token && (!spotifyAuth.expiresAt || Date.now() < spotifyAuth.expiresAt));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      connected,
      mode: connected ? (spotifyAuth.mode || (spotifyAuth.refreshToken ? 'pkce' : 'web')) : '',
      user: connected ? (spotifyAuth.user || null) : null,
      error: spotifyAuthError
    }));
    return true;
  }

  if (parsedUrl.pathname === '/api/spotify-logout') {
    try { clearStoredSpotifyAuth(); }
    catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Could not remove saved Spotify login' }));
      return true;
    }
    const adapter = getWebAdapter();
    if (adapter && typeof adapter.clearWebSession === 'function') {
      try { await adapter.clearWebSession(); } catch (_) {}
    }
    spotifyAuth = EMPTY_AUTH();
    spotifyAuthError = '';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return true;
  }

  if (parsedUrl.pathname === '/api/spotify-library') {
    await handleSpotifyLibrary(req, res, parsedUrl.query);
    return true;
  }

  if (parsedUrl.pathname === '/api/spotify-library-sync' && req.method === 'POST') {
    try {
      const syncBody = await readJsonRequestBody(req);
      await handleSpotifyLibrary(req, res, parsedUrl.query, syncBody || {});
    } catch (err) {
      res.writeHead(err.status === 413 ? 413 : 400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: err.message || 'Invalid request body' }));
    }
    return true;
  }

  return false;
}

function initSpotifyAuthController(deps) {
  if (deps.getActivePort) getActivePort = deps.getActivePort;
  if (deps.webAdapter) webAdapter = deps.webAdapter;
}

module.exports = {
  initSpotifyAuthController,
  registerSpotifyWebAdapter,
  setSpotifyWebSession,
  clearSpotifyWebSessionState,
  fetchPlaylistViaPathfinderAuth,
  handleSpotifyAuthRoute,
  loadSpotifyAuth,
  saveSpotifyAuth,
  clearStoredSpotifyAuth,
  getSpotifyAccessToken,
  spotifyGetWithRetry,
  getSpotifyAuth: () => spotifyAuth,
  getSpotifyAuthError: () => spotifyAuthError,
  setSpotifyAuthLoaded: (v) => { spotifyAuthLoaded = v; }
};
