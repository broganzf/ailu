'use strict';

const {
  normalizeTrack,
  trackFingerprint
} = require('./sanitizers');
const {
  foldSearchTokens,
  scoreSearchQueryMatch
} = require('../../shared/search-text');

function cleanSearchResults(tracks, query) {
  const queryTokens = foldSearchTokens(query, 2);
  const seenIds = new Set();
  const seenTracks = new Set();
  return (Array.isArray(tracks) ? tracks : [])
    .map((track, index) => {
      const clean = normalizeTrack(track);
      if (!clean) return null;
      if (/\b\d+\s*(?:hours?|hrs?)\b/i.test(clean.title) ||
          /\b(?:tiktok|nightcore)\s+audios?\b/i.test(clean.title) ||
          /\b(?:playlist|compilation)\s+of\b/i.test(clean.title)) return null;
      const evalRes = scoreSearchQueryMatch(query, clean);
      return { track, index, clean, evalRes };
    })
    .filter(item => item && (!queryTokens.length || item.evalRes.matched))
    .sort((a, b) => {
      const scoreDiff = b.evalRes.score - a.evalRes.score;
      if (Math.abs(scoreDiff) >= 15) return scoreDiff;
      if (b.evalRes.relevance !== a.evalRes.relevance) return b.evalRes.relevance - a.evalRes.relevance;
      return a.index - b.index;
    })
    .filter(({ track, clean }) => {
      const idKey = clean.id ? `${clean.platform}:${clean.id}` : '';
      const fingerprint = trackFingerprint(track);
      if (idKey && seenIds.has(idKey)) return false;
      if (fingerprint && seenTracks.has(fingerprint)) return false;
      if (idKey) seenIds.add(idKey);
      if (fingerprint) seenTracks.add(fingerprint);
      return true;
    })
    .map(item => item.track);
}

function scoreImportedCandidate(targetTitle, targetArtist, targetDur, cand) {
  if (!cand || !cand.title) return -999;
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tTitle = norm(targetTitle);
  const cTitle = norm(cand.title);
  const tArtist = norm(targetArtist.split(/[,;&\/]|feat\.?|ft\.?/i)[0] || targetArtist);
  const cArtist = norm(cand.artist);
  const cFull = `${cArtist} ${cTitle}`;

  if (!tTitle || !cTitle) return -999;

  let score = 0;
  if (cTitle === tTitle) score += 55;
  else if (cTitle.includes(tTitle) || tTitle.includes(cTitle)) score += 35;
  else {
    const tWords = tTitle.split(' ').filter(w => w.length > 1);
    if (tWords.length > 0) {
      const hits = tWords.filter(w => cTitle.includes(w)).length;
      const ratio = hits / tWords.length;
      if (ratio < 0.45) return -500;
      score += ratio * 28;
    }
  }

  if (tArtist && tArtist !== 'unknown artist') {
    if (cArtist === tArtist || cArtist.includes(tArtist) || tArtist.includes(cArtist)) {
      score += 45;
    } else if (cFull.includes(tArtist)) {
      score += 32;
    } else {
      score -= 35;
    }
  }

  const modifiers = ['slowed', 'reverb', 'sped up', 'speed up', 'nightcore', 'hardstyle', 'remix', 'bootleg', 'mashup', '8d', 'karaoke', 'instrumental', 'cover', 'live', 'tribute', 'bass boosted', 'phonk remix', 'edit'];
  for (const mod of modifiers) {
    const inTarget = tTitle.includes(mod) || norm(targetArtist).includes(mod);
    const inCand = cFull.includes(mod);
    if (inCand && !inTarget) score -= 95;
    else if (inCand && inTarget) score += 22;
  }

  const tDur = Number(targetDur) || 0;
  const cDur = Number(cand.duration) || 0;
  if (tDur > 30 && cDur > 30) {
    const diff = Math.abs(tDur - cDur);
    if (diff > Math.max(30, tDur * 0.25)) return -500;
    if (diff <= 3) score += 35;
    else if (diff <= 8) score += 20;
    else if (diff <= 15) score += 8;
    else if (diff > 45) score -= 35;
  }
  if (tDur > 45 && cDur > 0 && cDur < 35) return -500;

  return score;
}

function findDownloadedFileName(index, title, artist) {
  if (!index || !title) return null;
  const normTitle = String(title || '').toLowerCase().trim();
  const normArtist = String(artist || '').toLowerCase().trim();
  const targetKey = `${normArtist} - ${normTitle}`;

  for (const [key, fileName] of index.entries()) {
    const cleanKey = String(key || '').toLowerCase().trim();
    if (cleanKey === targetKey) {
      return fileName;
    }
  }
  return null;
}

module.exports = {
  cleanSearchResults,
  scoreImportedCandidate,
  findDownloadedFileName
};
