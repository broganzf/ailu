import { app } from '../../runtime/app-context.js';


function animateRemoveFavoriteTrackRow(track, sourceRow = null) {
    if (!app.vars.el.favoritesTracksList) return;
    let targetRow = sourceRow;
    if (!targetRow || !targetRow.isConnected) {
      const canId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(track) : '') || track.id;
      app.vars.el.favoritesTracksList.querySelectorAll('.track-row').forEach(r => {
        if (!targetRow && ((r._trackData && app.fn.isSameTrack(r._trackData, track)) || (canId && r.dataset.canonicalId === canId))) {
          targetRow = r;
        }
      });
    }

    const query = app.vars.el.favoritesSearchInput ? app.vars.el.favoritesSearchInput.value.trim().toLowerCase() : '';
    const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
    const totalSec = (app.vars.state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
    if (app.vars.el.favoritesSubtitle) {
      app.vars.el.favoritesSubtitle.textContent = query
        ? `${userNick} • ${app.vars.state.favorites.length} of ${app.vars.state.favorites.length} songs${totalDurStr}`
        : `${userNick} • ${app.vars.state.favorites.length} songs${totalDurStr}`;
    }

    if (targetRow) {
      targetRow.classList.add('track-row-removing');
      setTimeout(() => {
        if (targetRow.parentNode) targetRow.remove();
        let idx = 1;
        app.vars.el.favoritesTracksList.querySelectorAll('.track-row:not(.track-row-removing) .track-row-num').forEach(numEl => {
          numEl.textContent = String(idx++);
        });
        if (app.vars.state.favorites.length === 0) {
          app.vars.el.favoritesTracksList.innerHTML = '<div class="empty-hint">No favourites yet. Use the heart on a track to save it</div>';
        }
      }, 260);
    } else if (app.vars.state.favorites.length === 0) {
      app.vars.el.favoritesTracksList.innerHTML = '<div class="empty-hint">No favourites yet. Use the heart on a track to save it</div>';
    }
  }

function animateAddFavoriteTrackRow(track) {
    if (!app.vars.el.favoritesTracksList) return;
    const emptyHint = app.vars.el.favoritesTracksList.querySelector('.empty-hint');
    if (emptyHint) emptyHint.remove();

    const query = app.vars.el.favoritesSearchInput ? app.vars.el.favoritesSearchInput.value.trim().toLowerCase() : '';
    const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
    const totalSec = (app.vars.state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
    if (app.vars.el.favoritesSubtitle) {
      app.vars.el.favoritesSubtitle.textContent = query
        ? `${userNick} • ${app.vars.state.favorites.length} of ${app.vars.state.favorites.length} songs${totalDurStr}`
        : `${userNick} • ${app.vars.state.favorites.length} songs${totalDurStr}`;
    }

    const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
    const row = app.fn.createTrackRow(track, 0, currentCanonicalId, 'favorites', app.vars.state.favorites, app.vars.el.favoritesTracksList);
    row.classList.add('track-row-adding');
    app.vars.el.favoritesTracksList.prepend(row);

    let idx = 1;
    app.vars.el.favoritesTracksList.querySelectorAll('.track-row:not(.track-row-removing) .track-row-num').forEach(numEl => {
      numEl.textContent = String(idx++);
    });

    setTimeout(() => {
      row.classList.remove('track-row-adding');
    }, 280);
  }

function toggleFavoriteTrack(track, sourceRow = null) {
    if (!track) return;
    app.vars.repairTikTokTrack(track);
    const exists = app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track));
    
    if (exists) {
      app.vars.state.favorites = app.vars.state.favorites.filter(f => !app.fn.isSameTrack(f, track));
    } else {
      app.vars.state.favorites.unshift(stampAddedAt(track));
    }
    
    localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
    updateFavoritesBadge();
    updateFavoriteIcon();
    updateRpSaveButton();
    if (app.vars.state.currentView === 'favorites') {
      if (exists) {
        animateRemoveFavoriteTrackRow(track, sourceRow);
      } else {
        animateAddFavoriteTrackRow(app.vars.state.favorites[0]);
      }
    }
  }

