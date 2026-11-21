import { app } from '../../runtime/app-context.js';


function init10BandEqUI() {
    if (!app.vars.el.eqBands) return;

    app.vars.el.eqBands.innerHTML = '';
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

    const compositePath = document.createElementNS(NS, 'path');
    compositePath.setAttribute('class', 'eq-svg-composite');
    compositePath.setAttribute('fill', 'none');
    compositePath.setAttribute('stroke', 'var(--md-sys-color-tertiary, #ffb74d)');
    compositePath.setAttribute('stroke-width', '1.5');
    compositePath.setAttribute('stroke-dasharray', '4 3');
    compositePath.setAttribute('stroke-opacity', '0.75');
    svg.appendChild(compositePath);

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
    app.vars.EQ_BAND_LABELS.forEach((label) => {
      const sp = document.createElement('span');
      sp.className = 'eq-spotify-label';
      sp.textContent = label;
      labelsRow.appendChild(sp);
      labelSpans.push(sp);
    });
    stage.appendChild(labelsRow);
    app.vars.el.eqBands.appendChild(stage);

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

      const currentBands = app.vars.state.audioSettings.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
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

      const dspMod = window.AiluModules && window.AiluModules.dspPresets;
      if (dspMod && typeof dspMod.computeCompositeEqResponse === 'function') {
        const eq3 = app.vars.state.audioSettings.eq || { low: 0, mid: 0, high: 0 };
        const has3Band = eq3.low !== 0 || eq3.mid !== 0 || eq3.high !== 0;
        const has10Band = currentBands.some(v => v !== 0);
        if (has3Band || has10Band) {
          const sampleCount = 48;
          const minLog = Math.log2(32);
          const maxLog = Math.log2(16000);
          const sampleFreqs = [];
          for (let s = 0; s < sampleCount; s++) {
            const t = s / (sampleCount - 1);
            sampleFreqs.push(Math.pow(2, minLog + t * (maxLog - minLog)));
          }
          const sr = (app.vars.audioEngine && app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.sampleRate) || 48000;
          const responseDb = dspMod.computeCompositeEqResponse(eq3, currentBands, sr, sampleFreqs);
          let compD = '';
          for (let s = 0; s < sampleCount; s++) {
            const t = s / (sampleCount - 1);
            const cx = padLeft + t * span;
            const cy = dbToY(Math.max(-12, Math.min(12, responseDb[s])));
            compD += (s === 0 ? `M ${cx.toFixed(1)} ${cy.toFixed(1)}` : ` L ${cx.toFixed(1)} ${cy.toFixed(1)}`);
          }
          compositePath.setAttribute('d', compD);
          compositePath.style.display = '';
        } else {
          compositePath.setAttribute('d', '');
          compositePath.style.display = 'none';
        }
      }

      const eqPresetHost = document.getElementById('eq-preset-pills');
      if (eqPresetHost && dspMod && typeof dspMod.matchEqPresetId === 'function') {
        const matchedId = dspMod.matchEqPresetId(currentBands);
        eqPresetHost.querySelectorAll('.eq-preset-pill').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.eqPreset === matchedId);
        });
      }
    }

    const eqPresetHost = document.getElementById('eq-preset-pills');
    const dspModInit = window.AiluModules && window.AiluModules.dspPresets;
    if (eqPresetHost && dspModInit && Array.isArray(dspModInit.EQ_PRESETS) && !eqPresetHost.dataset.initialized) {
      eqPresetHost.dataset.initialized = '1';
      eqPresetHost.innerHTML = dspModInit.EQ_PRESETS
        .map(p => `<button type="button" class="dsp-preset-pill eq-preset-pill" data-eq-preset="${p.id}">${app.vars.escapeHtml(p.label)}</button>`)
        .join('');
      eqPresetHost.addEventListener('click', (e) => {
        const btn = e.target.closest('.eq-preset-pill');
        if (!btn || !btn.dataset.eqPreset) return;
        const preset = dspModInit.getEqPreset(btn.dataset.eqPreset);
        if (!preset) return;
        app.fn.initAudioContext();
        app.vars.state.audioSettings.eqBands = preset.bands.slice();
        app.vars.state.activePresetId = null;
        app.fn.applyAudioSettings();
        renderEqCurve();
        app.fn.renderPresets();
      });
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

        if (!Array.isArray(app.vars.state.audioSettings.eqBands)) {
          app.vars.state.audioSettings.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        }
        app.vars.state.audioSettings.eqBands[i] = val;
        app.vars.state.activePresetId = null;

        const W = getWidth();
        const padLeft = 44;
        const padRight = 16;
        const xPos = padLeft + i * ((W - padLeft - padRight) / 9);
        const curY = dbToY(val);

        tooltip.style.display = '';
        tooltip.setAttribute('transform', `translate(${xPos.toFixed(1)}, ${Math.max(12, curY - 16).toFixed(1)})`);
        ttText.textContent = `${val > 0 ? '+' : ''}${val} dB`;

        renderEqCurve();
        app.fn.applyAudioSettings();
        app.fn.renderPresets();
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
        app.fn.initAudioContext();
        isDragging = true;
        handle.classList.add('dragging');
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);

        onPointerMove(e);
      });

      handle.addEventListener('dblclick', () => {
        app.fn.initAudioContext();
        if (!Array.isArray(app.vars.state.audioSettings.eqBands)) {
          app.vars.state.audioSettings.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        }
        app.vars.state.audioSettings.eqBands[i] = 0;
        app.vars.state.activePresetId = null;
        renderEqCurve();
        app.fn.applyAudioSettings();
        app.fn.renderPresets();
      });
    });

    if (app.vars.el.btnResetEqBands) {
      app.vars.el.btnResetEqBands.addEventListener('click', () => {
        app.fn.initAudioContext();
        app.vars.state.audioSettings.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        app.vars.state.activePresetId = null;
        renderEqCurve();
        app.fn.applyAudioSettings();
        app.fn.renderPresets();
      });
    }
  }

