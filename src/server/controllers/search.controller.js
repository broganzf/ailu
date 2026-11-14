"use strict";

const https = require('https');

let logger = console;
let fetch = globalThis.fetch;
let YTM_CLIENT_VERSION = "2.20250101.00.00";
let searchCache = new Map();
let cleanSearchResults = (t) => t;
let directYoutubeSearch = async () => [];
let isTextExplicit = () => false;
let refreshSoundCloudClientId = async () => "";
let refreshServerScClientId = async () => "";
let normalizeSoundCloudUrl = (u) => u;
let httpGetJson = async () => null;
let stripYoutubeTopic = (s) => s;
let findCachedFile = async () => null;
let prefetchTrack = async () => {};
let keepAliveHttpsAgent = null;
let ytArtistCache = new Map();

function initSearchController(deps) {
  if (deps.logger) logger = deps.logger;
  if (deps.fetch) fetch = deps.fetch;
  if (deps.YTM_CLIENT_VERSION) YTM_CLIENT_VERSION = deps.YTM_CLIENT_VERSION;
  if (deps.searchCache) searchCache = deps.searchCache;
  if (deps.cleanSearchResults) cleanSearchResults = deps.cleanSearchResults;
  if (deps.directYoutubeSearch) directYoutubeSearch = deps.directYoutubeSearch;
  if (deps.isTextExplicit) isTextExplicit = deps.isTextExplicit;
  if (deps.refreshSoundCloudClientId) refreshSoundCloudClientId = deps.refreshSoundCloudClientId;
  if (deps.refreshServerScClientId) refreshServerScClientId = deps.refreshServerScClientId;
  if (deps.normalizeSoundCloudUrl) normalizeSoundCloudUrl = deps.normalizeSoundCloudUrl;
  if (deps.httpGetJson) httpGetJson = deps.httpGetJson;
  if (deps.stripYoutubeTopic) stripYoutubeTopic = deps.stripYoutubeTopic;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.prefetchTrack) prefetchTrack = deps.prefetchTrack;
  if (deps.keepAliveHttpsAgent) keepAliveHttpsAgent = deps.keepAliveHttpsAgent;
  if (deps.ytArtistCache) ytArtistCache = deps.ytArtistCache;
}
const YTM_SONGS_PARAMS = 'EgWKAQIIAWoMEA4QChADEAQQCRAF';
let ytmFailUntil = 0;
let ytmFailCount = 0;

