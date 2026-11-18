// app-part-25.js - Ailu renderer application
        });
      }
      applyStackedRadius(getCachedSettingsNav(), '.settings-nav-btn', false);
    } finally {
      if (stackObserver) stackObserver.takeRecords();
      isRefreshingStacks = false;
    }
  }

  let stackRaf = 0;
  const stackObserver = new MutationObserver(() => {
    if (isRefreshingStacks) return;
    if (stackRaf) return;
    stackRaf = requestAnimationFrame(() => {
      stackRaf = 0;
      refreshStacks();
    });
  });
  ['.sidebar-nav', '.settings-nav'].forEach((s) => {
    const n = document.querySelector(s);
    if (n) stackObserver.observe(n, { attributes: true, attributeFilter: ['class', 'style'], childList: true, subtree: true });
  });

let navIndicatorAnimId = 0;
let navIndicatorCurTop = null;
let navIndicatorCurBot = null;
const navItemCoordsCache = new Map();

function invalidateNavCoordsCache() {
  navItemCoordsCache.clear();
}
window.invalidateNavCoordsCache = invalidateNavCoordsCache;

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
  const cached = navItemCoordsCache.get(btn);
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
  navItemCoordsCache.set(btn, res);
  return res;
}

function moveNavIndicator(targetBtn, animate = true) {
  const indicator = document.getElementById('nav-active-indicator');
  const nav = document.querySelector('.sidebar-nav');
  if (!indicator || !nav) return;

  const allNavItems = typeof getCachedSidebarNavItems === 'function' ? getCachedSidebarNavItems() : nav.querySelectorAll('.nav-item');
  for (let i = 0; i < allNavItems.length; i++) {
    const b = allNavItems[i];
    if (b !== targetBtn && b.classList.contains('indicator-arrived')) {
      b.classList.remove('indicator-arrived');
    }
  }

  if (navIndicatorAnimId) {
    cancelAnimationFrame(navIndicatorAnimId);
    navIndicatorAnimId = 0;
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

  if (isReduced || navIndicatorCurTop === null || navIndicatorCurBot === null) {
    navIndicatorCurTop = destTop;
    navIndicatorCurBot = destBot;
    indicator.style.transform = `translate3d(0, ${destTop.toFixed(2)}px, 0)`;
    indicator.style.height = `${destH.toFixed(2)}px`;
    targetBtn.classList.add('indicator-arrived');
    return;
  }

  const startTop = navIndicatorCurTop;
  const startBot = navIndicatorCurBot;
  const dist = Math.abs(destTop - startTop);
  if (dist < 1.5) {
    navIndicatorCurTop = destTop;
    navIndicatorCurBot = destBot;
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
      navIndicatorCurBot = bot;
      navIndicatorCurTop = Math.min(bot - destH, Math.max(rawTop, bot - maxPillH));
    } else {
      const top = startTop + (destTop - startTop) * kLead;
      const rawBot = startBot + (destBot - startBot) * kTrail;
      navIndicatorCurTop = top;
      navIndicatorCurBot = Math.max(top + destH, Math.min(rawBot, top + maxPillH));
    }

    const curH = Math.max(destH, navIndicatorCurBot - navIndicatorCurTop);
    indicator.style.transform = `translate3d(0, ${navIndicatorCurTop.toFixed(2)}px, 0)`;
    indicator.style.height = `${curH.toFixed(2)}px`;

    if (!arrivedSet && rawT >= 0.45) {
      arrivedSet = true;
      targetBtn.classList.add('indicator-arrived');
    }

    if (rawT < 1) {
      navIndicatorAnimId = requestAnimationFrame(step);
    } else {
      navIndicatorAnimId = 0;
      navIndicatorCurTop = destTop;
      navIndicatorCurBot = destBot;
      indicator.style.transform = `translate3d(0, ${destTop.toFixed(2)}px, 0)`;
      indicator.style.height = `${destH.toFixed(2)}px`;
      targetBtn.classList.add('indicator-arrived');
    }
  };
  navIndicatorAnimId = requestAnimationFrame(step);
}

