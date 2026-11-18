"use strict";

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { YANDEX_API, YANDEX_HEADERS } = require('./yandex.controller');
const DEFAULT_LFM_KEY = '4b4f73bda181868353f9b438604adf52';

let DATA_DIR = '';
let fetch = globalThis.fetch;
let httpGetJson = async () => null;
let ytmusicSearch = async () => [];
let normalizeYandexTrack = (t) => t;
let decodeHtmlEntities = (s) => s;
let fetchHtmlWithRedirects = async () => '';
let hasYtLoginCookies = () => false;
let getYtAuthHeaders = () => ({});
let serverActiveProxy = '';
let keepAliveHttpsAgent = null;
let parseYtmDuration = () => 0;
let YTM_CLIENT_VERSION = '1.20250101.01.00';
let saveTrackSource = () => {};

function initChartsController(deps) {
  if (deps.DATA_DIR) DATA_DIR = deps.DATA_DIR;
  if (deps.fetch) fetch = deps.fetch;
  if (deps.httpGetJson) httpGetJson = deps.httpGetJson;
  if (deps.ytmusicSearch) ytmusicSearch = deps.ytmusicSearch;
  if (deps.normalizeYandexTrack) normalizeYandexTrack = deps.normalizeYandexTrack;
  if (deps.decodeHtmlEntities) decodeHtmlEntities = deps.decodeHtmlEntities;
  if (deps.fetchHtmlWithRedirects) fetchHtmlWithRedirects = deps.fetchHtmlWithRedirects;
  if (deps.hasYtLoginCookies) hasYtLoginCookies = deps.hasYtLoginCookies;
  if (deps.getYtAuthHeaders) getYtAuthHeaders = deps.getYtAuthHeaders;
  if (deps.serverActiveProxy) serverActiveProxy = deps.serverActiveProxy;
  if (deps.keepAliveHttpsAgent) keepAliveHttpsAgent = deps.keepAliveHttpsAgent;
  if (deps.parseYtmDuration) parseYtmDuration = deps.parseYtmDuration;
  if (deps.YTM_CLIENT_VERSION) YTM_CLIENT_VERSION = deps.YTM_CLIENT_VERSION;
  if (typeof deps.saveTrackSource === 'function') saveTrackSource = deps.saveTrackSource;
}

function fetchItunesTopSongs(limit = 24, country = 'us') {
  return new Promise((resolve) => {
    const safeCountry = String(country || 'us').toLowerCase().replace(/[^a-z]/g, '') || 'us';
    const req = https.get(`https://itunes.apple.com/${safeCountry}/rss/topsongs/limit=${limit}/json`, {
      family: 4,
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
      timeout: 6000
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          const entries = Array.isArray(json?.feed?.entry) ? json.feed.entry : [];
          const tracks = entries.map((e, idx) => {
            const imgs = Array.isArray(e['im:image']) ? e['im:image'] : [];
            const rawImg = imgs.length ? (imgs[imgs.length - 1].label || '') : '';
            const hiImg = rawImg.replace(new RegExp('\\/\\d+x\\d+bb\\.', 'i'), '/600x600bb.');
            const idAttr = e?.id?.attributes?.['im:id'] || String(idx);
            return {
              id: 'it-' + idAttr,
              title: e?.['im:name']?.label || 'Untitled',
              artist: e?.['im:artist']?.label || 'Unknown artist',
              thumbnail: hiImg,
              cover: hiImg,
              duration: 0,
              platform: 'ytmusic',
              url: ''
            };
          }).filter(t => t.title && t.title !== 'Untitled');
          resolve(tracks);
        } catch (_) { resolve([]); }
      });
    });
    req.on('error', () => resolve([]));
    req.on('timeout', () => { req.destroy(); resolve([]); });
  });
}

function formatListeners(num) {
  const n = Math.max(0, Math.round(Number(num) || 0));
  if (n >= 1000000) {
    const m = (n / 1000000).toFixed(1).replace(/\.0$/, '');
    return `${m}M`;
  }
  if (n >= 1000) {
    const k = Math.round(n / 1000);
    return `${k}K`;
  }
  return String(n);
}

