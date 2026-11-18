'use strict';

let logger = console;
let parseSmartArtistAndTitle = () => ({ title: 'untitled', artist: 'unknown artist' });
let handleSpotifyImport = async () => {};
let fetchItunesJson = async () => null;
let refreshSoundCloudClientId = async () => '';
let executeYtDlp = async () => '';
let YT_EXTRACTOR_ARGS = '';

function initPlaylistController(deps) {
  if (deps.logger) logger = deps.logger;
  if (deps.parseSmartArtistAndTitle) parseSmartArtistAndTitle = deps.parseSmartArtistAndTitle;
  if (deps.handleSpotifyImport) handleSpotifyImport = deps.handleSpotifyImport;
  if (deps.fetchItunesJson) fetchItunesJson = deps.fetchItunesJson;
  if (deps.refreshSoundCloudClientId) refreshSoundCloudClientId = deps.refreshSoundCloudClientId;
  if (deps.executeYtDlp) executeYtDlp = deps.executeYtDlp;
  if (deps.YT_EXTRACTOR_ARGS) YT_EXTRACTOR_ARGS = deps.YT_EXTRACTOR_ARGS;
}

async function fetchYoutubePlaylistDirect(listId, platform) {
  const result = { name: 'YouTube Playlist', cover: '', tracks: [] };
  try {
    const browseId = listId.startsWith('VL') ? listId : ('VL' + listId);
    const body = {
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250101.00.00',
          hl: 'en',
          gl: 'US'
        }
      },
      browseId
    };

    const res = await fetch('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) return result;
    const json = await res.json();

    function getText(obj) {
      if (!obj) return '';
      if (typeof obj === 'string') return obj;
      if (obj.simpleText) return obj.simpleText;
      if (Array.isArray(obj.runs)) return obj.runs.map(r => r && r.text ? r.text : '').join('');
      return '';
    }

    if (json.header) {
      const phr = json.header.playlistHeaderRenderer;
      if (phr) {
        if (phr.title) result.name = getText(phr.title) || result.name;
        if (phr.playlistHeaderBannerRenderer?.heroImage?.thumbnails) {
          const thumbs = phr.playlistHeaderBannerRenderer.heroImage.thumbnails;
          if (thumbs.length > 0) result.cover = thumbs[thumbs.length - 1].url || '';
        }
      }
      const mdhr = json.header.musicDetailHeaderRenderer;
      if (mdhr) {
        if (mdhr.title) result.name = getText(mdhr.title) || result.name;
        if (mdhr.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails) {
          const thumbs = mdhr.thumbnail.croppedSquareThumbnailRenderer.thumbnail.thumbnails;
          if (thumbs.length > 0) result.cover = thumbs[thumbs.length - 1].url || '';
        }
      }
    }
    if (!result.cover && json.microformat?.microformatDataRenderer?.thumbnail?.thumbnails) {
      const thumbs = json.microformat.microformatDataRenderer.thumbnail.thumbnails;
      if (thumbs.length > 0) result.cover = thumbs[thumbs.length - 1].url || '';
    }
    if (json.microformat?.microformatDataRenderer?.title) {
      result.name = getText(json.microformat.microformatDataRenderer.title) || result.name;
    }

    function parseDurationStr(str) {
      if (!str) return 0;
      const parts = str.trim().split(':').map(Number);
      if (parts.some(isNaN)) return 0;
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return parts[0] || 0;
    }

    const seenIds = new Set();

    function walk(node) {
      if (!node || typeof node !== 'object') return;

      if (node.playlistVideoRenderer) {
        const item = node.playlistVideoRenderer;
        const id = item.videoId;
        if (id && !seenIds.has(id)) {
          seenIds.add(id);
          const rawT = getText(item.title) || 'untitled';
          const rawA = getText(item.shortBylineText) || 'unknown artist';
          const smartMeta = parseSmartArtistAndTitle(rawT, rawA);
          let title = smartMeta.title;
          let artist = smartMeta.artist;

          let duration = 0;
          if (item.lengthSeconds) {
            duration = parseInt(item.lengthSeconds, 10) || 0;
          } else if (item.lengthText) {
            duration = parseDurationStr(getText(item.lengthText));
          }

          let thumbnail = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
          if (item.thumbnail?.thumbnails?.length) {
            thumbnail = item.thumbnail.thumbnails[item.thumbnail.thumbnails.length - 1].url || thumbnail;
          }

          result.tracks.push({
            id: String(id),
            title,
            artist: artist || 'unknown artist',
            duration,
            thumbnail,
            url: `https://www.youtube.com/watch?v=${id}`,
            platform: platform === 'ytmusic' ? 'ytmusic' : 'youtube',
            isCached: false
          });
        }
      }

      if (node.musicResponsiveListItemRenderer) {
        const item = node.musicResponsiveListItemRenderer;
        const id = item.playlistItemData?.videoId || item.doubleTapCommand?.watchEndpoint?.videoId;
        if (id && !seenIds.has(id)) {
          seenIds.add(id);
          const flex = item.flexColumns || [];
          let rawT = '';
          let rawA = '';
          if (flex[0]?.musicResponsiveListItemFlexColumnRenderer?.text) {
            rawT = getText(flex[0].musicResponsiveListItemFlexColumnRenderer.text);
          }
          if (flex[1]?.musicResponsiveListItemFlexColumnRenderer?.text) {
            const runs = flex[1].musicResponsiveListItemFlexColumnRenderer.text.runs || [];
            if (runs.length > 0) rawA = runs[0].text || '';
          }
          const smartMeta = parseSmartArtistAndTitle(rawT, rawA);
          let title = smartMeta.title;
          let artist = smartMeta.artist;

          let duration = 0;
          const fixed = item.fixedColumns || [];
          if (fixed[0]?.musicResponsiveListItemFixedColumnRenderer?.text) {
            duration = parseDurationStr(getText(fixed[0].musicResponsiveListItemFixedColumnRenderer.text));
          }

          let thumbnail = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
          if (item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.length) {
            const ths = item.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
            thumbnail = ths[ths.length - 1].url || thumbnail;
          }

          result.tracks.push({
            id: String(id),
            title,
            artist: artist || 'unknown artist',
            duration,
            thumbnail,
            url: `https://www.youtube.com/watch?v=${id}`,
            platform: platform === 'ytmusic' ? 'ytmusic' : 'youtube',
            isCached: false
          });
        }
      }

      for (const key of Object.keys(node)) {
        walk(node[key]);
      }
    }

    walk(json);
    if (!result.cover && result.tracks.length > 0 && result.tracks[0].thumbnail) {
      result.cover = result.tracks[0].thumbnail;
    }
  } catch (err) {
    try { logger.error('fetchYoutubePlaylistDirect failed: ' + err.message); } catch (_) {}
  }
  return result;
}

