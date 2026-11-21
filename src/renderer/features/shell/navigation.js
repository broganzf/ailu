import { app } from '../../runtime/app-context.js';

// Module-private state
let bufferingDebounceTimer;
let loadingDelayTimer;

function invalidateNavCoordsCache() {
  app.vars.navItemCoordsCache.clear();
}

function solveCubicBezier(p1x, p1y, p2x, p2y, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const inv = 1 - t;
    const curX = 3 * inv * inv * t * p1x + 3 * inv * t * t * p2x + t * t * t;
    const dx = 3 * inv * inv * p1x + 6 * inv * t * (p2x - p1x) + 3 * t * t * (1 - p2x);
    if (Math.abs(curX - x) < 1e-5 || Math.abs(dx) < 1e-5) break;
    t -= (curX - x) / dx;
  }
  t = Math.max(0, Math.min(1, t));
  const inv = 1 - t;
  return 3 * inv * inv * t * p1y + 3 * inv * t * t * p2y + t * t * t;
}

function getNavItemOffsetInSidebar(btn, nav) {
  if (!btn || !nav) return { top: 0, height: 48 };
  const cached = app.vars.navItemCoordsCache.get(btn);
  if (cached) return cached;

  const ind = btn.querySelector('.nav-indicator') || btn;
  let y = 0;
  let cur = ind;
  while (cur && cur !== nav && cur !== document.body) {
    y += cur.offsetTop || 0;
    cur = cur.offsetParent;
  }
  const h = ind.offsetHeight || btn.offsetHeight || 48;
  const res = { top: y, height: h };
  app.vars.navItemCoordsCache.set(btn, res);
  return res;
}

function moveNavIndicator(targetBtn, animate = true) {
  const indicator = document.getElementById('nav-active-indicator');
  const nav = document.querySelector('.sidebar-nav');
  if (!indicator || !nav) return;

  const allNavItems = typeof app.fn.getCachedSidebarNavItems === 'function' ? app.fn.getCachedSidebarNavItems() : nav.querySelectorAll('.nav-item');
  for (let i = 0; i < allNavItems.length; i++) {
    const b = allNavItems[i];
    if (b !== targetBtn && b.classList.contains('indicator-arrived')) {
      b.classList.remove('indicator-arrived');
    }
  }

  if (app.vars.navIndicatorAnimId) {
    cancelAnimationFrame(app.vars.navIndicatorAnimId);
    app.vars.navIndicatorAnimId = 0;
  }

  const isReduced = !animate || document.body.classList.contains('perf') || document.documentElement.classList.contains('force-reduced-motion');

  if (!targetBtn || targetBtn.id === 'nav-discover' || targetBtn.classList.contains('nav-collapsed') || targetBtn.hidden || targetBtn.style.display === 'none' || !targetBtn.isConnected) {
    indicator.classList.add('is-hidden');
    targetBtn?.classList.add('indicator-arrived');
    return;
  }

  indicator.classList.remove('is-hidden');
  const box = getNavItemOffsetInSidebar(targetBtn, nav);
  const destTop = box.top;
  const destH = Math.max(44, box.height || 48);
  const destBot = destTop + destH;

  if (isReduced || app.vars.navIndicatorCurTop === null || app.vars.navIndicatorCurBot === null) {
    app.vars.navIndicatorCurTop = destTop;
    app.vars.navIndicatorCurBot = destBot;
    indicator.style.transform = `translate3d(0, ${destTop.toFixed(2)}px, 0)`;
    indicator.style.height = `${destH.toFixed(2)}px`;
    targetBtn.classList.add('indicator-arrived');
    return;
  }

  const startTop = app.vars.navIndicatorCurTop;
  const startBot = app.vars.navIndicatorCurBot;
  const dist = Math.abs(destTop - startTop);
  if (dist < 1.5) {
    app.vars.navIndicatorCurTop = destTop;
    app.vars.navIndicatorCurBot = destBot;
    indicator.style.transform = `translate3d(0, ${destTop.toFixed(2)}px, 0)`;
    indicator.style.height = `${destH.toFixed(2)}px`;
    targetBtn.classList.add('indicator-arrived');
    return;
  }

  const movingDown = destTop > startTop;
  const totalDur = Math.min(390, Math.max(310, 290 + Math.min(dist, 240) * 0.38));
  const maxPillH = Math.min(112, destH + Math.max(34, dist * 0.58));
  const startTime = performance.now();
  let arrivedSet = false;

  const step = (now) => {
    const rawT = Math.min(1, (now - startTime) / totalDur);
    const kLead = solveCubicBezier(0.2, 0.92, 0.28, 1, rawT);
    const kTrail = solveCubicBezier(0.46, 0.04, 0.24, 1, rawT);

    if (movingDown) {
      const bot = startBot + (destBot - startBot) * kLead;
      const rawTop = startTop + (destTop - startTop) * kTrail;
      app.vars.navIndicatorCurBot = bot;
      app.vars.navIndicatorCurTop = Math.min(bot - destH, Math.max(rawTop, bot - maxPillH));
    } else {
      const top = startTop + (destTop - startTop) * kLead;
      const rawBot = startBot + (destBot - startBot) * kTrail;
      app.vars.navIndicatorCurTop = top;
      app.vars.navIndicatorCurBot = Math.max(top + destH, Math.min(rawBot, top + maxPillH));
    }

    const curH = Math.max(destH, app.vars.navIndicatorCurBot - app.vars.navIndicatorCurTop);
    indicator.style.transform = `translate3d(0, ${app.vars.navIndicatorCurTop.toFixed(2)}px, 0)`;
    indicator.style.height = `${curH.toFixed(2)}px`;

    if (!arrivedSet && rawT >= 0.45) {
      arrivedSet = true;
      targetBtn.classList.add('indicator-arrived');
    }

    if (rawT < 1) {
      app.vars.navIndicatorAnimId = requestAnimationFrame(step);
    } else {
      app.vars.navIndicatorAnimId = 0;
      app.vars.navIndicatorCurTop = destTop;
      app.vars.navIndicatorCurBot = destBot;
      indicator.style.transform = `translate3d(0, ${destTop.toFixed(2)}px, 0)`;
      indicator.style.height = `${destH.toFixed(2)}px`;
      targetBtn.classList.add('indicator-arrived');
    }
  };
  app.vars.navIndicatorAnimId = requestAnimationFrame(step);
}

let _navIndicatorRafId = 0;

function updateNavIndicator(animate) {
  invalidateNavCoordsCache();
  if (!animate) {
    if (_navIndicatorRafId) return;
    _navIndicatorRafId = requestAnimationFrame(() => {
      _navIndicatorRafId = 0;
      if (typeof app.fn.refreshStacks === 'function') app.fn.refreshStacks();
      const active = document.querySelector('.sidebar-nav .nav-item.active');
      moveNavIndicator(active, false);
    });
    return;
  }
  if (_navIndicatorRafId) {
    cancelAnimationFrame(_navIndicatorRafId);
    _navIndicatorRafId = 0;
  }
  app.fn.refreshStacks();
  const active = document.querySelector('.sidebar-nav .nav-item.active');
  moveNavIndicator(active, animate);
}

function setPlayPauseState(playing, animate = true) {
    if (typeof app.fn.setCoverRotationRate === 'function') app.fn.setCoverRotationRate(playing);
    const btn = app.vars.el.btnPlayPause;
    const tvkBtn = document.getElementById('btn-tvk-play');

    if (animate) {
      const tvkPlay = document.getElementById('tvk-play-icon');
      const tvkPause = document.getElementById('tvk-pause-icon');
      if (tvkPlay && tvkPlay.getAnimations) {
        try { tvkPlay.getAnimations().forEach(a => a.cancel()); } catch (e) {}
      }
      if (tvkPause && tvkPause.getAnimations) {
        try { tvkPause.getAnimations().forEach(a => a.cancel()); } catch (e) {}
      }
      if (app.vars.el.playIcon && app.vars.el.playIcon.getAnimations) {
        try { app.vars.el.playIcon.getAnimations().forEach(a => a.cancel()); } catch (e) {}
      }
      if (app.vars.el.pauseIcon && app.vars.el.pauseIcon.getAnimations) {
        try { app.vars.el.pauseIcon.getAnimations().forEach(a => a.cancel()); } catch (e) {}
      }
    }

    if (tvkBtn) {
      if (tvkBtn._morphAnim) {
        try { tvkBtn._morphAnim.cancel(); } catch (e) {}
        tvkBtn._morphAnim = null;
      }
      tvkBtn.classList.toggle('playing', !!playing);
    }

    if (!btn) return;
    if (btn._morphAnim) {
      try { btn._morphAnim.cancel(); } catch (e) {}
      btn._morphAnim = null;
    }
    btn.classList.toggle('playing', !!playing);
  }

