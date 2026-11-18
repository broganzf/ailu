"use strict";

const https = require('https');
const { normalizeTrack, normalizeArtistName } = require('../utils/sanitizers');
const { getTrackNormalizedKey, isDuplicateOrVariantTrack, isSpamOrUnofficial, parseDurationSeconds } = require('./track-utils');
const { extractYtIdFromAny } = require('./youtube-direct.controller');
const { scoreImportedCandidate } = require('./stream.controller');

let httpGetJson = async () => null;
let searchYtmTracks = async () => [];
let stripYoutubeTopic = (s) => s;
let YTM_CLIENT_VERSION = "2.20250101.00.00";
let parseYtmDuration = parseDurationSeconds;
let recentlyRecommendedTrackIds = new Set();
let recentlyRecommendedKeys = new Set();
let dzArtistIdCache = new Map();
let boundMap = (m) => m;
let vibeCache = new Map();
let saveTrackSource = () => {};

function initVibeController(deps) {
  if (deps.httpGetJson) httpGetJson = deps.httpGetJson;
  if (deps.searchYtmTracks) searchYtmTracks = deps.searchYtmTracks;
  if (deps.stripYoutubeTopic) stripYoutubeTopic = deps.stripYoutubeTopic;
  if (deps.YTM_CLIENT_VERSION) YTM_CLIENT_VERSION = deps.YTM_CLIENT_VERSION;
  if (deps.recentlyRecommendedTrackIds) recentlyRecommendedTrackIds = deps.recentlyRecommendedTrackIds;
  if (deps.recentlyRecommendedKeys) recentlyRecommendedKeys = deps.recentlyRecommendedKeys;
  if (deps.dzArtistIdCache) dzArtistIdCache = deps.dzArtistIdCache;
  if (deps.boundMap) boundMap = deps.boundMap;
  if (deps.vibeCache) vibeCache = deps.vibeCache;
  if (deps.parseYtmDuration) parseYtmDuration = deps.parseYtmDuration;
  if (typeof deps.saveTrackSource === 'function') saveTrackSource = deps.saveTrackSource;
}
function buildDiscoveryQueries(profile, seeds = []) {
  const profileArtists = (profile?.topArtists || []).map(a => typeof a === 'string' ? a : a?.name).filter(Boolean);
  const seedArtists = (Array.isArray(seeds) ? seeds : []).map(s => typeof s === 'string' ? s : s?.artist).filter(Boolean);
  const allArtists = Array.from(new Set([...profileArtists, ...seedArtists]));
  const shuffled = [...allArtists].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 4);
}

function scoreDiscoveryCandidate(track, profile, heardKeys, heardIds, avoid) {
  const normalized = normalizeTrack(track);
  if (!normalized) return null;
  const key = getTrackNormalizedKey(normalized.artist, normalized.title);
  if (!normalized.id) return null;

  if (!/^[a-zA-Z0-9_-]{11}$/.test(normalized.id)) return null;

  if (heardIds && heardIds.has(normalized.id)) return null;
  if (key && heardKeys && heardKeys.has(key)) return null;
  if (heardKeys && (heardKeys instanceof Set || Array.isArray(heardKeys))) {
    for (const hk of heardKeys) {
      const idx = hk.indexOf('::');
      if (idx !== -1) {
        if (isDuplicateOrVariantTrack(normalized, { artist: hk.slice(0, idx), title: hk.slice(idx + 2) })) {
          return null;
        }
      }
    }
  }
  if (recentlyRecommendedTrackIds && recentlyRecommendedTrackIds.has(normalized.id)) return null;
  if (key && recentlyRecommendedKeys && recentlyRecommendedKeys.has(key)) return null;

  const candArtist = normalizeArtistName(normalized.artist);
  if (avoid) {
    if (avoid.ids instanceof Set && avoid.ids.has(normalized.id)) return null;
    if (avoid.keys instanceof Set && key && avoid.keys.has(key)) return null;
    if (avoid.artists instanceof Set && candArtist && avoid.artists.has(candArtist)) return null;
  }

  if (typeof normalized.duration !== 'number' || normalized.duration <= 0 || normalized.duration > 720) return null;
  if (isSpamOrUnofficial(normalized.title, normalized.duration, normalized.artist)) return null;

  if (!normalized.thumbnail) {
    normalized.thumbnail = `https://i.ytimg.com/vi/${normalized.id}/hqdefault.jpg`;
  }
  if (!normalized.thumbnail) return null;

  if (!normalized.url) {
    normalized.url = `https://www.youtube.com/watch?v=${normalized.id}`;
  }

  let score = 1.0;

  const source = track.source || normalized.source;
  if (source === 'ytmix') {
    score += 5.0;
  } else if (source === 'related' || source === 'deezer') {
    score += 3.5;
  } else if (source === 'dzradio') {
    score += 2.0;
  }

  const topArtists = (profile?.topArtists || []).map(a => typeof a === 'string' ? a : a?.name).filter(Boolean);
  if (topArtists.some(a => {
    const na = normalizeArtistName(a);
    if (candArtist && na) return candArtist.includes(na) || na.includes(candArtist);
    return normalized.artist && a && normalized.artist.toLowerCase().includes(String(a).toLowerCase());
  })) {
    score += 4.0;
  }

  const seedArtists = (profile?.seedArtists || []).map(a => typeof a === 'string' ? a : (a?.artist || a?.name)).filter(Boolean);
  if (seedArtists.some(a => {
    const na = normalizeArtistName(a);
    if (candArtist && na) return candArtist.includes(na) || na.includes(candArtist);
    return normalized.artist && a && normalized.artist.toLowerCase().includes(String(a).toLowerCase());
  })) {
    score += 3.0;
  }

  score += Math.random() * 0.15;

  return {
    ...normalized,
    source,
    score
  };
}


