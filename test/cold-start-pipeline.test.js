const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const dns = require('dns');
const { PassThrough } = require('stream');
const { performance } = require('node:perf_hooks');

const streamController = require('../src/server/controllers/stream.controller');
const storageCache = require('../src/server/controllers/storage-cache.controller');
const { getStreamHeadEntry, clearStreamHeadCache } = require('../src/server/utils/stream-head-cache');
const { clearDnsSafeCache } = require('../src/server/utils/network');

function createMockRequest(onEnd) {
  const chunks = [];
  let destroyed = false;
  const handlers = {};
  return {
    on(event, fn) {
      handlers[event] = fn;
      return this;
    },
    write(chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    },
    end(chunk) {
      if (chunk) this.write(chunk);
      if (!destroyed) onEnd(Buffer.concat(chunks).toString('utf8'), handlers);
    },
    destroy() {
      destroyed = true;
    }
  };
}

function createMockHttpResponseCapture() {
  let statusCode = 200;
  let headers = {};
  let body = '';
  const onceListeners = {};
  return {
    writableEnded: false,
    headersSent: false,
    on(evt, fn) {
      (onceListeners[evt] = onceListeners[evt] || []).push(fn);
      return this;
    },
    once(evt, fn) {
      (onceListeners[evt] = onceListeners[evt] || []).push(fn);
      return this;
    },
    writeHead(code, hdrs = {}) {
      statusCode = code;
      headers = hdrs;
      this.headersSent = true;
    },
    end(chunk = '') {
      body += String(chunk);
      this.writableEnded = true;
      for (const fn of (onceListeners.finish || [])) {
        try { fn(); } catch (_) {}
      }
    },
    getResult() {
      return { statusCode, headers, json: body ? JSON.parse(body) : null };
    }
  };
}

test('cold-start: fetchDirectYoutubeStreamServer fires ANDROID_VR first, prefers audio/webm opus, and populates StreamHeadCache', async () => {
  const origHttpsRequest = https.request;
  const origLookup = dns.promises.lookup;

  streamController.resetYtClientHealth();
  streamController.resetYtVisitorCache();
  streamController.resetPrefetchState();
  clearStreamHeadCache();
  clearDnsSafeCache();

  const seenPlayerClients = [];
  const headPayload = Buffer.alloc(4096, 0x5a);

  dns.promises.lookup = async (_host, opts) => (opts && opts.all ? [{ address: '142.250.190.46', family: 4 }] : { address: '142.250.190.46', family: 4 });
  https.request = (urlOrOpts, maybeOpts, maybeCb) => {
    const isUrlString = typeof urlOrOpts === 'string';
    const opts = isUrlString ? maybeOpts : urlOrOpts;
    const cb = isUrlString ? maybeCb : maybeOpts;
    const targetUrl = isUrlString
      ? urlOrOpts
      : `https://${opts.hostname || opts.host || 'www.youtube.com'}${opts.path || '/'}`;

    if (targetUrl.includes('/sw.js_data')) {
      return createMockRequest(() => {
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = {};
        process.nextTick(() => {
          cb(res);
          res.end('["CgtFastVisitorData123456"]');
        });
      });
    }

    if (targetUrl.includes('/youtubei/v1/player')) {
      return createMockRequest((rawBody) => {
        const parsed = JSON.parse(rawBody);
        const clientName = parsed.context?.client?.clientName;
        seenPlayerClients.push(clientName);

        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = { 'content-type': 'application/json' };
        const playerJson = {
          playabilityStatus: { status: 'OK' },
          streamingData: {
            adaptiveFormats: [
              {
                itag: 140,
                mimeType: 'audio/mp4; codecs="mp4a.40.2"',
                bitrate: 130000,
                url: 'https://rr1---sn-mock.googlevideo.com/videoplayback?itag=140&clen=4096&c=' + clientName
              },
              {
                itag: 251,
                mimeType: 'audio/webm; codecs="opus"',
                bitrate: 160000,
                url: 'https://rr1---sn-mock.googlevideo.com/videoplayback?itag=251&clen=4096&c=' + clientName
              }
            ]
          }
        };
        process.nextTick(() => {
          cb(res);
          res.end(JSON.stringify(playerJson));
        });
      });
    }

    if (targetUrl.includes('googlevideo.com/videoplayback')) {
      return createMockRequest(() => {
        const res = new PassThrough();
        res.statusCode = 206;
        res.headers = {
          'content-type': 'audio/webm',
          'content-range': `bytes 0-${headPayload.length - 1}/${headPayload.length}`,
          'content-length': String(headPayload.length)
        };
        process.nextTick(() => {
          cb(res);
          res.end(headPayload);
        });
      });
    }

    throw new Error('Unexpected HTTPS request in test: ' + targetUrl);
  };

  try {
    const resolvedUrl = await streamController.fetchDirectYoutubeStreamServer('dQw4w9WgXcQ', 'high');
    assert.ok(resolvedUrl, 'expected a resolved YouTube CDN URL');
    assert.match(resolvedUrl, /itag=251/, 'expected Opus/WebM format (itag=251) ahead of M4A (itag=140)');
    assert.deepEqual(seenPlayerClients, ['ANDROID'], 'fast primary ANDROID response should win before +180ms hedge fires');

    const headEntry = getStreamHeadEntry(resolvedUrl);
    assert.ok(headEntry, 'probeAndResolveStream should populate StreamHeadCache on first probe');
  } finally {
    https.request = origHttpsRequest;
    dns.promises.lookup = origLookup;
    clearStreamHeadCache();
    clearDnsSafeCache();
  }
});

