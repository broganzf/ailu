"use strict";

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { streamUrlCache } = require('./stream.controller');
const { artistCache } = require('./artist.controller');

let CACHE_DIR = path.join(process.env.AILU_DATA_DIR || path.join(process.env.HOME || process.env.USERPROFILE || '', '.ailu'), 'cache');
let METADATA_PATH = '';
let LIBRARY_INDEX_PATH = '';
let LIBRARY_DIR = '';
let getTrackNormalizedKey = (artist, title) => `${artist}::${title}`;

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

let trackMetadataIndex = {};
let libraryIndex = {};

let _metaWriteTimer = null;
let _metaWriteDirty = false;
let _metaWriteChain = Promise.resolve();
let _writeSeq = 0;

function writeJsonAtomicSync(targetPath, obj) {
  if (!targetPath) return;
  const dir = path.dirname(targetPath);
  if (dir && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${++_writeSeq}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(obj), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try { fs.rmSync(tmpPath, { force: true }); } catch (_) {}
    throw err;
  }
}

function scheduleMetadataWriteAsync() {
  if (!METADATA_PATH) return;
  _metaWriteDirty = true;
  if (_metaWriteTimer) return;
  _metaWriteTimer = setTimeout(() => {
    _metaWriteTimer = null;
    if (!_metaWriteDirty || !METADATA_PATH) return;
    _metaWriteDirty = false;
    const targetPath = METADATA_PATH;
    const payload = JSON.stringify(trackMetadataIndex);
    _metaWriteChain = _metaWriteChain.then(async () => {
      const tmpPath = `${targetPath}.${process.pid}.${++_writeSeq}.tmp`;
      try {
        await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.promises.writeFile(tmpPath, payload, { encoding: 'utf-8', mode: 0o600 });
        await fs.promises.rename(tmpPath, targetPath);
      } catch (_) {
        try { await fs.promises.rm(tmpPath, { force: true }); } catch (__) {}
      }
    });
  }, 150);
  if (typeof _metaWriteTimer.unref === 'function') _metaWriteTimer.unref();
}

function flushStorageCachesSync() {
  if (_metaWriteTimer) {
    clearTimeout(_metaWriteTimer);
    _metaWriteTimer = null;
  }
  if (_metaWriteDirty && METADATA_PATH) {
    _metaWriteDirty = false;
    try { writeJsonAtomicSync(METADATA_PATH, trackMetadataIndex); } catch (_) {}
  }
}

function initStorageCacheController(deps = {}) {
  if (deps.CACHE_DIR) CACHE_DIR = deps.CACHE_DIR;
  if (deps.METADATA_PATH) {
    METADATA_PATH = deps.METADATA_PATH;
    try {
      if (fs.existsSync(METADATA_PATH)) {
        const loaded = JSON.parse(fs.readFileSync(METADATA_PATH, 'utf-8'));
        if (loaded && typeof loaded === 'object') {
          for (const k of Object.keys(trackMetadataIndex)) delete trackMetadataIndex[k];
          Object.assign(trackMetadataIndex, loaded);
        }
      }
    } catch (_) {}
  }
  const libPath = deps.LIBRARY_INDEX_PATH || deps.LIBRARY_PATH;
  if (libPath) {
    LIBRARY_INDEX_PATH = libPath;
    try {
      if (fs.existsSync(LIBRARY_INDEX_PATH)) {
        const loaded = JSON.parse(fs.readFileSync(LIBRARY_INDEX_PATH, 'utf-8'));
        if (loaded && typeof loaded === 'object') {
          for (const k of Object.keys(libraryIndex)) delete libraryIndex[k];
          Object.assign(libraryIndex, loaded);
        }
      }
    } catch (_) {}
  }
  if (deps.LIBRARY_DIR) LIBRARY_DIR = deps.LIBRARY_DIR;
  if (deps.getTrackNormalizedKey) getTrackNormalizedKey = deps.getTrackNormalizedKey;
  cachedFileIndex.clear();
  libraryFileIndex.clear();
  cacheIndexReady = false;
  cacheIndexScanPromise = null;
  if (!process.env.NODE_TEST_CONTEXT) {
    refreshCachedFileIndex().catch(() => {});
    const pruneTimer = setTimeout(() => { pruneDiskCache().catch(() => {}); }, 5000);
    if (typeof pruneTimer.unref === 'function') pruneTimer.unref();
  }
}

