'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { StringDecoder } = require('string_decoder');
const logger = require('../../shared/logger');
const { CUSTOM_LYRICS_DIR, LYRICS_DIR } = require('../../shared/platform');

let httpGetJson = null;
let fetchHtmlWithRedirects = null;
let MAX_BODY_BYTES = 10 * 1024 * 1024;
const lyricsCache = new Map();

function boundLyricsCache(maxSize = 30) {
  while (lyricsCache.size > maxSize) {
    const firstKey = lyricsCache.keys().next().value;
    lyricsCache.delete(firstKey);
  }
}

function initLyricsController(opts = {}) {
  if (opts.httpGetJson) httpGetJson = opts.httpGetJson;
  if (opts.fetchHtmlWithRedirects) fetchHtmlWithRedirects = opts.fetchHtmlWithRedirects;
  if (opts.MAX_BODY_BYTES) MAX_BODY_BYTES = opts.MAX_BODY_BYTES;
}

function sanitizeForLyrics(title, artist) {
  let cleanTitle = (title || '')
  .replace(/\[.*?\]|\(.*?\)/g, '')
  .replace(/official\s*(music)?\s*video|official\s*audio|lyrics|hd|4k|remastered|visualizer|clip\s*officiel|video\s*clip/gi, '')
  .replace(/ft\.?|feat\.?/gi, '')
  .replace(/[^\w\s\u0400-\u04FF]/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

  let cleanArtist = (artist || '')
  .replace(/\[.*?\]|\(.*?\)/g, '')
  .replace(/- topic|vevo|records|official/gi, '')
  .replace(/[^\w\s\u0400-\u04FF]/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

  return { cleanTitle, cleanArtist };
}

function logNetworkFailure(targetUrl) {
  try {
    const u = new URL(targetUrl);
    logger.log('warn', `${u.host}${u.pathname}`);
  } catch (_) {}
}

function decodeUtf8Chunks(chunks) {
  return Buffer.concat(chunks).toString('utf8');
}

function hasBrokenLyricText(text) {
  return typeof text === 'string' && text.includes('\uFFFD');
}

function isInstrumentalOrBreakcore(title, artist) {
  return /\b(?:instrumental|breakcore|type\s+beat|backing\s+track|minus\s+one|minusovka|минусовка|karaoke\s+version|karaoke\s+mix)\b/i.test(`${title || ''} ${artist || ''}`);
}

function normalizeLyricMeta(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s*[\(\[][^)\]]*(?:official\s*(?:music\s*)?(?:audio|video)|lyric\s*video|lyrics?|visualizer|hd|hq|4k)[^)\]]*[\)\]]/gi, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isStrictLyricMatch(reqTitle, reqArtist, candTitle, candArtist) {
  if (isInstrumentalOrBreakcore(reqTitle, reqArtist) || isInstrumentalOrBreakcore(candTitle, candArtist)) {
    return false;
  }
  const t1 = normalizeLyricMeta(reqTitle);
  const t2 = normalizeLyricMeta(candTitle);
  if (!t1 || !t2 || t1 !== t2) return false;
  const a1 = normalizeLyricMeta(reqArtist);
  const a2 = normalizeLyricMeta(candArtist);
  if (!a1 || !a2) return false;
  return a1 === a2;
}

