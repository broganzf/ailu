import { app } from '../../runtime/app-context.js';


function initSidebarResizeAndLibrary() {
    const edge = document.getElementById('sidebar-resize-edge');
    const sidebar = document.getElementById('sidebar');
    const feed = document.getElementById('sidebar-library-feed');
    if (!edge || !sidebar) return;

    if (feed && !feed._reorderInit) {
      feed._reorderInit = true;
      app.fn.initListReordering({
        container: feed,
        itemSelector: '.sb-lib-row[data-sb-group]',
        isFilterActive: () => app.vars.currentSidebarLibFilter !== 'playlists',
        setOrder: (fromIdx, toIdx) => {
          const rows = Array.from(feed.querySelectorAll('.sb-lib-row[data-sb-group]'));

          const currentPinned = app.fn.getSidebarPinnedTracks();
          const orderedKeys = rows
            .filter(r => r.dataset.sbGroup === 'pinned-track')
            .map(r => r.dataset.sbKey)
            .filter(Boolean);
          if (orderedKeys.length > 0 && currentPinned.length > 0) {
            const trackMap = new Map();
            currentPinned.forEach(t => {
              const k = app.fn.getTrackCanonicalId(t);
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

          const currentLibTracks = app.fn.getSidebarLibraryTracks();
          const orderedUnpinnedTrackKeys = rows
            .filter(r => r.dataset.sbGroup === 'unpinned-track')
            .map(r => r.dataset.sbKey)
            .filter(Boolean);
          if (orderedUnpinnedTrackKeys.length > 0 && currentLibTracks.length > 0) {
            const libMap = new Map();
            currentLibTracks.forEach(t => {
              const k = app.fn.getTrackCanonicalId(t);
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
            try { localStorage.setItem(app.vars.SIDEBAR_LIBRARY_TRACKS_KEY, JSON.stringify(reorderedLib.slice(0, 200))); } catch (_) {}
            localStorage.setItem('ailu_sb_lib_sort', 'Custom');
            const sortLbl = document.getElementById('sb-lib-sort-label');
            if (sortLbl) sortLbl.textContent = typeof app.fn.t === 'function' ? app.fn.t('Custom') : 'Custom';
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
            if (sortLbl) sortLbl.textContent = typeof app.fn.t === 'function' ? app.fn.t('Custom') : 'Custom';
          }
          if (Array.isArray(app.vars.state.playlists) && orderedAllPlIds.length > 0) {
            const plMap = new Map(app.vars.state.playlists.map(p => [String(p.id), p]));
            const reorderedPlaylists = [];
            orderedAllPlIds.forEach(id => {
              const pl = plMap.get(String(id));
              if (pl) {
                reorderedPlaylists.push(pl);
                plMap.delete(String(id));
              }
            });
            plMap.forEach(p => reorderedPlaylists.push(p));
            app.vars.state.playlists = reorderedPlaylists;
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            if (typeof app.fn.renderPlaylistsList === 'function') app.fn.renderPlaylistsList();
          }

          feed._lastSig = '';
          if (typeof app.fn.renderSidebarLibraryFeed === 'function') {
            app.fn.renderSidebarLibraryFeed(false);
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
        app.vars.openDrawerState = app.vars.openDrawerState === 'presets' ? null : 'presets';
        app.fn.applyDrawerState(btnSbPresets);
      });
    }
    if (btnSbNewPl) {
      btnSbNewPl.addEventListener('click', (e) => {
        e.stopPropagation();
        app.fn.setCpmTab('new', false);
        if (app.vars.el.btnNewPlaylist) app.vars.el.btnNewPlaylist.click();
      });
    }
    if (btnSbSettings) {
      btnSbSettings.addEventListener('click', (e) => {
        e.stopPropagation();
        app.fn.switchView('settings');
      });
    }

    function updateSidebarSplitCovers() {
      const urls = [];
      const pushFromList = (list) => {
        if (!Array.isArray(list)) return;
        for (const item of list) {
          if (urls.length >= 4) break;
          if (!item) continue;
          const u = (typeof app.fn.getTrackThumbUrl === 'function') ? app.fn.getTrackThumbUrl(item) : (item.thumbnail || item.cover || '');
          if (u && !urls.includes(u)) {
            urls.push(u);
          }
        }
      };

      pushFromList(app.vars.state.favorites);
      if (urls.length < 4 && typeof app.vars.myWaveCurrentTracks !== 'undefined') pushFromList(app.vars.myWaveCurrentTracks);
      if (urls.length < 4 && Array.isArray(app.vars.state.history)) pushFromList(app.vars.state.history);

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
        app.fn.playMyWave();
      });
    }

    updateSidebarSplitCovers();

    const EXPAND_THRESHOLD = 180;
    const applySidebarWidth = (w, save = false) => {
      if (w >= EXPAND_THRESHOLD) {
        const clamped = Math.max(256, Math.min(390, Math.round(w)));
        document.documentElement.style.setProperty('--sidebar-w', `${clamped}px`);
        document.body.classList.add('sidebar-expanded');
        app.fn.renderSidebarLibraryFeed();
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
          app.fn.updateNavIndicator(false);
          if (typeof app.fn.resizeCanvases === 'function') app.fn.resizeCanvases();
        });
      }
      if (typeof window.syncSidebarLibTabs === 'function') {
        requestAnimationFrame(window.syncSidebarLibTabs);
      }
      if (typeof app.fn.resizeCanvases === 'function') requestAnimationFrame(app.fn.resizeCanvases);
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
        b.classList.toggle('active', b.dataset.libFilter === app.vars.currentSidebarLibFilter);
      });
      const legacyBtns = tabsWrap ? Array.from(tabsWrap.querySelectorAll('.sb-horiz-tab')) : [];
      legacyBtns.forEach(b => b.classList.toggle('active', b.dataset.libFilter === app.vars.currentSidebarLibFilter));
    };
    iconTabBtns.forEach((tabBtn) => {
      tabBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        app.vars.currentSidebarLibFilter = tabBtn.dataset.libFilter || 'playlists';
        syncActiveIconTabs();
        const f = document.getElementById('sidebar-library-feed');
        if (f) f._lastSig = '';
        app.fn.renderSidebarLibraryFeed(true);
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
        btnRailExpandLib.title = typeof app.fn.t === 'function' ? app.fn.t('Expand Your Library') : 'Expand Your Library';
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
        app.fn.showInAppContextMenu(e, [
          {
            label: 'Create playlist',
            icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
            action: () => {
              const cpm = document.getElementById('create-playlist-modal');
              if (cpm) {
                app.fn.setCpmTab('new', false);
                app.fn.openModal(cpm);
              }
            }
          },
          {
            label: 'Import playlist',
            icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
            action: () => {
              const cpm = document.getElementById('create-playlist-modal');
              if (cpm) {
                app.fn.setCpmTab('import', false);
                app.fn.openModal(cpm);
              }
            }
          },
          {
            label: 'Pin current track',
            icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
            action: () => {
              if (app.vars.state.currentTrack) app.fn.togglePinTrackToSidebar(app.vars.state.currentTrack);
              else app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('No track playing') : 'No track playing', 'info');
            }
          }
        ]);
      });
    }

    const promoCard = document.getElementById('sb-import-promo-card');
    if (promoCard) {
      if (localStorage.getItem('ailu_sb_promo_dismissed_v1') === '1' || (app.vars.state.playlists && app.vars.state.playlists.length > 0) || (app.vars.state.favorites && app.vars.state.favorites.length > 0)) {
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
            app.fn.setCpmTab('import', false);
            app.fn.openModal(cpm);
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
      if (sortLabel) sortLabel.textContent = typeof app.fn.t === 'function' ? app.fn.t(mode) : mode;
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
      app.fn.renderSidebarLibraryFeed(false);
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
        app.fn.showInAppContextMenu(e, sortOptions);
      });
    }
  }

