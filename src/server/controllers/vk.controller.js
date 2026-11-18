'use strict';

const { parseRequestUrl } = require('../utils/network');
const logger = require('../../shared/logger');

let ytmusicSearch = null;
let fetchHtmlWithRedirects = null;
let executeYtDlp = null;
let parseSmartArtistAndTitle = null;
let parseDurationSeconds = null;

function initVkController(opts = {}) {
  if (opts.ytmusicSearch) ytmusicSearch = opts.ytmusicSearch;
  if (opts.fetchHtmlWithRedirects) fetchHtmlWithRedirects = opts.fetchHtmlWithRedirects;
  if (opts.executeYtDlp) executeYtDlp = opts.executeYtDlp;
  if (opts.parseSmartArtistAndTitle) parseSmartArtistAndTitle = opts.parseSmartArtistAndTitle;
  if (opts.parseDurationSeconds) parseDurationSeconds = opts.parseDurationSeconds;
}

function decodeHtmlEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function parseVkImportText(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => {
      if (!l) return false;
      if (/^(?:мне нравится|слушать всё|слушать все|перемешать|плейлист)$/i.test(l)) return false;
      if (/^[eе]$/i.test(l)) return false;
      if (/^\d+$/.test(l)) return false;
      return true;
    });

  if (!lines.length) return [];

                                                                            
  const singleLineTracks = [];
  for (const line of lines) {
    if (/^\d{1,2}:\d{2}$/.test(line)) continue;
    const match = line.match(/^(\d+[\.\)]\s*)?([^-–—\t]+?)\s*(?:[-–—]|\t)\s*(.+?)(?:\s*[\(\[]?(\d{1,2}:\d{2})[\)\]]?)?$/);
    if (match) {
      const artist = match[2].trim();
      const title = match[3].trim();
      const duration = match[4] ? parseDurationSeconds(match[4]) : 0;
      if (artist && title && artist.length < 100 && title.length < 150) {
        singleLineTracks.push({ title, artist, duration });
      }
    }
  }

                                                                                                                    
  const multiLineTracks = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^\d{1,2}:\d{2}$/.test(lines[i])) {
      if (i >= 2) {
        const title = lines[i - 2];
        const artist = lines[i - 1];
        const duration = parseDurationSeconds(lines[i]);
        if (title && artist && !/^\d{1,2}:\d{2}$/.test(title) && !/^\d{1,2}:\d{2}$/.test(artist)) {
          multiLineTracks.push({ title, artist, duration });
        }
      }
    }
  }

  if (multiLineTracks.length > singleLineTracks.length) {
    return multiLineTracks;
  }
  if (singleLineTracks.length > 0) {
    return singleLineTracks;
  }
  return multiLineTracks;
}