function fetchLyricsDirect(title, artist) {
  return new Promise((resolve) => {
    if (isInstrumentalOrBreakcore(title, artist)) {
      return resolve({ instrumental: true, syncedLyrics: '', plainLyrics: '' });
    }
    const { cleanTitle, cleanArtist } = sanitizeForLyrics(title, artist);
    const apiUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`;

    const req1 = https.get(apiUrl, { headers: { 'User-Agent': 'devsize/2.0' }, timeout: 8000 }, (res) => {
      let data = '';
      const dec = new StringDecoder('utf8');
      res.on('data', c => data += dec.write(c));
      res.on('end', () => {
        data += dec.end();
        try {
          if (res.statusCode === 200) {
            const parsed = JSON.parse(data);
            if (isStrictLyricMatch(title, artist, parsed.trackName || parsed.title || parsed.name, parsed.artistName || parsed.artist)) {
              if (parsed.instrumental) {
                return resolve({ instrumental: true, syncedLyrics: '', plainLyrics: '' });
              }
              if (parsed.syncedLyrics || parsed.plainLyrics) {
                return resolve(parsed.syncedLyrics || parsed.plainLyrics);
              }
            }
          }
        } catch (e) {}

        const query = `${cleanArtist} ${cleanTitle}`.trim();
        const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
        const req2 = https.get(searchUrl, { headers: { 'User-Agent': 'devsize/2.0' }, timeout: 8000 }, (res2) => {
          const chunks = [];
          res2.on('data', chunk => chunks.push(chunk));
          res2.on('end', () => {
            const data2 = decodeUtf8Chunks(chunks);
            try {
              const list = JSON.parse(data2);
              if (Array.isArray(list) && list.length > 0) {
                const matched = list.find(item => item && isStrictLyricMatch(title, artist, item.trackName || item.title || item.name, item.artistName || item.artist));
                if (matched) {
                  if (matched.instrumental) {
                    return resolve({ instrumental: true, syncedLyrics: '', plainLyrics: '' });
                  }
                  return resolve(matched.syncedLyrics || matched.plainLyrics || null);
                }
              }
            } catch (e) {}
            resolve(null);
          });
        });
        req2.on('timeout', () => {
          req2.destroy();
          logNetworkFailure(searchUrl);
          resolve(null);
        });
        req2.on('error', () => {
          logNetworkFailure(searchUrl);
          resolve(null);
        });
      });
    });
    req1.on('timeout', () => {
      req1.destroy();
      logNetworkFailure(apiUrl);
      resolve(null);
    });
    req1.on('error', () => {
      logNetworkFailure(apiUrl);
      resolve(null);
    });
  });
}

function extractGeniusLyrics(html) {
  let lyrics = '';
  const marker = 'data-lyrics-container="true"';
  let pos = 0;
  while (true) {
    const idx = html.indexOf(marker, pos);
    if (idx === -1) break;
    const contentStart = html.indexOf('>', idx) + 1;
    let depth = 1;
    let cur = contentStart;
    while (depth > 0 && cur < html.length) {
      const nextOpen = html.indexOf('<div', cur);
      const nextClose = html.indexOf('</div>', cur);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        cur = nextOpen + 4;
      } else {
        depth--;
        if (depth === 0) {
          const block = html.substring(contentStart, nextClose);
          lyrics += (lyrics ? '\n' : '') + block;
          pos = nextClose + 6;
          break;
        }
        cur = nextClose + 6;
      }
    }
    if (depth > 0) break;
  }
  lyrics = lyrics.replace(/<div[^>]*data-exclude-from-selection="true"[^>]*>[\s\S]*?<\/div>/gi, '');
  let text = lyrics
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (m, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (m, hex) => String.fromCharCode(parseInt(hex, 16)));

  text = text.replace(/\[(?!(?:instrumental|music|intro|outro|solo)\b)[^\]]*\]/gi, '').replace(/\n{3,}/g, '\n\n');

  const lines = text.split('\n')
    .map(l => l.trim())
    .filter(l => {
      if (/^\d*\s*Contributors/i.test(l)) return false;
      if (/(?:Lyrics|Текст песни)\s*$/i.test(l)) return false;
      if (/^You might also like$/i.test(l)) return false;
      if (/^\d*\s*Embed$/i.test(l)) return false;
      return true;
    });
  let cleanLyrics = lines.join('\n').trim();
  cleanLyrics = cleanLyrics.replace(/^(?:\[[^\]]*\]\s*)?.*?(?:Lyrics|Текст песни)\s*\n+/i, '').trim();
  const splitted = cleanLyrics.split('\n');
  if (splitted.length >= 8) {
    const half = Math.floor(splitted.length / 2);
    if (splitted.slice(0, half).join('\n').trim() === splitted.slice(half).join('\n').trim()) {
      cleanLyrics = splitted.slice(0, half).join('\n').trim();
    }
  }
  return cleanLyrics;
}

async function fetchGeniusLyrics(title, artist) {
  try {
    if (isInstrumentalOrBreakcore(title, artist)) return null;
    const { cleanTitle, cleanArtist } = sanitizeForLyrics(title, artist);
    const query = (cleanTitle + ' ' + cleanArtist).trim() || ((title || '') + ' ' + (artist || '')).trim();
    if (!query) return null;

    const geniusHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
    let hits = [];
    try {
      const multiData = await httpGetJson('https://genius.com/api/search/multi?q=' + encodeURIComponent(query), 6000, geniusHeaders);
      const sections = multiData?.response?.sections || [];
      for (const sec of sections) {
        if (Array.isArray(sec?.hits)) {
          for (const h of sec.hits) {
            const url = h?.result?.url;
            if (typeof url === 'string' && url.endsWith('-lyrics')) {
              hits.push(h);
            }
          }
        }
      }
    } catch (_) {}

    if (hits.length === 0) {
      try {
        const songData = await httpGetJson('https://genius.com/api/search/song?q=' + encodeURIComponent(query), 6000, geniusHeaders);
        const secHits = songData?.response?.sections?.[0]?.hits || songData?.response?.hits;
        if (Array.isArray(secHits)) {
          for (const h of secHits) {
            const url = h?.result?.url;
            if (typeof url === 'string' && url.endsWith('-lyrics')) {
              hits.push(h);
            }
          }
        }
      } catch (_) {}
    }

    if (isInstrumentalOrBreakcore(title, artist)) return null;

    if (hits.length > 0) {
      const matchingHits = hits.filter(h => h?.result?.url && !h?.result?.instrumental && (isStrictLyricMatch(title, artist, h.result.title, h.result.artist_names) || isStrictLyricMatch(title, artist, h.result.title, h.result.primary_artist?.name)));
      if (matchingHits.length > 0) {
        const songUrl = matchingHits[0].result.url;
        try {
          const fetched = await fetchHtmlWithRedirects(songUrl, 5, 7000);
          if (fetched && fetched.body) {
            const lyrics = extractGeniusLyrics(fetched.body);
            if (lyrics) return lyrics;
          }
        } catch (_) {}
      }
    }

    const fb = await fetchLrcLib(title, artist).catch(() => null);
    if (fb) {
      return typeof fb === 'string' ? fb : (fb.plainLyrics || fb.syncedLyrics || null);
    }
    return null;
  } catch (_) {
    try {
      const fb = await fetchLrcLib(title, artist).catch(() => null);
      if (fb) {
        return typeof fb === 'string' ? fb : (fb.plainLyrics || fb.syncedLyrics || null);
      }
    } catch (__) {}
    return null;
  }
}

function parseYrcWords(rest) {
  const wordRegex = /\((\d+),(\d+)(?:,\d+)?\)([^\(]*)/g;
  const words = [];
  let curWord = null;
  let wMatch;
  while ((wMatch = wordRegex.exec(rest)) !== null) {
    const wStartMs = parseInt(wMatch[1], 10);
    const wDurMs = parseInt(wMatch[2], 10);
    const rawText = wMatch[3];
    const startSec = wStartMs / 1000;
    const endSec = (wStartMs + wDurMs) / 1000;
    const isCjk = /[\u4e00-\u9fa5\u3040-\u30ff]/.test(rawText);

    if (curWord && (isCjk || /[\u4e00-\u9fa5\u3040-\u30ff]/.test(curWord.text))) {
      curWord.text = curWord.text.trim();
      if (curWord.text) words.push(curWord);
      curWord = null;
    }

    if (!curWord) {
      curWord = { text: rawText, start: startSec, end: endSec };
    } else {
      curWord.text += rawText;
      curWord.end = Math.max(curWord.end, endSec);
    }

    if (/\s/.test(rawText) || isCjk) {
      curWord.text = curWord.text.trim();
      if (curWord.text) words.push(curWord);
      curWord = null;
    }
  }
  if (curWord) {
    curWord.text = curWord.text.trim();
    if (curWord.text) words.push(curWord);
  }
  return words;
}

function parseYrc(yrcText) {
  const lines = [];
  const lineRegex = /^\[(\d+),(\d+)\](.*)$/;

  for (const rawLine of (yrcText || '').split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const match = lineRegex.exec(trimmed);
    if (!match) continue;

    const lineStartMs = parseInt(match[1], 10);
    const lineDurMs = parseInt(match[2], 10);
    const lineStart = lineStartMs / 1000;
    const lineEnd = (lineStartMs + lineDurMs) / 1000;
    const rest = match[3];

    const words = parseYrcWords(rest);
    if (words.length > 0) {
      const fullText = words.map(w => w.text).join(' ').trim();
      if (fullText && !fullText.startsWith('作词') && !fullText.startsWith('作曲') && !fullText.startsWith('制作人')) {
        lines.push({
          start: lineStart,
          end: lineEnd,
          text: fullText,
          words: words
        });
      }
    }
  }
  return lines;
}

let musixmatchToken = null;
let musixmatchTokenExpires = 0;

async function getMusixmatchToken() {
  if (musixmatchToken && Date.now() < musixmatchTokenExpires) {
    return musixmatchToken;
  }
  try {
    const res = await fetch('https://apic-desktop.musixmatch.com/ws/1.1/token.get?app_id=web-desktop-app-v1.0', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    if (res.ok) {
      const data = await res.json();
      const token = data?.message?.body?.user_token;
      if (token) {
        musixmatchToken = token;
        musixmatchTokenExpires = Date.now() + 24 * 3600 * 1000;
        return token;
      }
    }
  } catch (_) {}
  return musixmatchToken || '';
}

const fetchLrcLib = fetchLyricsDirect;

async function fetchMusixmatchLyrics(title, artist) {
  try {
    const token = await getMusixmatchToken();
    const cleanTitle = (title || '').replace(/\s*[\(\[][^\)\]]*(?:feat|ft|remix|official|audio)[^\)\]]*[\)\]]/gi, '').trim();
    const cleanArtist = (artist || '').replace(/ - Topic|VEVO/gi, '').trim();
    const qTrack = encodeURIComponent(cleanTitle || title);
    const qArtist = encodeURIComponent(cleanArtist || artist);
    const tokParam = token ? `&usertoken=${encodeURIComponent(token)}` : '';

    const macroUrl = `https://apic-desktop.musixmatch.com/ws/1.1/macro.subtitles.get?app_id=web-desktop-app-v1.0${tokParam}&q_track=${qTrack}&q_artist=${qArtist}`;
    const res = await fetch(macroUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    if (res.ok) {
      const data = await res.json();
      const macro = data?.message?.body?.macro_calls;
      if (macro) {
        const trackObj = macro['matcher.track.get']?.message?.body?.track || macro['track.get']?.message?.body?.track;
        if (!trackObj || !isStrictLyricMatch(title, artist, trackObj.track_name, trackObj.artist_name)) {
          return null;
        }
        const subList = macro['track.subtitles.get']?.message?.body?.subtitle_list;
        const subBody = subList?.[0]?.subtitle?.subtitle_body || '';
        const lyrBody = macro['track.lyrics.get']?.message?.body?.lyrics?.lyrics_body || '';
        if (subBody || lyrBody) {
          return { syncedLyrics: subBody || '', plainLyrics: lyrBody || '' };
        }
      }
    }

    const trackRes = await fetch(`https://apic-desktop.musixmatch.com/ws/1.1/matcher.track.get?app_id=web-desktop-app-v1.0${tokParam}&q_track=${qTrack}&q_artist=${qArtist}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    }).catch(() => null);
    if (trackRes && trackRes.ok) {
      const trackData = await trackRes.json().catch(() => null);
      const trackObj = trackData?.message?.body?.track;
      if (!trackObj || !isStrictLyricMatch(title, artist, trackObj.track_name, trackObj.artist_name)) {
        return null;
      }
    } else {
      return null;
    }

    let synced = '';
    let plain = '';
    const subUrl = `https://apic-desktop.musixmatch.com/ws/1.1/matcher.subtitle.get?app_id=web-desktop-app-v1.0${tokParam}&q_track=${qTrack}&q_artist=${qArtist}`;
    const subRes = await fetch(subUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }).catch(() => null);
    if (subRes && subRes.ok) {
      const subData = await subRes.json().catch(() => null);
      synced = subData?.message?.body?.subtitle?.subtitle_body || '';
    }

    const lyrUrl = `https://apic-desktop.musixmatch.com/ws/1.1/matcher.lyrics.get?app_id=web-desktop-app-v1.0${tokParam}&q_track=${qTrack}&q_artist=${qArtist}`;
    const lyrRes = await fetch(lyrUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }).catch(() => null);
    if (lyrRes && lyrRes.ok) {
      const lyrData = await lyrRes.json().catch(() => null);
      plain = lyrData?.message?.body?.lyrics?.lyrics_body || '';
    }

    if (synced || plain) {
      return { syncedLyrics: synced, plainLyrics: plain };
    }
  } catch (_) {}
  return null;
}

async function fetchKugouLyrics(title, artist, durationSec = 0) {
  try {
    const durMs = Math.round((durationSec || 0) * 1000);
    const searchUrl = `http://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(artist + ' - ' + title)}&duration=${durMs}&hash=`;
    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    if (!res.ok) return null;
    const json = await res.json();
    const candidates = Array.isArray(json?.candidates) ? json.candidates : [];
    const validCandidates = candidates.filter(cand =>
      cand && isStrictLyricMatch(title, artist, cand.songname || cand.filename?.split('-')[1], cand.singername || cand.filename?.split('-')[0])
    );
    if (!validCandidates.length) return null;
    const cand = validCandidates[0];
    if (!cand || !cand.id || !cand.accesskey) return null;

    const dlUrl = `http://lyrics.kugou.com/download?ver=1&client=pc&id=${cand.id}&accesskey=${cand.accesskey}&fmt=lrc&charset=utf8`;
    const dlRes = await fetch(dlUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    if (!dlRes.ok) return null;
    const dlJson = await dlRes.json();
    if (!dlJson || !dlJson.content) return null;

    let lrcText = Buffer.from(dlJson.content, 'base64').toString('utf8');
    lrcText = lrcText.replace(/^\[(id|ti|ar|al|by|hash|sign|qq|total|offset):[^\]]*\]\r?\n?/gim, '').trim();

    if (lrcText) {
      return { syncedLyrics: lrcText, plainLyrics: '' };
    }
  } catch (_) {}
  return null;
}

function fetchNeteaseLyrics(title, artist, targetDuration) {
  return new Promise((resolve) => {
    if (isInstrumentalOrBreakcore(title, artist)) return resolve(null);
    const cleanQuery = (title + ' ' + artist)
      .replace(/\s*\(feat\.[^)]*\)/gi, '')
      .replace(/\s*\[feat\.[^\]]*\]/gi, '')
      .replace(/\s*\(featuring[^)]*\)/gi, '')
      .replace(/\s*feat\.[^\s]+/gi, '')
      .replace(/\s*-\s*remaster(ed)?(\s*\d+)?/gi, '')
      .replace(/\s*\(live[^)]*\)/gi, '')
      .replace(/\s*\[live[^\]]*\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    const fetchLyric = (songId) => {
      const lyricUrl = `http://music.163.com/api/song/lyric?id=${songId}&lv=1&kv=1&tv=-1`;
      const lReq = http.get(lyricUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
        timeout: 8000
      }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const d = decodeUtf8Chunks(chunks);
          if (res.statusCode !== 200) return resolve(null);
          try {
            const j = JSON.parse(d);
            const lrc = j.lrc && j.lrc.lyric;
            if (lrc && /\[\d{2}:\d{2}/.test(lrc)) {
              return resolve({ syncedLyrics: lrc, plainLyrics: '' });
            } else if (lrc) {
              return resolve({ syncedLyrics: '', plainLyrics: lrc });
            }
          } catch (_) {}
          resolve(null);
        });
      });
      lReq.on('timeout', () => { lReq.destroy(); resolve(null); });
      lReq.on('error', () => resolve(null));
    };

    const searchUrl = `http://music.163.com/api/search/get/web?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`;
    const u = new URL(searchUrl);
    const sReq = http.get({
      hostname: u.hostname,
      path: u.pathname + u.search,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
      timeout: 8000
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const d = decodeUtf8Chunks(chunks);
        if (res.statusCode !== 200) return resolve(null);
        try {
          const j = JSON.parse(d);
          const songs = (j.result && j.result.songs) || [];
          const validSongs = songs.filter(s =>
            s && isStrictLyricMatch(title, artist, s.name, (s.artists || s.ar || []).map(a => a.name).join(' '))
          );
          if (!validSongs.length) return resolve(null);
          const matched = validSongs.find(song => {
            if (targetDuration && targetDuration > 0) {
              const songDur = (song.dt || song.duration || 0) / 1000;
              if (Math.abs(songDur - targetDuration) > 4) return false;
            }
            return true;
          });
          if (matched && matched.id) {
            return fetchLyric(matched.id);
          }
        } catch (_) {}
        resolve(null);
      });
    });
    sReq.on('timeout', () => { sReq.destroy(); resolve(null); });
    sReq.on('error', () => resolve(null));
  });
}

