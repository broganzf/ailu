'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { startServer, stopServer, getServerToken } = require('../src/server/server');
const { isPrivateHost, isPrivateIp, normalizeNumericHost, parseRequestUrl } = require('../src/server/utils/network');
const { sanitizeFilename } = require('../src/server/controllers/download.controller');
const { decryptAccount } = require('../src/main/services/account-crypto');
const { THUMBNAILS_DIR } = require('../src/shared/platform');

function httpRequest(port, method, reqPath, headers = {}, body = '') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: reqPath, headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('security: isPrivateHost and normalizeNumericHost block loopback, LAN, CGNAT, metadata, octal/hex/decimal & IPv6-mapped IPv4', async () => {
  assert.equal(normalizeNumericHost('0177.0.0.1'), '127.0.0.1');
  assert.equal(normalizeNumericHost('0x7f000001'), '127.0.0.1');
  assert.equal(normalizeNumericHost('2130706433'), '127.0.0.1');

  for (const host of [
    'localhost',
    'sub.localhost',
    '127.0.0.1',
    '127.0.0.2',
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '0177.0.0.1',
    '0x7f000001',
    '2130706433',
    '[::1]',
    '[::ffff:127.0.0.1]',
    '[::ffff:7f00:1]'
  ]) {
    assert.equal(await isPrivateHost(host), true, `Expected ${host} to be blocked as private`);
  }

  assert.equal(isPrivateIp('93.184.216.34'), false);
});

test('security: parseRequestUrl normalizes repeated query keys to a single string (prevents Array type confusion)', () => {
  const parsed = parseRequestUrl('/api/image-proxy?url=https://a.example/1.jpg&url=https://b.example/2.jpg');
  assert.equal(typeof parsed.query.url, 'string');
  assert.equal(parsed.query.url, 'https://b.example/2.jpg');
});

test('security: sanitizeFilename strips traversal, dots, control chars, Windows reserved names, and caps length', () => {
  assert.equal(sanitizeFilename('..'), 'track');
  assert.equal(sanitizeFilename('.'), 'track');
  assert.equal(sanitizeFilename('...evil...'), 'evil');
  assert.equal(sanitizeFilename('CON'), '_CON');
  assert.equal(sanitizeFilename('nul.mp3'), '_nul.mp3');
  assert.equal(sanitizeFilename('a\x00b/c\\d:e*f?g"h<i>j|k'), 'abcdefghijk');
  assert.ok(sanitizeFilename('x'.repeat(300)).length <= 180);
});

test('security: /api/audio-proxy and /api/image-proxy block non-GET methods and SSRF targets', async () => {
  const port = await startServer(0);
  try {
    const postRes = await httpRequest(port, 'POST', '/api/audio-proxy?url=' + encodeURIComponent('https://example.com/a.mp3'));
    assert.equal(postRes.statusCode, 405);

    for (const ssrfTarget of [
      'http://127.0.0.2:8080/secret',
      'http://169.254.169.254/latest/meta-data/',
      'http://0177.0.0.1:38472/api/tools-status',
      'http://[::ffff:127.0.0.1]:38472/'
    ]) {
      const audioRes = await httpRequest(port, 'GET', '/api/audio-proxy?url=' + encodeURIComponent(ssrfTarget));
      assert.equal(audioRes.statusCode, 403, `Expected /api/audio-proxy to block ${ssrfTarget}`);

      const imgRes = await httpRequest(port, 'GET', '/api/image-proxy?url=' + encodeURIComponent(ssrfTarget));
      assert.equal(imgRes.statusCode, 403, `Expected /api/image-proxy to block ${ssrfTarget}`);
    }
  } finally {
    await stopServer();
  }
});

