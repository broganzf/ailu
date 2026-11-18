// app-part-28.js - Ailu renderer application
      localStorage.setItem('ailu_theme_mono_brightness', v.toString());
      updateThemeFromState();
    };
    input.addEventListener('input', onMonoChange);
    input.addEventListener('change', onMonoChange);
    if (typeof enhanceSliders === 'function') enhanceSliders(item);
  }
  ensureMonoBrightnessSliderDOM();

  if (el.sliderScale) {
    el.sliderScale.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      state.uiScale = val;
      if (el.valScale) el.valScale.textContent = `${val}%`;
    });
    el.sliderScale.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      state.uiScale = val;
      if (el.valScale) el.valScale.textContent = `${val}%`;
      localStorage.setItem('devsize_ui_scale', val.toString());
      requestAnimationFrame(() => {
        applyScale(val);
        requestAnimationFrame(resizeCanvases);
      });
    });
  }

  if (el.sliderFontScale) {
    el.sliderFontScale.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (el.valFontScale) el.valFontScale.textContent = `${val}%`;
      document.documentElement.style.setProperty('--font-scale', ((val / 100) * 0.95 * 1.25).toString());
      localStorage.setItem('ailu_font_scale', val.toString());
      requestAnimationFrame(updateEngineWidthVar);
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
      applyFont('google');
      if (typeof syncAllThemeToggleIndicators === 'function') requestAnimationFrame(syncAllThemeToggleIndicators);
    };
  }
  if (fontOptSf) {
    fontOptSf.innerHTML = appleIconSvg + 'SF Pro';
    fontOptSf.onclick = () => {
      localStorage.setItem('ailu_font', 'sf');
      applyFont('sf');
      if (typeof syncAllThemeToggleIndicators === 'function') requestAnimationFrame(syncAllThemeToggleIndicators);
    };
  }
  if (fontOptSystem) {
    fontOptSystem.innerHTML = systemIconSvg + 'System';
    fontOptSystem.onclick = () => {
      localStorage.setItem('ailu_font', 'system');
      applyFont('system');
      if (typeof syncAllThemeToggleIndicators === 'function') requestAnimationFrame(syncAllThemeToggleIndicators);
    };
  }
  if (fontOptInter) {
    fontOptInter.innerHTML = '<span style="font-weight:700;margin-right:6px;">I</span>Inter';
    fontOptInter.onclick = () => {
      localStorage.setItem('ailu_font', 'inter');
      applyFont('inter');
      if (typeof syncAllThemeToggleIndicators === 'function') requestAnimationFrame(syncAllThemeToggleIndicators);
    };
  }
  applyFont(localStorage.getItem('ailu_font') || 'sf');

  const classicItem = document.getElementById('btn-classic-track-rows')?.closest('.setting-item');
  if (classicItem) classicItem.remove();

  const artFontDesc = document.querySelector('#setting-art-font-row .setting-item-top div span:nth-child(2)');
  if (artFontDesc) artFontDesc.remove();

  document.querySelectorAll('#setting-ailu-library .ailu-beta-badge, #setting-ailu-library-streaming .ailu-beta-badge').forEach(b => b.remove());

  function applyTrackRowHeight(val) {
    const v = parseInt(val || localStorage.getItem('ailu_track_row_height') || '64', 10);
    const coverSize = Math.max(34, Math.round(v * 0.72));
    document.documentElement.style.setProperty('--ailu-track-row-height', `${v}px`);
    document.documentElement.style.setProperty('--ailu-track-cover-size', `${coverSize}px`);
  }
  applyTrackRowHeight();

  function ensureTrackRowHeightSliderDOM() {
    if (document.getElementById('slider-track-row-height')) return;
    const fontRow = document.getElementById('setting-interface-font') || document.getElementById('setting-art-font-row');
    const targetParent = fontRow ? fontRow.parentNode : document.querySelector('#view-settings .settings-section[data-cat="interface"] .m3-group');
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
      if (typeof updateRangeProg === 'function') updateRangeProg(slider);
      const onRowHeightInput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valEl) valEl.textContent = `${v}px`;
        if (typeof updateRangeProg === 'function') updateRangeProg(e.target);
        localStorage.setItem('ailu_track_row_height', v.toString());
        applyTrackRowHeight(v);
      };
      slider.addEventListener('input', onRowHeightInput);
      slider.addEventListener('change', onRowHeightInput);
    }
    if (typeof enhanceSliders === 'function') enhanceSliders(item);
  }
  ensureTrackRowHeightSliderDOM();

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
          updateTopMomentPin();
          if (typeof syncAllThemeToggleIndicators === 'function') requestAnimationFrame(syncAllThemeToggleIndicators);
        };
      });
    }
  }
  ensureTopMomentIconSettingsDOM();

  const AILU_FLAME_SVG = `<svg width="20" height="20" viewBox="0 0 578 555" fill="currentColor"><path d="M332.338 31.9017C334.813 39.2389 337.301 46.5688 339.804 53.8913C346.65 74.7 370.849 90.8234 396.492 87.0252C397.785 86.8495 399.062 86.6326 400.348 86.3669C407.957 85.0247 415.561 83.6672 423.159 82.2944C446.596 79.1556 458.061 105.307 448.77 115.743C445.608 122.77 442.461 129.801 439.329 136.837C425.596 169.679 439.612 213.232 473.471 232.344C479.933 236.517 486.403 240.676 492.88 244.821C493.981 246.285 493.745 247.328 493.407 248.135C493.042 248.937 492.491 249.732 491.79 250.256C491.097 250.786 490.251 250.806 489.832 250.206C489.368 249.625 489.511 248.678 489.049 248.256C481.978 251.246 474.914 254.251 467.857 257.27C427.262 275.506 403.732 326.149 417.443 370.677C419.338 378.109 421.248 385.536 423.174 392.958C418.802 386.635 425.155 374.669 436.447 376.689C429.244 374.079 422.036 371.485 414.823 368.906C368.003 352.219 310.867 374.802 288.051 419.957C284.394 426.685 280.751 433.42 277.123 440.163C282.498 427.757 301.968 426.996 308.336 439.757C308.336 439.757 308.336 439.757 308.336 439.757C304.83 432.951 301.309 426.153 297.775 419.362C275.052 373.492 217.164 349.9 169.104 366.585C161.85 369.032 154.599 371.495 147.354 373.973C160.424 370.504 170.82 384.361 165.902 394.368C167.959 386.988 170 379.603 172.026 372.213C186.877 325.566 162.701 271.68 119.642 251.779C112.648 248.638 105.647 245.511 98.6387 242.398C99.2388 243.192 100.509 244.921 100.85 246.556C101.243 248.208 100.902 249.457 100.357 250.256C99.8042 251.06 99.0443 251.698 98.0336 252.245C97.0607 252.787 95.7172 252.948 95.6208 252.256C102.161 248.234 108.693 244.197 115.219 240.147C152.971 219.557 169.652 171.256 154.784 133.816C151.783 126.738 148.768 119.664 145.737 112.596C139.892 109.4 143.532 93.2263 157.822 93.8212C165.379 95.3252 172.941 96.8139 180.508 98.2873C212.832 106.511 246.635 87.7132 257.002 60.1443C259.628 52.8848 262.239 45.618 264.836 38.3439C265.907 34.755 267.541 31.3478 269.8 28.2566C281.165 10.8288 315.802 7.71853 332.338 31.9017C324.701 4.06166 282.506 -11.8981 253.405 10.8113C248.12 14.7998 243.498 19.8304 239.828 25.4595C235.412 31.7968 231.011 38.1413 226.624 44.4932C218.162 55.1648 203.715 56.3531 195.686 50.8503C188.669 47.6576 181.647 44.4803 174.621 41.3182C123.684 17.2019 54.695 73.6585 73.5607 135.689C75.1959 143.204 76.8463 150.714 78.512 158.219C77.37 161.133 74.0651 161.082 73.5772 159.321C66.491 162.283 59.4122 165.259 52.3408 168.25C-14.0469 195.146 -19.7011 303.849 49.3229 338.12C55.9259 342.02 62.5362 345.905 69.1539 349.776C64.3356 348.704 60.1451 343.068 61.2695 336.775C58.6296 343.969 56.005 351.167 53.3956 358.37C23.7661 433.604 106.793 520.091 185.089 491.911C192.427 489.723 199.761 487.52 207.089 485.301C199.383 488.26 189.745 484.654 185.852 477.024C189.329 483.845 192.821 490.658 196.328 497.463C196.328 497.463 196.328 497.463 196.328 497.463C231.344 573.82 353.53 573.059 387.554 497.057C390.937 490.188 394.307 483.312 397.662 476.429C393.676 483.344 384.79 485.94 378.324 482.979C385.694 485.067 393.069 487.139 400.45 489.195C476.968 515.926 555.951 431.33 526.869 359.78C524.128 352.619 521.372 345.462 518.601 338.311C518.586 342.485 515.041 344.878 512.687 344.286C519.242 340.292 525.789 336.284 532.329 332.262C596.434 299.449 589.257 199.138 528.498 175.685C521.364 172.817 514.222 169.963 507.073 167.124C502.691 167.407 496.722 162.71 496.715 155.198C498.249 147.651 499.769 140.099 501.273 132.542C516.692 77.7514 455.527 31.2727 413.737 52.845C406.753 56.1383 399.773 59.4468 392.798 62.7706C392.128 63.1309 391.451 63.4673 390.753 63.7835C377.264 70.2884 357.02 66.2197 345.909 50.7461C341.4 44.4573 336.876 38.1758 332.338 31.9017ZM332.338 31.9017" fill="currentColor"/></svg>`;
  const DEFAULT_HOME_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M4,19V10Q4,9.52 4.21,9.1Q4.43,8.67 4.8,8.4l6-4.5Q11.33,3.5 12,3.5t1.2,0.4l6,4.5q0.38,0.28 0.59,0.7Q20,9.52 20,10v9q0,0.82-0.59,1.41T18,21H15q-0.42,0-0.71-0.29Q14,20.43 14,20V15q0-0.43-0.29-0.71T13,14H11q-0.42,0-0.71,0.29T10,15v5q0,0.43-0.29,0.71T9,21H6q-0.82,0-1.41-0.59T4,19Z"/></svg>`;

  function applyHomeButtonIcon() {
    const btn = document.getElementById('btn-top-search-home');
    if (!btn) return;
    const isAiluIcon = localStorage.getItem('ailu_home_icon_ailu') === 'true';
    btn.innerHTML = isAiluIcon ? AILU_FLAME_SVG : DEFAULT_HOME_SVG;
  }
  window.applyHomeButtonIcon = applyHomeButtonIcon;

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
  window.ensureAiluHomeIconSettingDOM = ensureAiluHomeIconSettingDOM;
  ensureAiluHomeIconSettingDOM();
  applyHomeButtonIcon();

  let cachedDuckData = null;
  let duckFetchPromise = null;
  let lottieLibPromise = null;
  let aboutSupportLottieAnim = null;
  let aboutSupportObserver = null;
  let aboutSupportPollInterval = null;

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
    if (lottieLibPromise) return lottieLibPromise;

    lottieLibPromise = new Promise(async (resolve) => {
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

    return lottieLibPromise;
  }

  try { setTimeout(() => getLottieLibrary().catch(() => {}), 100); } catch (_) {}

  async function loadDuckData() {
    if (cachedDuckData) return cachedDuckData;
    if (duckFetchPromise) return duckFetchPromise;

    duckFetchPromise = (async () => {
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
                cachedDuckData = parsed;
                return cachedDuckData;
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
            cachedDuckData = xhrResult;
            return cachedDuckData;
          }
        } catch (_) {}
      }
      return null;
    })();

    const res = await duckFetchPromise;
    duckFetchPromise = null;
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
    if (!aboutSupportLottieAnim) return;
    const active = typeof isAboutActive === 'boolean' ? isAboutActive : isAboutTabActive();
    if (active && !document.hidden) {
      aboutSupportLottieAnim.play();
    } else {
      aboutSupportLottieAnim.pause();
    }
  }

  async function initAboutSupportLottie() {
    const wrap = document.getElementById('support-me-lottie-wrap');
    if (!wrap) return;
    if (aboutSupportLottieAnim) {
      updateAboutSupportLottieState(isAboutTabActive());
      return;
    }

    const [lottie, duckData] = await Promise.all([
      getLottieLibrary(),
      loadDuckData()
    ]);

    if (!lottie || !duckData) {
      if (!duckData && !aboutSupportPollInterval) {
        aboutSupportPollInterval = setInterval(async () => {
          if (!isAboutTabActive()) return;
          const data = await loadDuckData();
          if (data) {
            clearInterval(aboutSupportPollInterval);
            aboutSupportPollInterval = null;
            initAboutSupportLottie();
          }
        }, 2500);
      }
      return;
    }

    if (aboutSupportPollInterval) {
      clearInterval(aboutSupportPollInterval);
      aboutSupportPollInterval = null;
    }

    wrap.innerHTML = '';

    try {
      if (typeof lottie.setSubframe === 'function') {
        lottie.setSubframe(true);
      }
      aboutSupportLottieAnim = lottie.loadAnimation({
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

      aboutSupportLottieAnim.setSpeed(1.0);

      if (!aboutSupportObserver) {
        aboutSupportObserver = new IntersectionObserver((entries) => {
          entries.forEach(entry => {
            if (!aboutSupportLottieAnim) return;
            if (entry.isIntersecting && !document.hidden && isAboutTabActive()) {
              aboutSupportLottieAnim.play();
            } else {
              aboutSupportLottieAnim.pause();
            }
          });
        }, { threshold: 0.05 });
        aboutSupportObserver.observe(wrap);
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
  ensureAboutSupportDOM();

  document.addEventListener('visibilitychange', () => {
    updateAboutSupportLottieState();
  });

  if (window.electronAPI && typeof window.electronAPI.onWindowVisibility === 'function') {
    window.electronAPI.onWindowVisibility((visible) => {
      updateAboutSupportLottieState(!!visible);
    });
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
  window.syncAllThemeToggleIndicators = syncAllThemeToggleIndicators;
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.theme-mode-btn')) {
      requestAnimationFrame(syncAllThemeToggleIndicators);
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
        applyFont(key);
        requestAnimationFrame(syncAllThemeToggleIndicators);
      });
    }
  });
  applyFont(state.ailuFont);
  requestAnimationFrame(syncAllThemeToggleIndicators);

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
    if (el.rightPanel) el.rightPanel.setAttribute('data-np-toolbar-pos', p);
    if (npToolbarPosSelect) npToolbarPosSelect.value = p;
    localStorage.setItem('ailu_np_toolbar_pos', p);
  };
  applyNpToolbarPos(localStorage.getItem('ailu_np_toolbar_pos') || 'top-center');
  if (npToolbarPosSelect) {
    npToolbarPosSelect.addEventListener('change', (e) => applyNpToolbarPos(e.target.value));
    setupSortDropdown('np-toolbar-pos-dropdown', 'np-toolbar-pos-trigger', 'np-toolbar-pos-menu', 'np-toolbar-pos-label', document.getElementById('np-toolbar-pos-select'));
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
    if (state.currentView === 'playlist-detail' && state.currentPlaylistId) {
      openPlaylistDetail(state.currentPlaylistId);
    } else if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') {
      renderFavoritesView();
    }
  };
  if (trackStyleDefault) {
    trackStyleDefault.addEventListener('click', () => updateTrackRowStyleUI('default'));
  }
  if (trackStyleCompact) {
    trackStyleCompact.addEventListener('click', () => updateTrackRowStyleUI('compact'));
  }
  updateTrackRowStyleUI(trackRowStyle);

  const PLAYBAR_HARDCODED_SVGS = {
    shuffle: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20px" width="20px" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/></svg>',
    repeat: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20px" width="20px" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    skipNext: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="22px" width="22px" fill="currentColor"><path d="M3.2 6.2c0-.85.92-1.39 1.66-.96l7.8 4.5c.74.43.74 1.5 0 1.92l-7.8 4.5c-.74.43-1.66-.11-1.66-.96V6.2zm9.5 0c0-.85.92-1.39 1.66-.96l7.8 4.5c.74.43.74 1.5 0 1.92l-7.8 4.5c-.74.43-1.66-.11-1.66-.96V6.2z"/></svg>',
    skipPrev: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="22px" width="22px" fill="currentColor"><path d="M20.8 6.2c0-.85-.92-1.39-1.66-.96l-7.8 4.5c-.74.43-.74 1.5 0 1.92l7.8 4.5c.74.43 1.66-.11 1.66-.96V6.2zm-9.5 0c0-.85-.92-1.39-1.66-.96l-7.8 4.5c-.74.43-.74 1.5 0 1.92l7.8 4.5c.74.43 1.66-.11 1.66-.96V6.2z"/></svg>'
  };

  function applyPlaybarHardcodedIcons() {
    const sBtn = document.getElementById('btn-shuffle');
    if (sBtn) {
      sBtn.querySelectorAll('.ms-injected-icon').forEach(n => n.remove());
      sBtn.innerHTML = PLAYBAR_HARDCODED_SVGS.shuffle;
    }
    const rBtn = document.getElementById('btn-repeat');
