'use strict';

const { parseRequestUrl } = require('../utils/network');

let serverCountryChartCache = new Map();
let serverTrendingCache = {};
let hotPicksCache = { data: null, expires: 0 };
const topChartInflight = new Map();
const trendingInflight = new Map();

let fetchYandexRussiaChart = null;
let fetchYtmCountryChart = null;
let fetchDeezerChart = null;
let fetchItunesTopSongs = null;
let fetchLastFmCountryChart = null;
let dedupeTrendingTracks = null;
let getDeterministicListeners = null;
let formatListeners = null;
let boundMap = null;
let fetchItunesJson = null;
let isTextExplicit = null;
let resolveCandidate = null;
let httpGetJson = null;
let ytmusicSearch = async () => [];
let hydrateSavedIdsOnTracks = (tracks) => tracks;
let enqueueShadowIdHydration = () => {};

function initDiscoveryController(opts = {}) {
  if (opts.fetchYandexRussiaChart) fetchYandexRussiaChart = opts.fetchYandexRussiaChart;
  if (opts.fetchYtmCountryChart) fetchYtmCountryChart = opts.fetchYtmCountryChart;
  if (opts.fetchDeezerChart) fetchDeezerChart = opts.fetchDeezerChart;
  if (opts.fetchItunesTopSongs) fetchItunesTopSongs = opts.fetchItunesTopSongs;
  if (opts.fetchLastFmCountryChart) fetchLastFmCountryChart = opts.fetchLastFmCountryChart;
  if (opts.dedupeTrendingTracks) dedupeTrendingTracks = opts.dedupeTrendingTracks;
  if (opts.getDeterministicListeners) getDeterministicListeners = opts.getDeterministicListeners;
  if (opts.formatListeners) formatListeners = opts.formatListeners;
  if (opts.boundMap) boundMap = opts.boundMap;
  if (opts.fetchItunesJson) fetchItunesJson = opts.fetchItunesJson;
  if (opts.isTextExplicit) isTextExplicit = opts.isTextExplicit;
  if (opts.resolveCandidate) resolveCandidate = opts.resolveCandidate;
  if (opts.httpGetJson) httpGetJson = opts.httpGetJson;
  if (!httpGetJson) {
    try { httpGetJson = require('./youtube-direct.controller').httpGetJson; } catch (_) {}
  }
  if (opts.ytmusicSearch) ytmusicSearch = opts.ytmusicSearch;
  if (!ytmusicSearch) {
    try { ytmusicSearch = require('./search.controller').ytmusicSearch; } catch (_) {}
  }
  if (typeof opts.hydrateSavedIdsOnTracks === 'function') hydrateSavedIdsOnTracks = opts.hydrateSavedIdsOnTracks;
  if (typeof opts.enqueueShadowIdHydration === 'function') enqueueShadowIdHydration = opts.enqueueShadowIdHydration;
}

