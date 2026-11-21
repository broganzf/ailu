'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const { isPrivateHost } = require('../utils/network');
const { getStreamHeadEntry, evictStreamHeadEntry, serveFromHeadThenTail } = require('../utils/stream-head-cache');

const isGoogleVideoHost = (h) => h === 'googlevideo.com' || h.endsWith('.googlevideo.com');

let logger = console;
let keepAliveHttpsAgent = undefined;
let evictStreamCache = () => {};
let getYtAuthHeaders = () => ({});
let boundMap = (m, max) => m;
let YT_COOKIES_FILE = '';
let ytContentLengthByUrl = new Map();
let ytCookiesExistsCache = { file: '', exists: false, checkedAt: 0 };
const YT_COOKIES_CACHE_TTL_MS = 10000;

function hasYtLoginCookies() {
  if (!YT_COOKIES_FILE) return false;
  const now = Date.now();
  if (ytCookiesExistsCache.file === YT_COOKIES_FILE && (now - ytCookiesExistsCache.checkedAt) < YT_COOKIES_CACHE_TTL_MS) {
    return ytCookiesExistsCache.exists;
  }
  let exists = false;
  try {
    exists = fs.existsSync(YT_COOKIES_FILE);
  } catch (_) {}
  ytCookiesExistsCache = { file: YT_COOKIES_FILE, exists, checkedAt: now };
  return exists;
}

function initAudioProxyController(deps) {
  if (deps.logger) logger = deps.logger;
  if (deps.keepAliveHttpsAgent) keepAliveHttpsAgent = deps.keepAliveHttpsAgent;
  if (deps.evictStreamCache) evictStreamCache = deps.evictStreamCache;
  if (deps.getYtAuthHeaders) getYtAuthHeaders = deps.getYtAuthHeaders;
  if (deps.boundMap) boundMap = deps.boundMap;
  if (deps.YT_COOKIES_FILE) {
    YT_COOKIES_FILE = deps.YT_COOKIES_FILE;
    ytCookiesExistsCache.checkedAt = 0;
  }
  if (deps.ytContentLengthByUrl) ytContentLengthByUrl = deps.ytContentLengthByUrl;
}

const GV_UA = {
  IOS: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
  ANDROID_VR: 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
  ANDROID_MUSIC: 'com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; en_US; Quest 3) gzip',
  TV: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36',
  ANDROID_TESTSUITE: 'com.google.android.youtube/1.9 (Linux; U; Android 11; en_US) gzip',
  ANDROID: 'com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip',
  MWEB: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  WEB: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
};
function googleVideoUserAgent(parsed) {
  const c = (parsed?.searchParams?.get('c') || '').toUpperCase();
  if (c === 'ANDROID_MUSIC') return GV_UA.ANDROID_MUSIC;
  if (c === 'ANDROID_VR') return GV_UA.ANDROID_VR;
  if (c.startsWith('TVHTML5')) return GV_UA.TV;
  if (c === 'ANDROID_TESTSUITE') return GV_UA.ANDROID_TESTSUITE;
  if (c.startsWith('ANDROID')) return GV_UA.ANDROID;
  if (c === 'MWEB') return GV_UA.MWEB;
  if (c === 'WEB' || c === 'WEB_REMIX') return GV_UA.WEB;
  return GV_UA.IOS;
}







