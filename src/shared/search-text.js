'use strict';

function normalizeSearch(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[\u06cc\u0649]/g, '\u064a')
    .replace(/\u06a9/g, '\u0643')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u06c1/g, '\u0647')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function foldStylizedText(value) {
  const base = normalizeSearch(value);
  if (!base) return '';
  return base
    .replace(/\$/g, 's')
    .replace(/(?<=[\p{L}\p{N}])!(?=[\p{L}\p{N}])/gu, 'i')
    .replace(/(?<=[\p{L}\p{N}])@(?=[\p{L}\p{N}])/gu, 'a')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/['’`´]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldSearchTokens(value, minLen = 2) {
  const folded = foldStylizedText(value);
  if (!folded) return [];
  const rawTokens = folded.split(' ').filter(Boolean);
  const filtered = rawTokens.filter(tok => tok.length >= minLen || /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}/u.test(tok));
  return filtered.length > 0 ? filtered : rawTokens;
}

function boundedEditDistance(a, b, maxDist = 2) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb <= maxDist ? lb : maxDist + 1;
  if (lb === 0) return la <= maxDist ? la : maxDist + 1;

  let prevPrev = null;
  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cb = b.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;
      let val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
      if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb) {
        val = Math.min(val, prevPrev[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prevPrev;
    prevPrev = prev;
    prev = curr;
    curr = tmp || new Array(lb + 1);
  }
  return prev[lb];
}

const DERIVATIVE_MODIFIERS = [
  'slowed', 'reverb', 'sped up', 'speed up', 'nightcore', 'daycore',
  '8d', 'karaoke', 'instrumental', 'cover', 'tribute', 'bass boosted',
  'mashup', 'ringtone', 'acapella'
];

function stripBracketsForCoreMatch(str) {
  return String(str || '')
    .replace(/\s*[\(\[][^\)\]]*(?:official|audio|video|lyric|lyrics|visualizer|hd|hq|4k|mv|remaster|remastered|explicit|clean)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring)\s[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, '')
    .trim();
}

function matchTokenAgainstWords(qTok, wordList, wordSet, joinedText) {
  if (wordSet.has(qTok)) return { kind: 'exact', weight: 1.0 };
  if (qTok.length >= 3) {
    for (let i = 0; i < wordList.length; i++) {
      const w = wordList[i];
      if (w.length > qTok.length && w.startsWith(qTok)) {
        return { kind: 'prefix', weight: 0.85 };
      }
    }
    if (joinedText && qTok.length >= 4 && joinedText.includes(qTok)) {
      return { kind: 'joined', weight: 0.82 };
    }
  }
  if (qTok.length >= 5) {
    const maxDist = qTok.length >= 8 ? 2 : 1;
    let bestDist = maxDist + 1;
    for (let i = 0; i < wordList.length; i++) {
      const w = wordList[i];
      if (w.length < 4) continue;
      const d = boundedEditDistance(qTok, w, maxDist);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxDist) {
      return { kind: 'fuzzy', weight: bestDist === 1 ? 0.78 : 0.65 };
    }
  }
  return null;
}

function scoreSearchQueryMatch(query, candidate) {
  if (!candidate || typeof candidate !== 'object') {
    return { matched: false, score: -1000, relevance: 0, titleRelevance: 0, artistRelevance: 0, exactTitle: false, exactArtist: false };
  }
  const rawTitle = String(candidate.title || candidate.name || '');
  const rawArtist = String(candidate.artist || candidate.author || '');
  const rawAlbum = String(candidate.album || '');

  const qFolded = foldStylizedText(query);
  const qTokens = foldSearchTokens(query, 2);
  if (!qTokens.length) {
    return { matched: true, score: 0, relevance: 0, titleRelevance: 0, artistRelevance: 0, exactTitle: false, exactArtist: false };
  }

  const coreTitleFolded = foldStylizedText(stripBracketsForCoreMatch(rawTitle));
  const titleFolded = foldStylizedText(rawTitle);
  const artistFolded = foldStylizedText(rawArtist);
  const albumFolded = foldStylizedText(rawAlbum);

  const titleWords = titleFolded ? titleFolded.split(' ').filter(Boolean) : [];
  const artistWords = artistFolded ? artistFolded.split(' ').filter(Boolean) : [];
  const albumWords = albumFolded ? albumFolded.split(' ').filter(Boolean) : [];
  const allWords = titleWords.concat(artistWords, albumWords);

  const titleSet = new Set(titleWords);
  const artistSet = new Set(artistWords);
  const allSet = new Set(allWords);
  const joinedAll = titleWords.concat(artistWords).join('');
  const joinedTitle = titleWords.join('');
  const joinedArtist = artistWords.join('');

  let matchedCount = 0;
  let weightedSum = 0;
  let titleMatchedCount = 0;
  let artistMatchedCount = 0;

  for (let i = 0; i < qTokens.length; i++) {
    const qt = qTokens[i];
    const tm = matchTokenAgainstWords(qt, titleWords, titleSet, joinedTitle);
    const am = matchTokenAgainstWords(qt, artistWords, artistSet, joinedArtist);
    const gm = (tm || am) ? null : matchTokenAgainstWords(qt, allWords, allSet, joinedAll);
    const bestWeight = Math.max(tm ? tm.weight : 0, am ? am.weight : 0, gm ? gm.weight : 0);
    if (bestWeight > 0) {
      matchedCount++;
      weightedSum += bestWeight;
    }
    if (tm) titleMatchedCount++;
    if (am) artistMatchedCount++;
  }

  const minRelevance = qTokens.length > 1 ? Math.max(2, Math.ceil(qTokens.length / 2)) : 1;
  const passesCoverage = matchedCount >= minRelevance && (
    qTokens.length < 2 ||
    (titleMatchedCount > 0 && artistMatchedCount > 0) ||
    titleMatchedCount === qTokens.length ||
    artistMatchedCount === qTokens.length
  );

  if (!passesCoverage) {
    return {
      matched: false,
      score: -500 + weightedSum * 10,
      relevance: matchedCount,
      titleRelevance: titleMatchedCount,
      artistRelevance: artistMatchedCount,
      exactTitle: false,
      exactArtist: false
    };
  }

  const exactTitle = Boolean(coreTitleFolded && (coreTitleFolded === qFolded || titleFolded === qFolded));
  const exactArtist = Boolean(artistFolded && artistFolded === qFolded);
  const exactCombo = Boolean(
    artistFolded && coreTitleFolded &&
    (qFolded === `${artistFolded} ${coreTitleFolded}` || qFolded === `${coreTitleFolded} ${artistFolded}`)
  );

  let score = weightedSum * 30;
  if (exactCombo) score += 140;
  else if (exactTitle && artistMatchedCount > 0) score += 115;
  else if (exactTitle) score += 90;
  else if (exactArtist) score += 85;
  else if (coreTitleFolded && coreTitleFolded.startsWith(qFolded) && qFolded.length >= 3) score += 42;
  else if (artistFolded && artistFolded.startsWith(qFolded) && qFolded.length >= 3) score += 38;

  const fullCandLower = `${titleFolded} ${artistFolded}`;
  for (let i = 0; i < DERIVATIVE_MODIFIERS.length; i++) {
    const mod = DERIVATIVE_MODIFIERS[i];
    const inQuery = qFolded.includes(mod);
    const inCand = fullCandLower.includes(mod);
    if (inCand && !inQuery) score -= 75;
    else if (inCand && inQuery) score += 35;
  }

  if (rawAlbum.trim()) score += 12;
  if (candidate.isCached || candidate.isLiked) score += 8;
  const dur = Number(candidate.duration) || 0;
  if (dur > 0 && dur < 35 && !qFolded.includes('intro') && !qFolded.includes('interlude')) {
    score -= 45;
  }

  return {
    matched: true,
    score,
    relevance: matchedCount,
    titleRelevance: titleMatchedCount,
    artistRelevance: artistMatchedCount,
    exactTitle,
    exactArtist
  };
}

const exported = {
  normalizeSearch,
  foldStylizedText,
  foldSearchTokens,
  boundedEditDistance,
  scoreSearchQueryMatch
};

if (typeof window !== 'undefined') {
  window.AiluSearchText = exported;
}
if (typeof module !== 'undefined') {
  module.exports = exported;
}
