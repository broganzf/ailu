"use strict";

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let sseClients = new Set();
let currentAppState = {};
let handleDownload = () => {};
let handleTmpFile = () => {};
let handleEncode = () => {};
let prefetchTrack = () => {};
let cleanTrackId = (id) => id;
let findCachedFile = async () => null;
let getActivePort = () => 38472;
let handleStreamInfo = () => {};
let handleLocalTrack = () => {};
let handleDownloadedTrack = () => {};
let THUMBNAILS_DIR = '';
let thumbHostFails = new Map();
let lookupCoverArt = async () => null;
let imageContentType = () => 'image/jpeg';
let streamFileToResponse = () => {};
let handleAudioProxy = () => {};
let handleSaveCustomLyrics = () => {};
let fetchNetEaseWords = async () => [];
let handleLyrics = () => {};

function initMediaRoutesController(deps) {
  if (deps.sseClients) sseClients = deps.sseClients;
  if (deps.currentAppState) currentAppState = deps.currentAppState;
  if (deps.handleDownload) handleDownload = deps.handleDownload;
  if (deps.handleTmpFile) handleTmpFile = deps.handleTmpFile;
  if (deps.handleEncode) handleEncode = deps.handleEncode;
  if (deps.prefetchTrack) prefetchTrack = deps.prefetchTrack;
  if (deps.cleanTrackId) cleanTrackId = deps.cleanTrackId;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.getActivePort) getActivePort = deps.getActivePort;
  if (deps.handleStreamInfo) handleStreamInfo = deps.handleStreamInfo;
  if (deps.handleLocalTrack) handleLocalTrack = deps.handleLocalTrack;
  if (deps.handleDownloadedTrack) handleDownloadedTrack = deps.handleDownloadedTrack;
  if (deps.THUMBNAILS_DIR) THUMBNAILS_DIR = deps.THUMBNAILS_DIR;
  if (deps.thumbHostFails) thumbHostFails = deps.thumbHostFails;
  if (deps.lookupCoverArt) lookupCoverArt = deps.lookupCoverArt;
  if (deps.imageContentType) imageContentType = deps.imageContentType;
  if (deps.streamFileToResponse) streamFileToResponse = deps.streamFileToResponse;
  if (deps.handleAudioProxy) handleAudioProxy = deps.handleAudioProxy;
  if (deps.handleSaveCustomLyrics) handleSaveCustomLyrics = deps.handleSaveCustomLyrics;
  if (deps.fetchNetEaseWords) fetchNetEaseWords = deps.fetchNetEaseWords;
  if (deps.handleLyrics) handleLyrics = deps.handleLyrics;
}

async function handleMediaStreamRoute(req, res, parsedUrl) {
  const ACTIVE_PORT = getActivePort();
if (parsedUrl.pathname === '/api/lyrics-stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    sseClients.add(res);
    res.write(`data: ${JSON.stringify(currentAppState)}\n\n`);
    req.on('close', () => sseClients.delete(res));
    return;
  }

if (parsedUrl.pathname === '/api/download') {
    const trackUrl = parsedUrl.query.url || '';
    const trackId = parsedUrl.query.id || '';
    const streamUrl = parsedUrl.query.streamUrl || '';
    const title = parsedUrl.query.title || '';
    const artist = parsedUrl.query.artist || '';
    const format = parsedUrl.query.format || 'mp3';
    const quality = parsedUrl.query.quality || '0';
    const raw = parsedUrl.query.raw === '1' || parsedUrl.query.raw === 'true';
    let start = null;
    if (parsedUrl.query.start !== undefined && parsedUrl.query.start !== '') {
      const n = parseFloat(parsedUrl.query.start);
      if (!isNaN(n)) start = Math.max(0, n);
    }
    let end = null;
    if (parsedUrl.query.end !== undefined && parsedUrl.query.end !== '') {
      const n = parseFloat(parsedUrl.query.end);
      if (!isNaN(n)) end = Math.max(0, n);
    }
    return handleDownload(req, res, trackUrl, title, artist, format, quality, start, end, raw, trackId, streamUrl);
  }

if (parsedUrl.pathname === '/api/tmp-file') {
    return handleTmpFile(req, res, parsedUrl);
  }

if (parsedUrl.pathname === '/api/encode' && req.method === 'POST') {
    return handleEncode(req, res, parsedUrl);
  }


  return false;
}

async function handleMediaPlaybackRoute(req, res, parsedUrl) {
  const ACTIVE_PORT = getActivePort();
if (parsedUrl.pathname === '/api/prefetch') {
    const trackUrl = parsedUrl.query.url || '';
    const trackId = parsedUrl.query.id || '';
    const platform = parsedUrl.query.platform || 'ytmusic';
    prefetchTrack(trackUrl, trackId, platform);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true }));
  }

if (parsedUrl.pathname === '/api/check-cache') {
    const trackId = parsedUrl.query.id || '';
    const cleanId = cleanTrackId(trackId);
    const cachedFile = await findCachedFile(cleanId);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ 
      cached: !!cachedFile, 
      streamUrl: cachedFile ? `http://127.0.0.1:${ACTIVE_PORT}/api/local-track?id=${encodeURIComponent(cleanId)}` : null 
    }));
  }

if (parsedUrl.pathname === '/api/tools-status' || parsedUrl.pathname === '/api/tools/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(require('../tools').toolsStatus()));
  }

