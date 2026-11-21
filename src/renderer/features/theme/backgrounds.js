import { app } from '../../runtime/app-context.js';


function ensureCoverBgSettingsDOM() {
    if (document.getElementById('setting-cover-bg-drift')) return;
    const refInput = document.getElementById('slider-cover-bg-brightness');
    const refItem = refInput ? refInput.closest('.setting-item') : null;
    if (!refItem || !refItem.parentNode) return;

    const isDrift = localStorage.getItem('ailu_cover_bg_drift') !== 'false';
    const speed = parseInt(localStorage.getItem('ailu_cover_bg_speed') || '24', 10);

    const driftItem = document.createElement('div');
    driftItem.className = 'setting-item';
    driftItem.id = 'setting-cover-bg-drift';
    driftItem.innerHTML = `
      <div class="setting-item-top" style="align-items: center;">
        <span class="setting-name" data-i18n>Animate blurred background</span>
        <button type="button" class="effect-switch-btn ${isDrift ? 'active' : ''}" id="btn-cover-bg-drift">
          <span class="thumb"></span>
        </button>
      </div>
      <div class="setting-hint" data-i18n>Subtle floating drift motion for blurred cover art</div>
    `;

    const speedItem = document.createElement('div');
    speedItem.className = 'setting-item';
    speedItem.id = 'setting-cover-bg-speed';
    speedItem.innerHTML = `
      <div class="setting-item-top">
        <span class="setting-name" data-i18n>Animation speed</span>
        <span class="setting-value" id="val-cover-bg-speed">${speed}s</span>
      </div>
      <input type="range" class="pill-range" id="slider-cover-bg-speed" min="12" max="48" step="2" value="${speed}">
      <div class="setting-hints"><span>12s (fast)</span><span>24s</span><span>48s (slow)</span></div>
    `;

    refItem.parentNode.insertBefore(driftItem, refItem.nextSibling);
    refItem.parentNode.insertBefore(speedItem, driftItem.nextSibling);

    const btnDrift = driftItem.querySelector('#btn-cover-bg-drift');
    if (btnDrift) {
      btnDrift.onclick = () => {
        const next = !btnDrift.classList.contains('active');
        btnDrift.classList.toggle('active', next);
        localStorage.setItem('ailu_cover_bg_drift', String(next));
        document.body.classList.toggle('cover-bg-drift', next);
      };
    }

    const slSpeed = speedItem.querySelector('#slider-cover-bg-speed');
    const vlSpeed = speedItem.querySelector('#val-cover-bg-speed');
    if (slSpeed) {
      slSpeed.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (vlSpeed) vlSpeed.textContent = `${v}s`;
        document.documentElement.style.setProperty('--cover-bg-speed', `${v}s`);
      };
      slSpeed.onchange = (e) => {
        const v = parseInt(e.target.value, 10);
        localStorage.setItem('ailu_cover_bg_speed', String(v));
        document.documentElement.style.setProperty('--cover-bg-speed', `${v}s`);
      };
    }
  }

function applyMeshCfg(cfg, save = true) {
    app.vars.meshCfg = cfg;
    const root = document.documentElement;
    root.style.setProperty('--mesh-p1x', `${cfg.p1.x}%`);
    root.style.setProperty('--mesh-p1y', `${cfg.p1.y}%`);
    root.style.setProperty('--mesh-p2x', `${cfg.p2.x}%`);
    root.style.setProperty('--mesh-p2y', `${cfg.p2.y}%`);
    const speedDur = cfg.speed > 0 ? `${(120 / (cfg.speed * 0.2 + 1)).toFixed(1)}s` : '0s';
    root.style.setProperty('--mesh-speed', speedDur);
    root.style.setProperty('--mesh-blur', `${cfg.blur}px`);

    const d1 = document.getElementById('mesh-dot-1');
    const d2 = document.getElementById('mesh-dot-2');
    if (d1) {
      d1.style.left = `${cfg.p1.x}%`;
      d1.style.top = `${cfg.p1.y}%`;
    }
    if (d2) {
      d2.style.left = `${cfg.p2.x}%`;
      d2.style.top = `${cfg.p2.y}%`;
    }

    const slSpeed = document.getElementById('slider-mesh-speed');
    const vlSpeed = document.getElementById('val-mesh-speed');
    if (slSpeed) slSpeed.value = cfg.speed;
    if (vlSpeed) vlSpeed.textContent = cfg.speed === 0 ? '0 (static)' : `${cfg.speed}`;

    const slBlur = document.getElementById('slider-mesh-blur');
    const vlBlur = document.getElementById('val-mesh-blur');
    if (slBlur) slBlur.value = cfg.blur;
    if (vlBlur) vlBlur.textContent = `${cfg.blur}px`;

    if (save) {
      localStorage.setItem('ailu_mesh_cfg', JSON.stringify(cfg));
    }
  }