function getMetaCacheId(artist, title) {
  const key = getTrackNormalizedKey(artist, title);
  if (!key || key === '::') return '';
  return 'trk_' + crypto.createHash('sha1').update(key).digest('hex').slice(0, 12);
}

function saveTrackSource(artist, title, sourceData) {
  const key = getTrackNormalizedKey(artist, title);
  if (!key || key === '::' || !sourceData) return;
  if (!trackMetadataIndex.__sources || typeof trackMetadataIndex.__sources !== 'object') {
    trackMetadataIndex.__sources = {};
  }
  trackMetadataIndex.__sources[key] = {
    ...(trackMetadataIndex.__sources[key] || {}),
    ...sourceData,
    updatedAt: Date.now()
  };
  scheduleMetadataWriteAsync();
}

function getSavedTrackSource(artist, title) {
  const key = getTrackNormalizedKey(artist, title);
  if (!key || key === '::') return null;
  if (!trackMetadataIndex.__sources || typeof trackMetadataIndex.__sources !== 'object') return null;
  return trackMetadataIndex.__sources[key] || null;
}

const REAL_YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const SYNTHETIC_ID_PREFIX_RE = /^(cand_|dz[-_]|it[-_]|sp_|ym_|alb_|local_|track_|tt_|gn_|lfm_|mb_|ia_)/i;

function isRealYtTrackId(id) {
  const s = String(id || '').trim();
  return REAL_YT_ID_RE.test(s) && !SYNTHETIC_ID_PREFIX_RE.test(s);
}

function hydrateSavedIdsOnTracks(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return tracks;
  for (const t of tracks) {
    if (!t || t.platform === 'local' || t.platform === 'soundcloud') continue;
    if (isRealYtTrackId(t.id)) continue;
    if (!t.artist || !t.title) continue;
    const saved = getSavedTrackSource(t.artist, t.title);
    if (saved && saved.resolvedId && isRealYtTrackId(saved.resolvedId)) {
      t.resolvedYtId = saved.resolvedId;
      t.id = saved.resolvedId;
      if (!t.url || t.url.includes('youtube.com/results?')) {
        t.url = saved.url || `https://www.youtube.com/watch?v=${saved.resolvedId}`;
      }
    }
  }
  return tracks;
}

const shadowHydrationQueue = [];
const shadowHydrationInQueue = new Set();
let shadowHydrationTimer = null;
let shadowHydrationRunning = false;
let shadowIsInteractiveActiveFn = () => false;

function setShadowInteractiveCheck(fn) {
  if (typeof fn === 'function') shadowIsInteractiveActiveFn = fn;
}

function pumpShadowHydration() {
  if (shadowHydrationRunning || shadowHydrationQueue.length === 0) return;
  if (shadowIsInteractiveActiveFn()) {
    if (!shadowHydrationTimer) {
      shadowHydrationTimer = setTimeout(() => {
        shadowHydrationTimer = null;
        pumpShadowHydration();
      }, 800);
      if (typeof shadowHydrationTimer.unref === 'function') shadowHydrationTimer.unref();
    }
    return;
  }
  const job = shadowHydrationQueue.shift();
  if (!job) return;
  shadowHydrationInQueue.delete(job.normKey);
  shadowHydrationRunning = true;
  Promise.resolve()
    .then(() => job.resolveFn(job.track))
    .then((resolved) => {
      if (resolved && resolved.id && isRealYtTrackId(resolved.id)) {
        job.track.resolvedYtId = resolved.id;
        job.track.id = resolved.id;
        job.track.url = resolved.url || `https://www.youtube.com/watch?v=${resolved.id}`;
        saveTrackSource(job.track.artist, job.track.title, {
          resolvedId: resolved.id,
          url: job.track.url,
          platform: 'ytmusic'
        });
      }
    })
    .catch(() => {})
    .finally(() => {
      shadowHydrationRunning = false;
      if (shadowHydrationQueue.length > 0 && !shadowHydrationTimer) {
        shadowHydrationTimer = setTimeout(() => {
          shadowHydrationTimer = null;
          pumpShadowHydration();
        }, 500);
        if (typeof shadowHydrationTimer.unref === 'function') shadowHydrationTimer.unref();
      }
    });
}

