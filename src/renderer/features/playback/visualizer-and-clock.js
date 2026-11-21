import { app } from '../../runtime/app-context.js';

// Module-private state
let barBgCanvasHasDrawn;
let barBgSmoothedHeights;
let cachedBarVizBehind;
let cachedBarWaveEnabled;
let cachedNpVizEnabled;
let cachedProgressBgEnabled;
let cachedTrackHeight;
let cachedTrackWidth;
let cachedTvkHeight;
let cachedTvkProgWidth;
let cachedTvkWidth;
let cachedVizConnected;
let cachedVizStyle;
let hiddenTrimTimer;
let lastFrameTime;
let levelAvgDb;
let levelWatcherTimer;
let liquidWavePhase;
let miniCanvasHasDrawn;
let npCanvasHasDrawn;
let scrubKnobAnim;
let scrubLastTime;
let scrubPhase;
let scrubThicknessAnim;
let soundSettingsSaveTimer;
let trackLoudnessCache;
let tvkCanvasHasDrawn;
let tvkFadeOutRaf;
let tvkSmoothedHeights;
let tvkThicknessAnim;

function getSmoothAudioTime() {
    if (!app.vars.el.nativeAudio) {
      return (app.vars.audioEngine && app.vars.audioEngine.getCurrentTime) ? app.vars.audioEngine.getCurrentTime() : 0;
    }
    const raw = Number.isFinite(app.vars.el.nativeAudio.currentTime) ? app.vars.el.nativeAudio.currentTime : 0;
    const now = performance.now();
    if (!app.vars.state.isPlaying || app.vars.el.nativeAudio.paused) {
      app.vars.lastKnownAudioTime = raw;
      app.vars.lastAudioTimePerf = now;
      return raw;
    }
    if (Math.abs(raw - app.vars.lastKnownAudioTime) > 0.001) {
      app.vars.lastKnownAudioTime = raw;
      app.vars.lastAudioTimePerf = now;
      return raw;
    }
    const dt = Math.max(0, (now - app.vars.lastAudioTimePerf) / 1000);
    const playbackRate = app.vars.el.nativeAudio.playbackRate || 1.0;
    return app.vars.lastKnownAudioTime + Math.min(dt * playbackRate, 0.25);
  }

function normalizeEnabled() {
    if (app.vars.state._cachedNormalizeEnabled === undefined || app.vars.state._cachedNormalizeEnabled === null) {
      app.vars.state._cachedNormalizeEnabled = localStorage.getItem('ailu_audio_normalize') === '1';
    }
    return app.vars.state._cachedNormalizeEnabled;
  }

function resetLevelWatcher() {
    levelAvgDb = -120;
    if (normalizeEnabled() && trackLoudnessCache && app.vars.state.currentTrack) {
      const cached = trackLoudnessCache.getEntry(app.vars.state.currentTrack);
      if (cached && Number.isFinite(cached.avgDb)) {
        levelAvgDb = cached.avgDb;
        const cachedGain = window.AiluModules.loudnessCache.computeTargetGainDb(cached.avgDb);
        if (app.vars.audioEngine && app.vars.audioEngine.setNormalizeGainDb) {
          app.vars.audioEngine.setNormalizeGainDb(cachedGain);
        }
        return;
      }
    }
    if (app.vars.audioEngine && app.vars.audioEngine.setNormalizeGainDb) app.vars.audioEngine.setNormalizeGainDb(0);
  }

function stopLevelWatcher() {
    if (levelWatcherTimer) {
      clearInterval(levelWatcherTimer);
      levelWatcherTimer = null;
    }
    if (app.vars.audioEngine && app.vars.audioEngine.setNormalizeEnabled) app.vars.audioEngine.setNormalizeEnabled(false);
  }

function syncLevelWatcher() {
    const audio = app.vars.el.nativeAudio;
    const active = !!(normalizeEnabled() && audio && !audio.paused && app.vars.state.isPlaying);
    if (app.vars.audioEngine && app.vars.audioEngine.setNormalizeEnabled) app.vars.audioEngine.setNormalizeEnabled(active);
    if (!active) {
      if (levelWatcherTimer) {
        clearInterval(levelWatcherTimer);
        levelWatcherTimer = null;
      }
      if (!normalizeEnabled() && levelAvgDb > -120) resetLevelWatcher();
      return;
    }
    if (levelWatcherTimer) return;
    levelWatcherTimer = setInterval(() => {
      const curAudio = app.vars.el.nativeAudio;
      if (!app.vars.audioEngine || !app.vars.audioEngine.getLevelDb || !curAudio || curAudio.paused || !app.vars.state.isPlaying || !normalizeEnabled()) {
        syncLevelWatcher();
        return;
      }
      const db = app.vars.audioEngine.getLevelDb();
      if (db > -50) {
        if (trackLoudnessCache && app.vars.state.currentTrack) {
          const updated = trackLoudnessCache.recordSample(app.vars.state.currentTrack, db);
          if (updated) {
            levelAvgDb = updated.avgDb;
            app.vars.audioEngine.setNormalizeGainDb(updated.gainDb);
            return;
          }
        }
        levelAvgDb = levelAvgDb <= -120 ? db : levelAvgDb + (db - levelAvgDb) * 0.08;
        const gainDb = Math.max(-9, Math.min(9, -17 - levelAvgDb));
        app.vars.audioEngine.setNormalizeGainDb(gainDb);
      }
    }, 250);
  }

function initAudioContext() {
    app.vars.audioEngine.init(app.vars.el.nativeAudio);
    
    if (app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.state === 'suspended') {
      app.vars.audioEngine.ctx.resume().catch(() => {});
    }
    
    app.vars.audioEngine.setHqEnabled(app.vars.state.hqEnabled);
    app.vars.audioEngine.setHqSettings(app.vars.state.hqSettings);
    app.vars.audioEngine.setAudioSettings(app.vars.state.audioSettings);
    app.vars.audioEngine.setVolume(app.vars.state.volume, app.vars.state.isMuted);
    
    startVisualizers();
  }

function updateHqRouting() {
    app.vars.audioEngine.setHqEnabled(app.vars.state.hqEnabled);
    if (app.vars.el.btnToggleHqAudio) app.vars.el.btnToggleHqAudio.classList.toggle('active', !!app.vars.state.hqEnabled);
    if (app.vars.el.hqPanelWrapper) app.vars.el.hqPanelWrapper.classList.toggle('expanded', !!app.vars.state.hqEnabled);
    if (app.vars.el.hqEnhancerCard) app.vars.el.hqEnhancerCard.classList.toggle('is-expanded', !!app.vars.state.hqEnabled);
  }

function persistSoundSettings() {
    if (!app.vars.soundPersistenceEnabled) return;
    if (soundSettingsSaveTimer) clearTimeout(soundSettingsSaveTimer);
    soundSettingsSaveTimer = setTimeout(() => {
      soundSettingsSaveTimer = null;
      try {
        localStorage.setItem('ailu_hq_enabled', app.vars.state.hqEnabled ? '1' : '0');
        localStorage.setItem('ailu_hq_settings', JSON.stringify(app.vars.state.hqSettings));
        localStorage.setItem('ailu_audio_settings', JSON.stringify(app.vars.state.audioSettings));
        localStorage.setItem('ailu_active_preset', app.vars.state.activePresetId || '');
      } catch (e) {
        console.warn('Failed to save sound settings', e);
      }
    }, 300);
  }

function applyHqSettings() {
    updateHqRouting();
    app.vars.audioEngine.setHqSettings(app.vars.state.hqSettings);
    persistSoundSettings();
  }

function applyAudioSettings() {
    app.vars.audioEngine.setAudioSettings(app.vars.state.audioSettings);
    app.vars.audioEngine.setVolume(app.vars.state.volume, app.vars.state.isMuted);
    app.vars.audioEngine.applySettings(app.vars.el.nativeAudio);
    if (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.playbackRate) && app.vars.el.nativeAudio.playbackRate > 0) {
      app.vars.el.nativeAudio.defaultPlaybackRate = app.vars.el.nativeAudio.playbackRate;
    }
    persistSoundSettings();
    
    if (app.vars.el.settingsModifiedDot) {
      if (app.vars.audioEngine.isModified()) {
        app.vars.el.settingsModifiedDot.classList.remove('hidden');
      } else {
        app.vars.el.settingsModifiedDot.classList.add('hidden');
      }
    }
  }

function vizSettings() {
    if (!app.vars.state._cachedVizSettings) {
      const smooth = Math.min(0.95, Math.max(0, (parseInt(localStorage.getItem('ailu_viz_smooth') || '55', 10)) / 100));
      const sens = Math.min(3, Math.max(0, (parseInt(localStorage.getItem('ailu_viz_sens') || '100', 10)) / 100));
      app.vars.state._cachedVizSettings = { smooth, sens };
    }
    return app.vars.state._cachedVizSettings;
  }