function openMeshModal() {
    if (!app.vars.meshModal) return;
    const card = app.vars.meshModal.querySelector('.settings-card') || app.vars.meshModal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    const previewBg = document.getElementById('mesh-preview-bg');
    const meshA = document.getElementById('bg-mesh-a');
    const meshB = document.getElementById('bg-mesh-b');
    const curBg = (app.vars.activeMeshLayer === 'a' ? meshB : meshA)?.style.background || meshA?.style.background;
    if (previewBg && curBg) previewBg.style.background = curBg;

    applyMeshCfg(app.vars.meshCfg, false);
    app.fn.openModal(app.vars.meshModal);
  }

function closeMeshModal() {
    if (!app.vars.meshModal) return;
    const card = app.vars.meshModal.querySelector('.settings-card') || app.vars.meshModal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    app.fn.closeModal(app.vars.meshModal);
  }

function attachDotDrag(dotEl, key) {
    if (!dotEl || !app.vars.previewBox) return;
    let isDragging = false;

    dotEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isDragging = true;
      dotEl.setPointerCapture(e.pointerId);
      dotEl.style.cursor = 'grabbing';
      dotEl.focus();
    });

    dotEl.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const rect = app.vars.previewBox.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
      const y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
      app.vars.meshCfg[key] = { x, y };
      applyMeshCfg(app.vars.meshCfg, true);
    });

    const endDrag = (e) => {
      if (isDragging) {
        isDragging = false;
        try { dotEl.releasePointerCapture(e.pointerId); } catch (_) {}
        dotEl.style.cursor = 'grab';
      }
    };
    dotEl.addEventListener('pointerup', endDrag);
    dotEl.addEventListener('pointercancel', endDrag);

    dotEl.addEventListener('keydown', (e) => {
      let dx = 0, dy = 0;
      if (e.key === 'ArrowLeft') dx = -1;
      else if (e.key === 'ArrowRight') dx = 1;
      else if (e.key === 'ArrowUp') dy = -1;
      else if (e.key === 'ArrowDown') dy = 1;
      else return;
      e.preventDefault();
      const cur = app.vars.meshCfg[key];
      const x = Math.max(0, Math.min(100, cur.x + dx));
      const y = Math.max(0, Math.min(100, cur.y + dy));
      app.vars.meshCfg[key] = { x, y };
      applyMeshCfg(app.vars.meshCfg, true);
    });
  }

function updateShowLocalUI(animate = false) {
    const show = localStorage.getItem('ailu_show_local') !== 'false';
    if (app.vars.el.navLocal) app.vars.el.navLocal.classList.toggle('nav-collapsed', !show);
    if (app.vars.btnShowLocal) app.vars.btnShowLocal.classList.toggle('active', show);
    if (!show && app.vars.state.currentView === 'local') {
      app.fn.switchView('discover');
    }
    if (animate) {
      const t0 = performance.now();
      (function f() {
        app.fn.refreshStacks();
        app.fn.updateNavIndicator(false);
        if (performance.now() - t0 < 350) requestAnimationFrame(f);
      })();
    } else {
      app.fn.refreshStacks();
      app.fn.updateNavIndicator(false);
    }
  }

function applyFavHeader(show) {
    document.body.classList.toggle('hide-favorites-header', !show);
  }

function applyHideTrackNumbers(hide) {
    document.body.classList.toggle('hide-track-numbers', !!hide);
  }

function applyNoHandCursor(on) {
    document.body.classList.toggle('no-hand-cursor', !!on);
  }

function applyHighlightButtons(on) {
    document.body.classList.toggle('highlight-buttons', !!on);
  }