function updateNavIndicator(animate) {
  invalidateNavCoordsCache();
  refreshStacks();
  const active = document.querySelector('.sidebar-nav .nav-item.active');
  moveNavIndicator(active, animate);
}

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
    refreshStacks();
    new ResizeObserver(() => {
      invalidateNavCoordsCache();
      if (!navIndicatorAnimId) updateNavIndicator(false);
    }).observe(sidebarNavElem);
  }

  function setPlayPauseState(playing, animate = true) {
    if (typeof setCoverRotationRate === 'function') setCoverRotationRate(playing);
    const btn = el.btnPlayPause;
    const tvkBtn = document.getElementById('btn-tvk-play');

    const tvkPlay = document.getElementById('tvk-play-icon');
    const tvkPause = document.getElementById('tvk-pause-icon');
    if (tvkPlay && tvkPlay.getAnimations) {
      try { tvkPlay.getAnimations().forEach(a => a.cancel()); } catch (e) {}
    }
    if (tvkPause && tvkPause.getAnimations) {
      try { tvkPause.getAnimations().forEach(a => a.cancel()); } catch (e) {}
    }
    if (el.playIcon && el.playIcon.getAnimations) {
      try { el.playIcon.getAnimations().forEach(a => a.cancel()); } catch (e) {}
    }
    if (el.pauseIcon && el.pauseIcon.getAnimations) {
      try { el.pauseIcon.getAnimations().forEach(a => a.cancel()); } catch (e) {}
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

  let bufferingDebounceTimer = null;
  let loadingDelayTimer = null;

  function updatePlayPauseButton(isPlaying, isBuffering = false) {
    const actuallyPlaying = isPauseFading ? false : !!(isPlaying !== undefined ? isPlaying : (state.isPlaying || (el.nativeAudio && !el.nativeAudio.paused && !el.nativeAudio.ended)));
    const btn = el.btnPlayPause;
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

    const loading = Boolean(isBuffering || state.isLoadingTrack);
    if (loading) {
      setPlayPauseState(true, true);
      if (!loadingDelayTimer) {
        loadingDelayTimer = setTimeout(() => {
          loadingDelayTimer = null;
          if (Boolean(isBuffering || state.isLoadingTrack)) {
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

  setPlayPauseState(false, false);

  function formatDuration(sec) {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function formatPlaylistDuration(sec) {
    if (!sec || isNaN(sec) || sec <= 0) return '';
    const lang = (localStorage.getItem('ailu_ui_lang') || localStorage.getItem('ailu_lang') || (typeof state !== 'undefined' && state.lang) || 'en').toLowerCase();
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

  if (el.btnResetVfx) {
    el.btnResetVfx.addEventListener('click', () => {
      state.vfx = { ...defaultVfx };
      localStorage.setItem('devsize_vfx', JSON.stringify(state.vfx));
      applyVisualEffects();
    });
  }

  if (window.electronAPI) {
    if (el.btnMinimize) el.btnMinimize.addEventListener('click', () => window.electronAPI.minimizeWindow());
    if (el.btnMaximize) el.btnMaximize.addEventListener('click', () => window.electronAPI.maximizeWindow());
    if (el.btnClose) el.btnClose.addEventListener('click', () => window.electronAPI.closeWindow());
    const btnTopMin = document.getElementById('btn-top-minimize');
    const btnTopMax = document.getElementById('btn-top-maximize');
    const btnTopClose = document.getElementById('btn-top-close');
    if (btnTopMin) btnTopMin.addEventListener('click', () => window.electronAPI.minimizeWindow());
    if (btnTopMax) btnTopMax.addEventListener('click', () => window.electronAPI.maximizeWindow());
    if (btnTopClose) btnTopClose.addEventListener('click', () => window.electronAPI.closeWindow());
  }

  function goHome() {
    if (typeof window.closeSpHomeCategory === 'function') window.closeSpHomeCategory();
    restoreDiscoverHomeState(true);
    switchView('discover');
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

  if (el.navDiscover) {
    el.navDiscover.addEventListener('click', () => {
      goHome();
    });
  }
  document.querySelectorAll('.sidebar-nav .nav-item[data-view="discover"]').forEach(btn => {
    if (btn !== el.navDiscover) {
      btn.addEventListener('click', () => {
        goHome();
      });
    }
  });

  if (el.navFavorites) el.navFavorites.addEventListener('click', () => switchView('favorites'));
  if (el.navAlbums) el.navAlbums.addEventListener('click', () => switchView('albums'));
  if (el.navLocal) el.navLocal.addEventListener('click', () => switchView('local'));
  if (el.navHistory) el.navHistory.addEventListener('click', () => switchView('history'));
  if (el.navQueue) el.navQueue.addEventListener('click', () => switchView('queue'));
  if (el.navSettings) el.navSettings.addEventListener('click', () => switchView('settings'));
  updateAlbumsCount();

  const addLocalBtn = el.btnAddLocal || el.btnAddLocalFiles || document.getElementById('btn-add-local') || document.getElementById('btn-add-local-files');
  if (addLocalBtn) addLocalBtn.addEventListener('click', () => addLocalFiles());
  const addLocalFolderBtn = el.btnAddLocalFolder || document.getElementById('btn-add-local-folder');
  if (addLocalFolderBtn) addLocalFolderBtn.addEventListener('click', () => addLocalFolder());
  const addLocalFilesEmptyBtn = el.btnAddLocalFilesEmpty || document.getElementById('btn-add-local-files-empty');
  if (addLocalFilesEmptyBtn) addLocalFilesEmptyBtn.addEventListener('click', () => addLocalFiles());

  const btnPlayLocal = el.btnPlayLocal || document.getElementById('btn-play-local');
  if (btnPlayLocal) {
    btnPlayLocal.addEventListener('click', () => {
      const tracks = getLocalTracksArray();
      if (!tracks || !tracks.length) return;
      state.isRadioQueue = false;
      state.queueHistory = [];
      if (state.isShuffle) {
        state.isShuffle = false;
        localStorage.setItem('ailu_shuffle', '0');
        if (el.btnShuffle) el.btnShuffle.classList.remove('active');
      }
      playTrack(tracks[0], tracks, 0, 'local');
    });
  }

  const btnShuffleLocal = el.btnShuffleLocal || document.getElementById('btn-shuffle-local');
  if (btnShuffleLocal) {
    btnShuffleLocal.addEventListener('click', () => {
      const tracks = getLocalTracksArray();
      if (!tracks || !tracks.length) return;
      const shuffled = [...tracks];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      state.isRadioQueue = false;
      state.queueHistory = [];
      if (!state.isShuffle) {
        state.isShuffle = true;
        localStorage.setItem('ailu_shuffle', '1');
        if (el.btnShuffle) el.btnShuffle.classList.add('active');
      }
      playTrack(shuffled[0], shuffled, 0, 'local');
    });
  }

  if (el.btnAutoRemix) {
    el.btnAutoRemix.addEventListener('click', () => {
      state.isAutoRemix = !state.isAutoRemix;
      el.btnAutoRemix.classList.toggle('active', state.isAutoRemix);
    });
  }

  if (el.btnSavePresetDialog) {
    el.btnSavePresetDialog.addEventListener('click', () => {
      if (el.newPresetName) el.newPresetName.value = '';
      if (el.savePresetModal) openModal(el.savePresetModal);
      if (el.newPresetName) el.newPresetName.focus();
    });
  }

  if (el.btnCancelPreset) {
    el.btnCancelPreset.addEventListener('click', () => {
      if (el.savePresetModal) closeModal(el.savePresetModal);
    });
  }

  if (el.btnConfirmSavePreset) {
    el.btnConfirmSavePreset.addEventListener('click', () => {
      const name = el.newPresetName ? el.newPresetName.value : '';
      if (name.trim()) {
        saveCustomPreset(name);
        if (el.savePresetModal) closeModal(el.savePresetModal);
      }
    });
  }

  if (el.newPresetName) {
    el.newPresetName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && el.btnConfirmSavePreset) el.btnConfirmSavePreset.click();
      if (e.key === 'Escape' && el.btnCancelPreset) el.btnCancelPreset.click();
    });
  }

  if (el.btnCancelRenamePreset) {
    el.btnCancelRenamePreset.addEventListener('click', () => {
      if (el.renamePresetModal) closeModal(el.renamePresetModal);
    });
  }

  if (el.btnConfirmRenamePreset) {
    el.btnConfirmRenamePreset.addEventListener('click', () => {
      const name = el.renamePresetName ? el.renamePresetName.value : '';
      if (name.trim() && state.presetToRenameId) {
        renameCustomPreset(state.presetToRenameId, name);
        if (el.renamePresetModal) closeModal(el.renamePresetModal);
      }
    });
  }

  if (el.renamePresetName) {
    el.renamePresetName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && el.btnConfirmRenamePreset) el.btnConfirmRenamePreset.click();
      if (e.key === 'Escape' && el.btnCancelRenamePreset) el.btnCancelRenamePreset.click();
    });
  }

  const deletePresetModal = document.getElementById('delete-preset-modal');
  const btnCancelDeletePreset = document.getElementById('btn-cancel-delete-preset');
  const btnConfirmDeletePreset = document.getElementById('btn-confirm-delete-preset');

  if (btnCancelDeletePreset) {
    btnCancelDeletePreset.addEventListener('click', () => {
      if (deletePresetModal) closeModal(deletePresetModal);
    });
  }

  if (btnConfirmDeletePreset) {
    btnConfirmDeletePreset.addEventListener('click', () => {
      if (state.presetToDeleteId) {
        deleteCustomPreset(state.presetToDeleteId);
        state.presetToDeleteId = null;
      }
      if (deletePresetModal) closeModal(deletePresetModal);
    });
  }

  if (el.btnToggleLyricsPanel) {
    el.btnToggleLyricsPanel.addEventListener('click', () => {
      state.isRightPanelOpen = !state.isRightPanelOpen;
      if (el.rightPanel) el.rightPanel.classList.toggle('hidden', !state.isRightPanelOpen);
      el.btnToggleLyricsPanel.classList.toggle('active', state.isRightPanelOpen);
      if (state.isRightPanelOpen) {
        if (typeof showRpControls === 'function') showRpControls();
        updateLyricsPadding();
        state.forceSnapLyrics = true;
        state.forceLyricsScroll = true;
        state.lastActiveLyricIdx = -1;
        if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
        requestAnimationFrame(() => {
          updateLyricsPadding();
          state.forceSnapLyrics = true;
          state.forceLyricsScroll = true;
          state.lastActiveLyricIdx = -1;
          if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
        });
      }
      setTimeout(resizeCanvases, 150);
    });
  }

  let showRpControls = null;
  if (el.rightPanel) {
    let rpHideTimer = null;
    let lastRpMoveTs = 0;
    showRpControls = () => {
      const now = performance.now();
      if (now - lastRpMoveTs < 220 && el.rightPanel.classList.contains('rp-controls-visible')) return;
      lastRpMoveTs = now;
      el.rightPanel.classList.add('rp-controls-visible');
      if (rpHideTimer) clearTimeout(rpHideTimer);
      rpHideTimer = setTimeout(() => {
        rpHideTimer = null;
        el.rightPanel.classList.remove('rp-controls-visible');
      }, 1800);
    };
    el.rightPanel.addEventListener('mouseenter', showRpControls, { passive: true });
    el.rightPanel.addEventListener('pointermove', showRpControls, { passive: true });
    el.rightPanel.addEventListener('mouseleave', () => {
      lastRpMoveTs = 0;
      if (rpHideTimer) clearTimeout(rpHideTimer);
      rpHideTimer = setTimeout(() => {
        rpHideTimer = null;
        el.rightPanel.classList.remove('rp-controls-visible');
      }, 350);
    }, { passive: true });
  }

  if (el.btnCloseRightPanel) {
    el.btnCloseRightPanel.addEventListener('click', () => {
      state.isRightPanelOpen = false;
      if (el.rightPanel) el.rightPanel.classList.add('hidden');
      if (el.btnToggleLyricsPanel) el.btnToggleLyricsPanel.classList.remove('active');
      setTimeout(resizeCanvases, 150);
    });
  }

  if (el.rightPanelFallback) {
    el.rightPanelFallback.style.cursor = 'pointer';
    el.rightPanelFallback.addEventListener('click', () => {
      if (!state.currentTrack) {
        startWaveIfIdle();
      }
    });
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

  if (el.coverContainer) {
    el.coverContainer.style.cursor = 'pointer';
    bindCoverHoldZoom(el.coverContainer);
    el.coverContainer.addEventListener('click', (e) => {
      if (state.currentTrack && !el.coverContainer._zoomedFlag) {
        openTrackArtModal(state.currentTrack);
      } else if (!state.currentTrack) {
        if (e.target.closest('#btn-right-panel-art')) return;
        startWaveIfIdle();
      }
    });
  }

  const tvCoverEl = el.tvCover || document.getElementById('tv-cover');
  if (tvCoverEl) bindCoverHoldZoom(tvCoverEl);
  const plDetailCoverEl = document.getElementById('playlist-detail-cover');
  if (plDetailCoverEl) bindCoverHoldZoom(plDetailCoverEl);
  const albDetailCoverEl = document.getElementById('album-detail-cover');
  if (albDetailCoverEl) bindCoverHoldZoom(albDetailCoverEl);

  (function initPanelResize() {
    const edge = document.getElementById('panel-resize-edge');
    const panel = el.rightPanel || document.getElementById('right-panel');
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
          updateRightPanelTitleMarquee();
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
      if (typeof resizeCanvases === 'function') resizeCanvases();
      updateRightPanelTitleMarquee();
    };

    edge.addEventListener('pointerup', stopDrag);
    edge.addEventListener('pointercancel', stopDrag);

    edge.addEventListener('dblclick', () => {
      panel.style.width = '340px';
      panel.style.setProperty('--right-panel-width', '340px');
      localStorage.setItem('ailu_right_panel_width', '340px');
      if (typeof resizeCanvases === 'function') resizeCanvases();
      updateRightPanelTitleMarquee();
    });
  })();

  if (el.searchInput) {
    let searchTypingPauseTimer = null;
    window.__ailuCancelTypingSearch = () => {
      if (searchTypingPauseTimer) {
        clearTimeout(searchTypingPauseTimer);
        searchTypingPauseTimer = null;
      }
    };

    el.searchInput.addEventListener('input', (e) => {
      const val = e.target.value;
      if (searchTypingPauseTimer) {
        clearTimeout(searchTypingPauseTimer);
        searchTypingPauseTimer = null;
      }
      if (val && el.searchClearBtn) {
        el.searchClearBtn.classList.remove('hidden');
      } else if (el.searchClearBtn) {
        el.searchClearBtn.classList.add('hidden');
      }
      const trimmed = val.trim();
      if (!trimmed) {
        restoreDiscoverHomeState(true);
        return;
      }
      if (trimmed.length >= 2 && !(typeof window.isSupportedMusicUrl === 'function' && window.isSupportedMusicUrl(trimmed))) {
        searchTypingPauseTimer = setTimeout(() => {
          searchTypingPauseTimer = null;
          if (el.searchInput && el.searchInput.value.trim() === trimmed) {
            performSearch(trimmed, { fromTypingPause: true });
          }
        }, 480);
      }
    });

    el.searchInput.addEventListener('paste', () => {
      setTimeout(() => {
        if (!el.searchInput) return;
        const pasted = el.searchInput.value.trim();
        if (pasted && typeof window.isSupportedMusicUrl === 'function' && window.isSupportedMusicUrl(pasted)) {
          if (searchTypingPauseTimer) { clearTimeout(searchTypingPauseTimer); searchTypingPauseTimer = null; }
          performSearch(pasted);
        }
      }, 0);
    });

    el.searchInput.addEventListener('keydown', (e) => {
      if (typeof window.handleSearchOmniboxKeydown === 'function' && window.handleSearchOmniboxKeydown(e)) {
        return;
      }
      if (e.key === 'Enter') {
        if (searchTypingPauseTimer) { clearTimeout(searchTypingPauseTimer); searchTypingPauseTimer = null; }
        const val = el.searchInput.value.trim();
        if (val) performSearch(val);
      } else if (e.key === 'Escape') {
        if (searchTypingPauseTimer) { clearTimeout(searchTypingPauseTimer); searchTypingPauseTimer = null; }
        restoreDiscoverHomeState(true);
      }
    });
  }

  if (el.searchIconBtn) {
    el.searchIconBtn.addEventListener('click', () => {
      const val = el.searchInput ? el.searchInput.value.trim() : '';
      if (val) performSearch(val);
    });
  }

  if (el.searchClearBtn) {
    el.searchClearBtn.addEventListener('click', () => {
      restoreDiscoverHomeState(true);
    });
  }


  const showYtPlatform = localStorage.getItem('ailu_show_yt_platform') === '1';
  document.body.classList.toggle('show-yt-platform', showYtPlatform);

  function setPlatform(platform, triggerSearch = true) {
    if (platform === 'youtube' && localStorage.getItem('ailu_show_yt_platform') !== '1') {
      platform = 'ytmusic';
    }
    if (!['youtube', 'ytmusic', 'soundcloud'].includes(platform)) platform = 'ytmusic';
    state.platform = platform;
    localStorage.setItem('ailu_platform', platform);

    if (el.platformYt) el.platformYt.classList.toggle('active', platform === 'youtube');
    if (el.platformYtm) el.platformYtm.classList.toggle('active', platform === 'ytmusic');
    if (el.platformSc) el.platformSc.classList.toggle('active', platform === 'soundcloud');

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

    if (triggerSearch && el.searchInput && el.searchInput.value.trim()) {
      performSearch(el.searchInput.value);
    }
  }

  const savedPlatform = localStorage.getItem('ailu_platform') || 'ytmusic';
  setPlatform(savedPlatform, false);

  if (el.platformYt) el.platformYt.addEventListener('click', () => setPlatform('youtube'));
  if (el.platformYtm) el.platformYtm.addEventListener('click', () => setPlatform('ytmusic'));
  if (el.platformSc) el.platformSc.addEventListener('click', () => setPlatform('soundcloud'));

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