function resizeCanvases() {
    const dpr = window.devicePixelRatio || 1;
    if (app.vars.el.scrubberTrack) {
      let scrubberCanvas = app.vars.el.scrubberCanvas || document.getElementById('squiggly-canvas');
      if (!scrubberCanvas) {
        scrubberCanvas = document.createElement('canvas');
        scrubberCanvas.id = 'squiggly-canvas';
        scrubberCanvas.className = 'squiggly-canvas';
        app.vars.el.scrubberTrack.appendChild(scrubberCanvas);
      }
      app.vars.el.scrubberCanvas = scrubberCanvas;
      if (!app.vars.el.scrubberTrack._roBound && window.ResizeObserver) {
        app.vars.el.scrubberTrack._roBound = true;
        new ResizeObserver(() => resizeCanvases()).observe(app.vars.el.scrubberTrack);
      }
      const rw = Math.max(100, app.vars.el.scrubberTrack.clientWidth || Math.round(app.vars.el.scrubberTrack.getBoundingClientRect().width) || 300);
      const rh = 40;
      cachedTrackWidth = rw;
      cachedTrackHeight = rh;
      app.vars.hasDrawnPausedFrame = false;
      scrubberCanvas.width = Math.round(rw * dpr);
      scrubberCanvas.height = Math.round(rh * dpr);
      scrubberCanvas.style.width = `${rw}px`;
      scrubberCanvas.style.height = '40px';
      const ctx = scrubberCanvas.getContext('2d');
      ctx.resetTransform();
      ctx.scale(dpr, dpr);
    }
    if (app.vars.el.visualizerCanvas) {
      app.vars.el.visualizerCanvas.width = 60 * dpr;
      app.vars.el.visualizerCanvas.height = 24 * dpr;
      app.vars.el.visualizerCanvas.style.width = '60px';
      app.vars.el.visualizerCanvas.style.height = '24px';
      const ctx = app.vars.el.visualizerCanvas.getContext('2d');
      ctx.resetTransform();
      ctx.scale(dpr, dpr);
    }
    const tvkCanvas = document.getElementById('tvk-visualizer-canvas');
    if (tvkCanvas) {
      const cssW = Math.min(760, Math.max(360, Math.round(window.innerWidth * 0.64)));
      const cssH = Math.min(84, Math.max(52, Math.round(window.innerHeight * 0.085)));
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
    if (barBgCanvas && app.vars.el.playbar) {
      const dpr = window.devicePixelRatio || 1;
      const bw = app.vars.el.playbar.clientWidth;
      const bh = app.vars.el.playbar.clientHeight || 88;
      barBgCanvas.width = Math.round(bw * dpr);
      barBgCanvas.height = Math.round(bh * dpr);
      barBgCanvas.style.width = `${bw}px`;
      barBgCanvas.style.height = `${bh}px`;
      const bctx = barBgCanvas.getContext('2d');
      if (bctx) { bctx.resetTransform(); bctx.scale(dpr, dpr); }
    }
    const npCanvas = document.getElementById('np-visualizer-canvas');
    if (npCanvas && app.vars.el.rightPanel) {
      const nw = app.vars.el.rightPanel.clientWidth || 320;
      const nh = app.vars.el.rightPanel.clientHeight || 480;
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
      if (app.vars.state.isPlaying) {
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
        const tvkVisColor = (app.vars.state && app.vars.state.tvkFg) || '#ffffff';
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
    if (app.vars.animationFrameId) {
      cancelAnimationFrame(app.vars.animationFrameId);
      app.vars.animationFrameId = null;
    }
    const miniCanvas = app.vars.el.visualizerCanvas;
    const miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;
    if (miniCtx && miniCanvas) miniCtx.clearRect(0, 0, 60, 24);
    fadeOutTvkVisualizer();
    if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) {
      app.vars.audioEngine.setAnalyserEnabled(false);
    }
    if (app.vars.el.coverContainer && app.vars.el.coverContainer.style.transform) {
      app.vars.el.coverContainer.style.transform = '';
    }
  }

function syncVizSettingsCache() {
    cachedVizStyle = localStorage.getItem('ailu_viz_style') || (localStorage.getItem('ailu_viz_connected') === '1' ? 'wave' : 'bars');
    cachedVizConnected = cachedVizStyle === 'wave';
    cachedBarWaveEnabled = localStorage.getItem('ailu_bar_wave') === '1';
    cachedNpVizEnabled = localStorage.getItem('ailu_np_viz') !== '0';
    cachedProgressBgEnabled = localStorage.getItem('ailu_progress_bg') !== 'false';
    cachedBarVizBehind = document.body ? document.body.classList.contains('bar-viz-behind') : ((localStorage.getItem('ailu_bar_viz_pos') || 'behind') === 'behind');
  }

function isAnyVisualizerNeeded(overrideBarWave) {
    const barWave = typeof overrideBarWave === 'boolean' ? overrideBarWave : Boolean(cachedBarWaveEnabled);
    const bassPulse = Boolean(app.vars.state.vfx && app.vars.state.vfx.bassPulse);
    const isTvkOpen = app.vars.state.currentView === 'lyrics' || Boolean(app.vars.state.isTvKaraokeOpen);
    const tvkActive = isTvkOpen && (localStorage.getItem('ailu_tvk_visualizer') === 'true' || localStorage.getItem('ailu_tvk_visualizer_lyrics') === 'true');
    const isNpOpen = Boolean(app.vars.state.isRightPanelOpen && app.vars.el.rightPanel && !app.vars.el.rightPanel.classList.contains('hidden'));
    const npActive = Boolean(cachedNpVizEnabled) && isNpOpen;
    return barWave || bassPulse || tvkActive || npActive;
  }

function getVizStyle() {
    return cachedVizStyle;
  }

function isVizConnectedMode() {
    return cachedVizConnected;
  }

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

function drawSwiftVisualizer(ctx, w, h, freqData, color, isBottom = false) {
    if (!ctx || w <= 0 || h <= 0) return;
    const nowMs = performance.now();
    const dtRot = Math.min(0.05, Math.max(0, (nowMs - (window._lastSwiftRotMs || nowMs)) / 1000));
    window._lastSwiftRotMs = nowMs;
    app.vars.swiftRot = (app.vars.swiftRot + dtRot * 0.14) % (Math.PI * 2);

    const isTvk = Boolean(app.vars.state && app.vars.state.isTvKaraokeOpen);
    const isTvkNoLyrics = isTvk && Boolean(app.vars.el.tvKaraoke && app.vars.el.tvKaraoke.classList.contains('tv-nolyrics'));
    const isFullCircle = isTvkNoLyrics || (isTvk && Math.abs(w - h) < 140);
    const cx = w / 2;
    const maxR = Math.min(w, h) / 2;
    const barMax = isFullCircle ? (maxR * 0.28) : (h * 0.40);
    const R = isFullCircle ? Math.max(36, maxR - barMax - 18) : (isTvk ? Math.min(w * 0.32, h * 0.60) : Math.min(w * 0.44, Math.max(260, h * 3.6)));
    const cy = isFullCircle ? (h / 2) : (isTvk ? (h + 10) : (h + R * 0.84 - (h * 0.44)));
    const cookieR = (theta) => R * (0.84 + 0.08 * Math.cos(8 * (theta - app.vars.swiftRot)));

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

    if (app.vars.m3c && app.vars.m3c.imgReady && app.vars.m3c.img) {
      try {
        ctx.drawImage(app.vars.m3c.img, cx - R, cy - R, R * 2, R * 2);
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
      const factor = targetVal > app.vars.swiftBars[i] ? 0.45 : 0.18;
      app.vars.swiftBars[i] += (targetVal - app.vars.swiftBars[i]) * factor;

      const bassProximity = 1 - (centerIdx / 23);
      if (isFullCircle || isTvk) {
        ctx.lineWidth = 3.8 + Math.pow(bassProximity, 1.4) * 3.8;
      } else {
        ctx.lineWidth = 1.6 + Math.pow(bassProximity, 1.4) * 1.4;
      }

      const r0 = cookieR(a) + (isFullCircle ? 8 : (isTvk ? 8 : 5));
      const r1 = r0 + (isFullCircle ? 6 : (isTvk ? 6 : 5)) + app.vars.swiftBars[i] * (isFullCircle ? barMax : (isTvk ? (h * 0.28) : (h * 0.40)));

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

function startVisualizers() {
    if (!app.vars.state.isWindowVisible) return;
    if (app.vars.animationFrameId) {
      cancelAnimationFrame(app.vars.animationFrameId);
      app.vars.animationFrameId = null;
    }
    const anyVizNeeded = isAnyVisualizerNeeded();
    if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) {
      app.vars.audioEngine.setAnalyserEnabled(anyVizNeeded);
    }

    const analyserNode = app.vars.audioEngine && app.vars.audioEngine.getAnalyserNode ? app.vars.audioEngine.getAnalyserNode() : null;
    const miniCanvas = app.vars.el.visualizerCanvas;
    const miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;
    const tvkCanvas = document.getElementById('tvk-visualizer-canvas');
    const tvkCtx = tvkCanvas ? tvkCanvas.getContext('2d') : null;
    const barBgCanvas = document.getElementById('bottom-visualizer') || document.getElementById('playbar-bg-visualizer');
    const barBgCtx = barBgCanvas ? barBgCanvas.getContext('2d') : null;
    const npCanvas = document.getElementById('np-visualizer-canvas');
    const npCtx = npCanvas ? npCanvas.getContext('2d') : null;

    if (app.vars.el.rightPanel && !app.vars.el.rightPanel._hasNpVizScroll) {
      app.vars.el.rightPanel._hasNpVizScroll = true;
      app.vars.el.rightPanel.addEventListener('scroll', () => {
        const c = document.getElementById('np-visualizer-canvas');
        if (c && app.vars.el.rightPanel) c.style.transform = `translate3d(0, ${app.vars.el.rightPanel.scrollTop}px, 0)`;
      }, { passive: true });
    }

    let bufferLength = analyserNode ? analyserNode.frequencyBinCount : 0;
    let freqData = bufferLength > 0 ? new Uint8Array(bufferLength) : null;

    function renderLoop(timestamp) {
      if (document.hidden || !app.vars.state.isWindowVisible) {
        app.vars.animationFrameId = null;
        if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) app.vars.audioEngine.setAnalyserEnabled(false);
        return;
      }

      if (!app.vars.state.isPlaying && !app.vars.isDraggingScrubber) {
        if (app.vars.hasDrawnPausedFrame) {
          app.vars.animationFrameId = null;
          if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) app.vars.audioEngine.setAnalyserEnabled(false);
          return;
        }
        app.vars.hasDrawnPausedFrame = true;
      } else {
        app.vars.hasDrawnPausedFrame = false;
      }

      app.vars.animationFrameId = requestAnimationFrame(renderLoop);
      const dpr = window.devicePixelRatio || 1;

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
              try { app.fn.playNext(); } finally { app.vars.state._isNaturalEnding = false; }
            }
            return;
          }
        }
      } catch (_) {}
      const ccPlayhead = app.vars.el.ccPlayhead || (app.vars.el.ccPlayhead = document.getElementById('cc-playhead'));
      if (ccPlayhead && typeof app.vars.trackToDownload !== 'undefined' && app.vars.trackToDownload && app.fn.isSameTrack(app.vars.state.currentTrack, app.vars.trackToDownload) && typeof app.vars.trimDraft !== 'undefined' && app.vars.trimDraft && app.vars.trimDraft.dur > 0) {
        const cur = app.vars.el.nativeAudio ? (app.vars.el.nativeAudio.currentTime || 0) : 0;
        const pct = Math.max(0, Math.min(100, (cur / app.vars.trimDraft.dur) * 100));
        ccPlayhead.style.left = `${pct}%`;
        if (ccPlayhead.style.transform) ccPlayhead.style.transform = '';
      }

      const isPerfOrUnfocused = document.body.classList.contains('perf') || !document.hasFocus();
      const minFrameInterval = isPerfOrUnfocused ? 32 : 15.5;
      if (timestamp - lastFrameTime < minFrameInterval) return;
      lastFrameTime = timestamp;

      const isVisualizerVisible = miniCanvas && !cachedBarVizBehind && !app.vars.state.isTvKaraokeOpen && !document.hidden && cachedBarWaveEnabled;
      const isTvkVisualizerVisible = app.vars.state.isTvKaraokeOpen && tvkCanvas && !document.hidden;
      const isBehindVizVisible = (cachedBarVizBehind || document.body.classList.contains('viz-swift')) && cachedBarWaveEnabled && !document.body.classList.contains('mini') && !document.hidden;
      const isNpOpen = Boolean(app.vars.state.isRightPanelOpen && app.vars.el.rightPanel && !app.vars.el.rightPanel.classList.contains('hidden'));
      const isNpVizVisible = cachedNpVizEnabled && isNpOpen && !app.vars.state.isTvKaraokeOpen && !document.hidden;
      const needBassPulse = !!(app.vars.state.vfx && app.vars.state.vfx.bassPulse);
      const activeGap = app.vars.cachedActiveGapEl;
      if (activeGap && app.vars.state.isPlaying && app.vars.state.syncedLyrics) {
        const curTime = getSmoothAudioTime();
        const lookAhead = app.vars.state.isCustomLyrics ? 0.25 : 0.0;
        app.fn.updateActiveGapProgress(activeGap, curTime + lookAhead);
      }

      if (!document.body.classList.contains('perf') && (isVisualizerVisible || isTvkVisualizerVisible || isBehindVizVisible || isNpVizVisible || needBassPulse)) {
        if (!freqData && app.vars.audioEngine && app.vars.audioEngine.getAnalyserNode) {
          const an = app.vars.audioEngine.getAnalyserNode();
          if (an && an.frequencyBinCount) {
            freqData = new Uint8Array(an.frequencyBinCount);
          }
        }
        if (freqData && app.vars.audioEngine && app.vars.audioEngine.getFrequencyData) {
          app.vars.audioEngine.getFrequencyData(freqData);

          let bassEnergy = (freqData[0] + freqData[1] + freqData[2] + freqData[3]) / (4 * 255);

          if (needBassPulse) {
            const scaleMul = 1.0 + (bassEnergy * 0.035);
            const targetTransform = `scale(${scaleMul.toFixed(3)})`;
            if (app.vars.el.coverContainer && app.vars.el.coverContainer.style.transform !== targetTransform) {
              app.vars.el.coverContainer.style.transform = targetTransform;
            }
          } else {
            if (app.vars.el.coverContainer && app.vars.el.coverContainer.style.transform) app.vars.el.coverContainer.style.transform = '';
          }

          try {
            if (miniCtx && miniCanvas && isVisualizerVisible && !app.vars.state.isTvKaraokeOpen) {
              miniCanvasHasDrawn = true;
              miniCtx.clearRect(0, 0, 60, 24);
              if (app.vars.state.isPlaying) {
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
              const tvkVisColor = (app.vars.state && app.vars.state.tvkFg) || '#ffffff';
              if (!cachedTvkWidth && typeof resizeCanvases === 'function') {
                resizeCanvases();
              }
              const w = cachedTvkWidth || (tvkCanvas.width / (window.devicePixelRatio || 1)) || 600;
              const h = cachedTvkHeight || (tvkCanvas.height / (window.devicePixelRatio || 1)) || 64;


              tvkCtx.clearRect(0, 0, w, h);

              if (app.vars.state.isPlaying && freqData) {
                const data = freqData;
                const { smooth, sens } = vizSettings();
                if (!app.vars.vizPrev || app.vars.vizPrev.length !== data.length) app.vars.vizPrev = new Float32Array(data.length);
                for (let i = 0; i < data.length; i++) {
                  const v = Math.min(255, data[i] * sens);
                  app.vars.vizPrev[i] = app.vars.vizPrev[i] * smooth + v * (1 - smooth);
                }

                const barCount = 28;
                if (!tvkSmoothedHeights || tvkSmoothedHeights.length !== barCount) {
                  tvkSmoothedHeights = new Float32Array(barCount);
                }

                const gap = Math.max(3, Math.min(6, Math.round(w / 115)));
                const totalGap = gap * (barCount - 1);
                const barWidth = Math.max(4, Math.floor((w - totalGap) / barCount));
                const usedWidth = barCount * barWidth + totalGap;
                const startX = Math.max(0, (w - usedWidth) / 2);
                const minHeight = 4;
                const usableHeight = Math.max(10, h - minHeight - 2);

                const isConn = isVizConnectedMode();
                for (let i = 0; i < barCount; i++) {
                  const b0 = i * 2;
                  const b1 = Math.min(63, b0 + 1);
                  const raw = ((app.vars.vizPrev[b0] || 0) + (app.vars.vizPrev[b1] || 0)) * 0.5;

                  const norm = raw / 255;
                  const compressed = Math.pow(norm, 1.3) * 0.78;
                  const targetHeight = minHeight + compressed * usableHeight;

                  const barH = targetHeight;
                  tvkSmoothedHeights[i] = barH;

                  if (!isConn) {
                    const x = startX + i * (barWidth + gap);
                    const y = h - barH;

                    tvkCtx.fillStyle = tvkVisColor;
                    tvkCtx.beginPath();
                    tvkCtx.roundRect(x, y, Math.max(0, barWidth), Math.max(0, barH), Math.max(0, Math.min(barWidth / 2, 3)));
                    tvkCtx.fill();
                  }
                }
                if (isConn) {
                  tvkCtx.save();
                  tvkCtx.translate(startX, 0);
                  drawConnectedLiquidWave(tvkCtx, usedWidth, h, tvkSmoothedHeights, tvkVisColor);
                  tvkCtx.restore();
                }
              } else if (tvkSmoothedHeights) {
                let anyActive = false;
                const barCount = tvkSmoothedHeights.length;
                const gap = Math.max(3, Math.min(6, Math.round(w / 115)));
                const totalGap = gap * (barCount - 1);
                const barWidth = Math.max(4, Math.floor((w - totalGap) / barCount));
                const usedWidth = barCount * barWidth + totalGap;
                const startX = Math.max(0, (w - usedWidth) / 2);
                const minHeight = 4;

                const isConn = isVizConnectedMode();
                for (let i = 0; i < barCount; i++) {
                  tvkSmoothedHeights[i] += (minHeight - tvkSmoothedHeights[i]) * 0.15;
                  if (tvkSmoothedHeights[i] > minHeight + 0.5) anyActive = true;

                  if (!isConn) {
                    const barH = tvkSmoothedHeights[i];
                    const x = startX + i * (barWidth + gap);
                    const y = h - barH;

                    tvkCtx.fillStyle = tvkVisColor;
                    tvkCtx.beginPath();
                    tvkCtx.roundRect(x, y, Math.max(0, barWidth), Math.max(0, barH), Math.max(0, Math.min(barWidth / 2, 3)));
                    tvkCtx.fill();
                  }
                }
                if (isConn) {
                  tvkCtx.save();
                  tvkCtx.translate(startX, 0);
                  drawConnectedLiquidWave(tvkCtx, usedWidth, h, tvkSmoothedHeights, tvkVisColor);
                  tvkCtx.restore();
                }
                if (!anyActive) {
                  tvkSmoothedHeights = null;
                }
              }
            }
          } catch (_) {}

          try {
            if (barBgCtx && barBgCanvas && isBehindVizVisible && !app.vars.state.isTvKaraokeOpen) {
              barBgCanvasHasDrawn = true;
              const bw = (barBgCanvas.width / (window.devicePixelRatio || 1)) || 200;
              const bh = (barBgCanvas.height / (window.devicePixelRatio || 1)) || 88;
              barBgCtx.clearRect(0, 0, bw, bh);

              const vizStyle = getVizStyle();
              const color = app.vars.cachedPrimaryColor || '#ffffff';
              if (vizStyle === 'swift') {
                drawSwiftVisualizer(barBgCtx, bw, bh, (app.vars.state.isPlaying ? freqData : null), color);
              } else if (app.vars.state.isPlaying && freqData) {
                const { smooth, sens } = vizSettings();
                const halfCount = 26;
                if (!barBgSmoothedHeights || barBgSmoothedHeights.length !== halfCount) {
                  barBgSmoothedHeights = new Float32Array(halfCount);
                }
                const usableHeight = bh - 6;
                const minHeight = 3;
                for (let i = 0; i < halfCount; i++) {
                  const b0 = i * 2;
                  const b1 = Math.min(freqData.length - 1, b0 + 1);
                  const raw = (((freqData[b0] || 0) + (freqData[b1] || 0)) * 0.5) * sens;
                  const norm = Math.min(1, Math.max(0, raw / 255));
                  const targetH = minHeight + Math.pow(norm, 1.25) * usableHeight;
                  barBgSmoothedHeights[i] = barBgSmoothedHeights[i] * smooth + targetH * (1 - smooth);
                }

                const symCount = halfCount * 2;
                const symHeights = new Float32Array(symCount);
                for (let i = 0; i < halfCount; i++) {
                  const hVal = barBgSmoothedHeights[i];
                  symHeights[halfCount - 1 - i] = hVal;
                  symHeights[halfCount + i] = hVal;
                }

                const isConn = isVizConnectedMode();
                barBgCtx.fillStyle = color;
                if (isConn) {
                  drawConnectedLiquidWave(barBgCtx, bw, bh, symHeights, color);
                } else {
                  const gap = 2;
                  const totalGap = gap * (symCount - 1);
                  const barW = Math.max(2, (bw - totalGap) / symCount);
                  const actualTotal = symCount * barW + totalGap;
                  const startX = Math.max(0, (bw - actualTotal) / 2);
                  for (let i = 0; i < symCount; i++) {
                    const barH = Math.max(2, Math.min(bh - 2, symHeights[i]));
                    const x = startX + i * (barW + gap);
                    barBgCtx.beginPath();
                    barBgCtx.roundRect(x, bh - barH, Math.max(0, barW), Math.max(0, barH), 3);
                    barBgCtx.fill();
                  }
                }
              } else if (barBgSmoothedHeights) {
                let anyActive = false;
                const halfCount = 26;
                const minHeight = 3;
                for (let i = 0; i < halfCount; i++) {
                  barBgSmoothedHeights[i] += (minHeight - barBgSmoothedHeights[i]) * 0.15;
                  if (barBgSmoothedHeights[i] > minHeight + 0.5) anyActive = true;
                }
                const symCount = halfCount * 2;
                const symHeights = new Float32Array(symCount);
                for (let i = 0; i < halfCount; i++) {
                  const hVal = barBgSmoothedHeights[i];
                  symHeights[halfCount - 1 - i] = hVal;
                  symHeights[halfCount + i] = hVal;
                }
                const isConn = isVizConnectedMode();
                barBgCtx.fillStyle = color;
                if (isConn) {
                  drawConnectedLiquidWave(barBgCtx, bw, bh, symHeights, color);
                } else {
                  const gap = 2;
                  const totalGap = gap * (symCount - 1);
                  const barW = Math.max(2, (bw - totalGap) / symCount);
                  const actualTotal = symCount * barW + totalGap;
                  const startX = Math.max(0, (bw - actualTotal) / 2);
                  for (let i = 0; i < symCount; i++) {
                    const barH = Math.max(2, Math.min(bh - 2, symHeights[i]));
                    const x = startX + i * (barW + gap);
                    barBgCtx.beginPath();
                    barBgCtx.roundRect(x, bh - barH, Math.max(0, barW), Math.max(0, barH), 3);
                    barBgCtx.fill();
                  }
                }
                if (!anyActive) {
                  barBgSmoothedHeights = null;
                }
              }
            }
          } catch (_) {}

          try {
            if (npCtx && npCanvas && isNpVizVisible && !app.vars.state.isTvKaraokeOpen) {
              npCanvasHasDrawn = true;
              const dpr = window.devicePixelRatio || 1;
              const nw = (npCanvas.width / dpr) || 320;
              const nh = (npCanvas.height / dpr) || 480;
              npCtx.clearRect(0, 0, nw, nh);

              const vizH = Math.min(115, Math.round(nh * 0.22));
              npCtx.save();
              npCtx.translate(0, nh - vizH);

              const vizStyle = getVizStyle();
              const color = app.vars.cachedPrimaryColor || '#ffffff';
              if (vizStyle === 'swift') {
                drawSwiftVisualizer(npCtx, nw, vizH, (app.vars.state.isPlaying ? freqData : null), color, true);
              } else {
                const targetArea = vizH;
                const halfCount = 26;
                const symCount = halfCount * 2;
                const symHeights = new Float32Array(symCount);
                const minH = 3;
                const usableH = targetArea - 6;

                let npSmoothed = window._npSmoothedHeights;
                if (!npSmoothed || npSmoothed.length !== halfCount) {
                  npSmoothed = window._npSmoothedHeights = new Float32Array(halfCount);
                }

                if (app.vars.state.isPlaying && freqData) {
                  const { smooth, sens } = vizSettings();
                  const smoothFactor = Math.min(0.95, Math.max(0.05, 1 - (smooth || 0.6) * 0.85));
                  for (let i = 0; i < halfCount; i++) {
                    const b0 = i * 2;
                    const b1 = Math.min(freqData.length - 1, b0 + 1);
                    const raw = (((freqData[b0] || 0) + (freqData[b1] || 0)) * 0.5) * sens;
                    const norm = Math.min(1, Math.max(0, raw / 255));
                    const targetH = minH + Math.pow(norm, 1.25) * usableH;
                    npSmoothed[i] += (targetH - npSmoothed[i]) * smoothFactor;
                    symHeights[halfCount - 1 - i] = npSmoothed[i];
                    symHeights[halfCount + i] = npSmoothed[i];
                  }
                } else {
                  for (let i = 0; i < halfCount; i++) {
                    npSmoothed[i] += (minH - npSmoothed[i]) * 0.2;
                    symHeights[halfCount - 1 - i] = npSmoothed[i];
                    symHeights[halfCount + i] = npSmoothed[i];
                  }
                }

                const isConn = isVizConnectedMode();
                npCtx.fillStyle = color;
                if (isConn) {
                  drawConnectedLiquidWave(npCtx, nw, vizH, symHeights, color);
                } else {
                  const gap = 2;
                  const totalGap = gap * (symCount - 1);
                  const barW = Math.max(2, (nw - totalGap) / symCount);
                  const actualTotal = symCount * barW + totalGap;
                  const startX = Math.max(0, (nw - actualTotal) / 2);
                  for (let i = 0; i < symCount; i++) {
                    const barH = Math.max(2, Math.min(vizH - 2, symHeights[i]));
                    const x = startX + i * (barW + gap);
                    npCtx.beginPath();
                    npCtx.roundRect(x, vizH - barH, Math.max(0, barW), Math.max(0, barH), 3);
                    npCtx.fill();
                  }
                }
              }
              npCtx.restore();
            }
          } catch (_) {}
        }
      } else {
        if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled && !isAnyVisualizerNeeded() && !activeGap) app.vars.audioEngine.setAnalyserEnabled(false);
        if (app.vars.el.coverContainer && app.vars.el.coverContainer.style.transform) app.vars.el.coverContainer.style.transform = '';
        try { if (miniCtx && miniCanvas && miniCanvasHasDrawn) { miniCtx.clearRect(0, 0, 60, 24); miniCanvasHasDrawn = false; } } catch (_) {}
        try {
          if (tvkCtx && tvkCanvas && tvkCanvasHasDrawn) {
            const w = cachedTvkWidth || (tvkCanvas.width / (window.devicePixelRatio || 1)) || 500;
            const h = cachedTvkHeight || (tvkCanvas.height / (window.devicePixelRatio || 1)) || 64;
            tvkCtx.clearRect(0, 0, w, h);
            tvkCanvasHasDrawn = false;
          }
        } catch (_) {}
        try {
          if (barBgCtx && barBgCanvas && barBgCanvasHasDrawn) {
            const bw = (barBgCanvas.width / (window.devicePixelRatio || 1)) || 200;
            const bh = (barBgCanvas.height / (window.devicePixelRatio || 1)) || 88;
            barBgCtx.clearRect(0, 0, bw, bh);
            barBgCanvasHasDrawn = false;
          }
        } catch (_) {}
        try {
          if (npCtx && npCanvas && npCanvasHasDrawn) {
            const nw = (npCanvas.width / (window.devicePixelRatio || 1)) || 320;
            const nh = (npCanvas.height / (window.devicePixelRatio || 1)) || 480;
            npCtx.clearRect(0, 0, nw, nh);
            npCanvasHasDrawn = false;
          }
        } catch (_) {}
      }

      let scrubberCanvas = app.vars.el.scrubberCanvas || (app.vars.el.scrubberCanvas = document.getElementById('squiggly-canvas'));
      if (scrubberCanvas && app.vars.el.scrubberTrack) {
        if (!cachedTrackWidth) {
          resizeCanvases();
        }
        const sCtx = scrubberCanvas.getContext('2d');
        const sw = cachedTrackWidth || 300;
        const sh = cachedTrackHeight || 40;
        if (!app.vars.state.isTvKaraokeOpen) sCtx.clearRect(0, 0, sw, sh);

        const nowMs = performance.now();
        const dt = (scrubLastTime <= 0 || nowMs <= scrubLastTime) ? 0.016 : Math.min((nowMs - scrubLastTime) / 1000, 0.05);
        scrubLastTime = nowMs;

        const dur = app.fn.getReliableTrackDuration();
        let cur = (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0;
        if (app.vars.isPauseFading) {
          cur = app.vars.frozenCurTime;
        }

        if (app.vars.isDraggingScrubber && app.vars.state.scrubberDragTargetTime !== undefined) {
          cur = app.vars.state.scrubberDragTargetTime;
          const t = app.fn.formatDuration(cur);
          if (app.vars.el.timeCurrent && app.vars.el.timeCurrent.textContent !== t) app.vars.el.timeCurrent.textContent = t;
          if (app.vars.el.tvkTimeCurrent && app.vars.el.tvkTimeCurrent.textContent !== t) app.vars.el.tvkTimeCurrent.textContent = t;
          if (app.vars.el.tvkSeekSlider && !app.vars.isDraggingTvkSeek && dur > 0) {
            const val = Math.round((cur / dur) * 1000);
            if (app.vars.el.tvkSeekSlider.value != val) app.vars.el.tvkSeekSlider.value = val;
          }
        } else if (app.vars.state.isPlaying) {
          const roundedSec = Math.floor(cur);
          if (app.vars.lastDisplayedSec !== roundedSec) {
            app.vars.lastDisplayedSec = roundedSec;
            const t = app.fn.formatDuration(cur);
            if (app.vars.el.timeCurrent && app.vars.el.timeCurrent.textContent !== t) app.vars.el.timeCurrent.textContent = t;
            if (app.vars.el.tvkTimeCurrent && app.vars.el.tvkTimeCurrent.textContent !== t) app.vars.el.tvkTimeCurrent.textContent = t;
          }
          const roundedDur = Math.floor(dur);
          if (dur > 0 && app.vars.lastDisplayedDur !== roundedDur) {
            app.vars.lastDisplayedDur = roundedDur;
            const d = app.fn.formatDuration(dur);
            if (app.vars.el.timeDuration && app.vars.el.timeDuration.textContent !== d) app.vars.el.timeDuration.textContent = d;
            if (app.vars.el.tvkTimeDuration && app.vars.el.tvkTimeDuration.textContent !== d) app.vars.el.tvkTimeDuration.textContent = d;
          }
          if (app.vars.el.tvkSeekSlider && !app.vars.isDraggingTvkSeek && dur > 0) {
            const val = Math.round((cur / dur) * 1000);
            if (app.vars.el.tvkSeekSlider.value != val) app.vars.el.tvkSeekSlider.value = val;
          }
          if (cur > 5 && !app.vars.state.nextTrackPrefetched) {
            app.vars.state.nextTrackPrefetched = true;
            app.fn.prefetchNextQueueTrack();
          }
          if ((app.vars.state.isTvKaraokeOpen || (app.vars.state.isRightPanelOpen && app.vars.el.rightPanel && !app.vars.el.rightPanel.classList.contains('hidden'))) && app.vars.state.syncedLyrics && app.vars.state.syncedLyrics.length > 0) {
            const smoothCur = app.vars.state.isPlaying ? getSmoothAudioTime() : cur;
            app.fn.updateSyncedLyricsHighlight(smoothCur);
          }
        }

        if (app.vars.state.currentTrack) {
          const momentTime = typeof app.fn.getTopMoment === 'function' ? app.fn.getTopMoment(app.vars.state.currentTrack) : null;
          if (momentTime !== null && dur > 0) {
            const pin1 = document.getElementById('top-moment-pin');
            if (pin1 && pin1.classList.contains('visible')) {
              const trackW = sw || (app.vars.el.scrubberTrack ? app.vars.el.scrubberTrack.clientWidth : 0);
              if (trackW > 0) {
                const padLeft = 5.5;
                const padRight = 5.5;
                const trackWidth = Math.max(0, trackW - padLeft - padRight);
                const curPx = padLeft + Math.max(0, Math.min(1, cur / dur)) * trackWidth;
                const momentPx = padLeft + Math.max(0, Math.min(1, momentTime / dur)) * trackWidth;
                const fillPct = Math.max(0, Math.min(100, ((curPx - (momentPx - 9)) / 18) * 100));
                const fillStr = `${fillPct.toFixed(1)}%`;
                if (pin1._lastFill !== fillStr) {
                  pin1._lastFill = fillStr;
                  pin1.style.setProperty('--fill-pct', fillStr);
                }
              }
            }
            const pin2 = document.getElementById('tvk-top-moment-pin');
            if (pin2 && pin2.classList.contains('visible')) {
              const tvkW = cachedTvkProgWidth || 0;
              if (tvkW > 0) {
                const padLeft = 10;
                const padRight = 10;
                const trackWidth = Math.max(0, tvkW - padLeft - padRight);
                const tvkCurPx = padLeft + Math.max(0, Math.min(1, cur / dur)) * trackWidth;
                const tvkMomentPx = padLeft + Math.max(0, Math.min(1, momentTime / dur)) * trackWidth;
                const tvkFillPct = Math.max(0, Math.min(100, ((tvkCurPx - (tvkMomentPx - 9)) / 18) * 100));
                const fillStr = `${tvkFillPct.toFixed(1)}%`;
                if (pin2._lastFill !== fillStr) {
                  pin2._lastFill = fillStr;
                  pin2.style.setProperty('--fill-pct', fillStr);
                }
                const leftStr = `${tvkMomentPx}px`;
                if (pin2._lastLeft !== leftStr) {
                  pin2._lastLeft = leftStr;
                  pin2.style.left = leftStr;
                  pin2.style.top = '50%';
                }
              }
            }
          }
        }

        if (!app.vars.state.isTvKaraokeOpen) {
          const targetProgress = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
          if (app.vars.isDraggingScrubber) {
            app.vars.scrubProgress = targetProgress;
          } else {
            app.vars.scrubProgress += (targetProgress - app.vars.scrubProgress) * Math.min(1, dt * 45);
          }
          app.vars.scrubProgress = Math.max(0, Math.min(1, Number.isFinite(app.vars.scrubProgress) ? app.vars.scrubProgress : 0));

          const targetAnim = app.vars.isDraggingScrubber ? 1 : 0;
          scrubKnobAnim += (targetAnim - scrubKnobAnim) * Math.min(1, Math.max(0, dt * 16));
          scrubKnobAnim = Math.max(0, Math.min(1, Number.isFinite(scrubKnobAnim) ? scrubKnobAnim : 0));
          const curKnobW = 7.5 + (9.0 - 7.5) * scrubKnobAnim;
          const curKnobH = 24 + (32 - 24) * scrubKnobAnim;
          const curKnobR = Math.max(0, 3.75 + (4.5 - 3.75) * scrubKnobAnim);

          const targetThick = (app.vars.isDraggingScrubber || app.vars.isHoveringScrubber) ? 1 : 0;
          scrubThicknessAnim += (targetThick - scrubThicknessAnim) * Math.min(1, Math.max(0, dt * 14));
          scrubThicknessAnim = Math.max(0, Math.min(1, Number.isFinite(scrubThicknessAnim) ? scrubThicknessAnim : 0));
          const currentLineWidth = 5.5 + (8.5 - 5.5) * scrubThicknessAnim;

          const padLeft = 5.5;
          const padRight = 5.5;
          const trackWidth = Math.max(0, sw - padLeft - padRight);
          const knobCenterX = Math.max(padLeft, Math.min(sw - padRight, padLeft + app.vars.scrubProgress * trackWidth));

          if (app.vars.scrubPrevKnobX === null) app.vars.scrubPrevKnobX = knobCenterX;
          const deltaX = knobCenterX - app.vars.scrubPrevKnobX;
          app.vars.scrubPrevKnobX = knobCenterX;

          const k = (2 * Math.PI) / 42;

          if (app.vars.state.isPlaying) {
            scrubPhase = (scrubPhase + 3.5 * dt) % (Math.PI * 200);
          }

          const noKnob = document.body.classList.contains('no-knob');
          const waveStart = padLeft;
          const waveEnd = knobCenterX;
          const bgEndX = sw - padRight;

          if (!app.vars.cachedPrimaryColor) app.fn.refreshCachedThemeColors();
          const primaryColor = app.vars.cachedPrimaryColor;
          const dimColor = app.vars.cachedDimColor;

          const centerY = sh / 2;

          const showProgressBg = cachedProgressBgEnabled;
          if (showProgressBg && padLeft < bgEndX - 1) {
            sCtx.save();
            sCtx.globalAlpha = 0.22;
            sCtx.beginPath();
            sCtx.lineWidth = currentLineWidth;
            sCtx.lineCap = 'round';
            sCtx.strokeStyle = dimColor || '#ffffff';
            sCtx.moveTo(padLeft, centerY);
            sCtx.lineTo(bgEndX, centerY);
            sCtx.stroke();
            sCtx.restore();
          }

          if (waveEnd > waveStart) {
            sCtx.beginPath();
            sCtx.lineWidth = currentLineWidth;
            sCtx.lineCap = 'round';
            sCtx.lineJoin = 'round';
            sCtx.strokeStyle = primaryColor;

            if (document.body.classList.contains('no-wavy')) {
              sCtx.moveTo(waveStart, centerY);
              sCtx.lineTo(waveEnd, centerY);
              sCtx.stroke();
            } else {
              const step = 2;
              for (let x = waveStart; x <= waveEnd; x += step) {
                const angle = (x - waveStart) * k + scrubPhase;
                const y = centerY + Math.sin(angle) * 3;
                if (x === waveStart) {
                  sCtx.moveTo(x, y);
                } else {
                  sCtx.lineTo(x, y);
                }
              }
              const finalY = centerY + Math.sin((waveEnd - waveStart) * k + scrubPhase) * 3;
              sCtx.lineTo(waveEnd, finalY);
              sCtx.stroke();
            }
          }

          if (app.vars.state.currentTrack) {
            const momentTime = typeof app.fn.getTopMoment === 'function' ? app.fn.getTopMoment(app.vars.state.currentTrack) : null;
            if (momentTime !== null && dur > 0) {
              const pin1 = document.getElementById('top-moment-pin');
              if (pin1 && pin1.classList.contains('visible')) {
                const trackW = sw || (app.vars.el.scrubberTrack ? app.vars.el.scrubberTrack.clientWidth : 0);
                if (trackW > 0) {
                  const padLeft = 5.5;
                  const padRight = 5.5;
                  const trackWidth = Math.max(0, trackW - padLeft - padRight);
                  const momentPx = padLeft + Math.max(0, Math.min(1, momentTime / dur)) * trackWidth;
                  sCtx.save();
                  sCtx.globalCompositeOperation = 'destination-out';
                  sCtx.beginPath();
                  sCtx.arc(momentPx, centerY, 9.5, 0, Math.PI * 2);
                  sCtx.fill();
                  sCtx.restore();
                }
              }
            }
          }

          const showKnob = !noKnob && (app.vars.isDraggingScrubber || app.vars.isHoveringScrubber);
          if (showKnob) {
            sCtx.beginPath();
            sCtx.arc(knobCenterX, centerY, 6.5, 0, Math.PI * 2);
            sCtx.fillStyle = primaryColor;
            sCtx.fill();
          }
        } else {
          const tvkScrubber = app.vars.cachedTvkScrubber || (app.vars.cachedTvkScrubber = document.getElementById('tvk-squiggly-canvas'));
          if (tvkScrubber && (!app.vars.el.tvKaraoke || !app.vars.el.tvKaraoke.classList.contains('tv-idle') || app.vars.isDraggingScrubber || app.vars.isHoveringTvkScrubber)) {
            const tCtx = tvkScrubber.getContext('2d');
            const tvkRow = document.getElementById('tvk-progress-row');
            const actualTvkW = (tvkRow && tvkRow.clientWidth > 0) ? Math.round(tvkRow.clientWidth) : (cachedTvkProgWidth || 320);
            const curDpr = (typeof window.__getDpr === 'function') ? window.__getDpr() : (window.devicePixelRatio || 1);
            const targetCanvasW = Math.round(actualTvkW * curDpr);
            const targetCanvasH = Math.round(36 * curDpr);
            if (actualTvkW > 0 && (tvkScrubber.width !== targetCanvasW || tvkScrubber.height !== targetCanvasH)) {
              cachedTvkProgWidth = actualTvkW;
              tvkScrubber.width = targetCanvasW;
              tvkScrubber.height = targetCanvasH;
            }
            tCtx.setTransform(curDpr, 0, 0, curDpr, 0, 0);
            const tw = actualTvkW;
            const th = 36;
            tCtx.clearRect(0, 0, tw, th);

            const targetProgress = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
            const followSpeed = app.vars.isDraggingScrubber ? 32 : 45;
            app.vars.scrubProgress += (targetProgress - app.vars.scrubProgress) * Math.min(1, dt * followSpeed);
            app.vars.scrubProgress = Math.max(0, Math.min(1, Number.isFinite(app.vars.scrubProgress) ? app.vars.scrubProgress : 0));

            const targetAnim = app.vars.isDraggingScrubber ? 1 : 0;
            scrubKnobAnim += (targetAnim - scrubKnobAnim) * Math.min(1, Math.max(0, dt * 16));
            scrubKnobAnim = Math.max(0, Math.min(1, Number.isFinite(scrubKnobAnim) ? scrubKnobAnim : 0));
            const curKnobW = 7.5 + (9.0 - 7.5) * scrubKnobAnim;
            const curKnobH = 24 + (32 - 24) * scrubKnobAnim;
            const curKnobR = Math.max(0, 3.75 + (4.5 - 3.75) * scrubKnobAnim);

            const targetTvkThick = (app.vars.isDraggingScrubber || app.vars.isHoveringTvkScrubber) ? 1 : 0;
            tvkThicknessAnim += (targetTvkThick - tvkThicknessAnim) * Math.min(1, Math.max(0, dt * 14));
            tvkThicknessAnim = Math.max(0, Math.min(1, Number.isFinite(tvkThicknessAnim) ? tvkThicknessAnim : 0));
            const currentTvkLineWidth = 5.5 + (8.5 - 5.5) * tvkThicknessAnim;

            const padLeft = 10;
            const padRight = 10;
            const trackWidth = Math.max(0, tw - padLeft - padRight);
            const knobCenterX = Math.max(padLeft, Math.min(tw - padRight, padLeft + app.vars.scrubProgress * trackWidth));

            if (app.vars.scrubPrevKnobX === null) app.vars.scrubPrevKnobX = knobCenterX;
            const deltaX = knobCenterX - app.vars.scrubPrevKnobX;
            app.vars.scrubPrevKnobX = knobCenterX;

            const k = (2 * Math.PI) / 42;

            if (app.vars.state.isPlaying) {
              scrubPhase = (scrubPhase + 3.5 * dt) % (Math.PI * 200);
            }

            const noKnob = document.body.classList.contains('no-knob');
            const waveStart = padLeft;
            const waveEnd = knobCenterX;
            const bgEndX = tw - padRight;

            const centerY = th / 2;
            const tvkFgColor = (app.vars.state && app.vars.state.tvkFg) || '#ffffff';

            tCtx.save();
            tCtx.globalAlpha = 0.22;
            tCtx.beginPath();
            tCtx.lineWidth = currentTvkLineWidth;
            tCtx.lineCap = 'round';
            tCtx.strokeStyle = tvkFgColor;
            tCtx.moveTo(padLeft, centerY);
            tCtx.lineTo(bgEndX, centerY);
            tCtx.stroke();
            tCtx.restore();

            if (waveEnd > waveStart) {
              tCtx.beginPath();
              tCtx.lineWidth = currentTvkLineWidth;
              tCtx.lineCap = 'round';
              tCtx.lineJoin = 'round';
              tCtx.strokeStyle = tvkFgColor;

              if (document.body.classList.contains('no-wavy')) {
                tCtx.moveTo(waveStart, centerY);
                tCtx.lineTo(waveEnd, centerY);
                tCtx.stroke();
              } else {
                const step = 2;
                for (let x = waveStart; x <= waveEnd; x += step) {
                  const angle = (x - waveStart) * k + scrubPhase;
                  const y = centerY + Math.sin(angle) * 3;
                  if (x === waveStart) {
                    tCtx.moveTo(x, y);
                  } else {
                    tCtx.lineTo(x, y);
                  }
                }
                const finalY = centerY + Math.sin((waveEnd - waveStart) * k + scrubPhase) * 3;
                tCtx.lineTo(waveEnd, finalY);
                tCtx.stroke();
              }
            }

            if (app.vars.state.currentTrack) {
              const tvkMomentTime = typeof app.fn.getTopMoment === 'function' ? app.fn.getTopMoment(app.vars.state.currentTrack) : null;
              if (tvkMomentTime !== null && dur > 0) {
                const pin2 = document.getElementById('tvk-top-moment-pin');
                if (pin2 && pin2.classList.contains('visible')) {
                  const padLeft = 10;
                  const padRight = 10;
                  const trackWidth = Math.max(0, tw - padLeft - padRight);
                  const tvkCurPx = padLeft + Math.max(0, Math.min(1, cur / dur)) * trackWidth;
                  const tvkMomentPx = padLeft + Math.max(0, Math.min(1, tvkMomentTime / dur)) * trackWidth;
                  tCtx.save();
                  tCtx.globalCompositeOperation = 'destination-out';
                  tCtx.beginPath();
                  tCtx.arc(tvkMomentPx, centerY, 9.5, 0, Math.PI * 2);
                  tCtx.fill();
                  tCtx.restore();

                  pin2.style.left = tvkMomentPx + 'px';
                  pin2.style.top = centerY + 'px';
                  const tvkFillPct = Math.max(0, Math.min(100, ((tvkCurPx - (tvkMomentPx - 9)) / 18) * 100));
                  const fillStr = `${tvkFillPct.toFixed(1)}%`;
                  if (pin2._lastFill !== fillStr) {
                    pin2._lastFill = fillStr;
                    pin2.style.setProperty('--fill-pct', fillStr);
                  }
                }
              }
            }

            const showTvkKnob = !noKnob && (app.vars.isDraggingScrubber || app.vars.isHoveringTvkScrubber);
            if (showTvkKnob) {
              tCtx.beginPath();
              tCtx.arc(knobCenterX, centerY, 6.5, 0, Math.PI * 2);
              tCtx.fillStyle = tvkFgColor;
              tCtx.fill();
            }
          }
        }
      }
    }
    app.vars.animationFrameId = requestAnimationFrame(renderLoop);
  }

