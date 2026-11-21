const http = require('http');
const https = require('https');
const keepAliveHttpsAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30000,
  maxSockets: 32,
  maxFreeSockets: 10,
  scheduling: 'lifo',
  timeout: 55000,
  family: 4
});
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');

const PORT = 38472;
let ACTIVE_PORT = PORT;
const { DATA_DIR, CACHE_DIR, CUSTOM_LYRICS_DIR, LYRICS_DIR, THUMBNAILS_DIR, METADATA_PATH, LIBRARY_DIR, LIBRARY_PATH, ytDlpCommand, resolveDownloadDir, defaultDownloadDir, resolveBinary, clearBinaryCache } = require('../shared/platform');
const artistController = require("./controllers/artist.controller");
const streamController = require("./controllers/stream.controller");
const { streamUrlCache, streamInfoInflight, evictStreamCache, fetchDirectYoutubeStreamServer, fetchDirectSoundCloudStreamServer, warmStreamingCredentialsAndSockets, isInteractiveResolveActive, refreshSoundCloudClientId, refreshServerScClientId, scoreImportedCandidate, handleStreamInfo } = streamController;
const { upgradeArtworkUrl, fetchArtistInfo } = artistController;
const YT_COOKIES_FILE = path.join(DATA_DIR, 'yt-cookies.txt');
const DEFAULTS_FILE = path.join(__dirname, '../renderer/defaults.json');

const ytAuthController = require('./controllers/yt-auth.controller');
const {
  hasYtLoginCookies,
  getYtAuthHeaders
} = ytAuthController;

ytAuthController.initYtServerAuthController({
  DATA_DIR,
  YT_COOKIES_FILE
});

const I18N_DIR = path.join(DATA_DIR, 'i18n');
if (!process.env.NODE_TEST_CONTEXT) {
  const i18nCleanTimer = setTimeout(async () => {
    try {
      await fs.promises.mkdir(I18N_DIR, { recursive: true });
      const files = await fs.promises.readdir(I18N_DIR);
      for (const f of files) {
        const p = path.join(I18N_DIR, f);
        try {
          const content = await fs.promises.readFile(p, 'utf8');
          if (content.includes('linux.do')) await fs.promises.unlink(p);
        } catch (_) {}
      }
    } catch (_) {}
  }, 4000);
  if (typeof i18nCleanTimer.unref === 'function') i18nCleanTimer.unref();
}

const logger = require('../shared/logger');
const { getSystemAudioOutputInfo } = require('../shared/audio-output');

let serverActiveProxy = '';

function checkProxyAlive(proxyUrl, timeoutMs = 1200) {
  return new Promise((resolve) => {
    if (!proxyUrl) return resolve(false);
    try {
      const u = new URL(proxyUrl.includes('://') ? proxyUrl : ('socks5://' + proxyUrl));
      const port = parseInt(u.port, 10);
      const host = u.hostname || '127.0.0.1';
      if (!port) return resolve(false);
      const sock = net.connect({ host, port, timeout: timeoutMs });
      let done = false;
      const finish = (ok) => { if (done) return; done = true; try { sock.destroy(); } catch (_) {} resolve(ok); };
      sock.on('connect', () => finish(true));
      sock.on('timeout', () => finish(false));
      sock.on('error', () => finish(false));
    } catch (_) {
      resolve(false);
    }
  });
}

const _nativeFetch = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null;
function ailuFetch(...args) {
  if (serverActiveProxy && typeof global.ailuSessionFetch === 'function') {
    return global.ailuSessionFetch(...args);
  }
  return _nativeFetch ? _nativeFetch(...args) : Promise.reject(new Error('fetch not available'));
}
globalThis.fetch = ailuFetch;
const fetch = ailuFetch;

function stripYoutubeTopic(artist) {
  if (!artist || typeof artist !== 'string') return artist || '';
  return artist.endsWith(' - Topic') ? artist.slice(0, -8).trim() : artist;
}

function boundMap(map, maxSize = 35) {
  if (!map) return;
  if (map instanceof Map) {
    while (map.size > maxSize) {
      const firstKey = map.keys().next().value;
      map.delete(firstKey);
    }
  } else if (typeof map === 'object') {
    const keys = Object.keys(map);
    if (keys.length > maxSize) {
      for (let i = 0; i < keys.length - maxSize; i++) {
        delete map[keys[i]];
      }
    }
  }
}

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const {
  isSafeMediaUrl,
  parseRequestUrl
} = require("./utils/network");