test('security: newly protected routes reject unauthenticated requests and Origin: null without token', async () => {
  const port = await startServer(0);
  try {
    for (const route of [
      '/api/youtube-account-info',
      '/api/proxy-config',
      '/api/proxy-test',
      '/api/playlist-import?url=https://open.spotify.com/playlist/test',
      '/api/apple-import?url=https://music.apple.com/us/playlist/test/pl.123',
      '/api/playlists/search?q=chill',
      '/api/lastfm/auth',
      '/api/default-settings',
      '/api/state'
    ]) {
      const noToken = await httpRequest(port, 'GET', route);
      assert.equal(noToken.statusCode, 403, `Expected ${route} to require token`);

      const nullOrigin = await httpRequest(port, 'GET', route, { origin: 'null' });
      assert.equal(nullOrigin.statusCode, 403, `Expected ${route} to reject Origin: null without token`);
    }

    const withTokenAndNullOrigin = await httpRequest(port, 'GET', '/api/default-settings', {
      origin: 'null',
      'x-ailu-token': getServerToken()
    });
    assert.equal(withTokenAndNullOrigin.statusCode, 200, 'Expected Origin: null with valid token to succeed');

    const brandFile = path.join(THUMBNAILS_DIR, 'brand_testbrand.svg');
    fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });
    fs.writeFileSync(brandFile, '<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');
    try {
      const brandSvg = await httpRequest(port, 'GET', '/api/brand-icon?name=testbrand');
      assert.equal(brandSvg.statusCode, 200);
      assert.match(String(brandSvg.headers['content-security-policy'] || ''), /sandbox/);
    } finally {
      try { fs.unlinkSync(brandFile); } catch (_) {}
    }
  } finally {
    await stopServer();
  }
});

test('security: renderer fetch wrapper scopes X-Ailu-Token strictly to local server /api/ requests', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/renderer/core/boot.js'), 'utf8');
  const patchStart = source.indexOf("    if (typeof window === 'undefined' || window.__ailuFetchPatched)");
  const wrapperStart = source.lastIndexOf('(() => {', patchStart);
  const wrapperEnd = source.indexOf('})();', patchStart) + 5;

  const capturedCalls = [];
  const renderer = {
    electronAPI: { serverToken: 'super-secret-token' },
    fetch: async (input, init) => {
      const headers = new Headers(init && init.headers);
      capturedCalls.push({ url: String(input), token: headers.get('X-Ailu-Token') });
      return new Response('{}', { status: 200 });
    }
  };

  vm.runInNewContext(source.slice(wrapperStart, wrapperEnd), { window: renderer, Headers, URL });

  await renderer.fetch('http://127.0.0.1:38472/api/spotify-status');
  await renderer.fetch('/api/default-settings');
  await renderer.fetch('https://lrclib.net/api/get?track_name=test');
  await renderer.fetch('https://evil.example.com/api/spotify-status');
  await renderer.fetch('http://192.168.1.50:8080/api/secret');

  assert.equal(capturedCalls[0].token, 'super-secret-token');
  assert.equal(capturedCalls[1].token, 'super-secret-token');
  assert.equal(capturedCalls[2].token, null, 'Must NOT leak X-Ailu-Token to https://lrclib.net/api/...');
  assert.equal(capturedCalls[3].token, null, 'Must NOT leak X-Ailu-Token to https://evil.example.com/api/...');
  assert.equal(capturedCalls[4].token, null, 'Must NOT leak X-Ailu-Token to non-loopback HTTP hosts');
});

test('security: account-crypto rejects oversized buffers upfront', () => {
  const fakeHuge = { length: 65 * 1024 * 1024 };
  assert.throws(() => decryptAccount(fakeHuge), /Invalid|too large|buffer/i);
});

test('security: main window enables webSecurity and server never responds with wildcard CORS', async () => {
  const mainSrc = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
  assert.equal(/webSecurity\s*:\s*false/.test(mainSrc), false, 'main.js must not disable webSecurity');
  assert.equal(/webSecurity\s*:\s*true/.test(mainSrc), true, 'main.js must explicitly enable webSecurity');

  const port = await startServer(0);
  try {
    const evilOrigin = await httpRequest(port, 'GET', '/api/tools/status', { origin: 'https://evil.example' });
    assert.equal(evilOrigin.statusCode, 403);

    const localOrigin = await httpRequest(port, 'GET', '/api/tools/status', { origin: 'http://127.0.0.1:1234' });
    assert.notEqual(localOrigin.headers['access-control-allow-origin'], '*');
    assert.equal(localOrigin.headers['access-control-allow-origin'], 'http://127.0.0.1:1234');
  } finally {
    await stopServer();
  }
});

test('security: plugin loader shadows electronAPI and requires trust confirmation', () => {
  const pluginsSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/settings/plugins-host.js'), 'utf8');
  const settingsInitSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/settings/proxy-and-themes.js'), 'utf8');
  assert.ok(pluginsSrc.includes('createPluginWindowProxy'), 'Plugin loader must proxy window to hide electronAPI');
  assert.ok(pluginsSrc.includes("prop === 'electronAPI'"), 'Plugin window proxy must block electronAPI access');
  assert.ok(pluginsSrc.includes('TRUSTED_PLUGINS_KEY') && settingsInitSrc.includes('ailu_trusted_plugins'), 'Plugin toggle must require one-time trust confirmation');
});
