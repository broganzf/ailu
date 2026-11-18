// app-part-31.js - Ailu renderer application
    const btnCustom = document.getElementById('btn-pick-custom-home-icon');
    if (btnCustom && window.electronAPI && window.electronAPI.pickMedia) {
      btnCustom.addEventListener('click', async () => {
        const url = await window.electronAPI.pickMedia();
        if (url) applyHomeAppIcon(url);
      });
    }
    applyHomeAppIcon(saved);
  }
  initAppIconPicker();

  function watchSliderValue(input, onChange) {
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(input, 'value', { configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); onChange(); } });
    input.addEventListener('input', onChange);
  }
  var audioEditorObserver = null;
  var audioEditorMaintTimer = null;

  function upgradeAudioEditorDOM() {
    const editorHost = document.getElementById('audio-editor') || document.getElementById('audio-settings-modal') || document.querySelector('.audio-menu-card');
    if (editorHost && editorHost.dataset.enhanced === 'true') {
      return;
    }

    el.sliderSpeed = document.getElementById('slider-speed');
    el.valSpeed = document.getElementById('val-speed');
    if (el.sliderSpeed) {
      el.sliderSpeed.style.display = '';
      el.sliderSpeed.min = '0.5';
      el.sliderSpeed.max = '1.5';
      const speedItem = el.sliderSpeed.closest('.setting-item');
      if (speedItem) speedItem.style.display = '';
    }
    if (el.sliderSpeedPitch) {
      el.sliderSpeedPitch.min = '0.5';
      el.sliderSpeedPitch.max = '1.5';
    }
    const btnReset = document.getElementById('btn-reset-audio');
    if (btnReset) {
      btnReset.classList.add('audio-tab', 'audio-reset-top-btn');
      btnReset.style.cssText = '';
      if (!btnReset.querySelector('svg')) {
        btnReset.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';
      }
    }
    document.querySelectorAll('.audio-tab').forEach(t => {
      t.classList.remove('stack-only', 'stack-first', 'stack-mid', 'stack-last', 'stack-h');
    });
    document.querySelectorAll('.audio-menu-card .setting-item, .audio-menu-card .eq-row, .audio-panel .setting-item').forEach(c => {
      c.classList.add('ruler-slider-card');
    });
    const tempoPanel = document.querySelector('.audio-panel[data-audio-panel="tempo"]');
    if (tempoPanel) {
      if (el.sliderSpeedPitch) {
        const spItem = el.sliderSpeedPitch.closest('.setting-item');
        if (spItem) spItem.style.display = 'none';
      }
      const speedItem = el.sliderSpeed ? el.sliderSpeed.closest('.setting-item') : null;
      if (speedItem) {
        speedItem.classList.add('ruler-slider-card');
        speedItem.querySelectorAll('.speed-preset-pills:not(#speed-preset-pills)').forEach(p => p.remove());
        const top = speedItem.querySelector('.setting-item-top');
        if (top && !document.getElementById('btn-link-speed-pitch')) {
          const linkWrap = document.createElement('div');
          linkWrap.dataset.enhanced = 'true';
          linkWrap.style.cssText = 'display:flex;align-items:center;gap:8px;margin-left:auto;';
          linkWrap.innerHTML = `
            <span style="font-size:12px;color:var(--md-sys-color-outline);">Link pitch</span>
            <button type="button" class="effect-switch-btn ${isSpeedLinkedToPitch() ? 'active' : ''}" id="btn-link-speed-pitch" title="Link speed to pitch"><span class="thumb"></span></button>
          `;
          top.appendChild(linkWrap);
        }
        if (!speedItem.querySelector('#btn-speed-dec')) {
          const stepper = document.createElement('div');
          stepper.className = 'sl-stepper-row';
          stepper.dataset.enhanced = 'true';
          stepper.innerHTML = `
            <button type="button" class="sl-step-btn" id="btn-speed-dec" title="Decrease speed">-</button>
            <button type="button" class="sl-step-btn" id="btn-speed-inc" title="Increase speed">+</button>
          `;
          speedItem.appendChild(stepper);
        }
      }
      const pitchItem = el.sliderPitch ? el.sliderPitch.closest('.setting-item') : null;
      if (pitchItem) {
        pitchItem.classList.add('ruler-slider-card');
        const existingRev = document.getElementById('btn-quick-reverb');
        if (existingRev) existingRev.closest('div')?.remove();
        if (!pitchItem.querySelector('#btn-pitch-dec')) {
          const stepper = document.createElement('div');
          stepper.className = 'sl-stepper-row';
          stepper.dataset.enhanced = 'true';
          stepper.innerHTML = `
            <button type="button" class="sl-step-btn" id="btn-pitch-dec" title="Decrease pitch">-</button>
            <button type="button" class="sl-step-btn" id="btn-pitch-inc" title="Increase pitch">+</button>
          `;
          pitchItem.appendChild(stepper);
        }
      }
    }

    const sleepPanel = document.querySelector('.audio-panel[data-audio-panel="sleep"]');
    if (sleepPanel) {
      const sleepOptions = sleepPanel.querySelector('.sleep-timer-options');
      if (sleepOptions && !document.getElementById('btn-sleep-add-5')) {
        const add5 = document.createElement('button');
        add5.className = 'btn-outline-pill';
        add5.type = 'button';
        add5.id = 'btn-sleep-add-5';
        add5.dataset.enhanced = 'true';
        add5.textContent = '+5 min';
        sleepOptions.appendChild(add5);
      }
      const sleepItem = sleepPanel.querySelector('.setting-item');
      if (sleepItem && !document.getElementById('sleep-timer-progress')) {
        const barWrap = document.createElement('div');
        barWrap.className = 'sleep-hero-bar-wrap';
        barWrap.dataset.enhanced = 'true';
        barWrap.innerHTML = '<div id="sleep-timer-progress" class="sleep-hero-bar-fill"></div>';
        sleepItem.appendChild(barWrap);
      }
    }

    if (!document.getElementById('btn-audio-keep-across')) {
      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.id = 'btn-audio-keep-across';
      keepBtn.className = 'effect-switch-btn';
      keepBtn.dataset.enhanced = 'true';
      keepBtn.style.display = 'none';
      keepBtn.innerHTML = '<span class="thumb"></span>';
      document.body.appendChild(keepBtn);
    }

    if (editorHost) {
      editorHost.dataset.enhanced = 'true';
    }
  }

  function enhanceSliders(root) {
    el.sliderSpeed = document.getElementById('slider-speed');
    el.valSpeed = document.getElementById('val-speed');

    const wasObserving = !!audioEditorObserver;
    if (wasObserving) {
      audioEditorObserver.disconnect();
    }

    try {
      upgradeAudioEditorDOM();
      const allRangeInputs = (root || document).querySelectorAll('input[type="range"]:not(#slider-theme-hue)');
      allRangeInputs.forEach((input) => {
        if (input.closest('.eq-slider-box') || input.closest('.eq-slider-wrap') || input.closest('.hue-seg') || input.classList.contains('eq-band-range')) return;
        if (input.type === 'hidden' || input.id === 'slider-speed-pitch' || input.style.display === 'none') return;
        if (input.closest('.tvk-progress-row') || input.id === 'tvk-seek-slider') return;

        let wrap = input.parentElement && input.parentElement.classList.contains('sl') ? input.parentElement : null;
        if (!wrap) {
          wrap = document.createElement('div');
          wrap.className = 'sl';
          wrap.dataset.enhanced = 'true';
          input.parentNode.insertBefore(wrap, input);
          wrap.appendChild(input);
        }
        if (!wrap.querySelector('.sl-inactive')) {
          const inact = document.createElement('div');
          inact.className = 'sl-inactive';
          wrap.insertBefore(inact, wrap.firstChild);
        }
        if (!wrap.querySelector('.sl-active')) {
          const act = document.createElement('div');
          act.className = 'sl-active';
          wrap.insertBefore(act, input);
        }
        input.classList.add('sl-done');
        input.dataset.enhanced = 'true';

        const sync = () => {
          const min = input.min === '' ? 0 : parseFloat(input.min);
          const max = input.max === '' ? 100 : parseFloat(input.max);
          const rawRatio = max > min ? (parseFloat(input.value) - min) / (max - min) : 0;
          if (input.id === 'volume-slider') {
            const v = (!state.isMuted && rawRatio > 0) ? (0.06 + rawRatio * 0.94) : 0;
            wrap.style.setProperty('--v', v);
          } else {
            wrap.style.setProperty('--v', rawRatio);
          }
          if (typeof updateRulerTicks === 'function') updateRulerTicks(wrap, rawRatio);
        };
        if (!input._sliderSyncBound) {
          input._sliderSyncBound = true;
          watchSliderValue(input, sync);
        }
        sync();
      });
    } finally {
      if (wasObserving && typeof isAudioEditorOpen === 'function' && isAudioEditorOpen() && typeof getAudioEditorContainer === 'function') {
        const c = getAudioEditorContainer();
        if (c && audioEditorObserver) {
          try {
            audioEditorObserver.observe(c, { childList: true, subtree: true });
          } catch (_) {}
        }
      }
    }
  }
  enhanceSliders();

  (function initHueSegments() {
    const input = document.getElementById('slider-theme-hue');
    const track = document.querySelector('.hue-seg-track');
    const host = document.getElementById('hue-seg');
    if (!input || !track || !host) return;
    for (let i = 0; i < 12; i++) {
      const seg = document.createElement('i');
      seg.style.background = `linear-gradient(90deg, hsl(${i * 30} 75% 55%), hsl(${(i + 1) * 30} 75% 55%))`;
      track.appendChild(seg);
    }
    const sync = () => {
      const min = input.min === '' ? 0 : parseFloat(input.min);
      const max = input.max === '' ? 360 : parseFloat(input.max);
      host.style.setProperty('--v', max > min ? (parseFloat(input.value) - min) / (max - min) : 0);
    };
    watchSliderValue(input, sync);
    sync();
  })();

  const btnWavyProgress = document.getElementById('btn-wavy-progress');
  function updateWavyProgressUI() {
    const isWavy = localStorage.getItem('ailu_wavy_progress') !== 'false';
    const isPerf = localStorage.getItem('ailu_perf_mode') === '1' || localStorage.getItem('ailu_perf_mode') === 'true';
    document.body.classList.toggle('no-wavy', isPerf ? true : !isWavy);
    if (btnWavyProgress) {
      btnWavyProgress.classList.toggle('active', isWavy);
    }
  }

  const btnProgressKnob = document.getElementById('btn-progress-knob');
  function updateProgressKnobUI() {
    const isEnabled = localStorage.getItem('ailu_progress_knob') === 'true';
    document.body.classList.toggle('no-knob', !isEnabled);
    if (btnProgressKnob) {
      btnProgressKnob.classList.toggle('active', isEnabled);
    }
  }

  const btnProgressBg = document.getElementById('btn-progress-bg');
  function updateProgressBgUI() {
    const isEnabled = localStorage.getItem('ailu_progress_bg') !== 'false';
    document.body.classList.toggle('no-progress-bg', !isEnabled);
    if (btnProgressBg) {
      btnProgressBg.classList.toggle('active', isEnabled);
    }
  }

  const COVER_PX = 70;
  const CANVAS_PX = 120;
  const RING_GAP = 5;
  const RING_W = 2.4;

  var m3cCoverAnim = null;
  var m3cRateTweenRaf = 0;

  function ensureM3cCoverAnimation() {
    const wrap = document.getElementById('m3c-wrap');
    if (wrap) wrap.style.transform = 'none';
    if (m3cCoverAnim) {
      if (m3cRateTweenRaf) {
        cancelAnimationFrame(m3cRateTweenRaf);
        m3cRateTweenRaf = 0;
      }
      try { m3cCoverAnim.cancel(); } catch (e) {}
      m3cCoverAnim = null;
    }
    return null;
  }

  function setCoverRotationRate(isPlaying) {
    if (m3c) m3c.targetRate = isPlaying ? 1 : 0.25;
    if (typeof m3cEnabled === 'function' && m3cEnabled()) m3cStart();
  }

  function updateCoverAnimVisibility() {
    const isHidden = document.hidden || document.body.classList.contains('hidden-window');
    const playbar = el.playbar || document.getElementById('playbar');
    const isBarHidden = playbar && playbar.offsetParent === null;
    if (isHidden || isBarHidden) {
      if (m3c && m3c.raf) {
        cancelAnimationFrame(m3c.raf);
        m3c.raf = 0;
      }
    } else if (typeof m3cEnabled === 'function' && m3cEnabled()) {
      m3cStart();
    }
  }

  function m3cEnabled() {
    const barOn = localStorage.getItem('ailu_m3_cover') !== '0';
    const heroOn = localStorage.getItem('ailu_m3_hero_covers') === '1';
    return (barOn || heroOn) && !document.body.classList.contains('perf');
  }
  function m3cInit() {
    m3c.canvas = document.getElementById('m3c-canvas');
    if (!m3c.canvas) return;
    const dpr = window.devicePixelRatio || 1;
    m3c.canvas.width = CANVAS_PX * dpr;
    m3c.canvas.height = CANVAS_PX * dpr;
    m3c.ctx = m3c.canvas.getContext('2d');
    m3c.ctx.scale(dpr, dpr);
    m3c.ctx.imageSmoothingEnabled = true;
    m3c.ctx.imageSmoothingQuality = 'high';
    m3c.img.onload = () => { m3c.imgReady = true; m3cDraw(performance.now()); };
    if (el.playbarArtwork && el.playbarArtwork.src) {
      m3cSetImage(el.playbarArtwork.src);
    } else if (state.currentTrack) {
      m3cSetImage(getTrackThumbUrl(state.currentTrack));
    }
    const wrap = document.getElementById('playbar-artwork-wrapper');
    if (wrap && !wrap._m3cHoverBound) {
      wrap._m3cHoverBound = true;
      wrap.addEventListener('mouseenter', () => {
        m3c.isHovered = true;
        m3cStart();
      });
      wrap.addEventListener('mouseleave', () => {
        m3c.isHovered = false;
        m3cStart();
      });
    }
    applyM3Cover();
  }
  function m3cSetImage(url) {
    m3c.imgReady = false;
    if (url) m3c.img.src = url;
  }
  function m3cShapeRadii(now) {
    const S = window.AiluShapes;
    if (!S || !S.ready()) return null;
    if (!m3c.start) { m3c.start = now; m3c.from = 0; m3c.to = 0; }
    if (now - m3c.start >= S.HOLD_MS) { m3c.from = m3c.to; m3c.to = S.next(m3c.from); m3c.start = now; }
    const t = Math.min(1, (now - m3c.start) / S.MORPH_MS);
    return { a: S.profile(m3c.from), b: S.profile(m3c.to), e: S.ease(t) };
  }
  function m3cDraw(now) {
    const ctx = m3c.ctx;
    const S = window.AiluShapes;
    if (!ctx || !S) return;
    const sh = m3cShapeRadii(now);
    if (!sh) return;
    const K = S.K;
    const hoverScale = 1 + m3c.hoverProgress * 0.16;
    const hoverLift = m3c.hoverProgress * 4;
    const cx = CANVAS_PX / 2;
    const cy = CANVAS_PX / 2 - hoverLift;
    const currentCover = COVER_PX * hoverScale;
    const scale = (currentCover / 2) / 160 * 1.02;
    const rot = m3c.rotation || 0;
    const rawRadiusAt = (shapeAngle) => {
      const f = ((shapeAngle + Math.PI) / (Math.PI * 2)) * K;
      const i0 = ((Math.floor(f) % K) + K) % K;
      const i1 = (i0 + 1) % K;
      const w = f - Math.floor(f);
      const r0 = sh.a[i0] + (sh.b[i0] - sh.a[i0]) * sh.e;
      const r1 = sh.a[i1] + (sh.b[i1] - sh.a[i1]) * sh.e;
      return r0 + (r1 - r0) * w;
    };
    const radiusAt = (shapeAngle) => rawRadiusAt(shapeAngle) * scale;
    ctx.clearRect(0, 0, CANVAS_PX, CANVAS_PX);
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k <= K; k++) {
      const th = -Math.PI + (Math.PI * 2 * (k % K)) / K;
      const r = radiusAt(th);
      const x = cx + Math.cos(th + rot) * r;
      const y = cy + Math.sin(th + rot) * r;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
    const heroPath = document.getElementById('m3-hero-shape-path');
    if (heroPath && document.body.classList.contains('m3-hero-covers-on')) {
      const baseScale = (COVER_PX / 2) / 160 * 1.02;
      let heroD = '';
      for (let k = 0; k <= K; k += 4) {
        const th = -Math.PI + (Math.PI * 2 * (k % K)) / K;
        const r = rawRadiusAt(th) * baseScale;
        const nx = Math.max(0, Math.min(1, 0.5 + (Math.cos(th + rot) * r) / (COVER_PX * 1.05)));
        const ny = Math.max(0, Math.min(1, 0.5 + (Math.sin(th + rot) * r) / (COVER_PX * 1.05)));
        if (k === 0) heroD += `M ${nx.toFixed(4)} ${ny.toFixed(4)}`;
        else heroD += ` L ${nx.toFixed(4)} ${ny.toFixed(4)}`;
      }
      heroPath.setAttribute('d', heroD + ' Z');
    }
    if (m3c.imgReady) {
      const iw = m3c.img.naturalWidth;
      const ih = m3c.img.naturalHeight;
      const side = Math.min(iw, ih);
      const imgSize = Math.ceil(currentCover * 1.06);
      ctx.drawImage(m3c.img, (iw - side) / 2, (ih - side) / 2, side, side, cx - imgSize / 2, cy - imgSize / 2, imgSize, imgSize);
    } else {
      ctx.fillStyle = cachedSurfaceColor || '#444';
      ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);
    }
    ctx.restore();
    const audio = el.nativeAudio;
    const dur = audio && isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const p = dur ? Math.min(1, Math.max(0, audio.currentTime / dur)) : 0;
    const primary = cachedPrimaryColor || '#d0bcff';
    const STEPS = 240;
    const ringPoint = (phi, wave) => {
      const r = radiusAt(phi - rot) + RING_GAP + RING_W / 2 + wave;
      return [cx + Math.cos(phi) * r, cy + Math.sin(phi) * r];
    };
    const startPhi = -Math.PI / 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = RING_W;
    ctx.setLineDash([0.1, 5.5]);
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    const restFrom = Math.round(p * STEPS);
    for (let s = restFrom; s <= STEPS; s++) {
      const [x, y] = ringPoint(startPhi + (Math.PI * 2 * s) / STEPS, 0);
      if (s === restFrom) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    if (p > 0) {
      ctx.beginPath();
      const playedSteps = Math.max(2, Math.round(p * STEPS));
      for (let s = 0; s <= playedSteps; s++) {
        const phi = startPhi + (Math.PI * 2 * s) / STEPS;
        const [x, y] = ringPoint(phi, Math.sin(phi * 26 + m3c.phase) * 1.5);
        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  function m3cLoop(now) {
    m3c.raf = 0;
    if (!m3cEnabled() || document.hidden) return;

    const isPerf = document.body.classList.contains('perf') || !document.hasFocus();
    const minM3cInterval = isPerf ? 50 : 32;
    if (m3c.lastFrameTime && now - m3c.lastFrameTime < minM3cInterval) {
      m3c.raf = requestAnimationFrame(m3cLoop);
      return;
    }
    m3c.lastFrameTime = now;

    const targetHover = m3c.isHovered ? 1 : 0;
    const diff = targetHover - m3c.hoverProgress;
    const isHoverAnimating = Math.abs(diff) > 0.002;
    if (isHoverAnimating) {
      m3c.hoverProgress += diff * 0.2;
    } else {
      m3c.hoverProgress = targetHover;
    }

    const rateDiff = m3c.targetRate - m3c.rotRate;
    if (Math.abs(rateDiff) > 0.01) {
      m3c.rotRate += rateDiff * 0.1;
    } else {
      m3c.rotRate = m3c.targetRate;
    }

    if (!m3c.last) m3c.last = now;
    const delta = Math.min(64, Math.max(0, now - m3c.last));
    m3c.last = now;

    const baseSpeed = (2 * Math.PI) / 14000;
    m3c.rotation = (m3c.rotation + baseSpeed * m3c.rotRate * delta) % (Math.PI * 2);

    if (state.isPlaying) m3c.phase += 0.0075 * delta;

    m3cDraw(now);
    if (state.isPlaying || m3c.isHovered || isHoverAnimating || Math.abs(rateDiff) > 0.01) {
      m3c.raf = requestAnimationFrame(m3cLoop);
    } else {
      m3c.raf = 0;
    }
  }
  function m3cStart() { if (m3c && !m3c.raf) m3c.raf = requestAnimationFrame(m3cLoop); }
  function applyM3Cover() {
    const on = m3cEnabled();
    document.body.classList.toggle('m3-cover-on', on);
    ensureM3cCoverAnimation();
    if (on) {
      m3c.targetRate = state.isPlaying ? 1 : 0.25;
      m3cDraw(performance.now());
      m3cStart();
    } else {
      if (m3c.raf) {
        cancelAnimationFrame(m3c.raf);
        m3c.raf = 0;
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) applyM3Cover();
    updateCoverAnimVisibility();
  });

  function applyPerfMode(on) {
    document.body.classList.toggle('perf', !!on);
    const isWavy = localStorage.getItem('ailu_wavy_progress') !== 'false';
    document.body.classList.toggle('no-wavy', on ? true : !isWavy);
    syncBgVideoPlayback();
    applyM3Cover();
    const btnEcoMode = document.getElementById('btn-eco-mode');
    if (btnEcoMode) btnEcoMode.classList.toggle('active', !!on);
  }

  const btnEcoMode = document.getElementById('btn-eco-mode');
  if (btnEcoMode) {
    const initEco = localStorage.getItem('ailu_perf_mode') === '1' || document.body.classList.contains('perf');
    if (initEco) applyPerfMode(true);
    btnEcoMode.addEventListener('click', () => {
      const nextPerf = !document.body.classList.contains('perf');
      applyPerfMode(nextPerf);
      try { localStorage.setItem('ailu_perf_mode', nextPerf ? '1' : '0'); } catch (_) {}
      if (typeof showToast === 'function') {
        showToast(nextPerf ? 'Eco Mode Enabled (Battery Saver)' : 'Liquid Glass Enabled (Full Visuals)', 'info', 1600);
      }
    });
  }
  const btnBarWave = document.getElementById('btn-bar-wave');
  const barWaveOn = localStorage.getItem('ailu_bar_wave') === '1';
  function applyBarWave(on) {
    const vc = document.getElementById('visualizer-container');
    if (vc) {
      vc.style.display = on ? '' : 'none';
      vc.style.pointerEvents = on ? '' : 'none';
    }
    const canvas = document.getElementById('visualizer-canvas');
    if (canvas) {
      canvas.style.pointerEvents = on ? '' : 'none';
      if (!on) {
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    const needBassPulse = !!(state.vfx && state.vfx.bassPulse);
    if (!on) {
      if (audioEngine && audioEngine.setAnalyserEnabled && !isAnyVisualizerNeeded(false)) {
        audioEngine.setAnalyserEnabled(false);
      }
    } else {
      if (audioEngine && audioEngine.setAnalyserEnabled && state.isPlaying) {
        audioEngine.setAnalyserEnabled(true);
      }
      if (state.isPlaying) {
        startVisualizers();
      }
    }
  }
  applyBarWave(barWaveOn);
  if (btnBarWave) {
    btnBarWave.classList.toggle('active', barWaveOn);
    btnBarWave.addEventListener('click', () => {
      const next = !btnBarWave.classList.contains('active');
      btnBarWave.classList.toggle('active', next);
      localStorage.setItem('ailu_bar_wave', next ? '1' : '0');
      syncVizSettingsCache();
      applyBarWave(next);
      if (typeof resizeCanvases === 'function') resizeCanvases();
      if (audioEngine && audioEngine.setAnalyserEnabled) {
        audioEngine.setAnalyserEnabled(isAnyVisualizerNeeded());
      }
      if (state.isPlaying) {
        startVisualizers();
      }
    });
  }

  const btnNpViz = document.getElementById('btn-np-viz');
  const npVizOn = localStorage.getItem('ailu_np_viz') !== '0';
  document.body.classList.toggle('np-viz-on', npVizOn);
  if (el.rightPanel && !el.rightPanel._hasNpVizScroll) {
    el.rightPanel._hasNpVizScroll = true;
    el.rightPanel.addEventListener('scroll', () => {
      const c = document.getElementById('np-visualizer-canvas');
      if (c && el.rightPanel) c.style.transform = `translate3d(0, ${el.rightPanel.scrollTop}px, 0)`;
    }, { passive: true });
  }
  if (btnNpViz) {
    btnNpViz.classList.toggle('active', npVizOn);
    btnNpViz.addEventListener('click', () => {
      const next = !btnNpViz.classList.contains('active');
      btnNpViz.classList.toggle('active', next);
      localStorage.setItem('ailu_np_viz', next ? '1' : '0');
      document.body.classList.toggle('np-viz-on', next);
      if (!next) {
        const c = document.getElementById('np-visualizer-canvas');
        if (c) {
          const ctx = c.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, c.width, c.height);
        }
      }
      syncVizSettingsCache();
      if (typeof resizeCanvases === 'function') resizeCanvases();
      if (audioEngine && audioEngine.setAnalyserEnabled) {
        audioEngine.setAnalyserEnabled(isAnyVisualizerNeeded());
      }
      if (state.isPlaying) {
        startVisualizers();
      }
    });
  }

  const barVizPosGroup = document.getElementById('bar-viz-pos-group');
  const initialBarVizPos = localStorage.getItem('ailu_bar_viz_pos') || 'behind';
  function applyBarVizPos(pos) {
    document.body.classList.toggle('bar-viz-behind', pos === 'behind');
    if (barVizPosGroup) {
      barVizPosGroup.querySelectorAll('.theme-mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-bar-viz-pos') === pos);
      });
    }
    syncVizSettingsCache();
    if (typeof resizeCanvases === 'function') resizeCanvases();
    if (audioEngine && audioEngine.setAnalyserEnabled) {
      audioEngine.setAnalyserEnabled(isAnyVisualizerNeeded());
    }
    if (state.isPlaying) {
      startVisualizers();
    }
  }
  applyBarVizPos(initialBarVizPos);
  if (barVizPosGroup) {
    barVizPosGroup.querySelectorAll('.theme-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const pos = btn.getAttribute('data-bar-viz-pos') || 'behind';
        localStorage.setItem('ailu_bar_viz_pos', pos);
        applyBarVizPos(pos);
      });
    });
  }

  const sliderBarVizOpacity = document.getElementById('slider-bar-viz-opacity');
  const valBarVizOpacity = document.getElementById('val-bar-viz-opacity');
  const initialBarVizOpacity = localStorage.getItem('ailu_bar_viz_opacity') || '22';
  function applyBarVizOpacity(v) {
    const num = parseInt(v, 10);
    document.documentElement.style.setProperty('--bar-viz-opacity', (num / 100).toString());
    if (valBarVizOpacity) valBarVizOpacity.textContent = `${num}%`;
    if (sliderBarVizOpacity) sliderBarVizOpacity.value = num;
  }
  applyBarVizOpacity(initialBarVizOpacity);
  if (sliderBarVizOpacity) {
    const onOpInput = (e) => {
      const v = e.target.value;
      localStorage.setItem('ailu_bar_viz_opacity', v);
      applyBarVizOpacity(v);
    };
    sliderBarVizOpacity.addEventListener('input', onOpInput);
    sliderBarVizOpacity.addEventListener('change', onOpInput);
  }

  const vizStyleDrop = document.getElementById('viz-style-dropdown');
  const tvkVizStyleDrop = document.getElementById('tvk-viz-style-dropdown');
  if (tvkVizStyleDrop && !document.getElementById('tvk-viz-style-m3-dropdown')) {
    tvkVizStyleDrop.style.display = 'none';
    const m3 = document.createElement('div');
    m3.className = 'm3-dropdown';
    m3.id = 'tvk-viz-style-m3-dropdown';
    m3.style.cssText = 'width: 190px; flex-shrink: 0;';
    m3.innerHTML = `
      <button class="m3-dropdown-trigger" id="tvk-viz-style-m3-trigger" type="button">
        <span class="m3-dropdown-label" id="tvk-viz-style-m3-label">Bars (Default)</span>
        <svg class="m3-dropdown-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
      </button>
      <div class="m3-dropdown-menu" id="tvk-viz-style-m3-menu">
        <button class="m3-dropdown-option selected" data-value="bars" type="button">Bars (Default)</button>
        <button class="m3-dropdown-option" data-value="wave" type="button">Wave</button>
        <button class="m3-dropdown-option" data-value="swift" type="button">Swift</button>
      </div>
    `;
    tvkVizStyleDrop.parentNode.insertBefore(m3, tvkVizStyleDrop.nextSibling);
  }

  function syncVizStyleUI() {
    const curStyle = getVizStyle();
    if (vizStyleDrop) vizStyleDrop.value = curStyle;
    if (tvkVizStyleDrop) tvkVizStyleDrop.value = curStyle;
    document.body.classList.toggle('viz-connected', curStyle === 'wave');
    document.body.classList.toggle('viz-swift', curStyle === 'swift');
    document.body.classList.toggle('viz-bars', curStyle === 'bars');

    const updateM3Dropdown = (menuId, labelId) => {
      const menu = document.getElementById(menuId);
      const label = document.getElementById(labelId);
      if (menu) {
        menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const isSel = opt.dataset.value === curStyle;
          opt.classList.toggle('selected', isSel);
          if (isSel && label) label.textContent = opt.textContent;
        });
      }
    };
    updateM3Dropdown('viz-style-m3-menu', 'viz-style-m3-label');
    updateM3Dropdown('tvk-viz-style-m3-menu', 'tvk-viz-style-m3-label');

    if (typeof resizeCanvases === 'function') resizeCanvases();
  }
  function onVizStyleChange(e) {
    const nextStyle = e.target.value;
    localStorage.setItem('ailu_viz_style', nextStyle);
    localStorage.setItem('ailu_viz_connected', nextStyle === 'wave' ? '1' : '0');
    syncVizSettingsCache();
    syncVizStyleUI();
    if (audioEngine && audioEngine.setAnalyserEnabled) {
      audioEngine.setAnalyserEnabled(isAnyVisualizerNeeded());
    }
    if (state.isPlaying) {
      startVisualizers();
    }
  }
  if (vizStyleDrop) vizStyleDrop.addEventListener('change', onVizStyleChange);
  if (tvkVizStyleDrop) tvkVizStyleDrop.addEventListener('change', onVizStyleChange);
  setupSortDropdown('viz-style-m3-dropdown', 'viz-style-m3-trigger', 'viz-style-m3-menu', 'viz-style-m3-label', vizStyleDrop);
  setupSortDropdown('tvk-viz-style-m3-dropdown', 'tvk-viz-style-m3-trigger', 'tvk-viz-style-m3-menu', 'tvk-viz-style-m3-label', tvkVizStyleDrop);
  syncVizStyleUI();

  const toggleM3Cover = document.getElementById('toggle-m3-cover');
  if (toggleM3Cover) {
    const saved = localStorage.getItem('ailu_m3_cover');
    const isM3On = saved !== '0';
    toggleM3Cover.classList.toggle('active', isM3On);
    toggleM3Cover.addEventListener('click', () => {
      const next = !toggleM3Cover.classList.contains('active');
      toggleM3Cover.classList.toggle('active', next);
      localStorage.setItem('ailu_m3_cover', next ? '1' : '0');
      applyM3Cover();
    });
  }

  const toggleM3Hero = document.getElementById('toggle-m3-hero-covers');
  if (toggleM3Hero) {
    const isHeroOn = localStorage.getItem('ailu_m3_hero_covers') === '1';
    toggleM3Hero.classList.toggle('active', isHeroOn);
    document.body.classList.toggle('m3-hero-covers-on', isHeroOn);
    toggleM3Hero.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const next = !toggleM3Hero.classList.contains('active');
      toggleM3Hero.classList.toggle('active', next);
      document.body.classList.toggle('m3-hero-covers-on', next);
      localStorage.setItem('ailu_m3_hero_covers', next ? '1' : '0');
      if (typeof m3cStart === 'function') m3cStart();
    };
  }

  const toggleExplicitTag = document.getElementById('toggle-explicit-tag');
  const isExplicitOn = localStorage.getItem('ailu_show_explicit') !== '0';
  document.body.classList.toggle('hide-explicit-badges', !isExplicitOn);
  if (toggleExplicitTag) {
    toggleExplicitTag.classList.toggle('active', isExplicitOn);
    toggleExplicitTag.addEventListener('click', () => {
      const next = !toggleExplicitTag.classList.contains('active');
      toggleExplicitTag.classList.toggle('active', next);
      localStorage.setItem('ailu_show_explicit', next ? '1' : '0');
      document.body.classList.toggle('hide-explicit-badges', !next);
    });
  }

  updateTvkVisualizerSetting(localStorage.getItem('ailu_tvk_visualizer') !== 'false');
  updateTvkVisualizerLyricsSetting(localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false');
  updateTvkVisualizerOpacity(parseInt(localStorage.getItem('ailu_tvk_visualizer_opacity') || '85', 10));

  let isDisableAnimations = localStorage.getItem('ailu_disable_animations') === '1' || localStorage.getItem('ailu_perf_mode') === '1';

  function setDisableAnimations(on, showFeedback = false) {
    isDisableAnimations = !!on;
    localStorage.setItem('ailu_disable_animations', on ? '1' : '0');
    localStorage.setItem('ailu_perf_mode', on ? '1' : '0');
    document.body.classList.toggle('perf', !!on);
    document.documentElement.classList.toggle('force-reduced-motion', !!on);
    if (typeof applyPerfMode === 'function') applyPerfMode(on);
    if (typeof setAdv === 'function') setAdv('reduce_motion', !!on);
    if (typeof applyReducedMotionSetting === 'function') applyReducedMotionSetting();

    const btn = document.getElementById('btn-disable-animations');
    if (btn) btn.classList.toggle('active', !!on);
    const oldPerfBtn = document.getElementById('btn-perf-mode');
    if (oldPerfBtn) oldPerfBtn.classList.toggle('active', !!on);

    if (showFeedback && typeof showToast === 'function') {
      showToast(on ? 'Animations disabled' : 'Animations restored', 'info');
    }
  }
  window.setDisableAnimations = setDisableAnimations;

  function ensureDisableAnimationsDOM() {
    const pane = document.querySelector('#view-settings .settings-section[data-cat="interface"] .m3-group')
      || document.querySelector('#view-settings .settings-section[data-cat="interface"]');
    if (!pane) return;

    let item = document.getElementById('setting-disable-animations');
    if (!item) {
      item = document.createElement('div');
      item.className = 'setting-item';
      item.id = 'setting-disable-animations';
      item.style.cssText = 'flex-direction: column; align-items: stretch;';
      item.innerHTML = '<div class="setting-item-top" style="align-items: center; justify-content: space-between;"><div style="display: flex; flex-direction: column; gap: 2px;"><span class="setting-name" data-i18n>Disable animations</span><span style="font-size: calc(12px * var(--font-scale, 1)); color: var(--md-sys-color-outline);" data-i18n>Reduces CPU & GPU usage and feels more responsive, but no smooth animations.</span></div><button class="effect-switch-btn" id="btn-disable-animations" type="button"><span class="thumb"></span></button></div>';
      pane.insertBefore(item, pane.firstChild);

      const btnDisable = document.getElementById('btn-disable-animations');
      if (btnDisable) {
        btnDisable.addEventListener('click', () => {
          const next = !btnDisable.classList.contains('active');
          setDisableAnimations(next, true);
        });
