// app-part-19.js - Ailu renderer application
      const serialized = JSON.stringify(updated);
      localStorage.setItem('devsize_local_tracks', serialized);
      localStorage.setItem('ailu_local_tracks', serialized);
      localStorage.setItem('devsize_local_files', serialized);
      localStorage.setItem('ailu_local_files', serialized);
      if (typeof saveLocalTracks === 'function') saveLocalTracks();
    } catch (_) {}

    if (el.localCount) el.localCount.textContent = String(updated.length);
    if (typeof updateLocalBadge === 'function') updateLocalBadge();
    if (typeof renderLocalTracks === 'function') renderLocalTracks();
    if (typeof renderLocalFiles === 'function') renderLocalFiles();
  }
  window.removeTracksFromLocalLibrary = removeTracksFromLocalLibrary;

  function getActiveViewTracksArray() {
    switch (state.currentView) {
      case 'playlist-detail':
        return (state.currentPlaylist && state.currentPlaylist.tracks) || (state.playlists && state.playlists.find(p => p.id === state.currentPlaylistId)?.tracks) || [];
      case 'favorites':
        return state.favorites || [];
      case 'local':
        return getLocalTracksArray();
      case 'queue':
        return state.queue || [];
      case 'artist':
        return state.artistTracks || (state.currentArtistData && state.currentArtistData.tracks) || [];
      case 'album':
        return (state.currentAlbum && state.currentAlbum.tracks) || (currentAlbumForFeedback && currentAlbumForFeedback.tracks) || [];
      case 'history':
        return state.history || [];
      case 'discover':
        return state.searchResults || Array.from(document.querySelectorAll('#search-tracks-list .track-row')).map(r => r._trackData).filter(Boolean);
      default:
        return Array.from(document.querySelectorAll('.track-row')).map(r => r._trackData).filter(Boolean);
    }
  }
  window.getActiveViewTracksArray = getActiveViewTracksArray;

  function clearTrackSelection() {
    if (state.selectedTracks) {
      state.selectedTracks.clear();
    }
    document.querySelectorAll('.track-row.track-selected').forEach(row => {
      row.classList.remove('track-selected');
    });
    state.lastClickedTrackRow = null;
    if (document.body) document.body.classList.remove('track-selection-mode');
    updateBulkSelectBar();
  }
  window.clearTrackSelection = clearTrackSelection;

  function updateBulkSelectBar() {
    const bar = document.getElementById('bulk-select-bar');
    const countEl = document.getElementById('bulk-select-count');
    const btnRemove = document.getElementById('btn-bulk-remove');
    const count = (state.selectedTracks && state.selectedTracks.size) || 0;
    if (document.body) document.body.classList.toggle('track-selection-mode', count > 0);
    if (!bar) return;
    if (count > 0) {
      bar.classList.remove('hidden');
      if (countEl) countEl.textContent = `${count} selected`;
      if (btnRemove) {
        const canRemove = state.currentView === 'playlist-detail' || state.currentView === 'queue' || state.currentView === 'local';
        btnRemove.style.display = canRemove ? '' : 'none';
      }
    } else {
      bar.classList.add('hidden');
    }
  }

  let btnBulkSelectAll = document.getElementById('btn-bulk-select-all');
  if (!btnBulkSelectAll) {
    const bar = document.getElementById('bulk-select-bar');
    const countEl = document.getElementById('bulk-select-count');
    if (bar) {
      btnBulkSelectAll = document.createElement('button');
      btnBulkSelectAll.type = 'button';
      btnBulkSelectAll.className = 'btn-outline-pill';
      btnBulkSelectAll.id = 'btn-bulk-select-all';
      btnBulkSelectAll.style.cssText = 'height: 32px; padding: 0 14px; font-size: 12px;';
      btnBulkSelectAll.textContent = 'Select all';
      if (countEl && countEl.nextSibling) {
        bar.insertBefore(btnBulkSelectAll, countEl.nextSibling);
      } else {
        bar.appendChild(btnBulkSelectAll);
      }
    }
  }
  if (btnBulkSelectAll) {
    btnBulkSelectAll.addEventListener('click', () => {
      const activeTracks = getActiveViewTracksArray();
      if (!activeTracks || activeTracks.length === 0) return;
      if (!state.selectedTracks) state.selectedTracks = new Map();

      const allSelected = activeTracks.every(t => {
        const k = getTrackSelectionKey(t);
        return k && state.selectedTracks.has(k);
      });

      if (allSelected) {
        clearTrackSelection();
      } else {
        activeTracks.forEach(t => {
          const k = getTrackSelectionKey(t);
          if (k) state.selectedTracks.set(k, t);
        });
        document.querySelectorAll('.track-row').forEach(row => {
          if (row._trackData) {
            const k = getTrackSelectionKey(row._trackData);
            if (state.selectedTracks.has(k)) {
              row.classList.add('track-selected');
            }
          } else {
            row.classList.add('track-selected');
          }
        });
        updateBulkSelectBar();
      }
    });
  }

  const btnBulkAddPlaylist = document.getElementById('btn-bulk-add-playlist');
  if (btnBulkAddPlaylist) {
    btnBulkAddPlaylist.addEventListener('click', () => {
      if (!state.selectedTracks || state.selectedTracks.size === 0) return;
      const selected = Array.from(state.selectedTracks.values());
      openAddToPlaylistModal(selected);
    });
  }

  const btnBulkAddFav = document.getElementById('btn-bulk-add-fav');
  if (btnBulkAddFav) {
    btnBulkAddFav.addEventListener('click', () => {
      if (!state.selectedTracks || state.selectedTracks.size === 0) return;
      const selected = Array.from(state.selectedTracks.values());
      let added = 0;
      selected.forEach(track => {
        if (!state.favorites.some(f => isSameTrack(f, track))) {
          state.favorites.unshift(stampAddedAt(track));
          added++;
        }
      });
      localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
      updateFavoritesBadge();
      updateFavoriteIcon();
      if (state.currentView === 'favorites') {
        selected.slice().reverse().forEach(t => animateAddFavoriteTrackRow(t));
      }
      document.querySelectorAll('.track-row.track-selected .btn-row-fav svg').forEach(svg => {
        svg.setAttribute('fill', 'currentColor');
      });
      showToast(typeof t === 'function' ? t(`Added ${selected.length} tracks to favorites`) : `Added ${selected.length} tracks to favorites`, 'success');
      clearTrackSelection();
    });
  }

  const btnBulkRemove = document.getElementById('btn-bulk-remove');
  if (btnBulkRemove) {
    btnBulkRemove.addEventListener('click', () => {
      if (!state.selectedTracks || state.selectedTracks.size === 0) return;
      const selected = Array.from(state.selectedTracks.values());
      if (state.currentView === 'local') {
        removeTracksFromLocalLibrary(Array.from(state.selectedTracks.values()));
        state.selectedTracks.clear();
        if (document.body) document.body.classList.remove('track-selection-mode');
        const bulkBar = document.getElementById('bulk-select-bar');
        if (bulkBar) bulkBar.classList.add('hidden');
        clearTrackSelection();
        showToast('Removed from Local Files');
        return;
      }
      if (state.currentView === 'playlist-detail') {
        const pl = state.playlists.find(p => p.id === state.currentPlaylistId);
        if (pl && Array.isArray(pl.tracks)) {
          const selKeys = new Set(Array.from(state.selectedTracks.keys()));
          pl.tracks = pl.tracks.filter(t => !selKeys.has(getTrackSelectionKey(t)));
          localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
          renderPlaylistsList();
          if (el.playlistTracksList) {
            el.playlistTracksList.querySelectorAll('.track-row.track-selected').forEach(r => {
              r.classList.add('track-row-removing');
            });
            setTimeout(() => {
              el.playlistTracksList.querySelectorAll('.track-row.track-row-removing').forEach(r => r.remove());
              let idx = 1;
              el.playlistTracksList.querySelectorAll('.track-row .track-row-num').forEach(numEl => {
                numEl.textContent = String(idx++);
              });
              if (pl.tracks.length === 0) {
                el.playlistTracksList.innerHTML = '<div class="empty-hint">This playlist is empty</div>';
              }
            }, 260);
          } else {
            openPlaylistDetail(state.currentPlaylistId);
          }
          showToast(`Removed ${selected.length} track${selected.length === 1 ? '' : 's'}`);
        }
      } else if (state.currentView === 'queue') {
        const selKeys = new Set(Array.from(state.selectedTracks.keys()));
        const removedIndices = [];
        state.queue.forEach((track, index) => {
          if (selKeys.has(getTrackSelectionKey(track))) removedIndices.push(index);
        });
        removeQueueTracks(removedIndices);
        showToast(`Removed tracks from queue`);
      }
      clearTrackSelection();
    });
  }

  const btnBulkClear = document.getElementById('btn-bulk-clear');
  if (btnBulkClear) {
    btnBulkClear.addEventListener('click', clearTrackSelection);
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.selectedTracks && state.selectedTracks.size > 0) {
      clearTrackSelection();
    }
  });

  function formatTrackDateAdded(ts) {
    if (!ts || !Number.isFinite(Number(ts))) return '';
    try {
      return new Date(Number(ts)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return '';
    }
  }

  const globalPlayCountCache = window.globalPlayCountCache || new Map();
  window.globalPlayCountCache = globalPlayCountCache;
  const _pendingPlayCountRequests = new Set();
  function requestTrackPlayCount(track, cb) {
    if (!track || !track.title || !track.artist) return;
    const cleanTitle = (track.title || '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/official\s*(music)?\s*video|official\s*audio|lyrics|hd|4k|remastered|visualizer/gi, '').trim();
    const cleanArtist = (track.artist || '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/- topic|vevo|records|official/gi, '').trim();
    const key = (cleanArtist + ':::' + cleanTitle).toLowerCase();
    if (globalPlayCountCache.has(key)) {
      cb(globalPlayCountCache.get(key));
      return;
    }
    if (_pendingPlayCountRequests.has(key)) return;
    _pendingPlayCountRequests.add(key);
    fetch(`https://ws.audioscrobbler.com/2.0/?method=track.getInfo&api_key=4b4f73bda181868353f9b438604adf52&artist=${encodeURIComponent(cleanArtist)}&track=${encodeURIComponent(cleanTitle)}&format=json`)
      .then(res => res.json())
      .then(data => {
        _pendingPlayCountRequests.delete(key);
        const playcount = data && data.track && data.track.playcount ? parseInt(data.track.playcount, 10) : 0;
        if (playcount > 0) {
          globalPlayCountCache.set(key, playcount);
          cb(playcount);
        } else {
          globalPlayCountCache.set(key, 0);
        }
      })
      .catch(() => {
        _pendingPlayCountRequests.delete(key);
      });
  }

  function prefetchArtistPlayCounts(artistName) {
    if (!artistName) return;
    const cleanArtist = (artistName || '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/- topic|vevo|records|official/gi, '').trim();
    fetch(`https://ws.audioscrobbler.com/2.0/?method=artist.gettoptracks&artist=${encodeURIComponent(cleanArtist)}&api_key=4b4f73bda181868353f9b438604adf52&format=json&limit=50`)
      .then(res => res.json())
      .then(data => {
        const list = data && data.toptracks && Array.isArray(data.toptracks.track) ? data.toptracks.track : [];
        let updated = false;
        list.forEach(item => {
          if (item && item.name && item.playcount) {
            const cleanTitle = (item.name || '').replace(/\[.*?\]|\(.*?\)/g, '').trim().toLowerCase();
            const k = (cleanArtist.toLowerCase() + ':::' + cleanTitle);
            const cnt = parseInt(item.playcount, 10);
            if (cnt > 0) {
              globalPlayCountCache.set(k, cnt);
              updated = true;
            }
          }
        });
        if (updated && state.currentView === 'artist') {
          document.querySelectorAll('#view-artist .track-row').forEach(row => {
            if (row._trackData) {
              const cnt = getArtistTrackPlaysCount(row._trackData);
              if (cnt > 0) {
                const playsEl = row.querySelector('.track-row-col-plays');
                if (playsEl) playsEl.textContent = cnt.toLocaleString('en-US');
              }
            }
          });
        }
      })
      .catch(() => {});
  }

  const _addedDateFormatter = typeof Intl !== 'undefined' && Intl.DateTimeFormat
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
  const _addedDateCache = new Map();

  function formatTrackAddedDateFast(addedAt) {
    if (!addedAt) return '';
    const num = Number(addedAt);
    if (Number.isFinite(num) && num > 0) {
      const dayKey = Math.floor(num / 86400000);
      let cached = _addedDateCache.get(dayKey);
      if (cached !== undefined) return cached;
      const d = new Date(num);
      cached = isNaN(d.getTime()) ? '' : (_addedDateFormatter ? _addedDateFormatter.format(d) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
      if (_addedDateCache.size > 1500) _addedDateCache.clear();
      _addedDateCache.set(dayKey, cached);
      return cached;
    }
    try {
      const d = new Date(addedAt);
      return isNaN(d.getTime()) ? '' : (_addedDateFormatter ? _addedDateFormatter.format(d) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
    } catch (_) {
      return '';
    }
  }

  function createTrackRow(track, idx, currentCanonicalId, context, tracks, container, favSetOpt) {
      if (track && track.artist) track.artist = stripYoutubeTopic(track.artist);
      applyTrackRenames(track);
      const row = document.createElement('div');
      row.className = 'track-row';
      row._trackData = track;
      row.tabIndex = 0;
      const selKey = getTrackSelectionKey(track);
      if (state.selectedTracks && state.selectedTracks.has(selKey)) {
        row.classList.add('track-selected');
      }
      const canonicalId = getTrackCanonicalId(track);
      row.dataset.canonicalId = canonicalId;
      row.dataset.trackIndex = String(idx);
      row.dataset.trackId = track.id || '';
      row.dataset.trackTitle = track.title || '';
      row.dataset.trackArtist = track.artist || '';

      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          row.click();
        }
      });

      const isMatch = currentCanonicalId && canonicalId === currentCanonicalId;
      if (isMatch) {
        if (state.currentTrackContext === context && state.currentTrackIndexInContext >= 0) {
          if (state.currentTrackIndexInContext === idx) {
            row.classList.add('playing');
          }
        } else {
          row.classList.add('playing');
        }
      }

      const activeFavSet = favSetOpt || (typeof getFavoriteCanonicalSet === 'function' ? getFavoriteCanonicalSet() : null);
      const isFav = activeFavSet ? activeFavSet.has(canonicalId) : state.favorites.some(f => isSameTrack(f, track));
      if (isFav) row.classList.add('is-fav');
      const rowThumb = getTrackThumbUrl(track);
      const isAlbum = context === 'album' && !(state.currentAlbum && (state.currentAlbum.type === 'Daily Mix' || String(state.currentAlbum.id || '').startsWith('daily-mix') || String(state.currentAlbum.id || '').startsWith('dm_')));
      const index = (isAlbum && track.no) ? (Number(track.no) - 1) : idx;
      const showArtist = true;
      const explicitTag = isTrackExplicit(track) ? '<span class="explicit-badge" title="Explicit">E</span>' : '';
      const isUnavail = context === 'playlist' && Boolean(track.isUnavailable || track._gaveUp);
      const unavailBadgeHtml = isUnavail
        ? `<span class="track-unavail-wrap"><span class="track-unavail-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></span><span class="track-unavail-tip">${escapeHtml(t('Track was removed from the platform, so a cover or remix may play'))}</span></span>`
        : '';
      const titleContent = `<span class="track-title-text">${escapeHtml(track.title || 'untitled')}</span>`;
      const dateAddedStr = (context === 'favorites' || context === 'playlist') ? formatTrackAddedDateFast(track.addedAt) : '';
      const albumStr = track.album || '';
      let playsStr = track.listenersText || track.playsText || '';
      const cacheKey = ((track.artist || '') + ':::' + (track.title || '')).toLowerCase().trim();
      if (!playsStr && (context === 'artist' || context === 'favorites' || context === 'playlist')) {
        const trackDirectPlays = Number(track.playCount || track.plays || 0);
        const cachedPlays = Number(globalPlayCountCache.get(cacheKey) || 0);
        const bestPlayCount = Math.max(trackDirectPlays, cachedPlays);
        if (bestPlayCount > 0) {
          playsStr = bestPlayCount.toLocaleString('en-US');
        } else if (track.listeners) {
          playsStr = Number(track.listeners).toLocaleString('en-US');
        } else {
          playsStr = '';
        }
      }
      const tableColsHtml = (context === 'favorites' || context === 'playlist' || context === 'artist')
        ? `<span class="track-row-col-album" title="${escapeHtml(albumStr)}">${escapeHtml(albumStr)}</span><span class="track-row-col-plays">${escapeHtml(playsStr)}</span><span class="track-row-col-date">${context !== 'artist' ? escapeHtml(dateAddedStr) : ''}</span>`
        : '';

      row.innerHTML = `
      <div class="track-row-num">
        <span class="track-num-text">${index + 1}</span>
        <div class="sp-playing-bars" aria-hidden="true">
          <div class="sp-bars-anim">
            <span class="bar b1"></span>
            <span class="bar b2"></span>
            <span class="bar b3"></span>
            <span class="bar b4"></span>
          </div>
          <svg class="sp-row-play-icon" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><polygon points="6 4 20 12 6 20"></polygon></svg>
        </div>
        <span class="tg-select-check"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg></span>
      </div>
      ${!isAlbum ? `
      <div class="track-row-thumb-wrap">
        <svg class="track-row-fallback-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>
        ${rowThumb ? `<img class="track-row-thumb" src="${escapeHtml(rowThumb)}" alt="" ${idx >= 18 ? 'loading="lazy" ' : ''}decoding="async" onerror="this.style.display='none'">` : ''}
      </div>` : ''}
      <div class="track-row-info">
      <div class="track-row-title-row">
        <span class="track-row-title">${(context === 'favorites' || context === 'playlist') && isTrackPinned(track) ? '<svg class="track-pin-mark" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>' : ''}${titleContent}</span>
        ${unavailBadgeHtml}
      </div>
      <div class="track-row-artist-wrap">${explicitTag}${getTrackSourceBadgeHtml(track)}${showArtist ? `<span class="track-row-artist" title="view artist profile">${escapeHtml(track.artist || 'unknown artist')}</span>` : ''}</div>
      </div>
      ${tableColsHtml}
      <div class="track-row-actions">
        <button class="btn-icon-pill btn-row-fav btn-fav btn-fav-track" title="Favorite">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path></svg>
        </button>
        <button class="btn-icon-pill btn-row-add-playlist" title="Add to playlist">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
        ${(context === 'local' || track.platform === 'local') ? `
        <button class="btn-icon-pill btn-row-remove-local btn-remove-local delete-btn" title="Remove from library">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
        </button>` : `
        <button class="btn-icon-pill btn-row-more" title="More options">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle><circle cx="5" cy="12" r="2"></circle></svg>
        </button>`}
        ${context === 'queue' ? `
        <button class="btn-icon-pill btn-remove-from-queue delete-btn" title="Remove from queue">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>` : ''}
      </div>
      <span class="track-row-duration">${formatDuration(track.duration)}</span>
      `;

        const artistEl = row.querySelector('.track-row-artist');
        if (artistEl) renderClickableArtists(artistEl, track.artist, track);

        let prefetchTimer = null;
        row.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.target.closest('.track-row-actions') || e.target.closest('.artist-link-part') || e.target.closest('.track-row-col-album')) return;
          if (typeof audioEngine !== 'undefined' && audioEngine && audioEngine.ctx && audioEngine.ctx.state !== 'running') {
            audioEngine.ctx.resume().catch(() => {});
          }
          if (track.platform !== 'local' && !track.isCached && (track.url || track.id || track.title) && typeof enqueueStreamPrefetch === 'function') {
            enqueueStreamPrefetch(track, { priority: true, warmBytes: true, interactive: true });
          }
        });
        row.addEventListener('mouseenter', () => {
          if (track.platform !== 'local' && !track.isCached && (track.url || track.id || track.title)) {
            prefetchTimer = setTimeout(() => {
              if (typeof enqueueStreamPrefetch === 'function') {
                enqueueStreamPrefetch(track, { priority: true, warmBytes: true });
              } else if (track.url) {
                const curQuality = encodeURIComponent(localStorage.getItem('ailu_audio_quality') || 'medium');
                fetch(`http://127.0.0.1:${state.serverPort}/api/prefetch?url=${encodeURIComponent(track.url)}&id=${encodeURIComponent(track.id || '')}&platform=${encodeURIComponent(track.platform || state.platform || 'ytmusic')}&quality=${curQuality}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`).catch(() => {});
              }
            }, 400);
          }
        });
        row.addEventListener('mouseleave', () => {
          if (prefetchTimer) {
            clearTimeout(prefetchTimer);
            prefetchTimer = null;
          }
        });

        row.addEventListener('click', (e) => {
          if (e.target.closest('.track-row-actions') || e.target.closest('.artist-link-part')) return;
          if (e.target.classList.contains('track-row-artist')) {
            e.stopPropagation();
            if (track.platform === 'local' || String(track.id || '').startsWith('local_')) return;
            openArtistProfile(track.artist, track);
            return;
          }
          const albumEl = e.target.closest('.track-row-col-album');
          if (albumEl) {
            const albumName = (track.album || albumEl.textContent || '').trim();
            if (albumName) {
              e.stopPropagation();
              if (typeof openTrackAlbum === 'function') {
                openTrackAlbum(track, albumName);
              } else if (typeof openAlbum === 'function') {
                openAlbum({
                  id: track.albumId || track.album_id || ('alb_' + encodeURIComponent((albumName + '_' + (track.artist || '')).trim())),
                  title: albumName,
                  artist: track.artist || '',
                  cover: track.thumbnail || track.cover || '',
                  type: 'Album'
                });
              }
              return;
            }
          }
          if (e.shiftKey || e.ctrlKey || e.metaKey || e.target.closest('.tg-select-check')) {
            e.preventDefault();
            e.stopPropagation();
            if (!state.selectedTracks) state.selectedTracks = new Map();
            if (e.shiftKey && state.lastClickedTrackRow && state.lastClickedTrackRow.parentElement && state.lastClickedTrackRow.parentElement === row.parentElement) {
              const siblings = Array.from(row.parentElement.querySelectorAll('.track-row'));
              const idxA = siblings.indexOf(state.lastClickedTrackRow);
              const idxB = siblings.indexOf(row);
              if (idxA !== -1 && idxB !== -1) {
                const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
                for (let i = start; i <= end; i++) {
                  const r = siblings[i];
                  r.classList.add('track-selected');
                  if (r._trackData) state.selectedTracks.set(getTrackSelectionKey(r._trackData), r._trackData);
                }
              }
            } else {
              const key = getTrackSelectionKey(track);
              if (state.selectedTracks.has(key)) {
                state.selectedTracks.delete(key);
                row.classList.remove('track-selected');
              } else {
                state.selectedTracks.set(key, track);
                row.classList.add('track-selected');
              }
            }
            state.lastClickedTrackRow = row;
            updateBulkSelectBar();
            return;
          }
          state.lastClickedTrackRow = row;
          if (typeof currentCanonicalId === 'function') {
            currentCanonicalId(track, idx);
            row.blur();
            return;
          }
          if (typeof autoplayEnabled === 'function' && autoplayEnabled() && context === 'history') {
            playTrack(track, [track], 0, context);
            row.blur();
            return;
          }
          if (context === 'search') {
            state.isRadioQueue = false;
            state.queue = [...tracks];
            recordSearchTrack(track);
            playTrack(track, tracks, idx, 'search');
            row.blur();
            return;
          }
          let clickIndex = idx;
          let currentList = tracks;
          if (context === 'favorites') {
            currentList = tracks || sortTracksFor('favorites', state.favorites);
            clickIndex = (currentList && currentList[idx] && isSameTrack(currentList[idx], track)) ? idx : currentList.findIndex(t => isSameTrack(t, track));
          } else if (context === 'playlist') {
            if (!currentList) {
              const pl = state.playlists.find(p => p.id === state.currentPlaylistId);
              if (pl && pl.tracks) currentList = sortTracksFor('playlist', pl.tracks, pl.id);
            }
            clickIndex = (currentList && currentList[idx] && isSameTrack(currentList[idx], track)) ? idx : (currentList ? currentList.findIndex(t => isSameTrack(t, track)) : idx);
          } else if (context === 'artist') {
            const artistTracks = (state.currentArtistData && state.currentArtistData.tracks) || tracks;
            if (artistTracks) {
              currentList = artistTracks;
              clickIndex = (artistTracks[idx] && isSameTrack(artistTracks[idx], track)) ? idx : artistTracks.findIndex(t => isSameTrack(t, track));
            }
          } else if (context === 'queue') {
            state.queueIndex = idx;
            if (typeof recordPlayedIndex === 'function') recordPlayedIndex(idx);
            playTrack(state.queue[idx]);
            row.blur();
            return;
          }
          playTrack(track, currentList, clickIndex >= 0 ? clickIndex : idx, context);
          row.blur();
        });

        const btnShare = row.querySelector('.btn-row-share');
        if (btnShare) {
          btnShare.addEventListener('click', (e) => {
            e.stopPropagation();
            executeCopyShareLink(track);
          });
        }

        const btnFav = row.querySelector('.btn-row-fav');
        if (btnFav) {
          btnFav.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFavoriteTrack(track, row);
            const favSetNow = typeof getFavoriteCanonicalSet === 'function' ? getFavoriteCanonicalSet() : null;
            const isFavNow = favSetNow ? favSetNow.has(canonicalId) : state.favorites.some(f => isSameTrack(f, track));
            row.classList.toggle('is-fav', isFavNow);
            const svg = btnFav.querySelector('svg');
            if (svg) svg.setAttribute('fill', isFavNow ? 'currentColor' : 'none');
          });
        }

        const btnArt = row.querySelector('.btn-row-art');
        if (btnArt) {
          btnArt.addEventListener('click', (e) => {
            e.stopPropagation();
            openTrackArtModal(track, btnArt);
          });
        }

        const btnMore = row.querySelector('.btn-row-more');
        if (btnMore) {
          btnMore.addEventListener('click', (e) => {
            e.stopPropagation();
            const currentIndex = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : idx;
            openTrackContextMenu(e, track, { row, index: Number.isNaN(currentIndex) ? idx : currentIndex });
          });
        }

        const btnAddPl = row.querySelector('.btn-row-add-playlist');
        if (btnAddPl) {
          btnAddPl.title = typeof t === 'function' ? t('Add to playlist') : 'Add to playlist';
          btnAddPl.addEventListener('click', (e) => {
            e.stopPropagation();
            openAddToPlaylistModal(track);
          });
        }

        const btnRemPl = row.querySelector('.btn-row-remove-playlist');
        if (btnRemPl) {
          btnRemPl.addEventListener('click', (e) => {
            e.stopPropagation();
            removeTrackFromCurrentPlaylist(track.id, row);
          });
        }

        const btnRemLocal = row.querySelector('.btn-row-remove-local, .btn-remove-local');
        if (btnRemLocal) {
          btnRemLocal.addEventListener('click', (e) => {
            e.stopPropagation();
            removeTracksFromLocalLibrary([track]);
          });
        }

        const btnRemQueue = row.querySelector('.btn-remove-from-queue');
        if (btnRemQueue) {
          btnRemQueue.addEventListener('click', (e) => {
            e.stopPropagation();
            const targetIdx = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : idx;
            removeTrackFromQueue(Number.isNaN(targetIdx) ? idx : targetIdx, row);
          });
        }

        bindTrackHoverTip(row, track);
        row.addEventListener('contextmenu', (e) => {
          const currentIndex = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : idx;
          openTrackContextMenu(e, track, { row, index: Number.isNaN(currentIndex) ? idx : currentIndex });
        });

        if (context === 'artist' && !playsStr && track.title && track.artist) {
          requestTrackPlayCount(track, (count) => {
            if (count > 0) {
              const playsEl = row.querySelector('.track-row-col-plays');
              if (playsEl) playsEl.textContent = Number(count).toLocaleString('en-US');
            }
          });
        }

      return row;
  }

  function renderTracks(container, tracks, context = 'search') {
    if (!container) return;
    container._virtualTracks = tracks;
    const renderToken = (container._chunkRenderToken || 0) + 1;
    container._chunkRenderToken = renderToken;
    if (container._chunkRenderRaf) {
      cancelAnimationFrame(container._chunkRenderRaf);
      container._chunkRenderRaf = 0;
    }

    const scrollParent = document.querySelector('.main-content');
    if (container._vScrollHandler && scrollParent) {
      scrollParent.removeEventListener('scroll', container._vScrollHandler);
      container._vScrollHandler = null;
    }

    container.innerHTML = '';
    container.style.paddingTop = '0px';
    container.style.paddingBottom = '0px';

    if (!tracks || tracks.length === 0) {
      const emptyMessages = {
        search: 'No matching tracks. Try a different search',
        favorites: 'No favourites yet. Use the heart on a track to save it',
        playlist: 'This playlist is empty',
        local: 'Your library is empty. Add some music to get started'
      };
      container.innerHTML = `<div class="empty-hint">${emptyMessages[context] || 'No tracks to show'}</div>`;
      return;
    }

    const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
    const favSet = typeof getFavoriteCanonicalSet === 'function' ? getFavoriteCanonicalSet() : null;
    const initialCount = Math.min(tracks.length, 45);
    const fragment = document.createDocumentFragment();
    for (let idx = 0; idx < initialCount; idx++) {
      const row = createTrackRow(tracks[idx], idx, currentCanonicalId, context, tracks, container, favSet);
      if (idx < 20) row.style.setProperty('--row-idx', String(idx));
      else row.classList.add('no-row-anim');
      fragment.appendChild(row);
    }
    container.appendChild(fragment);
    highlightPlayingRow();

    if (initialCount < tracks.length) {
      let nextIdx = initialCount;
      const CHUNK_SIZE = 90;
      const pumpChunk = () => {
        if (container._chunkRenderToken !== renderToken || !container.isConnected) {
          container._chunkRenderRaf = 0;
          return;
        }
        const liveCurrentId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
        const liveFavSet = typeof getFavoriteCanonicalSet === 'function' ? getFavoriteCanonicalSet() : null;
        const endIdx = Math.min(tracks.length, nextIdx + CHUNK_SIZE);
        const chunkFrag = document.createDocumentFragment();
        for (let idx = nextIdx; idx < endIdx; idx++) {
          const row = createTrackRow(tracks[idx], idx, liveCurrentId, context, tracks, container, liveFavSet);
          row.classList.add('no-row-anim');
          chunkFrag.appendChild(row);
        }
        container.appendChild(chunkFrag);
        nextIdx = endIdx;
        if (nextIdx < tracks.length) {
          container._chunkRenderRaf = requestAnimationFrame(pumpChunk);
        } else {
          container._chunkRenderRaf = 0;
        }
      };
      container._chunkRenderRaf = requestAnimationFrame(pumpChunk);
    }
  }

  function highlightPlayingRow() {
    const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
    document.querySelectorAll('.track-row.playing').forEach(r => {
      if (!currentCanonicalId || r.dataset.canonicalId !== currentCanonicalId) {
        r.classList.remove('playing');
      }
    });

    if (!currentCanonicalId) return;

    try {
      const matches = document.querySelectorAll(`.track-row[data-canonical-id="${CSS.escape(currentCanonicalId)}"]`);
      if (matches.length === 1) {
        matches[0].classList.add('playing');
      } else if (matches.length > 1) {
        const targetIdx = String(state.currentTrackIndexInContext);
        const exact = Array.from(matches).find(r => r.dataset.trackIndex === targetIdx);
        if (exact) exact.classList.add('playing');
        else matches[0].classList.add('playing');
      }
    } catch (_) {}
  }

  const artistBioCache = new Map();

  function formatCount(num) {
    if (!num || isNaN(num) || num <= 0) return '';
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    try {
      return new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 }).format(num);
    } catch (e) {
      if (num >= 1000000) {
        const v = (num / 1000000).toFixed(1);
        return (v.endsWith('.0') ? v.slice(0, -2) : v) + 'M';
      }
      if (num >= 1000) return Math.round(num / 1000) + 'K';
      return String(num);
    }
  }

