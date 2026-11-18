// app-part-13.js - Ailu renderer application
        updateTvKaraokeMeta();
      } else {
        if (sameLineCount) {
          state.syncedLyrics = newTextLines.map((lineText, idx) => {
            const oldLine = oldLines[idx];
            return {
              time: (oldLine && typeof oldLine.time === 'number') ? oldLine.time : -1,
              text: lineText,
              words: (oldLine && oldLine.text === lineText) ? oldLine.words : null
            };
          });
        } else {
          state.syncedLyrics = newTextLines.map(lineText => ({ time: -1, text: lineText }));
        }
        renderLyricsView();
        await loadSyncedLyrics(title, artist, state.loadToken);
      }
    } catch (e) {
      showToast('Failed to save lyrics: ' + e.message, 'error');
    }
  }

  if (el.btnAddCustomLyrics) el.btnAddCustomLyrics.addEventListener('click', openCustomLyricsEditor);
  if (el.btnTvkEditLyrics) el.btnTvkEditLyrics.addEventListener('click', openCustomLyricsEditor);
  if (el.btnCloseCustomLyrics) el.btnCloseCustomLyrics.addEventListener('click', closeCustomLyricsEditor);
  if (el.btnCancelCustomLyrics) el.btnCancelCustomLyrics.addEventListener('click', closeCustomLyricsEditor);
  if (el.btnSaveCustomLyrics) el.btnSaveCustomLyrics.addEventListener('click', saveCustomLyrics);

  if (el.customLyricsModal) {
    el.customLyricsModal.addEventListener('click', (e) => {
      if (e.target === el.customLyricsModal) closeCustomLyricsEditor();
    });
  }

  syncState = {
    active: false,
    canTap: false,
    track: null,
    lines: [],
    currentIndex: 0
  };

  async function openSyncMode() {
    if (!state.currentTrack) {
      showToast('Play a track first to sync lyrics', 'info');
      return;
    }

    if (state.syncedLyrics.length === 0) {
      showToast('Add lyrics first using the edit button, then sync them', 'info');
      return;
    }

    const defaultPreset = (Array.isArray(defaultPresets) && defaultPresets.find(p => p.id === 'p_default')) || defaultPresets[0];
    if (defaultPreset && typeof applyPreset === 'function') {
      applyPreset(defaultPreset);
    }
    if (el.nativeAudio) {
      el.nativeAudio.playbackRate = 1.0;
      el.nativeAudio.currentTime = 0;
    }

    syncState.active = true;
    syncState.canTap = false;
    syncState.track = { ...state.currentTrack };
    syncState.lines = state.syncedLyrics.map(l => {
      const isGap = !!l.isGap || /^\[?\s*(?:instrumental|music|intro|outro|solo)\s*\]?$/i.test(l.text || '');
      const text = isGap ? '[Instrumental]' : (l.text || '').trim();
      return { text, isGap, time: null };
    }).filter(l => l.text);
    syncState.currentIndex = 0;

    const titleGroup = document.querySelector('#sync-mode-overlay .settings-title-group');
    if (titleGroup && !document.getElementById('sync-slot-counter')) {
      const counter = document.createElement('div');
      counter.id = 'sync-slot-counter';
      counter.className = 'sync-slot-counter';
      counter.innerHTML = `<span id="sync-slot-cur">0</span><span class="sync-slot-sep">/</span><span id="sync-slot-tot">0</span><span class="sync-slot-lbl">lines synced</span>`;
      titleGroup.appendChild(counter);
    }

    renderSyncLines();
    if (el.syncModeOverlay) openModal(el.syncModeOverlay);

    playSmooth();

    const audio = el.nativeAudio;
    if (audio && audio.readyState < 3) {
      showToast('Loading audio...', 'info');
      await new Promise((resolve) => {
        let done = false;
        const cleanup = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          audio.removeEventListener('canplay', onReady);
          audio.removeEventListener('playing', onReady);
          if (syncState._canPlayCleanup === cleanup) syncState._canPlayCleanup = null;
          resolve();
        };
        const onReady = () => cleanup();
        const timer = setTimeout(cleanup, 5000);
        syncState._canPlayCleanup = cleanup;
        audio.addEventListener('canplay', onReady, { once: true });
        audio.addEventListener('playing', onReady, { once: true });
      });
    }

    if (!syncState.active) return;
    syncState.canTap = true;
    showToast('Click or tap each line when you hear it', 'info');
  }

  function updateSyncProgress() {
    const synced = syncState.lines.filter(l => l.time !== null).length;
    const total = syncState.lines.length;
    const curEl = document.getElementById('sync-slot-cur');
    const totEl = document.getElementById('sync-slot-tot');
    if (curEl) curEl.textContent = synced;
    if (totEl) totEl.textContent = total;
    if (el.syncProgressText) el.syncProgressText.textContent = `${synced} / ${total} lines synced`;
  }

  function renderSyncLines() {
    if (!el.syncModeLyrics) return;
    const prevTop = el.syncModeLyrics.scrollTop;
    el.syncModeLyrics.innerHTML = '';
    syncState.lines.forEach((line, idx) => {
      const div = document.createElement('div');
      div.className = 'sync-line';
      div.textContent = line.text;

      if (line.isGap || line.text === '[Instrumental]') {
        div.classList.add('sync-line-gap');
        div.innerHTML = `<span class="sync-gap-tag"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style="vertical-align:middle;margin-right:4px;"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>[Instrumental]</span>`;
      }

      if (line.time !== null) {
        div.classList.add('synced');
        const min = Math.floor(line.time / 60);
        const sec = (line.time % 60).toFixed(2);
        div.setAttribute('data-time', `[${min}:${sec.padStart(5, '0')}]`);
      }

      if (idx === syncState.currentIndex && line.time === null) {
        div.classList.add('next-line');
      }

      div.addEventListener('click', () => handleSyncLineClick(idx));
      el.syncModeLyrics.appendChild(div);
    });

    el.syncModeLyrics.scrollTop = prevTop;
    updateSyncProgress();

    const nextEl = el.syncModeLyrics.querySelector('.next-line');
    if (nextEl) {
      const c = el.syncModeLyrics;
      const cr = c.getBoundingClientRect(), nr = nextEl.getBoundingClientRect();
      animateLyricsScroll(c, c.scrollTop + (nr.top - cr.top) - c.clientHeight / 2 + nr.height / 2);
    }
  }

  function handleSyncLineClick(idx) {
    if (!syncState.active || !el.nativeAudio) return;
    if (!syncState.canTap) {
      showToast('Loading audio...', 'info');
      return;
    }
    if (idx < 0 || idx >= syncState.lines.length) return;

    const currentTime = el.nativeAudio.currentTime || 0;
    syncState.lines[idx].time = currentTime;

    let next = -1;
    for (let i = idx + 1; i < syncState.lines.length; i++) {
      if (syncState.lines[i].time === null) {
        next = i;
        break;
      }
    }
    syncState.currentIndex = next >= 0 ? next : syncState.lines.length;

    renderSyncLines();
  }

  function restartSync() {
    syncState.lines.forEach(l => l.time = null);
    syncState.currentIndex = 0;
    if (el.nativeAudio) el.nativeAudio.currentTime = 0;
    renderSyncLines();
    showToast('Sync restarted', 'info');
  }

  async function saveSyncAndExit() {
    const targetTrack = syncState.track || state.currentTrack;
    if (!targetTrack) return;

    const lrcLines = syncState.lines.map(line => {
      if (line.time !== null) {
        const min = Math.floor(line.time / 60);
        const sec = (line.time % 60).toFixed(2);
        return `[${min}:${sec.padStart(5, '0')}]${line.text}`;
      }
      return line.text;
    });
    const lrcContent = lrcLines.join('\n');

    const title = targetTrack.title || '';
    const artist = targetTrack.artist || '';

    try {
      const res = await fetch(
        `http://127.0.0.1:${state.serverPort}/api/save-custom-lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lyrics: lrcContent })
        }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed');

      showToast('Synced lyrics saved', 'info');
      closeSyncMode();
      lyricsSessionCache.clear();
      wordsSessionCache.clear();
      state.lastActiveLyricIdx = -1;
      state.forceLyricsScroll = true;
      state.forceSnapLyrics = true;
      await loadSyncedLyrics(title, artist, state.loadToken);
    } catch (e) {
      showToast('Failed to save synced lyrics: ' + e.message, 'error');
    }
  }

  function closeSyncMode() {
    if (syncState._canPlayCleanup) {
      syncState._canPlayCleanup();
      syncState._canPlayCleanup = null;
    }
    syncState.active = false;
    syncState.canTap = false;
    syncState.track = null;
    syncState.lines = [];
    syncState.currentIndex = 0;
    if (el.syncModeOverlay) {
      closeModal(el.syncModeOverlay);
      el.syncModeOverlay.classList.remove('visible');
      el.syncModeOverlay.classList.add('hidden');
    }
  }

  if (el.btnSyncLyrics) el.btnSyncLyrics.addEventListener('click', openSyncMode);
  if (el.btnTvkSyncLyrics) el.btnTvkSyncLyrics.addEventListener('click', openSyncMode);
  if (el.btnRestartSync) el.btnRestartSync.addEventListener('click', restartSync);
  if (el.btnSaveSync) el.btnSaveSync.addEventListener('click', saveSyncAndExit);
  if (el.btnCancelSync) el.btnCancelSync.addEventListener('click', closeSyncMode);

  if (el.syncModeOverlay) {
    el.syncModeOverlay.addEventListener('click', (e) => {
      if (e.target === el.syncModeOverlay) closeSyncMode();
    });
  }

  let isPauseFading = false;
  let frozenCurTime = 0;
  let smoothFadeToken = 0;
  let isAppClosing = false;
  window.addEventListener('beforeunload', () => {
    isAppClosing = true;
    saveLastPlaybackState();
  });

  function pauseSmooth() {
    saveLastPlaybackState();
    stopCrossfadeTail();
    state.isLoadingTrack = false;
    const curToken = ++smoothFadeToken;
    isPauseFading = true;
    frozenCurTime = (el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0;
    state.isPlaying = false;
    document.body.classList.remove('is-playing');
    setPlayPauseState(false, true);
    if (el.btnPlayPause) el.btnPlayPause.classList.remove('buffering');
    if (el.playbarSpinner) el.playbarSpinner.classList.add('hidden');
    if (el.playIcon) el.playIcon.classList.remove('hidden');
    if (el.pauseIcon) el.pauseIcon.classList.remove('hidden');
    stopVisualizers();
    if (el.coverContainer) el.coverContainer.classList.remove('spinning');
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
    }
    sendDiscordRpcUpdate(null, false);
    sendStateToServer();
    updateMediaSession();

    const audio = el.nativeAudio;
    if (isAppClosing || !audio || audio.paused) {
      isPauseFading = false;
      if (audioEngine && audioEngine.fadeGain && audioEngine.ctx) {
        try {
          audioEngine.fadeGain.gain.cancelScheduledValues(audioEngine.ctx.currentTime);
          audioEngine.fadeGain.gain.setValueAtTime(0, audioEngine.ctx.currentTime);
        } catch (e) {}
      }
      if (audio) {
        try { audio.pause(); } catch (e) {}
      }
      if (state.secondaryAudio) {
        try { state.secondaryAudio.pause(); } catch (e) {}
      }
      if (audioEngine && audioEngine.flushEffects) {
        audioEngine.flushEffects();
      }
      return;
    }

    if (audioEngine && audioEngine.fadeGain && audioEngine.ctx) {
      try {
        const ct = audioEngine.ctx.currentTime;
        audioEngine.fadeGain.gain.cancelScheduledValues(ct);
        audioEngine.fadeGain.gain.setTargetAtTime(0, ct, 0.035);
      } catch (e) {}
    }

    setTimeout(() => {
      if (curToken !== smoothFadeToken) return;
      if (audio) {
        try { audio.pause(); } catch (e) {}
      }
      if (state.secondaryAudio) {
        try { state.secondaryAudio.pause(); } catch (e) {}
      }
      if (audioEngine && audioEngine.flushEffects) {
        audioEngine.flushEffects();
      }
    }, 170);
  }

  async function playSmooth() {
    const curToken = ++smoothFadeToken;
    isPauseFading = false;
    state.isPlaying = true;
    document.body.classList.add('is-playing');
    setPlayPauseState(true, true);
    if (el.nativeAudio && el.nativeAudio.readyState >= 3) {
      if (el.btnPlayPause) el.btnPlayPause.classList.remove('buffering');
      if (el.playbarSpinner) el.playbarSpinner.classList.add('hidden');
    } else {
      setPlayPauseState(true, true);
    }
    if (el.playIcon) el.playIcon.classList.remove('hidden');
    if (el.pauseIcon) el.pauseIcon.classList.remove('hidden');

    initAudioContext();
    if (audioEngine && audioEngine.ctx && (audioEngine.ctx.state === 'suspended' || audioEngine.ctx.state === 'interrupted')) {
      audioEngine.ctx.resume().catch(() => {});
    }

    if (audioEngine && audioEngine.fadeGain && audioEngine.ctx) {
      try {
        const ct = audioEngine.ctx.currentTime;
        audioEngine.fadeGain.gain.cancelScheduledValues(ct);
        audioEngine.fadeGain.gain.setValueAtTime(1, ct);
      } catch (_) {}
    }

    applyAudioSettings();

    if (el.nativeAudio) {
      try {
        const playPromise = el.nativeAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(e => {
            if (!el.nativeAudio.getAttribute('src') || !state.currentTrack || state.currentTrack._gaveUp) return;
            if (curToken !== smoothFadeToken || !el.nativeAudio?.paused) return;
            const errName = (e && e.name) ? e.name : '';
            const errMsg = (e && e.message) ? e.message : '';
            if (errName === 'AbortError') return;
            if (errName === 'NotSupportedError' || /no supported source|failed to load/i.test(errMsg)) {
              if (!activeStreamRecovery) {
                recoverCurrentStream((el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0);
              }
              return;
            }
            console.warn('Play error:', e);
            state.isPlaying = false;
            updatePlayPauseButton(false, false);
            if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
          });
        }
      } catch (e) {
        console.warn('Play error:', e);
      }
    }

    hasDrawnPausedFrame = false;
    startVisualizers();
    if (el.coverContainer && state.vfx.vinylSpin) el.coverContainer.classList.add('spinning');
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
    }
    sendDiscordRpcUpdate(state.currentTrack, true);
    sendStateToServer();
    updateMediaSession();
    if (el.nativeAudio && el.nativeAudio.readyState < 3) {
      watchPlaybackStall();
    }
  }

  window.pauseSmooth = pauseSmooth;
  window.playSmooth = playSmooth;

  setTimeout(() => {
    const prewarmAudioGraph = () => {
      if (audioEngine && audioEngine.graphInitialized) return;
      if (el && el.nativeAudio) {
        try { initAudioContext(); } catch (_) {}
      }
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(prewarmAudioGraph, { timeout: 1500 });
    } else {
      prewarmAudioGraph();
    }
  }, 1200);

  async function startWaveIfIdle() {
    if (state.currentTrack) return false;
    if (!Array.isArray(state.vibeTracks) || state.vibeTracks.length === 0) {
      if (typeof fetchPersonalVibe === 'function') {
        await fetchPersonalVibe();
      }
    }
    if (Array.isArray(state.vibeTracks) && state.vibeTracks.length > 0) {
      state.queue = [...state.vibeTracks];
      state.queueIndex = 0;
      state.isRadioQueue = true;
      playTrack(state.queue[0], state.queue, 0);
      return true;
    }
    return false;
  }

  function togglePlayPause() {
    if (!state.currentTrack) {
      startWaveIfIdle();
      return;
    }
    if (state.currentTrack && (!el.nativeAudio || !el.nativeAudio.getAttribute('src'))) {
      const resumeSec = state._pendingResumeTime || 0;
      state._pendingResumeTime = 0;
      playTrack(state.currentTrack, state.queue, state.queueIndex).then(() => {
        if (resumeSec > 0 && el.nativeAudio) {
          const applyResume = () => { try { el.nativeAudio.currentTime = resumeSec; } catch (_) {} };
          if (el.nativeAudio.readyState >= 1) applyResume();
          else el.nativeAudio.addEventListener('loadedmetadata', applyResume, { once: true });
        }
      });
      return;
    }
    if (state.isLoadingTrack) {
      if (state.currentAbortController) {
        try { state.currentAbortController.abort(); } catch (_) {}
      }
      state.isLoadingTrack = false;
      pauseSmooth();
      updatePlayPauseButton(false, false);
      return;
    }
    if (state.isPlaying) {
      pauseSmooth();
    } else {
      playSmooth();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'MediaPlayPause' || e.key === 'MediaPlayPause') {
      e.preventDefault();
      e.stopImmediatePropagation();
      togglePlayPause();
      return;
    }
    if (e.code === 'MediaTrackNext' || e.key === 'MediaTrackNext') {
      e.preventDefault();
      e.stopImmediatePropagation();
      playNext();
      return;
    }
    if (e.code === 'MediaTrackPrevious' || e.key === 'MediaTrackPrevious') {
      e.preventDefault();
      e.stopImmediatePropagation();
      playPrev();
      return;
    }
    if (e.code === 'MediaStop' || e.key === 'MediaStop') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (state.isPlaying) pauseSmooth();
      return;
    }

    const isMod = e.ctrlKey || e.metaKey;
    if (isMod && (e.shiftKey || e.altKey)) {
      if (e.code === 'Space') {
        e.preventDefault();
        e.stopImmediatePropagation();
        togglePlayPause();
        return;
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopImmediatePropagation();
        playNext();
        return;
      }
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        e.stopImmediatePropagation();
        playPrev();
        return;
      }
      if (e.code === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
        if (audio) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
        return;
      }
      if (e.code === 'ArrowDown') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
        if (audio) audio.currentTime = Math.max(0, audio.currentTime - 5);
        return;
      }
    }

    if (!runKeyboardShortcut(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const active = document.activeElement;
    if (active && (active.tagName === 'BUTTON' || active.classList.contains('track-row')) && typeof active.blur === 'function') active.blur();
  }, true);

  function recordPlayedIndex(idx) {
    if (typeof idx !== 'number' || idx < 0) return;
    const h = state.queueHistory;
    if (h[h.length - 1] !== idx) h.push(idx);
    if (h.length > 200) h.shift();
  }


  function autoplayEnabled() {
    return getAdv('autoplay', true);
  }

  function autoplayArtistList(track) {
    return String((track && track.artist) || '')
      .split(/,|&| feat\.? | ft\.? | x /i)
      .map(a => a.trim())
      .filter(Boolean);
  }

  async function buildAutoplayCandidates() {
    const port = state.serverPort || 38472;
    const queue = (state.queue || []).filter(Boolean);
    const seenIds = new Set();
    const seenKeys = new Set();
    const remember = (t) => {
      const id = getTrackCanonicalId(t);
      if (id) seenIds.add(id);
      const k = getTrackNormalizedKey(t.artist, t.title);
      if (k) seenKeys.add(k);
    };
    queue.forEach(remember);
    (state.history || []).slice(0, 60).forEach(t => { if (t) remember(t); });

    const usable = (t) => {
      if (!t || !t.title) return false;
      if (isTrackBlocked(t) || isArtistBlocked(t.artist)) return false;
      const id = getTrackCanonicalId(t);
      const k = getTrackNormalizedKey(t.artist, t.title);
      if ((id && seenIds.has(id)) || (k && seenKeys.has(k))) return false;
      return true;
    };

    const current = state.currentTrack || queue[queue.length - 1];
    const ordered = [];
    const counts = new Map();
    autoplayArtistList(current).forEach(a => ordered.push(a));
    queue.forEach(t => autoplayArtistList(t).forEach(a => counts.set(a, (counts.get(a) || 0) + 1)));
    Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).forEach(([a]) => {
      if (!ordered.some(x => x.toLowerCase() === a.toLowerCase())) ordered.push(a);
    });
    const queueArtists = new Set(ordered.map(a => normalizeArtistName(a)));

    const fetchJson = async (url, options, ms) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      try {
        const res = await fetch(url, Object.assign({ signal: ctrl.signal }, options || {}));
        return await res.json();
      } finally {
        clearTimeout(timer);
      }
    };

    const sameArtist = [];
    const artistJobs = ordered.slice(0, 4).map(name =>
      fetchJson(`http://127.0.0.1:${port}/api/artist?name=${encodeURIComponent(name)}`, null, 8000)
        .then(data => (data && data.success && data.artist && Array.isArray(data.artist.tracks)) ? data.artist.tracks : [])
        .catch(() => [])
    );
    const artistResults = await Promise.all(artistJobs);
    artistResults.forEach(list => {
      const fresh = list.filter(t => usable(t) && !isTrackFavorited(t));
      fresh.slice(0, 3).forEach(t => {
        if (usable(t)) {
          sameArtist.push(t);
          remember(t);
        }
      });
    });

    let wave = [];
    try {
      const taste = await computeTasteProfile();
      const data = await fetchJson(`http://127.0.0.1:${port}/api/vibe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'youtube',
          limit: 12,
          clientProfile: taste,
          seeds: taste.seeds || [],
          avoid: getWaveAvoid()
        })
      }, 9000);
      if (data && data.success && Array.isArray(data.tracks)) {
        wave = data.tracks.filter(t => usable(t) && !autoplayArtistList(t).some(a => queueArtists.has(normalizeArtistName(a))));
        wave.forEach(remember);
      }
    } catch (_) {}

    return sameArtist.slice(0, 2).concat(wave, sameArtist.slice(2));
  }

  async function ensureAutoplayBuffer() {
    if (!autoplayEnabled() || !state.currentTrack) return;
    if (!Array.isArray(state.queue)) state.queue = [];
    if (!Array.isArray(state._autoplayPool)) state._autoplayPool = [];

    const popFromPoolToQueue = () => {
      let popped = false;
      while ((state.queue.length - 1 - state.queueIndex) < 5 && state._autoplayPool.length > 0) {
        const cand = state._autoplayPool.shift();
        if (!cand || !cand.title) continue;
        if (typeof isTrackBlocked === 'function' && isTrackBlocked(cand)) continue;
        if (typeof isArtistBlocked === 'function' && isArtistBlocked(cand.artist)) continue;
        if (typeof isTrackFailedOrUnavailable === 'function' && isTrackFailedOrUnavailable(cand)) continue;

        const candKey = (cand.artist && cand.title && typeof getTrackNormalizedKey === 'function')
          ? getTrackNormalizedKey(cand.artist, cand.title)
          : '';
        const candId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(cand) : '') || cand.id;

        const alreadyInQueue = state.queue.some(existing => {
          if (!existing) return false;
          const eId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(existing) : '') || existing.id;
          if (candId && eId && candId === eId) return true;
          if (candKey && existing.artist && existing.title && typeof getTrackNormalizedKey === 'function') {
            if (getTrackNormalizedKey(existing.artist, existing.title) === candKey) return true;
          }
          if (typeof isDuplicateOrVariantTrack === 'function' && isDuplicateOrVariantTrack(cand, existing)) return true;
          return false;
        });

        if (alreadyInQueue) continue;

        cand._isAutoplay = true;
        state.queue.push(cand);
        popped = true;
      }
      return popped;
    };

    const didPop = popFromPoolToQueue();
    if (didPop) {
      if (typeof updateQueueBadge === 'function') updateQueueBadge();
      if (state.currentView === 'queue' && typeof renderQueueView === 'function') {
        renderQueueView();
      }
      if (typeof window.refreshQueuePanel === 'function') {
        window.refreshQueuePanel();
      }
      if (typeof currentSidebarLibFilter !== 'undefined' && currentSidebarLibFilter === 'queue' && typeof renderSidebarLibraryFeed === 'function') {
        renderSidebarLibraryFeed(false);
      }
    }

    if ((state.queue.length - 1 - state.queueIndex) >= 5 && state._autoplayPool.length >= 3) {
      prefetchUpcomingQueueStreams();
      return;
    }

    if (((state.queue.length - 1 - state.queueIndex) < 5 || state._autoplayPool.length < 3) && !state._autoplayBuffering) {
      state._autoplayBuffering = true;
      try {
        const port = state.serverPort || 38472;
        const seeds = (state._autoplayAnchorSeeds && state._autoplayAnchorSeeds.length)
          ? state._autoplayAnchorSeeds
          : [{
              artist: state.currentTrack.artist || '',
              title: state.currentTrack.title || '',
              id: state.currentTrack.id || '',
              weight: 3
            }];
        if (!state._autoplayAnchorSeeds || !state._autoplayAnchorSeeds.length) {
          state._autoplayAnchorSeeds = seeds;
        }

        const avoidIds = new Set();
        const avoidKeys = new Set();
        const blockedArtists = typeof getBlockedArtists === 'function' ? getBlockedArtists() : [];

        const addAvoid = (t) => {
          if (!t) return;
          const id = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || t.id;
          if (id) avoidIds.add(id);
          const key = (t.artist && t.title && typeof getTrackNormalizedKey === 'function')
            ? getTrackNormalizedKey(t.artist, t.title)
            : '';
          if (key) avoidKeys.add(key);
        };

        (state.queue || []).forEach(addAvoid);
        (state._autoplayPool || []).forEach(addAvoid);
        (Array.isArray(state.history) ? state.history.slice(0, 40) : []).forEach(addAvoid);

        const payload = {
          platform: 'youtube',
          limit: 15,
          refresh: true,
          history: [],
          favorites: [],
          seeds,
          avoid: {
            ids: Array.from(avoidIds),
            keys: Array.from(avoidKeys),
            artists: blockedArtists
          }
        };

        const res = await fetch(`http://127.0.0.1:${port}/api/vibe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!autoplayEnabled() || !state.currentTrack) return;

        if (data && data.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
          for (const tr of data.tracks) {
            if (!tr || !tr.title) continue;
            if (typeof isTrackBlocked === 'function' && isTrackBlocked(tr)) continue;
            if (typeof isArtistBlocked === 'function' && isArtistBlocked(tr.artist)) continue;
            if (typeof isTrackFailedOrUnavailable === 'function' && isTrackFailedOrUnavailable(tr)) continue;

            const trKey = (tr.artist && tr.title && typeof getTrackNormalizedKey === 'function')
              ? getTrackNormalizedKey(tr.artist, tr.title)
              : '';
            const trId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(tr) : '') || tr.id;

            const matchesTrack = (existing) => {
              if (!existing) return false;
              const eId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(existing) : '') || existing.id;
              if (trId && eId && trId === eId) return true;
              if (trKey && existing.artist && existing.title && typeof getTrackNormalizedKey === 'function') {
                if (getTrackNormalizedKey(existing.artist, existing.title) === trKey) return true;
              }
              if (typeof isDuplicateOrVariantTrack === 'function' && isDuplicateOrVariantTrack(tr, existing)) return true;
              return false;
            };

            if (state.queue.some(matchesTrack)) continue;
            if (state._autoplayPool.some(matchesTrack)) continue;

            state._autoplayPool.push(tr);
          }

          const addedMore = popFromPoolToQueue();
          if (addedMore || didPop) {
            if (typeof updateQueueBadge === 'function') updateQueueBadge();
            if (state.currentView === 'queue' && typeof renderQueueView === 'function') {
              renderQueueView();
            }
            if (typeof window.refreshQueuePanel === 'function') {
              window.refreshQueuePanel();
            }
            if (typeof currentSidebarLibFilter !== 'undefined' && currentSidebarLibFilter === 'queue' && typeof renderSidebarLibraryFeed === 'function') {
              renderSidebarLibraryFeed(false);
            }
          }
        }
      } catch (err) {
        console.warn('Autoplay buffer error:', err);
      } finally {
        state._autoplayBuffering = false;
        if (state.queue && state.queueIndex < state.queue.length - 1) {
          prefetchUpcomingQueueStreams();
        }