async function handlePlaylistImport(req, res, inputUrl) {
  if (typeof inputUrl === 'string' && (inputUrl.includes('on.soundcloud.com') || inputUrl.includes('soundcloud.app.goo.gl') || inputUrl.includes('link.deezer.com'))) {
    try {
      const resp = await fetch(inputUrl, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (resp && resp.url) inputUrl = resp.url;
    } catch (_) {}
  }

  let parsed;
  try {
    parsed = new URL(inputUrl);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Unsupported link' }));
    return true;
  }

  const host = (parsed.hostname || '').toLowerCase();
  const isSoundCloud = host === 'soundcloud.com' || host === 'www.soundcloud.com' || host.endsWith('.soundcloud.com');
  const isYouTube = host === 'youtube.com' || host === 'music.youtube.com' || host === 'www.youtube.com' || host === 'youtu.be' || host.endsWith('.youtube.com');
  const isDeezer = host === 'deezer.com' || host === 'www.deezer.com';
  const isSpotify = host === 'spotify.com' || host === 'open.spotify.com' || host.endsWith('.spotify.com') || (typeof inputUrl === 'string' && inputUrl.startsWith('spotify:'));

  if (isSpotify) {
    await handleSpotifyImport(req, res, inputUrl);
    return true;
  }

  if (isDeezer) {
    const playlistMatch = parsed.pathname.match(/^\/playlist\/(\d+)(?:\/|$)/i);
    if (!playlistMatch) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Unsupported Deezer link' }));
      return true;
    }

    try {
      const playlist = await fetchItunesJson(`https://api.deezer.com/playlist/${playlistMatch[1]}`);
      if (!playlist || playlist.error || !playlist.id) throw new Error('Deezer playlist was not found');
      const items = [];
      let next = playlist.tracks && playlist.tracks.next;
      if (playlist.tracks && Array.isArray(playlist.tracks.data)) items.push(...playlist.tracks.data);
      let pages = 0;
      while (next && pages < 100) {
        const page = await fetchItunesJson(next);
        if (page && Array.isArray(page.data)) items.push(...page.data);
        next = page && page.next;
        pages++;
      }

      const tracks = items.filter(track => track && track.id && track.title && track.artist && track.artist.name)
        .map(track => ({
          id: String(track.id),
          title: String(track.title),
          artist: String(track.artist.name),
          duration: Number(track.duration) || 0,
          thumbnail: track.album && (track.album.cover_xl || track.album.cover_big || track.album.cover) || '',
          url: track.link || '',
          platform: 'deezer',
          isExplicit: Boolean(track.explicit_lyrics)
        }));

      if (!tracks.length) throw new Error('No tracks found in this Deezer playlist');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        name: playlist.title || 'Deezer Playlist',
        cover: playlist.picture_xl || playlist.picture_big || playlist.picture || '',
        tracks
      }));
      return true;
    } catch (error) {
      try { logger.error('Deezer playlist import failed: ' + error.message); } catch (_) {}
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: error.message || 'Deezer playlist import failed' }));
      return true;
    }
  }

  if (!isSoundCloud && !isYouTube) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Unsupported link' }));
    return true;
  }

  if (isSoundCloud && !inputUrl.includes('/s-')) {
    try {
      const cleanUrlObj = new URL(inputUrl);
      const toDelete = [];
      for (const key of cleanUrlObj.searchParams.keys()) {
        if (key === 'si' || key.toLowerCase().startsWith('utm_')) {
          toDelete.push(key);
        }
      }
      for (const k of toDelete) cleanUrlObj.searchParams.delete(k);
      inputUrl = cleanUrlObj.toString();
      parsed = new URL(inputUrl);
    } catch (_) {}
  }

  const platform = isSoundCloud ? 'soundcloud' : (host === 'music.youtube.com' ? 'ytmusic' : 'youtube');
  const listId = parsed.searchParams.get('list') || '';

  if (isSoundCloud && /\/likes\/?(?:[?#]|$)/i.test(inputUrl)) {
    try {
      let cid = await refreshSoundCloudClientId(false);
      let user = null;

      try {
        const pageRes = await fetch(inputUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36' } });
        if (pageRes.ok) {
          const pageHtml = await pageRes.text();
          const hyd = pageHtml.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/);
          if (hyd) {
            const list = JSON.parse(hyd[1]);
            user = list.find(x => x.hydratable === 'user')?.data;
          }
        }
      } catch (_) {}

      if (!user) {
        const cleanUserUrl = inputUrl.replace(/\/likes\/?(?:[?#].*)?$/i, '');
        let resolveUrl = `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(cleanUserUrl)}&client_id=${cid}`;
        let resolveRes = await fetch(resolveUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (resolveRes.status === 401 || resolveRes.status === 403) {
          cid = await refreshSoundCloudClientId(true);
          resolveUrl = `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(cleanUserUrl)}&client_id=${cid}`;
          resolveRes = await fetch(resolveUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        }
        if (resolveRes.ok) {
          user = await resolveRes.json();
        }
      }

      const userId = user && (user.id || user.urn?.split(':').pop());
      if (userId) {
        const userName = user.username || user.name || 'User';
        const cover = user.avatar_url || (user.visuals && user.visuals.visuals?.[0]?.visual_url) || '';
        let nextUrl = `https://api-v2.soundcloud.com/users/${userId}/likes?limit=200&client_id=${cid}`;
        let pageCount = 0;
        const allItems = [];

        while (nextUrl && pageCount < 25) {
          pageCount++;
          const fetchUrl = nextUrl.includes('client_id=') ? nextUrl : `${nextUrl}&client_id=${cid}`;
          let lRes = await fetch(fetchUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          if (lRes.status === 401 || lRes.status === 403) {
            cid = await refreshSoundCloudClientId(true);
            const retryUrl = fetchUrl.replace(/client_id=[^&]+/, `client_id=${cid}`);
            lRes = await fetch(retryUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          }
          if (!lRes.ok) break;
          const lData = await lRes.json();
          if (Array.isArray(lData.collection)) {
            allItems.push(...lData.collection);
          }
          nextUrl = lData.next_href || null;
        }

        const tracks = [];
        for (const item of allItems) {
          const t = item?.track || (item?.title ? item : null);
          if (!t || !t.id || !t.title) continue;
          const smartMeta = parseSmartArtistAndTitle(t.title || 'untitled', (t.user && (t.user.username || t.user.name)) || 'unknown artist');
          tracks.push({
            id: String(t.id),
            title: smartMeta.title,
            artist: smartMeta.artist,
            duration: Math.round((t.duration || t.full_duration || 0) / 1000),
            thumbnail: t.artwork_url || (t.user && t.user.avatar_url) || '',
            url: t.permalink_url || '',
            platform: 'soundcloud',
            isCached: false
          });
        }


        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          name: userName + ' - Likes',
          cover,
          tracks
        }));
        return true;
      }
    } catch (scLikesErr) {
      try { logger.error('SoundCloud likes import failed: ' + scLikesErr.message); } catch (_) {}
    }
  }

  if (isSoundCloud && inputUrl.includes('/sets/')) {
    try {
      const secretMatch = inputUrl.match(/\/(s-[a-zA-Z0-9_-]+)/);
      const secretToken = secretMatch ? secretMatch[1] : '';
      let cid = await refreshSoundCloudClientId(false);
      let pl = null;

      try {
        const page = await fetch(inputUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36' } }).then(r => r.text());
        const hyd = page.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/);
        if (hyd) {
          const list = JSON.parse(hyd[1]);
          pl = list.find(x => x.hydratable === 'playlist')?.data;
          if (!pl) {
            for (const item of list) {
              if (item.data && (item.data.kind === 'playlist' || Array.isArray(item.data.tracks))) {
                pl = item.data;
                break;
              }
            }
          }
        }
      } catch (_) {}

      if (!pl) {
        let resolveUrl = `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(inputUrl)}&client_id=${cid}${secretToken ? '&secret_token=' + secretToken : ''}`;
        let resolveRes = await fetch(resolveUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (resolveRes.status === 401 || resolveRes.status === 403) {
          cid = await refreshSoundCloudClientId(true);
          resolveUrl = `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(inputUrl)}&client_id=${cid}${secretToken ? '&secret_token=' + secretToken : ''}`;
          resolveRes = await fetch(resolveUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        }
        if (resolveRes.ok) {
          pl = await resolveRes.json();
        }
      }

      if (pl && Array.isArray(pl.tracks)) {
        const tracksById = new Map();
        for (const t of pl.tracks) {
          if (t && t.title) tracksById.set(t.id, t);
        }
        const missing = pl.tracks.filter(t => t && !t.title).map(t => t.id);
        for (let i = 0; i < missing.length; i += 50) {
          const chunk = missing.slice(i, i + 50);
          try {
            let u = `https://api-v2.soundcloud.com/tracks?ids=${chunk.join(',')}&client_id=${cid}${secretToken ? '&secret_token=' + secretToken : ''}`;
            let tRes = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (tRes.status === 401 || tRes.status === 403) {
              cid = await refreshSoundCloudClientId(true);
              u = `https://api-v2.soundcloud.com/tracks?ids=${chunk.join(',')}&client_id=${cid}${secretToken ? '&secret_token=' + secretToken : ''}`;
              tRes = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            }
            if (tRes.ok) {
              const items = await tRes.json();
              if (Array.isArray(items)) {
                for (const it of items) {
                  if (it && it.id) tracksById.set(it.id, it);
                }
              }
            }
          } catch (_) {}
        }
        const full = pl.tracks.map(t => (t && t.id ? (tracksById.get(t.id) || t) : t)).filter(t => t && t.title);
        const tracks = full.map(t => {
          const smartMeta = parseSmartArtistAndTitle(t.title || 'untitled', (t.user && (t.user.username || t.user.name)) || 'unknown artist');
          return {
            id: String(t.id),
            title: smartMeta.title,
            artist: smartMeta.artist,
            duration: Math.round((t.duration || t.full_duration || 0) / 1000),
            thumbnail: t.artwork_url || (t.user && t.user.avatar_url) || '',
            url: t.permalink_url || '',
            platform: 'soundcloud',
            isCached: false
          };
        });

        const plCover = pl.artwork_url || '';
        if (tracks.length > 0) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            name: pl.title || 'SoundCloud Playlist',
            cover: plCover,
            tracks
          }));
          return true;
        }
      }
    } catch (_) {}
  }
  const targetUrl = (isYouTube && listId) ? ('https://www.youtube.com/playlist?list=' + encodeURIComponent(listId)) : inputUrl;
  const args = [
    '--dump-single-json',
    '--ignore-errors',
    '--no-warnings',
    '--playlist-end',
    '5000'
  ];
  if (isYouTube) {
    args.unshift('--flat-playlist');
    args.push('--extractor-args', YT_EXTRACTOR_ARGS);
  }
  args.push('--', targetUrl);

  try {
    let raw = await executeYtDlp(args, 60000);
    let data = JSON.parse(raw);
    let entries = Array.isArray(data.entries) ? data.entries : [data];

    if (entries.length > 0 && !entries[0].title && args.includes('--flat-playlist')) {
      const deepArgs = args.filter(a => a !== '--flat-playlist');
      const deepRaw = await executeYtDlp(deepArgs, 60000);
      data = JSON.parse(deepRaw);
      entries = Array.isArray(data.entries) ? data.entries : [data];
    }

    const tracks = [];

    for (const item of entries) {
      if (!item || !item.id) continue;
      if (item.title === '[Private video]' || item.title === '[Deleted video]') continue;

      const trackUrl = isYouTube
        ? `https://www.youtube.com/watch?v=${item.id}`
        : (item.webpage_url || item.url);
      if (!trackUrl) continue;

      let rawTitleVal = (item.title || item.track || item.fulltitle || item.name || '').trim();
      let rawArtistVal = (item.artist || (Array.isArray(item.artists) ? item.artists.join(', ') : '') || item.creator || item.channel || item.uploader || item.album_artist || '').trim();
      const smartMeta = parseSmartArtistAndTitle(rawTitleVal, rawArtistVal);
      let titleVal = smartMeta.title;
      let artistVal = smartMeta.artist;

      let thumbnail = '';
      if (isYouTube) {
        thumbnail = `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
      } else {
        if (Array.isArray(item.thumbnails) && item.thumbnails.length > 0) {
          const t = item.thumbnails.find(x => x.id === 't500x500' || x.id === 'large' || x.id === 'crop' || x.id === 'original') || item.thumbnails[item.thumbnails.length - 1];
          thumbnail = (t && t.url) ? t.url : '';
        }
        if (!thumbnail) thumbnail = item.thumbnail || item.artwork_url || item.avatar_url || '';
      }

      tracks.push({
        id: String(item.id),
        title: titleVal,
        artist: artistVal,
        duration: Math.round(item.duration || 0),
        thumbnail,
        url: trackUrl,
        platform,
        isCached: false
      });
    }

    if (!tracks.length) {
      if (isYouTube && listId) {
        const fallbackPl = await fetchYoutubePlaylistDirect(listId, platform);
        if (fallbackPl && fallbackPl.tracks && fallbackPl.tracks.length > 0) {
          const fbCover = fallbackPl.cover || '';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            name: fallbackPl.name || data.title || 'YouTube Playlist',
            cover: fbCover,
            tracks: fallbackPl.tracks
          }));
          return true;
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'No tracks found' }));
      return true;
    }

    let cover = data.coverUrl || data.ogImage || '';
    if (!cover && Array.isArray(data.thumbnails) && data.thumbnails.length > 0) {
      const last = data.thumbnails[data.thumbnails.length - 1];
      cover = (last && last.url) ? last.url : (typeof last === 'string' ? last : '');
    }
    if (!cover && data.thumbnail) {
      cover = typeof data.thumbnail === 'string' ? data.thumbnail : (data.thumbnail.url || '');
    }
    if (!cover && tracks.length === 1 && tracks[0] && tracks[0].thumbnail) {
      cover = tracks[0].thumbnail;
    }
    if (!cover) cover = '';

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, name: data.title || 'Imported playlist', cover, tracks }));
    return true;
  } catch (err) {
    if (isYouTube && listId) {
      try {
        const fallbackPl = await fetchYoutubePlaylistDirect(listId, platform);
        if (fallbackPl && fallbackPl.tracks && fallbackPl.tracks.length > 0) {
          const fbCover = fallbackPl.cover || '';
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            name: fallbackPl.name || 'YouTube Playlist',
            cover: fbCover,
            tracks: fallbackPl.tracks
          }));
          return true;
        }
      } catch (_) {}
    }
    try { logger.error('Playlist import failed: ' + inputUrl, err); } catch (_) {}
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: err.message }));
    return true;
  }
}


module.exports = {
  initPlaylistController,
  fetchYoutubePlaylistDirect,
  handlePlaylistImport
};
