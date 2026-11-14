"use strict";

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

let THUMBNAILS_DIR = '';
let CACHE_DIR = '';
let fetch = globalThis.fetch;
let executeYtDlp = async () => '';
let cleanTrackId = (id) => id;
let findCachedFile = async () => null;
let saveTrackMetadata = () => {};
let broadcastSSE = () => {};
let downloadingSet = new Set();
let prefetchingSet = new Set();
let downloadInFlight = new Map();
let YT_EXTRACTOR_ARGS = '';
let YT_PLAYER_CLIENTS = ['default', 'android_vr'];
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
let cacheSet = (map, k, v) => map.set(k, v);

function initMediaCacheController(deps) {
  if (deps.THUMBNAILS_DIR) THUMBNAILS_DIR = deps.THUMBNAILS_DIR;
  if (deps.CACHE_DIR) CACHE_DIR = deps.CACHE_DIR;
  if (deps.fetch) fetch = deps.fetch;
  if (deps.executeYtDlp) executeYtDlp = deps.executeYtDlp;
  if (deps.cleanTrackId) cleanTrackId = deps.cleanTrackId;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.saveTrackMetadata) saveTrackMetadata = deps.saveTrackMetadata;
  if (deps.broadcastSSE) broadcastSSE = deps.broadcastSSE;
  if (deps.downloadingSet) downloadingSet = deps.downloadingSet;
  if (deps.prefetchingSet) prefetchingSet = deps.prefetchingSet;
  if (deps.downloadInFlight) downloadInFlight = deps.downloadInFlight;
  if (deps.YT_EXTRACTOR_ARGS) YT_EXTRACTOR_ARGS = deps.YT_EXTRACTOR_ARGS;
  if (deps.YT_PLAYER_CLIENTS) YT_PLAYER_CLIENTS = deps.YT_PLAYER_CLIENTS;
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
    const res = await fetch(thumbnailUrl);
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
    ids.forEach(id => cacheThumbnailToDisk(id, meta.thumbnail).catch(() => {}));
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
    const arrayBuf = await resp.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length > 64000) {
      await fs.promises.writeFile(tempPath, buf);
      await fs.promises.rename(tempPath, finalPath);
      for (const id of ids) {
        if (id !== mainId) {
          const aliasPath = path.join(CACHE_DIR, `${id}${ext}`);
          if (!fs.existsSync(aliasPath)) {
            try { await fs.promises.copyFile(finalPath, aliasPath); } catch (_) {}
          }
        }
        saveTrackMetadata(id, {
          id,
          title: meta.title || '',
          artist: meta.artist || '',
          duration: meta.duration || 0,
          thumbnail: meta.thumbnail || '',
          platform: platform || 'ytmusic',
          fileSize: buf.length
        });
      }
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
  const cleanId = cleanTrackId(trackId);
  if (downloadingSet.has(cleanId) || await findCachedFile(cleanId)) return;
  downloadingSet.add(cleanId);

  const tempBase = path.join(CACHE_DIR, `${cleanId}.temp`);

  const args = [
    '--no-config',
    '--no-playlist',
    '--no-check-certificates',
    '--no-warnings',
    '-x',
    '--audio-format', 'best',
    '-o', `${tempBase}.%(ext)s`
  ];

  if (platform === 'youtube') {
    args.push('--extractor-args', YT_EXTRACTOR_ARGS);
  }

  args.push(trackUrl);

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
              const metaCacheId = getMetaCacheId(meta.artist, meta.title);
              const allIds = Array.from(new Set([cleanId, metaCacheId].filter(Boolean)));
              for (const aliasId of allIds) {
                if (aliasId !== cleanId) {
                  const aliasPath = path.join(CACHE_DIR, `${aliasId}${ext}`);
                  if (!fs.existsSync(aliasPath)) {
                    try { await fs.promises.copyFile(outputPath, aliasPath); } catch (_) {}
                  }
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

async function prefetchTrack(trackUrl, trackId, platform) {
  trackUrl = normalizeSoundCloudUrl(trackUrl);
  let cleanId = cleanTrackId(trackId);
  if (!cleanId && trackUrl && trackUrl.includes('v=')) {
    cleanId = cleanTrackId(trackUrl.split('v=')[1].split('&')[0]);
  }
  const quality = 'medium';
  const cacheKey = (cleanId || trackUrl).toLowerCase() + '_' + quality;
  if (!cacheKey || prefetchingSet.size > 2) return;
  if (streamUrlCache.has(cacheKey) || prefetchingSet.has(cacheKey) || streamInfoInflight.has(cacheKey)) return;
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
      const portVal = typeof ACTIVE_PORT !== 'undefined' ? ACTIVE_PORT : PORT;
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
      cacheSet(streamUrlCache, cacheKey, { timestamp: Date.now(), data });
      if (cleanId) cacheSet(streamUrlCache, cleanId + '_' + quality, { timestamp: Date.now(), data });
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
