"use strict";

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const {
  foldStylizedText,
  boundedEditDistance,
  scoreSearchQueryMatch
} = require('../src/shared/search-text');

function httpRequestJson(port, urlPath, token = '') {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) headers['X-Ailu-Token'] = token;
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: urlPath,
      method: 'GET',
      headers
    }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function mockHttpsStream(callback, statusCode, bodyPayload) {
  const req = new EventEmitter();
  req.write = () => {};
  req.destroy = () => {};
  req.end = () => {
    process.nextTick(() => {
      const res = new EventEmitter();
      res.statusCode = statusCode;
      res.headers = { 'content-type': 'application/json' };
      res.setEncoding = () => {};
      res.resume = () => {};
      callback(res);
      const str = typeof bodyPayload === 'string' ? bodyPayload : JSON.stringify(bodyPayload);
      res.emit('data', str);
      res.emit('end');
    });
  };
  return req;
}

test('search-text & cleanSearchResults handle stylized punctuation, typos, and official-vs-derivative ranking', () => {
  const { cleanSearchResults } = require('../src/server/utils/search-cleanup');

  assert.equal(foldStylizedText('FE!N'), 'fein');
  assert.equal(foldStylizedText('A$AP Rocky & $uicideboy$'), 'asap rocky and suicideboys');
  assert.equal(boundedEditDistance('ligts', 'lights', 2), 1);
  assert.equal(boundedEditDistance('teh', 'the', 2), 1);

  const candidates = [
    { id: 'slowed', title: 'Blinding Lights (Slowed + Reverb)', artist: 'User123', platform: 'soundcloud', duration: 240 },
    { id: 'official', title: 'Blinding Lights', artist: 'The Weeknd', album: 'After Hours', platform: 'ytmusic', duration: 200 },
    { id: 'fein', title: 'FE!N', artist: 'Travis Scott', album: 'UTOPIA', platform: 'ytmusic', duration: 191 }
  ];

  // Typo "ligts" + "weeknd" still finds official Blinding Lights and ranks it above unrequested Slowed + Reverb
  const typoRanked = cleanSearchResults(candidates, 'blinding ligts weeknd');
  assert.equal(typoRanked[0].id, 'official');

  // Stylized "fein travis" matches "FE!N"
  const feinRanked = cleanSearchResults(candidates, 'fein travis');
  assert.deepEqual(feinRanked.map(t => t.id), ['fein']);

  // Explicit "slowed" query boosts the slowed edit above bare official
  const pairForSlowed = [
    { id: 'official', title: 'Blinding Lights', artist: 'The Weeknd', album: 'After Hours', platform: 'ytmusic', duration: 200 },
    { id: 'slowed', title: 'Blinding Lights (Slowed + Reverb)', artist: 'The Weeknd', platform: 'soundcloud', duration: 240 }
  ];
  const slowedRanked = cleanSearchResults(pairForSlowed, 'blinding lights slowed');
  assert.equal(slowedRanked[0].id, 'slowed');
  assert.ok(scoreSearchQueryMatch('blinding lights', pairForSlowed[0]).score > scoreSearchQueryMatch('blinding lights', pairForSlowed[1]).score);
});

