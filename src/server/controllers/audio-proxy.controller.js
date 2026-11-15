'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');

let logger = console;
let keepAliveHttpsAgent = undefined;
let evictStreamCache = () => {};
let getYtAuthHeaders = () => ({});
let boundMap = (m, max) => m;
let YT_COOKIES_FILE = '';
let ytContentLengthByUrl = new Map();

function initAudioProxyController(deps) {
  if (deps.logger) logger = deps.logger;
  if (deps.keepAliveHttpsAgent) keepAliveHttpsAgent = deps.keepAliveHttpsAgent;
  if (deps.evictStreamCache) evictStreamCache = deps.evictStreamCache;
  if (deps.getYtAuthHeaders) getYtAuthHeaders = deps.getYtAuthHeaders;
  if (deps.boundMap) boundMap = deps.boundMap;
  if (deps.YT_COOKIES_FILE) YT_COOKIES_FILE = deps.YT_COOKIES_FILE;
  if (deps.ytContentLengthByUrl) ytContentLengthByUrl = deps.ytContentLengthByUrl;
}

const GV_UA = {
  IOS: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
  ANDROID_VR: 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
  ANDROID_MUSIC: 'com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; en_US; Quest 3) gzip',
  TV: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36',
  ANDROID_TESTSUITE: 'com.google.android.youtube/1.9 (Linux; U; Android 11; en_US) gzip',
  ANDROID: 'com.google.android.youtube/19.44.38 (Linux; U; Android 14; en_US; sdk_gphone64_x86_64 Build/UE1A.230829.036) gzip',
  WEB: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
};
function googleVideoUserAgent(parsed) {
  const c = (parsed?.searchParams?.get('c') || '').toUpperCase();
  if (c === 'ANDROID_MUSIC') return GV_UA.ANDROID_MUSIC;
  if (c === 'ANDROID_VR') return GV_UA.ANDROID_VR;
  if (c.startsWith('TVHTML5')) return GV_UA.TV;
  if (c === 'ANDROID_TESTSUITE') return GV_UA.ANDROID_TESTSUITE;
  if (c.startsWith('ANDROID')) return GV_UA.ANDROID;
  if (c === 'WEB' || c === 'WEB_REMIX' || c === 'MWEB') return GV_UA.WEB;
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

async function handleAudioProxy(req, res, targetUrl, redirectsLeft = 5, origUrl = null) {
  const initialUrl = origUrl || targetUrl;
  if (!targetUrl) {
    res.writeHead(400);
    return res.end('Missing url');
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
    if (hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '::1') {
      res.writeHead(403);
      return res.end('Blocked target');
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const forward = { host: parsed.host };
    for (const key of ['range', 'accept', 'accept-language']) {
      if (req.headers[key] !== undefined) forward[key] = req.headers[key];
    }

    if (hostLower.endsWith('googlevideo.com')) {
      if (!forward['range']) {
        forward['range'] = 'bytes=0-';
      }
      const cParam = (parsed.searchParams.get('c') || '').toUpperCase();
      forward['user-agent'] = googleVideoUserAgent(parsed);
      if ((cParam === 'WEB' || cParam === 'WEB_REMIX' || cParam === 'TVHTML5') && fs.existsSync(YT_COOKIES_FILE)) {
        const authHdrs = getYtAuthHeaders();
        if (authHdrs && authHdrs.Cookie) forward['cookie'] = authHdrs.Cookie;
      }
    } else {
      forward['user-agent'] = req.headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    }

    const ipParam = parsed.searchParams.get('ip') || '';
    const ipFamily = ipParam.includes(':') ? 6 : (ipParam.includes('.') ? 4 : 0);
    const isGv = hostLower.endsWith('googlevideo.com');
    const proxyReq = client.request(targetUrl, {
      method: req.method,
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
        if (proxyRes.statusCode === 403 && isGv && (!req._gvRetries || req._gvRetries < 3)) {
          req._gvRetries = (req._gvRetries || 0) + 1;
          proxyRes.resume();
          const retryTimer = setTimeout(() => {
            if (!res.writableEnded && !res.destroyed) {
              handleAudioProxy(req, res, targetUrl, redirectsLeft, initialUrl);
            }
          }, 1200);
          res.once('close', () => clearTimeout(retryTimer));
          return;
        }
        try { logger.log('warn', 'audio-proxy upstream ' + proxyRes.statusCode + ' host=' + parsed.hostname + ' c=' + (parsed.searchParams.get('c') || 'none')); } catch (_) {}
        if (proxyRes.statusCode === 403 || proxyRes.statusCode === 410) {
          evictStreamCache(initialUrl);
          evictStreamCache(targetUrl);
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
    if (req.method === 'GET' || req.method === 'HEAD' || req.readableEnded) {
      proxyReq.end();
    } else {
      req.pipe(proxyReq);
    }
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
  handleAudioProxy,
  gvRedirectCache,
  GV_UA
};
