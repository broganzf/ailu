"use strict";

const fs = require('fs');
const path = require('path');

let LIBRARY_DIR = '';
let CACHE_DIR = '';
let THUMBNAILS_DIR = '';
let METADATA_PATH = '';
let MAX_BODY_BYTES = 2 * 1024 * 1024;
let getActivePort = () => 38472;

let libraryIndex = {};
let trackMetadataIndex = {};
let saveLibraryIndex = () => {};
let saveTrackMetadata = () => {};
let saveTrackSource = () => {};
let deleteSavedTrackSource = () => {};
let getMetaCacheId = () => '';
let cleanTrackId = (id) => id;
let findCachedFile = async () => null;
let findCachedFileByMeta = () => null;
let unregisterCachedFile = () => {};
let clearCachedFileIndex = () => {};
let safeJsonParse = (val, fb) => fb;
let streamUrlCache = new Map();
let handleLibraryFile = () => {};

function initLibraryRoutesController(deps) {
  if (deps.LIBRARY_DIR) LIBRARY_DIR = deps.LIBRARY_DIR;
  if (deps.CACHE_DIR) CACHE_DIR = deps.CACHE_DIR;
  if (deps.THUMBNAILS_DIR) THUMBNAILS_DIR = deps.THUMBNAILS_DIR;
  if (deps.METADATA_PATH) METADATA_PATH = deps.METADATA_PATH;
  if (deps.MAX_BODY_BYTES) MAX_BODY_BYTES = deps.MAX_BODY_BYTES;
  if (deps.getActivePort) getActivePort = deps.getActivePort;
  if (deps.libraryIndex) libraryIndex = deps.libraryIndex;
  if (deps.trackMetadataIndex) trackMetadataIndex = deps.trackMetadataIndex;
  if (deps.saveLibraryIndex) saveLibraryIndex = deps.saveLibraryIndex;
  if (deps.saveTrackMetadata) saveTrackMetadata = deps.saveTrackMetadata;
  if (deps.saveTrackSource) saveTrackSource = deps.saveTrackSource;
  if (deps.deleteSavedTrackSource) deleteSavedTrackSource = deps.deleteSavedTrackSource;
  if (deps.getMetaCacheId) getMetaCacheId = deps.getMetaCacheId;
  if (deps.cleanTrackId) cleanTrackId = deps.cleanTrackId;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.findCachedFileByMeta) findCachedFileByMeta = deps.findCachedFileByMeta;
  if (deps.unregisterCachedFile) unregisterCachedFile = deps.unregisterCachedFile;
  if (deps.clearCachedFileIndex) clearCachedFileIndex = deps.clearCachedFileIndex;
  if (deps.safeJsonParse) safeJsonParse = deps.safeJsonParse;
  if (deps.streamUrlCache) streamUrlCache = deps.streamUrlCache;
  if (deps.handleLibraryFile) handleLibraryFile = deps.handleLibraryFile;
}

async function handleLibraryRoute(req, res, parsedUrl) {
if (parsedUrl.pathname === '/api/library-add' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const items = Array.isArray(payload.items) ? payload.items : [];
        const fileRegex = /^local_[a-f0-9]{12}\.[a-z0-9]+$/;
        let addedCount = 0;
        for (const item of items) {
          if (!item || !item.id || !item.file) continue;
          if (!fileRegex.test(item.file)) continue;
          const fullPath = path.join(LIBRARY_DIR, item.file);
          if (!fs.existsSync(fullPath)) continue;

          let rawName = (item.name || '').trim();
          let cleanName = rawName.replace(/^\d+(?:[.\s-]+)\s*/, '').trim() || rawName || 'Untitled';

          const dashIdx = cleanName.indexOf(' - ');
          let artist = 'Unknown artist';
          let title = cleanName;
          if (dashIdx !== -1) {
            artist = cleanName.slice(0, dashIdx).trim() || 'Unknown artist';
            title = cleanName.slice(dashIdx + 3).trim() || cleanName;
          }

          libraryIndex[item.id] = {
            id: item.id,
            file: item.file,
            ext: item.ext || path.extname(item.file).slice(1).toLowerCase(),
            title: title,
            artist: artist,
            duration: 0,
            addedAt: Date.now()
          };
          addedCount++;
        }
        saveLibraryIndex();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, count: addedCount }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return true;
  }

