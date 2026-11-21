import { app } from '../../runtime/app-context.js';


function getSidebarOrder() {
    try {
      const raw = localStorage.getItem('ailu_sidebar_order');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(id => app.vars.DEFAULT_SIDEBAR_ORDER.includes(id));
          app.vars.DEFAULT_SIDEBAR_ORDER.forEach(id => {
            if (!valid.includes(id)) valid.push(id);
          });
          return valid;
        }
      }
    } catch (_) {}
    return [...app.vars.DEFAULT_SIDEBAR_ORDER];
  }

function applySidebarOrder(order) {
    const currentOrder = order || getSidebarOrder();
    const nav = document.querySelector('#sidebar .sidebar-nav');
    const divider = nav ? nav.querySelector('.rail-divider') : null;
    if (!nav || !divider) return;
    currentOrder.forEach(viewId => {
      const btn = nav.querySelector(`.nav-item[data-view="${viewId}"]`);
      if (btn) {
        divider.parentNode.insertBefore(btn, divider);
      }
    });
    if (typeof app.fn.updateNavIndicator === 'function') {
      requestAnimationFrame(() => app.fn.updateNavIndicator(false));
    }
  }

function getHomeSectionsOrder() {
    try {
      const raw = localStorage.getItem('ailu_home_order');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(id => app.vars.DEFAULT_HOME_ORDER.includes(id));
          app.vars.DEFAULT_HOME_ORDER.forEach(id => {
            if (!valid.includes(id)) valid.push(id);
          });
          return valid;
        }
      }
    } catch (_) {}
    return [...app.vars.DEFAULT_HOME_ORDER];
  }

function applyHomeSectionsOrder(order) {
    const currentOrder = order || getHomeSectionsOrder();
    const container = document.getElementById('sp-home');
    if (!container) return;
    currentOrder.forEach(secId => {
      const secEl = document.getElementById(secId);
      if (secEl && secEl.parentNode === container) {
        container.appendChild(secEl);
      }
    });
  }

function makeCustomizerList(container, getOrderFn, saveKey, defsMap, applyFn) {
    if (!container) return () => {};
    const render = () => {
      const currentOrder = getOrderFn();
      container.innerHTML = '';
      currentOrder.forEach((id, index) => {
        const def = defsMap[id] || { name: id, icon: '' };
        const row = document.createElement('div');
        row.className = 'customizer-drag-row';
        row.setAttribute('draggable', 'true');
        row.setAttribute('data-id', id);
        row.innerHTML = `
          <span class="drag-handle" title="Drag to reorder">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="9" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg>
          </span>
          <span class="customizer-icon">${def.icon}</span>
          <span style="flex:1; font-weight:500;">${app.vars.escapeHtml(def.name)}</span>
          <div style="display:flex; gap:4px;">
            <button type="button" class="btn-icon-pill btn-move-up" style="width:24px;height:24px;padding:0;min-width:24px;" title="Move up" ${index === 0 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg>
            </button>
            <button type="button" class="btn-icon-pill btn-move-down" style="width:24px;height:24px;padding:0;min-width:24px;" title="Move down" ${index === currentOrder.length - 1 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
          </div>
        `;

        const btnUp = row.querySelector('.btn-move-up');
        if (btnUp) {
          btnUp.addEventListener('click', (e) => {
            e.stopPropagation();
            const prev = row.previousElementSibling;
            if (prev) {
              container.insertBefore(row, prev);
              saveAndApply();
            }
          });
        }

        const btnDown = row.querySelector('.btn-move-down');
        if (btnDown) {
          btnDown.addEventListener('click', (e) => {
            e.stopPropagation();
            const next = row.nextElementSibling;
            if (next) {
              container.insertBefore(next, row);
              saveAndApply();
            }
          });
        }

        row.addEventListener('dragstart', (e) => {
          row.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', id);
        });

        row.addEventListener('dragend', () => {
          row.classList.remove('dragging');
          container.querySelectorAll('.customizer-drag-row').forEach(r => r.classList.remove('drag-over'));
          saveAndApply();
        });

        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const dragging = container.querySelector('.customizer-drag-row.dragging');
          if (dragging && dragging !== row) {
            const rect = row.getBoundingClientRect();
            const midY = rect.top + rect.height / 2;
            if (e.clientY < midY) {
              container.insertBefore(dragging, row);
            } else {
              container.insertBefore(dragging, row.nextElementSibling);
            }
          }
        });

        container.appendChild(row);
      });
    };

    const saveAndApply = () => {
      const newOrder = Array.from(container.children).map(c => c.getAttribute('data-id')).filter(Boolean);
      localStorage.setItem(saveKey, JSON.stringify(newOrder));
      applyFn(newOrder);
      render();
    };

    render();
    return render;
  }