async function enrichVkTracks(rawItems) {
  const tracksToResolve = rawItems.slice(0, 100);
  const enriched = [];
  const BATCH_SIZE = 6;

  for (let i = 0; i < tracksToResolve.length; i += BATCH_SIZE) {
    const batch = tracksToResolve.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(batch.map(async (item, batchIdx) => {
      const idx = i + batchIdx;
      const query = `${item.artist} - ${item.title}`.trim();
      try {
        const ytHits = await ytmusicSearch(query, 1).catch(() => []);
        if (ytHits && ytHits[0]) {
          const hit = ytHits[0];
          let thumb = hit.thumbnail || hit.cover || '';
          if (thumb.includes('=w')) thumb = thumb.replace(/=w\d+-h\d+[^"]*/, '=w600-h600-l90-rj');
          return {
            id: hit.id,
            title: hit.title || item.title,
            artist: hit.artist || item.artist,
            album: hit.album || '',
            duration: hit.duration || item.duration || 180,
            thumbnail: thumb,
            cover: thumb,
            url: hit.url || `https://www.youtube.com/watch?v=${hit.id}`,
            platform: 'ytmusic'
          };
        }
      } catch (_) {}

      return {
        id: 'vk_' + idx,
        title: item.title,
        artist: item.artist,
        duration: item.duration || 180,
        thumbnail: item.thumbnail || '',
        cover: item.thumbnail || '',
        searchQuery: `${item.artist} ${item.title}`.trim(),
        platform: 'ytmusic'
      };
    }));
    enriched.push(...batchResults);
  }
  return enriched;
}

async function handleVkImport(req, res, payload = {}) {
  const send = (status, body) => {
    if (res.writableEnded) return true;
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
    return true;
  };
  const fail = (status, msg) => {
    return send(status || 500, { success: false, error: msg || 'VK import failed' });
  };

  const parsedQuery = parseRequestUrl(req && req.url).query;
  const text = String(payload?.text || parsedQuery?.text || '').trim();
  const targetUrl = String(payload?.url || parsedQuery?.url || '').trim();
  let name = payload?.name || parsedQuery?.name || 'VK Music';
  let cover = '';

  if (text) {
    const rawTracks = parseVkImportText(text);
    if (!rawTracks.length) {
      return fail(400, 'Could not parse any tracks from pasted text');
    }
    const enriched = await enrichVkTracks(rawTracks);
    return send(200, {
      success: true,
      name,
      cover: cover || enriched[0]?.cover || enriched[0]?.thumbnail || '',
      tracks: enriched
    });
  }

  if (targetUrl) {
    if (targetUrl.startsWith('-') || !/^https?:\/\//i.test(targetUrl)) {
      return fail(400, 'Invalid VK URL');
    }
    try {
      const tracks = [];
      const seen = new Set();
      const stripTags = (s) => decodeHtmlEntities(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

      try {
        const fetched = await fetchHtmlWithRedirects(targetUrl, 5, 10000);
        const html = fetched && fetched.body ? fetched.body : '';

        const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
        if (titleMatch) {
          name = titleMatch[1].replace(/\s*\|\s*(?:VK|ВКонтакте).*$/i, '').trim() || name;
        }

        const coverMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i) || html.match(/class="[^"]*audio_pl_snippet__cover[^"]*"[^>]*style="[^"]*background-image:\s*url\('?([^'\)]+)'?\)/i);
        if (coverMatch) cover = coverMatch[1];

                                                                                        
        const dataAudioRegex = /data-audio\s*=\s*(["'])([\s\S]*?)\1/gi;
        let daMatch;
        while ((daMatch = dataAudioRegex.exec(html)) !== null) {
          try {
            const jsonStr = decodeHtmlEntities(daMatch[2]);
            const arr = JSON.parse(jsonStr);
            if (Array.isArray(arr) && arr.length >= 5) {
              const rawTitle = arr[3];
              const rawArtist = arr[4];
              if (rawTitle && rawArtist) {
                const title = stripTags(rawTitle);
                const artist = stripTags(rawArtist);
                const duration = Number(arr[5]) || 0;
                if (title && artist) {
                  const key = `${artist.toLowerCase()} - ${title.toLowerCase()}`;
                  if (!seen.has(key)) {
                    seen.add(key);
                    tracks.push({ title, artist, duration });
                  }
                }
              }
            }
          } catch (_) {}
        }

                                                                                                       
        const rowRegex = /class="[^"]*(?:audio_row__performer_title|audio_row)[^"]*"[\s\S]*?(?=class="[^"]*(?:audio_row__performer_title|audio_row)[^"]*"|$)/gi;
        let rMatch;
        while ((rMatch = rowRegex.exec(html)) !== null) {
          const rowHtml = rMatch[0];
          const perfMatch = rowHtml.match(/class="[^"]*audio_row__performers?[^"]*"[^>]*>([\s\S]*?)<\/(?:div|span|a)>/i);
          const titleMatch2 = rowHtml.match(/class="[^"]*(?:audio_row__title_inner|audio_row__title|ai_title)[^"]*"[^>]*>([\s\S]*?)<\/(?:div|span|a)>/i);
          const durMatch = rowHtml.match(/class="[^"]*(?:audio_row__duration|ai_dur)[^"]*"[^>]*>([^<]+)<\/(?:div|span|a)>/i);

          if (perfMatch && titleMatch2) {
            const artist = stripTags(perfMatch[1]);
            const title = stripTags(titleMatch2[1]);
            let duration = 0;
            if (durMatch) {
              duration = parseDurationSeconds(durMatch[1].trim());
            }
            if (title && artist) {
              const key = `${artist.toLowerCase()} - ${title.toLowerCase()}`;
              if (!seen.has(key)) {
                seen.add(key);
                tracks.push({ title, artist, duration });
              }
            }
          }
        }
      } catch (_) {}

                                                             
      if (tracks.length === 0) {
        try {
          const raw = await executeYtDlp(['--flat-playlist', '--dump-single-json', '--', targetUrl], 30000);
          const data = JSON.parse(raw);
          if (data.title && name === 'VK Music') name = data.title;
          if (data.thumbnail && !cover) cover = data.thumbnail;
          const entries = Array.isArray(data.entries) ? data.entries : [data];
          for (const item of entries) {
            if (!item) continue;
            const rawTitle = (item.title || item.track || '').trim();
            const rawArtist = (item.artist || item.uploader || item.creator || '').trim();
            const smart = parseSmartArtistAndTitle(rawTitle, rawArtist);
            if (smart.title && smart.title !== 'untitled') {
              tracks.push({
                title: smart.title,
                artist: smart.artist || 'Unknown Artist',
                duration: Math.round(item.duration || 0),
                thumbnail: item.thumbnail || ''
              });
            }
          }
        } catch (_) {}
      }

      if (tracks.length === 0) {
        return fail(404, 'No tracks found in VK link');
      }

      const enriched = await enrichVkTracks(tracks);
      return send(200, {
        success: true,
        name,
        cover: cover || enriched[0]?.cover || enriched[0]?.thumbnail || '',
        tracks: enriched
      });
    } catch (err) {
      try { logger.error('VK import failed: ' + targetUrl, err); } catch (_) {}
      return fail(500, err.message || 'VK import failed');
    }
  }

  return fail(400, 'Neither url nor text was provided');
}



module.exports = {
  initVkController,
  decodeHtmlEntities,
  parseVkImportText,
  enrichVkTracks,
  handleVkImport
};