export function register() {

}

let _eqUiInitialized = false;
function ensure10BandEqUI() {
  if (_eqUiInitialized) return;
  _eqUiInitialized = true;
  init10BandEqUI();
}

export async function init() {
const eqTrigger = document.getElementById('btn-audio-settings') || document.getElementById('btn-equalizer');
if (eqTrigger) {
  eqTrigger.addEventListener('click', ensure10BandEqUI, { once: true });
}
const scheduleEqIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 250));
scheduleEqIdle(() => ensure10BandEqUI());
app.vars.sleepTimerInterval = null;
if (app.vars.el.sleepTimerStatus) {
    const sleepPanel = app.vars.el.sleepTimerStatus.closest('.audio-panel');
    if (sleepPanel) {
      sleepPanel.querySelectorAll('[data-sleep-minutes]').forEach((btn) => {
        btn.addEventListener('click', () => app.fn.setSleepTimer(btn.dataset.sleepMinutes));
      });
    }
  }
const btnSleepAdd5 = document.getElementById('btn-sleep-add-5');
if (btnSleepAdd5) {
    btnSleepAdd5.addEventListener('click', () => {
      if (app.vars.state.sleepTimer?.mode === 'minutes') {
        app.vars.state.sleepTimer.endsAt += 5 * 60000;
        app.vars.state.sleepTimer.minutes += 5;
      } else {
        app.fn.setSleepTimer(5);
      }
      app.fn.updateSleepTimerUI();
    });
  }
document.addEventListener('click', (e) => {
    const add5 = e.target.closest('#btn-sleep-add-5');
    if (add5) {
      if (app.vars.state.sleepTimer?.mode === 'minutes') {
        app.vars.state.sleepTimer.endsAt += 5 * 60000;
        app.vars.state.sleepTimer.minutes += 5;
      } else {
        app.fn.setSleepTimer(5);
      }
      app.fn.updateSleepTimerUI();
    }
  });
if (app.vars.el.themeModeBtns) {
    app.vars.el.themeModeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        app.vars.state.themeMode = btn.dataset.themeMode;
        localStorage.setItem('ailu_theme_mode', app.vars.state.themeMode);
        app.fn.updateThemeFromState();
      });
    });
  }