function updateFavoriteIcon() {
    if (!app.vars.el.favIcon) return;
    if (!app.vars.state.currentTrack) {
      app.vars.el.favIcon.setAttribute('fill', 'none');
      return;
    }
    const isFav = app.vars.state.favorites.some(f => app.fn.isSameTrack(f, app.vars.state.currentTrack));
    app.vars.el.favIcon.setAttribute('fill', isFav ? 'currentColor' : 'none');
  }

function updateRpSaveButton() {
    const btn = document.getElementById('btn-rp-save-track');
    if (!btn) return;
    if (!app.vars.state.currentTrack) {
      btn.style.display = 'none';
      return;
    }
    btn.style.display = '';
    const inFav = (app.vars.state.favorites || []).some(f => app.fn.isSameTrack(f, app.vars.state.currentTrack));
    const inPl = (app.vars.state.playlists || []).some(p => (p.tracks || []).some(t => app.fn.isSameTrack(t, app.vars.state.currentTrack)));
    const saved = inFav || inPl;
    btn.classList.toggle('is-saved', saved);
    btn.innerHTML = saved
      ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="currentColor"><path d="M10.53,12.93l-1.5-1.5Q8.6,11 7.98,11T6.93,11.43T6.51,12.48t0.44,1.05L9.4,15.98q0.48,0.47 1.13,0.47t1.12-0.47l5.28-5.28q0.43-0.43 0.43-1.04T16.93,8.63T15.88,8.2T14.83,8.63l-4.3,4.3ZM12,22.85q-2.27,0-4.25-0.85T4.31,19.69T2,16.25T1.15,12T2,7.75T4.31,4.31T7.75,2T12,1.15q2.28,0 4.25,0.85t3.44,2.31T22,7.75Q22.85,9.73 22.85,12q0,2.27-0.85,4.25t-2.31,3.44T16.25,22T12,22.85Z"/></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="currentColor"><path d="M10.8,13.2V16q0,0.51 0.35,0.86T12,17.2t0.85-0.34T13.2,16V13.2H16q0.51,0 0.86-0.35T17.2,12t-0.34-0.85T16,10.8H13.2V8q0-0.51-0.35-0.86T12,6.8T11.15,7.14T10.8,8v2.8H8q-0.51,0-0.86,0.35T6.8,12t0.34,0.85T8,13.2h2.8ZM12,22.85q-2.27,0-4.25-0.85T4.31,19.69T2,16.25T1.15,12T2,7.75T4.31,4.31T7.75,2T12,1.15q2.28,0 4.25,0.85t3.44,2.31T22,7.75Q22.85,9.73 22.85,12q0,2.27-0.85,4.25t-2.31,3.44T16.25,22T12,22.85Z"/></svg>';
  }

function setNavCount(node, count) {
    if (!node) return;
    node.textContent = count;
    const nav = node.closest('.nav-item');
    node.hidden = !count || !!(nav && nav.classList.contains('active'));
  }

function updateFavoritesBadge() {
    setNavCount(app.vars.el.favoritesCount, app.vars.state.favorites.length);
    if (typeof app.fn.renderSidebarLibraryFeed === 'function') app.fn.renderSidebarLibraryFeed();
  }

function getTrackSortMode(kind) {
    const stored = localStorage.getItem(app.vars.TRACK_SORT_KEYS[kind]);
    return TRACK_SORT_MODES.includes(stored) ? stored : 'manual';
  }

function setTrackSortMode(kind, mode) {
    localStorage.setItem(app.vars.TRACK_SORT_KEYS[kind], TRACK_SORT_MODES.includes(mode) ? mode : 'manual');
  }

function pinScopeFor(kind, playlistId) {
    if (kind === 'favorites') return 'favorites';
    if (kind === 'playlist' && playlistId) return 'pl:' + playlistId;
    return '';
  }