function updatePlayPauseButton(isPlaying, isBuffering = false) {
    const actuallyPlaying = app.vars.isPauseFading ? false : !!(isPlaying !== undefined ? isPlaying : (app.vars.state.isPlaying || (app.vars.el.nativeAudio && !app.vars.el.nativeAudio.paused && !app.vars.el.nativeAudio.ended)));
    const btn = app.vars.el.btnPlayPause;
    const tvkBtn = document.getElementById('btn-tvk-play');
    const miniBtn = document.getElementById('btn-mini-play');
    const playButtons = [btn, tvkBtn, miniBtn].filter(Boolean);

    if (bufferingDebounceTimer) {
      clearTimeout(bufferingDebounceTimer);
      bufferingDebounceTimer = null;
    }

    const pbSpinner = document.getElementById('playbar-spinner');
    const tvkSpinner = document.getElementById('tvk-play-spinner');
    if (pbSpinner) pbSpinner.classList.add('hidden');
    if (tvkSpinner) tvkSpinner.classList.add('hidden');

    const loading = Boolean(isBuffering || app.vars.state.isLoadingTrack);
    if (loading) {
      setPlayPauseState(true, true);
      if (!loadingDelayTimer) {
        loadingDelayTimer = setTimeout(() => {
          loadingDelayTimer = null;
          if (Boolean(isBuffering || app.vars.state.isLoadingTrack)) {
            playButtons.forEach(b => {
              b.classList.remove('buffering');
              b.classList.add('is-loading');
            });
          }
        }, 500);
      }
    } else {
      if (loadingDelayTimer) {
        clearTimeout(loadingDelayTimer);
        loadingDelayTimer = null;
      }
      playButtons.forEach(b => {
        b.classList.remove('buffering');
        b.classList.remove('is-loading');
      });
      setPlayPauseState(actuallyPlaying, true);
    }
  }

function formatDuration(sec) {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

function formatPlaylistDuration(sec) {
    if (!sec || isNaN(sec) || sec <= 0) return '';
    const lang = (localStorage.getItem('ailu_ui_lang') || localStorage.getItem('ailu_lang') || (typeof app.vars.state !== 'undefined' && app.vars.state.lang) || 'en').toLowerCase();
    const isRu = lang === 'ru';
    const isUk = lang === 'uk';

    const totalMin = Math.round(sec / 60);
    const days = Math.floor(sec / 86400);
    const hours = Math.floor((sec % 86400) / 3600);
    const mins = Math.round((sec % 3600) / 60);

    if (days > 0) {
      if (isRu) return `${days} дн. ${hours > 0 ? hours + ' ч.' : ''}`.trim();
      if (isUk) return `${days} дн. ${hours > 0 ? hours + ' год.' : ''}`.trim();
      return `${days} d ${hours > 0 ? hours + ' hr' : ''}`.trim();
    }
    if (hours > 0) {
      if (isRu) return `${hours} ч. ${mins > 0 ? mins + ' мин.' : ''}`.trim();
      if (isUk) return `${hours} год. ${mins > 0 ? mins + ' хв.' : ''}`.trim();
      return `${hours} hr ${mins > 0 ? mins + ' min' : ''}`.trim();
    }
    const m = Math.max(1, totalMin);
    if (isRu) return `${m} мин.`;
    if (isUk) return `${m} хв.`;
    return `${m} min`;
  }

function goHome() {
    if (typeof window.closeSpHomeCategory === 'function') window.closeSpHomeCategory();
    app.fn.restoreDiscoverHomeState(true);
    app.fn.switchView('discover');
  }

function bindCoverHoldZoom(wrapEl) {
  if (!wrapEl || wrapEl._holdZoomBound) return;
  wrapEl._holdZoomBound = true;
  let holdTimer = null, isZooming = false;
  const getImg = () => wrapEl.tagName === 'IMG' ? wrapEl : wrapEl.querySelector('img');
  const updateOrigin = (e) => {
    const img = getImg();
    if (!img) return;
    const r = wrapEl.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / (r.width || 1)) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / (r.height || 1)) * 100));
    img.style.transformOrigin = x + '% ' + y + '%';
    img.style.transform = 'scale(2.35)';
  };
  wrapEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    wrapEl._zoomedFlag = false;
    holdTimer = setTimeout(() => {
      const img = getImg();
      if (!img) return;
      isZooming = true;
      wrapEl._zoomedFlag = true;
      try { wrapEl.setPointerCapture(e.pointerId); } catch (_) {}
      img.style.transition = document.body.classList.contains('perf') ? 'none' : 'transform 180ms cubic-bezier(0.2, 0, 0, 1)';
      updateOrigin(e);
    }, 320);
  });
  wrapEl.addEventListener('pointermove', (e) => { if (isZooming) updateOrigin(e); });
  const endZoom = (e) => {
    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    if (isZooming) {
      isZooming = false;
      try { wrapEl.releasePointerCapture(e.pointerId); } catch (_) {}
      const img = getImg();
      if (img) {
        img.style.transition = document.body.classList.contains('perf') ? 'none' : 'transform 220ms cubic-bezier(0.2, 0, 0, 1)';
        img.style.transform = '';
      }
      setTimeout(() => { wrapEl._zoomedFlag = false; }, 80);
    }
  };
  wrapEl.addEventListener('pointerup', endZoom);
  wrapEl.addEventListener('pointercancel', endZoom);
  wrapEl.addEventListener('click', (e) => {
    if (wrapEl._zoomedFlag) { e.preventDefault(); e.stopImmediatePropagation(); wrapEl._zoomedFlag = false; }
  }, true);
}

function setPlatform(platform, triggerSearch = true) {
    if (platform === 'youtube' && localStorage.getItem('ailu_show_yt_platform') !== '1') {
      platform = 'ytmusic';
    }
    if (!['youtube', 'ytmusic', 'soundcloud'].includes(platform)) platform = 'ytmusic';
    app.vars.state.platform = platform;
    localStorage.setItem('ailu_platform', platform);

    if (app.vars.el.platformYt) app.vars.el.platformYt.classList.toggle('active', platform === 'youtube');
    if (app.vars.el.platformYtm) app.vars.el.platformYtm.classList.toggle('active', platform === 'ytmusic');
    if (app.vars.el.platformSc) app.vars.el.platformSc.classList.toggle('active', platform === 'soundcloud');

    const select = document.getElementById('select-engine-api');
    if (select) select.value = platform;
    const label = document.getElementById('engine-api-label');
    const nameMap = { youtube: 'YouTube', ytmusic: 'YouTube Music', soundcloud: 'SoundCloud' };
    const platformSvgs = {
      youtube: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>',
      ytmusic: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-2-12.5v9l6-4.5-6-4.5z"/></svg>',
      soundcloud: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;"><path d="M11.5 14.5c0 .28-.22.5-.5.5s-.5-.22-.5-.5v-4c0-.28.22-.5.5-.5s.5.22.5.5v4zm-2 0c0 .28-.22.5-.5.5s-.5-.22-.5-.5v-3c0-.28.22-.5.5-.5s.5.22.5.5v3zm-2 0c0 .28-.22.5-.5.5s-.5-.22-.5-.5v-2c0-.28.22-.5.5-.5s.5.22.5.5v2zm-2 0c0 .28-.22.5-.5.5s-.5-.22-.5-.5v-1c0-.28.22-.5.5-.5s.5.22.5.5v1zm14.5-.5c0 1.93-1.57 3.5-3.5 3.5H13V9.1c.7-.6 1.6-1.1 2.6-1.1 2.2 0 4.1 1.6 4.4 3.8.3-.2.7-.3 1-.3 1.4 0 2.5 1.1 2.5 2.5z"/></svg>'
    };
    if (label) {
      label.style.display = 'inline-flex';
      label.style.alignItems = 'center';
      label.style.gap = '8px';
      label.innerHTML = `${platformSvgs[platform] || ''}<span>${nameMap[platform] || 'YouTube'}</span>`;
    }
    const menu = document.getElementById('engine-api-menu');
    if (menu) {
      menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        const val = opt.dataset.value;
        opt.style.display = 'flex';
        opt.style.alignItems = 'center';
        opt.style.gap = '8px';
        opt.innerHTML = `${platformSvgs[val] || ''}<span>${nameMap[val] || opt.textContent}</span>`;
        opt.classList.toggle('selected', val === platform);
      });
    }

    if (triggerSearch && app.vars.el.searchInput && app.vars.el.searchInput.value.trim()) {
      app.fn.performSearch(app.vars.el.searchInput.value);
    }
  }

export function register() {
  app.vars.navItemCoordsCache = app.vars.navItemCoordsCache || new Map();
  app.fn.updateNavIndicator = updateNavIndicator;
  app.fn.setPlayPauseState = setPlayPauseState;
  app.fn.updatePlayPauseButton = updatePlayPauseButton;
  app.fn.formatDuration = formatDuration;
  app.fn.formatPlaylistDuration = formatPlaylistDuration;
  app.fn.goHome = goHome;
  app.fn.bindCoverHoldZoom = bindCoverHoldZoom;
  app.fn.setPlatform = setPlatform;
}

export async function init() {
window.invalidateNavCoordsCache = invalidateNavCoordsCache;
window.addEventListener('resize', () => {
    invalidateNavCoordsCache();
    updateNavIndicator(false);
  });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => {
    invalidateNavCoordsCache();
    updateNavIndicator(false);
  });
