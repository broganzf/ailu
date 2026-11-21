import { app } from '../../runtime/app-context.js';

// Module-private state
let btnRemoveCustomBg;
let sliderBgBlur;
let sliderBgOpacity;
let valBgBlur;
let valBgOpacity;
let _appliedIconPackState = null;

function applyIconPack(pack) {
    const validPacks = ['material', 'material-rounded', 'material-filled', 'material-sharp', 'sf', 'lucide', 'solar'];
    if (!validPacks.includes(pack)) pack = 'material';

    const msFont = pack === 'material-sharp' ? "'Material Symbols Sharp'" : (pack === 'material' ? "'Material Symbols Outlined'" : "'Material Symbols Rounded'");
    const msFill = (pack === 'material-filled' || localStorage.getItem('ailu_icon_fill') === '1') ? '1' : '0';
    const msWght = localStorage.getItem('ailu_icon_wght') || '400';

    const isInitialBoot = !_appliedIconPackState;
    if (
      !isInitialBoot &&
      _appliedIconPackState.pack === pack &&
      _appliedIconPackState.msFill === msFill &&
      _appliedIconPackState.msWght === msWght
    ) {
      return;
    }
    _appliedIconPackState = { pack, msFill, msWght };

    document.body.setAttribute('data-icon-pack', pack);
    document.body.setAttribute('data-icon-fill', msFill);
    const svgStrokeW = ((parseInt(msWght, 10) / 400) * 2).toFixed(2) + 'px';
    const svgLinejoin = pack === 'material-sharp' ? 'miter' : 'round';
    const svgLinecap = pack === 'material-sharp' ? 'butt' : 'round';

    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--ms-icon-font', msFont);
    rootStyle.setProperty('--ms-icon-fill', msFill);
    rootStyle.setProperty('--ms-icon-wght', msWght);
    rootStyle.setProperty('--svg-stroke-w', svgStrokeW);
    rootStyle.setProperty('--svg-linejoin', svgLinejoin);
    rootStyle.setProperty('--svg-linecap', svgLinecap);

    const isMaterialSymbol = pack.startsWith('material');
    const isDefaultMaterialBoot = isInitialBoot && pack === 'material' && msFill === '0' && msWght === '400';

    if (!isMaterialSymbol || app.vars._svgIconPackApplied) {
      const allSelectors = new Set([
        ...Object.keys(app.vars.ICON_PACKS.sf),
        ...Object.keys(app.vars.ICON_PACKS.lucide),
        ...Object.keys(app.vars.ICON_PACKS.solar)
      ]);
      const packDef = isMaterialSymbol ? null : app.vars.ICON_PACKS[pack];
      allSelectors.forEach(sel => {
        const elSvg = document.querySelector(sel);
        if (!elSvg) return;
        if (!elSvg.dataset.origSvg) {
          elSvg.dataset.origSvg = elSvg.innerHTML;
        }
        if (isMaterialSymbol) {
          if (elSvg.dataset.origSvg) elSvg.innerHTML = elSvg.dataset.origSvg;
        } else if (packDef && packDef[sel]) {
          elSvg.innerHTML = packDef[sel];
        }
      });
      app.vars._svgIconPackApplied = !isMaterialSymbol;
    }

    if (!isDefaultMaterialBoot) {
      document.querySelectorAll('#sidebar .nav-indicator').forEach(ind => {
        Array.from(ind.children).forEach(child => {
          if (!child.matches('svg, .nav-badge, img, .ms-injected-icon, [class*="material-symbols-"]')) {
            child.remove();
          }
        });
        const svgs = ind.querySelectorAll('svg');
        for (let i = 1; i < svgs.length; i++) {
          svgs[i].remove();
        }
      });
      document.querySelectorAll('#sidebar .nav-item').forEach(item => {
        Array.from(item.children).forEach(child => {
          if (!child.matches('.nav-indicator, .nav-item-label, .sb-home-banner-content, .sb-home-banner-fx, .ripple-host')) {
            child.remove();
          }
        });
      });
    }

    const msClass = pack === 'material-sharp' ? 'material-symbols-sharp' : (pack === 'material' ? 'material-symbols-outlined' : 'material-symbols-rounded');
    const msVarSettings = `'FILL' ${msFill}, 'wght' ${msWght}, 'GRAD' 0, 'opsz' 24`;

    if (isMaterialSymbol) {
      const spanCssText = `font-family: var(--ms-icon-font) !important; font-variation-settings: ${msVarSettings} !important; font-size: 22px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; user-select: none;`;
      const spanClassName = `ms-injected-icon ${msClass}${msFill === '1' ? ' filled' : ''}`;
      Object.entries(app.vars.MATERIAL_SYMBOL_NAMES).forEach(([sel, ligature]) => {
        const svg = document.querySelector(sel);
        if (!svg) return;
        svg.style.setProperty('display', 'none', 'important');
        let msSpan = svg.parentElement ? svg.parentElement.querySelector(':scope > .ms-injected-icon') : null;
        if (!msSpan) {
          msSpan = document.createElement('span');
          svg.insertAdjacentElement('afterend', msSpan);
        }
        msSpan.className = spanClassName;
        msSpan.textContent = ligature;
        msSpan.style.cssText = spanCssText;
      });

      // On initial boot with default 'material' (outlined, fill=0, wght=400),
      // static HTML icons already carry .material-symbols-outlined and inherit CSS vars.
      if (!isDefaultMaterialBoot) {
        const isFilled = msFill === '1';
        document.querySelectorAll('.material-symbols-outlined:not(.ms-injected-icon), .material-symbols-rounded:not(.ms-injected-icon), .material-symbols-sharp:not(.ms-injected-icon)').forEach(el => {
          if (!el.classList.contains(msClass)) {
            el.classList.remove('material-symbols-outlined', 'material-symbols-rounded', 'material-symbols-sharp');
            el.classList.add(msClass);
          }
          el.classList.toggle('filled', isFilled);
          el.style.setProperty('font-variation-settings', msVarSettings, 'important');
        });
      }
    } else {
      document.querySelectorAll('.ms-injected-icon').forEach(span => span.remove());
      Object.keys(app.vars.MATERIAL_SYMBOL_NAMES).forEach(sel => {
        const svg = document.querySelector(sel);
        if (svg) {
          svg.style.removeProperty('display');
        }
      });
    }

    const packLabels = {
      material: 'Material Outlined (Default)',
      'material-rounded': 'Material Symbols Rounded',
      'material-filled': 'Material Symbols Filled',
      'material-sharp': 'Material Symbols Sharp',
      sf: 'iOS / SF Symbols',
      lucide: 'Lucide Crisp',
      solar: 'Solar Duotone'
    };
    const labelEl = document.getElementById('icon-pack-label');
    if (labelEl) labelEl.textContent = packLabels[pack] || packLabels.material;

    const menu = document.getElementById('icon-pack-menu');
    if (menu) {
      menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.classList.toggle('selected', opt.dataset.value === pack);
      });
    }

    const sliderRoundness = document.getElementById('slider-icon-roundness');
    const valRoundness = document.getElementById('val-icon-roundness');
    if (sliderRoundness) {
      const roundVal = pack === 'material-sharp' ? 0 : (pack === 'material' ? 1 : 2);
      sliderRoundness.value = roundVal;
      if (valRoundness) {
        valRoundness.textContent = roundVal === 0 ? 'Sharp' : (roundVal === 1 ? 'Outlined' : 'Rounded');
      }
    }

    const sliderWeight = document.getElementById('slider-icon-weight');
    const valWeight = document.getElementById('val-icon-weight');
    if (sliderWeight) {
      sliderWeight.value = msWght;
      if (valWeight) {
        valWeight.textContent = msWght;
      }
    }

    const btnFilled = document.getElementById('btn-icon-filled');
    if (btnFilled) {
      btnFilled.classList.toggle('active', msFill === '1');
    }

    if (!isDefaultMaterialBoot && typeof app.fn.deduplicateSidebarNavIcons === 'function') {
      app.fn.deduplicateSidebarNavIcons();
    }
    app.fn.applyPlaybarHardcodedIcons();
  }

function applySearchPos(pos) {
    if (!['left', 'middle', 'right'].includes(pos)) pos = 'middle';
    const topNav = document.querySelector('.top-nav');
    if (topNav) {
      topNav.classList.remove('search-pos-left', 'search-pos-middle', 'search-pos-right');
      topNav.classList.add(`search-pos-${pos}`);
    }
    const select = document.getElementById('select-search-pos');
    if (select) select.value = pos;
    const label = document.getElementById('search-pos-label');
    if (label) label.textContent = pos.charAt(0).toUpperCase() + pos.slice(1);
    const menu = document.getElementById('search-pos-menu');
    if (menu) {
      menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.classList.toggle('selected', opt.dataset.value === pos);
      });
    }
  }

function applyBannerFit(fit) {
    const root = document.documentElement;
    const val = fit || 'zoom';
    if (val === 'fit') {
      root.style.setProperty('--banner-fit', 'contain');
      root.style.setProperty('--banner-object-fit', 'contain');
      root.style.setProperty('--banner-scale', 'none');
    } else if (val === 'stretch') {
      root.style.setProperty('--banner-fit', '100% 100%');
      root.style.setProperty('--banner-object-fit', 'fill');
      root.style.setProperty('--banner-scale', 'none');
    } else {
      root.style.setProperty('--banner-fit', 'cover');
      root.style.setProperty('--banner-object-fit', 'cover');
      root.style.setProperty('--banner-scale', 'scale(1.06)');
    }
  }