async function ytmSearchRequest(query, params = YTM_SONGS_PARAMS, attempt = 0, timeoutMs = 10000, maxRetries = 2) {
  const reqBody = {
    context: { client: { clientName: 'WEB_REMIX', clientVersion: YTM_CLIENT_VERSION, hl: 'en', gl: 'US' } },
    query
  };
  if (params) reqBody.params = params;
  const body = JSON.stringify(reqBody);

  if (typeof global.ailuSessionFetch === 'function') {
    return global.ailuSessionFetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': 'https://music.youtube.com',
        'Referer': 'https://music.youtube.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      },
      body,
      signal: AbortSignal.timeout(timeoutMs)
    }).then(r => {
      if (!r.ok) throw new Error('status ' + r.status);
      return r.json();
    });
  }

  return new Promise((resolve, reject) => {
    const doSessionFallback = () => {
      if (typeof global.ailuSessionFetch === 'function') {
        return global.ailuSessionFetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Origin': 'https://music.youtube.com',
            'Referer': 'https://music.youtube.com/',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
          },
          body,
          signal: AbortSignal.timeout(7000)
        }).then(r => r.json()).then(resolve).catch(reject);
      }
      return false;
    };

    const req = https.request({
      hostname: 'music.youtube.com',
      path: '/youtubei/v1/search?prettyPrint=false',
      method: 'POST',
      agent: attempt === 0 ? keepAliveHttpsAgent : false,
      family: 4,
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'Origin': 'https://music.youtube.com',
        'Referer': 'https://music.youtube.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
      }
    }, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        try { logger.log('warn', `ytmusic search status ${res.statusCode}`); } catch (_) {}
        res.resume();
        if (typeof global.ailuSessionFetch === 'function') {
          return doSessionFallback();
        }
        return reject(new Error(`ytmusic status ${res.statusCode}`));
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (err) {
          try { logger.log('warn', `ytmusic search parse error: ${err.message}`); } catch (_) {}
          if (typeof global.ailuSessionFetch === 'function') {
            return doSessionFallback();
          }
          reject(err);
        }
      });
    });
    let retryStarted = false;
    const retryOrReject = (err) => {
      if (retryStarted) return;
      retryStarted = true;
      if (attempt < maxRetries) {
        return resolve(ytmSearchRequest(query, params, attempt + 1, timeoutMs, maxRetries));
      }
      if (typeof global.ailuSessionFetch === 'function') {
        return doSessionFallback();
      }
      try { logger.log('warn', `ytmusic search error: ${err.message}`); } catch (_) {}
      reject(err);
    };
    req.on('timeout', () => {
      req.destroy();
      retryOrReject(new Error('The operation was aborted due to timeout'));
    });
    req.on('error', (err) => {
      if (/ECONNRESET|socket hang up|EPIPE|ETIMEDOUT/i.test(err && err.message || '')) {
        return retryOrReject(err);
      }
      if (typeof global.ailuSessionFetch === 'function') {
        return doSessionFallback();
      }
      try { logger.log('warn', `ytmusic search error: ${err.message}`); } catch (_) {}
      reject(err);
    });
    req.write(body);
    req.end();
  });
}

function parseYtmDuration(text) {
  if (!text || !/^\d+(:\d{1,2}){1,2}$/.test(text.trim())) return 0;
  return text.trim().split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0);
}

function parseYtmSongs(json) {
  const out = [];
  const tabs = (json && json.contents && json.contents.tabbedSearchResultsRenderer && json.contents.tabbedSearchResultsRenderer.tabs) || [];
  const sections = (tabs[0] && tabs[0].tabRenderer && tabs[0].tabRenderer.content && tabs[0].tabRenderer.content.sectionListRenderer && tabs[0].tabRenderer.content.sectionListRenderer.contents) || [];
  for (const section of sections) {
    const items = [];
    if (section && section.musicShelfRenderer && Array.isArray(section.musicShelfRenderer.contents)) {
      items.push(...section.musicShelfRenderer.contents);
    }
    if (section && section.itemSectionRenderer && Array.isArray(section.itemSectionRenderer.contents)) {
      items.push(...section.itemSectionRenderer.contents);
    }
    if (section && section.musicCardShelfRenderer && Array.isArray(section.musicCardShelfRenderer.contents)) {
      items.push(...section.musicCardShelfRenderer.contents);
    }
    for (const wrap of items) {
      const r = wrap && wrap.musicResponsiveListItemRenderer;
      if (!r) continue;
      const cols = r.flexColumns || [];
      const runsOf = (i) => (cols[i] && cols[i].musicResponsiveListItemFlexColumnRenderer && cols[i].musicResponsiveListItemFlexColumnRenderer.text && cols[i].musicResponsiveListItemFlexColumnRenderer.text.runs) || [];
      const overlay = r.overlay && r.overlay.musicItemThumbnailOverlayRenderer && r.overlay.musicItemThumbnailOverlayRenderer.content && r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer;
      const videoId = (r.playlistItemData && r.playlistItemData.videoId) || (overlay && overlay.playNavigationEndpoint && overlay.playNavigationEndpoint.watchEndpoint && overlay.playNavigationEndpoint.watchEndpoint.videoId);
      if (!videoId || !/^[\w-]{11}$/.test(videoId)) continue;

      const title = runsOf(0).map((x) => x.text).join('').trim();
      const segments = [];
      let cur = [];
      for (const run of runsOf(1)) {
        if (run.text === ' • ') { segments.push(cur.join('').trim()); cur = []; } else cur.push(run.text);
      }
      segments.push(cur.join('').trim());
      const clean = segments.filter((s) => s && !/^(song|video)$/i.test(s));
      let duration = 0;
      if (clean.length && parseYtmDuration(clean[clean.length - 1])) duration = parseYtmDuration(clean.pop());
      const artist = (clean[0] || '').replace(/\s*-\s*Topic$/i, '').trim();
      const album = clean[1] || '';

      const thumbs = (r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails) || [];
      let thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      thumbnail = thumbnail.replace(/=w\d+-h\d+[^&]*$/, '=w544-h544');

      const isExplicit = Boolean(
        (r.badges && r.badges.some((b) => {
          const badge = b.musicInlineBadgeRenderer;
          return badge && (
            badge.icon?.iconType === 'MUSIC_EXPLICIT_BADGE' ||
            /explicit|нецензурн|18\+/i.test(badge.accessibilityData?.accessibilityData?.label || '')
          );
        })) ||
        isTextExplicit(title) ||
        isTextExplicit(album)
      );

      if (!title || (duration && duration < 30)) continue;
      out.push({ id: videoId, title, artist: artist || 'Unknown Artist', album, duration, thumbnail, isExplicit });
    }
  }
  return out;
}

