'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const dns = require('node:dns');

const {
  HEAD_BYTES,
  clearStreamHeadCache,
  probeAndCacheStreamHead,
  serveFromHeadThenTail
} = require('../src/server/utils/stream-head-cache');
const { isPrivateHost, clearDnsSafeCache } = require('../src/server/utils/network');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function httpGetBuffer(port, reqPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: reqPath, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(Buffer.from(c)));
      res.on('end', () => resolve({
        statusCode: res.statusCode,
        headers: res.headers,
        buffer: Buffer.concat(chunks)
      }));
    });
    req.on('error', reject);
  });
}

test('stream-head-cache: resolves immediately on 206 headers, caches 302 redirect, and stitches [0..262143] + [262144..end] with exact SHA-256 match', async (t) => {
  clearStreamHeadCache();
  const fullPayload = crypto.randomBytes(800000); // ~800 KB (> 256 KB head)
  let cdnRequests = [];

  const upstream = http.createServer((req, res) => {
    cdnRequests.push({ url: req.url, range: req.headers.range });
    if (req.url === '/redirect-entry') {
      res.writeHead(302, { Location: '/edge/audio.webm' });
      res.end();
      return;
    }
    if (req.url === '/edge/audio.webm') {
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      assert.ok(m, `Expected bounded Range header, got ${req.headers.range}`);
      const start = Number(m[1]);
      const end = Math.min(Number(m[2]), fullPayload.length - 1);
      const slice = fullPayload.subarray(start, end + 1);
      res.writeHead(206, {
        'Content-Type': 'audio/webm',
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${fullPayload.length}`,
        'Content-Length': String(slice.length)
      });
      // Drip head in 4 delayed chunks to verify live in-flight teeing while <audio> reads!
      if (start === 0) {
        const quarter = Math.ceil(slice.length / 4);
        let idx = 0;
        const drip = () => {
          if (idx >= slice.length) {
            res.end();
            return;
          }
          const part = slice.subarray(idx, Math.min(idx + quarter, slice.length));
          idx += part.length;
          res.write(part);
          setTimeout(drip, 8);
        };
        drip();
      } else {
        res.end(slice);
      }
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  const upPort = upstream.address().port;

  let tailCalls = [];
  const proxy = http.createServer(async (req, res) => {
    const entry = global.__testHeadEntry;
    await serveFromHeadThenTail(entry, req, res, (tailUrl, startByte, endByte) => new Promise((resolve) => {
      tailCalls.push({ tailUrl, startByte, endByte });
      http.get(tailUrl, { headers: { Range: `bytes=${startByte}-${endByte}` } }, (upRes) => {
        upRes.pipe(res);
        upRes.on('end', resolve);
      });
    }));
  });
  await new Promise((r) => proxy.listen(0, '127.0.0.1', r));
  const proxyPort = proxy.address().port;

  t.after(async () => {
    clearStreamHeadCache();
    delete global.__testHeadEntry;
    await new Promise((r) => proxy.close(r));
    await new Promise((r) => upstream.close(r));
  });

  const redirectMap = new Map();
  let rememberedLen = 0;
  const initialUrl = `http://127.0.0.1:${upPort}/redirect-entry`;

  const probed = await probeAndCacheStreamHead(initialUrl, {
    allowPrivateForTests: true,
    gvRedirectCache: redirectMap,
    rememberYtContentLength: (_u, len) => { rememberedLen = len; }
  });

  assert.equal(probed.ok, true);
  assert.equal(probed.finalUrl, `http://127.0.0.1:${upPort}/edge/audio.webm`);
  assert.equal(redirectMap.get(initialUrl), `http://127.0.0.1:${upPort}/edge/audio.webm`);
  assert.equal(rememberedLen, fullPayload.length);
  assert.ok(probed.entry.bytesReceived < HEAD_BYTES, 'Should resolve on 206 headers before all dripped chunks finish');

  global.__testHeadEntry = probed.entry;

  // 1. Full open-ended Range: bytes=0- while head is still dripping in!
  const fullRes = await httpGetBuffer(proxyPort, '/audio', { Range: 'bytes=0-' });
  assert.equal(fullRes.statusCode, 206);
  assert.equal(fullRes.headers['content-range'], `bytes 0-${fullPayload.length - 1}/${fullPayload.length}`);
  assert.equal(fullRes.buffer.length, fullPayload.length);
  assert.equal(sha256(fullRes.buffer), sha256(fullPayload), 'Stitched [head + tail] SHA-256 must match bit-for-bit');
  assert.equal(tailCalls.length, 1);
  assert.equal(tailCalls[0].startByte, HEAD_BYTES, 'Tail must start at exact byte 262144 with zero overlap/gap');
  assert.equal(tailCalls[0].endByte, fullPayload.length - 1);

  // 2. Bounded sub-range completely inside head (bytes=0-65535) -> 0 tail calls!
  tailCalls = [];
  const subRes = await httpGetBuffer(proxyPort, '/audio', { Range: 'bytes=0-65535' });
  assert.equal(subRes.statusCode, 206);
  assert.equal(subRes.buffer.length, 65536);
  assert.equal(sha256(subRes.buffer), sha256(fullPayload.subarray(0, 65536)));
  assert.equal(tailCalls.length, 0, 'Sub-range inside head must be served 100% from RAM');

  // 3. Straddling range across seam (bytes=200000-350000) -> RAM [200000..262143] + tail [262144..350000]
  tailCalls = [];
  const straddleRes = await httpGetBuffer(proxyPort, '/audio', { Range: 'bytes=200000-350000' });
  assert.equal(straddleRes.statusCode, 206);
  assert.equal(straddleRes.buffer.length, 150001);
  assert.equal(sha256(straddleRes.buffer), sha256(fullPayload.subarray(200000, 350001)));
  assert.equal(tailCalls.length, 1);
  assert.equal(tailCalls[0].startByte, HEAD_BYTES);
  assert.equal(tailCalls[0].endByte, 350000);

  // 4. Seek past head (bytes=500000-699999) -> jumps straight to tail on finalCdnUrl!
  tailCalls = [];
  const seekRes = await httpGetBuffer(proxyPort, '/audio', { Range: 'bytes=500000-699999' });
  assert.equal(seekRes.statusCode, 206);
  assert.equal(seekRes.buffer.length, 200000);
  assert.equal(sha256(seekRes.buffer), sha256(fullPayload.subarray(500000, 700000)));
  assert.equal(tailCalls.length, 1);
  assert.equal(tailCalls[0].startByte, 500000);
});

test('stream-head-cache: handles short files (<256KB) with zero tail requests and recovers seamlessly from mid-head socket drop', async (t) => {
  clearStreamHeadCache();
  const shortPayload = crypto.randomBytes(90000); // 90 KB < 256 KB
  const dropPayload = crypto.randomBytes(500000); // 500 KB

  const upstream = http.createServer((req, res) => {
    if (req.url === '/short.webm') {
      res.writeHead(206, {
        'Content-Type': 'audio/webm',
        'Content-Range': `bytes 0-${shortPayload.length - 1}/${shortPayload.length}`,
        'Content-Length': String(shortPayload.length)
      });
      res.end(shortPayload);
      return;
    }
    if (req.url === '/drop.webm') {
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      const start = Number(m[1]);
      const end = Math.min(Number(m[2]), dropPayload.length - 1);
      if (start === 0) {
        // Simulate Wi-Fi drop at byte 100,000 during initial 256KB head probe!
        res.writeHead(206, {
          'Content-Type': 'audio/webm',
          'Content-Range': `bytes 0-${HEAD_BYTES - 1}/${dropPayload.length}`,
          'Content-Length': String(HEAD_BYTES)
        });
        res.write(dropPayload.subarray(0, 100000), () => {
          res.destroy();
        });
        return;
      }
      const slice = dropPayload.subarray(start, end + 1);
      res.writeHead(206, {
        'Content-Type': 'audio/webm',
        'Content-Range': `bytes ${start}-${end}/${dropPayload.length}`,
        'Content-Length': String(slice.length)
      });
      res.end(slice);
    }
  });

  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  const upPort = upstream.address().port;

  let tailCalls = 0;
  let activeEntry = null;
  const proxy = http.createServer(async (req, res) => {
    await serveFromHeadThenTail(activeEntry, req, res, (tailUrl, startByte, endByte) => new Promise((resolve) => {
      tailCalls++;
      http.get(tailUrl, { headers: { Range: `bytes=${startByte}-${endByte}` } }, (upRes) => {
        upRes.pipe(res);
        upRes.on('end', resolve);
      });
    }));
  });
  await new Promise((r) => proxy.listen(0, '127.0.0.1', r));
  const proxyPort = proxy.address().port;

  t.after(async () => {
    clearStreamHeadCache();
    await new Promise((r) => proxy.close(r));
    await new Promise((r) => upstream.close(r));
  });

  // Short file test
  const shortProbed = await probeAndCacheStreamHead(`http://127.0.0.1:${upPort}/short.webm`, { allowPrivateForTests: true });
  activeEntry = shortProbed.entry;
  const shortRes = await httpGetBuffer(proxyPort, '/short', { Range: 'bytes=0-' });
  assert.equal(shortRes.statusCode, 206);
  assert.equal(shortRes.buffer.length, shortPayload.length);
  assert.equal(sha256(shortRes.buffer), sha256(shortPayload));
  assert.equal(tailCalls, 0, 'Short file <= 256KB must NOT call pipeTailFn (avoids 416 error)');

  // Mid-head drop recovery test
  const dropProbed = await probeAndCacheStreamHead(`http://127.0.0.1:${upPort}/drop.webm`, { allowPrivateForTests: true });
  activeEntry = dropProbed.entry;
  const dropRes = await httpGetBuffer(proxyPort, '/drop', { Range: 'bytes=0-' });
  assert.equal(dropRes.statusCode, 206);
  assert.equal(dropRes.buffer.length, dropPayload.length);
  assert.equal(sha256(dropRes.buffer), sha256(dropPayload), 'Mid-head drop at 100KB must seamlessly resume tail at exact byte 100,000');
  assert.equal(tailCalls, 1);
});

test('network: isPrivateHost caches DNS lookups across repeated CDN range requests', async (t) => {
  clearDnsSafeCache();
  const origLookup = dns.promises.lookup;
  let lookupCount = 0;
  dns.promises.lookup = async () => {
    lookupCount++;
    return [{ address: '142.250.190.46', family: 4 }];
  };
  t.after(() => {
    dns.promises.lookup = origLookup;
    clearDnsSafeCache();
  });

  for (let i = 0; i < 10; i++) {
    const priv = await isPrivateHost('rr1---sn-ab5l6nzk.googlevideo.com');
    assert.equal(priv, false);
  }
  assert.equal(lookupCount, 1, 'Expected DNS lookup to be cached after first check');
});