const MULTI_ARTIST_EXCEPTIONS = new Set([
  'simon & garfunkel', 'hall & oates', 'brooks & dunn', 'tegan and sara',
  'earth, wind & fire', 'crosby, stills & nash', 'crosby, stills, nash & young',
  'mumford & sons', 'florence + the machine', 'florence & the machine',
  'belle & sebastian', 'belle and sebastian', 'emerson, lake & palmer',
  'kc & the sunshine band', 'kool & the gang', 'sly & the family stone',
  'echo & the bunnymen', 'coheed and cambria', 'angus & julia stone',
  'above & beyond', 'chase & status', 'gnarls barkley',
  'twenty one pilots', 'ac/dc', 't.a.t.u.', 'tylerthecreator', 'tyler, the creator'
]);
const FEAT_BRACKET_RE = new RegExp('\\s*[\\(\\[]\\s*(?:feat\\.?|ft\\.?|featuring|prod\\.?\\s*by)\\s+([^\\)\\]]+)[\\)\\]]', 'gi');
const ARTIST_SEP_RE = new RegExp('(\\s+(?:feat\\.?|ft\\.?|featuring|with|vs\\.?|\\u00d7|x)\\s+|\\s*(?:&|,|;|\\/|\\+)\\s*)', 'gi');

function splitArtistTokens(rawArtist) {
  rawArtist = stripYoutubeTopic(rawArtist);
  const str = String(rawArtist || '').trim();
  if (!str) return [{ type: 'artist', value: 'Unknown artist' }];
  if (MULTI_ARTIST_EXCEPTIONS.has(str.toLowerCase())) return [{ type: 'artist', value: str }];
  const cleanStr = str.replace(FEAT_BRACKET_RE, ' feat. $1');
  const parts = cleanStr.split(ARTIST_SEP_RE).filter(Boolean);
  if (parts.length <= 1) return [{ type: 'artist', value: str }];
  const tokens = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    ARTIST_SEP_RE.lastIndex = 0;
    if (ARTIST_SEP_RE.test(p)) {
      ARTIST_SEP_RE.lastIndex = 0;
      tokens.push({ type: 'sep', value: p });
    } else {
      const trimmed = p.trim();
      if (trimmed) tokens.push({ type: 'artist', value: trimmed });
    }
  }
  return tokens.length ? tokens : [{ type: 'artist', value: str }];
}

