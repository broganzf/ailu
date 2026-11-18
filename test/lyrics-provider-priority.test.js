const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const { fetchAggregatedLyricWords, handleLyrics } = require('../src/server/controllers/lyrics.controller');

const KRC_ENCRYPT_KEY = Buffer.from([64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105]);

function createMockKrc(text) {
  const compressed = zlib.deflateSync(Buffer.from(text, 'utf8'));
  const encrypted = Buffer.alloc(compressed.length);
  for (let i = 0; i < compressed.length; i++) {
    encrypted[i] = compressed[i] ^ KRC_ENCRYPT_KEY[i % KRC_ENCRYPT_KEY.length];
  }
  return Buffer.concat([Buffer.from('krc1', 'utf8'), encrypted]).toString('base64');
}

function installMockFetch(t) {
  if (process.env.AILU_LIVE_TESTS === '1') return;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.includes('Random%20Nonexistent')) {
      return new Response(JSON.stringify({ data: { info: [] }, candidates: [] }), { status: 200 });
    }
    if (s.includes('lrclib.net/api/get') || s.includes('lrclib.net/api/search')) {
      const payload = { syncedLyrics: '[00:01.00] I said ooh\n[00:03.00] I\'m blinded by the lights', plainLyrics: 'I said ooh' };
      return new Response(JSON.stringify(s.includes('/search') ? [payload] : payload), { status: 200 });
    }
    if (s.includes('mobilecdn.kugou.com/api/v3/search/song')) {
      return new Response(JSON.stringify({ data: { info: [{ songname: 'Blinding Lights', singername: 'The Weeknd', duration: 200, hash: 'abc' }] } }), { status: 200 });
    }
    if (s.includes('lyrics.kugou.com/search')) {
      return new Response(JSON.stringify({ candidates: [{ id: '1', accesskey: 'k1', duration: 200000 }] }), { status: 200 });
    }
    if (s.includes('lyrics.kugou.com/download')) {
      if (s.includes('fmt=lrc')) {
        return new Response(JSON.stringify({ content: Buffer.from('[00:01.00]I said ooh').toString('base64') }), { status: 200 });
      }
      return new Response(JSON.stringify({ content: createMockKrc('[1000,2000]<0,400,0>I <400,500,0>said <900,600,0>ooh') }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  t.after(() => { globalThis.fetch = origFetch; });
}

function createMockRes() {
  let statusCode = 200;
  const headers = {};
  let body = '';
  return {
    writeHead(code, h) {
      statusCode = code;
      if (h) Object.assign(headers, h);
    },
    end(data) {
      body = data;
    },
    getBody() {
      return JSON.parse(body);
    },
    getStatusCode() {
      return statusCode;
    }
  };
}

test('lyrics-provider-priority: fetchAggregatedLyricWords respects custom providers param', async (t) => {
  installMockFetch(t);
  const emptyRes = await fetchAggregatedLyricWords('', '', 0, '', 'kugou');
  assert.deepEqual(emptyRes, []);

  const kugouRes = await fetchAggregatedLyricWords('Blinding Lights', 'The Weeknd', 200, '', 'kugou');
  assert.ok(Array.isArray(kugouRes));
  if (kugouRes.length > 0) {
    assert.equal(kugouRes.provider, 'kugou');
  }
});

test('lyrics-provider-priority: handleLyrics supports providersParam and returns provider metadata', async (t) => {
  installMockFetch(t);
  const mockRes = createMockRes();
  await handleLyrics({}, mockRes, 'Blinding Lights', 'The Weeknd', true, 'auto', 200, 'lrclib');

  assert.equal(mockRes.getStatusCode(), 200);
  const data = mockRes.getBody();
  assert.equal(data.success, true);
  if (data.lyrics) {
    assert.equal(data.provider, 'lrclib');
    assert.ok(data.syncType === 'line' || data.syncType === 'word' || data.syncType === 'text');
  }
});

test('lyrics-provider-priority: handleLyrics isolates single provider', async (t) => {
  installMockFetch(t);
  const mockRes = createMockRes();
  await handleLyrics({}, mockRes, 'Random Nonexistent Song Title XyZ123999', 'Fake Unknown Artist', true, 'auto', 180, 'kugou');

  assert.equal(mockRes.getStatusCode(), 200);
  const data = mockRes.getBody();
  assert.equal(data.success, true);
  assert.equal(data.lyrics, '');
  assert.equal(data.provider, 'none');
});

test('lyrics-provider-priority: handleLyrics executes custom multi-provider waterfall', async (t) => {
  installMockFetch(t);
  const mockRes = createMockRes();
  await handleLyrics({}, mockRes, 'Blinding Lights', 'The Weeknd', true, 'auto', 200, 'lrclib,genius');

  assert.equal(mockRes.getStatusCode(), 200);
  const data = mockRes.getBody();
  assert.equal(data.success, true);
  if (data.lyrics) {
    assert.ok(data.provider === 'lrclib' || data.provider === 'genius');
  }
});