const sidebarNavElem = document.querySelector('.sidebar-nav');
if (sidebarNavElem) {
    new ResizeObserver(() => {
      invalidateNavCoordsCache();
      if (!app.vars.navIndicatorAnimId) updateNavIndicator(false);
    }).observe(sidebarNavElem);
  }
bufferingDebounceTimer = null;
loadingDelayTimer = null;
setPlayPauseState(false, false);
if (app.vars.el.btnResetVfx) {
    app.vars.el.btnResetVfx.addEventListener('click', () => {
      app.vars.state.vfx = { ...app.vars.defaultVfx };
      localStorage.setItem('devsize_vfx', JSON.stringify(app.vars.state.vfx));
      app.fn.applyVisualEffects();
    });
  }
if (window.electronAPI) {
    if (app.vars.el.btnMinimize) app.vars.el.btnMinimize.addEventListener('click', () => window.electronAPI.minimizeWindow());
    if (app.vars.el.btnMaximize) app.vars.el.btnMaximize.addEventListener('click', () => window.electronAPI.maximizeWindow());
    if (app.vars.el.btnClose) app.vars.el.btnClose.addEventListener('click', () => window.electronAPI.closeWindow());
    const btnTopMin = document.getElementById('btn-top-minimize');
    const btnTopMax = document.getElementById('btn-top-maximize');
    const btnTopClose = document.getElementById('btn-top-close');
    if (btnTopMin) btnTopMin.addEventListener('click', () => window.electronAPI.minimizeWindow());
    if (btnTopMax) btnTopMax.addEventListener('click', () => window.electronAPI.maximizeWindow());
    if (btnTopClose) btnTopClose.addEventListener('click', () => window.electronAPI.closeWindow());
  }
document.querySelectorAll('.app-logo').forEach(logo => {
    logo.style.cursor = 'pointer';
    logo.style.pointerEvents = 'auto';
    logo.addEventListener('click', () => {
      goHome();
    });
  });
const handleNavDiscoverClick = () => {
    goHome();
  };
const btnTopSearchHome = document.getElementById('btn-top-search-home');
if (btnTopSearchHome) {
    btnTopSearchHome.addEventListener('click', () => {
      goHome();
    });
  }
if (app.vars.el.navDiscover) {
    app.vars.el.navDiscover.addEventListener('click', () => {
      goHome();
    });
  }
document.querySelectorAll('.sidebar-nav .nav-item[data-view="discover"]').forEach(btn => {
    if (btn !== app.vars.el.navDiscover) {
      btn.addEventListener('click', () => {
        goHome();
      });
    }
  });
if (app.vars.el.navFavorites) app.vars.el.navFavorites.addEventListener('click', () => app.fn.switchView('favorites'));
if (app.vars.el.navAlbums) app.vars.el.navAlbums.addEventListener('click', () => app.fn.switchView('albums'));
if (app.vars.el.navLocal) app.vars.el.navLocal.addEventListener('click', () => app.fn.switchView('local'));
if (app.vars.el.navHistory) app.vars.el.navHistory.addEventListener('click', () => app.fn.switchView('history'));
if (app.vars.el.navQueue) app.vars.el.navQueue.addEventListener('click', () => app.fn.switchView('queue'));
if (app.vars.el.navSettings) app.vars.el.navSettings.addEventListener('click', () => app.fn.switchView('settings'));
app.fn.updateAlbumsCount();
const addLocalBtn = app.vars.el.btnAddLocal || app.vars.el.btnAddLocalFiles || document.getElementById('btn-add-local') || document.getElementById('btn-add-local-files');
if (addLocalBtn) addLocalBtn.addEventListener('click', () => app.fn.addLocalFiles());
const addLocalFolderBtn = app.vars.el.btnAddLocalFolder || document.getElementById('btn-add-local-folder');
if (addLocalFolderBtn) addLocalFolderBtn.addEventListener('click', () => app.fn.addLocalFolder());
const addLocalFilesEmptyBtn = app.vars.el.btnAddLocalFilesEmpty || document.getElementById('btn-add-local-files-empty');
if (addLocalFilesEmptyBtn) addLocalFilesEmptyBtn.addEventListener('click', () => app.fn.addLocalFiles());
const btnPlayLocal = app.vars.el.btnPlayLocal || document.getElementById('btn-play-local');
if (btnPlayLocal) {
    btnPlayLocal.addEventListener('click', () => {
      const tracks = app.fn.getLocalTracksArray();
      if (!tracks || !tracks.length) return;
      app.vars.state.isRadioQueue = false;
      app.vars.state.queueHistory = [];
      if (app.vars.state.isShuffle) {
        app.vars.state.isShuffle = false;
        localStorage.setItem('ailu_shuffle', '0');
        if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.remove('active');
      }
      app.fn.playTrack(tracks[0], tracks, 0, 'local');
    });
  }
const btnShuffleLocal = app.vars.el.btnShuffleLocal || document.getElementById('btn-shuffle-local');
if (btnShuffleLocal) {
    btnShuffleLocal.addEventListener('click', () => {
      const tracks = app.fn.getLocalTracksArray();
      if (!tracks || !tracks.length) return;
      const shuffled = [...tracks];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      app.vars.state.isRadioQueue = false;
      app.vars.state.queueHistory = [];
      if (!app.vars.state.isShuffle) {
        app.vars.state.isShuffle = true;
        localStorage.setItem('ailu_shuffle', '1');
        if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.add('active');
      }
      app.fn.playTrack(shuffled[0], shuffled, 0, 'local');
    });
  }
if (app.vars.el.btnAutoRemix) {
    app.vars.el.btnAutoRemix.addEventListener('click', () => {
      app.vars.state.isAutoRemix = !app.vars.state.isAutoRemix;
      app.vars.el.btnAutoRemix.classList.toggle('active', app.vars.state.isAutoRemix);
    });
  }
if (app.vars.el.btnSavePresetDialog) {
    app.vars.el.btnSavePresetDialog.addEventListener('click', () => {
      if (app.vars.el.newPresetName) app.vars.el.newPresetName.value = '';
      if (app.vars.el.savePresetModal) app.fn.openModal(app.vars.el.savePresetModal);
      if (app.vars.el.newPresetName) app.vars.el.newPresetName.focus();
    });
  }
if (app.vars.el.btnCancelPreset) {
    app.vars.el.btnCancelPreset.addEventListener('click', () => {
      if (app.vars.el.savePresetModal) app.fn.closeModal(app.vars.el.savePresetModal);
    });
  }
if (app.vars.el.btnConfirmSavePreset) {
    app.vars.el.btnConfirmSavePreset.addEventListener('click', () => {
      const name = app.vars.el.newPresetName ? app.vars.el.newPresetName.value : '';
      if (name.trim()) {
        app.fn.saveCustomPreset(name);
        if (app.vars.el.savePresetModal) app.fn.closeModal(app.vars.el.savePresetModal);
      }
    });
  }
if (app.vars.el.newPresetName) {
    app.vars.el.newPresetName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && app.vars.el.btnConfirmSavePreset) app.vars.el.btnConfirmSavePreset.click();
      if (e.key === 'Escape' && app.vars.el.btnCancelPreset) app.vars.el.btnCancelPreset.click();
    });
  }
if (app.vars.el.btnCancelRenamePreset) {
    app.vars.el.btnCancelRenamePreset.addEventListener('click', () => {
      if (app.vars.el.renamePresetModal) app.fn.closeModal(app.vars.el.renamePresetModal);
    });
  }
if (app.vars.el.btnConfirmRenamePreset) {
    app.vars.el.btnConfirmRenamePreset.addEventListener('click', () => {
      const name = app.vars.el.renamePresetName ? app.vars.el.renamePresetName.value : '';
      if (name.trim() && app.vars.state.presetToRenameId) {
        app.fn.renameCustomPreset(app.vars.state.presetToRenameId, name);
        if (app.vars.el.renamePresetModal) app.fn.closeModal(app.vars.el.renamePresetModal);
      }
    });
  }
if (app.vars.el.renamePresetName) {
    app.vars.el.renamePresetName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && app.vars.el.btnConfirmRenamePreset) app.vars.el.btnConfirmRenamePreset.click();
      if (e.key === 'Escape' && app.vars.el.btnCancelRenamePreset) app.vars.el.btnCancelRenamePreset.click();
    });
  }
const deletePresetModal = document.getElementById('delete-preset-modal');
const btnCancelDeletePreset = document.getElementById('btn-cancel-delete-preset');
const btnConfirmDeletePreset = document.getElementById('btn-confirm-delete-preset');
if (btnCancelDeletePreset) {
    btnCancelDeletePreset.addEventListener('click', () => {
      if (deletePresetModal) app.fn.closeModal(deletePresetModal);
    });
  }
if (btnConfirmDeletePreset) {
    btnConfirmDeletePreset.addEventListener('click', () => {
      if (app.vars.state.presetToDeleteId) {
        app.fn.deleteCustomPreset(app.vars.state.presetToDeleteId);
        app.vars.state.presetToDeleteId = null;
      }
      if (deletePresetModal) app.fn.closeModal(deletePresetModal);
    });
  }