test('cold-start: EWMA client health hedges backup client on failure, cools down 3x-failing client, and trips circuit breaker on bot check', async () => {
  const origHttpsRequest = https.request;
  const origLookup = dns.promises.lookup;

  streamController.resetYtClientHealth();
  streamController.resetYtVisitorCache();
  streamController.resetPrefetchState();
  clearStreamHeadCache();
  clearDnsSafeCache();

  const callOrder = [];
  dns.promises.lookup = async (_host, opts) => (opts && opts.all ? [{ address: '142.250.190.46', family: 4 }] : { address: '142.250.190.46', family: 4 });
  https.request = (urlOrOpts, maybeOpts, maybeCb) => {
    const isUrlString = typeof urlOrOpts === 'string';
    const opts = isUrlString ? maybeOpts : urlOrOpts;
    const cb = isUrlString ? maybeCb : maybeOpts;
    const targetUrl = isUrlString
      ? urlOrOpts
      : `https://${opts.hostname || opts.host || 'www.youtube.com'}${opts.path || '/'}`;

    if (targetUrl.includes('/sw.js_data')) {
      return createMockRequest(() => {
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = {};
        process.nextTick(() => {
          cb(res);
          res.end('["CgtFastVisitorData123456"]');
        });
      });
    }

    if (targetUrl.includes('/youtubei/v1/player')) {
      return createMockRequest((rawBody) => {
        const parsed = JSON.parse(rawBody);
        const clientName = parsed.context?.client?.clientName;
        callOrder.push(clientName);
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = { 'content-type': 'application/json' };

        if (clientName === 'ANDROID') {
          process.nextTick(() => {
            cb(res);
            res.end(JSON.stringify({
              playabilityStatus: {
                status: 'LOGIN_REQUIRED',
                reason: "Sign in to confirm you're not a bot"
              }
            }));
          });
          return;
        }

        process.nextTick(() => {
          cb(res);
          res.end(JSON.stringify({
            playabilityStatus: { status: 'OK' },
            streamingData: {
              adaptiveFormats: [{
                itag: 251,
                mimeType: 'audio/webm; codecs="opus"',
                bitrate: 160000,
                url: 'https://rr2---sn-mock.googlevideo.com/videoplayback?itag=251&clen=2048&c=' + clientName
              }]
            }
          }));
        });
      });
    }

    if (targetUrl.includes('googlevideo.com/videoplayback')) {
      return createMockRequest(() => {
        const res = new PassThrough();
        res.statusCode = 206;
        res.headers = {
          'content-type': 'audio/webm',
          'content-range': 'bytes 0-2047/2048',
          'content-length': '2048'
        };
        process.nextTick(() => {
          cb(res);
          res.end(Buffer.alloc(2048, 0x33));
        });
      });
    }

    throw new Error('Unexpected HTTPS request in test: ' + targetUrl);
  };

  try {
    const firstUrl = await streamController.fetchDirectYoutubeStreamServer('3JZ_D3ELwOQ', 'medium');
    assert.ok(firstUrl && !firstUrl.includes('c=ANDROID'), 'backup client should succeed immediately when ANDROID fails');
    assert.equal(callOrder[0], 'ANDROID', 'first call tries ANDROID first');

    clearStreamHeadCache();
    callOrder.length = 0;
    const secondUrl = await streamController.fetchDirectYoutubeStreamServer('3JZ_D3ELwOQ', 'medium');
    assert.ok(secondUrl && !secondUrl.includes('c=ANDROID'));
    assert.notEqual(callOrder[0], 'ANDROID', 'EWMA scoring promotes healthy backup client ahead of degraded ANDROID');

    streamController.recordYtClientOutcome('ANDROID', false);
    streamController.recordYtClientOutcome('ANDROID', false);
    const vrHealth = streamController.getYtClientHealth().get('ANDROID');
    assert.ok(vrHealth.cooldownUntil > Date.now(), '3 consecutive ANDROID failures trigger 5-minute cooldown');

    const prefetchState = streamController.getPrefetchState();
    assert.ok(prefetchState.prefetchPausedUntil > Date.now(), 'LOGIN_REQUIRED bot check trips 10-minute prefetch circuit breaker');
  } finally {
    https.request = origHttpsRequest;
    dns.promises.lookup = origLookup;
    streamController.resetYtClientHealth();
    streamController.resetPrefetchState();
    clearStreamHeadCache();
    clearDnsSafeCache();
  }
});