function streamFileToResponse(stream, res) {
  stream.on('error', () => {
    if (!res.headersSent) {
      try { res.writeHead(500); } catch (e) {}
    }
    try { res.end('Error reading file'); } catch (e) {}
    try { stream.destroy(); } catch (e) {}
  });
  res.on('close', () => { try { stream.destroy(); } catch (e) {} });
  stream.pipe(res);
}

const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;


if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
if (!fs.existsSync(CUSTOM_LYRICS_DIR)) fs.mkdirSync(CUSTOM_LYRICS_DIR, { recursive: true });
if (!fs.existsSync(LYRICS_DIR)) fs.mkdirSync(LYRICS_DIR, { recursive: true });
if (!fs.existsSync(THUMBNAILS_DIR)) fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });
if (!fs.existsSync(LIBRARY_DIR)) fs.mkdirSync(LIBRARY_DIR, { recursive: true });

const trackUtils = require('./controllers/track-utils');
const {
  parseDurationSeconds,
  isSpamOrUnofficial,
  safeJsonParse,
  getTrackNormalizedKey
} = trackUtils;

const storageCacheController = require('./controllers/storage-cache.controller');
const {
  trackMetadataIndex,
  libraryIndex,
  getMetaCacheId,
  saveTrackSource,
  getSavedTrackSource,
  hydrateSavedIdsOnTracks,
  enqueueShadowIdHydration,
  setShadowInteractiveCheck,
  deleteSavedTrackSource,
  saveTrackMetadata,
  saveLibraryIndex,
  flushStorageCachesSync,
  cacheSet,
  rememberYtContentLength,
  bgYtDlp,
  broadcastSSE,
  cleanTrackId,
  findCachedFile,
  findCachedFileByMeta,
  registerCachedFile,
  unregisterCachedFile,
  clearCachedFileIndex,
  searchCache,
  vibeCache,
  ytArtistCache,
  downloadingSet,
  prefetchingSet,
  downloadInFlight,
  sseClients,
  currentAppState,
  YT_PLAYER_CLIENTS,
  YT_EXTRACTOR_ARGS,
  ytContentLengthByUrl
} = storageCacheController;

storageCacheController.initStorageCacheController({
  DATA_DIR,
  CACHE_DIR,
  METADATA_PATH,
  LIBRARY_DIR,
  LIBRARY_INDEX_PATH: LIBRARY_PATH,
  getTrackNormalizedKey
});
setShadowInteractiveCheck(isInteractiveResolveActive);

const YTM_CLIENT_VERSION = '1.20250101.01.00';

const {
  normalizeArtistName
} = require("./utils/sanitizers");
const { cleanSearchResults } = require("./utils/search-cleanup");

const recentlyRecommendedTrackIds = new Set();
const recentlyRecommendedKeys = new Set();

function normalizeSoundCloudUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  try {
    const dec = decodeURIComponent(rawUrl);
    const m = dec.match(/soundcloud:tracks:(\d+)/i);
    if (m && m[1]) return 'https://api.soundcloud.com/tracks/' + m[1];
  } catch (_) {}
  return rawUrl;
}

const youtubeDirectController = require('./controllers/youtube-direct.controller');
const {
  extractYtIdFromAny,
  httpGetJson,
  isTextExplicit,
  directYoutubeSearch,
  executeYtDlp
} = youtubeDirectController;

youtubeDirectController.initYoutubeDirectController({
  keepAliveHttpsAgent,
  stripYoutubeTopic,
  parseDurationSeconds,
  isSpamOrUnofficial,
  findCachedFile,
  checkProxyAlive,
  getServerActiveProxy: () => serverActiveProxy,
  YT_PLAYER_CLIENTS,
  YT_EXTRACTOR_ARGS,
  YT_COOKIES_FILE,
  hasYtLoginCookies,
  bgYtDlp,
  DATA_DIR,
  logger,
  clearBinaryCache,
  resolveBinary,
  ytDlpCommand,
  searchCache,
  normalizeSoundCloudUrl
});

// Vibe track recommendation services extracted to controllers/vibe.controller.js
const vibeController = require("./controllers/vibe.controller");
const {
  resolveCandidate,
  handleVibeRecommendations
} = vibeController;


const mediaCacheController = require('./controllers/media-cache.controller');
const {
  lookupCoverArt,
  imageContentType,
  cacheResolvedStreamToDisk,
  downloadTrackToDisk,
  prefetchTrack
} = mediaCacheController;