async function handleGoogleVideoChunkedProxy(req, res, targetUrl, initialUrl) {
  let parsed;
  try { parsed = new URL(targetUrl); } catch (_) { res.writeHead(400); return res.end('Invalid url'); }
  const ua = googleVideoUserAgent(parsed);
  const CHUNK = 1536 * 1024;
  const mime = (parsed.searchParams.get('mime') || 'audio/mp4').replace(/%2F/i, '/');
  let total = parseInt(parsed.searchParams.get('clen') || '0', 10) || ytContentLengthByUrl.get(targetUrl) || 0;

  const rm = /bytes=(\d*)-(\d*)/i.exec(req.headers.range || '');
  let start = rm && rm[1] !== '' ? parseInt(rm[1], 10) : 0;
  let reqEnd = rm && rm[2] !== '' ? parseInt(rm[2], 10) : null;
  const hadRange = Boolean(rm);

  let aborted = false;
  let curReq = null;
  res.on('close', () => { aborted = true; try { curReq && curReq.destroy(); } catch (_) {} });

  const fetchChunk = (pos, end, useQuery, urlStr) => new Promise((resolve, reject) => {
    let u = urlStr;
    const headers = { 'User-Agent': ua, 'Accept': '*/*', 'Accept-Language': 'en-US,en;q=0.9' };
    if (useQuery) {
      const uu = new URL(urlStr);
      uu.searchParams.set('range', `${pos}-${end}`);
      u = uu.toString();
    } else {
      headers['Range'] = `bytes=${pos}-${end}`;
    }
    const r = https.request(u, { method: 'GET', family: 4, agent: keepAliveHttpsAgent, headers, timeout: 20000 }, (pr) => {
      if ([301, 302, 303, 307, 308].includes(pr.statusCode) && pr.headers.location) {
        pr.resume();
        return resolve({ redirect: new URL(pr.headers.location, u).toString() });
      }
      resolve({ pr });
    });
    curReq = r;
    r.on('timeout', () => r.destroy(new Error('chunk timeout')));
    r.on('error', reject);
    r.end();
  });

  const getChunk = async (pos, end, state) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      for (const useQuery of [false, true]) {
        if (aborted) throw new Error('aborted');
        let out;
        try { out = await fetchChunk(pos, end, useQuery, state.url); } catch (e) { continue; }
        if (out.redirect) { state.url = out.redirect; try { out = await fetchChunk(pos, end, useQuery, state.url); } catch (e) { continue; } }
        if (out.pr && (out.pr.statusCode === 206 || out.pr.statusCode === 200)) return out.pr;
        if (out.pr) out.pr.resume();
      }
    }
    throw new Error('chunk refused');
  };

  const state = { url: targetUrl };
  try {
    if (!total) {
      

      const pr0 = await getChunk(start, start + 1, state);
      const cr = /\/(\d+)\s*$/.exec(pr0.headers['content-range'] || '');
      pr0.destroy();
      if (cr) total = parseInt(cr[1], 10);
    }
    if (total && start >= total) { res.writeHead(416, { 'Content-Range': `bytes */${total}`, 'Access-Control-Allow-Origin': '*' }); return res.end(); }
    const finalEnd = total ? Math.min(reqEnd === null ? total - 1 : reqEnd, total - 1) : (reqEnd === null ? start + CHUNK * 64 : reqEnd);

    const headers = {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges'
    };
    if (total) headers['Content-Length'] = String(finalEnd - start + 1);
    if (hadRange && total) { headers['Content-Range'] = `bytes ${start}-${finalEnd}/${total}`; res.writeHead(206, headers); }
    else res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();

    let pos = start;
    let first = true;
    while (pos <= finalEnd && !aborted) {
      const end = Math.min(pos + CHUNK - 1, finalEnd);
      let pr;
      try { pr = await getChunk(pos, end, state); }
      catch (e) {
        if (first) { evictStreamCache(initialUrl); evictStreamCache(targetUrl); }
        try { res.destroy(); } catch (_) {}
        return;
      }
      first = false;
      let got = 0;
      await new Promise((resolve) => {
        pr.on('data', (d) => { got += d.length; if (!res.write(d)) { pr.pause(); res.once('drain', () => pr.resume()); } });
        pr.on('end', resolve);
        pr.on('error', resolve);
        pr.on('aborted', resolve);
        res.once('close', resolve);
      });
      if (got === 0) { evictStreamCache(initialUrl); evictStreamCache(targetUrl); break; }
      pos += got;
      if (!total && got < (end - (pos - got) + 1)) break;
    }
    if (!res.writableEnded) res.end();
  } catch (e) {
    evictStreamCache(initialUrl);
    if (!res.headersSent) { res.writeHead(502, { 'Access-Control-Allow-Origin': '*' }); res.end('Proxy error'); }
    else { try { res.destroy(); } catch (_) {} }
  }
}

const gvRedirectCache = new Map();

