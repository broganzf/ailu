"use strict";

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const { StringDecoder } = require('string_decoder');

let keepAliveHttpsAgent = null;
let stripYoutubeTopic = (s) => s;
let parseDurationSeconds = () => 0;
let isSpamOrUnofficial = () => false;
let findCachedFile = async () => null;
let getServerActiveProxy = () => '';
let YT_COOKIES_FILE = '';
let hasYtLoginCookies = () => false;
let DATA_DIR = '';
let logger = console;
let clearBinaryCache = () => {};
let resolveBinary = (bin) => bin;
let ytDlpCommand = (args) => ({ bin: 'yt-dlp', args });
let searchCache = new Map();
let normalizeSoundCloudUrl = (u) => u;
let isLyricsExplicit = () => false;

function redactProxyCredentials(str) {
  return String(str || '').replace(/([a-z0-9+.-]+:\/\/)([^/@\s]+@)/gi, '$1[REDACTED]@');
}

let cookieSweepScheduled = false;

async function sweepStaleCookieJars(dir) {
  if (!dir) return;
  try {
    const files = await fs.promises.readdir(dir);
    const now = Date.now();
    for (const file of files) {
      if (file.startsWith('.yt-cookies-') && file.endsWith('.tmp')) {
        const fullPath = path.join(dir, file);
        try {
          const stat = await fs.promises.stat(fullPath);
          if (now - stat.mtimeMs > 10 * 60 * 1000) {
            await fs.promises.unlink(fullPath);
          }
        } catch (_) {}
      }
    }
  } catch (_) {}
}

function scheduleStaleCookieJarSweep(dir) {
  if (cookieSweepScheduled || process.env.NODE_TEST_CONTEXT || !dir) return;
  cookieSweepScheduled = true;
  const timer = setTimeout(() => {
    sweepStaleCookieJars(dir).catch(() => {});
  }, 5000);
  if (typeof timer.unref === 'function') timer.unref();
}

function initYoutubeDirectController(deps) {
  if (deps.keepAliveHttpsAgent) keepAliveHttpsAgent = deps.keepAliveHttpsAgent;
  if (deps.stripYoutubeTopic) stripYoutubeTopic = deps.stripYoutubeTopic;
  if (deps.parseDurationSeconds) parseDurationSeconds = deps.parseDurationSeconds;
  if (deps.isSpamOrUnofficial) isSpamOrUnofficial = deps.isSpamOrUnofficial;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.getServerActiveProxy) getServerActiveProxy = deps.getServerActiveProxy;
  if (deps.YT_COOKIES_FILE) YT_COOKIES_FILE = deps.YT_COOKIES_FILE;
  if (deps.hasYtLoginCookies) hasYtLoginCookies = deps.hasYtLoginCookies;
  if (deps.DATA_DIR) {
    DATA_DIR = deps.DATA_DIR;
    scheduleStaleCookieJarSweep(DATA_DIR);
  }
  if (deps.logger) logger = deps.logger;
  if (deps.clearBinaryCache) clearBinaryCache = deps.clearBinaryCache;
  if (deps.resolveBinary) resolveBinary = deps.resolveBinary;
  if (deps.ytDlpCommand) ytDlpCommand = deps.ytDlpCommand;
  if (deps.searchCache) searchCache = deps.searchCache;
  if (deps.normalizeSoundCloudUrl) normalizeSoundCloudUrl = deps.normalizeSoundCloudUrl;
  if (deps.isLyricsExplicit) isLyricsExplicit = deps.isLyricsExplicit;
}

function extractYtIdFromAny(urlOrId) {
  const s = String(urlOrId || '').trim();
  if (!s || /^(cand_|dz_|it_|sp_|ym_|alb_|local_|track_|dz-|it-)/i.test(s)) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|\/embed\/|\/v\/)([a-zA-Z0-9_-]{11})/);
  return (m && !/^(cand_|dz_|it_|sp_|ym_)/i.test(m[1])) ? m[1] : '';
}