mediaCacheController.initMediaCacheController({
  THUMBNAILS_DIR,
  CACHE_DIR,
  fetch,
  executeYtDlp,
  cleanTrackId,
  findCachedFile,
  registerCachedFile,
  saveTrackMetadata,
  broadcastSSE,
  downloadingSet,
  prefetchingSet,
  downloadInFlight,
  YT_EXTRACTOR_ARGS,
  YT_PLAYER_CLIENTS,
  getMetaCacheId,
  googleVideoUserAgent: () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  ytDlpCommand,
  logger,
  bgYtDlp,
  DOWNLOAD_TIMEOUT_MS,
  normalizeSoundCloudUrl,
  streamUrlCache,
  streamInfoInflight,
  fetchDirectSoundCloudStreamServer,
  extractYtIdFromAny,
  fetchDirectYoutubeStreamServer,
  ACTIVE_PORT: PORT,
  PORT,
  getActivePort: () => ACTIVE_PORT,
  getSavedTrackSource,
  cacheSet
});
// Search services extracted to controllers/search.controller.js
const searchController = require("./controllers/search.controller");
const {
  parseYtmDuration,
  searchYtmTracks,
  ytmusicPlaylistSearch,
  cleanTitleForMatching,
  fetchSoundCloudSearch,
  ytmusicSearch,
  handleSearch,
  handleSearchSuggest,
  handleArtistSearch,
  handleLyricsSnippetSearch,
  handleResolveSearchUrl
} = searchController;


const chartsController = require('./controllers/charts.controller');
const {
  fetchItunesTopSongs,
  formatListeners,
  getDeterministicListeners,
  dedupeTrendingTracks,
  fetchDeezerChart,
  checkNetConnectivity,
  fetchYoutubeAccountProfileFromCookies,
  fetchYtmCountryChart,
  fetchLastFmCountryChart,
  fetchYandexRussiaChart
} = chartsController;
// handleTopChart and handleTrending extracted to controllers/discovery.controller.js
// handleStreamInfo extracted to controllers/stream.controller.js
// Local tracks, library audio, and downloaded file streaming extracted to controllers/local-media.controller.js
const localMediaController = require("./controllers/local-media.controller");
const {
  handleLocalTrack,
  handleLibraryFile,
  handleDownloadedTrack
} = localMediaController;


// Audio proxy and Google Video chunked proxy extracted to controllers/audio-proxy.controller.js
const audioProxyController = require("./controllers/audio-proxy.controller");
const {
  handleAudioProxy
} = audioProxyController;

// Download and audio encode services extracted to controllers/download.controller.js
const downloadController = require("./controllers/download.controller");
const {
  getDownloadsDir,
  AUDIO_EXTENSIONS,
  findDownloadedFile,
  findDownloadedFileName,
  handleDownload,
  handleTmpFile,
  handleEncode
} = downloadController;


// Lyrics fetchers and helpers extracted to controllers/lyrics.controller.js

let SERVER_TOKEN = (typeof process.env.AILU_SERVER_TOKEN === 'string' && process.env.AILU_SERVER_TOKEN.length >= 16)
  ? process.env.AILU_SERVER_TOKEN
  : crypto.randomBytes(24).toString('hex');

const TOKEN_PROTECTED_ROUTES = new Set([
  '/api/save-track-source',
  '/api/default-settings',
  '/api/save-default-settings',
  '/api/state',
  '/api/translate',
  '/api/i18n-batch',
  '/api/vibe',
  '/api/search',
  '/api/search/suggest',
  '/api/search/artists',
  '/api/search/lyrics',
  '/api/search/resolve-url',
  '/api/artist',
  '/api/lyrics',
  '/api/download',
  '/api/spotify-import',
  '/api/spotify-auth-start',
  '/api/spotify-status',
  '/api/spotify-library',
  '/api/spotify-logout',
  '/api/prefetch',
  '/api/check-cache',
  '/api/stream-info',
  '/api/track-analysis',
  '/api/tools-status',
  '/api/tools-install',
  '/api/tools/status',
  '/api/tools/install',
  '/api/library',
  '/api/library-add',
  '/api/library-update',
  '/api/library-remove',
  '/api/offline-library',
  '/api/offline-delete',
  '/api/clear-offline-library',
  '/api/save-custom-lyrics',
  '/api/encode',
  '/api/yandex-import',
  '/api/tiktok-import',
  '/api/vk-import',
  '/api/check-playlist-unavailable',
  '/api/youtube-account-info',
  '/api/proxy-config',
  '/api/proxy-test',
  '/api/playlist-import',
  '/api/apple-import',
  '/api/playlists/search',
  '/api/lastfm/auth',
  '/api/lastfm/token',
  '/api/lastfm/session',
  '/api/lastfm/mobile-session',
  '/api/lastfm/scrobble',
  '/api/lastfm/nowplaying',
  '/api/lastfm/now-playing'
]);

function getServerToken() {
  return SERVER_TOKEN;
}

