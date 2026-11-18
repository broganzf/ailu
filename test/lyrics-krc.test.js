const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const { decodeKrc, parseKrc } = require('../src/server/controllers/lyrics.controller');

const KRC_ENCRYPT_KEY = Buffer.from([64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105]);

function createMockKrc(text) {
  const compressed = zlib.deflateSync(Buffer.from(text, 'utf8'));
  const encrypted = Buffer.alloc(compressed.length);
  for (let i = 0; i < compressed.length; i++) {
    encrypted[i] = compressed[i] ^ KRC_ENCRYPT_KEY[i % KRC_ENCRYPT_KEY.length];
  }
  const header = Buffer.from('krc1', 'utf8');
  return Buffer.concat([header, encrypted]).toString('base64');
}

test('lyrics-krc: decodeKrc accurately decrypts and decompresses valid KRC payloads', () => {
  const plainText = '[1000,2000]<0,500,0>Hello <500,1500,0>World\n';
  const base64Krc = createMockKrc(plainText);

  const decoded = decodeKrc(base64Krc);
  assert.equal(decoded, plainText);
});

test('lyrics-krc: decodeKrc returns empty string for malformed or missing headers', () => {
  assert.equal(decodeKrc(''), '');
  assert.equal(decodeKrc(null), '');
  assert.equal(decodeKrc('invalid-base64!!'), '');
  assert.equal(decodeKrc(Buffer.from('notkrc1data').toString('base64')), '');
});

test('lyrics-krc: parseKrc extracts millisecond-accurate word and line structures', () => {
  const krcText = `
[ti:Sample]
[ar:Artist]
[27672,2784]<0,200,0>I've <200,144,0>been <344,176,0>tryna <520,632,0>call
[30456,2720]<0,184,0>I've <184,177,0>been <361,191,0>on <552,176,0>my <728,273,0>own
  `.trim();

  const lines = parseKrc(krcText);
  assert.equal(lines.length, 2);

  const l1 = lines[0];
  assert.equal(l1.start, 27.672);
  assert.equal(l1.end, 30.456);
  assert.equal(l1.text, "I've been tryna call");
  assert.equal(l1.words.length, 4);

  assert.deepEqual(l1.words[0], { text: "I've", start: 27.672, end: 27.872 });
  assert.deepEqual(l1.words[1], { text: "been", start: 27.872, end: 28.016 });
  assert.deepEqual(l1.words[2], { text: "tryna", start: 28.016, end: 28.192 });
  assert.deepEqual(l1.words[3], { text: "call", start: 28.192, end: 28.824 });
});

test('lyrics-krc: parseKrc ignores metadata and credit headers', () => {
  const krcText = `
[0,1500]<0,500,0>Lyrics <500,1000,0>by: Famous Writer
[1500,1500]<0,500,0>Composed <500,1000,0>by: Music Maker
[3000,2000]<0,1000,0>Real <1000,1000,0>Singing
  `.trim();

  const lines = parseKrc(krcText);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, "Real Singing");
  assert.equal(lines[0].start, 3.0);
  assert.equal(lines[0].end, 5.0);
});
