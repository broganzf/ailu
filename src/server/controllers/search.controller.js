"use strict";

const https = require('https');
const { foldStylizedText, foldSearchTokens } = require('../../shared/search-text');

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
let fetchYoutubePlaylistDirect = async () => ({ name: 'Playlist', cover: '', tracks: [] });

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
  if (deps.fetchYoutubePlaylistDirect) fetchYoutubePlaylistDirect = deps.fetchYoutubePlaylistDirect;
}
const YTM_SONGS_PARAMS = 'EgWKAQIIAWoMEA4QChADEAQQCRAF';
const YTM_ARTISTS_PARAMS = 'EgWKAQIgAWoMEA4QChADEAQQCRAF';
const YTM_PLAYLISTS_PARAMS = 'EgWKAQIoAWoMEA4QChADEAQQCRAF';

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
        album: s.album || '',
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
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 4000 }, (res) => {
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
    });
    req.on('timeout', () => { req.destroy(); resolve([]); });
    req.on('error', () => resolve([]));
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
  const scPromise = fetchSoundCloudSearch(qStr, 20).catch(() => []);
  let ytmTracks = (await ytmusicSearch(qStr).catch(() => [])) || [];
  if (!ytmTracks || ytmTracks.length === 0) {
    ytmTracks = (await directYoutubeSearch(qStr, false, 30).catch(() => [])) || [];
  }

  let scTracks = [];
  if (ytmTracks.length > 0) {
    let scGuardTimer = null;
    scTracks = await Promise.race([
      scPromise,
      new Promise((resolve) => {
        scGuardTimer = setTimeout(() => resolve([]), 900);
        if (scGuardTimer && typeof scGuardTimer.unref === 'function') scGuardTimer.unref();
      })
    ]);
    if (scGuardTimer) clearTimeout(scGuardTimer);
  } else {
    scTracks = (await scPromise) || [];
  }

  const ytmList = (Array.isArray(ytmTracks) ? ytmTracks : []).map(t => ({
    ...t,
    platform: t.platform === 'soundcloud' ? 'soundcloud' : 'ytmusic'
  }));
  const scList = (Array.isArray(scTracks) ? scTracks : []).map(t => ({
    ...t,
    platform: 'soundcloud'
  }));

  return cleanSearchResults(ytmList.concat(scList), qStr);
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
      if (sliced[0] && (sliced[0].url || sliced[0].id)) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube', 'medium', sliced[0].title, sliced[0].artist).catch(() => {});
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
      if (sliced[0] && (sliced[0].url || sliced[0].id)) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'soundcloud', 'medium', sliced[0].title, sliced[0].artist).catch(() => {});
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
      if (sliced[0] && (sliced[0].url || sliced[0].id)) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube', 'medium', sliced[0].title, sliced[0].artist).catch(() => {});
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
      if (sliced[0] && (sliced[0].url || sliced[0].id)) {
        prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube', 'medium', sliced[0].title, sliced[0].artist).catch(() => {});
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

  if (offset === 0 && sliced[0] && (sliced[0].url || sliced[0].id)) {
    prefetchTrack(sliced[0].url, sliced[0].id, sliced[0].platform || 'youtube', 'medium', sliced[0].title, sliced[0].artist).catch(() => {});
  }

  const result = {
    success: true,
    tracks: sliced,
    hasMore: (offset + limit) < pool.length
  };
  res.writeHead(200, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify(result));
}

function setCachedSearchEntry(key, value, ttlMs = 300000) {
  searchCache.set(key, value);
  const timer = setTimeout(() => { searchCache.delete(key); }, ttlMs);
  if (timer && typeof timer.unref === 'function') timer.unref();
}