function syncBgVideoPlayback() {
    const v = document.querySelector('#custom-bg video');
    if (!v) return;
    const hidden = document.hidden || document.body.classList.contains('perf');
    if (hidden) v.pause(); else v.play().catch(() => {});
  }

function updateCustomBg() {
    const bgUrl = localStorage.getItem('ailu_bg_url') || '';
    const opacityVal = parseInt(localStorage.getItem('ailu_bg_opacity') ?? '100', 10);
    const blurVal = parseInt(localStorage.getItem('ailu_bg_blur') ?? '0', 10);
    const isVideo = /\.(mp4|webm)($|\?)/i.test(bgUrl);
    document.body.classList.toggle('has-video-bg', isVideo && !!bgUrl);
    document.body.classList.toggle('has-custom-bg', !!bgUrl);

    if (sliderBgOpacity) sliderBgOpacity.value = opacityVal;
    if (valBgOpacity) valBgOpacity.textContent = `${opacityVal}%`;
    if (sliderBgBlur) sliderBgBlur.value = blurVal;
    if (valBgBlur) valBgBlur.textContent = `${blurVal}px`;

    const customBg = document.getElementById('custom-bg');
    if (!customBg) return;

    if (!bgUrl) {
      document.body.classList.remove('has-custom-bg');
      document.body.classList.remove('has-video-bg');
      customBg.innerHTML = '';
      customBg.style.display = 'none';
      if (btnRemoveCustomBg) btnRemoveCustomBg.disabled = true;
      syncBgVideoPlayback();
      return;
    }

    if (btnRemoveCustomBg) btnRemoveCustomBg.disabled = false;
    customBg.style.display = 'block';
    customBg.style.opacity = (opacityVal / 100).toString();
    customBg.style.filter = 'none';

    const currentMedia = customBg.firstElementChild;
    const tag = isVideo ? 'VIDEO' : 'IMG';

    if (!currentMedia || currentMedia.tagName !== tag || currentMedia.src !== bgUrl) {
      customBg.innerHTML = '';
      if (isVideo) {
        const vid = document.createElement('video');
        vid.src = bgUrl;
        vid.preload = 'auto';
        vid.autoplay = true;
        vid.loop = true;
        vid.muted = true;
        vid.playsInline = true;
        vid.disablePictureInPicture = true;
        vid.setAttribute('disableRemotePlayback', '');
        vid.addEventListener('loadedmetadata', () => {
          if (vid.videoWidth * vid.videoHeight > 1920 * 1080 * 1.2) {
            app.vars.showToast('This background video is larger than 1080p and may stutter. A 1080p file plays smoother.', 'info');
          }
        }, { once: true });
        vid.play().catch(() => {});
        customBg.appendChild(vid);
      } else {
        const img = document.createElement('img');
        img.src = bgUrl;
        customBg.appendChild(img);
      }
    }

    const media = customBg.firstElementChild;
    if (media) {
      const q = blurVal > 0 ? 4 : 1;
      media.style.width = `${100 / q}%`;
      media.style.height = `${100 / q}%`;
      media.style.transformOrigin = '0 0';
      media.style.transform = q > 1 ? `scale(${q * 1.06}) translate(-3%, -3%)` : 'none';
      media.style.filter = blurVal > 0 ? `blur(${blurVal / q}px)` : 'none';
    }
    syncBgVideoPlayback();
  }

function currentUiAlpha() { return Number(document.getElementById('slider-ui-alpha').value); }

function setUiAlphaViaSlider(v) { const s = document.getElementById('slider-ui-alpha'); if (!s) return; s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }

function backgroundActive() { return !!localStorage.getItem('ailu_bg_url') || getAdv('cover_bg', false); }

function onBackgroundChanged(kind, enabled) {
    if (kind === 'cover') return;
    if (document.body.classList.contains('light') || document.body.getAttribute('data-theme') === 'light') return;
    if (!getAdv('ui_alpha_auto', true)) return;
    if (enabled) {
      const now = currentUiAlpha();
      if (now > 50) { localStorage.setItem('ailu_ui_alpha_prev', String(now)); setUiAlphaViaSlider(50); localStorage.setItem('ailu_ui_alpha_auto', '50'); }
    } else if (!backgroundActive()) {
      const auto = localStorage.getItem('ailu_ui_alpha_auto'), prev = localStorage.getItem('ailu_ui_alpha_prev');
      if (auto !== null && prev !== null && currentUiAlpha() === Number(auto)) setUiAlphaViaSlider(Number(prev));
      localStorage.removeItem('ailu_ui_alpha_auto'); localStorage.removeItem('ailu_ui_alpha_prev');
    }
  }

export function register() {
  app.fn.applyBannerFit = applyBannerFit;
  app.fn.syncBgVideoPlayback = syncBgVideoPlayback;
  app.fn.updateCustomBg = updateCustomBg;
  app.fn.currentUiAlpha = currentUiAlpha;
  app.fn.setUiAlphaViaSlider = setUiAlphaViaSlider;
  app.fn.onBackgroundChanged = onBackgroundChanged;
  app.vars.PLAYBAR_HARDCODED_SVGS = {
    shuffle: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20px" width="20px" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/></svg>',
    repeat: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="20px" width="20px" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    skipNext: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="22px" width="22px" fill="currentColor"><path d="M3.2 6.2c0-.85.92-1.39 1.66-.96l7.8 4.5c.74.43.74 1.5 0 1.92l-7.8 4.5c-.74.43-1.66-.11-1.66-.96V6.2zm9.5 0c0-.85.92-1.39 1.66-.96l7.8 4.5c.74.43.74 1.5 0 1.92l-7.8 4.5c-.74.43-1.66-.11-1.66-.96V6.2z"/></svg>',
    skipPrev: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="22px" width="22px" fill="currentColor"><path d="M20.8 6.2c0-.85.92-1.39 1.66-.96l-7.8 4.5c-.74.43-.74 1.5 0 1.92l7.8 4.5c.74.43 1.66-.11 1.66-.96V6.2zm-9.5 0c0-.85.92-1.39 1.66-.96l-7.8 4.5c-.74.43-.74 1.5 0 1.92l7.8 4.5c.74.43 1.66-.11 1.66-.96V6.2z"/></svg>'
  };
  app.vars.ICON_PACKS = {
    sf: {
      '#nav-discover svg': '<circle cx="12" cy="12" r="9.5"></circle><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" fill="currentColor"></polygon>',
      '#nav-favorites svg': '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"></path>',
      '#nav-albums svg': '<circle cx="12" cy="12" r="9.5"></circle><circle cx="12" cy="12" r="3.2"></circle><circle cx="12" cy="12" r="1" fill="currentColor"></circle>',
      '#nav-local svg': '<path d="M2.5 7A2.5 2.5 0 0 1 5 4.5h4.2c.8 0 1.5.4 1.9 1l1.2 1.8c.4.6 1.1 1 1.9 1H19A2.5 2.5 0 0 1 21.5 11v6.5a2.5 2.5 0 0 1-2.5 2.5H5a2.5 2.5 0 0 1-2.5-2.5V7z"></path>',
      '#nav-history svg': '<circle cx="12" cy="12" r="9.5"></circle><polyline points="12 6.5 12 12 15.5 14"></polyline>',
      '#nav-queue svg': '<path d="M4 6.5h16M4 12h16M4 17.5h16" stroke-linecap="round"></path>',
      '#nav-settings svg': '<circle cx="12" cy="12" r="3.2"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"></path>',
      '#btn-toggle-lyrics-panel svg': '<path d="M9 18V5l12-2v13M9 9l12-2"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle>',
      '#btn-open-settings svg': '<line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line>',
      '#volume-icon': '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"></path>'
    },
    lucide: {
      '#nav-discover svg': '<circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>',
      '#nav-favorites svg': '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path>',
      '#nav-albums svg': '<circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="4"></circle><circle cx="12" cy="12" r="1"></circle>',
      '#nav-local svg': '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"></path>',
      '#nav-history svg': '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
      '#nav-queue svg': '<line x1="4" y1="7" x2="20" y2="7"></line><line x1="4" y1="12" x2="20" y2="12"></line><line x1="4" y1="17" x2="14" y2="17"></line>',
      '#nav-settings svg': '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle>',
      '#btn-toggle-lyrics-panel svg': '<path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle>',
      '#btn-open-settings svg': '<line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line>',
      '#volume-icon': '<path fill="currentColor" d="M11 3.6a1.2 1.2 0 0 0-1.25.15L5.7 7.5H3a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h2.7l4.05 3.75a1.2 1.2 0 0 0 1.95-.9V4.5a1.2 1.2 0 0 0-.7-.9z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18.8 5.8a9.5 9.5 0 0 1 0 12.4"/>'
    },
    solar: {
      '#nav-discover svg': '<circle cx="12" cy="12" r="9.5"></circle><polygon points="16 8 13.8 13.8 8 16 10.2 10.2 16 8"></polygon>',
      '#nav-favorites svg': '<path d="M12.62 20.89c-.38.14-.86.14-1.24 0C8.48 19.82 2 15.69 2 8.69A5.69 5.69 0 0 1 7.69 3c1.64 0 3.12.7 4.31 1.83A6.05 6.05 0 0 1 16.31 3 5.69 5.69 0 0 1 22 8.69c0 7-6.48 11.13-9.38 12.2z"></path>',
      '#nav-albums svg': '<circle cx="12" cy="12" r="9.5"></circle><circle cx="12" cy="12" r="3"></circle>',
      '#nav-local svg': '<path d="M2 11c0-2.83 0-4.24.88-5.12C3.76 5 5.17 5 8 5h.5c.78 0 1.43 0 1.98.24.54.23.97.66 1.52 1.48L13 8h3c2.83 0 4.24 0 5.12.88C22 9.76 22 11.17 22 14v2c0 2.83 0 4.24-.88 5.12C20.24 22 18.83 22 16 22H8c-2.83 0-4.24 0-5.12-.88C2 20.24 2 18.83 2 16v-5z"></path>',
      '#nav-history svg': '<circle cx="12" cy="12" r="9.5"></circle><polyline points="12 7 12 12 15 13.5"></polyline>',
      '#nav-queue svg': '<path d="M4 7h16M4 12h16M4 17h11"></path>',
      '#nav-settings svg': '<circle cx="12" cy="12" r="3.5"></circle><path d="M12 2v2m0 16v2m10-10h-2M4 12H2m15.07-7.07-1.41 1.41M8.34 17.66l-1.41 1.41m12.14 0-1.41-1.41M8.34 6.34 6.93 4.93"></path>',
      '#btn-toggle-lyrics-panel svg': '<path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle>',
      '#btn-open-settings svg': '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"></path>',
      '#volume-icon': '<path fill="currentColor" d="M11 3.6a1.2 1.2 0 0 0-1.25.15L5.7 7.5H3a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h2.7l4.05 3.75a1.2 1.2 0 0 0 1.95-.9V4.5a1.2 1.2 0 0 0-.7-.9z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18.8 5.8a9.5 9.5 0 0 1 0 12.4"/>'
    }
  };
  app.vars.MATERIAL_SYMBOL_NAMES = {
    '#nav-favorites svg': 'favorite',
    '#nav-albums svg': 'album',
    '#nav-local svg': 'folder',
    '#nav-history svg': 'history',
    '#nav-queue svg': 'queue_music',
    '#nav-settings svg': 'settings',
    '#btn-sb-settings svg': 'settings',
    '#btn-sb-new-playlist svg': 'playlist_add',
    '#btn-sb-collapse svg': 'dock_to_left',
    '#btn-rail-expand-lib svg': 'dock_to_right',
    '#btn-sb-create-pill svg': 'add',
    '#btn-toggle-presets-drawer svg': 'tune',
    '#btn-toggle-playlists-drawer svg': 'queue_music',
    '#btn-toggle-lyrics-panel svg': 'dock_to_left',
    '#btn-toggle-queue-panel svg': 'queue_music',
    '#btn-open-settings svg': 'tune',
    '#btn-sb-lib-search svg': 'search',
    '#btn-sb-lib-sort svg': 'sort',
    '#btn-playbar-more svg': 'more_horiz',
    '#btn-playbar-share svg': 'share',
    '#btn-edit-current-track svg': 'edit',
    '#btn-close-right-panel svg': 'close'
  };
}

