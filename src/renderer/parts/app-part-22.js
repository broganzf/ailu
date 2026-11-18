// app-part-22.js - Ailu renderer application
  if (btnFavoritesMore) {
    btnFavoritesMore.addEventListener('click', (e) => {
      openFavoritesInAppMenu(e);
    });
  }

  const favoritesPlaylistHeader = document.getElementById('favorites-playlist-header');
  if (favoritesPlaylistHeader) {
    favoritesPlaylistHeader.addEventListener('contextmenu', (e) => {
      openFavoritesInAppMenu(e);
    });
  }

  const btnDownloadFavorites = document.getElementById('btn-download-favorites');
  if (btnDownloadFavorites) {
    btnDownloadFavorites.addEventListener('click', () => {
      openDownloadAllModal({ name: 'Liked Songs', tracks: state.favorites });
    });
  }

  function updateHistoryBadge() {
    setNavCount(el.historyCount, state.history.length);
    if (typeof renderSidebarLibraryFeed === 'function') renderSidebarLibraryFeed();
  }

  function renderHistoryView() {
    updateHistoryBadge();
    if (el.historyTracksList) renderTracks(el.historyTracksList, state.history, 'history');
  }

  function updateQueueBadge() {
    setNavCount(el.queueCount, state.queue.length);
    if (typeof renderSidebarLibraryFeed === 'function') renderSidebarLibraryFeed();
  }

  function removeQueueTracks(indices, sourceRow = null) {
    const removedIndices = Array.from(new Set(indices.filter(index =>
      Number.isInteger(index) && index >= 0 && index < state.queue.length
    ))).sort((a, b) => a - b);
    if (removedIndices.length === 0) return;

    const removed = new Set(removedIndices);
    const oldQueueIndex = state.queueIndex;
    const removedBefore = (index) => {
      let count = 0;
      for (const removedIndex of removedIndices) {
        if (removedIndex >= index) break;
        count++;
      }
      return count;
    };
    const remapIndex = (index) => removed.has(index) ? -1 : index - removedBefore(index);

    state.queue = state.queue.filter((_, index) => !removed.has(index));
    if (oldQueueIndex < 0) {
      state.queueIndex = -1;
    } else if (removed.has(oldQueueIndex)) {
      state.queueIndex = oldQueueIndex - removedBefore(oldQueueIndex) - 1;
    } else {
      state.queueIndex = remapIndex(oldQueueIndex);
    }
    state.queueHistory = (Array.isArray(state.queueHistory) ? state.queueHistory : [])
      .map(remapIndex)
      .filter(index => index >= 0 && index < state.queue.length);

    updateQueueBadge();

    if (state.currentView === 'queue' && el.queueTracksList) {
      const allRows = Array.from(el.queueTracksList.querySelectorAll('.track-row:not(.track-row-removing)'));
      const targetRows = new Set();
      if (sourceRow && sourceRow.isConnected) {
        targetRows.add(sourceRow);
      }
      removedIndices.forEach(idx => {
        if (allRows[idx]) targetRows.add(allRows[idx]);
      });

      if (targetRows.size > 0) {
        targetRows.forEach(row => row.classList.add('track-row-removing'));
        setTimeout(() => {
          targetRows.forEach(row => row.remove());
          let idx = 0;
          el.queueTracksList.querySelectorAll('.track-row:not(.track-row-removing)').forEach(row => {
            row.dataset.trackIndex = String(idx);
            row.style.setProperty('--row-idx', String(idx));
            const numEl = row.querySelector('.track-row-num');
            if (numEl) numEl.textContent = String(idx + 1);
            idx++;
          });
          if (state.queue.length === 0) {
            el.queueTracksList.innerHTML = `<div class="empty-hint">${typeof t === 'function' ? t('No tracks to show') : 'No tracks to show'}</div>`;
          }
          highlightPlayingRow();
        }, 260);
        return;
      }
    }

    renderQueueView();
  }

  function removeTrackFromQueue(qIdx, sourceRow = null) {
    if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx >= state.queue.length) return;
    removeQueueTracks([qIdx], sourceRow);
  }
  const renderQueue = renderQueueView;
  window.renderQueue = renderQueue;
  window.removeTrackFromQueue = removeTrackFromQueue;

  function renderQueueView() {
    updateQueueBadge();
    if (!el.queueTracksList) return;
    renderTracks(el.queueTracksList, state.queue, 'queue');

    el.queueTracksList.querySelectorAll('.track-row').forEach((row, idx) => {
      const actions = row.querySelector('.track-row-actions');
      if (actions && !actions.querySelector('.btn-remove-from-queue')) {
        const btnRem = document.createElement('button');
        btnRem.type = 'button';
        btnRem.className = 'btn-icon-pill btn-remove-from-queue delete-btn';
        btnRem.title = typeof t === 'function' ? t('Remove from queue') : 'Remove from queue';
        btnRem.setAttribute('aria-label', 'Remove from queue');
        btnRem.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        btnRem.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetIdx = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : idx;
          removeTrackFromQueue(Number.isNaN(targetIdx) ? idx : targetIdx, row);
        });
        actions.appendChild(btnRem);
      }
    });

    if (!el.queueTracksList._sortEnabled) {
      el.queueTracksList._sortEnabled = true;
      const sortFn = (typeof enableTrackSort === 'function')
        ? enableTrackSort
        : ((typeof window !== 'undefined' && (window.enableTrackSort || (window.TrackSort && window.TrackSort.enableTrackSort))) || null);
      if (typeof sortFn === 'function') {
        sortFn(el.queueTracksList, (fromIdx, toIdx) => {
          if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= state.queue.length || toIdx >= state.queue.length) return;
          const [moved] = state.queue.splice(fromIdx, 1);
          state.queue.splice(toIdx, 0, moved);
          const remapIndex = (index) => {
            if (index === fromIdx) return toIdx;
            if (fromIdx < toIdx && index > fromIdx && index <= toIdx) return index - 1;
            if (fromIdx > toIdx && index >= toIdx && index < fromIdx) return index + 1;
            return index;
          };
          state.queueIndex = remapIndex(state.queueIndex);
          state.queueHistory = state.queueHistory.map(remapIndex);
          renderQueueView();
        });
      }
    }
  }
  window.renderQueueView = renderQueueView;

  function updateLocalBadge() {
    setNavCount(el.localCount, (state.localTracks && state.localTracks.length) || 0);
  }

  function refreshNavBadges() {
    updateFavoritesBadge();
    updateAlbumsCount();
    updateLocalBadge();
    updateHistoryBadge();
    updateQueueBadge();
  }

  function mergeLocalFiles(newTracks) {
    if (!Array.isArray(newTracks) || newTracks.length === 0) return;
    if (!Array.isArray(state.localFiles)) state.localFiles = [];
    if (!Array.isArray(state.localTracks)) state.localTracks = [];

    

    try {
      const removedBlacklist = safeJson('ailu_removed_local_paths', []);
      if (Array.isArray(removedBlacklist) && removedBlacklist.length > 0) {
        const addedSet = new Set();
        for (const t of newTracks) {
          if (!t) continue;
          if (t.path) addedSet.add(String(t.path));
          if (t.filePath) addedSet.add(String(t.filePath));
          if (t.url) addedSet.add(String(t.url));
          if (t.id) addedSet.add(String(t.id));
        }
        const updatedBlacklist = removedBlacklist.filter(p => !addedSet.has(String(p)));
        localStorage.setItem('ailu_removed_local_paths', JSON.stringify(updatedBlacklist));
      }
    } catch (_) {}

    const existingPaths = new Set(
      [...(state.localFiles || []), ...(state.localTracks || [])]
        .map(t => t.path || t.filePath || t.url)
        .filter(Boolean)
    );
    let added = 0;
    for (const track of newTracks) {
      const p = track && (track.path || track.filePath || track.url);
      if (track && p && !existingPaths.has(p)) {
        state.localFiles.push(track);
        existingPaths.add(p);
        added++;
      }
    }
    state.localTracks = state.localFiles;
    const serialized = JSON.stringify(state.localFiles);
    try {
      localStorage.setItem('ailu_local_files', serialized);
      localStorage.removeItem('ailu_local_tracks');
      if (typeof saveLocalTracks === 'function') saveLocalTracks();
    } catch (_) {}
    renderLocalFiles();
    if (added > 0) {
      showToast(`Added ${added} track${added === 1 ? '' : 's'}`);
    }
  }

  async function addLocalFolder() {
    if (!window.electronAPI || !window.electronAPI.pickLocalFolder) return;
    try {
      const tracks = await window.electronAPI.pickLocalFolder();
      if (tracks && tracks.length > 0) {
        mergeLocalFiles(tracks);
      }
    } catch (e) {
      console.warn('Pick local folder error:', e);
    }
  }

  async function addLocalFiles() {
    if (window.electronAPI && window.electronAPI.pickLocalFiles) {
      try {
        const tracks = await window.electronAPI.pickLocalFiles();
        if (tracks && tracks.length > 0) {
          mergeLocalFiles(tracks);
        }
      } catch (e) {
        console.warn('Pick local files error:', e);
      }
    }
  }

  let localRescanDone = false;

  async function renderLocalFiles(forceFetch = false) {
    if (!Array.isArray(state.localFiles)) {
      state.localFiles = safeArray('ailu_local_files');
    }

    const removedBlacklist = new Set(safeJson('ailu_removed_local_paths', []).map(String));
    const shouldKeepLocal = (t) => {
      if (!t) return false;
      const p = String(t.path || t.filePath || t.url || '');
      const id = String(t.id || '');
      return (!p || !removedBlacklist.has(p)) && (!id || !removedBlacklist.has(id));
    };

    if (removedBlacklist.size > 0) {
      if (Array.isArray(state.localFiles)) state.localFiles = state.localFiles.filter(shouldKeepLocal);
      if (Array.isArray(state.localTracks)) state.localTracks = state.localTracks.filter(shouldKeepLocal);
    }

    if (state.localFiles.length > 0) {
      state.localTracks = state.localFiles;
    } else if (Array.isArray(state.localTracks) && state.localTracks.length > 0) {
      state.localFiles = state.localTracks;
    }

    if (!localRescanDone && window.electronAPI && window.electronAPI.rescanLocalMetadata && state.localFiles.length > 0) {
      localRescanDone = true;
      const needRescan = state.localFiles.filter(t => t.path && (!t.thumbnail || t.artist === 'Unknown Artist'));
      if (needRescan.length > 0) {
        const paths = needRescan.map(t => t.path);
        window.electronAPI.rescanLocalMetadata(paths).then(rescannedTracks => {
          if (Array.isArray(rescannedTracks) && rescannedTracks.length > 0) {
            const map = new Map(rescannedTracks.filter(shouldKeepLocal).map(t => [t.path, t]));
            let updated = false;
            state.localFiles.forEach((t, i) => {
              if (t.path && map.has(t.path)) {
                const fresh = map.get(t.path);
                state.localFiles[i] = { ...t, ...fresh };
                updated = true;
              }
            });
            if (updated) {
              const serialized = JSON.stringify(state.localFiles);
              localStorage.setItem('ailu_local_files', serialized);
              localStorage.removeItem('ailu_local_tracks');
              state.localTracks = state.localFiles;
              if (state.currentView === 'local') {
                renderLocalFiles();
              }
            }
          }
        }).catch(err => console.warn('Rescan local metadata error:', err));
      }
    }

    const localAlbumsRow = el.localAlbumsRow || document.getElementById('local-albums-row');
    if (localAlbumsRow) {
      const albumMap = new Map();
      (state.localFiles || []).forEach(t => {
        const albName = (t.album || '').trim();
        if (!albName) return;
        if (!albumMap.has(albName)) {
          albumMap.set(albName, {
            name: albName,
            artist: t.artist || '',
            cover: t.cover || t.thumbnail || '',
            tracks: []
          });
        }
        const albObj = albumMap.get(albName);
        if (!albObj.cover && (t.cover || t.thumbnail)) {
          albObj.cover = t.cover || t.thumbnail;
        }
        albObj.tracks.push(t);
      });

      for (const [key, alb] of Array.from(albumMap.entries())) {
        if (!(alb.tracks.length >= 2 || alb.cover)) {
          albumMap.delete(key);
        }
      }

      if (albumMap.size > 0) {
        localAlbumsRow.style.display = 'flex';
        localAlbumsRow.innerHTML = Array.from(albumMap.values()).map(alb => {
          const count = alb.tracks.length;
          const sub = alb.artist ? `${escapeHtml(alb.artist)} · ${count} track${count === 1 ? '' : 's'}` : `${count} track${count === 1 ? '' : 's'}`;
          return `
            <div class="search-album-card" role="button" tabindex="0" data-album="${escapeHtml(alb.name)}">
              <div class="search-album-cover-box">
                <div class="search-album-fallback" style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:var(--md-sys-color-surface-container-high);">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color:var(--md-sys-color-outline);opacity:0.65;">
                    <circle cx="12" cy="12" r="10"></circle>
                    <circle cx="12" cy="12" r="7"></circle>
                    <circle cx="12" cy="12" r="4"></circle>
                    <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
                  </svg>
                </div>
                ${alb.cover ? `<img class="search-album-cover" src="${escapeHtml(alb.cover)}" alt="${escapeHtml(alb.name)}" loading="lazy" onerror="this.remove()" />` : ''}
              </div>
              <div class="search-album-info">
                <span class="search-album-title" title="${escapeHtml(alb.name)}">${escapeHtml(alb.name)}</span>
                <span class="search-album-sub" title="${sub}">${sub}</span>
              </div>
            </div>
          `;
        }).join('');

        localAlbumsRow.querySelectorAll('.search-album-card').forEach(card => {
          const albName = card.dataset.album;
          const alb = albumMap.get(albName);
          if (!alb) return;
          const openThisAlbum = () => {
            const sortedTracks = [...alb.tracks].sort((a, b) => (a.trackNumber || 0) - (b.trackNumber || 0));
            openAlbum({
              id: 'local_alb_' + alb.name,
              title: alb.name,
              artist: alb.artist,
              cover: alb.cover,
              tracks: sortedTracks,
              type: 'Local Album'
            });
          };
          card.addEventListener('click', openThisAlbum);
          card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              openThisAlbum();
            }
          });
        });
      } else {
        localAlbumsRow.style.display = 'none';
        localAlbumsRow.innerHTML = '';
      }
    }

    updateLocalBadge();
    const query = el.localSearchInput ? el.localSearchInput.value.trim().toLowerCase() : '';
    const allTracks = (state.localFiles && state.localFiles.length > 0) ? state.localFiles : (state.localTracks || []);
    let filtered = allTracks;
    if (query) {
      filtered = filtered.filter(t =>
        (t.title && t.title.toLowerCase().includes(query)) ||
        (t.artist && t.artist.toLowerCase().includes(query)) ||
        (t.album && t.album.toLowerCase().includes(query))
      );
    }
    const localSortMode = localStorage.getItem('ailu_local_sort') || 'manual';
    if (localSortMode === 'title-asc') {
      filtered = [...filtered].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (localSortMode === 'added-desc') {
      filtered = [...filtered].reverse();
    } else if (localSortMode === 'added-asc') {
      filtered = [...filtered];
    }
    const localSortEl = el.localSort || document.getElementById('local-sort');
    if (localSortEl) {
      localSortEl.value = localSortMode;
      const localLabel = document.getElementById('local-sort-label');
      const localMenu = document.getElementById('local-sort-menu');
      if (localMenu) {
        localMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const isSel = opt.dataset.value === localSortMode;
          opt.classList.toggle('selected', isSel);
          if (isSel && localLabel) localLabel.textContent = opt.textContent;
        });
      }
    }
    if (el.localSubtitle) {
      el.localSubtitle.textContent = query
        ? `${filtered.length} of ${allTracks.length} tracks`
        : `${allTracks.length} tracks in library`;
    }
    if (el.localTracksList) {
      if (allTracks.length === 0) {
        el.localTracksList.style.paddingTop = '0px';
        el.localTracksList.style.paddingBottom = '0px';
        el.localTracksList.innerHTML = `
          <div class="empty-hint" style="display:flex;flex-direction:column;align-items:center;gap:12px;">
            <span>No local tracks in library yet.</span>
            <div style="display:inline-flex;align-items:center;gap:10px;">
              <button class="btn-pill-primary" id="btn-add-local-files-empty">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                Add files
              </button>
              <button class="btn-outline-pill" id="btn-add-local-folder-empty" type="button" style="display:inline-flex;align-items:center;gap:6px;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg><span>Add folder</span></button>
            </div>
          </div>`;
        const emptyBtn = el.localTracksList.querySelector('#btn-add-local-files-empty');
        if (emptyBtn) emptyBtn.addEventListener('click', addLocalFiles);
        const emptyFolderBtn = el.localTracksList.querySelector('#btn-add-local-folder-empty');
        if (emptyFolderBtn) emptyFolderBtn.addEventListener('click', addLocalFolder);
      } else {
        renderTracks(el.localTracksList, filtered, 'local');
      }
    }
  }

  const renderLocalTracks = renderLocalFiles;
  window.renderLocalTracks = renderLocalTracks;
  const renderLocalView = renderLocalFiles;
  window.renderLocalFiles = renderLocalFiles;
  window.renderLocalView = renderLocalView;

  const btnToggleLocalSearch = document.getElementById('btn-toggle-local-search');
  const localSearchBox = document.getElementById('local-search-box');
  if (btnToggleLocalSearch && localSearchBox) {
    btnToggleLocalSearch.addEventListener('click', () => {
      const isOpen = localSearchBox.classList.toggle('open');
      if (isOpen) {
        if (el.localSearchInput) el.localSearchInput.focus();
      } else {
        if (el.localSearchInput) {
          el.localSearchInput.value = '';
          renderLocalFiles(false);
        }
      }
    });
  }
  if (el.localSearchInput) {
    el.localSearchInput.addEventListener('input', () => renderLocalView(false));
    if (localSearchBox) {
      el.localSearchInput.addEventListener('blur', () => {
        if (!el.localSearchInput.value.trim()) {
          localSearchBox.classList.remove('open');
        }
      });
    }
  }

  const localSortSelect = document.getElementById('local-sort');
  if (localSortSelect) {
    localSortSelect.value = localStorage.getItem('ailu_local_sort') || 'manual';
    localSortSelect.addEventListener('change', () => {
      const val = localSortSelect.value;
      localStorage.setItem('ailu_local_sort', val);
      renderLocalFiles(false);
    });
    setupSortDropdown('local-sort-dropdown', 'local-sort-trigger', 'local-sort-menu', 'local-sort-label', localSortSelect);
  }

  async function importLocalFiles() {
    if (!window.electronAPI || !window.electronAPI.importAudioFiles) return;
    try {
      const items = await window.electronAPI.importAudioFiles();
      if (!items || items.length === 0) return;

      await fetch(`http://127.0.0.1:${state.serverPort}/api/library-add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });

      if (state.currentView === 'local') renderLocalView(true);

      let idx = 0;
      async function worker() {
        while (idx < items.length) {
          const item = items[idx++];
          if (!item || !item.id) continue;
          await new Promise(resolve => {
            const url = `http://127.0.0.1:${state.serverPort}/api/library-file?id=${encodeURIComponent(item.id)}`;
            const a = new Audio(url);
            a.preload = 'metadata';
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              a.src = '';
              resolve();
            };
            a.onloadedmetadata = async () => {
              const dur = Math.round(a.duration || 0);
              if (dur > 0) {
                try {
                  await fetch(`http://127.0.0.1:${state.serverPort}/api/library-update`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: item.id, duration: dur })
                  });
                } catch (e) {}
              }
              finish();
            };
            a.onerror = () => finish();
            setTimeout(finish, 5000);
          });
        }
      }
      await Promise.all([worker(), worker()]);

      await renderLocalView(true);
      showToast(`Added ${items.length} tracks`);
    } catch (e) {
      console.warn('Import audio files error:', e);
    }
  }

  function proxiedThumb(src) {
    if (!src || typeof src !== 'string') return '';
    return src;
  }

  function getTrackThumbUrl(track) {
    if (!track) return '';
    const o = getTrackArt(track).cover;
    if (o) return proxiedThumb(o, track);
    if (track.localThumbnail) return track.localThumbnail;
    const base = track.thumbnail || track.cover || track.image || track.artworkUrl || '';
    if (base) return proxiedThumb(base, track);
    if (track.id && /^[a-zA-Z0-9_-]{11}$/.test(track.id)) {
      return `https://i.ytimg.com/vi/${track.id}/hqdefault.jpg`;
    }
    return '';
  }

  function renderPlaylistCover(container, playlist, size = 64) {
    if (!container) return;
    container.innerHTML = '';
    container.classList.add('playlist-cover-art');

    function renderFallback() {
      container.innerHTML = '';
      container.classList.remove('cover-single', 'cover-empty');
      const tracks = (playlist && playlist.tracks) ? playlist.tracks : [];
      let firstThumb = null;
      for (const t of tracks) {
        const src = getTrackThumbUrl(t);
        if (src) {
          firstThumb = src;
          break;
        }
      }

      if (firstThumb) {
        container.classList.add('cover-single');
        const img = document.createElement('img');
        img.className = 'cover-single-img';
        img.src = firstThumb;
        img.alt = '';
        img.loading = 'lazy';
        img.style.objectFit = 'cover';
        img.onerror = () => {
          container.classList.remove('cover-single');
          container.classList.add('cover-empty');
          container.innerHTML = `<svg width="${Math.round(size * 0.45)}" height="${Math.round(size * 0.45)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`;
        };
        container.appendChild(img);
      } else {
        container.classList.add('cover-empty');
        container.innerHTML = `
          <svg width="${Math.round(size * 0.45)}" height="${Math.round(size * 0.45)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 18V5l12-2v13"></path>
            <circle cx="6" cy="18" r="3"></circle>
            <circle cx="18" cy="16" r="3"></circle>
          </svg>
        `;
      }
    }

    if (playlist && playlist.cover && typeof playlist.cover === 'string' && playlist.cover.trim()) {
      container.classList.add('cover-single');
      const img = document.createElement('img');
      img.className = 'cover-single-img';
      img.src = playlist.cover.trim();
      img.alt = '';
      img.loading = 'lazy';
      img.style.objectFit = 'cover';
      img.onerror = () => {
        renderFallback();
      };
      container.appendChild(img);
      return;
    }

    renderFallback();
  }

  let lastPlaylistsSig = '';
  function renderPlaylistsList() {
    if (typeof updateRpSaveButton === 'function') updateRpSaveButton();
    if (typeof renderSidebarLibraryFeed === 'function') renderSidebarLibraryFeed();
    if (!el.playlistsList) return;
    const structureSig = (state.playlists || []).map(p => `${p.id}:${p.name}:${p.cover || ''}:${isPlaylistPinned(p.id)}:${p.tracks && p.tracks.length > 0 ? (p.tracks[0]?.id || '1') : '0'}`).join('|');
    if (structureSig === lastPlaylistsSig && el.playlistsList.children.length > 0) {
      const pinSvg = '<svg class="sb-lib-pin-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg>';
      el.playlistsList.querySelectorAll('.playlist-item').forEach(item => {
        const isCur = state.currentView === 'playlist-detail' && item.dataset.playlistId === state.currentPlaylistId;
        item.classList.toggle('active', isCur);
        const pl = (state.playlists || []).find(p => p.id === item.dataset.playlistId);
        if (pl) {
          const countEl = item.querySelector('.playlist-item-count');
          if (countEl) {
            const trackCount = (pl.tracks || []).length;
            const isPinned = isPlaylistPinned(pl.id);
            countEl.innerHTML = `${isPinned ? pinSvg : ''}${trackCount} track${trackCount === 1 ? '' : 's'}`;
          }
        }
      });
      return;
    }
    lastPlaylistsSig = structureSig;
    const prevListScrollTop = el.playlistsList.scrollTop;
    el.playlistsList.innerHTML = '';
    if (!state.playlists || state.playlists.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'playlists-empty-note';
      emptyMsg.style.cssText = 'padding: 24px 12px; text-align: center; color: var(--md-sys-color-on-surface-variant); font-size: calc(13px * var(--font-scale, 1));';
      emptyMsg.textContent = 'No playlists yet';
      el.playlistsList.appendChild(emptyMsg);
      return;
    }
    const pinSvg = '<svg class="sb-lib-pin-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg>';
    const sortedPlaylists = [...state.playlists].sort((a, b) => {
      const aPinned = isPlaylistPinned(a.id) ? 1 : 0;
      const bPinned = isPlaylistPinned(b.id) ? 1 : 0;
      return bPinned - aPinned;
    });
    sortedPlaylists.forEach(pl => {
      const item = document.createElement('div');
      item.className = 'playlist-item';
      item.dataset.playlistId = pl.id;
      if (state.currentView === 'playlist-detail' && state.currentPlaylistId === pl.id) {
        item.classList.add('active');
      }

      const thumbEl = document.createElement('div');
      thumbEl.className = 'playlist-item-thumb';
      renderPlaylistCover(thumbEl, pl, 44);

      const infoEl = document.createElement('div');
      infoEl.className = 'playlist-item-info';
      const trackCount = (pl.tracks || []).length;
      const isPinned = isPlaylistPinned(pl.id);
      infoEl.innerHTML = `
        <span class="playlist-item-name">${escapeHtml(pl.name || 'untitled')}</span>
        <span class="playlist-item-count" style="display:inline-flex;align-items:center;gap:4px;">${isPinned ? pinSvg : ''}${trackCount} track${trackCount === 1 ? '' : 's'}</span>
      `;

      item.appendChild(thumbEl);
      item.appendChild(infoEl);

      item.addEventListener('click', () => {
        openPlaylistDetail(pl.id);
      });
      item.addEventListener('contextmenu', (e) => {
        openPlaylistInAppMenu(e, pl.id);
      });
      el.playlistsList.appendChild(item);
    });
    if (prevListScrollTop > 0) el.playlistsList.scrollTop = prevListScrollTop;
    refreshOverflowFades(el.playlistsList);
  }

  function getPlaylistCurrentSort(plId) {
    if (typeof getTrackSortMode === 'function') {
      return getTrackSortMode('playlist', plId) || (el.playlistSort ? el.playlistSort.value : 'manual');
    }
    return (el.playlistSort && el.playlistSort.value) || 'manual';
  }

  function triggerPlaylistMenuAction(act, plId) {
    if (!act) return;
    if (plId && state.currentPlaylistId !== plId) {
      state.currentPlaylistId = plId;
    }
    if (act.startsWith('sort-')) {
      const sortVal = act.replace('sort-', '');
      if (el.playlistSort) {
        el.playlistSort.value = sortVal;
        el.playlistSort.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else if (act === 'download') {
      const btn = document.getElementById('btn-download-playlist');
      if (btn) btn.click();
    } else if (act === 'export') {
      const btn = document.getElementById('btn-export-playlist');
      if (btn) btn.click();
    } else if (act === 'delete') {
      const btn = document.getElementById('btn-delete-playlist');
      if (btn) btn.click();
    }
  }

  function initListReordering({ container, itemSelector, setOrder, canDragItem, isFilterActive }) {
    if (!container) return;

    let draggedItem = null;
    let startX = 0;
    let startY = 0;
    let activePointerId = null;
    let isDragging = false;
    let pressTimer = null;
    let autoScrollTimer = null;
    let suppressClick = false;
    let startIndex = -1;
    let targetIndex = -1;
    let itemMetrics = [];
    let items = [];
    let draggedHeight = 0;
    let draggedDy = 0;
    let startScrollTop = 0;
    let lastClientY = 0;

    const scrollParent = container.closest('.main-content, .rail-drawer') || container;

    window.addEventListener('click', (e) => {
      if (suppressClick) {
        e.stopImmediatePropagation();
        e.preventDefault();
        suppressClick = false;
      }
    }, true);

    const startDrag = () => {
      if (!draggedItem || isDragging) return;
      isDragging = true;
      suppressClick = true;
      container._isDraggingReorder = true;
      try {
        if (activePointerId !== null && draggedItem.setPointerCapture) {
          draggedItem.setPointerCapture(activePointerId);
        }
      } catch (e) {}

      container.style.userSelect = 'none';
      draggedItem.classList.add('is-dragging');

      items = Array.from(container.querySelectorAll(itemSelector)).filter(el => !canDragItem || canDragItem(el));
      startIndex = items.indexOf(draggedItem);
      targetIndex = startIndex;
      draggedHeight = draggedItem.offsetHeight;
      draggedDy = 0;
      startScrollTop = scrollParent.scrollTop;

      itemMetrics = items.map((el, i) => {
        const top = el.getBoundingClientRect().top;
        return { el, index: i, top, startTop: top, height: el.offsetHeight };
      });
    };

    const onPointerDown = (e) => {
      if (e.button !== 0) return;
      if (isFilterActive && isFilterActive()) return;

      const item = e.target.closest(itemSelector);
      if (!item || item.parentElement !== container) return;
      if (canDragItem && !canDragItem(item)) return;

      if (e.target.closest('button, input, select, textarea, .btn-icon-pill, .track-fav, .track-download-btn, .btn-rename-p, .btn-delete-p')) return;