function resolveAppIconSrc(val) {
    if (!val) return '../../assets/02-editor.svg';
    if (val.startsWith('file:') || val.startsWith('http') || val.startsWith('data:')) return val;
    return '../../assets/' + val.replace(/^.*assets\//, '');
  }

function updateHomeBannerColorsFromIcon(imgSrc) {
    const navBtn = document.getElementById('nav-discover');
    if (!navBtn || !imgSrc) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        const picked = [];
        const quads = [[0, 0, 12, 12], [12, 0, 24, 12], [0, 12, 12, 24], [12, 12, 24, 24]];
        for (const [x0, y0, x1, y1] of quads) {
          let rS = 0, gS = 0, bS = 0, cnt = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = (y * 24 + x) * 4;
              const a = data[idx + 3];
              const r = data[idx], g = data[idx + 1], b = data[idx + 2];
              if (a > 60 && (r + g + b) > 30) {
                rS += r; gS += g; bS += b; cnt++;
              }
            }
          }
          if (cnt > 0) {
            let avgR = Math.round(rS / cnt);
            let avgG = Math.round(gS / cnt);
            let avgB = Math.round(bS / cnt);
            const lum = (avgR * 299 + avgG * 587 + avgB * 114) / 1000;
            if (lum > 140) {
              const dim = Math.max(0.35, 140 / lum);
              avgR = Math.round(avgR * dim);
              avgG = Math.round(avgG * dim);
              avgB = Math.round(avgB * dim);
            }
            picked.push(`rgb(${avgR}, ${avgG}, ${avgB})`);
          }
        }
        while (picked.length < 4) picked.push(picked[0] || 'var(--md-sys-color-primary)');
        navBtn.style.setProperty('--sb-ban-c1', picked[0]);
        navBtn.style.setProperty('--sb-ban-c2', picked[1]);
        navBtn.style.setProperty('--sb-ban-c3', picked[2]);
        navBtn.style.setProperty('--sb-ban-c4', picked[3]);
      } catch (_) {}
    };
    img.src = imgSrc;
  }

function applyHomeAppIcon(val) {
    const chosen = val || localStorage.getItem('ailu_app_icon') || '02-editor.svg';
    localStorage.setItem('ailu_app_icon', chosen);
    const resolved = resolveAppIconSrc(chosen);
    const homeImg = document.getElementById('nav-home-app-icon');
    if (homeImg) homeImg.src = resolved;
    const settingHomeImg = document.getElementById('setting-home-app-icon');
    if (settingHomeImg) settingHomeImg.src = resolved;
    let linkIcon = document.querySelector('link[rel="icon"]');
    if (!linkIcon) {
      linkIcon = document.createElement('link');
      linkIcon.rel = 'icon';
      document.head.appendChild(linkIcon);
    }
    linkIcon.href = resolved;
    let linkShortcut = document.querySelector('link[rel="shortcut icon"]');
    if (!linkShortcut) {
      linkShortcut = document.createElement('link');
      linkShortcut.rel = 'shortcut icon';
      document.head.appendChild(linkShortcut);
    }
    linkShortcut.href = resolved;
    if (window.electronAPI && typeof window.electronAPI.installLauncher === 'function') {
      try { window.electronAPI.installLauncher(); } catch (_) {}
    }
    const grid = document.getElementById('app-icon-picker-grid');
    if (grid) {
      grid.querySelectorAll('.app-icon-option').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.icon === chosen);
      });
    }
    updateHomeBannerColorsFromIcon(resolved);
  }

function initAppIconPicker() {
    const grid = document.getElementById('app-icon-picker-grid');
    const saved = localStorage.getItem('ailu_app_icon') || '02-editor.svg';
    if (grid) {
      grid.innerHTML = '';
      app.vars.AILU_APP_ICONS.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'app-icon-option' + (saved === item.id ? ' active' : '');
        btn.dataset.icon = item.id;
        btn.innerHTML = '<div class="app-icon-option-box"><img src="' + app.vars.escapeHtml(resolveAppIconSrc(item.id)) + '" alt="' + app.vars.escapeHtml(item.label) + '" draggable="false" /></div><span class="app-icon-option-label">' + app.vars.escapeHtml(item.label) + '</span>';
        btn.addEventListener('click', () => applyHomeAppIcon(item.id));
        grid.appendChild(btn);
      });
    }

    const btnCustom = document.getElementById('btn-pick-custom-home-icon');
    if (btnCustom && window.electronAPI && window.electronAPI.pickMedia) {
      btnCustom.addEventListener('click', async () => {
        const url = await window.electronAPI.pickMedia();
        if (url) applyHomeAppIcon(url);
      });
    }
    applyHomeAppIcon(saved);
  }

function watchSliderValue(input, onChange) {
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(input, 'value', { configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); onChange(); } });
    input.addEventListener('input', onChange);
  }

