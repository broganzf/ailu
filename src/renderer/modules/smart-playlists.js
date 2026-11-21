'use strict';

const SMART_PLAYLIST_TEMPLATES = [
  {
    id: 'recent_likes',
    name: 'Recently Liked (30d)',
    description: 'Tracks you liked in the last 30 days',
    smartRules: {
      match: 'all',
      sources: ['favorites'],
      rules: [{ field: 'addedDaysAgo', op: 'lte', value: 30 }],
      sortBy: 'added_desc',
      limit: 100
    }
  },
  {
    id: 'local_offline',
    name: 'Local & Offline',
    description: 'All local audio files in your library',
    smartRules: {
      match: 'all',
      sources: ['local', 'favorites', 'playlists'],
      rules: [{ field: 'source', op: 'equals', value: 'local' }],
      sortBy: 'added_desc',
      limit: 200
    }
  },
  {
    id: 'short_tracks',
    name: 'Short Bangers (< 3 min)',
    description: 'Quick tracks under 3 minutes',
    smartRules: {
      match: 'all',
      sources: ['favorites', 'playlists', 'local'],
      rules: [
        { field: 'duration', op: 'gt', value: 20 },
        { field: 'duration', op: 'lt', value: 180 }
      ],
      sortBy: 'added_desc',
      limit: 100
    }
  },
  {
    id: 'long_sessions',
    name: 'Deep Cuts (> 5 min)',
    description: 'Extended tracks and mixes over 5 minutes',
    smartRules: {
      match: 'all',
      sources: ['favorites', 'playlists', 'local'],
      rules: [{ field: 'duration', op: 'gte', value: 300 }],
      sortBy: 'duration_desc',
      limit: 100
    }
  },
  {
    id: 'recent_history',
    name: 'Recently Played',
    description: 'Latest tracks from your listening history',
    smartRules: {
      match: 'all',
      sources: ['history'],
      rules: [],
      sortBy: 'added_desc',
      limit: 50
    }
  }
];