async function dzArtistId(name) {
  if (!name || typeof name !== 'string' || !name.trim()) return null;
  const clean = normalizeArtistName(name);
  const cacheKey = clean || name.trim().toLowerCase();
  const cached = dzArtistIdCache.get(cacheKey);
  if (cached && Date.now() < cached.expires) {
    return cached.id;
  }
  if (cached?.promise) {
    return cached.promise;
  }

  const lookupPromise = (async () => {
    try {
      const url = `https://api.deezer.com/search/artist?q=${encodeURIComponent(name.trim())}&limit=5`;
      const data = await httpGetJson(url, 6000);
      const artists = Array.isArray(data?.data) ? data.data : [];
      let match = clean ? artists.find(a => normalizeArtistName(a?.name) === clean) : artists.find(a => String(a?.name || '').toLowerCase().includes(name.trim().toLowerCase()));
      if (!match && artists[0]) {
        const firstNorm = normalizeArtistName(artists[0].name);
        if (clean && firstNorm.includes(clean)) {
          match = artists[0];
        } else if (!clean && String(artists[0].name || '').toLowerCase().includes(name.trim().toLowerCase())) {
          match = artists[0];
        }
      }
      const id = match?.id ? String(match.id) : null;
      dzArtistIdCache.set(cacheKey, { id, expires: Date.now() + 24 * 3600 * 1000 });
      boundMap(dzArtistIdCache, 100);
      return id;
    } catch (_) {
      if (dzArtistIdCache.get(cacheKey)?.promise === lookupPromise) {
        dzArtistIdCache.delete(cacheKey);
      }
      return null;
    }
  })();
  dzArtistIdCache.set(cacheKey, { promise: lookupPromise, expires: 0 });
  boundMap(dzArtistIdCache, 100);
  return lookupPromise;
}

async function dzRelatedTracks(artist) {
  try {
    const id = await dzArtistId(artist);
    if (!id) return [];
    const relUrl = `https://api.deezer.com/artist/${encodeURIComponent(id)}/related?limit=25`;
    const relData = await httpGetJson(relUrl, 6000);
    const relatedList = (relData?.data || []).slice().sort(() => Math.random() - 0.5).slice(0, 6);
    if (relatedList.length === 0) return [];

    const tracksNested = await Promise.all(relatedList.map(async (relArtist, relatedIndex) => {
      try {
        if (!relArtist?.id) return [];
        const topUrl = `https://api.deezer.com/artist/${encodeURIComponent(relArtist.id)}/top?limit=15`;
        const topData = await httpGetJson(topUrl, 6000);
        const topTracks = (topData?.data || []).slice().sort(() => Math.random() - 0.5).slice(0, 4);
        const match = 1 - (relatedIndex / 12) * 0.6;
        return topTracks
          .filter(item => !isSpamOrUnofficial(item?.title, item?.duration, item?.artist?.name || relArtist.name))
          .map(item => ({
            artist: item?.artist?.name || relArtist.name || 'unknown artist',
            title: item?.title || 'untitled',
            duration: Number(item?.duration) || 0,
            thumbnail: item?.album?.cover_xl || item?.album?.cover_big || item?.album?.cover_medium || '',
            match,
            source: 'deezer'
          }));
      } catch (_) {
        return [];
      }
    }));
    return tracksNested.flat();
  } catch (_) {
    return [];
  }
}

async function dzRadioTracks(artist) {
  try {
    const id = await dzArtistId(artist);
    if (!id) return [];
    const radUrl = `https://api.deezer.com/artist/${encodeURIComponent(id)}/radio?limit=40`;
    const radData = await httpGetJson(radUrl, 6000);
    const items = (radData?.data || []).slice().sort(() => Math.random() - 0.5).slice(0, 25);
    return items
      .filter(item => !isSpamOrUnofficial(item?.title, item?.duration, item?.artist?.name))
      .map(item => ({
        artist: item?.artist?.name || 'unknown artist',
        title: item?.title || 'untitled',
        duration: Number(item?.duration) || 0,
        thumbnail: item?.album?.cover_xl || item?.album?.cover_big || item?.album?.cover_medium || '',
        match: 0.7,
        source: 'deezer'
      }));
  } catch (_) {
    return [];
  }
}

