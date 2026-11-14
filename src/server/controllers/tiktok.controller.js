'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const logger = require('../../shared/logger');
const { CACHE_DIR, LIBRARY_DIR } = require('../../shared/platform');

let httpGetJson = null;
let executeYtDlp = null;
let downloadTrackToDisk = null;
let findCachedFile = null;
let saveTrackMetadata = null;
let getActivePort = () => 38472;

function initTikTokController(opts = {}) {
  if (opts.httpGetJson) httpGetJson = opts.httpGetJson;
  if (opts.executeYtDlp) executeYtDlp = opts.executeYtDlp;
  if (opts.downloadTrackToDisk) downloadTrackToDisk = opts.downloadTrackToDisk;
  if (opts.findCachedFile) findCachedFile = opts.findCachedFile;
  if (opts.saveTrackMetadata) saveTrackMetadata = opts.saveTrackMetadata;
  if (opts.getActivePort) getActivePort = opts.getActivePort;
}

async function handleTikTokImport(req, res, inputUrl) {
  const send = (status, body) => {
    if (res.writableEnded) return;
    res.writeHead(status, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(body));
  };
  const fail = (status, msg) => {
    return send(status || 500, { success: false, error: msg || 'Failed to import TikTok track' });
  };

  const rawUrl = String(inputUrl || '').trim();
  if (!rawUrl) return fail(400, 'Missing TikTok URL');

  try {
    const data = await httpGetJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(rawUrl)}`, 6000).catch(() => null);
    if (data && data.code === 0 && data.data) {
      const d = data.data;
      const m = d.music_info || {};
      const isOrig = Boolean(m.original || !m.title || /original sound|оригинальный звук|звук\s*-/i.test(m.title || ''));
      const rawTitle = (!isOrig && m.title) ? m.title : (d.title || m.title || 'TikTok Sound');
      const cleanTitle = rawTitle.replace(/#[^\s#]+/g, '').replace(/\s+/g, ' ').trim() || (m.title || 'TikTok Audio');
      const cleanArtist = (!isOrig && m.author) ? m.author : (d.author?.nickname || d.author?.unique_id || m.author || 'TikTok');
      const cover = m.cover || d.origin_cover || d.cover || '';
      const audioUrl = m.play || d.play || d.wmplay || '';
      const dur = Number(m.duration || d.duration) || 0;

      if (audioUrl) {
        try {
          const tid = 'tt_' + String(d.id || m.id || crypto.createHash('md5').update(inputUrl).digest('hex').slice(0, 12)).replace(/[^a-zA-Z0-9_-]/g, '');
          const fp = path.join(CACHE_DIR, tid + '.mp3');
          const fpLib = path.join(LIBRARY_DIR, tid + '.mp3');
          const resp = await fetch(audioUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(10000)
          });
          if (resp.ok) {
            const buf = Buffer.from(await resp.arrayBuffer());
            if (buf && buf.length > 1000) {
              await fs.promises.writeFile(fp, buf);
              try { await fs.promises.writeFile(fpLib, buf); } catch (_) {}
              saveTrackMetadata(tid, {
                id: tid,
                title: cleanTitle,
                artist: cleanArtist,
                duration: dur,
                thumbnail: cover,
                platform: 'tiktok'
              });
              return send(200, {
                success: true,
                name: cleanTitle,
                cover,
                tracks: [{
                  id: tid,
                  title: cleanTitle,
                  artist: cleanArtist,
                  duration: dur,
                  thumbnail: cover,
                  cover,
                  isCached: true,
                  isTikTok: true,
                  staticAudio: true,
                  url: 'http://127.0.0.1:' + getActivePort() + '/api/local-track?id=' + encodeURIComponent(tid),
                  platform: 'tiktok'
                }]
              });
            }
          }
        } catch (_) {}
      }
    }

    const rawJson = await executeYtDlp(['--no-playlist', '--dump-single-json', '--no-warnings', rawUrl], 12000);
    const info = JSON.parse(rawJson);
    const rawInfoTitle = info.track || info.title || 'TikTok Sound';
    const cleanTitle = rawInfoTitle.replace(/#[^\s#]+/g, '').replace(/\s+/g, ' ').trim() || 'TikTok Audio';
    const cleanArtist = String(info.artist || info.uploader || info.creator || 'TikTok').trim();
    const cover = info.thumbnail || '';
    const dur = Math.round(Number(info.duration) || 0);
    const tid = 'tt_' + String(info.id || crypto.createHash('md5').update(inputUrl).digest('hex').slice(0, 12)).replace(/[^a-zA-Z0-9_-]/g, '');

    await downloadTrackToDisk(rawUrl, tid, 'tiktok', {
      title: cleanTitle,
      artist: cleanArtist,
      duration: dur,
      thumbnail: cover
    }).catch(() => {});

    const cachedFp = await findCachedFile(tid);
    if (cachedFp) {
      try {
        const ext = path.extname(cachedFp);
        await fs.promises.copyFile(cachedFp, path.join(LIBRARY_DIR, `${tid}${ext}`));
      } catch (_) {}
    }

    saveTrackMetadata(tid, {
      id: tid,
      title: cleanTitle,
      artist: cleanArtist,
      duration: dur,
      thumbnail: cover,
      platform: 'tiktok'
    });

    return send(200, {
      success: true,
      name: cleanTitle,
      cover,
      tracks: [{
        id: tid,
        title: cleanTitle,
        artist: cleanArtist,
        duration: dur,
        thumbnail: cover,
        cover,
        isCached: true,
        isTikTok: true,
        staticAudio: true,
        url: 'http://127.0.0.1:' + getActivePort() + '/api/local-track?id=' + encodeURIComponent(tid),
        platform: 'tiktok'
      }]
    });
  } catch (err) {
    try { logger.error('TikTok import failed: ' + inputUrl, err); } catch (_) {}
    return fail(500, err.message || 'TikTok import failed');
  }
}



module.exports = {
  initTikTokController,
  handleTikTokImport
};
