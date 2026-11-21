import { app } from '../../runtime/app-context.js';


function syncSleepTimerButtons(value) {
    if (!app.vars.el.sleepTimerStatus) return;
    const panel = app.vars.el.sleepTimerStatus.closest('.audio-panel');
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
    if (!app.vars.el.sleepTimerStatus) {
      if (progEl) progEl.style.width = '0%';
      return;
    }
    if (!app.vars.state.sleepTimer) {
      app.vars.el.sleepTimerStatus.textContent = '00:00';
      app.vars.el.sleepTimerStatus.classList.remove('active');
      syncSleepTimerButtons(null);
      if (progEl) progEl.style.width = '0%';
      return;
    }
    app.vars.el.sleepTimerStatus.classList.add('active');
    if (app.vars.state.sleepTimer.mode === 'end') {
      app.vars.el.sleepTimerStatus.textContent = 'End of track';
      syncSleepTimerButtons('end');
      if (progEl) progEl.style.width = '100%';
      return;
    }
    syncSleepTimerButtons(String(app.vars.state.sleepTimer.minutes));
    const left = Math.max(0, app.vars.state.sleepTimer.endsAt - Date.now());
    const totalMs = (app.vars.state.sleepTimer.minutes || 1) * 60000;
    const mins = Math.floor(left / 60000);
    const secs = Math.floor((left % 60000) / 1000);
    app.vars.el.sleepTimerStatus.textContent = `${mins}:${String(secs).padStart(2, '0')}`;
    if (progEl) progEl.style.width = Math.min(100, (left / totalMs) * 100).toFixed(1) + '%';
  }

function fadeOutAndPause() {
    const from = app.vars.state.isMuted ? 0 : app.vars.state.volume;
    if (!from || !app.vars.audioEngine || !app.vars.audioEngine.setVolume) {
      app.fn.pauseSmooth();
      return;
    }
    const started = Date.now();
    const step = () => {
      const p = Math.min(1, (Date.now() - started) / 4000);
      const k = Math.max(0, 1 - p);
      app.vars.audioEngine.setVolume(Math.round(from * k), app.vars.state.isMuted);
      if (k < 1) {
        requestAnimationFrame(step);
        return;
      }
      app.fn.pauseSmooth();
      app.vars.audioEngine.setVolume(app.vars.state.volume, app.vars.state.isMuted);
    };
    step();
  }

function setSleepTimer(value) {
    if (app.vars.sleepTimerInterval) {
      clearInterval(app.vars.sleepTimerInterval);
      app.vars.sleepTimerInterval = null;
    }
    if (value === 'off') {
      app.vars.state.sleepTimer = null;
      updateSleepTimerUI();
      return;
    }
    if (value === 'end') {
      app.vars.state.sleepTimer = { mode: 'end' };
      updateSleepTimerUI();
      return;
    }
    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    app.vars.state.sleepTimer = { mode: 'minutes', minutes, endsAt: Date.now() + minutes * 60000 };
    updateSleepTimerUI();
    app.vars.sleepTimerInterval = setInterval(() => {
      if (!app.vars.state.sleepTimer || app.vars.state.sleepTimer.mode !== 'minutes') return;
      if (app.vars.state.sleepTimer.endsAt > Date.now()) {
        updateSleepTimerUI();
        return;
      }
      clearInterval(app.vars.sleepTimerInterval);
      app.vars.sleepTimerInterval = null;
      app.vars.state.sleepTimer = null;
      updateSleepTimerUI();
      fadeOutAndPause();
    }, 1000);
  }

function ensureUiPackStyles() {}