function upgradeAudioEditorDOM() {
    const editorHost = document.getElementById('audio-editor') || document.getElementById('audio-settings-modal') || document.querySelector('.audio-menu-card');
    if (editorHost && editorHost.dataset.enhanced === 'true') {
      return;
    }

    app.vars.el.sliderSpeed = document.getElementById('slider-speed');
    app.vars.el.valSpeed = document.getElementById('val-speed');
    if (app.vars.el.sliderSpeed) {
      app.vars.el.sliderSpeed.style.display = '';
      app.vars.el.sliderSpeed.min = '0.5';
      app.vars.el.sliderSpeed.max = '1.5';
      const speedItem = app.vars.el.sliderSpeed.closest('.setting-item');
      if (speedItem) speedItem.style.display = '';
    }
    if (app.vars.el.sliderSpeedPitch) {
      app.vars.el.sliderSpeedPitch.min = '0.5';
      app.vars.el.sliderSpeedPitch.max = '1.5';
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
      if (app.vars.el.sliderSpeedPitch) {
        const spItem = app.vars.el.sliderSpeedPitch.closest('.setting-item');
        if (spItem) spItem.style.display = 'none';
      }
      const speedItem = app.vars.el.sliderSpeed ? app.vars.el.sliderSpeed.closest('.setting-item') : null;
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
            <button type="button" class="effect-switch-btn ${app.fn.isSpeedLinkedToPitch() ? 'active' : ''}" id="btn-link-speed-pitch" title="Link speed to pitch"><span class="thumb"></span></button>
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
      const pitchItem = app.vars.el.sliderPitch ? app.vars.el.sliderPitch.closest('.setting-item') : null;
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
    app.vars.el.sliderSpeed = document.getElementById('slider-speed');
    app.vars.el.valSpeed = document.getElementById('val-speed');

    const wasObserving = !!app.vars.audioEditorObserver;
    if (wasObserving) {
      app.vars.audioEditorObserver.disconnect();
    }

    try {
      if (!root) upgradeAudioEditorDOM();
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
            const v = (!app.vars.state.isMuted && rawRatio > 0) ? (0.06 + rawRatio * 0.94) : 0;
            wrap.style.setProperty('--v', v);
          } else {
            wrap.style.setProperty('--v', rawRatio);
          }
          if (typeof app.fn.updateRulerTicks === 'function') app.fn.updateRulerTicks(wrap, rawRatio);
        };
        if (!input._sliderSyncBound) {
          input._sliderSyncBound = true;
          watchSliderValue(input, sync);
        }
        sync();
      });
    } finally {
      if (wasObserving && typeof app.fn.isAudioEditorOpen === 'function' && app.fn.isAudioEditorOpen() && typeof app.fn.getAudioEditorContainer === 'function') {
        const c = app.fn.getAudioEditorContainer();
        if (c && app.vars.audioEditorObserver) {
          try {
            app.vars.audioEditorObserver.observe(c, { childList: true, subtree: true });
          } catch (_) {}
        }
      }
    }
  }

function updateWavyProgressUI() {
    const isWavy = localStorage.getItem('ailu_wavy_progress') !== 'false';
    const isPerf = localStorage.getItem('ailu_perf_mode') === '1' || localStorage.getItem('ailu_perf_mode') === 'true';
    document.body.classList.toggle('no-wavy', isPerf ? true : !isWavy);
    if (app.vars.btnWavyProgress) {
      app.vars.btnWavyProgress.classList.toggle('active', isWavy);
    }
  }

function updateProgressKnobUI() {
    const isEnabled = localStorage.getItem('ailu_progress_knob') === 'true';
    document.body.classList.toggle('no-knob', !isEnabled);
    if (app.vars.btnProgressKnob) {
      app.vars.btnProgressKnob.classList.toggle('active', isEnabled);
    }
  }

function updateProgressBgUI() {
    const isEnabled = localStorage.getItem('ailu_progress_bg') !== 'false';
    document.body.classList.toggle('no-progress-bg', !isEnabled);
    if (app.vars.btnProgressBg) {
      app.vars.btnProgressBg.classList.toggle('active', isEnabled);
    }
  }

function ensureM3cCoverAnimation() {
    const wrap = document.getElementById('m3c-wrap');
    if (wrap) wrap.style.transform = 'none';
    if (app.vars.m3cCoverAnim) {
      if (app.vars.m3cRateTweenRaf) {
        cancelAnimationFrame(app.vars.m3cRateTweenRaf);
        app.vars.m3cRateTweenRaf = 0;
      }
      try { app.vars.m3cCoverAnim.cancel(); } catch (e) {}
      app.vars.m3cCoverAnim = null;
    }
    return null;
  }