if (app.vars.el.btnToggleLyricsPanel) {
    app.vars.el.btnToggleLyricsPanel.addEventListener('click', () => {
      app.vars.state.isRightPanelOpen = !app.vars.state.isRightPanelOpen;
      if (app.vars.el.rightPanel) app.vars.el.rightPanel.classList.toggle('hidden', !app.vars.state.isRightPanelOpen);
      app.vars.el.btnToggleLyricsPanel.classList.toggle('active', app.vars.state.isRightPanelOpen);
      if (app.vars.state.isRightPanelOpen) {
        if (typeof showRpControls === 'function') showRpControls();
        app.fn.updateLyricsPadding();
        app.vars.state.forceSnapLyrics = true;
        app.vars.state.forceLyricsScroll = true;
        app.vars.state.lastActiveLyricIdx = -1;
        if (app.vars.el.nativeAudio) app.fn.updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
        requestAnimationFrame(() => {
          app.fn.updateLyricsPadding();
          app.vars.state.forceSnapLyrics = true;
          app.vars.state.forceLyricsScroll = true;
          app.vars.state.lastActiveLyricIdx = -1;
          if (app.vars.el.nativeAudio) app.fn.updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
        });
      }
      setTimeout(app.fn.resizeCanvases, 150);
    });
  }
let showRpControls = null;
if (app.vars.el.rightPanel) {
    let rpHideTimer = null;
    let lastRpMoveTs = 0;
    showRpControls = () => {
      const now = performance.now();
      if (now - lastRpMoveTs < 220 && app.vars.el.rightPanel.classList.contains('rp-controls-visible')) return;
      lastRpMoveTs = now;
      app.vars.el.rightPanel.classList.add('rp-controls-visible');
      if (rpHideTimer) clearTimeout(rpHideTimer);
      rpHideTimer = setTimeout(() => {
        rpHideTimer = null;
        app.vars.el.rightPanel.classList.remove('rp-controls-visible');
      }, 1800);
    };
    app.vars.el.rightPanel.addEventListener('mouseenter', showRpControls, { passive: true });
    app.vars.el.rightPanel.addEventListener('pointermove', showRpControls, { passive: true });
    app.vars.el.rightPanel.addEventListener('mouseleave', () => {
      lastRpMoveTs = 0;
      if (rpHideTimer) clearTimeout(rpHideTimer);
      rpHideTimer = setTimeout(() => {
        rpHideTimer = null;
        app.vars.el.rightPanel.classList.remove('rp-controls-visible');
      }, 350);
    }, { passive: true });
  }
if (app.vars.el.btnCloseRightPanel) {
    app.vars.el.btnCloseRightPanel.addEventListener('click', () => {
      app.vars.state.isRightPanelOpen = false;
      if (app.vars.el.rightPanel) app.vars.el.rightPanel.classList.add('hidden');
      if (app.vars.el.btnToggleLyricsPanel) app.vars.el.btnToggleLyricsPanel.classList.remove('active');
      setTimeout(app.fn.resizeCanvases, 150);
    });
  }
if (app.vars.el.rightPanelFallback) {
    app.vars.el.rightPanelFallback.style.cursor = 'pointer';
    app.vars.el.rightPanelFallback.addEventListener('click', () => {
      if (!app.vars.state.currentTrack) {
        app.fn.startWaveIfIdle();
      }
    });
  }
if (app.vars.el.coverContainer) {
    app.vars.el.coverContainer.style.cursor = 'pointer';
    bindCoverHoldZoom(app.vars.el.coverContainer);
    app.vars.el.coverContainer.addEventListener('click', (e) => {
      if (app.vars.state.currentTrack && !app.vars.el.coverContainer._zoomedFlag) {
        app.fn.openTrackArtModal(app.vars.state.currentTrack);
      } else if (!app.vars.state.currentTrack) {
        if (e.target.closest('#btn-right-panel-art')) return;
        app.fn.startWaveIfIdle();
      }
    });
  }
const tvCoverEl = app.vars.el.tvCover || document.getElementById('tv-cover');
if (tvCoverEl) bindCoverHoldZoom(tvCoverEl);
const plDetailCoverEl = document.getElementById('playlist-detail-cover');
if (plDetailCoverEl) bindCoverHoldZoom(plDetailCoverEl);
const albDetailCoverEl = document.getElementById('album-detail-cover');
if (albDetailCoverEl) bindCoverHoldZoom(albDetailCoverEl);
(function initPanelResize() {
    const edge = document.getElementById('panel-resize-edge');
    const panel = app.vars.el.rightPanel || document.getElementById('right-panel');
    if (!edge || !panel) return;

    const savedWidth = localStorage.getItem('ailu_right_panel_width');
    if (savedWidth) {
      const w = parseInt(savedWidth, 10);
      if (w >= 260 && w <= 720) {
        panel.style.width = `${w}px`;
        panel.style.setProperty('--right-panel-width', `${w}px`);
      }
    }

    let startX = 0;
    let startW = 0;
    let pendingW = 0;
    let raf = 0;

    const limits = () => ({ min: 260, max: Math.min(720, window.innerWidth - 300) });

    edge.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      edge.setPointerCapture(e.pointerId);
      startX = e.clientX;
      startW = panel.getBoundingClientRect().width;
      pendingW = Math.round(startW);
      edge.classList.add('dragging');
      document.body.classList.add('is-resizing-panel');
      e.preventDefault();
    });

    edge.addEventListener('pointermove', (e) => {
      if (!edge.hasPointerCapture(e.pointerId)) return;
      const { min, max } = limits();
      pendingW = Math.max(min, Math.min(max, Math.round(startW + (startX - e.clientX))));
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          panel.style.width = `${pendingW}px`;
          panel.style.setProperty('--right-panel-width', `${pendingW}px`);
          app.fn.updateRightPanelTitleMarquee();
        });
      }
    });

    const stopDrag = (e) => {
      if (!edge.hasPointerCapture(e.pointerId)) return;
      try { edge.releasePointerCapture(e.pointerId); } catch (_) {}
      edge.classList.remove('dragging');
      document.body.classList.remove('is-resizing-panel');
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (pendingW >= 260 && pendingW <= 720) {
        localStorage.setItem('ailu_right_panel_width', pendingW.toString());
      }
      if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
      app.fn.updateRightPanelTitleMarquee();
    };

    edge.addEventListener('pointerup', stopDrag);
    edge.addEventListener('pointercancel', stopDrag);

    edge.addEventListener('dblclick', () => {
      panel.style.width = '340px';
      panel.style.setProperty('--right-panel-width', '340px');
      localStorage.setItem('ailu_right_panel_width', '340px');
      if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
      app.fn.updateRightPanelTitleMarquee();
    });
  })();
if (app.vars.el.searchInput) {
    let searchTypingPauseTimer = null;
    window.__ailuCancelTypingSearch = () => {
      if (searchTypingPauseTimer) {
        clearTimeout(searchTypingPauseTimer);
        searchTypingPauseTimer = null;
      }
    };

    app.vars.el.searchInput.addEventListener('input', (e) => {
      const val = e.target.value;
      if (searchTypingPauseTimer) {
        clearTimeout(searchTypingPauseTimer);
        searchTypingPauseTimer = null;
      }
      if (val && app.vars.el.searchClearBtn) {
        app.vars.el.searchClearBtn.classList.remove('hidden');
      } else if (app.vars.el.searchClearBtn) {
        app.vars.el.searchClearBtn.classList.add('hidden');
      }
      const trimmed = val.trim();
      if (!trimmed) {
        const searchShowing = Boolean(app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden'));
        if (searchShowing || app.vars.state.searchQuery) {
          app.fn.restoreDiscoverHomeState(true);
        }
        return;
      }
      if (trimmed.length >= 2 && !(typeof window.isSupportedMusicUrl === 'function' && window.isSupportedMusicUrl(trimmed))) {
        searchTypingPauseTimer = setTimeout(() => {
          searchTypingPauseTimer = null;
          if (app.vars.el.searchInput && app.vars.el.searchInput.value.trim() === trimmed) {
            app.fn.performSearch(trimmed, { fromTypingPause: true });
          }
        }, 480);
      }
    });

    app.vars.el.searchInput.addEventListener('paste', () => {
      setTimeout(() => {
        if (!app.vars.el.searchInput) return;
        const pasted = app.vars.el.searchInput.value.trim();
        if (pasted && typeof window.isSupportedMusicUrl === 'function' && window.isSupportedMusicUrl(pasted)) {
          if (searchTypingPauseTimer) { clearTimeout(searchTypingPauseTimer); searchTypingPauseTimer = null; }
          app.fn.performSearch(pasted);
        }
      }, 0);
    });

    app.vars.el.searchInput.addEventListener('keydown', (e) => {
      if (typeof window.handleSearchOmniboxKeydown === 'function' && window.handleSearchOmniboxKeydown(e)) {
        return;
      }
      if (e.key === 'Enter') {
        if (searchTypingPauseTimer) { clearTimeout(searchTypingPauseTimer); searchTypingPauseTimer = null; }
        const val = app.vars.el.searchInput.value.trim();
        if (val) app.fn.performSearch(val);
      } else if (e.key === 'Escape') {
        if (searchTypingPauseTimer) { clearTimeout(searchTypingPauseTimer); searchTypingPauseTimer = null; }
        app.fn.restoreDiscoverHomeState(true);
      }
    });
  }
if (app.vars.el.searchIconBtn) {
    app.vars.el.searchIconBtn.addEventListener('click', () => {
      const val = app.vars.el.searchInput ? app.vars.el.searchInput.value.trim() : '';
      if (val) app.fn.performSearch(val);
    });
  }
if (app.vars.el.searchClearBtn) {
    app.vars.el.searchClearBtn.addEventListener('click', () => {
      app.fn.restoreDiscoverHomeState(true);
    });
  }
const showYtPlatform = localStorage.getItem('ailu_show_yt_platform') === '1';
document.body.classList.toggle('show-yt-platform', showYtPlatform);
const savedPlatform = localStorage.getItem('ailu_platform') || 'ytmusic';
setPlatform(savedPlatform, false);
if (app.vars.el.platformYt) app.vars.el.platformYt.addEventListener('click', () => setPlatform('youtube'));
if (app.vars.el.platformYtm) app.vars.el.platformYtm.addEventListener('click', () => setPlatform('ytmusic'));
if (app.vars.el.platformSc) app.vars.el.platformSc.addEventListener('click', () => setPlatform('soundcloud'));
const engineApiDropdown = document.getElementById('engine-api-dropdown');
const engineApiTrigger = document.getElementById('engine-api-trigger');
const engineApiMenu = document.getElementById('engine-api-menu');
if (engineApiDropdown && engineApiTrigger && engineApiMenu) {
    engineApiTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      engineApiDropdown.classList.toggle('open');
    });

    engineApiMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {

        e.stopPropagation();
        const val = opt.dataset.value;
        setPlatform(val);
        engineApiDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      engineApiDropdown.classList.remove('open');
    });
  }