// Stream resolvers extracted to controllers/stream.controller.js

async function searchSoundcloud(query, limit = 14) {
  const cacheKey = `sc:${limit}:${String(query || '').trim().toLowerCase()}`;
  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey);
  }

  const searchPromise = (async () => {
    const args = [
      '--dump-single-json',
      '--flat-playlist',
      '--skip-download',
      '--no-warnings',
      '--',
      `scsearch${limit}:${query}`
    ];
    try {
      const raw = await executeYtDlp(args, 18000);
      const data = JSON.parse(raw);
      const entries = (data.entries || []).map((item) => {
        let thumbnail = '';
        if (item.thumbnails && item.thumbnails.length > 0) {
          thumbnail = item.thumbnails[item.thumbnails.length - 1].url;
        } else if (item.thumbnail) {
          thumbnail = item.thumbnail;
        }

        const cleanTitle = (item.title || 'untitled');
        const cleanArtist = (item.uploader || item.channel || item.artist || 'unknown artist');
        const trackUrl = normalizeSoundCloudUrl(item.webpage_url || item.url || '');

        return {
          id: String(item.id || Math.random().toString(36).substring(2)),
          title: cleanTitle,
          artist: cleanArtist,
          duration: item.duration || 0,
          thumbnail: thumbnail,
          url: trackUrl,
          platform: 'soundcloud'
        };
      });

      if (entries.length > 0) {
        searchCache.set(cacheKey, entries);
        setTimeout(() => { searchCache.delete(cacheKey); }, 300000);
      } else if (searchCache.get(cacheKey) === searchPromise) {
        searchCache.delete(cacheKey);
      }
      return entries;
    } catch (err) {
      if (searchCache.get(cacheKey) === searchPromise) {
        searchCache.delete(cacheKey);
      }
      return [];
    }
  })();
  searchCache.set(cacheKey, searchPromise);
  return searchPromise;
}

async function httpGetJson(url, timeoutMs = 6000, extraHeaders = {}) {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const mod = parsed.protocol === 'http:' ? http : https;
      const headers = Object.assign({ 'User-Agent': 'Ailu' }, extraHeaders);
      const reqOpts = { family: 4, headers, timeout: timeoutMs };
      if (parsed.protocol === 'https:' && keepAliveHttpsAgent) {
        reqOpts.agent = keepAliveHttpsAgent;
      }
      const req = mod.get(url, reqOpts, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return resolve(null);
        }
        let data = '';
        let bytesRead = 0;
        res.on('data', chunk => {
          bytesRead += chunk.length;
          if (bytesRead > 1024 * 1024) {
            res.destroy();
            return resolve(null);
          }
          data += chunk;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (_) {
            resolve(null);
          }
        });
      });
      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });
      req.on('error', () => {
        resolve(null);
      });
    } catch (_) {
      resolve(null);
    }
  });
}

function isTextExplicit(text) {
  if (!text) return false;
  return /\bexplicit\b|\[e\]|\(e\)|\[explicit\]|\(explicit\)|\b18\+\b|\[18\+\]|\(18\+\)|\b\+18\b|\[\+18\]|\(\+18\)|\buncensored\b|\[uncensored\]|\(uncensored\)|\bdirty\b|\[dirty\]|\(dirty\)|без\s+цензуры|нецензурн|\bмат\b/i.test(text) || (typeof isLyricsExplicit === 'function' && isLyricsExplicit(text));
}