async function pipeUpstreamRangeNoHeaders(req, res, tailUrl, startByte, endByte, initialUrl, redirectsLeft = 3) {
  if (res.writableEnded || res.destroyed) return;
  let parsed;
  try {
    parsed = new URL(tailUrl);
  } catch (_) {
    try { res.destroy(); } catch (_) {}
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    try { res.destroy(); } catch (_) {}
    return;
  }
  const hostLower = (parsed.hostname || '').toLowerCase();
  if (await isPrivateHost(hostLower)) {
    try { res.destroy(); } catch (_) {}
    return;
  }

  const forward = {
    host: parsed.host,
    Range: `bytes=${startByte}-${endByte}`
  };
  if (req.headers['accept'] !== undefined) forward['accept'] = req.headers['accept'];
  else forward['accept'] = '*/*';
  if (req.headers['accept-language'] !== undefined) forward['accept-language'] = req.headers['accept-language'];

  const isGv = isGoogleVideoHost(hostLower);
  if (isGv) {
    const cParam = (parsed.searchParams.get('c') || '').toUpperCase();
    forward['user-agent'] = googleVideoUserAgent(parsed);
    if ((cParam === 'WEB' || cParam === 'WEB_REMIX' || cParam === 'TVHTML5') && hasYtLoginCookies()) {
      const authHdrs = getYtAuthHeaders();
      if (authHdrs && authHdrs.Cookie) forward['cookie'] = authHdrs.Cookie;
    }
  } else {
    forward['user-agent'] = req.headers['user-agent'] || GV_UA.WEB;
  }

  const ipParam = parsed.searchParams.get('ip') || '';
  const ipFamily = ipParam.includes(':') ? 6 : (ipParam.includes('.') ? 4 : 0);
  const client = parsed.protocol === 'https:' ? https : http;

  return new Promise((resolve) => {
    let settled = false;
    let proxyReq = null;
    let activeProxyRes = null;

    const onEarlyClose = () => {
      if (!res.writableEnded) {
        try { activeProxyRes && activeProxyRes.destroy(); } catch (_) {}
        try { proxyReq && proxyReq.destroy(); } catch (_) {}
      }
      finish();
    };

    const cleanup = () => {
      req.removeListener('close', onEarlyClose);
      req.removeListener('error', onEarlyClose);
      res.removeListener('close', onEarlyClose);
      res.removeListener('error', onEarlyClose);
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const evictAndDestroy = () => {
      if (initialUrl) {
        evictStreamCache(initialUrl);
        evictStreamHeadEntry(initialUrl);
      }
      evictStreamCache(tailUrl);
      evictStreamHeadEntry(tailUrl);
      try { res.destroy(); } catch (_) {}
      finish();
    };

    req.once('close', onEarlyClose);
    req.once('error', onEarlyClose);
    res.once('close', onEarlyClose);
    res.once('error', onEarlyClose);

    try {
      proxyReq = client.request(tailUrl, {
        method: 'GET',
        family: isGv ? (ipFamily || 4) : 4,
        agent: parsed.protocol === 'https:' ? keepAliveHttpsAgent : undefined,
        headers: forward
      }, (proxyRes) => {
        activeProxyRes = proxyRes;
        if (res.writableEnded || res.destroyed) {
          proxyRes.destroy();
          return finish();
        }
        if ([301, 302, 303, 307, 308].includes(proxyRes.statusCode) && proxyRes.headers.location && redirectsLeft > 0) {
          proxyRes.resume();
          let nextUrl;
          try {
            nextUrl = new URL(proxyRes.headers.location, tailUrl).toString();
          } catch (_) {
            return evictAndDestroy();
          }
          if (initialUrl) {
            gvRedirectCache.set(initialUrl, nextUrl);
            boundMap(gvRedirectCache, 100);
          }
          cleanup();
          settled = true;
          pipeUpstreamRangeNoHeaders(req, res, nextUrl, startByte, endByte, initialUrl, redirectsLeft - 1).then(resolve);
          return;
        }
        if (proxyRes.statusCode !== 206 && proxyRes.statusCode !== 200) {
          proxyRes.resume();
          return evictAndDestroy();
        }
        proxyRes.once('end', finish);
        proxyRes.once('error', evictAndDestroy);
        proxyRes.pipe(res);
      });

      proxyReq.setTimeout(120000, () => {
        proxyReq.destroy(new Error('Tail proxy timeout'));
      });
      proxyReq.once('error', () => {
        if (!settled) evictAndDestroy();
      });
      proxyReq.end();
    } catch (_) {
      evictAndDestroy();
    }
  });
}

async function handleAudioProxy(req, res, targetUrl, redirectsLeft = 5, origUrl = null) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end('Method not allowed');
  }
  const initialUrl = origUrl || targetUrl;
  if (!targetUrl) {
    res.writeHead(400);
    return res.end('Missing url');
  }
  const headEntry = getStreamHeadEntry(targetUrl) || (gvRedirectCache.has(targetUrl) ? getStreamHeadEntry(gvRedirectCache.get(targetUrl)) : null);
  if (headEntry && headEntry.totalSize > 0) {
    return serveFromHeadThenTail(headEntry, req, res, (tailUrl, startByte, endByte) => pipeUpstreamRangeNoHeaders(req, res, tailUrl, startByte, endByte, initialUrl));
  }
  try {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (e) {
      res.writeHead(400);
      return res.end('Invalid url');
    }
    if (redirectsLeft === 5 && gvRedirectCache.has(targetUrl)) {
      targetUrl = gvRedirectCache.get(targetUrl);
      try {
        parsed = new URL(targetUrl);
      } catch (e) {
        res.writeHead(400);
        return res.end('Invalid url');
      }
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      res.writeHead(400);
      return res.end('Unsupported protocol');
    }
    const hostLower = (parsed.hostname || '').toLowerCase();
    if (await isPrivateHost(hostLower)) {
      res.writeHead(403);
      return res.end('Blocked target');
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const forward = { host: parsed.host };
    for (const key of ['range', 'accept', 'accept-language']) {
      if (req.headers[key] !== undefined) forward[key] = req.headers[key];
    }

    const isGv = isGoogleVideoHost(hostLower);
    if (isGv) {
      if (!forward['range']) {
        forward['range'] = 'bytes=0-';
      }
      const cParam = (parsed.searchParams.get('c') || '').toUpperCase();
      forward['user-agent'] = googleVideoUserAgent(parsed);
      if ((cParam === 'WEB' || cParam === 'WEB_REMIX' || cParam === 'TVHTML5') && hasYtLoginCookies()) {
        const authHdrs = getYtAuthHeaders();
        if (authHdrs && authHdrs.Cookie) forward['cookie'] = authHdrs.Cookie;
      }
    } else {
      forward['user-agent'] = req.headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    }

    const ipParam = parsed.searchParams.get('ip') || '';
    const ipFamily = ipParam.includes(':') ? 6 : (ipParam.includes('.') ? 4 : 0);
    const proxyReq = client.request(targetUrl, {
      method: req.method || 'GET',
      family: isGv ? (ipFamily || 4) : 4,
      agent: parsed.protocol === 'https:' ? keepAliveHttpsAgent : undefined,
      headers: forward
    }, (proxyRes) => {
      if (res.writableEnded) {
        proxyRes.destroy();
        return;
      }
      if ([301, 302, 303, 307, 308].includes(proxyRes.statusCode) && proxyRes.headers.location && redirectsLeft > 0) {
        proxyRes.resume();
        const nextUrl = new URL(proxyRes.headers.location, targetUrl).toString();
        gvRedirectCache.set(initialUrl, nextUrl);
        boundMap(gvRedirectCache, 100);
        return handleAudioProxy(req, res, nextUrl, redirectsLeft - 1, initialUrl);
      }
      if (proxyRes.statusCode >= 400) {
        try { logger.log('warn', 'audio-proxy upstream ' + proxyRes.statusCode + ' host=' + parsed.hostname + ' c=' + (parsed.searchParams.get('c') || 'none')); } catch (_) {}
        if (proxyRes.statusCode === 403 || proxyRes.statusCode === 410) {
          evictStreamCache(initialUrl);
          evictStreamCache(targetUrl);
          evictStreamHeadEntry(initialUrl);
          evictStreamHeadEntry(targetUrl);
        }
        proxyRes.resume();
        res.writeHead(502, { 'Access-Control-Allow-Origin': '*' });
        return res.end('Upstream error');
      }
      const outHeaders = Object.assign({}, proxyRes.headers);
      delete outHeaders['access-control-allow-origin'];
      delete outHeaders['Access-Control-Allow-Origin'];
      delete outHeaders['access-control-allow-credentials'];
      delete outHeaders['x-frame-options'];
      outHeaders['Access-Control-Allow-Origin'] = '*';
      outHeaders['Access-Control-Allow-Headers'] = '*';
      outHeaders['Access-Control-Expose-Headers'] = 'Content-Length, Content-Range, Accept-Ranges';

      res.writeHead(proxyRes.statusCode || 200, outHeaders);
      proxyRes.on('error', () => {
        try { res.destroy(); } catch (e) {}
      });
      proxyRes.pipe(res);
    });

    proxyReq.setTimeout(120000, () => {
      proxyReq.destroy(new Error('Proxy timeout'));
    });

    proxyReq.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Access-Control-Allow-Origin': '*' });
        res.end('Proxy error');
      } else {
        try { res.destroy(); } catch (err) {}
      }
    });

    req.on('error', () => { try { proxyReq.destroy(); } catch (e) {} });
    req.on('close', () => {
      if (!res.writableEnded) {
        try { proxyReq.destroy(); } catch (e) {}
      }
    });
    proxyReq.end();
  } catch (e) {
    if (!res.headersSent) {
      res.writeHead(500, { 'Access-Control-Allow-Origin': '*' });
      res.end('Proxy failed');
    }
  }
}



module.exports = {
  initAudioProxyController,
  googleVideoUserAgent,
  handleGoogleVideoChunkedProxy,
  pipeUpstreamRangeNoHeaders,
  handleAudioProxy,
  gvRedirectCache,
  GV_UA
};