const btnShowYtPlatform = document.getElementById('btn-show-yt-platform');
if (btnShowYtPlatform) {
    btnShowYtPlatform.classList.toggle('active', showYtPlatform);
    btnShowYtPlatform.addEventListener('click', () => {
      const next = !btnShowYtPlatform.classList.contains('active');
      btnShowYtPlatform.classList.toggle('active', next);
      localStorage.setItem('ailu_show_yt_platform', next ? '1' : '0');
      document.body.classList.toggle('show-yt-platform', next);
      if (next) {
        app.vars.showToast('Warning: YouTube may return non-music videos and load slower than YouTube Music', 'warning', 5000);
      } else if (app.vars.state.platform === 'youtube') {
        setPlatform('ytmusic', false);
      }
      app.fn.updateEngineWidthVar();
      setTimeout(app.fn.updateEngineWidthVar, 350);
    });
  }
const btnCompactEngineBtns = document.getElementById('btn-compact-engine-btns');
const isCompactEngine = localStorage.getItem('ailu_compact_engine_btns') === '1';
document.body.classList.toggle('compact-engine-btns', isCompactEngine);
if (btnCompactEngineBtns) {
    btnCompactEngineBtns.classList.toggle('active', isCompactEngine);
    btnCompactEngineBtns.addEventListener('click', () => {
      const next = !btnCompactEngineBtns.classList.contains('active');
      btnCompactEngineBtns.classList.toggle('active', next);
      document.body.classList.toggle('compact-engine-btns', next);
      localStorage.setItem('ailu_compact_engine_btns', next ? '1' : '0');
      app.fn.updateEngineWidthVar();
      setTimeout(app.fn.updateEngineWidthVar, 350);
    });
  }
const btnHideEngineBtns = document.getElementById('btn-hide-engine-btns');
const isHideEngine = localStorage.getItem('ailu_hide_engine_btns') === '1';
document.body.classList.toggle('hide-engine-btns', isHideEngine);
if (btnHideEngineBtns) {
    btnHideEngineBtns.classList.toggle('active', isHideEngine);
    btnHideEngineBtns.addEventListener('click', () => {
      const next = !btnHideEngineBtns.classList.contains('active');
      btnHideEngineBtns.classList.toggle('active', next);
      document.body.classList.toggle('hide-engine-btns', next);
      localStorage.setItem('ailu_hide_engine_btns', next ? '1' : '0');
      app.fn.updateEngineWidthVar();
      setTimeout(app.fn.updateEngineWidthVar, 350);
    });
  }
const isAiluLibOn = localStorage.getItem('ailu_library_enabled') !== '0';
const isAiluStreamOn = localStorage.getItem('ailu_library_streaming') === '1';
document.body.classList.toggle('ailu-library-on', isAiluLibOn);
requestAnimationFrame(() => app.fn.updateEngineWidthVar());
const btnAiluLibrary = document.getElementById('btn-ailu-library');
if (btnAiluLibrary) {
    btnAiluLibrary.classList.toggle('active', isAiluLibOn);
    btnAiluLibrary.addEventListener('click', () => {
      const next = !btnAiluLibrary.classList.contains('active');
      btnAiluLibrary.classList.toggle('active', next);
      localStorage.setItem('ailu_library_enabled', next ? '1' : '0');
      document.body.classList.toggle('ailu-library-on', next);
      app.fn.updateEngineWidthVar();
      setTimeout(app.fn.updateEngineWidthVar, 350);
      const q = (app.vars.el.searchInput && app.vars.el.searchInput.value.trim()) || app.vars.state.searchQuery || '';
      if (q) app.fn.performSearch(q);
    });
  }
const btnAiluLibraryStreaming = document.getElementById('btn-ailu-library-streaming');
if (btnAiluLibraryStreaming) {
    btnAiluLibraryStreaming.classList.toggle('active', isAiluStreamOn);
    btnAiluLibraryStreaming.addEventListener('click', () => {
      const next = !btnAiluLibraryStreaming.classList.contains('active');
      btnAiluLibraryStreaming.classList.toggle('active', next);
      localStorage.setItem('ailu_library_streaming', next ? '1' : '0');
    });
  }
const btnPersistSound = document.getElementById('btn-persist-sound-settings');
if (btnPersistSound) {
    btnPersistSound.classList.toggle('active', app.vars.soundPersistenceEnabled);
    btnPersistSound.addEventListener('click', () => {
      const next = !btnPersistSound.classList.contains('active');
      btnPersistSound.classList.toggle('active', next);
      app.vars.soundPersistenceEnabled = next;
      localStorage.setItem('ailu_persist_sound_settings', next ? '1' : '0');
      if (next) app.fn.persistSoundSettings();
    });
  }
if (app.vars.el.btnPlayPause) app.vars.el.btnPlayPause.addEventListener('click', app.fn.togglePlayPause);
if (app.vars.el.btnNext) app.fn.setupSeekOrSkipButton(app.vars.el.btnNext, app.fn.playNext, 5);
if (app.vars.el.btnPrev) app.fn.setupSeekOrSkipButton(app.vars.el.btnPrev, app.fn.playPrev, -5);
if (app.vars.el.btnShuffle) {
    app.vars.el.btnShuffle.classList.toggle('active', app.vars.state.isShuffle);
    app.vars.el.btnShuffle.addEventListener('click', () => {
      app.vars.state.isShuffle = !app.vars.state.isShuffle;
      localStorage.setItem('ailu_shuffle', app.vars.state.isShuffle ? '1' : '0');
      app.vars.el.btnShuffle.classList.toggle('active', app.vars.state.isShuffle);
    });
  }
if (app.vars.el.btnRepeat) {
    app.vars.el.btnRepeat.classList.toggle('active', app.vars.state.isRepeat);
    app.vars.el.btnRepeat.addEventListener('click', () => {
      app.vars.state.isRepeat = !app.vars.state.isRepeat;
      localStorage.setItem('ailu_repeat', app.vars.state.isRepeat ? '1' : '0');
      app.vars.el.btnRepeat.classList.toggle('active', app.vars.state.isRepeat);
    });
  }
window.toggleShuffle = () => app.vars.el.btnShuffle && app.vars.el.btnShuffle.click();
window.toggleRepeat = () => app.vars.el.btnRepeat && app.vars.el.btnRepeat.click();
window.updateVolumeSliderFill = app.fn.updateVolumeSliderFill;
if (app.vars.el.volumeSlider) {
    app.fn.ensureVolumeSliderDOM();
    app.vars.el.volumeSlider.value = String(app.vars.state.volume);
    app.fn.updateVolumeSliderFill();
    if (app.vars.state.isMuted) {
      if (app.vars.el.volumeIcon) app.vars.el.volumeIcon.classList.add('hidden');
      if (app.vars.el.volumeMutedIcon) app.vars.el.volumeMutedIcon.classList.remove('hidden');
    }
    const volGroup = app.vars.el.volumeSlider.closest('.volume-control-group') || app.vars.el.volumeSlider;
    volGroup.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.deltaY < 0 ? 0.05 : -0.05;
      app.vars.state.volume = Math.max(0, Math.min(1, Math.round((app.vars.state.volume + step) * 100) / 100));
      if (app.vars.state.volume > 0 && app.vars.state.isMuted) app.vars.state.isMuted = false;
      app.vars.el.volumeSlider.value = String(app.vars.state.volume);
      app.vars.el.volumeSlider.dispatchEvent(new Event('input'));
    }, { passive: false });
    app.vars.el.volumeSlider.addEventListener('input', (e) => {
      app.vars.state.volume = parseFloat(e.target.value);
      app.vars.state.isMuted = false;
      if (app.vars.el.volumeIcon) app.vars.el.volumeIcon.classList.remove('hidden');
      if (app.vars.el.volumeMutedIcon) app.vars.el.volumeMutedIcon.classList.add('hidden');
      app.fn.persistVolumeState();
      app.fn.applyAudioSettings();
    });
  }
