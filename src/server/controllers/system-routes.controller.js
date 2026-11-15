"use strict";

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { safeJsonParse } = require('../utils/sanitizers');

let DEFAULTS_FILE = '';
let MAX_BODY_BYTES = 2 * 1024 * 1024;
let getSystemAudioOutputInfo = () => ({});
let fetchSoundCloudSearch = async () => [];
let ytmusicSearch = async () => [];
let directYoutubeSearch = async () => [];
let cleanTrackId = (id) => id;
let handleTranslateRequest = () => {};
let handleI18nBatch = () => {};
let currentAppState = {};
let broadcastSSE = () => {};
let checkProxyAlive = async () => false;
let executeYtDlp = async () => '';
let setServerActiveProxy = () => {};
let getServerActiveProxy = () => '';
let httpGetJson = async () => null;

function initSystemRoutesController(deps) {
  if (deps.DEFAULTS_FILE) DEFAULTS_FILE = deps.DEFAULTS_FILE;
  if (deps.MAX_BODY_BYTES) MAX_BODY_BYTES = deps.MAX_BODY_BYTES;
  if (deps.getSystemAudioOutputInfo) getSystemAudioOutputInfo = deps.getSystemAudioOutputInfo;
  if (deps.fetchSoundCloudSearch) fetchSoundCloudSearch = deps.fetchSoundCloudSearch;
  if (deps.ytmusicSearch) ytmusicSearch = deps.ytmusicSearch;
  if (deps.directYoutubeSearch) directYoutubeSearch = deps.directYoutubeSearch;
  if (deps.cleanTrackId) cleanTrackId = deps.cleanTrackId;
  if (deps.handleTranslateRequest) handleTranslateRequest = deps.handleTranslateRequest;
  if (deps.handleI18nBatch) handleI18nBatch = deps.handleI18nBatch;
  if (deps.currentAppState) currentAppState = deps.currentAppState;
  if (deps.broadcastSSE) broadcastSSE = deps.broadcastSSE;
  if (deps.checkProxyAlive) checkProxyAlive = deps.checkProxyAlive;
  if (deps.executeYtDlp) executeYtDlp = deps.executeYtDlp;
  if (deps.setServerActiveProxy) setServerActiveProxy = deps.setServerActiveProxy;
  if (deps.getServerActiveProxy) getServerActiveProxy = deps.getServerActiveProxy;
  if (deps.handleGetDefaultSettings) handleGetDefaultSettings = deps.handleGetDefaultSettings;
  if (deps.handleSaveDefaultSettings) handleSaveDefaultSettings = deps.handleSaveDefaultSettings;
  if (deps.httpGetJson) httpGetJson = deps.httpGetJson;
  else {
    try { httpGetJson = require('./youtube-direct.controller').httpGetJson; } catch (_) {}
  }
}

let handleGetDefaultSettings = () => {};
let handleSaveDefaultSettings = () => {};

async function handleSystemRoute(req, res, parsedUrl) {
  let serverActiveProxy = getServerActiveProxy();
if (parsedUrl.pathname === '/api/default-settings' && req.method === 'GET') {
    return handleGetDefaultSettings(req, res, DEFAULTS_FILE);
  }

if (parsedUrl.pathname === '/api/save-default-settings' && req.method === 'POST') {
    return handleSaveDefaultSettings(req, res, DEFAULTS_FILE, MAX_BODY_BYTES);
  }

if (parsedUrl.pathname === '/api/audio-output-info' && req.method === 'GET') {
    const info = await getSystemAudioOutputInfo();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(info));
  }