if (app.vars.el.themeSwatches) {
    app.vars.el.themeSwatches.forEach(sw => {
      sw.addEventListener('click', () => {
        app.vars.state.themeAccent = sw.dataset.color;
        localStorage.setItem('ailu_theme_accent', app.vars.state.themeAccent);
        if (app.vars.state.themeMode === 'auto') {
          const targetMode = app.vars.currentEffectiveMode || 'dark';
          app.vars.state.themeMode = targetMode;
          localStorage.setItem('ailu_theme_mode', targetMode);
        }
        app.fn.updateThemeFromState();
      });
    });
  }
if (app.vars.el.customColorInput) {
    const applyCustomAccent = (value) => {
      if (!/^#[0-9a-f]{6}$/i.test(value)) return;
      app.vars.state.themeAccent = value.toLowerCase();
      localStorage.setItem('ailu_theme_accent', app.vars.state.themeAccent);
      if (app.vars.state.themeMode === 'auto') {
        const targetMode = app.vars.currentEffectiveMode || 'dark';
        app.vars.state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      app.fn.updateThemeFromState();
      if (app.vars.el.themeSwatches) app.vars.el.themeSwatches.forEach(sw => sw.classList.remove('active'));
    };
    app.vars.el.customColorInput.addEventListener('input', (e) => applyCustomAccent(e.target.value));
    app.vars.el.customColorInput.addEventListener('change', (e) => applyCustomAccent(e.target.value));
  }
if (app.vars.el.sliderHue) {
    app.vars.el.sliderHue.addEventListener('input', (e) => {
      const h = parseInt(e.target.value, 10);
      if (app.vars.el.valHue) app.vars.el.valHue.textContent = h + '°';
    });
    app.vars.el.sliderHue.addEventListener('change', (e) => {
      const h = parseInt(e.target.value, 10);
      if (app.vars.el.valHue) app.vars.el.valHue.textContent = h + '°';
      app.vars.state.themeAccent = hslToHex(h, 65, 55);
      localStorage.setItem('ailu_theme_accent', app.vars.state.themeAccent);
      if (app.vars.state.themeMode === 'auto') {
        const targetMode = app.vars.currentEffectiveMode || 'dark';
        app.vars.state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      app.fn.updateThemeFromState();
      if (app.vars.el.themeSwatches) app.vars.el.themeSwatches.forEach(sw => sw.classList.remove('active'));
    });
  }
if (app.vars.el.sliderIntensity) {
    app.vars.el.sliderIntensity.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (app.vars.el.valIntensity) app.vars.el.valIntensity.textContent = val + '%';
    });
    app.vars.el.sliderIntensity.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      app.vars.state.themeIntensity = val;
      document.body.classList.toggle('intensity-zero', app.vars.state.themeIntensity < 5);
      if (app.vars.el.valIntensity) app.vars.el.valIntensity.textContent = val + '%';
      localStorage.setItem('ailu_theme_intensity', val.toString());
      if (app.vars.state.themeMode === 'auto') {
        const targetMode = app.vars.currentEffectiveMode || 'dark';
        app.vars.state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      app.fn.updateThemeFromState();
    });
  }
if (app.vars.el.sliderBrightness) {
    app.vars.el.sliderBrightness.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (app.vars.el.valBrightness) app.vars.el.valBrightness.textContent = val + '%';
    });
    app.vars.el.sliderBrightness.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      app.vars.state.themeBrightness = val;
      if (app.vars.el.valBrightness) app.vars.el.valBrightness.textContent = val + '%';
      localStorage.setItem('ailu_theme_brightness', val.toString());
      if (app.vars.state.themeMode === 'auto') {
        const targetMode = app.vars.currentEffectiveMode || 'dark';
        app.vars.state.themeMode = targetMode;
        localStorage.setItem('ailu_theme_mode', targetMode);
      }
      app.fn.updateThemeFromState();
    });
  }
app.fn.ensureMonoBrightnessSliderDOM();
if (app.vars.el.sliderScale) {
    app.vars.el.sliderScale.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      app.vars.state.uiScale = val;
      if (app.vars.el.valScale) app.vars.el.valScale.textContent = `${val}%`;
    });
    app.vars.el.sliderScale.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      app.vars.state.uiScale = val;
      if (app.vars.el.valScale) app.vars.el.valScale.textContent = `${val}%`;
      localStorage.setItem('devsize_ui_scale', val.toString());
      requestAnimationFrame(() => {
        app.fn.applyScale(val);
        requestAnimationFrame(app.fn.resizeCanvases);
      });
    });
  }