if (app.vars.el.btnVolumeMute) {
    app.vars.el.btnVolumeMute.addEventListener('click', () => {
      app.vars.state.isMuted = !app.vars.state.isMuted;
      if (app.vars.state.isMuted) {
        if (app.vars.el.volumeIcon) app.vars.el.volumeIcon.classList.add('hidden');
        if (app.vars.el.volumeMutedIcon) app.vars.el.volumeMutedIcon.classList.remove('hidden');
      } else {
        if (app.vars.el.volumeIcon) app.vars.el.volumeIcon.classList.remove('hidden');
        if (app.vars.el.volumeMutedIcon) app.vars.el.volumeMutedIcon.classList.add('hidden');
      }
      app.fn.persistVolumeState();
      app.fn.applyAudioSettings();
    });
  }
if (app.vars.el.btnToggleFav) {
    app.vars.el.btnToggleFav.addEventListener('click', () => {
      if (app.vars.state.currentTrack) app.fn.toggleFavoriteTrack(app.vars.state.currentTrack);
    });
  }
if (app.vars.el.btnClearHistory) {
    app.vars.el.btnClearHistory.addEventListener('click', () => {
      app.vars.state.history = [];
      localStorage.setItem('devsize_history', '[]');
      app.fn.renderHistoryView();
    });
  }
if (app.vars.el.btnClearQueue) {
    app.vars.el.btnClearQueue.addEventListener('click', () => {
      app.vars.state.isRadioQueue = false;
      app.vars.state.queue = [];
      app.vars.state.queueIndex = -1;
      app.vars.state.queueHistory = [];
      app.fn.updateQueueBadge();
      app.fn.renderQueueView();
    });
  }
const btnTogglePlaylistSearch = document.getElementById('btn-toggle-playlist-search');
const playlistSearchBox = document.getElementById('playlist-search-box');
if (btnTogglePlaylistSearch && playlistSearchBox) {
    btnTogglePlaylistSearch.addEventListener('click', () => {
      const isOpen = playlistSearchBox.classList.toggle('open');
      if (isOpen) {
        if (app.vars.el.playlistSearchInput) app.vars.el.playlistSearchInput.focus();
      } else {
        if (app.vars.el.playlistSearchInput) {
          app.vars.el.playlistSearchInput.value = '';
          if (app.vars.state.currentPlaylistId) app.fn.openPlaylistDetail(app.vars.state.currentPlaylistId);
        }
      }
    });
  }
if (app.vars.el.playlistSearchInput) {
    let plSearchDebounce = null;
    app.vars.el.playlistSearchInput.addEventListener('input', () => {
      if (plSearchDebounce) clearTimeout(plSearchDebounce);
      plSearchDebounce = setTimeout(() => {
        plSearchDebounce = null;
        if (app.vars.state.currentPlaylistId) app.fn.openPlaylistDetail(app.vars.state.currentPlaylistId);
      }, 80);
    });
    if (playlistSearchBox) {
      app.vars.el.playlistSearchInput.addEventListener('blur', () => {
        if (!app.vars.el.playlistSearchInput.value.trim()) {
          playlistSearchBox.classList.remove('open');
        }
      });
    }
  }
if (app.vars.el.btnBackPlaylists) app.vars.el.btnBackPlaylists.addEventListener('click', () => app.fn.switchView('discover'));
const deletePlaylistModal = document.getElementById('delete-playlist-modal');
const deletePlaylistMsg = document.getElementById('delete-playlist-msg');
const btnCancelDeletePlaylist = document.getElementById('btn-cancel-delete-playlist');
const btnConfirmDeletePlaylist = document.getElementById('btn-confirm-delete-playlist');
if (app.vars.el.btnDeletePlaylist) {
    app.vars.el.btnDeletePlaylist.addEventListener('click', () => {
      const pl = app.vars.state.playlists.find(p => p.id === app.vars.state.currentPlaylistId);
      if (!pl) return;
      if (deletePlaylistMsg) deletePlaylistMsg.textContent = `Delete playlist "${pl.name}"? This action cannot be undone.`;
      if (deletePlaylistModal) app.fn.openModal(deletePlaylistModal);
    });
  }
if (btnCancelDeletePlaylist && deletePlaylistModal) {
    btnCancelDeletePlaylist.addEventListener('click', () => {
      app.fn.closeModal(deletePlaylistModal);
    });
  }
if (btnConfirmDeletePlaylist && deletePlaylistModal) {
    btnConfirmDeletePlaylist.addEventListener('click', () => {
      app.fn.deleteCurrentPlaylist();
      app.fn.closeModal(deletePlaylistModal);
      app.vars.showToast('Playlist deleted');
    });
  }
const cpmTabs = document.getElementById('cpm-tabs');
if (cpmTabs) {
    cpmTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cpm-tab]');
      if (!btn) return;
      app.fn.setCpmTab(btn.dataset.cpmTab, true);
    });
  }
['btn-spotify-back', 'btn-apple-back', 'btn-link-back'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        const parentModal = btn.closest('.modal-backdrop');
        if (parentModal && !parentModal._openedFromCpm) {
          if (parentModal.id === 'spotify-import-modal' && typeof app.fn.closeSpotifyImportModal === 'function') {
            app.fn.closeSpotifyImportModal();
          } else {
            app.fn.closeModal(parentModal);
          }
          return;
        }
        app.fn.returnToCreatePlaylistImport();
      });
    }
  });
['btn-close-cpm', 'btn-cancel-cpm-import', 'btn-close-spotify-modal'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        const parentModal = btn.closest('.modal-backdrop');
        if (!parentModal) return;
        if (parentModal.id === 'spotify-import-modal' && typeof app.fn.closeSpotifyImportModal === 'function') {
          app.fn.closeSpotifyImportModal();
        } else {
          app.fn.closeModal(parentModal);
        }
      });
    }
  });
app.vars.backdropMouseDownTarget = null;
document.addEventListener('mousedown', (e) => {
    app.vars.backdropMouseDownTarget = (e.target && e.target.classList && e.target.classList.contains('modal-backdrop'))
      ? e.target
      : null;
  });
document.addEventListener('click', (e) => {
    const target = e.target;
    const pressedBackdrop = app.vars.backdropMouseDownTarget;
    app.vars.backdropMouseDownTarget = null;
    if (!target || target !== pressedBackdrop || !target.classList || !target.classList.contains('modal-backdrop')) return;
    if (target.classList.contains('hidden')) return;
    if (target.id === 'tools-install-modal' && (!app.vars.state || !app.vars.state.toolsReady)) return;
    if (target.id === 'spotify-import-modal' && typeof app.fn.closeSpotifyImportModal === 'function') {
      app.fn.closeSpotifyImportModal();
    } else {
      app.fn.closeModal(target);
    }
  });
if (app.vars.el.btnNewPlaylist) {
    app.vars.el.btnNewPlaylist.addEventListener('click', () => {
      app.fn.setCpmTab('new', false);
      if (app.vars.el.newPlaylistInput) app.vars.el.newPlaylistInput.value = '';
      if (app.vars.el.createPlaylistModal) app.fn.openModal(app.vars.el.createPlaylistModal);
      if (app.vars.el.newPlaylistInput) app.vars.el.newPlaylistInput.focus();
    });
  }
if (app.vars.el.btnCancelNewPlaylist) {
    app.vars.el.btnCancelNewPlaylist.addEventListener('click', () => {
      if (app.vars.el.createPlaylistModal) app.fn.closeModal(app.vars.el.createPlaylistModal);
    });
  }
if (app.vars.el.btnConfirmNewPlaylist) {
    app.vars.el.btnConfirmNewPlaylist.addEventListener('click', () => {
      const name = app.vars.el.newPlaylistInput ? app.vars.el.newPlaylistInput.value : '';
      if (name.trim()) {
        app.fn.createPlaylist(name);
        if (app.vars.el.createPlaylistModal) app.fn.closeModal(app.vars.el.createPlaylistModal);
      }
    });
  }
if (app.vars.el.newPlaylistInput) {
    app.vars.el.newPlaylistInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && app.vars.el.btnConfirmNewPlaylist) app.vars.el.btnConfirmNewPlaylist.click();
      if (e.key === 'Escape' && app.vars.el.btnCancelNewPlaylist) app.vars.el.btnCancelNewPlaylist.click();
    });
  }