function fetchNetEaseWords(title, artist, targetDuration) {
  return new Promise((resolve) => {
    if (isInstrumentalOrBreakcore(title, artist)) return resolve(null);
    const cleanQuery = (title + ' ' + artist)
      .replace(/\s*\(feat\.[^)]*\)/gi, '')
      .replace(/\s*\[feat\.[^\]]*\]/gi, '')
      .replace(/\s*\(featuring[^)]*\)/gi, '')
      .replace(/\s*feat\.[^\s]+/gi, '')
      .replace(/\s*-\s*remaster(ed)?(\s*\d+)?/gi, '')
      .replace(/\s*\(live[^)]*\)/gi, '')
      .replace(/\s*\[live[^\]]*\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    const fetchLyric = (songId) => {
      const lyricUrl = `http://music.163.com/api/song/lyric?id=${songId}&lv=1&kv=1&tv=-1&yv=1`;
      const lReq = http.get(lyricUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
        timeout: 8000
      }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const d = decodeUtf8Chunks(chunks);
          if (res.statusCode !== 200) {
            logNetworkFailure(lyricUrl);
            return resolve(null);
          }
          try {
            const j = JSON.parse(d);
            if (j.yrc && j.yrc.lyric) {
              const lines = parseYrc(j.yrc.lyric);
              if (lines.length > 0) return resolve(lines);
            }
          } catch (_) {}
          resolve(null);
        });
      });
      lReq.on('timeout', () => {
        lReq.destroy();
        logNetworkFailure(lyricUrl);
        resolve(null);
      });
      lReq.on('error', () => {
        logNetworkFailure(lyricUrl);
        resolve(null);
      });
    };

    const trySearch = (searchUrl, isWeb) => {
      const u = new URL(searchUrl);
      const sReq = http.get({
        hostname: u.hostname,
        path: u.pathname + u.search,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
        timeout: 8000
      }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const d = decodeUtf8Chunks(chunks);
          if (res.statusCode !== 200) {
            logNetworkFailure(searchUrl);
            if (isWeb) {
              return trySearch(`http://music.163.com/api/search/get?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`, false);
            }
            return resolve(null);
          }
          try {
            const j = JSON.parse(d);
            const songs = (j.result && j.result.songs) || [];
            const validSongs = songs.filter(s =>
              s && isStrictLyricMatch(title, artist, s.name, (s.artists || s.ar || []).map(a => a.name).join(' '))
            );
            if (validSongs.length > 0) {
              const matched = validSongs.find(song => {
                if (targetDuration && targetDuration > 0) {
                  const songDur = (song.dt || song.duration || 0) / 1000;
                  if (Math.abs(songDur - targetDuration) > 3) return false;
                }
                return true;
              });
              if (matched && matched.id) {
                return fetchLyric(matched.id);
              }
            }
          } catch (_) {}
          if (isWeb) {
            trySearch(`http://music.163.com/api/search/get?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`, false);
          } else {
            resolve(null);
          }
        });
      });
      sReq.on('timeout', () => {
        sReq.destroy();
        logNetworkFailure(searchUrl);
        if (isWeb) {
          trySearch(`http://music.163.com/api/search/get?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`, false);
        } else {
          resolve(null);
        }
      });
      sReq.on('error', () => {
        logNetworkFailure(searchUrl);
        if (isWeb) {
          trySearch(`http://music.163.com/api/search/get?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`, false);
        } else {
          resolve(null);
        }
      });
    };

    trySearch(`http://music.163.com/api/search/get/web?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`, true);
  });
}