async function searchYtmTracks(query, limit = 16) {
  const cacheKey = `ytm_vibe:${limit}:${String(query || '').trim().toLowerCase()}`;
  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey);
  }
  try {
    const json = await ytmSearchRequest(query);
    const songs = parseYtmSongs(json).slice(0, limit);
    const tracks = songs.map(s => {
      ytArtistCache.set(s.id, s.artist);
      return {
        id: s.id,
        title: s.title,
        artist: s.artist,
        duration: s.duration || 180,
        thumbnail: s.thumbnail || `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${s.id}`,
        platform: 'youtube',
        isExplicit: !!s.isExplicit
      };
    });
    if (tracks.length > 0) {
      searchCache.set(cacheKey, tracks);
      setTimeout(() => { searchCache.delete(cacheKey); }, 300000);
    }
    return tracks;
  } catch (e) {
    try {
      const dy = await directYoutubeSearch(query, true);
      return (dy || []).slice(0, limit).map(t => ({
        ...t,
        platform: 'youtube'
      }));
    } catch (_) {
      return [];
    }
  }
}

function cleanTitleForMatching(t) {
  return (t || '')
    .toLowerCase()
    .replace(/\s*[\(\[][^\)\]]*(?:official|audio|video|lyrics|клип|трек|prod|feat|ft|slowed|reverb|remix)[^\)\]]*[\)\]]/gi, '')
    .replace(/[\(\)\[\]\{\}\-–—_\/\\\"\'ᐸ><,.:;!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fetchDeezerExplicitTitles(query) {
  return new Promise((resolve) => {
    const cleanQ = (query || '').replace(/\s*(official|audio|video|lyrics|клип|трек|slowed|reverb)\b/gi, '').trim();
    if (!cleanQ) return resolve([]);
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(cleanQ)}&limit=50`;
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 4000 }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(d);
          const list = [];
          if (json && Array.isArray(json.data)) {
            for (const t of json.data) {
              if (t && (t.explicit_lyrics || t.explicit_content_lyrics === 1 || t.explicit_content_lyrics)) {
                list.push({
                  title: t.title || '',
                  clean: cleanTitleForMatching(t.title),
                  artist: (t.artist && t.artist.name) || ''
                });
              }
            }
          }
          resolve(list);
        } catch (_) {
          resolve([]);
        }
      });
    }).on('error', () => resolve([]));
  });
}

async function fetchSoundCloudSearch(query, limit = 20) {
  try {
    let cid = await refreshSoundCloudClientId(false);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const sr = await fetch(`https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&limit=${limit}&client_id=${cid}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
        });
        if (sr.status === 401 || sr.status === 403) {
          cid = await refreshServerScClientId();
          continue;
        }
        if (sr.ok) {
          const sj = await sr.json();
          const col = (sj && Array.isArray(sj.collection)) ? sj.collection : [];
          const tracks = col.filter(t => t && t.id && t.title).map(t => {
            const rawThumb = t.artwork_url || (t.user && t.user.avatar_url) || '';
            const thumbnail = rawThumb ? rawThumb.replace('-large', '-t500x500') : '';
            return {
              id: String(t.id),
              title: t.title || 'untitled',
              artist: (t.user && (t.user.username || t.user.name)) || (t.publisher_metadata && t.publisher_metadata.artist) || 'unknown artist',
              duration: Math.round((t.duration || t.full_duration || 0) / 1000),
              thumbnail: thumbnail || rawThumb,
              url: normalizeSoundCloudUrl(t.permalink_url || ''),
              platform: 'soundcloud',
              isCached: false
            };
          });
          if (tracks.length > 0) return tracks;
        }
      } catch (_) {}
    }
  } catch (_) {}
  return [];
}

