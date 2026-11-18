// app-part-14.js - Ailu renderer application
      }
    } else {
      if (state.queue && state.queueIndex < state.queue.length - 1) {
        prefetchUpcomingQueueStreams();
      }
    }
  }

  function prepareAutoplay() {
    if (!autoplayEnabled() || !state.currentTrack) return null;
    const key = getTrackCanonicalId(state.currentTrack) + '|' + state.queue.length;
    if (state._autoplayKey === key && state._autoplayPromise) return state._autoplayPromise;
    state._autoplayKey = key;
    state._autoplayPromise = buildAutoplayCandidates().catch(() => []);
    return state._autoplayPromise;
  }

  function maybePrepareAutoplay() {
    if (!autoplayEnabled() || state.isRadioQueue || state.isShuffle || state.isRepeat) return;
    if (!state.currentTrack || !Array.isArray(state.queue) || state.queue.length === 0) return;
    ensureAutoplayBuffer();
    if (state.queueIndex + 1 < state.queue.length) return;
    prepareAutoplay();
  }

  async function startAutoplay() {
    const pending = prepareAutoplay();
    if (!pending) return false;
    const found = await Promise.race([pending, new Promise(r => setTimeout(() => r(null), 4000))]);
    if (!Array.isArray(found) || found.length === 0) return false;
    const startIdx = state.queue.length;
    state.queue.push(...found);
    state.isRadioQueue = true;
    state._autoplayPromise = null;
    state._autoplayKey = '';
    if (typeof updateQueueBadge === 'function') updateQueueBadge();
    state.queueIndex = startIdx;
    recordPlayedIndex(startIdx);
    playTrack(state.queue[startIdx]);
    showToast('Autoplay: similar tracks');
    return true;
  }

  let _isSkippingNext = false;
  async function playNext() {
    if (_isSkippingNext) return;
    if (syncState && syncState.active) return;
    if (state.queue.length === 0) return;
    _isSkippingNext = true;

    try {
      if (!state._isNaturalEnding && state.myWaveActive && state.currentTrack) {
        const cur = (el.nativeAudio && typeof el.nativeAudio.currentTime === 'number') ? el.nativeAudio.currentTime : 0;
        if (cur < 12 && typeof recordWaveSkip === 'function') {
          recordWaveSkip(state.currentTrack);
          state._skipRecordedFor = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(state.currentTrack) : '') || state.currentTrack.id;
        }
      }

      if (state.isRadioQueue && state.queueIndex + 1 >= state.queue.length) {
        await ensureInfiniteWaveQueue(true);
        if (state.queueIndex + 1 < state.queue.length) {
          let nextIdx = state.queueIndex + 1;
          while (nextIdx < state.queue.length && (isTrackBlocked(state.queue[nextIdx]) || isArtistBlocked(state.queue[nextIdx]?.artist))) {
            nextIdx++;
          }
          if (nextIdx < state.queue.length) {
            state.queueIndex = nextIdx;
            recordPlayedIndex(nextIdx);
            playTrack(state.queue[nextIdx], state.queue, nextIdx, state.currentTrackContext);
            return;
          }
        }
      }

      if (!state.isRadioQueue && !state.isShuffle && state.queueIndex + 1 >= state.queue.length && autoplayEnabled()) {
        if (await startAutoplay()) return;
      }

      if (state.isShuffle) {
        const provider = shuffleProvider;
        let nextIdx = -1;
        if (provider) {
          try {
            const pick = await provider.fn({
              queue: state.queue.slice(),
              queueIndex: state.queueIndex,
              context: state.currentTrackContext,
              current: state.currentTrack
            });
            if (pick) nextIdx = state.queue.findIndex(track => isSameTrack(track, pick));
            if (nextIdx >= 0 && (isTrackBlocked(state.queue[nextIdx]) || isArtistBlocked(state.queue[nextIdx]?.artist))) {
              nextIdx = -1;
            }
          } catch (e) {
            reportPluginError(provider.file, e);
          }
        }
        if (state.queue.length === 0) return;
        if (nextIdx < 0) {
          const eligible = state.queue.map((track, index) => index)
            .filter(index => !isTrackBlocked(state.queue[index]) && !isArtistBlocked(state.queue[index]?.artist));
          if (eligible.length === 0) return;
          if (!state._shufflePlayedIndices) state._shufflePlayedIndices = new Set();
          if (!state._shufflePlayedIds) state._shufflePlayedIds = new Set();
          if (state.queueIndex >= 0) state._shufflePlayedIndices.add(state.queueIndex);
          if (state.currentTrack) {
            const curCid = getTrackCanonicalId(state.currentTrack);
            if (curCid) state._shufflePlayedIds.add(curCid);
          }
          let pool = eligible.filter(index => {
            if (state._shufflePlayedIndices.has(index)) return false;
            const cid = getTrackCanonicalId(state.queue[index]);
            if (cid && state._shufflePlayedIds.has(cid)) return false;
            return true;
          });
          if (pool.length === 0) {
            state._shufflePlayedIndices.clear();
            state._shufflePlayedIds.clear();
            pool = eligible.length > 1 ? eligible.filter(index => index !== state.queueIndex) : eligible;
          }
          nextIdx = pool[Math.floor(Math.random() * pool.length)];
          state._shufflePlayedIndices.add(nextIdx);
          const nextCid = getTrackCanonicalId(state.queue[nextIdx]);
          if (nextCid) state._shufflePlayedIds.add(nextCid);
        }
        state.queueIndex = nextIdx;
        recordPlayedIndex(nextIdx);
        playTrack(state.queue[nextIdx], state.queue, nextIdx, state.currentTrackContext);
        return;
      }

      let nextIdx = state.queueIndex + 1;
      let attempts = 0;
      while (attempts < state.queue.length) {
        if (nextIdx >= state.queue.length) {
          if (state.myWaveActive && typeof extendMyWaveQueue === 'function') {
            extendMyWaveQueue().then(added => {
              if (added && state.queueIndex + 1 < state.queue.length) {
                playNext();
              }
            });
            return;
          }
          nextIdx = 0;
        }
        const candidate = state.queue[nextIdx];
        if (candidate && (isTrackBlocked(candidate) || isArtistBlocked(candidate.artist))) {
          nextIdx++;
          attempts++;
          continue;
        }
        break;
      }
      state.queueIndex = nextIdx;
      recordPlayedIndex(nextIdx);
      playTrack(state.queue[nextIdx], state.queue, nextIdx, state.currentTrackContext);

      if (state.myWaveActive && state.queueIndex >= state.queue.length - 3 && typeof extendMyWaveQueue === 'function') {
        extendMyWaveQueue();
      }
    } finally {
      setTimeout(() => { _isSkippingNext = false; }, 320);
    }
  }

  function playPrev() {
    if (syncState && syncState.active) return;
    if (el.nativeAudio && el.nativeAudio.currentTime > 3) {
      el.nativeAudio.currentTime = 0;
      return;
    }
    {
      const h = state.playHistory || [];
      if (h.length) {
        const prev = h.pop();
        navigatingBack = true;
        try { playTrack(prev); } finally { navigatingBack = false; }
        const prevIdx = state.queue.findIndex(t => t.id === prev.id || isSameTrack(t, prev));
        if (prevIdx !== -1) state.queueIndex = prevIdx;
        return;
      }
    }
    if (state.queue.length === 0) return;

    const h = state.queueHistory;
    if (h.length > 1) {
      h.pop();
      const prevIdx = h[h.length - 1];
      if (prevIdx >= 0 && prevIdx < state.queue.length) {
        state.queueIndex = prevIdx;
        playTrack(state.queue[prevIdx]);
        return;
      }
      h.push(state.queueIndex);
    }

    let prevIdx = state.queueIndex - 1;
    if (prevIdx < 0) prevIdx = state.queue.length - 1;
    state.queueIndex = prevIdx;
    state.queueHistory = [prevIdx];
    playTrack(state.queue[prevIdx]);
  }

  if (el.nativeAudio) {
    el.nativeAudio.addEventListener('volumechange', () => {
      if (!el.nativeAudio) return;
      const extMuted = !!el.nativeAudio.muted;
      const extVol = Math.round(el.nativeAudio.volume * 100) / 100;
      

      

      if (audioEngine && Number.isFinite(audioEngine.appliedElementVolume) &&
          Math.abs(el.nativeAudio.volume - audioEngine.appliedElementVolume) < 0.005) return;
      if (extMuted !== state.isMuted || (!extMuted && Math.abs(extVol - state.volume * state.volume) > 0.015)) {
        state.isMuted = extMuted;
        if (!extMuted) state.volume = Math.sqrt(extVol);
        if (el.volumeSlider) el.volumeSlider.value = String(state.volume);
        if (el.volumeIcon) el.volumeIcon.classList.toggle('hidden', state.isMuted);
        if (el.volumeMutedIcon) el.volumeMutedIcon.classList.toggle('hidden', !state.isMuted);
        persistVolumeState();
        if (audioEngine) {
          audioEngine.volume = state.volume;
          audioEngine.isMuted = state.isMuted;
        }
      }
    });

    activeStreamRecovery = null;
    function recoverCurrentStream(resumePos = 0) {
      if (syncState && syncState.active) return Promise.resolve();
      const token = state.loadToken;
      if (activeStreamRecovery && activeStreamRecovery.token === token) return activeStreamRecovery.promise;
      const promise = recoverCurrentStreamOnce(resumePos, token).finally(() => {
        if (activeStreamRecovery && activeStreamRecovery.promise === promise) activeStreamRecovery = null;
      });
      activeStreamRecovery = { token, promise };
      return promise;
    }

    let lastStreamErrorToastTime = 0;

    async function recoverCurrentStreamOnce(resumePos, myToken) {
      if (syncState && syncState.active) return;
      if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
      const cur = state.currentTrack;
      if (!cur || cur._gaveUp) {
        updatePlayPauseButton(false, false);
        setPlayPauseState(false, false);
        return;
      }
      if (cur.platform === 'local') {
        updatePlayPauseButton(false, false);
        showToast('File missing from library', 'error');
        return;
      }

      let d = null;
      cur._retryCount = (cur._retryCount || 0) + 1;
      if (cur._retryCount > 2) {
        cur._gaveUp = true;
        cur._unavailNotice = true;
        recordFailedTrack(cur);
        state.isLoadingTrack = false;
        state.isPlaying = false;
        document.body.classList.remove('is-playing');
        updatePlayPauseButton(false, false);
        setPlayPauseState(false, false);
        window.__ailuLogError?.('ERROR', `Stream failed [stage=${cur._retryCount}] id=${cur.id || ''} title="${cur.title || ''}" mediaErr=${el.nativeAudio?.error?.code || 'none'} src=${(el.nativeAudio?.getAttribute('src') || '').slice(0, 120)} apiErr=${d?.error || 'none'}`);
        try {
          if (el.nativeAudio) {
            el.nativeAudio.pause();
            el.nativeAudio.removeAttribute('src');
          }
        } catch (_) {}
        const now = Date.now();
        if (now - lastStreamErrorToastTime > 5000) {
          lastStreamErrorToastTime = now;
          showToast('Could not load audio stream', 'error');
        }
        return;
      }

      delete cur._preloadedStreamUrl;
      state.isLoadingTrack = true;

      try {
        const qQuality = encodeURIComponent(localStorage.getItem('ailu_audio_quality') || 'medium');
        const qSearch = encodeURIComponent(cur.searchQuery || ((cur.artist ? cur.artist + ' - ' : '') + (cur.title || '')));
        const isAiluStream = localStorage.getItem('ailu_library_streaming') === '1' ? '&ailuStream=1' : '';
        const forceYtDlpParam = (cur._retryCount >= 2) ? '&forceYtDlp=1' : '';
        const retryTimeoutMs = (cur._retryCount >= 2) ? 25000 : 12000;
        const retryUrl = `http://127.0.0.1:${state.serverPort}/api/stream-info?url=${encodeURIComponent(cur.url || '')}&id=${encodeURIComponent(cur.id || '')}&platform=${encodeURIComponent(cur.platform || state.platform)}&title=${encodeURIComponent(cur.title || '')}&artist=${encodeURIComponent(cur.artist || '')}&duration=${encodeURIComponent(cur.duration || 0)}&quality=${qQuality}&q=${qSearch}${forceYtDlpParam}${isAiluStream}&bust=${Date.now()}`;
        const r = await fetch(retryUrl, { signal: AbortSignal.timeout(retryTimeoutMs) });
        d = await r.json();
        if (myToken !== state.loadToken) return;
        if (d && d.success && d.streamUrl) {
          cur._preloadedStreamUrl = d.streamUrl;
          if (hlsInstance) {
            try { hlsInstance.destroy(); } catch (_) {}
            hlsInstance = null;
          }
          try { el.nativeAudio.pause(); } catch (_) {}
          const restoreSeek = () => {
            if (resumePos > 1 && Number.isFinite(resumePos) && el.nativeAudio) {
              try { el.nativeAudio.currentTime = resumePos; } catch (_) {}
            }
          };
          if (d.isHls && window.Hls && Hls.isSupported()) {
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
            hlsInstance.loadSource(d.streamUrl);
            hlsInstance.attachMedia(el.nativeAudio);
            hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
              if (myToken === state.loadToken) {
                restoreSeek();
                playSmooth();
              }
            });
          } else {
            el.nativeAudio.src = d.streamUrl;
            restoreSeek();
            playSmooth();
          }
          return;
        }
      } catch (_) {}

      cur._gaveUp = true;
      cur._unavailNotice = true;
      recordFailedTrack(cur);
      state.isLoadingTrack = false;
      state.isPlaying = false;
      document.body.classList.remove('is-playing');
      updatePlayPauseButton(false, false);
      setPlayPauseState(false, false);
      window.__ailuLogError?.('ERROR', `Stream failed [stage=${cur._retryCount}] id=${cur.id || ''} title="${cur.title || ''}" mediaErr=${el.nativeAudio?.error?.code || 'none'} src=${(el.nativeAudio?.getAttribute('src') || '').slice(0, 120)} apiErr=${d?.error || 'none'}`);
      try {
        if (el.nativeAudio) {
          el.nativeAudio.pause();
          el.nativeAudio.removeAttribute('src');
        }
      } catch (_) {}
      const now = Date.now();
      if (now - lastStreamErrorToastTime > 5000) {
        lastStreamErrorToastTime = now;
        showToast('Could not load audio stream', 'error');
      }
    }

    let playbackStallTimer = null;
    function clearPlaybackStallTimer() {
      if (playbackStallTimer) clearTimeout(playbackStallTimer);
      playbackStallTimer = null;
    }
    function watchPlaybackStall() {
      if (syncState && syncState.active) return;
      clearPlaybackStallTimer();
      const token = state.loadToken;
      const stallPos = (el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0;
      playbackStallTimer = setTimeout(() => {
        playbackStallTimer = null;
        if (syncState && syncState.active) return;
        if (token !== state.loadToken) return;
        if (state.isLoadingTrack) {
          recoverCurrentStream((el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0);
          return;
        }
        if (!el.nativeAudio || el.nativeAudio.paused || el.nativeAudio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
        if (Math.abs((el.nativeAudio.currentTime || 0) - stallPos) > 0.5) return;
        recoverCurrentStream(el.nativeAudio.currentTime || 0);
      }, 12000);
    }

    el.nativeAudio.addEventListener('error', () => {
      if (!el.nativeAudio.getAttribute('src') || !state.currentTrack || state.currentTrack._gaveUp) return;
      clearPlaybackStallTimer();
      const pos = (el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0;
      recoverCurrentStream(pos);
    });

    el.nativeAudio.addEventListener('waiting', () => {
      updatePlayPauseButton(state.isPlaying, true);
      if (!el.nativeAudio.paused) watchPlaybackStall();
    });

    el.nativeAudio.addEventListener('stalled', () => {
      if (!el.nativeAudio.paused) watchPlaybackStall();
    });

    function prefetchNextQueueTrack() {
      prefetchUpcomingQueueStreams();
    }

    el.nativeAudio.addEventListener('playing', () => {
      state.isLoadingTrack = false;
      clearPlaybackStallTimer();
      state.isPlaying = true;
      state.consecutivePlayFailures = 0;
      if (state.currentTrack) state.currentTrack._retryCount = 0;
      preloadedTrack10sFired = true;
      applyAudioSettings();
      prefetchUpcomingQueueStreams();
      document.body.classList.add('is-playing');
      updatePlayPauseButton(true, false);
    });

    el.nativeAudio.addEventListener('canplay', () => {
      applyAudioSettings();
      updatePlayPauseButton(state.isPlaying, false);
    });

    el.nativeAudio.addEventListener('loadstart', () => {
      state.audioDurationStale = true;
    });

    el.nativeAudio.addEventListener('loadedmetadata', () => {
      state.audioDurationStale = false;
      applyAudioSettings();
      try {
        const tr = getTrackTrim(state.currentTrack);
        if (tr && Number.isFinite(tr.end) && tr.end > (tr.start || 0) + 1.5 && el.nativeAudio.currentTime < tr.start) {
          el.nativeAudio.currentTime = tr.start;
        }
      } catch (_) {}
      const audio = el.nativeAudio;
      const metaDur = (state.currentTrack && Number.isFinite(state.currentTrack.duration) && state.currentTrack.duration > 0) ? state.currentTrack.duration : 0;
      const audioDur = (audio && Number.isFinite(audio.duration) && audio.duration > 1) ? audio.duration : 0;
      if (state.currentTrack && audioDur > 1 && isTrackDurationCompatible(metaDur, audioDur)) {
        const newDur = Math.round(audioDur);
        state.currentTrack.duration = newDur;
        const tid = state.currentTrack.id;
        if (Array.isArray(state.queue)) {
          state.queue.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
        }
        if (Array.isArray(state.playlists)) {
          state.playlists.forEach((p) => {
            if (p && Array.isArray(p.tracks)) {
              p.tracks.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
            }
          });
        }
      }
      const d = formatDuration(getReliableTrackDuration());
      if (el.timeDuration) el.timeDuration.textContent = d;
      if (el.tvkTimeDuration) el.tvkTimeDuration.textContent = d;
      if (typeof updateTopMomentPin === 'function') updateTopMomentPin();
    });

    el.nativeAudio.addEventListener('play', () => {
      try { onLastFmTrackStart(state.currentTrack); } catch (_) {}
      try {
        const tr = getTrackTrim(state.currentTrack);
        if (tr && Number.isFinite(tr.end) && tr.end > (tr.start || 0) + 1.5 && el.nativeAudio.currentTime < tr.start) {
          el.nativeAudio.currentTime = tr.start;
        }
      } catch (_) {}
      emitPluginEvent('play');
      if (!hasNotifiedMediaKeysActive) {
        hasNotifiedMediaKeysActive = true;
        if (window.electronAPI && window.electronAPI.mediaKeysActive) {
          window.electronAPI.mediaKeysActive();
        }
      }
      updatePlayPauseButton(true, false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
      }
      if (!state.isPlaying) {
        state.isPlaying = true;
        document.body.classList.add('is-playing');
        if (el.coverContainer && state.vfx.vinylSpin) el.coverContainer.classList.add('spinning');
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
        }
        sendDiscordRpcUpdate(state.currentTrack, true);
        sendStateToServer();
        updateMediaSession();
      }
      updateMediaPositionState();
      if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
      hasDrawnPausedFrame = false;
      if (!animationFrameId) startVisualizers();
      if (audioEngine) {
        if (audioEngine.resumeAudioContext) audioEngine.resumeAudioContext();
        audioEngine._applyMasterVolume();
      }
      if (crossfadeFadeInPending) {
        crossfadeFadeInPending = false;
        const X = parseInt(localStorage.getItem('ailu_crossfade') || '0', 10);
        if (X > 0 && audioEngine) audioEngine.fadeIn(X);
      }
      if (typeof m3cStart === 'function') m3cStart();
    });

    el.nativeAudio.addEventListener('pause', () => {
      if (state.isLoadingTrack || activeStreamRecovery) return;
      clearPlaybackStallTimer();
      isPauseFading = false;
      emitPluginEvent('pause');
      updatePlayPauseButton(false, false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
      }
      if (state.isPlaying) {
        state.isPlaying = false;
        document.body.classList.remove('is-playing');
        if (el.coverContainer) el.coverContainer.classList.remove('spinning');
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
        }
        sendDiscordRpcUpdate(null, false);
        sendStateToServer();
        updateMediaSession();
      }
      updateMediaPositionState();
      if (audioEngine) {
        if (audioEngine.suspendAudioContextDebounced) audioEngine.suspendAudioContextDebounced(5000);
        if (audioEngine.setAnalyserEnabled) audioEngine.setAnalyserEnabled(false);
      }
      if (typeof applyM3Cover === 'function') applyM3Cover();
    });

    function getReliableTrackDuration() {
      const audio = el.nativeAudio;
      if (!state.audioDurationStale && audio && Number.isFinite(audio.duration) && audio.duration > 1) {
        return audio.duration;
      }
      const ct = state.currentTrack;
      const metaDur = (ct && Number.isFinite(ct.duration) && ct.duration > 0)
        ? ct.duration
        : ((ct && Number.isFinite(ct.durationMs) && ct.durationMs > 0)
            ? ct.durationMs / 1000
            : ((ct && Number.isFinite(ct.duration_ms) && ct.duration_ms > 0)
                ? ct.duration_ms / 1000
                : 0));
      return metaDur > 0 ? metaDur : 0;
    }

    function isTrackDurationCompatible() {
      return true;
    }

    el.nativeAudio.addEventListener('ended', () => {
      if (state.isLoadingTrack) return;
      updatePlayPauseButton(false, false);
      if (state.sleepTimer && state.sleepTimer.mode === 'end') {
        state.sleepTimer = null;
        updateSleepTimerUI();
        return;
      }
      if (audioEngine) {
        if (audioEngine.suspendAudioContextDebounced) audioEngine.suspendAudioContextDebounced(5000);
        if (audioEngine.setAnalyserEnabled) audioEngine.setAnalyserEnabled(false);
      }
      if (syncState && syncState.active) {
        pauseSmooth();
        return;
      }
      if (state.isRepeat) {
        el.nativeAudio.currentTime = 0;
        playSmooth();
      } else {
        const expectedDur = getReliableTrackDuration();
        const pos = el.nativeAudio.currentTime || 0;
        if (state.currentTrack && state.currentTrack.platform !== 'local' && expectedDur > 25 && pos < expectedDur - 12 && (state._streamRecoverCount || 0) < 2) {
          state._streamRecoverCount = (state._streamRecoverCount || 0) + 1;
          delete state.currentTrack._preloadedStreamUrl;
          recoverCurrentStream(pos);
          return;
        }
        state._isNaturalEnding = true;
        try {
          playNext();
        } finally {
          state._isNaturalEnding = false;
        }
      }
    });

    el.nativeAudio.addEventListener('durationchange', () => {
      const audio = el.nativeAudio;
      const metaDur = (state.currentTrack && Number.isFinite(state.currentTrack.duration) && state.currentTrack.duration > 0) ? state.currentTrack.duration : 0;
      const audioDur = (!state.audioDurationStale && audio && Number.isFinite(audio.duration) && audio.duration > 1) ? audio.duration : 0;
      if (state.currentTrack && audioDur > 1 && isTrackDurationCompatible(metaDur, audioDur)) {
        const newDur = Math.round(audioDur);
        state.currentTrack.duration = newDur;
        const tid = state.currentTrack.id;
        if (Array.isArray(state.queue)) {
          state.queue.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
        }
        if (Array.isArray(state.playlists)) {
          state.playlists.forEach((p) => {
            if (p && Array.isArray(p.tracks)) {
              p.tracks.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
            }
          });
        }
      }
      if (el.timeDuration) el.timeDuration.textContent = formatDuration(getReliableTrackDuration());
      if (el.tvkTimeDuration) el.tvkTimeDuration.textContent = formatDuration(getReliableTrackDuration());
      updateMediaPositionState();
      if (typeof updateTopMomentPin === 'function') updateTopMomentPin();
    });

    el.nativeAudio.addEventListener('seeked', () => {
      lastKnownAudioTime = el.nativeAudio.currentTime || 0;
      lastAudioTimePerf = performance.now();
      updateMediaPositionState();
      state.forceLyricsScroll = true;
      state.forceSnapLyrics = true;
      state.lastActiveLyricIdx = -1;
      if (state.isRightPanelOpen || state.isTvKaraokeOpen) {
        updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
      }
      sendDiscordRpcUpdate(state.currentTrack, true);
    });

    lastTimeupdateSec = -1;
    let lastPlaybackStateSaveTime = 0;
    el.nativeAudio.addEventListener('timeupdate', () => {
      if (state.isLoadingTrack) return;
      lastKnownAudioTime = el.nativeAudio.currentTime || 0;
      lastAudioTimePerf = performance.now();
      if (Date.now() - lastPlaybackStateSaveTime >= 5000) {
        lastPlaybackStateSaveTime = Date.now();
        saveLastPlaybackState();
      }
      if (!preloadedTrack10sFired && el.nativeAudio && el.nativeAudio.currentTime >= 10) {
        preloadedTrack10sFired = true;
        prefetchUpcomingQueueStreams();
      }
      try { onLastFmTimeUpdate(); } catch (_) {}
      updateMediaPositionState();
      try {
        const activeTrim = state.currentTrack ? getTrackTrim(state.currentTrack) : null;
        if (!state.isLoadingTrack && state.isPlaying && activeTrim && Number.isFinite(activeTrim.end) && activeTrim.end > (activeTrim.start || 0) + 1.5 && el.nativeAudio && !isDraggingScrubber) {
          if (activeTrim.start > 0 && el.nativeAudio.currentTime < activeTrim.start - 0.25) {
            el.nativeAudio.currentTime = activeTrim.start;
          } else if (activeTrim.end > activeTrim.start && el.nativeAudio.currentTime >= activeTrim.end) {
            if (state.isRepeat) {
              el.nativeAudio.currentTime = activeTrim.start;
              playSmooth();
            } else {
              state._isNaturalEnding = true;
              try { playNext(); } finally { state._isNaturalEnding = false; }
            }
            return;
          }
        }
      } catch (_) {}

      const cur = (el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0;
      const dur = getReliableTrackDuration();

      const X = parseInt(localStorage.getItem('ailu_crossfade') || '0', 10);
      if (!state.isLoadingTrack && state.isPlaying && X > 0 && !crossfadeTriggered && !state.isRepeat && dur > Math.max(X * 2, 20) && cur >= dur - X && (!audioEngine || !audioEngine.isLiveStream(el.nativeAudio))) {
        crossfadeTriggered = true;
        crossfadeFadeInPending = true;
        startCrossfadeTailFromCurrent(X);
        state._isNaturalEnding = true;
        try {
          playNext();
        } finally {
          state._isNaturalEnding = false;
        }
      }

      if (state.isPlaying && cur > 5 && !state.nextTrackPrefetched) {
        state.nextTrackPrefetched = true;
        prefetchNextQueueTrack();
        maybePrepareAutoplay();
      }

      if (!state.isPlaying && typeof m3cDraw === 'function' && typeof m3cEnabled === 'function' && m3cEnabled()) {
        m3cDraw(performance.now());
      }

      if (isPauseFading || isDraggingScrubber) return;
      const roundedSec = Math.floor(cur);
      if (lastTimeupdateSec === roundedSec) return;
      lastTimeupdateSec = roundedSec;
      if (state.isRightPanelOpen || state.isTvKaraokeOpen) {
        updateSyncedLyricsHighlight(cur);
      }
      const curFormatted = formatDuration(cur);
      const durFormatted = formatDuration(dur);
      if (el.timeCurrent) el.timeCurrent.textContent = curFormatted;
      if (el.tvkTimeCurrent) el.tvkTimeCurrent.textContent = curFormatted;
      if (el.timeDuration) el.timeDuration.textContent = durFormatted;
      if (el.tvkTimeDuration) el.tvkTimeDuration.textContent = durFormatted;
      if (el.tvkSeekSlider && !isDraggingTvkSeek && dur > 0) {
        el.tvkSeekSlider.value = Math.round((cur / dur) * 1000);
      }
    });
  }

  let isDraggingScrubber = false;
  let isHoveringScrubber = false;
  let isHoveringTvkScrubber = false;

  function updateScrubberPositionFromEvent(e) {
    if (!el.scrubberTrack) return 0;
    const rect = el.scrubberTrack.getBoundingClientRect();
    const scale = rect.width > 0 && el.scrubberTrack.clientWidth > 0
      ? (rect.width / el.scrubberTrack.clientWidth)
      : 1;
    const padLeft = 5.5 * scale;
    const trackWidth = Math.max(1, rect.width - 2 * padLeft);
    let pos = (e.clientX - rect.left - padLeft) / trackWidth;
    pos = Math.max(0, Math.min(1, pos));
    const dur = getReliableTrackDuration();
    const targetTime = pos * dur;

    state.scrubberDragTargetTime = targetTime;
    scrubProgress = pos;
    if (el.timeCurrent) el.timeCurrent.textContent = formatDuration(targetTime);
    return targetTime;
  }

  if (el.scrubberTrack) {
    el.scrubberTrack.addEventListener('mouseenter', () => {
      isHoveringScrubber = true;
      hasDrawnPausedFrame = false;
      if (!animationFrameId) startVisualizers();
    });
    el.scrubberTrack.addEventListener('mouseleave', () => {
      isHoveringScrubber = false;
      hasDrawnPausedFrame = false;
      if (!animationFrameId) startVisualizers();
    });
    el.scrubberTrack.addEventListener('mousedown', (e) => {
      if (e.button === 2) return;
      isDraggingScrubber = true;
      hasDrawnPausedFrame = false;
      if (!animationFrameId) startVisualizers();
      el.scrubberTrack.classList.add('dragging');
      updateScrubberPositionFromEvent(e);
    });
    el.scrubberTrack.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!state.currentTrack) return;
      const targetTime = updateScrubberPositionFromEvent(e);
      openTrackContextMenu(e, state.currentTrack, { timestamp: targetTime });
    });
  }

  window.addEventListener('mousemove', (e) => {
    if (!isDraggingScrubber || isDraggingTvkScrubber) return;
    updateScrubberPositionFromEvent(e);
  });

  window.addEventListener('mouseup', (e) => {
    if (!isDraggingScrubber || isDraggingTvkScrubber) return;
    isDraggingScrubber = false;
    if (el.scrubberTrack) el.scrubberTrack.classList.remove('dragging');
    const targetTime = updateScrubberPositionFromEvent(e);
    if (!isNaN(targetTime) && el.nativeAudio) {
      el.nativeAudio.currentTime = targetTime;
      updateMediaPositionState();
    }
    state.scrubberDragTargetTime = undefined;
  });

  let isDraggingTvkScrubber = false;
  function updateTvkScrubberPositionFromEvent(e) {
    const row = document.getElementById('tvk-progress-row');
    if (!row) return 0;
    const rect = row.getBoundingClientRect();
    const padLeft = 10;
    const trackWidth = rect.width - 2 * padLeft;
    let pos = trackWidth > 0 ? (e.clientX - rect.left - padLeft) / trackWidth : 0;
    pos = Math.max(0, Math.min(1, pos));
    const dur = getReliableTrackDuration();
    const targetTime = pos * dur;
    state.scrubberDragTargetTime = targetTime;
    if (el.tvkTimeCurrent) el.tvkTimeCurrent.textContent = formatDuration(targetTime);
    if (el.timeCurrent) el.timeCurrent.textContent = formatDuration(targetTime);
    return targetTime;
  }

  const tvkProgRowEl = document.getElementById('tvk-progress-row');
  if (tvkProgRowEl) {
    tvkProgRowEl.addEventListener('mouseenter', () => {
      isHoveringTvkScrubber = true;
      hasDrawnPausedFrame = false;
      if (!animationFrameId) startVisualizers();
    });
    tvkProgRowEl.addEventListener('mouseleave', () => {
      isHoveringTvkScrubber = false;
      hasDrawnPausedFrame = false;
      if (!animationFrameId) startVisualizers();
    });
