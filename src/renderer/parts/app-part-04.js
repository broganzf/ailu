// app-part-04.js - Ailu renderer application

      const origCanonicalId = targetTrack ? getTrackCanonicalId(targetTrack) : '';
      if (origCanonicalId) {
        saveTrackRename(origCanonicalId, newTitle, newArtist, newAlbum, newUrl);
      }

      const applyUpdatesToTrack = (t) => {
        if (!t) return;
        t.title = newTitle;
        t.artist = newArtist;
        t.album = newAlbum;
        t.url = newUrl;
        if (urlChanged) {
          delete t._preloadedStreamUrl;
          delete t.resolvedYtId;
        }
        if (ytId) {
          t.id = ytId;
          t.resolvedYtId = ytId;
        }
      };

      if (targetTrack) {
        applyUpdatesToTrack(targetTrack);
        const newCanonicalId = getTrackCanonicalId(targetTrack);
        if (newCanonicalId && newCanonicalId !== origCanonicalId) {
          saveTrackRename(newCanonicalId, newTitle, newArtist, newAlbum, newUrl);
        }
      }

      const isCurrentPlayingTarget = state.currentTrack && targetTrack && (
        state.currentTrack === targetTrack ||
        isSameTrack(state.currentTrack, targetTrack) ||
        (origCanonicalId && getTrackCanonicalId(state.currentTrack) === origCanonicalId)
      );

      if (state.currentTrack && isCurrentPlayingTarget) {
        applyUpdatesToTrack(state.currentTrack);
        updateNowPlayingUI(state.currentTrack);
      }

      const updateArr = (arr) => {
        let updated = false;
        if (!Array.isArray(arr)) return false;
        arr.forEach(t => {
          if (!t) return;
          const matchTarget = (targetTrack?.id && t.id === targetTrack.id) ||
                              (origCanonicalId && getTrackCanonicalId(t) === origCanonicalId) ||
                              (targetTrack && isSameTrack(t, targetTrack));
          if (matchTarget) {
            applyUpdatesToTrack(t);
            updated = true;
          }
        });
        return updated;
      };

      if (updateArr(state.history)) localStorage.setItem('devsize_history', JSON.stringify(state.history));
      if (updateArr(state.favorites)) localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
      if (updateArr(state.queue)) renderQueueView();

      if (Array.isArray(state.playlists)) {
        let plChanged = false;
        state.playlists.forEach(pl => {
          if (Array.isArray(pl.tracks) && updateArr(pl.tracks)) plChanged = true;
        });
        if (plChanged) localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
      }

      if (isCurrentPlayingTarget) {
        if (urlChanged) {
          playTrack(state.currentTrack);
        }
      }

      if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') renderFavoritesView();
      if (state.currentView === 'playlist-detail' && typeof renderPlaylistDetailView === 'function' && state.selectedPlaylist) renderPlaylistDetailView(state.selectedPlaylist);
      if (state.currentView === 'history' && typeof renderHistoryView === 'function') renderHistoryView();

      sendStateToServer();
      sendDiscordRpcUpdate(state.currentTrack, state.isPlaying);
      updateMediaSession();

      if (el.renameTrackModal) closeModal(el.renameTrackModal);
      state.renamingTrack = null;
      showToast('Track info updated', 'info');
    });
  }

  const audioEngine = new window.AiluAudioEngine();
  window.audioEngine = audioEngine;
  let hlsInstance = null;
  animationFrameId = null;

  let lastKnownAudioTime = 0;
  let lastAudioTimePerf = 0;
  function getSmoothAudioTime() {
    if (!el.nativeAudio) {
      return (audioEngine && audioEngine.getCurrentTime) ? audioEngine.getCurrentTime() : 0;
    }
    const raw = Number.isFinite(el.nativeAudio.currentTime) ? el.nativeAudio.currentTime : 0;
    const now = performance.now();
    if (!state.isPlaying || el.nativeAudio.paused) {
      lastKnownAudioTime = raw;
      lastAudioTimePerf = now;
      return raw;
    }
    if (Math.abs(raw - lastKnownAudioTime) > 0.001) {
      lastKnownAudioTime = raw;
      lastAudioTimePerf = now;
      return raw;
    }
    const dt = Math.max(0, (now - lastAudioTimePerf) / 1000);
    const playbackRate = el.nativeAudio.playbackRate || 1.0;
    return lastKnownAudioTime + Math.min(dt * playbackRate, 0.25);
  }

  let levelAvgDb = -120;
  function normalizeEnabled() {
    if (state._cachedNormalizeEnabled === undefined || state._cachedNormalizeEnabled === null) {
      state._cachedNormalizeEnabled = localStorage.getItem('ailu_audio_normalize') === '1';
    }
    return state._cachedNormalizeEnabled;
  }
  function resetLevelWatcher() { levelAvgDb = -120; if (audioEngine && audioEngine.setNormalizeGainDb) audioEngine.setNormalizeGainDb(0); }
  setInterval(() => {
    const audio = el.nativeAudio;
    if (!audioEngine || !audioEngine.getLevelDb || !audio || audio.paused || !state.isPlaying) return;
    if (!normalizeEnabled()) {
      if (levelAvgDb > -120) resetLevelWatcher();
      return;
    }
    const db = audioEngine.getLevelDb();
    if (db > -50) {
      levelAvgDb = levelAvgDb <= -120 ? db : levelAvgDb + (db - levelAvgDb) * 0.05;
      const gainDb = Math.max(-9, Math.min(9, -17 - levelAvgDb));
      audioEngine.setNormalizeGainDb(gainDb);
    }
  }, 100);

  syncSettingsSlidersToState();
  updateHqRouting();
  renderPresets();

  function initAudioContext() {
    audioEngine.init(el.nativeAudio);
    
    if (audioEngine.ctx && audioEngine.ctx.state === 'suspended') {
      audioEngine.ctx.resume().catch(() => {});
    }
    
    audioEngine.setHqEnabled(state.hqEnabled);
    audioEngine.setHqSettings(state.hqSettings);
    audioEngine.setAudioSettings(state.audioSettings);
    audioEngine.setVolume(state.volume, state.isMuted);
    
    startVisualizers();
  }

  function updateHqRouting() {
    audioEngine.setHqEnabled(state.hqEnabled);
    if (el.btnToggleHqAudio) el.btnToggleHqAudio.classList.toggle('active', !!state.hqEnabled);
    if (el.hqPanelWrapper) el.hqPanelWrapper.classList.toggle('expanded', !!state.hqEnabled);
    if (el.hqEnhancerCard) el.hqEnhancerCard.classList.toggle('is-expanded', !!state.hqEnabled);
  }

  let soundSettingsSaveTimer = null;
  function persistSoundSettings() {
    if (!soundPersistenceEnabled) return;
    if (soundSettingsSaveTimer) clearTimeout(soundSettingsSaveTimer);
    soundSettingsSaveTimer = setTimeout(() => {
      soundSettingsSaveTimer = null;
      try {
        localStorage.setItem('ailu_hq_enabled', state.hqEnabled ? '1' : '0');
        localStorage.setItem('ailu_hq_settings', JSON.stringify(state.hqSettings));
        localStorage.setItem('ailu_audio_settings', JSON.stringify(state.audioSettings));
        localStorage.setItem('ailu_active_preset', state.activePresetId || '');
      } catch (e) {
        console.warn('Failed to save sound settings', e);
      }
    }, 300);
  }

  function applyHqSettings() {
    updateHqRouting();
    audioEngine.setHqSettings(state.hqSettings);
    persistSoundSettings();
  }
  
  function applyAudioSettings() {
    audioEngine.setAudioSettings(state.audioSettings);
    audioEngine.setVolume(state.volume, state.isMuted);
    audioEngine.applySettings(el.nativeAudio);
    if (el.nativeAudio && Number.isFinite(el.nativeAudio.playbackRate) && el.nativeAudio.playbackRate > 0) {
      el.nativeAudio.defaultPlaybackRate = el.nativeAudio.playbackRate;
    }
    persistSoundSettings();
    
    if (el.settingsModifiedDot) {
      if (audioEngine.isModified()) {
        el.settingsModifiedDot.classList.remove('hidden');
      } else {
        el.settingsModifiedDot.classList.add('hidden');
      }
    }
  }


  let cachedTrackWidth = 0;
  let cachedTrackHeight = 40;
  let cachedTvkWidth = 0;
  let cachedTvkHeight = 0;
  let cachedTvkProgWidth = 320;
  let tvkSmoothedHeights = null;
  let barBgSmoothedHeights = null;
  let vizPrev = null;
  function vizSettings() {
    if (!state._cachedVizSettings) {
      const smooth = Math.min(0.95, Math.max(0, (parseInt(localStorage.getItem('ailu_viz_smooth') || '55', 10)) / 100));
      const sens = Math.min(3, Math.max(0, (parseInt(localStorage.getItem('ailu_viz_sens') || '100', 10)) / 100));
      state._cachedVizSettings = { smooth, sens };
    }
    return state._cachedVizSettings;
  }

  function resizeCanvases() {
    const dpr = window.devicePixelRatio || 1;
    if (el.scrubberTrack) {
      let scrubberCanvas = el.scrubberCanvas || document.getElementById('squiggly-canvas');
      if (!scrubberCanvas) {
        scrubberCanvas = document.createElement('canvas');
        scrubberCanvas.id = 'squiggly-canvas';
        scrubberCanvas.className = 'squiggly-canvas';
        el.scrubberTrack.appendChild(scrubberCanvas);
      }
      el.scrubberCanvas = scrubberCanvas;
      if (!el.scrubberTrack._roBound && window.ResizeObserver) {
        el.scrubberTrack._roBound = true;
        new ResizeObserver(() => resizeCanvases()).observe(el.scrubberTrack);
      }
      const rw = Math.max(100, el.scrubberTrack.clientWidth || Math.round(el.scrubberTrack.getBoundingClientRect().width) || 300);
      const rh = 40;
      cachedTrackWidth = rw;
      cachedTrackHeight = rh;
      hasDrawnPausedFrame = false;
      scrubberCanvas.width = Math.round(rw * dpr);
      scrubberCanvas.height = Math.round(rh * dpr);
      scrubberCanvas.style.width = `${rw}px`;
      scrubberCanvas.style.height = '40px';
      const ctx = scrubberCanvas.getContext('2d');
      ctx.resetTransform();
      ctx.scale(dpr, dpr);
    }
    if (el.visualizerCanvas) {
      el.visualizerCanvas.width = 60 * dpr;
      el.visualizerCanvas.height = 24 * dpr;
      el.visualizerCanvas.style.width = '60px';
      el.visualizerCanvas.style.height = '24px';
      const ctx = el.visualizerCanvas.getContext('2d');
      ctx.resetTransform();
      ctx.scale(dpr, dpr);
    }
    const tvkCanvas = document.getElementById('tvk-visualizer-canvas');
    if (tvkCanvas) {
      const isNoLyrics = el.tvKaraoke && el.tvKaraoke.classList.contains('tv-nolyrics');
      const isSwift = isNoLyrics || (typeof getVizStyle === 'function' && getVizStyle() === 'swift');
      let cssW, cssH;
      if (isNoLyrics) {
        const sideW = Math.min(620, Math.max(340, Math.round(window.innerWidth * 0.42)));
        cssW = sideW;
        cssH = sideW;
      } else {
        cssW = isSwift
          ? Math.min(1200, Math.max(640, Math.round(window.innerWidth * 0.85)))
          : Math.min(760, Math.max(360, Math.round(window.innerWidth * 0.64)));
        cssH = isSwift
          ? Math.min(360, Math.max(220, Math.round(window.innerHeight * 0.38)))
          : Math.min(84, Math.max(52, Math.round(window.innerHeight * 0.085)));
      }
      cachedTvkWidth = cssW;
      cachedTvkHeight = cssH;
      tvkCanvas.width = Math.round(cssW * dpr);
      tvkCanvas.height = Math.round(cssH * dpr);
      tvkCanvas.style.width = `${cssW}px`;
      tvkCanvas.style.height = `${cssH}px`;
      const ctx = tvkCanvas.getContext('2d');
      if (ctx) {
        ctx.resetTransform();
        ctx.scale(dpr, dpr);
      }
    }
    const barBgCanvas = document.getElementById('bottom-visualizer') || document.getElementById('playbar-bg-visualizer');
    if (barBgCanvas && el.playbar) {
      const dpr = window.devicePixelRatio || 1;
      const bw = el.playbar.clientWidth;
      const bh = el.playbar.clientHeight || 88;
      barBgCanvas.width = Math.round(bw * dpr);
      barBgCanvas.height = Math.round(bh * dpr);
      barBgCanvas.style.width = `${bw}px`;
      barBgCanvas.style.height = `${bh}px`;
      const bctx = barBgCanvas.getContext('2d');
      if (bctx) { bctx.resetTransform(); bctx.scale(dpr, dpr); }
    }
    const npCanvas = document.getElementById('np-visualizer-canvas');
    if (npCanvas && el.rightPanel) {
      const nw = el.rightPanel.clientWidth || 320;
      const nh = el.rightPanel.clientHeight || 480;
      npCanvas.width = Math.round(nw * dpr);
      npCanvas.height = Math.round(nh * dpr);
      npCanvas.style.width = nw + 'px';
      npCanvas.style.height = nh + 'px';
      const nctx = npCanvas.getContext('2d');
      if (nctx) { nctx.resetTransform(); nctx.scale(dpr, dpr); }
    }
    const tvkProgRow = document.getElementById('tvk-progress-row') || document.querySelector('.tvk-progress-row');
    if (tvkProgRow) {
      let tvkSquiggly = document.getElementById('tvk-squiggly-canvas');
      if (!tvkSquiggly) {
        tvkSquiggly = document.createElement('canvas');
        tvkSquiggly.id = 'tvk-squiggly-canvas';
        tvkSquiggly.className = 'tvk-squiggly-canvas';
        tvkProgRow.appendChild(tvkSquiggly);
      }
      const rect = tvkProgRow.getBoundingClientRect();
      cachedTvkProgWidth = Math.max(220, Math.round(rect.width || tvkProgRow.clientWidth || 320));
      const rw = cachedTvkProgWidth;
      const rh = 36;
      tvkSquiggly.width = Math.round(rw * dpr);
      tvkSquiggly.height = Math.round(rh * dpr);
      tvkSquiggly.style.width = '100%';
      tvkSquiggly.style.height = '100%';
      const tctx = tvkSquiggly.getContext('2d');
      if (tctx) {
        tctx.resetTransform();
        tctx.scale(dpr, dpr);
      }
    }
  }
  window.addEventListener('resize', resizeCanvases);
  setTimeout(resizeCanvases, 100);

  let smoothAmplitude = 0;
  let smoothPhase = 0;
  let scrubPhase = 0;
  let scrubProgress = 0;
  let scrubPrevKnobX = null;
  let scrubKnobAnim = 0;
  let scrubThicknessAnim = 0;
  let tvkThicknessAnim = 0;
  let scrubLastTime = 0;
  let lastDisplayedSec = -1;
  let lastDisplayedDur = -1;
  let lastTimeupdateSec = -1;
  let miniCanvasHasDrawn = false;
  let tvkCanvasHasDrawn = false;
  let barBgCanvasHasDrawn = false;
  let npCanvasHasDrawn = false;
  let tvkFadeOutRaf = null;

  function fadeOutTvkVisualizer() {
    if (tvkFadeOutRaf) { cancelAnimationFrame(tvkFadeOutRaf); tvkFadeOutRaf = null; }
    const tvkCanvas = document.getElementById('tvk-visualizer-canvas');
    if (!tvkCanvas) return;
    const tvkCtx = tvkCanvas.getContext('2d');
    if (!tvkCtx) return;
    const w = cachedTvkWidth || (tvkCanvas.width / (window.devicePixelRatio || 1)) || 500;
    const h = cachedTvkHeight || (tvkCanvas.height / (window.devicePixelRatio || 1)) || 64;
    let fadeStep = 0;
    function decay() {
      if (state.isPlaying) {
        tvkFadeOutRaf = null;
        return;
      }
      fadeStep++;
      let stillActive = false;
      if (tvkSmoothedHeights) {
        for (let i = 0; i < tvkSmoothedHeights.length; i++) {
          tvkSmoothedHeights[i] *= 0.88;
          if (tvkSmoothedHeights[i] > 0.4) stillActive = true;
          else tvkSmoothedHeights[i] = 0;
        }
      }
      tvkCtx.clearRect(0, 0, w, h);
      if (tvkSmoothedHeights && stillActive && fadeStep < 35) {
        const tvkVisColor = (state && state.tvkFg) || '#ffffff';
        const barCount = tvkSmoothedHeights.length;
        const gap = Math.max(3, Math.min(6, Math.round(w / 115)));
        const totalGap = gap * (barCount - 1);
        const barWidth = Math.max(4, Math.floor((w - totalGap) / barCount));
        const usedWidth = barCount * barWidth + totalGap;
        const startX = Math.max(0, (w - usedWidth) / 2);
        tvkCtx.save();
        tvkCtx.globalAlpha = Math.max(0, (1 - fadeStep / 35) * 0.85);
        for (let i = 0; i < barCount; i++) {
          const barH = tvkSmoothedHeights[i];
          if (barH > 0) {
            const x = startX + i * (barWidth + gap);
            const y = h - barH;
            tvkCtx.fillStyle = tvkVisColor;
            tvkCtx.beginPath();
            tvkCtx.roundRect(x, y, Math.max(0, barWidth), Math.max(0, barH), Math.max(0, Math.min(barWidth / 2, 3)));
            tvkCtx.fill();
          }
        }
        tvkCtx.restore();
        tvkFadeOutRaf = requestAnimationFrame(decay);
      } else {
        tvkCtx.clearRect(0, 0, w, h);
        tvkSmoothedHeights = null;
        tvkFadeOutRaf = null;
      }
    }
    decay();
  }

  function stopVisualizers() {
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
    const miniCanvas = el.visualizerCanvas;
    const miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;
    if (miniCtx && miniCanvas) miniCtx.clearRect(0, 0, 60, 24);
    fadeOutTvkVisualizer();
    if (audioEngine && audioEngine.setAnalyserEnabled) {
      audioEngine.setAnalyserEnabled(false);
    }
    if (el.coverContainer && el.coverContainer.style.transform) {
      el.coverContainer.style.transform = '';
    }
  }

  let cachedVizStyle = localStorage.getItem('ailu_viz_style') || (localStorage.getItem('ailu_viz_connected') === '1' ? 'wave' : 'bars');
  let cachedVizConnected = cachedVizStyle === 'wave';
  let cachedBarWaveEnabled = localStorage.getItem('ailu_bar_wave') === '1';
  let cachedNpVizEnabled = localStorage.getItem('ailu_np_viz') !== '0';
  let cachedProgressBgEnabled = localStorage.getItem('ailu_progress_bg') !== 'false';
  let cachedBarVizBehind = (localStorage.getItem('ailu_bar_viz_pos') || 'behind') === 'behind';

  function syncVizSettingsCache() {
    cachedVizStyle = localStorage.getItem('ailu_viz_style') || (localStorage.getItem('ailu_viz_connected') === '1' ? 'wave' : 'bars');
    cachedVizConnected = cachedVizStyle === 'wave';
    cachedBarWaveEnabled = localStorage.getItem('ailu_bar_wave') === '1';
    cachedNpVizEnabled = localStorage.getItem('ailu_np_viz') !== '0';
    cachedProgressBgEnabled = localStorage.getItem('ailu_progress_bg') !== 'false';
    cachedBarVizBehind = document.body ? document.body.classList.contains('bar-viz-behind') : ((localStorage.getItem('ailu_bar_viz_pos') || 'behind') === 'behind');
  }

  function isAnyVisualizerNeeded(overrideBarWave) {
    const barWave = typeof overrideBarWave === 'boolean' ? overrideBarWave : (localStorage.getItem('ailu_bar_wave') === '1');
    const bassPulse = Boolean(state.vfx && state.vfx.bassPulse);
    const tvkVis = localStorage.getItem('ailu_tvk_visualizer') === 'true' || localStorage.getItem('ailu_tvk_visualizer_lyrics') === 'true';
    const isTvkOpen = state.currentView === 'lyrics' || Boolean(document.getElementById('tvk-view') && !document.getElementById('tvk-view').classList.contains('hidden'));
    const tvkActive = tvkVis && isTvkOpen;
    const npVis = localStorage.getItem('ailu_np_viz') !== '0';
    const isNpOpen = Boolean(state.isRightPanelOpen && el.rightPanel && !el.rightPanel.classList.contains('hidden'));
    const npActive = npVis && isNpOpen;
    return barWave || bassPulse || tvkActive || npActive;
  }

  function getVizStyle() {
    return cachedVizStyle;
  }

  function isVizConnectedMode() {
    return cachedVizConnected;
  }
  let liquidWavePhase = 0;
  const liquidSpringNodes = new Float32Array(36);
  const liquidVelocityNodes = new Float32Array(36);

  function drawConnectedLiquidWave(ctx, w, h, heights, color) {
    const rawN = heights.length;
    if (!rawN || w <= 0 || h <= 0) return;
    liquidWavePhase += 0.075;

    const count = 34;
    if (!ctx.canvas._springNodes || ctx.canvas._springNodes.length !== count) {
      ctx.canvas._springNodes = new Float32Array(count);
    }
    const springNodes = ctx.canvas._springNodes;

    let peakEnergy = 0;
    for (let i = 0; i < rawN; i++) {
      if (heights[i] > peakEnergy) peakEnergy = heights[i];
    }
    const maxRef = Math.max(h * 0.55, 16);

    for (let i = 0; i < count; i++) {
      const normX = i / (count - 1);
      const centerDist = Math.abs(normX - 0.5) * 2;
      const isRightSide = normX >= 0.5;
      const mappedBin = isRightSide
        ? Math.pow(centerDist, 0.82) * Math.min(rawN - 1, 18)
        : Math.pow(centerDist, 0.78) * Math.min(rawN - 1, 15);
      const b0 = Math.floor(mappedBin);
      const b1 = Math.min(rawN - 1, b0 + 1);
      const frac = mappedBin - b0;
      const rawH = (heights[b0] || 0) * (1 - frac) + (heights[b1] || 0) * frac;

      const cleanSignal = Math.max(0, rawH - 0.5);
      const normSig = Math.min(1, cleanSignal / maxRef);
      const boosted = Math.pow(normSig, 0.55) * h * 0.92;

      const windowEnv = Math.pow(Math.sin(normX * Math.PI), 0.58);
      const harmonic = boosted > 0.6
        ? (Math.sin(i * 0.65 + liquidWavePhase) * 0.14 + Math.cos(i * 0.35 - liquidWavePhase * 1.3) * 0.09) * boosted
        : 0;
      const target = Math.max(0, Math.min(h - 1.5, (boosted + harmonic) * windowEnv));

      const cur = springNodes[i] || 0;
      if (target > cur) {
        springNodes[i] = cur + (target - cur) * 0.68;
      } else {
        springNodes[i] = cur + (target - cur) * 0.22;
      }
      if (springNodes[i] < 0.15) springNodes[i] = 0;
    }

    const pts = [{ x: 0, y: h }];
    const stepX = w / (count + 1);
    for (let i = 0; i < count; i++) {
      const nPrev = springNodes[Math.max(0, i - 1)];
      const nCur = springNodes[i];
      const nNext = springNodes[Math.min(count - 1, i + 1)];
      const val = nPrev * 0.2 + nCur * 0.6 + nNext * 0.2;
      pts.push({ x: (i + 1) * stepX, y: Math.max(1, h - val) });
    }
    pts.push({ x: w, y: h });

    ctx.save();
    if (color) ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const tension = 0.18;
      const cp1x = p1.x + (p2.x - p0.x) * tension;
      const cp1y = Math.max(0.5, Math.min(h, p1.y + (p2.y - p0.y) * tension));
      const cp2x = p2.x - (p3.x - p1.x) * tension;
      const cp2y = Math.max(0.5, Math.min(h, p2.y - (p3.y - p1.y) * tension));
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  var swiftRot = 0;
  var swiftBars = new Float32Array(48);

  function drawSwiftVisualizer(ctx, w, h, freqData, color, isBottom = false) {
    if (!ctx || w <= 0 || h <= 0) return;
    const nowMs = performance.now();
    const dtRot = Math.min(0.05, Math.max(0, (nowMs - (window._lastSwiftRotMs || nowMs)) / 1000));
    window._lastSwiftRotMs = nowMs;
    swiftRot = (swiftRot + dtRot * 0.14) % (Math.PI * 2);

    const isTvk = Boolean(state && state.isTvKaraokeOpen);
    const isTvkNoLyrics = isTvk && Boolean(el.tvKaraoke && el.tvKaraoke.classList.contains('tv-nolyrics'));
    const isFullCircle = isTvkNoLyrics || (isTvk && Math.abs(w - h) < 140);
    const cx = w / 2;
    const maxR = Math.min(w, h) / 2;
    const barMax = isFullCircle ? (maxR * 0.28) : (h * 0.40);
    const R = isFullCircle ? Math.max(36, maxR - barMax - 18) : (isTvk ? Math.min(w * 0.32, h * 0.60) : Math.min(w * 0.44, Math.max(260, h * 3.6)));
    const cy = isFullCircle ? (h / 2) : (isTvk ? (h + 10) : (h + R * 0.84 - (h * 0.44)));
    const cookieR = (theta) => R * (0.84 + 0.08 * Math.cos(8 * (theta - swiftRot)));

    ctx.save();
    ctx.beginPath();
    const steps = 120;
    for (let s = 0; s <= steps; s++) {
      const a = (s / steps) * (Math.PI * 2);
      const r = cookieR(a);
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.clip();

    if (m3c && m3c.imgReady && m3c.img) {
      try {
        ctx.drawImage(m3c.img, cx - R, cy - R, R * 2, R * 2);
      } catch (_) {
        ctx.fillStyle = color || '#ffffff';
        ctx.fill();
      }
    } else {
      ctx.fillStyle = color || '#ffffff';
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = color || '#ffffff';

    const hasData = Boolean(freqData && freqData.length);
    const halfArc = isTvk ? (Math.PI / 2) : Math.min(Math.PI * 0.46, Math.acos(Math.min(0.92, Math.max(0.1, (cy - h) / (R * 0.92)))));
    for (let i = 0; i < 48; i++) {
      const a = isFullCircle
        ? ((i / 48) * (Math.PI * 2) - Math.PI / 2)
        : (isTvk ? (-Math.PI + (i / 47) * Math.PI) : (-Math.PI / 2 - halfArc + (i / 47) * (2 * halfArc)));
      const centerIdx = i < 24 ? (23 - i) : (i - 24);
      let targetVal = 0;
      if (hasData) {
        const bin = Math.min(freqData.length - 1, centerIdx * 2);
        const bNext = Math.min(freqData.length - 1, bin + 1);
        const raw = ((freqData[bin] || 0) + (freqData[bNext] || 0)) * 0.5;
        targetVal = Math.min(1, Math.max(0, raw / 255));
      }
      const factor = targetVal > swiftBars[i] ? 0.45 : 0.18;
      swiftBars[i] += (targetVal - swiftBars[i]) * factor;

      const bassProximity = 1 - (centerIdx / 23);
      if (isFullCircle || isTvk) {
        ctx.lineWidth = 3.8 + Math.pow(bassProximity, 1.4) * 3.8;
      } else {
        ctx.lineWidth = 1.6 + Math.pow(bassProximity, 1.4) * 1.4;
      }

      const r0 = cookieR(a) + (isFullCircle ? 8 : (isTvk ? 8 : 5));
      const r1 = r0 + (isFullCircle ? 6 : (isTvk ? 6 : 5)) + swiftBars[i] * (isFullCircle ? barMax : (isTvk ? (h * 0.28) : (h * 0.40)));

      const x0 = cx + Math.cos(a) * r0;
      const y0 = cy + Math.sin(a) * r0;
      const x1 = cx + Math.cos(a) * r1;
      const y1 = cy + Math.sin(a) * r1;

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  let lastFrameTime = 0;
  function startVisualizers() {
    if (!state.isWindowVisible) return;
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
    const anyVizNeeded = isAnyVisualizerNeeded();
    if (audioEngine && audioEngine.setAnalyserEnabled) {
      audioEngine.setAnalyserEnabled(anyVizNeeded);
    }

    const analyserNode = audioEngine && audioEngine.getAnalyserNode ? audioEngine.getAnalyserNode() : null;
    const miniCanvas = el.visualizerCanvas;
    const miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;
    const tvkCanvas = document.getElementById('tvk-visualizer-canvas');
    const tvkCtx = tvkCanvas ? tvkCanvas.getContext('2d') : null;
    const barBgCanvas = document.getElementById('bottom-visualizer') || document.getElementById('playbar-bg-visualizer');
    const barBgCtx = barBgCanvas ? barBgCanvas.getContext('2d') : null;
    const npCanvas = document.getElementById('np-visualizer-canvas');
    const npCtx = npCanvas ? npCanvas.getContext('2d') : null;

    if (el.rightPanel && !el.rightPanel._hasNpVizScroll) {
      el.rightPanel._hasNpVizScroll = true;
      el.rightPanel.addEventListener('scroll', () => {
        const c = document.getElementById('np-visualizer-canvas');
        if (c && el.rightPanel) c.style.transform = `translate3d(0, ${el.rightPanel.scrollTop}px, 0)`;
      }, { passive: true });
    }

    let bufferLength = analyserNode ? analyserNode.frequencyBinCount : 0;
    let freqData = bufferLength > 0 ? new Uint8Array(bufferLength) : null;

    function renderLoop(timestamp) {
      if (document.hidden || !state.isWindowVisible) {
        animationFrameId = null;
        if (audioEngine && audioEngine.setAnalyserEnabled) audioEngine.setAnalyserEnabled(false);
        return;
      }

      if (!state.isPlaying && !isDraggingScrubber) {
        if (hasDrawnPausedFrame) {
          animationFrameId = null;
          if (audioEngine && audioEngine.setAnalyserEnabled) audioEngine.setAnalyserEnabled(false);
          return;
        }
        hasDrawnPausedFrame = true;
      } else {
        hasDrawnPausedFrame = false;
      }

      animationFrameId = requestAnimationFrame(renderLoop);
      const dpr = window.devicePixelRatio || 1;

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
      const ccPlayhead = el.ccPlayhead || (el.ccPlayhead = document.getElementById('cc-playhead'));
      if (ccPlayhead && typeof trackToDownload !== 'undefined' && trackToDownload && isSameTrack(state.currentTrack, trackToDownload) && typeof trimDraft !== 'undefined' && trimDraft && trimDraft.dur > 0) {
        const cur = el.nativeAudio ? (el.nativeAudio.currentTime || 0) : 0;
        const pct = Math.max(0, Math.min(100, (cur / trimDraft.dur) * 100));
        ccPlayhead.style.left = `${pct}%`;
        if (ccPlayhead.style.transform) ccPlayhead.style.transform = '';
      }

      const isPerfOrUnfocused = document.body.classList.contains('perf') || !document.hasFocus();
      const minFrameInterval = isPerfOrUnfocused ? 32 : 15.5;
      if (timestamp - lastFrameTime < minFrameInterval) return;
      lastFrameTime = timestamp;

      const isVisualizerVisible = miniCanvas && !cachedBarVizBehind && !state.isTvKaraokeOpen && !document.hidden && cachedBarWaveEnabled;
      const isTvkVisualizerVisible = state.isTvKaraokeOpen && tvkCanvas && !document.hidden;
      const isBehindVizVisible = (cachedBarVizBehind || document.body.classList.contains('viz-swift')) && cachedBarWaveEnabled && !document.body.classList.contains('mini') && !document.hidden;
      const isNpOpen = Boolean(state.isRightPanelOpen && el.rightPanel && !el.rightPanel.classList.contains('hidden'));
      const isNpVizVisible = cachedNpVizEnabled && isNpOpen && !state.isTvKaraokeOpen && !document.hidden;
      const needBassPulse = !!(state.vfx && state.vfx.bassPulse);
      const activeGap = cachedActiveGapEl;
      if (activeGap && state.isPlaying && state.syncedLyrics) {
        const curTime = getSmoothAudioTime();
        const lookAhead = state.isCustomLyrics ? 0.25 : 0.0;
        updateActiveGapProgress(activeGap, curTime + lookAhead);
      }

      if (!document.body.classList.contains('perf') && (isVisualizerVisible || isTvkVisualizerVisible || isBehindVizVisible || isNpVizVisible || needBassPulse)) {
        if (!freqData && audioEngine && audioEngine.getAnalyserNode) {
          const an = audioEngine.getAnalyserNode();
          if (an && an.frequencyBinCount) {
            freqData = new Uint8Array(an.frequencyBinCount);
          }
        }
        if (freqData && audioEngine && audioEngine.getFrequencyData) {
          audioEngine.getFrequencyData(freqData);

          let bassEnergy = (freqData[0] + freqData[1] + freqData[2] + freqData[3]) / (4 * 255);

          if (needBassPulse) {
            const scaleMul = 1.0 + (bassEnergy * 0.035);
            const targetTransform = `scale(${scaleMul.toFixed(3)})`;
            if (el.coverContainer && el.coverContainer.style.transform !== targetTransform) {
              el.coverContainer.style.transform = targetTransform;
            }
          } else {
            if (el.coverContainer && el.coverContainer.style.transform) el.coverContainer.style.transform = '';
          }

          try {
            if (miniCtx && miniCanvas && isVisualizerVisible && !state.isTvKaraokeOpen) {
              miniCanvasHasDrawn = true;
              miniCtx.clearRect(0, 0, 60, 24);
              if (state.isPlaying) {
                const barCount = 12;
                const barWidth = 3;
                const gap = 2;
                const startX = (60 - (barCount * (barWidth + gap))) / 2;
                const isConnected = isVizConnectedMode();
                const miniHeights = isConnected ? [] : null;

                for (let i = 0; i < barCount; i++) {
                  const val = freqData[i * 2] || 0;
                  let barHeight = (val / 255) * (24 - 4);
                  if (barHeight < 2) barHeight = 2;

                  if (isConnected) {
                    miniHeights.push(barHeight);
                  } else {
                    const x = startX + i * (barWidth + gap);
                    const y = 24 - barHeight;

                    miniCtx.fillStyle = '#ffffff';
                    miniCtx.beginPath();
                    miniCtx.roundRect(x, y, Math.max(0, barWidth), Math.max(0, barHeight), 2);
                    miniCtx.fill();
                  }
                }
                if (isConnected && miniHeights) {
                  drawConnectedLiquidWave(miniCtx, 52, 24, miniHeights, '#ffffff');
                }
              }
            }
          } catch (_) {}

          try {
            if (tvkCtx && tvkCanvas && isTvkVisualizerVisible) {
              tvkCanvasHasDrawn = true;
              const tvkVisColor = (state && state.tvkFg) || '#ffffff';
              if (!cachedTvkWidth && typeof resizeCanvases === 'function') {
                resizeCanvases();
              }
              const w = cachedTvkWidth || (tvkCanvas.width / (window.devicePixelRatio || 1)) || 600;
              const h = cachedTvkHeight || (tvkCanvas.height / (window.devicePixelRatio || 1)) || 64;

