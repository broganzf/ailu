'use strict';

const http = require('http');
const https = require('https');
const { isPrivateHost, parseByteRange } = require('./network');

const HEAD_BYTES = 262144; // 256 KB (bytes 0..262143 inclusive)
const MAX_HEAD_ENTRIES = 16;
const HEAD_TTL_MS = 90 * 1000;

const streamHeadCache = new Map();

function pruneHeadCache() {
  const now = Date.now();
  for (const [k, entry] of streamHeadCache.entries()) {
    if (entry.readers === 0 && (now - entry.createdAt) > HEAD_TTL_MS) {
      streamHeadCache.delete(k);
    }
  }
  while (streamHeadCache.size > MAX_HEAD_ENTRIES) {
    const oldestKey = streamHeadCache.keys().next().value;
    const oldest = streamHeadCache.get(oldestKey);
    streamHeadCache.delete(oldestKey);
    if (oldest && oldest.readers === 0 && !oldest.done && typeof oldest.abortUpstream === 'function') {
      try { oldest.abortUpstream(); } catch (_) {}
    }
  }
}

function getStreamHeadEntry(url) {
  if (!url) return null;
  const entry = streamHeadCache.get(url);
  if (!entry) return null;
  if (entry.readers === 0 && (Date.now() - entry.createdAt) > HEAD_TTL_MS) {
    streamHeadCache.delete(url);
    return null;
  }
  if (entry.error && entry.bytesReceived === 0) {
    streamHeadCache.delete(url);
    return null;
  }
  return entry;
}

function evictStreamHeadEntry(url) {
  if (!url) return;
  const entry = streamHeadCache.get(url);
  if (entry) {
    streamHeadCache.delete(entry.initialUrl);
    streamHeadCache.delete(entry.finalCdnUrl);
  } else {
    streamHeadCache.delete(url);
  }
}

function clearStreamHeadCache() {
  for (const entry of streamHeadCache.values()) {
    if (!entry.done && typeof entry.abortUpstream === 'function') {
      try { entry.abortUpstream(); } catch (_) {}
    }
  }
  streamHeadCache.clear();
}

function defaultUserAgentForUrl(parsed, explicitUa) {
  if (explicitUa) return explicitUa;
  const cParam = (parsed.searchParams.get('c') || '').toUpperCase();
  if (cParam === 'IOS') return 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)';
  if (cParam === 'ANDROID_VR') return 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
  if (cParam === 'ANDROID_MUSIC') return 'com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; en_US; Quest 3) gzip';
  if (cParam === 'ANDROID_TESTSUITE') return 'com.google.android.youtube/1.9 (Linux; U; Android 11; en_US) gzip';
  if (cParam.startsWith('ANDROID')) return 'com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip';
  if (cParam === 'MWEB') return 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  if (cParam.startsWith('TVHTML5')) return 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
  return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
}

function parseTotalLengthFromHeaders(res, parsedUrl) {
  const cr = String(res.headers['content-range'] || '');
  const m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)/i.exec(cr);
  if (m) {
    const start = parseInt(m[1], 10);
    const end = parseInt(m[2], 10);
    const total = m[3] !== '*' ? parseInt(m[3], 10) : (parseInt(parsedUrl.searchParams.get('clen') || '0', 10) || 0);
    return { start, end, total };
  }
  const cl = parseInt(String(res.headers['content-length'] || '0'), 10);
  const clen = parseInt(parsedUrl.searchParams.get('clen') || '0', 10);
  if (res.statusCode === 200 && cl > 0) {
    return { start: 0, end: cl - 1, total: cl };
  }
  return { start: 0, end: -1, total: clen || 0 };
}

function notifyWaiters(entry) {
  if (!entry || !entry.waiters || entry.waiters.size === 0) return;
  const list = Array.from(entry.waiters);
  entry.waiters.clear();
  for (const fn of list) {
    try { fn(); } catch (_) {}
  }
}