export async function init() {
const savedIconPack = localStorage.getItem('ailu_icon_pack') || 'material';
applyIconPack(savedIconPack);
const iconPackDropdown = document.getElementById('icon-pack-dropdown');
const iconPackTrigger = document.getElementById('icon-pack-trigger');
const iconPackMenu = document.getElementById('icon-pack-menu');
if (iconPackDropdown && iconPackTrigger && iconPackMenu) {
    iconPackTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      iconPackDropdown.classList.toggle('open');
    });

    iconPackMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        if (val === 'material-filled') {
          localStorage.setItem('ailu_icon_fill', '1');
        } else if (val.startsWith('material')) {
          localStorage.setItem('ailu_icon_fill', '0');
        }
        localStorage.setItem('ailu_icon_pack', val);
        applyIconPack(val);
        iconPackDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      iconPackDropdown.classList.remove('open');
    });
  }
const sliderIconRoundness = document.getElementById('slider-icon-roundness');
const valIconRoundness = document.getElementById('val-icon-roundness');
if (sliderIconRoundness) {
    sliderIconRoundness.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      const isFilled = (localStorage.getItem('ailu_icon_fill') || '0') === '1';
      let newPack = 'material';
      if (val === 0) {
        newPack = 'material-sharp';
        if (valIconRoundness) valIconRoundness.textContent = 'Sharp';
      } else if (val === 1) {
        newPack = 'material';
        if (valIconRoundness) valIconRoundness.textContent = 'Outlined';
      } else {
        newPack = isFilled ? 'material-filled' : 'material-rounded';
        if (valIconRoundness) valIconRoundness.textContent = 'Rounded';
      }
      localStorage.setItem('ailu_icon_pack', newPack);
      applyIconPack(newPack);
    });
  }
const sliderIconWeight = document.getElementById('slider-icon-weight');
const valIconWeight = document.getElementById('val-icon-weight');
if (sliderIconWeight) {
    sliderIconWeight.addEventListener('input', (e) => {
      const wght = e.target.value;
      if (valIconWeight) valIconWeight.textContent = wght;
      localStorage.setItem('ailu_icon_wght', wght);
      const strokeW = ((parseInt(wght, 10) / 400) * 2).toFixed(2) + 'px';
      document.documentElement.style.setProperty('--ms-icon-wght', wght);
      const fillVal = (localStorage.getItem('ailu_icon_fill') || '0') === '1' ? '1' : '0';
      document.body.setAttribute('data-icon-fill', fillVal);
      document.querySelectorAll('.ms-injected-icon, .material-symbols-outlined, .material-symbols-rounded, .material-symbols-sharp').forEach(span => {
        span.style.setProperty('font-variation-settings', `'FILL' ${fillVal}, 'wght' ${wght}, 'GRAD' 0, 'opsz' 24`, 'important');
      });
    });
  }
const btnIconFilled = document.getElementById('btn-icon-filled');
if (btnIconFilled) {
    btnIconFilled.addEventListener('click', (e) => {
      e.stopPropagation();
      const curPack = localStorage.getItem('ailu_icon_pack') || 'material';
      const curFill = (localStorage.getItem('ailu_icon_fill') || '0') === '1' || curPack === 'material-filled';
      const nextFill = curFill ? '0' : '1';
      localStorage.setItem('ailu_icon_fill', nextFill);
      btnIconFilled.classList.toggle('active', nextFill === '1');
      document.documentElement.style.setProperty('--ms-icon-fill', nextFill);

      let newPack = curPack;
      if (nextFill === '1' && (curPack === 'material' || curPack === 'material-rounded')) {
        newPack = 'material-filled';
      } else if (nextFill === '0' && curPack === 'material-filled') {
        newPack = 'material-rounded';
      }
      localStorage.setItem('ailu_icon_pack', newPack);
      applyIconPack(newPack);
    });
  }
const savedSearchPos = localStorage.getItem('ailu_search_pos') || 'middle';
applySearchPos(savedSearchPos);
const searchPosDropdown = document.getElementById('search-pos-dropdown');
const searchPosTrigger = document.getElementById('search-pos-trigger');
const searchPosMenu = document.getElementById('search-pos-menu');
if (searchPosDropdown && searchPosTrigger && searchPosMenu) {
    searchPosTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      searchPosDropdown.classList.toggle('open');
    });

    searchPosMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        localStorage.setItem('ailu_search_pos', val);
        applySearchPos(val);
        searchPosDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      searchPosDropdown.classList.remove('open');
    });
  }
let navResizeTimer = null;
window.addEventListener('resize', () => {
    document.body.classList.add('is-window-resizing');
    clearTimeout(navResizeTimer);
    navResizeTimer = setTimeout(() => {
      document.body.classList.remove('is-window-resizing');
      app.fn.updateEngineWidthVar();
    }, 120);
  });
setTimeout(() => {
    app.fn.updateEngineWidthVar();
    document.body.classList.remove('no-nav-transition');
  }, 50);
if (app.vars.el.sliderCornerRadius) {
    app.vars.el.sliderCornerRadius.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (app.vars.el.valCornerRadius) app.vars.el.valCornerRadius.textContent = val === 16 ? 'Default' : `${val}px`;
      document.documentElement.style.setProperty('--md-shape-corner-l', `${val}px`);
      document.documentElement.style.setProperty('--md-shape-corner-m', `${Math.max(0, val - 4)}px`);
      localStorage.setItem('ailu_corner_radius', val.toString());
    });
  }
if (app.vars.el.sliderUiAlpha) {
    app.vars.el.sliderUiAlpha.addEventListener('input', (e) => {
      const val = Math.max(20, Math.min(100, parseInt(e.target.value, 10) || 100));
      if (app.vars.el.valUiAlpha) app.vars.el.valUiAlpha.textContent = `${val}%`;
      document.documentElement.style.setProperty('--ui-alpha', `${val}%`);
      localStorage.setItem('ailu_ui_alpha', val.toString());
      app.fn.refreshCachedThemeColors();
    });
  }