function setCoverRotationRate(isPlaying) {
    if (app.vars.m3c) app.vars.m3c.targetRate = isPlaying ? 1 : 0.25;
    if (typeof m3cEnabled === 'function' && m3cEnabled()) m3cStart();
  }

function updateCoverAnimVisibility() {
    const isHidden = document.hidden || document.body.classList.contains('hidden-window');
    const playbar = app.vars.el.playbar || document.getElementById('playbar');
    const isBarHidden = playbar && playbar.offsetParent === null;
    if (isHidden || isBarHidden) {
      if (app.vars.m3c && app.vars.m3c.raf) {
        cancelAnimationFrame(app.vars.m3c.raf);
        app.vars.m3c.raf = 0;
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
    app.vars.m3c.canvas = document.getElementById('m3c-canvas');
    if (!app.vars.m3c.canvas) return;
    const dpr = window.devicePixelRatio || 1;
    app.vars.m3c.canvas.width = app.vars.CANVAS_PX * dpr;
    app.vars.m3c.canvas.height = app.vars.CANVAS_PX * dpr;
    app.vars.m3c.ctx = app.vars.m3c.canvas.getContext('2d');
    app.vars.m3c.ctx.scale(dpr, dpr);
    app.vars.m3c.ctx.imageSmoothingEnabled = true;
    app.vars.m3c.ctx.imageSmoothingQuality = 'high';
    app.vars.m3c.img.onload = () => { app.vars.m3c.imgReady = true; m3cDraw(performance.now()); };
    if (app.vars.el.playbarArtwork && app.vars.el.playbarArtwork.src) {
      m3cSetImage(app.vars.el.playbarArtwork.src);
    } else if (app.vars.state.currentTrack) {
      m3cSetImage(app.fn.getTrackThumbUrl(app.vars.state.currentTrack));
    }
    const wrap = document.getElementById('playbar-artwork-wrapper');
    if (wrap && !wrap._m3cHoverBound) {
      wrap._m3cHoverBound = true;
      wrap.addEventListener('mouseenter', () => {
        app.vars.m3c.isHovered = true;
        m3cStart();
      });
      wrap.addEventListener('mouseleave', () => {
        app.vars.m3c.isHovered = false;
        m3cStart();
      });
    }
    applyM3Cover();
  }

function m3cSetImage(url) {
    app.vars.m3c.imgReady = false;
    if (url) app.vars.m3c.img.src = url;
  }

function m3cShapeRadii(now) {
    const S = window.AiluShapes;
    if (!S || !S.ready()) return null;
    if (!app.vars.m3c.start) { app.vars.m3c.start = now; app.vars.m3c.from = 0; app.vars.m3c.to = 0; }
    if (now - app.vars.m3c.start >= S.HOLD_MS) { app.vars.m3c.from = app.vars.m3c.to; app.vars.m3c.to = S.next(app.vars.m3c.from); app.vars.m3c.start = now; }
    const t = Math.min(1, (now - app.vars.m3c.start) / S.MORPH_MS);
    return { a: S.profile(app.vars.m3c.from), b: S.profile(app.vars.m3c.to), e: S.ease(t) };
  }

function m3cDraw(now) {
    const ctx = app.vars.m3c.ctx;
    const S = window.AiluShapes;
    if (!ctx || !S) return;
    const sh = m3cShapeRadii(now);
    if (!sh) return;
    const K = S.K;
    const hoverScale = 1 + app.vars.m3c.hoverProgress * 0.16;
    const hoverLift = app.vars.m3c.hoverProgress * 4;
    const cx = app.vars.CANVAS_PX / 2;
    const cy = app.vars.CANVAS_PX / 2 - hoverLift;
    const currentCover = app.vars.COVER_PX * hoverScale;
    const scale = (currentCover / 2) / 160 * 1.02;
    const rot = app.vars.m3c.rotation || 0;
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
    ctx.clearRect(0, 0, app.vars.CANVAS_PX, app.vars.CANVAS_PX);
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
      const baseScale = (app.vars.COVER_PX / 2) / 160 * 1.02;
      let heroD = '';
      for (let k = 0; k <= K; k += 4) {
        const th = -Math.PI + (Math.PI * 2 * (k % K)) / K;
        const r = rawRadiusAt(th) * baseScale;
        const nx = Math.max(0, Math.min(1, 0.5 + (Math.cos(th + rot) * r) / (app.vars.COVER_PX * 1.05)));
        const ny = Math.max(0, Math.min(1, 0.5 + (Math.sin(th + rot) * r) / (app.vars.COVER_PX * 1.05)));
        if (k === 0) heroD += `M ${nx.toFixed(4)} ${ny.toFixed(4)}`;
        else heroD += ` L ${nx.toFixed(4)} ${ny.toFixed(4)}`;
      }
      heroPath.setAttribute('d', heroD + ' Z');
    }
    if (app.vars.m3c.imgReady) {
      const iw = app.vars.m3c.img.naturalWidth;
      const ih = app.vars.m3c.img.naturalHeight;
      const side = Math.min(iw, ih);
      const imgSize = Math.ceil(currentCover * 1.06);
      ctx.drawImage(app.vars.m3c.img, (iw - side) / 2, (ih - side) / 2, side, side, cx - imgSize / 2, cy - imgSize / 2, imgSize, imgSize);
    } else {
      ctx.fillStyle = app.vars.cachedSurfaceColor || '#444';
      ctx.fillRect(0, 0, app.vars.CANVAS_PX, app.vars.CANVAS_PX);
    }
    ctx.restore();
    const audio = app.vars.el.nativeAudio;
    const dur = audio && isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const p = dur ? Math.min(1, Math.max(0, audio.currentTime / dur)) : 0;
    const primary = app.vars.cachedPrimaryColor || '#d0bcff';
    const STEPS = 240;
    const ringPoint = (phi, wave) => {
      const r = radiusAt(phi - rot) + app.vars.RING_GAP + app.vars.RING_W / 2 + wave;
      return [cx + Math.cos(phi) * r, cy + Math.sin(phi) * r];
    };
    const startPhi = -Math.PI / 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = app.vars.RING_W;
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
        const [x, y] = ringPoint(phi, Math.sin(phi * 26 + app.vars.m3c.phase) * 1.5);
        if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

function m3cLoop(now) {
    app.vars.m3c.raf = 0;
    if (!m3cEnabled() || document.hidden) return;

    const isPerf = document.body.classList.contains('perf') || !document.hasFocus();
    const minM3cInterval = isPerf ? 50 : 32;
    if (app.vars.m3c.lastFrameTime && now - app.vars.m3c.lastFrameTime < minM3cInterval) {
      app.vars.m3c.raf = requestAnimationFrame(m3cLoop);
      return;
    }
    app.vars.m3c.lastFrameTime = now;

    const targetHover = app.vars.m3c.isHovered ? 1 : 0;
    const diff = targetHover - app.vars.m3c.hoverProgress;
    const isHoverAnimating = Math.abs(diff) > 0.002;
    if (isHoverAnimating) {
      app.vars.m3c.hoverProgress += diff * 0.2;
    } else {
      app.vars.m3c.hoverProgress = targetHover;
    }

    const rateDiff = app.vars.m3c.targetRate - app.vars.m3c.rotRate;
    if (Math.abs(rateDiff) > 0.01) {
      app.vars.m3c.rotRate += rateDiff * 0.1;
    } else {
      app.vars.m3c.rotRate = app.vars.m3c.targetRate;
    }

    if (!app.vars.m3c.last) app.vars.m3c.last = now;
    const delta = Math.min(64, Math.max(0, now - app.vars.m3c.last));
    app.vars.m3c.last = now;

    const baseSpeed = (2 * Math.PI) / 14000;
    app.vars.m3c.rotation = (app.vars.m3c.rotation + baseSpeed * app.vars.m3c.rotRate * delta) % (Math.PI * 2);

    if (app.vars.state.isPlaying) app.vars.m3c.phase += 0.0075 * delta;

    m3cDraw(now);
    if (app.vars.state.isPlaying || app.vars.m3c.isHovered || isHoverAnimating || Math.abs(rateDiff) > 0.01) {
      app.vars.m3c.raf = requestAnimationFrame(m3cLoop);
    } else {
      app.vars.m3c.raf = 0;
    }
  }

function m3cStart() { if (app.vars.m3c && !app.vars.m3c.raf) app.vars.m3c.raf = requestAnimationFrame(m3cLoop); }

function applyM3Cover() {
    const on = m3cEnabled();
    document.body.classList.toggle('m3-cover-on', on);
    ensureM3cCoverAnimation();
    if (on) {
      app.vars.m3c.targetRate = app.vars.state.isPlaying ? 1 : 0.25;
      m3cDraw(performance.now());
      m3cStart();
    } else {
      if (app.vars.m3c.raf) {
        cancelAnimationFrame(app.vars.m3c.raf);
        app.vars.m3c.raf = 0;
      }
    }
  }

function applyPerfMode(on) {
    document.body.classList.toggle('perf', !!on);
    const isWavy = localStorage.getItem('ailu_wavy_progress') !== 'false';
    document.body.classList.toggle('no-wavy', on ? true : !isWavy);
    app.fn.syncBgVideoPlayback();
    applyM3Cover();
    const btnEcoMode = document.getElementById('btn-eco-mode');
    if (btnEcoMode) btnEcoMode.classList.toggle('active', !!on);
  }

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
    const needBassPulse = !!(app.vars.state.vfx && app.vars.state.vfx.bassPulse);
    if (!on) {
      if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled && !app.fn.isAnyVisualizerNeeded(false)) {
        app.vars.audioEngine.setAnalyserEnabled(false);
      }
    } else {
      if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled && app.vars.state.isPlaying) {
        app.vars.audioEngine.setAnalyserEnabled(true);
      }
      if (app.vars.state.isPlaying) {
        app.fn.startVisualizers();
      }
    }
  }