async function probeAndCacheStreamHead(streamUrl, opts = {}) {
  if (!streamUrl || typeof streamUrl !== 'string') return { ok: false };
  if (streamUrl.includes('.m3u8')) return { ok: true, finalUrl: streamUrl, isHls: true };
  if (opts.signal && opts.signal.aborted) return { ok: false, aborted: true };

  const existing = getStreamHeadEntry(streamUrl);
  if (existing) {
    return {
      ok: true,
      finalUrl: existing.finalCdnUrl,
      totalSize: existing.totalSize,
      mimeType: existing.mimeType,
      entry: existing,
      cached: true
    };
  }

  const initialUrl = opts.initialUrl || streamUrl;
  const redirectsLeft = typeof opts.redirectsLeft === 'number' ? opts.redirectsLeft : 3;
  const timeoutMs = opts.timeoutMs || 4500;
  const allowPrivateForTests = Boolean(opts.allowPrivateForTests);

  let parsed;
  try {
    parsed = new URL(streamUrl);
  } catch (_) {
    return { ok: false };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { ok: false };
  if (!allowPrivateForTests && (await isPrivateHost(parsed.hostname))) {
    return { ok: false, blocked: true };
  }

  const ua = defaultUserAgentForUrl(parsed, opts.userAgent);
  const ipParam = parsed.searchParams.get('ip') || '';
  const ipFamily = ipParam.includes(':') ? 6 : (ipParam.includes('.') ? 4 : 0);
  const client = parsed.protocol === 'https:' ? https : http;
  const requestFn = opts.requestFn || ((u, options, cb) => client.request(u, options, cb));

  return new Promise((resolve) => {
    let settled = false;
    const doneResolve = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const reqHeaders = Object.assign({
      'Host': parsed.host,
      'Range': `bytes=0-${HEAD_BYTES - 1}`,
      'User-Agent': ua,
      'Accept': '*/*',
      'Accept-Language': 'en-US,en;q=0.9'
    }, opts.extraHeaders || {});

    let req;
    const onAbort = () => {
      if (!settled) {
        try { req && req.destroy(); } catch (_) {}
        doneResolve({ ok: false, aborted: true });
      }
    };
    if (opts.signal) {
      if (opts.signal.aborted) return doneResolve({ ok: false, aborted: true });
      opts.signal.addEventListener('abort', onAbort, { once: true });
    }

    try {
      req = requestFn(streamUrl, {
        method: 'GET',
        agent: parsed.protocol === 'https:' ? opts.agent : undefined,
        family: ipFamily || 4,
        timeout: timeoutMs,
        headers: reqHeaders
      }, (res) => {
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);

        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirectsLeft > 0) {
          res.resume();
          let nextUrl;
          try {
            nextUrl = new URL(res.headers.location, streamUrl).toString();
          } catch (_) {
            return doneResolve({ ok: false });
          }
          if (opts.gvRedirectCache && typeof opts.gvRedirectCache.set === 'function') {
            opts.gvRedirectCache.set(initialUrl, nextUrl);
          }
          probeAndCacheStreamHead(nextUrl, {
            ...opts,
            initialUrl,
            userAgent: ua,
            redirectsLeft: redirectsLeft - 1
          }).then(doneResolve);
          return;
        }

        if (res.statusCode !== 200 && res.statusCode !== 206) {
          res.resume();
          return doneResolve({ ok: false, statusCode: res.statusCode });
        }

        const { start, end, total } = parseTotalLengthFromHeaders(res, parsed);
        const rawMime = String(res.headers['content-type'] || parsed.searchParams.get('mime') || 'audio/webm').replace(/%2F/gi, '/');

        if (total > 0 && typeof opts.rememberYtContentLength === 'function') {
          opts.rememberYtContentLength(streamUrl, total);
          if (initialUrl !== streamUrl) opts.rememberYtContentLength(initialUrl, total);
        }
        if (opts.gvRedirectCache && typeof opts.gvRedirectCache.set === 'function' && initialUrl !== streamUrl) {
          opts.gvRedirectCache.set(initialUrl, streamUrl);
        }

        // Guard against servers ignoring Range and returning multi-MB 200 OK streams
        const canCacheHead =
          total > 0 &&
          start === 0 &&
          ((res.statusCode === 206 && end >= 0 && end <= HEAD_BYTES * 2) ||
           (res.statusCode === 200 && total <= HEAD_BYTES * 2));

        if (!canCacheHead) {
          res.destroy();
          return doneResolve({ ok: true, finalUrl: streamUrl, totalSize: total, mimeType: rawMime, bypassedHeadCache: true });
        }

        const headEnd = Math.min(end >= 0 ? end : (total - 1), total - 1);
        const entry = {
          initialUrl,
          finalCdnUrl: streamUrl,
          statusCode: res.statusCode,
          mimeType: rawMime,
          totalSize: total,
          headEnd,
          chunks: [],
          chunkOffsets: [],
          bytesReceived: 0,
          done: false,
          error: null,
          createdAt: Date.now(),
          readers: 0,
          waiters: new Set(),
          abortUpstream: () => {
            try { req.destroy(); } catch (_) {}
          }
        };

        pruneHeadCache();
        streamHeadCache.set(initialUrl, entry);
        if (streamUrl !== initialUrl) {
          streamHeadCache.set(streamUrl, entry);
        }

        const abortLoserListener = () => {
          if (entry.readers === 0 && !entry.done) {
            entry.error = new Error('aborted loser probe');
            entry.done = true;
            evictStreamHeadEntry(initialUrl);
            try { req.destroy(); } catch (_) {}
            notifyWaiters(entry);
          }
        };
        if (opts.signal) {
          opts.signal.addEventListener('abort', abortLoserListener, { once: true });
        }

        res.on('data', (chunk) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          if (buf.length === 0) return;
          if (entry.bytesReceived + buf.length > HEAD_BYTES * 2 + 65536) {
            entry.error = new Error('head overflow');
            entry.done = true;
            try { res.destroy(); } catch (_) {}
            notifyWaiters(entry);
            return;
          }
          entry.chunkOffsets.push(entry.bytesReceived);
          entry.chunks.push(buf);
          entry.bytesReceived += buf.length;
          notifyWaiters(entry);
        });

        res.on('end', () => {
          if (opts.signal) opts.signal.removeEventListener('abort', abortLoserListener);
          entry.done = true;
          notifyWaiters(entry);
        });

        res.on('error', (err) => {
          if (opts.signal) opts.signal.removeEventListener('abort', abortLoserListener);
          entry.error = err;
          entry.done = true;
          notifyWaiters(entry);
        });

        res.on('close', () => {
          if (!entry.done) {
            if (opts.signal) opts.signal.removeEventListener('abort', abortLoserListener);
            if (entry.bytesReceived < headEnd + 1) {
              entry.error = entry.error || new Error('upstream closed early');
            }
            entry.done = true;
            notifyWaiters(entry);
          }
        });

        // Resolve IMMEDIATELY on 206/200 headers while 256KB body streams into entry.chunks!
        doneResolve({ ok: true, finalUrl: streamUrl, totalSize: total, mimeType: rawMime, entry });
      });

      req.on('timeout', () => {
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        req.destroy();
        doneResolve({ ok: false, timedOut: true });
      });

      req.on('error', () => {
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        doneResolve({ ok: false });
      });

      req.end();
    } catch (_) {
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
      doneResolve({ ok: false });
    }
  });
}