if (app.vars.el.btnResetUiAlpha) {
    app.vars.el.btnResetUiAlpha.addEventListener('click', () => {
      const val = 100;
      if (app.vars.el.sliderUiAlpha) app.vars.el.sliderUiAlpha.value = val;
      if (app.vars.el.valUiAlpha) app.vars.el.valUiAlpha.textContent = `${val}%`;
      document.documentElement.style.setProperty('--ui-alpha', `${val}%`);
      localStorage.setItem('ailu_ui_alpha', val.toString());
      app.fn.refreshCachedThemeColors();
    });
  }
if (app.vars.el.sliderPanelBlur) {
    app.vars.el.sliderPanelBlur.addEventListener('input', (e) => {
      const val = Math.max(0, Math.min(48, parseInt(e.target.value, 10) || 0));
      document.documentElement.style.setProperty('--panel-blur', `${val}px`);
      document.body.style.setProperty('--panel-blur', `${val}px`);
      document.body.classList.toggle('no-panel-blur', val <= 0);
      if (app.vars.el.valPanelBlur) app.vars.el.valPanelBlur.textContent = `${val}px`;
      localStorage.setItem('ailu_panel_blur', String(val));
    });
  }
if (app.vars.el.btnResetPanelBlur) {
    app.vars.el.btnResetPanelBlur.addEventListener('click', () => {
      const val = 24;
      if (app.vars.el.sliderPanelBlur) app.vars.el.sliderPanelBlur.value = val;
      if (app.vars.el.valPanelBlur) app.vars.el.valPanelBlur.textContent = `${val}px`;
      document.documentElement.style.setProperty('--panel-blur', `${val}px`);
      document.body.style.setProperty('--panel-blur', `${val}px`);
      document.body.classList.toggle('no-panel-blur', false);
      localStorage.setItem('ailu_panel_blur', '24');
    });
  }
if (app.vars.el.btnPlayBtnBg) {
    app.vars.el.btnPlayBtnBg.addEventListener('click', () => {
      const isNowActive = !app.vars.el.btnPlayBtnBg.classList.contains('active');
      app.vars.el.btnPlayBtnBg.classList.toggle('active', isNowActive);
      document.body.classList.toggle('play-btn-nobg', !isNowActive);
      localStorage.setItem('ailu_play_btn_bg', isNowActive ? 'true' : 'false');
    });
  }
const btnHomeNextToSearch = document.getElementById('btn-home-next-to-search');
if (btnHomeNextToSearch) {
    btnHomeNextToSearch.classList.toggle('active', document.body.classList.contains('home-next-to-search'));
    btnHomeNextToSearch.addEventListener('click', () => {
      const next = !document.body.classList.contains('home-next-to-search');
      document.body.classList.toggle('home-next-to-search', next);
      btnHomeNextToSearch.classList.toggle('active', next);
      localStorage.setItem('ailu_home_next_to_search', next ? '1' : '0');
    });
  }
const btnChooseBannerMedia = document.getElementById('btn-choose-banner-media');
const btnResetBannerMedia = document.getElementById('btn-reset-banner-media');
if (btnChooseBannerMedia) {
    btnChooseBannerMedia.addEventListener('click', async () => {
      if (window.electronAPI && window.electronAPI.pickMedia) {
        const url = await window.electronAPI.pickMedia();
        if (url) {
          localStorage.setItem('ailu_banner_media', url);
          const thumb = app.fn.getTrackThumbUrl(app.vars.state.currentTrack);
          app.fn.updateRightPanelBanner(thumb);
          app.fn.updatePlaylistDetailBanner(thumb);
        }
      }
    });
  }
if (btnResetBannerMedia) {
    btnResetBannerMedia.addEventListener('click', () => {
      localStorage.removeItem('ailu_banner_media');
      const thumb = app.fn.getTrackThumbUrl(app.vars.state.currentTrack);
      app.fn.updateRightPanelBanner(thumb);
      app.fn.updatePlaylistDetailBanner(thumb);
    });
  }
const sliderBannerBlur = document.getElementById('slider-banner-blur');
const valBannerBlur = document.getElementById('val-banner-blur');
if (sliderBannerBlur) {
    sliderBannerBlur.value = app.vars.savedBannerBlur;
    if (valBannerBlur) valBannerBlur.textContent = `${app.vars.savedBannerBlur}px`;
    sliderBannerBlur.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valBannerBlur) valBannerBlur.textContent = `${v}px`;
    });
    sliderBannerBlur.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      document.documentElement.style.setProperty('--banner-blur', `${v}px`);
      if (valBannerBlur) valBannerBlur.textContent = `${v}px`;
      localStorage.setItem('ailu_banner_blur', v.toString());
    });
  }
const sliderBannerOpacity = document.getElementById('slider-banner-opacity');
const valBannerOpacity = document.getElementById('val-banner-opacity');
if (sliderBannerOpacity) {
    sliderBannerOpacity.value = app.vars.savedBannerOpacity;
    if (valBannerOpacity) valBannerOpacity.textContent = `${app.vars.savedBannerOpacity}%`;
    sliderBannerOpacity.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valBannerOpacity) valBannerOpacity.textContent = `${v}%`;
    });
    sliderBannerOpacity.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      document.documentElement.style.setProperty('--banner-opacity', `${v / 100}`);
      if (valBannerOpacity) valBannerOpacity.textContent = `${v}%`;
      localStorage.setItem('ailu_banner_opacity', v.toString());
    });
  }
const sliderBannerFade = document.getElementById('slider-banner-fade');
const valBannerFade = document.getElementById('val-banner-fade');
if (sliderBannerFade) {
    sliderBannerFade.value = app.vars.savedBannerFade;
    if (valBannerFade) valBannerFade.textContent = `${app.vars.savedBannerFade}%`;
    sliderBannerFade.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valBannerFade) valBannerFade.textContent = `${v}%`;
    });
    sliderBannerFade.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      document.documentElement.style.setProperty('--banner-fade-base', `${v}%`);
      document.documentElement.style.setProperty('--banner-fade-end', `${v}%`);
      const rightBanner = document.getElementById('right-panel-banner');
      if (rightBanner) {
        rightBanner.style.setProperty('--banner-fade-base', `${v}%`);
        rightBanner.style.setProperty('--banner-fade-end', `${v}%`);
      }
      if (valBannerFade) valBannerFade.textContent = `${v}%`;
      localStorage.setItem('ailu_banner_fade', v.toString());
    });
  }
const selectBannerFit = document.getElementById('select-banner-fit');
const bannerFitDropdown = document.getElementById('banner-fit-dropdown');
const bannerFitTrigger = document.getElementById('banner-fit-trigger');
const bannerFitLabel = document.getElementById('banner-fit-label');
const bannerFitMenu = document.getElementById('banner-fit-menu');
if (selectBannerFit) {
    selectBannerFit.value = app.vars.savedBannerFit;
  }
if (bannerFitDropdown && bannerFitTrigger && bannerFitMenu) {
    const curFit = app.vars.savedBannerFit || 'zoom';
    if (bannerFitLabel) {
      bannerFitLabel.textContent = curFit.charAt(0).toUpperCase() + curFit.slice(1);
    }
    bannerFitMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.classList.toggle('selected', opt.dataset.value === curFit);
    });

    bannerFitTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      bannerFitDropdown.classList.toggle('open');
    });

    bannerFitMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        localStorage.setItem('ailu_banner_fit', val);
        applyBannerFit(val);
        if (bannerFitLabel) bannerFitLabel.textContent = opt.textContent;
        bannerFitMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        if (selectBannerFit) selectBannerFit.value = val;
        bannerFitDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      bannerFitDropdown.classList.remove('open');
    });
  }
const btnChooseCustomBg = document.getElementById('btn-choose-custom-bg');
btnRemoveCustomBg = document.getElementById('btn-remove-custom-bg');
sliderBgOpacity = document.getElementById('slider-bg-opacity');
valBgOpacity = document.getElementById('val-bg-opacity');
sliderBgBlur = document.getElementById('slider-bg-blur');
valBgBlur = document.getElementById('val-bg-blur');
document.addEventListener('visibilitychange', syncBgVideoPlayback);
if (window.electronAPI && window.electronAPI.onWindowVisibility) window.electronAPI.onWindowVisibility(() => syncBgVideoPlayback());
if (btnChooseCustomBg) {
    btnChooseCustomBg.addEventListener('click', async () => {
      if (window.electronAPI && window.electronAPI.pickMedia) {
        const url = await window.electronAPI.pickMedia();
        if (url) {
          localStorage.setItem('ailu_bg_url', url);
          updateCustomBg();
          onBackgroundChanged('custom', true);
        }
      }
    });
  }
if (btnRemoveCustomBg) {
    btnRemoveCustomBg.addEventListener('click', () => {
      localStorage.removeItem('ailu_bg_url');
      updateCustomBg();
      onBackgroundChanged('custom', false);
    });
  }