function initSidebarOrderCustomizer() {
    const sidebarContainer = document.getElementById('settings-sidebar-replica');
    const homeContainer = document.getElementById('settings-home-order-list');
    const resetBtn = document.getElementById('btn-reset-sidebar-order');

    let renderSidebar, renderHome;
    if (sidebarContainer) {
      renderSidebar = makeCustomizerList(
        sidebarContainer,
        getSidebarOrder,
        'ailu_sidebar_order',
        app.vars.SIDEBAR_ITEM_DEFS,
        applySidebarOrder
      );
    }
    if (homeContainer) {
      renderHome = makeCustomizerList(
        homeContainer,
        getHomeSectionsOrder,
        'ailu_home_order',
        app.vars.HOME_SECTION_DEFS,
        applyHomeSectionsOrder
      );
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        localStorage.removeItem('ailu_sidebar_order');
        localStorage.removeItem('ailu_home_order');
        applySidebarOrder(app.vars.DEFAULT_SIDEBAR_ORDER);
        applyHomeSectionsOrder(app.vars.DEFAULT_HOME_ORDER);
        if (renderSidebar) renderSidebar();
        if (renderHome) renderHome();
        app.vars.showToast('Sidebar & home layout reset to default');
      });
    }
  }

function applySearchFilter(filter) {
    if (filter) app.vars.currentSearchFilter = filter;
    const chips = document.querySelectorAll('#search-filter-chips .search-chip');
    chips.forEach(chip => {
      chip.classList.toggle('active', chip.getAttribute('data-filter') === app.vars.currentSearchFilter);
    });

    const spotifyTop = document.getElementById('search-spotify-top');
    const topResultCol = document.getElementById('search-top-result-col');
    const songsCol = document.getElementById('search-top-songs-col');
    const artistCardLegacy = document.getElementById('search-artist-card-container');
    const libContainer = document.getElementById('search-library-container');
    const artistsContainer = document.getElementById('search-artists-container');
    const lyricsContainer = document.getElementById('search-lyrics-container');
    const albumsContainer = document.getElementById('search-albums-container');
    const playlistsContainer = document.getElementById('search-playlists-container');
    const tracksList = document.getElementById('search-tracks-list');

    if (artistCardLegacy) artistCardLegacy.style.display = 'none';

    const isAll = app.vars.currentSearchFilter === 'all';
    const showSongs = isAll || app.vars.currentSearchFilter === 'songs';
    const showLibrary = isAll || app.vars.currentSearchFilter === 'library';
    const showArtists = isAll || app.vars.currentSearchFilter === 'artists';
    const showAlbums = isAll || app.vars.currentSearchFilter === 'albums';
    const showPlaylists = isAll || app.vars.currentSearchFilter === 'playlists';
    const showLyrics = isAll || app.vars.currentSearchFilter === 'lyrics';

    if (spotifyTop) {
      if (isAll) {
        spotifyTop.style.display = '';
        if (topResultCol) topResultCol.style.display = '';
        if (songsCol) songsCol.style.display = '';
      } else if (app.vars.currentSearchFilter === 'songs') {
        spotifyTop.style.display = '';
        if (topResultCol) topResultCol.style.display = 'none';
        if (songsCol) songsCol.style.display = '';
      } else {
        spotifyTop.style.display = 'none';
      }
    }

    if (libContainer) {
      libContainer.style.display = showLibrary ? '' : 'none';
    }
    if (artistsContainer) {
      artistsContainer.style.display = showArtists ? '' : 'none';
      artistsContainer.classList.toggle('is-grid-mode', app.vars.currentSearchFilter === 'artists');
    }
    if (lyricsContainer) {
      lyricsContainer.style.display = showLyrics ? '' : 'none';
      if (app.vars.currentSearchFilter === 'lyrics' && app.vars.state.searchQuery && app.vars.state._activeSearchCtx && app.vars.state._activeSearchCtx.token === app.vars.state.searchToken && !app.vars.state._activeSearchCtx.lyricsFetched) {
        if (typeof window.fetchLyricsForSearch === 'function') {
          window.fetchLyricsForSearch(app.vars.state.searchQuery, app.vars.state.searchToken, true);
        }
      }
    }
    if (albumsContainer) {
      albumsContainer.style.display = showAlbums ? '' : 'none';
      albumsContainer.classList.toggle('is-grid-mode', app.vars.currentSearchFilter === 'albums');
    }
    if (playlistsContainer) {
      playlistsContainer.style.display = showPlaylists ? '' : 'none';
      playlistsContainer.classList.toggle('is-grid-mode', app.vars.currentSearchFilter === 'playlists');
    }
    if (tracksList) {
      tracksList.style.display = showSongs ? '' : 'none';
    }
  }