function setOfflineBannerVisible(offline) {
    const banner = document.getElementById('offline-top-banner');
    if (banner) {
      banner.classList.toggle('hidden', !offline);
    }
  }

async function checkAndShowOfflineMode(isStartup = false) {
    const modal = document.getElementById('offline-mode-modal');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOfflineBannerVisible(true);
      if (modal) app.fn.openModal(modal);
      return;
    }
    try {
      const port = app.vars.state.serverPort || 38472;
      const res = await fetch(`http://127.0.0.1:${port}/api/net-check`);
      const data = await res.json();
      if (data && data.online === false) {
        setOfflineBannerVisible(true);
        if (modal) app.fn.openModal(modal);
      } else if (data && data.online) {
        setOfflineBannerVisible(false);
      }
    } catch (_) {
      if (!isStartup) {
        setOfflineBannerVisible(true);
        if (modal) app.fn.openModal(modal);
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
        app.fn.closeModal(modal);
        app.fn.switchView('local');
      });
    }

    if (btnRetry && modal) {
      btnRetry.addEventListener('click', async () => {
        btnRetry.disabled = true;
        try {
          const port = app.vars.state.serverPort || 38472;
          const res = await fetch(`http://127.0.0.1:${port}/api/net-check`);
          const data = await res.json();
          if (data && data.online) {
            setOfflineBannerVisible(false);
            app.fn.closeModal(modal);
            app.fn.goHome();
          } else {
            setOfflineBannerVisible(true);
            app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Still offline') : 'Still offline', 'warning');
          }
        } catch (_) {
          setOfflineBannerVisible(true);
          app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Still offline') : 'Still offline', 'warning');
        } finally {
          btnRetry.disabled = false;
        }
      });
    }

    if (btnTopRetry) {
      btnTopRetry.addEventListener('click', async () => {
        btnTopRetry.disabled = true;
        try {
          const port = app.vars.state.serverPort || 38472;
          const res = await fetch(`http://127.0.0.1:${port}/api/net-check`);
          const data = await res.json();
          if (data && data.online) {
            setOfflineBannerVisible(false);
            if (modal) app.fn.closeModal(modal);
            app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Connected') : 'Connected', 'info');
          } else {
            setOfflineBannerVisible(true);
            app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Still offline') : 'Still offline', 'warning');
          }
        } catch (_) {
          setOfflineBannerVisible(true);
          app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Still offline') : 'Still offline', 'warning');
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

function initLyricsCallout() {
    const btnCloseLyrics = document.getElementById('btn-close-lyrics-callout');
    const btnLyrics = document.getElementById('btn-toggle-lyrics-panel');
    const btnPlaybarKaraoke = document.getElementById('btn-playbar-karaoke');
    const btnCloseAudio = document.getElementById('btn-close-audio-callout');
    const btnSettings = document.getElementById('btn-open-settings');

    const dismissLyrics = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      try {
        localStorage.setItem('ailu_lyrics_callout_dismissed_v1', '1');
        if (typeof window.flushAsync === 'function') window.flushAsync();
        else if (typeof window.flushSync === 'function') window.flushSync();
      } catch (_) {}
      syncOnboardingCallouts();
    };

    const dismissAudio = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      try {
        localStorage.setItem('ailu_audio_callout_dismissed_v1', '1');
        if (typeof window.flushAsync === 'function') window.flushAsync();
        else if (typeof window.flushSync === 'function') window.flushSync();
      } catch (_) {}
      syncOnboardingCallouts();

    };

    if (btnCloseLyrics) btnCloseLyrics.addEventListener('click', dismissLyrics);
    if (btnLyrics) btnLyrics.addEventListener('click', dismissLyrics);
    if (btnPlaybarKaraoke) btnPlaybarKaraoke.addEventListener('click', dismissLyrics);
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
      if (app.vars.state.currentTrack) {
        app.fn.loadSyncedLyrics(app.vars.state.currentTrack.title, app.vars.state.currentTrack.artist, app.vars.state.loadToken);
      } else {
        const warnEl = document.getElementById('lyrics-warn-badge');
        if (warnEl && !next) warnEl.classList.add('hidden');
      }
    });
  }

