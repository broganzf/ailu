// app-part-48.js - Ailu renderer application
            state.queue = [...head];
            state._autoplayPool = [];
            state._autoplayAnchorSeeds = null;
            if (typeof ensureAutoplayBuffer === 'function') ensureAutoplayBuffer();
            if (typeof updateQueueBadge === 'function') updateQueueBadge();
            if (state.currentView === 'queue' && typeof renderQueueView === 'function') {
              renderQueueView();
            }
            if (typeof window.refreshQueuePanel === 'function') {
              window.refreshQueuePanel();
            }
            feed._lastSig = '';
            renderSidebarLibraryFeed(false);
          }
        });
      }
      frag.appendChild(autoplayBar);

      const startIdx = Math.max(0, state.queueIndex + 1);
      const upcoming = (state.queue || []).slice(startIdx, startIdx + 40);
      if (upcoming.length > 0) {
        const lblNext = document.createElement('div');
        lblNext.className = 'sb-lib-section-label';
        lblNext.textContent = t('Next up');
        frag.appendChild(lblNext);
        upcoming.forEach((tr, i) => {
          const qIdx = startIdx + i;
          frag.appendChild(makeTrackCard(tr, state.queue, qIdx, {
            actionTitle: 'Remove from queue',
            actionIcon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
            onAction: () => { removeTrackFromQueue(qIdx); renderSidebarLibraryFeed(); }
          }));
        });
      }
      const recent = (state.history || []).slice(0, 20);
      if (recent.length > 0) {
        const lblRec = document.createElement('div');
        lblRec.className = 'sb-lib-section-label';
        lblRec.textContent = t('Recently played');
        frag.appendChild(lblRec);
        recent.forEach((tr, idx) => {
          frag.appendChild(makeTrackCard(tr, recent, idx));
        });
      }
      if (!state.currentTrack && upcoming.length === 0 && recent.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-hint';
        empty.style.padding = '28px 12px';
        empty.textContent = t('Queue is empty');
        frag.appendChild(empty);
      }
    }

    Array.from(frag.querySelectorAll('.sb-lib-row')).forEach((r, i) => r.style.setProperty('--i', String(i)));
    feed.appendChild(frag);
    if (prevScrollTop > 0) feed.scrollTop = prevScrollTop;
    const btnSbSettings = document.getElementById('btn-sb-settings');
    if (btnSbSettings) btnSbSettings.classList.toggle('active', state.currentView === 'settings');
    if (typeof window.applySidebarLibFilter === 'function') {
      window.applySidebarLibFilter();
    } else {
      feed.classList.toggle('sb-feed-sparse', feed.querySelectorAll('.sb-lib-row').length <= 4);
    }
  }
  window.renderSidebarLibraryFeed = renderSidebarLibraryFeed;

  function initSidebarResizeAndLibrary() {
    const edge = document.getElementById('sidebar-resize-edge');
    const sidebar = document.getElementById('sidebar');
    const feed = document.getElementById('sidebar-library-feed');
    if (!edge || !sidebar) return;

    if (feed && !feed._reorderInit) {
      feed._reorderInit = true;
      initListReordering({
        container: feed,
        itemSelector: '.sb-lib-row[data-sb-group]',
        isFilterActive: () => currentSidebarLibFilter !== 'playlists',
        setOrder: (fromIdx, toIdx) => {
          const rows = Array.from(feed.querySelectorAll('.sb-lib-row[data-sb-group]'));

          const currentPinned = getSidebarPinnedTracks();
          const orderedKeys = rows
            .filter(r => r.dataset.sbGroup === 'pinned-track')
            .map(r => r.dataset.sbKey)
            .filter(Boolean);
          if (orderedKeys.length > 0 && currentPinned.length > 0) {
            const trackMap = new Map();
            currentPinned.forEach(t => {
              const k = getTrackCanonicalId(t);
              if (k && !trackMap.has(k)) trackMap.set(k, t);
            });
            const reorderedPinned = [];
            orderedKeys.forEach(k => {
              if (trackMap.has(k)) {
                reorderedPinned.push(trackMap.get(k));
                trackMap.delete(k);
              }
            });
            trackMap.forEach(t => reorderedPinned.push(t));
            localStorage.setItem('ailu_sidebar_pinned_tracks', JSON.stringify(reorderedPinned.slice(0, 50)));
          }

          const currentLibTracks = getSidebarLibraryTracks();
          const orderedUnpinnedTrackKeys = rows
            .filter(r => r.dataset.sbGroup === 'unpinned-track')
            .map(r => r.dataset.sbKey)
            .filter(Boolean);
          if (orderedUnpinnedTrackKeys.length > 0 && currentLibTracks.length > 0) {
            const libMap = new Map();
            currentLibTracks.forEach(t => {
              const k = getTrackCanonicalId(t);
              if (k && !libMap.has(k)) libMap.set(k, t);
            });
            const reorderedLib = [];
            orderedUnpinnedTrackKeys.forEach(k => {
              if (libMap.has(k)) {
                reorderedLib.push(libMap.get(k));
                libMap.delete(k);
              }
            });
            libMap.forEach(t => reorderedLib.push(t));
            try { localStorage.setItem(SIDEBAR_LIBRARY_TRACKS_KEY, JSON.stringify(reorderedLib.slice(0, 200))); } catch (_) {}
            localStorage.setItem('ailu_sb_lib_sort', 'Custom');
            const sortLbl = document.getElementById('sb-lib-sort-label');
            if (sortLbl) sortLbl.textContent = typeof t === 'function' ? t('Custom') : 'Custom';
          }

          const orderedPinnedPlIds = rows
            .filter(r => r.dataset.sbGroup === 'pinned-pl')
            .map(r => r.dataset.playlistId)
            .filter(Boolean);
          localStorage.setItem('ailu_pinned_playlists', JSON.stringify(orderedPinnedPlIds));

          const orderedUnpinnedPlIds = rows
            .filter(r => r.dataset.sbGroup === 'unpinned-pl')
            .map(r => r.dataset.playlistId)
            .filter(Boolean);
          const orderedAllPlIds = [...orderedPinnedPlIds, ...orderedUnpinnedPlIds];
          if (orderedAllPlIds.length > 0) {
            localStorage.setItem('ailu_sidebar_custom_order', JSON.stringify(orderedAllPlIds));
            localStorage.setItem('ailu_sb_lib_sort', 'Custom');
            const sortLbl = document.getElementById('sb-lib-sort-label');
            if (sortLbl) sortLbl.textContent = typeof t === 'function' ? t('Custom') : 'Custom';
          }
          if (Array.isArray(state.playlists) && orderedAllPlIds.length > 0) {
            const plMap = new Map(state.playlists.map(p => [String(p.id), p]));
            const reorderedPlaylists = [];
            orderedAllPlIds.forEach(id => {
              const pl = plMap.get(String(id));
              if (pl) {
                reorderedPlaylists.push(pl);
                plMap.delete(String(id));
              }
            });
            plMap.forEach(p => reorderedPlaylists.push(p));
            state.playlists = reorderedPlaylists;
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            if (typeof renderPlaylistsList === 'function') renderPlaylistsList();
          }

          feed._lastSig = '';
          if (typeof renderSidebarLibraryFeed === 'function') {
            renderSidebarLibraryFeed(false);
          }
        }
      });
    }

    const btnSbPresets = document.getElementById('btn-sb-presets');
    const btnSbNewPl = document.getElementById('btn-sb-new-playlist');
    const btnSbSettings = document.getElementById('btn-sb-settings');

    if (btnSbPresets) {
      btnSbPresets.addEventListener('click', (e) => {
        e.stopPropagation();
        openDrawerState = openDrawerState === 'presets' ? null : 'presets';
        applyDrawerState(btnSbPresets);
      });
    }
    if (btnSbNewPl) {
      btnSbNewPl.addEventListener('click', (e) => {
        e.stopPropagation();
        setCpmTab('new', false);
        if (el.btnNewPlaylist) el.btnNewPlaylist.click();
      });
    }
    if (btnSbSettings) {
      btnSbSettings.addEventListener('click', (e) => {
        e.stopPropagation();
        switchView('settings');
      });
    }

    function updateSidebarSplitCovers() {
      const urls = [];
      const pushFromList = (list) => {
        if (!Array.isArray(list)) return;
        for (const item of list) {
          if (urls.length >= 4) break;
          if (!item) continue;
          const u = (typeof getTrackThumbUrl === 'function') ? getTrackThumbUrl(item) : (item.thumbnail || item.cover || '');
          if (u && !urls.includes(u)) {
            urls.push(u);
          }
        }
      };

      pushFromList(state.favorites);
      if (urls.length < 4 && typeof myWaveCurrentTracks !== 'undefined') pushFromList(myWaveCurrentTracks);
      if (urls.length < 4 && Array.isArray(state.history)) pushFromList(state.history);

      const firstCover = urls[0] || '';

      for (let i = 1; i <= 4; i++) {
        const img = document.getElementById(`sb-split-img-${i}`);
        if (!img) continue;
        const url = urls[i - 1] || firstCover;
        if (url) {
          if (img.getAttribute('src') !== url) {
            img.src = url;
          }
          img.style.display = 'block';
          img.onerror = () => {
            img.onerror = null;
            if (firstCover && img.src !== firstCover) {
              img.src = firstCover;
            } else {
              img.style.display = 'none';
            }
          };
        } else {
          img.style.display = 'none';
        }
      }
    }
    window.updateSidebarSplitCovers = updateSidebarSplitCovers;

    const btnSbRadio = document.getElementById('btn-sb-banner-radio');
    if (btnSbRadio) {
      btnSbRadio.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        playMyWave();
      });
    }

    updateSidebarSplitCovers();

    const EXPAND_THRESHOLD = 180;
    const applySidebarWidth = (w, save = false) => {
      if (w >= EXPAND_THRESHOLD) {
        const clamped = Math.max(256, Math.min(390, Math.round(w)));
        document.documentElement.style.setProperty('--sidebar-w', `${clamped}px`);
        document.body.classList.add('sidebar-expanded');
        renderSidebarLibraryFeed();
        if (typeof window.syncSidebarLibTabs === 'function') {
          requestAnimationFrame(window.syncSidebarLibTabs);
        }
        if (save) localStorage.setItem('ailu_sidebar_width', String(clamped));
      } else {
        document.documentElement.style.setProperty('--sidebar-w', '84px');
        document.body.classList.remove('sidebar-expanded');
        const sheet = document.getElementById('sb-inline-presets-sheet');
        if (sheet) sheet.classList.remove('open');
        if (save) localStorage.setItem('ailu_sidebar_width', '84');
        requestAnimationFrame(() => {
          updateNavIndicator(false);
          if (typeof resizeCanvases === 'function') resizeCanvases();
        });
      }
      if (typeof window.syncSidebarLibTabs === 'function') {
        requestAnimationFrame(window.syncSidebarLibTabs);
      }
      if (typeof resizeCanvases === 'function') requestAnimationFrame(resizeCanvases);
    };

    if (localStorage.getItem('ailu_sidebar_default_wide_v2') !== '1') {
      localStorage.setItem('ailu_sidebar_default_wide_v2', '1');
      localStorage.setItem('ailu_sidebar_width', '288');
    }
    const savedW = parseInt(localStorage.getItem('ailu_sidebar_width') || '288', 10);
    applySidebarWidth(savedW, false);

    let startX = 0, startW = 84, dragging = false;
    edge.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      startX = e.clientX;
      startW = sidebar.getBoundingClientRect().width;
      edge.setPointerCapture(e.pointerId);
      edge.classList.add('dragging');
      document.body.classList.add('is-resizing-panel');
      e.preventDefault();
    });

    edge.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      applySidebarWidth(startW + (e.clientX - startX), false);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      try { edge.releasePointerCapture(e.pointerId); } catch (_) {}
      edge.classList.remove('dragging');
      document.body.classList.remove('is-resizing-panel');
      const finalW = document.body.classList.contains('sidebar-expanded')
        ? parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w'), 10) || 288
        : 84;
      applySidebarWidth(finalW, true);
    };
    edge.addEventListener('pointerup', endDrag);
    edge.addEventListener('pointercancel', endDrag);

    edge.addEventListener('dblclick', () => {
      const isExp = document.body.classList.contains('sidebar-expanded');
      applySidebarWidth(isExp ? 84 : 288, true);
    });

    const tabsWrap = document.getElementById('sidebar-lib-chips');
    if (tabsWrap) tabsWrap.style.display = 'none';

    let iconTabsWrap = document.getElementById('sb-lib-tabs-icons');
    if (!iconTabsWrap) {
      const searchWrap = document.getElementById('sb-lib-search-wrap');
      if (searchWrap) {
        iconTabsWrap = document.createElement('div');
        iconTabsWrap.id = 'sb-lib-tabs-icons';
        iconTabsWrap.className = 'sb-lib-tabs-icons';
        iconTabsWrap.innerHTML = `
          <button type="button" class="sb-lib-icon-tab active" data-lib-filter="playlists" title="Playlists" aria-label="Playlists">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
          </button>
          <button type="button" class="sb-lib-icon-tab" data-lib-filter="albums" title="Albums" aria-label="Albums">
            <span class="material-symbols-rounded">library_music</span>
          </button>
          <button type="button" class="sb-lib-icon-tab" data-lib-filter="queue" title="Queue" aria-label="Queue">
            <span class="material-symbols-rounded">queue_music</span>
          </button>
        `;
        searchWrap.insertAdjacentElement('afterend', iconTabsWrap);
      }
    }

    const iconTabBtns = iconTabsWrap ? Array.from(iconTabsWrap.querySelectorAll('.sb-lib-icon-tab')) : [];
    const syncActiveIconTabs = () => {
      iconTabBtns.forEach((b) => {
        b.classList.toggle('active', b.dataset.libFilter === currentSidebarLibFilter);
      });
      const legacyBtns = tabsWrap ? Array.from(tabsWrap.querySelectorAll('.sb-horiz-tab')) : [];
      legacyBtns.forEach(b => b.classList.toggle('active', b.dataset.libFilter === currentSidebarLibFilter));
    };
    iconTabBtns.forEach((tabBtn) => {
      tabBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        currentSidebarLibFilter = tabBtn.dataset.libFilter || 'playlists';
        syncActiveIconTabs();
        const f = document.getElementById('sidebar-library-feed');
        if (f) f._lastSig = '';
        renderSidebarLibraryFeed(true);
      });
    });
    syncActiveIconTabs();
    window.syncSidebarLibTabs = syncActiveIconTabs;

    window.applySidebarWidth = applySidebarWidth;

    const btnSbCollapse = document.getElementById('btn-sb-collapse');
    if (btnSbCollapse) {
      btnSbCollapse.addEventListener('click', (e) => {
        e.stopPropagation();
        applySidebarWidth(84, true);
      });
    }

    let btnRailExpandLib = document.getElementById('btn-rail-expand-lib');
    if (!btnRailExpandLib) {
      const railActionGroup = document.querySelector('.rail-action-group');
      if (railActionGroup) {
        btnRailExpandLib = document.createElement('button');
        btnRailExpandLib.className = 'rail-icon-btn';
        btnRailExpandLib.id = 'btn-rail-expand-lib';
        btnRailExpandLib.title = typeof t === 'function' ? t('Expand Your Library') : 'Expand Your Library';
        btnRailExpandLib.setAttribute('aria-label', 'Expand Your Library');
        btnRailExpandLib.setAttribute('type', 'button');
        btnRailExpandLib.innerHTML = `
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <line x1="9" y1="3" x2="9" y2="21"/>
            <polyline points="11 9 14 12 11 15"/>
          </svg>
        `;
        railActionGroup.insertBefore(btnRailExpandLib, railActionGroup.firstChild);
      }
    }
    if (btnRailExpandLib) {
      btnRailExpandLib.addEventListener('click', (e) => {
        if (!document.body.classList.contains('sidebar-expanded')) {
          e.stopPropagation();
          e.preventDefault();
          const prevW = parseInt(localStorage.getItem('ailu_sidebar_width') || '288', 10);
          applySidebarWidth(prevW > 84 ? prevW : 288, true);
        }
      }, true);
    }

    const btnCreatePill = document.getElementById('btn-sb-create-pill');
    const createPopover = document.getElementById('sb-create-popover');
    if (createPopover) createPopover.classList.add('hidden');
    if (btnCreatePill) {
      btnCreatePill.addEventListener('click', (e) => {
        showInAppContextMenu(e, [
          {
            label: 'Create playlist',
            icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
            action: () => {
              const cpm = document.getElementById('create-playlist-modal');
              if (cpm) {
                setCpmTab('new', false);
                openModal(cpm);
              }
            }
          },
          {
            label: 'Import playlist',
            icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
            action: () => {
              const cpm = document.getElementById('create-playlist-modal');
              if (cpm) {
                setCpmTab('import', false);
                openModal(cpm);
              }
            }
          },
          {
            label: 'Pin current track',
            icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
            action: () => {
              if (state.currentTrack) togglePinTrackToSidebar(state.currentTrack);
              else showToast(typeof t === 'function' ? t('No track playing') : 'No track playing', 'info');
            }
          }
        ]);
      });
    }

    const promoCard = document.getElementById('sb-import-promo-card');
    if (promoCard) {
      if (localStorage.getItem('ailu_sb_promo_dismissed_v1') === '1' || (state.playlists && state.playlists.length > 0) || (state.favorites && state.favorites.length > 0)) {
        promoCard.classList.add('hidden');
      }
      const btnClosePromo = document.getElementById('btn-close-sb-import-promo');
      if (btnClosePromo) {
        btnClosePromo.addEventListener('click', (e) => {
          e.stopPropagation();
          localStorage.setItem('ailu_sb_promo_dismissed_v1', '1');
          promoCard.classList.add('hidden');
        });
      }
      const btnOpenPromo = document.getElementById('btn-sb-import-promo-open');
      if (btnOpenPromo) {
        btnOpenPromo.addEventListener('click', (e) => {
          e.stopPropagation();
          const cpm = document.getElementById('create-playlist-modal');
          if (cpm) {
            setCpmTab('import', false);
            openModal(cpm);
          }
        });
      }
    }

    const btnSbSearch = document.getElementById('btn-sb-lib-search');
    const searchWrap = document.getElementById('sb-lib-search-wrap');
    const searchInput = document.getElementById('sb-lib-search-input');
    const btnSbSort = document.getElementById('btn-sb-lib-sort');
    const sortLabel = document.getElementById('sb-lib-sort-label');

    function applySidebarLibFilter() {
      const q = (searchInput?.value || '').trim().toLowerCase();
      const f = document.getElementById('sidebar-library-feed');
      if (!f) return;
      const rows = f.querySelectorAll('.sb-lib-row');
      let visibleCount = 0;
      rows.forEach(r => {
        if (!q) {
          r.style.display = '';
          visibleCount++;
        } else {
          const title = r.querySelector('.sb-lib-title')?.textContent?.toLowerCase() || '';
          const sub = r.querySelector('.sb-lib-sub')?.textContent?.toLowerCase() || '';
          const match = title.includes(q) || sub.includes(q);
          r.style.display = match ? '' : 'none';
          if (match) visibleCount++;
        }
      });
      f.classList.toggle('sb-feed-sparse', visibleCount <= 4);
    }
    window.applySidebarLibFilter = applySidebarLibFilter;

    const updateSidebarSortWidth = () => {
      if (!btnSbSort || !searchWrap) return;
      const w = btnSbSort.offsetWidth || 76;
      searchWrap.style.setProperty('--sb-sort-w', `${w + 8}px`);
    };

    if (btnSbSearch && searchWrap && searchInput) {
      btnSbSearch.addEventListener('click', (e) => {
        e.stopPropagation();
        updateSidebarSortWidth();
        const isOpen = searchWrap.classList.toggle('sb-search-open');
        if (isOpen) {
          searchInput.focus();
        } else {
          if (searchInput.value) {
            searchInput.value = '';
            applySidebarLibFilter();
          }
        }
      });

      searchInput.addEventListener('input', () => {
        applySidebarLibFilter();
      });

      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          searchInput.value = '';
          searchWrap.classList.remove('sb-search-open');
          applySidebarLibFilter();
          searchInput.blur();
        }
      });

      document.addEventListener('pointerdown', (e) => {
        if (!searchWrap.classList.contains('sb-search-open')) return;
        if (searchWrap.contains(e.target) || (btnSbSearch && btnSbSearch.contains(e.target))) return;
        if (!searchInput.value.trim()) {
          searchWrap.classList.remove('sb-search-open');
          searchInput.blur();
        }
      });
    }

    const updateSortLabel = () => {
      const mode = localStorage.getItem('ailu_sb_lib_sort') || 'Recents';
      if (sortLabel) sortLabel.textContent = typeof t === 'function' ? t(mode) : mode;
      updateSidebarSortWidth();
    };
    updateSortLabel();

    const checkSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-right:8px;flex-shrink:0;"><polyline points="20 6 9 17 4 12"/></svg>';
    const emptySpacer = '<span style="display:inline-block;width:15px;margin-right:8px;flex-shrink:0;"></span>';

    const setSortMode = (mode) => {
      localStorage.setItem('ailu_sb_lib_sort', mode);
      updateSortLabel();
      const f = document.getElementById('sidebar-library-feed');
      if (f) f._lastSig = '';
      renderSidebarLibraryFeed(false);
    };

    if (btnSbSort) {
      btnSbSort.addEventListener('click', (e) => {
        e.stopPropagation();
        const curMode = localStorage.getItem('ailu_sb_lib_sort') || 'Recents';
        const sortOptions = [
          {
            label: 'Recents',
            active: curMode === 'Recents',
            icon: curMode === 'Recents' ? checkSvg : emptySpacer,
            action: () => setSortMode('Recents')
          },
          {
            label: 'Recently Added',
            active: curMode === 'Recently Added',
            icon: curMode === 'Recently Added' ? checkSvg : emptySpacer,
            action: () => setSortMode('Recently Added')
          },
          {
            label: 'Alphabetical',
            active: curMode === 'Alphabetical',
            icon: curMode === 'Alphabetical' ? checkSvg : emptySpacer,
            action: () => setSortMode('Alphabetical')
          },
          {
            label: 'Custom',
            active: curMode === 'Custom',
            icon: curMode === 'Custom' ? checkSvg : emptySpacer,
            action: () => setSortMode('Custom')
          }
        ];
        showInAppContextMenu(e, sortOptions);
      });
    }
  }

  function setOfflineBannerVisible(offline) {
    const banner = document.getElementById('offline-top-banner');
    if (banner) {
      banner.classList.toggle('hidden', !offline);
    }
  }
  window.setOfflineBannerVisible = setOfflineBannerVisible;

  async function checkAndShowOfflineMode(isStartup = false) {
    const modal = document.getElementById('offline-mode-modal');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOfflineBannerVisible(true);
      if (modal) openModal(modal);
      return;
    }
    try {
      const port = state.serverPort || 38472;
      const res = await fetch(`http://127.0.0.1:${port}/api/net-check`);
      const data = await res.json();
      if (data && data.online === false) {
        setOfflineBannerVisible(true);
        if (modal) openModal(modal);
      } else if (data && data.online) {
        setOfflineBannerVisible(false);
      }
    } catch (_) {
      if (!isStartup) {
        setOfflineBannerVisible(true);
        if (modal) openModal(modal);
      }
    }
  }

  function initOfflineMode() {
    const modal = document.getElementById('offline-mode-modal');
    const btnOk = document.getElementById('btn-offline-ok');
    const btnRetry = document.getElementById('btn-offline-retry');
    const btnTopRetry = document.getElementById('btn-offline-top-retry');

    if (btnOk && modal) {
      btnOk.addEventListener('click', () => {
        closeModal(modal);
        switchView('local');
      });
    }

    if (btnRetry && modal) {
      btnRetry.addEventListener('click', async () => {
        btnRetry.disabled = true;
        try {
          const port = state.serverPort || 38472;
          const res = await fetch(`http://127.0.0.1:${port}/api/net-check`);
          const data = await res.json();
          if (data && data.online) {
            setOfflineBannerVisible(false);
            closeModal(modal);
            goHome();
          } else {
            setOfflineBannerVisible(true);
            showToast(typeof t === 'function' ? t('Still offline') : 'Still offline', 'warning');
          }
        } catch (_) {
          setOfflineBannerVisible(true);
          showToast(typeof t === 'function' ? t('Still offline') : 'Still offline', 'warning');
        } finally {
          btnRetry.disabled = false;
        }
      });
    }

    if (btnTopRetry) {
      btnTopRetry.addEventListener('click', async () => {
        btnTopRetry.disabled = true;
        try {
          const port = state.serverPort || 38472;
          const res = await fetch(`http://127.0.0.1:${port}/api/net-check`);
          const data = await res.json();
          if (data && data.online) {
            setOfflineBannerVisible(false);
            if (modal) closeModal(modal);
            showToast(typeof t === 'function' ? t('Connected') : 'Connected', 'info');
          } else {
            setOfflineBannerVisible(true);
            showToast(typeof t === 'function' ? t('Still offline') : 'Still offline', 'warning');
          }
        } catch (_) {
          setOfflineBannerVisible(true);
          showToast(typeof t === 'function' ? t('Still offline') : 'Still offline', 'warning');
        } finally {
          btnTopRetry.disabled = false;
        }
      });
    }

    window.addEventListener('offline', () => {
      setOfflineBannerVisible(true);
      checkAndShowOfflineMode(false);
    });

    window.addEventListener('online', () => {
      setOfflineBannerVisible(false);
    });

    checkAndShowOfflineMode(true);
  }

  function deduplicateSidebarNavIcons() {
    const curPack = localStorage.getItem('ailu_icon_pack') || 'material';
    const isMaterial = curPack.startsWith('material');
    document.querySelectorAll('.sidebar-nav .nav-item .nav-indicator').forEach(indicator => {
      const msIcons = Array.from(indicator.querySelectorAll('.ms-injected-icon, [class*="material-symbols-"]'));
      if (msIcons.length > 1) {
        for (let i = 1; i < msIcons.length; i++) msIcons[i].remove();
      }
      const svgs = Array.from(indicator.querySelectorAll('svg'));
      if (svgs.length > 1) {
        for (let i = 1; i < svgs.length; i++) svgs[i].remove();
      }
      if (!isMaterial || msIcons.length === 0) {
        if (!isMaterial) msIcons.forEach(icon => icon.remove());
        if (svgs[0]) svgs[0].style.removeProperty('display');
      } else {
        if (svgs[0]) svgs[0].style.setProperty('display', 'none', 'important');
      }
    });
  }
  window.deduplicateSidebarNavIcons = deduplicateSidebarNavIcons;

  function cleanSidebarNavIcons() {
    document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
      Array.from(item.children).forEach(child => {
        if (child.tagName && (child.tagName.toLowerCase() === 'svg' || child.classList.contains('material-symbols-outlined') || child.classList.contains('ms-injected-icon') || child.tagName.toLowerCase() === 'i')) {
          child.remove();
        }
      });
    });
    deduplicateSidebarNavIcons();
  }

  function positionLyricsCallout() {}
  window.positionLyricsCallout = positionLyricsCallout;

  function syncOnboardingCallouts() {
    const lyrDone = localStorage.getItem('ailu_lyrics_callout_dismissed_v1') === '1';
    const audDone = localStorage.getItem('ailu_audio_callout_dismissed_v1') === '1';
    const lyrEl = document.getElementById('lyrics-here-callout');
    const audEl = document.getElementById('audio-editor-callout');

    if (!lyrDone) {
      if (lyrEl) lyrEl.classList.remove('hidden');
      if (audEl) audEl.classList.add('hidden');
    } else if (!audDone) {
      if (lyrEl) lyrEl.classList.add('hidden');
      if (audEl) audEl.classList.remove('hidden');
    } else {
      if (lyrEl) lyrEl.classList.add('hidden');
      if (audEl) audEl.classList.add('hidden');
    }
  }
  window.syncOnboardingCallouts = syncOnboardingCallouts;

  function initLyricsCallout() {
    const btnCloseLyrics = document.getElementById('btn-close-lyrics-callout');
    const btnLyrics = document.getElementById('btn-toggle-lyrics-panel');
    const btnCloseAudio = document.getElementById('btn-close-audio-callout');
    const btnSettings = document.getElementById('btn-open-settings');

    const dismissLyrics = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      try {
        localStorage.setItem('ailu_lyrics_callout_dismissed_v1', '1');
        if (typeof flushAsync === 'function') flushAsync();
        else if (typeof flushSync === 'function') flushSync();
      } catch (_) {}
      syncOnboardingCallouts();
    };

    const dismissAudio = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      try {
        localStorage.setItem('ailu_audio_callout_dismissed_v1', '1');
        if (typeof flushAsync === 'function') flushAsync();
        else if (typeof flushSync === 'function') flushSync();
      } catch (_) {}
      syncOnboardingCallouts();