function initSpotifyPromo() {
    const card = document.getElementById('spotify-promo');
    const btnImport = document.getElementById('btn-spotify-promo-import');
    const btnClose = document.getElementById('btn-spotify-promo-close');
    if (!card || !btnImport || !btnClose) return;
    const isDismissed = localStorage.getItem('ailu_spotify_promo_dismissed') === '1' || (Array.isArray(app.vars.state.playlists) && app.vars.state.playlists.length > 0);
    const dismissForever = () => {
      card.hidden = true;
      card.classList.add('hidden');
      localStorage.setItem('ailu_spotify_promo_dismissed', '1');
    };
    if (isDismissed) {
      dismissForever();
      return;
    }
    card.hidden = false;
    card.classList.remove('hidden');
    const syncOrbitPaused = () => {
      const stage = card.querySelector('.ailu-orbit-stage');
      if (stage) stage.classList.toggle('orbit-paused', document.hidden);
    };
    document.addEventListener('visibilitychange', syncOrbitPaused);
    if (window.electronAPI && window.electronAPI.onWindowVisibility) {
      window.electronAPI.onWindowVisibility(visible => {
        const stage = card.querySelector('.ailu-orbit-stage');
        if (stage) stage.classList.toggle('orbit-paused', !visible || document.hidden);
      });
    }
    btnImport.addEventListener('click', () => {
      dismissForever();
      localStorage.setItem('ailu_settings_cat', 'integrations');
      app.fn.switchView('settings');
      if (typeof app.fn.showSettingsCategory === 'function') app.fn.showSettingsCategory('integrations');
    });
    btnClose.addEventListener('click', dismissForever);
  }

