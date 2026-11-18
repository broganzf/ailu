const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTtml } = require('../src/server/controllers/lyrics.controller');

test('lyrics-ttml: parseTtml parses seconds-based Apple Music TTML spans', () => {
  const ttml = `
<tt xmlns="http://www.w3.org/ns/ttml">
  <body>
    <div>
      <p begin="27.395" end="28.960"><span begin="27.395" end="27.549">I</span> <span begin="27.549" end="27.740">been</span> <span begin="27.740" end="28.077">tryna</span> <span begin="28.077" end="28.960">call</span></p>
      <p begin="30.189" end="32.529"><span begin="30.189" end="30.396">I've</span> <span begin="30.396" end="30.642">been</span></p>
    </div>
  </body>
</tt>
  `.trim();

  const lines = parseTtml(ttml);
  assert.equal(lines.length, 2);

  const l1 = lines[0];
  assert.equal(l1.start, 27.395);
  assert.equal(l1.end, 28.96);
  assert.equal(l1.text, 'I been tryna call');
  assert.equal(l1.words.length, 4);

  assert.deepEqual(l1.words[0], { text: 'I', start: 27.395, end: 27.549 });
  assert.deepEqual(l1.words[1], { text: 'been', start: 27.549, end: 27.74 });
  assert.deepEqual(l1.words[2], { text: 'tryna', start: 27.74, end: 28.077 });
  assert.deepEqual(l1.words[3], { text: 'call', start: 28.077, end: 28.96 });
});

test('lyrics-ttml: parseTtml parses timestamp format mm:ss.xx and ignores empty spans', () => {
  const ttml = `
<tt xmlns="http://www.w3.org/ns/ttml">
  <body>
    <p begin="00:01.500" end="00:04.000">
      <span begin="00:01.500" end="00:02.500">Hello</span>
      <span begin="00:02.500" end="00:04.000">World</span>
    </p>
  </body>
</tt>
  `.trim();

  const lines = parseTtml(ttml);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].start, 1.5);
  assert.equal(lines[0].end, 4.0);
  assert.equal(lines[0].text, 'Hello World');
  assert.deepEqual(lines[0].words[0], { text: 'Hello', start: 1.5, end: 2.5 });
  assert.deepEqual(lines[0].words[1], { text: 'World', start: 2.5, end: 4.0 });
});
