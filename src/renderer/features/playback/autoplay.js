import { app } from '../../runtime/app-context.js';

// Module-private state
let _isSkippingNext;

function prepareAutoplay() {
    if (!app.fn.autoplayEnabled() || !app.vars.state.currentTrack) return null;
    const key = app.fn.getTrackCanonicalId(app.vars.state.currentTrack) + '|' + app.vars.state.queue.length;
    if (app.vars.state._autoplayKey === key && app.vars.state._autoplayPromise) return app.vars.state._autoplayPromise;
    app.vars.state._autoplayKey = key;
    app.vars.state._autoplayPromise = app.fn.buildAutoplayCandidates().catch(() => []);
    return app.vars.state._autoplayPromise;
  }

function maybePrepareAutoplay() {
    if (!app.fn.autoplayEnabled() || app.vars.state.isRadioQueue || app.vars.state.isShuffle || app.vars.state.isRepeat) return;
    if (!app.vars.state.currentTrack || !Array.isArray(app.vars.state.queue) || app.vars.state.queue.length === 0) return;
    app.fn.ensureAutoplayBuffer();
    if (app.vars.state.queueIndex + 1 < app.vars.state.queue.length) return;
    prepareAutoplay();
  }

async function startAutoplay() {
    const pending = prepareAutoplay();
    if (!pending) return false;
    const found = await Promise.race([pending, new Promise(r => setTimeout(() => r(null), 4000))]);
    if (!Array.isArray(found) || found.length === 0) return false;
    const startIdx = app.vars.state.queue.length;
    app.vars.state.queue.push(...found);
    app.vars.state.isRadioQueue = true;
    app.vars.state._autoplayPromise = null;
    app.vars.state._autoplayKey = '';
    if (typeof app.fn.updateQueueBadge === 'function') app.fn.updateQueueBadge();
    app.vars.state.queueIndex = startIdx;
    app.fn.recordPlayedIndex(startIdx);
    app.fn.playTrack(app.vars.state.queue[startIdx]);
    app.vars.showToast('Autoplay: similar tracks');
    return true;
  }

async function playNext() {
    if (_isSkippingNext) return;
    if (app.vars.syncState && app.vars.syncState.active) return;
    if (app.vars.state.queue.length === 0) return;
    _isSkippingNext = true;

    try {
      if (!app.vars.state._isNaturalEnding && app.vars.state.myWaveActive && app.vars.state.currentTrack) {
        const cur = (app.vars.el.nativeAudio && typeof app.vars.el.nativeAudio.currentTime === 'number') ? app.vars.el.nativeAudio.currentTime : 0;
        if (cur < 12 && typeof app.fn.recordWaveSkip === 'function') {
          app.fn.recordWaveSkip(app.vars.state.currentTrack);
          app.vars.state._skipRecordedFor = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '') || app.vars.state.currentTrack.id;
        }
      }

      if (app.vars.state.isRadioQueue && app.vars.state.queueIndex + 1 >= app.vars.state.queue.length) {
        await app.fn.ensureInfiniteWaveQueue(true);
        if (app.vars.state.queueIndex + 1 < app.vars.state.queue.length) {
          let nextIdx = app.vars.state.queueIndex + 1;
          while (nextIdx < app.vars.state.queue.length && (app.fn.isTrackBlocked(app.vars.state.queue[nextIdx]) || app.fn.isArtistBlocked(app.vars.state.queue[nextIdx]?.artist))) {
            nextIdx++;
          }
          if (nextIdx < app.vars.state.queue.length) {
            app.vars.state.queueIndex = nextIdx;
            app.fn.recordPlayedIndex(nextIdx);
            app.fn.playTrack(app.vars.state.queue[nextIdx], app.vars.state.queue, nextIdx, app.vars.state.currentTrackContext);
            return;
          }
        }
      }

      if (!app.vars.state.isRadioQueue && !app.vars.state.isShuffle && app.vars.state.queueIndex + 1 >= app.vars.state.queue.length && app.fn.autoplayEnabled()) {
        if (await startAutoplay()) return;
      }

      if (app.vars.state.isShuffle) {
        const provider = app.vars.shuffleProvider;
        let nextIdx = -1;
        if (provider) {
          try {
            const pick = await provider.fn({
              queue: app.vars.state.queue.slice(),
              queueIndex: app.vars.state.queueIndex,
              context: app.vars.state.currentTrackContext,
              current: app.vars.state.currentTrack
            });
            if (pick) nextIdx = app.vars.state.queue.findIndex(track => app.fn.isSameTrack(track, pick));
            if (nextIdx >= 0 && (app.fn.isTrackBlocked(app.vars.state.queue[nextIdx]) || app.fn.isArtistBlocked(app.vars.state.queue[nextIdx]?.artist))) {
              nextIdx = -1;
            }
          } catch (e) {
            app.fn.reportPluginError(provider.file, e);
          }
        }
        if (app.vars.state.queue.length === 0) return;
        if (nextIdx < 0) {
          const eligible = app.vars.state.queue.map((track, index) => index)
            .filter(index => !app.fn.isTrackBlocked(app.vars.state.queue[index]) && !app.fn.isArtistBlocked(app.vars.state.queue[index]?.artist));
          if (eligible.length === 0) return;
          if (!app.vars.state._shufflePlayedIndices) app.vars.state._shufflePlayedIndices = new Set();
          if (!app.vars.state._shufflePlayedIds) app.vars.state._shufflePlayedIds = new Set();
          if (app.vars.state.queueIndex >= 0) app.vars.state._shufflePlayedIndices.add(app.vars.state.queueIndex);
          if (app.vars.state.currentTrack) {
            const curCid = app.fn.getTrackCanonicalId(app.vars.state.currentTrack);
            if (curCid) app.vars.state._shufflePlayedIds.add(curCid);
          }
          let pool = eligible.filter(index => {
            if (app.vars.state._shufflePlayedIndices.has(index)) return false;
            const cid = app.fn.getTrackCanonicalId(app.vars.state.queue[index]);
            if (cid && app.vars.state._shufflePlayedIds.has(cid)) return false;
            return true;
          });
          if (pool.length === 0) {
            app.vars.state._shufflePlayedIndices.clear();
            app.vars.state._shufflePlayedIds.clear();
            pool = eligible.length > 1 ? eligible.filter(index => index !== app.vars.state.queueIndex) : eligible;
          }
          nextIdx = pool[Math.floor(Math.random() * pool.length)];
          app.vars.state._shufflePlayedIndices.add(nextIdx);
          const nextCid = app.fn.getTrackCanonicalId(app.vars.state.queue[nextIdx]);
          if (nextCid) app.vars.state._shufflePlayedIds.add(nextCid);
        }
        app.vars.state.queueIndex = nextIdx;
        app.fn.recordPlayedIndex(nextIdx);
        app.fn.playTrack(app.vars.state.queue[nextIdx], app.vars.state.queue, nextIdx, app.vars.state.currentTrackContext);
        return;
      }

      let nextIdx = app.vars.state.queueIndex + 1;
      let attempts = 0;
      while (attempts < app.vars.state.queue.length) {
        if (nextIdx >= app.vars.state.queue.length) {
          if (app.vars.state.myWaveActive && typeof app.fn.extendMyWaveQueue === 'function') {
            app.fn.extendMyWaveQueue().then(added => {
              if (added && app.vars.state.queueIndex + 1 < app.vars.state.queue.length) {
                playNext();
              }
            });
            return;
          }
          nextIdx = 0;
        }
        const candidate = app.vars.state.queue[nextIdx];
        if (candidate && (app.fn.isTrackBlocked(candidate) || app.fn.isArtistBlocked(candidate.artist))) {
          nextIdx++;
          attempts++;
          continue;
        }
        break;
      }
      app.vars.state.queueIndex = nextIdx;
      app.fn.recordPlayedIndex(nextIdx);
      app.fn.playTrack(app.vars.state.queue[nextIdx], app.vars.state.queue, nextIdx, app.vars.state.currentTrackContext);

      if (app.vars.state.myWaveActive && app.vars.state.queueIndex >= app.vars.state.queue.length - 3 && typeof app.fn.extendMyWaveQueue === 'function') {
        app.fn.extendMyWaveQueue();
      }
    } finally {
      setTimeout(() => { _isSkippingNext = false; }, 320);
    }
  }