function getPinnedMap() {
    if (typeof app.fn.getMemoizedJsonObj === 'function' && app.vars.PINNED_TRACKS_KEY === 'ailu_pinned_tracks') {
      return app.fn.getMemoizedJsonObj('ailu_pinned_tracks');
    }
    const v = app.fn.safeJson(app.vars.PINNED_TRACKS_KEY, {});
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  }

function currentPinScope() {
    if (app.vars.state.currentView === 'favorites') return 'favorites';
    if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId) return 'pl:' + app.vars.state.currentPlaylistId;
    return '';
  }

function isTrackPinned(track, scope = currentPinScope()) {
    if (!track || !scope) return false;
    const list = getPinnedMap()[scope];
    const id = app.fn.getTrackCanonicalId(track);
    return Array.isArray(list) && !!id && list.includes(id);
  }

function togglePinTrack(track, scope = currentPinScope()) {
    const id = track ? app.fn.getTrackCanonicalId(track) : '';
    if (!id || !scope) return;
    const map = getPinnedMap();
    const list = Array.isArray(map[scope]) ? map[scope] : [];
    const at = list.indexOf(id);
    if (at >= 0) list.splice(at, 1);
    else list.push(id);
    if (list.length) map[scope] = list;
    else delete map[scope];
    localStorage.setItem(app.vars.PINNED_TRACKS_KEY, JSON.stringify(map));
    app.vars.showToast(at >= 0 ? 'Track unpinned' : 'Track pinned');
    if (app.vars.state.currentView === 'favorites') renderFavoritesView();
    else if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId) app.fn.openPlaylistDetail(app.vars.state.currentPlaylistId);
  }

function floatPinned(scope, tracks) {
    if (!scope || !Array.isArray(tracks)) return tracks;
    const ids = getPinnedMap()[scope];
    if (!Array.isArray(ids) || ids.length === 0) return tracks;
    const pinned = [];
    const rest = [];
    tracks.forEach(t => {
      const at = ids.indexOf(app.fn.getTrackCanonicalId(t));
      if (at >= 0) pinned.push({ t, at });
      else rest.push(t);
    });
    if (pinned.length === 0) return tracks;
    pinned.sort((a, b) => b.at - a.at);
    return pinned.map(p => p.t).concat(rest);
  }

function sortTracksFor(kind, tracks, playlistId) {
    return floatPinned(pinScopeFor(kind, playlistId), sortTracks(tracks, getTrackSortMode(kind)));
  }

function stampAddedAt(track) {
    return { ...track, addedAt: Date.now() };
  }

function renderFavoritesView() {
    const query = app.vars.el.favoritesSearchInput ? app.vars.el.favoritesSearchInput.value.trim().toLowerCase() : '';
    let filtered = app.vars.state.favorites;
    if (query) {
      filtered = app.vars.state.favorites.filter(t =>
      (t.title && t.title.toLowerCase().includes(query)) ||
      (t.artist && t.artist.toLowerCase().includes(query))
      );
    }
    filtered = sortTracksFor('favorites', filtered);
    if (app.vars.el.favoritesSort) {
      app.vars.el.favoritesSort.value = getTrackSortMode('favorites');
      const favLabel = document.getElementById('favorites-sort-label');
      const favMenu = document.getElementById('favorites-sort-menu');
      if (favMenu) {
        favMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const isSel = opt.dataset.value === app.vars.el.favoritesSort.value;
          opt.classList.toggle('selected', isSel);
          if (isSel && favLabel) favLabel.textContent = opt.textContent;
        });
      }
    }
    const totalSec = (app.vars.state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
    const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
    if (app.vars.el.favoritesSubtitle) {
      app.vars.el.favoritesSubtitle.textContent = query
        ? `${userNick} • ${filtered.length} of ${app.vars.state.favorites.length} songs${totalDurStr}`
        : `${userNick} • ${app.vars.state.favorites.length} songs${totalDurStr}`;
    }
    if (app.vars.el.favoritesTracksList) app.fn.renderTracks(app.vars.el.favoritesTracksList, filtered, 'favorites');
    if (typeof app.fn.prefetchVisibleTracks === 'function' && Array.isArray(filtered) && filtered.length > 0) {
      app.fn.prefetchVisibleTracks(filtered);
    }
    setTimeout(() => loadFavoritesRecommendations(false), 150);
  }