export function register() {
  app.fn.deduplicateSidebarNavIcons = deduplicateSidebarNavIcons;
}

export async function init() {
window.setOfflineBannerVisible = setOfflineBannerVisible;
window.deduplicateSidebarNavIcons = deduplicateSidebarNavIcons;
window.positionLyricsCallout = positionLyricsCallout;
window.syncOnboardingCallouts = syncOnboardingCallouts;
cleanSidebarNavIcons();
app.fn.initHomeHero();
app.fn.applyHomeLayout();
requestAnimationFrame(() => {
    document.body?.classList.remove('app-skeleton-boot');
  });
app.fn.applySidebarOrder();
app.fn.applyHomeSectionsOrder();
initSidebarResizeAndLibrary();
initOfflineMode();
let _deferredRestoreLyricsTrack = null;
if (!app.vars.state.currentTrack) {
    const saved = app.fn.safeJson('ailu_last_playback_state', null);
    const restoreTrack = (saved && saved.track && saved.track.title) ? saved.track : ((app.vars.state.history && app.vars.state.history[0]) || null);
    if (restoreTrack) {
      app.vars.state.currentTrack = restoreTrack;
      app.vars.state.queue = (saved && Array.isArray(saved.queue) && saved.queue.length) ? saved.queue : [restoreTrack];
      app.vars.state.queueIndex = (saved && saved.queueIndex >= 0 && saved.queueIndex < app.vars.state.queue.length) ? saved.queueIndex : 0;
      app.vars.state.isPlaying = false;
      app.vars.state._pendingResumeTime = (saved && saved.currentTime > 2) ? saved.currentTime : 0;
      app.fn.updateNowPlayingUI(restoreTrack);
      app.fn.updateQueueBadge();
      if (app.vars.state._pendingResumeTime > 0 && restoreTrack.duration > 0) {
        if (app.vars.el.timeCurrent) app.vars.el.timeCurrent.textContent = app.fn.formatDuration(app.vars.state._pendingResumeTime);
        app.vars.scrubProgress = Math.max(0, Math.min(1, app.vars.state._pendingResumeTime / restoreTrack.duration));
        app.vars.hasDrawnPausedFrame = false;
        app.fn.startVisualizers();
      }
      _deferredRestoreLyricsTrack = restoreTrack;
    }
  }
  dismissBootSkeleton();
  requestAnimationFrame(() => app.fn.resizeCanvases());
  if (!app.vars.state.currentTrack) app.fn.setLyricsEmpty(true);
  app.fn.applyCustomStyles();
  const initCat = localStorage.getItem('ailu_settings_cat');
  if (initCat && initCat !== 'overview') {
    try { localStorage.setItem('ailu_settings_cat', initCat); } catch (_) {}
  }
  app.fn.refreshStacks();
  if (typeof app.fn.m3cInit === 'function') app.fn.m3cInit();
  requestAnimationFrame(() => app.fn.updateNavIndicator(false));
  const runPostPaintShellInit = () => {
    app.fn.initSidebarOrderCustomizer();
    initLyricsCallout();
    syncOnboardingCallouts();
    initLyricsWarningsSetting();
    app.fn.initSearchFilterChips();
    app.fn.initSearchHistory();
    app.fn.initQueuePanel();
    app.fn.initMouseNavInterceptor();
    if (_deferredRestoreLyricsTrack && typeof app.fn.loadSyncedLyrics === 'function') {
      app.fn.loadSyncedLyrics(_deferredRestoreLyricsTrack.title, _deferredRestoreLyricsTrack.artist, app.vars.state.loadToken);
    }
    app.fn.renderBlockedItemsSettings();
    app.fn.initSpotifyPromo();
    app.fn.initDesktopShortcutSetting();
    app.fn.initDefaultSettingsStudio();
    app.fn.initLikeAlbumTracksSetting();
    app.fn.updateOfflineStorageUI();
    app.fn.updateMusicFolderUI();
    app.fn.updateDownloadFolderUI();
    app.fn.updateLyricsTranslationUI();
    app.fn.initProxyManager();
    app.fn.initSongQualitySetting();
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(runPostPaintShellInit, { timeout: 250 });
  } else {
    setTimeout(runPostPaintShellInit, 0);
  }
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

     
    const positionPillIndicator = (container, ind, activeBtn) => {
      if (!container || container.offsetParent === null) {
        return;
      }
      if (!activeBtn || activeBtn.offsetWidth === 0 || activeBtn.offsetHeight === 0) {
        ind.style.opacity = '0';
        ind.classList.remove('ready');
        container.classList.remove('has-ready-pill');
        ind._wasVisible = false;
        return;
      }
      const x = activeBtn.offsetLeft;
      const y = activeBtn.offsetTop;
      const w = activeBtn.offsetWidth;
      const h = activeBtn.offsetHeight;
      if (!ind._wasVisible) {
        ind.classList.add('no-anim');
        ind.style.width = `${w}px`;
        ind.style.height = `${h}px`;
        ind.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        ind.style.opacity = '1';
        ind.classList.add('ready');
        container.classList.add('has-ready-pill');
        void ind.offsetWidth;
        ind.classList.remove('no-anim');
        ind._wasVisible = true;
      } else {
        ind.style.width = `${w}px`;
        ind.style.height = `${h}px`;
        ind.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        ind.style.opacity = '1';
        ind.classList.add('ready');
        container.classList.add('has-ready-pill');
      }
    };

    const syncSlidingIndicators = () => {
      const viewSettings = document.getElementById('view-settings');
      const settingsOpen = viewSettings && viewSettings.classList.contains('active') && viewSettings.classList.contains('modal-open');
      const nav = document.getElementById('settings-nav');
      if (nav) {
        let ind = nav.querySelector('#settings-nav-active-pill');
        if (!ind) {
          ind = document.createElement('div');
          ind.id = 'settings-nav-active-pill';
          ind.className = 'settings-nav-active-pill';
          nav.prepend(ind);
        }
        if (!settingsOpen) {
          ind._wasVisible = false;
          ind.style.opacity = '0';
          ind.classList.remove('ready');
          nav.classList.remove('has-ready-pill');
        } else {
          const activeBtn = nav.querySelector('.settings-nav-btn.active');
          positionPillIndicator(nav, ind, activeBtn);
        }
      }

      document.querySelectorAll('#speed-preset-pills, .speed-preset-pills, .hq-presets-chips').forEach(group => {
        let ind = group.querySelector('.speed-pill-sliding-indicator');
        if (!ind) {
          ind = document.createElement('div');
          ind.className = 'speed-pill-sliding-indicator';
          group.prepend(ind);
        }
        const activeBtn = group.querySelector('.speed-pill-btn.active, .hq-preset-chip.active');
        positionPillIndicator(group, ind, activeBtn);
      });

      document.querySelectorAll('.audio-tab-sliding-indicator').forEach(n => n.remove());
    };

     
    document.getElementById('setting-art-font-row')?.remove();
    document.getElementById('btn-art-font')?.closest('.setting-item')?.remove();
    document.body.classList.remove('art-font-on');

    const ensureCompactFavIcon = () => {
      const favBtn = document.getElementById('nav-favorites');
      if (!favBtn) return;
      favBtn.classList.remove('nav-collapsed');
      ['display', 'opacity', 'visibility', 'transform'].forEach(p => favBtn.style.removeProperty(p));
      let ind = favBtn.querySelector('.nav-indicator');
      if (!ind) {
        ind = document.createElement('div');
        ind.className = 'nav-indicator';
        favBtn.prepend(ind);
      }
      ['display', 'opacity', 'visibility', 'transform', 'color'].forEach(p => ind.style.removeProperty(p));
      let svg = ind.querySelector('svg');
      if (!svg) {
        svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '24');
        svg.setAttribute('height', '24');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.innerHTML = '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>';
        ind.prepend(svg);
      } else {
        ['opacity', 'visibility', 'transform', 'color'].forEach(p => svg.style.removeProperty(p));
      }
      const pack = document.body.getAttribute('data-icon-pack') || localStorage.getItem('ailu_icon_pack') || 'material';
      if (pack.startsWith('material')) {
        let ms = ind.querySelector('.ms-injected-icon');
        if (!ms) {
          ms = document.createElement('span');
          ind.appendChild(ms);
        }
        const msClass = pack === 'material-sharp' ? 'material-symbols-sharp' : (pack === 'material' ? 'material-symbols-outlined' : 'material-symbols-rounded');
        ms.className = `ms-injected-icon ${msClass}`;
        ms.textContent = 'favorite';
        ['display', 'opacity', 'visibility', 'transform', 'color', 'font-size', 'font-variation-settings'].forEach(p => ms.style.removeProperty(p));
      }
    };
    ensureCompactFavIcon();
    setTimeout(ensureCompactFavIcon, 250);

    window.syncSpeedPillsIndicator = syncSlidingIndicators;
    window.syncSettingsNavIndicator = syncSlidingIndicators;

    const INDICATOR_SCOPE_SEL = '#settings-nav, #speed-preset-pills, .speed-preset-pills, .hq-presets-chips, .audio-menu-card';
    let indicatorSyncRaf = 0;
    const scheduleSyncSlidingIndicators = () => {
      if (indicatorSyncRaf) return;
      indicatorSyncRaf = requestAnimationFrame(() => {
        indicatorSyncRaf = 0;
        syncSlidingIndicators();
      });
    };

    const handleIndicatorClick = (e) => {
      if (!e.target || typeof e.target.closest !== 'function') return;
      if (!e.target.closest(INDICATOR_SCOPE_SEL)) return;
      const spBtn = e.target.closest('#speed-preset-pills .speed-pill-btn, .speed-pill-btn');
      if (spBtn && spBtn.dataset.speedVal) {
        const targetVal = parseFloat(spBtn.dataset.speedVal);
        if (Math.abs(app.fn.getEffectiveSpeed() - targetVal) >= 0.005) {
          app.fn.setUnifiedSpeed(targetVal);
        }
      }
      scheduleSyncSlidingIndicators();
    };
    document.addEventListener('click', handleIndicatorClick, false);
    const audioCardForInd = document.querySelector('.audio-menu-card');
    if (audioCardForInd) {
      audioCardForInd.addEventListener('input', scheduleSyncSlidingIndicators, false);
    }
    window.addEventListener('resize', scheduleSyncSlidingIndicators, { passive: true });

    const viewSettingsEl = document.getElementById('view-settings');
    if (viewSettingsEl) {
      new MutationObserver(() => {
        requestAnimationFrame(syncSlidingIndicators);
      }).observe(viewSettingsEl, { attributes: true, attributeFilter: ['class'] });
    }
    const audioMenuCardEl = document.querySelector('.audio-menu-card');
    if (audioMenuCardEl) {
      new MutationObserver(() => {
        if (!audioMenuCardEl.classList.contains('connected-editor') && (!app.vars.el.audioSettingsModal || app.vars.el.audioSettingsModal.classList.contains('hidden'))) {
          audioMenuCardEl.querySelectorAll('.speed-pill-sliding-indicator, .audio-tab-sliding-indicator').forEach(i => { i._wasVisible = false; });
        } else {
          requestAnimationFrame(syncSlidingIndicators);
        }
      }).observe(audioMenuCardEl, { attributes: true, attributeFilter: ['class'] });
    }

     
    let autoCollapsed = false;
    const checkAutoCompactSidebar = () => {
      if (typeof window.applySidebarWidth !== 'function') return;
      if (window.innerWidth <= 980) {
        if (document.body.classList.contains('sidebar-expanded')) {
          autoCollapsed = true;
          window.applySidebarWidth(84, false);
        }
      } else if (autoCollapsed) {
        autoCollapsed = false;
        const w = parseInt(localStorage.getItem('ailu_sidebar_width') || '288', 10);
        if (w >= 180) window.applySidebarWidth(w, false);
      }
    };
    window.addEventListener('resize', checkAutoCompactSidebar);
    checkAutoCompactSidebar();

     
    localStorage.removeItem('ailu_tvk_viscosity');
    const oldViscSlider = document.getElementById('tvk-viscosity');
    if (oldViscSlider) {
      const row = oldViscSlider.closest('.tvk-row');
      if (row) row.remove();
    }

     
    const syncYtAccountBadge = async () => {
      if (!app.vars.state.serverPort) return;
      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/youtube-account-info`).then(r => r.json()).catch(() => null);
        if (res && res.loggedIn && res.user && (res.user.name || res.user.avatar)) {
          const u = res.user;
          const badgeHtml = `
            <span class="yt-auth-user-badge">
              ${u.avatar ? `<img class="yt-auth-avatar" src="${app.vars.escapeHtml(u.avatar)}" alt="" onerror="this.style.display='none'">` : ''}
              <span class="yt-auth-user-text">
                <span class="yt-auth-user-name">${app.vars.escapeHtml(u.name || 'YouTube')}</span>
                ${u.handle ? `<span class="yt-auth-user-handle">${app.vars.escapeHtml(u.handle)}</span>` : ''}
              </span>
            </span>
          `;
          ['yt-playback-auth-status', 'adv-yt-auth-status', 'google-login-status'].forEach(id => {
            const node = document.getElementById(id);
            if (node) {
              node.innerHTML = badgeHtml;
              node.style.color = 'var(--md-sys-color-primary)';
            }
          });
        }
      } catch (_) {}
    };
    setTimeout(syncYtAccountBadge, 600);

     
    const CHART_COUNTRIES = [
      { code: 'ua', name: 'Ukraine', ru: 'Украина', uk: 'Україна' },
      { code: 'ru', name: 'Russia', ru: 'Россия', uk: 'Росія' },
      { code: 'us', name: 'United States', ru: 'США', uk: 'США' },
      { code: 'gb', name: 'United Kingdom', ru: 'Великобритания', uk: 'Велика Британія' },
      { code: 'de', name: 'Germany', ru: 'Германия', uk: 'Німеччина' },
      { code: 'fr', name: 'France', ru: 'Франция', uk: 'Франція' },
      { code: 'pl', name: 'Poland', ru: 'Польша', uk: 'Польща' },
      { code: 'kz', name: 'Kazakhstan', ru: 'Казахстан', uk: 'Казахстан' },
      { code: 'jp', name: 'Japan', ru: 'Япония', uk: 'Японія' },
      { code: 'kr', name: 'South Korea', ru: 'Южная Корея', uk: 'Південна Корея' },
      { code: 'br', name: 'Brazil', ru: 'Бразилия', uk: 'Бразилія' },
      { code: 'es', name: 'Spain', ru: 'Испания', uk: 'Іспанія' },
      { code: 'it', name: 'Italy', ru: 'Италия', uk: 'Італія' },
      { code: 'tr', name: 'Turkey', ru: 'Турция', uk: 'Туреччина' },
      { code: 'global', name: 'Global', ru: 'Мир', uk: 'Світ' }
    ];
    const getCountryLabel = (code) => {
      const lang = (localStorage.getItem('ailu_ui_lang') || 'en').toLowerCase();
      const c = CHART_COUNTRIES.find(x => x.code === code) || CHART_COUNTRIES[0];
      return (lang === 'ru' && c.ru) ? c.ru : ((lang === 'uk' && c.uk) ? c.uk : c.name);
    };

    let currentTopChartTracks = [];
    let currentHomeCategoryType = null;

    const closeSpHomeCategory = () => {
      currentHomeCategoryType = null;
      const catEl = document.getElementById('sp-category-detail');
      const spHome = document.getElementById('sp-home');
      if (catEl) catEl.classList.add('hidden');
      if (spHome) spHome.classList.remove('hidden');
    };
    window.closeSpHomeCategory = closeSpHomeCategory;

    const openSpHomeCategory = (secId) => {
      const spHome = document.getElementById('sp-home');
      const discoverHome = document.getElementById('discover-home') || spHome?.parentElement;
      if (!spHome || !discoverHome) return;

      let catEl = document.getElementById('sp-category-detail');
      if (!catEl) {
        catEl = document.createElement('div');
        catEl.id = 'sp-category-detail';
        catEl.className = 'sp-category-detail hidden';
        catEl.innerHTML = `
          <div class="artist-category-header">
            <button type="button" class="btn-icon-pill btn-back-artist-cat" id="btn-back-sp-cat" aria-label="Back">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <div class="artist-category-info">
              <h2 class="artist-category-title" id="sp-category-title"></h2>
              <span class="artist-category-sub" id="sp-category-sub"></span>
            </div>
          </div>
          <div class="artist-category-body">
            <div class="tracks-list" id="sp-cat-tracks-list"></div>
            <div class="sp-cat-cards-grid hidden" id="sp-cat-cards-grid"></div>
          </div>
        `;
        discoverHome.appendChild(catEl);
        catEl.querySelector('#btn-back-sp-cat')?.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          closeSpHomeCategory();
        });
      }

      currentHomeCategoryType = secId;
      spHome.classList.add('hidden');
      catEl.classList.remove('hidden');

      const titleEl = catEl.querySelector('#sp-category-title');
      const subEl = catEl.querySelector('#sp-category-sub');
      const tracksEl = catEl.querySelector('#sp-cat-tracks-list');
      const gridEl = catEl.querySelector('#sp-cat-cards-grid');

      if (secId === 'sp-quick-sec') {
        if (titleEl) titleEl.textContent = app.fn.t('Jump back in') || 'Recently played';
        const recent = (app.vars.state.history || []).filter(Boolean).slice(0, 50);
        if (subEl) subEl.textContent = `${recent.length} tracks`;
        if (gridEl) gridEl.classList.add('hidden');
        if (tracksEl) {
          tracksEl.classList.remove('hidden');
          app.fn.renderTracks(tracksEl, recent, 'history');
        }
      } else if (secId === 'sp-trend-sec') {
        if (titleEl) titleEl.textContent = app.fn.t('Trending now') || 'Trending now';
        const region = app.fn.detectUserMusicRegion();
        const cached = (window.HomeCache && window.HomeCache.get('home_trending')) || app.fn.safeJson('ailu_trending_cache', null)?.tracks || [];
        if (subEl) subEl.textContent = `${cached.length} tracks`;
        if (gridEl) gridEl.classList.add('hidden');
        if (tracksEl) {
          tracksEl.classList.remove('hidden');
          app.fn.renderTracks(tracksEl, cached, 'search');
        }
      } else if (secId === 'sp-chart-sec') {
        const country = localStorage.getItem('ailu_chart_country') || 'ua';
        if (titleEl) titleEl.textContent = `${app.fn.t('Top chart') || 'Top chart'} — ${getCountryLabel(country)}`;
        if (subEl) subEl.textContent = `${currentTopChartTracks.length} tracks`;
        if (gridEl) gridEl.classList.add('hidden');
        if (tracksEl) {
          tracksEl.classList.remove('hidden');
          app.fn.renderTracks(tracksEl, currentTopChartTracks, 'search');
        }
      } else if (secId === 'sp-made-sec') {
        if (titleEl) titleEl.textContent = app.fn.t('For you') || 'For you';
        if (subEl) subEl.textContent = 'For you & Daily Mixes';
        if (tracksEl) tracksEl.classList.add('hidden');
        if (gridEl) {
          gridEl.classList.remove('hidden');
          gridEl.innerHTML = '';
          const srcRow = document.getElementById('sp-made');
          if (srcRow) {
            Array.from(srcRow.children).forEach(card => {
              const clone = card.cloneNode(true);
              clone.addEventListener('click', () => card.click());
              gridEl.appendChild(clone);
            });
          }
        }
      } else if (secId === 'sp-artists-sec') {
        if (titleEl) titleEl.textContent = app.fn.t('Favorite artists') || 'Favorite artists';
        const artists = app.fn.getFavoriteArtistsList();
        if (subEl) subEl.textContent = `${artists.length} artists`;
        if (tracksEl) tracksEl.classList.add('hidden');
        if (gridEl) {
          gridEl.classList.remove('hidden');
          gridEl.innerHTML = '';
          artists.forEach(a => gridEl.appendChild(app.fn.buildFavArtistCircleCard(a, false, 0, true)));
        }
      }

      const scrollParent = document.querySelector('.main-content');
      if (scrollParent) scrollParent.scrollTop = 0;
    };

    const upgradeSpRowCards = (row) => {
      if (!row) return;
      row.querySelectorAll('.sp-card').forEach((card, idx) => {
        card.style.setProperty('--elem-idx', String(idx));
        const badge = card.querySelector('.sp-trend-listeners');
        const subEl = card.querySelector('.sp-card-sub');
        if (badge && subEl && !subEl.classList.contains('sp-card-sub-split')) {
          const viewsTxt = badge.textContent.trim();
          const artistTxt = subEl.textContent.trim();
          subEl.classList.add('sp-card-sub-split');
          subEl.classList.remove('sp-fade');
          subEl.innerHTML = `
            <span class="sp-card-sub-artist">${app.vars.escapeHtml(artistTxt)}</span>
            <span class="sp-card-sub-views"><svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>${app.vars.escapeHtml(viewsTxt)}</span></span>
          `;
          badge.remove();
        }
      });
    };

    let chartLoadToken = 0;
    const loadCountryChart = async (force = false) => {
      const row = document.getElementById('sp-chart');
      if (!row) return;
      const port = app.vars.state.serverPort || 38472;
      const country = localStorage.getItem('ailu_chart_country') || 'ua';
      const lbl = document.getElementById('sp-chart-country-label');
      if (lbl) lbl.textContent = getCountryLabel(country);
      const cacheKey = 'home_chart_v3_' + country;
      const cached = !force && window.HomeCache && window.HomeCache.get(cacheKey, 6 * 3600 * 1000);
      if (cached && Array.isArray(cached) && cached.length > 0) {
        currentTopChartTracks = cached;
        row._lastHomeSig = '';
        app.fn.renderTrendingCards(row, cached);
        upgradeSpRowCards(row);
        return;
      }
      const myToken = ++chartLoadToken;
      row._lastHomeSig = '';
      row.innerHTML = '<div class="m3-spinner-container" style="margin: 24px auto; grid-column: 1 / -1;"><svg class="m3-circular-progress" viewBox="0 0 48 48"><circle class="m3-spinner-track" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle><circle class="m3-spinner-head" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle></svg></div>';
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/top-chart?country=${encodeURIComponent(country)}`, {
          signal: AbortSignal.timeout(12000)
        }).then(r => r.json());
        if (myToken !== chartLoadToken) return;
        if (res && res.success && Array.isArray(res.tracks) && res.tracks.length > 0) {
          currentTopChartTracks = res.tracks;
          if (window.HomeCache) window.HomeCache.set(cacheKey, res.tracks);
          row._lastHomeSig = '';
          app.fn.renderTrendingCards(row, res.tracks);
          upgradeSpRowCards(row);
          if (currentHomeCategoryType === 'sp-chart-sec') {
            openSpHomeCategory('sp-chart-sec');
          }
          return;
        }
        throw new Error('Empty chart');
      } catch (_) {
        if (myToken !== chartLoadToken) return;
        row.innerHTML = '<div class="my-wave-retry-container" style="display:flex;align-items:center;gap:10px;padding:16px 4px;color:var(--md-sys-color-on-surface-variant);font-size:13px;"><span>Could not load chart</span><button type="button" class="btn-outline-pill" id="btn-retry-top-chart" style="height:30px;padding:0 12px;font-size:12px;">Retry</button></div>';
        row.querySelector('#btn-retry-top-chart')?.addEventListener('click', () => loadCountryChart(true));
      }
    };

    const setupSpHomeEnhancements = () => {
      const spHome = document.getElementById('sp-home');
      if (!spHome) return;
      let chartSec = document.getElementById('sp-chart-sec');
      if (!chartSec) {
        const trendSec = document.getElementById('sp-trend-sec');
        chartSec = document.createElement('section');
        chartSec.className = 'sp-section';
        chartSec.id = 'sp-chart-sec';
        const curCode = localStorage.getItem('ailu_chart_country') || 'ua';
        chartSec.innerHTML = `
          <div class="sp-sec-head sp-sec-clickable">
            <h2>
              <svg class="sp-ico" viewBox="0 0 24 24"><path d="M3 17h3v4H3v-4zm6-7h3v11H9V10zm6-6h3v17h-3V4zm6 9h3v8h-3v-8z"/></svg>
              <span data-i18n>${app.vars.escapeHtml(app.fn.t('Top chart'))}</span>
              <span>—</span>
              <span class="sp-chart-country-wrap" id="sp-chart-country-dropdown">
                <button type="button" class="sp-chart-country-btn" id="btn-sp-chart-country">
                  <span id="sp-chart-country-label" data-i18n-fixed="true">${app.vars.escapeHtml(getCountryLabel(curCode))}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                <div class="m3-dropdown-menu sp-chart-country-menu" id="sp-chart-country-menu"></div>
              </span>
            </h2>
            <button type="button" class="artist-section-arrow-btn sp-sec-open-btn" aria-label="Show all">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
          <div class="sp-row" id="sp-chart"></div>
        `;
        if (trendSec && trendSec.nextSibling) spHome.insertBefore(chartSec, trendSec.nextSibling);
        else spHome.appendChild(chartSec);

        const wrap = chartSec.querySelector('#sp-chart-country-dropdown');
        const btn = chartSec.querySelector('#btn-sp-chart-country');
        const menu = chartSec.querySelector('#sp-chart-country-menu');
        const rebuild = () => {
          const activeCode = localStorage.getItem('ailu_chart_country') || 'ua';
          menu.innerHTML = '';
          CHART_COUNTRIES.forEach(c => {
            const opt = document.createElement('button');
            opt.type = 'button';
            opt.className = 'm3-dropdown-option' + (c.code === activeCode ? ' selected' : '');
            opt.setAttribute('data-i18n-fixed', 'true');
            opt.textContent = getCountryLabel(c.code);
            opt.addEventListener('click', (ev) => {
              ev.stopPropagation();
              localStorage.setItem('ailu_chart_country', c.code);
              wrap.classList.remove('open');
              loadCountryChart(true);
            });
            menu.appendChild(opt);
          });
        };
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          rebuild();
          wrap.classList.toggle('open');
        });
        document.addEventListener('click', (ev) => {
          if (!wrap.contains(ev.target)) wrap.classList.remove('open');
        });
        setTimeout(() => loadCountryChart(false), 300);
      }

      spHome.querySelectorAll('.sp-section').forEach(sec => {
        const oldArrows = sec.querySelector('.sp-sec-nav-arrows');
        if (oldArrows) oldArrows.remove();

        let head = sec.querySelector('.sp-sec-head');
        const h2 = sec.querySelector(':scope > h2');
        if (!head && h2) {
          head = document.createElement('div');
          head.className = 'sp-sec-head';
          sec.insertBefore(head, h2);
          head.appendChild(h2);
        }
        if (head && !head.querySelector('.sp-sec-open-btn')) {
          head.classList.add('sp-sec-clickable');
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'artist-section-arrow-btn sp-sec-open-btn';
          openBtn.setAttribute('aria-label', 'Show all');
          openBtn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';
          head.appendChild(openBtn);
        }
        if (head && !head._boundOpenCat) {
          head._boundOpenCat = true;
          head.addEventListener('click', (e) => {
            if (e.target.closest('#sp-chart-country-dropdown') || e.target.closest('#btn-regen-mixes')) return;
            openSpHomeCategory(sec.id);
          });
        }
      });

      upgradeSpRowCards(document.getElementById('sp-trend'));
      upgradeSpRowCards(document.getElementById('sp-chart'));

      const spArtists = document.getElementById('sp-artists');
      if (spArtists) {
        if (typeof app.fn.bindHorizontalWheel === 'function') app.fn.bindHorizontalWheel(spArtists);
        spArtists.querySelectorAll('.fav-artist-card').forEach(card => {
          const img = card.querySelector('.fav-artist-img');
          const nameEl = card.querySelector('.fav-artist-name');
          const artistName = nameEl ? nameEl.textContent.trim() : '';
          if (img && artistName && (!img.src || /i\.ytimg\.com\/vi\/|data:image\/svg/i.test(img.src))) {
            if (!card._fetchingRealAvatar) {
              card._fetchingRealAvatar = true;
              app.fn.fetchFavArtistMeta({ name: artistName }, card);
            }
          }
        });
      }
    };

    const spHomeEl = document.getElementById('sp-home');
    let spHomeObs = null;
    let spHomeRaf = 0;
    const runGuardedSpHomeEnhancements = () => {
      if (spHomeObs) spHomeObs.disconnect();
      try {
        setupSpHomeEnhancements();
        if (spHomeObs) spHomeObs.takeRecords();
      } finally {
        if (spHomeObs && spHomeEl) {
          spHomeObs.observe(spHomeEl, { childList: true, subtree: true });
        }
      }
    };
    setupSpHomeEnhancements();
    if (spHomeEl) {
      spHomeObs = new MutationObserver(() => {
        if (spHomeRaf) return;
        spHomeRaf = requestAnimationFrame(() => {
          spHomeRaf = 0;
          runGuardedSpHomeEnhancements();
        });
      });
      spHomeObs.observe(spHomeEl, { childList: true, subtree: true });
    }
  })();
app.fn.emitPluginEvent('ready');
const runDeferredStartup = () => {
    if (runDeferredStartup._ran) return;
    runDeferredStartup._ran = true;
    app.fn.loadPlugins();
    app.fn.fetchPersonalVibe();
    app.fn.loadCustomThemes();
    app.fn.checkToolsStatus(false);
  };
if (window.__ailuSplashDone) setTimeout(runDeferredStartup, 50);
  else {
    window.addEventListener('ailu-splash-done', () => setTimeout(runDeferredStartup, 40), { once: true });
    setTimeout(runDeferredStartup, 1000);
  }
requestAnimationFrame(() => {
    document.body.classList.remove('app-skeleton-boot');
    dismissBootSkeleton();
    window.__ailuSplashDone = true;
    window.dispatchEvent(new CustomEvent('ailu-splash-done'));
  });
}