function directYoutubeSearch(query, isMusic = false, limit = 40, opts = {}) {
  const filterSpam = !!isMusic;
  const skipCacheStat = Boolean(opts && opts.skipCacheStat);
  return new Promise((resolve) => {
    const bodyPayload = JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'US' } },
      query
    });

    const req = https.request({
      hostname: 'www.youtube.com',
      path: '/youtubei/v1/search?prettyPrint=false',
      method: 'POST',
      agent: keepAliveHttpsAgent,
      family: 4,
      timeout: 8000,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyPayload),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    }, (res) => {
      let raw = '';
      const dec = new StringDecoder('utf8');
      res.on('data', chunk => { raw += dec.write(chunk); });
      res.on('end', async () => {
        try {
          const json = JSON.parse(raw);
          const contents = json.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents ||
                           json.contents?.sectionListRenderer?.contents || [];
          const tracks = [];

          searchLoop:
          for (const section of contents) {
            const items = section.itemSectionRenderer?.contents || [];
            for (const item of items) {
              if (tracks.length >= limit) break searchLoop;
              const v = item.videoRenderer;
              if (v && v.videoId) {
                const vidId = v.videoId;
                const title = (v.title?.runs?.[0]?.text || 'untitled');
                if (!item.uploader && !item.channel && !item.artist && v.ownerText?.runs?.[0]?.text) {
                  item.artist = v.ownerText.runs[0].text;
                }
                const artist = stripYoutubeTopic(item.uploader || item.channel || item.artist || 'Unknown Artist');
                const durStr = v.lengthText?.simpleText || '0:00';
                const durSec = parseDurationSeconds(durStr);
                const thumbs = v.thumbnail?.thumbnails || [];
                const thumbnail = thumbs.length > 0 ? thumbs[thumbs.length - 1].url : '';

                if (filterSpam && isSpamOrUnofficial(title, durSec, artist)) {
                  continue;
                }

                const isCached = skipCacheStat ? false : await findCachedFile(vidId);
                const isExplicit = Boolean(
                  (v.badges && v.badges.some(b => {
                    const mb = b.metadataBadgeRenderer;
                    return mb && (/explicit|18\+/i.test(mb.label || '') || /explicit/i.test(mb.style || '') || /explicit/i.test(mb.accessibilityData?.label || ''));
                  })) || isTextExplicit(title)
                );

                tracks.push({
                  id: vidId,
                  title: title,
                  artist: artist,
                  duration: durSec,
                  thumbnail: thumbnail,
                  url: `https://www.youtube.com/watch?v=${vidId}`,
                  platform: 'youtube',
                  isCached: !!isCached,
                  isExplicit: isExplicit
                });
              }
            }
          }
          resolve(tracks);
        } catch (e) {
          resolve([]);
        }
      });
    });

    req.on('error', () => resolve([]));
    req.on('timeout', () => { req.destroy(); resolve([]); });
    req.write(bodyPayload);
    req.end();
  });
}