function performRendererMemoryTrim() {
    try {
      if (window.electronAPI && typeof window.electronAPI.clearWebFrameCache === 'function') {
        window.electronAPI.clearWebFrameCache();
      }
      if (typeof app.vars.playlistRecsCache !== 'undefined' && app.vars.playlistRecsCache && typeof app.vars.playlistRecsCache.clear === 'function') {
        app.vars.playlistRecsCache.clear();
      }
    } catch (_) {}
  }

function handleVisibilityChange(visible) {
    app.vars.state.isWindowVisible = visible;
    app.fn.syncBgVideoPlayback();
    if (app.vars.audioEngine && app.vars.audioEngine.setHidden) app.vars.audioEngine.setHidden(!visible);
    if (!visible) {
      if (hiddenTrimTimer) clearTimeout(hiddenTrimTimer);
      hiddenTrimTimer = setTimeout(() => {
        hiddenTrimTimer = null;
        if (!app.vars.state.isWindowVisible || document.hidden) performRendererMemoryTrim();
      }, 5000);
      if (typeof app.vars.lyricsScrollRaf !== 'undefined' && app.vars.lyricsScrollRaf) {
        cancelAnimationFrame(app.vars.lyricsScrollRaf);
        app.vars.lyricsScrollRaf = 0;
      }
      if (typeof app.vars.gradientRaf !== 'undefined' && app.vars.gradientRaf) {
        cancelAnimationFrame(app.vars.gradientRaf);
        app.vars.gradientRaf = 0;
      }
      if (app.vars.animationFrameId) {
        cancelAnimationFrame(app.vars.animationFrameId);
        app.vars.animationFrameId = null;
      }
      if (typeof app.vars.cacheRafId !== 'undefined' && app.vars.cacheRafId) {
        cancelAnimationFrame(app.vars.cacheRafId);
        app.vars.cacheRafId = 0;
      }
      document.body.classList.add('app-paused');
      document.body.classList.add('hidden-window');
      if (typeof app.fn.updateCoverAnimVisibility === 'function') app.fn.updateCoverAnimVisibility();
    } else {
      if (hiddenTrimTimer) {
        clearTimeout(hiddenTrimTimer);
        hiddenTrimTimer = null;
      }
      document.body.classList.remove('app-paused');
      document.body.classList.remove('hidden-window');
      if (typeof app.fn.updateCoverAnimVisibility === 'function') app.fn.updateCoverAnimVisibility();
      resizeCanvases();
      app.vars.hasDrawnPausedFrame = false;
      if (app.vars.state.isPlaying || app.vars.isDraggingScrubber) startVisualizers();
      if (typeof app.vars.cacheModal !== 'undefined' && app.vars.cacheModal && app.vars.cacheModal.classList.contains('visible') && typeof app.vars.cacheRafId !== 'undefined' && !app.vars.cacheRafId) {
        app.vars.cacheRafId = requestAnimationFrame(app.fn.cacheFrame);
      }
      if (typeof app.fn.updateLyricsPadding === 'function') {
        const syncOnRestore = () => {
          app.fn.updateLyricsPadding();
          app.vars.state.forceSnapLyrics = true;
          app.vars.state.forceLyricsScroll = true;
          app.vars.state.lastActiveLyricIdx = -1;
          if (app.vars.el.nativeAudio) app.fn.updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
        };
        syncOnRestore();
        requestAnimationFrame(syncOnRestore);
        setTimeout(syncOnRestore, 80);
        setTimeout(syncOnRestore, 220);
      }
    }
  }