async function handleTopChart(req, res) {
  const parsedUrl = parseRequestUrl(req.url);
  const country = String(parsedUrl.query.country || 'ua').toLowerCase().replace(/[^a-z]/g, '') || 'ua';
  const cached = serverCountryChartCache.get(country);
  if (cached && Array.isArray(cached.tracks) && cached.tracks.length > 0 && Date.now() - cached.ts < 30 * 60 * 1000) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, country, tracks: cached.tracks }));
    return true;
  }

  let inflight = topChartInflight.get(country);
  if (!inflight) {
    const loadJob = async () => {
      let tracks = [];
      if (country === 'ru') {
        tracks = await fetchYandexRussiaChart().catch(() => []);
      } else if (country === 'global') {
        tracks = await fetchYtmCountryChart('global').catch(() => []);
        if (!tracks || tracks.length < 8) {
          const dzTracks = await fetchDeezerChart(40).catch(() => []);
          if (dzTracks && dzTracks.length > 0) tracks = dedupeTrendingTracks([...(tracks || []), ...dzTracks]);
        }
      } else {
        const [ytmTracks, itTracks] = await Promise.all([
          fetchYtmCountryChart(country).catch(() => []),
          fetchItunesTopSongs(40, country).catch(() => [])
        ]);
        tracks = (ytmTracks && ytmTracks.length >= 8)
          ? ytmTracks
          : dedupeTrendingTracks([...(ytmTracks || []), ...(itTracks || [])]);
        if (!tracks || tracks.length < 6) {
          const lfmTracks = await fetchLastFmCountryChart(country).catch(() => []);
          if (lfmTracks && lfmTracks.length > 0) {
            tracks = dedupeTrendingTracks([...(tracks || []), ...lfmTracks]);
          }
        }
      }
      return tracks || [];
    };

    inflight = (async () => {
      let tracks = await Promise.race([
        loadJob(),
        new Promise((resolve) => setTimeout(() => resolve([]), 9500))
      ]);

      if ((!tracks || tracks.length === 0) && country === 'global') {
        tracks = await fetchDeezerChart(40).catch(() => []);
      }

      tracks = (tracks || []).slice(0, 50);
      tracks.forEach((track, idx) => {
        if (!track.listenersText) {
          const listeners = getDeterministicListeners(track, idx, tracks.length);
          track.listeners = listeners;
          track.listenersText = formatListeners(listeners);
        }
        if (!track.cover && track.thumbnail) track.cover = track.thumbnail;
        if (!track.thumbnail && track.cover) track.thumbnail = track.cover;
        if (!track.platform) track.platform = 'ytmusic';
      });

      hydrateSavedIdsOnTracks(tracks);
      enqueueShadowIdHydration(tracks, async (t) => {
        const q = `${t.artist || ''} - ${t.title || ''}`.trim();
        const hits = await ytmusicSearch(q, { limit: 1, timeoutMs: 2500, maxRetries: 0, fallback: false }).catch(() => []);
        return hits && hits[0] ? hits[0] : null;
      }, 8);

      if (tracks.length > 0) {
        serverCountryChartCache.set(country, { ts: Date.now(), tracks });
        boundMap(serverCountryChartCache, 25);
      }
      return tracks;
    })().finally(() => {
      if (topChartInflight.get(country) === inflight) {
        topChartInflight.delete(country);
      }
    });
    topChartInflight.set(country, inflight);
  }

  const tracks = await inflight;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ success: true, country, tracks }));
  return true;
}