async function ytmNextRequest(reqBody, timeoutMs = 6000) {
  const body = JSON.stringify(reqBody);
  const headers = {
    'Content-Type': 'application/json',
    'Origin': 'https://music.youtube.com',
    'Referer': 'https://music.youtube.com/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  };

  if (typeof global.ailuSessionFetch === 'function') {
    try {
      const res = await global.ailuSessionFetch('https://music.youtube.com/youtubei/v1/next?prettyPrint=false', {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (res && res.ok) return await res.json();
    } catch (_) {}
  }

  return new Promise((resolve) => {
    try {
      const req = https.request({
        hostname: 'music.youtube.com',
        path: '/youtubei/v1/next?prettyPrint=false',
        method: 'POST',
        family: 4,
        timeout: timeoutMs,
        headers: {
          ...headers,
          'Content-Length': Buffer.byteLength(body)
        }
      }, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return resolve(null);
        }
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            resolve(null);
          }
        });
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
      req.write(body);
      req.end();
    } catch (_) {
      resolve(null);
    }
  });
}

const ytMixCache = new Map();

async function ytMixTracks(seed) {
  if (!seed || (!seed.artist && !seed.title)) return [];
  const cleanArtist = stripYoutubeTopic(seed.artist || '').trim();
  const cleanTitle = String(seed.title || '').trim();
  if (!cleanArtist && !cleanTitle) return [];
  const cacheKey = `${cleanArtist}::${cleanTitle}`.toLowerCase();
  if (!cacheKey || cacheKey === '::') return [];

  const cached = ytMixCache.get(cacheKey);
  if (cached && Date.now() < cached.expires) {
    return cached.tracks;
  }
  if (cached?.promise) {
    return cached.promise;
  }

  const lookupPromise = (async () => {
    try {
      let vid = extractYtIdFromAny(seed.id);
      if (!vid && (cleanArtist || cleanTitle)) {
        const query = (cleanArtist && cleanTitle) ? `${cleanArtist} - ${cleanTitle}` : (cleanArtist || cleanTitle);
        const resolved = await searchYtmTracks(query, 1).catch(() => []);
        if (resolved && resolved[0] && resolved[0].id) {
          vid = extractYtIdFromAny(resolved[0].id);
        }
      }

      const results = [];

      const nextPromise = vid ? ytmNextRequest({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: typeof YTM_CLIENT_VERSION !== 'undefined' ? YTM_CLIENT_VERSION : '1.20250101.01.00',
            hl: 'en',
            gl: 'US'
          }
        },
        videoId: vid,
        playlistId: 'RDAMVM' + vid,
        isAudioOnly: true
      }, 5000).catch(() => null) : Promise.resolve(null);

      const lfmUrl = 'https://ws.audioscrobbler.com/2.0/?method=track.getsimilar&artist=' + encodeURIComponent(cleanArtist) + '&track=' + encodeURIComponent(cleanTitle) + '&api_key=4cb074e4b8ec4ee9ad3eb37d6f7eb240&format=json&limit=12';
      const lastfmPromise = (cleanArtist && cleanTitle) ? httpGetJson(lfmUrl, 4000).catch(() => null) : Promise.resolve(null);

      const [nextData, lastfmData] = await Promise.all([nextPromise, lastfmPromise]);

      if (nextData) {
        const playlistContents = nextData?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents;
        if (Array.isArray(playlistContents)) {
          playlistContents.forEach((wrap, index) => {
            const p = wrap?.playlistPanelVideoRenderer;
            if (!p || !p.videoId) return;
            if (p.videoId === seed.id || p.videoId === vid) return;
            const title = p.title?.runs?.[0]?.text || '';
            const artist = stripYoutubeTopic(p.longBylineText?.runs?.[0]?.text || p.shortBylineText?.runs?.[0]?.text || '');
            const lengthStr = p.lengthText?.runs?.[0]?.text || '';
            const duration = typeof parseYtmDuration === 'function' ? parseYtmDuration(lengthStr) : 0;
            if (!title) return;
            if (isSpamOrUnofficial(title, duration, artist)) return;
            const thumbs = p.thumbnail?.thumbnails || [];
            let thumbnail = (thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${p.videoId}/hqdefault.jpg`) || '';
            thumbnail = thumbnail.replace(/=w\d+-h\d+[^&]*$/, '=w544-h544');
            results.push({
              id: p.videoId,
              title,
              artist: artist || cleanArtist,
              duration,
              thumbnail,
              url: `https://www.youtube.com/watch?v=${p.videoId}`,
              platform: 'youtube',
              isCached: false,
              match: 1 - (index / 40) * 0.4,
              source: 'ytmix',
              playable: true
            });
          });
        }
      }

      if (lastfmData) {
        const lfmRaw = lastfmData?.similartracks?.track;
        const lfmTracks = Array.isArray(lfmRaw) ? lfmRaw : (lfmRaw && typeof lfmRaw === 'object' ? [lfmRaw] : []);
        for (const item of lfmTracks) {
          const title = item.name || item.title;
          const artist = (typeof item.artist === 'string' ? item.artist : item.artist?.name) || '';
          if (!title || !artist) continue;
          const duration = Number(item.duration) || 0;
          if (isSpamOrUnofficial(title, duration, artist)) continue;
          const match = Number(item.match) || 0.7;
          const thumbs = Array.isArray(item.image) ? item.image : [];
          const thumbnail = (thumbs.find(x => x?.size === 'extralarge') || thumbs[thumbs.length - 1])?.['#text'] || '';
          results.push({
            title,
            artist,
            duration,
            thumbnail,
            match,
            source: 'ytmix',
            playable: true
          });
        }
      }

      const dedupedResults = [];
      const seedObj = { artist: cleanArtist, title: cleanTitle };
      for (const t of results) {
        if (isDuplicateOrVariantTrack(t, seedObj)) continue;
        if (dedupedResults.some(existing => isDuplicateOrVariantTrack(t, existing))) continue;
        dedupedResults.push(t);
      }

      ytMixCache.set(cacheKey, { expires: Date.now() + 30 * 60 * 1000, tracks: dedupedResults });
      boundMap(ytMixCache, 50);
      return dedupedResults;
    } catch (_) {
      ytMixCache.delete(cacheKey);
      return [];
    }
  })();
  ytMixCache.set(cacheKey, { expires: 0, promise: lookupPromise });
  boundMap(ytMixCache, 50);
  return lookupPromise;
}

