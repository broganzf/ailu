const scClientCache = new Map();
let boundMap = (m) => m;
"use strict";

const https = require("https");
const fs = require("fs");
const path = require("path");
const { isSafeMediaUrl, parseRequestUrl } = require("../utils/network");
const { probeAndCacheStreamHead, evictStreamHeadEntry } = require("../utils/stream-head-cache");

let gvRedirectCache = null;
let rememberYtContentLength = null;

let streamUrlCache = new Map();
let streamInfoInflight = new Map();
let findCachedFile = async () => null;
let findCachedFileByMeta = () => null;
let findDownloadedFile = async () => null;
let executeYtDlp = async () => "";
let YT_EXTRACTOR_ARGS = "";
let getActivePort = () => 0;
let cacheResolvedStreamToDisk = async () => {};
let directYoutubeSearch = async () => [];
let hasYtLoginCookies = () => false;
let getYtAuthHeaders = () => ({});
let keepAliveHttpsAgent = null;
let extractYtIdFromAny = (s) => (s || '');
let getServerActiveProxy = () => '';
let serverActiveProxy = '';
let ailuFetch = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null;
let normalizeSoundCloudUrl = (u) => u;
let stripYoutubeTopic = (s) => s;
let cleanTrackId = (id) => (id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
let saveTrackSource = () => {};
let getSavedTrackSource = () => null;
let getMetaCacheId = () => '';
let downloadTrackToDisk = async () => {};
let ytmusicSearch = async () => [];
let PORT = 38472;

function initStreamController(deps) {
  if (deps.boundMap) boundMap = deps.boundMap;
  if (deps.streamUrlCache) streamUrlCache = deps.streamUrlCache;
  if (deps.streamInfoInflight) streamInfoInflight = deps.streamInfoInflight;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.findCachedFileByMeta) findCachedFileByMeta = deps.findCachedFileByMeta;
  if (deps.findDownloadedFile) findDownloadedFile = deps.findDownloadedFile;
  if (deps.executeYtDlp) executeYtDlp = deps.executeYtDlp;
  if (deps.YT_EXTRACTOR_ARGS) YT_EXTRACTOR_ARGS = deps.YT_EXTRACTOR_ARGS;
  if (deps.getActivePort) getActivePort = deps.getActivePort;
  if (deps.cacheResolvedStreamToDisk) cacheResolvedStreamToDisk = deps.cacheResolvedStreamToDisk;
  if (deps.directYoutubeSearch) directYoutubeSearch = deps.directYoutubeSearch;
  if (deps.hasYtLoginCookies) hasYtLoginCookies = deps.hasYtLoginCookies;
  if (deps.getYtAuthHeaders) getYtAuthHeaders = deps.getYtAuthHeaders;
  if (deps.keepAliveHttpsAgent) keepAliveHttpsAgent = deps.keepAliveHttpsAgent;
  if (deps.extractYtIdFromAny) extractYtIdFromAny = deps.extractYtIdFromAny;
  if (deps.getServerActiveProxy) getServerActiveProxy = deps.getServerActiveProxy;
  if (deps.serverActiveProxy) serverActiveProxy = deps.serverActiveProxy;
  if (deps.ailuFetch) ailuFetch = deps.ailuFetch;
  if (deps.normalizeSoundCloudUrl) normalizeSoundCloudUrl = deps.normalizeSoundCloudUrl;
  if (deps.stripYoutubeTopic) stripYoutubeTopic = deps.stripYoutubeTopic;
  if (deps.cleanTrackId) cleanTrackId = deps.cleanTrackId;
  if (deps.saveTrackSource) saveTrackSource = deps.saveTrackSource;
  if (deps.getSavedTrackSource) getSavedTrackSource = deps.getSavedTrackSource;
  if (deps.getMetaCacheId) getMetaCacheId = deps.getMetaCacheId;
  if (deps.downloadTrackToDisk) downloadTrackToDisk = deps.downloadTrackToDisk;
  if (deps.ytmusicSearch) ytmusicSearch = deps.ytmusicSearch;
  if (deps.PORT) PORT = deps.PORT;
  if (deps.gvRedirectCache) gvRedirectCache = deps.gvRedirectCache;
  if (typeof deps.rememberYtContentLength === 'function') rememberYtContentLength = deps.rememberYtContentLength;
}
function isStreamCacheExpired(cached) {
  if (!cached || !cached.timestamp) return true;
  const rawUrl = cached.data && (cached.data.rawStreamUrl || cached.data.streamUrl);
  if (typeof rawUrl === 'string') {
    const m = rawUrl.match(/(?:[?&]|%3F|%26)expire(?:=|%3D)(\d+)/i);
    if (m && m[1]) {
      const expSec = parseInt(m[1], 10);
      if (Number.isFinite(expSec) && expSec > 0) {
        return Date.now() >= expSec * 1000;
      }
    }
  }
  return (Date.now() - cached.timestamp >= 7200000);
}

function evictStreamCache(rawUrl) {
  if (rawUrl) evictStreamHeadEntry(rawUrl);
  for (const [k, v] of streamUrlCache.entries()) {
    if (isStreamCacheExpired(v)) {
      streamUrlCache.delete(k);
      continue;
    }
    if (rawUrl && v && v.data && (v.data.rawStreamUrl === rawUrl || v.data.streamUrl === rawUrl || (typeof v.data.streamUrl === 'string' && v.data.streamUrl.includes(encodeURIComponent(rawUrl))))) {
      streamUrlCache.delete(k);
    }
  }
}

async function probeAndResolveStream(streamUrl, userAgent, redirectsLeft = 3, signal = undefined) {
  if (!streamUrl || typeof streamUrl !== 'string') return { ok: false };
  const res = await probeAndCacheStreamHead(streamUrl, {
    userAgent,
    agent: keepAliveHttpsAgent,
    gvRedirectCache,
    rememberYtContentLength,
    redirectsLeft,
    signal
  });
  return {
    ok: Boolean(res && res.ok),
    finalUrl: (res && res.finalUrl) || streamUrl,
    statusCode: res && res.statusCode
  };
}

function verifyStreamPlayable(streamUrl, userAgent, redirectsLeft = 3, signal = undefined) {
  return probeAndResolveStream(streamUrl, userAgent, redirectsLeft, signal).then((r) => Boolean(r && r.ok));
}

let cachedYtVisitorData = '';
let cachedYtVisitorTs = 0;
let cachedYtVisitorFailTs = 0;
let visitorDataInflight = null;

function resetYtVisitorCache() {
  cachedYtVisitorData = '';
  cachedYtVisitorTs = 0;
  cachedYtVisitorFailTs = 0;
  visitorDataInflight = null;
}