test('Search v2 endpoints (/suggest, /artists, /lyrics, /resolve-url) enforce X-Ailu-Token and parse upstream responses', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-search-v2-'));
  const oldDataDir = process.env.AILU_DATA_DIR;
  const oldHttpsGet = https.get;
  const oldHttpsRequest = https.request;
  const oldSessionFetch = global.ailuSessionFetch;
  process.env.AILU_DATA_DIR = tmpDir;
  delete global.ailuSessionFetch;

  let serverModule;
  let port = 0;

  try {
    https.request = (urlOrOpts, maybeOpts, maybeCb) => {
      const opts = typeof urlOrOpts === 'string' ? Object.assign(new URL(urlOrOpts), maybeOpts || {}) : urlOrOpts;
      const cb = typeof maybeOpts === 'function' ? maybeOpts : maybeCb;
      const p = opts.path || opts.pathname || '';
      if (p.includes('get_search_suggestions')) {
        return mockHttpsStream(cb, 200, {
          contents: [{
            searchSuggestionsSectionRenderer: {
              contents: [
                { searchSuggestionRenderer: { navigationEndpoint: { searchEndpoint: { query: 'the weeknd blinding lights' } } } },
                {
                  musicResponsiveListItemRenderer: {
                    flexColumns: [
                      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Blinding Lights' }] } } },
                      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Song • The Weeknd • After Hours' }] } } }
                    ],
                    playlistItemData: { videoId: 'fHI8X4OXluQ' },
                    thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: 'https://lh3.googleusercontent.com/abc=w120-h120' }] } } }
                  }
                }
              ]
            }
          }]
        });
      }
      if (p.includes('/youtubei/v1/search')) {
        return mockHttpsStream(cb, 200, {
          contents: {
            tabbedSearchResultsRenderer: {
              tabs: [{
                tabRenderer: {
                  content: {
                    sectionListRenderer: {
                      contents: [{
                        musicShelfRenderer: {
                          contents: [{
                            musicResponsiveListItemRenderer: {
                              flexColumns: [
                                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'The Weeknd' }] } } },
                                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Artist • 65M subscribers' }] } } }
                              ],
                              badges: [{ musicInlineBadgeRenderer: { icon: { iconType: 'MUSIC_OFFICIAL_ARTIST_BADGE' } } }],
                              thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: 'https://lh3.googleusercontent.com/wknd=w120-h120' }] } } }
                            }
                          }]
                        }
                      }]
                    }
                  }
                }
              }]
            }
          }
        });
      }
      return mockHttpsStream(cb, 200, {});
    };

    https.get = (urlOrOpts, maybeOpts, maybeCb) => {
      const urlStr = typeof urlOrOpts === 'string' ? urlOrOpts : (urlOrOpts.href || `https://${urlOrOpts.hostname}${urlOrOpts.path || ''}`);
      const cb = typeof maybeOpts === 'function' ? maybeOpts : maybeCb;
      const sendGet = (code, payload) => {
        const r = mockHttpsStream(cb, code, payload);
        r.end();
        return r;
      };
      if (urlStr.includes('api.deezer.com/search/artist')) {
        return sendGet(200, {
          data: [
            { name: 'The Weeknd', picture_xl: 'https://cdn.deezer.com/wknd_xl.jpg', nb_fan: 14500000 },
            { name: 'Weeknd Vibes', picture_xl: 'https://cdn.deezer.com/vibes.jpg', nb_fan: 200 }
          ]
        });
      }
      if (urlStr.includes('lrclib.net/api/search')) {
        return sendGet(200, [
          {
            id: 99,
            trackName: 'Blinding Lights',
            artistName: 'The Weeknd',
            albumName: 'After Hours',
            duration: 200,
            plainLyrics: "I've been tryna call\nI said, ooh, I'm blinded by the lights\nNo, I can't sleep until I feel your touch"
          }
        ]);
      }
      if (urlStr.includes('genius.com/api/search/lyric')) {
        return sendGet(200, {
          response: {
            sections: [{
              type: 'lyric',
              hits: [{
                highlights: [{ value: "I said, ooh, I'm blinded by the lights" }],
                result: {
                  id: 5001,
                  title: 'Blinding Lights',
                  primary_artist: { name: 'The Weeknd' },
                  song_art_image_url: 'https://images.genius.com/after_hours.jpg'
                }
              }]
            }]
          }
        });
      }
      if (urlStr.includes('youtube.com/oembed')) {
        return sendGet(200, {
          title: 'Starboy',
          author_name: 'The Weeknd - Topic'
        });
      }
      if (urlStr.includes('open.spotify.com/embed/track/')) {
        const nextJson = JSON.stringify({
          props: {
            pageProps: {
              state: {
                data: {
                  entity: {
                    title: 'Timeless',
                    subtitle: 'The Weeknd, Playboi Carti',
                    duration: 256000,
                    coverArt: { sources: [{ url: 'https://i.scdn.co/image/timeless' }] }
                  }
                }
              }
            }
          }
        });
        return sendGet(200, `<html><body><script id="__NEXT_DATA__" type="application/json">${nextJson}</script></body></html>`);
      }
      return sendGet(200, {});
    };

    delete require.cache[require.resolve('../src/server/server')];
    serverModule = require('../src/server/server');
    port = await serverModule.startServer(0);
    const token = serverModule.getServerToken();

    // 1. Token boundary check
    const unauth = await httpRequestJson(port, '/api/search/suggest?q=weeknd');
    assert.equal(unauth.status, 403);

    // 2. Live suggestions
    const sug = await httpRequestJson(port, '/api/search/suggest?q=weeknd', token);
    assert.equal(sug.status, 200);
    assert.equal(sug.data.success, true);
    assert.ok(sug.data.suggestions.includes('the weeknd blinding lights'));
    assert.equal(sug.data.entities[0].kind, 'track');
    assert.equal(sug.data.entities[0].track.id, 'fHI8X4OXluQ');

    // 3. Deduped multi-artist search
    const art = await httpRequestJson(port, '/api/search/artists?q=The%20Weeknd', token);
    assert.equal(art.status, 200);
    assert.equal(art.data.artists[0].name, 'The Weeknd');
    assert.equal(art.data.artists[0].isVerified, true);
    assert.equal(art.data.artists[0].fans, 14500000);

    // 4. Lyrics snippet search
    const lyr = await httpRequestJson(port, '/api/search/lyrics?q=' + encodeURIComponent('lyrics: blinded by the lights'), token);
    assert.equal(lyr.status, 200);
    assert.equal(lyr.data.tracks.length, 1, 'Genius + LRCLIB duplicate song is merged');
    assert.equal(lyr.data.tracks[0].title, 'Blinding Lights');
    assert.equal(lyr.data.tracks[0].album, 'After Hours');
    assert.match(lyr.data.tracks[0].matchedLyric, /blinded by the lights/i);

    // 5. Direct URL / URI resolution (YouTube + Spotify URI)
    const ytResolved = await httpRequestJson(port, '/api/search/resolve-url?url=' + encodeURIComponent('https://youtu.be/fHI8X4OXluQ'), token);
    assert.equal(ytResolved.status, 200);
    assert.equal(ytResolved.data.kind, 'track');
    assert.equal(ytResolved.data.track.artist, 'The Weeknd');

    const spResolved = await httpRequestJson(port, '/api/search/resolve-url?url=' + encodeURIComponent('spotify:track:1234567890abcdefABCDEF'), token);
    assert.equal(spResolved.status, 200);
    assert.equal(spResolved.data.kind, 'track');
    assert.equal(spResolved.data.track.title, 'Timeless');
    assert.equal(spResolved.data.track.duration, 256);
  } finally {
    https.get = oldHttpsGet;
    https.request = oldHttpsRequest;
    if (oldSessionFetch !== undefined) global.ailuSessionFetch = oldSessionFetch;
    if (serverModule && typeof serverModule.stopServer === 'function') {
      await serverModule.stopServer();
    }
    if (oldDataDir === undefined) delete process.env.AILU_DATA_DIR;
    else process.env.AILU_DATA_DIR = oldDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Renderer Search v2 wires Omnibox keyboard nav, Library & Lyrics chips, and default artist search', () => {
  const defaults = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/renderer/defaults.json'), 'utf8'));
  assert.equal(defaults.ailu_search_artists, '1');

  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8');
  const mainEntry = fs.readFileSync(path.join(ROOT, 'src/renderer/main.js'), 'utf8');
  assert.ok(mainEntry.includes("import '../shared/search-text.js'"), 'main.js bundles shared search-text.js');
  assert.ok(html.includes('data-filter="library"'), 'index.html includes Library filter chip');
  assert.ok(html.includes('data-filter="lyrics"'), 'index.html includes Lyrics filter chip');
  assert.ok(html.includes('id="search-library-container"'));
  assert.ok(html.includes('id="search-artists-container"'));
  assert.ok(html.includes('id="search-lyrics-container"'));

  const searchSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/search/search.js'), 'utf8');
  assert.ok(searchSrc.includes('function searchUserLibrary('), 'search-and-prefetch.js implements local library search');
  assert.ok(searchSrc.includes('function isSupportedMusicUrl('), 'search-and-prefetch.js detects pasted music URLs');
  assert.ok(searchSrc.includes('window.handleSearchOmniboxKeydown'), 'search-and-prefetch.js exposes Omnibox keyboard navigation');
  assert.ok(searchSrc.includes('function updateSmartTopResult('), 'search-and-prefetch.js computes unified single Top Result');
  assert.ok(searchSrc.includes('function fetchLyricsForSearch('), 'search-and-prefetch.js fetches lyrics snippet matches');

  const modalsSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/settings/preferences.js'), 'utf8');
  assert.ok(modalsSrc.includes("currentSearchFilter === 'library'"), 'applySearchFilter handles Library tab');
  assert.ok(modalsSrc.includes("currentSearchFilter === 'lyrics'"), 'applySearchFilter handles Lyrics tab');
});
