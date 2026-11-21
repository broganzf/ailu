'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeArtistName,
  normalizeTrackTitle,
  findDuplicateTracks
} = require('../src/renderer/modules/playlist-dedupe');

test('normalizes YouTube Topic artists and Official Audio/Video title suffixes', () => {
  assert.equal(normalizeArtistName('Daft Punk - Topic'), 'daft punk');
  assert.equal(normalizeTrackTitle('Get Lucky (Official Audio)'), 'get lucky');
  assert.equal(normalizeTrackTitle('Get Lucky [Official Music Video]'), 'get lucky');
  assert.equal(normalizeTrackTitle('Get Lucky - Official Video'), 'get lucky');
});

test('findDuplicateTracks detects exact ID and fuzzy metadata duplicates and keeps highest quality', () => {
  const tracks = [
    { id: 'yt_1', title: 'Blinding Lights (Official Audio)', artist: 'The Weeknd - Topic', duration: 200 },
    { id: 'yt_2', title: 'Blinding Lights', artist: 'The Weeknd', cover: 'https://img/cover.jpg', duration: 200, album: 'After Hours' },
    { id: 'yt_2', title: 'Blinding Lights', artist: 'The Weeknd', duration: 0 },
    { id: 'unique_1', title: 'Starboy', artist: 'The Weeknd', duration: 230 }
  ];

  const result = findDuplicateTracks(tracks);
  assert.equal(result.removedCount, 2);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].keptIndex, 1);
  assert.equal(result.groups[0].keptTrack.cover, 'https://img/cover.jpg');
  assert.deepEqual(result.uniqueTracks.map(t => t.id), ['yt_2', 'unique_1']);
});

test('findDuplicateTracks returns zero duplicates for clean lists', () => {
  const tracks = [
    { id: '1', title: 'Alpha', artist: 'One' },
    { id: '2', title: 'Beta', artist: 'Two' }
  ];
  const res = findDuplicateTracks(tracks);
  assert.equal(res.removedCount, 0);
  assert.equal(res.groups.length, 0);
  assert.equal(res.uniqueTracks.length, 2);
});
