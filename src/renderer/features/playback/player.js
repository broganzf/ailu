import { app } from '../../runtime/app-context.js';


function warmUpNextAudioBuffer(streamUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || streamUrl.includes('.m3u8')) return;
    if (app.vars.warmedStreamUrls.has(streamUrl)) return;
    app.vars.warmedStreamUrls.add(streamUrl);
    if (app.vars.warmedStreamUrls.size > 40) {
      app.vars.warmedStreamUrls.delete(app.vars.warmedStreamUrls.values().next().value);
    }
    fetch(streamUrl, { headers: { 'Range': 'bytes=0-262143' } }).catch(() => {
      app.vars.warmedStreamUrls.delete(streamUrl);
    });
  }

async function preloadNextTrackStream() {
    if (!app.vars.state.queue || app.vars.state.queueIndex < 0) return;
    const nextTrack = app.vars.state.queue[app.vars.state.queueIndex + 1];
    if (!nextTrack || nextTrack.isCached || nextTrack.platform === 'local' || app.vars.isStaticTikTokTrack(nextTrack)) return;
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
      const fetchUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/stream-info?id=${encodeURIComponent(resolvedId || '')}&url=${encodeURIComponent(nextTrack.url || '')}&platform=${encodeURIComponent(nextTrack.platform || 'ytmusic')}&title=${encodeURIComponent(nextTrack.title || '')}&artist=${encodeURIComponent(nextTrack.artist || '')}&duration=${encodeURIComponent(nextTrack.duration || 0)}&q=${qFallback}&quality=${qQuality}${isAiluStream}&prefetch=1`;
      const res = await fetch(fetchUrl);
      const data = await res.json();
      if (data && data.success && data.streamUrl) {
        if (data.isLocal) {
          nextTrack.isCached = true;
          if (nextTrack.id) app.vars.cachedTrackIds.add(app.vars.cleanTrackId(nextTrack.id));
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
    if (!app.vars.state.queue || app.vars.state.queueIndex < 0) return;
    preloadNextTrackStream();
    const secondNext = app.vars.state.queue[app.vars.state.queueIndex + 2];
    if (secondNext && !secondNext._preloadedStreamUrl && secondNext.platform !== 'local' && !app.vars.isStaticTikTokTrack(secondNext)) {
      if (typeof app.fn.enqueueStreamPrefetch === 'function') {
        app.fn.enqueueStreamPrefetch(secondNext);
      }
    }
  }

function stopCrossfadeTail() {
    if (app.vars.cfTailTimer) { clearInterval(app.vars.cfTailTimer); app.vars.cfTailTimer = null; }
    if (app.vars.cfTailAudio) {
      try { app.vars.cfTailAudio.pause(); app.vars.cfTailAudio.removeAttribute('src'); app.vars.cfTailAudio.load(); } catch (_) {}
    }
  }

function startCrossfadeTailFromCurrent(fadeSec) {
    if (!app.vars.el.nativeAudio || !app.vars.el.nativeAudio.src || app.vars.el.nativeAudio.paused) return;
    const src = app.vars.el.nativeAudio.src;
    if (src.startsWith('blob:')) return;
    stopCrossfadeTail();
    if (!app.vars.cfTailAudio) {
      app.vars.cfTailAudio = new Audio();
      app.vars.cfTailAudio.crossOrigin = 'anonymous';
    }
    if (app.vars.audioEngine && typeof app.vars.audioEngine.connectTailAudioElement === 'function') {
      app.vars.audioEngine.connectTailAudioElement(app.vars.cfTailAudio);
    }
    const startVol = app.vars.state.isMuted ? 0 : Math.max(0, Math.min(1, app.vars.state.volume * app.vars.state.volume * (app.vars.state.audioSettings?.volume || 1)));
    if (startVol <= 0.01) return;
    try {
      app.vars.cfTailAudio.src = src;
      app.vars.cfTailAudio.playbackRate = app.vars.el.nativeAudio.playbackRate || 1;
      app.vars.cfTailAudio.currentTime = app.vars.el.nativeAudio.currentTime || 0;
      app.vars.cfTailAudio.volume = startVol;
      if (app.vars.currentAudioOutputDeviceId && app.vars.currentAudioOutputDeviceId !== 'default' && typeof app.vars.cfTailAudio.setSinkId === 'function') {
        app.vars.cfTailAudio.setSinkId(app.vars.currentAudioOutputDeviceId).catch(() => {});
      }
      const prevAudio = app.vars.el.nativeAudio;
      app.vars.cfTailAudio.play().then(() => {
        try {
          if (prevAudio && prevAudio.src === src && !prevAudio.paused) {
            prevAudio.pause();
          }
        } catch (_) {}
      }).catch(() => {});
      const t0 = performance.now();
      const durMs = Math.max(500, fadeSec * 1000);
      app.vars.cfTailTimer = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / durMs);
        app.vars.cfTailAudio.volume = Math.max(0, startVol * Math.cos(p * Math.PI * 0.5));
        if (p >= 1) stopCrossfadeTail();
      }, 40);
    } catch (_) {
      stopCrossfadeTail();
    }
  }

function saveLastPlaybackState() {
    if (!app.vars.state.currentTrack) return;
    try {
      localStorage.setItem('ailu_last_playback_state', JSON.stringify({
        track: app.vars.state.currentTrack,
        currentTime: (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0,
        queue: (app.vars.state.queue || []).slice(0, 40),
        queueIndex: app.vars.state.queueIndex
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
      if (typeof app.fn.removeFailedTrack === 'function') {
        app.fn.removeFailedTrack(track);
      }
      if (!(Number(track.duration) > 0)) {
        track._hadNoDurationOnImport = true;
      }
      app.vars.repairTikTokTrack(track);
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
    app.vars.preloadedTrack10sFired = false;
    app.vars.lastDisplayedSec = -1;
    app.vars.lastDisplayedDur = -1;
    if (typeof app.vars.lastTimeupdateSec !== 'undefined') app.vars.lastTimeupdateSec = -1;
    if (app.vars.syncState && app.vars.syncState.active) {
      const overlay = document.getElementById('sync-mode-overlay');
      if (!overlay || overlay.classList.contains('hidden')) {
        app.vars.syncState.active = false;
      } else {
        return;
      }
    }
    app.fn.applyTrackRenames(track);
    if (typeof queueList === "number") { startIndex = queueList; queueList = app.vars.state.queue; }
    if (!track || !app.vars.el.nativeAudio) return;
    app.vars.smoothFadeToken++;
    app.vars.isPauseFading = false;
    if (app.vars.audioEngine && app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.state !== 'running') {
      app.vars.audioEngine.ctx.resume().catch(() => {});
    }
    const selectedQuality = localStorage.getItem('ailu_audio_quality') || 'medium';
    if (track._preloadedStreamQuality && track._preloadedStreamQuality !== selectedQuality) {
      delete track._preloadedStreamUrl;
      delete track._preloadedStreamQuality;
    }
    app.fn.prioritizeTrackStream(track);
    app.vars.state.isLoadingTrack = true;
    app.fn.resetLevelWatcher();
    app.vars.vizPrev = null;
    if (app.vars.state.currentTrack && app.vars.state.currentTrack.id !== track.id && !app.vars.navigatingBack) app.fn.pushPlayHistory(app.vars.state.currentTrack);

    if (!app.vars.state._isNaturalEnding && app.vars.state.myWaveActive && app.vars.state.currentTrack && !app.fn.isSameTrack(app.vars.state.currentTrack, track)) {
      const curId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '') || app.vars.state.currentTrack.id;
      if (app.vars.state._skipRecordedFor !== curId) {
        const cur = (app.vars.el.nativeAudio && typeof app.vars.el.nativeAudio.currentTime === 'number') ? app.vars.el.nativeAudio.currentTime : 0;
        if (cur < 12 && typeof app.fn.recordWaveSkip === 'function') {
          app.fn.recordWaveSkip(app.vars.state.currentTrack);
        }
      }
    }
    app.vars.state._skipRecordedFor = null;

    if (app.vars.el.nativeAudio && !app.vars.crossfadeFadeInPending) {
      try {
        if (!app.vars.el.nativeAudio.paused) app.vars.el.nativeAudio.pause();
        app.vars.el.nativeAudio.currentTime = 0;
      } catch (_) {}
    }

    if (context !== 'album') app.vars.currentAlbumPlayRunId++;
    app.vars.state._streamRecoverCount = 0;
    if (context === 'album' || context === 'playlist' || context === 'favorites' || context === 'search' || context === 'history' || context === 'artist' || (track && track.platform === 'local')) {
      app.vars.state.isRadioQueue = false;
      app.vars.state.myWaveActive = false;
    }
    app.vars.crossfadeTriggered = false;
    app.vars.state.nextTrackPrefetched = false;
    app.fn.initAudioContext();
    if (app.vars.audioEngine && app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.state !== 'running') {
      app.vars.audioEngine.ctx.resume().catch(() => {});
    }
    app.vars.el.nativeAudio.preload = 'auto';

    try { if (app.vars.el.nativeAudio && !app.vars.el.nativeAudio.paused && !app.vars.crossfadeFadeInPending) app.vars.el.nativeAudio.pause(); } catch (_) {}

    if (app.vars.hlsInstance) {
      try { app.vars.hlsInstance.destroy(); } catch (e) {}
      app.vars.hlsInstance = null;
    }

    app.vars.state.isPlaying = false;
    app.fn.updatePlayPauseButton(false, true);
    app.fn.sendStateToServer();

    app.vars.state.isLoadingLyrics = true;
    app.vars.state.lyricsLoaded = false;
    if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();

    if (app.vars.el.lyricsContainer) app.vars.el.lyricsContainer.scrollTop = 0;
    if (typeof app.vars.lyricsScrollRaf !== 'undefined' && app.vars.lyricsScrollRaf) {
      cancelAnimationFrame(app.vars.lyricsScrollRaf);
      app.vars.lyricsScrollRaf = 0;
    }
    app.vars.state.lastActiveLyricIdx = -1;
    app.vars.state.forceLyricsScroll = true;
    app.vars.state.forceSnapLyrics = true;

    if (app.vars.el.timeCurrent) app.vars.el.timeCurrent.textContent = '0:00';
    if (app.vars.el.tvkTimeCurrent) app.vars.el.tvkTimeCurrent.textContent = '0:00';
    if (app.vars.el.timeDuration) app.vars.el.timeDuration.textContent = app.fn.formatDuration(track.duration || 0);
    if (app.vars.el.tvkTimeDuration) app.vars.el.tvkTimeDuration.textContent = app.fn.formatDuration(track.duration || 0);
    if (app.vars.el.tvkSeekSlider) app.vars.el.tvkSeekSlider.value = 0;
    app.vars.scrubPrevKnobX = null;
    app.vars.scrubProgress = 0;
    if (!app.vars.el.progressEl || !app.vars.el.progressEl.isConnected) {
      app.vars.el.progressEl = document.getElementById('scrubber-track');
    }
    if (!app.vars.el.scrubberCanvas || !app.vars.el.scrubberCanvas.isConnected) {
      app.vars.el.scrubberCanvas = document.getElementById('squiggly-canvas');
    }
    if (!app.vars.el.ccPlayhead || !app.vars.el.ccPlayhead.isConnected) {
      app.vars.el.ccPlayhead = document.getElementById('cc-playhead');
    }
    if (typeof app.fn.refreshCachedSpinners === 'function') app.fn.refreshCachedSpinners();

    const isCachedOrLocal = app.fn.isTrackLocallyCached(track);
    if (isCachedOrLocal) track.isCached = true;

    if (!isCachedOrLocal && !track._preloadedStreamUrl && track.platform !== 'local') {
      if (app.vars.el.trackLoadingOverlay) {
        if (app.vars.el.trackLoadingTitle) app.vars.el.trackLoadingTitle.textContent = track.title || 'loading track...';
        if (app.vars.el.trackLoadingSub) app.vars.el.trackLoadingSub.textContent = track.artist ? `${track.artist} • buffering stream` : 'buffering audio stream';
        app.vars.el.trackLoadingOverlay.classList.remove('hidden');
      }
    } else {
      if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
    }

    app.vars.state.loadToken++;
    const currentToken = app.vars.state.loadToken;
    if (track) {
      track._gaveUp = false;
      track._retryCount = 0;
    }

    if (app.vars.state.currentAbortController) {
      app.vars.state.currentAbortController.abort();
    }
    app.vars.state.currentAbortController = new AbortController();
    const signal = app.vars.state.currentAbortController.signal;
    let didTimeoutAbort = false;
    const fetchAbortTimeout = setTimeout(() => {
      didTimeoutAbort = true;
      try { app.vars.state.currentAbortController?.abort(); } catch (_) {}
    }, 22000);

    app.vars.state.audioDurationStale = true;
    app.vars.state.currentTrack = track;
    app.fn.emitPluginEvent('trackchange', track);
    if (context !== null) app.vars.state.currentTrackContext = context;
    if (startIndex !== -1) app.vars.state.currentTrackIndexInContext = startIndex;
    else if (app.vars.state.queueIndex >= 0) app.vars.state.currentTrackIndexInContext = app.vars.state.queueIndex;
    if (typeof app.fn.updateTopMomentPin === 'function') app.fn.updateTopMomentPin();

    const isAutoplayContext = typeof app.fn.autoplayEnabled === 'function' && app.fn.autoplayEnabled() &&
      !app.vars.state.isShuffle &&
      (context === 'search' || context === 'history');

    const isFreshQueue = Boolean(queueList && queueList !== app.vars.state.queue && context !== 'queue' && (!track || !track._isAutoplay));
    if (isFreshQueue) {
      if (isAutoplayContext) {
        app.vars.state.queue = [track];
        app.vars.state.queueIndex = 0;
        app.vars.state._autoplayPool = [];
        app.vars.state._autoplayAnchorSeeds = null;
      } else {
        app.vars.state.queue = [...queueList];
        if (startIndex >= 0 && startIndex < app.vars.state.queue.length && app.fn.isSameTrack(app.vars.state.queue[startIndex], track)) {
          app.vars.state.queueIndex = startIndex;
        } else {
          app.vars.state.queueIndex = app.vars.state.queue.findIndex(t => app.fn.isSameTrack(t, track));
        }
        if (app.vars.state.queueIndex === -1) {
          app.vars.state.queue.unshift(track);
          app.vars.state.queueIndex = 0;
        }
      }
      app.vars.state.queueHistory = [app.vars.state.queueIndex];
    } else {
      let existingIndex = -1;
      if (queueList === app.vars.state.queue && startIndex >= 0 && startIndex < app.vars.state.queue.length) {
        existingIndex = startIndex;
      } else if (startIndex >= 0 && startIndex < app.vars.state.queue.length && app.fn.isSameTrack(app.vars.state.queue[startIndex], track)) {
        existingIndex = startIndex;
      } else if (app.vars.state.queueIndex >= 0 && app.vars.state.queueIndex < app.vars.state.queue.length && app.fn.isSameTrack(app.vars.state.queue[app.vars.state.queueIndex], track)) {
        existingIndex = app.vars.state.queueIndex;
      } else {
        existingIndex = app.vars.state.queue.findIndex(t => app.fn.isSameTrack(t, track));
      }
      if (existingIndex === -1) {
        app.vars.state.queue.push(track);
        app.vars.state.queueIndex = app.vars.state.queue.length - 1;
      } else {
        app.vars.state.queueIndex = existingIndex;
      }
      app.fn.recordPlayedIndex(app.vars.state.queueIndex);
    }
    if (isFreshQueue || !app.vars.state._shufflePlayedIndices || !app.vars.state._shufflePlayedIds) {
      app.vars.state._shufflePlayedIndices = new Set();
      app.vars.state._shufflePlayedIds = new Set();
    }
    if (app.vars.state.queueIndex >= 0) app.vars.state._shufflePlayedIndices.add(app.vars.state.queueIndex);
    const curCanIdForShuffle = app.fn.getTrackCanonicalId(track);
    if (curCanIdForShuffle) app.vars.state._shufflePlayedIds.add(curCanIdForShuffle);

    if (track && !track._isAutoplay) {
      if (isFreshQueue || isAutoplayContext) {
        app.vars.state._autoplayPool = [];
      }
      const seeds = [{
        artist: track.artist || '',
        title: track.title || '',
        id: track.id || '',
        weight: 3
      }];
      const otherTracks = (app.vars.state.queue || []).filter(t => t && !t._isAutoplay && !app.fn.isSameTrack(t, track));
      for (const t of otherTracks.slice(0, 2)) {
        seeds.push({
          artist: t.artist || '',
          title: t.title || '',
          id: t.id || '',
          weight: 3
        });
      }
      app.vars.state._autoplayAnchorSeeds = seeds;
    }
    app.fn.updateQueueBadge();
    if (app.vars.state.currentView === 'queue') app.fn.renderQueueView();

    track.playedAt = Date.now();
    app.vars.state.history = app.vars.state.history.filter(t => !app.fn.isSameTrack(t, track));
    app.vars.state.history.unshift(track);
    if (app.vars.state.history.length > 100) app.vars.state.history.pop();
    app.fn.updateHistoryBadge();
    if (app.vars.state.currentView === 'history') app.fn.renderHistoryView();

    app.fn.updateNowPlayingUI(track);
    app.fn.updatePlayPauseButton(false, true);

    let postAudioTasksScheduled = false;
    const schedulePostAudioTasks = () => {
      if (postAudioTasksScheduled) return;
      postAudioTasksScheduled = true;
      setTimeout(() => {
        if (currentToken !== app.vars.state.loadToken) return;
        try { saveLastPlaybackState(); } catch (_) {}
        try { localStorage.setItem('devsize_history', JSON.stringify(app.vars.state.history)); } catch (_) {}
        if (!track.thumbnail && track.platform !== 'local') {
          fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/track-cover?artist=${encodeURIComponent(track.artist || '')}&title=${encodeURIComponent(track.title || '')}`)
            .then(r => r.ok ? r.json() : null)
            .then(d => {
              if (d && d.cover) {
                track.thumbnail = d.cover;
                if (!app.vars.state.currentTrack || app.vars.state.currentTrack === track || app.vars.state.currentTrack.id === track.id) {
                  app.fn.updateNowPlayingUI(track);
                }
              }
            })
            .catch(() => {});
        }
        app.fn.loadSyncedLyrics(track.title, track.artist, currentToken);
        if (app.vars.state.isRadioQueue && app.vars.state.queue.length - 1 - app.vars.state.queueIndex <= 3) app.fn.ensureInfiniteWaveQueue();
        if (typeof app.fn.autoplayEnabled === 'function' && app.fn.autoplayEnabled()) app.fn.ensureAutoplayBuffer();
      }, 40);
    };

    try {
      if ((track.isCached && track.id) || app.vars.isStaticTikTokTrack(track) || (track.id && app.vars.cachedTrackIds.has(app.vars.cleanTrackId(track.id)))) {
        track.isCached = true;
        app.vars.repairTikTokTrack(track);
        const clean = app.vars.cleanTrackId(track.id);
        const localStreamUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/local-track?id=${encodeURIComponent(clean)}`;
        if (currentToken !== app.vars.state.loadToken) return;
        if (app.vars.hlsInstance) {
          try { app.vars.hlsInstance.destroy(); } catch (_) {}
          app.vars.hlsInstance = null;
        }
        if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
        app.vars.el.nativeAudio.src = localStreamUrl;
        app.fn.playSmooth();
        schedulePostAudioTasks();
        app.fn.applyAudioSettings();
        return;
      }

      if (track.platform === 'local') {
        const streamUrl = track.url || (track.path ? (track.path.startsWith('file:') ? track.path : 'file://' + encodeURI(track.path).replace(/#/g, '%23').replace(/\?/g, '%3F')) : `http://127.0.0.1:${app.vars.state.serverPort}/api/library-file?id=${encodeURIComponent(track.id)}`);
        if (currentToken !== app.vars.state.loadToken) return;
        if (app.vars.hlsInstance) {
          try { app.vars.hlsInstance.destroy(); } catch (_) {}
          app.vars.hlsInstance = null;
        }
        if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
        app.vars.el.nativeAudio.src = streamUrl;
        app.fn.playSmooth();
        schedulePostAudioTasks();
        app.fn.applyAudioSettings();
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
        if (currentToken !== app.vars.state.loadToken) return;
        if (app.vars.hlsInstance) {
          try { app.vars.hlsInstance.destroy(); } catch (_) {}
          app.vars.hlsInstance = null;
        }
        if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
        app.vars.el.nativeAudio.preload = 'auto';
        const onNativeAudioErrorOnce = () => {
          if (track) {
            delete track._preloadedStreamUrl;
            delete track._preloadedAt;
          }
          const cur = track || app.vars.state.currentTrack;
          const canRecover = cur && !cur._gaveUp && cur.platform !== 'local' && ((cur._retryCount || 0) <= 2 || (app.vars.state._streamRecoverCount || 0) < 2);
          if (canRecover) return;
          app.vars.state.isLoadingTrack = false;
          app.vars.state.isPlaying = false;
          app.fn.updatePlayPauseButton(false, false);
          if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
          app.vars.showToast('Could not load audio stream', 'error');
        };
        app.vars.el.nativeAudio.addEventListener('error', onNativeAudioErrorOnce, { once: true });
        if (preloadedUrl.includes('.m3u8') && !window.Hls && typeof window.ensureHlsLoaded === 'function') {
          await window.ensureHlsLoaded();
        }
        if (preloadedUrl.includes('.m3u8') && window.Hls && Hls.isSupported()) {
          app.vars.hlsInstance = new Hls({ enableWorker: true, lowLatencyMode: true, maxBufferLength: 10, maxMaxBufferLength: 20, maxBufferSize: 4 * 1024 * 1024 });
          app.vars.hlsInstance.on(Hls.Events.ERROR, (_, errData) => {
            if (errData && errData.fatal) {
              if (errData.type === Hls.ErrorTypes.NETWORK_ERROR) {
                app.vars.hlsInstance._netRetries = (app.vars.hlsInstance._netRetries || 0) + 1;
                if (app.vars.hlsInstance._netRetries <= 3) app.vars.hlsInstance.startLoad();
                else {
                  app.vars.hlsInstance.destroy();
                  app.vars.hlsInstance = null;
                  if (typeof app.fn.recoverCurrentStream === 'function') app.fn.recoverCurrentStream(app.vars.el.nativeAudio?.currentTime || 0);
                }
              }
              else if (errData.type === Hls.ErrorTypes.MEDIA_ERROR) app.vars.hlsInstance.recoverMediaError();
            }
          });
          app.vars.hlsInstance.loadSource(preloadedUrl);
          app.vars.hlsInstance.attachMedia(app.vars.el.nativeAudio);
          app.vars.hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
            if (currentToken === app.vars.state.loadToken) {
              app.fn.playSmooth();
              schedulePostAudioTasks();
            }
          });
        } else {
          if (app.vars.preloadAudioEl && preloadedUrl && app.vars.preloadAudioEl.src !== preloadedUrl) { try { app.vars.preloadAudioEl.removeAttribute('src'); app.vars.preloadAudioEl.load(); } catch (_) {} }
          app.vars.el.nativeAudio.src = preloadedUrl;
          app.fn.playSmooth();
          schedulePostAudioTasks();
        }
        app.fn.applyAudioSettings();
        return;
      }

      if (typeof app.fn.clearQueuedStreamPrefetch === 'function') app.fn.clearQueuedStreamPrefetch();

      let resolvedUrl = track.url;
      let resolvedId = track.resolvedYtId || track.id;

      const qQuality = encodeURIComponent(localStorage.getItem('ailu_audio_quality') || 'medium');
      const qSearch = encodeURIComponent(track.searchQuery || ((track.artist ? track.artist + ' - ' : '') + track.title));
      const isAiluStream = localStorage.getItem('ailu_library_streaming') === '1' ? '&ailuStream=1' : '';
      const rawTimeout = parseInt(localStorage.getItem('ailu_stream_timeout') || '12', 10);
      const qTimeout = Number.isFinite(rawTimeout) ? Math.min(30, Math.max(5, rawTimeout)) : 12;
      const streamInfoUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/stream-info?url=${encodeURIComponent(resolvedUrl || '')}&id=${encodeURIComponent(resolvedId || '')}&platform=${(app.vars.state.platform === 'soundcloud' && (!track.url || !track.url.includes('youtube.com'))) ? 'soundcloud' : (track.platform || app.vars.state.platform || 'ytmusic')}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&duration=${encodeURIComponent(track.duration || 0)}&thumbnail=${encodeURIComponent(track.thumbnail || '')}&quality=${qQuality}&q=${qSearch}${isAiluStream}&timeout=${qTimeout}`;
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
      let data = await res.json();

      if (currentToken !== app.vars.state.loadToken) return;

      if ((!data || !data.success || !data.streamUrl) && navigator.onLine && app.vars.state.serverPort) {
        try {
          const stRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tools/status`);
          const st = stRes.ok ? await stRes.json() : null;
          if (st && !st.ytdlp) {
            fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tools/install`, { method: 'POST' }).catch(() => {});
            app.vars.showToast('Finishing audio engine setup — starting playback shortly...', 'info');
            for (let attempt = 0; attempt < 15; attempt++) {
              if (currentToken !== app.vars.state.loadToken || signal.aborted) return;
              await new Promise(r => setTimeout(r, 1000));
              const pollRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tools/status`).catch(() => null);
              const poll = pollRes && pollRes.ok ? await pollRes.json().catch(() => null) : null;
              if (poll && poll.ytdlp) {
                const retryRes = await fetch(streamInfoUrl, { signal });
                data = await retryRes.json();
                break;
              }
            }
          }
        } catch (_) {}
      }

      if (currentToken !== app.vars.state.loadToken) return;
      if (data && data.sourceMeta) {
        track._sourceMeta = data.sourceMeta;
      }
      if (data && data.isLocal) {
        track.isCached = true;
        if (track.id) app.vars.cachedTrackIds.add(app.vars.cleanTrackId(track.id));
      }

      if (!data || !data.success || !data.streamUrl) {
        if (!navigator.onLine) {
          app.vars.showToast('Offline: this track is not available in local cache');
          throw new Error('Offline: track not cached locally');
        }
        throw new Error((data && data.error) || 'Failed to extract audio stream');
      }

      if (!app.vars.isStaticTikTokTrack(track) && data.resolvedId && /^[a-zA-Z0-9_-]{11}$/.test(data.resolvedId)) {
        const prevTrackId = track.id;
        track.resolvedYtId = data.resolvedId;
        track.id = data.resolvedId;

        try {
          const pinnedList = app.fn.safeJson('ailu_sidebar_pinned_tracks', []);
          if (Array.isArray(pinnedList) && pinnedList.length > 0) {
            let updated = false;
            const isTarget = t => (prevTrackId && t.id === prevTrackId) ||
                                  app.fn.isSameTrack(t, track) ||
                                  (t.title && track.title && typeof app.fn.getTrackNormalizedKey === 'function' &&
                                   app.fn.getTrackNormalizedKey(t.artist, t.title) === app.fn.getTrackNormalizedKey(track.artist, track.title));
            if (app.vars.state.currentTrackContext === 'sidebar-pinned' || pinnedList.some(isTarget)) {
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

      if (app.vars.hlsInstance) {
        app.vars.hlsInstance.destroy();
        app.vars.hlsInstance = null;
      }

      app.vars.el.nativeAudio.preload = 'auto';

      const onNativeAudioErrorOnce = () => {
        const cur = track || app.vars.state.currentTrack;
        const canRecover = cur && !cur._gaveUp && cur.platform !== 'local' && ((cur._retryCount || 0) <= 2 || (app.vars.state._streamRecoverCount || 0) < 2);
        if (canRecover) return;
        app.vars.state.isLoadingTrack = false;
        app.vars.state.isPlaying = false;
        app.fn.updatePlayPauseButton(false, false);
        if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
        app.vars.showToast('Could not load audio stream', 'error');
      };
      app.vars.el.nativeAudio.addEventListener('error', onNativeAudioErrorOnce, { once: true });

      if (data.isHls && !window.Hls && typeof window.ensureHlsLoaded === 'function') {
        await window.ensureHlsLoaded();
      }
      if (data.isHls && window.Hls && Hls.isSupported()) {
        app.vars.hlsInstance = new Hls({ enableWorker: true, lowLatencyMode: true, maxBufferLength: 10, maxMaxBufferLength: 20, maxBufferSize: 4 * 1024 * 1024 });
        app.vars.hlsInstance.on(Hls.Events.ERROR, (_, errData) => {
          if (errData && errData.fatal) {
            if (errData.type === Hls.ErrorTypes.NETWORK_ERROR) {
              app.vars.hlsInstance._netRetries = (app.vars.hlsInstance._netRetries || 0) + 1;
              if (app.vars.hlsInstance._netRetries <= 3) app.vars.hlsInstance.startLoad();
              else { app.vars.hlsInstance.destroy(); app.vars.hlsInstance = null; }
            }
            else if (errData.type === Hls.ErrorTypes.MEDIA_ERROR) app.vars.hlsInstance.recoverMediaError();
          }
        });
        app.vars.hlsInstance.loadSource(data.streamUrl);
        app.vars.hlsInstance.attachMedia(app.vars.el.nativeAudio);
        app.vars.hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
          if (currentToken === app.vars.state.loadToken) {
            app.fn.playSmooth();

            schedulePostAudioTasks();
          }
        });
      } else {
        if (app.vars.preloadAudioEl && track._preloadedStreamUrl && app.vars.preloadAudioEl.src !== track._preloadedStreamUrl) { try { app.vars.preloadAudioEl.removeAttribute('src'); app.vars.preloadAudioEl.load(); } catch (_) {} }
        app.vars.el.nativeAudio.src = data.streamUrl;
        app.fn.playSmooth();
        schedulePostAudioTasks();
      }

      app.fn.applyAudioSettings();
    } catch (err) {
      app.vars.state.isLoadingTrack = false;
      if (err.name === 'AbortError' && !didTimeoutAbort) return;
      if (currentToken === app.vars.state.loadToken) {
        console.warn('Track playback notice:', err);
        app.vars.state.isPlaying = false;
        app.fn.updatePlayPauseButton(false, false);
        if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
        app.vars.showToast(didTimeoutAbort ? 'Stream request timed out' : (err.message || 'Could not load audio stream'), 'error');
      }
    } finally {
      clearTimeout(fetchAbortTimeout);
    }
  }

export function register() {
  app.fn.warmUpNextAudioBuffer = warmUpNextAudioBuffer;
  app.fn.prefetchUpcomingQueueStreams = prefetchUpcomingQueueStreams;
  app.fn.stopCrossfadeTail = stopCrossfadeTail;
  app.fn.startCrossfadeTailFromCurrent = startCrossfadeTailFromCurrent;
  app.fn.saveLastPlaybackState = saveLastPlaybackState;
  app.fn.playTrack = playTrack;
}

export async function init() {

}
