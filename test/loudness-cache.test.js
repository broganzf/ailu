'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getTrackLoudnessKey,
  computeTargetGainDb,
  createLoudnessCache
} = require('../src/renderer/modules/loudness-cache');

function makeMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

test('getTrackLoudnessKey prioritizes id, then path, then artist+title', () => {
  assert.equal(getTrackLoudnessKey({ id: 'abc123', title: 'Song' }), 'id:abc123');
  assert.equal(getTrackLoudnessKey({ path: '/music/a.flac', title: 'Song' }), 'path:/music/a.flac');
  assert.equal(getTrackLoudnessKey({ title: 'Song', artist: 'Artist' }), 'meta:artist::song');
  assert.equal(getTrackLoudnessKey(null), '');
});

test('computeTargetGainDb clamps to [-9, +9] dB', () => {
  assert.equal(computeTargetGainDb(-17), 0);
  assert.equal(computeTargetGainDb(-20), 3);
  assert.equal(computeTargetGainDb(-40), 9);
  assert.equal(computeTargetGainDb(-2), -9);
  assert.equal(computeTargetGainDb(-120), 0);
});

test('createLoudnessCache persists samples, converges EMA, and enforces LRU cap', () => {
  const storage = makeMemoryStorage();
  const cache = createLoudnessCache({ storage, maxEntries: 3, flushDelayMs: 0 });

  const trackA = { id: 't1', title: 'Quiet Track' };
  const s1 = cache.recordSample(trackA, -23);
  assert.equal(s1.avgDb, -23);
  assert.equal(s1.gainDb, 6);

  const s2 = cache.recordSample(trackA, -21);
  assert.ok(s2.avgDb > -23 && s2.avgDb < -21);

  // Reload from storage into a fresh instance
  const reloaded = createLoudnessCache({ storage, maxEntries: 3, flushDelayMs: 0 });
  const gain = reloaded.getCachedGainDb(trackA);
  assert.ok(gain > 4 && gain < 6.5);

  // Verify LRU eviction at maxEntries=3
  reloaded.recordSample({ id: 't2' }, -16);
  reloaded.recordSample({ id: 't3' }, -15);
  // Touch t1 so t2 becomes oldest
  assert.ok(reloaded.getEntry(trackA));
  reloaded.recordSample({ id: 't4' }, -14);

  assert.equal(reloaded.size(), 3);
  assert.equal(reloaded.getEntry({ id: 't2' }), null);
  assert.ok(reloaded.getEntry(trackA));
  assert.ok(reloaded.getEntry({ id: 't3' }));
  assert.ok(reloaded.getEntry({ id: 't4' }));
});