if (parsedUrl.pathname === '/api/tools-install' || parsedUrl.pathname === '/api/tools/install') {
    require('../tools').ensureTools().catch(() => {});
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ started: true }));
  }

if (parsedUrl.pathname === '/api/stream-info') {
    const trackUrl = parsedUrl.query.url || '';
    const trackId = parsedUrl.query.id || '';
    const platform = parsedUrl.query.platform || 'ytmusic';
    const title = parsedUrl.query.title || '';
    const artist = parsedUrl.query.artist || '';
    const duration = parsedUrl.query.duration || 0;
    const thumbnail = parsedUrl.query.thumbnail || '';
    const rawTimeout = parseInt(parsedUrl.query.timeout, 10);
    const timeoutSec = isNaN(rawTimeout) ? 20 : Math.max(5, Math.min(30, rawTimeout));
    return handleStreamInfo(req, res, trackUrl, trackId, platform, title, artist, duration, thumbnail, timeoutSec);
  }

if (parsedUrl.pathname === '/api/local-track') {
    const trackId = parsedUrl.query.id || '';
    return handleLocalTrack(req, res, trackId);
  }

if (parsedUrl.pathname === '/api/downloaded-track') {
    const name = parsedUrl.query.name || '';
    return handleDownloadedTrack(req, res, name);
  }


  return false;
}

async function handleMediaImageRoute(req, res, parsedUrl) {
  const ACTIVE_PORT = getActivePort();
if (parsedUrl.pathname === '/api/image-proxy') {
    const target = parsedUrl.query.url || '';
    if (!/^https?:\/\//i.test(target)) {
      res.writeHead(400);
      return res.end();
    }
    const key = crypto.createHash('sha1').update(target).digest('hex');
    const cachePath = path.join(THUMBNAILS_DIR, `proxy-${key}.img`);
    let buffer = null;
    try {
      if (fs.existsSync(cachePath)) buffer = await fs.promises.readFile(cachePath);
    } catch (e) {}
    let host = '';
    try { host = new URL(target).hostname; } catch (e) {}
    const hostDead = !!host && (thumbHostFails.get(host) || 0) > Date.now();
    if (!buffer && !hostDead) {
      try {
        const r = await fetch(target, {
          signal: AbortSignal.timeout(6000),
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' }
        });
        if (!r.ok) throw new Error(String(r.status));
        const data = Buffer.from(await r.arrayBuffer());
        if (data.length < 500) throw new Error('empty image');
        buffer = data;
        fs.promises.writeFile(cachePath, data).catch(() => {});
      } catch (e) {
        if (host) thumbHostFails.set(host, Date.now() + 600000);
      }
    }
    if (!buffer && parsedUrl.query.artist && parsedUrl.query.title) {
      const alt = await lookupCoverArt(parsedUrl.query.artist, parsedUrl.query.title);
      if (alt) {
        try { buffer = await fs.promises.readFile(alt); } catch (e) {}
      }
    }
    if (!buffer) {
      res.writeHead(302, { Location: target });
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': imageContentType(buffer), 'Cache-Control': 'public, max-age=31536000' });
    return res.end(buffer);
  }

if (parsedUrl.pathname === '/api/local-thumbnail') {
    const trackId = parsedUrl.query.id || '';
    const cleanId = cleanTrackId(trackId);
    const thumbPath = path.join(THUMBNAILS_DIR, `${cleanId}.jpg`);
    if (fs.existsSync(thumbPath)) {
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000' });
      return streamFileToResponse(fs.createReadStream(thumbPath), res);
    }
    res.writeHead(404);
    return res.end('Thumbnail not cached');
  }


  return false;
}

async function handleMediaLyricsProxyRoute(req, res, parsedUrl) {
  const ACTIVE_PORT = getActivePort();
if (parsedUrl.pathname === '/api/audio-proxy') {
    const targetUrl = parsedUrl.query.url || '';
    return handleAudioProxy(req, res, targetUrl);
  }

if (parsedUrl.pathname === '/api/save-custom-lyrics' && req.method === 'POST') {
    const title = parsedUrl.query.title || '';
    const artist = parsedUrl.query.artist || '';
    return handleSaveCustomLyrics(req, res, title, artist);
  }

if (parsedUrl.pathname === '/api/lyrics-words') {
    const title = parsedUrl.query.title || '';
    const artist = parsedUrl.query.artist || '';
    const duration = parseFloat(parsedUrl.query.duration) || 0;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json');
    try {
      const lines = await fetchNetEaseWords(title, artist, duration);
      if (lines && lines.length > 0) {
        res.writeHead(200);
        return res.end(JSON.stringify({ success: true, lines: lines }));
      }
    } catch (_) {}
    res.writeHead(200);
    return res.end(JSON.stringify({ success: false, lines: [] }));
  }

if (parsedUrl.pathname === '/api/lyrics') {
    const title = parsedUrl.query.title || '';
    const artist = parsedUrl.query.artist || '';
    const allowOnline = parsedUrl.query.online !== '0';
    const source = parsedUrl.query.source || 'auto';
    const duration = parseFloat(parsedUrl.query.duration) || 0;
    return handleLyrics(req, res, title, artist, allowOnline, source, duration);
  }


  return false;
}

module.exports = {
  initMediaRoutesController,
  handleMediaStreamRoute,
  handleMediaPlaybackRoute,
  handleMediaImageRoute,
  handleMediaLyricsProxyRoute
};
