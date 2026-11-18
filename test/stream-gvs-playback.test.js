'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns');
const crypto = require('node:crypto');
const { PassThrough } = require('node:stream');

const streamController = require('../src/server/controllers/stream.controller');
const audioProxyController = require('../src/server/controllers/audio-proxy.controller');
const { getStreamHeadEntry, clearStreamHeadCache, HEAD_BYTES } = require('../src/server/utils/stream-head-cache');
const { clearDnsSafeCache } = require('../src/server/utils/network');

function createMockHttpsReq(onEnd, onDestroy) {
  const chunks = [];
  let destroyed = false;
  const handlers = {};
  return {
    on(evt, fn) { handlers[evt] = fn; return this; },
    once(evt, fn) { handlers[evt] = fn; return this; },
    setTimeout() { return this; },
    write(c) { chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c))); },
    end(c) {
      if (c) this.write(c);
      if (!destroyed) onEnd(Buffer.concat(chunks).toString('utf8'), handlers);
    },
    destroy() {
      destroyed = true;
      if (onDestroy) onDestroy();
    }
  };
}

test('playback-reliability: unauthenticated YouTube avoids GVS-capped adaptive 403 trap via itag=18 and never self-aborts winning StreamHeadCache', async () => {
  const origHttpsRequest = https.request;
  const origLookup = dns.promises.lookup;

  const fullSong = crypto.randomBytes(HEAD_BYTES + 200 * 1024); // 456 KB song
  const expectedSha = crypto.createHash('sha256').update(fullSong).digest('hex');

  streamController.resetYtClientHealth();
  streamController.resetYtVisitorCache();
  streamController.resetPrefetchState();
  clearStreamHeadCache();
  clearDnsSafeCache();

  const keepAliveAgent = new https.Agent();
  streamController.initStreamController({
    extractYtIdFromAny: (v) => (/^[a-zA-Z0-9_-]{11}$/.test(String(v || '')) ? String(v) : ''),
    getYtAuthHeaders: () => ({}),
    hasYtLoginCookies: () => false,
    keepAliveHttpsAgent: keepAliveAgent,
    gvRedirectCache: audioProxyController.gvRedirectCache
  });
  audioProxyController.initAudioProxyController({
    keepAliveHttpsAgent: keepAliveAgent,
    evictStreamCache: streamController.evictStreamCache,
    getYtAuthHeaders: () => ({})
  });

  const seenClients = [];
  dns.promises.lookup = async (_h, opts) => (opts && opts.all ? [{ address: '142.250.190.46', family: 4 }] : { address: '142.250.190.46', family: 4 });

  https.request = (urlOrOpts, maybeOpts, maybeCb) => {
    const isUrlStr = typeof urlOrOpts === 'string';
    const opts = isUrlStr ? maybeOpts : urlOrOpts;
    const cb = isUrlStr ? maybeCb : maybeOpts;
    const targetUrl = isUrlStr
      ? urlOrOpts
      : `https://${opts.hostname || opts.host || 'www.youtube.com'}${opts.path || '/'}`;

    if (targetUrl.includes('/sw.js_data')) {
      return createMockHttpsReq(() => {
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = {};
        process.nextTick(() => { cb(res); res.end('["CgtVisitorMock12345"]'); });
      });
    }

    if (targetUrl.includes('/youtubei/v1/player')) {
      return createMockHttpsReq((rawBody) => {
        const parsed = JSON.parse(rawBody);
        const client = parsed.context?.client || {};
        seenClients.push({ name: client.clientName, sdk: client.androidSdkVersion });
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = { 'content-type': 'application/json' };

        if (client.clientName === 'ANDROID_VR') {
          process.nextTick(() => {
            cb(res);
            res.end(JSON.stringify({
              playabilityStatus: { status: 'LOGIN_REQUIRED', reason: "Sign in to confirm you're not a bot" }
            }));
          });
          return;
        }

        // Exact 2026 YouTube GVS behavior: adaptive 251 passes 0-256KB probe then 403s on tail/open range, while formats itag=18 streams 100%!
        process.nextTick(() => {
          cb(res);
          res.end(JSON.stringify({
            playabilityStatus: { status: 'OK' },
            streamingData: {
              formats: [{
                itag: 18,
                mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"',
                bitrate: 192000,
                contentLength: String(fullSong.length),
                url: `https://rr7---sn-mock.googlevideo.com/videoplayback?itag=18&clen=${fullSong.length}&c=${client.clientName}`
              }],
              adaptiveFormats: [{
                itag: 251,
                mimeType: 'audio/webm; codecs="opus"',
                bitrate: 160000,
                contentLength: String(fullSong.length),
                url: `https://rr7---sn-mock.googlevideo.com/videoplayback?itag=251&clen=${fullSong.length}&c=${client.clientName}`
              }]
            }
          }));
        });
      });
    }

    if (targetUrl.includes('googlevideo.com/videoplayback')) {
      const parsed = new URL(targetUrl);
      const itag = parsed.searchParams.get('itag');
      const rangeHdr = String((opts.headers && (opts.headers.Range || opts.headers.range)) || 'bytes=0-');
      const rm = /bytes=(\d+)-(\d*)/i.exec(rangeHdr);
      const start = rm ? Number(rm[1]) : 0;
      const end = (rm && rm[2] !== '') ? Math.min(Number(rm[2]), fullSong.length - 1) : (fullSong.length - 1);

      let abortedByCaller = false;
      const res = new PassThrough();

      return createMockHttpsReq(() => {
        // GVS booby-trap on unauthenticated adaptive itag=251: allows 0-262143 probe, 403s on open-ended or >=262144!
        if (itag === '251' && (start >= HEAD_BYTES || !(rm && rm[2] !== ''))) {
          res.statusCode = 403;
          res.headers = {};
          process.nextTick(() => { cb(res); res.end('Forbidden'); });
          return;
        }

        const slice = fullSong.subarray(start, end + 1);
        res.statusCode = 206;
        res.headers = {
          'content-type': itag === '18' ? 'video/mp4' : 'audio/webm',
          'content-range': `bytes ${start}-${end}/${fullSong.length}`,
          'content-length': String(slice.length)
        };
        process.nextTick(() => {
          cb(res);
          // Stream body asynchronously 25ms AFTER headers so any premature raceAbort.abort() destroys the winner!
          setTimeout(() => {
            if (!abortedByCaller) {
              res.end(slice);
            }
          }, 25);
        });
      }, () => {
        abortedByCaller = true;
        res.destroy(new Error('socket destroyed'));
      });
    }

    throw new Error('Unexpected HTTPS URL: ' + targetUrl);
  };

  const proxyServer = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    audioProxyController.handleAudioProxy(req, res, u.searchParams.get('url'));
  });
  await new Promise((r) => proxyServer.listen(0, '127.0.0.1', r));
  const proxyPort = proxyServer.address().port;

  try {
    const resolvedUrl = await streamController.fetchDirectYoutubeStreamServer('BI9HQCzpDgQ', 'medium');
    assert.ok(resolvedUrl, 'expected resolved stream URL');
    assert.equal(seenClients[0]?.name, 'ANDROID', 'primary unauthenticated client should be sdkless ANDROID');
    assert.equal(seenClients[0]?.sdk, undefined, 'ANDROID sdkless must omit androidSdkVersion');
    assert.match(resolvedUrl, /itag=18/, 'unauthenticated resolution must pick full-length itag=18 instead of GVS-capped itag=251');

    // Wait 40ms for async 25ms head body to finish; winner must NOT have been self-aborted!
    await new Promise((r) => setTimeout(r, 40));
    const headEntry = getStreamHeadEntry(resolvedUrl);
    assert.ok(headEntry, 'winning StreamHeadCache entry must NOT be self-aborted by raceAbort');
    assert.equal(headEntry.bytesReceived, HEAD_BYTES);

    // Stream full song through /api/audio-proxy with browser-like open Range: bytes=0-
    const downloaded = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${proxyPort}/api/audio-proxy?url=${encodeURIComponent(resolvedUrl)}`, {
        headers: { Range: 'bytes=0-' }
      }, (res) => {
        const bufs = [];
        res.on('data', (c) => bufs.push(c));
        res.on('end', () => resolve({ status: res.statusCode, buf: Buffer.concat(bufs) }));
      }).on('error', reject);
    });

    assert.equal(downloaded.status, 206);
    assert.equal(downloaded.buf.length, fullSong.length, 'must stream 100% of song past 256KB without truncation');
    assert.equal(crypto.createHash('sha256').update(downloaded.buf).digest('hex'), expectedSha);
  } finally {
    await new Promise((r) => proxyServer.close(r));
    keepAliveAgent.destroy();
    https.request = origHttpsRequest;
    dns.promises.lookup = origLookup;
    clearStreamHeadCache();
    clearDnsSafeCache();
  }
});

test('playback-reliability: SoundCloud fallback rejects Go+ policy=SNIP 30-second preview tracks', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.includes('api-v2.soundcloud.com/search/tracks')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          collection: [{
            id: 999111222,
            title: 'Earrings',
            duration: 152000,
            policy: 'SNIP',
            monetization_model: 'SUB_HIGH_TIER',
            snipped: false,
            media: {
              transcodings: [{
                url: 'https://api-v2.soundcloud.com/media/soundcloud:tracks:999111222/stream/hls',
                snipped: false,
                format: { protocol: 'hls', mime_type: 'audio/mpeg' }
              }]
            }
          }]
        })
      };
    }
    if (s.includes('/stream/hls')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ url: 'https://cf-hls-media.sndcdn.com/playlist/short_30s.m3u8' })
      };
    }
    throw new Error('Unexpected fetch in SC test: ' + s);
  };

  try {
    const scUrl = await streamController.fetchDirectSoundCloudStreamServer('', 'Malcolm Todd - Earrings');
    assert.equal(scUrl, null, 'must never return a 30-second policy=SNIP SoundCloud Go+ preview');
  } finally {
    globalThis.fetch = origFetch;
  }
});
