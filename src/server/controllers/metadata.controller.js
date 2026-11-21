'use strict';

const https = require('https');

function fetchItunesJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 10000
    }, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('timeout'));
    });
    req.on('error', err => reject(err));
  });
}

let httpGetJson = null;
let cleanTitleForMatching = null;
let normalizeArtistName = null;
let upgradeArtworkUrl = null;
let isTextExplicit = null;
let spotifyGetWithRetry = null;
let loadSpotifyAuth = null;
let getSpotifyAuth = null;
let searchYtmTracks = null;
let ytmusicPlaylistSearch = null;

const albumCache = new Map();

function getAlbumCache(key) {
  const entry = albumCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    albumCache.delete(key);
    return null;
  }
  return entry.data;
}

function setAlbumCache(key, data) {
  if (albumCache.has(key)) {
    albumCache.delete(key);
  } else if (albumCache.size >= 100) {
    const oldestKey = albumCache.keys().next().value;
    albumCache.delete(oldestKey);
  }
  albumCache.set(key, { data, expires: Date.now() + 15 * 60 * 1000 });
}

function initMetadataController(opts = {}) {
  if (opts.httpGetJson) httpGetJson = opts.httpGetJson;
  if (opts.cleanTitleForMatching) cleanTitleForMatching = opts.cleanTitleForMatching;
  if (opts.normalizeArtistName) normalizeArtistName = opts.normalizeArtistName;
  if (opts.upgradeArtworkUrl) upgradeArtworkUrl = opts.upgradeArtworkUrl;
  if (opts.isTextExplicit) isTextExplicit = opts.isTextExplicit;
  if (opts.fetchItunesJson) fetchItunesJson = opts.fetchItunesJson;
  if (opts.spotifyGetWithRetry) spotifyGetWithRetry = opts.spotifyGetWithRetry;
  if (opts.loadSpotifyAuth) loadSpotifyAuth = opts.loadSpotifyAuth;
  if (opts.getSpotifyAuth) getSpotifyAuth = opts.getSpotifyAuth;
  if (opts.searchYtmTracks) searchYtmTracks = opts.searchYtmTracks;
  if (opts.ytmusicPlaylistSearch) ytmusicPlaylistSearch = opts.ytmusicPlaylistSearch;
}

const trackMetaBriefCache = new Map();

