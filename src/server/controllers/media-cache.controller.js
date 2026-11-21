"use strict";

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { spawn } = require('child_process');

let THUMBNAILS_DIR = '';
let CACHE_DIR = '';
let fetch = globalThis.fetch;
let cleanTrackId = (id) => id;
let findCachedFile = async () => null;
let registerCachedFile = () => {};
let saveTrackMetadata = () => {};
let downloadingSet = new Set();
let prefetchingSet = new Set();
let YT_EXTRACTOR_ARGS = '';
let getMetaCacheId = () => '';
let googleVideoUserAgent = () => 'Mozilla/5.0';
let ytDlpCommand = (args) => ({ bin: 'yt-dlp', args });
let logger = console;
let bgYtDlp = (fn) => fn();
let DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
let normalizeSoundCloudUrl = (u) => u;
let streamUrlCache = new Map();
let streamInfoInflight = new Map();
let fetchDirectSoundCloudStreamServer = async () => null;
let extractYtIdFromAny = (s) => (s || '');
let fetchDirectYoutubeStreamServer = async () => null;
let ACTIVE_PORT = 38472;
let PORT = 38472;
let getActivePort = () => ACTIVE_PORT || PORT;
let getSavedTrackSource = () => null;
let cacheSet = (map, k, v) => map.set(k, v);

async function linkOrCopyFile(srcPath, destPath) {
  try {
    await fs.promises.link(srcPath, destPath);
  } catch (err) {
    if (err && (err.code === 'EXDEV' || err.code === 'EPERM' || err.code === 'ENOTSUP')) {
      try { await fs.promises.copyFile(srcPath, destPath); } catch (_) {}
    } else if (err && err.code !== 'EEXIST') {
      try { await fs.promises.copyFile(srcPath, destPath); } catch (_) {}
    }
  }
}

function initMediaCacheController(deps) {
  if (deps.THUMBNAILS_DIR) THUMBNAILS_DIR = deps.THUMBNAILS_DIR;
  if (deps.CACHE_DIR) CACHE_DIR = deps.CACHE_DIR;
  if (deps.fetch) fetch = deps.fetch;
  if (deps.cleanTrackId) cleanTrackId = deps.cleanTrackId;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.registerCachedFile) registerCachedFile = deps.registerCachedFile;
  if (deps.saveTrackMetadata) saveTrackMetadata = deps.saveTrackMetadata;
  if (deps.downloadingSet) downloadingSet = deps.downloadingSet;
  if (deps.prefetchingSet) prefetchingSet = deps.prefetchingSet;
  if (deps.YT_EXTRACTOR_ARGS) YT_EXTRACTOR_ARGS = deps.YT_EXTRACTOR_ARGS;
  if (deps.getMetaCacheId) getMetaCacheId = deps.getMetaCacheId;
  if (deps.googleVideoUserAgent) googleVideoUserAgent = deps.googleVideoUserAgent;
  if (deps.ytDlpCommand) ytDlpCommand = deps.ytDlpCommand;
  if (deps.logger) logger = deps.logger;
  if (deps.bgYtDlp) bgYtDlp = deps.bgYtDlp;
  if (deps.DOWNLOAD_TIMEOUT_MS) DOWNLOAD_TIMEOUT_MS = deps.DOWNLOAD_TIMEOUT_MS;
  if (deps.normalizeSoundCloudUrl) normalizeSoundCloudUrl = deps.normalizeSoundCloudUrl;
  if (deps.streamUrlCache) streamUrlCache = deps.streamUrlCache;
  if (deps.streamInfoInflight) streamInfoInflight = deps.streamInfoInflight;
  if (deps.fetchDirectSoundCloudStreamServer) fetchDirectSoundCloudStreamServer = deps.fetchDirectSoundCloudStreamServer;
  if (deps.extractYtIdFromAny) extractYtIdFromAny = deps.extractYtIdFromAny;
  if (deps.fetchDirectYoutubeStreamServer) fetchDirectYoutubeStreamServer = deps.fetchDirectYoutubeStreamServer;
  if (deps.ACTIVE_PORT) ACTIVE_PORT = deps.ACTIVE_PORT;
  if (deps.PORT) PORT = deps.PORT;
  if (typeof deps.getActivePort === 'function') getActivePort = deps.getActivePort;
  if (typeof deps.getSavedTrackSource === 'function') getSavedTrackSource = deps.getSavedTrackSource;
  if (deps.cacheSet) cacheSet = deps.cacheSet;
}