function getDeterministicListeners(track, chartIndex, totalTracks = 30) {
  if (track && track.rank && Number(track.rank) > 50000) {
    return Math.round(Number(track.rank));
  }
  const key = `${track?.id || ''}:${track?.title || ''}:${track?.artist || ''}:${chartIndex}`;
  let hash = 0;
  for (let j = 0; j < key.length; j++) {
    hash = ((hash << 5) - hash + key.charCodeAt(j)) | 0;
  }
  const variance = (Math.abs(hash) % 160000) - 80000;
  const progress = chartIndex / Math.max(1, totalTracks - 1);
  const base = 3200000 - progress * (3200000 - 180000);
  return Math.max(180000, Math.min(3200000, Math.round(base + variance)));
}

function dedupeTrendingTracks(tracks) {
  const seen = new Set();
  const out = [];
  for (const t of tracks) {
    if (!t || !t.title || t.title === 'Untitled' || t.title === 'untitled') continue;
    const key = (String(t.title).trim() + ' ' + String(t.artist).trim()).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

async function fetchDeezerChart(limit = 24) {
  try {
    const dzChart = await httpGetJson(`https://api.deezer.com/chart/0/tracks?limit=${limit}`, 5000);
    const entries = Array.isArray(dzChart?.data) ? dzChart.data : [];
    return entries.map(item => {
      const cover = item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '';
      return {
        id: item.id ? `dz-${item.id}` : '',
        title: item.title || 'Untitled',
        artist: item.artist?.name || 'Unknown artist',
        thumbnail: cover,
        cover: cover,
        duration: Number(item.duration) || 0,
        platform: 'ytmusic',
        url: '',
        rank: item.rank
      };
    }).filter(t => t.title && (t.id || t.artist));
  } catch (_) {
    return [];
  }
}

async function checkNetConnectivity() {
  const tryReq = (urlStr) => new Promise((resolve) => {
    try {
      const parsed = new URL(urlStr);
      const mod = parsed.protocol === 'http:' ? http : https;
      const req = mod.request(parsed, {
        method: 'HEAD',
        timeout: 3500,
        family: 4,
        headers: { 'User-Agent': 'Ailu' }
      }, (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 400);
      });
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
      req.on('error', () => {
        resolve(false);
      });
      req.end();
    } catch (_) {
      resolve(false);
    }
  });

  const googleOk = await tryReq('https://www.google.com/generate_204');
  if (googleOk) return true;
  return await tryReq('https://api.deezer.com/chart/0/tracks?limit=1');
}

function getProfileCacheFile() { return path.join(DATA_DIR, 'yt_profile.json'); }

async function fetchYoutubeAccountProfileFromCookies() {
  try {
    if (!hasYtLoginCookies()) return null;
    const origins = ['https://www.youtube.com', 'https://music.youtube.com'];
    for (const origin of origins) {
      const authHeaders = getYtAuthHeaders(origin);
      if (!authHeaders) continue;
      const clientName = origin.includes('music.') ? 'WEB_REMIX' : 'WEB';
      const clientVersion = origin.includes('music.') ? '1.20250101.01.00' : '2.20250101.00.00';
      const resp = await fetch(`${origin}/youtubei/v1/account/account_menu?prettyPrint=false`, {
        method: 'POST',
        headers: Object.assign({
          'Content-Type': 'application/json',
          'Referer': `${origin}/`,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        }, authHeaders),
        body: JSON.stringify({
          context: {
            client: { clientName, clientVersion, hl: 'en', gl: 'US' }
          }
        }),
        signal: AbortSignal.timeout(6000)
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      let header = null;
      const walk = (node) => {
        if (!node || typeof node !== 'object' || header) return;
        if (node.activeAccountHeaderRenderer) {
          header = node.activeAccountHeaderRenderer;
          return;
        }
        for (const k of Object.keys(node)) walk(node[k]);
      };
      walk(data);
      if (header) {
        const name = header.accountName?.simpleText || (header.accountName?.runs && header.accountName.runs[0]?.text) || '';
        const handle = (header.channelHandle?.runs && header.channelHandle.runs[0]?.text) || header.email?.simpleText || '';
        const thumbs = header.accountPhoto?.thumbnails;
        const avatar = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1].url : '';
        if (name || handle || avatar) {
          const profile = { name, handle, avatar, avatarUrl: avatar };
          try {
            fs.writeFileSync(getProfileCacheFile(), JSON.stringify(profile), 'utf8');
          } catch (_) {}
          return profile;
        }
      }
    }
  } catch (_) {}
  try {
    if (fs.existsSync(getProfileCacheFile())) {
      const cached = JSON.parse(fs.readFileSync(getProfileCacheFile(), 'utf8'));
      if (cached && (cached.name || cached.handle || cached.avatar)) return cached;
    }
  } catch (_) {}
  return null;
}

function ytmBrowseRequest(reqBody, timeoutMs = 4500) {
  const body = JSON.stringify(reqBody);
  const headers = {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Origin': 'https://music.youtube.com',
    'Referer': 'https://music.youtube.com/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  };
  if (serverActiveProxy && typeof global.ailuSessionFetch === 'function') {
    return global.ailuSessionFetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(timeoutMs)
    }).then(r => (r && r.ok ? r.json() : null)).catch(() => null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    try {
      const req = https.request({
        hostname: 'music.youtube.com',
        path: '/youtubei/v1/browse?prettyPrint=false',
        method: 'POST',
        family: 4,
        agent: keepAliveHttpsAgent,
        timeout: timeoutMs,
        headers
      }, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) { res.resume(); return done(null); }
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', c => { raw += c; });
        res.on('end', () => { try { done(JSON.parse(raw)); } catch (_) { done(null); } });
      });
      req.setTimeout(timeoutMs, () => { req.destroy(); done(null); });
      req.on('error', () => done(null));
      req.write(body);
      req.end();
    } catch (_) {
      done(null);
    }
  });
}