function applyBarVizPos(pos) {
    document.body.classList.toggle('bar-viz-behind', pos === 'behind');
    if (app.vars.barVizPosGroup) {
      app.vars.barVizPosGroup.querySelectorAll('.theme-mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-bar-viz-pos') === pos);
      });
    }
    app.fn.syncVizSettingsCache();
    if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
    if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) {
      app.vars.audioEngine.setAnalyserEnabled(app.fn.isAnyVisualizerNeeded());
    }
    if (app.vars.state.isPlaying) {
      app.fn.startVisualizers();
    }
  }

function applyBarVizOpacity(v) {
    const num = parseInt(v, 10);
    document.documentElement.style.setProperty('--bar-viz-opacity', (num / 100).toString());
    if (app.vars.valBarVizOpacity) app.vars.valBarVizOpacity.textContent = `${num}%`;
    if (app.vars.sliderBarVizOpacity) app.vars.sliderBarVizOpacity.value = num;
  }

function syncVizStyleUI() {
    const curStyle = app.fn.getVizStyle();
    if (app.vars.vizStyleDrop) app.vars.vizStyleDrop.value = curStyle;
    if (app.vars.tvkVizStyleDrop) app.vars.tvkVizStyleDrop.value = curStyle;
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

    if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
  }

function onVizStyleChange(e) {
    const nextStyle = e.target.value;
    localStorage.setItem('ailu_viz_style', nextStyle);
    localStorage.setItem('ailu_viz_connected', nextStyle === 'wave' ? '1' : '0');
    app.fn.syncVizSettingsCache();
    syncVizStyleUI();
    if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) {
      app.vars.audioEngine.setAnalyserEnabled(app.fn.isAnyVisualizerNeeded());
    }
    if (app.vars.state.isPlaying) {
      app.fn.startVisualizers();
    }
  }

