// app-part-26.js - Ailu renderer application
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

  function updateEngineWidthVar() {
    const container = document.querySelector('.platform-switch-container');
    if (!container) return;
    const isHidden = document.body.classList.contains('hide-engine-btns') || document.body.classList.contains('ailu-library-on');
    if (isHidden) {
      document.documentElement.style.setProperty('--engine-w', '0px');
      document.documentElement.style.setProperty('--engine-gap', '0px');
    } else {
      const isCompact = document.body.classList.contains('compact-engine-btns');
      const w = isCompact ? 124 : (container.offsetWidth || 435);
      if (w > 0) {
        document.documentElement.style.setProperty('--engine-w', `${w}px`);
        document.documentElement.style.setProperty('--engine-gap', '16px');
      }
    }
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
        showToast('Warning: YouTube may return non-music videos and load slower than YouTube Music', 'warning', 5000);
      } else if (state.platform === 'youtube') {
        setPlatform('ytmusic', false);
      }
      updateEngineWidthVar();
      setTimeout(updateEngineWidthVar, 350);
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
      updateEngineWidthVar();
      setTimeout(updateEngineWidthVar, 350);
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
      updateEngineWidthVar();
      setTimeout(updateEngineWidthVar, 350);
    });
  }

  const isAiluLibOn = localStorage.getItem('ailu_library_enabled') !== '0';
  const isAiluStreamOn = localStorage.getItem('ailu_library_streaming') === '1';
  document.body.classList.toggle('ailu-library-on', isAiluLibOn);
  updateEngineWidthVar();

  const btnAiluLibrary = document.getElementById('btn-ailu-library');
  if (btnAiluLibrary) {
    btnAiluLibrary.classList.toggle('active', isAiluLibOn);
    btnAiluLibrary.addEventListener('click', () => {
      const next = !btnAiluLibrary.classList.contains('active');
      btnAiluLibrary.classList.toggle('active', next);
      localStorage.setItem('ailu_library_enabled', next ? '1' : '0');
      document.body.classList.toggle('ailu-library-on', next);
      updateEngineWidthVar();
      setTimeout(updateEngineWidthVar, 350);
      const q = (el.searchInput && el.searchInput.value.trim()) || state.searchQuery || '';
      if (q) performSearch(q);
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
    btnPersistSound.classList.toggle('active', soundPersistenceEnabled);
    btnPersistSound.addEventListener('click', () => {
      const next = !btnPersistSound.classList.contains('active');
      btnPersistSound.classList.toggle('active', next);
      soundPersistenceEnabled = next;
      localStorage.setItem('ailu_persist_sound_settings', next ? '1' : '0');
      if (next) persistSoundSettings();
    });
  }

  if (el.btnPlayPause) el.btnPlayPause.addEventListener('click', togglePlayPause);
  if (el.btnNext) setupSeekOrSkipButton(el.btnNext, playNext, 5);
  if (el.btnPrev) setupSeekOrSkipButton(el.btnPrev, playPrev, -5);

  if (el.btnShuffle) {
    el.btnShuffle.classList.toggle('active', state.isShuffle);
    el.btnShuffle.addEventListener('click', () => {
      state.isShuffle = !state.isShuffle;
      localStorage.setItem('ailu_shuffle', state.isShuffle ? '1' : '0');
      el.btnShuffle.classList.toggle('active', state.isShuffle);
    });
  }

  if (el.btnRepeat) {
    el.btnRepeat.classList.toggle('active', state.isRepeat);
    el.btnRepeat.addEventListener('click', () => {
      state.isRepeat = !state.isRepeat;
      localStorage.setItem('ailu_repeat', state.isRepeat ? '1' : '0');
      el.btnRepeat.classList.toggle('active', state.isRepeat);
    });
  }

  window.toggleShuffle = () => el.btnShuffle && el.btnShuffle.click();
  window.toggleRepeat = () => el.btnRepeat && el.btnRepeat.click();

  function updateVolumeSliderFill() {
    const slider = (el && el.volumeSlider) || document.getElementById('volume-slider');
    if (!slider) return;
    const slBox = slider.closest('.sl') || slider.parentElement;
    const v = state.isMuted ? 0 : (state.volume !== undefined ? state.volume : parseFloat(slider.value) || 0);
    if (slBox && slBox.classList.contains('sl')) slBox.style.setProperty('--v', String(v));
    slider.style.setProperty('--v', String(v));
  }
  window.updateVolumeSliderFill = updateVolumeSliderFill;

  function ensureVolumeSliderDOM() {
    const slider = (el && el.volumeSlider) || document.getElementById('volume-slider');
    if (!slider) return;
    if (slider.parentElement && slider.parentElement.classList.contains('sl')) {
      updateVolumeSliderFill();
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'sl volume-sl';
    wrap.dataset.enhanced = 'true';
    wrap.innerHTML = '<div class="sl-inactive"></div><div class="sl-active"></div>';
    slider.parentNode.insertBefore(wrap, slider);
    wrap.appendChild(slider);
    slider.classList.add('sl-done');
    slider.dataset.enhanced = 'true';
    updateVolumeSliderFill();
  }

  function persistVolumeState() {
    try {
      localStorage.setItem('ailu_volume', String(state.volume));
      localStorage.setItem('ailu_muted', state.isMuted ? '1' : '0');
    } catch (e) {}
    updateVolumeSliderFill();
  }

  if (el.volumeSlider) {
    ensureVolumeSliderDOM();
    el.volumeSlider.value = String(state.volume);
    updateVolumeSliderFill();
    if (state.isMuted) {
      if (el.volumeIcon) el.volumeIcon.classList.add('hidden');
      if (el.volumeMutedIcon) el.volumeMutedIcon.classList.remove('hidden');
    }
    const volGroup = el.volumeSlider.closest('.volume-control-group') || el.volumeSlider;
    volGroup.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.deltaY < 0 ? 0.05 : -0.05;
      state.volume = Math.max(0, Math.min(1, Math.round((state.volume + step) * 100) / 100));
      if (state.volume > 0 && state.isMuted) state.isMuted = false;
      el.volumeSlider.value = String(state.volume);
      el.volumeSlider.dispatchEvent(new Event('input'));
    }, { passive: false });
    el.volumeSlider.addEventListener('input', (e) => {
      state.volume = parseFloat(e.target.value);
      state.isMuted = false;
      if (el.volumeIcon) el.volumeIcon.classList.remove('hidden');
      if (el.volumeMutedIcon) el.volumeMutedIcon.classList.add('hidden');
      persistVolumeState();
      applyAudioSettings();
    });
  }

  if (el.btnVolumeMute) {
    el.btnVolumeMute.addEventListener('click', () => {
      state.isMuted = !state.isMuted;
      if (state.isMuted) {
        if (el.volumeIcon) el.volumeIcon.classList.add('hidden');
        if (el.volumeMutedIcon) el.volumeMutedIcon.classList.remove('hidden');
      } else {
        if (el.volumeIcon) el.volumeIcon.classList.remove('hidden');
        if (el.volumeMutedIcon) el.volumeMutedIcon.classList.add('hidden');
      }
      persistVolumeState();
      applyAudioSettings();
    });
  }

  if (el.btnToggleFav) {
    el.btnToggleFav.addEventListener('click', () => {
      if (state.currentTrack) toggleFavoriteTrack(state.currentTrack);
    });
  }

  if (el.btnClearHistory) {
    el.btnClearHistory.addEventListener('click', () => {
      state.history = [];
      localStorage.setItem('devsize_history', '[]');
      renderHistoryView();
    });
  }

  if (el.btnClearQueue) {
    el.btnClearQueue.addEventListener('click', () => {
      state.isRadioQueue = false;
      state.queue = [];
      state.queueIndex = -1;
      state.queueHistory = [];
      updateQueueBadge();
      renderQueueView();
    });
  }

  const btnTogglePlaylistSearch = document.getElementById('btn-toggle-playlist-search');
  const playlistSearchBox = document.getElementById('playlist-search-box');
  if (btnTogglePlaylistSearch && playlistSearchBox) {
    btnTogglePlaylistSearch.addEventListener('click', () => {
      const isOpen = playlistSearchBox.classList.toggle('open');
      if (isOpen) {
        if (el.playlistSearchInput) el.playlistSearchInput.focus();
      } else {
        if (el.playlistSearchInput) {
          el.playlistSearchInput.value = '';
          if (state.currentPlaylistId) openPlaylistDetail(state.currentPlaylistId);
        }
      }
    });
  }
  if (el.playlistSearchInput) {
    el.playlistSearchInput.addEventListener('input', () => {
      if (state.currentPlaylistId) openPlaylistDetail(state.currentPlaylistId);
    });
    if (playlistSearchBox) {
      el.playlistSearchInput.addEventListener('blur', () => {
        if (!el.playlistSearchInput.value.trim()) {
          playlistSearchBox.classList.remove('open');
        }
      });
    }
  }
  if (el.btnBackPlaylists) el.btnBackPlaylists.addEventListener('click', () => switchView('discover'));

  const deletePlaylistModal = document.getElementById('delete-playlist-modal');
  const deletePlaylistMsg = document.getElementById('delete-playlist-msg');
  const btnCancelDeletePlaylist = document.getElementById('btn-cancel-delete-playlist');
  const btnConfirmDeletePlaylist = document.getElementById('btn-confirm-delete-playlist');

  if (el.btnDeletePlaylist) {
    el.btnDeletePlaylist.addEventListener('click', () => {
      const pl = state.playlists.find(p => p.id === state.currentPlaylistId);
      if (!pl) return;
      if (deletePlaylistMsg) deletePlaylistMsg.textContent = `Delete playlist "${pl.name}"? This action cannot be undone.`;
      if (deletePlaylistModal) openModal(deletePlaylistModal);
    });
  }

  if (btnCancelDeletePlaylist && deletePlaylistModal) {
    btnCancelDeletePlaylist.addEventListener('click', () => {
      closeModal(deletePlaylistModal);
    });
  }

  if (btnConfirmDeletePlaylist && deletePlaylistModal) {
    btnConfirmDeletePlaylist.addEventListener('click', () => {
      deleteCurrentPlaylist();
      closeModal(deletePlaylistModal);
      showToast('Playlist deleted');
    });
  }



  function setCpmTab(tab, animate = true) {
    const tabs = document.querySelectorAll('#cpm-tabs button');
    const paneNew = document.getElementById('cpm-pane-new');
    const paneImport = document.getElementById('cpm-pane-import');
    if (!paneNew || !paneImport) return;

    tabs.forEach(b => {
      b.classList.toggle('active', b.dataset.cpmTab === tab);
    });

    if (tab === 'new') {
      paneNew.classList.remove('hidden');
      paneImport.classList.add('hidden');
      if (animate) {
        paneNew.classList.remove('cpmSlideIn');
        void paneNew.offsetWidth;
        paneNew.classList.add('cpmSlideIn');
      }
      if (el.newPlaylistInput) el.newPlaylistInput.focus();
    } else {
      paneImport.classList.remove('hidden');
      paneNew.classList.add('hidden');
      if (animate) {
        paneImport.classList.remove('cpmSlideIn');
        void paneImport.offsetWidth;
        paneImport.classList.add('cpmSlideIn');
      }
    }
  }

  const cpmTabs = document.getElementById('cpm-tabs');
  if (cpmTabs) {
    cpmTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cpm-tab]');
      if (!btn) return;
      setCpmTab(btn.dataset.cpmTab, true);
    });
  }

  function returnToCreatePlaylistImport() {
    [
      document.getElementById('link-import-modal'),
      document.getElementById('spotify-import-modal'),
      document.getElementById('apple-import-modal')
    ].forEach(m => {
      if (m) {
        m.classList.remove('visible');
        m.classList.add('hidden');
      }
    });
    const cpm = document.getElementById('create-playlist-modal');
    if (cpm) {
      setCpmTab('import', false);
      openModal(cpm);
      const card = cpm.querySelector('.dialog-card');
      if (card) {
        card.classList.remove('cpm-slide-from-left');
        void card.offsetWidth;
        card.classList.add('cpm-slide-from-left');
        setTimeout(() => card.classList.remove('cpm-slide-from-left'), 250);
      }
    }
  }

  ['btn-spotify-back', 'btn-apple-back', 'btn-link-back'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        const parentModal = btn.closest('.modal-backdrop');
        if (parentModal && !parentModal._openedFromCpm) {
          if (parentModal.id === 'spotify-import-modal' && typeof closeSpotifyImportModal === 'function') {
            closeSpotifyImportModal();
          } else {
            closeModal(parentModal);
          }
          return;
        }
        returnToCreatePlaylistImport();
      });
    }
  });

  ['btn-close-cpm', 'btn-cancel-cpm-import', 'btn-close-spotify-modal'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        const parentModal = btn.closest('.modal-backdrop');
        if (!parentModal) return;
        if (parentModal.id === 'spotify-import-modal' && typeof closeSpotifyImportModal === 'function') {
          closeSpotifyImportModal();
        } else {
          closeModal(parentModal);
        }
      });
    }
  });

  let backdropMouseDownTarget = null;
  document.addEventListener('mousedown', (e) => {
    backdropMouseDownTarget = (e.target && e.target.classList && e.target.classList.contains('modal-backdrop'))
      ? e.target
      : null;
  });
  document.addEventListener('click', (e) => {
    const target = e.target;
    const pressedBackdrop = backdropMouseDownTarget;
    backdropMouseDownTarget = null;
    if (!target || target !== pressedBackdrop || !target.classList || !target.classList.contains('modal-backdrop')) return;
    if (target.classList.contains('hidden')) return;
    if (target.id === 'tools-install-modal' && (!state || !state.toolsReady)) return;
    if (target.id === 'spotify-import-modal' && typeof closeSpotifyImportModal === 'function') {
      closeSpotifyImportModal();
    } else {
      closeModal(target);
    }
  });

  if (el.btnNewPlaylist) {
    el.btnNewPlaylist.addEventListener('click', () => {
      setCpmTab('new', false);
      if (el.newPlaylistInput) el.newPlaylistInput.value = '';
      if (el.createPlaylistModal) openModal(el.createPlaylistModal);
      if (el.newPlaylistInput) el.newPlaylistInput.focus();
    });
  }

  if (el.btnCancelNewPlaylist) {
    el.btnCancelNewPlaylist.addEventListener('click', () => {
      if (el.createPlaylistModal) closeModal(el.createPlaylistModal);
    });
  }

  if (el.btnConfirmNewPlaylist) {
    el.btnConfirmNewPlaylist.addEventListener('click', () => {
      const name = el.newPlaylistInput ? el.newPlaylistInput.value : '';
      if (name.trim()) {
        createPlaylist(name);
        if (el.createPlaylistModal) closeModal(el.createPlaylistModal);
      }
    });
  }

  if (el.newPlaylistInput) {
    el.newPlaylistInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && el.btnConfirmNewPlaylist) el.btnConfirmNewPlaylist.click();
      if (e.key === 'Escape' && el.btnCancelNewPlaylist) el.btnCancelNewPlaylist.click();
    });
  }

  if (el.btnCancelAddPlaylist) {
    el.btnCancelAddPlaylist.addEventListener('click', () => {
      if (el.addToPlaylistModal) closeModal(el.addToPlaylistModal);
    });
  }

  const btnCloseAddPlaylist = document.getElementById('btn-close-add-playlist-modal');
  if (btnCloseAddPlaylist) {
    btnCloseAddPlaylist.addEventListener('click', () => {
      if (el.addToPlaylistModal) closeModal(el.addToPlaylistModal);
    });
  }

  const btnCreatePlFromAdd = document.getElementById('btn-create-pl-from-add-modal');
  if (btnCreatePlFromAdd) {
    btnCreatePlFromAdd.addEventListener('click', () => {
      if (el.addToPlaylistModal) closeModal(el.addToPlaylistModal);
      if (el.createPlaylistModal) {
        setCpmTab('new', false);
        if (el.newPlaylistInput) el.newPlaylistInput.value = '';
        openModal(el.createPlaylistModal);
        if (el.newPlaylistInput) el.newPlaylistInput.focus();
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

  function createDropletSpring(el, opts) {
    opts = opts || {};
    const STIFFNESS = 0.12;
    const DAMPING = 0.68;
    const dir = opts.from === 'top' ? -1 : 1;
    const baseX = opts.baseX || '0px';

    let isOpen = false, animT = 0, velocity = 0, rafId = null;

    function render() {
      const translateY = Math.max(0, (1 - animT) * 100) * dir;
      const scaleX = 1 - velocity * 0.12;
      const scaleY = 1 + velocity * 0.12;
      el.style.transform = 'translate3d(' + baseX + ', ' + translateY + '%, 0) scale(' + scaleX + ', ' + scaleY + ')';
    }

    function isReduced() {
      return document.body.classList.contains('perf') ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function step() {
      if (isOpen) {
        const force = (1 - animT) * STIFFNESS;
        velocity = (velocity + force) * DAMPING;
        animT += velocity;
        if (Math.abs(1 - animT) < 0.002 && Math.abs(velocity) < 0.002) {
          animT = 1;
          velocity = 0;
          render();
          rafId = null;
          if (opts.onOpened) opts.onOpened();
          return;
        }
      } else {
        velocity = (velocity - animT * 0.18) * 0.62;
        animT = Math.max(0, animT + velocity);
        if (animT <= 0.003) {
          animT = 0;
          velocity = 0;
          render();
          rafId = null;
          if (opts.onClosed) opts.onClosed();
          return;
        }
      }
      render();
      rafId = requestAnimationFrame(step);
    }

    function open() {
      if (isReduced()) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        isOpen = true;
        animT = 1;
        velocity = 0;
        el.style.transition = 'transform 150ms ease';
        el.style.transform = 'translate3d(' + baseX + ', 0%, 0) scale(1, 1)';
        setTimeout(() => {
          if (isOpen) {
            el.style.transition = '';
            if (opts.onOpened) opts.onOpened();
          }
        }, 150);
        return;
      }
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      isOpen = true;
      el.style.transition = '';
      if (animT === 0) {
        velocity = 0;
        render();
      }
      rafId = requestAnimationFrame(step);
    }

    function close() {
      if (isReduced()) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        isOpen = false;
        animT = 0;
        velocity = 0;
        el.style.transition = 'transform 150ms ease';
        el.style.transform = 'translate3d(' + baseX + ', ' + (100 * dir) + '%, 0) scale(1, 1)';
        setTimeout(() => {
          if (!isOpen) {
            el.style.transition = '';
            if (opts.onClosed) opts.onClosed();
          }
        }, 150);
        return;
      }
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      isOpen = false;
      el.style.transition = '';
      rafId = requestAnimationFrame(step);
    }

    function toggle(forceOpen) {
      const target = forceOpen !== undefined ? forceOpen : !isOpen;
      if (target) open();
      else close();
    }

    return {
      open,
      close,
      toggle,
      get isOpen() { return isOpen; },
      render,
      step
    };
  }
  window.createDropletSpring = createDropletSpring;

  function attachWheelStepCarousel(track, itemSelector) {
    if (!track || track._wheelStepBound) return;
    track._wheelStepBound = true;
    let activeIdx = 0;
    let scrollPos = 0;
    let targetRaf = null;
    let wheelDebounceTimer = null;

    function snapStep() {
      const items = itemSelector ? track.querySelectorAll(itemSelector) : track.children;
      if (!items.length) { targetRaf = null; return; }
      activeIdx = Math.max(0, Math.min(items.length - 1, activeIdx));
      scrollPos += (activeIdx - scrollPos) * 0.25;
      const targetItem = items[activeIdx];
      const targetOffset = targetItem ? (targetItem.offsetLeft - track.offsetLeft) : 0;
      const currentOffset = track.scrollLeft;
      const nextScroll = currentOffset + (targetOffset - currentOffset) * 0.25;
      track.scrollLeft = nextScroll;
      if (Math.abs(targetOffset - nextScroll) > 0.5) {
        targetRaf = requestAnimationFrame(snapStep);
      } else {
        track.scrollLeft = targetOffset;
        scrollPos = activeIdx;
        targetRaf = null;
      }
    }

    track.addEventListener('wheel', (e) => {
      const items = itemSelector ? track.querySelectorAll(itemSelector) : track.children;
      if (items.length <= 1) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 2) return;
      e.preventDefault();
      if (wheelDebounceTimer) return;
      wheelDebounceTimer = setTimeout(() => { wheelDebounceTimer = null; }, 65);

      if (delta > 0 && activeIdx < items.length - 1) {
        activeIdx++;
      } else if (delta < 0 && activeIdx > 0) {
        activeIdx--;
      }
      if (!targetRaf) targetRaf = requestAnimationFrame(snapStep);
    }, { passive: false });
  }
  window.attachWheelStepCarousel = attachWheelStepCarousel;

  const audioCard = document.querySelector('.audio-menu-card');
  if (audioCard) audioCard.addEventListener('click', (e) => e.stopPropagation());

  const wheelTracks = audioCard ? audioCard.querySelectorAll('.preset-wheel, .buffer-wheel, .carousel-track, .audio-presets-wheel, [data-carousel]') : [];
  wheelTracks.forEach(tr => attachWheelStepCarousel(tr));
  if (el.presetsContainer) attachWheelStepCarousel(el.presetsContainer, '.preset-chip');

  function closeConnected() {
    if (!audioCard?.classList.contains('connected-editor')) return;
    audioCard.classList.add('connected-closing');
    if (typeof syncAudioEditorObserverState === 'function') syncAudioEditorObserverState();
    setTimeout(() => {
      audioCard.classList.remove('connected-editor', 'connected-closing', 'connected-entering');
      audioCard.style.transform = '';
      if (el.audioSettingsModal) el.audioSettingsModal.appendChild(audioCard);
      if (typeof syncAudioEditorObserverState === 'function') syncAudioEditorObserverState();
    }, 190);
  }
  function toggleConnectedAudio(open) {
    const playbar = document.getElementById('playbar');
    if (!getAdv('connected_audio', true)) {
      if (audioCard && el.audioSettingsModal && audioCard.parentElement !== el.audioSettingsModal) {
        audioCard.classList.remove('connected-editor', 'connected-closing', 'connected-entering');
        audioCard.style.transform = '';
        el.audioSettingsModal.appendChild(audioCard);
      }
      if (open !== false && el.audioSettingsModal) openModal(el.audioSettingsModal);
      if (typeof syncAudioEditorObserverState === 'function') syncAudioEditorObserverState();
      return;
    }
    const isOpen = audioCard?.classList.contains('connected-editor');
    if (open === false || (open === undefined && isOpen)) {
      closeConnected();
    } else if (audioCard && playbar) {
      audioCard.classList.remove('connected-closing');
      audioCard.classList.add('connected-editor', 'connected-entering');
      audioCard.style.transform = '';
      playbar.parentNode.insertBefore(audioCard, playbar);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          audioCard.classList.remove('connected-entering');
        });
      });
      if (typeof syncAudioEditorObserverState === 'function') syncAudioEditorObserverState();
    }
  }

  if (el.btnOpenSettings) {
    el.btnOpenSettings.addEventListener('click', (e) => {
      e.stopPropagation();
      const tempoTab = document.querySelector('.audio-tab[data-audio-tab="tempo"]') || document.querySelector('.audio-tab');
      if (tempoTab) tempoTab.click();
      toggleConnectedAudio();
      refreshStacks();
    });
  }

  if (el.btnCloseSettings) {
    el.btnCloseSettings.addEventListener('click', () => {
      if (audioCard?.classList.contains('connected-editor')) toggleConnectedAudio(false);
      else if (el.audioSettingsModal) closeModal(el.audioSettingsModal);
    });
  }

  document.addEventListener('click', (e) => {
    if (audioCard?.classList.contains('connected-editor') && !audioCard.contains(e.target) && !el.btnOpenSettings?.contains(e.target)) toggleConnectedAudio(false);
  });

  if (el.audioSettingsModal) {
    el.audioSettingsModal.addEventListener('click', (e) => {
      if (e.target === el.audioSettingsModal) closeModal(el.audioSettingsModal);
    });
  }

  if (el.btnOpenVisualSettings) {
    el.btnOpenVisualSettings.addEventListener('click', () => {
      if (el.visualSettingsModal) openModal(el.visualSettingsModal);
    });
  }

  if (el.btnCloseVisualSettings) {
    el.btnCloseVisualSettings.addEventListener('click', () => {
      if (el.visualSettingsModal) closeModal(el.visualSettingsModal);
    });
  }

  if (el.visualSettingsModal) {
    el.visualSettingsModal.addEventListener('click', (e) => {
      if (e.target === el.visualSettingsModal) closeModal(el.visualSettingsModal);
    });
  }

  if (el.btnToggleHqAudio) {
    el.btnToggleHqAudio.addEventListener('click', () => {
      state.hqEnabled = !state.hqEnabled;
      el.btnToggleHqAudio.classList.toggle('active', state.hqEnabled);
      
      if (el.hqPanelWrapper) {
        el.hqPanelWrapper.classList.toggle('expanded', state.hqEnabled);
        if (el.hqEnhancerCard) el.hqEnhancerCard.classList.toggle('is-expanded', state.hqEnabled);
      }
      initAudioContext();
      updateHqRouting();
      persistSoundSettings();
    });
  }

  if (el.hqPresetChips) {
    el.hqPresetChips.forEach(chip => {
      chip.addEventListener('click', () => {
        el.hqPresetChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        state.hqSettings.preset = chip.dataset.preset;

        let v = 0, a = 0, b = 0;
        if (state.hqSettings.preset === 'studio') { v = 0; a = 0; b = 0; }
        else if (state.hqSettings.preset === 'vinyl') { v = 15; a = -15; b = 25; }
        else if (state.hqSettings.preset === 'concert') { v = -10; a = 30; b = 15; }

        if (el.sliderHqVocal) { el.sliderHqVocal.value = v; el.valHqVocal.textContent = (v > 0 ? '+' : '') + v + '%'; state.hqSettings.vocal = v; }
        if (el.sliderHqAir) { el.sliderHqAir.value = a; el.valHqAir.textContent = (a > 0 ? '+' : '') + a + '%'; state.hqSettings.air = a; }
        if (el.sliderHqBass) { el.sliderHqBass.value = b; el.valHqBass.textContent = (b > 0 ? '+' : '') + b + '%'; state.hqSettings.bass = b; }

        applyHqSettings();
      });
    });
  }

  ['Vocal', 'Air', 'Bass'].forEach(type => {
    const slider = el[`sliderHq${type}`];
    const valDisplay = el[`valHq${type}`];
    if (slider) {
      slider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (valDisplay) valDisplay.textContent = (val > 0 ? '+' : '') + val + '%';
        state.hqSettings[type.toLowerCase()] = val;
        if (el.hqPresetChips) el.hqPresetChips.forEach(c => c.classList.remove('active'));
        applyHqSettings();
      });
    }
  });

  if (el.hqEngineSelect) {
    el.hqEngineSelect.addEventListener('change', (e) => {
      state.hqSettings.engine = e.target.value;
      applyHqSettings();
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
        if (el.hqEngineSelect) {
          el.hqEngineSelect.value = val;
          el.hqEngineSelect.dispatchEvent(new Event('change'));
        }
        hqDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      hqDropdown.classList.remove('open');
    });
  }

  const slSpeed = document.getElementById('slider-speed') || el.sliderSpeed;
  if (slSpeed) {
    slSpeed.addEventListener('input', (e) => {
      setUnifiedSpeed(e.target.value);
    });
    slSpeed.addEventListener('dblclick', () => {
      setUnifiedSpeed(1.0);
    });
  }
  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'slider-speed') {
      setUnifiedSpeed(e.target.value);
    }
  });
  document.addEventListener('dblclick', (e) => {
    if (e.target && e.target.id === 'slider-speed') {
      setUnifiedSpeed(1.0);
