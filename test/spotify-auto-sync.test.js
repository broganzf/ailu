"use strict";

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

function requestJson(port, method, urlPath, token, bodyObj = null) {
  return new Promise((resolve, reject) => {
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const headers = { 'X-Ailu-Token': token };
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: urlPath,
      method,
      headers
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function mockHttpsReply(callback, statusCode, payload, headers = {}) {
  const req = new EventEmitter();
  let writtenBody = '';
  req.write = (chunk) => { writtenBody += chunk; };
  req.end = () => {
    process.nextTick(() => {
      const res = new EventEmitter();
      res.statusCode = statusCode;
      res.headers = headers;
      const bodyOut = typeof payload === 'function' ? payload(writtenBody) : payload;
      const resolvedStatus = (bodyOut && typeof bodyOut === 'object' && bodyOut.__status) ? bodyOut.__status : statusCode;
      const resolvedPayload = (bodyOut && typeof bodyOut === 'object' && bodyOut.__body !== undefined) ? bodyOut.__body : bodyOut;
      res.statusCode = resolvedStatus;
      callback(res);
      res.emit('data', typeof resolvedPayload === 'string' ? resolvedPayload : JSON.stringify(resolvedPayload));
      res.emit('end');
    });
  };
  req.destroy = () => {};
  return req;
}

test('Web-Session sync uses Pathfinder GraphQL (surviving api.spotify.com/v1 429), refreshes on 401, and diffs revisionId/likes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-spotify-autosync-'));
  const oldDataDir = process.env.AILU_DATA_DIR;
  const oldElectronVersion = process.versions.electron;
  const oldGet = https.get;
  const oldRequest = https.request;
  const oldLoad = Module._load;
  const oldGlobalAdapter = global.__ailuSpotifyWebAdapter;

  let server;
  let webRefreshCalls = 0;
  let webClearCalls = 0;
  let libraryTrackPageCalls = 0;
  let fetchPlaylistCalls = 0;
  let forceFirst401 = false;

  process.env.AILU_DATA_DIR = dir;
  process.versions.electron = '41.0.0';
  Module._load = function mockElectron(request, parent, isMain) {
    if (request === 'electron') {
      return {
        safeStorage: {
          isEncryptionAvailable: () => true,
          getSelectedStorageBackend: () => 'gnome_libsecret',
          encryptString: value => Buffer.from(
            Buffer.from(value, 'utf8').map((byte, idx) => byte ^ (0x5a + (idx % 7)))
          ),
          decryptString: buf => Buffer.from(
            buf.map((byte, idx) => byte ^ (0x5a + (idx % 7)))
          ).toString('utf8')
        }
      };
    }
    return oldLoad.call(this, request, parent, isMain);
  };

  delete require.cache[require.resolve('../src/server/server')];
  delete require.cache[require.resolve('../src/server/controllers/spotify-auth.controller')];

  try {
    const webAdapter = {
      hasWebSessionCookie: async () => true,
      refreshWebToken: async () => {
        webRefreshCalls++;
        return {
          token: `web-token-${webRefreshCalls}`,
          clientToken: `ct-${webRefreshCalls}`,
          expiresAt: Date.now() + 3000000,
          user: { id: 'u123', name: 'Ailu Listener', avatar: 'https://i.scdn.co/image/avatar1' }
        };
      },
      clearWebSession: async () => {
        webClearCalls++;
      }
    };
    global.__ailuSpotifyWebAdapter = webAdapter;

    // Simulate real production behavior: api.spotify.com/v1/* returns 429 API rate limit exceeded for Web Player tokens!
    https.get = (url, _options, callback) => {
      const parsed = new URL(url);
      if (parsed.hostname === 'api.spotify.com') {
        const req = mockHttpsReply(callback, 429, {
          error: { status: 429, message: 'API rate limit exceeded' }
        }, { 'retry-after': '86400' });
        req.end();
        return req;
      }
      throw new Error(`Unexpected https.get: ${url}`);
    };

    https.request = (url, options, callback) => {
      const parsed = new URL(typeof url === 'string' ? url : url.href);
      if (parsed.hostname === 'api-partner.spotify.com' && parsed.pathname === '/pathfinder/v1/query') {
        return mockHttpsReply(callback, 200, (rawBody) => {
          if (forceFirst401) {
            forceFirst401 = false;
            return { __status: 401, __body: { errors: [{ message: 'Unauthorized' }] } };
          }
          assert.match(options.headers.Authorization || '', /^Bearer web-token-/);
          assert.match(options.headers['client-token'] || '', /^ct-/);
          const gql = JSON.parse(rawBody);
          const op = gql.operationName;
          const vars = gql.variables || {};

          if (op === 'fetchLibraryTracks') {
            libraryTrackPageCalls++;
            if ((vars.offset || 0) > 0) {
              throw new Error('Should have stopped paginating fetchLibraryTracks after 5 consecutive known likes');
            }
            const items = [
              {
                addedAt: { isoString: '2026-11-18T00:00:00Z' },
                track: {
                  _uri: `spotify:track:${'N'.repeat(22)}`,
                  data: {
                    __typename: 'Track',
                    name: 'Brand New Song',
                    artists: { items: [{ profile: { name: 'Artist A' } }] },
                    albumOfTrack: {
                      name: 'Album A',
                      coverArt: { sources: [{ url: 'https://i.scdn.co/image/a', width: 640 }] }
                    },
                    duration: { totalMilliseconds: 201000 },
                    contentRating: { label: 'NONE' }
                  }
                }
              },
              ...Array.from({ length: 5 }, (_, idx) => ({
                addedAt: { isoString: '2026-11-17T00:00:00Z' },
                track: {
                  _uri: `spotify:track:${String(idx + 1).padStart(22, 'K')}`,
                  data: {
                    __typename: 'Track',
                    name: `Known ${idx}`,
                    artists: { items: [{ profile: { name: 'Artist K' } }] },
                    albumOfTrack: { name: 'Album K', coverArt: { sources: [] } },
                    duration: { totalMilliseconds: 180000 }
                  }
                }
              }))
            ];
            return {
              data: {
                me: {
                  library: {
                    tracks: {
                      totalCount: 120,
                      pagingInfo: { offset: 0, limit: 50 },
                      items
                    }
                  }
                }
              }
            };
          }

          if (op === 'libraryV3') {
            return {
              data: {
                me: {
                  libraryV3: {
                    totalCount: 2,
                    pagingInfo: { offset: 0, limit: 50 },
                    items: [
                      {
                        item: {
                          __typename: 'PlaylistResponseWrapper',
                          _uri: `spotify:playlist:${'1'.repeat(22)}`,
                          data: {
                            __typename: 'Playlist',
                            uri: `spotify:playlist:${'1'.repeat(22)}`,
                            name: 'Unchanged Playlist',
                            revisionId: 'rev_same_v1',
                            images: { items: [{ sources: [{ url: 'https://i.scdn.co/image/pl1' }] }] }
                          }
                        }
                      },
                      {
                        item: {
                          __typename: 'PlaylistResponseWrapper',
                          _uri: `spotify:playlist:${'2'.repeat(22)}`,
                          data: {
                            __typename: 'Playlist',
                            uri: `spotify:playlist:${'2'.repeat(22)}`,
                            name: 'Updated Playlist',
                            revisionId: 'rev_new_v2',
                            images: { items: [{ sources: [{ url: 'https://i.scdn.co/image/pl2' }] }] }
                          }
                        }
                      }
                    ]
                  }
                }
              }
            };
          }

          if (op === 'fetchPlaylist') {
            if (vars.uri === `spotify:playlist:${'1'.repeat(22)}`) {
              throw new Error('Unchanged playlist should be skipped via revisionId');
            }
            fetchPlaylistCalls++;
            return {
              data: {
                playlistV2: {
                  name: 'Updated Playlist',
                  revisionId: 'rev_new_v2',
                  content: {
                    totalCount: 1,
                    items: [
                      {
                        itemV2: {
                          data: {
                            __typename: 'Track',
                            uri: `spotify:track:${'T'.repeat(22)}`,
                            name: 'Fresh Playlist Track',
                            artists: { items: [{ profile: { name: 'Synth Wave' } }] },
                            albumOfTrack: {
                              name: 'Midnight Drive',
                              coverArt: { sources: [{ url: 'https://i.scdn.co/image/t1', width: 640 }] }
                            },
                            trackDuration: { totalMilliseconds: 215000 }
                          }
                        }
                      }
                    ]
                  }
                }
              }
            };
          }

          throw new Error(`Unexpected Pathfinder operation: ${op}`);
        });
      }
      return oldRequest(url, options, callback);
    };

    server = require('../src/server/server');
    let port = await server.startServer(0);
    const token = server.getServerToken();

    const spotifyAuthController = require('../src/server/controllers/spotify-auth.controller');
    spotifyAuthController.setSpotifyWebSession({
      token: 'web-token-initial',
      clientToken: 'ct-initial',
      expiresAt: Date.now() + 3000000,
      user: { id: 'u123', name: 'Ailu Listener', avatar: 'https://i.scdn.co/image/avatar1' }
    });

    const statusRes = await requestJson(port, 'GET', '/api/spotify-status', token);
    assert.strictEqual(statusRes.status, 200);
    assert.strictEqual(statusRes.data.connected, true);
    assert.strictEqual(statusRes.data.mode, 'web');
    assert.strictEqual(statusRes.data.user.name, 'Ailu Listener');

    forceFirst401 = true;
    const knownLikes = Array.from({ length: 5 }, (_, idx) => String(idx + 1).padStart(22, 'K'));
    const syncRes = await requestJson(port, 'POST', '/api/spotify-library-sync', token, {
      likes: true,
      playlists: true,
      knownLikeIds: knownLikes,
      knownSnapshots: {
        ['1'.repeat(22)]: 'rev_same_v1',
        ['2'.repeat(22)]: 'rev_old_v1'
      }
    });

    assert.strictEqual(syncRes.status, 200);
    assert.strictEqual(syncRes.data.success, true);
    assert.strictEqual(webRefreshCalls, 1, '401 on Pathfinder should trigger silent web token refresh');
    assert.strictEqual(libraryTrackPageCalls, 1, 'Liked songs pagination should stop early at known boundary');
    assert.strictEqual(fetchPlaylistCalls, 1, 'Only playlists with changed revisionId should be fetched');
    assert.strictEqual(syncRes.data.unchangedPlaylistsCount, 1);

    assert.strictEqual(syncRes.data.likes.length, 1);
    assert.strictEqual(syncRes.data.likes[0].title, 'Brand New Song');
    assert.strictEqual(syncRes.data.likes[0].spotifyId, 'N'.repeat(22));
    assert.strictEqual(syncRes.data.likes[0].album, 'Album A');

    const unchangedPl = syncRes.data.playlists.find(p => p.id === '1'.repeat(22));
    const updatedPl = syncRes.data.playlists.find(p => p.id === '2'.repeat(22));
    assert.ok(unchangedPl && unchangedPl.unchanged === true);
    assert.ok(updatedPl && !updatedPl.unchanged);
    assert.strictEqual(updatedPl.snapshotId, 'rev_new_v2');
    assert.strictEqual(updatedPl.tracks.length, 1);
    assert.strictEqual(updatedPl.tracks[0].title, 'Fresh Playlist Track');
    assert.strictEqual(updatedPl.tracks[0].album, 'Midnight Drive');

    const logoutRes = await requestJson(port, 'GET', '/api/spotify-logout', token);
    assert.strictEqual(logoutRes.status, 200);
    assert.strictEqual(webClearCalls, 1);
  } finally {
    if (server) await server.stopServer();
    https.get = oldGet;
    https.request = oldRequest;
    Module._load = oldLoad;
    if (oldGlobalAdapter === undefined) delete global.__ailuSpotifyWebAdapter;
    else global.__ailuSpotifyWebAdapter = oldGlobalAdapter;
    if (oldDataDir === undefined) delete process.env.AILU_DATA_DIR;
    else process.env.AILU_DATA_DIR = oldDataDir;
    if (oldElectronVersion === undefined) delete process.versions.electron;
    else process.versions.electron = oldElectronVersion;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Spotify modal enforces opaque surface legibility, compact single-line tabs, and minimum font floors', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const overridesCss = fs.readFileSync(path.join(__dirname, '../src/renderer/styles/overrides/search-v2-and-artist-overrides.css'), 'utf8');
  const ipcJs = fs.readFileSync(path.join(__dirname, '../src/main/ipc/spotify-web-auth.ipc.js'), 'utf8');

  assert.match(indexHtml, /<button type="button" class="active" data-mode="login">Account<\/button>/);
  assert.match(indexHtml, /id="btn-close-cpm"/);
  assert.match(indexHtml, /id="btn-cancel-cpm-import"/);
  assert.match(indexHtml, /id="btn-close-spotify-modal"/);
  assert.match(overridesCss, /--md-sys-color-surface-container-high-solid/);
  assert.match(overridesCss, /white-space:\s*nowrap/);
  assert.match(overridesCss, /max\(12px,/);
  assert.doesNotMatch(ipcJs, /api\.spotify\.com\/v1\/me['"`]/);
  assert.match(ipcJs, /profileAttributes/);

  const bundleJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.bundle.js'), 'utf8');
  assert.match(bundleJs, /backdropMouseDownTarget/);
  assert.match(bundleJs, /_openedFromCpm/);
});
