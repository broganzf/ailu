"use strict";

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

let THUMBNAILS_DIR = '';
let keepAliveHttpsAgent = null;

function initSmartParser(deps) {
  if (deps.THUMBNAILS_DIR) THUMBNAILS_DIR = deps.THUMBNAILS_DIR;
  if (deps.keepAliveHttpsAgent) keepAliveHttpsAgent = deps.keepAliveHttpsAgent;
}

const BRAND_ICON_COLORS = {
  spotify: '1ED760',
  youtubemusic: 'FF0000',
  youtube: 'FF0000',
  soundcloud: 'FF5500',
  applemusic: 'FA243C',
  deezer: 'A238FF',
  yandexmusic: 'FFCC00',
  tiktok: 'FFFFFF',
  vk: '0077FF',
  json: '7E7A8A'
};

const SVG_HEADERS = {
  'Content-Type': 'image/svg+xml',
  'Cache-Control': 'public, max-age=604800',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox"
};

async function handleBrandIcon(req, res, brandName) {
  const brand = String(brandName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!brand) {
    res.writeHead(400); res.end();
    return true;
  }
  const color = BRAND_ICON_COLORS[brand] || '';
  const cachedFile = path.join(THUMBNAILS_DIR, `brand_${brand}.svg`);
  if (fs.existsSync(cachedFile)) {
    res.writeHead(200, SVG_HEADERS);
    const stream = fs.createReadStream(cachedFile);
    stream.on('error', () => {
      if (!res.headersSent) {
        try { res.writeHead(500); } catch (_) {}
      }
      try { res.end(); } catch (_) {}
      try { stream.destroy(); } catch (_) {}
    });
    res.on('close', () => { try { stream.destroy(); } catch (_) {} });
    stream.pipe(res);
    return true;
  }
  try {
    const cdnUrl = color ? `https://cdn.simpleicons.org/${brand}/${color}` : `https://cdn.simpleicons.org/${brand}`;
    const resp = await fetch(cdnUrl, { signal: AbortSignal.timeout(6000) });
    if (resp.ok) {
      const svgText = await resp.text();
      if (svgText && svgText.includes('<svg')) {
        await fs.promises.writeFile(cachedFile, svgText, 'utf8');
        res.writeHead(200, SVG_HEADERS);
        res.end(svgText);
        return true;
      }
    }
  } catch (_) {}
  res.writeHead(302, { Location: `https://cdn.simpleicons.org/${brand}${color ? '/' + color : ''}` });
  res.end();
  return true;
}

// handleSpotifyImport extracted to controllers/spotify-import.controller.js

function fetchHtmlWithRedirects(targetUrl, maxRedirects = 5, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let redirects = 0;
    function fetchUrl(currentUrl) {
      let parsed;
      try { parsed = new URL(currentUrl); } catch (e) { return reject(e); }
      const client = parsed.protocol === 'http:' ? http : https;
      const req = client.get(currentUrl, {
        family: 4,
        agent: parsed.protocol === 'https:' ? keepAliveHttpsAgent : undefined,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        timeout: timeoutMs
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          if (++redirects > maxRedirects) {
            return reject(new Error('Too many redirects'));
          }
          const nextUrl = new URL(res.headers.location, currentUrl).toString();
          return fetchUrl(nextUrl);
        }
        let body = '';
        res.on('data', c => body += c);
        res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }));
      });
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
      req.on('error', reject);
    }
    fetchUrl(targetUrl);
  });
}

// Apple import handler extracted to controllers/apple.controller.js

// Yandex import helpers and handler extracted to controllers/yandex.controller.js

function parseSmartArtistAndTitle(rawTitle, rawArtist) {
  let title = String(rawTitle || '').trim();
  let artist = String(rawArtist || '').replace(/\s*-\s*Topic$/i, '').replace(/\bVEVO$/i, '').trim();

  title = title
    .replace(/\s*[\(\[]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|lyrics?\s*video|lyrics?|visualizer|hd|hq|4k|remastered\s*\d*|mv|clip\s*officiel|официальный\s*клип|премьера\s*клипа|премьера\s*трека)\s*[\)\]]/gi, '')
    .trim();

  const sepMatch = title.match(/^(.+?)\s+(?:[-–—]|\/\/)\s+(.+)$/);
  if (sepMatch) {
    const left = sepMatch[1].trim();
    const right = sepMatch[2].trim();
    const normLeft = left.toLowerCase();
    const normUploader = artist.toLowerCase();
    const isGenericChannel = !normUploader || /unknown|various|music|records|channel|archive|vibes|lyrics|topic|sound|audio|prod|beats|ost|ch\./i.test(normUploader);
    if (left.length >= 2 && left.length <= 60 && right.length >= 2) {
      if (isGenericChannel || normUploader === normLeft || normUploader.includes(normLeft) || !right.toLowerCase().includes(normUploader)) {
        artist = left;
        title = right;
      }
    }
  }

  return {
    title: title || 'untitled',
    artist: artist || 'unknown artist'
  };
}

// Playlist import handlers extracted to controllers/playlist.controller.js


module.exports = {
  initSmartParser,
  BRAND_ICON_COLORS,
  handleBrandIcon,
  fetchHtmlWithRedirects,
  parseSmartArtistAndTitle
};