async function fetchTrackMetaBrief(artist, title) {
  if (!artist && !title) return { cover: '', album: '' };
  const term = `${artist || ''} ${title || ''}`.trim();
  const cacheKey = term.toLowerCase();
  if (trackMetaBriefCache.has(cacheKey)) {
    return trackMetaBriefCache.get(cacheKey);
  }
  let cover = '';
  let album = '';
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const data = await res.json();
      const item = data?.results?.[0];
      if (item?.artworkUrl100) {
        cover = item.artworkUrl100.replace('100x100', '600x600');
      }
      if (item?.collectionName) {
        album = String(item.collectionName).trim();
      }
    }
  } catch (_) {}
  if (!cover || !album) {
    try {
      const dzRes = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=1`, { signal: AbortSignal.timeout(6000) });
      if (dzRes.ok) {
        const dzData = await dzRes.json();
        const dzItem = dzData?.data?.[0];
        if (!cover) {
          cover = dzItem?.album?.cover_xl || dzItem?.album?.cover_big || dzItem?.album?.cover_medium || '';
        }
        if (!album && dzItem?.album?.title) {
          album = String(dzItem.album.title).trim();
        }
      }
    } catch (_) {}
  }
  const out = { cover, album };
  if (cover || album) {
    if (trackMetaBriefCache.size >= 300) {
      const oldest = trackMetaBriefCache.keys().next().value;
      trackMetaBriefCache.delete(oldest);
    }
    trackMetaBriefCache.set(cacheKey, out);
  }
  return out;
}

async function fetchTrackCoverUrl(artist, title) {
  const brief = await fetchTrackMetaBrief(artist, title);
  return brief.cover || '';
}

const creditsCache = new Map();
const creditsInFlight = new Map();

async function fetchTrackCredits(artist, title) {
  const normArtist = (artist || '').trim();
  const normTitle = (title || '').trim();
  const cacheKey = `${normArtist.toLowerCase()}___${normTitle.toLowerCase()}`;
  if (creditsCache.has(cacheKey)) {
    return creditsCache.get(cacheKey);
  }
  if (creditsInFlight.has(cacheKey)) {
    return creditsInFlight.get(cacheKey);
  }

  const job = (async () => {

  let writers = [];
  let composers = [];
  let producers = [];
  let performers = normArtist ? [normArtist] : [];
  let releaseDate = '';
  let album = null;

  const primArtist = normArtist.split(/[,;&\/]|feat\.?|ft\.?/i)[0].trim();
  const normTargetTitle = cleanTitleForMatching(normTitle);

  const matchArtist = (cand) => {
    const na = normalizeArtistName(cand);
    const target = normalizeArtistName(primArtist) || normalizeArtistName(normArtist);
    if (!na || !target) return false;
    return na === target || na.includes(target) || target.includes(na);
  };

  const q = `${normArtist} ${normTitle}`.trim();
  if (q) {
    let dzTrack = null;
    let matchedItunes = null;

    try {
      const itunesQuery = encodeURIComponent(`${primArtist || normArtist} ${normTitle}`.trim());
      const dzPromise = httpGetJson(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=10`, 6000).catch(() => null);
      const itunesPromise = httpGetJson(`https://itunes.apple.com/search?term=${itunesQuery}&entity=song&limit=10`, 6000).catch(() => null);

      const [dzSearch, itunesData] = await Promise.all([dzPromise, itunesPromise]);

      const dzItems = Array.isArray(dzSearch?.data) ? dzSearch.data : [];
      const dzMatched = dzItems.find(item => {
        const itemTitle = cleanTitleForMatching(item.title_short || item.title);
        return Boolean(normTargetTitle && itemTitle === normTargetTitle && matchArtist(item.artist?.name));
      });

      const dzId = dzMatched?.id;
      if (dzId) {
        dzTrack = await httpGetJson(`https://api.deezer.com/track/${dzId}`, 6000).catch(() => null);
        if (dzTrack) {
          if (dzTrack.release_date) releaseDate = dzTrack.release_date;
          if (Array.isArray(dzTrack.contributors)) {
            for (const c of dzTrack.contributors) {
              const name = (c.name || '').trim();
              const role = (c.role || '').toLowerCase();
              if (!name) continue;
              if (role.includes('composer')) {
                if (!composers.includes(name)) composers.push(name);
              } else if (role.includes('lyricist') || role.includes('author') || role.includes('writer')) {
                if (!writers.includes(name)) writers.push(name);
              } else if (role.includes('producer')) {
                if (!producers.includes(name)) producers.push(name);
              } else if (role.includes('main') || role.includes('artist')) {
                if (!performers.includes(name)) performers.push(name);
              }
            }
          }
        }
      }

      const itunesItems = Array.isArray(itunesData?.results) ? itunesData.results : [];
      const itunesMatches = itunesItems.filter(item => {
        const itemTitle = cleanTitleForMatching(item.trackName);
        return Boolean(normTargetTitle && itemTitle === normTargetTitle && matchArtist(item.artistName));
      });

      if (itunesMatches.length > 0) {
        matchedItunes = itunesMatches.find(item => {
          const collName = String(item.collectionName || '');
          const notSingle = !/\s*-\s*Single$/i.test(collName);
          const multiTrack = Number(item.trackCount) >= 2;
          return notSingle || multiTrack;
        }) || itunesMatches[0];
      }

      if (!releaseDate && matchedItunes?.releaseDate) {
        releaseDate = matchedItunes.releaseDate;
      }

      if ((matchedItunes && (matchedItunes.collectionId || matchedItunes.collectionName)) || (dzTrack?.album && (dzTrack.album.id || dzTrack.album.title))) {
        const albumTitle = String(matchedItunes?.collectionName || dzTrack?.album?.title || '').replace(/\s*-\s*Single$/i, '').trim();
        if (albumTitle) {
          album = {
            id: String(matchedItunes?.collectionId || dzTrack?.album?.id || ''),
            title: albumTitle,
            artist: primArtist || normArtist,
            cover: upgradeArtworkUrl(matchedItunes?.artworkUrl100 || dzTrack?.album?.cover_medium || ''),
            year: (matchedItunes?.releaseDate || dzTrack?.release_date || '').slice(0, 4)
          };
        }
      }
    } catch (_) {}

    if (!writers.length && !producers.length) {
      try {
        const gData = await httpGetJson(`https://genius.com/api/search/song?q=${encodeURIComponent(q)}`, 6000);
        const hits = gData?.response?.sections?.[0]?.hits || gData?.response?.hits;
        const songId = hits?.[0]?.result?.id;
        if (songId) {
          const songData = await httpGetJson(`https://genius.com/api/songs/${songId}`, 6000);
          const song = songData?.response?.song;
          if (song) {
            if (!releaseDate && song.release_date) {
              releaseDate = song.release_date;
            }
            if (!writers.length && Array.isArray(song.writer_artists)) {
              writers = song.writer_artists.map(x => (x.name || '').trim()).filter(Boolean);
            }
            if (!producers.length && Array.isArray(song.producer_artists)) {
              producers = song.producer_artists.map(x => (x.name || '').trim()).filter(Boolean);
            }
          }
        }
      } catch (_) {}
    }
  }

  const result = {
    writers: [...new Set(writers)],
    composers: [...new Set(composers)],
    producers: [...new Set(producers)],
    performers: performers.length ? [...new Set(performers)] : (normArtist ? [normArtist] : []),
    releaseDate: releaseDate || '',
    album: album || null
  };

  if (creditsCache.size > 500) {
    const first = creditsCache.keys().next().value;
    creditsCache.delete(first);
  }
  creditsCache.set(cacheKey, result);
  return result;
  })();

  creditsInFlight.set(cacheKey, job);
  try {
    return await job;
  } finally {
    if (creditsInFlight.get(cacheKey) === job) {
      creditsInFlight.delete(cacheKey);
    }
  }
}