function ytmJsonPost(apiPath, payloadObj, timeoutMs = 2000) {
  const body = JSON.stringify(payloadObj);
  if (typeof global.ailuSessionFetch === 'function') {
    return global.ailuSessionFetch(`https://music.youtube.com${apiPath}`, {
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
    const req = https.request({
      hostname: 'music.youtube.com',
      path: apiPath,
      method: 'POST',
      agent: keepAliveHttpsAgent || false,
      family: 4,
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'Origin': 'https://music.youtube.com',
        'Referer': 'https://music.youtube.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      }
    }, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`ytmusic status ${res.statusCode}`));
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); } catch (err) { reject(err); }
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function parseYtmPlaylists(json) {
  const out = [];
  const tabs = (json && json.contents && json.contents.tabbedSearchResultsRenderer && json.contents.tabbedSearchResultsRenderer.tabs) || [];
  const sections = (tabs[0] && tabs[0].tabRenderer && tabs[0].tabRenderer.content && tabs[0].tabRenderer.content.sectionListRenderer && tabs[0].tabRenderer.content.sectionListRenderer.contents) || [];
  for (const section of sections) {
    const items = (section && section.musicShelfRenderer && section.musicShelfRenderer.contents) || [];
    for (const wrap of items) {
      const r = wrap && wrap.musicResponsiveListItemRenderer;
      if (!r) continue;
      const browseId = r.navigationEndpoint && r.navigationEndpoint.browseEndpoint && r.navigationEndpoint.browseEndpoint.browseId;
      if (!browseId) continue;
      const listId = browseId.startsWith('VL') ? browseId.slice(2) : browseId;
      const cols = r.flexColumns || [];
      const runsOf = (i) => (cols[i] && cols[i].musicResponsiveListItemFlexColumnRenderer && cols[i].musicResponsiveListItemFlexColumnRenderer.text && cols[i].musicResponsiveListItemFlexColumnRenderer.text.runs) || [];
      const title = runsOf(0).map(x => x.text).join('').trim();
      const metaText = runsOf(1).map(x => x.text).join('').trim();
      if (!title) continue;
      const parts = metaText.split(' • ').map(s => s.trim()).filter(Boolean);
      const author = parts.find(p => !/playlist|songs?|tracks?|views?/i.test(p)) || 'YouTube Music';
      const countMatch = metaText.match(/(\d+)\s+(?:songs?|tracks?|videos?)/i);
      const trackCount = countMatch ? parseInt(countMatch[1], 10) : 0;
      const thumbs = (r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails) || [];
      let cover = thumbs.length ? thumbs[thumbs.length - 1].url : '';
      if (cover) cover = cover.replace(/=w\d+-h\d+[^&]*$/, '=w544-h544');
      out.push({
        id: 'ytpl_' + listId,
        title,
        author,
        trackCount,
        cover,
        url: `https://music.youtube.com/playlist?list=${encodeURIComponent(listId)}`,
        source: 'ytmusic'
      });
    }
  }
  return out;
}

async function ytmusicPlaylistSearch(query, limit = 10) {
  const q = String(query || '').trim();
  if (!q) return [];
  try {
    const json = await ytmSearchRequest(q, YTM_PLAYLISTS_PARAMS, 0, 2500, 0);
    return parseYtmPlaylists(json).slice(0, limit);
  } catch (_) {
    return [];
  }
}

async function handleSearchSuggest(req, res, parsedUrl) {
  const q = String((parsedUrl.query && parsedUrl.query.q) || '').trim();
  if (!q) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, suggestions: [], entities: [] }));
  }
  const cacheKey = `suggest:${q.toLowerCase()}`;
  if (searchCache.has(cacheKey)) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(searchCache.get(cacheKey)));
  }

  const suggestions = [];
  const entities = [];
  const seenQueries = new Set();

  try {
    const json = await ytmJsonPost('/youtubei/v1/music/get_search_suggestions?prettyPrint=false', {
      context: { client: { clientName: 'WEB_REMIX', clientVersion: YTM_CLIENT_VERSION, hl: 'en', gl: 'US' } },
      input: q
    }, 1500);

    const sections = (json && Array.isArray(json.contents)) ? json.contents : [];
    for (const secWrap of sections) {
      const sec = secWrap && secWrap.searchSuggestionsSectionRenderer;
      const items = (sec && Array.isArray(sec.contents)) ? sec.contents : [];
      for (const item of items) {
        if (item.searchSuggestionRenderer) {
          const sr = item.searchSuggestionRenderer;
          const text = (sr.navigationEndpoint && sr.navigationEndpoint.searchEndpoint && sr.navigationEndpoint.searchEndpoint.query)
            || ((sr.suggestion && Array.isArray(sr.suggestion.runs)) ? sr.suggestion.runs.map(r => r.text).join('') : '');
          const clean = String(text || '').trim();
          const norm = clean.toLowerCase();
          if (clean && !seenQueries.has(norm) && suggestions.length < 6) {
            seenQueries.add(norm);
            suggestions.push(clean);
          }
        } else if (item.musicResponsiveListItemRenderer && entities.length < 4) {
          const r = item.musicResponsiveListItemRenderer;
          const cols = r.flexColumns || [];
          const runsOf = (i) => (cols[i] && cols[i].musicResponsiveListItemFlexColumnRenderer && cols[i].musicResponsiveListItemFlexColumnRenderer.text && cols[i].musicResponsiveListItemFlexColumnRenderer.text.runs) || [];
          const title = runsOf(0).map(x => x.text).join('').trim();
          const subRaw = runsOf(1).map(x => x.text).join('').trim();
          if (!title) continue;
          const thumbs = (r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails) || [];
          let thumb = thumbs.length ? thumbs[thumbs.length - 1].url : '';
          if (thumb) thumb = thumb.replace(/=w\d+-h\d+[^&]*$/, '=w226-h226');
          const overlay = r.overlay && r.overlay.musicItemThumbnailOverlayRenderer && r.overlay.musicItemThumbnailOverlayRenderer.content && r.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer;
          const videoId = (r.playlistItemData && r.playlistItemData.videoId)
            || (overlay && overlay.playNavigationEndpoint && overlay.playNavigationEndpoint.watchEndpoint && overlay.playNavigationEndpoint.watchEndpoint.videoId)
            || (r.navigationEndpoint && r.navigationEndpoint.watchEndpoint && r.navigationEndpoint.watchEndpoint.videoId);
          const browseId = r.navigationEndpoint && r.navigationEndpoint.browseEndpoint && r.navigationEndpoint.browseEndpoint.browseId;
          const isArtist = Boolean((!videoId && /^UC/i.test(browseId || '')) || /^artist\b/i.test(subRaw));
          if (videoId && /^[\w-]{11}$/.test(videoId)) {
            const parts = subRaw.split(' • ').map(s => s.trim()).filter(s => s && !/^(song|video)$/i.test(s));
            entities.push({
              kind: 'track',
              title,
              subtitle: stripYoutubeTopic(parts[0] || ''),
              thumb: thumb || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              track: {
                id: videoId,
                title,
                artist: stripYoutubeTopic(parts[0] || 'Unknown Artist'),
                album: parts[1] || '',
                duration: 0,
                thumbnail: thumb || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                url: `https://www.youtube.com/watch?v=${videoId}`,
                platform: 'ytmusic'
              }
            });
          } else if (isArtist) {
            entities.push({
              kind: 'artist',
              title: stripYoutubeTopic(title),
              subtitle: subRaw || 'Artist',
              thumb
            });
          }
        }
      }
    }
  } catch (_) {
    try {
      const gData = await httpGetJson(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`, 1200);
      if (Array.isArray(gData) && Array.isArray(gData[1])) {
        for (const s of gData[1]) {
          const clean = String(s || '').trim();
          const norm = clean.toLowerCase();
          if (clean && !seenQueries.has(norm) && suggestions.length < 6) {
            seenQueries.add(norm);
            suggestions.push(clean);
          }
        }
      }
    } catch (__) {}
  }

  const payload = { success: true, suggestions, entities };
  if (suggestions.length > 0 || entities.length > 0) {
    setCachedSearchEntry(cacheKey, payload, 300000);
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify(payload));
}

function parseYtmArtists(json) {
  const out = [];
  const tabs = (json && json.contents && json.contents.tabbedSearchResultsRenderer && json.contents.tabbedSearchResultsRenderer.tabs) || [];
  const sections = (tabs[0] && tabs[0].tabRenderer && tabs[0].tabRenderer.content && tabs[0].tabRenderer.content.sectionListRenderer && tabs[0].tabRenderer.content.sectionListRenderer.contents) || [];
  for (const section of sections) {
    const items = (section && section.musicShelfRenderer && section.musicShelfRenderer.contents) || [];
    for (const wrap of items) {
      const r = wrap && wrap.musicResponsiveListItemRenderer;
      if (!r) continue;
      const cols = r.flexColumns || [];
      const runsOf = (i) => (cols[i] && cols[i].musicResponsiveListItemFlexColumnRenderer && cols[i].musicResponsiveListItemFlexColumnRenderer.text && cols[i].musicResponsiveListItemFlexColumnRenderer.text.runs) || [];
      const name = stripYoutubeTopic(runsOf(0).map(x => x.text).join('').trim());
      if (!name) continue;
      const subText = runsOf(1).map(x => x.text).join('').trim();
      const subParts = subText.split(' • ').map(s => s.trim()).filter(s => s && !/^artist$/i.test(s));
      const thumbs = (r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails) || [];
      let avatar = thumbs.length ? thumbs[thumbs.length - 1].url : '';
      if (avatar) avatar = avatar.replace(/=w\d+-h\d+[^&]*$/, '=w544-h544');
      const isVerified = Boolean(r.badges && r.badges.some(b => /CHECK_CIRCLE|VERIFIED|OFFICIAL_ARTIST/i.test(b?.musicInlineBadgeRenderer?.icon?.iconType || '')));
      out.push({
        name,
        avatar,
        subscribers: subParts[0] || '',
        fans: 0,
        isVerified
      });
    }
  }
  return out;
}

async function handleArtistSearch(req, res, parsedUrl) {
  const q = String((parsedUrl.query && parsedUrl.query.q) || '').trim();
  const limit = Math.min(16, Math.max(1, parseInt((parsedUrl.query && parsedUrl.query.limit) || '8', 10) || 8));
  if (!q) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, artists: [] }));
  }
  const cacheKey = `artists:${limit}:${q.toLowerCase()}`;
  if (searchCache.has(cacheKey)) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(searchCache.get(cacheKey)));
  }

  const [ytmJson, dzData] = await Promise.all([
    ytmSearchRequest(q, YTM_ARTISTS_PARAMS, 0, 2200, 0).catch(() => null),
    httpGetJson(`https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=${limit}`, 2000).catch(() => null)
  ]);

  const ytmArtists = ytmJson ? parseYtmArtists(ytmJson) : [];
  const dzArtists = (dzData && Array.isArray(dzData.data)) ? dzData.data.map(a => ({
    name: stripYoutubeTopic(a.name || ''),
    avatar: a.picture_xl || a.picture_big || a.picture_medium || '',
    subscribers: a.nb_fan ? `${Number(a.nb_fan).toLocaleString()} listeners` : '',
    fans: Number(a.nb_fan) || 0,
    isVerified: Number(a.nb_fan) >= 15000
  })).filter(a => a.name) : [];

  const byKey = new Map();
  for (const item of ytmArtists.concat(dzArtists)) {
    const key = foldStylizedText(item.name);
    if (!key) continue;
    if (!byKey.has(key)) {
      byKey.set(key, Object.assign({}, item));
    } else {
      const cur = byKey.get(key);
      if (!cur.avatar && item.avatar) cur.avatar = item.avatar;
      if (!cur.fans && item.fans) cur.fans = item.fans;
      if (!cur.subscribers && item.subscribers) cur.subscribers = item.subscribers;
      if (item.isVerified) cur.isVerified = true;
    }
  }

  const qFold = foldStylizedText(q);
  const qTokens = foldSearchTokens(q, 2);
  const ranked = Array.from(byKey.values())
    .map((a, idx) => {
      const nFold = foldStylizedText(a.name);
      let s = 0;
      if (nFold === qFold) s += 120;
      else if (nFold.startsWith(qFold) || qFold.startsWith(nFold)) s += 65;
      for (const tok of qTokens) {
        if (nFold.includes(tok)) s += 20;
      }
      if (a.isVerified) s += 10;
      return { a, s, idx };
    })
    .filter(x => x.s > 0 || x.idx < 4)
    .sort((x, y) => y.s - x.s || x.idx - y.idx)
    .slice(0, limit)
    .map(x => x.a);

  const payload = { success: true, artists: ranked };
  if (ranked.length > 0) setCachedSearchEntry(cacheKey, payload, 600000);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify(payload));
}

function extractMatchingLyricLine(plainLyrics, query) {
  if (!plainLyrics || typeof plainLyrics !== 'string') return '';
  const qTokens = foldSearchTokens(query, 2);
  const qFolded = foldStylizedText(query);
  const lines = plainLyrics.split(/\r?\n/).map(l => l.replace(/^\s*\[[^\]]+\]\s*/g, '').trim()).filter(Boolean);
  let bestLine = '';
  let bestScore = 0;
  for (const line of lines) {
    const lFold = foldStylizedText(line);
    if (!lFold) continue;
    let s = 0;
    if (qFolded && lFold.includes(qFolded)) s += 80;
    for (const tok of qTokens) {
      if (lFold.includes(tok)) s += 15;
    }
    if (s > bestScore) {
      bestScore = s;
      bestLine = line;
    }
  }
  const chosen = bestLine || lines[0] || '';
  return chosen.length > 120 ? (chosen.slice(0, 117).trim() + '...') : chosen;
}

async function handleLyricsSnippetSearch(req, res, parsedUrl) {
  let q = String((parsedUrl.query && parsedUrl.query.q) || '').trim();
  q = q.replace(/^lyrics\s*:\s*/i, '').replace(/^["“”']+|["“”']+$/g, '').trim();
  const limit = Math.min(16, Math.max(1, parseInt((parsedUrl.query && parsedUrl.query.limit) || '8', 10) || 8));
  if (!q) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, tracks: [] }));
  }
  const cacheKey = `lyrics_q:${limit}:${q.toLowerCase()}`;
  if (searchCache.has(cacheKey)) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(searchCache.get(cacheKey)));
  }

  const geniusHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };
  const [lrcData, geniusData] = await Promise.all([
    httpGetJson(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, 3200).catch(() => null),
    httpGetJson(`https://genius.com/api/search/lyric?q=${encodeURIComponent(q)}`, 3200, geniusHeaders).catch(() => null)
  ]);

  const candidates = [];
  const seenKeys = new Set();

  const geniusSections = (geniusData && geniusData.response && Array.isArray(geniusData.response.sections))
    ? geniusData.response.sections
    : [];
  const geniusCoverByKey = new Map();
  for (const sec of geniusSections) {
    const hits = Array.isArray(sec && sec.hits) ? sec.hits : [];
    for (const h of hits) {
      const r = h && h.result;
      if (!r || !r.title) continue;
      const artist = stripYoutubeTopic((r.primary_artist && r.primary_artist.name) || r.artist_names || 'Unknown Artist');
      const title = String(r.title).trim();
      const key = `${foldStylizedText(artist)}::${foldStylizedText(title)}`;
      const cover = r.song_art_image_thumbnail_url || r.song_art_image_url || r.header_image_thumbnail_url || '';
      if (cover && !geniusCoverByKey.has(key)) geniusCoverByKey.set(key, cover);
      const rawSnippet = (Array.isArray(h.highlights) && h.highlights[0] && h.highlights[0].value)
        ? String(h.highlights[0].value).replace(/\s+/g, ' ').trim()
        : '';
      const matchedLyric = rawSnippet.length > 120 ? (rawSnippet.slice(0, 117).trim() + '...') : rawSnippet;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        candidates.push({
          id: 'lyr_g_' + String(r.id || candidates.length),
          title,
          artist,
          album: (r.album && r.album.name) || '',
          duration: 0,
          thumbnail: cover,
          cover,
          url: '',
          searchQuery: `${artist} - ${title}`,
          platform: 'ytmusic',
          matchedLyric
        });
      }
    }
  }

  if (Array.isArray(lrcData)) {
    for (const item of lrcData) {
      if (!item || !(item.trackName || item.name)) continue;
      const title = String(item.trackName || item.name).trim();
      const artist = stripYoutubeTopic(item.artistName || 'Unknown Artist');
      const key = `${foldStylizedText(artist)}::${foldStylizedText(title)}`;
      const snippet = extractMatchingLyricLine(item.plainLyrics || item.syncedLyrics || '', q);
      if (seenKeys.has(key)) {
        const existing = candidates.find(c => `${foldStylizedText(c.artist)}::${foldStylizedText(c.title)}` === key);
        if (existing) {
          if (!existing.duration && item.duration) existing.duration = Math.round(Number(item.duration) || 0);
          if (!existing.album && item.albumName) existing.album = String(item.albumName).trim();
          if (!existing.matchedLyric && snippet) existing.matchedLyric = snippet;
        }
        continue;
      }
      seenKeys.add(key);
      const cover = geniusCoverByKey.get(key) || '';
      candidates.push({
        id: 'lyr_l_' + String(item.id || candidates.length),
        title,
        artist,
        album: String(item.albumName || '').trim(),
        duration: Math.round(Number(item.duration) || 0),
        thumbnail: cover,
        cover,
        url: '',
        searchQuery: `${artist} - ${title}`,
        platform: 'ytmusic',
        matchedLyric: snippet
      });
    }
  }

  const finalTracks = candidates.slice(0, limit);
  await Promise.all(finalTracks.map(async (tr) => {
    if (tr.thumbnail) return;
    try {
      const it = await httpGetJson(`https://itunes.apple.com/search?term=${encodeURIComponent(tr.artist + ' ' + tr.title)}&entity=song&limit=1`, 1800);
      const hit = it && Array.isArray(it.results) && it.results[0];
      if (hit && hit.artworkUrl100) {
        const hi = hit.artworkUrl100.replace('100x100', '600x600');
        tr.thumbnail = hi;
        tr.cover = hi;
        if (!tr.duration && hit.trackTimeMillis) tr.duration = Math.round(hit.trackTimeMillis / 1000);
        if (!tr.album && hit.collectionName) tr.album = hit.collectionName;
      }
    } catch (_) {}
  }));

  const payload = { success: true, tracks: finalTracks };
  if (finalTracks.length > 0) setCachedSearchEntry(cacheKey, payload, 600000);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify(payload));
}