async function gatherCandidates(seeds) {
  const seedList = (Array.isArray(seeds) ? seeds : []).slice(0, 4);
  const perSeed = await Promise.all(seedList.map(async (seed) => {
    const weight = Number(seed?.weight) || 1;
    const [ytmix, dzRel, dzRad] = await Promise.all([
      ytMixTracks(seed).catch(() => []),
      dzRelatedTracks(seed?.artist).catch(() => []),
      dzRadioTracks(seed?.artist).catch(() => [])
    ]);
    const list = [];
    (ytmix || []).forEach(t => {
      list.push({ ...t, source: 'ytmix', match: (Number(t.match) || 0.7) * 1.3, seedWeight: weight });
    });
    (dzRel || []).forEach(t => {
      list.push({ ...t, source: 'related', seedWeight: weight });
    });
    (dzRad || []).forEach(t => {
      list.push({ ...t, source: 'dzradio', seedWeight: weight });
    });
    return list;
  }));
  return perSeed.flat();
}

function rankCandidates(cands, profile, heardKeys, avoid, limit = 10) {
  const avoidKeys = avoid?.keys instanceof Set ? avoid.keys : new Set();
  const avoidArtists = avoid?.artists instanceof Set ? avoid.artists : new Set();
  const avoidIds = avoid?.ids instanceof Set ? avoid.ids : new Set();
  const heardKeySet = heardKeys instanceof Set ? heardKeys : new Set();

  const grouped = new Map();
  for (const c of (cands || [])) {
    if (c && (c.platform === 'youtube' || c.source === 'ytmix' || !c.platform)) {
      c.artist = stripYoutubeTopic(c.artist);
    }
    const artist = c.artist || '';
    const title = c.title || '';
    const key = getTrackNormalizedKey(artist, title);
    if (!key) continue;
    if (heardKeySet.has(key)) continue;
    if (c.id && avoidIds.has(c.id)) continue;
    if (recentlyRecommendedKeys && recentlyRecommendedKeys.has(key)) continue;
    if (avoidKeys.has(key)) continue;

    const normArtist = normalizeArtistName(artist);
    if (avoidArtists.has(normArtist)) continue;

    let isHeardDup = false;
    for (const hk of heardKeySet) {
      const idx = hk.indexOf('::');
      if (idx !== -1) {
        if (isDuplicateOrVariantTrack(c, { artist: hk.slice(0, idx), title: hk.slice(idx + 2) })) {
          isHeardDup = true;
          break;
        }
      }
    }
    if (isHeardDup) continue;

    const weight = Number(c.seedWeight) || 1;
    const match = Number(c.match) || 0.5;
    let baseScore = 1.0;
    if (c.source === 'ytmix') {
      baseScore = 8.0;
    } else if (c.source === 'related' || c.source === 'deezer') {
      baseScore = 6.0;
    } else if (c.source === 'dzradio') {
      baseScore = 4.0;
    } else {
      baseScore = 1.0;
    }
    const scoreVal = (baseScore + match) * weight;

    if (!grouped.has(key)) {
      grouped.set(key, {
        key,
        title,
        artist,
        normArtist,
        scoreSum: scoreVal,
        sources: new Set([c.source]),
        bestCand: c
      });
    } else {
      const g = grouped.get(key);
      g.scoreSum += scoreVal;
      g.sources.add(c.source);
      if (c.playable && !g.bestCand.playable) {
        g.bestCand = c;
      }
    }
  }

  const topArtistNames = new Set(
    (profile?.topArtists || [])
      .map(a => typeof a === 'string' ? a : a?.name)
      .filter(Boolean)
      .map(normalizeArtistName)
  );
  const isCyrillicProfile = profile?.dominantScript === 'Cyrillic';

  const scoredList = [];
  for (const entry of grouped.values()) {
    let score = entry.scoreSum;
    const isTop = topArtistNames.has(entry.normArtist) || Array.from(topArtistNames).some(a => entry.normArtist.includes(a) || a.includes(entry.normArtist));
    score += isTop ? 3.0 : 0.0;
    if (isCyrillicProfile && /[\u0400-\u04FF]/.test(entry.title)) {
      score += 0.3;
    }
    score += Math.random() * 0.1;

    scoredList.push({
      ...entry.bestCand,
      key: entry.key,
      normArtist: entry.normArtist,
      isTop,
      rankScore: score
    });
  }

  scoredList.sort((a, b) => b.rankScore - a.rankScore);

  const targetCount = (limit || 10) * 2;
  const artistCounts = {};
  const result = [];

  for (const item of scoredList) {
    const aKey = item.normArtist || item.artist?.toLowerCase() || 'unknown';
    const aCount = artistCounts[aKey] || 0;
    if (aCount >= 2) continue;

    if (result.some(existing => isDuplicateOrVariantTrack(item, existing))) continue;

    artistCounts[aKey] = aCount + 1;
    result.push(item);
    if (result.length >= targetCount) break;
  }

  return result;
}