async function fetchMetadataSearchFallback(query, limit = 24) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const dzData = await httpGetJson('https://api.deezer.com/search?q=' + encodeURIComponent(q) + '&limit=' + limit, 5000);
    if (dzData && Array.isArray(dzData.data) && dzData.data.length > 0) {
      return dzData.data.filter(item => item && item.title).map(item => {
        const art = stripYoutubeTopic(item.artist?.name || 'Unknown Artist');
        const cover = item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '';
        return {
          id: 'dz_' + item.id,
          title: item.title,
          artist: art,
          album: item.album?.title || '',
          duration: Number(item.duration) || 180,
          thumbnail: cover,
          cover: cover,
          url: '',
          searchQuery: (art + ' - ' + item.title).trim(),
          platform: 'ytmusic',
          isExplicit: Boolean(item.explicit_lyrics || item.explicit_content_lyrics === 1)
        };
      });
    }
  } catch (_) {}
  try {
    const itData = await httpGetJson('https://itunes.apple.com/search?term=' + encodeURIComponent(q) + '&entity=song&limit=' + limit, 5000);
    if (itData && Array.isArray(itData.results) && itData.results.length > 0) {
      return itData.results.filter(item => item && item.trackName).map(item => {
        const art = item.artistName || 'Unknown Artist';
        const cover = (item.artworkUrl100 || '').replace('100x100', '600x600');
        return {
          id: 'it_' + item.trackId,
          title: item.trackName,
          artist: art,
          album: item.collectionName || '',
          duration: Math.round((item.trackTimeMillis || 180000) / 1000),
          thumbnail: cover,
          cover: cover,
          url: '',
          searchQuery: (art + ' - ' + item.trackName).trim(),
          platform: 'ytmusic',
          isExplicit: item.trackExplicitness === 'explicit'
        };
      });
    }
  } catch (_) {}
  return [];
}

async function ytmusicSearch(query, options = {}) {
  const limit = typeof options === 'number' ? options : (typeof options === 'object' && options?.limit) || 0;
  const timeoutMs = (typeof options === 'object' && options?.timeoutMs) || 10000;
  const maxRetries = (typeof options === 'object' && Number.isInteger(options?.maxRetries)) ? options.maxRetries : 2;
  const useFallback = typeof options === 'object' && options?.fallback !== false;
  let json;
  try {
    json = await ytmSearchRequest(query, YTM_SONGS_PARAMS, 0, timeoutMs, maxRetries);
  } catch (_) {
    if (!useFallback) return [];
    try {
      const fbTracks = await directYoutubeSearch(query, true).then(tracks => tracks || []);
      return limit > 0 ? fbTracks.slice(0, limit) : fbTracks;
    } catch (_) { return []; }
  }
  try {
    let songs = parseYtmSongs(json);
    if (songs && songs.length > 0) {
      if (limit > 0) songs = songs.slice(0, limit);
      return songs.map(s => {
        const artist = stripYoutubeTopic(s.artist);
        ytArtistCache.set(s.id, artist);
        return {
          id: s.id,
          title: s.title,
          artist: stripYoutubeTopic(artist),
          album: s.album,
          duration: s.duration || 180,
          thumbnail: s.thumbnail || `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`,
          url: `https://www.youtube.com/watch?v=${s.id}`,
          platform: 'youtube',
          isExplicit: !!s.isExplicit
        };
      });
    }
  } catch (_) {}
  if (!useFallback) return [];
  return [];
}