async function handleAlbumSearch(req, res, parsedUrl) {
  const q = (parsedUrl.query.q || '').trim();

  if (!q) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, albums: [] }));
  }

  const cacheKey = `search:${q.toLowerCase()}`;
  const cached = getAlbumCache(cacheKey);
  if (cached) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(cached));
  }

  const inFlight = albumCache.get(cacheKey);
  if (inFlight?.promise) {
    const outcome = await inFlight.promise;
    res.writeHead(outcome.status, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(outcome.body));
  }

  let resolveSearch;
  const searchPromise = new Promise(resolve => { resolveSearch = resolve; });
  const inFlightEntry = { promise: searchPromise };
  albumCache.set(cacheKey, inFlightEntry);
  let outcome = null;
  const sendResponse = (status, body) => {
    outcome = { status, body };
    resolveSearch(outcome);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(body));
  };

  try {
    const albumUrlMatch = q.match(/music\.apple\.com\/(?:[a-z]{2}\/)?album\/(?:[^/]+\/)?(\d+)/i);
    if (albumUrlMatch) {
      const data = await fetchItunesJson(`https://itunes.apple.com/lookup?id=${albumUrlMatch[1]}&entity=album`);
      const results = (data && Array.isArray(data.results)) ? data.results : [];
      const item = results.find(r => r && r.wrapperType === 'collection');
      if (item) {
        const responseData = {
          success: true,
          albums: [{
            id: String(item.collectionId),
            title: item.collectionName || '',
            artist: item.artistName || '',
            year: item.releaseDate ? item.releaseDate.slice(0, 4) : '',
            trackCount: item.trackCount || 0,
            cover: (item.artworkUrl100 || '').replace('100x100', '600x600')
          }]
        };
        setAlbumCache(cacheKey, responseData);
        return sendResponse(200, responseData);
      }
    }

    const cleanQ = q.replace(/\s+-\s+/g, ' ').replace(/\bby\b/gi, ' ').replace(/\s+/g, ' ').trim();
    const urls = [
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=album&media=music&limit=25`,
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=25`
    ];
    if (cleanQ && cleanQ.toLowerCase() !== q.toLowerCase()) {
      urls.push(`https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&entity=album&media=music&limit=25`);
      urls.push(`https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&media=music&limit=25`);
    }

    const responses = await Promise.all(urls.map(u => fetchItunesJson(u).catch(() => null)));
    const results = [];
    for (const data of responses) {
      if (data && Array.isArray(data.results)) {
        results.push(...data.results);
      }
    }

    const albums = [];
    const seen = new Set();
    const normalize = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

    for (const item of results) {
      if (!item || item.collectionId == null) continue;
      const name = item.collectionName || '';
      if (/\s-\s*Single$/i.test(name)) continue;
      const trackCount = item.trackCount || 0;
      if (trackCount < 4 && !/\s-\s*EP$/i.test(name)) continue;

      const normKey = `${normalize(name)}:${normalize(item.artistName)}`;
      if (seen.has(normKey)) continue;
      seen.add(normKey);

      albums.push({
        id: String(item.collectionId),
        title: name,
        artist: item.artistName || '',
        year: item.releaseDate ? item.releaseDate.slice(0, 4) : '',
        trackCount: trackCount,
        cover: (item.artworkUrl100 || '').replace('100x100', '600x600')
      });
    }

    const words = cleanQ.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 1);
    const scoreAlbum = (album) => {
      const title = (album.title || '').toLowerCase();
      const artist = (album.artist || '').toLowerCase();
      const full = title + ' ' + artist;
      let score = 0;
      for (const w of words) {
        if (title.includes(w)) score += 15;
        else if (artist.includes(w)) score += 10;
      }
      if (title === cleanQ.toLowerCase() || full === cleanQ.toLowerCase()) score += 50;
      else if (full.includes(cleanQ.toLowerCase()) || cleanQ.toLowerCase().includes(title)) score += 25;
      return score;
    };

    albums.sort((a, b) => scoreAlbum(b) - scoreAlbum(a));
    const responseData = { success: true, albums: albums.slice(0, 12) };
    setAlbumCache(cacheKey, responseData);
    return sendResponse(200, responseData);
  } catch (err) {
    return sendResponse(502, { success: false, error: 'Album service unavailable' });
  } finally {
    if (!outcome) {
      outcome = { status: 502, body: { success: false, error: 'Album service unavailable' } };
      resolveSearch(outcome);
    }
    if (albumCache.get(cacheKey) === inFlightEntry) {
      albumCache.delete(cacheKey);
    }
  }
}