function renderClickableArtists(container, rawArtist, hintTrack = null) {
  rawArtist = stripYoutubeTopic(rawArtist);
  if (!container) return;
  container.innerHTML = '';
  const isLocal = Boolean(hintTrack && (hintTrack.platform === 'local' || hintTrack.source === 'local' || String(hintTrack.id || '').startsWith('local_') || String(hintTrack.url || '').startsWith('file:')));
  splitArtistTokens(rawArtist).forEach((tok) => {
    if (tok.type === 'sep') {
      const sep = document.createElement('span');
      sep.className = 'artist-sep';
      sep.textContent = tok.value;
      container.appendChild(sep);
    } else if (isLocal) {
      const span = document.createElement('span');
      span.className = 'artist-link-part is-local-artist';
      span.textContent = tok.value;
      container.appendChild(span);
    } else {
      const span = document.createElement('span');
      span.className = 'artist-link-part';
      span.textContent = tok.value;
      span.dataset.artist = tok.value;
      span.addEventListener('click', (e) => {
        e.stopPropagation();
        if (tok.value && tok.value.toLowerCase() !== 'unknown artist') {
          if (el.tvKaraoke && !el.tvKaraoke.classList.contains('hidden') && typeof closeTvKaraoke === 'function') closeTvKaraoke();
          openArtistProfile(tok.value, hintTrack || state.currentTrack);
        }
      });
      container.appendChild(span);
    }
  });
}

  let favArtistsCurrentList = [];

  function isArtistFollowed(artistName) {
    if (!artistName) return false;
    const lower = artistName.trim().toLowerCase();
    const favs = safeArray('ailu_favorite_artists');
    return favs.some(x => (typeof x === 'string' ? x : x.name || '').toLowerCase().trim() === lower);
  }

  function getFavoriteArtistsList() {
    const favsRaw = safeArray('ailu_favorite_artists');
    if (!favsRaw || favsRaw.length === 0) return [];

    const unfollowedList = safeArray('ailu_unfollowed_artists');
    const unfollowed = new Set(unfollowedList.map(a => (typeof a === 'string' ? a : a.name || '').toLowerCase().trim()));
    const metaCache = safeJson('ailu_artist_meta_cache', {});

    const result = [];
    const seen = new Set();

    favsRaw.forEach(item => {
      const name = (typeof item === 'string' ? item : item.name || '').trim();
      if (!name) return;
      const lower = name.toLowerCase();
      if (unfollowed.has(lower) || seen.has(lower)) return;
      seen.add(lower);

      const cached = metaCache[lower] || {};
      result.push({
        name: name,
        avatar: (typeof item === 'object' && item.avatar) || cached.avatar || '',
        fans: (typeof item === 'object' && item.fans) || cached.fans || 0,
        plays: (typeof item === 'object' && item.plays) || 0,
        followed: true
      });
    });

    return result;
  }