function enqueueShadowIdHydration(tracks, resolveFn, maxItems = 8) {
  if (!Array.isArray(tracks) || typeof resolveFn !== 'function') return;
  let added = 0;
  for (const t of tracks) {
    if (added >= maxItems) break;
    if (!t || !t.artist || !t.title || t.platform === 'local' || t.platform === 'soundcloud') continue;
    if (isRealYtTrackId(t.id) || isRealYtTrackId(t.resolvedYtId)) continue;
    const saved = getSavedTrackSource(t.artist, t.title);
    if (saved && isRealYtTrackId(saved.resolvedId)) continue;
    const normKey = getTrackNormalizedKey(t.artist, t.title);
    if (!normKey || normKey === '::' || shadowHydrationInQueue.has(normKey)) continue;
    shadowHydrationInQueue.add(normKey);
    shadowHydrationQueue.push({ normKey, track: t, resolveFn });
    while (shadowHydrationQueue.length > 40) {
      const dropped = shadowHydrationQueue.shift();
      if (dropped) shadowHydrationInQueue.delete(dropped.normKey);
    }
    added++;
  }
  if (added > 0) pumpShadowHydration();
}

function deleteSavedTrackSource(artist, title) {
  const key = getTrackNormalizedKey(artist, title);
  if (!key || key === '::') return;
  if (trackMetadataIndex.__sources && trackMetadataIndex.__sources[key]) {
    delete trackMetadataIndex.__sources[key];
    scheduleMetadataWriteAsync();
  }
}

function saveTrackMetadata(cleanId, meta) {
  if (!cleanId) return;
  trackMetadataIndex[cleanId] = {
    ...(trackMetadataIndex[cleanId] || {}),
    ...meta,
    lastPlayed: Date.now()
  };
  try {
    writeJsonAtomicSync(METADATA_PATH, trackMetadataIndex);
  } catch (_) {}
}

function saveLibraryIndex() {
  try {
    if (LIBRARY_INDEX_PATH) {
      writeJsonAtomicSync(LIBRARY_INDEX_PATH, libraryIndex);
    }
  } catch (_) {}
}

const searchCache = new Map();
const streamCache = streamUrlCache;
const urlCache = streamUrlCache;
const lyricsCache = new Map();
const vibeCache = new Map();
const ytArtistCache = new Map();
const scClientCache = new Map();
const downloadingSet = new Set();
const prefetchingSet = new Set();
const downloadInFlight = new Map();

[lyricsCache, searchCache, streamUrlCache, artistCache, scClientCache, ytArtistCache].forEach(m => {
  const origSet = m.set.bind(m);
  m.set = function(k, v) {
    const res = origSet(k, v);
    boundMap(m, m === ytArtistCache ? 200 : (m === streamUrlCache ? 150 : 100));
    return res;
  };
});

const cacheMaintenanceTimer = setInterval(() => {
  boundMap(searchCache, 20);
  boundMap(lyricsCache, 30);
  boundMap(ytArtistCache, 200);
  if (global.gc) { try { global.gc(); } catch (_) {} }
}, 300000);
cacheMaintenanceTimer.unref();

const MAX_CACHE_ENTRIES = 200;
function cacheSet(map, key, value, max = MAX_CACHE_ENTRIES) {
  if (!map.has(key) && map.size >= max) {
    map.delete(map.keys().next().value);
  }
  map.set(key, value);
  boundMap(map, max);
}

let currentAppState = {};
const sseClients = new Set();
const YT_PLAYER_CLIENTS = ['default', 'mweb'];
const YT_EXTRACTOR_ARGS = 'youtube:player_client=' + YT_PLAYER_CLIENTS.join(',');
const ytContentLengthByUrl = new Map();
function rememberYtContentLength(u, len) {
  const n = parseInt(len, 10);
  if (!u || !n) return;
  ytContentLengthByUrl.set(u, n);
  if (ytContentLengthByUrl.size > 300) ytContentLengthByUrl.delete(ytContentLengthByUrl.keys().next().value);
}

let _bgYtDlpActive = 0;
const _bgYtDlpQueue = [];
function bgYtDlp(fn) {
  return new Promise((resolve, reject) => {
    const run = () => {
      _bgYtDlpActive++;
      Promise.resolve().then(fn).then(resolve, reject).finally(() => {
        _bgYtDlpActive--;
        if (_bgYtDlpQueue.length > 0) _bgYtDlpQueue.shift()();
      });
    };
    if (_bgYtDlpActive < 1) { run(); } else { _bgYtDlpQueue.push(run); }
  });
}