function readBufferedSlices(entry, fromByte, toByteExclusive) {
  const out = [];
  for (let i = 0; i < entry.chunks.length; i++) {
    const chunkStart = entry.chunkOffsets[i];
    const chunk = entry.chunks[i];
    const chunkEndExcl = chunkStart + chunk.length;
    if (chunkEndExcl <= fromByte) continue;
    if (chunkStart >= toByteExclusive) break;
    const sliceStart = Math.max(0, fromByte - chunkStart);
    const sliceEnd = Math.min(chunk.length, toByteExclusive - chunkStart);
    if (sliceEnd > sliceStart) {
      out.push(sliceStart === 0 && sliceEnd === chunk.length ? chunk : chunk.subarray(sliceStart, sliceEnd));
    }
  }
  return out;
}

function waitDrain(res) {
  return new Promise((resolve) => {
    if (res.writableEnded || res.destroyed) return resolve();
    const onDone = () => {
      res.removeListener('drain', onDone);
      res.removeListener('close', onDone);
      res.removeListener('error', onDone);
      resolve();
    };
    res.on('drain', onDone);
    res.on('close', onDone);
    res.on('error', onDone);
  });
}

function waitEntryProgress(entry, res) {
  return new Promise((resolve) => {
    if (entry.done || res.writableEnded || res.destroyed) return resolve();
    const wake = () => {
      entry.waiters.delete(wake);
      res.removeListener('close', wake);
      res.removeListener('error', wake);
      resolve();
    };
    entry.waiters.add(wake);
    res.on('close', wake);
    res.on('error', wake);
  });
}