if (parsedUrl.pathname === '/api/check-playlist-unavailable' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      if (res.writableEnded) return;
      body += chunk;
      if (body.length > MAX_BODY_BYTES) {
        body = '';
        req.removeAllListeners('data');
        req.removeAllListeners('end');
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'payload too large' }));
        req.resume();
      }
    });
    req.on('end', async () => {
      try {
        const payload = safeJsonParse(body, {});
        const tracks = Array.isArray(payload.tracks) ? payload.tracks.slice(0, 50) : [];
        const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
        const badWords = ['slowed', 'reverb', 'sped up', 'remix', 'cover'];

        const unavailableIds = [];
        let cursor = 0;

        const worker = async () => {
          while (cursor < tracks.length) {
            const t = tracks[cursor++];
            if (!t) break;
            const primArtist = norm(String(t.artist || '').split(/[,;&\/]|feat\.?|ft\.?/i)[0]);
            const tTitle = norm(t.title);
            let hasMatch = false;

            try {
              const artist = t.artist || '';
              const title = t.title || '';
              const searchUrl = 'https://api.deezer.com/search?q=' + encodeURIComponent(artist + ' ' + title) + '&limit=8';
              const resData = await httpGetJson(searchUrl, 4000);
              const items = Array.isArray(resData?.data) ? resData.data : [];

              for (const item of items) {
                if (!item) continue;
                const itemTitleNorm = norm(item.title_short || item.title);
                if (itemTitleNorm !== tTitle) continue;

                const fullItemTitleNorm = norm(item.title);
                const hasForbidden = badWords.some(w => fullItemTitleNorm.includes(w) && !tTitle.includes(w));
                if (hasForbidden) continue;

                const itemArtistNorm = norm(item.artist?.name);
                const artistMatches = itemArtistNorm && primArtist && (itemArtistNorm.includes(primArtist) || primArtist.includes(itemArtistNorm));
                if (!artistMatches) continue;

                const durationMatches = !t.duration || !item.duration || Math.abs(Number(t.duration) - Number(item.duration)) <= 6;
                if (!durationMatches) continue;

                hasMatch = true;
                break;
              }
            } catch (_) {}

            if (!hasMatch && t.id) {
              unavailableIds.push(t.id);
            }
          }
        };

        await Promise.all([worker(), worker(), worker(), worker()]);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, unavailableIds }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return true;
  }

if (parsedUrl.pathname === '/api/devsize-memes' && req.method === 'GET') {
    let files = [];
    try {
      const dir = path.join(__dirname, '../../assets/devsize');
      if (fs.existsSync(dir)) {
        files = fs.readdirSync(dir)
          .filter(f => /\.(png|jpe?g|webp|gif|svg)$/i.test(f))
          .map(f => '../../assets/devsize/' + encodeURIComponent(f));
      }
    } catch (_) {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, files }));
  }

if (parsedUrl.pathname === '/api/translate' && req.method === 'POST') {
    return handleTranslateRequest(req, res, MAX_BODY_BYTES);
  }

if (parsedUrl.pathname === '/api/i18n-batch' && req.method === 'POST') {
    return handleI18nBatch(req, res, MAX_BODY_BYTES);
  }
if (parsedUrl.pathname === '/api/state' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', () => {
      try {
        const state = JSON.parse(body);
        currentAppState = state;
        broadcastSSE(state);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (e) {
        res.writeHead(400); res.end();
      }
    });
    return;
  }

if (parsedUrl.pathname === '/api/proxy-config' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', async () => {
      const payload = safeJsonParse(body, {});
      const enabled = Boolean(payload.enabled);
      const proxyUrl = payload.proxyUrl;
      const candidateProxy = enabled ? String(proxyUrl || '').trim() : '';
      if (candidateProxy) {
        const alive = await checkProxyAlive(candidateProxy, 1500);
        serverActiveProxy = alive ? candidateProxy : '';
      } else {
        serverActiveProxy = '';
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    });
    return true;
  }

if (parsedUrl.pathname === '/api/proxy-test' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', async () => {
      const payload = safeJsonParse(body, {});
      const proxyUrl = String(payload.proxyUrl || '').trim();
      const t0 = Date.now();
      try {
        await executeYtDlp(['--no-config', '--proxy', proxyUrl, '--simulate', '--no-warnings', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'], 8000);
        const pingMs = Date.now() - t0;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, pingMs }));
      } catch (err) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return true;
  }


  return false;
}

module.exports = {
  initSystemRoutesController,
  handleSystemRoute
};