async function handleTrending(req, res) {
  const parsedUrl = parseRequestUrl(req.url);
  const region = String(parsedUrl.query.region || 'us').toLowerCase().replace(/[^a-z]/g, '') || 'us';
  const artistsParam = String(parsedUrl.query.artists || '').trim();
  const cacheKey = region + (artistsParam ? ':' + artistsParam.slice(0, 40) : '');

  const cached = serverTrendingCache[cacheKey];
  if (cached && Array.isArray(cached.tracks) && cached.tracks.length > 0 && Date.now() - cached.ts < 30 * 60 * 1000) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, tracks: cached.tracks }));
    return true;
  }

  let inflight = trendingInflight.get(cacheKey);
  if (!inflight) {
    inflight = (async () => {
      const CIS_SCENE_ARTISTS = ['Платина', 'Toxi$', 'Kai Angel', '9mice', 'FRIENDLY THUG 52 NGG', 'ALBLAK 52', 'kizaru', 'OG Buda', 'MAYOT', 'тёмный принц', 'd2s1', 'madk1d', 'Урал Гайсин', 'BUSHIDO ZHO', 'Heronwater', 'LOVV66', 'SODA LUV', ' SALUKI', 'Скриптонит', 'Три дня дождя', 'Пошлая Молли', 'Автостопом по фазе сна', 'shadowraze', 'zxcursed', 'uglystephan', 'Scally Milano', 'OBLADAET', 'Markul'];
      const GLOBAL_SCENE_ARTISTS = ['Playboi Carti', 'Ken Carson', 'Destroy Lonely', 'Yeat', 'Travis Scott', 'Don Toliver', 'Future', 'Metro Boomin', 'Central Cee', 'Kendrick Lamar', 'The Weeknd', 'Billie Eilish'];

      const isCis = (region === 'ru' || region === 'ua' || region === 'kz');
      const sceneList = isCis ? CIS_SCENE_ARTISTS : GLOBAL_SCENE_ARTISTS;

      const userArtists = artistsParam
        ? artistsParam.split(/[,;|]/).map(a => a.trim()).filter(Boolean)
        : [];

      const seedArtists = [];
      const seenArtistNames = new Set();

      for (const art of userArtists) {
        if (seedArtists.length >= 3) break;
        const norm = art.toLowerCase();
        if (!seenArtistNames.has(norm)) {
          seenArtistNames.add(norm);
          seedArtists.push(art);
        }
      }

      const shuffledScene = [...sceneList].sort(() => Math.random() - 0.5);
      for (const rawArt of shuffledScene) {
        if (seedArtists.length >= 8) break;
        const art = rawArt.trim();
        const norm = art.toLowerCase();
        if (!seenArtistNames.has(norm)) {
          seenArtistNames.add(norm);
          seedArtists.push(art);
        }
      }

      const fetchPromises = seedArtists.map(async (art) => {
        const dzUrl = `https://api.deezer.com/search?q=artist:"${encodeURIComponent(art)}"&limit=4`;
        const dzPromise = httpGetJson(dzUrl, 4000)
          .then(async (res) => {
            if (!res?.data?.length) {
              return httpGetJson(`https://api.deezer.com/search?q=${encodeURIComponent(art)}&limit=4`, 4000).catch(() => null);
            }
            return res;
          })
          .catch(() => null);

        const ytmPromise = ytmusicSearch(art, 4).catch(() => []);

        const [dzRes, ytmRes] = await Promise.all([dzPromise, ytmPromise]);

        const dzTracks = (dzRes && Array.isArray(dzRes.data) ? dzRes.data : []).map(item => {
          const cover = item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '';
          return {
            id: item.id ? `dz-${item.id}` : '',
            title: item.title || 'Untitled',
            artist: item.artist?.name || art,
            thumbnail: cover,
            cover: cover,
            duration: Number(item.duration) || 0,
            platform: 'ytmusic',
            url: '',
            rank: item.rank
          };
        }).filter(t => t.title && (t.id || t.artist));

        const ytmTracks = (Array.isArray(ytmRes) ? ytmRes : []).map(item => ({
          id: item.id || '',
          title: item.title || 'Untitled',
          artist: item.artist || art,
          thumbnail: item.thumbnail || '',
          cover: item.thumbnail || '',
          duration: Number(item.duration) || 0,
          platform: 'ytmusic',
          url: item.url || (item.id ? `https://www.youtube.com/watch?v=${item.id}` : '')
        })).filter(t => t.title && (t.id || t.artist));

        return { dzTracks, ytmTracks };
      });

      const artistResults = await Promise.all(fetchPromises);

      const rawPool = [];
      for (let i = 0; i < 4; i++) {
        for (const res of artistResults) {
          if (res.dzTracks[i]) rawPool.push(res.dzTracks[i]);
          if (res.ytmTracks[i]) rawPool.push(res.ytmTracks[i]);
        }
      }

      const BAD_PATTERN = /шаман|shaman|газманов|любе|гимн|святая|патриот|матушка/i;
      const seenKeys = new Set();
      const artistCounts = new Map();
      const filtered = [];

      for (const track of rawPool) {
        if (!track || !track.title || track.title === 'Untitled' || track.title === 'untitled') continue;
        if (BAD_PATTERN.test(track.title) || BAD_PATTERN.test(track.artist)) continue;

        const normArtist = String(track.artist || '').trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        const normTitle = String(track.title || '').trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        const key = `${normArtist}::${normTitle}`;

        if (seenKeys.has(key)) continue;

        const count = artistCounts.get(normArtist) || 0;
        if (count >= 2) continue;

        seenKeys.add(key);
        artistCounts.set(normArtist, count + 1);
        filtered.push(track);
      }

      for (let i = filtered.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
      }

      let tracks = filtered.slice(0, 35);

      if (!tracks || tracks.length === 0) {
        try {
          const fallbackArtist = isCis ? 'Платина' : 'Playboi Carti';
          const ytmSongs = await ytmusicSearch(fallbackArtist, 16);
          const entries = Array.isArray(ytmSongs) ? ytmSongs : [];
          tracks = entries.map(item => ({
            id: item.id || '',
            title: item.title || 'Untitled',
            artist: item.artist || 'Unknown artist',
            thumbnail: item.thumbnail || '',
            cover: item.thumbnail || '',
            duration: Number(item.duration) || 0,
            platform: 'ytmusic',
            url: item.url || (item.id ? `https://www.youtube.com/watch?v=${item.id}` : '')
          })).filter(t => t.title && (t.id || t.artist));
        } catch (_) { tracks = []; }
      }

      tracks.forEach((track, idx) => {
        const listeners = getDeterministicListeners(track, idx, tracks.length);
        track.listeners = listeners;
        track.listenersText = formatListeners(listeners);
        if (!track.cover && track.thumbnail) track.cover = track.thumbnail;
        if (!track.thumbnail && track.cover) track.thumbnail = track.cover;
        if (!track.platform) track.platform = 'ytmusic';
      });

      hydrateSavedIdsOnTracks(tracks);
      enqueueShadowIdHydration(tracks, async (t) => {
        const q = `${t.artist || ''} - ${t.title || ''}`.trim();
        const hits = await ytmusicSearch(q, { limit: 1, timeoutMs: 2500, maxRetries: 0, fallback: false }).catch(() => []);
        return hits && hits[0] ? hits[0] : null;
      }, 8);

      if (tracks && tracks.length > 0) {
        serverTrendingCache[cacheKey] = { ts: Date.now(), tracks };
        boundMap(serverTrendingCache, 35);
      }
      return tracks || [];
    })().finally(() => {
      if (trendingInflight.get(cacheKey) === inflight) {
        trendingInflight.delete(cacheKey);
      }
    });
    trendingInflight.set(cacheKey, inflight);
  }

  const tracks = await inflight;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ success: true, tracks: tracks || [] }));
  return true;
}