function executeYtDlp(args, timeoutMs = 15000, opts = {}) {
  return new Promise((resolve, reject) => {
    const cleanEnv = Object.assign({}, process.env);
    {
      const home = os.homedir();
      const extra = ['/usr/bin', '/usr/local/bin', path.join(home, '.local/bin'), path.join(home, '.deno/bin'), '/opt/homebrew/bin'];
      const cur = (cleanEnv.PATH || '').split(path.delimiter).filter(Boolean);
      for (const d of extra) if (!cur.includes(d)) cur.push(d);
      cleanEnv.PATH = cur.join(path.delimiter);
    }
    let finalArgs = Array.isArray(args) ? [...args] : [];
    const prependFlags = [];
    let cookieJarPath = null;
    const cleanupCookieJar = () => {
      if (!cookieJarPath) return;
      const p = cookieJarPath;
      cookieJarPath = null;
      try { fs.unlinkSync(p); } catch (_) {}
    };
    if (!finalArgs.includes('--force-ipv4')) prependFlags.push('--force-ipv4');
    if (!finalArgs.includes('--geo-bypass')) prependFlags.push('--geo-bypass');
    if (!opts.noCookies && hasYtLoginCookies() && !finalArgs.includes('--cookies')) {
      try {
        cookieJarPath = path.join(DATA_DIR, `.yt-cookies-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.tmp`);
        fs.copyFileSync(YT_COOKIES_FILE, cookieJarPath);
        fs.chmodSync(cookieJarPath, 0o600);
        prependFlags.push('--cookies', cookieJarPath);
      } catch (_) {
        prependFlags.push('--cookies', YT_COOKIES_FILE);
      }
    }
    if (prependFlags.length > 0) {
      finalArgs.unshift(...prependFlags);
    }
    const hasProxy = finalArgs.some(a => typeof a === 'string' && (a === '--proxy' || a.startsWith('--proxy=')));
    if (!hasProxy) {
      const activeProxy = typeof getServerActiveProxy === 'function' ? getServerActiveProxy() : '';
      if (activeProxy && typeof activeProxy === 'string' && activeProxy.trim()) {
        finalArgs.unshift('--proxy', activeProxy.trim());
      } else {
        delete cleanEnv.HTTP_PROXY;
        delete cleanEnv.HTTPS_PROXY;
        delete cleanEnv.ALL_PROXY;
        delete cleanEnv.http_proxy;
        delete cleanEnv.https_proxy;
        delete cleanEnv.all_proxy;
      }
    }
    let cmd;
    try {
      cmd = ytDlpCommand(finalArgs);
    } catch (cmdErr) {
      cleanupCookieJar();
      return reject(cmdErr);
    }
    const YTDLP_PATH = cmd.bin;
    const proc = spawn(YTDLP_PATH, cmd.args, { windowsHide: true, env: cleanEnv });
    if (opts && typeof opts.onChild === 'function') {
      try { opts.onChild(proc); } catch (_) {}
    }
    let stdout = '';
    let stderr = '';
    const outDecoder = new StringDecoder('utf8');
    const errDecoder = new StringDecoder('utf8');
    let timer = null;

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch (e) {}
        cleanupCookieJar();
        reject(new Error(`yt-dlp timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    }

    proc.stdout.on('data', (d) => { stdout += outDecoder.write(d); });
    proc.stderr.on('data', (d) => { stderr += errDecoder.write(d); });

    proc.on('close', (code) => {
      cleanupCookieJar();
      if (timer) clearTimeout(timer);
      if (code === 0) {
        resolve(stdout);
      } else {
        const firstArgs = redactProxyCredentials((args || []).slice(0, 3).join(' '));
        const errSnippet = redactProxyCredentials(String(stderr || `code ${code}`).slice(0, 300));
        const isWarn = !stderr || /not available|unavailable|private video|timed out/i.test(errSnippet);
        if (!opts.quiet) {
          try { logger.log(isWarn ? 'warn' : 'error', `yt-dlp failed: ${firstArgs} - ${errSnippet}`); } catch (_) {}
        }
        reject(new Error(redactProxyCredentials(stderr) || `yt-dlp exited with code ${code}`));
      }
    });

    proc.on('error', (err) => {
      cleanupCookieJar();
      if (timer) clearTimeout(timer);
      const firstArgs = redactProxyCredentials((args || []).slice(0, 3).join(' '));
      const errSnippet = redactProxyCredentials(String(err && err.message ? err.message : err).slice(0, 300));
      try { logger.log('error', `yt-dlp spawn error: ${firstArgs} - ${errSnippet}`); } catch (_) {}
      if (err && err.code === 'ENOENT' && !opts.retried) {
        clearBinaryCache();
        try {
          resolveBinary('yt-dlp');
        } catch (_) {}
        return executeYtDlp(args, timeoutMs, Object.assign({}, opts, { retried: true })).then(resolve, reject);
      }
      reject(err);
    });
  });
}

module.exports = {
  initYoutubeDirectController,
  extractYtIdFromAny,
  searchSoundcloud,
  httpGetJson,
  isTextExplicit,
  directYoutubeSearch,
  executeYtDlp
};