function setDisableAnimations(on, showFeedback = false) {
    app.vars.isDisableAnimations = !!on;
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

    if (showFeedback && typeof app.vars.showToast === 'function') {
      app.vars.showToast(on ? 'Animations disabled' : 'Animations restored', 'info');
    }
  }

function ensureDisableAnimationsDOM() {
    const pane = document.querySelector('#view-settings .settings-section[data-cat="general"] .m3-group')
      || document.querySelector('#view-settings .settings-section[data-cat="general"]');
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

      }
    }

    const btnDisable = document.getElementById('btn-disable-animations');
    if (btnDisable) btnDisable.classList.toggle('active', app.vars.isDisableAnimations);

    let smoothWheelItem = document.getElementById('setting-smooth-wheel-scrolling');
    if (!smoothWheelItem) {
      smoothWheelItem = document.createElement('div');
      smoothWheelItem.className = 'setting-item';
      smoothWheelItem.id = 'setting-smooth-wheel-scrolling';
      smoothWheelItem.style.cssText = 'flex-direction: column; align-items: stretch;';
      smoothWheelItem.innerHTML = '<div class="setting-item-top" style="align-items: center; justify-content: space-between;"><div style="display: flex; flex-direction: column; gap: 2px;"><span class="setting-name" data-i18n>Smooth wheel scrolling</span><span style="font-size: calc(12px * var(--font-scale, 1)); color: var(--md-sys-color-outline);" data-i18n>Animates discrete mouse-wheel notches instead of instant 1:1 scrolling (requires restart).</span></div><button class="effect-switch-btn" id="btn-smooth-wheel-scrolling" type="button"><span class="thumb"></span></button></div>';
      if (item.nextSibling) pane.insertBefore(smoothWheelItem, item.nextSibling);
      else pane.appendChild(smoothWheelItem);

      const btnSmoothWheel = document.getElementById('btn-smooth-wheel-scrolling');
      if (btnSmoothWheel) {
        const initSmooth = localStorage.getItem('ailu_smooth_wheel_scrolling') === '1';
        btnSmoothWheel.classList.toggle('active', initSmooth);
        if (window.electronAPI && typeof window.electronAPI.getSmoothWheelScrolling === 'function') {
          window.electronAPI.getSmoothWheelScrolling().then((enabled) => {
            btnSmoothWheel.classList.toggle('active', !!enabled);
            localStorage.setItem('ailu_smooth_wheel_scrolling', enabled ? '1' : '0');
          }).catch(() => {});
        }
        btnSmoothWheel.addEventListener('click', () => {
          const next = !btnSmoothWheel.classList.contains('active');
          btnSmoothWheel.classList.toggle('active', next);
          localStorage.setItem('ailu_smooth_wheel_scrolling', next ? '1' : '0');
          if (window.electronAPI && typeof window.electronAPI.setSmoothWheelScrolling === 'function') {
            window.electronAPI.setSmoothWheelScrolling(next);
          }
          if (typeof app.vars.showToast === 'function') {
            app.vars.showToast(next ? 'Smooth wheel scrolling enabled (restart Ailu to apply fully)' : 'Instant wheel scrolling enabled (restart Ailu to apply fully)', 'info', 2600);
          }
        });
      }
    }

    const oldPerf = document.getElementById('btn-perf-mode');
    if (oldPerf) {
      const oldItem = oldPerf.closest('.setting-item');
      if (oldItem && oldItem !== item) oldItem.style.display = 'none';
    }
  }