const resolvedCache = new Map();

async function resolveCandidate(c) {
  if (!c) return null;
  if (c.id && /^[a-zA-Z0-9_-]{11}$/.test(c.id)) {
    return {
      ...c,
      id: c.id,
      duration: Number(c.duration) || 180,
      thumbnail: c.thumbnail || 'https://i.ytimg.com/vi/' + c.id + '/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=' + c.id,
      platform: 'youtube',
      source: c.source
    };
  }

  const cacheKey = getTrackNormalizedKey(c.artist, c.title);
  let hit = cacheKey ? resolvedCache.get(cacheKey) : null;
  if (!hit) {
    const hits = await searchYtmTracks(`${c.artist} - ${c.title}`, 5).catch(() => []);
    let bestHit = null;
    let bestScore = -Infinity;
    for (const h of (hits || [])) {
      if (!h || !h.id || !/^[a-zA-Z0-9_-]{11}$/.test(h.id)) continue;
      const score = scoreImportedCandidate(c.title, c.artist, c.duration, h);
      if (score >= 45 && score > bestScore) {
        bestScore = score;
        bestHit = h;
      }
    }
    if (!bestHit) return null;
    hit = bestHit;
    if (cacheKey) {
      resolvedCache.set(cacheKey, hit);
      boundMap(resolvedCache, 200);
    }
    if (c.artist && c.title && hit.id) {
      try {
        saveTrackSource(c.artist, c.title, {
          resolvedId: hit.id,
          url: 'https://www.youtube.com/watch?v=' + hit.id,
          platform: 'ytmusic'
        });
      } catch (_) {}
    }
  }

  return {
    ...c,
    id: hit.id,
    duration: Number(hit.duration) || Number(c.duration) || 180,
    thumbnail: hit.thumbnail || c.thumbnail || 'https://i.ytimg.com/vi/' + hit.id + '/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=' + hit.id,
    platform: 'youtube',
    source: c.source
  };
}

function pickWeightedSeeds(seeds, count = 4) {
  const pool = [...seeds];
  const picked = [];
  while (picked.length < count && pool.length > 0) {
    const totalWeight = pool.reduce((acc, s) => acc + (Number(s.weight) || 1), 0);
    let r = Math.random() * totalWeight;
    let selectedIdx = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= (Number(pool[i].weight) || 1);
      if (r <= 0) {
        selectedIdx = i;
        break;
      }
    }
    picked.push(pool[selectedIdx]);
    pool.splice(selectedIdx, 1);
  }
  return picked;
}