if (sliderBgOpacity) {
    sliderBgOpacity.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valBgOpacity) valBgOpacity.textContent = `${v}%`;
    });
    sliderBgOpacity.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valBgOpacity) valBgOpacity.textContent = `${v}%`;
      localStorage.setItem('ailu_bg_opacity', String(v));
      const customBg = document.getElementById('custom-bg');
      if (customBg) customBg.style.opacity = (v / 100).toString();
    });
  }
if (sliderBgBlur) {
    sliderBgBlur.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valBgBlur) valBgBlur.textContent = `${v}px`;
    });
    sliderBgBlur.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valBgBlur) valBgBlur.textContent = `${v}px`;
      localStorage.setItem('ailu_bg_blur', String(v));
      const customBg = document.getElementById('custom-bg');
      if (customBg) {
        customBg.style.filter = 'none';
        const media = customBg.firstElementChild;
        if (media) {
          const q = v > 0 ? 4 : 1;
          media.style.width = `${100 / q}%`;
          media.style.height = `${100 / q}%`;
          media.style.transformOrigin = '0 0';
          media.style.transform = q > 1 ? `scale(${q * 1.06}) translate(-3%, -3%)` : 'none';

          media.style.filter = v > 0 ? `blur(${v / q}px)` : 'none';
        }
      }
    });
  }
updateCustomBg();
const sliderCoverBgBrightness = document.getElementById('slider-cover-bg-brightness');
const valCoverBgBrightness = document.getElementById('val-cover-bg-brightness');
if (sliderCoverBgBrightness) {
    const savedBrightness = parseInt(localStorage.getItem('ailu_cover_bg_brightness') ?? '45', 10);
    sliderCoverBgBrightness.value = savedBrightness;
    if (valCoverBgBrightness) valCoverBgBrightness.textContent = `${savedBrightness}%`;
    document.documentElement.style.setProperty('--cover-bg-brightness', (savedBrightness / 100).toString());

    sliderCoverBgBrightness.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valCoverBgBrightness) valCoverBgBrightness.textContent = `${v}%`;
    });
    sliderCoverBgBrightness.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valCoverBgBrightness) valCoverBgBrightness.textContent = `${v}%`;
      localStorage.setItem('ailu_cover_bg_brightness', String(v));
      document.documentElement.style.setProperty('--cover-bg-brightness', (v / 100).toString());
    });
  }
const savedCoverDrift = localStorage.getItem('ailu_cover_bg_drift') !== 'false';
document.body.classList.toggle('cover-bg-drift', savedCoverDrift);
const savedCoverBgSpeed = parseInt(localStorage.getItem('ailu_cover_bg_speed') || '24', 10);
document.documentElement.style.setProperty('--cover-bg-speed', `${savedCoverBgSpeed}s`);
window.ensureCoverBgSettingsDOM = app.fn.ensureCoverBgSettingsDOM;
app.fn.updateActiveCoverBg();
app.fn.registerFx(document.getElementById('home-ambient'), 'ambient', document.getElementById('view-discover'));
document.body.classList.toggle('no-clip-fx', !getAdv('clip_fx', false));
document.body.classList.toggle('no-page-glow', !getAdv('page_glow_gradients', true));
app.fn.applyFxClip();
const sliderMeshBrightness = document.getElementById('slider-mesh-brightness');
const valMeshBrightness = document.getElementById('val-mesh-brightness');
if (sliderMeshBrightness) {
    sliderMeshBrightness.value = app.vars.state.meshBrightness;
    if (valMeshBrightness) valMeshBrightness.textContent = `${app.vars.state.meshBrightness}%`;
    sliderMeshBrightness.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valMeshBrightness) valMeshBrightness.textContent = `${v}%`;
    });
    sliderMeshBrightness.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      app.vars.state.meshBrightness = v;
      if (valMeshBrightness) valMeshBrightness.textContent = `${v}%`;
      localStorage.setItem('ailu_mesh_brightness', v.toString());
      app.fn.updateThemeFromState();
    });
  }
const DEFAULT_MESH_CFG = {
    p1: { x: 20, y: 0 },
    p2: { x: 85, y: 5 },
    speed: 0,
    blur: 0
  };
app.vars.meshCfg = { ...DEFAULT_MESH_CFG };
try {
    const raw = localStorage.getItem('ailu_mesh_cfg');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.p1 && parsed.p2) {
        app.vars.meshCfg = {
          p1: { x: Math.max(0, Math.min(100, Number(parsed.p1.x) ?? 20)), y: Math.max(0, Math.min(100, Number(parsed.p1.y) ?? 0)) },
          p2: { x: Math.max(0, Math.min(100, Number(parsed.p2.x) ?? 85)), y: Math.max(0, Math.min(100, Number(parsed.p2.y) ?? 5)) },
          speed: Math.max(0, Math.min(100, Number(parsed.speed) || 0)),
          blur: Math.max(0, Math.min(60, Number(parsed.blur) || 0))
        };
      }
    }
  } catch (_) {}
app.fn.applyMeshCfg(app.vars.meshCfg, false);
const btnConfigureMesh = document.getElementById('btn-configure-mesh');
app.vars.meshModal = document.getElementById('mesh-customizer-modal');
const btnCloseMeshModal = document.getElementById('btn-close-mesh-modal');
const btnResetMesh = document.getElementById('btn-reset-mesh');
const sliderMeshSpeed = document.getElementById('slider-mesh-speed');
const sliderMeshBlur = document.getElementById('slider-mesh-blur');
if (btnConfigureMesh) btnConfigureMesh.addEventListener('click', app.fn.openMeshModal);
if (btnCloseMeshModal) btnCloseMeshModal.addEventListener('click', app.fn.closeMeshModal);
if (app.vars.meshModal) {
    app.vars.meshModal.addEventListener('click', (e) => {
      if (e.target === app.vars.meshModal) app.fn.closeMeshModal();
    });
  }
if (sliderMeshSpeed) {
    sliderMeshSpeed.addEventListener('input', (e) => {
      app.vars.meshCfg.speed = parseInt(e.target.value, 10);
      app.fn.applyMeshCfg(app.vars.meshCfg, true);
    });
  }
if (sliderMeshBlur) {
    sliderMeshBlur.addEventListener('input', (e) => {
      app.vars.meshCfg.blur = parseInt(e.target.value, 10);
      app.fn.applyMeshCfg(app.vars.meshCfg, true);
    });
  }
if (btnResetMesh) {
    btnResetMesh.addEventListener('click', () => {
      app.fn.applyMeshCfg({
        p1: { x: 20, y: 0 },
        p2: { x: 85, y: 5 },
        speed: 0,
        blur: 0
      }, true);
    });
  }
app.vars.previewBox = document.getElementById('mesh-preview-box');
const dot1 = document.getElementById('mesh-dot-1');
const dot2 = document.getElementById('mesh-dot-2');
app.fn.attachDotDrag(dot1, 'p1');
app.fn.attachDotDrag(dot2, 'p2');
const paletteDropdown = document.getElementById('palette-style-dropdown');
const paletteTrigger = document.getElementById('palette-style-trigger');
const paletteLabel = document.getElementById('palette-style-trigger-label');
const paletteMenu = document.getElementById('palette-style-menu');
if (paletteDropdown && paletteTrigger && paletteMenu) {
    const currentStyle = app.vars.state.paletteStyle || 'classic';
    const styleObj = PALETTE_STYLES[currentStyle] || PALETTE_STYLES.classic;
    if (paletteLabel) paletteLabel.textContent = styleObj.label;
    paletteMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.classList.toggle('selected', opt.dataset.value === currentStyle);
    });

    paletteTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      paletteDropdown.classList.toggle('open');
    });

    paletteMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        app.vars.state.paletteStyle = val;
        localStorage.setItem('ailu_palette_style', app.vars.state.paletteStyle);
        if (paletteLabel) paletteLabel.textContent = opt.textContent;
        paletteMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        paletteDropdown.classList.remove('open');
        app.fn.updateThemeFromState();
      });
    });

    document.addEventListener('click', () => {
      paletteDropdown.classList.remove('open');
    });
  }
const btnToggleAdv = document.getElementById('btn-toggle-adv-section');
const advWrapper = document.getElementById('adv-collapsible-wrapper');
if (btnToggleAdv && advWrapper) {
    const isAdvOpen = localStorage.getItem('ailu_adv_open') === 'true';
    if (isAdvOpen) {
      btnToggleAdv.classList.add('is-open');
      advWrapper.classList.add('is-open');
    }
    btnToggleAdv.addEventListener('click', () => {
      const nowOpen = advWrapper.classList.toggle('is-open');
      btnToggleAdv.classList.toggle('is-open', nowOpen);
      localStorage.setItem('ailu_adv_open', nowOpen ? 'true' : 'false');
    });
  }