export function register() {
  app.fn.ensureCoverBgSettingsDOM = ensureCoverBgSettingsDOM;
  app.fn.applyMeshCfg = applyMeshCfg;
  app.fn.openMeshModal = openMeshModal;
  app.fn.closeMeshModal = closeMeshModal;
  app.fn.attachDotDrag = attachDotDrag;
  app.fn.updateShowLocalUI = updateShowLocalUI;
  app.fn.applyFavHeader = applyFavHeader;
  app.fn.applyHideTrackNumbers = applyHideTrackNumbers;
  app.fn.applyNoHandCursor = applyNoHandCursor;
  app.fn.applyHighlightButtons = applyHighlightButtons;
  app.fn.resolveAppIconSrc = resolveAppIconSrc;
  app.fn.initAppIconPicker = initAppIconPicker;
  app.fn.watchSliderValue = watchSliderValue;
  app.fn.upgradeAudioEditorDOM = upgradeAudioEditorDOM;
  app.fn.enhanceSliders = enhanceSliders;
  app.fn.updateWavyProgressUI = updateWavyProgressUI;
  app.fn.updateProgressKnobUI = updateProgressKnobUI;
  app.fn.updateProgressBgUI = updateProgressBgUI;
  app.fn.setCoverRotationRate = setCoverRotationRate;
  app.fn.updateCoverAnimVisibility = updateCoverAnimVisibility;
  app.fn.m3cEnabled = m3cEnabled;
  app.fn.m3cInit = m3cInit;
  app.fn.m3cSetImage = m3cSetImage;
  app.fn.m3cDraw = m3cDraw;
  app.fn.m3cStart = m3cStart;
  app.fn.applyM3Cover = applyM3Cover;
  app.fn.applyPerfMode = applyPerfMode;
  app.fn.applyBarWave = applyBarWave;
  app.fn.applyBarVizPos = applyBarVizPos;
  app.fn.applyBarVizOpacity = applyBarVizOpacity;
  app.fn.syncVizStyleUI = syncVizStyleUI;
  app.fn.onVizStyleChange = onVizStyleChange;
  app.fn.setDisableAnimations = setDisableAnimations;
  app.fn.ensureDisableAnimationsDOM = ensureDisableAnimationsDOM;
}

export async function init() {

}
