'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.AILU_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-data-'));

const { copyDataEntries, removeDataEntries, DEFAULT_DATA_DIR, CONFIG_DIR } = require('../src/shared/platform');

function write(file, content = 'x') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

test('default platform directories use Ailu paths', () => {
  assert.match(DEFAULT_DATA_DIR.toLowerCase(), /ailu/);
  assert.match(CONFIG_DIR.toLowerCase(), /ailu/);
  assert.doesNotMatch(DEFAULT_DATA_DIR.toLowerCase(), /devsize/);
  assert.doesNotMatch(CONFIG_DIR.toLowerCase(), /devsize/);
});

test('moving the data dir only touches Ailu entries', async () => {
  const from = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-from-'));
  const to = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-to-'));

  // Ailu data
  write(path.join(from, 'tracks', 'abc.opus'), 'audio');
  write(path.join(from, 'library.json'), '{}');
  // Electron profile (shares the folder on macOS) and unrelated user files
  write(path.join(from, 'Local Storage', 'leveldb', '000003.log'), 'ls');
  write(path.join(from, 'storage.json'), '{"playlists":[]}');
  write(path.join(from, 'My Album', 'song.flac'), 'keep');

  await copyDataEntries(from, to);
  assert.strictEqual(fs.readFileSync(path.join(to, 'tracks', 'abc.opus'), 'utf8'), 'audio');
  assert.ok(fs.existsSync(path.join(to, 'library.json')));
  assert.ok(!fs.existsSync(path.join(to, 'Local Storage')), 'Electron profile must not be copied');
  assert.ok(!fs.existsSync(path.join(to, 'My Album')), 'unrelated files must not be copied');

  await removeDataEntries(from);
  assert.ok(!fs.existsSync(path.join(from, 'tracks')));
  assert.ok(!fs.existsSync(path.join(from, 'library.json')));
  assert.ok(fs.existsSync(path.join(from, 'Local Storage', 'leveldb', '000003.log')), 'Electron profile must survive');
  assert.ok(fs.existsSync(path.join(from, 'storage.json')), 'storage.json must survive');
  assert.ok(fs.existsSync(path.join(from, 'My Album', 'song.flac')), 'user files must survive');
});