function legacyCustomLyricsPath(title, artist) {
  const safeName = `${(artist || 'unknown').replace(/[^\w\s-]/g, '_')}_${(title || 'untitled').replace(/[^\w\s-]/g, '_')}.lrc`.toLowerCase().replace(/\s+/g, '_');
  return path.join(CUSTOM_LYRICS_DIR, safeName);
}

function lyricsKey(title, artist) {
  return crypto.createHash('sha1').update(`${(artist || '').trim().toLowerCase()}\u0000${(title || '').trim().toLowerCase()}`).digest('hex').slice(0, 16);
}

function getCustomLyricsPath(title, artist) {
  return path.join(CUSTOM_LYRICS_DIR, lyricsKey(title, artist) + '.lrc');
}

function getFetchedLyricsPath(title, artist, source = 'lrclib') {
  return path.join(LYRICS_DIR, lyricsKey(title, artist) + '_strict_v2_' + (source === 'genius' ? 'genius' : 'lrc') + '.lrc');
}

function isLyricsExplicit(lyrics) {
  if (!lyrics || typeof lyrics !== 'string') return false;
  return /\b(fuck|fucking|fucked|fucker|fucks|shit|bitch|bitches|bitching|asshole|cunt|nigger|nigga|dick|pussy)\b|ху[йеяёюи]|пизд|залуп|муда[кч]|мудил|г[ао]ндон|дерьм|дроч|(?:^|[^а-яё])(?:бля[а-яё]*|сук[аиуео]|суч[екьяа][а-яё]*)|(?:^|[^а-яё])(?:[её]б[а-яё]+|[её]б\b|(?:вы|за|на|до|по|пере|про|разъ|раз|съ|въ|под|от|у)[её]б[а-яё]*)/i.test(lyrics);
}