async function handlePlaylistSearch(req, res, parsedUrl) {
  const q = (parsedUrl.query.q || '').trim();
  if (!q) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, playlists: [] }));
  }

  const cacheKey = `plsearch:${q.toLowerCase()}`;
  const cached = getAlbumCache(cacheKey);
  if (cached) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(cached));
  }

  const playlists = [];
  loadSpotifyAuth();
  const spAuth = typeof getSpotifyAuth === 'function' ? getSpotifyAuth() : null;
  const canUseSpotifyV1Search = Boolean(spAuth && spAuth.token && !(spAuth.mode === 'web' && !spAuth.refreshToken));

  const [spItems, ytmPlaylists, dzData] = await Promise.all([
    (async () => {
      if (!canUseSpotifyV1Search) return [];
      try {
        const spResp = await spotifyGetWithRetry(`https://api.spotify.com/v1/search?type=playlist&limit=8&q=${encodeURIComponent(q)}`);
        if (spResp && spResp.status >= 200 && spResp.status < 300) {
          const spData = JSON.parse(spResp.body);
          return spData?.playlists?.items || [];
        }
      } catch (_) {}
      return [];
    })(),
    typeof ytmusicPlaylistSearch === 'function'
      ? ytmusicPlaylistSearch(q, 8).catch(() => [])
      : Promise.resolve([]),
    httpGetJson(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(q)}&limit=10`, 4000).catch(() => null)
  ]);

  for (const item of spItems) {
    if (!item) continue;
    playlists.push({
      id: 'sppl_' + item.id,
      title: item.name || '',
      author: item.owner?.display_name || 'Spotify',
      trackCount: item.tracks?.total || 0,
      cover: item.images?.[0]?.url || '',
      url: item.external_urls?.spotify || ('https://open.spotify.com/playlist/' + item.id),
      source: 'spotify'
    });
  }

  if (Array.isArray(ytmPlaylists)) {
    for (const pl of ytmPlaylists) {
      if (pl && pl.title) playlists.push(pl);
    }
  }

  const dzItems = (dzData && Array.isArray(dzData.data)) ? dzData.data : [];
  for (const item of dzItems) {
    if (!item) continue;
    playlists.push({
      id: 'dzpl_' + item.id,
      title: item.title || '',
      author: item.user?.name || 'Playlist',
      trackCount: item.nb_tracks || 0,
      cover: item.picture_xl || item.picture_big || item.picture_medium || '',
      url: item.link || ('https://www.deezer.com/playlist/' + item.id),
      source: 'deezer'
    });
  }

  const responseData = { success: true, playlists };
  if (playlists.length > 0) setAlbumCache(cacheKey, responseData);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify(responseData));
}

async function handleAlbumTracks(req, res, parsedUrl) {
  const id = (parsedUrl.query.id || '').trim();
  const title = (parsedUrl.query.title || '').trim();
  const artist = (parsedUrl.query.artist || '').trim();

  if (!id && !title) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, error: 'Invalid album id' }));
  }

  const cacheKey = `tracks:${id || (artist + ':' + title)}`;
  const cached = getAlbumCache(cacheKey);
  if (cached) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(cached));
  }

  const inFlight = albumCache.get(cacheKey);
  if (inFlight?.promise) {
    const outcome = await inFlight.promise;
    res.writeHead(outcome.status, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(outcome.body));
  }

  let resolveLookup;
  const lookupPromise = new Promise(resolve => { resolveLookup = resolve; });
  const inFlightEntry = { promise: lookupPromise };
  albumCache.set(cacheKey, inFlightEntry);
  let outcome = null;
  const sendResponse = (status, body) => {
    outcome = { status, body };
    resolveLookup(outcome);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(body));
  };

  try {
    let album = null;
    let tracks = [];

    if (id && id.startsWith('gn_alb_')) {
      try {
        const gnAlbumId = id.slice(7);
        const [albMetaRes, albTracksRes] = await Promise.all([
          httpGetJson(`https://genius.com/api/albums/${encodeURIComponent(gnAlbumId)}`, 5000, {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }).catch(() => null),
          httpGetJson(`https://genius.com/api/albums/${encodeURIComponent(gnAlbumId)}/tracks?per_page=50`, 5000, {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }).catch(() => null)
        ]);
        const gAlb = albMetaRes?.response?.album;
        const gTracks = albTracksRes?.response?.tracks || [];
        if (gTracks.length > 0) {
          const albCover = gAlb?.cover_art_url || gAlb?.cover_art_thumbnail_url || '';
          const albArtist = gAlb?.artist?.name || artist || '';
          tracks = gTracks.map((item, idx) => {
            const s = item?.song || {};
            const sTitle = s.title || `Track ${idx + 1}`;
            const sArtist = s.primary_artist?.name || albArtist;
            const sCover = s.song_art_image_thumbnail_url || albCover || '';
            return {
              id: `gn_${s.id || idx}`,
              no: item.number || (idx + 1),
              disc: 1,
              title: sTitle,
              artist: sArtist,
              duration: 180,
              durationMs: 180000,
              thumbnail: sCover,
              cover: sCover,
              platform: 'ytmusic',
              fromGenius: true,
              isExplicit: isTextExplicit(sTitle)
            };
          });
          album = {
            id,
            title: gAlb?.name || title || '',
            artist: albArtist,
            year: gAlb?.release_date_components?.year ? String(gAlb.release_date_components.year) : '',
            trackCount: tracks.length,
            cover: albCover
          };
        }
      } catch (_) {}
    }

    if (id && id.startsWith('mb_') && tracks.length === 0) {
      try {
        const rgId = id.slice(3);
        const rgUrl = `https://musicbrainz.org/ws/2/release-group/${encodeURIComponent(rgId)}?inc=releases&fmt=json`;
        const rgData = await httpGetJson(rgUrl, 5000, {
          'User-Agent': 'AiluMusic/1.0.0 (contact@ailumusic.app)',
          'Accept': 'application/json'
        });
        const releases = (rgData && Array.isArray(rgData.releases)) ? rgData.releases : [];
        if (releases.length > 0) {
          const relId = releases[0].id;
          const relUrl = `https://musicbrainz.org/ws/2/release/${encodeURIComponent(relId)}?inc=recordings&fmt=json`;
          const relData = await httpGetJson(relUrl, 5000, {
            'User-Agent': 'AiluMusic/1.0.0 (contact@ailumusic.app)',
            'Accept': 'application/json'
          });
          const media = (relData && Array.isArray(relData.media)) ? relData.media : [];
          const mbTracks = [];
          media.forEach(m => {
            const trks = Array.isArray(m.tracks) ? m.tracks : [];
            trks.forEach(t => {
              if (!t || !t.title) return;
              const dur = Math.round((t.length || 180000) / 1000);
              mbTracks.push({
                id: `mb_${t.id || t.position}`,
                no: t.position || mbTracks.length + 1,
                disc: m.position || 1,
                title: t.title,
                artist: artist || (t['artist-credit'] && t['artist-credit'][0]?.name) || '',
                duration: dur,
                durationMs: t.length || (dur * 1000),
                thumbnail: `https://coverartarchive.org/release-group/${rgId}/front-250`,
                isExplicit: isTextExplicit(t.title)
              });
            });
          });
          if (mbTracks.length > 0) {
            tracks = mbTracks;
            album = {
              id: id,
              title: title || rgData.title || '',
              artist: artist || '',
              year: rgData['first-release-date'] ? rgData['first-release-date'].slice(0, 4) : '',
              trackCount: tracks.length,
              cover: `https://coverartarchive.org/release-group/${rgId}/front-250`
            };
          }
        }
      } catch (_) {}
    }

    if (id && id.startsWith('ia_') && tracks.length === 0) {
      try {
        const iaId = id.slice(3);
        const iaMetaUrl = `https://archive.org/metadata/${encodeURIComponent(iaId)}/files`;
        const iaData = await httpGetJson(iaMetaUrl, 5000, {
          'User-Agent': 'AiluMusic/1.0.0 (contact@ailumusic.app)',
          'Accept': 'application/json'
        });
        const files = (iaData && Array.isArray(iaData.result)) ? iaData.result : [];
        const audioFiles = files.filter(f => f && (/\.(mp3|m4a|flac|wav|ogg)$/i.test(f.name || '') || /audio/i.test(f.format || '')));
        if (audioFiles.length > 0) {
          tracks = audioFiles.map((f, idx) => {
            const trackTitle = (f.title || f.name || '').replace(/\.[^/.]+$/, '').replace(/^\d+[\s.-]+/, '').trim();
            const dur = Math.round(parseFloat(f.length || '180') || 180);
            return {
              id: `ia_${iaId}_${idx}`,
              no: parseInt(f.track || `${idx + 1}`, 10) || (idx + 1),
              disc: 1,
              title: trackTitle || f.name || `Track ${idx + 1}`,
              artist: f.creator || artist || '',
              duration: dur,
              durationMs: dur * 1000,
              thumbnail: `https://archive.org/services/img/${iaId}`,
              isExplicit: isTextExplicit(trackTitle)
            };
          });
          album = {
            id: id,
            title: title || '',
            artist: artist || '',
            year: '',
            trackCount: tracks.length,
            cover: `https://archive.org/services/img/${iaId}`
          };
        }
      } catch (_) {}
    }

    if (tracks.length === 0 && id && !id.startsWith('mb_') && !id.startsWith('ia_')) {
      try {
        const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&entity=song`;
        const data = await fetchItunesJson(url);
        const results = (data && Array.isArray(data.results)) ? data.results : [];
        const albumItem = results.find(r => r && (r.wrapperType === 'collection' || r.collectionType === 'Album'));
        const songTracks = results
          .filter(r => r && (r.wrapperType === 'track' || r.kind === 'song'))
          .map(item => ({
            id: String(item.trackId || ''),
            no: item.trackNumber || 1,
            disc: item.discNumber || 1,
            title: item.trackName || '',
            artist: item.artistName || artist || '',
            duration: Math.round((item.trackTimeMillis || 0) / 1000),
            durationMs: item.trackTimeMillis || 0,
            thumbnail: item.artworkUrl100 ? item.artworkUrl100.replace('100x100', '600x600') : '',
            isExplicit: Boolean(item.trackExplicitness === 'explicit' || isTextExplicit(item.trackName || ''))
          }))
          .sort((a, b) => (a.disc - b.disc) || (a.no - b.no));

        if (songTracks.length > 0) {
          tracks = songTracks;
          album = {
            id: String(albumItem ? albumItem.collectionId : id),
            title: (albumItem && albumItem.collectionName) || title || '',
            artist: (albumItem && albumItem.artistName) || artist || '',
            year: (albumItem && albumItem.releaseDate) ? albumItem.releaseDate.slice(0, 4) : '',
            trackCount: (albumItem && albumItem.trackCount) || tracks.length,
            cover: albumItem ? upgradeArtworkUrl(albumItem.artworkUrl100 || '') : ''
          };
        }
      } catch (_) {}
    }

    if (tracks.length === 0 && id && !id.startsWith('mb_') && !id.startsWith('ia_')) {
      try {
        const dzUrl = `https://api.deezer.com/album/${encodeURIComponent(id)}/tracks?limit=50`;
        const dzData = await new Promise((resolve) => {
          const req = https.get(dzUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 4500 }, (dRes) => {
            let d = '';
            dRes.on('data', c => d += c);
            dRes.on('end', () => {
              try { resolve(JSON.parse(d)); } catch (_) { resolve(null); }
            });
          });
          req.on('timeout', () => { req.destroy(); resolve(null); });
          req.on('error', () => resolve(null));
        });

        if (dzData && Array.isArray(dzData.data) && dzData.data.length > 0) {
          tracks = dzData.data.map((item, idx) => ({
            id: String(item.id || ''),
            no: item.track_position || idx + 1,
            disc: item.disk_number || 1,
            title: item.title || '',
            artist: item.artist?.name || artist || '',
            duration: item.duration || 0,
            durationMs: (item.duration || 0) * 1000,
            thumbnail: item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '',
            isExplicit: Boolean(item.explicit_lyrics || isTextExplicit(item.title || ''))
          })).sort((a, b) => (a.disc - b.disc) || (a.no - b.no));

          album = {
            id: String(id),
            title: title || (tracks[0] && tracks[0].title) || '',
            artist: artist || (tracks[0] && tracks[0].artist) || '',
            year: '',
            trackCount: tracks.length,
            cover: ''
          };
        }
      } catch (_) {}
    }

    if (tracks.length === 0 && (title || artist)) {
      try {
        const term = `${artist || ''} ${title || ''}`.trim();
        const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=25`;
        const searchData = await fetchItunesJson(searchUrl);
        const results = (searchData && Array.isArray(searchData.results)) ? searchData.results : [];
        const songTracks = results
          .filter(r => r && (r.wrapperType === 'track' || r.kind === 'song'))
          .map(item => ({
            id: String(item.trackId || ''),
            no: item.trackNumber || 1,
            disc: item.discNumber || 1,
            title: item.trackName || '',
            artist: item.artistName || artist || '',
            duration: Math.round((item.trackTimeMillis || 0) / 1000),
            durationMs: item.trackTimeMillis || 0,
            thumbnail: item.artworkUrl100 ? item.artworkUrl100.replace('100x100', '600x600') : '',
            isExplicit: Boolean(item.trackExplicitness === 'explicit' || isTextExplicit(item.trackName || ''))
          }))
          .sort((a, b) => (a.disc - b.disc) || (a.no - b.no));

        if (songTracks.length > 0) {
          tracks = songTracks;
          const first = results[0];
          album = {
            id: String(id || (first && first.collectionId) || ''),
            title: title || (first && first.collectionName) || '',
            artist: artist || (first && first.artistName) || '',
            year: (first && first.releaseDate) ? first.releaseDate.slice(0, 4) : '',
            trackCount: tracks.length,
            cover: first ? upgradeArtworkUrl(first.artworkUrl100 || '') : ''
          };
        }
      } catch (_) {}
    }

    if (tracks.length === 0 && (title || artist)) {
      try {
        const query = `${artist || ''} ${title || ''} album`.trim();
        const ytmTracks = await searchYtmTracks(query, 25).catch(() => []);
        if (ytmTracks && ytmTracks.length > 0) {
          tracks = ytmTracks.map((item, idx) => ({
            id: item.id || `yt_${idx}`,
            no: idx + 1,
            disc: 1,
            title: item.title,
            artist: item.artist || artist || '',
            duration: item.duration || 180,
            durationMs: (item.duration || 180) * 1000,
            thumbnail: item.thumbnail || '',
            isExplicit: item.isExplicit || false
          }));
          album = album || {
            id,
            title: title || '',
            artist: artist || '',
            year: '',
            trackCount: tracks.length,
            cover: tracks[0]?.thumbnail || ''
          };
        }
      } catch (_) {}
    }

    if (tracks.length > 0) {
      const responseData = { success: true, album: album || { id, title, artist, year: '', trackCount: tracks.length, cover: '' }, tracks };
      setAlbumCache(cacheKey, responseData);
      return sendResponse(200, responseData);
    }

    return sendResponse(404, { success: false, error: 'Failed to load album' });
  } catch (err) {
    return sendResponse(502, { success: false, error: 'Album service unavailable' });
  } finally {
    if (!outcome) {
      outcome = { status: 502, body: { success: false, error: 'Album service unavailable' } };
      resolveLookup(outcome);
    }
    if (albumCache.get(cacheKey) === inFlightEntry) {
      albumCache.delete(cacheKey);
    }
  }
}

module.exports = {
  fetchItunesJson,
  initMetadataController,
  fetchTrackMetaBrief,
  fetchTrackCoverUrl,
  fetchTrackCredits,
  handleAlbumSearch,
  handlePlaylistSearch,
  handleAlbumTracks,
  getAlbumCache,
  creditsCache
};
