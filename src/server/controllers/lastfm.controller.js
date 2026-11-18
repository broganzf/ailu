'use strict';

const https = require('https');
const crypto = require('crypto');

const DEFAULT_LFM_KEY = '4b4f73bda181868353f9b438604adf52';
const DEFAULT_LFM_SECRET = '716cc0a784bb62835de5bd674e65eb57';

function signLastFmParams(params, secret) {
  const keys = Object.keys(params).filter(k => k !== 'format' && k !== 'callback').sort();
  let sigStr = '';
  for (const k of keys) sigStr += k + String(params[k]);
  sigStr += (secret || DEFAULT_LFM_SECRET);
  return crypto.createHash('md5').update(sigStr, 'utf8').digest('hex');
}

function callLastFmApi(params, secret, method = 'POST') {
  return new Promise((resolve) => {
    const apiKey = params.api_key || DEFAULT_LFM_KEY;
    const apiSecret = secret || DEFAULT_LFM_SECRET;
    const fullParams = { ...params, api_key: apiKey };
    fullParams.api_sig = signLastFmParams(fullParams, apiSecret);
    fullParams.format = 'json';
    const bodyData = new URLSearchParams(fullParams).toString();
    const isGet = method === 'GET';
    const reqPath = isGet ? ('/2.0/?' + bodyData) : '/2.0/';
    const req = https.request({
      hostname: 'ws.audioscrobbler.com',
      path: reqPath,
      method,
      headers: isGet ? { 'User-Agent': 'Ailu-Desktop-Player/43.0' } : {
        'User-Agent': 'Ailu-Desktop-Player/43.0',
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(bodyData)
      },
      timeout: 10000
    }, (res) => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); } catch (_) { resolve({ error: 1, message: 'Invalid Last.fm response' }); }
      });
    });
    req.on('error', (e) => resolve({ error: 1, message: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 1, message: 'Last.fm request timeout' }); });
    if (!isGet) req.write(bodyData);
    req.end();
  });
}

async function handleLastFmRoute(req, res, pathname) {
  let body = {};
  if (req.method === 'POST') {
    body = await new Promise((r) => {
      let d = '';
      req.on('data', c => { if (d.length < 100000) d += c; });
      req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch (_) { r({}); } });
    });
  }
  const hasCustomPair = Boolean(body.apiKey && String(body.apiKey).trim() && body.apiSecret && String(body.apiSecret).trim());
  const apiKey = hasCustomPair ? String(body.apiKey).trim() : DEFAULT_LFM_KEY;
  const apiSecret = hasCustomPair ? String(body.apiSecret).trim() : DEFAULT_LFM_SECRET;

  if (pathname === '/api/lastfm/token' || pathname === '/api/lastfm/auth') {
    const r = await callLastFmApi({ method: 'auth.getToken', api_key: apiKey }, apiSecret, 'GET');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: !!r.token,
      token: r.token || '',
      authUrl: r.token ? ('https://www.last.fm/api/auth/?api_key=' + encodeURIComponent(apiKey) + '&token=' + encodeURIComponent(r.token)) : '',
      error: r.message || ''
    }));
    return true;
  }

  if (pathname === '/api/lastfm/session') {
    const r = await callLastFmApi({ method: 'auth.getSession', api_key: apiKey, token: String(body.token || '') }, apiSecret, 'GET');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: !!(r.session && r.session.key),
      sessionKey: r.session?.key || '',
      username: r.session?.name || '',
      error: r.message || ''
    }));
    return true;
  }

  if (pathname === '/api/lastfm/mobile-session') {
    const r = await callLastFmApi({
      method: 'auth.getMobileSession',
      api_key: apiKey,
      username: String(body.username || '').trim(),
      password: String(body.password || '')
    }, apiSecret, 'POST');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: !!(r.session && r.session.key),
      sessionKey: r.session?.key || '',
      username: r.session?.name || '',
      error: r.message || ''
    }));
    return true;
  }

  if (pathname === '/api/lastfm/now-playing' || pathname === '/api/lastfm/nowplaying') {
    if (!body.sk || !body.artist || !body.track) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Missing sk/artist/track' }));
      return true;
    }
    const p = { method: 'track.updateNowPlaying', api_key: apiKey, sk: body.sk, artist: body.artist, track: body.track };
    if (body.album) p.album = body.album;
    if (body.duration && Number(body.duration) > 0) p.duration = String(Math.round(Number(body.duration)));
    const r = await callLastFmApi(p, apiSecret, 'POST');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: !r.error, data: r, error: r.message || '' }));
    return true;
  }

  if (pathname === '/api/lastfm/scrobble') {
    if (!body.sk || !body.artist || !body.track) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Missing sk/artist/track' }));
      return true;
    }
    const p = {
      method: 'track.scrobble',
      api_key: apiKey,
      sk: body.sk,
      'artist[0]': body.artist,
      'track[0]': body.track,
      'timestamp[0]': String(body.timestamp || Math.floor(Date.now() / 1000))
    };
    if (body.album) p['album[0]'] = body.album;
    if (body.duration && Number(body.duration) > 0) p['duration[0]'] = String(Math.round(Number(body.duration)));
    const r = await callLastFmApi(p, apiSecret, 'POST');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: !r.error, data: r, error: r.message || '' }));
    return true;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ success: false, error: 'Not found' }));
  return true;
}

module.exports = {
  handleLastFmRoute,
  callLastFmApi,
  signLastFmParams
};