function initQueuePanel() {
    const btn = document.getElementById('btn-toggle-queue-panel');
    if (!btn || document.getElementById('np-queue-panel')) return;

    const panel = document.createElement('aside');
    panel.id = 'np-queue-panel';
    panel.className = 'np-queue-panel';
    panel.innerHTML = `
      <div class="np-queue-head">
        <nav class="np-queue-tabs" id="np-queue-tabs">
          <button type="button" class="np-queue-tab active" data-tab="queue">
            <span data-i18n>Queue</span>
          </button>
          <button type="button" class="np-queue-tab" data-tab="recent">
            <span data-i18n>Recently played</span>
          </button>
          <span class="np-queue-tab-line" id="np-queue-tab-line"></span>
        </nav>
        <button type="button" class="btn-icon-pill np-queue-close" aria-label="Close" title="Close">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
      <div class="np-queue-autoplay-bar">
        <span class="np-queue-autoplay-label" data-i18n>Autoplay</span>
        <button type="button" class="effect-switch-btn" id="btn-queue-autoplay"><span class="thumb"></span></button>
      </div>
      <div class="np-queue-body" id="np-queue-body"></div>`;

    document.body.appendChild(panel);

    const body = panel.querySelector('#np-queue-body');
    const tabsNav = panel.querySelector('#np-queue-tabs');
    const tabLine = panel.querySelector('#np-queue-tab-line');
    let tab = 'queue';
    let signature = '';

    const updateTabLine = () => {
      const activeBtn = tabsNav ? tabsNav.querySelector('.np-queue-tab.active') : null;
      if (!activeBtn || !tabLine || !tabsNav) return;
      const navRect = tabsNav.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      const scale = parseFloat(document.documentElement.style.getPropertyValue('--app-scale')) || 1;
      if (navRect.width > 0 && btnRect.width > 0) {
        const lineW = Math.min(44, Math.max(28, (btnRect.width / scale) * 0.45));
        const leftPx = ((btnRect.left - navRect.left) / scale) + ((btnRect.width / scale) - lineW) / 2;
        tabLine.style.width = `${lineW.toFixed(1)}px`;
        tabLine.style.transform = `translate3d(${leftPx.toFixed(1)}px, 0, 0)`;
      }
    };

    const makeRow = (track, onClick, playing, idx = 0) => {
      const row = document.createElement('div');
      row.className = 'np-queue-row' + (playing ? ' playing' : '');
      row.style.setProperty('--q-idx', String(idx));
      const thumb = typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(track) : '';
      const art = document.createElement('div');
      art.className = 'np-queue-art';
      if (thumb) {
        const img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.addEventListener('error', () => { img.remove(); });
        img.src = thumb;
        art.appendChild(img);
      }
      const info = document.createElement('div');
      info.className = 'np-queue-info';
      const title = document.createElement('span');
      title.className = 'np-queue-title';
      title.textContent = track.title || 'Untitled';
      const artist = document.createElement('span');
      artist.className = 'np-queue-artist';
      artist.textContent = track.artist || '';
      info.append(title, artist);
      row.append(art, info);
      if (onClick) row.addEventListener('click', onClick);
      return row;
    };

    const heading = (text) => {
      const h = document.createElement('div');
      h.className = 'np-queue-heading';
      h.textContent = typeof app.fn.t === 'function' ? app.fn.t(text) : text;
      return h;
    };

    const render = (animateSwitch = false) => {
      body.innerHTML = '';
      if (animateSwitch && !document.body.classList.contains('perf')) {
        body.style.animation = 'none';
        void body.offsetWidth;
        body.style.animation = 'artistPaneSlideIn 220ms cubic-bezier(0.2, 0, 0, 1) both';
      }
      const current = app.vars.state.currentTrack;
      if (tab === 'recent') {
        const recent = (app.vars.state.history || []).filter(Boolean).slice(0, 40);
        if (!recent.length) {
          const empty = document.createElement('div');
          empty.className = 'np-queue-empty';
          empty.textContent = typeof app.fn.t === 'function' ? app.fn.t('Nothing played yet') : 'Nothing played yet';
          body.appendChild(empty);
          return;
        }
        recent.forEach((tr, i) => body.appendChild(makeRow(tr, () => app.fn.playTrack(tr, recent, recent.indexOf(tr)), false, i)));
        return;
      }
      if (!current) {
        const empty = document.createElement('div');
        empty.className = 'np-queue-empty';
        empty.textContent = typeof app.fn.t === 'function' ? app.fn.t('Nothing is playing') : 'Nothing is playing';
        body.appendChild(empty);
        return;
      }
      body.appendChild(heading('Now playing'));
      body.appendChild(makeRow(current, null, true, 0));
      const start = Math.max(0, app.vars.state.queueIndex + 1);
      const upcoming = (app.vars.state.queue || []).slice(start, start + 50);
      if (upcoming.length) {
        body.appendChild(heading('Next up'));
        upcoming.forEach((tr, i) => {
          const idx = start + i;
          body.appendChild(makeRow(tr, () => {
            app.vars.state.queueIndex = idx;
            if (typeof app.fn.recordPlayedIndex === 'function') app.fn.recordPlayedIndex(idx);
            app.fn.playTrack(app.vars.state.queue[idx]);
          }, false, i + 1));
        });
      } else {
        const empty = document.createElement('div');
        empty.className = 'np-queue-empty';
        empty.textContent = typeof app.fn.t === 'function' ? app.fn.t('Nothing queued next') : 'Nothing queued next';
        body.appendChild(empty);
      }
    };

    const currentSignature = () => {
      const cur = app.vars.state.currentTrack;
      const q = app.vars.state.queue || [];
      const upcoming = q.slice(app.vars.state.queueIndex + 1, app.vars.state.queueIndex + 51)
        .map(track => app.fn.getTrackCanonicalId(track)).join(',');
      return [tab, cur ? app.fn.getTrackCanonicalId(cur) : '', app.vars.state.queueIndex, q.length, upcoming, (app.vars.state.history || []).length].join('|');
    };

    const btnAutoplay = panel.querySelector('#btn-queue-autoplay');
    const syncAutoplaySwitch = () => {
      if (btnAutoplay && typeof app.fn.autoplayEnabled === 'function') {
        btnAutoplay.classList.toggle('active', app.fn.autoplayEnabled());
      }
      const btnSbQueue = document.getElementById('btn-sb-queue-autoplay');
      if (btnSbQueue && typeof app.fn.autoplayEnabled === 'function') {
        btnSbQueue.classList.toggle('active', app.fn.autoplayEnabled());
      }
    };
    syncAutoplaySwitch();

    if (btnAutoplay) {
      btnAutoplay.addEventListener('click', () => {
        const next = !app.fn.autoplayEnabled();
        setAdv('autoplay', next);
        btnAutoplay.classList.toggle('active', next);
        const btnSbQueue = document.getElementById('btn-sb-queue-autoplay');
        if (btnSbQueue) btnSbQueue.classList.toggle('active', next);
        if (!next) {
          const head = (app.vars.state.queue || []).slice(0, app.vars.state.queueIndex + 1);
          const tail = (app.vars.state.queue || []).slice(app.vars.state.queueIndex + 1).filter(t => !t || t._isAutoplay !== true);
          app.vars.state.queue = [...head, ...tail];
          if (typeof app.fn.updateQueueBadge === 'function') app.fn.updateQueueBadge();
          if (app.vars.state.currentView === 'queue' && typeof app.fn.renderQueueView === 'function') {
            app.fn.renderQueueView();
          }
          if (typeof app.vars.currentSidebarLibFilter !== 'undefined' && app.vars.currentSidebarLibFilter === 'queue' && typeof app.fn.renderSidebarLibraryFeed === 'function') {
            app.fn.renderSidebarLibraryFeed(false);
          }
          signature = '';
          render(false);
        } else {
          const head = (app.vars.state.queue || []).slice(0, app.vars.state.queueIndex + 1);
          app.vars.state.queue = [...head];
          app.vars.state._autoplayPool = [];
          app.vars.state._autoplayAnchorSeeds = null;
          if (typeof app.fn.ensureAutoplayBuffer === 'function') app.fn.ensureAutoplayBuffer();
          if (typeof app.fn.updateQueueBadge === 'function') app.fn.updateQueueBadge();
          if (app.vars.state.currentView === 'queue' && typeof app.fn.renderQueueView === 'function') {
            app.fn.renderQueueView();
          }
          if (typeof window.refreshQueuePanel === 'function') {
            window.refreshQueuePanel();
          }
          if (typeof app.vars.currentSidebarLibFilter !== 'undefined' && app.vars.currentSidebarLibFilter === 'queue' && typeof app.fn.renderSidebarLibraryFeed === 'function') {
            app.fn.renderSidebarLibraryFeed(false);
          }
          signature = '';
          render(false);
        }
      });
    }

    const refresh = (animateSwitch = false) => {
      syncAutoplaySwitch();
      if (!panel.classList.contains('open')) return;
      const sig = currentSignature();
      if (sig === signature && !animateSwitch) return;
      signature = sig;
      render(animateSwitch);
      requestAnimationFrame(updateTabLine);
    };

    window.refreshQueuePanel = () => { signature = ''; refresh(false); };

    let queuePollTimer = null;
    const setOpen = (open) => {
      panel.classList.toggle('open', open);
      btn.classList.toggle('active', open);
      localStorage.setItem('ailu_queue_panel_open', open ? '1' : '0');
      if (queuePollTimer) {
        clearInterval(queuePollTimer);
        queuePollTimer = null;
      }
      if (open) {
        queuePollTimer = setInterval(() => {
          if (!document.hidden && panel.classList.contains('open')) refresh(false);
        }, 2500);
      }
      signature = '';
      syncAutoplaySwitch();
      refresh(false);
      setTimeout(updateTabLine, 40);
    };

    btn.addEventListener('click', () => setOpen(!panel.classList.contains('open')));
    panel.querySelector('.np-queue-close').addEventListener('click', () => setOpen(false));
    panel.querySelectorAll('.np-queue-tab').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        if (tab === tabBtn.dataset.tab) return;
        tab = tabBtn.dataset.tab;
        panel.querySelectorAll('.np-queue-tab').forEach(x => x.classList.toggle('active', x === tabBtn));
        updateTabLine();
        signature = '';
        refresh(true);
      });
    });
    window.addEventListener('resize', updateTabLine, { passive: true });
    localStorage.removeItem('ailu_queue_panel_open');
  }