if (app.vars.el.btnCancelAddPlaylist) {
    app.vars.el.btnCancelAddPlaylist.addEventListener('click', () => {
      if (app.vars.el.addToPlaylistModal) app.fn.closeModal(app.vars.el.addToPlaylistModal);
    });
  }
const btnCloseAddPlaylist = document.getElementById('btn-close-add-playlist-modal');
if (btnCloseAddPlaylist) {
    btnCloseAddPlaylist.addEventListener('click', () => {
      if (app.vars.el.addToPlaylistModal) app.fn.closeModal(app.vars.el.addToPlaylistModal);
    });
  }
const btnCreatePlFromAdd = document.getElementById('btn-create-pl-from-add-modal');
if (btnCreatePlFromAdd) {
    btnCreatePlFromAdd.addEventListener('click', () => {
      if (app.vars.el.addToPlaylistModal) app.fn.closeModal(app.vars.el.addToPlaylistModal);
      if (app.vars.el.createPlaylistModal) {
        app.fn.setCpmTab('new', false);
        if (app.vars.el.newPlaylistInput) app.vars.el.newPlaylistInput.value = '';
        app.fn.openModal(app.vars.el.createPlaylistModal);
        if (app.vars.el.newPlaylistInput) app.vars.el.newPlaylistInput.focus();
      }
    });
  }
document.querySelectorAll('.audio-tab').forEach((tab) => {
    if (tab.id === 'btn-reset-audio') return;
    tab.addEventListener('click', () => {
      document.querySelectorAll('.audio-tab:not(#btn-reset-audio)').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.audio-panel').forEach((p) => p.classList.toggle('active', p.dataset.audioPanel === tab.dataset.audioTab));
    });
  });
window.createDropletSpring = app.fn.createDropletSpring;
window.attachWheelStepCarousel = app.fn.attachWheelStepCarousel;
app.vars.audioCard = document.querySelector('.audio-menu-card');
if (app.vars.audioCard) app.vars.audioCard.addEventListener('click', (e) => e.stopPropagation());
const wheelTracks = app.vars.audioCard ? app.vars.audioCard.querySelectorAll('.preset-wheel, .buffer-wheel, .carousel-track, .audio-presets-wheel, [data-carousel]') : [];
wheelTracks.forEach(tr => app.fn.attachWheelStepCarousel(tr));
if (app.vars.el.presetsContainer) app.fn.attachWheelStepCarousel(app.vars.el.presetsContainer, '.preset-chip');
if (app.vars.el.btnOpenSettings) {
    app.vars.el.btnOpenSettings.addEventListener('click', (e) => {
      e.stopPropagation();
      const tempoTab = document.querySelector('.audio-tab[data-audio-tab="tempo"]') || document.querySelector('.audio-tab');
      if (tempoTab) tempoTab.click();
      app.fn.toggleConnectedAudio();
      app.fn.refreshStacks();
    });
  }
if (app.vars.el.btnCloseSettings) {
    app.vars.el.btnCloseSettings.addEventListener('click', () => {
      if (app.vars.audioCard?.classList.contains('connected-editor')) app.fn.toggleConnectedAudio(false);
      else if (app.vars.el.audioSettingsModal) app.fn.closeModal(app.vars.el.audioSettingsModal);
    });
  }
document.addEventListener('click', (e) => {
    if (app.vars.audioCard?.classList.contains('connected-editor') && !app.vars.audioCard.contains(e.target) && !app.vars.el.btnOpenSettings?.contains(e.target)) app.fn.toggleConnectedAudio(false);
  });
if (app.vars.el.audioSettingsModal) {
    app.vars.el.audioSettingsModal.addEventListener('click', (e) => {
      if (e.target === app.vars.el.audioSettingsModal) app.fn.closeModal(app.vars.el.audioSettingsModal);
    });
  }
if (app.vars.el.btnOpenVisualSettings) {
    app.vars.el.btnOpenVisualSettings.addEventListener('click', () => {
      if (app.vars.el.visualSettingsModal) app.fn.openModal(app.vars.el.visualSettingsModal);
    });
  }
if (app.vars.el.btnCloseVisualSettings) {
    app.vars.el.btnCloseVisualSettings.addEventListener('click', () => {
      if (app.vars.el.visualSettingsModal) app.fn.closeModal(app.vars.el.visualSettingsModal);
    });
  }
if (app.vars.el.visualSettingsModal) {
    app.vars.el.visualSettingsModal.addEventListener('click', (e) => {
      if (e.target === app.vars.el.visualSettingsModal) app.fn.closeModal(app.vars.el.visualSettingsModal);
    });
  }
if (app.vars.el.btnToggleHqAudio) {
    app.vars.el.btnToggleHqAudio.addEventListener('click', () => {
      app.vars.state.hqEnabled = !app.vars.state.hqEnabled;
      app.vars.el.btnToggleHqAudio.classList.toggle('active', app.vars.state.hqEnabled);
      
      if (app.vars.el.hqPanelWrapper) {
        app.vars.el.hqPanelWrapper.classList.toggle('expanded', app.vars.state.hqEnabled);
        if (app.vars.el.hqEnhancerCard) app.vars.el.hqEnhancerCard.classList.toggle('is-expanded', app.vars.state.hqEnabled);
      }
      app.fn.initAudioContext();
      app.fn.updateHqRouting();
      app.fn.persistSoundSettings();
    });
  }
if (app.vars.el.hqPresetChips) {
    app.vars.el.hqPresetChips.forEach(chip => {
      chip.addEventListener('click', () => {
        app.vars.el.hqPresetChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        app.vars.state.hqSettings.preset = chip.dataset.preset;

        let v = 0, a = 0, b = 0;
        if (app.vars.state.hqSettings.preset === 'studio') { v = 0; a = 0; b = 0; }
        else if (app.vars.state.hqSettings.preset === 'vinyl') { v = 15; a = -15; b = 25; }
        else if (app.vars.state.hqSettings.preset === 'concert') { v = -10; a = 30; b = 15; }

        if (app.vars.el.sliderHqVocal) { app.vars.el.sliderHqVocal.value = v; app.vars.el.valHqVocal.textContent = (v > 0 ? '+' : '') + v + '%'; app.vars.state.hqSettings.vocal = v; }
        if (app.vars.el.sliderHqAir) { app.vars.el.sliderHqAir.value = a; app.vars.el.valHqAir.textContent = (a > 0 ? '+' : '') + a + '%'; app.vars.state.hqSettings.air = a; }
        if (app.vars.el.sliderHqBass) { app.vars.el.sliderHqBass.value = b; app.vars.el.valHqBass.textContent = (b > 0 ? '+' : '') + b + '%'; app.vars.state.hqSettings.bass = b; }

        app.fn.applyHqSettings();
      });
    });
  }
['Vocal', 'Air', 'Bass'].forEach(type => {
    const slider = app.vars.el[`sliderHq${type}`];
    const valDisplay = app.vars.el[`valHq${type}`];
    if (slider) {
      slider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (valDisplay) valDisplay.textContent = (val > 0 ? '+' : '') + val + '%';
        app.vars.state.hqSettings[type.toLowerCase()] = val;
        if (app.vars.el.hqPresetChips) app.vars.el.hqPresetChips.forEach(c => c.classList.remove('active'));
        app.fn.applyHqSettings();
      });
    }
  });
if (app.vars.el.hqEngineSelect) {
    app.vars.el.hqEngineSelect.addEventListener('change', (e) => {
      app.vars.state.hqSettings.engine = e.target.value;
      app.fn.applyHqSettings();
    });
  }
const hqDropdown = document.getElementById('hq-engine-dropdown');
const hqTrigger = document.getElementById('hq-engine-trigger');
const hqLabel = document.getElementById('hq-engine-label');
const hqMenu = document.getElementById('hq-engine-menu');
if (hqTrigger && hqDropdown && hqMenu) {
    hqTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      hqDropdown.classList.toggle('open');
    });

    hqMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        if (hqLabel) hqLabel.textContent = opt.textContent;
        hqMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        if (app.vars.el.hqEngineSelect) {
          app.vars.el.hqEngineSelect.value = val;
          app.vars.el.hqEngineSelect.dispatchEvent(new Event('change'));
        }
        hqDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      hqDropdown.classList.remove('open');
    });
  }
const slSpeed = document.getElementById('slider-speed') || app.vars.el.sliderSpeed;
if (slSpeed) {
    slSpeed.addEventListener('input', (e) => {
      app.fn.setUnifiedSpeed(e.target.value);
    });
    slSpeed.addEventListener('dblclick', () => {
      app.fn.setUnifiedSpeed(1.0);
    });
  }
document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'slider-speed') {
      app.fn.setUnifiedSpeed(e.target.value);
    }
  });
document.addEventListener('dblclick', (e) => {
    if (e.target && e.target.id === 'slider-speed') {
      app.fn.setUnifiedSpeed(1.0);

    }
  });
const slPitch = document.getElementById('slider-pitch') || app.vars.el.sliderPitch;
if (slPitch) {
    slPitch.addEventListener('input', (e) => {
      app.fn.setUnifiedPitch(e.target.value);
    });
    slPitch.addEventListener('dblclick', () => {
      app.fn.setUnifiedPitch(0);
    });
  }