if (app.vars.el.sliderFontScale) {
    app.vars.el.sliderFontScale.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (app.vars.el.valFontScale) app.vars.el.valFontScale.textContent = `${val}%`;
      document.documentElement.style.setProperty('--font-scale', ((val / 100) * 0.95 * 1.25).toString());
      localStorage.setItem('ailu_font_scale', val.toString());
      requestAnimationFrame(app.fn.updateEngineWidthVar);
    });
  }
const fontOptGoogle = document.getElementById('font-opt-google');
const fontOptSf = document.getElementById('font-opt-sf');
const fontOptSystem = document.getElementById('font-opt-system');
const fontToggleContainer = document.getElementById('font-toggle');
let fontOptInter = document.getElementById('font-opt-inter');
if (fontToggleContainer && !fontOptInter) {
    fontOptInter = document.createElement('button');
    fontOptInter.type = 'button';
    fontOptInter.className = 'theme-mode-btn';
    fontOptInter.id = 'font-opt-inter';
    fontOptInter.dataset.font = 'inter';
    fontOptInter.innerHTML = '<span style="font-weight:700;margin-right:6px;">I</span>Inter';
    fontToggleContainer.appendChild(fontOptInter);
  }
const googleIconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style="margin-right:6px;vertical-align:-2px;"><path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"/></svg>';
const appleIconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style="margin-right:6px;vertical-align:-2px;"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.61-.75 1.04-1.8 0.92-2.85-.9.04-2 .6-2.65 1.35-.58.66-1.09 1.73-.96 2.76 1.01.08 2.08-.51 2.69-1.26z"/></svg>';
const systemIconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style="margin-right:6px;vertical-align:-2px;"><path d="M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z"/></svg>';
if (fontOptGoogle) {
    fontOptGoogle.innerHTML = googleIconSvg + 'Google Sans';
    fontOptGoogle.onclick = () => {
      localStorage.setItem('ailu_font', 'google');
      app.fn.applyFont('google');
      if (typeof app.fn.syncAllThemeToggleIndicators === 'function') requestAnimationFrame(app.fn.syncAllThemeToggleIndicators);
    };
  }
if (fontOptSf) {
    fontOptSf.innerHTML = appleIconSvg + 'SF Pro';
    fontOptSf.onclick = () => {
      localStorage.setItem('ailu_font', 'sf');
      app.fn.applyFont('sf');
      if (typeof app.fn.syncAllThemeToggleIndicators === 'function') requestAnimationFrame(app.fn.syncAllThemeToggleIndicators);
    };
  }
if (fontOptSystem) {
    fontOptSystem.innerHTML = systemIconSvg + 'System';
    fontOptSystem.onclick = () => {
      localStorage.setItem('ailu_font', 'system');
      app.fn.applyFont('system');
      if (typeof app.fn.syncAllThemeToggleIndicators === 'function') requestAnimationFrame(app.fn.syncAllThemeToggleIndicators);
    };
  }
if (fontOptInter) {
    fontOptInter.innerHTML = '<span style="font-weight:700;margin-right:6px;">I</span>Inter';
    fontOptInter.onclick = () => {
      localStorage.setItem('ailu_font', 'inter');
      app.fn.applyFont('inter');
      if (typeof app.fn.syncAllThemeToggleIndicators === 'function') requestAnimationFrame(app.fn.syncAllThemeToggleIndicators);
    };
  }