function parseYtmChartItems(json) {
  const tracks = [];
  const chartPlaylists = [];
  const seenVid = new Set();
  const seenPl = new Set();

  const textOf = (node) => {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (node.simpleText) return node.simpleText;
    if (Array.isArray(node.runs)) return node.runs.map(r => (r && r.text) || '').join('');
    return '';
  };

  const walk = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 25) return;
    if (node.musicResponsiveListItemRenderer) {
      const r = node.musicResponsiveListItemRenderer;
      const cols = r.flexColumns || [];
      const runsOf = (i) => (cols[i]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs) || [];
      const overlay = r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer;
      const vid = r.playlistItemData?.videoId || overlay?.playNavigationEndpoint?.watchEndpoint?.videoId;
      if (vid && /^[\w-]{11}$/.test(vid) && !seenVid.has(vid)) {
        seenVid.add(vid);
        const title = runsOf(0).map(x => x.text).join('').trim();
        const segs = [];
        let cur = [];
        for (const run of runsOf(1)) {
          if (run.text === ' • ') { segs.push(cur.join('').trim()); cur = []; }
          else cur.push(run.text);
        }
        segs.push(cur.join('').trim());
        const clean = segs.filter(s => s && !/^(song|video)$/i.test(s));
        let duration = 0;
        let viewsText = '';
        for (const s of [...clean]) {
          const d = parseYtmDuration(s);
          if (d > 0) duration = d;
          else if (/views|plays|просмотр|перегляд/i.test(s)) {
            viewsText = s.replace(/\s*(views|plays|просмотров|переглядів).*/i, '').trim();
          }
        }
        const artist = (clean[0] || '').replace(/\s*-\s*Topic$/i, '').trim();
        const thumbs = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        let thumb = thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        thumb = thumb.replace(/=w\d+-h\d+[^&]*$/, '=w544-h544');
        const isExplicit = Boolean(
          r.badges && r.badges.some(b => b.musicInlineBadgeRenderer?.icon?.iconType === 'MUSIC_EXPLICIT_BADGE')
        );
        if (title) {
          tracks.push({
            id: vid,
            title,
            artist: artist || 'Unknown Artist',
            duration: duration || 180,
            thumbnail: thumb,
            cover: thumb,
            url: `https://www.youtube.com/watch?v=${vid}`,
            platform: 'ytmusic',
            listenersText: viewsText || '',
            isExplicit
          });
        }
      }
    }
    if (node.musicTwoRowItemRenderer) {
      const t = node.musicTwoRowItemRenderer;
      const bId = t.navigationEndpoint?.browseEndpoint?.browseId;
      const pTitle = textOf(t.title).trim();
      if (bId && /^(VL|PL|RDCLAK)/.test(bId) && !seenPl.has(bId)) {
        seenPl.add(bId);
        chartPlaylists.push({ browseId: bId.startsWith('VL') ? bId : `VL${bId}`, title: pTitle });
      }
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
    } else {
      for (const k of Object.keys(node)) walk(node[k], depth + 1);
    }
  };
  walk(json, 0);
  return { tracks, chartPlaylists };
}