function playPrev() {
    if (app.vars.syncState && app.vars.syncState.active) return;
    if (app.vars.el.nativeAudio && app.vars.el.nativeAudio.currentTime > 3) {
      app.vars.el.nativeAudio.currentTime = 0;
      return;
    }
    {
      const h = app.vars.state.playHistory || [];
      if (h.length) {
        const prev = h.pop();
        app.vars.navigatingBack = true;
        try { app.fn.playTrack(prev); } finally { app.vars.navigatingBack = false; }
        const prevIdx = app.vars.state.queue.findIndex(t => t.id === prev.id || app.fn.isSameTrack(t, prev));
        if (prevIdx !== -1) app.vars.state.queueIndex = prevIdx;
        return;
      }
    }
    if (app.vars.state.queue.length === 0) return;

    const h = app.vars.state.queueHistory;
    if (h.length > 1) {
      h.pop();
      const prevIdx = h[h.length - 1];
      if (prevIdx >= 0 && prevIdx < app.vars.state.queue.length) {
        app.vars.state.queueIndex = prevIdx;
        app.fn.playTrack(app.vars.state.queue[prevIdx]);
        return;
      }
      h.push(app.vars.state.queueIndex);
    }

    let prevIdx = app.vars.state.queueIndex - 1;
    if (prevIdx < 0) prevIdx = app.vars.state.queue.length - 1;
    app.vars.state.queueIndex = prevIdx;
    app.vars.state.queueHistory = [prevIdx];
    app.fn.playTrack(app.vars.state.queue[prevIdx]);
  }

function updateScrubberPositionFromEvent(e) {
    if (!app.vars.el.scrubberTrack) return 0;
    const rect = app.vars.el.scrubberTrack.getBoundingClientRect();
    const scale = rect.width > 0 && app.vars.el.scrubberTrack.clientWidth > 0
      ? (rect.width / app.vars.el.scrubberTrack.clientWidth)
      : 1;
    const padLeft = 5.5 * scale;
    const trackWidth = Math.max(1, rect.width - 2 * padLeft);
    let pos = (e.clientX - rect.left - padLeft) / trackWidth;
    pos = Math.max(0, Math.min(1, pos));
    const dur = app.fn.getReliableTrackDuration();
    const targetTime = pos * dur;

    app.vars.state.scrubberDragTargetTime = targetTime;
    app.vars.scrubProgress = pos;
    if (app.vars.el.timeCurrent) app.vars.el.timeCurrent.textContent = app.fn.formatDuration(targetTime);
    return targetTime;
  }

function updateTvkScrubberPositionFromEvent(e) {
    const row = document.getElementById('tvk-progress-row');
    if (!row) return 0;
    const rect = row.getBoundingClientRect();
    const padLeft = 10;
    const trackWidth = rect.width - 2 * padLeft;
    let pos = trackWidth > 0 ? (e.clientX - rect.left - padLeft) / trackWidth : 0;
    pos = Math.max(0, Math.min(1, pos));
    const dur = app.fn.getReliableTrackDuration();
    const targetTime = pos * dur;
    app.vars.state.scrubberDragTargetTime = targetTime;
    if (app.vars.el.tvkTimeCurrent) app.vars.el.tvkTimeCurrent.textContent = app.fn.formatDuration(targetTime);
    if (app.vars.el.timeCurrent) app.vars.el.timeCurrent.textContent = app.fn.formatDuration(targetTime);
    return targetTime;
  }