function setupSortDropdown(dropdownId, triggerId, menuId, labelId, selectEl) {
    const dropdown = document.getElementById(dropdownId);
    const trigger = document.getElementById(triggerId);
    const menu = document.getElementById(menuId);
    const label = document.getElementById(labelId);
    if (!dropdown || !trigger || !menu || !selectEl) return;

    function syncUI() {
      const val = selectEl.value;
      const opts = menu.querySelectorAll('.m3-dropdown-option');
      opts.forEach(opt => {
        const isSel = opt.dataset.value === val;
        opt.classList.toggle('selected', isSel);
        if (isSel && label) label.textContent = opt.textContent;
      });
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('open');
    });

    document.addEventListener('click', () => {
      dropdown.classList.remove('open');
    });

    menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        dropdown.classList.remove('open');
        if (selectEl.value !== val) {
          selectEl.value = val;
          selectEl.dispatchEvent(new Event('change'));
        }
        syncUI();
      });
    });

    selectEl.addEventListener('change', syncUI);
    syncUI();
  }

function renderFavoritesRecsRows(recs, listEl, sec) {
    if (!listEl) return;
    if (listEl._renderedRecs === recs && listEl.children.length > 0) return;
    listEl._renderedRecs = recs;
    listEl.innerHTML = '';
    if (!recs || recs.length === 0) {
      if (sec) sec.classList.add('hidden');
      return;
    }
    if (sec) sec.classList.remove('hidden');

    const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
    recs.forEach((track, idx) => {
      const row = app.fn.createTrackRow(track, idx, currentCanonicalId, 'favorites-rec', recs, listEl);
      const actions = row.querySelector('.track-row-actions');
      if (actions) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-add-rec-to-pl sp-quiet-icon-btn';
        addBtn.title = 'Add to Liked Songs';
        addBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
        addBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();

          if (Array.isArray(app.vars.favoritesRecsCached)) {
            const cIdx = app.vars.favoritesRecsCached.findIndex(t => (t.id && t.id === track.id) || (typeof app.fn.isSameTrack === 'function' && app.fn.isSameTrack(t, track)));
            if (cIdx !== -1) app.vars.favoritesRecsCached.splice(cIdx, 1);
          }

          row.remove();
          if (listEl.querySelectorAll('.track-row').length === 0 && sec) {
            sec.classList.add('hidden');
          }

          app.vars.isAddingFavRec = true;
          try {
            toggleFavoriteTrack(track);
          } finally {
            app.vars.isAddingFavRec = false;
          }
        });
        actions.appendChild(addBtn);
      }
      listEl.appendChild(row);
    });
  }

