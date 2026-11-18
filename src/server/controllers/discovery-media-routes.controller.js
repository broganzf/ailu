"use strict";

let handleBrandIcon = () => {};
let handleSpotifyImport = () => {};
let handleAppleImport = () => {};
let handleYandexImport = () => {};
let handlePlaylistImport = () => {};
let handleTikTokImport = () => {};
let handleVkImport = () => {};
let fetchTrackCoverUrl = async () => '';
let fetchTrackMetaBrief = null;
let fetchTrackCredits = async () => null;
let handleAlbumSearch = () => {};
let handlePlaylistSearch = () => {};
let handleAlbumTracks = () => {};
let handleHotPicks = () => {};
let handleSpotifyAuthRoute = async () => false;
let handleSearch = () => {};
let handleSearchSuggest = () => {};
let handleArtistSearch = () => {};
let handleLyricsSnippetSearch = () => {};
let handleResolveSearchUrl = () => {};
let handleVibeRecommendations = () => {};
let checkNetConnectivity = async () => false;
let handleTrending = () => {};
let handleTopChart = () => {};
let hasYtLoginCookies = () => false;
let fetchYoutubeAccountProfileFromCookies = async () => null;
let fetchArtistInfo = async () => ({});
let safeJsonParse = (val, fb) => fb;
let MAX_BODY_BYTES = 2 * 1024 * 1024;

function initDiscoveryMediaRoutesController(deps) {
  if (deps.handleBrandIcon) handleBrandIcon = deps.handleBrandIcon;
  if (deps.handleSpotifyImport) handleSpotifyImport = deps.handleSpotifyImport;
  if (deps.handleAppleImport) handleAppleImport = deps.handleAppleImport;
  if (deps.handleYandexImport) handleYandexImport = deps.handleYandexImport;
  if (deps.handlePlaylistImport) handlePlaylistImport = deps.handlePlaylistImport;
  if (deps.handleTikTokImport) handleTikTokImport = deps.handleTikTokImport;
  if (deps.handleVkImport) handleVkImport = deps.handleVkImport;
  if (deps.fetchTrackCoverUrl) fetchTrackCoverUrl = deps.fetchTrackCoverUrl;
  if (deps.fetchTrackMetaBrief) fetchTrackMetaBrief = deps.fetchTrackMetaBrief;
  if (deps.fetchTrackCredits) fetchTrackCredits = deps.fetchTrackCredits;
  if (deps.handleAlbumSearch) handleAlbumSearch = deps.handleAlbumSearch;
  if (deps.handlePlaylistSearch) handlePlaylistSearch = deps.handlePlaylistSearch;
  if (deps.handleAlbumTracks) handleAlbumTracks = deps.handleAlbumTracks;
  if (deps.handleHotPicks) handleHotPicks = deps.handleHotPicks;
  if (deps.handleSpotifyAuthRoute) handleSpotifyAuthRoute = deps.handleSpotifyAuthRoute;
  if (deps.handleSearch) handleSearch = deps.handleSearch;
  if (deps.handleSearchSuggest) handleSearchSuggest = deps.handleSearchSuggest;
  if (deps.handleArtistSearch) handleArtistSearch = deps.handleArtistSearch;
  if (deps.handleLyricsSnippetSearch) handleLyricsSnippetSearch = deps.handleLyricsSnippetSearch;
  if (deps.handleResolveSearchUrl) handleResolveSearchUrl = deps.handleResolveSearchUrl;
  if (deps.handleVibeRecommendations) handleVibeRecommendations = deps.handleVibeRecommendations;
  if (deps.checkNetConnectivity) checkNetConnectivity = deps.checkNetConnectivity;
  if (deps.handleTrending) handleTrending = deps.handleTrending;
  if (deps.handleTopChart) handleTopChart = deps.handleTopChart;
  if (deps.hasYtLoginCookies) hasYtLoginCookies = deps.hasYtLoginCookies;
  if (deps.fetchYoutubeAccountProfileFromCookies) fetchYoutubeAccountProfileFromCookies = deps.fetchYoutubeAccountProfileFromCookies;
  if (deps.fetchArtistInfo) fetchArtistInfo = deps.fetchArtistInfo;
  if (deps.safeJsonParse) safeJsonParse = deps.safeJsonParse;
  if (deps.MAX_BODY_BYTES) MAX_BODY_BYTES = deps.MAX_BODY_BYTES;
}