if (parsedUrl.pathname === '/api/library-update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const { id, duration } = payload;
        if (id && libraryIndex[id] && typeof duration === 'number' && !isNaN(duration)) {
          libraryIndex[id].duration = duration;
          saveLibraryIndex();
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return true;
  }

if (parsedUrl.pathname === '/api/library') {
    const list = Object.values(libraryIndex)
      .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
      .map(item => ({
        id: item.id,
        platform: 'local',
        title: item.title,
        artist: item.artist,
        duration: Number(item.duration) || 0,
        thumbnail: ''
      }));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(list));
    return true;
  }

if (parsedUrl.pathname === '/api/library-file') {
    const trackId = parsedUrl.query.id || '';
    await handleLibraryFile(req, res, trackId);
    return true;
  }

if (parsedUrl.pathname === '/api/library-remove' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        if (payload.clearAll) {
          try {
            if (fs.existsSync(LIBRARY_DIR)) {
              const files = fs.readdirSync(LIBRARY_DIR);
              for (const f of files) {
                try { fs.unlinkSync(path.join(LIBRARY_DIR, f)); } catch (e) {}
              }
            }
          } catch (e) {}
          for (const k of Object.keys(libraryIndex)) delete libraryIndex[k];
          saveLibraryIndex();
        } else if (Array.isArray(payload.ids)) {
          for (const id of payload.ids) {
            if (id && libraryIndex[id]) {
              const item = libraryIndex[id];
              if (item.file) {
                const fullPath = path.join(LIBRARY_DIR, item.file);
                try {
                  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
                } catch (e) {}
              }
              delete libraryIndex[id];
            }
          }
          saveLibraryIndex();
        } else {
          const id = payload.id || parsedUrl.query.id || '';
          if (id && libraryIndex[id]) {
            const item = libraryIndex[id];
            if (item.file) {
              const fullPath = path.join(LIBRARY_DIR, item.file);
              try {
                if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
              } catch (e) {}
            }
            delete libraryIndex[id];
            saveLibraryIndex();
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return true;
  }


  return false;
}

async function handleOfflineRoute(req, res, parsedUrl) {
  const ACTIVE_PORT = getActivePort();
if (parsedUrl.pathname === '/api/offline-library') {
    const tracks = [];
    let totalBytes = 0;
    try {
      const files = await fs.promises.readdir(CACHE_DIR);
      const audioExtRegex = /\.(opus|webm|m4a|mp3)$/i;
      for (const file of files) {
        if (audioExtRegex.test(file) && !file.includes('.temp.')) {
          const cleanId = file.replace(audioExtRegex, '');
          const stat = await fs.promises.stat(path.join(CACHE_DIR, file));
          totalBytes += stat.size;
          const meta = trackMetadataIndex[cleanId] || {};
          tracks.push({
            id: meta.id || cleanId,
            cleanId: cleanId,
            title: meta.title || cleanId,
            artist: meta.artist || 'Unknown artist',
            duration: meta.duration || 0,
            thumbnail: meta.thumbnail || '',
            localThumbnail: fs.existsSync(path.join(THUMBNAILS_DIR, `${cleanId}.jpg`)) ? `http://127.0.0.1:${ACTIVE_PORT}/api/local-thumbnail?id=${cleanId}` : (meta.thumbnail || ''),
            platform: meta.platform || 'youtube',
            fileSize: stat.size,
            lastPlayed: meta.lastPlayed || stat.mtimeMs,
            analysis: meta.analysis || null
          });
        }
      }
    } catch (e) {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, count: tracks.length, totalBytes, tracks }));
    return true;
  }

