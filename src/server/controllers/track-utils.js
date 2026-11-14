"use strict";

const { normalizeArtistName } = require('../utils/sanitizers');
let cleanTitleForMatching = (s) => (s || '').toLowerCase().trim();

function initTrackUtils(deps) {
  if (deps.cleanTitleForMatching) cleanTitleForMatching = deps.cleanTitleForMatching;
}

function parseDurationSeconds(str) {
  if (!str) return 0;
  const parts = str.split(':').map(Number);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function isSpamOrUnofficial(title, duration, channelName = '') {
  if (duration && (duration < 90 || duration > 420)) return true;

  const t = (title || '').toLowerCase();
  const c = (channelName || '').toLowerCase();
  const combined = `${t} ${c}`;

  const nonMusicWordPatterns = [
    /\blecture\b/i,
    /\btalk\b/i,
    /\bconversation\b/i,
    /\bin conversation\b/i,
    /\bacademy\b/i,
    /\bmasterclass\b/i,
    /\bdocumentary\b/i,
    /\bbehind the scenes\b/i,
    /\bmaking of\b/i,
    /\bexplained\b/i,
    /\bhistory of\b/i,
    /\bhow to\b/i,
    /\bnews\b/i,
    /\blive stream\b/i,
    /\blivestream\b/i,
    /\bfull concert\b/i,
    /\bfull set\b/i,
    /\blive at\b/i,
    /\bofficial video essay\b/i
  ];
  if (nonMusicWordPatterns.some(pat => pat.test(combined))) return true;

  const nonMusicPatterns = [
    /\bepisode\s*\d+/i,
    /\bseason\s*\d+/i,
    /\bs\d+e\d+\b/i,
    /\bep\s*\.?\s*\d+\b/i,
    /\bseries\b/i,
    /\btrailer\b/i,
    /\bteaser\b/i,
    /\bfull movie\b/i,
    /\bshort film\b/i,
    /\bpodcast\b/i,
    /\bgameplay\b/i,
    /\bwalkthrough\b/i,
    /\bplaythrough\b/i,
    /\breview\b/i,
    /\breaction\b/i,
    /\binterview\b/i,
    /\baudiobook\b/i,
    /\bvlog\b/i,
    /\bunboxing\b/i,
    /\btutorial\b/i,
    /\bparody\b/i
  ];
  if (nonMusicPatterns.some(pat => pat.test(combined))) return true;

  const badKeywords = [
    '1 hour', '2 hours', '10 hours', 'hour loop', 'hours loop',
    'full album', 'discography', 'ost compilation', 'soundtrack compilation',
    'playlist mix', 'dj set', 'type beat', 'slowed + reverb', 'slowed down',
    'sped up', 'bass boosted', 'nightcore', 'reaction to', 'reacting to'
  ];
  if (badKeywords.some(bad => combined.includes(bad))) return true;

  return false;
}

function safeJsonParse(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch (error) {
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

function isDuplicateOrVariantTrack(a, b) {
  if (!a || !b) return false;
  const artA = getNormalizedPrimaryArtist(a.artist);
  const artB = getNormalizedPrimaryArtist(b.artist);
  if (!artA || !artB || artA !== artB) return false;

  const rA = getCoreTitleRoot(a.title);
  const rB = getCoreTitleRoot(b.title);
  if (!rA || !rB) return false;
  if (rA === rB) return true;

  const minLen = Math.min(rA.length, rB.length);
  if (minLen >= 6 && (rA.includes(rB) || rB.includes(rA))) return true;

  const tokensA = rA.split(' ').filter(Boolean);
  const tokensB = rB.split(' ').filter(Boolean);
  if (!tokensA.length || !tokensB.length) return false;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let common = 0;
  for (const tok of setA) {
    if (setB.has(tok)) common++;
  }
  const maxTokens = Math.max(setA.size, setB.size);
  if (maxTokens > 0 && (common / maxTokens) >= 0.65) return true;
  const dice = (2 * common) / (setA.size + setB.size);
  if (dice >= 0.65) return true;

  return false;
}


module.exports = {
  initTrackUtils,
  parseDurationSeconds,
  isSpamOrUnofficial,
  safeJsonParse,
  getTitleOnlyKey,
  getTrackNormalizedKey,
  getCoreTitleRoot,
  getNormalizedPrimaryArtist,
  isDuplicateOrVariantTrack
};