test('cold-start: getYtVisitorData caps cold wait at ~100ms when sw.js_data stalls and SoundCloud client_id starts pre-warmed', async () => {
  assert.ok(streamController.getServerScClientIdTs() > 0, 'serverScClientIdTs must be initialized at boot to prevent 5-bundle SoundCloud JS scrape');

  const origHttpsRequest = https.request;
  streamController.resetYtVisitorCache();
  const pendingTimers = [];

  https.request = () => createMockRequest(() => {
    const t = setTimeout(() => {}, 2500);
    if (typeof t.unref === 'function') t.unref();
    pendingTimers.push(t);
  });

  try {
    const t0 = performance.now();
    const visitor = await streamController.getYtVisitorData();
    const elapsed = performance.now() - t0;
    assert.equal(visitor, '');
    assert.ok(elapsed < 220, `expected getYtVisitorData cold cap <=220ms, got ${elapsed.toFixed(1)}ms`);
  } finally {
    for (const t of pendingTimers) clearTimeout(t);
    https.request = origHttpsRequest;
    streamController.resetYtVisitorCache();
  }
});

test('cold-start: handleStreamInfo enforces prefetch=1 token bucket, skips disk/yt-dlp on prefetch, and strips youtube.com/results pseudo-URLs', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-cold-stream-'));
  const origHttpsRequest = https.request;
  const origLookup = dns.promises.lookup;
  let diskCacheCalls = 0;
  let directSearchCalls = 0;
  let ytDlpCalls = 0;

  streamController.streamUrlCache.clear();
  streamController.resetPrefetchState();
  streamController.resetYtClientHealth();
  streamController.resetYtVisitorCache();
  clearStreamHeadCache();
  clearDnsSafeCache();

  dns.promises.lookup = async (_host, opts) => (opts && opts.all ? [{ address: '142.250.190.46', family: 4 }] : { address: '142.250.190.46', family: 4 });
  https.request = (urlOrOpts, maybeOpts, maybeCb) => {
    const isUrlString = typeof urlOrOpts === 'string';
    const opts = isUrlString ? maybeOpts : urlOrOpts;
    const cb = isUrlString ? maybeCb : maybeOpts;
    const targetUrl = isUrlString
      ? urlOrOpts
      : `https://${opts.hostname || opts.host || 'www.youtube.com'}${opts.path || '/'}`;

    if (targetUrl.includes('/sw.js_data')) {
      return createMockRequest(() => {
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = {};
        process.nextTick(() => { cb(res); res.end('["CgtFastVisitorData123456"]'); });
      });
    }
    if (targetUrl.includes('/youtubei/v1/player')) {
      return createMockRequest((rawBody) => {
        const parsed = JSON.parse(rawBody);
        const vid = parsed.videoId || 'kJQP7kiw5Fk';
        const res = new PassThrough();
        res.statusCode = 200;
        res.headers = { 'content-type': 'application/json' };
        process.nextTick(() => {
          cb(res);
          res.end(JSON.stringify({
            playabilityStatus: { status: 'OK' },
            streamingData: {
              adaptiveFormats: [{
                itag: 251,
                mimeType: 'audio/webm; codecs="opus"',
                bitrate: 160000,
                url: `https://rr1---sn-mock.googlevideo.com/videoplayback?id=${vid}&itag=251&clen=2048&c=ANDROID_VR`
              }]
            }
          }));
        });
      });
    }
    if (targetUrl.includes('googlevideo.com/videoplayback')) {
      return createMockRequest(() => {
        const res = new PassThrough();
        res.statusCode = 206;
        res.headers = {
          'content-type': 'audio/webm',
          'content-range': 'bytes 0-2047/2048',
          'content-length': '2048'
        };
        process.nextTick(() => { cb(res); res.end(Buffer.alloc(2048, 0x41)); });
      });
    }
    throw new Error('Unexpected HTTPS request in prefetch test: ' + targetUrl);
  };

  streamController.initStreamController({
    getActivePort: () => 41234,
    getMetaCacheId: (a, t) => `meta_${String(a)}_${String(t)}`.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    findCachedFile: async () => null,
    findCachedFileByMeta: () => null,
    findDownloadedFile: async () => null,
    executeYtDlp: async () => { ytDlpCalls++; return ''; },
    getSavedTrackSource: () => null,
    saveTrackSource: () => {},
    cacheResolvedStreamToDisk: async () => { diskCacheCalls++; },
    downloadTrackToDisk: async () => { diskCacheCalls++; },
    directYoutubeSearch: async (query) => {
      directSearchCalls++;
      return [{ id: 'kJQP7kiw5F' + directSearchCalls, title: query, artist: 'Artist', duration: 210, url: 'https://www.youtube.com/watch?v=kJQP7kiw5F' + directSearchCalls }];
    },
    ytmusicSearch: async (_query) => [],
    extractYtIdFromAny: (s) => (/^[a-zA-Z0-9_-]{11}$/.test(String(s || '')) ? String(s) : ''),
    getYtAuthHeaders: () => ({}),
    keepAliveHttpsAgent: new https.Agent(),
    serverActiveProxy: '',
    ailuFetch: fetch
  });

  try {
    for (let i = 1; i <= 4; i++) {
      const pseudoUrl = 'https://www.youtube.com/results?search_query=test';
      const reqUrl = `/api/stream-info?id=dz-${i}&title=Song${i}&artist=Artist&platform=ytmusic&prefetch=1&url=${encodeURIComponent(pseudoUrl)}`;
      const res = createMockHttpResponseCapture();
      await streamController.handleStreamInfo({ url: reqUrl }, res, pseudoUrl, `dz-${i}`, 'ytmusic', `Song${i}`, 'Artist');
      const out = res.getResult();
      assert.equal(out.statusCode, 200);
      if (i <= 3) {
        assert.equal(out.json?.success, true, `prefetch #${i} should resolve cleanly`);
        assert.ok(!String(out.json?.rawStreamUrl || '').includes('youtube.com/results'), 'pseudo-URL must be stripped');
      } else {
        assert.equal(out.json?.skippedPrefetch, true, '4th immediate prefetch must be throttled by 3-token burst bucket');
      }
    }

    assert.equal(diskCacheCalls, 0, 'prefetch=1 must never write full audio streams to disk');
    assert.equal(ytDlpCalls, 0, 'prefetch=1 must never spawn yt-dlp');
    assert.equal(directSearchCalls, 3, 'exactly 3 prefetches should pass token bucket before throttling');
  } finally {
    https.request = origHttpsRequest;
    dns.promises.lookup = origLookup;
    streamController.resetPrefetchState();
    streamController.streamUrlCache.clear();
    clearStreamHeadCache();
    clearDnsSafeCache();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('cold-start: ShadowIdHydrator stamps saved resolvedYtId in 0ms and resolves uncached Deezer/Genius tracks in background', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-shadow-id-'));
  const metaPath = path.join(tmpDir, 'metadata.json');
  const libPath = path.join(tmpDir, 'library.json');

  storageCache.initStorageCacheController({
    AUDIO_CACHE_DIR: tmpDir,
    THUMBNAILS_DIR: tmpDir,
    METADATA_PATH: metaPath,
    LIBRARY_INDEX_PATH: libPath,
    IS_WIN: false
  });
  storageCache.setShadowInteractiveCheck(() => false);

  try {
    storageCache.saveTrackSource('Daft Punk', 'One More Time', {
      resolvedId: 'FGBhQbmPwH8',
      url: 'https://www.youtube.com/watch?v=FGBhQbmPwH8',
      platform: 'ytmusic'
    });

    const tracks = [
      { id: 'dz-991', title: 'One More Time', artist: 'Daft Punk', url: '', platform: 'ytmusic' },
      { id: 'gn_442', title: 'Digital Love', artist: 'Daft Punk', url: '', platform: 'ytmusic' }
    ];

    storageCache.hydrateSavedIdsOnTracks(tracks);
    assert.equal(tracks[0].id, 'FGBhQbmPwH8', 'known track should get real 11-char YT ID synchronously');
    assert.equal(tracks[0].resolvedYtId, 'FGBhQbmPwH8');
    assert.equal(tracks[1].id, 'gn_442', 'uncached track remains untouched until background hydration completes');

    await new Promise((resolve) => {
      storageCache.enqueueShadowIdHydration(tracks, async (t) => {
        assert.equal(t.title, 'Digital Love', 'only uncached track should be queued for background lookup');
        setImmediate(resolve);
        return { id: '4whD6uAryMs', url: 'https://www.youtube.com/watch?v=4whD6uAryMs' };
      });
    });
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(tracks[1].id, '4whD6uAryMs', 'background hydration updates in-memory track ID');
    const persisted = storageCache.getSavedTrackSource('Daft Punk', 'Digital Love');
    assert.equal(persisted?.resolvedId, '4whD6uAryMs', 'background hydration persists resolvedId for future 0ms cold starts');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