if (parsedUrl.pathname === '/api/track-analysis') {
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const cleanId = cleanTrackId(payload.id || '');
          if (cleanId && payload.analysis) {
            saveTrackMetadata(cleanId, { analysis: payload.analysis });
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
      });
      return true;
    }
    const cleanId = cleanTrackId(parsedUrl.query.id || '');
    const meta = trackMetadataIndex[cleanId] || {};
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, analysis: meta.analysis || null }));
    return true;
  }

if (parsedUrl.pathname === '/api/save-track-source' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (body.length < MAX_BODY_BYTES) body += chunk; });
    req.on('end', () => {
      const payload = safeJsonParse(body, {});
      if (payload.artist || payload.title) {
        saveTrackSource(payload.artist || '', payload.title || '', {
          resolvedId: payload.resolvedId || '',
          url: payload.url || '',
          platform: payload.platform || 'ytmusic',
          sourceMeta: payload.sourceMeta || null
        });
      }
      try { streamUrlCache.clear(); } catch (_) {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    });
    return true;
  }

if (parsedUrl.pathname === '/api/offline-delete' && req.method === 'POST') {
    const trackId = parsedUrl.query.id || '';
    const qTitle = parsedUrl.query.title || '';
    const qArtist = parsedUrl.query.artist || '';
    const cleanId = cleanTrackId(trackId);
    const metaCacheId = getMetaCacheId(qArtist, qTitle);
    const idsToDelete = Array.from(new Set([cleanId, metaCacheId].filter(Boolean)));
    for (const cid of idsToDelete) {
      const p = await findCachedFile(cid);
      try { if (p && fs.existsSync(p)) await fs.promises.unlink(p); } catch (_) {}
      unregisterCachedFile(cid);
      delete trackMetadataIndex[cid];
    }
    const byMetaPath = (qTitle || qArtist) ? findCachedFileByMeta(qTitle, qArtist) : null;
    try { if (byMetaPath && fs.existsSync(byMetaPath)) await fs.promises.unlink(byMetaPath); } catch (_) {}
    if (qTitle || qArtist) {
      deleteSavedTrackSource(qArtist, qTitle);
      for (const [k, v] of Object.entries(trackMetadataIndex)) {
        if (k !== '__sources' && v && v.title === qTitle && v.artist === qArtist) {
          delete trackMetadataIndex[k];
        }
      }
    }
    const thumbPath = cleanId ? path.join(THUMBNAILS_DIR, `${cleanId}.jpg`) : null;
    try { if (thumbPath && fs.existsSync(thumbPath)) await fs.promises.unlink(thumbPath); } catch (_) {}
    try { streamUrlCache.clear(); } catch (_) {}
    try { fs.writeFileSync(METADATA_PATH, JSON.stringify(trackMetadataIndex, null, 2), 'utf-8'); } catch (e) {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return true;
  }

if (parsedUrl.pathname === '/api/clear-offline-library' && req.method === 'POST') {
    try {
      const files = await fs.promises.readdir(CACHE_DIR);
      const audioExtRegex = /\.(opus|webm|m4a|mp3)$/i;
      for (const file of files) {
        if (audioExtRegex.test(file)) {
          try { await fs.promises.unlink(path.join(CACHE_DIR, file)); } catch (e) {}
        }
      }
      clearCachedFileIndex('cache');
      const thumbFiles = await fs.promises.readdir(THUMBNAILS_DIR);
      for (const file of thumbFiles) {
        try { await fs.promises.unlink(path.join(THUMBNAILS_DIR, file)); } catch (e) {}
      }
      for (const k of Object.keys(trackMetadataIndex)) delete trackMetadataIndex[k];
      saveLibraryIndex();
      try { fs.writeFileSync(METADATA_PATH, '{}', 'utf-8'); } catch (e) {}
    } catch (e) {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return true;
  }


  return false;
}

module.exports = {
  initLibraryRoutesController,
  handleLibraryRoute,
  handleOfflineRoute
};