const advButtons = document.querySelectorAll('.effect-switch-btn[data-adv]');
advButtons.forEach(btn => {
    const key = btn.dataset.adv;
    const defaultVal = key === 'reduce_motion' ? systemPrefersReducedMotion() : (key === 'mesh_gradient' || key === 'mesh_cover_color' || key === 'clip_fx' || key === 'intensity_bg' || key === 'hide_titlebar' || key === 'classic_sidebar' || key === 'track_banners' || key === 'autohide_timestamps') ? false : true;
    const currentVal = getAdv(key, defaultVal);
    btn.classList.toggle('active', currentVal);

    btn.addEventListener('click', () => {
      const newVal = !btn.classList.contains('active');
      document.querySelectorAll(`.effect-switch-btn[data-adv="${key}"]`).forEach(b => b.classList.toggle('active', newVal));
      setAdv(key, newVal);

      if (key === 'reduce_motion') {
        applyReducedMotionSetting();
      } else if (key === 'classic_sidebar') {
        document.body.classList.toggle('classic-sidebar', !!newVal);
        setTimeout(() => {
          if (typeof app.fn.updateNavIndicator === 'function') app.fn.updateNavIndicator(false);
          if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
        }, 260);
      } else if (key === 'hide_titlebar') {
        document.body.classList.toggle('hide-titlebar', !!newVal);
      } else if (key === 'autohide_timestamps') {
        document.body.classList.toggle('keep-bar-timestamps', !newVal);
      } else if (key === 'intensity_bg') {
        app.fn.updateThemeFromState();
      } else if (key === 'mesh_gradient') {
        app.fn.updateThemeFromState();
      } else if (key === 'mesh_follow_intensity') {
        app.vars.lastMeshKey = '';
        if (app.vars.lastMeshArgs) app.fn.updateMeshGradient(...app.vars.lastMeshArgs);
      } else if (key === 'mesh_cover_color') {
        app.fn.refreshMeshCover();
        app.vars.lastMeshKey = '';
        if (app.vars.lastMeshArgs) app.fn.updateMeshGradient(...app.vars.lastMeshArgs);
      } else if (key === 'cover_bg') {
        app.fn.updateActiveCoverBg();
        if (typeof onBackgroundChanged === 'function') onBackgroundChanged('cover', newVal);
      } else if (key === 'clip_fx') {
        document.body.classList.toggle('no-clip-fx', !newVal);
        app.fn.applyFxClip();
      } else if (key === 'page_glow_gradients') {
        document.body.classList.toggle('no-page-glow', !newVal);
      } else if (key === 'albums') {
        if (!newVal && app.vars.state.currentView === 'album') {
          const target = (app.vars.state.previousView && app.vars.state.previousView !== 'album') ? app.vars.state.previousView : 'discover';
          app.fn.switchView(target);
        }
      } else if (key === 'my_wave' || key === 'jump_back' || key === 'fav_artists') {
        app.fn.initHomeHero();
        if (newVal) app.fn.loadHomePage();
        app.fn.applyHomeLayout();
      } else if (key === 'my_wave_ambient') {
        const homeAmb = document.getElementById('home-ambient');
        if (homeAmb) homeAmb.style.display = newVal ? '' : 'none';
        const ambientEl = document.getElementById('my-wave-ambient-light');
        if (ambientEl) ambientEl.style.display = newVal ? '' : 'none';
        const jumpAmbient = document.getElementById('jump-ambient-light');
        if (jumpAmbient) jumpAmbient.style.display = newVal ? '' : 'none';
      } else if (key === 'banners' || key === 'track_banners') {
        const bannerR = document.getElementById('right-panel-banner');
        const bannerP = document.getElementById('playlist-header-banner');
        const showR = getAdv('banners', true) && getAdv('track_banners', false);
        const showP = getAdv('banners', true);
        if (bannerR) {
          bannerR.style.display = showR ? '' : 'none';
          if (!showR) {
            bannerR.style.opacity = '0';
            const vid = bannerR.querySelector('video.banner-video');
            if (vid) vid.remove();
          }
        }
        if (bannerP) {
          bannerP.style.display = showP ? '' : 'none';
          if (!showP) {
            bannerP.style.opacity = '0';
          }
        }
        if (showR && app.vars.state.currentTrack) {
          app.fn.updateRightPanelBanner(app.fn.getTrackThumbUrl(app.vars.state.currentTrack));
        }
        if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
      } else if (key === 'karaoke_words') {
        app.fn.renderLyricsView();
      } else if (key === 'track_credits' || key === 'credits_fallback') {
        app.fn.updateRightPanelCredits(app.vars.state.currentTrack);
      }
    });
  });
const btnSearchArtists = document.getElementById('btn-search-artists');
if (btnSearchArtists) {
    btnSearchArtists.classList.toggle('active', localStorage.getItem('ailu_search_artists') !== '0');
    btnSearchArtists.addEventListener('click', () => {
      const v = !btnSearchArtists.classList.contains('active');
      btnSearchArtists.classList.toggle('active', v);
      localStorage.setItem('ailu_search_artists', v ? '1' : '0');
    });
  }
const btnClassicTrackRows = document.getElementById('btn-classic-track-rows');
if (btnClassicTrackRows) {
    const isClassic = localStorage.getItem('ailu_classic_track_rows') === '1';
    btnClassicTrackRows.classList.toggle('active', isClassic);
    document.body.classList.toggle('classic-track-rows', isClassic);
    btnClassicTrackRows.addEventListener('click', () => {
      const on = !document.body.classList.contains('classic-track-rows');
      document.body.classList.toggle('classic-track-rows', on);
      btnClassicTrackRows.classList.toggle('active', on);
      localStorage.setItem('ailu_classic_track_rows', on ? '1' : '0');
    });
  }
const btnSpTableCols = document.getElementById('btn-sp-table-cols');
if (btnSpTableCols) {
    const isColsOn = localStorage.getItem('ailu_sp_table_cols') !== '0';
    btnSpTableCols.classList.toggle('active', isColsOn);
    document.body.classList.toggle('hide-sp-table-cols', !isColsOn);
    btnSpTableCols.addEventListener('click', () => {
      const on = !btnSpTableCols.classList.contains('active');
      btnSpTableCols.classList.toggle('active', on);
      document.body.classList.toggle('hide-sp-table-cols', !on);
      localStorage.setItem('ailu_sp_table_cols', on ? '1' : '0');
    });
  }
const btnShowSourceLogo = document.getElementById('btn-show-source-logo');
const showSourceLogo = localStorage.getItem('ailu_show_source_logo') === '1';
document.body.classList.toggle('show-source-logo', showSourceLogo);
if (btnShowSourceLogo) {
    btnShowSourceLogo.classList.toggle('active', showSourceLogo);
    btnShowSourceLogo.addEventListener('click', () => {
      const next = !document.body.classList.contains('show-source-logo');
      document.body.classList.toggle('show-source-logo', next);
      btnShowSourceLogo.classList.toggle('active', next);
      localStorage.setItem('ailu_show_source_logo', next ? '1' : '0');
    });
  }
const btnLyricsFullscreenOnly = document.getElementById('btn-lyrics-fullscreen-only');
const syncLyricsPanelBtnLabel = (fullscreenOnly) => {
    const panelBtn = document.getElementById('btn-toggle-lyrics-panel');
    if (!panelBtn) return;
    const label = fullscreenOnly ? 'Now Playing panel' : 'Now Playing & Lyrics';
    panelBtn.title = label;
    panelBtn.setAttribute('aria-label', label);
  };
if (btnLyricsFullscreenOnly) {
    const initialFsOnly = app.fn.isLyricsFullscreenOnly();
    btnLyricsFullscreenOnly.classList.toggle('active', initialFsOnly);
    document.body.classList.toggle('lyrics-fullscreen-only', initialFsOnly);
    syncLyricsPanelBtnLabel(initialFsOnly);
    btnLyricsFullscreenOnly.addEventListener('click', () => {
      const next = !btnLyricsFullscreenOnly.classList.contains('active');
      btnLyricsFullscreenOnly.classList.toggle('active', next);
      localStorage.setItem('ailu_lyrics_fullscreen_only', next ? '1' : '0');
      document.body.classList.toggle('lyrics-fullscreen-only', next);
      syncLyricsPanelBtnLabel(next);
      app.fn.updateRightPanelCredits(app.vars.state.currentTrack);
    });
  }
const btnSmooth = document.getElementById('btn-smooth-presets');
if (btnSmooth) {
    btnSmooth.classList.toggle('active', localStorage.getItem('ailu_smooth_presets') !== 'false');
    btnSmooth.addEventListener('click', () => {
      const v = !btnSmooth.classList.contains('active');
      btnSmooth.classList.toggle('active', v);
      localStorage.setItem('ailu_smooth_presets', String(v));
    });
  }
if (app.vars.sidebarEl) {
    app.vars.sidebarEl.classList.add('no-nav-anim');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        app.vars.sidebarEl.classList.remove('no-nav-anim');
      });
    });
  }
app.vars.btnShowLocal = document.getElementById('btn-show-local');
if (app.vars.btnShowLocal) {
    app.vars.btnShowLocal.addEventListener('click', () => {
      const show = localStorage.getItem('ailu_show_local') !== 'false';
      localStorage.setItem('ailu_show_local', (!show) ? 'true' : 'false');
      app.fn.updateShowLocalUI(true);
      app.fn.refreshStacks();
    });
  }