document.querySelectorAll('#speed-preset-pills .speed-pill-btn, .speed-pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      app.fn.setUnifiedSpeed(btn.dataset.speedVal);
    });
  });
const btnSpeedDec = document.getElementById('btn-speed-dec');
if (btnSpeedDec) {
    btnSpeedDec.addEventListener('click', () => {
      app.fn.setUnifiedSpeed(app.fn.getEffectiveSpeed() - 0.05);
    });
  }
const btnSpeedInc = document.getElementById('btn-speed-inc');
if (btnSpeedInc) {
    btnSpeedInc.addEventListener('click', () => {
      app.fn.setUnifiedSpeed(app.fn.getEffectiveSpeed() + 0.05);
    });
  }
const btnPitchDec = document.getElementById('btn-pitch-dec');
if (btnPitchDec) {
    btnPitchDec.addEventListener('click', () => {
      app.fn.setUnifiedPitch((Number(app.vars.state.audioSettings.pitch) || 0) - 0.5);
    });
  }
const btnPitchInc = document.getElementById('btn-pitch-inc');
if (btnPitchInc) {
    btnPitchInc.addEventListener('click', () => {
      app.fn.setUnifiedPitch((Number(app.vars.state.audioSettings.pitch) || 0) + 0.5);
    });
  }
const btnLinkSpeedPitch = document.getElementById('btn-link-speed-pitch');
if (btnLinkSpeedPitch) {
    btnLinkSpeedPitch.classList.toggle('active', app.fn.isSpeedLinkedToPitch());
    btnLinkSpeedPitch.addEventListener('click', () => {
      const next = !app.fn.isSpeedLinkedToPitch();
      localStorage.setItem('ailu_link_speed_pitch', next ? '1' : '0');
      btnLinkSpeedPitch.classList.toggle('active', next);
      app.fn.setUnifiedSpeed(app.fn.getEffectiveSpeed());
    });
  }
const btnAudioKeepAcross = document.getElementById('btn-audio-keep-across');
if (btnAudioKeepAcross) {
    btnAudioKeepAcross.classList.toggle('active', Boolean(app.vars.soundPersistenceEnabled));
    btnAudioKeepAcross.addEventListener('click', () => {
      const persistBtn = document.getElementById('btn-persist-sound-settings');
      if (persistBtn) persistBtn.click();
      app.fn.syncAudioKeepAcross();
    });
  }
const btnQuickReverb = document.getElementById('btn-quick-reverb');
if (btnQuickReverb) {
    btnQuickReverb.addEventListener('click', () => {
      app.fn.initAudioContext();
      app.vars.state.audioSettings.reverb = (app.vars.state.audioSettings.reverb > 0) ? 0 : 45;
      app.vars.state.activePresetId = null;
      app.fn.syncSettingsSlidersToState();
      app.fn.applyAudioSettings();
      app.fn.renderPresets();
    });
  }
document.addEventListener('click', (e) => {
    const quickRev = e.target.closest('#btn-quick-reverb');
    if (quickRev) {
      app.fn.initAudioContext();
      app.vars.state.audioSettings.reverb = (app.vars.state.audioSettings.reverb > 0) ? 0 : 45;
      app.vars.state.activePresetId = null;
      app.fn.syncSettingsSlidersToState();
      app.fn.applyAudioSettings();
      app.fn.renderPresets();
      return;
    }
    const speedDec = e.target.closest('#btn-speed-dec');
    if (speedDec) {
      app.fn.setUnifiedSpeed(app.fn.getEffectiveSpeed() - 0.05);
      return;
    }
    const speedInc = e.target.closest('#btn-speed-inc');
    if (speedInc) {
      app.fn.setUnifiedSpeed(app.fn.getEffectiveSpeed() + 0.05);
      return;
    }
    const pitchDec = e.target.closest('#btn-pitch-dec');
    if (pitchDec) {
      app.fn.setUnifiedPitch((Number(app.vars.state.audioSettings.pitch) || 0) - 0.5);
      return;
    }
    const pitchInc = e.target.closest('#btn-pitch-inc');
    if (pitchInc) {
      app.fn.setUnifiedPitch((Number(app.vars.state.audioSettings.pitch) || 0) + 0.5);
      return;
    }
    const linkBtn = e.target.closest('#btn-link-speed-pitch');
    if (linkBtn) {
      const next = !app.fn.isSpeedLinkedToPitch();
      localStorage.setItem('ailu_link_speed_pitch', next ? '1' : '0');
      linkBtn.classList.toggle('active', next);
      app.fn.setUnifiedSpeed(app.fn.getEffectiveSpeed());
      return;
    }
    const audioKeep = e.target.closest('#btn-audio-keep-across');
    if (audioKeep) {
      const persistBtn = document.getElementById('btn-persist-sound-settings');
      if (persistBtn) persistBtn.click();
      app.fn.syncAudioKeepAcross();
      return;
    }
  });
if (app.vars.el.sliderReverb) {
    app.vars.el.sliderReverb.addEventListener('input', (e) => {
      app.fn.initAudioContext();
      const val = parseInt(e.target.value, 10);
      app.vars.state.audioSettings.reverb = val;
      if (app.vars.el.valReverb) app.vars.el.valReverb.textContent = `${val}%`;
      app.vars.state.activePresetId = null;
      app.fn.applyAudioSettings();
      app.fn.renderPresets();
    });
  }
const reverbPresetPills = document.getElementById('reverb-preset-pills');
if (reverbPresetPills) {
    reverbPresetPills.addEventListener('click', (e) => {
      const btn = e.target.closest('.reverb-room-pill');
      if (!btn || !btn.dataset.reverbPreset) return;
      app.fn.initAudioContext();
      const presetId = btn.dataset.reverbPreset;
      app.vars.state.audioSettings.reverbPreset = presetId;
      reverbPresetPills.querySelectorAll('.reverb-room-pill').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      if (app.vars.audioEngine && typeof app.vars.audioEngine.setReverbPreset === 'function') {
        app.vars.audioEngine.setReverbPreset(presetId);
      }
      app.vars.state.activePresetId = null;
      app.fn.applyAudioSettings();
      app.fn.renderPresets();
    });
  }
if (app.vars.el.sliderDistortion) {
    app.vars.el.sliderDistortion.addEventListener('input', (e) => {
      app.fn.initAudioContext();
      const val = parseInt(e.target.value, 10);
      app.vars.state.audioSettings.distortion = val;
      if (app.vars.el.valDistortion) app.vars.el.valDistortion.textContent = `${val}%`;
      app.vars.state.activePresetId = null;
      app.fn.applyAudioSettings();
      app.fn.renderPresets();
    });
  }
if (app.vars.el.sliderGain) {
    app.vars.el.sliderGain.addEventListener('input', (e) => {
      app.fn.initAudioContext();
      const val = parseInt(e.target.value, 10);
      app.vars.state.audioSettings.volume = val / 100;
      if (app.vars.el.valGain) app.vars.el.valGain.textContent = `${val}%`;
      app.vars.state.activePresetId = null;
      app.fn.applyAudioSettings();
      app.fn.renderPresets();
    });
  }
if (app.vars.el.sliderEcho) {
    app.vars.el.sliderEcho.addEventListener('input', (e) => {
      app.fn.initAudioContext();
      const val = parseInt(e.target.value, 10);
      app.vars.state.audioSettings.echo = val;
      if (app.vars.el.valEcho) app.vars.el.valEcho.textContent = `${val}%`;
      app.vars.state.activePresetId = null;
      app.fn.applyAudioSettings();
      app.fn.renderPresets();
    });
  }
['low', 'mid', 'high'].forEach(band => {
    const cap = band.charAt(0).toUpperCase() + band.slice(1);
    const slider = app.vars.el[`sliderEq${cap}`];
    const valEl = app.vars.el[`valEq${cap}`];
    if (slider) {
      slider.addEventListener('input', (e) => {
        app.fn.initAudioContext();
        const val = parseInt(e.target.value, 10);
        if (!app.vars.state.audioSettings.eq) app.vars.state.audioSettings.eq = { low: 0, mid: 0, high: 0 };
        app.vars.state.audioSettings.eq[band] = val;
        if (valEl) valEl.textContent = `${val > 0 ? '+' : ''}${val} dB`;
        app.vars.state.activePresetId = null;
        app.fn.applyAudioSettings();
        if (typeof window.updateSpotifyEqUI === 'function') window.updateSpotifyEqUI();
        app.fn.renderPresets();
      });
      slider.addEventListener('dblclick', () => {
        app.fn.initAudioContext();
        slider.value = 0;
        if (!app.vars.state.audioSettings.eq) app.vars.state.audioSettings.eq = { low: 0, mid: 0, high: 0 };
        app.vars.state.audioSettings.eq[band] = 0;
        if (valEl) valEl.textContent = '0 dB';
        app.vars.state.activePresetId = null;
        app.fn.applyAudioSettings();
        if (typeof window.updateSpotifyEqUI === 'function') window.updateSpotifyEqUI();
        app.fn.renderPresets();
      });
    }
  });
}