async function recommendVibeTracks(historyTracks, favoriteTracks, platform = 'youtube', limit = 10, clientProfile = null, extra = {}) {
  if (extra?.refresh) {
    vibeCache.clear();
    ytMixCache.clear();
    recentlyRecommendedTrackIds.clear();
    recentlyRecommendedKeys.clear();
  }
  const normalizedHistory = (historyTracks || []).map(normalizeTrack).filter(Boolean);
  const normalizedFavorites = (favoriteTracks || []).map(normalizeTrack).filter(Boolean);
  const totalUserTracks = normalizedFavorites.length + normalizedHistory.length;
  const hasExtraSeeds = Array.isArray(extra?.seeds) && extra.seeds.length > 0;

  const heardIds = new Set();
  const heardKeys = new Set();
  [...normalizedHistory, ...normalizedFavorites].forEach(track => {
    if (track.id) heardIds.add(track.id);
    const key = getTrackNormalizedKey(track.artist, track.title);
    if (key) heardKeys.add(key);
  });

  const artistCounts = {};
  let cyrillicCount = 0;
  const durations = [];

  [...normalizedFavorites, ...normalizedHistory].forEach(t => {
    if (t.artist && t.artist.trim()) {
      const a = normalizeArtistName(t.artist);
      artistCounts[a] = (artistCounts[a] || 0) + 1;
    }
    if (t.title && /[\u0400-\u04FF]/.test(t.title)) cyrillicCount++;
    if (t.duration > 0) durations.push(t.duration);
  });

  const sortedArtists = Object.entries(artistCounts)
    .sort((a, b) => b[1] - a[1])
    .map(e => e[0]);

  const profile = {
    topArtists: (clientProfile?.topArtists && clientProfile.topArtists.length > 0) ? clientProfile.topArtists : sortedArtists.slice(0, 5),
    dominantScript: clientProfile?.dominantScript || (cyrillicCount > (normalizedFavorites.length + normalizedHistory.length) * 0.35 ? 'Cyrillic' : 'Latin'),
    typicalDuration: clientProfile?.avgDuration || (durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 210),
    trackCount: totalUserTracks
  };

  if (totalUserTracks < 1 && !hasExtraSeeds) {
    return {
      profile,
      tracks: []
    };
  }

  let candidateSeeds = [];
  if (hasExtraSeeds) {
    candidateSeeds = extra.seeds.map(s => ({
      artist: s.artist || '',
      title: s.title || '',
      id: s.id || '',
      platform: s.platform || 'youtube',
      weight: Number(s.weight) || 1
    }));
  } else {
    const seedMap = new Map();
    normalizedFavorites.forEach(t => {
      const k = getTrackNormalizedKey(t.artist, t.title);
      if (k && !seedMap.has(k)) {
        seedMap.set(k, { artist: t.artist, title: t.title, id: t.id, platform: t.platform || 'youtube', weight: 3 });
      }
    });
    normalizedHistory.forEach(t => {
      const k = getTrackNormalizedKey(t.artist, t.title);
      if (k && !seedMap.has(k)) {
        seedMap.set(k, { artist: t.artist, title: t.title, id: t.id, platform: t.platform || 'youtube', weight: 1 });
      }
    });
    candidateSeeds = Array.from(seedMap.values()).slice(0, 8);
  }

  const chosenSeeds = pickWeightedSeeds(candidateSeeds, 4);
  profile.seedArtists = chosenSeeds.map(s => s.artist).filter(Boolean);

  const avoidKeys = new Set(Array.isArray(extra?.avoid?.keys) ? extra.avoid.keys : []);
  const avoidArtists = new Set(
    (Array.isArray(extra?.avoid?.artists) ? extra.avoid.artists : [])
      .map(normalizeArtistName)
      .filter(Boolean)
  );
  const rawAvoidIds = Array.isArray(extra?.avoid?.ids)
    ? extra.avoid.ids
    : (Array.isArray(extra?.avoid) ? extra.avoid : (Array.isArray(extra?.ids) ? extra.ids : []));
  const avoidIds = new Set(
    rawAvoidIds.map(id => typeof id === 'string' ? id.trim() : (id?.id ? String(id.id).trim() : '')).filter(Boolean)
  );
  const avoid = { keys: avoidKeys, artists: avoidArtists, ids: avoidIds };
  avoid.keys.length = (extra?.avoid?.keys && typeof extra.avoid.keys.length === 'number') ? extra.avoid.keys.length : avoidKeys.size;
  avoid.artists.length = (extra?.avoid?.artists && typeof extra.avoid.artists.length === 'number') ? extra.avoid.artists.length : avoidArtists.size;
  avoid.ids.length = avoidIds.size;
  const avoidHash = `${avoid.keys.length}:${avoid.artists.length}:${avoid.ids.length}`;

  const sortedSeedKeys = chosenSeeds.map(s => getTrackNormalizedKey(s.artist, s.title) || s.id).sort().join('|');
  const cacheKey = sortedSeedKeys ? `${sortedSeedKeys}#avoid:${avoidHash}` : '';
  if (!extra?.refresh && cacheKey && vibeCache.has(cacheKey)) {
    const cached = vibeCache.get(cacheKey);
    if (cached && Date.now() < cached.expires) {
      const filtered = (cached.tracks || []).filter(t => {
        const k = getTrackNormalizedKey(t.artist, t.title);
        return !recentlyRecommendedTrackIds.has(t.id) && (!k || !recentlyRecommendedKeys.has(k));
      });
      if (filtered.length >= limit) {
        return { profile, tracks: filtered.slice(0, limit) };
      }
    }
  }

  let finalTracks = [];
  try {
    const cands = await gatherCandidates(chosenSeeds);
    (cands || []).forEach(c => {
      if (c && (c.platform === 'youtube' || c.source === 'ytmix' || !c.platform)) {
        c.artist = stripYoutubeTopic(c.artist);
      }
    });
    const ranked = rankCandidates(cands, profile, heardKeys, avoid, limit);
    let rIdx = 0;
    const resolveWorker = async () => {
      while (rIdx < ranked.length && finalTracks.length < limit) {
        const c = ranked[rIdx++];
        if (!c) break;
        try {
          const track = await resolveCandidate(c);
          if (track) {
            const scored = scoreDiscoveryCandidate(track, profile, heardKeys, heardIds, avoid);
            if (scored) {
              const k = getTrackNormalizedKey(scored.artist, scored.title);
              const a = normalizeArtistName(scored.artist);
              const aCount = finalTracks.filter(t => normalizeArtistName(t.artist) === a).length;
              if (aCount < 2 && k && !finalTracks.some(t => getTrackNormalizedKey(t.artist, t.title) === k || isDuplicateOrVariantTrack(t, scored))) {
                if (finalTracks.length < limit) {
                  finalTracks.push(scored);
                }
              }
            }
          }
        } catch (_) {}
      }
    };
    const concurrency = Math.min(4, ranked.length);
    if (concurrency > 0) {
      await Promise.all(Array.from({ length: concurrency }, () => resolveWorker()));
    }
  } catch (_) {}

  if (finalTracks.length < limit) {
    const queries = buildDiscoveryQueries(profile, chosenSeeds);
    if (queries.length > 0) {
      const rawAllowedArtists = [
        ...(profile?.topArtists || []).map(a => typeof a === 'string' ? a : a?.name),
        ...(profile?.seedArtists || []).map(a => typeof a === 'string' ? a : (a?.artist || a?.name)),
        ...chosenSeeds.map(s => s.artist)
      ].filter(Boolean);

      const resultsArr = await Promise.all(queries.slice(0, 4).map(q => searchYtmTracks(q, 16)));
      const fallbackMap = new Map();
      for (const results of resultsArr) {
        if (Array.isArray(results)) {
          for (const track of results) {
            if (!track || !track.duration || track.duration <= 0) continue;
            const candArtist = normalizeArtistName(track.artist);
            const matchesArtist = rawAllowedArtists.some(a => {
              const na = normalizeArtistName(a);
              if (candArtist && na) return candArtist === na || candArtist.includes(na) || na.includes(candArtist);
              return track.artist && a && (track.artist.toLowerCase().includes(String(a).toLowerCase()) || String(a).toLowerCase().includes(track.artist.toLowerCase()));
            });
            if (!matchesArtist) continue;
            const scored = scoreDiscoveryCandidate(track, profile, heardKeys, heardIds, avoid);
            if (scored) {
              const k = getTrackNormalizedKey(scored.artist, scored.title);
              if (k && !finalTracks.some(t => getTrackNormalizedKey(t.artist, t.title) === k)) {
                if (!fallbackMap.has(k) || fallbackMap.get(k).score < scored.score) {
                  fallbackMap.set(k, scored);
                }
              }
            }
          }
        }
      }
      const rankedFallback = Array.from(fallbackMap.values()).sort((a, b) => b.score - a.score);
      const artistTrackCount = {};
      for (const t of rankedFallback) {
        if (finalTracks.length >= limit) break;
        const a = normalizeArtistName(t.artist);
        const curCount = finalTracks.filter(ft => normalizeArtistName(ft.artist) === a).length;
        if (curCount < 2 && (artistTrackCount[a] || 0) < 2) {
          artistTrackCount[a] = (artistTrackCount[a] || 0) + 1;
          const k = getTrackNormalizedKey(t.artist, t.title);
          if (k && !finalTracks.some(ft => getTrackNormalizedKey(ft.artist, ft.title) === k || isDuplicateOrVariantTrack(ft, t))) {
            finalTracks.push(t);
          }
        }
      }
    }
  }

  if (finalTracks.length === 0 && candidateSeeds.length === 0 && (!profile.topArtists || profile.topArtists.length === 0)) {
    const genericQueries = ['Top Hits 2026', 'Trending Music', 'Pop Hits'];
    const genericResults = await Promise.all(genericQueries.slice(0, 2).map(q => searchYtmTracks(q, 16)));
    const genericMap = new Map();
    for (const results of genericResults) {
      if (Array.isArray(results)) {
        for (const track of results) {
          if (!track || !track.duration || track.duration <= 0) continue;
          const scored = scoreDiscoveryCandidate(track, profile, heardKeys, heardIds, avoid);
          if (scored) {
            const k = getTrackNormalizedKey(scored.artist, scored.title);
            if (k && !finalTracks.some(t => getTrackNormalizedKey(t.artist, t.title) === k)) {
              if (!genericMap.has(k) || genericMap.get(k).score < scored.score) {
                genericMap.set(k, scored);
              }
            }
          }
        }
      }
    }
    const rankedGeneric = Array.from(genericMap.values()).sort((a, b) => b.score - a.score);
    for (const t of rankedGeneric) {
      if (finalTracks.length >= limit) break;
      const a = normalizeArtistName(t.artist);
      const curCount = finalTracks.filter(ft => normalizeArtistName(ft.artist) === a).length;
      if (curCount < 2) {
        const k = getTrackNormalizedKey(t.artist, t.title);
        if (k && !finalTracks.some(ft => getTrackNormalizedKey(ft.artist, ft.title) === k || isDuplicateOrVariantTrack(ft, t))) {
          finalTracks.push(t);
        }
      }
    }
  }

  const seenFinalTracks = [];
  finalTracks = finalTracks.filter(track => {
    if (!track) return false;
    const k = getTrackNormalizedKey(track.artist, track.title);
    if (!k) return false;
    if (seenFinalTracks.some(ft => getTrackNormalizedKey(ft.artist, ft.title) === k || isDuplicateOrVariantTrack(ft, track))) return false;
    const a = normalizeArtistName(track.artist);
    const aCount = seenFinalTracks.filter(ft => normalizeArtistName(ft.artist) === a).length;
    if (aCount >= 2) return false;
    seenFinalTracks.push(track);
    return true;
  }).slice(0, limit);

  finalTracks.forEach(track => {
    recentlyRecommendedTrackIds.add(track.id);
    const nKey = getTrackNormalizedKey(track.artist, track.title);
    if (nKey) recentlyRecommendedKeys.add(nKey);
    if (recentlyRecommendedTrackIds.size > 100) {
      const first = recentlyRecommendedTrackIds.values().next().value;
      recentlyRecommendedTrackIds.delete(first);
    }
    if (recentlyRecommendedKeys.size > 100) {
      const firstK = recentlyRecommendedKeys.values().next().value;
      recentlyRecommendedKeys.delete(firstK);
    }
  });

  if (cacheKey && finalTracks.length > 0) {
    vibeCache.set(cacheKey, {
      expires: Date.now() + 20 * 60 * 1000,
      tracks: finalTracks
    });
    boundMap(vibeCache, 50);
  }

  return {
    profile,
    tracks: finalTracks
  };
}