function applyVisualEffects() {
    const v = app.vars.state.vfx;

    if (app.vars.el.coverContainer) {
      app.vars.el.coverContainer.classList.toggle('vinyl-mode', !!v.vinylSpin);
      app.vars.el.coverContainer.classList.toggle('spinning', !!v.vinylSpin && app.vars.state.isPlaying);
    }
    document.body.classList.toggle('vfx-spotlight-on', !!v.lyricsSpotlight);
    syncVisualSettingsUI();
  }

function syncVisualSettingsUI() {
    const v = app.vars.state.vfx;
    const vfxList = [
      { id: 'vfx-pulse', key: 'bassPulse' },
      { id: 'vfx-vinyl', key: 'vinylSpin' },
      { id: 'vfx-spotlight', key: 'lyricsSpotlight' }
    ];

    vfxList.forEach(item => {
      const card = document.getElementById(`card-${item.id}`);
      const badge = document.getElementById(`badge-${item.id}`);
      const btn = document.getElementById(`toggle-${item.id}`);
      const isEnabled = v[item.key];

      if (card) card.classList.toggle('enabled', !!isEnabled);
      if (badge) badge.textContent = isEnabled ? 'on' : 'off';
      if (btn) {
        btn.classList.toggle('active', !!isEnabled);
        
      }
    });
  }