function ensureMonoBrightnessSliderDOM() {
    ensureUiPackStyles();
    if (document.getElementById('slider-theme-mono-brightness')) return;
    const brItem = app.vars.el.sliderBrightness ? app.vars.el.sliderBrightness.closest('.setting-item') : document.getElementById('slider-theme-brightness')?.closest('.setting-item');
    if (!brItem || !brItem.parentNode) return;
    const item = document.createElement('div');
    item.className = 'setting-item';
    item.id = 'setting-item-mono-brightness';
    const val = typeof app.vars.state.monoBrightness === 'number' ? app.vars.state.monoBrightness : 100;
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
      app.vars.state.monoBrightness = v;
      if (valDisplay) valDisplay.textContent = v + '%';

      localStorage.setItem('ailu_theme_mono_brightness', v.toString());
      app.fn.updateThemeFromState();
    };
    input.addEventListener('input', onMonoChange);
    input.addEventListener('change', onMonoChange);
    if (typeof app.fn.enhanceSliders === 'function') app.fn.enhanceSliders(item);
  }

function applyTrackRowHeight(val) {
    const v = parseInt(val || localStorage.getItem('ailu_track_row_height') || '64', 10);
    const coverSize = Math.max(34, Math.round(v * 0.72));
    document.documentElement.style.setProperty('--ailu-track-row-height', `${v}px`);
    document.documentElement.style.setProperty('--ailu-track-cover-size', `${coverSize}px`);
  }

function ensureTrackRowHeightSliderDOM() {
    if (document.getElementById('slider-track-row-height')) return;
    const fontRow = document.getElementById('setting-interface-font') || document.getElementById('setting-art-font-row');
    const targetParent = fontRow ? fontRow.parentNode : document.querySelector('#view-settings .settings-section[data-cat="general"] .m3-group');
    if (!targetParent) return;

    const curH = parseInt(localStorage.getItem('ailu_track_row_height') || '64', 10);
    const item = document.createElement('div');
    item.className = 'setting-item';
    item.id = 'setting-track-row-height';
    item.innerHTML = `
      <div class="setting-item-top">
        <span class="setting-name" data-i18n>Track card size</span>
        <span class="setting-value" id="val-track-row-height">${curH}px</span>
      </div>
      <input type="range" class="theme-brightness-slider pill-range" id="slider-track-row-height" min="48" max="84" step="2" value="${curH}">
      <div class="setting-hints"><span>Compact (48px)</span><span>Default (64px)</span><span>Spacious (84px)</span></div>
    `;

    if (fontRow && fontRow.nextSibling) {
      targetParent.insertBefore(item, fontRow.nextSibling);
    } else {
      targetParent.appendChild(item);
    }

    const slider = item.querySelector('#slider-track-row-height');
    const valEl = item.querySelector('#val-track-row-height');
    if (slider) {
      if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(slider);
      const onRowHeightInput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valEl) valEl.textContent = `${v}px`;
        if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(e.target);
        localStorage.setItem('ailu_track_row_height', v.toString());
        applyTrackRowHeight(v);
      };
      slider.addEventListener('input', onRowHeightInput);
      slider.addEventListener('change', onRowHeightInput);
    }
    if (typeof app.fn.enhanceSliders === 'function') app.fn.enhanceSliders(item);
  }