app.fn.updateShowLocalUI(false);
const showAlbumsSaved = localStorage.getItem('ailu_show_albums') === '1';
document.body.classList.toggle('hide-albums-tab', !showAlbumsSaved);
const btnShowAlbums = document.getElementById('btn-show-albums');
if (btnShowAlbums) {
    btnShowAlbums.classList.toggle('active', showAlbumsSaved);
    btnShowAlbums.addEventListener('click', () => {
      const next = !btnShowAlbums.classList.contains('active');
      btnShowAlbums.classList.toggle('active', next);
      localStorage.setItem('ailu_show_albums', next ? '1' : '0');
      document.body.classList.toggle('hide-albums-tab', !next);
      if (!next && app.vars.state.currentView === 'albums') {
        app.fn.switchView('discover');
      }
      if (typeof app.fn.refreshStacks === 'function') app.fn.refreshStacks();
      if (typeof app.fn.updateNavIndicator === 'function') app.fn.updateNavIndicator(false);
    });
  }
const btnShowPlaylistRecs = document.getElementById('btn-show-playlist-recs');
const showPlaylistRecs = localStorage.getItem('ailu_show_playlist_recs') !== '0';
if (btnShowPlaylistRecs) {
    btnShowPlaylistRecs.classList.toggle('active', showPlaylistRecs);
    btnShowPlaylistRecs.addEventListener('click', () => {
      const next = !btnShowPlaylistRecs.classList.contains('active');
      btnShowPlaylistRecs.classList.toggle('active', next);
      localStorage.setItem('ailu_show_playlist_recs', next ? '1' : '0');
      const recsSec = document.getElementById('playlist-recs-section');
      if (next) {
        if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylist) {
          app.fn.loadPlaylistRecommendations(app.vars.state.currentPlaylist, false);
        }
      } else {
        if (recsSec) recsSec.classList.add('hidden');
      }
    });
  }
const btnFavHeaderSetting = document.getElementById('btn-fav-header-setting');
const favHeaderPref = localStorage.getItem('ailu_fav_header') !== '0';
app.fn.applyFavHeader(favHeaderPref);
if (btnFavHeaderSetting) {
    btnFavHeaderSetting.classList.toggle('active', favHeaderPref);
    btnFavHeaderSetting.addEventListener('click', () => {
      const next = !btnFavHeaderSetting.classList.contains('active');
      btnFavHeaderSetting.classList.toggle('active', next);
      localStorage.setItem('ailu_fav_header', next ? '1' : '0');
      app.fn.applyFavHeader(next);
    });
  }
const btnShowFavRecs = document.getElementById('btn-show-fav-recs');
const showFavRecs = localStorage.getItem('ailu_show_fav_recs') !== '0';
if (btnShowFavRecs) {
    btnShowFavRecs.classList.toggle('active', showFavRecs);
    btnShowFavRecs.addEventListener('click', () => {
      const next = !btnShowFavRecs.classList.contains('active');
      btnShowFavRecs.classList.toggle('active', next);
      localStorage.setItem('ailu_show_fav_recs', next ? '1' : '0');
      const recsSec = document.getElementById('favorites-recs-section');
      if (next) {
        if (app.vars.state.currentView === 'favorites') {
          app.fn.loadFavoritesRecommendations(false);
        }
      } else {
        if (recsSec) recsSec.classList.add('hidden');
      }
    });
  }
const btnShowTrackNumbers = document.getElementById('btn-show-track-numbers') || document.getElementById('btn-hide-track-numbers');
const hideTrackNumbersPref = localStorage.getItem('ailu_hide_track_numbers') === '1';
app.fn.applyHideTrackNumbers(hideTrackNumbersPref);
if (btnShowTrackNumbers) {
    btnShowTrackNumbers.classList.toggle('active', !hideTrackNumbersPref);
    btnShowTrackNumbers.addEventListener('click', () => {
      const nextShow = !btnShowTrackNumbers.classList.contains('active');
      btnShowTrackNumbers.classList.toggle('active', nextShow);
      const hide = !nextShow;
      localStorage.setItem('ailu_hide_track_numbers', hide ? '1' : '0');
      app.fn.applyHideTrackNumbers(hide);
    });
  }
const btnNoHandCursor = document.getElementById('btn-no-hand-cursor');
const noHand = localStorage.getItem('ailu_no_hand_cursor') !== '0';
app.fn.applyNoHandCursor(noHand);
if (btnNoHandCursor) {
    btnNoHandCursor.classList.toggle('active', noHand);
    btnNoHandCursor.addEventListener('click', () => {
      const next = !btnNoHandCursor.classList.contains('active');
      btnNoHandCursor.classList.toggle('active', next);
      localStorage.setItem('ailu_no_hand_cursor', next ? '1' : '0');
      app.fn.applyNoHandCursor(next);
    });
  }
const btnHighlightButtons = document.getElementById('btn-highlight-buttons');
const initialHighlightButtons = localStorage.getItem('ailu_highlight_buttons') !== '0';
app.fn.applyHighlightButtons(initialHighlightButtons);
if (btnHighlightButtons) {
    btnHighlightButtons.classList.toggle('active', initialHighlightButtons);
    btnHighlightButtons.addEventListener('click', () => {
      const next = !btnHighlightButtons.classList.contains('active');
      btnHighlightButtons.classList.toggle('active', next);
      localStorage.setItem('ailu_highlight_buttons', next ? '1' : '0');
      app.fn.applyHighlightButtons(next);
    });
  }
app.vars.AILU_APP_ICONS = [
    { id: '01-default.svg', label: 'Default' },
    { id: '02-editor.svg', label: 'Editor' },
    { id: '03-orbit.svg', label: 'Orbit' },
    { id: '04-vinyl.svg', label: 'Vinyl' },
    { id: '06-cosmos.svg', label: 'Cosmos' },
    { id: '07-aurora.svg', label: 'Aurora' },
    { id: '08-sunset.svg', label: 'Sunset' },
    { id: '09-amethyst.svg', label: 'Amethyst' },
    { id: '10-y2k-disc.svg', label: 'Y2K Disc' },
    { id: '11-cassette.svg', label: 'Cassette' },
    { id: '12-invincible.svg', label: 'Invincible' },
    { id: '13-blueprint.svg', label: 'Blueprint' },
    { id: '14-galaxy.svg', label: 'Galaxy' },
    { id: '15-opal.svg', label: 'Opal' },
    { id: '16-chrome.svg', label: 'Chrome' },
    { id: '17-eclipse.svg', label: 'Eclipse' },
    { id: '18-nebula.svg', label: 'Nebula' },
    { id: '19-horizon.svg', label: 'Horizon' },
    { id: '20-halloween.svg', label: 'Halloween 2026' }
  ];
app.vars.audioEditorObserver = null;
app.vars.audioEditorMaintTimer = null;
if (app.vars.el.playbar) app.fn.enhanceSliders(app.vars.el.playbar);
let _deferredAppearanceDomDone = false;
const runDeferredAppearanceDom = () => {
  if (_deferredAppearanceDomDone) return;
  _deferredAppearanceDomDone = true;
  app.fn.ensureCoverBgSettingsDOM();
  app.fn.initAppIconPicker();
  app.fn.enhanceSliders();
};
app.fn.ensureAppearanceSettingsReady = runDeferredAppearanceDom;
const _scheduleAppIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 180));
_scheduleAppIdle(runDeferredAppearanceDom, { timeout: 350 });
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
    app.fn.watchSliderValue(input, sync);
    sync();
  })();
app.vars.btnWavyProgress = document.getElementById('btn-wavy-progress');
app.vars.btnProgressKnob = document.getElementById('btn-progress-knob');
app.vars.btnProgressBg = document.getElementById('btn-progress-bg');
app.vars.COVER_PX = 70;
app.vars.CANVAS_PX = 120;
app.vars.RING_GAP = 5;
app.vars.RING_W = 2.4;
app.vars.m3cCoverAnim = null;
app.vars.m3cRateTweenRaf = 0;
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) app.fn.applyM3Cover();
    app.fn.updateCoverAnimVisibility();
  });
const btnEcoMode = document.getElementById('btn-eco-mode');
if (btnEcoMode) {
    const initEco = localStorage.getItem('ailu_perf_mode') === '1' || document.body.classList.contains('perf');
    if (initEco) app.fn.applyPerfMode(true);
    btnEcoMode.addEventListener('click', () => {
      const nextPerf = !document.body.classList.contains('perf');
      app.fn.applyPerfMode(nextPerf);
      try { localStorage.setItem('ailu_perf_mode', nextPerf ? '1' : '0'); } catch (_) {}
      if (typeof app.vars.showToast === 'function') {
        app.vars.showToast(nextPerf ? 'Eco Mode Enabled (Battery Saver)' : 'Liquid Glass Enabled (Full Visuals)', 'info', 1600);
      }
    });
  }
const btnBarWave = document.getElementById('btn-bar-wave');
const barWaveOn = localStorage.getItem('ailu_bar_wave') === '1';
app.fn.applyBarWave(barWaveOn);
if (btnBarWave) {
    btnBarWave.classList.toggle('active', barWaveOn);
    btnBarWave.addEventListener('click', () => {
      const next = !btnBarWave.classList.contains('active');
      btnBarWave.classList.toggle('active', next);
      localStorage.setItem('ailu_bar_wave', next ? '1' : '0');
      app.fn.syncVizSettingsCache();
      app.fn.applyBarWave(next);
      if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
      if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) {
        app.vars.audioEngine.setAnalyserEnabled(app.fn.isAnyVisualizerNeeded());
      }
      if (app.vars.state.isPlaying) {
        app.fn.startVisualizers();
      }
    });
  }