function tokenMatches(provided) {
  if (typeof provided !== 'string') return false;
  const expected = Buffer.from(SERVER_TOKEN);
  const given = Buffer.from(provided);
  if (given.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(given, expected);
  } catch (e) {
    return false;
  }
}

// Lyrics route handlers and paths extracted to controllers/lyrics.controller.js

// Spotify import helpers lazily loaded on first use
let _spotifyImportController = null;
function getSpotifyImportController() {
  if (!_spotifyImportController) {
    _spotifyImportController = require("./controllers/spotify-import.controller");
    _spotifyImportController.initSpotifyImportController({
      logger,
      getSpotifyAuth: () => spotifyAuthController.getSpotifyAuth(),
      loadSpotifyAuth,
      spotifyGetWithRetry
    });
  }
  return _spotifyImportController;
}
const handleSpotifyImport = (...args) => getSpotifyImportController().handleSpotifyImport(...args);

const smartParserController = require('./controllers/smart-parser.controller');
const {
  handleBrandIcon,
  fetchHtmlWithRedirects,
  parseSmartArtistAndTitle
} = smartParserController;

smartParserController.initSmartParser({
  cleanSearchResults,
  stripYoutubeTopic,
  THUMBNAILS_DIR,
  keepAliveHttpsAgent
});
const playlistController = require("./controllers/playlist.controller");
const { handlePlaylistImport } = playlistController;

// TikTok import handler extracted to controllers/tiktok.controller.js
// VK import helpers and handler extracted to controllers/vk.controller.js
const spotifyAuthController = require('./controllers/spotify-auth.controller');
const {
  loadSpotifyAuth,
  spotifyGetWithRetry,
  handleSpotifyAuthRoute
} = spotifyAuthController;

spotifyAuthController.initSpotifyAuthController({
  getActivePort: () => ACTIVE_PORT
});
// Translation services and DeeL / Google fallback extracted to controllers/i18n.controller.js
// Album and playlist search / tracks handlers extracted to controllers/metadata.controller.js
// handleHotPicks extracted to controllers/discovery.controller.js
let _lastfmController = null;
const handleLastFmRoute = (...args) => {
  if (!_lastfmController) _lastfmController = require('./controllers/lastfm.controller');
  return _lastfmController.handleLastFmRoute(...args);
};
const { handleGetDefaultSettings, handleSaveDefaultSettings } = require('./controllers/settings.controller');
const lyricsController = require('./controllers/lyrics.controller');
const {
  fetchLyricsDirect,
  fetchLrcLib,
  fetchGeniusLyrics,
  fetchNetEaseWords,
  fetchAggregatedLyricWords,
  fetchKugouLyrics,
  fetchMusixmatchLyrics,
  fetchNeteaseLyrics,
  parseYrc,
  handleLyrics,
  handleSaveCustomLyrics,
  decodeUtf8Chunks,
  hasBrokenLyricText
} = lyricsController;

lyricsController.initLyricsController({
  httpGetJson,
  fetchHtmlWithRedirects,
  keepAliveHttpsAgent,
  MAX_BODY_BYTES
});

const metadataController = require('./controllers/metadata.controller');
const {
  fetchItunesJson,
  fetchTrackMetaBrief,
  fetchTrackCoverUrl,
  fetchTrackCredits,
  handleAlbumSearch,
  handlePlaylistSearch,
  handleAlbumTracks
} = metadataController;

metadataController.initMetadataController({
  httpGetJson,
  cleanTitleForMatching,
  normalizeArtistName,
  upgradeArtworkUrl,
  isTextExplicit,
  spotifyGetWithRetry,
  loadSpotifyAuth,
  getSpotifyAuth: () => spotifyAuthController.getSpotifyAuth(),
  searchYtmTracks,
  ytmusicPlaylistSearch
});

let _i18nController = null;
function getI18nController() {
  if (!_i18nController) {
    _i18nController = require('./controllers/i18n.controller');
    _i18nController.initI18nController({
      MAX_BODY_BYTES,
      keepAliveHttpsAgent
    });
  }
  return _i18nController;
}
const handleTranslateRequest = (...args) => getI18nController().handleTranslateRequest(...args);
const handleI18nBatch = (...args) => getI18nController().handleI18nBatch(...args);

const discoveryController = require('./controllers/discovery.controller');
const {
  handleTopChart,
  handleTrending,
  handleHotPicks
} = discoveryController;