function ensureTopMomentIconSettingsDOM() {
    if (document.getElementById('setting-top-moment-icon')) return;
    const refItem = document.getElementById('setting-track-row-height') || document.getElementById('setting-interface-font');
    if (!refItem || !refItem.parentNode) return;

    const curIcon = localStorage.getItem('ailu_top_moment_icon') || 'heart';
    const item = document.createElement('div');
    item.className = 'setting-item';
    item.id = 'setting-top-moment-icon';
    item.innerHTML = `
      <div class="setting-item-top">
        <span class="setting-name" data-i18n>Top moment icon</span>
      </div>
      <div class="theme-mode-selector" id="top-moment-icon-selector" style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">
        <button class="theme-mode-btn ${curIcon === 'heart' ? 'active' : ''}" data-icon="heart" type="button" style="border-radius:20px !important;">Heart</button>
        <button class="theme-mode-btn ${curIcon === 'minecraft' ? 'active' : ''}" data-icon="minecraft" type="button" style="border-radius:20px !important;">Minecraft</button>
        <button class="theme-mode-btn ${curIcon === 'honey' ? 'active' : ''}" data-icon="honey" type="button" style="border-radius:20px !important;">Honey</button>
        <button class="theme-mode-btn ${curIcon === 'star' ? 'active' : ''}" data-icon="star" type="button" style="border-radius:20px !important;">Star</button>
        <button class="theme-mode-btn ${curIcon === 'fire' ? 'active' : ''}" data-icon="fire" type="button" style="border-radius:20px !important;">Fire</button>
      </div>
    `;

    refItem.parentNode.insertBefore(item, refItem.nextSibling);

    const selector = item.querySelector('#top-moment-icon-selector');
    if (selector) {
      selector.querySelectorAll('.theme-mode-btn').forEach(btn => {
        btn.onclick = () => {
          const icon = btn.dataset.icon || 'heart';
          localStorage.setItem('ailu_top_moment_icon', icon);
          selector.querySelectorAll('.theme-mode-btn').forEach(b => b.classList.toggle('active', b === btn));
          app.fn.updateTopMomentPin();
          if (typeof syncAllThemeToggleIndicators === 'function') requestAnimationFrame(syncAllThemeToggleIndicators);
        };
      });
    }
  }

function applyHomeButtonIcon() {
    const btn = document.getElementById('btn-top-search-home');
    if (!btn) return;
    const isAiluIcon = localStorage.getItem('ailu_home_icon_ailu') === 'true';
    btn.innerHTML = isAiluIcon ? app.vars.AILU_FLAME_SVG : app.vars.DEFAULT_HOME_SVG;
  }

function ensureAiluHomeIconSettingDOM() {
    if (document.getElementById('setting-ailu-home-icon')) return;
    const refItem = document.getElementById('setting-top-moment-icon') || document.getElementById('setting-track-row-height') || document.getElementById('setting-interface-font');
    if (!refItem || !refItem.parentNode) return;

    const isAilu = localStorage.getItem('ailu_home_icon_ailu') === 'true';
    const item = document.createElement('div');
    item.className = 'setting-item';
    item.id = 'setting-ailu-home-icon';
    item.innerHTML = `
      <div class="setting-item-top" style="align-items: center;">
        <span class="setting-name" data-i18n>Ailu logo on Home button</span>
        <button type="button" class="effect-switch-btn ${isAilu ? 'active' : ''}" id="btn-setting-ailu-home-icon">
          <span class="thumb"></span>
        </button>
      </div>
    `;

    refItem.parentNode.insertBefore(item, refItem.nextSibling);

    const btnSwitch = item.querySelector('#btn-setting-ailu-home-icon');
    if (btnSwitch) {
      btnSwitch.onclick = () => {
        const next = !btnSwitch.classList.contains('active');
        btnSwitch.classList.toggle('active', next);
        localStorage.setItem('ailu_home_icon_ailu', String(next));
        applyHomeButtonIcon();
      };
    }
  }

