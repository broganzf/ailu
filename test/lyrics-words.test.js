const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const { fetchAggregatedLyricWords } = require('../src/server/controllers/lyrics.controller');

const KRC_ENCRYPT_KEY = Buffer.from([64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105]);

function createMockKrc(text) {
  const compressed = zlib.deflateSync(Buffer.from(text, 'utf8'));
  const encrypted = Buffer.alloc(compressed.length);
  for (let i = 0; i < compressed.length; i++) {
    encrypted[i] = compressed[i] ^ KRC_ENCRYPT_KEY[i % KRC_ENCRYPT_KEY.length];
  }
  return Buffer.concat([Buffer.from('krc1', 'utf8'), encrypted]).toString('base64');
}

const SAMPLE_KRC = [
  '[1000,2000]<0,400,0>I <400,500,0>said <900,600,0>ooh',
  '[3000,2000]<0,500,0>I\'m <500,700,0>blinded <1200,800,0>by',
  '[5000,2000]<0,400,0>the <400,700,0>lights <1100,900,0>now',
  '[7000,2000]<0,500,0>No <500,500,0>I <1000,600,0>can\'t',
  '[9000,2000]<0,600,0>sleep <600,700,0>until <1300,700,0>I',
  '[11000,2000]<0,500,0>feel <500,700,0>your <1200,800,0>touch'
].join('\n');

test('lyrics-words: fetchAggregatedLyricWords returns empty array for blank title/artist', async () => {
  const lines1 = await fetchAggregatedLyricWords('', '');
  assert.deepEqual(lines1, []);

  const lines2 = await fetchAggregatedLyricWords('   ', '   ');
  assert.deepEqual(lines2, []);
});

test('lyrics-words: fetchAggregatedLyricWords retrieves word-synced lyrics for popular tracks', async (t) => {
  const origFetch = globalThis.fetch;
  if (process.env.AILU_LIVE_TESTS !== '1') {
    globalThis.fetch = async (url) => {
      const s = String(url);
      if (s.includes('mobilecdn.kugou.com/api/v3/search/song')) {
        return new Response(JSON.stringify({ data: { info: [{ songname: 'Blinding Lights', singername: 'The Weeknd', duration: 200, hash: 'abc' }] } }), { status: 200 });
      }
      if (s.includes('lyrics.kugou.com/search')) {
        return new Response(JSON.stringify({ candidates: [{ id: '1', accesskey: 'k1', duration: 200000 }] }), { status: 200 });
      }
      if (s.includes('lyrics.kugou.com/download')) {
        return new Response(JSON.stringify({ content: createMockKrc(SAMPLE_KRC) }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };
    t.after(() => { globalThis.fetch = origFetch; });
  }

  const lines = await fetchAggregatedLyricWords('Blinding Lights', 'The Weeknd', 200);
  assert.ok(Array.isArray(lines), 'Expected lines array');
  assert.ok(lines.length > 5, `Expected more than 5 lines, got ${lines.length}`);

  const sampleLine = lines.find(l => l.words && l.words.length >= 3);
  assert.ok(sampleLine, 'Expected at least one line with >= 3 words');
  assert.ok(typeof sampleLine.start === 'number');
  assert.ok(typeof sampleLine.end === 'number');
  assert.ok(sampleLine.words[0].start <= sampleLine.words[0].end);
});