discoveryController.initDiscoveryController({
  fetchYandexRussiaChart,
  fetchYtmCountryChart,
  fetchDeezerChart,
  fetchItunesTopSongs,
  fetchLastFmCountryChart,
  dedupeTrendingTracks,
  getDeterministicListeners,
  formatListeners,
  boundMap,
  fetchItunesJson,
  isTextExplicit,
  resolveCandidate,
  httpGetJson,
  ytmusicSearch,
  hydrateSavedIdsOnTracks,
  enqueueShadowIdHydration
});

const vkController = require('./controllers/vk.controller');
const {
  handleVkImport,
  decodeHtmlEntities
} = vkController;

vkController.initVkController({
  ytmusicSearch,
  fetchHtmlWithRedirects,
  executeYtDlp,
  parseSmartArtistAndTitle,
  parseDurationSeconds
});

let _tiktokController = null;
function getTikTokController() {
  if (!_tiktokController) {
    _tiktokController = require('./controllers/tiktok.controller');
    _tiktokController.initTikTokController({
      httpGetJson,
      executeYtDlp,
      downloadTrackToDisk,
      findCachedFile,
      saveTrackMetadata,
      getActivePort: () => ACTIVE_PORT
    });
  }
  return _tiktokController;
}
const handleTikTokImport = (...args) => getTikTokController().handleTikTokImport(...args);

const yandexController = require('./controllers/yandex.controller');
const {
  handleYandexImport,
  normalizeYandexTrack
} = yandexController;

yandexController.initYandexController({
  httpGetJson
});

chartsController.initChartsController({
  DATA_DIR,
  fetch,
  ailuSessionFetch: fetch,
  httpGetJson,
  ytmusicSearch,
  normalizeYandexTrack,
  decodeHtmlEntities,
  fetchHtmlWithRedirects,
  hasYtLoginCookies,
  getYtAuthHeaders,
  serverActiveProxy,
  keepAliveHttpsAgent,
  parseYtmDuration,
  YTM_CLIENT_VERSION,
  saveTrackSource
});

let _appleController = null;
function getAppleController() {
  if (!_appleController) {
    _appleController = require('./controllers/apple.controller');
    _appleController.initAppleController({
      fetchItunesJson,
      fetchHtmlWithRedirects
    });
  }
  return _appleController;
}
const handleAppleImport = (...args) => getAppleController().handleAppleImport(...args);

playlistController.initPlaylistController({
  logger,
  parseSmartArtistAndTitle,
  handleSpotifyImport,
  fetchItunesJson,
  refreshSoundCloudClientId,
  executeYtDlp,
  YT_EXTRACTOR_ARGS
});
downloadController.initDownloadController({
  logger,
  defaultDownloadDir,
  resolveDownloadDir,
  executeYtDlp,
  resolveBinary,
  normalizeSoundCloudUrl,
  findCachedFile,
  YT_EXTRACTOR_ARGS,
  THUMBNAILS_DIR
});
audioProxyController.initAudioProxyController({
  logger,
  keepAliveHttpsAgent,
  evictStreamCache,
  getYtAuthHeaders,
  boundMap,
  YT_COOKIES_FILE,
  ytContentLengthByUrl
});
artistController.initArtistController({
  fetch,
  fetchHtmlWithRedirects,
  fetchItunesJson,
  boundMap,
  searchYtmTracks,
  normalizeArtistName,
  httpGetJson,
  cleanTitleForMatching,
  isTextExplicit,
  fetchSoundCloudSearch,
  refreshSoundCloudClientId,
  parseSmartArtistAndTitle,
  normalizeSoundCloudUrl,
  hydrateSavedIdsOnTracks,
  enqueueShadowIdHydration
});
vibeController.initVibeController({
  fetch,
  httpGetJson,
  searchYtmTracks,
  stripYoutubeTopic,
  YTM_CLIENT_VERSION,
  recentlyRecommendedTrackIds,
  recentlyRecommendedKeys,
  boundMap,
  vibeCache,
  parseYtmDuration,
  saveTrackSource
});
searchController.initSearchController({
  logger,
  fetch,
  YTM_CLIENT_VERSION,
  searchCache,
  cleanSearchResults,
  directYoutubeSearch,
  isTextExplicit,
  refreshSoundCloudClientId,
  refreshServerScClientId,
  normalizeSoundCloudUrl,
  httpGetJson,
  stripYoutubeTopic,
  findCachedFile,
  prefetchTrack,
  keepAliveHttpsAgent,
  ytArtistCache,
  fetchYoutubePlaylistDirect: playlistController.fetchYoutubePlaylistDirect
});
localMediaController.initLocalMediaController({
  cleanTrackId,
  findCachedFile,
  getTrackMetadataIndex: () => trackMetadataIndex,
  getLibraryIndex: () => libraryIndex,
  streamFileToResponse,
  getDownloadsDir,
  AUDIO_EXTENSIONS,
  CACHE_DIR,
  LIBRARY_DIR
});
streamController.initStreamController({
  boundMap,
  logger,
  streamUrlCache,
  streamInfoInflight,
  findCachedFile,
  findCachedFileByMeta,
  findDownloadedFile,
  executeYtDlp,
  YT_EXTRACTOR_ARGS,
  getActivePort: () => ACTIVE_PORT,
  cacheResolvedStreamToDisk,
  directYoutubeSearch,
  hasYtLoginCookies,
  getYtAuthHeaders,
  keepAliveHttpsAgent,
  extractYtIdFromAny,
  getServerActiveProxy: () => serverActiveProxy,
  ailuFetch,
  normalizeSoundCloudUrl,
  stripYoutubeTopic,
  cleanTrackId,
  saveTrackSource,
  getSavedTrackSource,
  getMetaCacheId,
  downloadTrackToDisk,
  isSafeMediaUrl,
  ytmusicSearch,
  PORT,
  gvRedirectCache: audioProxyController.gvRedirectCache,
  rememberYtContentLength
});