export function register() {
  app.fn.getSmoothAudioTime = getSmoothAudioTime;
  app.fn.resetLevelWatcher = resetLevelWatcher;
  app.fn.initAudioContext = initAudioContext;
  app.fn.updateHqRouting = updateHqRouting;
  app.fn.persistSoundSettings = persistSoundSettings;
  app.fn.applyHqSettings = applyHqSettings;
  app.fn.applyAudioSettings = applyAudioSettings;
  app.fn.resizeCanvases = resizeCanvases;
  app.fn.stopVisualizers = stopVisualizers;
  app.fn.syncVizSettingsCache = syncVizSettingsCache;
  app.fn.isAnyVisualizerNeeded = isAnyVisualizerNeeded;
  app.fn.getVizStyle = getVizStyle;
  app.fn.startVisualizers = startVisualizers;
  app.fn.applyVisualEffects = applyVisualEffects;
}

export async function init() {
levelAvgDb = -120;
trackLoudnessCache = (window.AiluModules && window.AiluModules.loudnessCache)
    ? window.AiluModules.loudnessCache.createLoudnessCache()
    : null;
levelWatcherTimer = null;
window.syncLevelWatcher = syncLevelWatcher;
if (app.vars.el.nativeAudio) {
    app.vars.el.nativeAudio.addEventListener('play', syncLevelWatcher);
    app.vars.el.nativeAudio.addEventListener('playing', syncLevelWatcher);
    app.vars.el.nativeAudio.addEventListener('pause', stopLevelWatcher);
    app.vars.el.nativeAudio.addEventListener('ended', stopLevelWatcher);
  }
app.fn.syncSettingsSlidersToState();
updateHqRouting();
app.fn.renderPresets();
soundSettingsSaveTimer = null;
cachedTrackWidth = 0;
cachedTrackHeight = 40;
cachedTvkWidth = 0;
cachedTvkHeight = 0;
cachedTvkProgWidth = 320;
tvkSmoothedHeights = null;
barBgSmoothedHeights = null;
app.vars.vizPrev = null;
window.addEventListener('resize', resizeCanvases);
setTimeout(resizeCanvases, 100);
let smoothAmplitude = 0;
let smoothPhase = 0;
scrubPhase = 0;
app.vars.scrubProgress = 0;
app.vars.scrubPrevKnobX = null;
scrubKnobAnim = 0;
scrubThicknessAnim = 0;
tvkThicknessAnim = 0;
scrubLastTime = 0;
app.vars.lastDisplayedSec = -1;
app.vars.lastDisplayedDur = -1;
app.vars.lastTimeupdateSec = -1;
miniCanvasHasDrawn = false;
tvkCanvasHasDrawn = false;
barBgCanvasHasDrawn = false;
npCanvasHasDrawn = false;
tvkFadeOutRaf = null;
cachedVizStyle = localStorage.getItem('ailu_viz_style') || (localStorage.getItem('ailu_viz_connected') === '1' ? 'wave' : 'bars');
cachedVizConnected = cachedVizStyle === 'wave';
cachedBarWaveEnabled = localStorage.getItem('ailu_bar_wave') === '1';
cachedNpVizEnabled = localStorage.getItem('ailu_np_viz') !== '0';
cachedProgressBgEnabled = localStorage.getItem('ailu_progress_bg') !== 'false';
cachedBarVizBehind = (localStorage.getItem('ailu_bar_viz_pos') || 'behind') === 'behind';
liquidWavePhase = 0;
const liquidSpringNodes = new Float32Array(36);
const liquidVelocityNodes = new Float32Array(36);
app.vars.swiftRot = 0;
app.vars.swiftBars = new Float32Array(48);
lastFrameTime = 0;
hiddenTrimTimer = null;
document.addEventListener('visibilitychange', () => {
    handleVisibilityChange(!document.hidden);
  });
if (window.electronAPI && window.electronAPI.onWindowVisibility) {
    window.electronAPI.onWindowVisibility(visible => handleVisibilityChange(visible));
  }
if (window.electronAPI && window.electronAPI.onMemoryTrim) {
    window.electronAPI.onMemoryTrim(() => performRendererMemoryTrim());
  }
const setUnfocused = (unfocused) => {
    if (unfocused === document.body.classList.contains('unfocused')) return;
    document.body.classList.toggle('unfocused', unfocused);
  };
window.addEventListener('blur', () => {
    setUnfocused(true);
  });
window.addEventListener('focus', () => setUnfocused(false));
app.vars.EQ_BAND_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
app.vars.currentCreditsToken = 0;
app.vars._memoJsonStore = app.vars._memoJsonStore || {
    ailu_track_trims: null,
    ailu_track_art: null,
    ailu_track_renames: null,
    ailu_top_moments: null,
    ailu_pinned_tracks: null
  };
if (app.vars._cachedFavRef === undefined) app.vars._cachedFavRef = null;
if (app.vars._cachedFavLen === undefined) app.vars._cachedFavLen = -1;
if (app.vars._cachedFavCanonicalSet === undefined) app.vars._cachedFavCanonicalSet = null;
const prevStorageHook = window.__ailuOnStorageKeyWrite;
window.__ailuOnStorageKeyWrite = (k) => {
    if (typeof prevStorageHook === 'function') prevStorageHook(k);
    if (k === '*') {
      for (const mk of Object.keys(app.vars._memoJsonStore)) app.vars._memoJsonStore[mk] = null;
      app.vars._cachedFavCanonicalSet = null;
      app.vars.state._cachedNormalizeEnabled = null;
      app.vars.state._cachedVizSettings = null;
      return;
    }
    if (Object.prototype.hasOwnProperty.call(app.vars._memoJsonStore, k)) {
      app.vars._memoJsonStore[k] = null;
    } else if (k === 'ailu_favorites' || k === 'devsize_favorites') {
      app.vars._cachedFavCanonicalSet = null;
    } else if (k === 'ailu_audio_normalize') {
      app.vars.state._cachedNormalizeEnabled = null;
      if (typeof window.syncLevelWatcher === 'function') window.syncLevelWatcher();
    } else if (k === 'ailu_viz_smooth' || k === 'ailu_viz_sens') {
      app.vars.state._cachedVizSettings = null;
    }
  };
window.buildAiluDeepLink = app.fn.buildAiluDeepLink;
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
            if (typeof app.fn.playTrack === 'function') {
              app.fn.playTrack(track, 0);
              if (typeof app.vars.showToast === 'function') app.vars.showToast(`Playing ${track.title}`, 'info');
            }
          }
        } else if (action === 'search') {
          const q = parsed.searchParams.get('q');
          if (q && typeof window.executeSearch === 'function') window.executeSearch(q);
        }
      } catch (_) {}
    });
  }
app.vars.crossfadeTriggered = false;
app.vars.crossfadeFadeInPending = false;
app.vars.currentAlbumPlayRunId = 0;
app.vars.navigatingBack = false;
app.vars.lastfmState = {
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
app.vars.preloadedTrack10sFired = false;
app.vars.preloadAudioEl = null;
app.vars.warmedStreamUrls = new Set();
app.vars.cfTailAudio = null;
app.vars.cfTailTimer = null;
}