app.fn.applyFont(localStorage.getItem('ailu_font') || 'sf');
const classicItem = document.getElementById('btn-classic-track-rows')?.closest('.setting-item');
if (classicItem) classicItem.remove();
const artFontDesc = document.querySelector('#setting-art-font-row .setting-item-top div span:nth-child(2)');
if (artFontDesc) artFontDesc.remove();
document.querySelectorAll('#setting-ailu-library .ailu-beta-badge, #setting-ailu-library-streaming .ailu-beta-badge').forEach(b => b.remove());
app.fn.applyTrackRowHeight();
app.fn.ensureTrackRowHeightSliderDOM();
app.fn.ensureTopMomentIconSettingsDOM();
app.vars.AILU_FLAME_SVG = `<svg width="20" height="20" viewBox="0 0 578 555" fill="currentColor"><path d="M332.338 31.9017C334.813 39.2389 337.301 46.5688 339.804 53.8913C346.65 74.7 370.849 90.8234 396.492 87.0252C397.785 86.8495 399.062 86.6326 400.348 86.3669C407.957 85.0247 415.561 83.6672 423.159 82.2944C446.596 79.1556 458.061 105.307 448.77 115.743C445.608 122.77 442.461 129.801 439.329 136.837C425.596 169.679 439.612 213.232 473.471 232.344C479.933 236.517 486.403 240.676 492.88 244.821C493.981 246.285 493.745 247.328 493.407 248.135C493.042 248.937 492.491 249.732 491.79 250.256C491.097 250.786 490.251 250.806 489.832 250.206C489.368 249.625 489.511 248.678 489.049 248.256C481.978 251.246 474.914 254.251 467.857 257.27C427.262 275.506 403.732 326.149 417.443 370.677C419.338 378.109 421.248 385.536 423.174 392.958C418.802 386.635 425.155 374.669 436.447 376.689C429.244 374.079 422.036 371.485 414.823 368.906C368.003 352.219 310.867 374.802 288.051 419.957C284.394 426.685 280.751 433.42 277.123 440.163C282.498 427.757 301.968 426.996 308.336 439.757C308.336 439.757 308.336 439.757 308.336 439.757C304.83 432.951 301.309 426.153 297.775 419.362C275.052 373.492 217.164 349.9 169.104 366.585C161.85 369.032 154.599 371.495 147.354 373.973C160.424 370.504 170.82 384.361 165.902 394.368C167.959 386.988 170 379.603 172.026 372.213C186.877 325.566 162.701 271.68 119.642 251.779C112.648 248.638 105.647 245.511 98.6387 242.398C99.2388 243.192 100.509 244.921 100.85 246.556C101.243 248.208 100.902 249.457 100.357 250.256C99.8042 251.06 99.0443 251.698 98.0336 252.245C97.0607 252.787 95.7172 252.948 95.6208 252.256C102.161 248.234 108.693 244.197 115.219 240.147C152.971 219.557 169.652 171.256 154.784 133.816C151.783 126.738 148.768 119.664 145.737 112.596C139.892 109.4 143.532 93.2263 157.822 93.8212C165.379 95.3252 172.941 96.8139 180.508 98.2873C212.832 106.511 246.635 87.7132 257.002 60.1443C259.628 52.8848 262.239 45.618 264.836 38.3439C265.907 34.755 267.541 31.3478 269.8 28.2566C281.165 10.8288 315.802 7.71853 332.338 31.9017C324.701 4.06166 282.506 -11.8981 253.405 10.8113C248.12 14.7998 243.498 19.8304 239.828 25.4595C235.412 31.7968 231.011 38.1413 226.624 44.4932C218.162 55.1648 203.715 56.3531 195.686 50.8503C188.669 47.6576 181.647 44.4803 174.621 41.3182C123.684 17.2019 54.695 73.6585 73.5607 135.689C75.1959 143.204 76.8463 150.714 78.512 158.219C77.37 161.133 74.0651 161.082 73.5772 159.321C66.491 162.283 59.4122 165.259 52.3408 168.25C-14.0469 195.146 -19.7011 303.849 49.3229 338.12C55.9259 342.02 62.5362 345.905 69.1539 349.776C64.3356 348.704 60.1451 343.068 61.2695 336.775C58.6296 343.969 56.005 351.167 53.3956 358.37C23.7661 433.604 106.793 520.091 185.089 491.911C192.427 489.723 199.761 487.52 207.089 485.301C199.383 488.26 189.745 484.654 185.852 477.024C189.329 483.845 192.821 490.658 196.328 497.463C196.328 497.463 196.328 497.463 196.328 497.463C231.344 573.82 353.53 573.059 387.554 497.057C390.937 490.188 394.307 483.312 397.662 476.429C393.676 483.344 384.79 485.94 378.324 482.979C385.694 485.067 393.069 487.139 400.45 489.195C476.968 515.926 555.951 431.33 526.869 359.78C524.128 352.619 521.372 345.462 518.601 338.311C518.586 342.485 515.041 344.878 512.687 344.286C519.242 340.292 525.789 336.284 532.329 332.262C596.434 299.449 589.257 199.138 528.498 175.685C521.364 172.817 514.222 169.963 507.073 167.124C502.691 167.407 496.722 162.71 496.715 155.198C498.249 147.651 499.769 140.099 501.273 132.542C516.692 77.7514 455.527 31.2727 413.737 52.845C406.753 56.1383 399.773 59.4468 392.798 62.7706C392.128 63.1309 391.451 63.4673 390.753 63.7835C377.264 70.2884 357.02 66.2197 345.909 50.7461C341.4 44.4573 336.876 38.1758 332.338 31.9017ZM332.338 31.9017" fill="currentColor"/></svg>`;
app.vars.DEFAULT_HOME_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M4,19V10Q4,9.52 4.21,9.1Q4.43,8.67 4.8,8.4l6-4.5Q11.33,3.5 12,3.5t1.2,0.4l6,4.5q0.38,0.28 0.59,0.7Q20,9.52 20,10v9q0,0.82-0.59,1.41T18,21H15q-0.42,0-0.71-0.29Q14,20.43 14,20V15q0-0.43-0.29-0.71T13,14H11q-0.42,0-0.71,0.29T10,15v5q0,0.43-0.29,0.71T9,21H6q-0.82,0-1.41-0.59T4,19Z"/></svg>`;
window.applyHomeButtonIcon = app.fn.applyHomeButtonIcon;
window.ensureAiluHomeIconSettingDOM = app.fn.ensureAiluHomeIconSettingDOM;
app.fn.ensureAiluHomeIconSettingDOM();
app.fn.applyHomeButtonIcon();
app.vars.cachedDuckData = null;
app.vars.duckFetchPromise = null;
app.vars.lottieLibPromise = null;
app.vars.aboutSupportLottieAnim = null;
app.vars.aboutSupportObserver = null;
app.vars.aboutSupportPollInterval = null;
try { setTimeout(() => app.fn.getLottieLibrary().catch(() => {}), 100); } catch (_) {}
app.fn.ensureAboutSupportDOM();
document.addEventListener('visibilitychange', () => {
    app.fn.updateAboutSupportLottieState();
  });
