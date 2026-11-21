'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const zlib = require('zlib');
const { StringDecoder } = require('string_decoder');
const logger = require('../../shared/logger');
const { CUSTOM_LYRICS_DIR, LYRICS_DIR } = require('../../shared/platform');

let httpGetJson = null;
let fetchHtmlWithRedirects = null;
let keepAliveHttpsAgent = null;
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
  if (opts.keepAliveHttpsAgent) keepAliveHttpsAgent = opts.keepAliveHttpsAgent;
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

const PLACEHOLDER_LYRIC_LINE_RE = /^(?:纯音乐[，,\s]*请(?:您)?欣赏|此歌曲为没有填词的纯音乐.*|暂无(?:同步)?歌词|没有歌词|无歌词|该歌曲暂未收录歌词|no\s+lyrics(?:\s+available)?|lyrics\s+(?:not\s+available|unavailable)|\[?\s*instrumental\s*\]?|♪+\s*)$/i;

function isPlaceholderLyrics(text, title = '', artist = '') {
  if (!text || typeof text !== 'string') return true;
  const cleaned = stripLyricCreditLines(text, title, artist);
  if (!cleaned) return true;
  const lines = cleaned
    .split(/\r?\n/)
    .map(l => _stripLrcTimestamps(l))
    .filter(Boolean);
  if (lines.length === 0) return true;
  if (lines.length <= 3 && lines.every(l => PLACEHOLDER_LYRIC_LINE_RE.test(l))) {
    return true;
  }
  return false;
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

    const reqOpts = { headers: { 'User-Agent': 'Ailu/0.7.5' }, family: 4, timeout: 3500 };
    if (keepAliveHttpsAgent) reqOpts.agent = keepAliveHttpsAgent;
    const req1 = https.get(apiUrl, reqOpts, (res) => {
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
        const req2 = https.get(searchUrl, reqOpts, (res2) => {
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

const KRC_ENCRYPT_KEY = Buffer.from([64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105]);

function decodeKrc(krcBase64) {
  if (!krcBase64 || typeof krcBase64 !== 'string') return '';
  try {
    const rawData = Buffer.from(krcBase64, 'base64');
    if (rawData.length < 4 || rawData.slice(0, 4).toString('utf8') !== 'krc1') return '';
    const enc = rawData.slice(4);
    const dec = Buffer.alloc(enc.length);
    for (let i = 0; i < enc.length; i++) {
      dec[i] = enc[i] ^ KRC_ENCRYPT_KEY[i % KRC_ENCRYPT_KEY.length];
    }
    return zlib.inflateSync(dec, { maxOutputLength: 2 * 1024 * 1024 }).toString('utf8');
  } catch (_) {
    return '';
  }
}

function parseKrc(krcText) {
  const lines = [];
  const lineRegex = /^\[(\d+),(\d+)\](.*)$/;
  const wordRegex = /<(\d+),(\d+),\d+>([^<]*)/g;

  for (const rawLine of (krcText || '').split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const match = lineRegex.exec(trimmed);
    if (!match) continue;

    const lineStartMs = parseInt(match[1], 10);
    const lineDurMs = parseInt(match[2], 10);
    const lineStart = lineStartMs / 1000;
    const lineEnd = (lineStartMs + lineDurMs) / 1000;
    const rest = match[3];

    const words = [];
    let wMatch;
    while ((wMatch = wordRegex.exec(rest)) !== null) {
      const offsetMs = parseInt(wMatch[1], 10);
      const durMs = parseInt(wMatch[2], 10);
      const rawWord = wMatch[3];
      const wStart = (lineStartMs + offsetMs) / 1000;
      const wEnd = (lineStartMs + offsetMs + durMs) / 1000;
      const cleaned = rawWord.trim();
      if (cleaned) {
        words.push({
          text: cleaned,
          start: parseFloat(wStart.toFixed(3)),
          end: parseFloat(wEnd.toFixed(3))
        });
      }
    }

    if (words.length > 0) {
      const fullText = words.map(w => w.text).join(' ').trim();
      if (!/^(lyrics|composed|produced|written|arranger|vocals|mixed|mastered) by[:：]/i.test(fullText) &&
          !/^(作[词曲]|编曲|制作人|录音|混音|统筹|监制)[:：]/i.test(fullText)) {
        lines.push({
          start: parseFloat(lineStart.toFixed(3)),
          end: parseFloat(lineEnd.toFixed(3)),
          text: fullText,
          words
        });
      }
    }
  }
  return lines;
}

async function fetchKugouKrc(title, artist, targetDuration = 0) {
  if (isInstrumentalOrBreakcore(title, artist)) return null;
  const { cleanTitle, cleanArtist } = sanitizeForLyrics(title, artist);
  const durMs = Math.round((targetDuration || 0) * 1000);

  let cand = null;
  try {
    const mobileSearchUrl = `http://mobilecdn.kugou.com/api/v3/search/song?keyword=${encodeURIComponent((cleanArtist + ' ' + cleanTitle).trim())}&page=1&pagesize=5`;
    const res = await fetch(mobileSearchUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const json = await res.json();
      const infoList = json?.data?.info || [];
      const valid = infoList.filter(item =>
        item?.hash && isStrictLyricMatch(title, artist, item.songname, item.singername)
      );
      if (valid.length > 0) {
        const matched = valid.find(item => {
          if (targetDuration && targetDuration > 0 && item.duration) {
            return Math.abs(item.duration - targetDuration) <= 4;
          }
          return true;
        }) || valid[0];

        const lyrSearchUrl = `http://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=&duration=${(matched.duration || 0) * 1000}&hash=${matched.hash}`;
        const lRes = await fetch(lyrSearchUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(3000) });
        if (lRes.ok) {
          const lJson = await lRes.json();
          cand = lJson?.candidates?.[0] || null;
        }
      }
    }
  } catch (_) {}

  if (!cand || !cand.id || !cand.accesskey) {
    try {
      const directSearchUrl = `http://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(cleanArtist + ' - ' + cleanTitle)}&duration=${durMs}&hash=`;
      const res2 = await fetch(directSearchUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(3000) });
      if (res2.ok) {
        const json2 = await res2.json();
        const candidates = json2?.candidates || [];
        const validCand = candidates.filter(c =>
          c && isStrictLyricMatch(title, artist, c.songname || c.filename?.split('-')[1], c.singername || c.filename?.split('-')[0])
        );
        cand = validCand[0] || null;
      }
    } catch (_) {}
  }

  if (!cand || !cand.id || !cand.accesskey) return null;

  try {
    const dlUrl = `http://lyrics.kugou.com/download?ver=1&client=pc&id=${cand.id}&accesskey=${cand.accesskey}&fmt=krc&charset=utf8`;
    const dlRes = await fetch(dlUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(3000) });
    if (!dlRes.ok) return null;
    const dlJson = await dlRes.json();
    if (!dlJson?.content) return null;

    const krcText = decodeKrc(dlJson.content);
    if (!krcText) return null;
    const lines = parseKrc(krcText);
    if (lines.length > 0) return lines;
  } catch (_) {}

  return null;
}

function parseTtml(ttmlText) {
  const lines = [];
  const pRegex = /<p\s+begin=\"([^\"]+)\"\s+end=\"([^\"]+)\"[^>]*>([\s\S]*?)<\/p>/gi;
  const spanRegex = /<span\s+begin=\"([^\"]+)\"\s+end=\"([^\"]+)\"[^>]*>([^<]*)<\/span>/gi;

  function parseTime(t) {
    if (!t) return 0;
    if (typeof t === 'number') return t;
    const str = String(t).trim();
    if (str.includes(':')) {
      const parts = str.split(':');
      if (parts.length === 3) return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
      if (parts.length === 2) return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    }
    return parseFloat(str) || 0;
  }

  let pMatch;
  while ((pMatch = pRegex.exec(ttmlText)) !== null) {
    const lineStart = parseTime(pMatch[1]);
    const lineEnd = parseTime(pMatch[2]);
    const inner = pMatch[3];

    const words = [];
    let sMatch;
    while ((sMatch = spanRegex.exec(inner)) !== null) {
      const wStart = parseTime(sMatch[1]);
      const wEnd = parseTime(sMatch[2]);
      const wText = sMatch[3].trim();
      if (wText) {
        words.push({
          text: wText,
          start: parseFloat(wStart.toFixed(3)),
          end: parseFloat(wEnd.toFixed(3))
        });
      }
    }

    if (words.length > 0) {
      const fullText = words.map(w => w.text).join(' ').trim();
      lines.push({
        start: parseFloat(lineStart.toFixed(3)),
        end: parseFloat(lineEnd.toFixed(3)),
        text: fullText,
        words
      });
    }
  }
  return lines;
}

async function fetchTtmlWords(isrc) {
  if (!isrc || typeof isrc !== 'string' || isrc.trim().length < 5) return null;
  const cleanIsrc = isrc.trim().toUpperCase();
  try {
    const url = `https://lrc.red/s/${encodeURIComponent(cleanIsrc)}.ttml`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Ailu/0.7.5 (https://github.com/broganzf/ailu)' },
      signal: AbortSignal.timeout(3000)
    });
    if (res.ok) {
      const text = await res.text();
      const lines = parseTtml(text);
      if (lines.length > 0) return lines;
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
      const lyricUrl = `https://music.163.com/api/song/lyric?id=${songId}&lv=1&kv=1&tv=-1`;
      const lReq = https.get(lyricUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
        timeout: 3500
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

    const searchUrl = `https://music.163.com/api/search/get?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`;
    const u = new URL(searchUrl);
    const sReq = https.get({
      hostname: u.hostname,
      path: u.pathname + u.search,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
      timeout: 3500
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
      const lyricUrl = `https://music.163.com/api/song/lyric?id=${songId}&lv=1&kv=1&tv=-1&yv=1`;
      const lReq = https.get(lyricUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
        timeout: 3500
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

    const searchUrl = `https://music.163.com/api/search/get?s=${encodeURIComponent(cleanQuery)}&type=1&limit=5`;
    const u = new URL(searchUrl);
    const sReq = https.get({
      hostname: u.hostname,
      path: u.pathname + u.search,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://music.163.com' },
      timeout: 3500
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const d = decodeUtf8Chunks(chunks);
        if (res.statusCode !== 200) {
          logNetworkFailure(searchUrl);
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
        resolve(null);
      });
    });
    sReq.on('timeout', () => {
      sReq.destroy();
      logNetworkFailure(searchUrl);
      resolve(null);
    });
    sReq.on('error', () => {
      logNetworkFailure(searchUrl);
      resolve(null);
    });
  });
}

const wordsCache = new Map();

function boundWordsCache(maxSize = 100) {
  while (wordsCache.size > maxSize) {
    const firstKey = wordsCache.keys().next().value;
    wordsCache.delete(firstKey);
  }
}

async function fetchAggregatedLyricWords(title, artist, duration = 0, isrc = '', providersParam = '') {
  const normTitle = (title || '').trim();
  const normArtist = (artist || '').trim();
  if (!normTitle) return [];

  const normProviders = (typeof providersParam === 'string' ? providersParam : '').trim();
  const cacheKey = `${normArtist}:${normTitle}:${isrc || ''}:${normProviders}`.toLowerCase();
  const cached = wordsCache.get(cacheKey);
  if (cached && Date.now() - cached.time < 3600 * 1000) {
    return filterWordCreditLines(cached.lines || [], title, artist);
  }

  const requested = normProviders
    ? normProviders.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    : ['ttml', 'kugou', 'netease'];

  for (const prov of requested) {
    if ((prov === 'ttml' || prov === 'lrc.red') && isrc) {
      try {
        const ttmlLines = await fetchTtmlWords(isrc);
        if (ttmlLines && ttmlLines.length > 0) {
          const cleanTtml = filterWordCreditLines(ttmlLines, title, artist);
          cleanTtml.provider = 'ttml';
          wordsCache.set(cacheKey, { lines: cleanTtml, time: Date.now() });
          boundWordsCache(100);
          return cleanTtml;
        }
      } catch (_) {}
    } else if (prov === 'kugou') {
      try {
        const krcLines = await fetchKugouKrc(normTitle, normArtist, duration);
        if (krcLines && krcLines.length > 0) {
          const cleanKrc = filterWordCreditLines(krcLines, title, artist);
          cleanKrc.provider = 'kugou';
          wordsCache.set(cacheKey, { lines: cleanKrc, time: Date.now() });
          boundWordsCache(100);
          return cleanKrc;
        }
      } catch (_) {}
    } else if (prov === 'netease') {
      try {
        const yrcLines = await fetchNetEaseWords(normTitle, normArtist, duration);
        if (yrcLines && yrcLines.length > 0) {
          const cleanYrc = filterWordCreditLines(yrcLines, title, artist);
          cleanYrc.provider = 'netease';
          wordsCache.set(cacheKey, { lines: cleanYrc, time: Date.now() });
          boundWordsCache(100);
          return cleanYrc;
        }
      } catch (_) {}
    }
  }

  const empty = [];
  empty.provider = 'none';
  wordsCache.set(cacheKey, { lines: empty, time: Date.now() });
  boundWordsCache(100);
  return empty;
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
  const s = String(source || 'lrclib').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return path.join(LYRICS_DIR, `${lyricsKey(title, artist)}_v3_${s}.lrc`);
}

function krcLinesToLrc(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return '';
  return lines.map(line => {
    const startSec = Math.max(0, line.start || 0);
    const m = Math.floor(startSec / 60);
    const s = Math.floor(startSec % 60);
    const ms = Math.floor((startSec % 1) * 100);
    const timeStr = `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}]`;
    return `${timeStr} ${line.text || ''}`;
  }).join('\n');
}

function isLyricsExplicit(lyrics) {
  if (!lyrics || typeof lyrics !== 'string') return false;
  return /\b(fuck|fucking|fucked|fucker|fucks|shit|bitch|bitches|bitching|asshole|cunt|nigger|nigga|dick|pussy)\b|ху[йеяёюи]|пизд|залуп|муда[кч]|мудил|г[ао]ндон|дерьм|дроч|(?:^|[^а-яё])(?:бля[а-яё]*|сук[аиуео]|суч[екьяа][а-яё]*)|(?:^|[^а-яё])(?:[её]б[а-яё]+|[её]б\b|(?:вы|за|на|до|по|пере|про|разъ|раз|съ|въ|под|от|у)[её]б[а-яё]*)/i.test(lyrics);
}

const LYRIC_CREDIT_LINE_RE = /^(?:(?:作词|作曲|编曲|制作人|混音|母带|录音|监制|出品|发行|和声|吉他|贝斯|鼓|统筹|企划|词|曲|演唱|歌手|翻唱|原唱|文案|策划|采样|鸣谢|OP|SP)\s*[:：]|(?:(?:executive|co-?|assistant|associate|vocal|recording|mixing|mastering|sound|audio|background|additional)\s+)*(?:lyrics?|lyricists?|songwriters?|writers?|written|composers?|composed|producers?|produced|arrangers?|arranged|mixers?|mixed|mixing|mastered|mastering|engineers?|engineered|music|synced|vocals?|vocalists?|performers?|performed|featured|samples?|interpolates?|recording|recorded|published|publisher|copyright|label|credits?|studio|guitar|bass|drums?|piano|keyboards?|synth(?:esizer)?|strings?|horns?|programming|lrc)\s*(?:by|at)?\s*[:：]|[A-Za-z][A-Za-z0-9\s&/\-]{1,36}\s*：|provided\s+to\s+youtube|未经著作权人许可|腾讯音乐|网易云音乐)/i;
const LYRIC_SAMPLE_CITATION_RE = /^.{1,80}[—–]\s*.{1,80}\b(?:19\d{2}|20\d{2})\b[\s)\]]*$/;

function _stripLrcTimestamps(rawLine) {
  return String(rawLine || '')
    .replace(/^\s*(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)+/g, '')
    .replace(/<\d+,\d+(?:,\d+)?>/g, '')
    .replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '')
    .trim();
}

function _normMetaToken(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\bexplicit\b/gi, '')
    .replace(/[(\[{](?:explicit|clean|official|audio|video|lyric|feat\.?[^)\]}]*|ft\.?[^)\]}]*)[)\]}]/gi, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function isLyricHeaderTag(rawLine, title = '', artist = '') {
  const cleaned = _stripLrcTimestamps(rawLine);
  if (!cleaned) return false;
  if (/\s+[-–—]\s+.+\bexplicit\b\s*$/i.test(cleaned)) return true;
  if (/^\s*[\[(]?\s*explicit\s*[\])]?\s*$/i.test(cleaned)) return true;
  const parts = cleaned.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    const nTitle = _normMetaToken(title);
    const nArtist = _normMetaToken(artist);
    const nLine = _normMetaToken(cleaned);
    if (nTitle && nArtist && nLine) {
      if (nLine === `${nTitle} ${nArtist}` || nLine === `${nArtist} ${nTitle}`) return true;
      const p0 = _normMetaToken(parts[0]);
      const p1 = _normMetaToken(parts.slice(1).join(' '));
      if ((p0 === nTitle && p1.includes(nArtist)) || (p0 === nArtist && p1.includes(nTitle)) || (p1 === nTitle && p0.includes(nArtist))) {
        return true;
      }
    }
  }
  return false;
}

