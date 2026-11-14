"use strict";

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { streamUrlCache } = require('./stream.controller');
const { artistCache } = require('./artist.controller');

let DATA_DIR = '';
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

function initStorageCacheController(deps) {
  if (deps.DATA_DIR) DATA_DIR = deps.DATA_DIR;
  if (deps.CACHE_DIR) CACHE_DIR = deps.CACHE_DIR;
  if (deps.METADATA_PATH) METADATA_PATH = deps.METADATA_PATH;
  if (deps.LIBRARY_INDEX_PATH) LIBRARY_INDEX_PATH = deps.LIBRARY_INDEX_PATH;
  if (deps.LIBRARY_DIR) LIBRARY_DIR = deps.LIBRARY_DIR;
  if (deps.getTrackNormalizedKey) getTrackNormalizedKey = deps.getTrackNormalizedKey;
}

let trackMetadataIndex = {};
try {
  if (fs.existsSync(METADATA_PATH)) {
    trackMetadataIndex = JSON.parse(fs.readFileSync(METADATA_PATH, 'utf-8'));
  }
} catch (e) {
  trackMetadataIndex = {};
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
  try {
    fs.writeFileSync(METADATA_PATH, JSON.stringify(trackMetadataIndex, null, 2), 'utf-8');
  } catch (_) {}
}

function getSavedTrackSource(artist, title) {
  const key = getTrackNormalizedKey(artist, title);
  if (!key || key === '::') return null;
  if (!trackMetadataIndex.__sources || typeof trackMetadataIndex.__sources !== 'object') return null;
  return trackMetadataIndex.__sources[key] || null;
}

function deleteSavedTrackSource(artist, title) {
  const key = getTrackNormalizedKey(artist, title);
  if (!key || key === '::') return;
  if (trackMetadataIndex.__sources && trackMetadataIndex.__sources[key]) {
    delete trackMetadataIndex.__sources[key];
    try {
      fs.writeFileSync(METADATA_PATH, JSON.stringify(trackMetadataIndex, null, 2), 'utf-8');
    } catch (_) {}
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
    fs.writeFileSync(METADATA_PATH, JSON.stringify(trackMetadataIndex, null, 2), 'utf-8');
  } catch (e) {}
}

let libraryIndex = {};
try {
  if (fs.existsSync(LIBRARY_PATH)) {
    libraryIndex = JSON.parse(fs.readFileSync(LIBRARY_PATH, 'utf-8'));
  }
} catch (e) {
  libraryIndex = {};
}

function saveLibraryIndex() {
  try {
    fs.writeFileSync(LIBRARY_PATH, JSON.stringify(libraryIndex, null, 2), 'utf-8');
  } catch (e) {}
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

[lyricsCache, searchCache, streamUrlCache, artistCache, scClientCache].forEach(m => {
  const origSet = m.set.bind(m);
  m.set = function(k, v) {
    const res = origSet(k, v);
    boundMap(m, m === streamUrlCache ? 150 : 35);
    return res;
  };
});

const cacheMaintenanceTimer = setInterval(() => {
  boundMap(searchCache, 20);
  boundMap(lyricsCache, 30);
  if (global.gc) { try { global.gc(); } catch (_) {} }
}, 300000);
cacheMaintenanceTimer.unref();

const MAX_CACHE_ENTRIES = 500;
function cacheSet(map, key, value, max = MAX_CACHE_ENTRIES) {
  if (!map.has(key) && map.size >= max) {
    map.delete(map.keys().next().value);
  }
  map.set(key, value);
  boundMap(map, 35);
}

let currentAppState = {};
const sseClients = new Set();
const YT_PLAYER_CLIENTS = ['default', 'android_vr'];
const YT_EXTRACTOR_ARGS = 'youtube:player_client=' + YT_PLAYER_CLIENTS.join(',');
const ytContentLengthByUrl = new Map();
function rememberYtContentLength(u, len) {
  const n = parseInt(len, 10);
  if (!u || !n) return;
  ytContentLengthByUrl.set(u, n);
  if (ytContentLengthByUrl.size > 300) ytContentLengthByUrl.delete(ytContentLengthByUrl.keys().next().value);
}
let lastGoodYtClient = null;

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

async function findCachedFile(trackId) {
  const cleanId = cleanTrackId(trackId);
  const extensions = ['.opus', '.webm', '.m4a', '.mp3'];
  for (const ext of extensions) {
    const filePath = path.join(CACHE_DIR, `${cleanId}${ext}`);
    try {
      const stat = await fs.promises.stat(filePath);
      if (stat.size > 60000 || (cleanId.startsWith('tt_') && stat.size > 1000)) {
        const now = new Date();
        try {
          await fs.promises.utimes(filePath, now, now);
        } catch (e) {}
        return filePath;
      }
    } catch (e) {}
  }
  for (const ext of extensions) {
    const filePath = path.join(LIBRARY_DIR, `${cleanId}${ext}`);
    try {
      const stat = await fs.promises.stat(filePath);
      if (stat.size > 1000) {
        return filePath;
      }
    } catch (e) {}
  }
  return null;
}

function findCachedFileByMeta(title, artist) {
  if (!fs.existsSync(METADATA_PATH)) {
    trackMetadataIndex = {};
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
          continue;
        }
      } catch (e) {}
    }
  } catch (e) {
    console.warn('Prune cache error:', e);
  }
}

pruneDiskCache();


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
  deleteSavedTrackSource,
  saveTrackMetadata,
  saveLibraryIndex,
  cacheSet,
  rememberYtContentLength,
  bgYtDlp,
  broadcastSSE,
  cleanTrackId,
  findCachedFile,
  findCachedFileByMeta,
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