const activeRequests = new Map();
let activeReqSeq = 0;
const LONG_LIVED_ROUTES = new Set([
  '/api/audio-proxy', '/api/lyrics-stream', '/api/local-track', '/api/downloaded-track',
  '/api/library-file', '/api/download', '/api/encode',
  '/api/playlist-import', '/api/spotify-import', '/api/spotify-library', '/api/spotify-library-sync', '/api/apple-import', '/api/yandex-import',
  '/api/tiktok-import', '/api/vk-import', '/api/i18n-batch'
]);
let activeReqWatchdog = null;
function syncActiveRequestWatchdog() {
  if (activeRequests.size > 0 && !activeReqWatchdog) {
    activeReqWatchdog = setInterval(() => {
      try {
        if (activeRequests.size === 0) {
          clearInterval(activeReqWatchdog);
          activeReqWatchdog = null;
          return;
        }
        const now = Date.now();
        const stuck = [];
        for (const r of activeRequests.values()) if (now - r.t > 8000) stuck.push(`${r.path} ${Math.round((now - r.t) / 1000)}s${r.sent ? ' (headers sent)' : ' (NO RESPONSE)'}`);
        if (stuck.length) logger.log('warn', `Open requests (${activeRequests.size} total): ` + stuck.slice(0, 12).join(' | '));
      } catch (_) {}
    }, 10000);
    activeReqWatchdog.unref();
  } else if (activeRequests.size === 0 && activeReqWatchdog) {
    clearInterval(activeReqWatchdog);
    activeReqWatchdog = null;
  }
}

let _offlineLibraryController = null;
function getOfflineLibraryController() {
  if (!_offlineLibraryController) {
    _offlineLibraryController = require('./controllers/offline-library.controller');
    _offlineLibraryController.initLibraryRoutesController({
      LIBRARY_DIR,
      CACHE_DIR,
      THUMBNAILS_DIR,
      METADATA_PATH,
      MAX_BODY_BYTES,
      getActivePort: () => ACTIVE_PORT,
      libraryIndex,
      trackMetadataIndex,
      saveLibraryIndex,
      saveTrackMetadata,
      saveTrackSource,
      deleteSavedTrackSource,
      getMetaCacheId,
      cleanTrackId,
      findCachedFile,
      findCachedFileByMeta,
      unregisterCachedFile,
      clearCachedFileIndex,
      safeJsonParse,
      streamUrlCache,
      handleLibraryFile
    });
  }
  return _offlineLibraryController;
}
const handleLibraryRoute = (...args) => getOfflineLibraryController().handleLibraryRoute(...args);
const handleOfflineRoute = (...args) => getOfflineLibraryController().handleOfflineRoute(...args);

const systemRoutesController = require('./controllers/system-routes.controller');
const { handleSystemRoute } = systemRoutesController;

systemRoutesController.initSystemRoutesController({
  DEFAULTS_FILE,
  MAX_BODY_BYTES,
  getSystemAudioOutputInfo,
  fetchSoundCloudSearch,
  ytmusicSearch,
  directYoutubeSearch,
  cleanTrackId,
  handleTranslateRequest,
  handleI18nBatch,
  currentAppState,
  broadcastSSE,
  checkProxyAlive,
  executeYtDlp,
  setServerActiveProxy: (p) => { serverActiveProxy = p; },
  getServerActiveProxy: () => serverActiveProxy,
  handleGetDefaultSettings,
  handleSaveDefaultSettings,
  httpGetJson
});

