// app-part-49.js - Ailu renderer application
    };

    if (btnCloseLyrics) btnCloseLyrics.addEventListener('click', dismissLyrics);
    if (btnLyrics) btnLyrics.addEventListener('click', dismissLyrics);
    if (btnCloseAudio) btnCloseAudio.addEventListener('click', dismissAudio);
    if (btnSettings) btnSettings.addEventListener('click', dismissAudio);

    syncOnboardingCallouts();
  }

  function initLyricsWarningsSetting() {
    const btn = document.getElementById('btn-lyrics-warnings');
    if (!btn) return;
    const isEnabled = localStorage.getItem('ailu_show_lyrics_warnings') !== '0';
    btn.classList.toggle('active', isEnabled);
    btn.addEventListener('click', () => {
      const next = btn.classList.toggle('active');
      localStorage.setItem('ailu_show_lyrics_warnings', next ? '1' : '0');
      if (state.currentTrack) {
        loadSyncedLyrics(state.currentTrack.title, state.currentTrack.artist, state.loadToken);
      } else {
        const warnEl = document.getElementById('lyrics-warn-badge');
        if (warnEl && !next) warnEl.classList.add('hidden');
      }
    });
  }

  cleanSidebarNavIcons();
  initHomeHero();
  applyHomeLayout();
  requestAnimationFrame(() => {
    document.body?.classList.remove('app-skeleton-boot');
  });
  applySidebarOrder();
  applyHomeSectionsOrder();
  initSidebarOrderCustomizer();
  initSidebarResizeAndLibrary();
  initOfflineMode();
  initLyricsCallout();
  syncOnboardingCallouts();
  initLyricsWarningsSetting();
  if (!state.currentTrack) {
    const saved = safeJson('ailu_last_playback_state', null);
    const restoreTrack = (saved && saved.track && saved.track.title) ? saved.track : ((state.history && state.history[0]) || null);
    if (restoreTrack) {
      state.currentTrack = restoreTrack;
      state.queue = (saved && Array.isArray(saved.queue) && saved.queue.length) ? saved.queue : [restoreTrack];
      state.queueIndex = (saved && saved.queueIndex >= 0 && saved.queueIndex < state.queue.length) ? saved.queueIndex : 0;
      state.isPlaying = false;
      state._pendingResumeTime = (saved && saved.currentTime > 2) ? saved.currentTime : 0;
      updateNowPlayingUI(restoreTrack);
      updateQueueBadge();
      if (state._pendingResumeTime > 0 && restoreTrack.duration > 0) {
        if (el.timeCurrent) el.timeCurrent.textContent = formatDuration(state._pendingResumeTime);
        scrubProgress = Math.max(0, Math.min(1, state._pendingResumeTime / restoreTrack.duration));
        hasDrawnPausedFrame = false;
        startVisualizers();
      }
      loadSyncedLyrics(restoreTrack.title, restoreTrack.artist, state.loadToken);
    }
  }
  dismissBootSkeleton();
  renderBlockedItemsSettings();
  initSearchFilterChips();
  initSearchHistory();
  initQueuePanel();
  initSpotifyPromo();
  initMouseNavInterceptor();
  initDesktopShortcutSetting();
  initDefaultSettingsStudio();
  initLikeAlbumTracksSetting();
  resizeCanvases();
  updateOfflineStorageUI();
  updateMusicFolderUI();
  updateDownloadFolderUI();
  if (!state.currentTrack) setLyricsEmpty(true);
  updateLyricsTranslationUI();
  applyCustomStyles();
  initProxyManager();
  initSongQualitySetting();
  const initCat = localStorage.getItem('ailu_settings_cat');
  if (initCat && initCat !== 'overview') {
    try { localStorage.setItem('ailu_settings_cat', initCat); } catch (_) {}
  }
  refreshStacks();
  requestAnimationFrame(() => requestAnimationFrame(refreshStacks));
  initTvk();
  if (typeof m3cInit === 'function') m3cInit();
  requestAnimationFrame(() => requestAnimationFrame(() => updateNavIndicator(false)));

  const heroBanner = document.querySelector('.ailu-hero-banner');
  if (heroBanner) {
    let heroRect = null;
    let heroRaf = 0;
    let lastClientX = 0;
    let lastClientY = 0;
    const invalidateHeroRect = () => { heroRect = null; };
    window.addEventListener('resize', invalidateHeroRect, { passive: true });
    heroBanner.addEventListener('pointerenter', () => {
      if (!document.body.classList.contains('perf')) {
        heroRect = heroBanner.getBoundingClientRect();
      }
    }, { passive: true });
    heroBanner.addEventListener('pointermove', (e) => {
      if (document.body.classList.contains('perf')) return;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      if (heroRaf) return;
      heroRaf = requestAnimationFrame(() => {
        heroRaf = 0;
        if (!heroRect) heroRect = heroBanner.getBoundingClientRect();
        if (!heroRect.width || !heroRect.height) return;
        const px = Math.max(-1, Math.min(1, ((lastClientX - heroRect.left) / heroRect.width) * 2 - 1));
        const py = Math.max(-1, Math.min(1, ((lastClientY - heroRect.top) / heroRect.height) * 2 - 1));
        heroBanner.style.setProperty('--px', px);
        heroBanner.style.setProperty('--py', py);
      });
    }, { passive: true });
    heroBanner.addEventListener('pointerleave', () => {
      if (heroRaf) { cancelAnimationFrame(heroRaf); heroRaf = 0; }
      heroRect = null;
      if (document.body.classList.contains('perf')) return;
      heroBanner.style.setProperty('--px', 0);
      heroBanner.style.setProperty('--py', 0);
    }, { passive: true });
  }

  (function initPack17MasterFixes() {