async function serveFromHeadThenTail(entry, req, res, pipeTailFn) {
  const total = entry.totalSize;
  const rawRange = req.headers && req.headers.range;
  let start = 0;
  let finalEnd = total - 1;
  const hadRange = Boolean(rawRange);

  if (hadRange) {
    const parsedRange = parseByteRange(rawRange, total);
    if (!parsedRange) {
      res.writeHead(416, {
        'Content-Range': `bytes */${total}`,
        'Access-Control-Allow-Origin': '*'
      });
      res.end();
      return;
    }
    start = parsedRange.start;
    finalEnd = parsedRange.end;
  }

  const outHeaders = {
    'Content-Type': entry.mimeType || 'audio/webm',
    'Accept-Ranges': 'bytes',
    'Content-Length': String(finalEnd - start + 1),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges'
  };

  if (hadRange) {
    outHeaders['Content-Range'] = `bytes ${start}-${finalEnd}/${total}`;
    res.writeHead(206, outHeaders);
  } else {
    res.writeHead(200, outHeaders);
  }

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  // Seek or range starting past the 256KB head buffer: jump straight to tail at finalCdnUrl
  if (start > entry.headEnd) {
    await pipeTailFn(entry.finalCdnUrl, start, finalEnd);
    return;
  }

  let clientClosed = false;
  const onClose = () => { clientClosed = true; };
  res.once('close', onClose);
  entry.readers++;

  let cursor = start;
  const headTargetEnd = Math.min(finalEnd, entry.headEnd);

  try {
    while (cursor <= headTargetEnd && !clientClosed && !res.writableEnded && !res.destroyed) {
      const availExcl = Math.min(headTargetEnd + 1, entry.bytesReceived);
      if (availExcl > cursor) {
        const slices = readBufferedSlices(entry, cursor, availExcl);
        for (const slice of slices) {
          if (clientClosed || res.writableEnded || res.destroyed) break;
          const ok = res.write(slice);
          cursor += slice.length;
          if (!ok && !(cursor > headTargetEnd && finalEnd > entry.headEnd)) {
            await waitDrain(res);
          }
        }
        if (cursor > headTargetEnd) break;
      }

      if (entry.done) {
        // Either head finished cleanly or upstream truncated early at cursor === entry.bytesReceived
        break;
      }

      await waitEntryProgress(entry, res);
    }
  } finally {
    entry.readers = Math.max(0, entry.readers - 1);
    res.removeListener('close', onClose);
  }

  if (clientClosed || res.writableEnded || res.destroyed) return;

  // Bounded sub-range inside head OR short file (total <= HEAD_BYTES) completely served!
  if (cursor > finalEnd) {
    res.end();
    return;
  }

  // Seamlessly continue from exact byte `cursor` to `finalEnd` over warm keep-alive TLS socket!
  await pipeTailFn(entry.finalCdnUrl, cursor, finalEnd);
}

function trimStreamHeadCache(maxEntries = 2) {
  const limit = Math.max(0, Number(maxEntries) || 0);
  const now = Date.now();
  for (const [k, v] of streamHeadCache.entries()) {
    if (!v || (v.readers === 0 && now - v.createdAt > HEAD_TTL_MS)) {
      streamHeadCache.delete(k);
    }
  }
  while (streamHeadCache.size > limit) {
    let evicted = false;
    for (const [k, v] of streamHeadCache.entries()) {
      if (!v || v.readers === 0) {
        streamHeadCache.delete(k);
        evicted = true;
        break;
      }
    }
    if (!evicted) break;
  }
}

module.exports = {
  HEAD_BYTES,
  streamHeadCache,
  getStreamHeadEntry,
  evictStreamHeadEntry,
  clearStreamHeadCache,
  trimStreamHeadCache,
  probeAndCacheStreamHead,
  serveFromHeadThenTail
};