async function handleVibeRecommendations(req, res, payload) {
  const historyTracks = Array.isArray(payload?.history) ? payload.history : [];
  const favoriteTracks = Array.isArray(payload?.favorites) ? payload.favorites : [];
  const platform = 'youtube';
  const limit = Math.max(4, Math.min(parseInt(payload?.limit || '10', 10) || 10, 16));
  const clientProfile = payload?.clientProfile || null;
  const extra = {
    seeds: payload?.seeds,
    avoid: payload?.avoid,
    refresh: payload?.refresh
  };

  try {
    const vibePromise = recommendVibeTracks(historyTracks, favoriteTracks, platform, limit, clientProfile, extra);
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Vibe recommendation timeout')), 7000));
    const result = await Promise.race([vibePromise, timeoutPromise]);
    if (result && Array.isArray(result.tracks)) {
      result.tracks.forEach(c => {
        if (c && (c.platform === 'youtube' || !c.platform)) {
          c.artist = stripYoutubeTopic(c.artist);
        }
      });
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, ...result }));
  } catch (error) {
    if (!res.writableEnded) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, tracks: [], error: error.message }));
    }
  }
}

module.exports = {
  handleVibeRecommendations,
  initVibeController,
  buildDiscoveryQueries,
  scoreDiscoveryCandidate,
  dzArtistId,
  dzRelatedTracks,
  dzRadioTracks,
  ytmNextRequest,
  ytMixTracks,
  gatherCandidates,
  rankCandidates,
  resolveCandidate,
  pickWeightedSeeds,
  recommendVibeTracks
};
