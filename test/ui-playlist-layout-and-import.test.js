'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseRequestUrl } = require('../src/server/utils/network');
const spotifyImportController = require('../src/server/controllers/spotify-import.controller');
const spotifyAuthController = require('../src/server/controllers/spotify-auth.controller');

function createCaptureRes() {
  let statusCode = 200;
  let body = '';
  return {
    writeHead(code) { statusCode = code; },
    end(chunk = '') { body += String(chunk); },
    result() { return { statusCode, json: body ? JSON.parse(body) : null }; }
  };
}

test('ui-layout: downloads-preview.css scopes .action-bar flex row away from #view-playlist-detail and overrides collapse inactive views', () => {
  const downloadsCss = fs.readFileSync(path.join(__dirname, '../src/renderer/styles/views/downloads.css'), 'utf8');
  assert.equal(/(?:^|\n)\s*#view-playlist-detail\s*,/.test(downloadsCss), false, '#view-playlist-detail must not be grouped into horizontal .action-bar flex rule');
  assert.match(downloadsCss, /#view-playlist-detail\s+\.action-bar\s*,/);

  const overridesCss = fs.readFileSync(path.join(__dirname, '../src/renderer/styles/overrides/search-v2-and-artist-overrides.css'), 'utf8');
  assert.match(overridesCss, /\.content-view:not\(\.active\)\s*\{\s*display:\s*none\s*!important;/);
  assert.match(overridesCss, /:is\(#view-playlist-detail,\s*#view-favorites\)\s+:is\(\.sp-th-plays,\s*\.track-row-col-plays\)\s*\{\s*display:\s*none\s*!important;/);
  assert.match(overridesCss, /#btn-top-profile-menu\s*\{\s*display:\s*none\s*!important;/);
});

test('ui-layout: track table columns avoid unconditional fade masks and .track-row-title hugs inline badges', () => {
  const tvkPolishCss = fs.readFileSync(path.join(__dirname, '../src/renderer/styles/components/tv-karaoke-polish.css'), 'utf8');
  assert.match(tvkPolishCss, /\.track-row-title\s*\{[\s\S]*?flex:\s*0\s+1\s+auto\s*!important;/);

  const iconsCss = fs.readFileSync(path.join(__dirname, '../src/renderer/styles/base/typography-and-icons.css'), 'utf8');
  const colRuleMatch = iconsCss.match(/\.track-row-col-album,\s*\.track-row-col-plays,\s*\.track-row-col-date\s*\{([^}]*)\}/);
  assert.ok(colRuleMatch, 'expected .track-row-col-* rule in icons-and-artist-links.css');
  assert.match(colRuleMatch[1], /text-overflow:\s*ellipsis/);
  assert.match(colRuleMatch[1], /mask-image:\s*none\s*!important/);

  const playbarCss = fs.readFileSync(path.join(__dirname, '../src/renderer/styles/components/playbar.css'), 'utf8');
  const trackMetaMatch = playbarCss.match(/\.track-meta\s*\{([^}]*)\}/);
  assert.ok(trackMetaMatch);
  assert.match(trackMetaMatch[1], /flex:\s*0\s+1\s+auto/);
});

test('ui-defaults: defaults.json and index.html ship visible scrubber timestamps, clean sidebar width/icons, and inline window controls', () => {
  const defaults = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/renderer/defaults.json'), 'utf8'));
  assert.equal(defaults.ailu_adv_autohide_timestamps, 'false', 'scrubber timestamps should be visible by default');
  assert.equal(defaults.ailu_show_source_logo, '0', 'repetitive per-row source logos should be off by default');
  assert.equal(defaults.ailu_sidebar_width, '300');
  assert.equal(defaults.ailu_track_row_height, '56');

  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  assert.match(html, /id="top-nav-win-controls"/);
  assert.match(html, /id="btn-top-close"/);
  const plTabMatch = html.match(/class="sb-lib-icon-tab active"[^>]*data-lib-filter="playlists"[\s\S]*?<\/button>/);
  assert.ok(plTabMatch, 'expected playlists icon tab in sidebar');
  assert.equal(plTabMatch[0].includes('M4,19V10'), false, 'playlists library filter must not use the Home house icon');
});

test('spotify-importers: handleSpotifyImport and /api/spotify-library preserve album names on imported tracks', async () => {
  spotifyImportController.initSpotifyImportController({
    loadSpotifyAuth: () => {},
    getSpotifyAuth: () => ({ token: 'mock-tok' }),
    spotifyGetWithRetry: async () => ({
      status: 200,
      body: JSON.stringify({
        name: 'm7e6j1',
        images: [{ url: 'https://i.scdn.co/image/cover1' }],
        tracks: {
          total: 2,
          next: null,
          items: [
            {
              track: {
                id: '1111111111111111111111',
                name: 'the feeling',
                artists: [{ name: 'Steve Lacy' }],
                album: { name: 'Oh yeah?', images: [{ url: 'https://i.scdn.co/image/t1' }] },
                duration_ms: 276000
              }
            },
            {
              track: {
                id: '2222222222222222222222',
                name: 'Malcolm In The Middle',
                artists: [{ name: 'Malcolm Todd' }],
                album: { name: 'Malcolm Todd', images: [{ url: 'https://i.scdn.co/image/t2' }] },
                duration_ms: 159000
              }
            }
          ]
        }
      })
    })
  });

  const importRes = createCaptureRes();
  await spotifyImportController.handleSpotifyImport({}, importRes, 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
  const imp = importRes.result();
  assert.equal(imp.statusCode, 200);
  assert.equal(imp.json.tracks[0].album, 'Oh yeah?');
  assert.equal(imp.json.tracks[1].album, 'Malcolm Todd');

  const origGet = require('https').get;
  const { PassThrough } = require('stream');
  require('https').get = (url, _opts, cb) => {
    const pathname = new URL(url).pathname;
    const response = new PassThrough();
    response.statusCode = 200;
    response.headers = {};
    let payload = { items: [], next: null };
    if (pathname === '/v1/me/tracks') {
      payload = {
        items: [{
          track: {
            name: 'Earrings',
            artists: [{ name: 'Malcolm Todd' }],
            album: { name: 'Sweet Boy', images: [{ url: 'https://i.scdn.co/image/sb' }] },
            explicit: true,
            duration_ms: 152000
          }
        }],
        next: null
      };
    } else if (pathname === '/v1/me/playlists') {
      payload = { items: [{ id: 'pl1', name: 'm7e6j1' }], next: null };
    } else if (pathname.includes('/v1/playlists/pl1/')) {
      payload = {
        items: [{
          track: {
            name: 'Ghost Town',
            artists: [{ name: 'Kanye West' }],
            album: { name: 'ye', images: [{ url: 'https://i.scdn.co/image/ye' }] },
            explicit: true,
            duration_ms: 271000
          }
        }],
        next: null
      };
    }
    process.nextTick(() => {
      cb(response);
      response.end(JSON.stringify(payload));
    });
    return { on() { return this; }, destroy() {} };
  };

  try {
    spotifyAuthController.loadSpotifyAuth();
    spotifyAuthController.getSpotifyAuth().token = 'mock-tok';
    spotifyAuthController.getSpotifyAuth().expiresAt = Date.now() + 3600 * 1000;
    const libRes = createCaptureRes();
    const parsed = parseRequestUrl('/api/spotify-library?likes=1&playlists=1');
    await spotifyAuthController.handleSpotifyAuthRoute({}, libRes, parsed);
    const lib = libRes.result();
    assert.equal(lib.statusCode, 200);
    assert.equal(lib.json.likes[0].album, 'Sweet Boy');
    assert.equal(lib.json.playlists[0].tracks[0].album, 'ye');
  } finally {
    require('https').get = origGet;
  }
});

test('playback-queue: playing from favorites queues all liked songs instead of truncating to single-track autoplay', () => {
  const playbackSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/playback/player.js'), 'utf8');
  assert.ok(!/isAutoplayContext\s*=[\s\S]*?context === 'favorites'/.test(playbackSrc), 'context === "favorites" must not be classified as isAutoplayContext');
  assert.match(playbackSrc, /isAutoplayContext\s*=[\s\S]*?\(context === 'search' \|\| context === 'history'\)/, 'only transient single-track contexts (search/history) should trigger single-track autoplay queueing');
});

test('album-navigation: clicking album column or context menu navigates to album view', () => {
  const searchSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/search/search.js'), 'utf8');
  assert.match(searchSrc, /function openTrackAlbum\(track,\s*albumName\)/, 'openTrackAlbum must be defined');
  assert.match(searchSrc, /window\.openTrackAlbum\s*=\s*openTrackAlbum/, 'openTrackAlbum must be exposed on window');

  const trackRowsSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/library/track-rows.js'), 'utf8');
  assert.match(trackRowsSrc, /const albumEl = e\.target\.closest\('\.track-row-col-album'\)/, 'track row click must detect album column');
  assert.match(trackRowsSrc, /openTrackAlbum\(track,\s*albumName\)/, 'album click must invoke openTrackAlbum');
  assert.match(trackRowsSrc, /id:\s*'go-to-album'/, 'context menu must provide Go to album option');
  assert.match(trackRowsSrc, /id:\s*'go-to-artist'/, 'context menu must provide Go to artist option');

  const trackRowsCss = fs.readFileSync(path.join(__dirname, '../src/renderer/styles/components/track-rows.css'), 'utf8');
  assert.match(trackRowsCss, /\.track-row-col-album\s*\{[\s\S]*?cursor:\s*pointer;/);
  assert.match(trackRowsCss, /\.track-row-col-album:not\(:empty\):hover\s*\{[\s\S]*?text-decoration:\s*underline;/);
});