async function loadFavoritesRecommendations(forceRefresh = false) {
    const sec = document.getElementById('favorites-recs-section');
    const listEl = document.getElementById('favorites-recs-list');
    if (!sec || !listEl) return;
    if (app.vars.isAddingFavRec) return;

    if (localStorage.getItem('ailu_show_fav_recs') === '0' || !app.vars.state.favorites || !app.vars.state.favorites.length) {
      sec.classList.add('hidden');
      return;
    }

    sec.classList.remove('hidden');

    if (!forceRefresh && app.vars.favoritesRecsCached) {
      renderFavoritesRecsRows(app.vars.favoritesRecsCached, listEl, sec);
      return;
    }

    const rawSeeds = [...app.vars.state.favorites.slice(0, 3), ...app.vars.state.favorites.slice(-3)];
    const seedMap = new Map();
    for (const t of rawSeeds) {
      if (!t) continue;
      const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || t.id || `${t.artist}-${t.title}`;
      if (!seedMap.has(cid)) {
        seedMap.set(cid, {
          artist: t.artist || '',
          title: t.title || '',
          id: t.id || cid,
          weight: 3
        });
      }
    }
    const seeds = Array.from(seedMap.values());

    const avoid = {
      ids: app.vars.state.favorites.map(t => t && t.id).filter(Boolean),
      keys: app.vars.state.favorites.map(t => t && (typeof app.fn.getTrackNormalizedKey === 'function' ? app.fn.getTrackNormalizedKey(t.artist, t.title) : `${t.artist} - ${t.title}`)).filter(Boolean)
    };

    let recs = [];
    try {
      const port = app.vars.state.serverPort || 38472;
      const res = await fetch(`http://127.0.0.1:${port}/api/vibe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seeds, avoid, limit: 10, refresh: forceRefresh })
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.tracks)) {
        const existingIds = new Set(app.vars.state.favorites.map(t => t && t.id).filter(Boolean));
        const existingCanon = new Set(app.vars.state.favorites.map(t => t && (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : t.id)).filter(Boolean));
        const existingKeys = new Set(app.vars.state.favorites.map(t => t && (typeof app.fn.getTrackNormalizedKey === 'function' ? app.fn.getTrackNormalizedKey(t.artist, t.title) : '')).filter(Boolean));

        recs = data.tracks.filter(t => {
          if (!t) return false;
          const cid = typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : t.id;
          const k = typeof app.fn.getTrackNormalizedKey === 'function' ? app.fn.getTrackNormalizedKey(t.artist, t.title) : '';
          if (t.id && existingIds.has(t.id)) return false;
          if (cid && existingCanon.has(cid)) return false;
          if (k && existingKeys.has(k)) return false;
          return true;
        }).slice(0, 10);
      }
    } catch (err) {
      console.error('Failed to fetch favorites recommendations', err);
    }

    app.vars.favoritesRecsCached = recs;
    if (app.vars.state.currentView === 'favorites') {
      renderFavoritesRecsRows(recs, listEl, sec);
    }
  }

function openFavoritesInAppMenu(e) {
    const items = [
      { section: 'Maintenance' },
      {
        id: 'remove-duplicates',
        label: 'Remove duplicates',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        action: () => {
          if (typeof window.openDedupeModal === 'function') {
            window.openDedupeModal({
              type: 'favorites',
              label: 'Liked Songs',
              tracks: app.vars.state.favorites || []
            });
          }
        }
      },
      {
        id: 'rescan-source',
        label: 'Re-search streaming tracks',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6"/><path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>',
        action: () => {
          app.fn.rescanTracksToCurrentPlatform(app.vars.state.favorites, 'Liked Songs', () => {
            localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
            if (app.vars.state.currentView === 'favorites') renderFavoritesView();
          });
        }
      },
      { section: 'Offline' },
      {
        id: 'download',
        label: 'Download all',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        action: () => document.getElementById('btn-download-favorites')?.click()
      }
    ];
    app.fn.showInAppContextMenu(e, items);
  }

export function register() {
  app.fn.animateAddFavoriteTrackRow = animateAddFavoriteTrackRow;
  app.fn.toggleFavoriteTrack = toggleFavoriteTrack;
  app.fn.updateFavoriteIcon = updateFavoriteIcon;
  app.fn.updateRpSaveButton = updateRpSaveButton;
  app.fn.setNavCount = setNavCount;
  app.fn.updateFavoritesBadge = updateFavoritesBadge;
  app.fn.getTrackSortMode = getTrackSortMode;
  app.fn.setTrackSortMode = setTrackSortMode;
  app.fn.currentPinScope = currentPinScope;
  app.fn.isTrackPinned = isTrackPinned;
  app.fn.togglePinTrack = togglePinTrack;
  app.fn.sortTracksFor = sortTracksFor;
  app.fn.stampAddedAt = stampAddedAt;
  app.fn.renderFavoritesView = renderFavoritesView;
  app.fn.setupSortDropdown = setupSortDropdown;
  app.fn.loadFavoritesRecommendations = loadFavoritesRecommendations;
  app.fn.openFavoritesInAppMenu = openFavoritesInAppMenu;
}

export async function init() {

}
