// app-part-27.js - Ailu renderer application
    }
  });

  const slPitch = document.getElementById('slider-pitch') || el.sliderPitch;
  if (slPitch) {
    slPitch.addEventListener('input', (e) => {
      setUnifiedPitch(e.target.value);
    });
    slPitch.addEventListener('dblclick', () => {
      setUnifiedPitch(0);
    });
  }

  document.querySelectorAll('#speed-preset-pills .speed-pill-btn, .speed-pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setUnifiedSpeed(btn.dataset.speedVal);
    });
  });

  const btnSpeedDec = document.getElementById('btn-speed-dec');
  if (btnSpeedDec) {
    btnSpeedDec.addEventListener('click', () => {
      setUnifiedSpeed(getEffectiveSpeed() - 0.05);
    });
  }

  const btnSpeedInc = document.getElementById('btn-speed-inc');
  if (btnSpeedInc) {
    btnSpeedInc.addEventListener('click', () => {
      setUnifiedSpeed(getEffectiveSpeed() + 0.05);
    });
  }

  const btnPitchDec = document.getElementById('btn-pitch-dec');
  if (btnPitchDec) {
    btnPitchDec.addEventListener('click', () => {
      setUnifiedPitch((Number(state.audioSettings.pitch) || 0) - 0.5);
    });
  }

  const btnPitchInc = document.getElementById('btn-pitch-inc');
  if (btnPitchInc) {
    btnPitchInc.addEventListener('click', () => {
      setUnifiedPitch((Number(state.audioSettings.pitch) || 0) + 0.5);
    });
  }

  const btnLinkSpeedPitch = document.getElementById('btn-link-speed-pitch');
  if (btnLinkSpeedPitch) {
    btnLinkSpeedPitch.classList.toggle('active', isSpeedLinkedToPitch());
    btnLinkSpeedPitch.addEventListener('click', () => {
      const next = !isSpeedLinkedToPitch();
      localStorage.setItem('ailu_link_speed_pitch', next ? '1' : '0');
      btnLinkSpeedPitch.classList.toggle('active', next);
      setUnifiedSpeed(getEffectiveSpeed());
    });
  }

  const btnAudioKeepAcross = document.getElementById('btn-audio-keep-across');
  if (btnAudioKeepAcross) {
    btnAudioKeepAcross.classList.toggle('active', Boolean(soundPersistenceEnabled));
    btnAudioKeepAcross.addEventListener('click', () => {
      const persistBtn = document.getElementById('btn-persist-sound-settings');
      if (persistBtn) persistBtn.click();
      syncAudioKeepAcross();
    });
  }

  const btnQuickReverb = document.getElementById('btn-quick-reverb');
  if (btnQuickReverb) {
    btnQuickReverb.addEventListener('click', () => {
      initAudioContext();
      state.audioSettings.reverb = (state.audioSettings.reverb > 0) ? 0 : 45;
      state.activePresetId = null;
      syncSettingsSlidersToState();
      applyAudioSettings();
      renderPresets();
    });
  }

  document.addEventListener('click', (e) => {
    const quickRev = e.target.closest('#btn-quick-reverb');
    if (quickRev) {
      initAudioContext();
      state.audioSettings.reverb = (state.audioSettings.reverb > 0) ? 0 : 45;
      state.activePresetId = null;
      syncSettingsSlidersToState();
      applyAudioSettings();
      renderPresets();
      return;
    }
    const speedDec = e.target.closest('#btn-speed-dec');
    if (speedDec) {
      setUnifiedSpeed(getEffectiveSpeed() - 0.05);
      return;
    }
    const speedInc = e.target.closest('#btn-speed-inc');
    if (speedInc) {
      setUnifiedSpeed(getEffectiveSpeed() + 0.05);
      return;
    }
    const pitchDec = e.target.closest('#btn-pitch-dec');
    if (pitchDec) {
      setUnifiedPitch((Number(state.audioSettings.pitch) || 0) - 0.5);
      return;
    }
    const pitchInc = e.target.closest('#btn-pitch-inc');
    if (pitchInc) {
      setUnifiedPitch((Number(state.audioSettings.pitch) || 0) + 0.5);
      return;
    }
    const linkBtn = e.target.closest('#btn-link-speed-pitch');
    if (linkBtn) {
      const next = !isSpeedLinkedToPitch();
      localStorage.setItem('ailu_link_speed_pitch', next ? '1' : '0');
      linkBtn.classList.toggle('active', next);
      setUnifiedSpeed(getEffectiveSpeed());
      return;
    }
    const audioKeep = e.target.closest('#btn-audio-keep-across');
    if (audioKeep) {
      const persistBtn = document.getElementById('btn-persist-sound-settings');
      if (persistBtn) persistBtn.click();
      syncAudioKeepAcross();
      return;
    }
  });

  if (el.sliderReverb) {
    el.sliderReverb.addEventListener('input', (e) => {
      initAudioContext();
      const val = parseInt(e.target.value, 10);
      state.audioSettings.reverb = val;
      if (el.valReverb) el.valReverb.textContent = `${val}%`;
      state.activePresetId = null;
      applyAudioSettings();
      renderPresets();
    });
  }

  if (el.sliderDistortion) {
    el.sliderDistortion.addEventListener('input', (e) => {
      initAudioContext();
      const val = parseInt(e.target.value, 10);
      state.audioSettings.distortion = val;
      if (el.valDistortion) el.valDistortion.textContent = `${val}%`;
      state.activePresetId = null;
      applyAudioSettings();
      renderPresets();
    });
  }

  if (el.sliderGain) {
    el.sliderGain.addEventListener('input', (e) => {
      initAudioContext();
      const val = parseInt(e.target.value, 10);
      state.audioSettings.volume = val / 100;
      if (el.valGain) el.valGain.textContent = `${val}%`;
      state.activePresetId = null;
      applyAudioSettings();
      renderPresets();
    });
  }

  if (el.sliderEcho) {
    el.sliderEcho.addEventListener('input', (e) => {
      initAudioContext();
      const val = parseInt(e.target.value, 10);
      state.audioSettings.echo = val;
      if (el.valEcho) el.valEcho.textContent = `${val}%`;
      state.activePresetId = null;
      applyAudioSettings();
      renderPresets();
    });
  }

  ['low', 'mid', 'high'].forEach(band => {
    const cap = band.charAt(0).toUpperCase() + band.slice(1);
    const slider = el[`sliderEq${cap}`];
    const valEl = el[`valEq${cap}`];
    if (slider) {
      slider.addEventListener('input', (e) => {
        initAudioContext();
        const val = parseInt(e.target.value, 10);
        if (!state.audioSettings.eq) state.audioSettings.eq = { low: 0, mid: 0, high: 0 };
        state.audioSettings.eq[band] = val;
        if (valEl) valEl.textContent = `${val > 0 ? '+' : ''}${val} dB`;
        state.activePresetId = null;
        applyAudioSettings();
        renderPresets();
      });
      slider.addEventListener('dblclick', () => {
        initAudioContext();
        slider.value = 0;
        if (!state.audioSettings.eq) state.audioSettings.eq = { low: 0, mid: 0, high: 0 };
        state.audioSettings.eq[band] = 0;
        if (valEl) valEl.textContent = '0 dB';
        state.activePresetId = null;
        applyAudioSettings();
        renderPresets();
      });
    }
  });

  function init10BandEqUI() {
    if (!el.eqBands) return;

    el.eqBands.innerHTML = '';
    const stage = document.createElement('div');
    stage.className = 'eq-spotify-stage';

    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'eq-spotify-svg');

    const defs = document.createElementNS(NS, 'defs');
    const grad = document.createElementNS(NS, 'linearGradient');
    grad.id = 'eq-spotify-grad';
    grad.setAttribute('x1', '0');
    grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '0');
    grad.setAttribute('y2', '1');

    const stop1 = document.createElementNS(NS, 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', 'var(--md-sys-color-primary)');
    stop1.setAttribute('stop-opacity', '0.45');

    const stop2 = document.createElementNS(NS, 'stop');
    stop2.setAttribute('offset', '100%');
    stop2.setAttribute('stop-color', 'var(--md-sys-color-primary)');
    stop2.setAttribute('stop-opacity', '0');

    grad.appendChild(stop1);
    grad.appendChild(stop2);
    defs.appendChild(grad);
    svg.appendChild(defs);

    
    const scaleGroup = document.createElementNS(NS, 'g');
    scaleGroup.setAttribute('class', 'eq-svg-scale');
    scaleGroup.style.pointerEvents = 'none';

    const textPlus12 = document.createElementNS(NS, 'text');
    textPlus12.setAttribute('x', '4');
    textPlus12.setAttribute('y', '22');
    textPlus12.setAttribute('fill', 'var(--md-sys-color-on-surface-variant)');
    textPlus12.setAttribute('font-size', '10');
    textPlus12.setAttribute('font-weight', '500');
    textPlus12.textContent = '+12dB';
    scaleGroup.appendChild(textPlus12);

    const textMinus12 = document.createElementNS(NS, 'text');
    textMinus12.setAttribute('x', '4');
    textMinus12.setAttribute('y', '105');
    textMinus12.setAttribute('fill', 'var(--md-sys-color-on-surface-variant)');
    textMinus12.setAttribute('font-size', '10');
    textMinus12.setAttribute('font-weight', '500');
    textMinus12.textContent = '-12dB';
    scaleGroup.appendChild(textMinus12);
    svg.appendChild(scaleGroup);

    
    const gridGroup = document.createElementNS(NS, 'g');
    gridGroup.setAttribute('class', 'eq-svg-grid');
    gridGroup.style.pointerEvents = 'none';

    const zeroLine = document.createElementNS(NS, 'line');
    zeroLine.setAttribute('stroke', 'var(--md-sys-color-outline-variant)');
    zeroLine.setAttribute('stroke-width', '1');
    zeroLine.setAttribute('stroke-opacity', '0.35');
    gridGroup.appendChild(zeroLine);

    const vLines = [];
    for (let i = 0; i < 10; i++) {
      const vLine = document.createElementNS(NS, 'line');
      vLine.setAttribute('stroke', 'var(--md-sys-color-outline-variant)');
      vLine.setAttribute('stroke-width', '1');
      vLine.setAttribute('stroke-opacity', '0.22');
      gridGroup.appendChild(vLine);
      vLines.push(vLine);
    }
    svg.appendChild(gridGroup);

    const areaPath = document.createElementNS(NS, 'path');
    areaPath.setAttribute('class', 'eq-svg-area');
    areaPath.setAttribute('fill', 'url(#eq-spotify-grad)');
    svg.appendChild(areaPath);

    const curvePath = document.createElementNS(NS, 'path');
    curvePath.setAttribute('class', 'eq-svg-curve');
    curvePath.setAttribute('fill', 'none');
    curvePath.setAttribute('stroke', 'var(--md-sys-color-primary)');
    curvePath.setAttribute('stroke-width', '2.5');
    curvePath.setAttribute('stroke-linecap', 'round');
    curvePath.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(curvePath);

    const handlesGroup = document.createElementNS(NS, 'g');
    handlesGroup.setAttribute('class', 'eq-svg-handles');

    const tooltip = document.createElementNS(NS, 'g');
    tooltip.setAttribute('class', 'eq-svg-tooltip');
    tooltip.style.display = 'none';
    tooltip.style.pointerEvents = 'none';

    const ttRect = document.createElementNS(NS, 'rect');
    ttRect.setAttribute('rx', '4');
    ttRect.setAttribute('ry', '4');
    ttRect.setAttribute('width', '44');
    ttRect.setAttribute('height', '18');
    ttRect.setAttribute('x', '-22');
    ttRect.setAttribute('y', '-9');
    ttRect.setAttribute('fill', 'var(--md-sys-color-surface-container-highest)');
    tooltip.appendChild(ttRect);

    const ttText = document.createElementNS(NS, 'text');
    ttText.setAttribute('fill', 'var(--md-sys-color-primary)');
    ttText.setAttribute('font-size', '10');
    ttText.setAttribute('font-weight', '600');
    ttText.setAttribute('text-anchor', 'middle');
    ttText.setAttribute('dy', '3.5');
    tooltip.appendChild(ttText);

    const handleElements = [];
    for (let i = 0; i < 10; i++) {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'eq-handle');
      g.setAttribute('data-idx', String(i));

      const hit = document.createElementNS(NS, 'circle');
      hit.setAttribute('r', '16');
      hit.setAttribute('fill', 'transparent');
      hit.setAttribute('cursor', 'ns-resize');
      g.appendChild(hit);

      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('class', 'eq-handle-dot');
      dot.setAttribute('r', '5');
      dot.setAttribute('cursor', 'ns-resize');
      g.appendChild(dot);

      handlesGroup.appendChild(g);
      handleElements.push(g);
    }

    svg.appendChild(handlesGroup);
    svg.appendChild(tooltip);
    stage.appendChild(svg);

    const labelsRow = document.createElement('div');
    labelsRow.className = 'eq-spotify-labels';
    const labelSpans = [];
    EQ_BAND_LABELS.forEach((label) => {
      const sp = document.createElement('span');
      sp.className = 'eq-spotify-label';
      sp.textContent = label;
      labelsRow.appendChild(sp);
      labelSpans.push(sp);
    });
    stage.appendChild(labelsRow);
    el.eqBands.appendChild(stage);

    const H = 120;
    const padTop = 18;
    const midY = 60;
    const padBottom = 18;
    const amp = 42;

    function dbToY(db) {
      const clamped = Math.max(-12, Math.min(12, typeof db === 'number' ? db : 0));
      return midY - (clamped / 12) * amp;
    }

    function yToDb(y) {
      const clampedY = Math.max(padTop, Math.min(H - padBottom, y));
      return Math.round(((midY - clampedY) / amp) * 12);
    }

    function getWidth() {
      const rect = stage.getBoundingClientRect();
      return Math.max(260, rect.width || 340);
    }

    function renderEqCurve() {
      const W = getWidth();
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

      const padLeft = 44;
      const padRight = 16;
      const span = W - padLeft - padRight;
      const step = span / 9;

      const xCoords = [];
      for (let i = 0; i < 10; i++) {
        xCoords.push(padLeft + i * step);
      }

      zeroLine.setAttribute('x1', '0');
      zeroLine.setAttribute('y1', String(midY));
      zeroLine.setAttribute('x2', String(W));
      zeroLine.setAttribute('y2', String(midY));

      vLines.forEach((vl, i) => {
        vl.setAttribute('x1', xCoords[i].toFixed(1));
        vl.setAttribute('y1', '12');
        vl.setAttribute('x2', xCoords[i].toFixed(1));
        vl.setAttribute('y2', '108');
      });

      labelSpans.forEach((sp, i) => {
        sp.style.left = `${xCoords[i]}px`;
      });

      const currentBands = state.audioSettings.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      const pts = xCoords.map((x, i) => ({
        x,
        y: dbToY(currentBands[i] !== undefined ? currentBands[i] : 0)
      }));

      pts.forEach((pt, i) => {
        if (handleElements[i]) {
          handleElements[i].setAttribute('transform', `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
        }
      });

      let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = i === 0 ? pts[0] : pts[i - 1];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = i + 2 < pts.length ? pts[i + 2] : pts[i + 1];

        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = Math.max(10, Math.min(110, p1.y + (p2.y - p0.y) / 6));
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = Math.max(10, Math.min(110, p2.y - (p3.y - p1.y) / 6));

        d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      }

      curvePath.setAttribute('d', d);
      const areaD = `${d} L ${pts[pts.length - 1].x.toFixed(1)} ${H} L ${pts[0].x.toFixed(1)} ${H} Z`;
      areaPath.setAttribute('d', areaD);
    }

    window.updateSpotifyEqUI = renderEqCurve;
    renderEqCurve();

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        renderEqCurve();
      });
      ro.observe(stage);
    }

    handleElements.forEach((handle, i) => {
      let isDragging = false;

      const onPointerMove = (e) => {
        if (!isDragging) return;
        const rect = svg.getBoundingClientRect();
        if (rect.height <= 0) return;
        const svgY = ((e.clientY - rect.top) / rect.height) * H;
        const val = yToDb(svgY);

        if (!Array.isArray(state.audioSettings.eqBands)) {
          state.audioSettings.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        }
        state.audioSettings.eqBands[i] = val;
        state.activePresetId = null;

        const W = getWidth();
        const padLeft = 44;
        const padRight = 16;
        const xPos = padLeft + i * ((W - padLeft - padRight) / 9);
        const curY = dbToY(val);

        tooltip.style.display = '';
        tooltip.setAttribute('transform', `translate(${xPos.toFixed(1)}, ${Math.max(12, curY - 16).toFixed(1)})`);
        ttText.textContent = `${val > 0 ? '+' : ''}${val} dB`;

        renderEqCurve();
        applyAudioSettings();
        renderPresets();
      };

      const onPointerUp = (e) => {
        if (!isDragging) return;
        isDragging = false;
        handle.classList.remove('dragging');
        try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        tooltip.style.display = 'none';
      };

      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        initAudioContext();
        isDragging = true;
        handle.classList.add('dragging');
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);

        onPointerMove(e);
      });

      handle.addEventListener('dblclick', () => {
        initAudioContext();
        if (!Array.isArray(state.audioSettings.eqBands)) {
          state.audioSettings.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        }
        state.audioSettings.eqBands[i] = 0;
        state.activePresetId = null;
        renderEqCurve();
        applyAudioSettings();
        renderPresets();
      });
    });

    if (el.btnResetEqBands) {
      el.btnResetEqBands.addEventListener('click', () => {
        initAudioContext();
        state.audioSettings.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        state.activePresetId = null;
        renderEqCurve();
        applyAudioSettings();
        renderPresets();
      });
    }
  }

  init10BandEqUI();

  let sleepTimerInterval = null;

  function syncSleepTimerButtons(value) {
    if (!el.sleepTimerStatus) return;
    const panel = el.sleepTimerStatus.closest('.audio-panel');
    if (panel) {
      panel.querySelectorAll('[data-sleep-minutes], .sleep-min-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.sleepMinutes === value);
      });
    }
    document.querySelectorAll('.sleep-min-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.sleepMinutes === value);
    });
  }

  function updateSleepTimerUI() {
    const progEl = document.getElementById('sleep-timer-progress');
    if (!el.sleepTimerStatus) {
      if (progEl) progEl.style.width = '0%';
      return;
    }
    if (!state.sleepTimer) {
      el.sleepTimerStatus.textContent = '00:00';
      el.sleepTimerStatus.classList.remove('active');
      syncSleepTimerButtons(null);
      if (progEl) progEl.style.width = '0%';
      return;
    }
    el.sleepTimerStatus.classList.add('active');
    if (state.sleepTimer.mode === 'end') {
      el.sleepTimerStatus.textContent = 'End of track';
      syncSleepTimerButtons('end');
      if (progEl) progEl.style.width = '100%';
      return;
    }
    syncSleepTimerButtons(String(state.sleepTimer.minutes));
    const left = Math.max(0, state.sleepTimer.endsAt - Date.now());
    const totalMs = (state.sleepTimer.minutes || 1) * 60000;
    const mins = Math.floor(left / 60000);
    const secs = Math.floor((left % 60000) / 1000);
    el.sleepTimerStatus.textContent = `${mins}:${String(secs).padStart(2, '0')}`;
    if (progEl) progEl.style.width = Math.min(100, (left / totalMs) * 100).toFixed(1) + '%';
  }

  function fadeOutAndPause() {
    const from = state.isMuted ? 0 : state.volume;
    if (!from || !audioEngine || !audioEngine.setVolume) {
      pauseSmooth();
      return;
    }
    const started = Date.now();
    const step = () => {
      const p = Math.min(1, (Date.now() - started) / 4000);
      const k = Math.max(0, 1 - p);
      audioEngine.setVolume(Math.round(from * k), state.isMuted);
      if (k < 1) {
        requestAnimationFrame(step);
        return;
      }
      pauseSmooth();
      audioEngine.setVolume(state.volume, state.isMuted);
    };
    step();
  }

  function setSleepTimer(value) {
    if (sleepTimerInterval) {
      clearInterval(sleepTimerInterval);
      sleepTimerInterval = null;
    }
    if (value === 'off') {
      state.sleepTimer = null;
      updateSleepTimerUI();
      return;
    }
    if (value === 'end') {
      state.sleepTimer = { mode: 'end' };
      updateSleepTimerUI();
      return;
    }
    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    state.sleepTimer = { mode: 'minutes', minutes, endsAt: Date.now() + minutes * 60000 };
    updateSleepTimerUI();
    sleepTimerInterval = setInterval(() => {
      if (!state.sleepTimer || state.sleepTimer.mode !== 'minutes') return;
      if (state.sleepTimer.endsAt > Date.now()) {
        updateSleepTimerUI();
        return;
      }
      clearInterval(sleepTimerInterval);
      sleepTimerInterval = null;
      state.sleepTimer = null;
      updateSleepTimerUI();
      fadeOutAndPause();
    }, 1000);
  }

  if (el.sleepTimerStatus) {
    const sleepPanel = el.sleepTimerStatus.closest('.audio-panel');
    if (sleepPanel) {
      sleepPanel.querySelectorAll('[data-sleep-minutes]').forEach((btn) => {
        btn.addEventListener('click', () => setSleepTimer(btn.dataset.sleepMinutes));
      });
    }
  }

  const btnSleepAdd5 = document.getElementById('btn-sleep-add-5');
  if (btnSleepAdd5) {
    btnSleepAdd5.addEventListener('click', () => {
      if (state.sleepTimer?.mode === 'minutes') {
        state.sleepTimer.endsAt += 5 * 60000;
        state.sleepTimer.minutes += 5;
      } else {
        setSleepTimer(5);
      }
      updateSleepTimerUI();
    });
  }

  document.addEventListener('click', (e) => {
    const add5 = e.target.closest('#btn-sleep-add-5');
    if (add5) {
      if (state.sleepTimer?.mode === 'minutes') {
        state.sleepTimer.endsAt += 5 * 60000;
        state.sleepTimer.minutes += 5;
      } else {
        setSleepTimer(5);
      }
      updateSleepTimerUI();
    }
  });

  if (el.themeModeBtns) {
    el.themeModeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        state.themeMode = btn.dataset.themeMode;
        localStorage.setItem('ailu_theme_mode', state.themeMode);
        updateThemeFromState();
      });
    });
  }

  if (el.themeSwatches) {
    el.themeSwatches.forEach(sw => {
      sw.addEventListener('click', () => {
        state.themeAccent = sw.dataset.color;
        localStorage.setItem('ailu_theme_accent', state.themeAccent);
        if (state.themeMode === 'auto') {
          const targetMode = currentEffectiveMode || 'dark';
          state.themeMode = targetMode;
          localStorage.setItem('ailu_theme_mode', targetMode);
        }
        updateThemeFromState();
      });
    });
  }

  if (el.customColorInput) {
    const applyCustomAccent = (value) => {
      if (!/^#[0-9a-f]{6}$/i.test(value)) return;
      state.themeAccent = value.toLowerCase();
      localStorage.setItem('ailu_theme_accent', state.themeAccent);
      if (state.themeMode === 'auto') {
        const targetMode = currentEffectiveMode || 'dark';
        state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      updateThemeFromState();
      if (el.themeSwatches) el.themeSwatches.forEach(sw => sw.classList.remove('active'));
    };
    el.customColorInput.addEventListener('input', (e) => applyCustomAccent(e.target.value));
    el.customColorInput.addEventListener('change', (e) => applyCustomAccent(e.target.value));
  }

  if (el.sliderHue) {
    el.sliderHue.addEventListener('input', (e) => {
      const h = parseInt(e.target.value, 10);
      if (el.valHue) el.valHue.textContent = h + '°';
    });
    el.sliderHue.addEventListener('change', (e) => {
      const h = parseInt(e.target.value, 10);
      if (el.valHue) el.valHue.textContent = h + '°';
      state.themeAccent = hslToHex(h, 65, 55);
      localStorage.setItem('ailu_theme_accent', state.themeAccent);
      if (state.themeMode === 'auto') {
        const targetMode = currentEffectiveMode || 'dark';
        state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      updateThemeFromState();
      if (el.themeSwatches) el.themeSwatches.forEach(sw => sw.classList.remove('active'));
    });
  }

  if (el.sliderIntensity) {
    el.sliderIntensity.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (el.valIntensity) el.valIntensity.textContent = val + '%';
    });
    el.sliderIntensity.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      state.themeIntensity = val;
      document.body.classList.toggle('intensity-zero', state.themeIntensity < 5);
      if (el.valIntensity) el.valIntensity.textContent = val + '%';
      localStorage.setItem('ailu_theme_intensity', val.toString());
      if (state.themeMode === 'auto') {
        const targetMode = currentEffectiveMode || 'dark';
        state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      updateThemeFromState();
    });
  }

  if (el.sliderBrightness) {
    el.sliderBrightness.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (el.valBrightness) el.valBrightness.textContent = val + '%';
    });
    el.sliderBrightness.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      state.themeBrightness = val;
      if (el.valBrightness) el.valBrightness.textContent = val + '%';
      localStorage.setItem('ailu_theme_brightness', val.toString());
      if (state.themeMode === 'auto') {
        const targetMode = currentEffectiveMode || 'dark';
        state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      updateThemeFromState();
    });
  }

  function ensureUiPackStyles() {}
  

  function ensureMonoBrightnessSliderDOM() {
    ensureUiPackStyles();
    if (document.getElementById('slider-theme-mono-brightness')) return;
    const brItem = el.sliderBrightness ? el.sliderBrightness.closest('.setting-item') : document.getElementById('slider-theme-brightness')?.closest('.setting-item');
    if (!brItem || !brItem.parentNode) return;
    const item = document.createElement('div');
    item.className = 'setting-item';
    item.id = 'setting-item-mono-brightness';
    const val = typeof state.monoBrightness === 'number' ? state.monoBrightness : 100;
    item.innerHTML = `
      <div class="setting-item-top">
        <span class="setting-name">Monochrome brightness</span>
        <span class="setting-value" id="val-theme-mono-brightness">${val}%</span>
      </div>
      <input type="range" class="theme-brightness-slider pill-range" id="slider-theme-mono-brightness" min="0" max="100" step="1" value="${val}">
      <div class="setting-hints"><span>Muted</span><span>Default</span><span>Pure white</span></div>
    `;
    brItem.parentNode.insertBefore(item, brItem.nextSibling);
    const input = item.querySelector('#slider-theme-mono-brightness');
    const valDisplay = item.querySelector('#val-theme-mono-brightness');
    const onMonoChange = (e) => {
      const v = parseInt(e.target.value, 10);
      state.monoBrightness = v;
      if (valDisplay) valDisplay.textContent = v + '%';