function initSearchFilterChips() {
    const container = document.getElementById('search-filter-chips');
    if (!container) return;
    const chips = container.querySelectorAll('.search-chip');
    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        const filter = chip.getAttribute('data-filter') || 'all';
        applySearchFilter(filter);
      });
    });
  }

function initMouseNavInterceptor() {
    const handleMouseNav = (e) => {
      if (e.button === 3) {
        e.preventDefault();
        e.stopPropagation();
        const target = (app.vars.state.previousView && app.vars.state.previousView !== app.vars.state.currentView) ? app.vars.state.previousView : 'discover';
        app.fn.switchView(target);
      } else if (e.button === 4) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('mouseup', handleMouseNav, true);
    window.addEventListener('auxclick', handleMouseNav, true);
  }

function initDesktopShortcutSetting() {
    const btn = document.getElementById('btn-create-shortcut');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      if (window.electronAPI && window.electronAPI.installLauncher) {
        try {
          btn.disabled = true;
          btn.textContent = 'Creating...';
          const res = await window.electronAPI.installLauncher();
          if (res && res.ok) {
            app.vars.showToast('Shortcut created on Desktop & App Menu', 'success');
          } else {
            app.vars.showToast('Failed to create shortcut: ' + ((res && res.error) || 'unknown error'), 'error');
          }
        } catch (err) {
          app.vars.showToast('Error creating shortcut: ' + (err.message || err));
        } finally {
          btn.disabled = false;
          btn.textContent = 'Create shortcut';
        }
      } else {
        app.vars.showToast('Shortcut installer is not supported in this environment');
      }
    });
  }