function ensureAboutSupportStyles() {
    if (document.getElementById('ailu-support-styles')) return;
    const s = document.createElement('style');
    s.id = 'ailu-support-styles';
    s.textContent = `
      .support-me-group {
        margin-bottom: 14px;
        border: none !important;
        outline: none !important;
      }
      .support-me-card {
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        gap: 22px !important;
        padding: 18px 22px !important;
        min-height: 110px !important;
        border-radius: var(--group-outer, 24px) !important;
        background: color-mix(in srgb, var(--md-sys-color-surface-container-solid, #1E1F22) var(--ui-alpha, 100%), transparent) !important;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        position: relative !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
      }
      .support-me-lottie-wrap {
        width: 96px;
        height: 96px;
        min-width: 96px;
        min-height: 96px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        overflow: hidden;
        contain: strict;
        will-change: transform;
        transform: translateZ(0);
        border-radius: 16px;
      }
      .support-me-lottie-wrap svg {
        width: 100% !important;
        height: 100% !important;
        display: block !important;
        transform: translateZ(0);
        will-change: transform;
        backface-visibility: hidden;
      }
      .support-lottie-placeholder {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--md-sys-color-primary, #b388ff);
      }
      .support-lottie-placeholder svg {
        animation: supportHeartBeat 1.8s ease-in-out infinite;
        filter: drop-shadow(0 2px 8px rgba(179, 136, 255, 0.35));
      }
      @keyframes supportHeartBeat {
        0%, 100% { transform: scale(1); opacity: 0.82; }
        14% { transform: scale(1.16); opacity: 1; }
        28% { transform: scale(1.02); opacity: 0.88; }
        42% { transform: scale(1.22); opacity: 1; }
        70% { transform: scale(1); opacity: 0.82; }
      }
      .support-me-content {
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex: 1;
        min-width: 0;
      }
      .support-me-title {
        font-size: calc(20px * var(--font-scale, 1)) !important;
        font-weight: 700 !important;
        color: var(--md-sys-color-on-surface, #fff) !important;
        line-height: 1.25 !important;
        margin: 0 !important;
        letter-spacing: -0.015em;
      }
      .support-me-desc {
        font-size: calc(13px * var(--font-scale, 1)) !important;
        color: var(--md-sys-color-on-surface-variant, rgba(255, 255, 255, 0.72)) !important;
        line-height: 1.45 !important;
        margin: 0 !important;
      }
      .support-me-actions {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 4px;
      }
      .support-me-btn {
        padding: 8px 20px !important;
        font-size: calc(13px * var(--font-scale, 1)) !important;
        font-weight: 600 !important;
        display: inline-flex !important;
        align-items: center !important;
        gap: 8px !important;
        cursor: pointer !important;
        border-radius: 9999px !important;
        line-height: 1 !important;
        border: none !important;
        outline: none !important;
        text-decoration: none !important;
      }
      @media (max-width: 580px) {
        .support-me-card {
          flex-direction: column !important;
          align-items: flex-start !important;
          gap: 14px !important;
        }
        .support-me-lottie-wrap {
          width: 80px;
          height: 80px;
          min-width: 80px;
          min-height: 80px;
        }
      }
    `;
    document.head.appendChild(s);
  }

function getLottieLibrary() {
    if (window.lottie) return Promise.resolve(window.lottie);
    if (window.bodymovin) return Promise.resolve(window.bodymovin);
    if (app.vars.lottieLibPromise) return app.vars.lottieLibPromise;

    app.vars.lottieLibPromise = new Promise(async (resolve) => {
      const localSources = ['../../assets/lottie.min.js', 'assets/lottie.min.js'];
      for (const src of localSources) {
        try {
          const ok = await new Promise((resOk) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = () => resOk(true);
            s.onerror = () => { s.remove(); resOk(false); };
            document.head.appendChild(s);
          });
          if (ok && (window.lottie || window.bodymovin)) {
            resolve(window.lottie || window.bodymovin);
            return;
          }
        } catch (_) {}
      }

      const cdnSources = [
        'https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie.min.js',
        'https://cdn.jsdelivr.net/npm/lottie-web@5.12.2/build/player/lottie.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie_light.min.js'
      ];
      for (const cdnUrl of cdnSources) {
        try {
          const res = await fetch(cdnUrl, { cache: 'force-cache' });
          if (res.ok) {
            const code = await res.text();
            if (code && code.length > 1000) {
              const s = document.createElement('script');
              s.textContent = code;
              document.head.appendChild(s);
              if (window.lottie || window.bodymovin) {
                resolve(window.lottie || window.bodymovin);
                return;
              }
            }
          }
        } catch (_) {}
      }

      for (const cdnUrl of cdnSources) {
        try {
          const ok = await new Promise((resOk) => {
            const s = document.createElement('script');
            s.src = cdnUrl;
            s.onload = () => resOk(true);
            s.onerror = () => { s.remove(); resOk(false); };
            document.head.appendChild(s);
          });
          if (ok && (window.lottie || window.bodymovin)) {
            resolve(window.lottie || window.bodymovin);
            return;
          }
        } catch (_) {}
      }

      resolve(window.lottie || window.bodymovin || null);
    });

    return app.vars.lottieLibPromise;
  }