function parseTrackDurationSec(track) {
  if (!track || typeof track !== 'object') return 0;
  const raw = track.duration ?? track.durationSec ?? track.lengthSeconds;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 10000 ? Math.round(raw / 1000) : Math.max(0, raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10);
    const parts = trimmed.split(':').map(Number);
    if (parts.every(Number.isFinite)) {
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  return 0;
}

function getTrackSourceType(track) {
  if (!track || typeof track !== 'object') return 'unknown';
  if (track.isLocal || track.source === 'local' || track.platform === 'local' || track.filePath || (typeof track.id === 'string' && track.id.startsWith('local_'))) {
    return 'local';
  }
  const p = String(track.platform || track.source || '').toLowerCase().trim();
  if (p) return p;
  const u = String(track.url || '').toLowerCase();
  if (u.includes('soundcloud.com')) return 'soundcloud';
  if (u.includes('music.youtube.com')) return 'ytmusic';
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube';
  if (u.includes('tiktok.com')) return 'tiktok';
  return 'ytmusic';
}

function getTrackIdentityKey(track) {
  if (!track || typeof track !== 'object') return '';
  if (track.id) return `id:${String(track.id).trim()}`;
  const title = String(track.title || '').trim().toLowerCase();
  const artist = String(track.artist || '').trim().toLowerCase();
  return `meta:${artist}::${title}`;
}

function matchesRule(track, rule, nowMs) {
  if (!rule || !rule.field) return true;
  const op = String(rule.op || 'contains').toLowerCase();
  const rawVal = rule.value;

  if (rule.field === 'title' || rule.field === 'artist' || rule.field === 'album') {
    const haystack = String(track[rule.field] || '').toLowerCase().trim();
    const needle = String(rawVal || '').toLowerCase().trim();
    if (!needle) return true;
    if (op === 'equals') return haystack === needle;
    if (op === 'not_contains') return !haystack.includes(needle);
    return haystack.includes(needle);
  }

  if (rule.field === 'source') {
    const src = getTrackSourceType(track);
    const needle = String(rawVal || '').toLowerCase().trim();
    if (!needle || needle === 'any') return true;
    if (op === 'not_equals') return src !== needle;
    return src === needle;
  }

  if (rule.field === 'duration') {
    const sec = parseTrackDurationSec(track);
    const num = Number(rawVal);
    if (!Number.isFinite(num)) return true;
    if (op === 'gt') return sec > num;
    if (op === 'gte') return sec >= num;
    if (op === 'lt') return sec > 0 && sec < num;
    if (op === 'lte') return sec > 0 && sec <= num;
    return sec === num;
  }

  if (rule.field === 'addedDaysAgo') {
    const numDays = Number(rawVal);
    if (!Number.isFinite(numDays)) return true;
    const ts = Number(track.addedAt || track.playedAt || track.timestamp || 0);
    if (!ts) return false;
    const ageDays = Math.max(0, (nowMs - ts) / (24 * 60 * 60 * 1000));
    if (op === 'gt') return ageDays > numDays;
    if (op === 'gte') return ageDays >= numDays;
    if (op === 'lt') return ageDays < numDays;
    if (op === 'lte') return ageDays <= numDays;
    return Math.floor(ageDays) === Math.floor(numDays);
  }

  return true;
}

function normalizeSmartRules(rawRules) {
  const r = rawRules && typeof rawRules === 'object' ? rawRules : {};
  const validSources = ['favorites', 'playlists', 'local', 'history'];
  const sources = Array.isArray(r.sources)
    ? r.sources.filter(s => validSources.includes(s))
    : ['favorites', 'playlists', 'local'];
  const rules = Array.isArray(r.rules)
    ? r.rules.filter(item => item && typeof item.field === 'string')
    : [];
  const limitNum = Number(r.limit);
  return {
    match: r.match === 'any' ? 'any' : 'all',
    sources: sources.length > 0 ? sources : ['favorites'],
    rules,
    sortBy: typeof r.sortBy === 'string' ? r.sortBy : 'added_desc',
    limit: Number.isFinite(limitNum) && limitNum > 0 ? Math.min(500, Math.floor(limitNum)) : 100
  };
}

function collectSourceTracks(sources, library) {
  const lib = library && typeof library === 'object' ? library : {};
  const seen = new Set();
  const out = [];

  const pushTrack = (t) => {
    if (!t || typeof t !== 'object') return;
    const key = getTrackIdentityKey(t);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(t);
  };

  for (const src of sources) {
    if (src === 'favorites' && Array.isArray(lib.favorites)) {
      lib.favorites.forEach(pushTrack);
    } else if (src === 'local') {
      if (Array.isArray(lib.localTracks)) lib.localTracks.forEach(pushTrack);
      if (Array.isArray(lib.localFiles)) lib.localFiles.forEach(pushTrack);
    } else if (src === 'history' && Array.isArray(lib.history)) {
      lib.history.forEach(pushTrack);
    } else if (src === 'playlists' && Array.isArray(lib.playlists)) {
      for (const pl of lib.playlists) {
        if (!pl || pl.isSmart || !Array.isArray(pl.tracks)) continue;
        pl.tracks.forEach(pushTrack);
      }
    }
  }

  return out;
}

function evaluateSmartPlaylist(rawRules, library, nowMs = Date.now()) {
  const cfg = normalizeSmartRules(rawRules);
  const candidates = collectSourceTracks(cfg.sources, library);

  const matched = candidates.filter((track) => {
    if (cfg.rules.length === 0) return true;
    if (cfg.match === 'any') {
      return cfg.rules.some(rule => matchesRule(track, rule, nowMs));
    }
    return cfg.rules.every(rule => matchesRule(track, rule, nowMs));
  });

  const sorted = matched.slice();
  if (cfg.sortBy === 'added_desc') {
    sorted.sort((a, b) => (Number(b.addedAt || b.playedAt || 0) - Number(a.addedAt || a.playedAt || 0)));
  } else if (cfg.sortBy === 'title_asc') {
    sorted.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  } else if (cfg.sortBy === 'artist_asc') {
    sorted.sort((a, b) => String(a.artist || '').localeCompare(String(b.artist || '')));
  } else if (cfg.sortBy === 'duration_desc') {
    sorted.sort((a, b) => parseTrackDurationSec(b) - parseTrackDurationSec(a));
  } else if (cfg.sortBy === 'duration_asc') {
    sorted.sort((a, b) => parseTrackDurationSec(a) - parseTrackDurationSec(b));
  }

  return sorted.slice(0, cfg.limit);
}

module.exports = {
  SMART_PLAYLIST_TEMPLATES,
  parseTrackDurationSec,
  getTrackSourceType,
  normalizeSmartRules,
  evaluateSmartPlaylist
};
