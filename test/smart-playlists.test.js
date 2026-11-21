'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SMART_PLAYLIST_TEMPLATES,
  evaluateSmartPlaylist
} = require('../src/renderer/modules/smart-playlists');

const NOW = 1_750_000_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MOCK_LIBRARY = {
  favorites: [
    { id: 'f1', title: 'Midnight City', artist: 'M83', album: 'Hurry Up', duration: 243, platform: 'ytmusic', addedAt: NOW - 2 * DAY_MS },
    { id: 'f2', title: 'Short Interlude', artist: 'Daft Punk', album: 'Discovery', duration: 95, platform: 'soundcloud', addedAt: NOW - 45 * DAY_MS }
  ],
  localTracks: [
    { id: 'local_1', title: 'Studio Master', artist: 'M83', duration: 360, isLocal: true, addedAt: NOW - 5 * DAY_MS }
  ],
  playlists: [
    {
      id: 'pl_1',
      name: 'Regular',
      tracks: [
        { id: 'f1', title: 'Midnight City', artist: 'M83', duration: 243, platform: 'ytmusic', addedAt: NOW - 2 * DAY_MS },
        { id: 'p2', title: 'Long Mix', artist: 'Burial', duration: 420, platform: 'youtube', addedAt: NOW - 10 * DAY_MS }
      ]
    },
    {
      id: 'pl_smart',
      isSmart: true,
      tracks: [{ id: 'ignored', title: 'Should Not Loop', artist: 'None', duration: 100 }]
    }
  ],
  history: [
    { id: 'h1', title: 'Played Track', artist: 'Aphex Twin', duration: 150, playedAt: NOW - 1 * DAY_MS }
  ]
};

test('evaluateSmartPlaylist deduplicates across sources, ignores smart playlists, and matches ALL rules', () => {
  const tracks = evaluateSmartPlaylist({
    match: 'all',
    sources: ['favorites', 'playlists', 'local'],
    rules: [
      { field: 'artist', op: 'contains', value: 'm83' },
      { field: 'duration', op: 'gt', value: 200 }
    ],
    sortBy: 'duration_desc',
    limit: 50
  }, MOCK_LIBRARY, NOW);

  assert.equal(tracks.length, 2);
  assert.deepEqual(tracks.map(t => t.id), ['local_1', 'f1']);
});

test('evaluateSmartPlaylist supports ANY match mode, addedDaysAgo, source filter, and limit', () => {
  const tracks = evaluateSmartPlaylist({
    match: 'any',
    sources: ['favorites', 'local', 'history'],
    rules: [
      { field: 'source', op: 'equals', value: 'local' },
      { field: 'addedDaysAgo', op: 'lte', value: 3 }
    ],
    sortBy: 'title_asc',
    limit: 2
  }, MOCK_LIBRARY, NOW);

  assert.equal(tracks.length, 2);
  assert.deepEqual(tracks.map(t => t.id), ['f1', 'h1']);
});

test('built-in SMART_PLAYLIST_TEMPLATES all evaluate cleanly', () => {
  assert.ok(SMART_PLAYLIST_TEMPLATES.length >= 5);
  for (const tpl of SMART_PLAYLIST_TEMPLATES) {
    const res = evaluateSmartPlaylist(tpl.smartRules, MOCK_LIBRARY, NOW);
    assert.ok(Array.isArray(res));
  }
});