async function loadDuckData() {
    if (app.vars.cachedDuckData) return app.vars.cachedDuckData;
    if (app.vars.duckFetchPromise) return app.vars.duckFetchPromise;

    app.vars.duckFetchPromise = (async () => {
      const candidatePaths = [
        new URL('../../assets/duck.json', window.location.href).href,
        '../../assets/duck.json',
        '../assets/duck.json',
        './assets/duck.json',
        'assets/duck.json',
        '/assets/duck.json'
      ];

      for (const p of candidatePaths) {
        try {
          const resp = await fetch(p);
          if (resp.ok || (resp.status === 0 && resp.type !== 'error')) {
            const txt = await resp.text();
            if (txt && txt.trim().startsWith('{')) {
              const parsed = JSON.parse(txt);
              if (parsed && (parsed.v || parsed.layers || parsed.op)) {
                app.vars.cachedDuckData = parsed;
                return app.vars.cachedDuckData;
              }
            }
          }
        } catch (_) {}

        try {
          const xhrResult = await new Promise((resXhr) => {
            const xhr = new XMLHttpRequest();
            xhr.open('GET', p, true);
            xhr.onload = () => {
              if ((xhr.status === 200 || xhr.status === 0) && xhr.responseText && xhr.responseText.trim().startsWith('{')) {
                try {
                  const parsed = JSON.parse(xhr.responseText);
                  if (parsed && (parsed.v || parsed.layers || parsed.op)) {
                    resXhr(parsed);
                    return;
                  }
                } catch (_) {}
              }
              resXhr(null);
            };
            xhr.onerror = () => resXhr(null);
            xhr.send();
          });
          if (xhrResult) {
            app.vars.cachedDuckData = xhrResult;
            return app.vars.cachedDuckData;
          }
        } catch (_) {}
      }
      return null;
    })();

    const res = await app.vars.duckFetchPromise;
    app.vars.duckFetchPromise = null;
    return res;
  }

function isAboutTabActive() {
    const sec = document.getElementById('settings-section-about');
    if (!sec) return false;
    if (sec.classList.contains('cat-hidden') || sec.style.display === 'none') return false;
    const viewSettings = document.getElementById('view-settings');
    if (viewSettings && !viewSettings.classList.contains('active')) return false;
    return true;
  }

function updateAboutSupportLottieState(isAboutActive) {
    if (!app.vars.aboutSupportLottieAnim) return;
    const active = typeof isAboutActive === 'boolean' ? isAboutActive : isAboutTabActive();
    if (active && !document.hidden) {
      app.vars.aboutSupportLottieAnim.play();
    } else {
      app.vars.aboutSupportLottieAnim.pause();
    }
  }

