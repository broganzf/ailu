"use strict";

const url = require('url');

let handleBrandIcon = () => {};
let handleSpotifyImport = () => {};
let handleAppleImport = () => {};
let handleYandexImport = () => {};
let handlePlaylistImport = () => {};
let handleTikTokImport = () => {};
let handleVkImport = () => {};
let fetchTrackCoverUrl = async () => '';
let fetchTrackCredits = async () => null;
let handleAlbumSearch = () => {};
let handlePlaylistSearch = () => {};
let handleAlbumTracks = () => {};
let handleHotPicks = () => {};
let handleSpotifyAuthRoute = async () => false;
let handleSearch = () => {};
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
  if (deps.fetchTrackCredits) fetchTrackCredits = deps.fetchTrackCredits;
  if (deps.handleAlbumSearch) handleAlbumSearch = deps.handleAlbumSearch;
  if (deps.handlePlaylistSearch) handlePlaylistSearch = deps.handlePlaylistSearch;
  if (deps.handleAlbumTracks) handleAlbumTracks = deps.handleAlbumTracks;
  if (deps.handleHotPicks) handleHotPicks = deps.handleHotPicks;
  if (deps.handleSpotifyAuthRoute) handleSpotifyAuthRoute = deps.handleSpotifyAuthRoute;
  if (deps.handleSearch) handleSearch = deps.handleSearch;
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
    return handleBrandIcon(req, res, parsedUrl.query.name || '');
  }

if (parsedUrl.pathname === '/api/spotify-import') {
    const spotifyUrl = parsedUrl.query.url || '';
    return handleSpotifyImport(req, res, spotifyUrl);
  }

if (parsedUrl.pathname === '/api/apple-import') {
    const appleUrl = parsedUrl.query.url || '';
    return handleAppleImport(req, res, appleUrl);
  }

if (parsedUrl.pathname === '/api/yandex-import') {
    const yandexUrl = parsedUrl.query.url || '';
    return handleYandexImport(req, res, yandexUrl);
  }

if (parsedUrl.pathname === '/api/playlist-import') {
    const playlistUrl = parsedUrl.query.url || '';
    return handlePlaylistImport(req, res, playlistUrl);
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
    return handleTikTokImport(req, res, inputUrl);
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
    return handleVkImport(req, res, payload);
  }

if (parsedUrl.pathname === '/api/track-cover') {
    const artist = (parsedUrl.query && parsedUrl.query.artist) || '';
    const title = (parsedUrl.query && parsedUrl.query.title) || '';
    const cover = await fetchTrackCoverUrl(artist, title);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: !!cover, cover: cover || '' }));
  }

if (parsedUrl.pathname === '/api/track-credits') {
    const artist = (parsedUrl.query && parsedUrl.query.artist) || '';
    const title = (parsedUrl.query && parsedUrl.query.title) || '';
    const credits = await fetchTrackCredits(artist, title);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, credits }));
  }

if (parsedUrl.pathname === '/api/albums/search') {
    return handleAlbumSearch(req, res, parsedUrl);
  }

if (parsedUrl.pathname === '/api/playlists/search') {
    return handlePlaylistSearch(req, res, parsedUrl);
  }

if (parsedUrl.pathname === '/api/albums/tracks' || parsedUrl.pathname === '/api/album' || parsedUrl.pathname === '/api/album-tracks') {
    return handleAlbumTracks(req, res, parsedUrl);
  }

if (parsedUrl.pathname === '/api/hot') {
    return handleHotPicks(req, res, parsedUrl);
  }

  if (await handleSpotifyAuthRoute(req, res, parsedUrl)) {
    return true;
  }

if (parsedUrl.pathname === '/api/search') {
    const q = parsedUrl.query.q || '';
    const platform = parsedUrl.query.platform || 'ytmusic';
    const limit = parseInt(parsedUrl.query.limit || '12', 10);
    const offset = parseInt(parsedUrl.query.offset || '0', 10);
    return handleSearch(req, res, q, platform, limit, offset);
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
    return res.end(JSON.stringify({ online: Boolean(online) }));
  }

if (parsedUrl.pathname === '/api/trending') {
    return handleTrending(req, res);
  }

if (parsedUrl.pathname === '/api/top-chart') {
    return handleTopChart(req, res);
  }

if (parsedUrl.pathname === '/api/youtube-account-info') {
    const loggedIn = hasYtLoginCookies();
    const user = loggedIn ? await fetchYoutubeAccountProfileFromCookies() : null;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, loggedIn, user }));
  }

if (parsedUrl.pathname === '/api/artist') {
    const name = parsedUrl.query.name || '';
    const hintTrack = parsedUrl.query.hintTrack || '';
    if (!name) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Missing artist name' }));
    }
    const info = await fetchArtistInfo(name, hintTrack);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, artist: info }));
  }


  return false;
}

module.exports = {
  initDiscoveryMediaRoutesController,
  handleDiscoveryAndImportRoute
};
