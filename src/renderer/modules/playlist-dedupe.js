'use strict';

function normalizeArtistName(artist) {
  let s = String(artist || '').trim();
  if (s.endsWith(' - Topic')) s = s.slice(0, -8).trim();
  return s
    .toLowerCase()
    .replace(/\b(vevo|official)\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function normalizeTrackTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\s*[([][^)\]]*(official|audio|video|lyric|lyrics|visualizer|hd|hq|4k|remaster(?:ed)?|explicit|clean)[^)\]]*[)\]]/gi, ' ')
    .replace(/\s*[-–—]\s*(official\s+(audio|video|music\s+video|lyric\s+video)|audio|lyrics?)\s*$/i, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function getNormalizedMetaKey(track) {
  const title = normalizeTrackTitle(track && track.title);
  if (!title) return '';
  const artist = normalizeArtistName(track && track.artist);
  return `${artist}::${title}`;
}

function scoreTrackQuality(track, index) {
  let score = 0;
  if (track.isLocal || track.filePath || (typeof track.id === 'string' && track.id.startsWith('local_'))) {
    score += 40;
  }
  if (track.cover && typeof track.cover === 'string' && track.cover.trim().length > 4) {
    score += 20;
  }
  const dur = Number(track.duration || track.durationSec || 0);
  if (Number.isFinite(dur) && dur > 0) {
    score += 10;
  }
  if (track.album && String(track.album).trim()) {
    score += 5;
  }
  // Slight preference for earlier entries when quality is tied
  score -= index * 0.0001;
  return score;
}

/**
 * Finds exact-ID and fuzzy (title + artist) duplicates in a track list.
 * Returns { groups, duplicateIndices, uniqueTracks, removedCount }.
 */
function findDuplicateTracks(tracks) {
  if (!Array.isArray(tracks) || tracks.length <= 1) {
    return {
      groups: [],
      duplicateIndices: [],
      uniqueTracks: Array.isArray(tracks) ? tracks.slice() : [],
      removedCount: 0
    };
  }

  // Union-Find so exact-ID matches and fuzzy metadata matches coalesce cleanly
  const parent = tracks.map((_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byId = new Map();
  const byMeta = new Map();

  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    if (!t || typeof t !== 'object') continue;
    const id = t.id ? String(t.id).trim() : '';
    if (id) {
      if (byId.has(id)) {
        union(byId.get(id), i);
      } else {
        byId.set(id, i);
      }
    }
    const metaKey = getNormalizedMetaKey(t);
    if (metaKey) {
      if (byMeta.has(metaKey)) {
        union(byMeta.get(metaKey), i);
      } else {
        byMeta.set(metaKey, i);
      }
    }
  }

  const buckets = new Map();
  for (let i = 0; i < tracks.length; i++) {
    const root = find(i);
    if (!buckets.has(root)) buckets.set(root, []);
    buckets.get(root).push(i);
  }

  const groups = [];
  const duplicateSet = new Set();

  for (const indices of buckets.values()) {
    if (indices.length <= 1) continue;
    let bestIdx = indices[0];
    let bestScore = scoreTrackQuality(tracks[bestIdx], bestIdx);
    for (let k = 1; k < indices.length; k++) {
      const idx = indices[k];
      const sc = scoreTrackQuality(tracks[idx], idx);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = idx;
      }
    }

    const removed = [];
    for (const idx of indices) {
      if (idx !== bestIdx) {
        duplicateSet.add(idx);
        removed.push({ index: idx, track: tracks[idx] });
      }
    }

    const keptId = tracks[bestIdx] && tracks[bestIdx].id ? String(tracks[bestIdx].id).trim() : '';
    const matchType = removed.every(r => keptId && r.track && String(r.track.id || '').trim() === keptId)
      ? 'exact'
      : 'fuzzy';

    groups.push({
      matchType,
      keptIndex: bestIdx,
      keptTrack: tracks[bestIdx],
      duplicates: removed
    });
  }

  const duplicateIndices = Array.from(duplicateSet).sort((a, b) => a - b);
  const uniqueTracks = tracks.filter((_, i) => !duplicateSet.has(i));

  return {
    groups,
    duplicateIndices,
    uniqueTracks,
    removedCount: duplicateIndices.length
  };
}

module.exports = {
  normalizeArtistName,
  normalizeTrackTitle,
  getNormalizedMetaKey,
  findDuplicateTracks
};