async function handleDiscoveryAndImportRoute(req, res, parsedUrl) {
if (parsedUrl.pathname === '/api/brand-icon') {
    await handleBrandIcon(req, res, parsedUrl.query.name || '');
    return true;
  }

if (parsedUrl.pathname === '/api/spotify-import') {
    const spotifyUrl = parsedUrl.query.url || '';
    await handleSpotifyImport(req, res, spotifyUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/apple-import') {
    const appleUrl = parsedUrl.query.url || '';
    await handleAppleImport(req, res, appleUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/yandex-import') {
    const yandexUrl = parsedUrl.query.url || '';
    await handleYandexImport(req, res, yandexUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/playlist-import') {
    const playlistUrl = parsedUrl.query.url || '';
    await handlePlaylistImport(req, res, playlistUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/tiktok-import') {
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
      req.on('end', () => {
        const payload = safeJsonParse(body, {});
        const inputUrl = payload.url || parsedUrl.query.url || '';
        return handleTikTokImport(req, res, inputUrl);
      });
      return true;
    }
    const inputUrl = parsedUrl.query.url || '';
    await handleTikTokImport(req, res, inputUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/vk-import') {
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
      req.on('end', () => {
        const payload = safeJsonParse(body, {});
        return handleVkImport(req, res, payload);
      });
      return true;
    }
    const payload = { url: parsedUrl.query.url || '', text: parsedUrl.query.text || '' };
    await handleVkImport(req, res, payload);
    return true;
  }

if (parsedUrl.pathname === '/api/track-cover') {
    const artist = (parsedUrl.query && parsedUrl.query.artist) || '';
    const title = (parsedUrl.query && parsedUrl.query.title) || '';
    const brief = typeof fetchTrackMetaBrief === 'function'
      ? await fetchTrackMetaBrief(artist, title)
      : { cover: await fetchTrackCoverUrl(artist, title), album: '' };
    const cover = (brief && brief.cover) || '';
    const album = (brief && brief.album) || '';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: !!(cover || album), cover, album }));
    return true;
  }

if (parsedUrl.pathname === '/api/track-credits') {
    const artist = (parsedUrl.query && parsedUrl.query.artist) || '';
    const title = (parsedUrl.query && parsedUrl.query.title) || '';
    const credits = await fetchTrackCredits(artist, title);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, credits }));
    return true;
  }

if (parsedUrl.pathname === '/api/albums/search') {
    await handleAlbumSearch(req, res, parsedUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/playlists/search') {
    await handlePlaylistSearch(req, res, parsedUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/albums/tracks' || parsedUrl.pathname === '/api/album' || parsedUrl.pathname === '/api/album-tracks') {
    await handleAlbumTracks(req, res, parsedUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/hot') {
    await handleHotPicks(req, res, parsedUrl);
    return true;
  }

  if (await handleSpotifyAuthRoute(req, res, parsedUrl)) {
    return true;
  }

if (parsedUrl.pathname === '/api/search/suggest') {
    await handleSearchSuggest(req, res, parsedUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/search/artists') {
    await handleArtistSearch(req, res, parsedUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/search/lyrics') {
    await handleLyricsSnippetSearch(req, res, parsedUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/search/resolve-url') {
    await handleResolveSearchUrl(req, res, parsedUrl);
    return true;
  }

if (parsedUrl.pathname === '/api/search') {
    const q = parsedUrl.query.q || '';
    const platform = parsedUrl.query.platform || 'ytmusic';
    const limit = parseInt(parsedUrl.query.limit || '12', 10);
    const offset = parseInt(parsedUrl.query.offset || '0', 10);
    await handleSearch(req, res, q, platform, limit, offset);
    return true;
  }

if (parsedUrl.pathname === '/api/vibe' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', () => {
      const payload = safeJsonParse(body, {});
      handleVibeRecommendations(req, res, payload);
    });
    return true;
  }

if (parsedUrl.pathname === '/api/net-check') {
    const online = await checkNetConnectivity();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ online: Boolean(online) }));
    return true;
  }

if (parsedUrl.pathname === '/api/trending') {
    await handleTrending(req, res);
    return true;
  }

if (parsedUrl.pathname === '/api/top-chart') {
    await handleTopChart(req, res);
    return true;
  }

if (parsedUrl.pathname === '/api/youtube-account-info') {
    const loggedIn = hasYtLoginCookies();
    const user = loggedIn ? await fetchYoutubeAccountProfileFromCookies() : null;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, loggedIn, user }));
    return true;
  }

if (parsedUrl.pathname === '/api/artist') {
    const name = parsedUrl.query.name || '';
    const hintTrack = parsedUrl.query.hintTrack || '';
    if (!name) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Missing artist name' }));
      return true;
    }
    const info = await fetchArtistInfo(name, hintTrack);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, artist: info }));
    return true;
  }


  return false;
}

module.exports = {
  initDiscoveryMediaRoutesController,
  handleDiscoveryAndImportRoute
};