async function handleHotPicks(req, res, parsedUrl) {
  const limit = Math.max(1, Math.min(25, parseInt(parsedUrl.query.limit || '12', 10) || 12));

  if (hotPicksCache.promise) {
    const outcome = await hotPicksCache.promise;
    res.writeHead(outcome.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(outcome.body.success ? {
      success: true,
      title: outcome.body.title,
      tracks: outcome.body.tracks.slice(0, limit)
    } : outcome.body));
    return true;
  }

  if (hotPicksCache.data && Date.now() < hotPicksCache.expires) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      title: hotPicksCache.data.title,
      tracks: hotPicksCache.data.tracks.slice(0, limit)
    }));
    return true;
  }

  let resolveLookup;
  const lookupPromise = new Promise(resolve => { resolveLookup = resolve; });
  hotPicksCache = { data: null, expires: 0, promise: lookupPromise };
  let outcome = null;
  const sendResponse = (status, body) => {
    outcome = { status, body };
    resolveLookup(outcome);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
    return true;
  };

  try {
    const data = await fetchItunesJson('https://api.deezer.com/chart/0/tracks?limit=40');
    const rawItems = (data && Array.isArray(data.data)) ? data.data : [];
    const candidates = rawItems
      .filter(item => item && item.title && item.artist && item.artist.name)
      .map(item => ({
        artist: item.artist.name,
        title: item.title,
        duration: Number(item.duration) || 0,
        isExplicit: Boolean(item.explicit_lyrics || item.explicit_content_lyrics === 1 || isTextExplicit(item.title))
      }));

    if (candidates.length === 0) {
      return sendResponse(200, { success: false });
    }

    const resolvedTracks = [];
    const seenIds = new Set();
    let cIdx = 0;

    const worker = async () => {
      while (cIdx < candidates.length && resolvedTracks.length < 12) {
        const c = candidates[cIdx++];
        if (!c) break;
        try {
          const track = await resolveCandidate(c);
          if (track && !seenIds.has(track.id)) {
            if (c.isExplicit) track.isExplicit = true;
            seenIds.add(track.id);
            if (resolvedTracks.length < 12) {
              resolvedTracks.push(track);
            }
          }
        } catch (_) {}
      }
    };

    await Promise.all([worker(), worker(), worker(), worker()]);

    if (resolvedTracks.length === 0) {
      return sendResponse(200, { success: false });
    }

    const title = 'Hot picks ' + new Date().getFullYear();
    hotPicksCache = {
      data: { title, tracks: resolvedTracks },
      expires: Date.now() + 60 * 60 * 1000
    };

    return sendResponse(200, {
      success: true,
      title,
      tracks: resolvedTracks
    });
  } catch (err) {
    return sendResponse(200, { success: false });
  } finally {
    if (!outcome) {
      outcome = { status: 200, body: { success: false } };
      resolveLookup(outcome);
    }
    if (hotPicksCache.promise === lookupPromise) {
      hotPicksCache = { data: null, expires: 0 };
    }
  }
}



module.exports = {
  initDiscoveryController,
  handleTopChart,
  handleTrending,
  handleHotPicks,
  serverCountryChartCache,
  serverTrendingCache
};
