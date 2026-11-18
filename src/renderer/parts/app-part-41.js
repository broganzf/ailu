// app-part-41.js - Ailu renderer application

      const parsedStart = parseTimeInputToSeconds(rawStart);
      const startSec = (parsedStart !== null && parsedStart >= 0) ? parsedStart : 0;
      const endSec = rawEnd ? parseTimeInputToSeconds(rawEnd) : null;

      if (endSec !== null && endSec <= startSec) {
        showToast('Trim end must be after start', 'error');
        return;
      }

      if (el.btnConfirmDownload) {
        el.btnConfirmDownload.disabled = true;
        el.btnConfirmDownload.style.display = 'none';
      }
      const spinnerEl = el.downloadSpinner || document.getElementById('download-spinner');
      if (spinnerEl) {
        spinnerEl.innerHTML = `<div class="m3-spinner-container" style="width: 32px; height: 32px; padding: 4px; background: transparent; color: var(--md-sys-color-primary);"><svg class="m3-btn-shape-spinner" viewBox="-180 -180 360 360" style="width: 24px; height: 24px;"><path fill="currentColor" d="${DEFAULT_SPINNER_SHAPE_PATH}"/></svg></div>`;
      }

      showToast(`Downloading: ${t.title || 'Track'} (.${selectedFormat})`, 'info');
      downloadAbort = new AbortController();

      try {
        let audioSourceUrl = null;
        const isLocal = Boolean(
          t.platform === 'local' ||
          t.source === 'local' ||
          (typeof t.id === 'string' && t.id.startsWith('local_')) ||
          (typeof t.url === 'string' && t.url.startsWith('file:')) ||
          Boolean(t.path) ||
          Boolean(t.filePath)
        );

        const isCurrent = isSameTrack(t, state.currentTrack);
        if (isCurrent && el.nativeAudio && el.nativeAudio.src && !el.nativeAudio.src.startsWith('blob:')) {
          audioSourceUrl = el.nativeAudio.src;
        }

        if (isLocal) {
          if (!audioSourceUrl) {
            const localMatch = (state.localFiles || []).concat(state.localTracks || []).find(item => item && (
              (t.id && item.id === t.id) ||
              (t.path && (item.path === t.path || item.filePath === t.path)) ||
              (t.url && item.url === t.url)
            ));
            const p = t.path || t.filePath || localMatch?.path || localMatch?.filePath;
            const u = t.url || localMatch?.url;
            if (u && String(u).startsWith('file:')) {
              audioSourceUrl = u;
            } else if (p) {
              const norm = String(p).replace(/\\/g, '/');
              audioSourceUrl = norm.startsWith('file:') ? norm : ('file://' + (norm.startsWith('/') ? '' : '/') + encodeURI(norm));
            } else if (u) {
              audioSourceUrl = u;
            }
          }

          if (!audioSourceUrl && t.id) {
            try {
              const libUrl = `http://127.0.0.1:${state.serverPort}/api/library-file?id=${encodeURIComponent(t.id)}`;
              const checkLib = await fetch(libUrl, { method: 'HEAD', signal: downloadAbort.signal }).catch(() => null);
              if (checkLib && checkLib.ok) {
                audioSourceUrl = libUrl;
              }
            } catch (_) {}
          }

          if (!audioSourceUrl && t.id) {
            try {
              const checkRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/check-cache?id=${encodeURIComponent(t.id)}`, { signal: downloadAbort.signal });
              const checkData = await checkRes.json();
              if (checkData && checkData.cached) {
                audioSourceUrl = `http://127.0.0.1:${state.serverPort}/api/local-track?id=${encodeURIComponent(t.id)}`;
              }
            } catch (_) {}
          }

          if (!audioSourceUrl) {
            throw new Error('Local file not found on disk');
          }
        } else {
          if (!audioSourceUrl && t.id) {
            try {
              const checkRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/check-cache?id=${encodeURIComponent(t.id)}`, { signal: downloadAbort.signal });
              const checkData = await checkRes.json();
              if (checkData && checkData.cached) {
                audioSourceUrl = `http://127.0.0.1:${state.serverPort}/api/local-track?id=${encodeURIComponent(t.id)}`;
              }
            } catch (_) {}
          }

          if (!audioSourceUrl) {
            const streamInfoUrl = `http://127.0.0.1:${state.serverPort}/api/stream-info?url=${encodeURIComponent(t.url || '')}&id=${encodeURIComponent(t.id || '')}&platform=${t.platform || 'ytmusic'}&title=${encodeURIComponent(t.title || '')}&artist=${encodeURIComponent(t.artist || '')}&duration=${encodeURIComponent(t.duration || 0)}`;
            const streamRes = await fetch(streamInfoUrl, { signal: downloadAbort.signal });
            const streamData = await streamRes.json();
            if (!streamData || !streamData.success || (!streamData.streamUrl && !streamData.proxyUrl)) {
              throw new Error((streamData && streamData.error) || 'Failed to locate track audio stream');
            }
            audioSourceUrl = streamData.isLocal ? streamData.streamUrl : (streamData.proxyUrl || streamData.streamUrl);
          }
        }

        let fetchUrl = audioSourceUrl;
        const isFile = fetchUrl.startsWith('file:');
        const isLoopback = isFile || fetchUrl.startsWith('http://127.0.0.1') || fetchUrl.startsWith('http://localhost');
        if (!isLoopback) {
          fetchUrl = `http://127.0.0.1:${state.serverPort}/api/audio-proxy?url=${encodeURIComponent(audioSourceUrl)}`;
        }

        let arrayBuffer = null;
        if (isFile) {
          try {
            const resFile = await fetch(fetchUrl, { signal: downloadAbort.signal });
            if (resFile.ok || resFile.status === 200 || resFile.status === 0) {
              const ab = await resFile.arrayBuffer();
              if (ab && ab.byteLength > 0) arrayBuffer = ab;
            }
          } catch (fe) {
            console.warn('Fetch local file warning, will try XHR fallback:', fe);
          }
          if (!arrayBuffer) {
            arrayBuffer = await new Promise((resolve, reject) => {
              const xhr = new XMLHttpRequest();
              xhr.open('GET', fetchUrl, true);
              xhr.responseType = 'arraybuffer';
              xhr.onload = () => {
                if ((xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0) {
                  resolve(xhr.response);
                } else {
                  reject(new Error(`Failed to load audio (${xhr.status || 'empty'})`));
                }
              };
              xhr.onerror = () => reject(new Error('Failed to load local audio file'));
              if (downloadAbort?.signal) {
                downloadAbort.signal.addEventListener('abort', () => {
                  try { xhr.abort(); } catch (_) {}
                  reject(new DOMException('Aborted', 'AbortError'));
                });
              }
              xhr.send();
            });
          }
        } else {
          const resFile = await fetch(fetchUrl, { signal: downloadAbort.signal });
          if (!resFile.ok) throw new Error(`Failed to load audio (${resFile.status})`);
          arrayBuffer = await resFile.arrayBuffer();
        }

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        const decodeCtx = audioEngine.ctx || new (window.AudioContext || window.webkitAudioContext)();
        const decodedBuffer = await new Promise((resolve, reject) => {
          decodeCtx.decodeAudioData(arrayBuffer.slice(0), resolve, reject);
        });

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        let bufferToProcess = decodedBuffer;
        if (startSec > 0 || (endSec !== null && endSec < decodedBuffer.duration)) {
          bufferToProcess = trimAudioBuffer(decodeCtx, decodedBuffer, startSec, endSec);
        }

        const applyEffects = Boolean(document.getElementById('download-apply-effects')?.checked);
        let finalBuffer = bufferToProcess;
        if (applyEffects) {
          const currentSettings = {
            ...state.audioSettings,
            volume: 1.0,
            eq: { ...(state.audioSettings.eq || {}) },
            eqBands: Array.isArray(state.audioSettings.eqBands) ? [...state.audioSettings.eqBands] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
          };
          finalBuffer = await audioEngine.renderOffline(bufferToProcess, currentSettings);
        }

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        const wavBlob = audioBufferToWav(finalBuffer);

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        let thumbUrl = getTrackThumbUrl(t) || t.thumbnail || t.cover || '';
        if (thumbUrl && String(thumbUrl).startsWith('file://')) {
          try {
            thumbUrl = decodeURIComponent(new URL(thumbUrl).pathname);
          } catch (_) {
            thumbUrl = decodeURIComponent(String(thumbUrl).replace(/^file:\/\//, ''));
          }
        }
        const customDir = state.downloadDir || localStorage.getItem('ailu_download_dir') || '';
        const encodeUrl = `http://127.0.0.1:${state.serverPort}/api/encode?title=${encodeURIComponent(t.title || 'untitled')}&artist=${encodeURIComponent(t.artist || 'unknown artist')}&format=${selectedFormat}&quality=${selectedQuality}&thumbnail=${encodeURIComponent(thumbUrl)}&customDir=${encodeURIComponent(customDir)}`;
        const resEncode = await fetch(encodeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: wavBlob,
          signal: downloadAbort.signal
        });
        const textEncode = await resEncode.text();
        let dataEncode;
        try {
          dataEncode = JSON.parse(textEncode);
        } catch (e) {
          throw new Error(textEncode || 'Server error');
        }
        if (!dataEncode.success) throw new Error(dataEncode.error || 'Failed to encode');

        showToast(`Download complete: saved to ${dataEncode.directory ? dataEncode.directory + '/' : ''}${dataEncode.filename}`, 'info');
        if (el.downloadModal) closeModal(el.downloadModal);
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error('Download error:', err);
        showToast(`Download failed: ${err.message}`, 'error');
      } finally {
        downloadAbort = null;
        const curSpinner = el.downloadSpinner || document.getElementById('download-spinner');
        if (curSpinner) curSpinner.innerHTML = '';
        if (el.btnConfirmDownload) {
          el.btnConfirmDownload.style.display = '';
          el.btnConfirmDownload.disabled = false;
        }
        updateDownloadBtnLabel();
      }
    });
  }

  const btnDownloadPlaylist = document.getElementById('btn-download-playlist');
  if (btnDownloadPlaylist) {
    btnDownloadPlaylist.addEventListener('click', () => {
      const pl = (state.playlists || []).find(p => p.id === state.currentPlaylistId);
      openDownloadAllModal(pl);
    });
  }

  const btnPlayPlaylistShuffle = document.getElementById('btn-play-playlist-shuffle');
  if (btnPlayPlaylistShuffle) {
    btnPlayPlaylistShuffle.addEventListener('click', () => {
      const pl = (state.playlists || []).find(p => p.id === state.currentPlaylistId);
      if (!pl || !pl.tracks || pl.tracks.length === 0) return;
      const list = sortTracksFor('playlist', pl.tracks, pl.id);
      const shuffled = [...list];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      state.isRadioQueue = false;
      state.queueHistory = [];
      if (!state.isShuffle) {
        state.isShuffle = true;
        localStorage.setItem('ailu_shuffle', '1');
        if (el.btnShuffle) el.btnShuffle.classList.add('active');
      }
      playTrack(shuffled[0], shuffled, 0, 'playlist');
    });
  }

  const btnPlayPlaylist = el.btnPlayPlaylist || document.getElementById('btn-play-playlist');
  if (btnPlayPlaylist) {
    btnPlayPlaylist.addEventListener('click', () => {
      const pl = (state.playlists || []).find(p => p.id === state.currentPlaylistId);
      if (!pl || !pl.tracks?.length) return;
      const list = sortTracksFor('playlist', pl.tracks, pl.id);
      state.isRadioQueue = false;
      state.queueHistory = [];
      if (state.isShuffle) {
        state.isShuffle = false;
        localStorage.setItem('ailu_shuffle', '0');
        if (el.btnShuffle) el.btnShuffle.classList.remove('active');
      }
      playTrack(list[0], list, 0, 'playlist');
    });
  }

  const btnPlaylistMore = document.getElementById('btn-playlist-more');
  if (btnPlaylistMore) {
    btnPlaylistMore.addEventListener('click', (e) => {
      openPlaylistInAppMenu(e, state.currentPlaylistId);
    });
  }

  refreshNavBadges();
  renderPlaylistsList();
  renderPresets();
  syncSettingsSlidersToState();
  applyVisualEffects();

  const analysisCache = new Map();
  myWaveCurrentTracks = (Array.isArray(myWaveCurrentTracks) && myWaveCurrentTracks.length > 0) ? myWaveCurrentTracks : [];
  let jumpBackCurrentTracks = [];
  let homeMode = localStorage.getItem('ailu_home_pane') === 'recent' ? 'recent' : 'wave';
  let isExtendingMyWave = false;

  function getCachedTrackAnalysis(trackId) {
    if (!trackId) return null;
    const cleanId = String(trackId).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (analysisCache.has(cleanId)) return analysisCache.get(cleanId);
    try {
      const stored = localStorage.getItem(`ailu_audio_analysis_${cleanId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        analysisCache.set(cleanId, parsed);
        return parsed;
      }
    } catch (e) {}
    return null;
  }

  function setCachedTrackAnalysis(trackId, analysis) {
    if (!trackId || !analysis) return;
    const cleanId = String(trackId).replace(/[^a-zA-Z0-9_-]/g, '_');
    analysisCache.set(cleanId, analysis);
    try {
      localStorage.setItem(`ailu_audio_analysis_${cleanId}`, JSON.stringify(analysis));
      fetch(`http://127.0.0.1:${state.serverPort}/api/track-analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: cleanId, analysis })
      }).catch(() => {});
    } catch (e) {}
  }

  function getTitleOnlyKey(title) {
    let t = String(title || '').toLowerCase();
    t = t.replace(/\s*\([^)]*official[^)]*\)/gi, '')
         .replace(/\s*\[[^\]]*\]/gi, '')
         .replace(/\s*\([^)]*(video|audio|remaster(ed)?|lyrics?|visualizer)[^)]*\)/gi, '');
    t = t.replace(/\s*(feat\.?|ft\.?)\s+[^(\[-]+/gi, '')
         .replace(/\s*\((feat\.?|ft\.?)[^)]*\)/gi, '');
    t = t.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    return t;
  }

  function getTrackNormalizedKey(artist, title) {
    let a = String(artist || '').toLowerCase().replace(/ё/g, 'е');
    a = a.replace(/\s*-\s*topic|vevo|records|official/gi, '');
    const parts = a.split(/[,;&\/]|\s+(?:feat\.?|ft\.?|with|x|×)\s+/i);
    a = parts[0] || '';
    a = a.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    const cleanTitle = String(title || '').replace(/ё/gi, 'е');
    const t = getTitleOnlyKey(cleanTitle).replace(/ё/g, 'е');
    return `${a}::${t}`;
  }

  function getCoreTitleRoot(title) {
    let t = String(title || '').toLowerCase().replace(/ё/gi, 'е');
    t = t.replace(/\s*(feat\.?|ft\.?)\s+[^(\[-]+/gi, ' ');
    t = t.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
    t = t.replace(/\b(slowed|reverb|sped\s+up|speed\s+up|nightcore|remix|edit|version|prod|feat|ft|official|audio|video|lyrics)\b/gi, ' ');
    t = t.replace(/[^\p{L}\p{N}\s]/gu, ' ');
    return t.replace(/\s+/g, ' ').trim();
  }

  function getNormalizedPrimaryArtist(artist) {
    let a = String(artist || '').toLowerCase().replace(/ё/gi, 'е');
    a = a.replace(/-\s*topic\b/gi, '')
         .replace(/\b(vevo|official|records|topic)\b/gi, '');
    const parts = a.split(/[,;&\/]|\s+(?:feat\.?|ft\.?|with|x|×)\s+/i);
    a = (parts.find(p => p.trim().length > 0) || '').trim();
    return a.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  function isDuplicateOrVariantTrack(a, b) {
    if (!a || !b) return false;
    const artA = getNormalizedPrimaryArtist(a.artist);
    const artB = getNormalizedPrimaryArtist(b.artist);
    if (!artA || !artB || artA !== artB) return false;

    const rA = getCoreTitleRoot(a.title);
    const rB = getCoreTitleRoot(b.title);
    if (!rA || !rB) return false;
    if (rA === rB) return true;

    const minLen = Math.min(rA.length, rB.length);
    if (minLen >= 6 && (rA.includes(rB) || rB.includes(rA))) return true;

    const tokensA = rA.split(' ').filter(Boolean);
    const tokensB = rB.split(' ').filter(Boolean);
    if (!tokensA.length || !tokensB.length) return false;

    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    let common = 0;
    for (const tok of setA) {
      if (setB.has(tok)) common++;
    }
    const maxTokens = Math.max(setA.size, setB.size);
    if (maxTokens > 0 && (common / maxTokens) >= 0.65) return true;
    const dice = (2 * common) / (setA.size + setB.size);
    if (dice >= 0.65) return true;

    return false;
  }

  const WAVE_SKIPS_KEY = 'ailu_wave_skips';
  const FAILED_TRACKS_KEY = 'ailu_failed_tracks';

  function getFailedTracks() {
    try {
      const raw = localStorage.getItem(FAILED_TRACKS_KEY);
      if (!raw) return { ids: [], keys: [] };
      const parsed = JSON.parse(raw);
      return {
        ids: Array.isArray(parsed?.ids) ? parsed.ids : [],
        keys: Array.isArray(parsed?.keys) ? parsed.keys : []
      };
    } catch (_) {
      return { ids: [], keys: [] };
    }
  }

  function isTrackFailedOrUnavailable(track) {
    if (!track) return true;
    if (track._gaveUp || track.isUnavailable || track._unavailNotice) return true;
    const failed = getFailedTracks();
    const trackId = track.id ? String(track.id) : '';
    if (trackId && Array.isArray(failed.ids) && failed.ids.some(id => id && String(id) === trackId)) {
      return true;
    }
    const key = (typeof getTrackNormalizedKey === 'function')
      ? getTrackNormalizedKey(track.artist, track.title)
      : '';
    if (key && Array.isArray(failed.keys) && failed.keys.includes(key)) {
      return true;
    }
    if (track.key && Array.isArray(failed.keys) && failed.keys.includes(track.key)) {
      return true;
    }
    return false;
  }

  function recordFailedTrack(track) {
    if (!track) return;
    const trackId = track.id ? String(track.id) : '';
    const trackKey = (typeof getTrackNormalizedKey === 'function')
      ? getTrackNormalizedKey(track.artist, track.title)
      : '';
    if (!trackId && !trackKey) return;

    const failed = getFailedTracks();
    if (trackId && !failed.ids.some(id => String(id) === trackId)) {
      failed.ids.push(trackId);
    }
    if (trackKey && !failed.keys.includes(trackKey)) {
      failed.keys.push(trackKey);
    }
    if (failed.ids.length > 300) {
      failed.ids.splice(0, failed.ids.length - 300);
    }
    if (failed.keys.length > 300) {
      failed.keys.splice(0, failed.keys.length - 300);
    }
    try {
      localStorage.setItem(FAILED_TRACKS_KEY, JSON.stringify(failed));
    } catch (_) {}

    const isMatch = (t) => {
      if (!t) return true;
      if (trackId && String(t.id) === trackId) return true;
      const k = (typeof getTrackNormalizedKey === 'function')
        ? getTrackNormalizedKey(t.artist, t.title)
        : '';
      if (trackKey && k === trackKey) return true;
      return isTrackFailedOrUnavailable(t);
    };

    if (Array.isArray(state.vibeTracks)) {
      state.vibeTracks = state.vibeTracks.filter(t => !isMatch(t));
      try {
        localStorage.setItem('ailu_my_wave_cache', JSON.stringify({ ts: Date.now(), tracks: state.vibeTracks }));
      } catch (_) {}
      if (window.HomeCache) {
        window.HomeCache.set('home_vibe', state.vibeTracks);
      }
    }

    if (Array.isArray(myWaveCurrentTracks)) {
      myWaveCurrentTracks = myWaveCurrentTracks.filter(t => !isMatch(t));
    }

    let cachedMixes = (window.HomeCache && window.HomeCache.get('daily_mixes', 24 * 3600 * 1000)) || safeJson('ailu_daily_mixes', null);
    if (!cachedMixes) {
      try {
        const raw = localStorage.getItem('ailu_daily_mixes');
        if (raw) cachedMixes = JSON.parse(raw);
      } catch (_) {}
    }
    if (cachedMixes && Array.isArray(cachedMixes.mixes)) {
      cachedMixes.mixes.forEach(m => {
        if (Array.isArray(m.tracks)) {
          m.tracks = m.tracks.filter(t => !isMatch(t));
        }
      });
      try {
        localStorage.setItem('ailu_daily_mixes', JSON.stringify(cachedMixes));
      } catch (_) {}
      if (window.HomeCache) {
        window.HomeCache.set('daily_mixes', cachedMixes);
      }
    }

    if (state.currentView === 'discover') {
      const sp = (localStorage.getItem('ailu_home_layout') || 'spotify') === 'spotify';
      if (sp) {
        if (typeof renderSpotifyHome === 'function') renderSpotifyHome();
      } else {
        if (typeof renderHomeCarousel === 'function') renderHomeCarousel(homeMode);
      }
    }
  }

  function removeFailedTrack(track) {
    if (!track) return;
    const trackId = track.id ? String(track.id) : '';
    const trackKey = (typeof getTrackNormalizedKey === 'function')
      ? getTrackNormalizedKey(track.artist, track.title)
      : '';
    const directKey = track.key ? String(track.key) : '';
    if (!trackId && !trackKey && !directKey) return;

    const failed = getFailedTracks();
    let changed = false;
    if (trackId && Array.isArray(failed.ids) && failed.ids.length > 0) {
      const origLen = failed.ids.length;
      failed.ids = failed.ids.filter(id => String(id) !== trackId);
      if (failed.ids.length !== origLen) changed = true;
    }
    if (Array.isArray(failed.keys) && failed.keys.length > 0) {
      const origLen = failed.keys.length;
      failed.keys = failed.keys.filter(k => {
        if (trackKey && k === trackKey) return false;
        if (directKey && k === directKey) return false;
        return true;
      });
      if (failed.keys.length !== origLen) changed = true;
    }
    if (changed) {
      try {
        localStorage.setItem(FAILED_TRACKS_KEY, JSON.stringify(failed));
      } catch (_) {}
    }
  }

  function normalizeArtistName(name) {
    return String(name || '')
      .replace(/\b(official|vevo|records|topic)\b/gi, '')
      .replace(/[^\w\s&-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function getWaveSkips() {
    try {
      const raw = localStorage.getItem(WAVE_SKIPS_KEY);
      return Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function recordWaveSkip(track) {
    if (!track) return;
    const key = (typeof getTrackNormalizedKey === 'function') ? getTrackNormalizedKey(track.artist, track.title) : '';
    const artist = (track.artist || '').trim();
    if (!key && !artist) return;
    const skips = getWaveSkips();
    skips.push({ key, artist, t: Date.now() });
    if (skips.length > 200) {
      skips.splice(0, skips.length - 200);
    }
    try {
      localStorage.setItem(WAVE_SKIPS_KEY, JSON.stringify(skips));
    } catch (e) {}
  }

  function getBlockedArtists() {
    try {
      const raw = localStorage.getItem('ailu_blocked_artists');
      return Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function getBlockedTracks() {
    try {
      const raw = localStorage.getItem('ailu_blocked_tracks');
      return Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function isArtistBlocked(name) {
    if (!name || typeof name !== 'string') return false;
    const clean = name.trim();
    if (!clean) return false;
    const target = typeof normalizeArtistName === 'function' ? normalizeArtistName(clean) : clean.toLowerCase();
    const list = getBlockedArtists();
    return list.some(a => {
      const na = typeof normalizeArtistName === 'function' ? normalizeArtistName(a) : (a || '').trim().toLowerCase();
      return na === target;
    });
  }

  function isTrackBlocked(track) {
    if (!track) return false;
    const list = getBlockedTracks();
    if (!list.length) return false;
    const trackId = track.id || '';
    const trackKey = track.key || (typeof getTrackNormalizedKey === 'function' && track.artist && track.title ? getTrackNormalizedKey(track.artist, track.title) : `${track.artist}-${track.title}`);
    const normTitle = (track.title || '').trim().toLowerCase();
    const normArtist = typeof normalizeArtistName === 'function' ? normalizeArtistName(track.artist || '') : (track.artist || '').trim().toLowerCase();

    return list.some(bt => {
      if (trackId && bt.id && trackId === bt.id) return true;
      if (trackKey && bt.key && trackKey === bt.key) return true;
      if (normTitle && bt.title && bt.title.trim().toLowerCase() === normTitle) {
        const btArtist = typeof normalizeArtistName === 'function' ? normalizeArtistName(bt.artist || '') : (bt.artist || '').trim().toLowerCase();
        if (!normArtist || !btArtist || normArtist === btArtist) return true;
      }
      return false;
    });
  }

  function toggleBlockArtist(name) {
    if (!name) return false;
    const clean = name.trim();
    const list = getBlockedArtists();
    const target = typeof normalizeArtistName === 'function' ? normalizeArtistName(clean) : clean.toLowerCase();
    const idx = list.findIndex(a => {
      const na = typeof normalizeArtistName === 'function' ? normalizeArtistName(a) : (a || '').trim().toLowerCase();
      return na === target;
    });

    let blocked = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      blocked = false;
    } else {
      list.push(clean);
      blocked = true;
    }
    localStorage.setItem('ailu_blocked_artists', JSON.stringify(list));
    showToast(blocked ? `Blocked artist "${clean}"` : `Unblocked artist "${clean}"`, 'info');
    renderBlockedItemsSettings();
    syncArtistBlockButtonUI();
    return blocked;
  }

  function toggleBlockTrack(track) {
    if (!track) return false;
    const list = getBlockedTracks();
    const trackId = track.id || '';
    const title = track.title || '';
    const artist = track.artist || '';
    const trackKey = track.key || (typeof getTrackNormalizedKey === 'function' && artist && title ? getTrackNormalizedKey(artist, title) : `${artist}-${title}`);
    const normTitle = title.trim().toLowerCase();
    const normArtist = typeof normalizeArtistName === 'function' ? normalizeArtistName(artist) : artist.trim().toLowerCase();

    const idx = list.findIndex(bt => {
      if (trackId && bt.id && trackId === bt.id) return true;
      if (trackKey && bt.key && trackKey === bt.key) return true;
      if (normTitle && bt.title && bt.title.trim().toLowerCase() === normTitle) {
        const btArtist = typeof normalizeArtistName === 'function' ? normalizeArtistName(bt.artist || '') : (bt.artist || '').trim().toLowerCase();
        if (!normArtist || !btArtist || normArtist === btArtist) return true;
      }
      return false;
    });

    let blocked = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      blocked = false;
    } else {
      list.push({ key: trackKey, id: trackId, title, artist });
      blocked = true;
    }
    localStorage.setItem('ailu_blocked_tracks', JSON.stringify(list));
    showToast(blocked ? `Blocked track "${title || 'Track'}"` : `Unblocked track "${title || 'Track'}"`, 'info');
    renderBlockedItemsSettings();
    return blocked;
  }

  function syncArtistBlockButtonUI() {
    const btnBlock = document.getElementById('btn-artist-block');
    const profName = document.getElementById('artist-profile-name');
    if (btnBlock && profName && profName.textContent) {
      const isBlocked = isArtistBlocked(profName.textContent.trim());
      btnBlock.classList.toggle('active', isBlocked);
      btnBlock.classList.toggle('blocked', isBlocked);
      btnBlock.title = isBlocked ? 'Blocked' : 'Block artist';
      btnBlock.setAttribute('aria-label', isBlocked ? 'Blocked' : 'Block artist');
    }
  }

  function renderBlockedItemsSettings() {
    const container = document.getElementById('blocked-items-list');
    if (!container) return;
    const artists = getBlockedArtists();
    const tracks = getBlockedTracks();
    if (artists.length === 0 && tracks.length === 0) {
      container.innerHTML = '<span style="font-size:12px;color:var(--md-sys-color-outline);padding:4px 0;">No blocked artists or tracks</span>';
      return;
    }
    container.innerHTML = '';
    artists.forEach(a => {
      const pill = document.createElement('div');
      pill.className = 'blocked-item-pill';
      pill.innerHTML = `<span><strong>${escapeHtml(a)}</strong> <span style="opacity:0.75;font-size:11px;">(Artist)</span></span><span class="pill-del">✕</span>`;
      pill.title = `Click to unblock ${a}`;
      pill.addEventListener('click', () => {
        toggleBlockArtist(a);
      });
      container.appendChild(pill);
    });
    tracks.forEach(t => {
      const pill = document.createElement('div');
      pill.className = 'blocked-item-pill';
      const label = t.title ? `${t.title}${t.artist ? ' · ' + t.artist : ''}` : (t.key || 'Track');
      pill.innerHTML = `<span>${escapeHtml(label)} <span style="opacity:0.75;font-size:11px;">(Track)</span></span><span class="pill-del">✕</span>`;
      pill.title = `Click to unblock ${t.title || 'track'}`;
      pill.addEventListener('click', () => {
        toggleBlockTrack(t);
      });
      container.appendChild(pill);
    });
  }

  function getWaveAvoid() {
    const skips = getWaveSkips();
    const ids = [];
    const keys = [];
    const artistCounts = {};
    const artistDisplay = {};

    for (const s of skips) {
      if (s && s.key) {
        keys.push(s.key);
      }
      if (s && s.artist) {
        const a = s.artist.trim();
        const normA = normalizeArtistName(a);
        if (normA) {
          artistCounts[normA] = (artistCounts[normA] || 0) + 1;
          if (!artistDisplay[normA]) {
            artistDisplay[normA] = a;
          }
        }
      }
    }

    const artists = Object.entries(artistCounts)
      .filter(([_, count]) => count >= 3)
      .map(([normA]) => artistDisplay[normA]);

    const feedback = typeof getMixFeedback === 'function' ? getMixFeedback() : null;
    if (feedback) {
      if (Array.isArray(feedback.dislikedTracks)) {
        feedback.dislikedTracks.forEach(t => {
          if (!t) return;
          if (typeof t === 'string') {
            keys.push(t);
          } else {
            if (t.id) ids.push(t.id);
            if (t.key) keys.push(t.key);
            if (t.artist && t.title && typeof getTrackNormalizedKey === 'function') {
              keys.push(getTrackNormalizedKey(t.artist, t.title));
            }
          }
        });
      }
      if (Array.isArray(feedback.dislikedArtists)) {
        feedback.dislikedArtists.forEach(a => {
          if (a && typeof a === 'string') {
            const tr = a.trim();
            if (tr && !artists.includes(tr)) artists.push(tr);
          }
        });
      }
    }

    const bArtists = typeof getBlockedArtists === 'function' ? getBlockedArtists() : [];
    bArtists.forEach(a => {
      if (a && typeof a === 'string') {
        const tr = a.trim();
        if (tr && !artists.includes(tr)) artists.push(tr);
      }
    });

    const bTracks = typeof getBlockedTracks === 'function' ? getBlockedTracks() : [];
    bTracks.forEach(bt => {
      if (!bt) return;
      if (bt.id) ids.push(bt.id);
      if (bt.key) keys.push(bt.key);
      if (bt.artist && bt.title && typeof getTrackNormalizedKey === 'function') {
        keys.push(getTrackNormalizedKey(bt.artist, bt.title));
      }
    });

    const failed = typeof getFailedTracks === 'function' ? getFailedTracks() : { ids: [], keys: [] };
    if (Array.isArray(failed?.ids)) {