function isLyricCreditLine(rawLine) {
  if (!rawLine || typeof rawLine !== 'string') return false;
  const cleaned = _stripLrcTimestamps(rawLine);
  if (!cleaned) return false;
  return LYRIC_CREDIT_LINE_RE.test(cleaned) || LYRIC_SAMPLE_CITATION_RE.test(cleaned);
}

const LYRIC_INLINE_INTRO_PREFIX_RE = /^.{1,80}?\s+by\s+.{1,80}?\s+from\s+the\s+album\s+.{1,80}?[.。!?:]\s*/i;

function _stripInlineIntroPrefix(rawLine) {
  if (!rawLine || typeof rawLine !== 'string') return rawLine;
  const tsMatch = rawLine.match(/^(\s*(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)+)/);
  const tsPrefix = tsMatch ? tsMatch[1] : '';
  const body = tsPrefix ? rawLine.slice(tsPrefix.length) : rawLine;
  if (!LYRIC_INLINE_INTRO_PREFIX_RE.test(body)) return rawLine;
  const stripped = body.replace(LYRIC_INLINE_INTRO_PREFIX_RE, '').trim();
  return stripped ? `${tsPrefix}${stripped}` : '';
}

function stripLyricCreditLines(rawLyrics, title = '', artist = '') {
  if (!rawLyrics || typeof rawLyrics !== 'string') return rawLyrics || '';
  const lines = rawLyrics.split(/\r?\n/);
  let realLinesSeen = 0;
  const filtered = [];
  for (const origLine of lines) {
    const line = realLinesSeen < 3 ? _stripInlineIntroPrefix(origLine) : origLine;
    const cleaned = _stripLrcTimestamps(line);
    if (!cleaned) {
      if (!origLine.trim()) filtered.push(origLine);
      continue;
    }
    if (isLyricCreditLine(line)) continue;
    if (realLinesSeen < 3 && isLyricHeaderTag(line, title, artist)) continue;
    realLinesSeen++;
    filtered.push(line);
  }
  return filtered.join('\n').trim();
}

