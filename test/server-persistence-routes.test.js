'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { startServer, stopServer, getServerToken } = require('../src/server/server');
const storageCache = require('../src/server/controllers/storage-cache.controller');
const { LIBRARY_DIR } = require('../src/shared/platform');
const logger = require('../src/shared/logger');

function httpRequest(port, method, reqPath, headers = {}, body = '') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: reqPath, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({ statusCode: res.statusCode, headers: res.headers, body: buf.toString('utf8'), buffer: buf });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('persistence: initStorageCacheController loads existing metadata.json and library.json in-place without wiping them', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-persist-test-'));
  const metaFile = path.join(tmpDir, 'metadata.json');
  const libFile = path.join(tmpDir, 'library.json');

  try {
    fs.writeFileSync(metaFile, JSON.stringify({
      existing_track: { title: 'Persisted Song', artist: 'Persisted Artist', lastPlayed: 1000 }
    }), 'utf8');
    fs.writeFileSync(libFile, JSON.stringify({
      lib_track_1: { id: 'lib_track_1', title: 'Local Song', file: 'song.mp3' }
    }), 'utf8');

    const sharedMetaRef = storageCache.trackMetadataIndex;
    const sharedLibRef = storageCache.libraryIndex;
    const origMetaSnapshot = { ...sharedMetaRef };
    const origLibSnapshot = { ...sharedLibRef };

    try {
      storageCache.initStorageCacheController({
        DATA_DIR: tmpDir,
        CACHE_DIR: path.join(tmpDir, 'cache'),
        METADATA_PATH: metaFile,
        LIBRARY_INDEX_PATH: libFile
      });

      assert.equal(sharedMetaRef.existing_track?.title, 'Persisted Song', 'Existing metadata must be loaded into shared reference');
      assert.equal(sharedLibRef.lib_track_1?.title, 'Local Song', 'Existing library index must be loaded into shared reference');

      storageCache.saveTrackMetadata('new_track', { title: 'Second Song', artist: 'Artist 2' });
      const diskMeta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
      assert.equal(diskMeta.existing_track?.title, 'Persisted Song', 'Saving new track must NOT wipe previously persisted tracks');
      assert.equal(diskMeta.new_track?.title, 'Second Song');

      sharedLibRef.lib_track_2 = { id: 'lib_track_2', title: 'Second Local', file: 'song2.mp3' };
      storageCache.saveLibraryIndex();
      const diskLib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
      assert.equal(diskLib.lib_track_1?.title, 'Local Song');
      assert.equal(diskLib.lib_track_2?.title, 'Second Local');
    } finally {
      for (const k of Object.keys(sharedMetaRef)) delete sharedMetaRef[k];
      Object.assign(sharedMetaRef, origMetaSnapshot);
      for (const k of Object.keys(sharedLibRef)) delete sharedLibRef[k];
      Object.assign(sharedLibRef, origLibSnapshot);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('persistence: cacheSet respects caller max size parameter instead of hard-clamping at 35', () => {
  const m = new Map();
  for (let i = 0; i < 60; i++) {
    storageCache.cacheSet(m, `k${i}`, i, 50);
  }
  assert.equal(m.size, 50, 'Expected cacheSet to bound map at caller max=50 rather than 35');
});

test('routes: previously broken POST and library stream endpoints return 200 and server-port file is managed', async () => {
  const prevAiluDataDir = process.env.AILU_DATA_DIR;
  const isolatedDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-port-test-'));
  process.env.AILU_DATA_DIR = isolatedDataDir;
  const port = await startServer(0);
  const tokenHeaders = { 'x-ailu-token': getServerToken(), 'content-type': 'application/json' };
  const serverPortFile = path.join(isolatedDataDir, 'server-port');

  try {
    assert.equal(fs.existsSync(serverPortFile), true, 'startServer must write DATA_DIR/server-port for CLI');
    assert.equal(fs.readFileSync(serverPortFile, 'utf8').trim(), String(port));

    // 1. GET /api/default-settings (isOwnerEnv must be false)
    const defRes = await httpRequest(port, 'GET', '/api/default-settings', tokenHeaders);
    assert.equal(defRes.statusCode, 200);
    const defBody = JSON.parse(defRes.body);
    assert.equal(defBody.success, true);
    assert.equal(defBody.isOwnerEnv, false);

    // 2. POST /api/state (previously returned 404 Not found)
    const stateRes = await httpRequest(port, 'POST', '/api/state', tokenHeaders, JSON.stringify({
      title: 'Test Track',
      artist: 'Test Artist',
      isPlaying: true
    }));
    assert.equal(stateRes.statusCode, 200);
    assert.equal(JSON.parse(stateRes.body).success, true);
    assert.equal(storageCache.currentAppState.title, 'Test Track');

    // 3. POST /api/translate with empty text (previously returned 404 Not found)
    const trRes = await httpRequest(port, 'POST', '/api/translate', tokenHeaders, JSON.stringify({ text: '', targetLang: 'es' }));
    assert.equal(trRes.statusCode, 200);
    assert.equal(JSON.parse(trRes.body).success, true);

    // 4. Unknown /api/lastfm/unknown returns 404 immediately instead of hanging
    const lfmUnknown = await httpRequest(port, 'GET', '/api/lastfm/unknown-endpoint', tokenHeaders);
    assert.equal(lfmUnknown.statusCode, 404);

    // 5. GET /api/library-file streams full audio bytes without premature 404 truncation
    const sampleBytes = Buffer.from('ID3-mock-audio-stream-payload-0123456789');
    const sampleFilename = `test_lib_${process.pid}.mp3`;
    const samplePath = path.join(LIBRARY_DIR, sampleFilename);
    fs.mkdirSync(LIBRARY_DIR, { recursive: true });
    fs.writeFileSync(samplePath, sampleBytes);
    storageCache.libraryIndex.test_lib_stream = { id: 'test_lib_stream', file: sampleFilename };

    try {
      const streamRes = await httpRequest(port, 'GET', '/api/library-file?id=test_lib_stream');
      assert.equal(streamRes.statusCode, 200);
      assert.deepEqual(streamRes.buffer, sampleBytes, 'Streamed library file bytes must match exactly without "Not found" appended');
    } finally {
      delete storageCache.libraryIndex.test_lib_stream;
      try { fs.unlinkSync(samplePath); } catch (_) {}
    }
  } finally {
    await stopServer();
    if (prevAiluDataDir === undefined) delete process.env.AILU_DATA_DIR;
    else process.env.AILU_DATA_DIR = prevAiluDataDir;
  }
  assert.equal(fs.existsSync(serverPortFile), false, 'stopServer must clean up DATA_DIR/server-port');
  fs.rmSync(isolatedDataDir, { recursive: true, force: true });
});

test('logger: exports error/warn/info methods and redacts proxy credentials and tokens', () => {
  assert.equal(typeof logger.error, 'function');
  assert.equal(typeof logger.warn, 'function');
  assert.equal(typeof logger.info, 'function');
  assert.equal(typeof logger.redact, 'function');

  const redacted = logger.redact('Proxy socks5://myuser:supersecret@10.0.0.1:1080 and --ailu-token=abcdef123456');
  assert.equal(redacted.includes('supersecret'), false);
  assert.equal(redacted.includes('abcdef123456'), false);
  assert.match(redacted, /socks5:\/\/\[REDACTED\]@10\.0\.0\.1:1080/);
});
