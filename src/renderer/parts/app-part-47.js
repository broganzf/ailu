// app-part-47.js - Ailu renderer application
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
      const thumb = typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(track) : '';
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
      h.textContent = typeof t === 'function' ? t(text) : text;
      return h;
    };

    const render = (animateSwitch = false) => {
      body.innerHTML = '';
      if (animateSwitch && !document.body.classList.contains('perf')) {
        body.style.animation = 'none';
        void body.offsetWidth;
        body.style.animation = 'artistPaneSlideIn 220ms cubic-bezier(0.2, 0, 0, 1) both';
      }
      const current = state.currentTrack;
      if (tab === 'recent') {
        const recent = (state.history || []).filter(Boolean).slice(0, 40);
        if (!recent.length) {
          const empty = document.createElement('div');
          empty.className = 'np-queue-empty';
          empty.textContent = typeof t === 'function' ? t('Nothing played yet') : 'Nothing played yet';
          body.appendChild(empty);
          return;
        }
        recent.forEach((tr, i) => body.appendChild(makeRow(tr, () => playTrack(tr, recent, recent.indexOf(tr)), false, i)));
        return;
      }
      if (!current) {
        const empty = document.createElement('div');
        empty.className = 'np-queue-empty';
        empty.textContent = typeof t === 'function' ? t('Nothing is playing') : 'Nothing is playing';
        body.appendChild(empty);
        return;
      }
      body.appendChild(heading('Now playing'));
      body.appendChild(makeRow(current, null, true, 0));
      const start = Math.max(0, state.queueIndex + 1);
      const upcoming = (state.queue || []).slice(start, start + 50);
      if (upcoming.length) {
        body.appendChild(heading('Next up'));
        upcoming.forEach((tr, i) => {
          const idx = start + i;
          body.appendChild(makeRow(tr, () => {
            state.queueIndex = idx;
            if (typeof recordPlayedIndex === 'function') recordPlayedIndex(idx);
            playTrack(state.queue[idx]);
          }, false, i + 1));
        });
      } else {
        const empty = document.createElement('div');
        empty.className = 'np-queue-empty';
        empty.textContent = typeof t === 'function' ? t('Nothing queued next') : 'Nothing queued next';
        body.appendChild(empty);
      }
    };

    const currentSignature = () => {
      const cur = state.currentTrack;
      const q = state.queue || [];
      const upcoming = q.slice(state.queueIndex + 1, state.queueIndex + 51)
        .map(track => getTrackCanonicalId(track)).join(',');
      return [tab, cur ? getTrackCanonicalId(cur) : '', state.queueIndex, q.length, upcoming, (state.history || []).length].join('|');
    };

    const btnAutoplay = panel.querySelector('#btn-queue-autoplay');
    const syncAutoplaySwitch = () => {
      if (btnAutoplay && typeof autoplayEnabled === 'function') {
        btnAutoplay.classList.toggle('active', autoplayEnabled());
      }
      const btnSbQueue = document.getElementById('btn-sb-queue-autoplay');
      if (btnSbQueue && typeof autoplayEnabled === 'function') {
        btnSbQueue.classList.toggle('active', autoplayEnabled());
      }
    };
    syncAutoplaySwitch();

    if (btnAutoplay) {
      btnAutoplay.addEventListener('click', () => {
        const next = !autoplayEnabled();
        setAdv('autoplay', next);
        btnAutoplay.classList.toggle('active', next);
        const btnSbQueue = document.getElementById('btn-sb-queue-autoplay');
        if (btnSbQueue) btnSbQueue.classList.toggle('active', next);
        if (!next) {
          const head = (state.queue || []).slice(0, state.queueIndex + 1);
          const tail = (state.queue || []).slice(state.queueIndex + 1).filter(t => !t || t._isAutoplay !== true);
          state.queue = [...head, ...tail];
          if (typeof updateQueueBadge === 'function') updateQueueBadge();
          if (state.currentView === 'queue' && typeof renderQueueView === 'function') {
            renderQueueView();
          }
          if (typeof currentSidebarLibFilter !== 'undefined' && currentSidebarLibFilter === 'queue' && typeof renderSidebarLibraryFeed === 'function') {
            renderSidebarLibraryFeed(false);
          }
          signature = '';
          render(false);
        } else {
          const head = (state.queue || []).slice(0, state.queueIndex + 1);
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
          if (typeof currentSidebarLibFilter !== 'undefined' && currentSidebarLibFilter === 'queue' && typeof renderSidebarLibraryFeed === 'function') {
            renderSidebarLibraryFeed(false);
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
        queuePollTimer = setInterval(() => refresh(false), 700);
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
        const target = (state.previousView && state.previousView !== state.currentView) ? state.previousView : 'discover';
        switchView(target);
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
            showToast('Shortcut created on Desktop & App Menu', 'success');
          } else {
            showToast('Failed to create shortcut: ' + ((res && res.error) || 'unknown error'), 'error');
          }
        } catch (err) {
          showToast('Error creating shortcut: ' + (err.message || err));
        } finally {
          btn.disabled = false;
          btn.textContent = 'Create shortcut';
        }
      } else {
        showToast('Shortcut installer is not supported in this environment');
      }
    });
  }

  function initDefaultSettingsStudio() {
    const studioEl = document.getElementById('setting-default-studio');
    const port = (window.state && window.state.serverPort) || (typeof state !== 'undefined' && state.serverPort) || 38472;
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
          showToast('Error restoring profile: ' + (err.message || err), 'error');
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

          const port = (window.state && window.state.serverPort) || (typeof state !== 'undefined' && state.serverPort) || 38472;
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
            showToast('Saved current settings to defaults.json!', 'success');
          } else {
            showToast('Failed to save defaults: ' + ((data && data.error) || 'unknown error'), 'error');
          }
        } catch (err) {
          showToast('Error saving defaults: ' + (err.message || err), 'error');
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
          showToast('Error switching to new user: ' + (err.message || err), 'error');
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

  var SIDEBAR_PINNED_TRACKS_KEY = 'ailu_sidebar_pinned_tracks';
  function getSidebarPinnedTracks() {
    const arr = safeJson(SIDEBAR_PINNED_TRACKS_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }
  function isTrackPinnedToSidebar(track) {
    if (!track) return false;
    const cid = getTrackCanonicalId(track);
    return getSidebarPinnedTracks().some(t => getTrackCanonicalId(t) === cid || isSameTrack(t, track));
  }
  function togglePinTrackToSidebar(track) {
    if (!track) return false;
    const list = getSidebarPinnedTracks();
    const cid = getTrackCanonicalId(track);
    const idx = list.findIndex(t => getTrackCanonicalId(t) === cid || isSameTrack(t, track));
    let pinned = false;
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.unshift({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        thumbnail: getTrackThumbUrl(track) || track.thumbnail || track.cover || '',
        cover: track.cover || track.thumbnail || '',
        url: track.url || '',
        platform: track.platform || state.platform || 'ytmusic',
        searchQuery: track.searchQuery || ''
      });
      pinned = true;
    }
    try { localStorage.setItem(SIDEBAR_PINNED_TRACKS_KEY, JSON.stringify(list.slice(0, 50))); } catch (_) {}
    renderSidebarLibraryFeed();
    showToast(pinned ? 'Pinned to sidebar' : 'Unpinned from sidebar', 'info');
    return pinned;
  }

  var SIDEBAR_LIBRARY_TRACKS_KEY = 'ailu_sidebar_library_tracks';
  function getSidebarLibraryTracks() {
    const arr = safeJson(SIDEBAR_LIBRARY_TRACKS_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }
  function isTrackInSidebarLibrary(track) {
    if (!track) return false;
    const cid = getTrackCanonicalId(track);
    return getSidebarLibraryTracks().some(t => (cid && getTrackCanonicalId(t) === cid) || isSameTrack(t, track));
  }
  function toggleTrackInSidebarLibrary(track) {
    if (!track) return false;
    const list = getSidebarLibraryTracks();
    const cid = getTrackCanonicalId(track);
    const idx = list.findIndex(t => (cid && getTrackCanonicalId(t) === cid) || isSameTrack(t, track));
    let added = false;
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.unshift({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        thumbnail: (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || '',
        cover: track.cover || track.thumbnail || '',
        url: track.url || '',
        platform: track.platform || (typeof state !== 'undefined' ? state.platform : '') || 'ytmusic',
        searchQuery: track.searchQuery || '',
        addedAt: Date.now()
      });
      added = true;
    }
    try { localStorage.setItem(SIDEBAR_LIBRARY_TRACKS_KEY, JSON.stringify(list.slice(0, 200))); } catch (_) {}
    renderSidebarLibraryFeed();
    showToast(added ? t('Added to library') : t('Removed from library'), 'info');
    return added;
  }
  window.getSidebarLibraryTracks = getSidebarLibraryTracks;
  window.isTrackInSidebarLibrary = isTrackInSidebarLibrary;
  window.toggleTrackInSidebarLibrary = toggleTrackInSidebarLibrary;

  var currentSidebarLibFilter = currentSidebarLibFilter || 'playlists';

  function renderSidebarLibraryFeed(forceAnim = false) {
    const sbPromo = document.getElementById('sb-import-promo-card');
    if (sbPromo && ((state.playlists && state.playlists.length > 0) || (state.favorites && state.favorites.length > 0))) {
      sbPromo.classList.add('hidden');
    }
    if (!document.body.classList.contains('sidebar-expanded')) return;
    if (typeof currentSidebarLibFilter === 'undefined' || !currentSidebarLibFilter) currentSidebarLibFilter = 'playlists';
    const feed = document.getElementById('sidebar-library-feed');
    if (!feed) return;
    feed.dataset.tab = currentSidebarLibFilter;

    const sbSortMode = localStorage.getItem('ailu_sb_lib_sort') || 'Recents';
    const structureSig = [
      currentSidebarLibFilter,
      sbSortMode,
      localStorage.getItem('ailu_sidebar_custom_order') || '',
      getSidebarPinnedTracks().map(t => t.id || t.title).join(','),
      getSidebarLibraryTracks().map(t => t.id || t.title).join(','),
      (state.playlists || []).map(p => `${p.id}:${p.name}:${p.cover || ''}:${isPlaylistPinned(p.id)}:${p.tracks && p.tracks.length > 0 ? (p.tracks[0]?.id || '1') : '0'}`).join('|'),
      (typeof getSavedAlbums === 'function' ? getSavedAlbums() : []).map(a => a.id || a.title).join(','),
      currentSidebarLibFilter === 'queue' ? `${state.currentTrack?.id || ''}:${state.queueIndex}:${(state.queue || []).length}:${(state.history || []).length}:${typeof autoplayEnabled === 'function' && autoplayEnabled() ? '1' : '0'}` : ''
    ].join('::');
    if (!forceAnim && feed._lastSig === structureSig && feed.children.length > 0) {
      const curId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
      const pinSvg = '<svg class="sb-lib-pin-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg>';
      feed.querySelectorAll('.sb-lib-row').forEach(r => {
        if (r.dataset.viewTarget) {
          r.classList.toggle('active', state.currentView === r.dataset.viewTarget);
          if (r.dataset.viewTarget === 'favorites') {
            const favCount = (state.favorites || []).length;
            const subSpan = r.querySelector('.sb-lib-sub span');
            if (subSpan) subSpan.textContent = `${favCount} ${favCount === 1 ? 'track' : 'tracks'}`;
          } else if (r.dataset.viewTarget === 'local') {
            const localCnt = (state.localTracks && state.localTracks.length) || 0;
            const sub = r.querySelector('.sb-lib-sub');
            if (sub) sub.textContent = `${localCnt} ${localCnt === 1 ? 'file' : 'files'}`;
          }
        } else if (r.dataset.playlistId) {
          r.classList.toggle('active', state.currentView === 'playlist-detail' && state.currentPlaylistId === r.dataset.playlistId);
          const pl = (state.playlists || []).find(p => p.id === r.dataset.playlistId);
          if (pl) {
            const cnt = (pl.tracks || []).length;
            r.title = `${pl.name || 'Untitled'} (${cnt})`;
            const sub = r.querySelector('.sb-lib-sub');
            if (sub) {
              const isPinned = isPlaylistPinned(pl.id);
              sub.innerHTML = `${isPinned ? pinSvg : ''}${cnt} ${cnt === 1 ? 'track' : 'tracks'}`;
            }
          }
        } else if (r.dataset.canonicalId) {
          r.classList.toggle('playing', Boolean(curId && r.dataset.canonicalId === curId));
        }
      });
      const btnSbSet = document.getElementById('btn-sb-settings');
      if (btnSbSet) btnSbSet.classList.toggle('active', state.currentView === 'settings');
      if (typeof window.applySidebarLibFilter === 'function') window.applySidebarLibFilter();
      return;
    }
    feed._lastSig = structureSig;

    const prevScrollTop = feed.scrollTop;

    feed.innerHTML = '';
    const frag = document.createDocumentFragment();
    const pinSvg = '<svg class="sb-lib-pin-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg>';

    const makeTrackCard = (tr, list, idx, opts = {}) => {
      const row = document.createElement('div');
      const isPlaying = state.currentTrack && isSameTrack(state.currentTrack, tr);
      row.className = 'sb-lib-row sb-lib-track' + (isPlaying ? ' playing' : '');
      row.title = `${tr.title || 'Untitled'} • ${tr.artist || 'Unknown artist'}`;
      row.dataset.canonicalId = getTrackCanonicalId(tr);
      if (!forceAnim) row.classList.add('no-sb-anim');
      const thumb = typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(tr) : (tr.thumbnail || tr.cover || '');
      row.innerHTML = `
        <div class="sb-lib-cover">
          ${thumb ? `<img src="${escapeHtml(thumb)}" alt="" loading="lazy" onerror="this.style.display='none'">` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'}
        </div>
        <div class="sb-lib-info">
          <span class="sb-lib-title">${escapeHtml(tr.title || 'Untitled')}</span>
          <span class="sb-lib-sub">${opts.pinned ? pinSvg : ''}${escapeHtml(tr.artist || 'Unknown artist')}</span>
        </div>
        ${opts.onAction ? `<button type="button" class="sb-lib-row-action" title="${escapeHtml(opts.actionTitle || '')}">${opts.actionIcon}</button>` : ''}
      `;
      if (opts.onAction) {
        const actBtn = row.querySelector('.sb-lib-row-action');
        if (actBtn) actBtn.addEventListener('click', (e) => { e.stopPropagation(); opts.onAction(); });
      }
      row.addEventListener('click', () => {
        const matchFn = f => isSameTrack(f, tr) || (f.title && tr.title && getTrackNormalizedKey(f.artist, f.title) === getTrackNormalizedKey(tr.artist, tr.title));
        const fullTrack = (state.favorites || []).find(matchFn) ||
                          (state.history || []).find(matchFn) || tr;
        playTrack(fullTrack, [fullTrack], 0, 'sidebar-pinned');
      });
      row.addEventListener('contextmenu', (e) => openTrackContextMenu(e, tr, { row, index: idx }));
      return row;
    };

    if (currentSidebarLibFilter === 'playlists') {
      const likedRow = document.createElement('div');
      likedRow.className = 'sb-lib-row' + (state.currentView === 'favorites' ? ' active' : '');
      likedRow.title = t('Liked songs');
      likedRow.dataset.viewTarget = 'favorites';
      if (!forceAnim) likedRow.classList.add('no-sb-anim');
      const favCount = (state.favorites || []).length;
      likedRow.innerHTML = `
        <div class="sb-lib-cover liked-grad">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
        </div>
        <div class="sb-lib-info">
          <span class="sb-lib-title">${escapeHtml(t('Liked songs'))}</span>
          <span class="sb-lib-sub">${pinSvg}<span>${favCount} ${favCount === 1 ? 'track' : 'tracks'}</span></span>
        </div>
      `;
      likedRow.addEventListener('click', () => switchView('favorites'));
      frag.appendChild(likedRow);

      const pinnedTracks = getSidebarPinnedTracks();
      if (pinnedTracks.length > 0) {
        pinnedTracks.forEach((tr, idx) => {
          const row = makeTrackCard(tr, pinnedTracks, idx, {
            pinned: true,
            actionTitle: 'Unpin from sidebar',
            actionIcon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
            onAction: () => togglePinTrackToSidebar(tr)
          });
          row.dataset.sbGroup = 'pinned-track';
          row.dataset.sbKey = getTrackCanonicalId(tr);
          frag.appendChild(row);
        });
      }

      const getPlScore = (pl) => {
        if (sbSortMode === 'Alphabetical') return 0;
        if (sbSortMode === 'Recently Added') {
          return pl.createdAt || pl.addedAt || 0;
        }
        if (pl.lastPlayedAt) return pl.lastPlayedAt;
        if (pl.lastOpenedAt) return pl.lastOpenedAt;
        if (pl.updatedAt) return pl.updatedAt;
        if (pl.createdAt) return pl.createdAt;
        const hist = (state.history || []).slice(0, 30);
        const matchIdx = hist.findIndex(h => (pl.tracks || []).some(t => isSameTrack(t, h)));
        if (matchIdx >= 0) return 1000000000000 - matchIdx * 1000;
        return 0;
      };

      let customOrderMap = null;
      try {
        const rawCustom = localStorage.getItem('ailu_sidebar_custom_order');
        if (rawCustom) {
          const parsed = JSON.parse(rawCustom);
          if (Array.isArray(parsed) && parsed.length > 0) {
            customOrderMap = new Map(parsed.map((id, idx) => [String(id), idx]));
          }
        }
      } catch (_) {}

      const sortedSidebarPlaylists = [...(state.playlists || [])].sort((a, b) => {
        const aPinned = isPlaylistPinned(a.id) ? 1 : 0;
        const bPinned = isPlaylistPinned(b.id) ? 1 : 0;
        if (bPinned !== aPinned) return bPinned - aPinned;
        if (sbSortMode === 'Custom' && customOrderMap) {
          const aIdx = customOrderMap.has(String(a.id)) ? customOrderMap.get(String(a.id)) : 999999;
          const bIdx = customOrderMap.has(String(b.id)) ? customOrderMap.get(String(b.id)) : 999999;
          if (aIdx !== bIdx) return aIdx - bIdx;
        }
        if (sbSortMode === 'Alphabetical') {
          return (a.name || '').localeCompare(b.name || '');
        }
        if (sbSortMode !== 'Recently Added' && customOrderMap) {
          const aIdx = customOrderMap.has(String(a.id)) ? customOrderMap.get(String(a.id)) : 999999;
          const bIdx = customOrderMap.has(String(b.id)) ? customOrderMap.get(String(b.id)) : 999999;
          if (aIdx !== bIdx) return aIdx - bIdx;
        }
        const aScore = getPlScore(a);
        const bScore = getPlScore(b);
        if (aScore && bScore && aScore !== bScore) return bScore - aScore;
        if (aScore && !bScore) return -1;
        if (!aScore && bScore) return 1;
        return (state.playlists.indexOf(b) - state.playlists.indexOf(a));
      });
      sortedSidebarPlaylists.forEach(pl => {
        const row = document.createElement('div');
        row.className = 'sb-lib-row' + (state.currentView === 'playlist-detail' && state.currentPlaylistId === pl.id ? ' active' : '');
        if (!forceAnim) row.classList.add('no-sb-anim');
        row.title = `${pl.name || 'Untitled'} (${(pl.tracks || []).length})`;
        const isPinned = isPlaylistPinned(pl.id);
        row.dataset.sbGroup = isPinned ? 'pinned-pl' : 'unpinned-pl';
        row.dataset.playlistId = pl.id;
        const coverBox = document.createElement('div');
        coverBox.className = 'sb-lib-cover';
        renderPlaylistCover(coverBox, pl, 60);
        const info = document.createElement('div');
        info.className = 'sb-lib-info';
        const cnt = (pl.tracks || []).length;
        info.innerHTML = `
          <span class="sb-lib-title">${escapeHtml(pl.name || 'Untitled')}</span>
          <span class="sb-lib-sub">${isPinned ? pinSvg : ''}${cnt} ${cnt === 1 ? 'track' : 'tracks'}</span>
        `;
        row.append(coverBox, info);
        row.addEventListener('click', () => openPlaylistDetail(pl.id));
        row.addEventListener('contextmenu', (e) => {
          openPlaylistInAppMenu(e, pl.id);
        });
        frag.appendChild(row);
      });

      const libTracks = getSidebarLibraryTracks().filter(tr => {
        const cid = getTrackCanonicalId(tr);
        return !pinnedTracks.some(p => (cid && getTrackCanonicalId(p) === cid) || isSameTrack(p, tr));
      });
      if (sbSortMode === 'Custom') {
         
      } else if (sbSortMode === 'Alphabetical') {
        libTracks.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      } else if (sbSortMode === 'Recently Added') {
        libTracks.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
      } else {
        libTracks.sort((a, b) => {
          const aTime = a.lastPlayedAt || a.addedAt || 0;
          const bTime = b.lastPlayedAt || b.addedAt || 0;
          return bTime - aTime;
        });
      }
      libTracks.forEach((tr, idx) => {
        const row = makeTrackCard(tr, libTracks, idx, {
          pinned: false,
          actionTitle: t('Remove from library'),
          actionIcon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
          onAction: () => toggleTrackInSidebarLibrary(tr)
        });
        row.dataset.sbGroup = 'unpinned-track';
        row.dataset.sbKey = getTrackCanonicalId(tr);
        frag.appendChild(row);
      });
    } else if (currentSidebarLibFilter === 'albums') {
      if (localStorage.getItem('ailu_show_local') !== 'false') {
        const localRow = document.createElement('div');
        localRow.className = 'sb-lib-row' + (state.currentView === 'local' ? ' active' : '');
        localRow.title = t('My files');
        localRow.dataset.viewTarget = 'local';
        if (!forceAnim) localRow.classList.add('no-sb-anim');
        const localCnt = (state.localTracks && state.localTracks.length) || 0;
        localRow.innerHTML = `
          <div class="sb-lib-cover local-grad">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </div>
          <div class="sb-lib-info">
            <span class="sb-lib-title">${escapeHtml(t('My files'))}</span>
            <span class="sb-lib-sub">${localCnt} ${localCnt === 1 ? 'file' : 'files'}</span>
          </div>
        `;
        localRow.addEventListener('click', () => switchView('local'));
        frag.appendChild(localRow);
      }

      const albums = typeof getSavedAlbums === 'function' ? [...getSavedAlbums()] : [];
      if (sbSortMode === 'Alphabetical') {
        albums.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      } else if (sbSortMode === 'Recently Added') {
        albums.sort((a, b) => (b.savedAt || b.addedAt || 0) - (a.savedAt || a.addedAt || 0));
      } else {
        albums.sort((a, b) => (b.lastPlayedAt || b.savedAt || b.addedAt || 0) - (a.lastPlayedAt || a.savedAt || a.addedAt || 0));
      }
      if (albums.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-hint';
        empty.style.padding = '28px 12px';
        empty.textContent = t('No saved albums yet');
        frag.appendChild(empty);
      } else {
        albums.forEach(alb => {
          const row = document.createElement('div');
          row.className = 'sb-lib-row';
          if (!forceAnim) row.classList.add('no-sb-anim');
          row.title = `${alb.title || 'Album'}${alb.artist ? ' • ' + alb.artist : ''}`;
          row.innerHTML = `
            <div class="sb-lib-cover">
              ${alb.cover ? `<img src="${escapeHtml(alb.cover)}" alt="" loading="lazy" onerror="this.style.display='none'">` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>'}
            </div>
            <div class="sb-lib-info">
              <span class="sb-lib-title">${escapeHtml(alb.title || 'Album')}</span>
              <span class="sb-lib-sub">${escapeHtml(alb.artist || '')}</span>
            </div>
          `;
          row.addEventListener('click', () => openAlbum(alb));
          frag.appendChild(row);
        });
      }
    } else if (currentSidebarLibFilter === 'queue') {
      if (typeof autoplayEnabled === 'function' && autoplayEnabled() && typeof ensureAutoplayBuffer === 'function') {
        ensureAutoplayBuffer();
      }
      if (state.currentTrack) {
        const lblNow = document.createElement('div');
        lblNow.className = 'sb-lib-section-label';
        lblNow.textContent = t('Now playing');
        frag.appendChild(lblNow);
        frag.appendChild(makeTrackCard(state.currentTrack, state.queue, state.queueIndex));
      }

      const autoplayBar = document.createElement('div');
      autoplayBar.className = 'sb-lib-autoplay-bar';
      autoplayBar.innerHTML = `<div class="np-queue-autoplay-text"><span>${escapeHtml(t('Autoplay'))}</span><small>${escapeHtml(t('Similar songs'))}</small></div><button type="button" class="effect-switch-btn ${typeof autoplayEnabled === 'function' && autoplayEnabled() ? 'active' : ''}" id="btn-sb-queue-autoplay"><span class="thumb"></span></button>`;
      const btnSbQueueAutoplay = autoplayBar.querySelector('#btn-sb-queue-autoplay');
      if (btnSbQueueAutoplay) {
        btnSbQueueAutoplay.addEventListener('click', (e) => {
          e.stopPropagation();
          const next = !autoplayEnabled();
          setAdv('autoplay', next);
          btnSbQueueAutoplay.classList.toggle('active', next);
          const rightBtn = document.getElementById('btn-queue-autoplay');
          if (rightBtn) rightBtn.classList.toggle('active', next);
          if (!next) {
            const head = (state.queue || []).slice(0, state.queueIndex + 1);
            const tail = (state.queue || []).slice(state.queueIndex + 1).filter(t => !t || t._isAutoplay !== true);
            state.queue = [...head, ...tail];
            if (typeof updateQueueBadge === 'function') updateQueueBadge();
            if (state.currentView === 'queue' && typeof renderQueueView === 'function') {
              renderQueueView();
            }
            if (typeof window.refreshQueuePanel === 'function') {
              window.refreshQueuePanel();
            }
            feed._lastSig = '';
            renderSidebarLibraryFeed(false);
          } else {
            const head = (state.queue || []).slice(0, state.queueIndex + 1);
