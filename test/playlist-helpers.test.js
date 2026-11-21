'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  formatRelativeTime,
  getPlaylistImportInfo
} = require('../src/renderer/modules/playlist-helpers');

test('formatRelativeTime formats relative intervals across en/ru/uk', () => {
  const now = 1_750_000_000_000;
  assert.equal(formatRelativeTime(now - 20_000, 'en', now), 'just now');
  assert.equal(formatRelativeTime(now - 5 * 60_000, 'en', now), '5 min ago');
  assert.equal(formatRelativeTime(now - 3 * 3600_000, 'ru', now), '3 ч. назад');
  assert.equal(formatRelativeTime(now - 2 * 86400_000, 'uk', now), '2 дн. тому');
});

test('getPlaylistImportInfo identifies platforms from explicit fields, URLs, and fallback names', () => {
  const now = 1_750_000_000_000;
  assert.deepEqual(
    getPlaylistImportInfo({ syncUrl: 'https://open.spotify.com/playlist/123', importedAt: 1000 }, now),
    { platform: 'spotify', importedAt: 1000 }
  );
  assert.deepEqual(
    getPlaylistImportInfo({ importedPlatform: 'AppleMusic', createdAt: 2000 }, now),
    { platform: 'apple', importedAt: 2000 }
  );
  assert.equal(getPlaylistImportInfo({ name: 'My Custom Mix' }, now), null);
});