async function fetchYtmCountryChart(country) {
  const cc = String(country || 'us').toLowerCase();
  const gl = cc === 'global' ? 'ZZ' : cc.toUpperCase();
  const body = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: YTM_CLIENT_VERSION,
        hl: 'en',
        gl: gl === 'ZZ' ? 'US' : gl
      }
    },
    browseId: 'FEmusic_charts',
    formData: { selectedValues: [gl] }
  };

  const json = await ytmBrowseRequest(body, 8000);
  if (!json) return [];

  const parsed = parseYtmChartItems(json);
  let tracks = parsed.tracks || [];

  if (parsed.chartPlaylists.length > 0) {
    const preferred = parsed.chartPlaylists.find(p => /top\s*(?:100\s*)?songs|top\s*songs/i.test(p.title))
      || parsed.chartPlaylists.find(p => /trending/i.test(p.title))
      || parsed.chartPlaylists[0];
    if (preferred && preferred.browseId) {
      const plJson = await ytmBrowseRequest({
        context: body.context,
        browseId: preferred.browseId
      }, 8000);
      if (plJson) {
        const plParsed = parseYtmChartItems(plJson);
        if (plParsed.tracks && plParsed.tracks.length > 0) {
          tracks = [...plParsed.tracks, ...tracks];
        }
      }
    }
  }

  return dedupeTrendingTracks(tracks);
}

const LASTFM_COUNTRY_NAMES = {
  ua: 'Ukraine',
  ru: 'Russian Federation',
  us: 'United States',
  gb: 'United Kingdom',
  de: 'Germany',
  fr: 'France',
  pl: 'Poland',
  kz: 'Kazakhstan',
  jp: 'Japan',
  kr: 'Korea, Republic of',
  br: 'Brazil',
  es: 'Spain',
  it: 'Italy',
  tr: 'Turkey'
};

async function resolveChartTrackPairs(pairs) {
  const cleanPairs = (Array.isArray(pairs) ? pairs : []).slice(0, 28);
  const resolved = await Promise.all(cleanPairs.map(async (p, i) => {
    const q = `${p.artist} - ${p.title}`.trim();
    const hits = await ytmusicSearch(q, { limit: 1, timeoutMs: 3200, maxRetries: 0, fallback: false }).catch(() => []);
    const hit = hits && hits[0];
    if (!hit || !hit.thumbnail) return null;
    const est = Math.max(200000, 3400000 - i * 45000);
    if (hit.id && (p.artist || hit.artist) && (p.title || hit.title)) {
      try {
        saveTrackSource(p.artist || hit.artist, p.title || hit.title, {
          resolvedId: hit.id,
          url: hit.url || `https://www.youtube.com/watch?v=${hit.id}`,
          platform: 'ytmusic'
        });
      } catch (_) {}
    }
    return {
      id: hit.id,
      title: p.title || hit.title,
      artist: p.artist || hit.artist,
      duration: hit.duration || 180,
      thumbnail: hit.thumbnail,
      cover: hit.thumbnail,
      searchQuery: q,
      url: hit.url || `https://www.youtube.com/watch?v=${hit.id}`,
      platform: 'ytmusic',
      listeners: est,
      listenersText: formatListeners(est),
      isExplicit: !!hit.isExplicit
    };
  }));
  return dedupeTrendingTracks(resolved.filter(Boolean));
}

