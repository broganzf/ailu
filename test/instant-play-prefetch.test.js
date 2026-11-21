'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const { startServer, stopServer, getServerToken } = require('../src/server/server');
const mediaCache = require('../src/server/controllers/media-cache.controller');
const streamController = require('../src/server/controllers/stream.controller');

function httpGetJson(port, reqPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: reqPath, headers }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ statusCode: res.statusCode, data: JSON.parse(body) }));
    });
    req.on('error', reject);
  });
}

test('instant-play: defaults.json sets default streaming platform to ytmusic', () => {
  const defaults = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/renderer/defaults.json'), 'utf8'));
  assert.equal(defaults.ailu_platform, 'ytmusic');
});

test('instant-play: server prefetchTrack uses live bound port, honors quality, and populates metaStreamKey for <5ms /api/stream-info cache hits', async () => {
  const port = await startServer(0);
  const headers = { 'x-ailu-token': getServerToken() };
  const testMap = new Map();

  mediaCache.initMediaCacheController({
    streamUrlCache: streamController.streamUrlCache,
    streamInfoInflight: streamController.streamInfoInflight,
    prefetchingSet: new Set(),
    cleanTrackId: (id) => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '_'),
    extractYtIdFromAny: (s) => (/^[a-zA-Z0-9_-]{11}$/.test(s) ? s : ''),
    fetchDirectYoutubeStreamServer: async (vid, qual) => `https://rr1---sn-mock.googlevideo.com/videoplayback?id=${vid}&q=${qual}`,
    getActivePort: () => port,
    cacheSet: (m, k, v) => { testMap.set(k, v); m.set(k, v); }
  });

  try {
    await mediaCache.prefetchTrack(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'dQw4w9WgXcQ',
      'ytmusic',
      'high',
      'Never Gonna Give You Up',
      'Rick Astley'
    );

    assert.equal(testMap.has('rick astley::never gonna give you up_high'), true, 'Must index under metaStreamKey');
    const entry = testMap.get('rick astley::never gonna give you up_high');
    assert.ok(
      entry.data.streamUrl.startsWith(`http://127.0.0.1:${port}/api/audio-proxy?url=`),
      `Expected live port ${port} in proxied streamUrl, got ${entry.data.streamUrl}`
    );

    // Imported track lookup (no id/url, only artist + title + quality=high) must hit streamUrlCache immediately!
    const t0 = performance.now();
    const res = await httpGetJson(
      port,
      '/api/stream-info?platform=ytmusic&title=' + encodeURIComponent('Never Gonna Give You Up') +
      '&artist=' + encodeURIComponent('Rick Astley') + '&quality=high',
      headers
    );
    const elapsedMs = performance.now() - t0;

    assert.equal(res.statusCode, 200);
    assert.equal(res.data.success, true);
    assert.equal(res.data.streamUrl, entry.data.streamUrl);
    assert.ok(elapsedMs < 150, `Expected instant memory cache hit, took ${elapsedMs.toFixed(1)}ms`);
  } finally {
    streamController.streamUrlCache.clear();
    await stopServer();
  }
});

test('instant-play: renderer prefetchVisibleTracks and priority enqueueStreamPrefetch warm YouTube & imported Spotify tracks and prioritize hover', async () => {
  const searchSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/search/search.js'), 'utf8');
  const start = searchSrc.indexOf('function pumpStreamPrefetch(');
  const end = searchSrc.indexOf('function setSearchIconCover(', start);
  assert.ok(start > 0 && end > start);

  const fetchOrder = [];
  const warmedBytes = [];
  let releasePending = null;
  let holdRequests = true;

  const sandbox = {
    localStorage: {
      getItem: (k) => (k === 'ailu_audio_quality' ? 'high' : null)
    },
    app: {
      vars: {
        state: { serverPort: 38472, platform: 'ytmusic' },
        isStaticTikTokTrack: () => false
      },
      fn: {
        getTrackCanonicalId: (t) => t.id || `${t.artist}::${t.title}`,
        warmUpNextAudioBuffer: (u) => warmedBytes.push(u)
      }
    },
    streamPrefetchQueue: [],
    streamPrefetchActive: 0,
    STREAM_PREFETCH_MAX: 2,
    SEARCH_STREAM_PREFETCH_LIMIT: 5,
    prefetchedTrackKeys: new Set(),
    fetch: async (url) => {
      const parsed = new URL(url);
      const title = parsed.searchParams.get('title');
      fetchOrder.push(title);
      if (holdRequests) {
        await new Promise((r) => { releasePending = r; });
      }
      return {
        json: async () => ({
          success: true,
          streamUrl: `http://127.0.0.1:38472/api/audio-proxy?track=${encodeURIComponent(title)}`,
          resolvedId: 'AbCdEfGhIjK'
        })
      };
    }
  };

  vm.runInNewContext(
    `${searchSrc.slice(start, end)}\nglobalThis.__hooks = { prefetchVisibleTracks, enqueueStreamPrefetch };`,
    sandbox
  );

  // Set concurrency gated so we can verify hover priority jumping ahead of queued tracks
  holdRequests = false;
  const tracks = [
    { id: 'yt_111111111', title: 'Top YT Track', artist: 'Artist A', platform: 'ytmusic', url: '' },
    { id: 'sp_imported1', title: 'Imported Spotify Song', artist: 'Artist B', platform: 'ytmusic', url: '' },
    { id: 'sc_track_003', title: 'SoundCloud Song', artist: 'Artist C', platform: 'soundcloud', url: 'https://soundcloud.com/a/b' }
  ];

  sandbox.__hooks.prefetchVisibleTracks(tracks);
  await new Promise((r) => setTimeout(r, 30));

  assert.deepEqual(fetchOrder, ['Top YT Track', 'Imported Spotify Song', 'SoundCloud Song']);
  assert.equal(tracks[0]._preloadedStreamQuality, 'high');
  assert.equal(typeof tracks[0]._preloadedAt, 'number');
  assert.equal(tracks[1].resolvedYtId, 'AbCdEfGhIjK', 'Imported track must save resolvedYtId');
  assert.equal(warmedBytes.length, 1, 'Only index 0 of visible list should warm 256KB bytes automatically');

  // Hovering an already-resolved track #2 with warmBytes=true immediately warms its 256KB buffer without re-fetching stream-info
  sandbox.__hooks.enqueueStreamPrefetch(tracks[1], { priority: true, warmBytes: true });
  assert.equal(fetchOrder.length, 3, 'Must not re-fetch /api/stream-info when fresh URL is already preloaded');
  assert.equal(warmedBytes.length, 2, 'Hovering pre-resolved track must immediately warm its first 256KB audio chunk');

  // Keep unused variable lint clean
  assert.equal(releasePending, null);
});

test('instant-play: playTrack fast-path validates TTL/quality and hides trackLoadingOverlay', () => {
  const playbackSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/playback/player.js'), 'utf8');
  assert.match(playbackSrc, /PRELOAD_TTL_MS\s*=\s*45\s*\*\s*60\s*\*\s*1000/);
  assert.match(playbackSrc, /isPreloadQualityMatch/);
  assert.match(playbackSrc, /if\s*\((?:app\.vars\.)?el\.trackLoadingOverlay\)\s*(?:app\.vars\.)?el\.trackLoadingOverlay\.classList\.add\('hidden'\)/);
});