const btnNpViz = document.getElementById('btn-np-viz');
const npVizOn = localStorage.getItem('ailu_np_viz') !== '0';
document.body.classList.toggle('np-viz-on', npVizOn);
if (app.vars.el.rightPanel && !app.vars.el.rightPanel._hasNpVizScroll) {
    app.vars.el.rightPanel._hasNpVizScroll = true;
    app.vars.el.rightPanel.addEventListener('scroll', () => {
      const c = document.getElementById('np-visualizer-canvas');
      if (c && app.vars.el.rightPanel) c.style.transform = `translate3d(0, ${app.vars.el.rightPanel.scrollTop}px, 0)`;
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
      app.fn.syncVizSettingsCache();
      if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
      if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) {
        app.vars.audioEngine.setAnalyserEnabled(app.fn.isAnyVisualizerNeeded());
      }
      if (app.vars.state.isPlaying) {
        app.fn.startVisualizers();
      }
    });
  }
app.vars.barVizPosGroup = document.getElementById('bar-viz-pos-group');
const initialBarVizPos = localStorage.getItem('ailu_bar_viz_pos') || 'behind';
app.fn.applyBarVizPos(initialBarVizPos);
if (app.vars.barVizPosGroup) {
    app.vars.barVizPosGroup.querySelectorAll('.theme-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const pos = btn.getAttribute('data-bar-viz-pos') || 'behind';
        localStorage.setItem('ailu_bar_viz_pos', pos);
        app.fn.applyBarVizPos(pos);
      });
    });
  }
app.vars.sliderBarVizOpacity = document.getElementById('slider-bar-viz-opacity');
app.vars.valBarVizOpacity = document.getElementById('val-bar-viz-opacity');
const initialBarVizOpacity = localStorage.getItem('ailu_bar_viz_opacity') || '22';
app.fn.applyBarVizOpacity(initialBarVizOpacity);
if (app.vars.sliderBarVizOpacity) {
    const onOpInput = (e) => {
      const v = e.target.value;
      localStorage.setItem('ailu_bar_viz_opacity', v);
      app.fn.applyBarVizOpacity(v);
    };
    app.vars.sliderBarVizOpacity.addEventListener('input', onOpInput);
    app.vars.sliderBarVizOpacity.addEventListener('change', onOpInput);
  }
app.vars.vizStyleDrop = document.getElementById('viz-style-dropdown');
app.vars.tvkVizStyleDrop = document.getElementById('tvk-viz-style-dropdown');
if (app.vars.tvkVizStyleDrop && !document.getElementById('tvk-viz-style-m3-dropdown')) {
    app.vars.tvkVizStyleDrop.style.display = 'none';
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
    app.vars.tvkVizStyleDrop.parentNode.insertBefore(m3, app.vars.tvkVizStyleDrop.nextSibling);
  }
if (app.vars.vizStyleDrop) app.vars.vizStyleDrop.addEventListener('change', app.fn.onVizStyleChange);
if (app.vars.tvkVizStyleDrop) app.vars.tvkVizStyleDrop.addEventListener('change', app.fn.onVizStyleChange);
app.fn.setupSortDropdown('viz-style-m3-dropdown', 'viz-style-m3-trigger', 'viz-style-m3-menu', 'viz-style-m3-label', app.vars.vizStyleDrop);
app.fn.setupSortDropdown('tvk-viz-style-m3-dropdown', 'tvk-viz-style-m3-trigger', 'tvk-viz-style-m3-menu', 'tvk-viz-style-m3-label', app.vars.tvkVizStyleDrop);
app.fn.syncVizStyleUI();
const toggleM3Cover = document.getElementById('toggle-m3-cover');
if (toggleM3Cover) {
    const saved = localStorage.getItem('ailu_m3_cover');
    const isM3On = saved !== '0';
    toggleM3Cover.classList.toggle('active', isM3On);
    toggleM3Cover.addEventListener('click', () => {
      const next = !toggleM3Cover.classList.contains('active');
      toggleM3Cover.classList.toggle('active', next);
      localStorage.setItem('ailu_m3_cover', next ? '1' : '0');
      app.fn.applyM3Cover();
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
      if (typeof app.fn.m3cStart === 'function') app.fn.m3cStart();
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
app.fn.updateTvkVisualizerSetting(localStorage.getItem('ailu_tvk_visualizer') !== 'false');
app.fn.updateTvkVisualizerLyricsSetting(localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false');
app.fn.updateTvkVisualizerOpacity(parseInt(localStorage.getItem('ailu_tvk_visualizer_opacity') || '85', 10));
app.vars.isDisableAnimations = localStorage.getItem('ailu_disable_animations') === '1' || localStorage.getItem('ailu_perf_mode') === '1';
window.setDisableAnimations = app.fn.setDisableAnimations;
window.ensureDisableAnimationsDOM = app.fn.ensureDisableAnimationsDOM;
if (window.electronAPI && typeof window.electronAPI.getSmoothWheelScrolling === 'function') {
    window.electronAPI.getSmoothWheelScrolling().then((enabled) => {
      try { localStorage.setItem('ailu_smooth_wheel_scrolling', enabled ? '1' : '0'); } catch (_) {}
    }).catch(() => {});
  }
app.fn.setDisableAnimations(app.vars.isDisableAnimations, false);
const btnPerfMode = document.getElementById('btn-perf-mode');
if (btnPerfMode) {
    btnPerfMode.addEventListener('click', () => {
      const next = !btnPerfMode.classList.contains('active');
      app.fn.setDisableAnimations(next);
    });
  }
if (app.vars.btnWavyProgress) {
    app.vars.btnWavyProgress.addEventListener('click', () => {
      const isWavy = localStorage.getItem('ailu_wavy_progress') !== 'false';
      const next = !isWavy;
      localStorage.setItem('ailu_wavy_progress', next ? 'true' : 'false');
      app.fn.updateWavyProgressUI();
      app.vars.hasDrawnPausedFrame = false;
    });
  }
if (app.vars.btnProgressKnob) {
    app.vars.btnProgressKnob.addEventListener('click', () => {
      const isKnob = localStorage.getItem('ailu_progress_knob') === 'true';
      const next = !isKnob;
      localStorage.setItem('ailu_progress_knob', next ? 'true' : 'false');
      app.fn.updateProgressKnobUI();
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId && typeof app.fn.startVisualizers === 'function') app.fn.startVisualizers();
    });
  }
if (app.vars.btnProgressBg) {
    app.vars.btnProgressBg.addEventListener('click', () => {
      const isBg = localStorage.getItem('ailu_progress_bg') !== 'false';
      const next = !isBg;
      localStorage.setItem('ailu_progress_bg', next ? 'true' : 'false');
      app.fn.updateProgressBgUI();
      app.vars.hasDrawnPausedFrame = false;
      if (!app.vars.animationFrameId && typeof app.fn.startVisualizers === 'function') app.fn.startVisualizers();
    });
  }
app.fn.updateWavyProgressUI();
app.fn.updateProgressKnobUI();
app.fn.updateProgressBgUI();
const btnTrayOnClose = document.getElementById('btn-tray-on-close');
const storedTrayOnClose = localStorage.getItem('ailu_tray_on_close');
const savedTrayOnClose = storedTrayOnClose !== null
    ? storedTrayOnClose === 'true'
    : /Windows|Mac/.test(navigator.userAgent);
if (btnTrayOnClose) {
    btnTrayOnClose.classList.toggle('active', savedTrayOnClose);
    btnTrayOnClose.addEventListener('click', () => {
      const next = !btnTrayOnClose.classList.contains('active');
      btnTrayOnClose.classList.toggle('active', next);
      localStorage.setItem('ailu_tray_on_close', next ? 'true' : 'false');
      if (window.electronAPI && window.electronAPI.setTrayOnClose) {
        window.electronAPI.setTrayOnClose(next);
      }
    });
  }
if (window.electronAPI && window.electronAPI.setTrayOnClose) {
    window.electronAPI.setTrayOnClose(savedTrayOnClose);
  }
const btnMultiInstance = document.getElementById('btn-multi-instance');
if (btnMultiInstance && window.electronAPI && window.electronAPI.getMultiInstance) {
    window.electronAPI.getMultiInstance().then((on) => btnMultiInstance.classList.toggle('active', !!on));
    btnMultiInstance.addEventListener('click', () => {
      const next = !btnMultiInstance.classList.contains('active');
      btnMultiInstance.classList.toggle('active', next);
      window.electronAPI.setMultiInstance(next);
      app.vars.showToast(next ? 'Multiple instances will be allowed after restart' : 'Single instance mode after restart', 'info');
    });
  }
const btnGlobalShortcuts = document.getElementById('btn-global-shortcuts');
if (btnGlobalShortcuts && window.electronAPI && window.electronAPI.getGlobalShortcuts) {
    window.electronAPI.getGlobalShortcuts().then((on) => btnGlobalShortcuts.classList.toggle('active', !!on));
    btnGlobalShortcuts.addEventListener('click', () => {
      const next = !btnGlobalShortcuts.classList.contains('active');
      btnGlobalShortcuts.classList.toggle('active', next);
      window.electronAPI.setGlobalShortcuts(next);
    });
  }
}