async function handleLyrics(req, res, title, artist, allowOnline = true, source = 'auto', duration = 0) {
  const normSource = source || 'auto';
  const cacheKey = `${artist || ''}:${title || ''}:${normSource}`.toLowerCase();
  let cached = lyricsCache.get(cacheKey);
  if (cached?.promise) {
    const outcome = await cached.promise;
    if (!hasBrokenLyricText(outcome.lyrics)) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(outcome));
    }
    if (lyricsCache.get(cacheKey) === cached) lyricsCache.delete(cacheKey);
    cached = null;
  }
  if (cached) {
    if (cached.instrumental) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true, instrumental: true, syncedLyrics: '', plainLyrics: '' }));
    }
    if (!hasBrokenLyricText(cached.text)) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true, lyrics: cached.text, isCustom: cached.isCustom || false, isExplicit: isLyricsExplicit(cached.text) }));
    }
    lyricsCache.delete(cacheKey);
  }

  let resolveLyrics;
  const lyricsPromise = new Promise(resolve => { resolveLyrics = resolve; });
  const inFlightEntry = { promise: lyricsPromise };
  lyricsCache.set(cacheKey, inFlightEntry);
  let outcome = null;
  const sendLyrics = (lyrics, isCustom = false) => {
    outcome = { success: true, lyrics, isCustom, isExplicit: isLyricsExplicit(lyrics) };
    resolveLyrics(outcome);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(outcome));
  };
  const sendInstrumental = () => {
    outcome = { success: true, instrumental: true, syncedLyrics: '', plainLyrics: '' };
    if (lyricsCache.get(cacheKey) === inFlightEntry) {
      lyricsCache.set(cacheKey, { text: '', instrumental: true, isCustom: false });
    }
    resolveLyrics(outcome);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(outcome));
  };

  try {
    let customPath = getCustomLyricsPath(title, artist);
    if (!fs.existsSync(customPath) && /^[\x00-\x7F]*$/.test((title || '') + (artist || ''))) {
      const legacyPath = legacyCustomLyricsPath(title, artist);
      if (fs.existsSync(legacyPath)) {
        customPath = legacyPath;
      }
    }

    if (fs.existsSync(customPath)) {
      try {
        const customLyrics = await fs.promises.readFile(customPath, 'utf-8');
        if (lyricsCache.get(cacheKey) === inFlightEntry) {
          lyricsCache.set(cacheKey, { text: customLyrics, isCustom: true });
        }
        return sendLyrics(customLyrics, true);
      } catch (e) {}
    }

    if (isInstrumentalOrBreakcore(title, artist)) {
      return sendInstrumental();
    }

    let fetchedLyricsPath = getFetchedLyricsPath(title, artist, normSource);

    if (fs.existsSync(fetchedLyricsPath)) {
      try {
        const diskLyrics = await fs.promises.readFile(fetchedLyricsPath, 'utf-8');
        if (hasBrokenLyricText(diskLyrics)) {
          await fs.promises.unlink(fetchedLyricsPath);
        } else {
          if (lyricsCache.get(cacheKey) === inFlightEntry) {
            lyricsCache.set(cacheKey, { text: diskLyrics, isCustom: false });
          }
          return sendLyrics(diskLyrics);
        }
      } catch (e) {}
    }

    if (!allowOnline) {
      return sendLyrics('');
    }

    try {
      let rawLyrics = null;
      let successfulBackend = null;

      if (normSource === 'musixmatch') {
        const mm = await fetchMusixmatchLyrics(title, artist);
        rawLyrics = mm ? (mm.syncedLyrics || mm.plainLyrics || '') : '';
        successfulBackend = 'musixmatch';
      } else if (normSource === 'kugou') {
        const kg = await fetchKugouLyrics(title, artist, duration);
        rawLyrics = kg ? (kg.syncedLyrics || kg.plainLyrics || '') : '';
        successfulBackend = 'kugou';
      } else if (normSource === 'netease') {
        const ne = await fetchNeteaseLyrics(title, artist, duration);
        rawLyrics = ne ? (ne.syncedLyrics || ne.plainLyrics || '') : '';
        successfulBackend = 'netease';
      } else if (normSource === 'genius') {
        rawLyrics = await fetchGeniusLyrics(title, artist);
        successfulBackend = 'genius';
      } else if (normSource === 'lrclib') {
        const lrcLib = await fetchLrcLib(title, artist);
        if (lrcLib && lrcLib.instrumental) return sendInstrumental();
        rawLyrics = typeof lrcLib === 'string' ? lrcLib : (lrcLib?.syncedLyrics || lrcLib?.plainLyrics || '');
        successfulBackend = 'lrclib';
      } else {
        let plainFallback = '';

        const lrcLib = await fetchLrcLib(title, artist);
        if (lrcLib && lrcLib.instrumental) {
          return sendInstrumental();
        }
        const lrcText = typeof lrcLib === 'string' ? lrcLib : (lrcLib?.syncedLyrics || lrcLib?.plainLyrics || '');
        if (lrcText && /\[\d{2}:\d{2}/.test(lrcText)) {
          rawLyrics = lrcText;
          successfulBackend = 'lrclib';
        } else if (lrcText) {
          plainFallback = plainFallback || lrcText;
        }

        if (!rawLyrics) {
          const gn = await fetchGeniusLyrics(title, artist);
          if (gn) {
            rawLyrics = gn;
            successfulBackend = 'genius';
          }
        }

        if (!rawLyrics) {
          const mm = await fetchMusixmatchLyrics(title, artist);
          if (mm?.syncedLyrics && /\[\d{2}:\d{2}/.test(mm.syncedLyrics)) {
            rawLyrics = mm.syncedLyrics;
            successfulBackend = 'musixmatch';
          } else if (mm?.plainLyrics) {
            plainFallback = plainFallback || mm.plainLyrics;
          }
        }

        if (!rawLyrics) {
          const kg = await fetchKugouLyrics(title, artist, duration);
          if (kg?.syncedLyrics && /\[\d{2}:\d{2}/.test(kg.syncedLyrics)) {
            rawLyrics = kg.syncedLyrics;
            successfulBackend = 'kugou';
          } else if (kg?.plainLyrics) {
            plainFallback = plainFallback || kg.plainLyrics;
          }
        }

        if (!rawLyrics) {
          const ne = await fetchNeteaseLyrics(title, artist, duration);
          if (ne?.syncedLyrics && /\[\d{2}:\d{2}/.test(ne.syncedLyrics)) {
            rawLyrics = ne.syncedLyrics;
            successfulBackend = 'netease';
          } else if (ne?.plainLyrics) {
            plainFallback = plainFallback || ne.plainLyrics;
          }
        }

        if (!rawLyrics && plainFallback) {
          rawLyrics = plainFallback;
        }
      }

      if (hasBrokenLyricText(rawLyrics)) rawLyrics = '';

      if (rawLyrics && rawLyrics.trim().length > 0) {
        if (successfulBackend) {
          try {
            await fs.promises.writeFile(fetchedLyricsPath, rawLyrics, 'utf-8');
          } catch (e) {}
        }
        if (lyricsCache.get(cacheKey) === inFlightEntry) {
          lyricsCache.set(cacheKey, { text: rawLyrics, isCustom: false });
        }
        return sendLyrics(rawLyrics);
      }

      if (lyricsCache.get(cacheKey) === inFlightEntry) {
        lyricsCache.delete(cacheKey);
      }
      return sendLyrics('');
    } catch (err) {
      return sendLyrics('');
    }
  } finally {
    if (!outcome) {
      outcome = { success: true, lyrics: '', isCustom: false, isExplicit: false };
      resolveLyrics(outcome);
    }
    if (lyricsCache.get(cacheKey) === inFlightEntry) {
      lyricsCache.delete(cacheKey);
    }
  }
}

async function handleSaveCustomLyrics(req, res, title, artist) {
  let body = '';
  req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
  req.on('end', async () => {
    try {
      const { lyrics } = JSON.parse(body);
      if (typeof lyrics !== 'string') {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: 'No lyrics provided' }));
      }

      const customPath = getCustomLyricsPath(title, artist);
      await fs.promises.writeFile(customPath, lyrics, 'utf-8');

      lyricsCache.clear();

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
  });
}


module.exports = {
  initLyricsController,
  sanitizeForLyrics,
  decodeUtf8Chunks,
  hasBrokenLyricText,
  isInstrumentalOrBreakcore,
  isStrictLyricMatch,
  fetchLyricsDirect,
  fetchLrcLib,
  fetchGeniusLyrics,
  parseYrcWords,
  parseYrc,
  getMusixmatchToken,
  fetchMusixmatchLyrics,
  fetchKugouLyrics,
  fetchNeteaseLyrics,
  fetchNetEaseWords,
  legacyCustomLyricsPath,
  lyricsKey,
  getCustomLyricsPath,
  getFetchedLyricsPath,
  isLyricsExplicit,
  handleLyrics,
  handleSaveCustomLyrics,
  lyricsCache
};