function initDefaultSettingsStudio() {
    const studioEl = document.getElementById('setting-default-studio');
    const port = (window.state && window.state.serverPort) || (typeof app.vars.state !== 'undefined' && app.vars.state.serverPort) || 38472;
    fetch(`http://127.0.0.1:${port}/api/default-settings`)
      .then(res => res.json())
      .then(data => {
        if (data && data.isOwnerEnv === true && studioEl) {
          studioEl.classList.remove('hidden');
          studioEl.style.display = '';
        }
      })
      .catch(() => {});

    const btnSave = document.getElementById('btn-save-as-defaults');
    const btnTest = document.getElementById('btn-test-new-user');
    const btnRestore = document.getElementById('btn-restore-owner-profile');

    if (btnRestore) {
      if (localStorage.getItem('ailu_owner_profile_backup')) {
        btnRestore.classList.remove('hidden');
        btnRestore.style.display = '';
      } else {
        btnRestore.classList.add('hidden');
        btnRestore.style.display = 'none';
      }

      btnRestore.addEventListener('click', () => {
        try {
          const backupRaw = localStorage.getItem('ailu_owner_profile_backup');
          if (!backupRaw) return;
          const backupObj = JSON.parse(backupRaw);
          localStorage.clear();
          for (const [k, v] of Object.entries(backupObj)) {
            if (k !== 'ailu_owner_profile_backup') {
              localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
            }
          }
          localStorage.removeItem('ailu_owner_profile_backup');
          if (window.electronAPI && typeof window.electronAPI.storageSaveSync === 'function') {
            const diskMap = window.__AILU_STORAGE_MAP__ || {};
            window.electronAPI.storageSaveSync(diskMap);
          }
          window.location.reload();
        } catch (err) {
          app.vars.showToast('Error restoring profile: ' + (err.message || err), 'error');
        }
      });
    }

    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        try {
          const defs = {};
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            if (EXCLUDED_PERSONAL_KEYS.has(k)) continue;
            if (k.startsWith('ailu_i18n_') || k.startsWith('ailu_audio_analysis_')) continue;
            defs[k] = localStorage.getItem(k);
          }

          const port = (window.state && window.state.serverPort) || (typeof app.vars.state !== 'undefined' && app.vars.state.serverPort) || 38472;
          const token = (window.electronAPI && window.electronAPI.serverToken) || '';
          const res = await fetch(`http://127.0.0.1:${port}/api/save-default-settings`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'X-Ailu-Token': token } : {})
            },
            body: JSON.stringify({ defaults: defs })
          });
          const data = await res.json();
          if (data && data.success) {
            app.vars.showToast('Saved current settings to defaults.json!', 'success');
          } else {
            app.vars.showToast('Failed to save defaults: ' + ((data && data.error) || 'unknown error'), 'error');
          }
        } catch (err) {
          app.vars.showToast('Error saving defaults: ' + (err.message || err), 'error');
        }
      });
    }

    if (btnTest) {
      btnTest.addEventListener('click', () => {
        try {
          const allLocalStorage = {};
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k) allLocalStorage[k] = localStorage.getItem(k);
          }
          const backup = JSON.stringify(allLocalStorage);
          localStorage.clear();
          localStorage.setItem('ailu_owner_profile_backup', backup);
          localStorage.setItem('ailu_user_initialized_v1', '1');

          const defs = getDefaultsJsonSync() || {};
          for (const [k, v] of Object.entries(defs)) {
            if (k !== 'ailu_owner_profile_backup') {
              localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
            }
          }

          if (window.electronAPI && typeof window.electronAPI.storageSaveSync === 'function') {
            const diskMap = window.__AILU_STORAGE_MAP__ || {};
            window.electronAPI.storageSaveSync(diskMap);
          }
          window.location.reload();
        } catch (err) {
          app.vars.showToast('Error switching to new user: ' + (err.message || err), 'error');
        }
      });
    }
  }