const mediaRoutesController = require('./controllers/media-routes.controller');
const {
  handleMediaStreamRoute,
  handleMediaPlaybackRoute,
  handleMediaImageRoute,
  handleMediaLyricsProxyRoute
} = mediaRoutesController;

mediaRoutesController.initMediaRoutesController({
  sseClients,
  currentAppState,
  handleDownload,
  handleTmpFile,
  handleEncode,
  prefetchTrack,
  cleanTrackId,
  findCachedFile,
  getActivePort: () => ACTIVE_PORT,
  handleStreamInfo,
  handleLocalTrack,
  handleDownloadedTrack,
  THUMBNAILS_DIR,
  lookupCoverArt,
  imageContentType,
  streamFileToResponse,
  handleAudioProxy,
  handleSaveCustomLyrics,
  fetchNetEaseWords,
  fetchAggregatedLyricWords,
  handleLyrics
});

const discoveryMediaRoutesController = require('./controllers/discovery-media-routes.controller');
const { handleDiscoveryAndImportRoute } = discoveryMediaRoutesController;

discoveryMediaRoutesController.initDiscoveryMediaRoutesController({
  handleBrandIcon,
  handleSpotifyImport,
  handleAppleImport,
  handleYandexImport,
  handlePlaylistImport,
  handleTikTokImport,
  handleVkImport,
  fetchTrackMetaBrief,
  fetchTrackCoverUrl,
  fetchTrackCredits,
  handleAlbumSearch,
  handlePlaylistSearch,
  handleAlbumTracks,
  handleHotPicks,
  handleSpotifyAuthRoute,
  handleSearch,
  handleSearchSuggest,
  handleArtistSearch,
  handleLyricsSnippetSearch,
  handleResolveSearchUrl,
  handleVibeRecommendations,
  checkNetConnectivity,
  handleTrending,
  handleTopChart,
  hasYtLoginCookies,
  fetchYoutubeAccountProfileFromCookies,
  fetchArtistInfo,
  safeJsonParse,
  MAX_BODY_BYTES
});

const server = http.createServer((req, res) => {
  const _reqId = ++activeReqSeq;
  const _reqPath = String(req.url || '').split('?')[0];
  const _rec = { t: Date.now(), path: _reqPath, sent: false };
  activeRequests.set(_reqId, _rec);
  syncActiveRequestWatchdog();
  const _done = () => {
    activeRequests.delete(_reqId);
    syncActiveRequestWatchdog();
  };
  res.once('close', _done);
  res.once('finish', _done);
  if (!LONG_LIVED_ROUTES.has(_reqPath)) {
    const wd = setTimeout(() => {
      try {
        if (!res.headersSent && !res.writableEnded) {
          logger.log('error', `Watchdog 504: ${_reqPath} did not respond in 25s`);
          res.writeHead(504, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'server timeout' }));
        }
      } catch (_) {}
    }, 25000);
    res.once('close', () => clearTimeout(wd));
    res.once('finish', () => clearTimeout(wd));
  }
  const _wh = res.writeHead.bind(res);
  res.writeHead = (...a) => { if (res.headersSent || res.writableEnded) return res; _rec.sent = true; return _wh(...a); };
  const _end = res.end.bind(res);
  res.end = (...a) => res.writableEnded ? res : _end(...a);
  Promise.resolve(requestHandler(req, res)).catch((err) => {
    try { logger.log('error', 'Request failed: ' + (req.url || '').split('?')[0] + ' - ' + (err && err.message)); } catch (_) {}
    try {
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'internal error' })); }
      else res.destroy();
    } catch (_) {}
  });
});
server.keepAliveTimeout = 60000;
server.headersTimeout = 65000;
async function requestHandler(req, res) {
  const requestOrigin = req.headers.origin;
  let originAllowed = !requestOrigin;
  if (requestOrigin && requestOrigin !== 'null') {
    try {
      const originUrl = new URL(requestOrigin);
      originAllowed = originUrl.protocol === 'file:' || originUrl.hostname === '127.0.0.1' || originUrl.hostname === 'localhost' || originUrl.hostname === '::1';
    } catch (e) {
      originAllowed = false;
    }
    if (!originAllowed) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'forbidden' }));
    }
  }

  const hostName = (req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  if (hostName && hostName !== '127.0.0.1' && hostName !== 'localhost' && hostName !== '::1') {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, error: 'forbidden' }));
  }

  if (originAllowed && requestOrigin) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Ailu-Token, Range');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const parsedUrl = parseRequestUrl(req.url);
  const pathname = parsedUrl.pathname;

  const isTokenProtected = TOKEN_PROTECTED_ROUTES.has(pathname) || pathname.startsWith('/api/lastfm/');
  if (isTokenProtected) {
    if (!tokenMatches(req.headers['x-ailu-token'])) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'forbidden' }));
    }
    if (requestOrigin === 'null') {
      res.setHeader('Access-Control-Allow-Origin', 'null');
    }
  }

  if (pathname.startsWith('/api/lastfm/')) {
    await handleLastFmRoute(req, res, pathname);
    return;
  }

  if (await handleSystemRoute(req, res, parsedUrl)) {
    return;
  }

  if (await handleMediaStreamRoute(req, res, parsedUrl)) return;

  if (await handleDiscoveryAndImportRoute(req, res, parsedUrl)) {
    return;
  }

  if (await handleMediaPlaybackRoute(req, res, parsedUrl)) return;

  if (await handleLibraryRoute(req, res, parsedUrl)) {
    return;
  }

  if (await handleMediaImageRoute(req, res, parsedUrl)) return;

  if (await handleOfflineRoute(req, res, parsedUrl)) {
    return;
  }

  if (await handleMediaLyricsProxyRoute(req, res, parsedUrl)) return;

  res.writeHead(404);
  res.end('Not found');
}

