// app-part-24.js - Ailu renderer application
        }
      } else if (syncWrap) {
        syncWrap.remove();
      }
    }

    const importInfo = typeof getPlaylistImportInfo === 'function' ? getPlaylistImportInfo(pl) : null;
    let importBadge = document.getElementById('playlist-import-badge-wrap');
    if (importInfo && importInfo.platform) {
      if (!pl.importedPlatform) pl.importedPlatform = importInfo.platform;
      if (!pl.importedAt) pl.importedAt = importInfo.importedAt;
      if (!importBadge) {
        importBadge = document.createElement('div');
        importBadge.id = 'playlist-import-badge-wrap';
        importBadge.className = 'playlist-import-badge-wrap';
      }
      const timeAgoStr = typeof formatRelativeTime === 'function' ? formatRelativeTime(importInfo.importedAt) : 'just now';
      importBadge.innerHTML = `
        <span class="playlist-import-source-icon" aria-label="${escapeHtml(importInfo.platform)}">
          ${getPlatformIconSvg(importInfo.platform)}
        </span>
        <div class="playlist-import-tooltip" role="tooltip">${escapeHtml(timeAgoStr)}</div>
      `;
      importBadge.onmouseenter = () => {
        const tip = importBadge.querySelector('.playlist-import-tooltip');
        if (tip && importInfo && importInfo.importedAt) {
          tip.textContent = typeof formatRelativeTime === 'function' ? formatRelativeTime(importInfo.importedAt) : 'just now';
        }
      };
      importBadge.classList.remove('hidden');
      importBadge.style.display = 'inline-flex';

      const shuffleBtn = document.getElementById('btn-play-playlist-shuffle');
      const moreBtn = document.getElementById('btn-playlist-more');
      const actionsContainer = document.querySelector('.action-bar.playlist-actions');
      if (shuffleBtn && shuffleBtn.parentNode) {
        if (importBadge.previousElementSibling !== shuffleBtn) {
          shuffleBtn.parentNode.insertBefore(importBadge, shuffleBtn.nextSibling);
        }
      } else if (moreBtn && moreBtn.parentNode) {
        if (importBadge.nextElementSibling !== moreBtn) {
          moreBtn.parentNode.insertBefore(importBadge, moreBtn);
        }
      } else if (actionsContainer && importBadge.parentNode !== actionsContainer) {
        actionsContainer.appendChild(importBadge);
      }
    } else if (importBadge) {
      importBadge.remove();
    }

    const descEl = document.getElementById('playlist-detail-desc');
    if (descEl) {
      descEl.textContent = pl.description || '';
      descEl.contentEditable = 'plaintext-only';
      descEl.classList.add('playlist-inline-editable');
      descEl.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          descEl.blur();
        }
      };
      descEl.onblur = () => {
        const newDesc = descEl.textContent.trim();
        if ((pl.description || '') !== newDesc) {
          pl.description = newDesc;
          localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
        }
        descEl.textContent = pl.description || '';
      };
    }
    const query = el.playlistSearchInput ? el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filtered = pl.tracks;
    if (query) {
      filtered = pl.tracks.filter(t =>
      (t.title && t.title.toLowerCase().includes(query)) ||
      (t.artist && t.artist.toLowerCase().includes(query))
      );
    }
    filtered = sortTracksFor('playlist', filtered, pl.id);
    if (el.playlistSort) {
      el.playlistSort.value = getTrackSortMode('playlist');
      const plLabel = document.getElementById('playlist-sort-label');
      const plMenu = document.getElementById('playlist-sort-menu');
      if (plMenu) {
        plMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const isSel = opt.dataset.value === el.playlistSort.value;
          opt.classList.toggle('selected', isSel);
          if (isSel && plLabel) plLabel.textContent = opt.textContent;
        });
      }
    }
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${formatPlaylistDuration(totalSec)}` : '';
    if (el.playlistDetailCount) el.playlistDetailCount.textContent = (query ? `${filtered.length} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    const detailCover = document.getElementById('playlist-detail-cover');
    if (detailCover) {
      renderPlaylistCover(detailCover, pl, 204);
      detailCover.style.cursor = 'pointer';
      detailCover.onclick = async () => {
        if (detailCover._zoomedFlag) return;
        if (window.electronAPI && window.electronAPI.pickMedia) {
          const url = await window.electronAPI.pickMedia();
          if (url) {
            pl.cover = url;
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            openPlaylistDetail(playlistId);
          }
        }
      };
      if (typeof bindCoverHoldZoom === 'function') bindCoverHoldZoom(detailCover);
    }
    const coverSrc = (pl && pl.cover) ? proxiedThumb(pl.cover) : ((pl.tracks && pl.tracks[0]) ? getTrackThumbUrl(pl.tracks[0]) : '');
    const headerEl = el.viewPlaylistDetail ? el.viewPlaylistDetail.querySelector('.playlist-detail-header') : document.querySelector('.playlist-detail-header');
    const plHeroFx = document.getElementById('playlist-hero-fx');
    if (plHeroFx && headerEl) {
      if (plHeroFx.parentElement !== headerEl) {
        headerEl.prepend(plHeroFx);
      }
    }
    if (coverSrc) {
      getCoverDominantColors(coverSrc).then(([domColor]) => {
        if (state.currentPlaylistId === playlistId) {
          if (el.viewPlaylistDetail) el.viewPlaylistDetail.style.setProperty('--playlist-accent-color', domColor);
          if (plHeroFx) plHeroFx.style.setProperty('--playlist-accent-color', domColor);
          if (headerEl) headerEl.style.setProperty('--playlist-accent-color', domColor);
          document.documentElement.style.setProperty('--playlist-accent-color', domColor);
        }
      });
    } else {
      if (el.viewPlaylistDetail) el.viewPlaylistDetail.style.removeProperty('--playlist-accent-color');
      if (plHeroFx) plHeroFx.style.removeProperty('--playlist-accent-color');
      if (headerEl) headerEl.style.setProperty('--playlist-accent-color', 'var(--md-sys-color-primary)');
      document.documentElement.style.removeProperty('--playlist-accent-color');
    }
    if (el.playlistTracksList) renderTracks(el.playlistTracksList, filtered, 'playlist');
    switchView('playlist-detail');
    renderPlaylistsList();
    loadPlaylistRecommendations(pl, false);
    refreshOverflowFades();
    hydrateMissingPlaylistAlbums(pl);
  }

  let _albumHydrateToken = 0;
  async function hydrateMissingPlaylistAlbums(pl) {
    if (!pl || !Array.isArray(pl.tracks) || !state.serverPort) return;
    const missing = pl.tracks.filter(tr => tr && !tr.album && tr.artist && tr.title && tr.platform !== 'local').slice(0, 20);
    if (missing.length === 0) return;
    const token = ++_albumHydrateToken;
    let mutated = false;
    for (const tr of missing) {
      if (token !== _albumHydrateToken || state.currentPlaylistId !== pl.id) break;
      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/track-cover?artist=${encodeURIComponent(tr.artist || '')}&title=${encodeURIComponent(tr.title || '')}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.album) {
            tr.album = String(data.album).trim();
            if (!tr.thumbnail && data.cover) tr.thumbnail = data.cover;
            mutated = true;
            if (state.currentPlaylistId === pl.id && el.playlistTracksList) {
              el.playlistTracksList.querySelectorAll('.track-row').forEach(row => {
                if (row._trackData === tr) {
                  const col = row.querySelector('.track-row-col-album');
                  if (col) {
                    col.textContent = tr.album;
                    col.title = tr.album;
                  }
                }
              });
            }
          }
        }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 180));
    }
    if (mutated) {
      try {
        localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
      } catch (_) {}
    }
  }

  const btnRefreshPlaylistRecs = document.getElementById('btn-refresh-playlist-recs');
  if (btnRefreshPlaylistRecs) {
    btnRefreshPlaylistRecs.addEventListener('click', () => {
      loadPlaylistRecommendations(state.currentPlaylist, true);
    });
  }

  if (el.playlistSort) {
    el.playlistSort.addEventListener('change', () => {
      setTrackSortMode('playlist', el.playlistSort.value);
      if (state.currentPlaylistId) openPlaylistDetail(state.currentPlaylistId);
    });
    setupSortDropdown('playlist-sort-dropdown', 'playlist-sort-trigger', 'playlist-sort-menu', 'playlist-sort-label', el.playlistSort);
  }

  const plHeader = document.querySelector('.playlist-detail-header') || document.querySelector('.playlist-header') || document.querySelector('.playlist-actions');
  if (plHeader) {
    plHeader.addEventListener('contextmenu', (e) => {
      const plId = state.currentPlaylistId;
      if (!plId) return;
      openPlaylistInAppMenu(e, plId);
    });
  }

  function animateRemovePlaylistTrackRow(trackId, pl, sourceRow = null) {
    if (!el.playlistTracksList) return;
    let targetRow = sourceRow;
    if (!targetRow || !targetRow.isConnected) {
      el.playlistTracksList.querySelectorAll('.track-row').forEach(r => {
        if (!targetRow && ((r._trackData && (r._trackData.id === trackId || (typeof getTrackCanonicalId === 'function' && getTrackCanonicalId(r._trackData) === trackId))) || (r.dataset && (r.dataset.trackId === trackId || r.dataset.canonicalId === trackId)))) {
          targetRow = r;
        }
      });
    }

    const query = el.playlistSearchInput ? el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filteredCount = pl.tracks.length;
    if (query) {
      filteredCount = pl.tracks.filter(t =>
        (t.title && t.title.toLowerCase().includes(query)) ||
        (t.artist && t.artist.toLowerCase().includes(query))
      ).length;
    }
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${formatPlaylistDuration(totalSec)}` : '';
    if (el.playlistDetailCount) {
      el.playlistDetailCount.textContent = (query ? `${filteredCount} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    }

    const detailCover = document.getElementById('playlist-detail-cover');
    if (detailCover && !pl.cover) {
      renderPlaylistCover(detailCover, pl, 204);
    }

    if (targetRow) {
      targetRow.classList.add('track-row-removing');
      setTimeout(() => {
        if (targetRow.parentNode) targetRow.remove();
        let idx = 1;
        el.playlistTracksList.querySelectorAll('.track-row:not(.track-row-removing) .track-row-num').forEach(numEl => {
          const numSpan = numEl.querySelector('.track-num-text');
          if (numSpan) numSpan.textContent = String(idx++);
          else numEl.textContent = String(idx++);
        });
        if (pl.tracks.length === 0) {
          el.playlistTracksList.innerHTML = '<div class="empty-hint">This playlist is empty</div>';
        }
      }, 260);
    } else if (pl.tracks.length === 0) {
      el.playlistTracksList.innerHTML = '<div class="empty-hint">This playlist is empty</div>';
    }
  }

  function animateAddPlaylistTrackRows(tracks, pl) {
    if (!el.playlistTracksList || !pl) return;
    const trackList = Array.isArray(tracks) ? tracks : [tracks];
    if (trackList.length === 0) return;

    const emptyHint = el.playlistTracksList.querySelector('.empty-hint');
    if (emptyHint) emptyHint.remove();

    const query = el.playlistSearchInput ? el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filteredCount = pl.tracks.length;
    if (query) {
      filteredCount = pl.tracks.filter(t =>
        (t.title && t.title.toLowerCase().includes(query)) ||
        (t.artist && t.artist.toLowerCase().includes(query))
      ).length;
    }
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${formatPlaylistDuration(totalSec)}` : '';
    if (el.playlistDetailCount) {
      el.playlistDetailCount.textContent = (query ? `${filteredCount} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    }

    const detailCover = document.getElementById('playlist-detail-cover');
    if (detailCover && !pl.cover) {
      renderPlaylistCover(detailCover, pl, 204);
    }

    const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
    const frag = document.createDocumentFragment();
    const newRows = [];

    const existingCount = el.playlistTracksList.querySelectorAll('.track-row:not(.track-row-removing)').length;
    trackList.forEach((t, i) => {
      const rowIdx = existingCount + i;
      const row = createTrackRow(t, rowIdx, currentCanonicalId, 'playlist', pl.tracks, el.playlistTracksList);
      row.classList.add('track-row-adding');
      frag.appendChild(row);
      newRows.push(row);
    });

    el.playlistTracksList.appendChild(frag);

    setTimeout(() => {
      newRows.forEach(r => r.classList.remove('track-row-adding'));
    }, 280);
  }

  function removeTrackFromCurrentPlaylist(trackId, sourceRow = null, targetIndex = -1) {
    const pl = state.playlists.find(p => p.id === state.currentPlaylistId);
    if (!pl || !Array.isArray(pl.tracks)) return;
    if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex < pl.tracks.length) {
      pl.tracks.splice(targetIndex, 1);
    } else {
      const idx = pl.tracks.findIndex(t => (t && (t.id === trackId || (typeof getTrackCanonicalId === 'function' && getTrackCanonicalId(t) === trackId))));
      if (idx !== -1) {
        pl.tracks.splice(idx, 1);
      } else {
        pl.tracks = pl.tracks.filter(t => t && t.id !== trackId);
      }
    }
    localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
    if (typeof updateRpSaveButton === 'function') updateRpSaveButton();
    renderPlaylistsList();
    animateRemovePlaylistTrackRow(trackId, pl, sourceRow);
  }

  function deleteCurrentPlaylist() {
    if (!state.currentPlaylistId) return;
    state.playlists = state.playlists.filter(p => p.id !== state.currentPlaylistId);
    localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
    state.currentPlaylistId = null;
    renderPlaylistsList();
    switchView('discover');
  }

  let trackToAddToPlaylist = null;
  function openAddToPlaylistModal(track) {
    trackToAddToPlaylist = track;
    if (!el.playlistPickList) return;

    const trackPreviewEl = document.getElementById('add-playlist-track-preview');
    if (trackPreviewEl) {
      if (Array.isArray(track)) {
        trackPreviewEl.innerHTML = `
          <div class="add-playlist-track-preview-thumb" style="width: 40px; height: 40px; flex: 0 0 40px; display: flex; align-items: center; justify-content: center; background: var(--md-sys-color-surface-container-high); border-radius: 8px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>
          </div>
          <div class="add-playlist-track-preview-info">
            <span class="add-playlist-track-preview-title">${track.length} tracks selected</span>
            <span class="add-playlist-track-preview-artist">Bulk add to playlist</span>
          </div>
        `;
        trackPreviewEl.style.display = 'flex';
      } else if (track) {
        const thumb = getTrackThumbUrl(track) || '';
        trackPreviewEl.innerHTML = '';
        if (thumb) {
          const previewImg = document.createElement('img');
          previewImg.className = 'add-playlist-track-preview-thumb';
          previewImg.src = thumb;
          previewImg.alt = '';
          previewImg.style.width = '40px';
          previewImg.style.height = '40px';
          previewImg.style.flex = '0 0 40px';
          previewImg.onerror = () => { previewImg.style.visibility = 'hidden'; };
          trackPreviewEl.appendChild(previewImg);
        } else {
          const previewPlaceholder = document.createElement('div');
          previewPlaceholder.className = 'add-playlist-track-preview-thumb';
          previewPlaceholder.style.width = '40px';
          previewPlaceholder.style.height = '40px';
          previewPlaceholder.style.flex = '0 0 40px';
          previewPlaceholder.style.display = 'flex';
          previewPlaceholder.style.alignItems = 'center';
          previewPlaceholder.style.justifyContent = 'center';
          previewPlaceholder.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>';
          trackPreviewEl.appendChild(previewPlaceholder);
        }

        const previewInfo = document.createElement('div');
        previewInfo.className = 'add-playlist-track-preview-info';

        const previewTitle = document.createElement('span');
        previewTitle.className = 'add-playlist-track-preview-title';
        previewTitle.textContent = track.title || 'untitled';

        const previewArtist = document.createElement('span');
        previewArtist.className = 'add-playlist-track-preview-artist';
        previewArtist.textContent = track.artist || 'unknown artist';

        previewInfo.appendChild(previewTitle);
        previewInfo.appendChild(previewArtist);
        trackPreviewEl.appendChild(previewInfo);
        trackPreviewEl.style.display = 'flex';
      } else {
        trackPreviewEl.style.display = 'none';
        trackPreviewEl.innerHTML = '';
      }
    }

    el.playlistPickList.innerHTML = '';
    if (state.playlists.length === 0) {
      el.playlistPickList.innerHTML = '<div class="empty-hint" style="padding: 24px 0; text-align: center; color: var(--md-sys-color-outline);">No playlists yet. Create one first.</div>';
    } else {
      state.playlists.forEach((pl, idx) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'playlist-pick-item';
        item.style.animationDelay = `${idx * 25}ms`;

        const isAlreadyAdded = false;
        if (isAlreadyAdded) item.classList.add('already-added');

        const thumbEl = document.createElement('div');
        thumbEl.className = 'playlist-pick-thumb';
        thumbEl.style.width = '44px';
        thumbEl.style.height = '44px';
        thumbEl.style.flex = '0 0 44px';
        renderPlaylistCover(thumbEl, pl, 44);
        const coverImg = thumbEl.querySelector('img');
        if (coverImg) {
          coverImg.style.width = '44px';
          coverImg.style.height = '44px';
          coverImg.style.objectFit = 'cover';
        }

        const infoEl = document.createElement('div');
        infoEl.className = 'playlist-pick-info';
        const trackCount = (pl.tracks || []).length;

        const nameEl = document.createElement('span');
        nameEl.className = 'playlist-pick-name';
        nameEl.textContent = pl.name || 'untitled';

        const countEl = document.createElement('span');
        countEl.className = 'playlist-pick-count';
        countEl.textContent = `${trackCount} track${trackCount === 1 ? '' : 's'}`;

        infoEl.appendChild(nameEl);
        infoEl.appendChild(countEl);

        const actionEl = document.createElement('div');
        if (isAlreadyAdded) {
          actionEl.className = 'playlist-pick-badge in-playlist';
          actionEl.innerHTML = `
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
            Added
          `;
        } else {
          actionEl.className = 'playlist-pick-action-btn';
          actionEl.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          `;
        }

        item.appendChild(thumbEl);
        item.appendChild(infoEl);
        item.appendChild(actionEl);

        item.addEventListener('click', () => {
          if (Array.isArray(track)) {
            let addedCount = 0;
            if (!Array.isArray(pl.tracks)) pl.tracks = [];
            track.forEach(t => {
              pl.tracks.push(stampAddedAt(t));
              addedCount++;
            });
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            renderPlaylistsList();
            if (state.currentView === 'playlist-detail' && state.currentPlaylistId === pl.id) {
              animateAddPlaylistTrackRows(track, pl);
            }
            showToast(`Added ${addedCount} tracks to "${pl.name}"`, 'success');
            clearTrackSelection();
          } else if (track) {
            const stamped = stampAddedAt(track);
            pl.tracks.push(stamped);
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            renderPlaylistsList();
            if (state.currentView === 'playlist-detail' && state.currentPlaylistId === pl.id) {
              animateAddPlaylistTrackRows([stamped], pl);
            }
            showToast(`Added to "${pl.name}"`, 'success');
          }
          if (typeof updateRpSaveButton === 'function') updateRpSaveButton();
          if (el.addToPlaylistModal) closeModal(el.addToPlaylistModal);
        });

        el.playlistPickList.appendChild(item);
      });
    }
    if (el.addToPlaylistModal) openModal(el.addToPlaylistModal);
  }

  function restoreDiscoverHomeState(forceHome = false) {
    const hasSearchQuery = !forceHome && el.searchInput && el.searchInput.value.trim().length > 0;
    const isSearchActive = hasSearchQuery && el.searchResultsContainer && !el.searchResultsContainer.classList.contains('hidden');

    if (isSearchActive) {
      if (el.discoverEmpty) el.discoverEmpty.classList.add('hidden');
      if (el.searchResultsContainer) {
        el.searchResultsContainer.classList.remove('hidden', 'view-hidden');
        el.searchResultsContainer.style.display = '';
      }
      if (typeof syncHomeAmbientVisibility === 'function') syncHomeAmbientVisibility();
      return;
    }

    if (forceHome || !hasSearchQuery) {
      if (el.searchInput) el.searchInput.value = '';
      if (el.searchClearBtn) el.searchClearBtn.classList.add('hidden');
      state.searchQuery = '';
      state.searchHasMore = false;
      const artistCardContainer = document.getElementById('search-artist-card-container');
      if (artistCardContainer) artistCardContainer.innerHTML = '';
      const albumsContainer = document.getElementById('search-albums-container');
      if (albumsContainer) albumsContainer.innerHTML = '';
      const playlistsContainer = document.getElementById('search-playlists-container');
      if (playlistsContainer) playlistsContainer.innerHTML = '';
    }

    if (el.searchResultsContainer) {
      el.searchResultsContainer.classList.add('hidden', 'view-hidden');
      el.searchResultsContainer.style.display = 'none';
    }
    if (el.discoverEmpty) {
      el.discoverEmpty.classList.remove('hidden');
      el.discoverEmpty.style.display = '';
    }
    if (el.discoverHome) {
      el.discoverHome.classList.remove('hidden');
      el.discoverHome.style.display = 'contents';
    }

    const isSpotify = (localStorage.getItem('ailu_home_layout') || 'spotify') === 'spotify';
    document.body.classList.toggle('home-spotify', isSpotify);
    const spHome = document.getElementById('sp-home');
    const homeHero = document.getElementById('home-hero');

    if (isSpotify) {
      if (homeHero) homeHero.style.display = 'none';
      if (spHome) {
        spHome.classList.remove('hidden');
        spHome.style.display = '';
      }
      if (typeof renderSpotifyHome === 'function') renderSpotifyHome();
    } else {
      if (spHome) spHome.style.display = 'none';
      if (homeHero) {
        homeHero.classList.remove('hidden');
        homeHero.style.display = '';
      }
      if (typeof initHomeHero === 'function') initHomeHero();
    }
    if (typeof syncHomeAmbientVisibility === 'function') syncHomeAmbientVisibility();
  }

  let settingsCloseTimer = null;
  function openSettingsModal(cat) {
    if (!el.viewSettings) return;
    if (typeof resetSettingsSearch === 'function') resetSettingsSearch();
    if (settingsCloseTimer) { clearTimeout(settingsCloseTimer); settingsCloseTimer = null; }
    const savedCat = cat || localStorage.getItem('ailu_settings_cat');
    el.viewSettings.classList.add('active', 'modal-open');
    el.viewSettings._activeCat = null;
    showSettingsCategory((savedCat === 'overview' || !savedCat) ? 'interface' : savedCat);
    setTimeout(() => {
      if (typeof syncAllThemeToggleIndicators === 'function') syncAllThemeToggleIndicators();
      updateOfflineStorageUI();
      updateMusicFolderUI();
      updateDownloadFolderUI();
      updateDownloadCaptionPath();
      checkToolsStatus(false);
    }, 60);
  }
  function closeSettingsModal() {
    if (typeof resetSettingsSearch === 'function') resetSettingsSearch();
    if (typeof updateAboutSupportLottieState === 'function') updateAboutSupportLottieState(false);
    const btnSbSettings = document.getElementById('btn-sb-settings');
    if (btnSbSettings) btnSbSettings.classList.remove('active');
    if (!el.viewSettings || !el.viewSettings.classList.contains('active')) return;
    el.viewSettings._activeCat = null;
    el.viewSettings.classList.remove('modal-open');
    if (settingsCloseTimer) clearTimeout(settingsCloseTimer);
    settingsCloseTimer = setTimeout(() => {
      settingsCloseTimer = null;
      if (el.viewSettings && !el.viewSettings.classList.contains('modal-open')) {
        el.viewSettings.classList.remove('active');
      }
    }, 200);
  }
  window.openSettingsModal = openSettingsModal;
  window.closeSettingsModal = closeSettingsModal;

  const pageNavHistory = {
    stack: [{ view: 'discover' }],
    index: 0,
    isNavigating: false,
    push(entry) {
      if (this.isNavigating || !entry || !entry.view || entry.view === 'settings') return;
      const cur = this.stack[this.index];
      if (cur && cur.view === entry.view) {
        if (entry.view === 'playlist-detail' && cur.id === entry.id) return;
        if (entry.view === 'album' && cur.album && entry.album && (cur.album.id === entry.album.id || cur.album === entry.album)) return;
        if (entry.view === 'artist' && cur.artist === entry.artist) return;
        if (entry.view !== 'playlist-detail' && entry.view !== 'album' && entry.view !== 'artist') return;
      }
      this.stack = this.stack.slice(0, this.index + 1);
      this.stack.push(entry);
      if (this.stack.length > 50) {
        this.stack.shift();
      }
      this.index = this.stack.length - 1;
      this.updateButtons();
    },
    back() {
      if (this.index > 0) {
        this.index--;
        this.go(this.stack[this.index]);
      }
    },
    forward() {
      if (this.index < this.stack.length - 1) {
        this.index++;
        this.go(this.stack[this.index]);
      }
    },
    go(entry) {
      if (!entry || !entry.view) return;
      this.isNavigating = true;
      try {
        if (entry.view === 'playlist-detail' && entry.id) {
          openPlaylistDetail(entry.id);
        } else if (entry.view === 'album' && entry.album) {
          openAlbum(entry.album);
        } else if (entry.view === 'artist' && entry.artist) {
          openArtistProfile(entry.artist);
        } else if (entry.view && entry.view !== 'settings') {
          switchView(entry.view);
        }
      } catch (err) {
        console.warn('pageNavHistory navigation error:', err);
      } finally {
        this.isNavigating = false;
        this.updateButtons();
      }
    },
    updateButtons() {
      const btnBack = document.getElementById('btn-nav-back');
      const btnForward = document.getElementById('btn-nav-forward');
      const canGoBack = this.index > 0;
      const canGoForward = this.index < this.stack.length - 1;
      if (btnBack) {
        btnBack.disabled = !canGoBack;
        btnBack.classList.toggle('disabled', !canGoBack);
      }
      if (btnForward) {
        btnForward.disabled = !canGoForward;
        btnForward.classList.toggle('disabled', !canGoForward);
      }
    }
  };
  window.pageNavHistory = pageNavHistory;

  function switchView(viewName) {
    if (typeof resetSettingsSearch === 'function') resetSettingsSearch();
    const btnSbSettings = document.getElementById('btn-sb-settings');
    if (btnSbSettings) btnSbSettings.classList.toggle('active', viewName === 'settings');
    if (viewName === 'settings') {
      openSettingsModal();
      return;
    }
    closeSettingsModal();
    clearTrackSelection();
    if (state.currentView === viewName) {
      if (viewName === 'playlist-detail' && state._activePlaylistDetailId !== state.currentPlaylistId) {
        state._activePlaylistDetailId = state.currentPlaylistId;
      } else {
        return;
      }
    }
    if (viewName === 'playlist-detail') {
      state._activePlaylistDetailId = state.currentPlaylistId;
    }
    if (state.currentView && state.currentView !== viewName) {
      state.previousView = state.currentView;
    }
    state.currentView = viewName;

    if (pageNavHistory && !pageNavHistory.isNavigating && viewName !== 'settings') {
      if (viewName === 'playlist-detail') {
        if (state.currentPlaylistId) {
          pageNavHistory.push({ view: 'playlist-detail', id: state.currentPlaylistId });
        }
      } else if (viewName === 'album') {
        if (state.currentAlbum) {
          pageNavHistory.push({ view: 'album', album: state.currentAlbum });
        }
      } else if (viewName === 'artist') {
        if (state.currentArtist) {
          pageNavHistory.push({ view: 'artist', artist: state.currentArtist });
        }
      } else {
        pageNavHistory.push({ view: viewName });
      }
    }

    [el.viewDiscover, el.viewFavorites, el.viewAlbums, el.viewLocal, el.viewHistory, el.viewQueue, el.viewPlaylistDetail, el.viewAlbum, el.viewArtist].forEach(v => {
      if (v) v.classList.remove('active');
    });

    const nestedView = viewName === 'playlist-detail' || viewName === 'album' || viewName === 'artist';
    if (!nestedView) {
      [el.navDiscover, el.navFavorites, el.navAlbums, el.navLocal, el.navHistory, el.navQueue, el.navSettings].forEach(n => {
        if (n) n.classList.remove('active');
      });
      const navMap = {
        discover: el.navDiscover,
        favorites: el.navFavorites,
        albums: el.navAlbums,
        local: el.navLocal,
        history: el.navHistory,
        queue: el.navQueue
      };
      if (navMap[viewName]) navMap[viewName].classList.add('active');
    }

    updateNavIndicator(true);
    const btnTopSearchHome = document.getElementById('btn-top-search-home');
    if (btnTopSearchHome) btnTopSearchHome.classList.toggle('active', viewName === 'discover');

    if (viewName === 'discover') {
      if (el.viewDiscover) el.viewDiscover.classList.add('active');
      restoreDiscoverHomeState(false);
      if (el.navDiscover) el.navDiscover.classList.add('active');
    } else if (viewName === 'favorites') {
      if (el.viewFavorites) el.viewFavorites.classList.add('active');
      if (el.navFavorites) el.navFavorites.classList.add('active');
      renderFavoritesView();
    } else if (viewName === 'albums') {
      if (el.viewAlbums) el.viewAlbums.classList.add('active');
      if (el.navAlbums) el.navAlbums.classList.add('active');
      renderSavedAlbums();
    } else if (viewName === 'local') {
      if (el.viewLocal) el.viewLocal.classList.add('active');
      if (el.navLocal) el.navLocal.classList.add('active');
      renderLocalView();
    } else if (viewName === 'history') {
      if (el.viewHistory) el.viewHistory.classList.add('active');
      if (el.navHistory) el.navHistory.classList.add('active');
      renderHistoryView();
    } else if (viewName === 'queue') {
      if (el.viewQueue) el.viewQueue.classList.add('active');
      if (el.navQueue) el.navQueue.classList.add('active');
      renderQueueView();
    } else if (viewName === 'playlist-detail') {
      if (el.viewPlaylistDetail) el.viewPlaylistDetail.classList.add('active');
    } else if (viewName === 'album') {
      if (el.viewAlbum) el.viewAlbum.classList.add('active');
    } else if (viewName === 'artist') {
      if (el.viewArtist) el.viewArtist.classList.add('active');
    } else if (viewName === 'settings') {
      openSettingsModal();
    }

    refreshNavBadges();
    highlightPlayingRow();
    if (typeof syncHomeAmbientVisibility === 'function') syncHomeAmbientVisibility();
    updateFxVisibility();
    if (typeof renderSidebarLibraryFeed === 'function') renderSidebarLibraryFeed();
    if (typeof updateActiveCoverBg === 'function') updateActiveCoverBg();
  }

  let cachedSidebarNav = null;
  let cachedSidebarNavItems = null;
  let cachedSettingsNav = null;
  let cachedAudioTabs = null;

  function getCachedSidebarNav() {
    if (!cachedSidebarNav || !cachedSidebarNav.isConnected) {
      cachedSidebarNav = document.querySelector('.sidebar-nav');
      cachedSidebarNavItems = null;
    }
    return cachedSidebarNav;
  }
  function getCachedSidebarNavItems() {
    const sNav = getCachedSidebarNav();
    if (!sNav) return [];
    if (!cachedSidebarNavItems || cachedSidebarNavItems.length === 0 || !cachedSidebarNavItems[0].isConnected) {
      cachedSidebarNavItems = [...sNav.querySelectorAll('.nav-item')];
    }
    return cachedSidebarNavItems;
  }
  function getCachedSettingsNav() {
    if (!cachedSettingsNav || !cachedSettingsNav.isConnected) {
      cachedSettingsNav = document.querySelector('.settings-nav');
    }
    return cachedSettingsNav;
  }
  function getCachedAudioTabs() {
    if (!cachedAudioTabs || !cachedAudioTabs.isConnected) {
      cachedAudioTabs = document.getElementById('audio-tabs');
    }
    return cachedAudioTabs;
  }

  function applyStackedRadius(container, itemSelector, horizontal) {
    if (!container) return;
    const raw = Array.isArray(container) ? container : (itemSelector ? [...container.querySelectorAll(itemSelector)] : [...container.children]);
    const items = raw.filter((n) => !n.classList.contains('hidden') && n.style.display !== 'none' && !n.hidden);
    const stackClasses = ['stack-only', 'stack-first', 'stack-mid', 'stack-last'];
    items.forEach((n, i) => {
      const target = items.length === 1 ? 'stack-only' : i === 0 ? 'stack-first' : i === items.length - 1 ? 'stack-last' : 'stack-mid';
      const needH = !!horizontal;
      if (n.classList.contains('stack-h') !== needH) n.classList.toggle('stack-h', needH);
      stackClasses.forEach((cls) => {
        if (cls === target) {
          if (!n.classList.contains(cls)) n.classList.add(cls);
        } else {
          if (n.classList.contains(cls)) n.classList.remove(cls);
        }
      });
    });
  }
  let stackRetry = false;
  let isRefreshingStacks = false;
  function refreshStacks() {
    if (isRefreshingStacks) return;
    isRefreshingStacks = true;
    try {
      const sNav = getCachedSidebarNav();
      if (sNav) {
        const all = getCachedSidebarNavItems();
        const visible = all.filter((n) => !n.classList.contains('hidden') && n.style.display !== 'none' && !n.hidden);
        if (all.length > 0 && visible.length === 0) {
          if (!stackRetry) {
            stackRetry = true;
            requestAnimationFrame(() => { stackRetry = false; refreshStacks(); });
          }
          return;
        }
        const stackClasses = ['stack-only', 'stack-first', 'stack-mid', 'stack-last', 'stack-h'];
        all.forEach((n) => {
          for (let c = 0; c < stackClasses.length; c++) {
            if (n.classList.contains(stackClasses[c])) n.classList.remove(stackClasses[c]);
          }