function refreshYtVisitorDataBg() {
  if (visitorDataInflight) return visitorDataInflight;
  visitorDataInflight = new Promise((resolve) => {
    const req = https.request('https://www.youtube.com/sw.js_data', {
      method: 'GET',
      agent: keepAliveHttpsAgent,
      family: 4,
      timeout: 2200,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': '*/*'
      }
    }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        cachedYtVisitorFailTs = Date.now();
        return resolve(cachedYtVisitorData);
      }
      let txt = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { if (txt.length < 262144) txt += c; });
      res.on('end', () => {
        const m = txt.match(/["']([Cgt][a-zA-Z0-9_%-]{10,60})["']/);
        if (m && m[1]) {
          cachedYtVisitorData = m[1];
          cachedYtVisitorTs = Date.now();
          cachedYtVisitorFailTs = 0;
        } else {
          cachedYtVisitorFailTs = Date.now();
        }
        resolve(cachedYtVisitorData);
      });
    });
    req.on('timeout', () => {
      req.destroy();
      cachedYtVisitorFailTs = Date.now();
      resolve(cachedYtVisitorData);
    });
    req.on('error', () => {
      cachedYtVisitorFailTs = Date.now();
      resolve(cachedYtVisitorData);
    });
    req.end();
  }).finally(() => {
    visitorDataInflight = null;
  });
  return visitorDataInflight;
}

async function getYtVisitorData() {
  const now = Date.now();
  if (cachedYtVisitorData && (now - cachedYtVisitorTs < 25 * 60 * 1000)) {
    return cachedYtVisitorData;
  }
  if (cachedYtVisitorData) {
    refreshYtVisitorDataBg().catch(() => {});
    return cachedYtVisitorData;
  }
  if (cachedYtVisitorFailTs && (now - cachedYtVisitorFailTs < 5 * 60 * 1000)) {
    return '';
  }
  const p = refreshYtVisitorDataBg();
  return Promise.race([
    p,
    new Promise((r) => {
      const t = setTimeout(() => r(cachedYtVisitorData || ''), 100);
      if (typeof t.unref === 'function') t.unref();
    })
  ]);
}

function warmStreamingCredentialsAndSockets() {
  refreshYtVisitorDataBg().catch(() => {});
  try {
    const req = https.request('https://music.youtube.com/generate_204', {
      method: 'HEAD',
      agent: keepAliveHttpsAgent,
      family: 4,
      timeout: 2000
    }, (res) => { res.resume(); });
    req.on('timeout', () => req.destroy());
    req.on('error', () => {});
    req.end();
  } catch (_) {}
  return Promise.resolve();
}

let prefetchPausedUntil = 0;
let prefetchTokens = 3;
let prefetchLastRefillTs = Date.now();
let activePrefetchResolves = 0;
let activeInteractiveResolves = 0;

function tripPrefetchCircuitBreaker(durationMs = 10 * 60 * 1000) {
  prefetchPausedUntil = Math.max(prefetchPausedUntil, Date.now() + durationMs);
}

function tryConsumePrefetchToken() {
  const now = Date.now();
  if (now < prefetchPausedUntil) return false;
  if (activeInteractiveResolves > 0 || activePrefetchResolves >= 1) return false;
  const elapsed = now - prefetchLastRefillTs;
  if (elapsed >= 3000) {
    const add = Math.floor(elapsed / 3000);
    prefetchTokens = Math.min(3, prefetchTokens + add);
    prefetchLastRefillTs += add * 3000;
  }
  if (prefetchTokens < 1) return false;
  prefetchTokens -= 1;
  return true;
}

function getPrefetchState() {
  return {
    prefetchPausedUntil,
    prefetchTokens,
    activePrefetchResolves,
    activeInteractiveResolves
  };
}

function resetPrefetchState() {
  prefetchPausedUntil = 0;
  prefetchTokens = 3;
  prefetchLastRefillTs = Date.now();
}

const DEFAULT_YT_CLIENT_HEALTH = {
  ANDROID: { ewmaLatencyMs: 170, ewmaSuccessRate: 0.96, consecutiveFails: 0, cooldownUntil: 0 },
  MWEB: { ewmaLatencyMs: 215, ewmaSuccessRate: 0.88, consecutiveFails: 0, cooldownUntil: 0 },
  TVHTML5_SIMPLY: { ewmaLatencyMs: 230, ewmaSuccessRate: 0.85, consecutiveFails: 0, cooldownUntil: 0 },
  IOS: { ewmaLatencyMs: 290, ewmaSuccessRate: 0.65, consecutiveFails: 0, cooldownUntil: 0 },
  TVHTML5: { ewmaLatencyMs: 200, ewmaSuccessRate: 0.92, consecutiveFails: 0, cooldownUntil: 0 }
};

const ytClientHealth = new Map();
function resetYtClientHealth() {
  ytClientHealth.clear();
  for (const [k, v] of Object.entries(DEFAULT_YT_CLIENT_HEALTH)) {
    ytClientHealth.set(k, { ...v });
  }
}
resetYtClientHealth();

function recordYtClientOutcome(clientName, ok, latencyMs = 250) {
  const cur = ytClientHealth.get(clientName) || { ewmaLatencyMs: 240, ewmaSuccessRate: 0.8, consecutiveFails: 0, cooldownUntil: 0 };
  if (ok) {
    cur.ewmaLatencyMs = Math.round(cur.ewmaLatencyMs * 0.75 + Math.max(40, latencyMs) * 0.25);
    cur.ewmaSuccessRate = cur.ewmaSuccessRate * 0.8 + 0.2;
    cur.consecutiveFails = 0;
    cur.cooldownUntil = 0;
  } else {
    cur.ewmaSuccessRate = cur.ewmaSuccessRate * 0.8;
    cur.consecutiveFails += 1;
    if (cur.consecutiveFails >= 3) {
      cur.cooldownUntil = Date.now() + 5 * 60 * 1000;
    }
  }
  ytClientHealth.set(clientName, cur);
}

function scoreYtClient(clientName) {
  const cur = ytClientHealth.get(clientName);
  if (!cur) return 0.001;
  return (cur.ewmaSuccessRate * cur.ewmaSuccessRate) / Math.max(80, cur.ewmaLatencyMs);
}

async function fetchDirectYoutubeStreamServer(videoId, quality = 'medium') {
  const vid = extractYtIdFromAny(videoId);
  if (!vid) return null;
  const visitorData = await getYtVisitorData();
  const baseClients = [
    {
      // SDK-less ANDROID (omits androidSdkVersion) returns GVS-unrestricted progressive itag=18 streams
      clientName: 'ANDROID',
      clientVersion: '20.10.38',
      osName: 'Android',
      osVersion: '11',
      userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip'
    },
    {
      clientName: 'MWEB',
      clientVersion: '2.20250311.03.00',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    },
    {
      clientName: 'TVHTML5_SIMPLY',
      clientVersion: '1.0',
      userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36'
    }
  ];

  const authHeaders = getYtAuthHeaders('https://www.youtube.com');
  if (authHeaders && Object.keys(authHeaders).length > 0) {
    baseClients.unshift({
      clientName: 'TVHTML5',
      clientVersion: '7.20250312.16.00',
      userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36',
      extraHeaders: authHeaders
    });
  }

  const now = Date.now();
  const activeClients = baseClients.filter((c) => (ytClientHealth.get(c.clientName)?.cooldownUntil || 0) <= now);
  const poolToRank = activeClients.length > 0 ? activeClients : baseClients;
  const clients = poolToRank
    .slice()
    .sort((a, b) => scoreYtClient(b.clientName) - scoreYtClient(a.clientName))
    .slice(0, 3);

  const extractAudioFromPlayerResponse = (data, client) => {
    if (data.playabilityStatus && data.playabilityStatus.status !== 'OK') {
      const reason = String(data.playabilityStatus.reason || '');
      if (data.playabilityStatus.status === 'LOGIN_REQUIRED' && /not a bot/i.test(reason)) {
        tripPrefetchCircuitBreaker();
      }
      throw new Error('playability: ' + (data.playabilityStatus.status || 'UNPLAYABLE'));
    }
    const adaptive = (data.streamingData && data.streamingData.adaptiveFormats) || [];
    const muxed = (data.streamingData && data.streamingData.formats) || [];
    const itag18 = muxed.find(f => f && f.itag === 18 && f.url && !f.signatureCipher && !f.cipher);
    // Unauthenticated adaptive formats (itag=251/140) without poToken are GVS-capped at ~768KB (~45s) or 403 on open Range,
    // whereas progressive itag=18 streams 100% full-length without poToken.
    if (!client.extraHeaders && itag18) {
      return itag18.url;
    }
    const allFormats = [...adaptive, ...muxed];
    const audioFormats = allFormats.filter(f => f && f.url && !f.signatureCipher && !f.cipher && typeof f.mimeType === 'string' && f.mimeType.startsWith('audio/'));
    if (audioFormats.length > 0) {
      const webm = audioFormats.filter(f => f.mimeType.includes('webm') || f.mimeType.includes('opus'));
      const m4a = audioFormats.filter(f => f.mimeType.includes('mp4') || f.mimeType.includes('m4a'));
      let pool = webm.length > 0 ? webm : m4a.length > 0 ? m4a : audioFormats;
      if (quality === 'low') {
        pool = pool.slice().sort((a, b) => (a.bitrate || 0) - (b.bitrate || 0));
      } else {
        pool = pool.slice().sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      }
      return pool[0].url;
    }
    if (itag18) return itag18.url;
    throw new Error('no audio formats');
  };

  const clientAborts = new Map();

  const queryClient = async (c) => {
    const clientAbort = new AbortController();
    clientAborts.set(c.clientName, clientAbort);
    const startedAt = Date.now();
    const clientPayload = {
      clientName: c.clientName,
      clientVersion: c.clientVersion,
      hl: 'en',
      gl: 'US'
    };
    if (visitorData && !c.extraHeaders) clientPayload.visitorData = visitorData;
    if (c.androidSdkVersion) clientPayload.androidSdkVersion = c.androidSdkVersion;
    if (c.deviceMake) clientPayload.deviceMake = c.deviceMake;
    if (c.deviceModel) clientPayload.deviceModel = c.deviceModel;
    if (c.osName) clientPayload.osName = c.osName;
    if (c.osVersion) clientPayload.osVersion = c.osVersion;

    const ctx = { client: clientPayload };
    if (c.embedded) ctx.thirdParty = { embedUrl: 'https://www.youtube.com/' };

    const bodyPayload = JSON.stringify({
      videoId: vid,
      context: ctx,
      contentCheckOk: true,
      racyCheckOk: true
    });

    const reqHeaders = Object.assign({
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(bodyPayload),
      'User-Agent': c.userAgent,
      'X-Goog-Api-Format-Version': '2'
    }, c.extraHeaders || (visitorData ? { 'X-Goog-Visitor-Id': visitorData } : {}));

    const proxy = (typeof getServerActiveProxy === 'function' ? getServerActiveProxy() : serverActiveProxy);
    if (proxy) {
      const targetUrl = 'https://' + (c.host || 'www.youtube.com') + '/youtubei/v1/player?prettyPrint=false';
      const fetchOpts = {
        method: 'POST',
        headers: reqHeaders,
        body: bodyPayload,
        signal: AbortSignal.any ? AbortSignal.any([clientAbort.signal, AbortSignal.timeout(2200)]) : AbortSignal.timeout(2200)
      };
      try {
        const res = await ailuFetch(targetUrl, fetchOpts);
        if (res.status === 429) tripPrefetchCircuitBreaker();
        if (!res.ok) throw new Error('status ' + res.status);
        const data = await res.json();
        const chosenUrl = extractAudioFromPlayerResponse(data, c);
        const probed = await probeAndResolveStream(chosenUrl, c.userAgent, 3, clientAbort.signal);
        if (!probed.ok) throw new Error(c.clientName + ' 403');
        recordYtClientOutcome(c.clientName, true, Date.now() - startedAt);
        return probed.finalUrl || chosenUrl;
      } catch (err) {
        if (!clientAbort.signal.aborted) recordYtClientOutcome(c.clientName, false);
        throw err;
      }
    }

    return new Promise((resolve, reject) => {
      if (clientAbort.signal.aborted) return reject(new Error('aborted'));
      const req = https.request({
        hostname: c.host || 'www.youtube.com',
        path: '/youtubei/v1/player?prettyPrint=false',
        method: 'POST',
        agent: keepAliveHttpsAgent,
        family: 4,
        timeout: 3800,
        headers: reqHeaders
      }, (res) => {
        if (res.statusCode === 429) tripPrefetchCircuitBreaker();
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { raw += chunk; });
        res.on('end', async () => {
          if (res.statusCode !== 200) {
            if (!clientAbort.signal.aborted) recordYtClientOutcome(c.clientName, false);
            return reject(new Error('status ' + res.statusCode));
          }
          try {
            const data = JSON.parse(raw);
            const chosenUrl = extractAudioFromPlayerResponse(data, c);
            const probed = await probeAndResolveStream(chosenUrl, c.userAgent, 3, clientAbort.signal);
            if (!probed.ok) {
              if (!clientAbort.signal.aborted) recordYtClientOutcome(c.clientName, false);
              return reject(new Error(c.clientName + ' 403'));
            }
            recordYtClientOutcome(c.clientName, true, Date.now() - startedAt);
            resolve(probed.finalUrl || chosenUrl);
          } catch (e) {
            if (!clientAbort.signal.aborted) recordYtClientOutcome(c.clientName, false);
            reject(e);
          }
        });
      });
      const onRaceAbort = () => {
        req.destroy();
        reject(new Error('aborted'));
      };
      clientAbort.signal.addEventListener('abort', onRaceAbort, { once: true });
      req.on('close', () => clientAbort.signal.removeEventListener('abort', onRaceAbort));
      req.on('timeout', () => {
        req.destroy();
        if (!clientAbort.signal.aborted) recordYtClientOutcome(c.clientName, false);
        reject(new Error('timeout'));
      });
      req.on('error', (err) => {
        if (!clientAbort.signal.aborted) recordYtClientOutcome(c.clientName, false);
        reject(err);
      });
      req.write(bodyPayload);
      req.end();
    });
  };

  // Staggered hedge: fire primary client at t=0ms; fire backup at +180ms or immediately on primary failure!
  return new Promise((resolve) => {
    let settled = false;
    let launched = 0;
    let failed = 0;
    const timers = [];

    const finish = (url, winnerName = '') => {
      if (settled) return;
      settled = true;
      for (const t of timers) clearTimeout(t);
      for (const [name, ctrl] of clientAborts.entries()) {
        if (name !== winnerName) {
          try { ctrl.abort(); } catch (_) {}
        }
      }
      resolve(url);
    };

    const launchNext = () => {
      if (settled || launched >= clients.length) return;
      const client = clients[launched++];
      queryClient(client)
        .then((url) => {
          if (url) finish(url, client.clientName);
          else {
            failed++;
            if (launched < clients.length) launchNext();
            else if (failed >= launched) finish(null);
          }
        })
        .catch(() => {
          failed++;
          if (launched < clients.length) launchNext();
          else if (failed >= launched) finish(null);
        });
    };

    launchNext();
    if (clients.length > 1) {
      timers.push(setTimeout(() => launchNext(), 350));
    }
    if (clients.length > 2) {
      timers.push(setTimeout(() => launchNext(), 700));
    }
  });
}

async function resolveScTranscodingServer(trackObj, cid) {
  if (!trackObj || !trackObj.media || !Array.isArray(trackObj.media.transcodings)) return null;
  if (trackObj.policy === 'SNIP' || trackObj.monetization_model === 'SUB_HIGH_TIER') return null;
  const list = trackObj.media.transcodings.filter(t => !t.snipped);
  const prog = list.find(t => t.format && t.format.protocol === 'progressive');
  const hls = list.find(t => t.format && t.format.protocol === 'hls' && !/encrypted/i.test(t.format.mime_type || ''));
  const chosen = prog || hls || list[0];
  if (!chosen || !chosen.url || chosen.snipped === true) return null;
  const sep = chosen.url.includes('?') ? '&' : '?';
  const auth = trackObj.track_authorization ? `&track_authorization=${encodeURIComponent(trackObj.track_authorization)}` : '';
  const res = await fetch(`${chosen.url}${sep}client_id=${cid}${auth}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) return null;
  const j = await res.json();
  const u = (j && j.url) ? j.url : null;
  if (!u || u.includes('/preview/') || u.includes('cf-preview-media')) return null;
  return u;
}

let serverScClientId = 'tHVbSbDP4TaoMbPppngv6Tdry83vNbMQ';
let serverScClientIdTs = Date.now();
let scRefreshInflight = null;
scClientCache.set('clientId', serverScClientId);
boundMap(scClientCache, 35);

async function refreshSoundCloudClientId(force = false) {
  if (!force && serverScClientId && (Date.now() - serverScClientIdTs < 30 * 60 * 1000)) {
    return serverScClientId;
  }
  if (scRefreshInflight) return scRefreshInflight;
  scRefreshInflight = (async () => {
    try {
      const html = await fetch('https://soundcloud.com', {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36' },
        signal: AbortSignal.timeout(4000)
      }).then(r => r.text());
      const scripts = [...html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map(m => m[1]);
      for (let i = scripts.length - 1; i >= Math.max(0, scripts.length - 5); i--) {
        try {
          const js = await fetch(scripts[i], { signal: AbortSignal.timeout(3500) }).then(r => r.text());
          const m = js.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{32})["']/);
          if (m && m[1]) {
            serverScClientId = m[1];
            serverScClientIdTs = Date.now();
            scClientCache.set('clientId', serverScClientId);
            boundMap(scClientCache, 35);
            return serverScClientId;
          }
        } catch (_) {}
      }
    } catch (_) {}
    serverScClientIdTs = Date.now();
    return serverScClientId;
  })().finally(() => {
    scRefreshInflight = null;
  });
  return scRefreshInflight;
}

const refreshServerScClientId = () => refreshSoundCloudClientId(true);

async function fetchDirectSoundCloudStreamServer(scUrlOrId, queryFallback) {
  let cid = await refreshSoundCloudClientId(false);
  const norm = normalizeSoundCloudUrl(scUrlOrId || '');
  const idMatch = String(norm).match(/(?:tracks\/|^)(\d{6,})/i);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (idMatch && idMatch[1]) {
        const r = await fetch(`https://api-v2.soundcloud.com/tracks/${idMatch[1]}?client_id=${cid}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (r.status === 401 || r.status === 403) { cid = await refreshServerScClientId(); continue; }
        if (r.ok) {
          const tObj = await r.json();
          const u = await resolveScTranscodingServer(tObj, cid);
          if (u && !u.includes('/preview/') && !u.includes('cf-preview-media')) return u;
        }
      }
      if (queryFallback) {
        const sr = await fetch(`https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(queryFallback)}&limit=5&client_id=${cid}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (sr.status === 401 || sr.status === 403) { cid = await refreshServerScClientId(); continue; }
        if (sr.ok) {
          const sj = await sr.json();
          const col = (sj && Array.isArray(sj.collection)) ? sj.collection : [];
          const pick = col.find(t => t.policy !== 'SNIP' && t.monetization_model !== 'SUB_HIGH_TIER' && t.duration > 30000 && !t.snipped);
          if (pick) {
            const u = await resolveScTranscodingServer(pick, cid);
            if (u && !u.includes('/preview/') && !u.includes('cf-preview-media')) return u;
          }
        }
      }
      break;
    } catch (_) {}
  }
  return null;
}


function scoreImportedCandidate(targetTitle, targetArtist, targetDur, cand) {
  if (!cand || !cand.title) return -999;
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tTitle = norm(targetTitle);
  const cTitle = norm(cand.title);
  const tArtist = norm(targetArtist.split(/[,;&\/]|feat\.?|ft\.?/i)[0] || targetArtist);
  const cArtist = norm(cand.artist);
  const cFull = `${cArtist} ${cTitle}`;

  if (!tTitle || !cTitle) return -999;

  let score = 0;
  if (cTitle === tTitle) score += 55;
  else if (cTitle.includes(tTitle) || tTitle.includes(cTitle)) score += 35;
  else {
    const tWords = tTitle.split(' ').filter(w => w.length > 1);
    if (tWords.length > 0) {
      const hits = tWords.filter(w => cTitle.includes(w)).length;
      const ratio = hits / tWords.length;
      if (ratio < 0.45) return -500;
      score += ratio * 28;
    }
  }

  if (tArtist && tArtist !== 'unknown artist') {
    if (cArtist === tArtist || cArtist.includes(tArtist) || tArtist.includes(cArtist)) {
      score += 45;
    } else if (cFull.includes(tArtist)) {
      score += 32;
    } else {
      score -= 35;
    }
  }

  const modifiers = ['slowed', 'reverb', 'sped up', 'speed up', 'nightcore', 'hardstyle', 'remix', 'bootleg', 'mashup', '8d', 'karaoke', 'instrumental', 'cover', 'live', 'tribute', 'bass boosted', 'phonk remix', 'edit'];
  for (const mod of modifiers) {
    const inTarget = tTitle.includes(mod) || norm(targetArtist).includes(mod);
    const inCand = cFull.includes(mod);
    if (inCand && !inTarget) score -= 95;
    else if (inCand && inTarget) score += 22;
  }

  const tDur = Number(targetDur) || 0;
  const cDur = Number(cand.duration) || 0;
  if (tDur > 30 && cDur > 30) {
    const diff = Math.abs(tDur - cDur);
    if (diff > Math.max(30, tDur * 0.25)) return -500;
    if (diff <= 3) score += 35;
    else if (diff <= 8) score += 20;
    else if (diff <= 15) score += 8;
    else if (diff > 45) score -= 35;
  }
  if (tDur > 45 && cDur > 0 && cDur < 35) return -500;

  return score;
}

function makeCleanSearchQuery(artist, title) {
  const cleanA = String(artist || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\bVEVO$/i, '')
    .split(/[,;&\/]|feat\.?|ft\.?/i)[0]
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanT = String(title || '')
    .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|prod\.?|featuring)[^)]*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|lyrics?\s*video|lyrics?|visualizer|hd|hq|4k|mv|clip)\s*[\)\]]/gi, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return `${cleanA} ${cleanT}`.trim();
}

async function handleStreamInfo(req, res, trackUrl, trackId, platform = 'youtube', title = '', artist = '', duration = 0, thumbnail = '', timeoutSec = 20) {
  const deadlineAt = Date.now() + timeoutSec * 1000;
  let timedOut = false;
  const activeYtDlps = new Set();
  const stopActiveYtDlps = () => {
    for (const proc of activeYtDlps) {
      if (!proc.killed) proc.kill('SIGKILL');
    }
  };
  const deadlineTimer = setTimeout(() => {
    timedOut = true;
    stopActiveYtDlps();
    if (!res.writableEnded) {
      res.writeHead(504, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Stream resolution timed out' }));
    }
  }, timeoutSec * 1000);
  deadlineTimer.unref();
  res.once('close', () => {
    clearTimeout(deadlineTimer);
    if (!res.writableEnded) stopActiveYtDlps();
  });
  const runYtDlp = (args, limit, extraOpts = {}) => {
    const remaining = deadlineAt - Date.now();
    if (timedOut || remaining <= 0) return Promise.reject(new Error('Stream resolution timed out'));
    return executeYtDlp(args, Math.max(1, Math.min(limit, remaining)), {
      ...extraOpts,
      onChild: (proc) => {
        activeYtDlps.add(proc);
        proc.once('close', () => activeYtDlps.delete(proc));
        if (timedOut) proc.kill('SIGKILL');
      }
    });
  };
  artist = stripYoutubeTopic(artist);
  trackUrl = normalizeSoundCloudUrl(trackUrl);
  const parsedUrl = parseRequestUrl(req && req.url);
  const bust = Boolean(parsedUrl.query && parsedUrl.query.bust);
  const blockedIds = String(parsedUrl.query?.blocked || '').split(',').map(s => s.trim()).filter(Boolean);
  const forShare = Boolean(parsedUrl.query && parsedUrl.query.forShare === '1');
  const isPrefetch = Boolean(parsedUrl.query && parsedUrl.query.prefetch === '1');
  const forceYtDlp = Boolean(parsedUrl.query && parsedUrl.query.forceYtDlp === '1');
  const quality = (parsedUrl.query && parsedUrl.query.quality) || 'medium';
  const queryQ = (parsedUrl.query && parsedUrl.query.q) ? String(parsedUrl.query.q).trim() : '';
  const ailuStream = parsedUrl.query && parsedUrl.query.ailuStream === '1';
  let cleanId = cleanTrackId(trackId);
  if (!cleanId && trackUrl && trackUrl.includes('v=')) {
    cleanId = cleanTrackId(trackUrl.split('v=')[1].split('&')[0]);
  }
  const isRealYtId = Boolean(extractYtIdFromAny(cleanId));
  if (trackUrl && trackUrl.includes('youtube.com/results?')) {
    trackUrl = '';
  }
  if (!isRealYtId && trackUrl && /cand_|dz_|it_|sp_|ym_|gn_|lfm_/i.test(trackUrl)) {
    trackUrl = '';
  }

  const isSc = platform === "soundcloud" || (trackUrl && trackUrl.includes("soundcloud.com"));
  if (isSc && (!title && !artist) && trackUrl) {
    const slugMatch = trackUrl.match(/soundcloud\.com\/[^/]+\/([^/?#]+)/);
    if (slugMatch && slugMatch[1] && slugMatch[1] !== 'sets') {
      const trackSlug = slugMatch[1];
      title = trackSlug.replace(/[-_]+/g, ' ').trim();
    }
  }

  const meta = { title, artist, duration, thumbnail };

  const cleanArtist = (artist || '').toLowerCase().trim();
  const cleanTitle = (title || '').toLowerCase().trim();
  const metaStreamKey = (cleanArtist && cleanTitle) ? `${cleanArtist}::${cleanTitle}_${quality}` : null;
  const cacheKey = (cleanId || trackUrl || queryQ || `${artist}_${title}`).toLowerCase() + '_' + quality;
  if (forceYtDlp || bust) {
    if (cacheKey) streamUrlCache.delete(cacheKey);
    if (cleanId) streamUrlCache.delete(cleanId.toLowerCase() + '_' + quality);
    if (metaStreamKey) streamUrlCache.delete(metaStreamKey);
  }

  // 1. Check RAM streamUrlCache & streamInfoInflight FIRST (0ms, zero filesystem syscalls!)
  if (!bust && !forShare && !forceYtDlp && (
    (cacheKey && streamUrlCache.has(cacheKey)) ||
    (cleanId && streamUrlCache.has(cleanId.toLowerCase() + '_' + quality)) ||
    (metaStreamKey && streamUrlCache.has(metaStreamKey))
  )) {
    const cached = (cacheKey && streamUrlCache.get(cacheKey)) ||
      (cleanId ? streamUrlCache.get(cleanId.toLowerCase() + '_' + quality) : null) ||
      (metaStreamKey ? streamUrlCache.get(metaStreamKey) : null);
    if (cached && !isStreamCacheExpired(cached)) {
      clearTimeout(deadlineTimer);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(cached.data));
    } else if (cached) {
      if (cacheKey) streamUrlCache.delete(cacheKey);
      if (cleanId) streamUrlCache.delete(cleanId.toLowerCase() + '_' + quality);
      if (metaStreamKey) streamUrlCache.delete(metaStreamKey);
    }
  }

  if (!bust && !forceYtDlp && streamInfoInflight.has(cacheKey)) {
    const inflightUrl = await streamInfoInflight.get(cacheKey).catch(() => null);
    if (inflightUrl) {
      clearTimeout(deadlineTimer);
      const isHls = inflightUrl.includes('.m3u8');
      const proxied = 'http://127.0.0.1:' + getActivePort() + '/api/audio-proxy?url=' + encodeURIComponent(inflightUrl);
      const data = {
        success: true,
        isLocal: false,
        streamUrl: isHls ? inflightUrl : proxied,
        rawStreamUrl: inflightUrl,
        proxyUrl: proxied,
        isHls
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(data));
    }
  }

  // 2. Check local disk cache / downloaded tracks
  let cachedFile = (!bust && cleanId) ? await findCachedFile(cleanId, { touch: true }) : null;
  if (!bust && !cachedFile && (title || artist)) {
    cachedFile = findCachedFileByMeta(title, artist);
  }
  if (forceYtDlp && cachedFile) {
    try { await fs.promises.unlink(cachedFile); } catch (_) {}
    cachedFile = null;
  }
  const downloadedName = (!bust && (title || artist)) ? await findDownloadedFile(title, artist) : null;

  if (!bust && !forShare && cachedFile) {
    clearTimeout(deadlineTimer);
    const cachedId = path.basename(cachedFile, path.extname(cachedFile));
    const data = {
      success: true,
      isLocal: true,
      streamUrl: `http://127.0.0.1:${getActivePort()}/api/local-track?id=${encodeURIComponent(cachedId || cleanId)}`
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(data));
  }

  if (!bust && !forShare && downloadedName) {
    clearTimeout(deadlineTimer);
    const data = {
      success: true,
      isLocal: true,
      isDownload: true,
      streamUrl: `http://127.0.0.1:${getActivePort()}/api/downloaded-track?name=${encodeURIComponent(downloadedName)}`
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(data));
  }

  // 3. Enforce IP-safe server token bucket & quiet-window isolation on speculative prefetches
  if (isPrefetch) {
    if (!tryConsumePrefetchToken()) {
      clearTimeout(deadlineTimer);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, skippedPrefetch: true }));
    }
    activePrefetchResolves++;
  } else {
    activeInteractiveResolves++;
  }
  let slotReleased = false;
  const releaseResolveSlot = () => {
    if (slotReleased) return;
    slotReleased = true;
    if (isPrefetch) activePrefetchResolves = Math.max(0, activePrefetchResolves - 1);
    else activeInteractiveResolves = Math.max(0, activeInteractiveResolves - 1);
  };
  res.once('close', releaseResolveSlot);
  res.once('finish', releaseResolveSlot);

  if (platform === 'youtube' && (!trackUrl || !trackUrl.startsWith('http')) && cleanId && isRealYtId) {
    trackUrl = `https://www.youtube.com/watch?v=${cleanId}`;
  }

  let streamUrl = null;
  let needYtAuth = false;
  let shareWebUrl = '';
  let resolveInflight, rejectInflight;
  const inflightPromise = new Promise((res, rej) => { resolveInflight = res; rejectInflight = rej; });
  streamInfoInflight.set(cacheKey, inflightPromise);

  try {
    needYtAuth = false;
    const isYt = platform === 'youtube' || platform === 'ytmusic' || (trackUrl && (trackUrl.includes('youtube.com') || trackUrl.includes('youtu.be')));
    let ytDlpQualityFormat = hasYtLoginCookies()
      ? (quality === 'low' ? 'wa[ext=webm]/wa[ext=m4a]/18/234/ba/b/best' : 'ba[acodec=opus]/ba[ext=webm]/ba[ext=m4a]/18/234/ba/b/best')
      : '18/234/233/ba/b/best';

    const audioFormat = (forShare || platform === 'soundcloud' || isSc)
      ? 'http_mp3_128/bestaudio[ext=mp3][protocol^=http][protocol!=http_dash_segments]/bestaudio[ext=m4a][protocol^=http]/bestaudio[protocol=https]/bestaudio/18/best'
      : ytDlpQualityFormat;

    const q = ((artist ? artist + ' - ' : '') + (title || '')).trim() || queryQ;
    const searchQ = makeCleanSearchQuery(artist, title) || q;

    const sendStreamResponse = (resolvedStreamUrl, resolvedId = null, sourceMetaObj = null) => {
      if (res.writableEnded) return;
      if (!resolvedStreamUrl) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: 'could not extract audio stream' }));
      }
      resolveInflight(resolvedStreamUrl);
      streamInfoInflight.delete(cacheKey);
      const finalId = resolvedId || cleanId;
      if (forShare) {
        const shareWebUrl = finalId ? `https://www.youtube.com/watch?v=${finalId}` : (trackUrl || '');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: true, streamUrl: resolvedStreamUrl, shareWebUrl }));
      }
      const portVal = typeof getActivePort() !== 'undefined' ? getActivePort() : PORT;
      const isHls = typeof resolvedStreamUrl === 'string' && resolvedStreamUrl.includes('.m3u8');
      const proxied = 'http://127.0.0.1:' + portVal + '/api/audio-proxy?url=' + encodeURIComponent(resolvedStreamUrl);
      const data = {
        success: true,
        isLocal: false,
        streamUrl: isHls ? resolvedStreamUrl : proxied,
        rawStreamUrl: resolvedStreamUrl,
        proxyUrl: proxied,
        isHls: isHls,
        sourceMeta: sourceMetaObj || null
      };
      if (resolvedId) data.resolvedId = resolvedId;
      if (cacheKey) streamUrlCache.set(cacheKey, { timestamp: Date.now(), data });
      if (finalId) streamUrlCache.set(finalId.toLowerCase() + '_' + quality, { timestamp: Date.now(), data });
      if (cleanId) streamUrlCache.set(cleanId.toLowerCase() + '_' + quality, { timestamp: Date.now(), data });
      if (metaStreamKey) streamUrlCache.set(metaStreamKey, { timestamp: Date.now(), data });
      if (!forShare && !isPrefetch && resolvedStreamUrl) {
        const dlTargetUrl = (resolvedId && /^[a-zA-Z0-9_-]{11}$/.test(resolvedId))
          ? ('https://www.youtube.com/watch?v=' + resolvedId)
          : (sourceMetaObj?.url || trackUrl || '');
        const metaId = getMetaCacheId(artist, title);
        const diskTimer = setTimeout(() => {
          if (!resolvedStreamUrl.includes('.m3u8')) {
            cacheResolvedStreamToDisk(resolvedStreamUrl, cleanId || metaId, resolvedId || metaId || cleanId, platform, meta).catch(() => {});
          } else if (dlTargetUrl && dlTargetUrl.startsWith('http')) {
            downloadTrackToDisk(dlTargetUrl, resolvedId || metaId || cleanId, sourceMetaObj?.platform || platform, meta).catch(() => {});
          }
        }, 8000);
        if (typeof diskTimer.unref === 'function') diskTimer.unref();
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      if (artist && title) {
        setImmediate(() => {
          try {
            saveTrackSource(artist, title, {
              resolvedId: finalId || '',
              url: sourceMetaObj?.url || (finalId && /^[a-zA-Z0-9_-]{11}$/.test(finalId) ? `https://www.youtube.com/watch?v=${finalId}` : (trackUrl || '')),
              platform: sourceMetaObj?.platform || platform || 'ytmusic',
              sourceMeta: sourceMetaObj || data.sourceMeta || null
            });
          } catch (_) {}
        });
      }
      return;
    };

    const resolveYtCandidateStream = async (candId) => {
      const vid = extractYtIdFromAny(candId);
      if (!vid) return null;
      let s = null;
      if (!forceYtDlp) {
        try {
          s = await fetchDirectYoutubeStreamServer(vid, quality);
          if (s) return s;
        } catch (_) {}
      }
      if (!isPrefetch) {
        try {
          s = await resolveYtCandidateStreamDlp(candId);
          if (s) return s;
        } catch (_) {}
      }
      if (!s && !isPrefetch && (q || searchQ)) {
        try { s = await fetchDirectSoundCloudStreamServer('', q || searchQ); } catch (_) {}
        if (s) return s;
      }
      return null;
    };

    const resolveYtCandidateStreamDlp = async (candId) => {
      const vid = extractYtIdFromAny(candId);
      if (!vid) return null;
      let s = null;
      const vUrl = `https://www.youtube.com/watch?v=${vid}`;
      const args = [
        '--no-config', '-g', '--no-warnings', '--no-playlist',
        '-4',
        '--socket-timeout', '10', '--retries', '2',
        '-f', audioFormat || 'bestaudio/best',
        '--', vUrl
      ];
      if (YT_EXTRACTOR_ARGS) {
        args.splice(args.indexOf('-f'), 0, '--extractor-args', YT_EXTRACTOR_ARGS);
      }
      try {
        const raw = await runYtDlp(args, 15000, { quiet: true, noCookies: true });
        const lines = raw.trim().split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));
        if (lines.length > 0) s = lines[0];
      } catch (err) {
        const msg = String((err && err.message) || err || '');
        if (/confirm your age|age-restricted|LOGIN_REQUIRED/i.test(msg) && hasYtLoginCookies()) {
          try {
            const retryRaw = await runYtDlp(args, 12000, { quiet: true, noCookies: false });
            const retryLines = retryRaw.trim().split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));
            if (retryLines.length > 0) s = retryLines[0];
          } catch (_) {}
        }
        if (!s && /confirm your age|not a bot|Sign in to confirm|age-restricted|LOGIN_REQUIRED/i.test(msg)) {
          needYtAuth = true;
        }
      }
      if (!s && !isPrefetch && (q || searchQ)) {
        try { s = await fetchDirectSoundCloudStreamServer('', q || searchQ); } catch (_) {}
        if (s) return s;
      }
      return s;
    };

    const resolveScCandidateStream = async (candUrl, candId) => {
      let s = null;
      try {
        s = await fetchDirectSoundCloudStreamServer(candUrl || candId, '');
      } catch (_) {}
      if (!s && !isPrefetch && candUrl && isSafeMediaUrl(candUrl)) {
        try {
          const args = [
            '--no-config', '-g', '--no-warnings', '--no-playlist',
            '--socket-timeout', '8', '--retries', '1',
            '-f', audioFormat,
            '--', candUrl
          ];
          const raw = await runYtDlp(args, 10000);
          const lines = raw.trim().split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));
          const nonDrm = lines.find(l => !/preview|drm|cf-preview-media/i.test(l));
          if (nonDrm && !nonDrm.includes('/preview/') && !nonDrm.includes('cf-preview-media')) s = nonDrm;
        } catch (_) {}
      }
      return s;
    };

    const failedYtIds = new Set(blockedIds);

    if (!bust && !forceYtDlp && artist && title) {
      const savedSrc = getSavedTrackSource(artist, title);
      if (savedSrc) {
        const savedId = String(savedSrc.resolvedId || '').trim();
        const savedUrl = String(savedSrc.url || '').trim();
        if (savedSrc.platform === 'soundcloud' && savedUrl && !failedYtIds.has(savedId) && !failedYtIds.has(savedUrl)) {
          const scStream = await resolveScCandidateStream(savedUrl, savedId);
          if (scStream) return sendStreamResponse(scStream, savedId || cleanId, savedSrc.sourceMeta || null);
        } else if (extractYtIdFromAny(savedId) && !failedYtIds.has(savedId)) {
          const ytStream = await resolveYtCandidateStream(savedId);
          if (ytStream) return sendStreamResponse(ytStream, savedId, savedSrc.sourceMeta || null);
          failedYtIds.add(savedId);
        }
      }
    }

    if (platform === 'soundcloud' || isSc) {
      streamUrl = await resolveScCandidateStream(trackUrl, cleanId);
      if (streamUrl) return sendStreamResponse(streamUrl);
      if (ailuStream && searchQ) {
        try {
          const ytHits = await ytmusicSearch(searchQ, { limit: 1, timeoutMs: 3000 }).catch(() => []);
          const hitId = ytHits && ytHits[0] && ytHits[0].id;
          if (hitId && !failedYtIds.has(hitId)) {
            const fallbackStream = await fetchDirectYoutubeStreamServer(hitId, quality).catch(() => null);
            if (fallbackStream) {
              const smObj = { id: hitId, title: ytHits[0].title || title, artist: ytHits[0].artist || artist, thumbnail: ytHits[0].thumbnail || thumbnail, url: ytHits[0].url || '', platform: 'ytmusic' };
              return sendStreamResponse(fallbackStream, hitId, smObj);
            }
          }
        } catch (_) {}
      }
    } else if (isRealYtId && cleanId && !failedYtIds.has(cleanId)) {
      streamUrl = await resolveYtCandidateStream(cleanId);
      if (streamUrl) return sendStreamResponse(streamUrl, cleanId);
      failedYtIds.add(cleanId);
    }

    if (!streamUrl && searchQ) {
      const maxCand = needYtAuth ? 1 : 3;
      const needScRace = Boolean(ailuStream || isSc);
      const scFallback = needScRace
        ? fetchDirectSoundCloudStreamServer('', q || searchQ).then(u => u ? { url: u, id: null } : Promise.reject(new Error('no sc')))
        : null;

      const ytCandidateResolution = (async () => {
        let hedgeTimer = null;
        let hedgedYtPromise = null;
        const ytmPromise = ytmusicSearch(searchQ, { timeoutMs: 2200, maxRetries: 0, fallback: false }).catch(() => []);
        hedgeTimer = setTimeout(() => {
          hedgedYtPromise = directYoutubeSearch(searchQ, false, 8, { skipCacheStat: true }).catch(() => []);
        }, 350);
        const ytmHits = await ytmPromise;
        clearTimeout(hedgeTimer);
        const ytHits = (ytmHits && ytmHits.length >= 2)
          ? []
          : (hedgedYtPromise ? await hedgedYtPromise : await directYoutubeSearch(searchQ, false, 8, { skipCacheStat: true }).catch(() => []));
        const candidates = new Map();
        for (const candidate of [...(ytmHits || []), ...(ytHits || [])]) {
          if (candidate && candidate.id && !failedYtIds.has(candidate.id) && !candidates.has(candidate.id)) {
            candidates.set(candidate.id, candidate);
          }
        }
        const rankedCandidates = Array.from(candidates.values())
          .map(cand => ({ cand, score: scoreImportedCandidate(title || searchQ, artist, duration, cand) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, maxCand);
        rankedCandidates.forEach(item => failedYtIds.add(item.cand.id));
        if (!rankedCandidates.length) throw new Error('no yt candidates');

        const tryDirectCand = async (cand) => {
          const fastUrl = await fetchDirectYoutubeStreamServer(cand.id, quality);
          if (!fastUrl) throw new Error('no direct url');
          const sourceMetaObj = { id: cand.id, title: cand.title, artist: cand.artist, thumbnail: cand.thumbnail, url: cand.url, platform: cand.platform || 'ytmusic' };
          return { url: fastUrl, id: cand.id, sourceMeta: sourceMetaObj };
        };

        // Stagger cand[1] by +160ms behind cand[0] so canonical #1 wins while slow/403 #1 doesn't stall for full timeout!
        const fastMatch = await new Promise((resolveMatch) => {
          let doneMatch = false;
          let idx = 0;
          let fails = 0;
          const candTimers = [];
          const finishMatch = (val) => {
            if (doneMatch) return;
            doneMatch = true;
            for (const ct of candTimers) clearTimeout(ct);
            resolveMatch(val);
          };
          const launchCand = () => {
            if (doneMatch || idx >= rankedCandidates.length) return;
            const { cand } = rankedCandidates[idx++];
            tryDirectCand(cand)
              .then((resObj) => finishMatch(resObj))
              .catch(() => {
                fails++;
                if (idx < rankedCandidates.length) launchCand();
                else if (fails >= idx) finishMatch(null);
              });
          };
          launchCand();
          if (rankedCandidates.length > 1) {
            candTimers.push(setTimeout(() => launchCand(), 160));
          }
        });
        if (fastMatch) return fastMatch;

        if (!isPrefetch) {
          try {
            const topCand = rankedCandidates[0].cand;
            const dlpUrl = await resolveYtCandidateStreamDlp(topCand.id);
            if (dlpUrl) {
              const sourceMetaObj = { id: topCand.id, title: topCand.title, artist: topCand.artist, thumbnail: topCand.thumbnail, url: topCand.url, platform: topCand.platform || 'ytmusic' };
              return { url: dlpUrl, id: topCand.id, sourceMeta: sourceMetaObj };
            }
          } catch (_) {}
        }
        throw new Error('no yt match');
      })();

      if (scFallback) scFallback.catch(() => {});
      let bestMatch = null;
      try {
        bestMatch = await ytCandidateResolution;
      } catch (_) {
        if (scFallback) {
          try {
            bestMatch = await scFallback;
          } catch (_) {}
        }
      }
      if (bestMatch) return sendStreamResponse(bestMatch.url, bestMatch.id, bestMatch.sourceMeta || null);

      if (!streamUrl && !scFallback) {
        try {
          streamUrl = await fetchDirectSoundCloudStreamServer('', q || searchQ);
          if (streamUrl) return sendStreamResponse(streamUrl);
        } catch (_) {}
      }

      if (!streamUrl && !needYtAuth && !isPrefetch) {
        try {
          const fbRaw = await runYtDlp([
            '--no-config', '-g', '--no-warnings', '--no-playlist',
            '-4',
            '--socket-timeout', '8', '--retries', '1',
            '--extractor-args', YT_EXTRACTOR_ARGS || 'youtube:player_client=default,android_vr',
            '-f', 'bestaudio/18/best',
            '--',
            `ytsearch1:${q || searchQ} audio`
          ], 10000, { quiet: true, noCookies: true });
          const fbLines = fbRaw.trim().split('\n').map(l => l.trim()).filter(l => l.startsWith('http'));
          for (const fbUrl of fbLines) {
            const probed = await probeAndResolveStream(fbUrl);
            if (probed && probed.ok) {
              streamUrl = probed.finalUrl || fbUrl;
              return sendStreamResponse(streamUrl);
            }
          }
        } catch (_) {}
      }
    } else if (!streamUrl && (q || searchQ)) {
      try {
        streamUrl = await fetchDirectSoundCloudStreamServer('', q || searchQ);
        if (streamUrl) return sendStreamResponse(streamUrl);
      } catch (_) {}
    }


    shareWebUrl = '';
    if (forShare && (!streamUrl || streamUrl.includes('.m3u8')) && (title || artist)) {
      try {
        const rawYt = await runYtDlp([
          '--no-config', '--no-warnings', '--no-playlist',
          '--extractor-args', YT_EXTRACTOR_ARGS,
          '--print', '%(webpage_url)s\n%(url)s',
          '-f', 'bestaudio[ext=m4a]/bestaudio',
          '--',
          'ytsearch1:' + ((artist ? artist + ' - ' : '') + title).trim() + ' audio'
        ], 10000);
        const lines = rawYt.trim().split(String.fromCharCode(10)).map(l => l.trim()).filter(Boolean);
        if (lines.length >= 2) {
          shareWebUrl = lines[0];
          streamUrl = lines[1];
        } else if (lines.length === 1) {
          if (lines[0].startsWith('http') && (lines[0].includes('youtube.com') || lines[0].includes('youtu.be'))) {
            shareWebUrl = lines[0];
          } else if (lines[0].startsWith('http')) {
            streamUrl = lines[0];
          }
        }
      } catch (e) {}
    }
    if (forShare && !shareWebUrl) {
      if (trackUrl && (trackUrl.includes('youtube.com') || trackUrl.includes('youtu.be'))) {
        shareWebUrl = trackUrl;
      } else if (cleanId && isYt) {
        shareWebUrl = `https://www.youtube.com/watch?v=${cleanId}`;
      }
    }

    resolveInflight(streamUrl);
  } catch (e) {
    rejectInflight(e);
  } finally {
    streamInfoInflight.delete(cacheKey);
  }

  if (forShare) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      success: true,
      streamUrl: streamUrl || '',
      shareWebUrl: shareWebUrl || ''
    }));
  }

  if (!streamUrl) {
    if (!res.writableEnded) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, needAuth: needYtAuth, error: 'could not extract audio stream' }));
    }
    return;
  }

  const portVal = typeof getActivePort() !== 'undefined' ? getActivePort() : PORT;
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

  if (cacheKey) streamUrlCache.set(cacheKey, { timestamp: Date.now(), data });
  if (cleanId && cleanId !== cacheKey) streamUrlCache.set(cleanId, { timestamp: Date.now(), data });

  if (!forShare && !isPrefetch && streamUrl) {
    const fallbackTimer = setTimeout(() => {
      if (!streamUrl.includes('.m3u8')) {
        cacheResolvedStreamToDisk(streamUrl, cleanId, cleanId, platform, meta).catch(() => {});
      } else {
        downloadTrackToDisk(trackUrl, cleanId, platform, meta).catch(() => {});
      }
    }, 8000);
    if (typeof fallbackTimer.unref === 'function') fallbackTimer.unref();
  }

  if (res.writableEnded) return;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

module.exports = {
  initStreamController,
  streamUrlCache,
  streamInfoInflight,
  isStreamCacheExpired,
  evictStreamCache,
  verifyStreamPlayable,
  probeAndResolveStream,
  getYtVisitorData,
  resetYtVisitorCache,
  warmStreamingCredentialsAndSockets,
  getServerScClientIdTs: () => serverScClientIdTs,
  getYtClientHealth: () => ytClientHealth,
  resetYtClientHealth,
  recordYtClientOutcome,
  tripPrefetchCircuitBreaker,
  getPrefetchState,
  resetPrefetchState,
  isInteractiveResolveActive: () => activeInteractiveResolves > 0,
  fetchDirectYoutubeStreamServer,
  resolveScTranscodingServer,
  fetchDirectSoundCloudStreamServer,
  refreshSoundCloudClientId,
  refreshServerScClientId,
  scoreImportedCandidate,
  makeCleanSearchQuery,
  handleStreamInfo
};