function initLikeAlbumTracksSetting() {
    const btn = document.getElementById('btn-like-album-tracks');
    if (!btn) return;
    const isEnabled = localStorage.getItem('ailu_like_album_tracks') === '1';
    btn.classList.toggle('active', isEnabled);
    btn.addEventListener('click', () => {
      const nextState = !btn.classList.contains('active');
      btn.classList.toggle('active', nextState);
      localStorage.setItem('ailu_like_album_tracks', nextState ? '1' : '0');
    });
  }

function initStreamTimeoutSetting() {
    const slider = document.getElementById('slider-stream-timeout');
    const valEl = document.getElementById('val-stream-timeout');
    if (!slider) return;
    const saved = parseInt(localStorage.getItem('ailu_stream_timeout') || '12', 10);
    const initial = Number.isFinite(saved) ? Math.min(30, Math.max(5, saved)) : 12;
    slider.value = String(initial);
    if (valEl) valEl.textContent = `${initial}s`;
    const updateVal = () => {
      const v = Math.min(30, Math.max(5, parseInt(slider.value, 10) || 12));
      if (valEl) valEl.textContent = `${v}s`;
      return v;
    };
    slider.addEventListener('input', updateVal);
    slider.addEventListener('change', () => {
      const v = updateVal();
      try { localStorage.setItem('ailu_stream_timeout', String(v)); } catch (_) {}
    });
  }