if (window.electronAPI && typeof window.electronAPI.onWindowVisibility === 'function') {
    window.electronAPI.onWindowVisibility((visible) => {
      app.fn.updateAboutSupportLottieState(!!visible);
    });
  }
window.syncAllThemeToggleIndicators = app.fn.syncAllThemeToggleIndicators;
document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.theme-mode-btn')) {
      requestAnimationFrame(app.fn.syncAllThemeToggleIndicators);
    }
  });
[
    { btn: fontOptGoogle, key: 'google' },
    { btn: fontOptSf, key: 'sf' },
    { btn: fontOptSystem, key: 'system' },
    { btn: fontOptInter, key: 'inter' }
  ].forEach(({ btn, key }) => {
    if (btn) {
      btn.addEventListener('click', () => {
        localStorage.setItem('ailu_font', key);
        app.fn.applyFont(key);
        requestAnimationFrame(app.fn.syncAllThemeToggleIndicators);
      });
    }
  });
app.fn.applyFont(app.vars.state.ailuFont);
requestAnimationFrame(app.fn.syncAllThemeToggleIndicators);
const isArtFont = localStorage.getItem('ailu_art_font') !== '0';
document.body.classList.toggle('art-font-on', isArtFont);
const btnArtFont = document.getElementById('btn-art-font');
if (btnArtFont) {
    btnArtFont.classList.toggle('active', isArtFont);
    btnArtFont.addEventListener('click', () => {
      const next = !document.body.classList.contains('art-font-on');
      document.body.classList.toggle('art-font-on', next);
      btnArtFont.classList.toggle('active', next);
      localStorage.setItem('ailu_art_font', next ? '1' : '0');
    });
  }