function fetchSpotifyEmbedEntity(type, entityId) {
  return new Promise((resolve) => {
    const req = https.get(`https://open.spotify.com/embed/${encodeURIComponent(type)}/${encodeURIComponent(entityId)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html'
      },
      timeout: 5000
    }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return resolve(null); }
      let html = '';
      res.setEncoding('utf8');
      res.on('data', c => { html += c; });
      res.on('end', () => {
        try {
          const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
          if (!m) return resolve(null);
          const data = JSON.parse(m[1]);
          resolve(data?.props?.pageProps?.state?.data?.entity || null);
        } catch (_) {
          resolve(null);
        }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}

async function handleResolveSearchUrl(req, res, parsedUrl) {
  let rawUrl = String((parsedUrl.query && parsedUrl.query.url) || '').trim();
  if (!rawUrl) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, error: 'Missing URL' }));
  }

  const spUriMatch = rawUrl.match(/^spotify:(track|album|playlist|artist):([A-Za-z0-9]{22})$/i);
  if (spUriMatch) {
    rawUrl = `https://open.spotify.com/${spUriMatch[1].toLowerCase()}/${spUriMatch[2]}`;
  }

  let u;
  try {
    u = new URL(rawUrl);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, error: 'Invalid URL' }));
  }

  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, error: 'Unsupported protocol' }));
  }

  const host = (u.hostname || '').toLowerCase();

  try {
    // 1. Spotify Track / Album / Playlist / Artist
    if (host === 'open.spotify.com' || host.endsWith('.spotify.com')) {
      const spMatch = u.pathname.match(/\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|artist)\/([A-Za-z0-9]{22})/i);
      if (spMatch) {
        const spType = spMatch[1].toLowerCase();
        const spId = spMatch[2];
        if (spType === 'playlist') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            success: true,
            kind: 'playlist_url',
            url: `https://open.spotify.com/playlist/${spId}`
          }));
        }
        if (spType === 'artist') {
          const oe = await httpGetJson(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/artist/${spId}`)}`, 4000).catch(() => null);
          if (oe && oe.title) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ success: true, kind: 'artist', artistName: String(oe.title).trim(), thumb: oe.thumbnail_url || '' }));
          }
        }
        if (spType === 'track') {
          const entity = await fetchSpotifyEmbedEntity('track', spId);
          if (entity && (entity.title || entity.name)) {
            const title = String(entity.title || entity.name).trim();
            const artist = String(
              entity.subtitle ||
              (Array.isArray(entity.artists) ? entity.artists.map(a => a.name || a.title).filter(Boolean).join(', ') : '') ||
              'Unknown Artist'
            ).trim();
            const sources = entity.visualIdentity?.image || entity.coverArt?.sources || [];
            const cover = (Array.isArray(sources) && sources.length ? sources[sources.length - 1].url : '') || entity.image || '';
            const durMs = entity.duration || entity.duration_ms || 0;
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({
              success: true,
              kind: 'track',
              track: {
                id: 'sp_' + spId,
                spotifyId: spId,
                title,
                artist,
                album: '',
                duration: durMs > 1000 ? Math.round(durMs / 1000) : Math.round(Number(durMs) || 0),
                thumbnail: cover,
                cover,
                url: '',
                searchQuery: `${artist} - ${title}`,
                platform: 'ytmusic'
              }
            }));
          }
        }
        if (spType === 'album') {
          const entity = await fetchSpotifyEmbedEntity('album', spId);
          if (entity && (entity.name || entity.title)) {
            const albumTitle = String(entity.name || entity.title).trim();
            const albumArtist = String(entity.subtitle || 'Unknown Artist').trim();
            const sources = entity.visualIdentity?.image || entity.coverArt?.sources || [];
            const cover = (Array.isArray(sources) && sources.length ? sources[sources.length - 1].url : '') || entity.image || '';
            const trackList = Array.isArray(entity.trackList) ? entity.trackList : [];
            const tracks = trackList.map((t, idx) => ({
              no: idx + 1,
              title: String(t.title || t.name || '').trim(),
              artist: String(t.subtitle || albumArtist).trim(),
              durationMs: Number(t.duration) || 0,
              thumbnail: cover
            })).filter(t => t.title);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({
              success: true,
              kind: 'album',
              album: {
                id: 'spalb_' + spId,
                title: albumTitle,
                artist: albumArtist,
                cover,
                trackCount: tracks.length,
                tracks
              }
            }));
          }
        }
      }
    }

    // 2. YouTube / YouTube Music Video or Playlist
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'music.youtube.com' || host === 'youtu.be' || host === 'm.youtube.com') {
      const videoId = host === 'youtu.be'
        ? (u.pathname.replace(/^\/+/, '').split('/')[0] || '')
        : (u.searchParams.get('v') || (u.pathname.match(/^\/shorts\/([\w-]{11})/) || [])[1] || '');
      const listId = u.searchParams.get('list') || '';
      if (listId && (!videoId || u.pathname.includes('/playlist'))) {
        const pl = await fetchYoutubePlaylistDirect(listId, host.includes('music.') ? 'ytmusic' : 'youtube');
        if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            success: true,
            kind: 'playlist',
            playlist: {
              id: 'ytpl_' + listId,
              title: pl.name || 'YouTube Playlist',
              author: 'YouTube',
              cover: pl.cover || '',
              trackCount: pl.tracks.length,
              tracks: pl.tracks,
              url: u.toString()
            }
          }));
        }
      }
      if (videoId && /^[\w-]{11}$/.test(videoId)) {
        const oe = await httpGetJson(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`, 3500).catch(() => null);
        const title = String((oe && oe.title) || 'YouTube Track').trim();
        const artist = stripYoutubeTopic(String((oe && oe.author_name) || 'YouTube').trim());
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          success: true,
          kind: 'track',
          track: {
            id: videoId,
            title,
            artist,
            duration: 0,
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${videoId}`,
            platform: host.includes('music.') ? 'ytmusic' : 'youtube'
          }
        }));
      }
    }

    // 3. SoundCloud Track or Set
    if (host === 'soundcloud.com' || host === 'www.soundcloud.com' || host.endsWith('.soundcloud.com')) {
      if (/\/sets\//i.test(u.pathname)) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: true, kind: 'playlist_url', url: u.toString() }));
      }
      const cid = await refreshSoundCloudClientId(false);
      if (cid) {
        const scRes = await fetch(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(u.toString())}&client_id=${cid}`, {
          headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        if (scRes.ok) {
          const item = await scRes.json();
          if (item && item.kind === 'track' && item.id) {
            const rawThumb = item.artwork_url || (item.user && item.user.avatar_url) || '';
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({
              success: true,
              kind: 'track',
              track: {
                id: String(item.id),
                title: item.title || 'Untitled',
                artist: (item.user && (item.user.username || item.user.name)) || 'SoundCloud',
                duration: Math.round((item.duration || 0) / 1000),
                thumbnail: rawThumb ? rawThumb.replace('-large', '-t500x500') : '',
                url: normalizeSoundCloudUrl(item.permalink_url || u.toString()),
                platform: 'soundcloud'
              }
            }));
          }
        }
      }
    }

    // 4. Apple Music Track or Album
    if (host === 'music.apple.com') {
      const albMatch = u.pathname.match(/\/album\/(?:[^/]+\/)?(\d+)/i);
      const trackId = u.searchParams.get('i') || '';
      const lookupId = trackId || (albMatch && albMatch[1]) || '';
      if (lookupId) {
        const itData = await httpGetJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(lookupId)}&entity=song`, 4000).catch(() => null);
        const results = (itData && Array.isArray(itData.results)) ? itData.results : [];
        if (trackId) {
          const song = results.find(r => String(r.trackId) === String(trackId)) || results.find(r => r.wrapperType === 'track');
          if (song && song.trackName) {
            const cover = (song.artworkUrl100 || '').replace('100x100', '600x600');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({
              success: true,
              kind: 'track',
              track: {
                id: 'it_' + song.trackId,
                title: song.trackName,
                artist: song.artistName || 'Unknown Artist',
                album: song.collectionName || '',
                duration: Math.round((song.trackTimeMillis || 0) / 1000),
                thumbnail: cover,
                cover,
                url: '',
                searchQuery: `${song.artistName || ''} - ${song.trackName}`.trim(),
                platform: 'ytmusic'
              }
            }));
          }
        } else {
          const col = results.find(r => r.wrapperType === 'collection');
          if (col && col.collectionName) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({
              success: true,
              kind: 'album',
              album: {
                id: String(col.collectionId),
                title: col.collectionName,
                artist: col.artistName || '',
                year: col.releaseDate ? col.releaseDate.slice(0, 4) : '',
                trackCount: col.trackCount || 0,
                cover: (col.artworkUrl100 || '').replace('100x100', '600x600')
              }
            }));
          }
        }
      }
    }

    // 5. Deezer Track / Album / Playlist
    if (host === 'deezer.com' || host === 'www.deezer.com') {
      const dzMatch = u.pathname.match(/\/(track|album|playlist)\/(\d+)/i);
      if (dzMatch) {
        const dzType = dzMatch[1].toLowerCase();
        const dzId = dzMatch[2];
        if (dzType === 'playlist') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: true, kind: 'playlist_url', url: `https://www.deezer.com/playlist/${dzId}` }));
        }
        const dzObj = await httpGetJson(`https://api.deezer.com/${dzType}/${dzId}`, 4000).catch(() => null);
        if (dzObj && dzType === 'track' && dzObj.title) {
          const cover = dzObj.album?.cover_xl || dzObj.album?.cover_big || '';
          const artist = dzObj.artist?.name || 'Unknown Artist';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            success: true,
            kind: 'track',
            track: {
              id: 'dz_' + dzObj.id,
              title: dzObj.title,
              artist,
              album: dzObj.album?.title || '',
              duration: Number(dzObj.duration) || 0,
              thumbnail: cover,
              cover,
              url: '',
              searchQuery: `${artist} - ${dzObj.title}`,
              platform: 'ytmusic'
            }
          }));
        }
        if (dzObj && dzType === 'album' && dzObj.title) {
          const cover = dzObj.cover_xl || dzObj.cover_big || '';
          const tracks = Array.isArray(dzObj.tracks?.data) ? dzObj.tracks.data.map((t, idx) => ({
            no: idx + 1,
            title: t.title || '',
            artist: t.artist?.name || dzObj.artist?.name || '',
            durationMs: (Number(t.duration) || 0) * 1000,
            thumbnail: cover
          })) : [];
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            success: true,
            kind: 'album',
            album: {
              id: 'dzalb_' + dzObj.id,
              title: dzObj.title,
              artist: dzObj.artist?.name || '',
              cover,
              trackCount: tracks.length || dzObj.nb_tracks || 0,
              tracks
            }
          }));
        }
      }
    }
  } catch (_) {}

  res.writeHead(404, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify({ success: false, error: 'Could not resolve music link' }));
}

module.exports = {
  initSearchController,
  ytmSearchRequest,
  parseYtmDuration,
  parseYtmSongs,
  parseYtmPlaylists,
  ytmusicPlaylistSearch,
  searchYtmTracks,
  cleanTitleForMatching,
  fetchDeezerExplicitTitles,
  fetchSoundCloudSearch,
  fetchMetadataSearchFallback,
  ytmusicSearch,
  fetchAiluLibraryPool,
  handleSearch,
  handleSearchSuggest,
  handleArtistSearch,
  handleLyricsSnippetSearch,
  handleResolveSearchUrl
};