function filterWordCreditLines(lines, title = '', artist = '') {
  if (!Array.isArray(lines)) return lines;
  let realLinesSeen = 0;
  const filtered = lines.filter((line) => {
    const txt = line && (line.text || (Array.isArray(line.words) ? line.words.map(w => w.text || '').join('') : ''));
    if (!txt || !txt.trim()) return true;
    if (isLyricCreditLine(txt)) return false;
    if (realLinesSeen < 3 && isLyricHeaderTag(txt, title, artist)) return false;
    realLinesSeen++;
    return true;
  });
  if (lines.provider) filtered.provider = lines.provider;
  return filtered;
}

async function readCachedLyricsFile(filePath, title, artist) {
  try {
    const disk = await fs.promises.readFile(filePath, 'utf-8');
    if (!hasBrokenLyricText(disk) && !isPlaceholderLyrics(disk, title, artist)) {
      return disk;
    }
    await fs.promises.unlink(filePath).catch(() => {});
  } catch (_) {}
  return null;
}

async function fetchSingleProviderLyrics(prov, title, artist, duration, isrc) {
  let provLyrics = '';
  let instrumental = false;
  if (prov === 'musixmatch') {
    const mm = await fetchMusixmatchLyrics(title, artist);
    provLyrics = mm ? (mm.syncedLyrics || mm.plainLyrics || '') : '';
  } else if (prov === 'kugou') {
    const kg = await fetchKugouLyrics(title, artist, duration);
    if (kg?.syncedLyrics && /\[\d{2}:\d{2}/.test(kg.syncedLyrics)) {
      provLyrics = kg.syncedLyrics;
    } else {
      const krcLines = await fetchKugouKrc(title, artist, duration);
      if (krcLines && krcLines.length > 0) {
        provLyrics = krcLinesToLrc(krcLines);
      } else if (kg?.plainLyrics) {
        provLyrics = kg.plainLyrics;
      }
    }
  } else if (prov === 'netease') {
    const ne = await fetchNeteaseLyrics(title, artist, duration);
    if (ne?.syncedLyrics && /\[\d{2}:\d{2}/.test(ne.syncedLyrics)) {
      provLyrics = ne.syncedLyrics;
    } else {
      const yrcLines = await fetchNetEaseWords(title, artist, duration);
      if (yrcLines && yrcLines.length > 0) {
        provLyrics = krcLinesToLrc(yrcLines);
      } else if (ne?.plainLyrics) {
        provLyrics = ne.plainLyrics;
      }
    }
  } else if (prov === 'ttml') {
    if (isrc) {
      const ttmlLines = await fetchTtmlWords(isrc);
      if (ttmlLines && ttmlLines.length > 0) {
        provLyrics = krcLinesToLrc(ttmlLines);
      }
    }
  } else if (prov === 'lrclib') {
    const lrcLib = await fetchLrcLib(title, artist);
    if (lrcLib && lrcLib.instrumental) {
      instrumental = true;
    } else {
      provLyrics = typeof lrcLib === 'string' ? lrcLib : (lrcLib?.syncedLyrics || lrcLib?.plainLyrics || '');
    }
  } else if (prov === 'genius') {
    provLyrics = await fetchGeniusLyrics(title, artist);
  }

  if (provLyrics && (hasBrokenLyricText(provLyrics) || isPlaceholderLyrics(provLyrics, title, artist))) {
    provLyrics = '';
  }

  if (provLyrics && provLyrics.trim().length > 0) {
    const provDiskPath = getFetchedLyricsPath(title, artist, prov);
    fs.promises.writeFile(provDiskPath, provLyrics, 'utf-8').catch(() => {});
  }

  return { prov, lyrics: provLyrics || '', instrumental };
}

async function raceSyncedProviders(providers, title, artist, duration, isrc) {
  if (!providers.length) return { synced: null, plain: null, instrumentalProvider: null };
  return new Promise((resolve) => {
    const results = new Array(providers.length);
    const settled = new Array(providers.length).fill(false);
    let remaining = providers.length;
    let done = false;
    let graceTimer = null;

    const pickBest = () => {
      let bestSynced = null;
      let bestPlain = null;
      let instrumentalProvider = null;
      for (let i = 0; i < providers.length; i++) {
        const r = results[i];
        if (!r) continue;
        if (r.instrumental && !instrumentalProvider) instrumentalProvider = r.prov;
        if (r.lyrics && /\[\d{2}:\d{2}/.test(r.lyrics)) {
          if (!bestSynced) bestSynced = r;
        } else if (r.lyrics && !bestPlain) {
          bestPlain = r;
        }
      }
      return { synced: bestSynced, plain: bestPlain, instrumentalProvider };
    };

    const finish = () => {
      if (done) return;
      done = true;
      if (graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }
      resolve(pickBest());
    };

    const maybeFinishEarly = () => {
      if (done) return;
      for (let i = 0; i < providers.length; i++) {
        if (!settled[i]) {
          // A higher-priority provider is still in flight; if we already have a lower-priority synced hit,
          // start a short grace timer so we don't stall on slow/timed-out upstreams.
          if (pickBest().synced && !graceTimer) {
            graceTimer = setTimeout(finish, 350);
            if (typeof graceTimer.unref === 'function') graceTimer.unref();
          }
          return;
        }
        if (results[i] && results[i].lyrics && /\[\d{2}:\d{2}/.test(results[i].lyrics)) {
          finish();
          return;
        }
      }
      if (remaining === 0) finish();
    };

    providers.forEach((prov, idx) => {
      fetchSingleProviderLyrics(prov, title, artist, duration, isrc)
        .then((res) => { results[idx] = res; })
        .catch(() => { results[idx] = { prov, lyrics: '', instrumental: false }; })
        .finally(() => {
          settled[idx] = true;
          remaining--;
          if (remaining === 0) finish();
          else maybeFinishEarly();
        });
    });
  });
}

async function handleLyrics(req, res, title, artist, allowOnline = true, source = 'auto', duration = 0, providersParam = '', isrc = '') {
  const normSource = source || 'auto';
  const normProviders = (typeof providersParam === 'string' ? providersParam : '').trim();
  const cacheKey = `${artist || ''}:${title || ''}:${normSource}:${normProviders}`.toLowerCase();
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
      return res.end(JSON.stringify({ success: true, instrumental: true, syncedLyrics: '', plainLyrics: '', provider: cached.provider || 'instrumental' }));
    }
    if (!hasBrokenLyricText(cached.text) && (cached.isCustom || !isPlaceholderLyrics(cached.text, title, artist))) {
      const cleanedCached = cached.isCustom ? cached.text : stripLyricCreditLines(cached.text, title, artist);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        success: true,
        lyrics: cleanedCached,
        isCustom: cached.isCustom || false,
        isExplicit: isLyricsExplicit(cleanedCached),
        provider: cached.provider || (cached.isCustom ? 'custom' : (normProviders ? normProviders.split(',')[0] : (normSource || 'unknown'))),
        syncType: cached.syncType || (/\[\d{2}:\d{2}/.test(cleanedCached) ? 'line' : 'text'),
        hasWordTiming: Boolean(cached.hasWordTiming)
      }));
    }
    lyricsCache.delete(cacheKey);
  }

  let resolveLyrics;
  const lyricsPromise = new Promise(resolve => { resolveLyrics = resolve; });
  const inFlightEntry = { promise: lyricsPromise };
  lyricsCache.set(cacheKey, inFlightEntry);
  boundLyricsCache();
  let outcome = null;
  let successfulBackend = null;

  const sendLyrics = (rawLyrics, isCustom = false, provider = null) => {
    const lyrics = isCustom ? (rawLyrics || '') : stripLyricCreditLines(rawLyrics || '', title, artist);
    const resolvedProvider = provider || successfulBackend || (isCustom ? 'custom' : (lyrics ? 'unknown' : 'none'));
    const isWordSync = /<[\d:,]+>/.test(lyrics) || ((resolvedProvider === 'kugou' || resolvedProvider === 'netease' || resolvedProvider === 'ttml') && /\[\d{2}:\d{2}\.\d{2,3}\]/.test(lyrics));
    const isLineSync = /\[\d{2}:\d{2}/.test(lyrics);
    const syncType = isWordSync ? 'word' : (isLineSync ? 'line' : (lyrics ? 'text' : 'none'));
    outcome = {
      success: true,
      lyrics,
      isCustom,
      isExplicit: isLyricsExplicit(lyrics),
      provider: resolvedProvider,
      syncType,
      hasWordTiming: syncType === 'word'
    };
    if (lyricsCache.get(cacheKey) === inFlightEntry) {
      lyricsCache.set(cacheKey, {
        text: lyrics,
        isCustom,
        provider: resolvedProvider,
        syncType,
        hasWordTiming: outcome.hasWordTiming
      });
      boundLyricsCache();
    }
    resolveLyrics(outcome);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(outcome));
  };
  const sendInstrumental = (provider = 'instrumental') => {
    outcome = { success: true, instrumental: true, syncedLyrics: '', plainLyrics: '', provider };
    if (lyricsCache.get(cacheKey) === inFlightEntry) {
      lyricsCache.set(cacheKey, { text: '', instrumental: true, isCustom: false, provider });
    }
    resolveLyrics(outcome);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(outcome));
  };

  try {
    let customLyrics = null;
    try {
      customLyrics = await fs.promises.readFile(getCustomLyricsPath(title, artist), 'utf-8');
    } catch (e) {
      if (e && e.code === 'ENOENT' && /^[\x00-\x7F]*$/.test((title || '') + (artist || ''))) {
        try {
          customLyrics = await fs.promises.readFile(legacyCustomLyricsPath(title, artist), 'utf-8');
        } catch (_) {}
      }
    }

    if (customLyrics !== null) {
      if (lyricsCache.get(cacheKey) === inFlightEntry) {
        lyricsCache.set(cacheKey, { text: customLyrics, isCustom: true });
      }
      return sendLyrics(customLyrics, true, 'custom');
    }

    if (isInstrumentalOrBreakcore(title, artist)) {
      return sendInstrumental();
    }

    if (!allowOnline) {
      return sendLyrics('', false, 'none');
    }

    try {
      let rawLyrics = null;

      const providerList = normProviders
        ? normProviders.split(',').map(p => p.trim().toLowerCase()).filter(Boolean)
        : (normSource !== 'auto' ? [normSource] : ['ttml', 'kugou', 'netease', 'lrclib', 'musixmatch', 'genius']);

      let plainFallback = '';
      let plainFallbackBackend = '';

      // 1. Check disk cache for all providers in parallel (zero sync fs.existsSync)
      const diskHits = await Promise.all(
        providerList.map(async (prov) => ({
          prov,
          lyrics: await readCachedLyricsFile(getFetchedLyricsPath(title, artist, prov), title, artist)
        }))
      );
      for (const hit of diskHits) {
        if (hit.lyrics && /\[\d{2}:\d{2}/.test(hit.lyrics)) {
          rawLyrics = hit.lyrics;
          successfulBackend = hit.prov;
          break;
        } else if (hit.lyrics && (!plainFallback || providerList.length === 1)) {
          plainFallback = hit.lyrics;
          plainFallbackBackend = hit.prov;
        }
      }

      // 2. Parallel/hedged online lookup for providers without disk hits
      if (!rawLyrics) {
        const missingProviders = providerList.filter((prov, i) => !diskHits[i].lyrics);
        const primaryProviders = missingProviders.filter((p) => p !== 'genius');
        const hasGenius = missingProviders.includes('genius');

        if (primaryProviders.length > 0) {
          const raced = await raceSyncedProviders(primaryProviders, title, artist, duration, isrc);
          if (raced.synced) {
            rawLyrics = raced.synced.lyrics;
            successfulBackend = raced.synced.prov;
          } else if (raced.instrumentalProvider && !raced.plain && !plainFallback) {
            return sendInstrumental(raced.instrumentalProvider);
          } else if (raced.plain && (!plainFallback || providerList.length === 1)) {
            plainFallback = raced.plain.lyrics;
            plainFallbackBackend = raced.plain.prov;
          }
        }

        if (!rawLyrics && !plainFallback && hasGenius) {
          const geniusRes = await fetchSingleProviderLyrics('genius', title, artist, duration, isrc);
          if (geniusRes.lyrics) {
            if (/\[\d{2}:\d{2}/.test(geniusRes.lyrics)) {
              rawLyrics = geniusRes.lyrics;
              successfulBackend = 'genius';
            } else {
              plainFallback = geniusRes.lyrics;
              plainFallbackBackend = 'genius';
            }
          }
        }
      }

      if (!rawLyrics && plainFallback) {
        rawLyrics = plainFallback;
        successfulBackend = plainFallbackBackend;
      }

      if (hasBrokenLyricText(rawLyrics)) rawLyrics = '';

      if (rawLyrics && rawLyrics.trim().length > 0) {
        return sendLyrics(rawLyrics, false, successfulBackend);
      }

      return sendLyrics('', false, 'none');
    } catch (err) {
      return sendLyrics('', false, 'none');
    }
  } finally {
    if (!outcome) {
      outcome = { success: true, lyrics: '', isCustom: false, isExplicit: false, provider: 'none', syncType: 'none', hasWordTiming: false };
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
  decodeKrc,
  parseKrc,
  fetchKugouKrc,
  parseTtml,
  fetchTtmlWords,
  fetchAggregatedLyricWords,
  legacyCustomLyricsPath,
  lyricsKey,
  getCustomLyricsPath,
  getFetchedLyricsPath,
  isLyricsExplicit,
  isLyricCreditLine,
  isPlaceholderLyrics,
  stripLyricCreditLines,
  handleLyrics,
  handleSaveCustomLyrics,
  lyricsCache
};