export function register() {
  app.vars.DEFAULT_SIDEBAR_ORDER = app.vars.DEFAULT_SIDEBAR_ORDER || ['discover', 'favorites', 'albums', 'local', 'history', 'queue'];
  app.vars.SIDEBAR_ITEM_DEFS = app.vars.SIDEBAR_ITEM_DEFS || {
    discover: { name: 'Home', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4,19V10Q4,9.52 4.21,9.1Q4.43,8.67 4.8,8.4l6-4.5Q11.33,3.5 12,3.5t1.2,0.4l6,4.5q0.38,0.28 0.59,0.7Q20,9.52 20,10v9q0,0.82-0.59,1.41T18,21H15q-0.42,0-0.71-0.29Q14,20.43 14,20V15q0-0.43-0.29-0.71T13,14H11q-0.42,0-0.71,0.29T10,15v5q0,0.43-0.29,0.71T9,21H6q-0.82,0-1.41-0.59T4,19Z"/></svg>' },
    favorites: { name: 'Favorites', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>' },
    albums: { name: 'Albums', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>' },
    local: { name: 'My files', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>' },
    history: { name: 'History', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' },
    queue: { name: 'Queue', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="14" y2="17"/></svg>' }
  };
  app.vars.DEFAULT_HOME_ORDER = app.vars.DEFAULT_HOME_ORDER || ['sp-made-sec', 'sp-quick-sec', 'sp-trend-sec', 'sp-artists-sec'];
  app.vars.HOME_SECTION_DEFS = app.vars.HOME_SECTION_DEFS || {
    'sp-made-sec': { name: 'For you', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10v2M8 6v10M12 2v18M16 6v10M20 10v2"/></svg>' },
    'sp-quick-sec': { name: 'Home / Quick picks', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4,19V10Q4,9.52 4.21,9.1Q4.43,8.67 4.8,8.4l6-4.5Q11.33,3.5 12,3.5t1.2,0.4l6,4.5q0.38,0.28 0.59,0.7Q20,9.52 20,10v9q0,0.82-0.59,1.41T18,21H15q-0.42,0-0.71-0.29Q14,20.43 14,20V15q0-0.43-0.29-0.71T13,14H11q-0.42,0-0.71,0.29T10,15v5q0,0.43-0.29,0.71T9,21H6q-0.82,0-1.41-0.59T4,19Z"/></svg>' },
    'sp-trend-sec': { name: 'Trending now', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/></svg>' },
    'sp-artists-sec': { name: 'Favorite artists', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>' }
  };
  app.vars.currentSearchFilter = app.vars.currentSearchFilter || 'all';
  app.vars.SIDEBAR_PINNED_TRACKS_KEY = app.vars.SIDEBAR_PINNED_TRACKS_KEY || 'ailu_sidebar_pinned_tracks';
  app.vars.SIDEBAR_LIBRARY_TRACKS_KEY = app.vars.SIDEBAR_LIBRARY_TRACKS_KEY || 'ailu_sidebar_library_tracks';
  app.vars.currentSidebarLibFilter = app.vars.currentSidebarLibFilter || 'playlists';
  app.fn.applySidebarOrder = applySidebarOrder;
  app.fn.applyHomeSectionsOrder = applyHomeSectionsOrder;
  app.fn.initSidebarOrderCustomizer = initSidebarOrderCustomizer;
  app.fn.applySearchFilter = applySearchFilter;
  app.fn.initSpotifyPromo = initSpotifyPromo;
  app.fn.initQueuePanel = initQueuePanel;
  app.fn.initSearchFilterChips = initSearchFilterChips;
  app.fn.initMouseNavInterceptor = initMouseNavInterceptor;
  app.fn.initDesktopShortcutSetting = initDesktopShortcutSetting;
  app.fn.initDefaultSettingsStudio = initDefaultSettingsStudio;
  app.fn.initLikeAlbumTracksSetting = initLikeAlbumTracksSetting;
}

export async function init() {
  initStreamTimeoutSetting();
}