function getReliableTrackDuration() {
  const audio = app.vars.el && app.vars.el.nativeAudio;
  if (!app.vars.state.audioDurationStale && audio && Number.isFinite(audio.duration) && audio.duration > 1) {
    return audio.duration;
  }
  const ct = app.vars.state && app.vars.state.currentTrack;
  const metaDur = (ct && Number.isFinite(ct.duration) && ct.duration > 0)
    ? ct.duration
    : ((ct && Number.isFinite(ct.durationMs) && ct.durationMs > 0)
        ? ct.durationMs / 1000
        : ((ct && Number.isFinite(ct.duration_ms) && ct.duration_ms > 0)
            ? ct.duration_ms / 1000
            : 0));
  return metaDur > 0 ? metaDur : 0;
}

export function register() {
  app.fn.playNext = playNext;
  app.fn.playPrev = playPrev;
  app.fn.getReliableTrackDuration = getReliableTrackDuration;
}

export async function init() {
_isSkippingNext = false;
if (app.vars.el.nativeAudio) {
    app.vars.el.nativeAudio.addEventListener('volumechange', () => {
      if (!app.vars.el.nativeAudio) return;
      const extMuted = !!app.vars.el.nativeAudio.muted;
      const extVol = Math.round(app.vars.el.nativeAudio.volume * 100) / 100;
      

      

      if (app.vars.audioEngine && Number.isFinite(app.vars.audioEngine.appliedElementVolume) &&
          Math.abs(app.vars.el.nativeAudio.volume - app.vars.audioEngine.appliedElementVolume) < 0.005) return;
      if (extMuted !== app.vars.state.isMuted || (!extMuted && Math.abs(extVol - app.vars.state.volume * app.vars.state.volume) > 0.015)) {
        app.vars.state.isMuted = extMuted;
        if (!extMuted) app.vars.state.volume = Math.sqrt(extVol);
        if (app.vars.el.volumeSlider) app.vars.el.volumeSlider.value = String(app.vars.state.volume);
        if (app.vars.el.volumeIcon) app.vars.el.volumeIcon.classList.toggle('hidden', app.vars.state.isMuted);
        if (app.vars.el.volumeMutedIcon) app.vars.el.volumeMutedIcon.classList.toggle('hidden', !app.vars.state.isMuted);
        app.fn.persistVolumeState();
        if (app.vars.audioEngine) {
          app.vars.audioEngine.volume = app.vars.state.volume;
          app.vars.audioEngine.isMuted = app.vars.state.isMuted;
        }
      }
    });

    app.vars.activeStreamRecovery = null;
    app.fn.recoverCurrentStream = recoverCurrentStream;
    function recoverCurrentStream(resumePos = 0) {
      if (app.vars.syncState && app.vars.syncState.active) return Promise.resolve();
      const token = app.vars.state.loadToken;
      if (app.vars.activeStreamRecovery && app.vars.activeStreamRecovery.token === token) return app.vars.activeStreamRecovery.promise;
      const promise = recoverCurrentStreamOnce(resumePos, token).finally(() => {
        if (app.vars.activeStreamRecovery && app.vars.activeStreamRecovery.promise === promise) app.vars.activeStreamRecovery = null;
      });
      app.vars.activeStreamRecovery = { token, promise };
      return promise;
    }

    let lastStreamErrorToastTime = 0;

    async function recoverCurrentStreamOnce(resumePos, myToken) {
      if (app.vars.syncState && app.vars.syncState.active) return;
      if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
      const cur = app.vars.state.currentTrack;
      if (!cur || cur._gaveUp) {
        app.fn.updatePlayPauseButton(false, false);
        app.fn.setPlayPauseState(false, false);
        return;
      }
      if (cur.platform === 'local') {
        app.fn.updatePlayPauseButton(false, false);
        app.vars.showToast('File missing from library', 'error');
        return;
      }

      let d = null;
      cur._retryCount = (cur._retryCount || 0) + 1;
      if (cur._retryCount > 2) {
        cur._gaveUp = true;
        cur._unavailNotice = true;
        app.fn.recordFailedTrack(cur);
        app.vars.state.isLoadingTrack = false;
        app.vars.state.isPlaying = false;
        document.body.classList.remove('is-playing');
        app.fn.updatePlayPauseButton(false, false);
        app.fn.setPlayPauseState(false, false);
        window.__ailuLogError?.('ERROR', `Stream failed [stage=${cur._retryCount}] id=${cur.id || ''} title="${cur.title || ''}" mediaErr=${app.vars.el.nativeAudio?.error?.code || 'none'} src=${(app.vars.el.nativeAudio?.getAttribute('src') || '').slice(0, 120)} apiErr=${d?.error || 'none'}`);
        try {
          if (app.vars.el.nativeAudio) {
            app.vars.el.nativeAudio.pause();
            app.vars.el.nativeAudio.removeAttribute('src');
          }
        } catch (_) {}
        const now = Date.now();
        if (now - lastStreamErrorToastTime > 5000) {
          lastStreamErrorToastTime = now;
          app.vars.showToast('Could not load audio stream', 'error');
        }
        return;
      }

      delete cur._preloadedStreamUrl;
      app.vars.state.isLoadingTrack = true;

      try {
        const qQuality = encodeURIComponent(localStorage.getItem('ailu_audio_quality') || 'medium');
        const qSearch = encodeURIComponent(cur.searchQuery || ((cur.artist ? cur.artist + ' - ' : '') + (cur.title || '')));
        const isAiluStream = localStorage.getItem('ailu_library_streaming') === '1' ? '&ailuStream=1' : '';
        const forceYtDlpParam = (cur._retryCount >= 2) ? '&forceYtDlp=1' : '';
        const retryTimeoutMs = (cur._retryCount >= 2) ? 25000 : 12000;
        const retryUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/stream-info?url=${encodeURIComponent(cur.url || '')}&id=${encodeURIComponent(cur.id || '')}&platform=${encodeURIComponent(cur.platform || app.vars.state.platform)}&title=${encodeURIComponent(cur.title || '')}&artist=${encodeURIComponent(cur.artist || '')}&duration=${encodeURIComponent(cur.duration || 0)}&quality=${qQuality}&q=${qSearch}${forceYtDlpParam}${isAiluStream}&bust=${Date.now()}`;
        const r = await fetch(retryUrl, { signal: AbortSignal.timeout(retryTimeoutMs) });
        d = await r.json();
        if (myToken !== app.vars.state.loadToken) return;
        if (d && d.success && d.streamUrl) {
          cur._preloadedStreamUrl = d.streamUrl;
          if (app.vars.hlsInstance) {
            try { app.vars.hlsInstance.destroy(); } catch (_) {}
            app.vars.hlsInstance = null;
          }
          try { app.vars.el.nativeAudio.pause(); } catch (_) {}
          const restoreSeek = () => {
            if (resumePos > 1 && Number.isFinite(resumePos) && app.vars.el.nativeAudio) {
              try { app.vars.el.nativeAudio.currentTime = resumePos; } catch (_) {}
            }
          };
          if (d.isHls && !window.Hls && typeof window.ensureHlsLoaded === 'function') {
            await window.ensureHlsLoaded();
          }
          if (d.isHls && window.Hls && Hls.isSupported()) {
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
            app.vars.hlsInstance.loadSource(d.streamUrl);
            app.vars.hlsInstance.attachMedia(app.vars.el.nativeAudio);
            app.vars.hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
              if (myToken === app.vars.state.loadToken) {
                restoreSeek();
                app.fn.playSmooth();
              }
            });
          } else {
            app.vars.el.nativeAudio.src = d.streamUrl;
            restoreSeek();
            app.fn.playSmooth();
          }
          return;
        }
      } catch (_) {}

      cur._gaveUp = true;
      cur._unavailNotice = true;
      app.fn.recordFailedTrack(cur);
      app.vars.state.isLoadingTrack = false;
      app.vars.state.isPlaying = false;
      document.body.classList.remove('is-playing');
      app.fn.updatePlayPauseButton(false, false);
      app.fn.setPlayPauseState(false, false);
      window.__ailuLogError?.('ERROR', `Stream failed [stage=${cur._retryCount}] id=${cur.id || ''} title="${cur.title || ''}" mediaErr=${app.vars.el.nativeAudio?.error?.code || 'none'} src=${(app.vars.el.nativeAudio?.getAttribute('src') || '').slice(0, 120)} apiErr=${d?.error || 'none'}`);
      try {
        if (app.vars.el.nativeAudio) {
          app.vars.el.nativeAudio.pause();
          app.vars.el.nativeAudio.removeAttribute('src');
        }
      } catch (_) {}
      const now = Date.now();
      if (now - lastStreamErrorToastTime > 5000) {
        lastStreamErrorToastTime = now;
        app.vars.showToast('Could not load audio stream', 'error');
      }
    }

    let playbackStallTimer = null;
    function clearPlaybackStallTimer() {
      if (playbackStallTimer) clearTimeout(playbackStallTimer);
      playbackStallTimer = null;
    }
    app.fn.watchPlaybackStall = watchPlaybackStall;
    function watchPlaybackStall() {
      if (app.vars.syncState && app.vars.syncState.active) return;
      clearPlaybackStallTimer();
      const token = app.vars.state.loadToken;
      const stallPos = (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0;
      playbackStallTimer = setTimeout(() => {
        playbackStallTimer = null;
        if (app.vars.syncState && app.vars.syncState.active) return;
        if (token !== app.vars.state.loadToken) return;
        if (app.vars.state.isLoadingTrack) {
          recoverCurrentStream((app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0);
          return;
        }
        if (!app.vars.el.nativeAudio || app.vars.el.nativeAudio.paused || app.vars.el.nativeAudio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return;
        if (Math.abs((app.vars.el.nativeAudio.currentTime || 0) - stallPos) > 0.5) return;
        recoverCurrentStream(app.vars.el.nativeAudio.currentTime || 0);
      }, 12000);
    }

    app.vars.el.nativeAudio.addEventListener('error', () => {
      if (!app.vars.el.nativeAudio.getAttribute('src') || !app.vars.state.currentTrack || app.vars.state.currentTrack._gaveUp) return;
      clearPlaybackStallTimer();
      const pos = (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0;
      recoverCurrentStream(pos);
    });

    app.vars.el.nativeAudio.addEventListener('waiting', () => {
      app.fn.updatePlayPauseButton(app.vars.state.isPlaying, true);
      if (!app.vars.el.nativeAudio.paused) watchPlaybackStall();
    });

    app.vars.el.nativeAudio.addEventListener('stalled', () => {
      if (!app.vars.el.nativeAudio.paused) watchPlaybackStall();
    });

    app.fn.prefetchNextQueueTrack = prefetchNextQueueTrack;
    function prefetchNextQueueTrack() {
      app.fn.prefetchUpcomingQueueStreams();
    }

    app.vars.el.nativeAudio.addEventListener('playing', () => {
      app.vars.state.isLoadingTrack = false;
      clearPlaybackStallTimer();
      app.vars.state.isPlaying = true;
      app.vars.state.consecutivePlayFailures = 0;
      if (app.vars.state.currentTrack) app.vars.state.currentTrack._retryCount = 0;
      app.vars.preloadedTrack10sFired = true;
      app.fn.applyAudioSettings();
      app.fn.prefetchUpcomingQueueStreams();
      if (typeof app.fn.prefetchUpcomingQueueLyrics === 'function') app.fn.prefetchUpcomingQueueLyrics();
      document.body.classList.add('is-playing');
      document.body.classList.remove('playback-paused');
      app.fn.updatePlayPauseButton(true, false);
    });

    app.vars.el.nativeAudio.addEventListener('canplay', () => {
      app.fn.applyAudioSettings();
      app.fn.updatePlayPauseButton(app.vars.state.isPlaying, false);
    });

    app.vars.el.nativeAudio.addEventListener('loadstart', () => {
      app.vars.state.audioDurationStale = true;
    });

    app.vars.el.nativeAudio.addEventListener('loadedmetadata', () => {
      app.vars.state.audioDurationStale = false;
      app.fn.applyAudioSettings();
      try {
        const tr = app.fn.getTrackTrim(app.vars.state.currentTrack);
        if (tr && Number.isFinite(tr.end) && tr.end > (tr.start || 0) + 1.5 && app.vars.el.nativeAudio.currentTime < tr.start) {
          app.vars.el.nativeAudio.currentTime = tr.start;
        }
      } catch (_) {}
      const audio = app.vars.el.nativeAudio;
      const metaDur = (app.vars.state.currentTrack && Number.isFinite(app.vars.state.currentTrack.duration) && app.vars.state.currentTrack.duration > 0) ? app.vars.state.currentTrack.duration : 0;
      const audioDur = (audio && Number.isFinite(audio.duration) && audio.duration > 1) ? audio.duration : 0;
      if (app.vars.state.currentTrack && audioDur > 1 && isTrackDurationCompatible(metaDur, audioDur)) {
        const newDur = Math.round(audioDur);
        app.vars.state.currentTrack.duration = newDur;
        const tid = app.vars.state.currentTrack.id;
        if (Array.isArray(app.vars.state.queue)) {
          app.vars.state.queue.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
        }
        if (Array.isArray(app.vars.state.playlists)) {
          app.vars.state.playlists.forEach((p) => {
            if (p && Array.isArray(p.tracks)) {
              p.tracks.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
            }
          });
        }
      }
      const d = app.fn.formatDuration(getReliableTrackDuration());
      if (app.vars.el.timeDuration) app.vars.el.timeDuration.textContent = d;
      if (app.vars.el.tvkTimeDuration) app.vars.el.tvkTimeDuration.textContent = d;
      if (typeof app.fn.updateTopMomentPin === 'function') app.fn.updateTopMomentPin();
    });

    app.vars.el.nativeAudio.addEventListener('play', () => {
      try { app.fn.onLastFmTrackStart(app.vars.state.currentTrack); } catch (_) {}
      try {
        const tr = app.fn.getTrackTrim(app.vars.state.currentTrack);
        if (tr && Number.isFinite(tr.end) && tr.end > (tr.start || 0) + 1.5 && app.vars.el.nativeAudio.currentTime < tr.start) {
          app.vars.el.nativeAudio.currentTime = tr.start;
        }
      } catch (_) {}
      app.fn.emitPluginEvent('play');
      if (!app.vars.hasNotifiedMediaKeysActive) {
        app.vars.hasNotifiedMediaKeysActive = true;
        if (window.electronAPI && window.electronAPI.mediaKeysActive) {
          window.electronAPI.mediaKeysActive();
        }
      }
      app.fn.updatePlayPauseButton(true, false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = app.vars.state.isPlaying ? 'playing' : 'paused';
      }
      document.body.classList.remove('playback-paused');
      if (!app.vars.state.isPlaying) {
        app.vars.state.isPlaying = true;
        document.body.classList.add('is-playing');
        if (typeof app.fn.prefetchUpcomingQueueLyrics === 'function') app.fn.prefetchUpcomingQueueLyrics();
        if (app.vars.el.coverContainer && app.vars.state.vfx.vinylSpin) app.vars.el.coverContainer.classList.add('spinning');
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = app.vars.state.isPlaying ? 'playing' : 'paused';
        }
        app.fn.sendDiscordRpcUpdate(app.vars.state.currentTrack, true);
        app.fn.sendStateToServer();
        app.fn.updateMediaSession();
      }
      app.fn.updateMediaPositionState();
      if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId) app.fn.startVisualizers();
      if (app.vars.audioEngine) {
        if (app.vars.audioEngine.resumeAudioContext) app.vars.audioEngine.resumeAudioContext();
        app.vars.audioEngine._applyMasterVolume();
      }
      if (app.vars.crossfadeFadeInPending) {
        app.vars.crossfadeFadeInPending = false;
        const X = parseInt(localStorage.getItem('ailu_crossfade') || '0', 10);
        if (X > 0 && app.vars.audioEngine) app.vars.audioEngine.fadeIn(X);
      }
      if (typeof app.fn.m3cStart === 'function') app.fn.m3cStart();
    });

    app.vars.el.nativeAudio.addEventListener('pause', () => {
      if (app.vars.state.isLoadingTrack || app.vars.activeStreamRecovery) return;
      clearPlaybackStallTimer();
      app.vars.isPauseFading = false;
      app.fn.emitPluginEvent('pause');
      app.fn.updatePlayPauseButton(false, false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = app.vars.state.isPlaying ? 'playing' : 'paused';
      }
      if (app.vars.state.isPlaying) {
        app.vars.state.isPlaying = false;
        document.body.classList.remove('is-playing');
        document.body.classList.add('playback-paused');
        if (app.vars.el.coverContainer) app.vars.el.coverContainer.classList.remove('spinning');
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = app.vars.state.isPlaying ? 'playing' : 'paused';
        }
        app.fn.sendDiscordRpcUpdate(null, false);
        app.fn.sendStateToServer();
        app.fn.updateMediaSession();
      }
      app.fn.updateMediaPositionState();
      if (app.vars.audioEngine) {
        if (app.vars.audioEngine.suspendAudioContextDebounced) app.vars.audioEngine.suspendAudioContextDebounced(5000);
        if (app.vars.audioEngine.setAnalyserEnabled) app.vars.audioEngine.setAnalyserEnabled(false);
      }
      if (typeof app.fn.applyM3Cover === 'function') app.fn.applyM3Cover();
    });

    function isTrackDurationCompatible() {
      return true;
    }

    app.vars.el.nativeAudio.addEventListener('ended', () => {
      if (app.vars.state.isLoadingTrack) return;
      app.fn.updatePlayPauseButton(false, false);
      if (app.vars.state.sleepTimer && app.vars.state.sleepTimer.mode === 'end') {
        app.vars.state.sleepTimer = null;
        app.fn.updateSleepTimerUI();
        return;
      }
      if (app.vars.audioEngine) {
        if (app.vars.audioEngine.suspendAudioContextDebounced) app.vars.audioEngine.suspendAudioContextDebounced(5000);
        if (app.vars.audioEngine.setAnalyserEnabled) app.vars.audioEngine.setAnalyserEnabled(false);
      }
      if (app.vars.syncState && app.vars.syncState.active) {
        app.fn.pauseSmooth();
        return;
      }
      if (app.vars.state.isRepeat) {
        app.vars.el.nativeAudio.currentTime = 0;
        app.fn.playSmooth();
      } else {
        const expectedDur = getReliableTrackDuration();
        const pos = app.vars.el.nativeAudio.currentTime || 0;
        if (app.vars.state.currentTrack && app.vars.state.currentTrack.platform !== 'local' && expectedDur > 25 && pos < expectedDur - 12 && (app.vars.state._streamRecoverCount || 0) < 2) {
          app.vars.state._streamRecoverCount = (app.vars.state._streamRecoverCount || 0) + 1;
          delete app.vars.state.currentTrack._preloadedStreamUrl;
          recoverCurrentStream(pos);
          return;
        }
        app.vars.state._isNaturalEnding = true;
        try {
          playNext();
        } finally {
          app.vars.state._isNaturalEnding = false;
        }
      }
    });

    app.vars.el.nativeAudio.addEventListener('durationchange', () => {
      const audio = app.vars.el.nativeAudio;
      const metaDur = (app.vars.state.currentTrack && Number.isFinite(app.vars.state.currentTrack.duration) && app.vars.state.currentTrack.duration > 0) ? app.vars.state.currentTrack.duration : 0;
      const audioDur = (!app.vars.state.audioDurationStale && audio && Number.isFinite(audio.duration) && audio.duration > 1) ? audio.duration : 0;
      if (app.vars.state.currentTrack && audioDur > 1 && isTrackDurationCompatible(metaDur, audioDur)) {
        const newDur = Math.round(audioDur);
        app.vars.state.currentTrack.duration = newDur;
        const tid = app.vars.state.currentTrack.id;
        if (Array.isArray(app.vars.state.queue)) {
          app.vars.state.queue.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
        }
        if (Array.isArray(app.vars.state.playlists)) {
          app.vars.state.playlists.forEach((p) => {
            if (p && Array.isArray(p.tracks)) {
              p.tracks.forEach((t) => { if (t && t.id === tid) t.duration = newDur; });
            }
          });
        }
      }
      if (app.vars.el.timeDuration) app.vars.el.timeDuration.textContent = app.fn.formatDuration(getReliableTrackDuration());
      if (app.vars.el.tvkTimeDuration) app.vars.el.tvkTimeDuration.textContent = app.fn.formatDuration(getReliableTrackDuration());
      app.fn.updateMediaPositionState();
      if (typeof app.fn.updateTopMomentPin === 'function') app.fn.updateTopMomentPin();
    });

    app.vars.el.nativeAudio.addEventListener('seeked', () => {
      app.vars.lastKnownAudioTime = app.vars.el.nativeAudio.currentTime || 0;
      app.vars.lastAudioTimePerf = performance.now();
      app.fn.updateMediaPositionState();
      app.vars.state.forceLyricsScroll = true;
      app.vars.state.forceSnapLyrics = true;
      app.vars.state.lastActiveLyricIdx = -1;
      if (app.vars.state.isRightPanelOpen || app.vars.state.isTvKaraokeOpen) {
        app.fn.updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      }
      app.fn.sendDiscordRpcUpdate(app.vars.state.currentTrack, true);
    });

    app.vars.lastTimeupdateSec = -1;
    let lastPlaybackStateSaveTime = 0;
    app.vars.el.nativeAudio.addEventListener('timeupdate', () => {
      if (app.vars.state.isLoadingTrack) return;
      app.vars.lastKnownAudioTime = app.vars.el.nativeAudio.currentTime || 0;
      app.vars.lastAudioTimePerf = performance.now();
      if (Date.now() - lastPlaybackStateSaveTime >= 5000) {
        lastPlaybackStateSaveTime = Date.now();
        app.fn.saveLastPlaybackState();
      }
      if (!app.vars.preloadedTrack10sFired && app.vars.el.nativeAudio && app.vars.el.nativeAudio.currentTime >= 10) {
        app.vars.preloadedTrack10sFired = true;
        app.fn.prefetchUpcomingQueueStreams();
      }
      try { app.fn.onLastFmTimeUpdate(); } catch (_) {}
      app.fn.updateMediaPositionState();
      try {
        const activeTrim = app.vars.state.currentTrack ? app.fn.getTrackTrim(app.vars.state.currentTrack) : null;
        if (!app.vars.state.isLoadingTrack && app.vars.state.isPlaying && activeTrim && Number.isFinite(activeTrim.end) && activeTrim.end > (activeTrim.start || 0) + 1.5 && app.vars.el.nativeAudio && !app.vars.isDraggingScrubber) {
          if (activeTrim.start > 0 && app.vars.el.nativeAudio.currentTime < activeTrim.start - 0.25) {
            app.vars.el.nativeAudio.currentTime = activeTrim.start;
          } else if (activeTrim.end > activeTrim.start && app.vars.el.nativeAudio.currentTime >= activeTrim.end) {
            if (app.vars.state.isRepeat) {
              app.vars.el.nativeAudio.currentTime = activeTrim.start;
              app.fn.playSmooth();
            } else {
              app.vars.state._isNaturalEnding = true;
              try { playNext(); } finally { app.vars.state._isNaturalEnding = false; }
            }
            return;
          }
        }
      } catch (_) {}

      const cur = (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0;
      const dur = getReliableTrackDuration();

      const X = parseInt(localStorage.getItem('ailu_crossfade') || '0', 10);
      if (!app.vars.state.isLoadingTrack && app.vars.state.isPlaying && X > 0 && !app.vars.crossfadeTriggered && !app.vars.state.isRepeat && dur > Math.max(X * 2, 20) && cur >= dur - X && (!app.vars.audioEngine || !app.vars.audioEngine.isLiveStream(app.vars.el.nativeAudio))) {
        app.vars.crossfadeTriggered = true;
        app.vars.crossfadeFadeInPending = true;
        app.fn.startCrossfadeTailFromCurrent(X);
        app.vars.state._isNaturalEnding = true;
        try {
          playNext();
        } finally {
          app.vars.state._isNaturalEnding = false;
        }
      }

      if (app.vars.state.isPlaying && cur > 5 && !app.vars.state.nextTrackPrefetched) {
        app.vars.state.nextTrackPrefetched = true;
        prefetchNextQueueTrack();
        maybePrepareAutoplay();
      }

      if (!app.vars.state.isPlaying && typeof app.fn.m3cDraw === 'function' && typeof app.fn.m3cEnabled === 'function' && app.fn.m3cEnabled()) {
        app.fn.m3cDraw(performance.now());
      }

      if (app.vars.isPauseFading || app.vars.isDraggingScrubber) return;
      const roundedSec = Math.floor(cur);
      if (app.vars.lastTimeupdateSec === roundedSec) return;
      app.vars.lastTimeupdateSec = roundedSec;
      if (app.vars.state.isRightPanelOpen || app.vars.state.isTvKaraokeOpen) {
        app.fn.updateSyncedLyricsHighlight(cur);
      }
      const curFormatted = app.fn.formatDuration(cur);
      const durFormatted = app.fn.formatDuration(dur);
      if (app.vars.el.timeCurrent) app.vars.el.timeCurrent.textContent = curFormatted;
      if (app.vars.el.tvkTimeCurrent) app.vars.el.tvkTimeCurrent.textContent = curFormatted;
      if (app.vars.el.timeDuration) app.vars.el.timeDuration.textContent = durFormatted;
      if (app.vars.el.tvkTimeDuration) app.vars.el.tvkTimeDuration.textContent = durFormatted;
      if (app.vars.el.tvkSeekSlider && !app.vars.isDraggingTvkSeek && dur > 0) {
        app.vars.el.tvkSeekSlider.value = Math.round((cur / dur) * 1000);
      }
    });
  }
app.vars.isDraggingScrubber = false;
app.vars.isHoveringScrubber = false;
app.vars.isHoveringTvkScrubber = false;
if (app.vars.el.scrubberTrack) {
    app.vars.el.scrubberTrack.addEventListener('mouseenter', () => {
      app.vars.isHoveringScrubber = true;
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId) app.fn.startVisualizers();
    });
    app.vars.el.scrubberTrack.addEventListener('mouseleave', () => {
      app.vars.isHoveringScrubber = false;
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId) app.fn.startVisualizers();
    });
    app.vars.el.scrubberTrack.addEventListener('mousedown', (e) => {
      if (e.button === 2) return;
      app.vars.isDraggingScrubber = true;
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId) app.fn.startVisualizers();
      app.vars.el.scrubberTrack.classList.add('dragging');
      updateScrubberPositionFromEvent(e);
    });
    app.vars.el.scrubberTrack.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!app.vars.state.currentTrack) return;
      const targetTime = updateScrubberPositionFromEvent(e);
      app.fn.openTrackContextMenu(e, app.vars.state.currentTrack, { timestamp: targetTime });
    });
  }
window.addEventListener('mousemove', (e) => {
    if (!app.vars.isDraggingScrubber || isDraggingTvkScrubber) return;
    updateScrubberPositionFromEvent(e);
  });
window.addEventListener('mouseup', (e) => {
    if (!app.vars.isDraggingScrubber || isDraggingTvkScrubber) return;
    app.vars.isDraggingScrubber = false;
    if (app.vars.el.scrubberTrack) app.vars.el.scrubberTrack.classList.remove('dragging');
    const targetTime = updateScrubberPositionFromEvent(e);
    if (!isNaN(targetTime) && app.vars.el.nativeAudio) {
      app.vars.el.nativeAudio.currentTime = targetTime;
      app.fn.updateMediaPositionState();
    }
    app.vars.state.scrubberDragTargetTime = undefined;
  });
let isDraggingTvkScrubber = false;
const tvkProgRowEl = document.getElementById('tvk-progress-row');
if (tvkProgRowEl) {
    tvkProgRowEl.addEventListener('mouseenter', () => {
      app.vars.isHoveringTvkScrubber = true;
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId) app.fn.startVisualizers();
    });
    tvkProgRowEl.addEventListener('mouseleave', () => {
      app.vars.isHoveringTvkScrubber = false;
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId) app.fn.startVisualizers();
    });

    tvkProgRowEl.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      if (e.target.closest('#tvk-top-moment-pin')) {
        e.stopPropagation();
        e.preventDefault();
        const trk = app.vars.state.currentTrack;
        const mt = typeof app.fn.getTopMoment === 'function' ? app.fn.getTopMoment(trk) : null;
        if (app.vars.el.nativeAudio && mt !== null && Number.isFinite(mt)) {
          app.vars.el.nativeAudio.currentTime = mt;
          app.fn.updateMediaPositionState();
        }
        return;
      }
      isDraggingTvkScrubber = true;
      app.vars.isDraggingScrubber = true;
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId) app.fn.startVisualizers();
      updateTvkScrubberPositionFromEvent(e);
      try { tvkProgRowEl.setPointerCapture(e.pointerId); } catch (_) {}
    });
    tvkProgRowEl.addEventListener('contextmenu', (e) => {
      if (e.target.closest('#tvk-top-moment-pin')) {
        e.preventDefault();
        e.stopPropagation();
        if (app.vars.state.currentTrack) {
          app.fn.removeTopMoment(app.vars.state.currentTrack);
          app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Top moment removed') : 'Top moment removed');
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (!app.vars.state.currentTrack) return;
      const targetTime = updateTvkScrubberPositionFromEvent(e);
      app.fn.openTrackContextMenu(e, app.vars.state.currentTrack, { timestamp: targetTime });
    });
    tvkProgRowEl.addEventListener('pointermove', (e) => {
      if (!isDraggingTvkScrubber) return;
      updateTvkScrubberPositionFromEvent(e);
    });
    const finishTvkSeek = (e) => {
      if (!isDraggingTvkScrubber) return;
      isDraggingTvkScrubber = false;
      app.vars.isDraggingScrubber = false;
      const targetTime = updateTvkScrubberPositionFromEvent(e);
      if (!isNaN(targetTime) && app.vars.el.nativeAudio) {
        app.vars.el.nativeAudio.currentTime = targetTime;
        app.fn.updateMediaPositionState();
      }
      app.vars.state.scrubberDragTargetTime = undefined;
      try { tvkProgRowEl.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    tvkProgRowEl.addEventListener('pointerup', finishTvkSeek);
    tvkProgRowEl.addEventListener('pointercancel', finishTvkSeek);
  }
let playbarTimelineTimer = null;
if (app.vars.el.playbar) {
    const showBarTimeline = () => {
      if (playbarTimelineTimer) { clearTimeout(playbarTimelineTimer); playbarTimelineTimer = null; }
      if (!app.vars.el.playbar.classList.contains('bar-timeline-visible')) {
        app.vars.el.playbar.classList.add('bar-timeline-visible');
      }
    };
    const hideBarTimelineDelayed = () => {
      if (playbarTimelineTimer) clearTimeout(playbarTimelineTimer);
      playbarTimelineTimer = setTimeout(() => {
        playbarTimelineTimer = null;
        if (!app.vars.isDraggingScrubber && app.vars.el.playbar) app.vars.el.playbar.classList.remove('bar-timeline-visible');
      }, 500);
    };
    app.vars.el.playbar.addEventListener('mouseenter', showBarTimeline, { passive: true });
    app.vars.el.playbar.addEventListener('pointermove', () => {
      if (playbarTimelineTimer) showBarTimeline();
    }, { passive: true });
    app.vars.el.playbar.addEventListener('mouseleave', hideBarTimelineDelayed, { passive: true });
    app.vars.el.playbar.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.03 : -0.03;
      if (typeof app.fn.adjustVolume === 'function') app.fn.adjustVolume(step);
    }, { passive: false });
  }
window.invalidateFadeCache = app.fn.invalidateFadeCache;
window.updateFade = app.fn.updateFade;
if (app.vars.el.presetsContainer) {
    app.vars.el.presetsContainer.addEventListener('scroll', app.fn.updatePresetsFade, { passive: true });
  }
window.addEventListener('resize', () => {
    const pc = document.getElementById('presets-container') || app.vars.el.presetsContainer;
    app.fn.invalidateFadeCache(pc);
    app.fn.updatePresetsFade();
    const c = document.querySelector('#view-album .album-tracks-col');
    if (c) {
      app.fn.invalidateFadeCache(c);
      app.fn.updateFade(c);
    }
  });
app.vars.activeTweenRaf = null;
app.vars.albumResolved = new Map();
app.vars.currentAlbumForFeedback = null;
app.vars.mixFeedbackBusy = false;
window.getMixFeedback = app.fn.getMixFeedback;
window.saveMixFeedback = app.fn.saveMixFeedback;
window.syncDailyMixRatingButtons = app.fn.syncDailyMixRatingButtons;
window.handleDailyMixRating = app.fn.handleDailyMixRating;
window.renderSavedAlbums = app.fn.renderSavedAlbums;
app.vars.currentAlbumRunId = 0;
window.openAlbum = app.fn.openAlbum;
}