function getServerPortFilePath() {
  return path.join(process.env.AILU_DATA_DIR || DATA_DIR, 'server-port');
}

function writeServerPortFile(portNum) {
  try {
    const portFile = getServerPortFilePath();
    const dir = path.dirname(portFile);
    if (dir && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(portFile, String(portNum), { encoding: 'utf8', mode: 0o600 });
  } catch (_) {}
}

function startServer(port = PORT, externalToken = null) {
  if (typeof externalToken === 'string' && externalToken.length >= 16) {
    SERVER_TOKEN = externalToken;
  }
  if (!process.env.NODE_TEST_CONTEXT && port !== 0) {
    warmStreamingCredentialsAndSockets().catch(() => {});
  }
  if (server.listening) {
    const address = server.address();
    return Promise.resolve(address && typeof address === 'object' ? address.port : port);
  }
  return new Promise((resolve, reject) => {
    server.listen(port, '127.0.0.1', () => {
      const p = server.address().port;
      ACTIVE_PORT = p;
      writeServerPortFile(p);
      try { logger.log('info', `server.js build fix9 listening on ${p} (ACTIVE_PORT)`); } catch (_) {}
      console.log(`Ailu internal server running on http://127.0.0.1:${p}`);
      require('./tools').updateYtDlpIfManaged().catch(() => {});
      resolve(p);
    }).on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', () => {
          const p = server.address().port;
          ACTIVE_PORT = p;
          writeServerPortFile(p);
          try { logger.log('warn', `server.js build fix9: port ${PORT} busy, fallback to ${p}`); } catch (_) {}
          console.log(`Ailu internal server running on fallback port http://127.0.0.1:${p}`);
          require('./tools').updateYtDlpIfManaged().catch(() => {});
          resolve(p);
        });
      } else {
        reject(err);
      }
    });
  });
}

function trimServerMemory() {
  try {
    evictStreamCache();
    boundMap(searchCache, 15);
    boundMap(vibeCache, 10);
    boundMap(ytArtistCache, 60);
    boundMap(ytContentLengthByUrl, 100);
    require('./utils/stream-head-cache').trimStreamHeadCache(2);
    if (global.gc) {
      try { global.gc(); } catch (_) {}
    }
  } catch (_) {}
}

function stopServer() {
  try { flushStorageCachesSync(); } catch (_) {}
  try { delete require.cache[require.resolve("./controllers/spotify-auth.controller")]; } catch (_) {}
  try { require('./utils/stream-head-cache').clearStreamHeadCache(); } catch (_) {}
  try { fs.rmSync(getServerPortFilePath(), { force: true }); } catch (_) {}
  for (const client of sseClients) {
    try { client.end(); } catch (_) {}
    try { client.destroy(); } catch (_) {}
  }
  sseClients.clear();
  if (!server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
    if (typeof server.closeAllConnections === 'function') {
      try { server.closeAllConnections(); } catch (_) {}
    }
  });
}

module.exports = { startServer, stopServer, trimServerMemory, PORT, getServerToken, fetchLyricsDirect, fetchLrcLib, fetchGeniusLyrics, fetchNetEaseWords, fetchAggregatedLyricWords, fetchKugouLyrics, fetchMusixmatchLyrics, fetchNeteaseLyrics, fetchSoundCloudSearch, ytmusicSearch, parseYrc, cleanSearchResults, scoreImportedCandidate, findDownloadedFileName, decodeUtf8Chunks, hasBrokenLyricText };

if (require.main === module) {
  startServer();
}