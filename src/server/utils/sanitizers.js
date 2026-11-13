'use strict';

function cleanTrackId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value);
  } catch (e) {
    return fallback;
  }
}

function getTitleOnlyKey(title) {
  let t = String(title || '').replace(/ё/gi, 'е').toLowerCase();
  t = t.replace(/\s*\([^)]*official[^)]*\)/gi, '')
       .replace(/\s*\[[^\]]*\]/gi, '')
       .replace(/\s*\([^)]*(video|audio|remaster(ed)?|lyrics?|visualizer)[^)]*\)/gi, '');
  t = t.replace(/\s*(feat\.?|ft\.?)\s+[^(\[-]+/gi, '')
       .replace(/\s*\((feat\.?|ft\.?)[^)]*\)/gi, '');
  t = t.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  return t;
}

function getTrackNormalizedKey(artist, title) {
  let a = String(artist || '').replace(/ё/gi, 'е');
  a = a.replace(/-\s*topic\b/gi, '')
       .replace(/\b(vevo|official|records|topic)\b/gi, '');
  const parts = a.split(/[,;&\/]|\s+(?:feat\.?|ft\.?|with|x|×)\s+/i);
  a = (parts.find(p => p.trim().length > 0) || '').trim().toLowerCase();
  a = a.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const t = getTitleOnlyKey(String(title || '').replace(/ё/gi, 'е'));
  return `${a}::${t}`;
}

function getCoreTitleRoot(title) {
  let t = String(title || '').toLowerCase().replace(/ё/gi, 'е');
  t = t.replace(/\s*(feat\.?|ft\.?)\s+[^(\[-]+/gi, ' ');
  t = t.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  t = t.replace(/\b(slowed|reverb|sped\s+up|speed\s+up|nightcore|remix|edit|version|prod|feat|ft|official|audio|video|lyrics)\b/gi, ' ');
  t = t.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

function getNormalizedPrimaryArtist(artist) {
  let a = String(artist || '').replace(/ё/gi, 'е');
  a = a.replace(/-\s*topic\b/gi, '')
       .replace(/\b(vevo|official|records|topic)\b/gi, '');
  const parts = a.split(/[,;&\/]|\s+(?:feat\.?|ft\.?|with|x|×)\s+/i);
  a = (parts.find(p => p.trim().length > 0) || '').trim().toLowerCase();
  return a.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeArtistName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\s*(feat\.?|ft\.?)\s+.*$/gi, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTrack(track) {
  if (!track || typeof track !== 'object') return null;
  const title = (track.title || track.name || '').trim();
  const artist = (track.artist || (Array.isArray(track.artists) ? track.artists.map(a => a.name || a).join(', ') : '') || '').trim();
  if (!title) return null;
  return {
    id: track.id || '',
    title,
    artist,
    platform: track.platform || 'youtube',
    duration: Number(track.duration) || 0,
    thumbnail: track.thumbnail || track.cover || ''
  };
}

function trackFingerprint(track) {
  const clean = normalizeTrack(track);
  if (!clean) return '';
  return getTrackNormalizedKey(clean.artist, clean.title);
}

function decodeUtf8Chunks(chunks) {
  return Buffer.concat(chunks).toString('utf8');
}

function hasBrokenLyricText(text) {
  return typeof text === 'string' && text.includes('\uFFFD');
}

module.exports = {
  cleanTrackId,
  safeJsonParse,
  getTitleOnlyKey,
  getTrackNormalizedKey,
  getCoreTitleRoot,
  getNormalizedPrimaryArtist,
  normalizeArtistName,
  normalizeTrack,
  trackFingerprint,
  decodeUtf8Chunks,
  hasBrokenLyricText
};
