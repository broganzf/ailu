function defaultTrackKey(track) {
  if (!track || typeof track !== 'object') return '';
  if (track.id) return `id:${track.platform || ''}:${track.id}`;
  if (track.url) return `url:${track.url}`;
  if (track.path) return `path:${track.path}`;
  if (track.title || track.artist) {
    return `meta:${String(track.title || '').toLowerCase().trim()}|${String(track.artist || '').toLowerCase().trim()}`;
  }
  return '';
}

function dedupeTracks(tracks, same) {
  if (!Array.isArray(tracks)) return [];
  if (typeof same !== 'function') {
    const seen = new Set();
    const kept = [];
    for (const track of tracks) {
      const key = defaultTrackKey(track);
      if (key) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      kept.push(track);
    }
    return kept;
  }
  const kept = [];
  for (const track of tracks) {
    if (!kept.some((other) => same(other, track))) kept.push(track);
  }
  return kept;
}

if (typeof window !== 'undefined') {
  window.AiluLibraryTools = { dedupeTracks };
}
if (typeof module !== 'undefined') module.exports = { dedupeTracks };