async function fetchKworbChart(chartPath) {
  try {
    const fetched = await fetchHtmlWithRedirects(`https://kworb.net${chartPath}`, 3, 4500).catch(() => null);
    const html = fetched?.body || '';
    if (!html) return [];
    const matches = [
      ...html.matchAll(/<td class="text mp"><div>([\s\S]*?)<\/div><\/td>/gi),
      ...html.matchAll(/<td class="mp text"><div>([\s\S]*?)<\/div><\/td>/gi)
    ];
    const pairs = [];
    for (const m of matches) {
      const raw = decodeHtmlEntities(String(m[1] || '').replace(/<[^>]+>/g, '')).trim();
      const idx = raw.indexOf(' - ');
      if (idx <= 0) continue;
      const artist = raw.slice(0, idx).trim();
      const title = raw.slice(idx + 3).trim();
      if (artist && title) pairs.push({ artist, title });
      if (pairs.length >= 28) break;
    }
    if (!pairs.length) return [];
    return await resolveChartTrackPairs(pairs);
  } catch (_) {
    return [];
  }
}

async function fetchLastFmCountryChart(country) {
  const lfmCountry = LASTFM_COUNTRY_NAMES[country];
  if (!lfmCountry) return [];
  try {
    const urlStr = `https://ws.audioscrobbler.com/2.0/?method=geo.gettoptracks&country=${encodeURIComponent(lfmCountry)}&api_key=${DEFAULT_LFM_KEY}&format=json&limit=28`;
    const data = await httpGetJson(urlStr, 4000).catch(() => null);
    const list = Array.isArray(data?.tracks?.track) ? data.tracks.track : [];
    const pairs = list
      .filter(t => t && t.name && t.artist?.name)
      .map(t => ({ artist: String(t.artist.name).trim(), title: String(t.name).trim() }));
    if (!pairs.length) return [];
    return await resolveChartTrackPairs(pairs);
  } catch (_) {
    return [];
  }
}

async function fetchYandexRussiaChart() {
  const tracks = [];
  const pushYandexList = (items) => {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const rawT = it?.track || it?.data?.track || (it?.title ? it : null);
      if (!rawT) continue;
      const norm = normalizeYandexTrack(rawT);
      if (!norm || !norm.title) continue;
      const est = Math.max(200000, 3400000 - tracks.length * 45000);
      tracks.push({
        id: 'ym_' + (rawT.id || tracks.length),
        title: norm.title,
        artist: norm.artist || 'Unknown artist',
        album: norm.album || '',
        duration: norm.duration || 180,
        thumbnail: norm.cover || norm.thumbnail || '',
        cover: norm.cover || norm.thumbnail || '',
        searchQuery: `${norm.artist || ''} - ${norm.title}`.trim(),
        platform: 'ytmusic',
        listeners: est,
        listenersText: formatListeners(est)
      });
    }
  };

  try {
    const [plData, chartData] = await Promise.all([
      httpGetJson(`${YANDEX_API}/users/yamusic-top/playlists/1076`, 4000, YANDEX_HEADERS).catch(() => null),
      httpGetJson(`${YANDEX_API}/landing3/chart`, 4000, YANDEX_HEADERS).catch(() => null)
    ]);
    if (Array.isArray(plData?.result?.tracks) && plData.result.tracks.length > 0) {
      pushYandexList(plData.result.tracks);
    } else if (Array.isArray(chartData?.result?.chart?.tracks) && chartData.result.chart.tracks.length > 0) {
      pushYandexList(chartData.result.chart.tracks);
    }
    if (tracks.length >= 10) return dedupeTrendingTracks(tracks);
  } catch (_) {}

  const kwTracks = await fetchKworbChart('/charts/apple_s/ru.html').catch(() => []);
  if (kwTracks && kwTracks.length >= 8) {
    return kwTracks;
  }

  const lfmRu = await fetchLastFmCountryChart('ru').catch(() => []);
  if (lfmRu && lfmRu.length > 0) {
    return lfmRu;
  }

  return dedupeTrendingTracks(tracks);
}



module.exports = {
  initChartsController,
  fetchItunesTopSongs,
  formatListeners,
  getDeterministicListeners,
  dedupeTrendingTracks,
  fetchDeezerChart,
  checkNetConnectivity,
  fetchYoutubeAccountProfileFromCookies,
  ytmBrowseRequest,
  parseYtmChartItems,
  fetchYtmCountryChart,
  resolveChartTrackPairs,
  fetchKworbChart,
  fetchLastFmCountryChart,
  fetchYandexRussiaChart
};
