// app-part-07.js - Ailu renderer application
  function saveTrackRename(canonicalId, title, artist, album, url) {
    if (!canonicalId) return;
    const all = getTrackRenames();
    const prev = all[canonicalId] || {};
    const entry = { ...prev, updatedAt: Date.now() };
    if (title !== undefined) entry.title = title;
    if (artist !== undefined) entry.artist = artist;
    if (album !== undefined) entry.album = album;
    if (url !== undefined) entry.url = url;
    all[canonicalId] = entry;
    try { localStorage.setItem('ailu_track_renames', JSON.stringify(all)); } catch (_) {}
  }
  function applyTrackRenames(t) {
    if (!t) return t;
    const cid = getTrackCanonicalId(t);
    const r = getTrackRenames()[cid];
    if (r) {
      if (r.title) t.title = r.title;
      if (r.artist) t.artist = r.artist;
      if (r.album !== undefined && r.album !== null && r.album !== '') t.album = r.album;
      if (r.url !== undefined && r.url !== null && r.url !== '') t.url = r.url;
    }
    return t;
  }
  function buildAiluDeepLink(track) {
    if (!track) return 'ailu://';
    const params = new URLSearchParams();
    if (track.id) params.set('id', String(track.id));
    if (track.title) params.set('title', String(track.title));
    if (track.artist) params.set('artist', String(track.artist));
    if (track.platform) params.set('platform', String(track.platform));
    return 'ailu://play?' + params.toString();
  }
  window.buildAiluDeepLink = buildAiluDeepLink;

  function buildAiluShareUrl(track, directStream = '', resolvedUrl = '', maxLen = 0) {
    if (!track) return 'https://t.me/getailu';
    applyTrackRenames(track);
    const isHttpUrl = (u) => typeof u === 'string' && (u.startsWith('http://') || u.startsWith('https://')) && !u.includes('127.0.0.1');
    const fallbackYt = (track.id && track.platform !== 'soundcloud' && track.platform !== 'local') ? ('https://www.youtube.com/watch?v=' + track.id) : '';
    const trackUrl = resolvedUrl || (isHttpUrl(track.url) ? track.url : fallbackYt);
    if (isHttpUrl(trackUrl)) {
      if (maxLen > 0 && trackUrl.length > maxLen) return trackUrl.slice(0, maxLen);
      return trackUrl;
    }
    return buildAiluDeepLink(track);
  }

  if (window.electronAPI && window.electronAPI.onDeepLink && !window.__ailuDeepLinkRegistered) {
    window.__ailuDeepLinkRegistered = true;
    window.electronAPI.onDeepLink((rawUrl) => {
      try {
        if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.startsWith('ailu://')) return;
        const parsed = new URL(rawUrl.replace('ailu://', 'http://ailu-app/'));
        const action = parsed.pathname.replace(/^\//, '') || parsed.hostname;
        if (action === 'play') {
          const id = parsed.searchParams.get('id');
          const title = parsed.searchParams.get('title');
          const artist = parsed.searchParams.get('artist');
          const platform = parsed.searchParams.get('platform') || 'youtube';
          if (id || title) {
            const track = { id, title: title || 'Track', artist: artist || '', platform };
            if (typeof playTrack === 'function') {
              playTrack(track, 0);
              if (typeof showToast === 'function') showToast(`Playing ${track.title}`, 'info');
            }
          }
        } else if (action === 'search') {
          const q = parsed.searchParams.get('q');
          if (q && typeof executeSearch === 'function') executeSearch(q);
        }
      } catch (_) {}
    });
  }

  let crossfadeTriggered = false;
  let crossfadeFadeInPending = false;
  let currentAlbumPlayRunId = 0;

  function pushPlayHistory(track) {
    if (!track) return;
    const h = state.playHistory || (state.playHistory = []);
    if (h.length && h[h.length - 1].id === track.id) return;
    h.push(track);
    if (h.length > 100) h.shift();
  }
  let navigatingBack = false;

  const lastfmState = {
    enabled: localStorage.getItem('ailu_lastfm_enabled') !== 'false',
    sessionKey: localStorage.getItem('ailu_lastfm_sk') || '',
    username: localStorage.getItem('ailu_lastfm_user') || '',
    apiKey: localStorage.getItem('ailu_lastfm_apikey') || '',
    apiSecret: localStorage.getItem('ailu_lastfm_apisecret') || '',
    currentTrackKey: '',
    startedAtUnix: 0,
    playedSeconds: 0,
    lastTickTime: 0,
    scrobbled: false,
    nowPlayingSent: false,
    npTimer: null,
    pollTimer: null
  };

  function cleanLastFmMeta(track) {
    if (!track) return { artist: '', title: '', album: '' };
    if (typeof applyTrackRenames === 'function') applyTrackRenames(track);
    let title = String(track.title || '').trim();
    let artist = String(track.artist || '').replace(/VEVO$/i, '').trim();
    artist = stripYoutubeTopic(artist);
    const noiseRe = new RegExp('\\s*[\\(\\[]\\s*(?:official\\s*(?:music\\s*)?(?:video|audio|lyric\\s*video|visualizer)|lyrics?|audio|hd|hq|4k|remastered|explicit|clean|visualizer|mv|clip\\s*officiel|slowed(?:\\s*\\+\\s*reverb)?|sped\\s*up|nightcore)\\s*[\\)\\]]', 'gi');
    title = title.replace(noiseRe, '').trim();
    if (title.includes(' - ')) {
      const parts = title.split(' - ');
      const left = parts[0].trim();
      const right = parts.slice(1).join(' - ').trim();
      if (left && right && (!artist || artist.toLowerCase() === 'unknown artist' || !artist.toLowerCase().includes(left.toLowerCase()))) {
        artist = left;
        title = right;
      }
    }
    artist = stripYoutubeTopic(artist);
    if (typeof splitArtistTokens === 'function') {
      const toks = splitArtistTokens(artist).filter(t => t.type === 'artist');
      if (toks.length > 0 && toks[0].value) artist = toks[0].value;
    }
    return { artist: artist || 'Unknown Artist', title: title || 'Untitled', album: String(track.album || '').trim() };
  }

  function syncLastFmUI() {
    const statusEl = document.getElementById('lastfm-status-label');
    const toggleBtn = document.getElementById('btn-lastfm-toggle');
    const openBtn = document.getElementById('btn-lastfm-open-modal');
    const connBox = document.getElementById('lastfm-modal-connected-box');
    const authBox = document.getElementById('lastfm-modal-auth-box');
    const userEl = document.getElementById('lastfm-modal-user');
    const connected = !!(lastfmState.sessionKey && lastfmState.username);
    if (statusEl) {
      statusEl.textContent = connected
        ? (lastfmState.enabled ? ('Scrobbling as @' + lastfmState.username) : ('Paused (@' + lastfmState.username + ')'))
        : 'Not connected';
    }
    if (toggleBtn) toggleBtn.classList.toggle('active', connected && lastfmState.enabled);
    if (openBtn) openBtn.textContent = connected ? 'Account' : 'Connect';
    if (connBox) connBox.classList.toggle('hidden', !connected);
    if (authBox) authBox.style.display = connected ? 'none' : 'flex';
    if (userEl && connected) userEl.textContent = '@' + lastfmState.username;
  }

  async function sendLastFmNowPlaying(track) {
    if (!lastfmState.enabled || !lastfmState.sessionKey || !track) return;
    const meta = cleanLastFmMeta(track);
    if (!meta.title || !meta.artist) return;
    const dur = typeof getReliableTrackDuration === 'function' ? getReliableTrackDuration() : (track.duration || 0);
    try {
      const r = await fetch('http://127.0.0.1:' + (state.serverPort || 38472) + '/api/lastfm/now-playing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sk: lastfmState.sessionKey,
          apiKey: lastfmState.apiKey,
          apiSecret: lastfmState.apiSecret,
          artist: meta.artist,
          track: meta.title,
          album: meta.album,
          duration: dur
        })
      });
      const d = await r.json();
      if (d && d.success) {
        const statusEl = document.getElementById('lastfm-status-label');
        if (statusEl) statusEl.textContent = `Now playing: ${meta.artist} — ${meta.title} (@${lastfmState.username})`;
      }
    } catch (_) {}
  }

  async function sendLastFmScrobble(track, timestamp) {
    if (!lastfmState.enabled || !lastfmState.sessionKey || !track) return;
    const meta = cleanLastFmMeta(track);
    if (!meta.title || !meta.artist) return;
    const dur = typeof getReliableTrackDuration === 'function' ? getReliableTrackDuration() : (track.duration || 0);
    try {
      const r = await fetch('http://127.0.0.1:' + (state.serverPort || 38472) + '/api/lastfm/scrobble', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sk: lastfmState.sessionKey,
          apiKey: lastfmState.apiKey,
          apiSecret: lastfmState.apiSecret,
          artist: meta.artist,
          track: meta.title,
          album: meta.album,
          duration: dur,
          timestamp: timestamp || Math.floor(Date.now() / 1000)
        })
      });
      const d = await r.json();
      if (d && d.success) {
        const statusEl = document.getElementById('lastfm-status-label');
        if (statusEl) statusEl.textContent = `Scrobbled: ${meta.artist} — ${meta.title} (@${lastfmState.username})`;
      }
    } catch (_) {}
  }

  function onLastFmTrackStart(track) {
    if (!track) return;
    const key = (track.id || '') + '::' + (track.title || '') + '::' + (track.artist || '');
    if (lastfmState.currentTrackKey !== key) {
      lastfmState.currentTrackKey = key;
      lastfmState.startedAtUnix = Math.floor(Date.now() / 1000);
      lastfmState.playedSeconds = 0;
      lastfmState.scrobbled = false;
      lastfmState.nowPlayingSent = false;
    }
    lastfmState.lastTickTime = performance.now();
    if (lastfmState.npTimer) clearTimeout(lastfmState.npTimer);
    lastfmState.npTimer = setTimeout(() => {
      if (state.currentTrack && !el.nativeAudio?.paused && !lastfmState.nowPlayingSent) {
        lastfmState.nowPlayingSent = true;
        sendLastFmNowPlaying(state.currentTrack);
      }
    }, 1500);
  }

  function onLastFmTimeUpdate() {
    if (!lastfmState.enabled || !lastfmState.sessionKey || !state.currentTrack || !el.nativeAudio || el.nativeAudio.paused) {
      lastfmState.lastTickTime = performance.now();
      return;
    }
    if (!lastfmState.nowPlayingSent && el.nativeAudio.currentTime > 1.0) {
      lastfmState.nowPlayingSent = true;
      sendLastFmNowPlaying(state.currentTrack);
    }
    const now = performance.now();
    const dt = (now - (lastfmState.lastTickTime || now)) / 1000;
    lastfmState.lastTickTime = now;
    if (dt > 0 && dt < 2.5) {
      lastfmState.playedSeconds += dt;
    }
    if (lastfmState.scrobbled) {
      if (el.nativeAudio.currentTime < 3 && lastfmState.playedSeconds > 25) {
        lastfmState.currentTrackKey = '';
        onLastFmTrackStart(state.currentTrack);
      }
      return;
    }
    const dur = typeof getReliableTrackDuration === 'function' ? getReliableTrackDuration() : (state.currentTrack.duration || 0);
    const effDur = dur > 0 ? dur : 180;
    if (effDur < 25) return;
    const targetSeconds = Math.min(240, Math.max(25, effDur * 0.5));
    if (lastfmState.playedSeconds >= targetSeconds) {
      lastfmState.scrobbled = true;
      sendLastFmScrobble(state.currentTrack, lastfmState.startedAtUnix);
    }
  }

  let preloadedTrack10sFired = false;
  let preloadAudioEl = null;
  const warmedStreamUrls = new Set();

  function warmUpNextAudioBuffer(streamUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || streamUrl.includes('.m3u8')) return;
    if (warmedStreamUrls.has(streamUrl)) return;
    warmedStreamUrls.add(streamUrl);
    if (warmedStreamUrls.size > 40) {
      warmedStreamUrls.delete(warmedStreamUrls.values().next().value);
    }
    fetch(streamUrl, { headers: { 'Range': 'bytes=0-262143' } }).catch(() => {
      warmedStreamUrls.delete(streamUrl);
    });
  }

  async function preloadNextTrackStream() {
    if (!state.queue || state.queueIndex < 0) return;
    const nextTrack = state.queue[state.queueIndex + 1];
    if (!nextTrack || nextTrack.isCached || nextTrack.platform === 'local' || isStaticTikTokTrack(nextTrack)) return;
    const curQuality = localStorage.getItem('ailu_audio_quality') || 'medium';
    if (nextTrack._preloadedStreamUrl && nextTrack._preloadedStreamQuality === curQuality) {
      warmUpNextAudioBuffer(nextTrack._preloadedStreamUrl);
      return;
    }
    try {
      const resolvedId = nextTrack.resolvedYtId || nextTrack.id;
      const qQuality = encodeURIComponent(curQuality);
      const qFallback = encodeURIComponent(nextTrack.searchQuery || ((nextTrack.artist ? nextTrack.artist + ' - ' : '') + (nextTrack.title || '')));
      const isAiluStream = localStorage.getItem('ailu_library_streaming') === '1' ? '&ailuStream=1' : '';
      const fetchUrl = `http://127.0.0.1:${state.serverPort}/api/stream-info?id=${encodeURIComponent(resolvedId || '')}&url=${encodeURIComponent(nextTrack.url || '')}&platform=${encodeURIComponent(nextTrack.platform || 'ytmusic')}&title=${encodeURIComponent(nextTrack.title || '')}&artist=${encodeURIComponent(nextTrack.artist || '')}&duration=${encodeURIComponent(nextTrack.duration || 0)}&q=${qFallback}&quality=${qQuality}${isAiluStream}&prefetch=1`;
      const res = await fetch(fetchUrl);
      const data = await res.json();
      if (data && data.success && data.streamUrl) {
        if (data.isLocal) {
          nextTrack.isCached = true;
          if (nextTrack.id) cachedTrackIds.add(cleanTrackId(nextTrack.id));
        }
        nextTrack._preloadedStreamUrl = data.streamUrl;
        nextTrack._preloadedAt = Date.now();
        nextTrack._preloadedStreamQuality = curQuality;
        if (data.resolvedId && /^[a-zA-Z0-9_-]{11}$/.test(data.resolvedId)) {
          nextTrack.resolvedYtId = data.resolvedId;
        }
        warmUpNextAudioBuffer(data.streamUrl);
      }
    } catch (_) {}
  }

  function prefetchUpcomingQueueStreams() {
    if (!state.queue || state.queueIndex < 0) return;
    preloadNextTrackStream();
    const secondNext = state.queue[state.queueIndex + 2];
    if (secondNext && !secondNext._preloadedStreamUrl && secondNext.platform !== 'local' && !isStaticTikTokTrack(secondNext)) {
      if (typeof enqueueStreamPrefetch === 'function') {
        enqueueStreamPrefetch(secondNext);
      }
    }
  }

  let cfTailAudio = null;
  let cfTailTimer = null;
  function stopCrossfadeTail() {
    if (cfTailTimer) { clearInterval(cfTailTimer); cfTailTimer = null; }
    if (cfTailAudio) {
      try { cfTailAudio.pause(); cfTailAudio.removeAttribute('src'); cfTailAudio.load(); } catch (_) {}
    }
  }
  function startCrossfadeTailFromCurrent(fadeSec) {
    if (!el.nativeAudio || !el.nativeAudio.src || el.nativeAudio.paused) return;
    const src = el.nativeAudio.src;
    if (src.startsWith('blob:')) return;
    stopCrossfadeTail();
    if (!cfTailAudio) {
      cfTailAudio = new Audio();
      cfTailAudio.crossOrigin = 'anonymous';
    }
    if (audioEngine && typeof audioEngine.connectTailAudioElement === 'function') {
      audioEngine.connectTailAudioElement(cfTailAudio);
    }
    const startVol = state.isMuted ? 0 : Math.max(0, Math.min(1, state.volume * state.volume * (state.audioSettings?.volume || 1)));
    if (startVol <= 0.01) return;
    try {
      cfTailAudio.src = src;
      cfTailAudio.playbackRate = el.nativeAudio.playbackRate || 1;
      cfTailAudio.currentTime = el.nativeAudio.currentTime || 0;
      cfTailAudio.volume = startVol;
      if (currentAudioOutputDeviceId && currentAudioOutputDeviceId !== 'default' && typeof cfTailAudio.setSinkId === 'function') {
        cfTailAudio.setSinkId(currentAudioOutputDeviceId).catch(() => {});
      }
      const prevAudio = el.nativeAudio;
      cfTailAudio.play().then(() => {
        try {
          if (prevAudio && prevAudio.src === src && !prevAudio.paused) {
            prevAudio.pause();
          }
        } catch (_) {}
      }).catch(() => {});
      const t0 = performance.now();
      const durMs = Math.max(500, fadeSec * 1000);
      cfTailTimer = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / durMs);
        cfTailAudio.volume = Math.max(0, startVol * Math.cos(p * Math.PI * 0.5));
        if (p >= 1) stopCrossfadeTail();
      }, 40);
    } catch (_) {
      stopCrossfadeTail();
    }
  }

  function saveLastPlaybackState() {
    if (!state.currentTrack) return;
    try {
      localStorage.setItem('ailu_last_playback_state', JSON.stringify({
        track: state.currentTrack,
        currentTime: (el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0,
        queue: (state.queue || []).slice(0, 40),
        queueIndex: state.queueIndex
      }));
    } catch (_) {}
  }

  async function playTrack(track, queueList = null, startIndex = -1, context = null) {
    if (track) {
      track._retryCount = 0;
      track._gaveUp = false;
      track.isUnavailable = false;
      delete track._unavailNotice;
      delete track._errorRetryStage;
      if (typeof removeFailedTrack === 'function') {
        removeFailedTrack(track);
      }
      if (!(Number(track.duration) > 0)) {
        track._hadNoDurationOnImport = true;
      }
      repairTikTokTrack(track);
    }
    const isLocalUrl = track && track._preloadedStreamUrl && (track._preloadedStreamUrl.includes('/api/local-track') || track._preloadedStreamUrl.startsWith('file:'));
    if (track && !isLocalUrl && (!track._preloadedAt || (Date.now() - track._preloadedAt > 180000))) {
      delete track._preloadedStreamUrl;
      delete track._preloadedStreamQuality;
      delete track._preloadedAt;
    }
    if (track && !track._errorRetryStage) track._errorRetryStage = 0;
    if (track && track.artist) track.artist = stripYoutubeTopic(track.artist);
    if (track && track._preloadedStreamUrl && !String(track._preloadedStreamUrl).startsWith('http')) {
      delete track._preloadedStreamUrl;
      delete track._preloadedStreamQuality;
    }
    preloadedTrack10sFired = false;
    lastDisplayedSec = -1;
    lastDisplayedDur = -1;
    if (typeof lastTimeupdateSec !== 'undefined') lastTimeupdateSec = -1;
    if (syncState && syncState.active) {
      const overlay = document.getElementById('sync-mode-overlay');
      if (!overlay || overlay.classList.contains('hidden')) {
        syncState.active = false;
      } else {
        return;
      }
    }
    applyTrackRenames(track);
    if (typeof queueList === "number") { startIndex = queueList; queueList = state.queue; }
    if (!track || !el.nativeAudio) return;
    smoothFadeToken++;
    isPauseFading = false;
    if (audioEngine && audioEngine.ctx && audioEngine.ctx.state !== 'running') {
      audioEngine.ctx.resume().catch(() => {});
    }
    const selectedQuality = localStorage.getItem('ailu_audio_quality') || 'medium';
    if (track._preloadedStreamQuality && track._preloadedStreamQuality !== selectedQuality) {
      delete track._preloadedStreamUrl;
      delete track._preloadedStreamQuality;
    }
    prioritizeTrackStream(track);
    state.isLoadingTrack = true;
    resetLevelWatcher();
    vizPrev = null;
    if (state.currentTrack && state.currentTrack.id !== track.id && !navigatingBack) pushPlayHistory(state.currentTrack);

    if (!state._isNaturalEnding && state.myWaveActive && state.currentTrack && !isSameTrack(state.currentTrack, track)) {
      const curId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(state.currentTrack) : '') || state.currentTrack.id;
      if (state._skipRecordedFor !== curId) {
        const cur = (el.nativeAudio && typeof el.nativeAudio.currentTime === 'number') ? el.nativeAudio.currentTime : 0;
        if (cur < 12 && typeof recordWaveSkip === 'function') {
          recordWaveSkip(state.currentTrack);
        }
      }
    }
    state._skipRecordedFor = null;

    if (el.nativeAudio && !crossfadeFadeInPending) {
      try {
        if (!el.nativeAudio.paused) el.nativeAudio.pause();
        el.nativeAudio.currentTime = 0;
      } catch (_) {}
    }

    if (context !== 'album') currentAlbumPlayRunId++;
    state._streamRecoverCount = 0;
    if (context === 'album' || context === 'playlist' || context === 'favorites' || context === 'search' || context === 'history' || context === 'artist' || (track && track.platform === 'local')) {
      state.isRadioQueue = false;
      state.myWaveActive = false;
    }
    crossfadeTriggered = false;
    state.nextTrackPrefetched = false;
    initAudioContext();
    if (audioEngine && audioEngine.ctx && audioEngine.ctx.state !== 'running') {
      audioEngine.ctx.resume().catch(() => {});
    }
    el.nativeAudio.preload = 'auto';

    try { if (el.nativeAudio && !el.nativeAudio.paused && !crossfadeFadeInPending) el.nativeAudio.pause(); } catch (_) {}

    if (hlsInstance) {
      try { hlsInstance.destroy(); } catch (e) {}
      hlsInstance = null;
    }

    state.isPlaying = false;
    updatePlayPauseButton(false, true);
    sendStateToServer();

    state.isLoadingLyrics = true;
    state.lyricsLoaded = false;
    if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();

    if (el.lyricsContainer) el.lyricsContainer.scrollTop = 0;
    if (typeof lyricsScrollRaf !== 'undefined' && lyricsScrollRaf) {
      cancelAnimationFrame(lyricsScrollRaf);
      lyricsScrollRaf = 0;
    }
    state.lastActiveLyricIdx = -1;
    state.forceLyricsScroll = true;
    state.forceSnapLyrics = true;

    if (el.timeCurrent) el.timeCurrent.textContent = '0:00';
    if (el.tvkTimeCurrent) el.tvkTimeCurrent.textContent = '0:00';
    if (el.timeDuration) el.timeDuration.textContent = formatDuration(track.duration || 0);
    if (el.tvkTimeDuration) el.tvkTimeDuration.textContent = formatDuration(track.duration || 0);
    if (el.tvkSeekSlider) el.tvkSeekSlider.value = 0;
    scrubPrevKnobX = null;
    scrubProgress = 0;
    if (!el.progressEl || !el.progressEl.isConnected) {
      el.progressEl = document.getElementById('scrubber-track');
    }
    if (!el.scrubberCanvas || !el.scrubberCanvas.isConnected) {
      el.scrubberCanvas = document.getElementById('squiggly-canvas');
    }
    if (!el.ccPlayhead || !el.ccPlayhead.isConnected) {
      el.ccPlayhead = document.getElementById('cc-playhead');
    }
    if (typeof refreshCachedSpinners === 'function') refreshCachedSpinners();

    const isCachedOrLocal = isTrackLocallyCached(track);
    if (isCachedOrLocal) track.isCached = true;

    if (!isCachedOrLocal && !track._preloadedStreamUrl && track.platform !== 'local') {
      if (el.trackLoadingOverlay) {
        if (el.trackLoadingTitle) el.trackLoadingTitle.textContent = track.title || 'loading track...';
        if (el.trackLoadingSub) el.trackLoadingSub.textContent = track.artist ? `${track.artist} • buffering stream` : 'buffering audio stream';
        el.trackLoadingOverlay.classList.remove('hidden');
      }
    } else {
      if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
    }

    state.loadToken++;
    const currentToken = state.loadToken;
    if (track) {
      track._gaveUp = false;
      track._retryCount = 0;
    }

    if (state.currentAbortController) {
      state.currentAbortController.abort();
    }
    state.currentAbortController = new AbortController();
    const signal = state.currentAbortController.signal;
    let didTimeoutAbort = false;
    const fetchAbortTimeout = setTimeout(() => {
      didTimeoutAbort = true;
      try { state.currentAbortController?.abort(); } catch (_) {}
    }, 22000);

    state.audioDurationStale = true;
    state.currentTrack = track;
    emitPluginEvent('trackchange', track);
    if (context !== null) state.currentTrackContext = context;
    if (startIndex !== -1) state.currentTrackIndexInContext = startIndex;
    else if (state.queueIndex >= 0) state.currentTrackIndexInContext = state.queueIndex;
    if (typeof updateTopMomentPin === 'function') updateTopMomentPin();

    const isAutoplayContext = typeof autoplayEnabled === 'function' && autoplayEnabled() &&
      !state.isShuffle &&
      (context === 'search' || context === 'history' || context === 'favorites');

    const isFreshQueue = Boolean(queueList && queueList !== state.queue && context !== 'queue' && (!track || !track._isAutoplay));
    if (isFreshQueue) {
      if (isAutoplayContext) {
        state.queue = [track];
        state.queueIndex = 0;
        state._autoplayPool = [];
        state._autoplayAnchorSeeds = null;
      } else {
        state.queue = [...queueList];
        if (startIndex >= 0 && startIndex < state.queue.length && isSameTrack(state.queue[startIndex], track)) {
          state.queueIndex = startIndex;
        } else {
          state.queueIndex = state.queue.findIndex(t => isSameTrack(t, track));
        }
        if (state.queueIndex === -1) {
          state.queue.unshift(track);
          state.queueIndex = 0;
        }
      }
      state.queueHistory = [state.queueIndex];
    } else {
      let existingIndex = -1;
      if (queueList === state.queue && startIndex >= 0 && startIndex < state.queue.length) {
        existingIndex = startIndex;
      } else if (startIndex >= 0 && startIndex < state.queue.length && isSameTrack(state.queue[startIndex], track)) {
        existingIndex = startIndex;
      } else if (state.queueIndex >= 0 && state.queueIndex < state.queue.length && isSameTrack(state.queue[state.queueIndex], track)) {
        existingIndex = state.queueIndex;
      } else {
        existingIndex = state.queue.findIndex(t => isSameTrack(t, track));
      }
      if (existingIndex === -1) {
        state.queue.push(track);
        state.queueIndex = state.queue.length - 1;
      } else {
        state.queueIndex = existingIndex;
      }
      recordPlayedIndex(state.queueIndex);
    }
    if (isFreshQueue || !state._shufflePlayedIndices || !state._shufflePlayedIds) {
      state._shufflePlayedIndices = new Set();
      state._shufflePlayedIds = new Set();
    }
    if (state.queueIndex >= 0) state._shufflePlayedIndices.add(state.queueIndex);
    const curCanIdForShuffle = getTrackCanonicalId(track);
    if (curCanIdForShuffle) state._shufflePlayedIds.add(curCanIdForShuffle);

    if (track && !track._isAutoplay) {
      if (isFreshQueue || isAutoplayContext) {
        state._autoplayPool = [];
      }
      const seeds = [{
        artist: track.artist || '',
        title: track.title || '',
        id: track.id || '',
        weight: 3
      }];
      const otherTracks = (state.queue || []).filter(t => t && !t._isAutoplay && !isSameTrack(t, track));
      for (const t of otherTracks.slice(0, 2)) {
        seeds.push({
          artist: t.artist || '',
          title: t.title || '',
          id: t.id || '',
          weight: 3
        });
      }
      state._autoplayAnchorSeeds = seeds;
    }
    updateQueueBadge();
    if (state.currentView === 'queue') renderQueueView();

    track.playedAt = Date.now();
    state.history = state.history.filter(t => !isSameTrack(t, track));
    state.history.unshift(track);
    if (state.history.length > 100) state.history.pop();
    updateHistoryBadge();
    if (state.currentView === 'history') renderHistoryView();

    updateNowPlayingUI(track);
    updatePlayPauseButton(false, true);

    let postAudioTasksScheduled = false;
    const schedulePostAudioTasks = () => {
      if (postAudioTasksScheduled) return;
      postAudioTasksScheduled = true;
      setTimeout(() => {
        if (currentToken !== state.loadToken) return;
        try { saveLastPlaybackState(); } catch (_) {}
        try { localStorage.setItem('devsize_history', JSON.stringify(state.history)); } catch (_) {}
        if (!track.thumbnail && track.platform !== 'local') {
          fetch(`http://127.0.0.1:${state.serverPort}/api/track-cover?artist=${encodeURIComponent(track.artist || '')}&title=${encodeURIComponent(track.title || '')}`)
            .then(r => r.ok ? r.json() : null)
            .then(d => {
              if (d && d.cover) {
                track.thumbnail = d.cover;
                if (!state.currentTrack || state.currentTrack === track || state.currentTrack.id === track.id) {
                  updateNowPlayingUI(track);
                }
              }
            })
            .catch(() => {});
        }
        loadSyncedLyrics(track.title, track.artist, currentToken);
        if (state.isRadioQueue && state.queue.length - 1 - state.queueIndex <= 3) ensureInfiniteWaveQueue();
        if (typeof autoplayEnabled === 'function' && autoplayEnabled()) ensureAutoplayBuffer();
      }, 40);
    };

    try {
      if ((track.isCached && track.id) || isStaticTikTokTrack(track) || (track.id && cachedTrackIds.has(cleanTrackId(track.id)))) {
        track.isCached = true;
        repairTikTokTrack(track);
        const clean = cleanTrackId(track.id);
        const localStreamUrl = `http://127.0.0.1:${state.serverPort}/api/local-track?id=${encodeURIComponent(clean)}`;
        if (currentToken !== state.loadToken) return;
        if (hlsInstance) {
          try { hlsInstance.destroy(); } catch (_) {}
          hlsInstance = null;
        }
        if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
        el.nativeAudio.src = localStreamUrl;
        playSmooth();
        schedulePostAudioTasks();
        applyAudioSettings();
        return;
      }

      if (track.platform === 'local') {
        const streamUrl = track.url || (track.path ? (track.path.startsWith('file:') ? track.path : 'file://' + encodeURI(track.path).replace(/#/g, '%23').replace(/\?/g, '%3F')) : `http://127.0.0.1:${state.serverPort}/api/library-file?id=${encodeURIComponent(track.id)}`);
        if (currentToken !== state.loadToken) return;
        if (hlsInstance) {
          try { hlsInstance.destroy(); } catch (_) {}
          hlsInstance = null;
        }
        if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
        el.nativeAudio.src = streamUrl;
        playSmooth();
        schedulePostAudioTasks();
        applyAudioSettings();
        return;
      }

      const curQualityForFastPath = localStorage.getItem('ailu_audio_quality') || 'medium';
      const PRELOAD_TTL_MS = 45 * 60 * 1000;
      const isPreloadFresh = !track._preloadedAt || (Date.now() - track._preloadedAt) < PRELOAD_TTL_MS;
      const isPreloadQualityMatch = !track._preloadedStreamQuality || track._preloadedStreamQuality === curQualityForFastPath;
      if (track._preloadedStreamUrl && (!isPreloadFresh || !isPreloadQualityMatch)) {
        delete track._preloadedStreamUrl;
        delete track._preloadedAt;
        delete track._preloadedStreamQuality;
      }
      if (track._preloadedStreamUrl && !(track._errorRetryStage > 0)) {
        const preloadedUrl = track._preloadedStreamUrl;
        delete track._preloadedStreamUrl;
        delete track._preloadedAt;
        delete track._preloadedStreamQuality;
        if (currentToken !== state.loadToken) return;
        if (hlsInstance) {
          try { hlsInstance.destroy(); } catch (_) {}
          hlsInstance = null;
        }
        if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
        el.nativeAudio.preload = 'auto';
        const onNativeAudioErrorOnce = () => {
          if (track) {
            delete track._preloadedStreamUrl;
            delete track._preloadedAt;
          }
          const cur = track || state.currentTrack;
          const canRecover = cur && !cur._gaveUp && cur.platform !== 'local' && ((cur._retryCount || 0) <= 2 || (state._streamRecoverCount || 0) < 2);
          if (canRecover) return;
          state.isLoadingTrack = false;
          state.isPlaying = false;
          updatePlayPauseButton(false, false);
          if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
          showToast('Could not load audio stream', 'error');
        };
        el.nativeAudio.addEventListener('error', onNativeAudioErrorOnce, { once: true });
        if (preloadedUrl.includes('.m3u8') && window.Hls && Hls.isSupported()) {
          hlsInstance = new Hls({ enableWorker: true, lowLatencyMode: true, maxBufferLength: 10, maxMaxBufferLength: 20, maxBufferSize: 4 * 1024 * 1024 });
          hlsInstance.on(Hls.Events.ERROR, (_, errData) => {
            if (errData && errData.fatal) {
              if (errData.type === Hls.ErrorTypes.NETWORK_ERROR) {
                hlsInstance._netRetries = (hlsInstance._netRetries || 0) + 1;
                if (hlsInstance._netRetries <= 3) hlsInstance.startLoad();
                else {
                  hlsInstance.destroy();
                  hlsInstance = null;
                  if (typeof recoverCurrentStream === 'function') recoverCurrentStream(el.nativeAudio?.currentTime || 0);
                }
              }
              else if (errData.type === Hls.ErrorTypes.MEDIA_ERROR) hlsInstance.recoverMediaError();
            }
          });
          hlsInstance.loadSource(preloadedUrl);
          hlsInstance.attachMedia(el.nativeAudio);
          hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
            if (currentToken === state.loadToken) {
              playSmooth();
              schedulePostAudioTasks();
            }
          });
        } else {
          if (preloadAudioEl && preloadedUrl && preloadAudioEl.src !== preloadedUrl) { try { preloadAudioEl.removeAttribute('src'); preloadAudioEl.load(); } catch (_) {} }
          el.nativeAudio.src = preloadedUrl;
          playSmooth();
          schedulePostAudioTasks();
        }
        applyAudioSettings();
        return;
      }

      if (typeof clearQueuedStreamPrefetch === 'function') clearQueuedStreamPrefetch();

      let resolvedUrl = track.url;
      let resolvedId = track.resolvedYtId || track.id;

      const qQuality = encodeURIComponent(localStorage.getItem('ailu_audio_quality') || 'medium');
      const qSearch = encodeURIComponent(track.searchQuery || ((track.artist ? track.artist + ' - ' : '') + track.title));
      const isAiluStream = localStorage.getItem('ailu_library_streaming') === '1' ? '&ailuStream=1' : '';
      const streamInfoUrl = `http://127.0.0.1:${state.serverPort}/api/stream-info?url=${encodeURIComponent(resolvedUrl || '')}&id=${encodeURIComponent(resolvedId || '')}&platform=${(state.platform === 'soundcloud' && (!track.url || !track.url.includes('youtube.com'))) ? 'soundcloud' : (track.platform || state.platform || 'ytmusic')}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&duration=${encodeURIComponent(track.duration || 0)}&thumbnail=${encodeURIComponent(track.thumbnail || '')}&quality=${qQuality}&q=${qSearch}${isAiluStream}`;
      let res;
      try {
        res = await fetch(streamInfoUrl, { signal });
      } catch (fetchErr) {
        if (fetchErr instanceof TypeError) {
          await new Promise(r => setTimeout(r, 600));
          res = await fetch(streamInfoUrl, { signal });
        } else {
          throw fetchErr;
        }
      }
      const data = await res.json();

      if (currentToken !== state.loadToken) return;
      if (data && data.sourceMeta) {
        track._sourceMeta = data.sourceMeta;
      }
      if (data && data.isLocal) {
        track.isCached = true;
        if (track.id) cachedTrackIds.add(cleanTrackId(track.id));
      }

      if (!data || !data.success || !data.streamUrl) {
        if (!navigator.onLine) {
          showToast('Offline: this track is not available in local cache');
          throw new Error('Offline: track not cached locally');
        }
        throw new Error((data && data.error) || 'Failed to extract audio stream');
      }

      if (!isStaticTikTokTrack(track) && data.resolvedId && /^[a-zA-Z0-9_-]{11}$/.test(data.resolvedId)) {
        const prevTrackId = track.id;
        track.resolvedYtId = data.resolvedId;
        track.id = data.resolvedId;

        try {
          const pinnedList = safeJson('ailu_sidebar_pinned_tracks', []);
          if (Array.isArray(pinnedList) && pinnedList.length > 0) {
            let updated = false;
            const isTarget = t => (prevTrackId && t.id === prevTrackId) ||
                                  isSameTrack(t, track) ||
                                  (t.title && track.title && typeof getTrackNormalizedKey === 'function' &&
                                   getTrackNormalizedKey(t.artist, t.title) === getTrackNormalizedKey(track.artist, track.title));
            if (state.currentTrackContext === 'sidebar-pinned' || pinnedList.some(isTarget)) {
              pinnedList.forEach(item => {
                if (isTarget(item)) {
                  item.id = data.resolvedId;
                  updated = true;
                }
              });
              if (updated) {
                localStorage.setItem('ailu_sidebar_pinned_tracks', JSON.stringify(pinnedList.slice(0, 50)));
              }
            }
          }
        } catch (_) {}
      }

      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }

      el.nativeAudio.preload = 'auto';

      const onNativeAudioErrorOnce = () => {
        const cur = track || state.currentTrack;
        const canRecover = cur && !cur._gaveUp && cur.platform !== 'local' && ((cur._retryCount || 0) <= 2 || (state._streamRecoverCount || 0) < 2);
        if (canRecover) return;
        state.isLoadingTrack = false;
        state.isPlaying = false;
        updatePlayPauseButton(false, false);
        if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
        showToast('Could not load audio stream', 'error');
      };
      el.nativeAudio.addEventListener('error', onNativeAudioErrorOnce, { once: true });

      if (data.isHls && window.Hls && Hls.isSupported()) {
        hlsInstance = new Hls({ enableWorker: true, lowLatencyMode: true, maxBufferLength: 10, maxMaxBufferLength: 20, maxBufferSize: 4 * 1024 * 1024 });
        hlsInstance.on(Hls.Events.ERROR, (_, errData) => {
          if (errData && errData.fatal) {
            if (errData.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hlsInstance._netRetries = (hlsInstance._netRetries || 0) + 1;
              if (hlsInstance._netRetries <= 3) hlsInstance.startLoad();
              else { hlsInstance.destroy(); hlsInstance = null; }
            }
            else if (errData.type === Hls.ErrorTypes.MEDIA_ERROR) hlsInstance.recoverMediaError();
          }
        });
        hlsInstance.loadSource(data.streamUrl);
        hlsInstance.attachMedia(el.nativeAudio);
        hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
          if (currentToken === state.loadToken) {
            playSmooth();