async function initAboutSupportLottie() {
    const wrap = document.getElementById('support-me-lottie-wrap');
    if (!wrap) return;
    if (app.vars.aboutSupportLottieAnim) {
      updateAboutSupportLottieState(isAboutTabActive());
      return;
    }

    const [lottie, duckData] = await Promise.all([
      getLottieLibrary(),
      loadDuckData()
    ]);

    if (!lottie || !duckData) {
      if (!duckData && !app.vars.aboutSupportPollInterval) {
        app.vars.aboutSupportPollInterval = setInterval(async () => {
          if (!isAboutTabActive()) return;
          const data = await loadDuckData();
          if (data) {
            clearInterval(app.vars.aboutSupportPollInterval);
            app.vars.aboutSupportPollInterval = null;
            initAboutSupportLottie();
          }
        }, 2500);
      }
      return;
    }

    if (app.vars.aboutSupportPollInterval) {
      clearInterval(app.vars.aboutSupportPollInterval);
      app.vars.aboutSupportPollInterval = null;
    }

    wrap.innerHTML = '';

    try {
      if (typeof lottie.setSubframe === 'function') {
        lottie.setSubframe(true);
      }
      app.vars.aboutSupportLottieAnim = lottie.loadAnimation({
        container: wrap,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData: duckData,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
          progressiveLoad: false,
          hideOnTransparent: true,
          className: 'support-duck-lottie-svg'
        }
      });

      app.vars.aboutSupportLottieAnim.setSpeed(1.0);

      if (!app.vars.aboutSupportObserver) {
        app.vars.aboutSupportObserver = new IntersectionObserver((entries) => {
          entries.forEach(entry => {
            if (!app.vars.aboutSupportLottieAnim) return;
            if (entry.isIntersecting && !document.hidden && isAboutTabActive()) {
              app.vars.aboutSupportLottieAnim.play();
            } else {
              app.vars.aboutSupportLottieAnim.pause();
            }
          });
        }, { threshold: 0.05 });
        app.vars.aboutSupportObserver.observe(wrap);
      }

      updateAboutSupportLottieState(isAboutTabActive());
    } catch (err) {
      console.warn('[Ailu] Failed to load duck lottie animation:', err);
    }
  }

function ensureAboutSupportDOM() {
    const aboutSec = document.getElementById('settings-section-about');
    if (!aboutSec) return;
    if (document.getElementById('support-me-group')) return;

    ensureAboutSupportStyles();

    const group = document.createElement('div');
    group.className = 'm3-group support-me-group';
    group.id = 'support-me-group';

    group.innerHTML = `
      <div class="setting-item support-me-card" id="support-me-card">
        <div class="support-me-lottie-wrap" id="support-me-lottie-wrap">
          <div class="support-lottie-placeholder" id="support-lottie-placeholder" title="Animated duck loading...">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
            </svg>
          </div>
        </div>
        <div class="support-me-content">
          <span class="support-me-title setting-name">Support me!</span>
          <span class="support-me-desc setting-hint">Ailu is created and maintained by one person. If you enjoy using it, any small tip like $1 helps keep the project going!</span>
          <div class="support-me-actions">
            <a href="https://ko-fi.com/rootlesszen/" target="_blank" rel="noopener noreferrer" class="btn-pill-primary support-me-btn" id="btn-support-buy-coffee" style="text-decoration: none !important; border: none !important; outline: none !important;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="flex-shrink:0;">
                <path d="M20 3H4v10c0 2.21 1.79 4 4 4h6c2.21 0 4-1.79 4-4v-3h2c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 5h-2V5h2v3zM4 19h16v2H4z"/>
              </svg>
              <span>Buy a coffee</span>
            </a>
          </div>
        </div>
      </div>
    `;

    const m3Group = aboutSec.querySelector('.m3-group');
    if (m3Group) {
      aboutSec.insertBefore(group, m3Group);
    } else {
      aboutSec.appendChild(group);
    }

    const btnCoffee = group.querySelector('#btn-support-buy-coffee');
    if (btnCoffee) {
      btnCoffee.addEventListener('click', (e) => {
        const coffeeUrl = 'https://ko-fi.com/rootlesszen/';
        try {
          window.open(coffeeUrl, '_blank');
        } catch (_) {}
      });
    }

    initAboutSupportLottie();
  }

function syncAllThemeToggleIndicators() {
    document.querySelectorAll('.theme-mode-toggle, .theme-mode-selector').forEach(group => {
      let ind = group.querySelector('.theme-toggle-indicator');
      if (!ind) {
        ind = document.createElement('div');
        ind.className = 'theme-toggle-indicator';
        group.prepend(ind);
      }
      const activeBtn = group.querySelector('.theme-mode-btn.active');
      if (!activeBtn) {
        ind.style.opacity = '0';
        return;
      }
      const gRect = group.getBoundingClientRect();
      const bRect = activeBtn.getBoundingClientRect();
      if (bRect.width > 0) {
        ind.style.opacity = '1';
        ind.style.transform = `translateX(${bRect.left - gRect.left}px)`;
        ind.style.width = `${bRect.width}px`;
      }
    });
  }