function broadcastSSE(data) {
  const msg = `data: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(msg);
    } catch (e) {
      sseClients.delete(client);
    }
  }
}

function cleanTrackId(id) {
  return (id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

const CACHE_AUDIO_EXTS = ['.opus', '.webm', '.m4a', '.mp3'];
const CACHE_AUDIO_EXT_PRIORITY = new Map(CACHE_AUDIO_EXTS.map((ext, idx) => [ext, idx]));
const cachedFileIndex = new Map();
const libraryFileIndex = new Map();
let cacheIndexReady = false;
let cacheIndexScanPromise = null;

function shouldPreferIndexedExt(existingPath, nextExt) {
  if (!existingPath) return true;
  const existingExt = path.extname(existingPath).toLowerCase();
  const curPrio = CACHE_AUDIO_EXT_PRIORITY.has(existingExt) ? CACHE_AUDIO_EXT_PRIORITY.get(existingExt) : 99;
  const nextPrio = CACHE_AUDIO_EXT_PRIORITY.has(nextExt) ? CACHE_AUDIO_EXT_PRIORITY.get(nextExt) : 99;
  return nextPrio < curPrio;
}

function registerCachedFile(trackId, filePath) {
  const cleanId = cleanTrackId(trackId);
  if (!cleanId || !filePath) return;
  if (LIBRARY_DIR && filePath.startsWith(LIBRARY_DIR)) {
    libraryFileIndex.set(cleanId, filePath);
  } else {
    cachedFileIndex.set(cleanId, filePath);
  }
}

function unregisterCachedFile(trackId) {
  const cleanId = cleanTrackId(trackId);
  if (!cleanId) return;
  cachedFileIndex.delete(cleanId);
  libraryFileIndex.delete(cleanId);
}

function clearCachedFileIndex(scope = 'all') {
  if (scope === 'cache' || scope === 'all') cachedFileIndex.clear();
  if (scope === 'library' || scope === 'all') libraryFileIndex.clear();
}

async function scanAudioDirIntoIndex(dir, targetMap, isCacheDir) {
  if (!dir) return;
  let files;
  try {
    files = await fs.promises.readdir(dir);
  } catch (_) {
    return;
  }
  for (const file of files) {
    if (file.includes('.temp.')) continue;
    const ext = path.extname(file).toLowerCase();
    if (!CACHE_AUDIO_EXT_PRIORITY.has(ext)) continue;
    const cleanId = file.slice(0, -ext.length);
    if (!cleanId) continue;
    const fullPath = path.join(dir, file);
    try {
      const stat = await fs.promises.stat(fullPath);
      const minSize = isCacheDir ? (cleanId.startsWith('tt_') ? 1000 : 60000) : 1000;
      if (stat.size > minSize && shouldPreferIndexedExt(targetMap.get(cleanId), ext)) {
        targetMap.set(cleanId, fullPath);
      }
    } catch (_) {}
  }
}

function refreshCachedFileIndex() {
  if (cacheIndexScanPromise) return cacheIndexScanPromise;
  cacheIndexScanPromise = (async () => {
    const nextCache = new Map();
    const nextLibrary = new Map();
    await Promise.all([
      scanAudioDirIntoIndex(CACHE_DIR, nextCache, true),
      scanAudioDirIntoIndex(LIBRARY_DIR, nextLibrary, false)
    ]);
    for (const [k, v] of nextCache) {
      if (!cachedFileIndex.has(k)) cachedFileIndex.set(k, v);
    }
    for (const [k, v] of nextLibrary) {
      if (!libraryFileIndex.has(k)) libraryFileIndex.set(k, v);
    }
    cacheIndexReady = true;
  })().finally(() => {
    cacheIndexScanPromise = null;
  });
  return cacheIndexScanPromise;
}

async function findCachedFile(trackId, opts = {}) {
  const cleanId = cleanTrackId(trackId);
  if (!cleanId) return null;
  const touch = Boolean(opts && opts.touch);

  if (cacheIndexReady) {
    const indexedCache = cachedFileIndex.get(cleanId);
    if (indexedCache) {
      if (touch) {
        const now = new Date();
        try {
          await fs.promises.utimes(indexedCache, now, now);
        } catch (e) {}
      }
      return indexedCache;
    }
    const indexedLib = libraryFileIndex.get(cleanId);
    if (indexedLib) {
      return indexedLib;
    }
    return null;
  }

  for (const ext of CACHE_AUDIO_EXTS) {
    const filePath = path.join(CACHE_DIR, `${cleanId}${ext}`);
    try {
      const stat = await fs.promises.stat(filePath);
      if (stat.size > 60000 || (cleanId.startsWith('tt_') && stat.size > 1000)) {
        cachedFileIndex.set(cleanId, filePath);
        if (touch) {
          const now = new Date();
          try {
            await fs.promises.utimes(filePath, now, now);
          } catch (e) {}
        }
        return filePath;
      }
    } catch (e) {}
  }
  if (LIBRARY_DIR) {
    for (const ext of CACHE_AUDIO_EXTS) {
      const filePath = path.join(LIBRARY_DIR, `${cleanId}${ext}`);
      try {
        const stat = await fs.promises.stat(filePath);
        if (stat.size > 1000) {
          libraryFileIndex.set(cleanId, filePath);
          return filePath;
        }
      } catch (e) {}
    }
  }
  return null;
}

function findCachedFileByMeta(title, artist) {
  if (!fs.existsSync(METADATA_PATH)) {
    for (const k of Object.keys(trackMetadataIndex)) delete trackMetadataIndex[k];
  }
  if (!title) return null;
  const extensions = ['.opus', '.webm', '.m4a', '.mp3'];
  const metaCacheId = getMetaCacheId(artist, title);
  if (metaCacheId) {
    for (const ext of extensions) {
      const fp = path.join(CACHE_DIR, `${metaCacheId}${ext}`);
      try {
        if (fs.existsSync(fp) && fs.statSync(fp).size > 60000) return fp;
      } catch (_) {}
    }
  }
  const savedSrc = getSavedTrackSource(artist, title);
  if (savedSrc && savedSrc.resolvedId) {
    const cleanSaved = cleanTrackId(savedSrc.resolvedId);
    for (const ext of extensions) {
      const fp = path.join(CACHE_DIR, `${cleanSaved}${ext}`);
      try {
        if (fs.existsSync(fp) && fs.statSync(fp).size > 60000) return fp;
      } catch (_) {}
    }
  }
  const targetTitle = title.toLowerCase().trim();
  const targetArtist = (artist || '').toLowerCase().trim();
  const targetKey = getTrackNormalizedKey(artist, title);
  for (const [cid, meta] of Object.entries(trackMetadataIndex)) {
    if (cid === '__sources' || !meta) continue;
    const metaTitle = (meta.title || '').toLowerCase().trim();
    const metaArtist = (meta.artist || '').toLowerCase().trim();
    const directMatch = metaTitle === targetTitle && (!artist || !meta.artist || metaArtist === targetArtist || metaArtist.includes(targetArtist));
    const keyMatch = Boolean(targetKey && getTrackNormalizedKey(meta.artist, meta.title) === targetKey);
    if (directMatch || keyMatch) {
      for (const ext of extensions) {
        const fp = path.join(CACHE_DIR, `${cid}${ext}`);
        if (fs.existsSync(fp)) return fp;
      }
    }
  }
  return null;
}

async function pruneDiskCache() {
  try {
    if (!fs.existsSync(CACHE_DIR)) return;
    const files = await fs.promises.readdir(CACHE_DIR);
    const now = Date.now();
    for (const file of files) {
      const fullPath = path.join(CACHE_DIR, file);
      try {
        const stat = await fs.promises.stat(fullPath);
        if (file.includes('.temp.')) {
          if (now - stat.mtimeMs > 10 * 60 * 1000) {
            await fs.promises.unlink(fullPath);
          }
          continue;
        }
        if (stat.size < 1000) {
          await fs.promises.unlink(fullPath);
          const ext = path.extname(file).toLowerCase();
          if (CACHE_AUDIO_EXT_PRIORITY.has(ext)) {
            const cid = file.slice(0, -ext.length);
            if (cachedFileIndex.get(cid) === fullPath) cachedFileIndex.delete(cid);
          }
          continue;
        }
      } catch (e) {}
    }
  } catch (e) {
    console.warn('Prune cache error:', e);
  }
}

module.exports = {
  boundMap,
  initStorageCacheController,
  getTrackMetadataIndex: () => trackMetadataIndex,
  getLibraryIndex: () => libraryIndex,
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
  refreshCachedFileIndex,
  pruneDiskCache,
  searchCache,
  streamCache,
  urlCache,
  lyricsCache,
  vibeCache,
  ytArtistCache,
  scClientCache,
  downloadingSet,
  prefetchingSet,
  downloadInFlight,
  cacheMaintenanceTimer,
  sseClients,
  currentAppState,
  YT_PLAYER_CLIENTS,
  YT_EXTRACTOR_ARGS,
  ytContentLengthByUrl
};