async function lookupCoverArt(artist, title) {
  const key = crypto.createHash('sha1').update(`${artist}\u0000${title}`.toLowerCase()).digest('hex').slice(0, 16);
  const dest = path.join(THUMBNAILS_DIR, `cover-${key}.jpg`);
  if (fs.existsSync(dest)) return dest;
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(`${artist} ${title}`)}&entity=song&limit=5`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    const item = (data.results || [])[0];
    if (!item || !item.artworkUrl100) return null;
    const art = await fetch(item.artworkUrl100.replace('100x100', '600x600'), { signal: AbortSignal.timeout(8000) });
    if (!art.ok) return null;
    const buf = Buffer.from(await art.arrayBuffer());
    if (buf.length < 500) return null;
    await fs.promises.writeFile(dest, buf);
    return dest;
  } catch (e) {
    return null;
  }
}

// Track cover and credits handlers extracted to controllers/metadata.controller.js

async function imageContentType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length > 6 && buf.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  return 'image/jpeg';
}

async function cacheThumbnailToDisk(cleanId, thumbnailUrl) {
  if (!cleanId || !thumbnailUrl || !thumbnailUrl.startsWith('http')) return null;
  const destPath = path.join(THUMBNAILS_DIR, `${cleanId}.jpg`);
  if (fs.existsSync(destPath)) return destPath;
  try {
    const res = await fetch(thumbnailUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > 500) {
      await fs.promises.writeFile(destPath, buffer);
      return destPath;
    }
  } catch (e) {}
  return null;
}

async function cacheResolvedStreamToDisk(rawStreamUrl, primaryCleanId, secondaryCleanId, platform, meta = {}) {
  const metaCacheId = getMetaCacheId(meta.artist, meta.title);
  const ids = Array.from(new Set([cleanTrackId(primaryCleanId), cleanTrackId(secondaryCleanId), metaCacheId].filter(Boolean)));
  if (!ids.length || !rawStreamUrl || rawStreamUrl.includes('.m3u8')) return;
  const mainId = ids[0];
  if (downloadingSet.has(mainId) || await findCachedFile(mainId)) return;
  downloadingSet.add(mainId);

  const ext = (rawStreamUrl.includes('mime=audio%2Fwebm') || rawStreamUrl.includes('mime=audio/webm')) ? '.webm'
            : (rawStreamUrl.includes('.mp3') ? '.mp3' : '.m4a');
  const tempPath = path.join(CACHE_DIR, `${mainId}.temp${ext}`);
  const finalPath = path.join(CACHE_DIR, `${mainId}${ext}`);

  if (meta.thumbnail) {
    cacheThumbnailToDisk(mainId, meta.thumbnail).then(async (thumbPath) => {
      if (!thumbPath) return;
      for (const id of ids) {
        if (id === mainId) continue;
        const aliasThumb = path.join(THUMBNAILS_DIR, `${id}.jpg`);
        await linkOrCopyFile(thumbPath, aliasThumb);
      }
    }).catch(() => {});
  }

  try {
    let parsed;
    try { parsed = new URL(rawStreamUrl); } catch (_) { downloadingSet.delete(mainId); return; }
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
    if (parsed.hostname.endsWith('googlevideo.com')) {
      headers['User-Agent'] = googleVideoUserAgent(parsed);
      headers['Range'] = 'bytes=0-';
    }
    const resp = await fetch(rawStreamUrl, { headers, signal: AbortSignal.timeout(45000) });
    if (!resp.ok || !resp.body) throw new Error('HTTP ' + resp.status);
    if (typeof Readable.fromWeb === 'function' && typeof resp.body.getReader === 'function') {
      await pipeline(Readable.fromWeb(resp.body), fs.createWriteStream(tempPath));
    } else {
      const arrayBuf = await resp.arrayBuffer();
      await fs.promises.writeFile(tempPath, Buffer.from(arrayBuf));
    }
    const st = await fs.promises.stat(tempPath);
    if (st.size > 64000) {
      await fs.promises.rename(tempPath, finalPath);
      registerCachedFile(mainId, finalPath);
      for (const id of ids) {
        if (id !== mainId) {
          const aliasPath = path.join(CACHE_DIR, `${id}${ext}`);
          if (!fs.existsSync(aliasPath)) {
            await linkOrCopyFile(finalPath, aliasPath);
          }
          registerCachedFile(id, aliasPath);
        }
        saveTrackMetadata(id, {
          id,
          title: meta.title || '',
          artist: meta.artist || '',
          duration: meta.duration || 0,
          thumbnail: meta.thumbnail || '',
          platform: platform || 'ytmusic',
          fileSize: st.size
        });
      }
    } else {
      try { await fs.promises.unlink(tempPath); } catch (_) {}
    }
  } catch (_) {
    try { if (fs.existsSync(tempPath)) await fs.promises.unlink(tempPath); } catch (_) {}
    downloadingSet.delete(mainId);
    const ytVid = [secondaryCleanId, primaryCleanId].find(x => /^[a-zA-Z0-9_-]{11}$/.test(String(x || '').trim()));
    if (ytVid) {
      downloadTrackToDisk('https://www.youtube.com/watch?v=' + ytVid, primaryCleanId || ytVid, platform, meta).catch(() => {});
    }
  } finally {
    downloadingSet.delete(mainId);
  }
}

async function downloadTrackToDisk(trackUrl, trackId, platform, meta = {}) {
  const safeTrackUrl = String(trackUrl || '').trim();
  if (!safeTrackUrl || safeTrackUrl.startsWith('-')) return;
  const cleanId = cleanTrackId(trackId);
  if (downloadingSet.has(cleanId) || await findCachedFile(cleanId)) return;
  downloadingSet.add(cleanId);

  const tempBase = path.join(CACHE_DIR, `${cleanId}.temp`);

  const args = [
    '--no-config',
    '--no-playlist',
    '--no-warnings',
    '-x',
    '--audio-format', 'best',
    '-o', `${tempBase}.%(ext)s`
  ];

  if (platform === 'youtube') {
    args.push('--extractor-args', YT_EXTRACTOR_ARGS);
  }

  args.push('--', safeTrackUrl);

  if (meta.thumbnail) {
    cacheThumbnailToDisk(cleanId, meta.thumbnail).catch(() => {});
  }

  let cmd;
  try { cmd = ytDlpCommand(args); } catch (e) { downloadingSet.delete(cleanId); try { logger.error('Download command error: ' + (meta.title || trackId), e); } catch (_) {} return; }

  bgYtDlp(() => new Promise((done) => {
    const proc = spawn(cmd.bin, cmd.args, { windowsHide: true });
    let downloadTimer = null;
    if (DOWNLOAD_TIMEOUT_MS > 0) {
      downloadTimer = setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch (e) {}
      }, DOWNLOAD_TIMEOUT_MS);
    }
    let downloadStderr = '';
    if (proc.stdout) proc.stdout.resume();
    if (proc.stderr) proc.stderr.on('data', (d) => { downloadStderr += d.toString(); });
    proc.on('close', async (code) => {
      if (downloadTimer) clearTimeout(downloadTimer);
      downloadingSet.delete(cleanId);
      if (code !== 0 && downloadStderr) console.error('download failed:', downloadStderr.slice(0, 500));
      if (code === 0) {
        try {
          const files = await fs.promises.readdir(CACHE_DIR);
          const tempFile = files.map(f => path.join(CACHE_DIR, f)).find(f => f.startsWith(tempBase + '.') && !f.endsWith('.part'));
          if (tempFile) {
            const stat = await fs.promises.stat(tempFile);
            if (stat.size > 60000) {
              const ext = path.extname(tempFile);
              const outputPath = path.join(CACHE_DIR, `${cleanId}${ext}`);
              await fs.promises.rename(tempFile, outputPath);
              registerCachedFile(cleanId, outputPath);
              const metaCacheId = getMetaCacheId(meta.artist, meta.title);
              const allIds = Array.from(new Set([cleanId, metaCacheId].filter(Boolean)));
              for (const aliasId of allIds) {
                if (aliasId !== cleanId) {
                  const aliasPath = path.join(CACHE_DIR, `${aliasId}${ext}`);
                  if (!fs.existsSync(aliasPath)) {
                    await linkOrCopyFile(outputPath, aliasPath);
                  }
                  registerCachedFile(aliasId, aliasPath);
                }
                saveTrackMetadata(aliasId, {
                  id: trackId,
                  title: meta.title || '',
                  artist: meta.artist || '',
                  duration: meta.duration || 0,
                  thumbnail: meta.thumbnail || '',
                  platform: platform || 'youtube',
                  fileSize: stat.size
                });
              }
            } else {
              try { await fs.promises.unlink(tempFile); } catch (e) {}
            }
          }
        } catch (e) {}
      } else {
        try { logger.error('Download failure: ' + (meta.title || trackId) + ' (exit code ' + code + ')'); } catch (_) {}
        try {
          const files = await fs.promises.readdir(CACHE_DIR);
          for (const f of files) {
            if (f.startsWith(`${cleanId}.temp`)) {
              try { await fs.promises.unlink(path.join(CACHE_DIR, f)); } catch (e) {}
            }
          }
        } catch (e) {}
      }
      done();
    });
    proc.on('error', (err) => {
      if (downloadTimer) clearTimeout(downloadTimer);
      downloadingSet.delete(cleanId);
      try { logger.error('Download spawn error: ' + (meta.title || trackId), err); } catch (_) {}
      done();
    });
  })).catch(() => { downloadingSet.delete(cleanId); });
}

async function prefetchTrack(trackUrl, trackId, platform, qualityParam = 'medium', title = '', artist = '') {
  trackUrl = normalizeSoundCloudUrl(trackUrl);
  let cleanId = cleanTrackId(trackId);
  if (!cleanId && trackUrl && trackUrl.includes('v=')) {
    cleanId = cleanTrackId(trackUrl.split('v=')[1].split('&')[0]);
  }
  const rawQual = String(qualityParam || 'medium').toLowerCase().trim();
  const quality = (rawQual === 'low' || rawQual === 'medium' || rawQual === 'high' || rawQual === 'max') ? rawQual : 'medium';
  const cleanArtist = String(artist || '').toLowerCase().trim();
  const cleanTitle = String(title || '').toLowerCase().trim();
  const metaStreamKey = (cleanArtist && cleanTitle) ? `${cleanArtist}::${cleanTitle}_${quality}` : null;
  if (!extractYtIdFromAny(cleanId) && artist && title) {
    const saved = getSavedTrackSource(artist, title);
    if (saved && saved.resolvedId && extractYtIdFromAny(saved.resolvedId)) {
      cleanId = cleanTrackId(saved.resolvedId);
    }
  }
  const baseId = (cleanId || trackUrl || (cleanArtist && cleanTitle ? `${cleanArtist}_${cleanTitle}` : '')).toLowerCase();
  if (!baseId) return;
  const cacheKey = baseId + '_' + quality;
  if (!cacheKey || prefetchingSet.size > 3) return;
  if (streamUrlCache.has(cacheKey) || (metaStreamKey && streamUrlCache.has(metaStreamKey)) || prefetchingSet.has(cacheKey) || streamInfoInflight.has(cacheKey)) return;
  prefetchingSet.add(cacheKey);
  let resolveInflight;
  const inflightPromise = new Promise(resolve => { resolveInflight = resolve; });
  streamInfoInflight.set(cacheKey, inflightPromise);
  let streamUrl = null;
  try {
    if (platform === 'soundcloud' || (trackUrl && trackUrl.includes('soundcloud.com'))) {
      streamUrl = await fetchDirectSoundCloudStreamServer(trackUrl || cleanId, '');
    } else if (cleanId && extractYtIdFromAny(cleanId)) {
      streamUrl = await fetchDirectYoutubeStreamServer(cleanId, quality);
    }
    if (streamUrl) {
      const livePort = typeof getActivePort === 'function' ? getActivePort() : 0;
      const portVal = livePort || (typeof ACTIVE_PORT !== 'undefined' ? ACTIVE_PORT : PORT);
      const isHls = streamUrl.includes('.m3u8');
      const proxied = 'http://127.0.0.1:' + portVal + '/api/audio-proxy?url=' + encodeURIComponent(streamUrl);
      const data = {
        success: true,
        isLocal: false,
        streamUrl: isHls ? streamUrl : proxied,
        rawStreamUrl: streamUrl,
        proxyUrl: proxied,
        isHls: isHls
      };
      const entry = { timestamp: Date.now(), data };
      cacheSet(streamUrlCache, cacheKey, entry);
      if (cleanId) cacheSet(streamUrlCache, cleanId.toLowerCase() + '_' + quality, entry);
      if (metaStreamKey) cacheSet(streamUrlCache, metaStreamKey, entry);
    }
  } catch (_) {
  } finally {
    resolveInflight(streamUrl);
    if (streamInfoInflight.get(cacheKey) === inflightPromise) {
      streamInfoInflight.delete(cacheKey);
    }
    prefetchingSet.delete(cacheKey);
  }
}



module.exports = {
  initMediaCacheController,
  lookupCoverArt,
  imageContentType,
  cacheThumbnailToDisk,
  cacheResolvedStreamToDisk,
  downloadTrackToDisk,
  prefetchTrack
};