const npAlign = localStorage.getItem('ailu_np_align') || 'left';
const npAlignLeft = document.getElementById('np-align-left');
const npAlignCenter = document.getElementById('np-align-center');
const updateNpAlignUI = (val) => {
    document.body.classList.toggle('np-align-left', val === 'left');
    document.body.classList.toggle('np-align-center', val === 'center');
    if (npAlignLeft) npAlignLeft.classList.toggle('active', val === 'left');
    if (npAlignCenter) npAlignCenter.classList.toggle('active', val === 'center');
    localStorage.setItem('ailu_np_align', val);
  };
if (npAlignLeft) {
    npAlignLeft.addEventListener('click', () => updateNpAlignUI('left'));
  }
if (npAlignCenter) {
    npAlignCenter.addEventListener('click', () => updateNpAlignUI('center'));
  }
updateNpAlignUI(npAlign);
const npToolbarPosSelect = document.getElementById('np-toolbar-pos-select');
const applyNpToolbarPos = (pos) => {
    const valid = ['top-right', 'top-center', 'top-left', 'bottom-center', 'bottom-right', 'bottom-left', 'left-center', 'right-center'];
    const p = valid.includes(pos) ? pos : 'top-center';
    if (app.vars.el.rightPanel) app.vars.el.rightPanel.setAttribute('data-np-toolbar-pos', p);
    if (npToolbarPosSelect) npToolbarPosSelect.value = p;
    localStorage.setItem('ailu_np_toolbar_pos', p);
  };
applyNpToolbarPos(localStorage.getItem('ailu_np_toolbar_pos') || 'top-center');
if (npToolbarPosSelect) {
    npToolbarPosSelect.addEventListener('change', (e) => applyNpToolbarPos(e.target.value));
    app.fn.setupSortDropdown('np-toolbar-pos-dropdown', 'np-toolbar-pos-trigger', 'np-toolbar-pos-menu', 'np-toolbar-pos-label', document.getElementById('np-toolbar-pos-select'));
  }
const trackRowStyle = localStorage.getItem('ailu_track_row_style') || 'default';
const trackStyleDefault = document.getElementById('track-style-default');
const trackStyleCompact = document.getElementById('track-style-compact');
const updateTrackRowStyleUI = (val) => {
    const isCompact = val === 'compact';
    document.body.classList.toggle('track-rows-compact', isCompact);
    if (trackStyleDefault) trackStyleDefault.classList.toggle('active', !isCompact);
    if (trackStyleCompact) trackStyleCompact.classList.toggle('active', isCompact);
    localStorage.setItem('ailu_track_row_style', val);
    if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId) {
      app.fn.openPlaylistDetail(app.vars.state.currentPlaylistId);
    } else if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') {
      app.fn.renderFavoritesView();
    }
  };
if (trackStyleDefault) {
    trackStyleDefault.addEventListener('click', () => updateTrackRowStyleUI('default'));
  }
if (trackStyleCompact) {
    trackStyleCompact.addEventListener('click', () => updateTrackRowStyleUI('compact'));
  }
updateTrackRowStyleUI(trackRowStyle);
app.vars.PLAYBAR_HARDCODED_SVGS = {
    shuffle: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20px" width="20px" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/></svg>',
    repeat: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20px" width="20px" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    skipNext: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="22px" width="22px" fill="currentColor"><path d="M3.2 6.2c0-.85.92-1.39 1.66-.96l7.8 4.5c.74.43.74 1.5 0 1.92l-7.8 4.5c-.74.43-1.66-.11-1.66-.96V6.2zm9.5 0c0-.85.92-1.39 1.66-.96l7.8 4.5c.74.43.74 1.5 0 1.92l-7.8 4.5c-.74.43-1.66-.11-1.66-.96V6.2z"/></svg>',
    skipPrev: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="22px" width="22px" fill="currentColor"><path d="M20.8 6.2c0-.85-.92-1.39-1.66-.96l-7.8 4.5c-.74.43-.74 1.5 0 1.92l7.8 4.5c.74.43 1.66-.11 1.66-.96V6.2zm-9.5 0c0-.85-.92-1.39-1.66-.96l-7.8 4.5c-.74.43-.74 1.5 0 1.92l7.8 4.5c.74.43 1.66-.11 1.66-.96V6.2z"/></svg>'
  };
}
