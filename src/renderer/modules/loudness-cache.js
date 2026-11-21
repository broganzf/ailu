'use strict';

const DEFAULT_STORAGE_KEY = 'ailu_loudness_cache_v1';
const DEFAULT_MAX_ENTRIES = 500;
const DEFAULT_TARGET_DB = -17;
const MIN_GAIN_DB = -9;
const MAX_GAIN_DB = 9;

function getTrackLoudnessKey(track) {
  if (!track || typeof track !== 'object') return '';
  if (track.id && String(track.id).trim()) {
    return `id:${String(track.id).trim()}`;
  }
  if (track.path && String(track.path).trim()) {
    return `path:${String(track.path).trim()}`;
  }
  if (track.filePath && String(track.filePath).trim()) {
    return `path:${String(track.filePath).trim()}`;
  }
  const title = String(track.title || '').trim().toLowerCase();
  const artist = String(track.artist || '').trim().toLowerCase();
  if (title) return `meta:${artist}::${title}`;
  return '';
}

function computeTargetGainDb(avgDb, targetDb = DEFAULT_TARGET_DB) {
  if (!Number.isFinite(avgDb) || avgDb <= -80) return 0;
  const raw = targetDb - avgDb;
  return Math.max(MIN_GAIN_DB, Math.min(MAX_GAIN_DB, raw));
}

function createLoudnessCache(options = {}) {
  const storageKey = options.storageKey || DEFAULT_STORAGE_KEY;
  const maxEntries = Number.isFinite(options.maxEntries) && options.maxEntries > 0
    ? Math.floor(options.maxEntries)
    : DEFAULT_MAX_ENTRIES;
  const storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const flushDelayMs = Number.isFinite(options.flushDelayMs) ? options.flushDelayMs : 1200;

  // Map preserves insertion order for O(1) LRU eviction
  const entries = new Map();
  let flushTimer = null;

  function load() {
    entries.clear();
    if (!storage || typeof storage.getItem !== 'function') return;
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      for (const item of parsed) {
        if (!item || typeof item.key !== 'string' || !Number.isFinite(item.avgDb)) continue;
        entries.set(item.key, {
          avgDb: item.avgDb,
          samples: Math.max(1, Math.floor(Number(item.samples) || 1)),
          updatedAt: Number(item.updatedAt) || Date.now()
        });
      }
      trim();
    } catch (_) {}
  }

  function trim() {
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value;
      entries.delete(oldestKey);
    }
  }

  function flushNow() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!storage || typeof storage.setItem !== 'function') return;
    try {
      const serialized = [];
      for (const [key, val] of entries.entries()) {
        serialized.push({
          key,
          avgDb: Math.round(val.avgDb * 100) / 100,
          samples: val.samples,
          updatedAt: val.updatedAt
        });
      }
      storage.setItem(storageKey, JSON.stringify(serialized));
    } catch (_) {}
  }

  function scheduleFlush() {
    if (flushDelayMs <= 0) {
      flushNow();
      return;
    }
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushNow();
    }, flushDelayMs);
  }

  function getEntry(trackOrKey) {
    const key = typeof trackOrKey === 'string' ? trackOrKey : getTrackLoudnessKey(trackOrKey);
    if (!key || !entries.has(key)) return null;
    const val = entries.get(key);
    // Refresh LRU recency
    entries.delete(key);
    entries.set(key, val);
    return { ...val, key };
  }

  function getCachedGainDb(trackOrKey, targetDb = DEFAULT_TARGET_DB) {
    const entry = getEntry(trackOrKey);
    if (!entry) return null;
    return computeTargetGainDb(entry.avgDb, targetDb);
  }

  function recordSample(trackOrKey, rmsDb) {
    if (!Number.isFinite(rmsDb) || rmsDb <= -50 || rmsDb > 6) return null;
    const key = typeof trackOrKey === 'string' ? trackOrKey : getTrackLoudnessKey(trackOrKey);
    if (!key) return null;

    const existing = entries.get(key);
    let nextAvg;
    let nextSamples;
    if (!existing) {
      nextAvg = rmsDb;
      nextSamples = 1;
    } else {
      // Adaptive EMA: converge faster on early samples, stabilize as samples accumulate
      const alpha = existing.samples < 8 ? 0.2 : 0.08;
      nextAvg = existing.avgDb + (rmsDb - existing.avgDb) * alpha;
      nextSamples = Math.min(500, existing.samples + 1);
      entries.delete(key);
    }

    const updated = {
      avgDb: nextAvg,
      samples: nextSamples,
      updatedAt: Date.now()
    };
    entries.set(key, updated);
    trim();
    scheduleFlush();
    return { ...updated, key, gainDb: computeTargetGainDb(nextAvg) };
  }

  function clear() {
    entries.clear();
    flushNow();
  }

  function size() {
    return entries.size;
  }

  load();

  return {
    getEntry,
    getCachedGainDb,
    recordSample,
    flushNow,
    clear,
    size
  };
}

module.exports = {
  DEFAULT_STORAGE_KEY,
  DEFAULT_MAX_ENTRIES,
  DEFAULT_TARGET_DB,
  MIN_GAIN_DB,
  MAX_GAIN_DB,
  getTrackLoudnessKey,
  computeTargetGainDb,
  createLoudnessCache
};