async function fetchAiluLibraryPool(qStr) {
  const [ytmTracks, scTracks] = await Promise.all([
    (async () => {
      let tracks = (await ytmusicSearch(qStr).catch(() => [])) || [];
      if (!tracks || tracks.length === 0) {
        tracks = (await directYoutubeSearch(qStr, false, 30).catch(() => [])) || [];
      }
      return tracks;
    })(),
    fetchSoundCloudSearch(qStr, 25).catch(() => []) || []
  ]);

  const ytmList = (Array.isArray(ytmTracks) ? ytmTracks : []).map(t => ({
    ...t,
    platform: t.platform === 'soundcloud' ? 'soundcloud' : 'ytmusic'
  }));
  const scList = (Array.isArray(scTracks) ? scTracks : []).map(t => ({
    ...t,
    platform: 'soundcloud'
  }));

  const combined = [];
  let yi = 0, si = 0;
  while (yi < ytmList.length || si < scList.length) {
    if (yi < ytmList.length) combined.push(ytmList[yi++]);
    if (yi < ytmList.length) combined.push(ytmList[yi++]);
    if (si < scList.length) combined.push(scList[si++]);
  }

  return cleanSearchResults(combined, qStr);
}

async function handleSearch(req, res, query, platform = 'ytmusic', limit = 12, offset = 0) {
  limit = Math.max(1, parseInt(limit, 10) || 12);
  offset = Math.max(0, parseInt(offset, 10) || 0);
  const qStr = String(query || '').trim();
  if (!qStr) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, tracks: [], hasMore: false }));
  }

  const poolCacheKey = `pool:${platform}:${qStr.toLowerCase()}`;
  let pool = searchCache.get(poolCacheKey);

  if (offset === 0 && (!pool || !Array.isArray(pool))) {
    if (platform === 'ailulibrary') {
      pool = await fetchAiluLibraryPool(qStr);
      const ailuCacheKey = `pool:ailulibrary:${qStr.toLowerCase()}`;
      searchCache.set(ailuCacheKey, pool);
      setTimeout(() => { searchCache.delete(ailuCacheKey); }, 300000);
      const sliced = pool.slice(0, limit);
      await Promise.all(sliced.map(async t => {
        if (t.isCached === undefined && t.id) {
          t.isCached = !!(await findCachedFile(t.id));
        }
      }));
      if (sliced[0] && sliced[0].url) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube').catch(() => {});
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        tracks: sliced,
        hasMore: limit < pool.length
      }));
    }

    if (platform === 'soundcloud') {
      pool = (await fetchSoundCloudSearch(qStr, 40).catch(() => [])) || [];
      pool = cleanSearchResults(pool, qStr);
      searchCache.set(poolCacheKey, pool);
      setTimeout(() => { searchCache.delete(poolCacheKey); }, 300000);
      const sliced = pool.slice(0, limit);
      await Promise.all(sliced.map(async t => {
        if (t.isCached === undefined && t.id) {
          t.isCached = !!(await findCachedFile(t.id));
        }
      }));
      if (sliced[0] && sliced[0].url) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'soundcloud').catch(() => {});
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        tracks: sliced,
        hasMore: limit < pool.length
      }));
    }

    if (platform === 'youtube') {
      pool = (await directYoutubeSearch(qStr, false, 40).catch(() => [])) || [];
      pool = cleanSearchResults(pool, qStr);
      if (pool.length === 0) {
        pool = await fetchMetadataSearchFallback(qStr, 30);
      }
      searchCache.set(poolCacheKey, pool);
      setTimeout(() => { searchCache.delete(poolCacheKey); }, 300000);
      const sliced = pool.slice(0, limit);
      await Promise.all(sliced.map(async t => {
        if (t.isCached === undefined && t.id) {
          t.isCached = !!(await findCachedFile(t.id));
        }
      }));
      if (sliced[0] && sliced[0].url) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube').catch(() => {});
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        tracks: sliced,
        hasMore: limit < pool.length
      }));
    }

    if (platform === 'ytmusic') {
      const ytmTracks = (await ytmusicSearch(qStr).catch(() => [])) || [];
      if (ytmTracks.length > 0) {
        pool = [...ytmTracks];
      } else {
        pool = (await directYoutubeSearch(qStr, false, 40).catch(() => [])) || [];
      }
      pool = cleanSearchResults(pool, qStr);
      if (pool.length === 0) {
        pool = await fetchMetadataSearchFallback(qStr, 30);
      }
      searchCache.set(poolCacheKey, pool);
      setTimeout(() => { searchCache.delete(poolCacheKey); }, 300000);
      const sliced = pool.slice(0, limit);
      await Promise.all(sliced.map(async t => {
        if (t.isCached === undefined && t.id) {
          t.isCached = !!(await findCachedFile(t.id));
        }
      }));
      if (sliced[0] && sliced[0].url) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube').catch(() => {});
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        tracks: sliced,
        hasMore: limit < pool.length
      }));
    }
  }

  if (!pool || !Array.isArray(pool)) {
    if (platform === 'ailulibrary') {
      pool = await fetchAiluLibraryPool(qStr);
    } else if (platform === 'soundcloud') {
      pool = (await fetchSoundCloudSearch(qStr, 40).catch(() => [])) || [];
    } else if (platform === 'youtube') {
      pool = (await directYoutubeSearch(qStr, false, 40).catch(() => [])) || [];
    } else {
      const ytmTracks = (await ytmusicSearch(qStr).catch(() => [])) || [];
      if (ytmTracks.length > 0) {
        pool = [...ytmTracks];
      } else {
        pool = (await directYoutubeSearch(qStr, false, 40).catch(() => [])) || [];
      }
    }
    if (platform !== 'ailulibrary') {
      pool = cleanSearchResults(pool, qStr);
      if ((platform === 'ytmusic' || platform === 'youtube') && pool.length === 0) {
        pool = await fetchMetadataSearchFallback(qStr, 30);
      }
    }
    searchCache.set(poolCacheKey, pool);
    setTimeout(() => { searchCache.delete(poolCacheKey); }, 300000);
  }

  const sliced = pool.slice(offset, offset + limit);
  await Promise.all(sliced.map(async t => {
    if (t.isCached === undefined && t.id) {
      t.isCached = !!(await findCachedFile(t.id));
    }
  }));

  if (offset === 0 && sliced[0] && sliced[0].url) {
    prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube').catch(() => {});
  }

  const result = {
    success: true,
    tracks: sliced,
    hasMore: (offset + limit) < pool.length
  };
  res.writeHead(200, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify(result));
}

module.exports = {
  initSearchController,
  ytmSearchRequest,
  parseYtmDuration,
  parseYtmSongs,
  searchYtmTracks,
  cleanTitleForMatching,
  fetchDeezerExplicitTitles,
  fetchSoundCloudSearch,
  fetchMetadataSearchFallback,
  ytmusicSearch,
  fetchAiluLibraryPool,
  handleSearch
};