function applyPlaybarHardcodedIcons() {
    const sBtn = document.getElementById('btn-shuffle');
    if (sBtn) {
      sBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      sBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.shuffle;
    }
    const rBtn = document.getElementById('btn-repeat');

    if (rBtn) {
      rBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      rBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.repeat;
    }
    const nBtn = document.getElementById('btn-next');
    if (nBtn) {
      nBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      nBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.skipNext;
    }
    const pBtn = document.getElementById('btn-prev');
    if (pBtn) {
      pBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      pBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.skipPrev;
    }
    const tsBtn = document.getElementById('btn-tvk-shuffle');
    if (tsBtn) {
      tsBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      tsBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.shuffle;
    }
    const trBtn = document.getElementById('btn-tvk-repeat');
    if (trBtn) {
      trBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      trBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.repeat;
    }
    const tnBtn = document.getElementById('btn-tvk-next');
    if (tnBtn) {
      tnBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      tnBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.skipNext;
    }
    const tpBtn = document.getElementById('btn-tvk-prev');
    if (tpBtn) {
      tpBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      tpBtn.innerHTML = app.vars.PLAYBAR_HARDCODED_SVGS.skipPrev;
    }

    const volIcon = document.getElementById('volume-icon');
    if (volIcon) {
      volIcon.setAttribute('viewBox', '0 0 24 24');
      volIcon.setAttribute('width', '20');
      volIcon.setAttribute('height', '20');
      volIcon.innerHTML = '<path fill="currentColor" d="M11 3.6a1.2 1.2 0 0 0-1.25.15L5.7 7.5H3a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h2.7l4.05 3.75a1.2 1.2 0 0 0 1.95-.9V4.5a1.2 1.2 0 0 0-.7-.9z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18.8 5.8a9.5 9.5 0 0 1 0 12.4"/>';
    }
    const volMutedIcon = document.getElementById('volume-muted-icon');
    if (volMutedIcon) {
      volMutedIcon.setAttribute('viewBox', '0 0 24 24');
      volMutedIcon.setAttribute('width', '20');
      volMutedIcon.setAttribute('height', '20');
      volMutedIcon.innerHTML = '<path fill="currentColor" d="M11 3.6a1.2 1.2 0 0 0-1.25.15L5.7 7.5H3a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h2.7l4.05 3.75a1.2 1.2 0 0 0 1.95-.9V4.5a1.2 1.2 0 0 0-.7-.9z"/><line x1="22" y1="2" x2="2" y2="22" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
    }
  }

export function register() {
  app.fn.updateSleepTimerUI = updateSleepTimerUI;
  app.fn.setSleepTimer = setSleepTimer;
  app.fn.ensureMonoBrightnessSliderDOM = ensureMonoBrightnessSliderDOM;
  app.fn.applyTrackRowHeight = applyTrackRowHeight;
  app.fn.ensureTrackRowHeightSliderDOM = ensureTrackRowHeightSliderDOM;
  app.fn.ensureTopMomentIconSettingsDOM = ensureTopMomentIconSettingsDOM;
  app.fn.applyHomeButtonIcon = applyHomeButtonIcon;
  app.fn.ensureAiluHomeIconSettingDOM = ensureAiluHomeIconSettingDOM;
  app.fn.getLottieLibrary = getLottieLibrary;
  app.fn.updateAboutSupportLottieState = updateAboutSupportLottieState;
  app.fn.initAboutSupportLottie = initAboutSupportLottie;
  app.fn.ensureAboutSupportDOM = ensureAboutSupportDOM;
  app.fn.syncAllThemeToggleIndicators = syncAllThemeToggleIndicators;
  app.fn.applyPlaybarHardcodedIcons = applyPlaybarHardcodedIcons;
}

export async function init() {

}
