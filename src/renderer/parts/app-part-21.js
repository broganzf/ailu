// app-part-21.js - Ailu renderer application
        if (secAlbums) secAlbums.style.display = 'none';
        albumsShelf.innerHTML = '';
      } else {
        if (secAlbums) secAlbums.style.display = '';
        renderArtistAlbumCards(albumsShelf, validAlbums, cleanName);
      }
    }

     
    const secAllTracks = document.getElementById('artist-section-all-tracks');
    const allTracksList = document.getElementById('artist-all-tracks-list');
    const countBadge = document.getElementById('artist-tracks-count-badge');

    if (countBadge) {
      const lang = localStorage.getItem('ailu_ui_lang') || 'en';
      const trkWord = lang === 'ru' ? 'треков' : 'tracks';
      countBadge.textContent = allTracks.length ? `${allTracks.length} ${trkWord}` : '';
    }

    if (allTracksList) {
      if (allTracks.length === 0) {
        if (secAllTracks) secAllTracks.style.display = 'none';
        allTracksList.innerHTML = '';
      } else {
        if (secAllTracks) secAllTracks.style.display = '';
        ensureArtistTableHead(allTracksList);
        renderTracks(allTracksList, allTracks, 'artist');
      }
    }
  }

  async function openArtistProfile(artistName, hintTrack = null) {
    if (!artistName || !artistName.trim()) return;
    const cleanName = artistName.replace(/ - Topic|VEVO|Official|Records/gi, '').trim();
    if (state.currentView === 'artist' && state.currentArtist === cleanName && state.currentArtistData && !hintTrack) {
      return;
    }
    prefetchArtistPlayCounts(cleanName);

    state.artistLoadToken = (state.artistLoadToken || 0) + 1;
    const myArtistToken = state.artistLoadToken;

    state.currentArtist = cleanName;
    state.previousView = state.currentView;
    switchView('artist');

    closeArtistCategory();

    const hero = document.getElementById('artist-hero');
    if (hero) {
      hero.style.removeProperty('--artist-accent-color');
      document.documentElement.style.removeProperty('--artist-accent-color');
      hero.style.setProperty('--artist-fg', '#ffffff');
      hero.style.setProperty('--artist-fg-bg', '#000000');
    }

    const btnBioModal = document.getElementById('btn-artist-bio-modal');
    if (btnBioModal) btnBioModal.classList.add('hidden');

    if (el.artistProfileName) el.artistProfileName.textContent = cleanName;
    if (el.artistProfileBio) {
      el.artistProfileBio.textContent = '';
      el.artistProfileBio.classList.remove('fade-end');
    }
    if (el.artistTracksCount) el.artistTracksCount.textContent = 'Searching...';
    if (el.artistHeroImg) {
      el.artistHeroImg.onload = null;
      el.artistHeroImg.onerror = null;
      el.artistHeroImg.removeAttribute('src');
      el.artistHeroImg.style.opacity = '0';
      el.artistHeroImg.style.display = 'none';
    }
    if (el.artistFansLine) {
      el.artistFansLine.textContent = '';
      el.artistFansLine.style.display = 'none';
    }
    if (el.artistVerifiedBadge) el.artistVerifiedBadge.classList.add('hidden');

     
    const hdrPopular = document.getElementById('artist-hdr-popular');
    const btnMorePopular = document.getElementById('btn-more-popular');
    const hdrAlbums = document.getElementById('artist-hdr-albums');
    const btnMoreAlbums = document.getElementById('btn-more-albums');
    const hdrAllTracks = document.getElementById('artist-hdr-all-tracks');
    const btnMoreAllTracks = document.getElementById('btn-more-all-tracks');

    const onOpenPopular = () => openArtistCategory('popular', state.currentArtistData);
    const onOpenAlbums = () => openArtistCategory('albums', state.currentArtistData);
    const onOpenAllTracks = () => openArtistCategory('all-tracks', state.currentArtistData);

    if (hdrPopular) hdrPopular.onclick = onOpenPopular;
    if (btnMorePopular) btnMorePopular.onclick = (e) => { e.stopPropagation(); onOpenPopular(); };

    if (hdrAlbums) hdrAlbums.onclick = onOpenAlbums;
    if (btnMoreAlbums) btnMoreAlbums.onclick = (e) => { e.stopPropagation(); onOpenAlbums(); };

    if (hdrAllTracks) hdrAllTracks.onclick = onOpenAllTracks;
    if (btnMoreAllTracks) btnMoreAllTracks.onclick = (e) => { e.stopPropagation(); onOpenAllTracks(); };

    const btnBackCat = document.getElementById('btn-back-artist-cat');
    if (btnBackCat) {
      btnBackCat.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeArtistCategory();
      };
    }

    const popularList = document.getElementById('artist-popular-tracks-list');
    const albumsShelf = document.getElementById('artist-albums-shelf');
    const allTracksList = document.getElementById('artist-all-tracks-list');

    const normTargetArtist = cleanName.toLowerCase();
    const findArtistHintTrack = (list) => (Array.isArray(list) ? list : []).find(tr => tr && tr.title && tr.artist && tr.artist.toLowerCase().includes(normTargetArtist));
    let resolvedHint = (hintTrack && hintTrack.title) || '';
    if (!resolvedHint) {
      const matched = (state.currentTrack && state.currentTrack.artist && state.currentTrack.artist.toLowerCase().includes(normTargetArtist) ? state.currentTrack : null)
        || findArtistHintTrack(state.searchResults)
        || findArtistHintTrack(state.history)
        || findArtistHintTrack(state.favorites);
      if (matched && matched.title) resolvedHint = matched.title;
    }

     
    const artistCacheKey = 'artist_cache_v5_' + cleanName.toLowerCase() + (resolvedHint ? '_' + resolvedHint.toLowerCase() : '');
    const cachedArtist = window.HomeCache && window.HomeCache.get(artistCacheKey, 6 * 3600 * 1000);
    let hasRenderedFromCache = false;

    if (cachedArtist && (cachedArtist.tracks?.length || cachedArtist.albums?.length) && Array.isArray(cachedArtist.banners) && cachedArtist.banners.length > 0) {
      hasRenderedFromCache = true;
      applyArtistDataToUI(cachedArtist, cleanName, myArtistToken);
    } else {
       
      const secPop = document.getElementById('artist-section-popular');
      if (secPop) secPop.style.display = '';
      if (popularList) renderM3SearchLoader(popularList, 64);

      const secAlb = document.getElementById('artist-section-albums');
      if (secAlb) secAlb.style.display = '';
      if (albumsShelf) renderM3Loader(albumsShelf);

      const secAll = document.getElementById('artist-section-all-tracks');
      if (secAll) secAll.style.display = '';
      if (allTracksList) renderM3SearchLoader(allTracksList, 64);
    }

     
    const bioController = new AbortController();
    const bioTimeout = setTimeout(() => bioController.abort(), 9000);

    try {
      const hint = resolvedHint;
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/artist?name=${encodeURIComponent(cleanName)}&hintTrack=${encodeURIComponent(hint)}`, { signal: bioController.signal });
      clearTimeout(bioTimeout);
      const data = await res.json();
      if (state.artistLoadToken !== myArtistToken) return;

      if (!data.success || !data.artist) throw new Error('Artist not found');

      if (window.HomeCache) {
        window.HomeCache.set(artistCacheKey, data.artist);
      }

      if (hasRenderedFromCache && cachedArtist) {
        const cTracks = cachedArtist.tracks || [];
        const nTracks = data.artist.tracks || [];
        const cAlbums = cachedArtist.albums || [];
        const nAlbums = data.artist.albums || [];
        const sameTracks = cTracks.length === nTracks.length && (cTracks.length === 0 || cTracks[0]?.id === nTracks[0]?.id);
        const sameAlbums = cAlbums.length === nAlbums.length && (cAlbums.length === 0 || cAlbums[0]?.id === nAlbums[0]?.id);
        if (sameTracks && sameAlbums) {
          state.currentArtistData = data.artist;
          return;
        }
      }

      applyArtistDataToUI(data.artist, cleanName, myArtistToken);

      if (currentArtistCatType) {
        openArtistCategory(currentArtistCatType, data.artist);
      }
    } catch (e) {
      clearTimeout(bioTimeout);
      if (state.artistLoadToken !== myArtistToken) return;
      if (!hasRenderedFromCache) {
        console.warn('Artist load error:', e);
        if (el.artistHeroImg) {
          el.artistHeroImg.onload = null;
          el.artistHeroImg.onerror = null;
          el.artistHeroImg.removeAttribute('src');
          el.artistHeroImg.style.opacity = '0';
          el.artistHeroImg.style.display = 'none';
        }
        if (hero) hero.style.setProperty('--artist-accent-color', 'var(--md-sys-color-primary-container)');
        if (popularList) {
          popularList.innerHTML = `<div class="m3-search-error-box" style="margin: 20px 32px;"><div class="m3-search-error-title">${escapeHtml(t('No official releases found for this artist'))}</div></div>`;
        }
        if (albumsShelf) albumsShelf.innerHTML = '';
        if (allTracksList) allTracksList.innerHTML = '';
      }
    }
  }

  const btnArtistBioMore = document.getElementById('btn-artist-bio-modal') || document.getElementById('btn-artist-bio-more');
  const artistBioModal = document.getElementById('artist-bio-modal');
  const btnCloseArtistBio = document.getElementById('btn-close-artist-bio');
  if (btnArtistBioMore) {
    btnArtistBioMore.addEventListener('click', () => {
      const modalTitle = document.getElementById('artist-bio-modal-title');
      const modalBody = document.getElementById('artist-bio-modal-body');
      if (modalTitle) modalTitle.textContent = state.currentArtistData?.name || el.artistProfileName?.textContent || 'Artist';
      if (modalBody) modalBody.textContent = (el.artistProfileBio ? el.artistProfileBio.textContent : '');
      if (artistBioModal) openModal(artistBioModal);
    });
  }
  if (btnCloseArtistBio) {
    btnCloseArtistBio.addEventListener('click', () => {
      if (artistBioModal) closeModal(artistBioModal);
    });
  }
  if (artistBioModal) {
    artistBioModal.addEventListener('click', (e) => {
      if (e.target === artistBioModal) closeModal(artistBioModal);
    });
  }

  if (el.btnBackArtist) {
    el.btnBackArtist.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const catDetail = document.getElementById('artist-category-detail');
      if (catDetail && !catDetail.classList.contains('hidden')) {
        closeArtistCategory();
        return;
      }
      const target = (state.previousView && state.previousView !== 'artist') ? state.previousView : 'discover';
      switchView(target);
    };
  }

  if (el.btnBackAlbum) {
    el.btnBackAlbum.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const target = (state.previousView && state.previousView !== 'album') ? state.previousView : 'discover';
      switchView(target);
    };
  }

  if (el.playbarArtist) {
    el.playbarArtist.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.currentTrack && state.currentTrack.platform !== 'local') openArtistProfile(state.currentTrack.artist);
    });
  }

  if (el.rightPanelArtist) {
    el.rightPanelArtist.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.currentTrack && state.currentTrack.platform !== 'local') openArtistProfile(state.currentTrack.artist);
    });
  }

  function animateRemoveFavoriteTrackRow(track, sourceRow = null) {
    if (!el.favoritesTracksList) return;
    let targetRow = sourceRow;
    if (!targetRow || !targetRow.isConnected) {
      const canId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(track) : '') || track.id;
      el.favoritesTracksList.querySelectorAll('.track-row').forEach(r => {
        if (!targetRow && ((r._trackData && isSameTrack(r._trackData, track)) || (canId && r.dataset.canonicalId === canId))) {
          targetRow = r;
        }
      });
    }

    const query = el.favoritesSearchInput ? el.favoritesSearchInput.value.trim().toLowerCase() : '';
    const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
    const totalSec = (state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
    if (el.favoritesSubtitle) {
      el.favoritesSubtitle.textContent = query
        ? `${userNick} • ${state.favorites.length} of ${state.favorites.length} songs${totalDurStr}`
        : `${userNick} • ${state.favorites.length} songs${totalDurStr}`;
    }

    if (targetRow) {
      targetRow.classList.add('track-row-removing');
      setTimeout(() => {
        if (targetRow.parentNode) targetRow.remove();
        let idx = 1;
        el.favoritesTracksList.querySelectorAll('.track-row:not(.track-row-removing) .track-row-num').forEach(numEl => {
          numEl.textContent = String(idx++);
        });
        if (state.favorites.length === 0) {
          el.favoritesTracksList.innerHTML = '<div class="empty-hint">No favourites yet. Use the heart on a track to save it</div>';
        }
      }, 260);
    } else if (state.favorites.length === 0) {
      el.favoritesTracksList.innerHTML = '<div class="empty-hint">No favourites yet. Use the heart on a track to save it</div>';
    }
  }

  function animateAddFavoriteTrackRow(track) {
    if (!el.favoritesTracksList) return;
    const emptyHint = el.favoritesTracksList.querySelector('.empty-hint');
    if (emptyHint) emptyHint.remove();

    const query = el.favoritesSearchInput ? el.favoritesSearchInput.value.trim().toLowerCase() : '';
    const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
    const totalSec = (state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
    if (el.favoritesSubtitle) {
      el.favoritesSubtitle.textContent = query
        ? `${userNick} • ${state.favorites.length} of ${state.favorites.length} songs${totalDurStr}`
        : `${userNick} • ${state.favorites.length} songs${totalDurStr}`;
    }

    const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
    const row = createTrackRow(track, 0, currentCanonicalId, 'favorites', state.favorites, el.favoritesTracksList);
    row.classList.add('track-row-adding');
    el.favoritesTracksList.prepend(row);

    let idx = 1;
    el.favoritesTracksList.querySelectorAll('.track-row:not(.track-row-removing) .track-row-num').forEach(numEl => {
      numEl.textContent = String(idx++);
    });

    setTimeout(() => {
      row.classList.remove('track-row-adding');
    }, 280);
  }

  function toggleFavoriteTrack(track, sourceRow = null) {
    if (!track) return;
    repairTikTokTrack(track);
    const exists = state.favorites.some(f => isSameTrack(f, track));
    
    if (exists) {
      state.favorites = state.favorites.filter(f => !isSameTrack(f, track));
    } else {
      state.favorites.unshift(stampAddedAt(track));
    }
    
    localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
    updateFavoritesBadge();
    updateFavoriteIcon();
    updateRpSaveButton();
    if (state.currentView === 'favorites') {
      if (exists) {
        animateRemoveFavoriteTrackRow(track, sourceRow);
      } else {
        animateAddFavoriteTrackRow(state.favorites[0]);
      }
    }
  }

  function updateFavoriteIcon() {
    if (!el.favIcon) return;
    if (!state.currentTrack) {
      el.favIcon.setAttribute('fill', 'none');
      return;
    }
    const isFav = state.favorites.some(f => isSameTrack(f, state.currentTrack));
    el.favIcon.setAttribute('fill', isFav ? 'currentColor' : 'none');
  }

  function updateRpSaveButton() {
    const btn = document.getElementById('btn-rp-save-track');
    if (!btn) return;
    if (!state.currentTrack) {
      btn.style.display = 'none';
      return;
    }
    btn.style.display = '';
    const inFav = (state.favorites || []).some(f => isSameTrack(f, state.currentTrack));
    const inPl = (state.playlists || []).some(p => (p.tracks || []).some(t => isSameTrack(t, state.currentTrack)));
    const saved = inFav || inPl;
    btn.classList.toggle('is-saved', saved);
    btn.innerHTML = saved
      ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="currentColor"><path d="M10.53,12.93l-1.5-1.5Q8.6,11 7.98,11T6.93,11.43T6.51,12.48t0.44,1.05L9.4,15.98q0.48,0.47 1.13,0.47t1.12-0.47l5.28-5.28q0.43-0.43 0.43-1.04T16.93,8.63T15.88,8.2T14.83,8.63l-4.3,4.3ZM12,22.85q-2.27,0-4.25-0.85T4.31,19.69T2,16.25T1.15,12T2,7.75T4.31,4.31T7.75,2T12,1.15q2.28,0 4.25,0.85t3.44,2.31T22,7.75Q22.85,9.73 22.85,12q0,2.27-0.85,4.25t-2.31,3.44T16.25,22T12,22.85Z"/></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24px" width="24px" fill="currentColor"><path d="M10.8,13.2V16q0,0.51 0.35,0.86T12,17.2t0.85-0.34T13.2,16V13.2H16q0.51,0 0.86-0.35T17.2,12t-0.34-0.85T16,10.8H13.2V8q0-0.51-0.35-0.86T12,6.8T11.15,7.14T10.8,8v2.8H8q-0.51,0-0.86,0.35T6.8,12t0.34,0.85T8,13.2h2.8ZM12,22.85q-2.27,0-4.25-0.85T4.31,19.69T2,16.25T1.15,12T2,7.75T4.31,4.31T7.75,2T12,1.15q2.28,0 4.25,0.85t3.44,2.31T22,7.75Q22.85,9.73 22.85,12q0,2.27-0.85,4.25t-2.31,3.44T16.25,22T12,22.85Z"/></svg>';
  }

  const btnRpSaveTrack = document.getElementById('btn-rp-save-track');
  if (btnRpSaveTrack) {
    btnRpSaveTrack.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!state.currentTrack) return;
      const inFav = (state.favorites || []).some(f => isSameTrack(f, state.currentTrack));
      const inPl = (state.playlists || []).some(p => (p.tracks || []).some(t => isSameTrack(t, state.currentTrack)));
      if (!inFav && !inPl) {
        toggleFavoriteTrack(state.currentTrack);
      }
      openAddToPlaylistModal(state.currentTrack);
      updateRpSaveButton();
    });
  }

  function setNavCount(node, count) {
    if (!node) return;
    node.textContent = count;
    const nav = node.closest('.nav-item');
    node.hidden = !count || !!(nav && nav.classList.contains('active'));
  }

  function updateFavoritesBadge() {
    setNavCount(el.favoritesCount, state.favorites.length);
    if (typeof renderSidebarLibraryFeed === 'function') renderSidebarLibraryFeed();
  }

  const TRACK_SORT_KEYS = { favorites: 'ailu_favorites_sort', playlist: 'ailu_playlist_sort' };

  function getTrackSortMode(kind) {
    const stored = localStorage.getItem(TRACK_SORT_KEYS[kind]);
    return TRACK_SORT_MODES.includes(stored) ? stored : 'manual';
  }

  function setTrackSortMode(kind, mode) {
    localStorage.setItem(TRACK_SORT_KEYS[kind], TRACK_SORT_MODES.includes(mode) ? mode : 'manual');
  }

  const PINNED_TRACKS_KEY = 'ailu_pinned_tracks';

  function pinScopeFor(kind, playlistId) {
    if (kind === 'favorites') return 'favorites';
    if (kind === 'playlist' && playlistId) return 'pl:' + playlistId;
    return '';
  }

  function getPinnedMap() {
    if (typeof getMemoizedJsonObj === 'function' && PINNED_TRACKS_KEY === 'ailu_pinned_tracks') {
      return getMemoizedJsonObj('ailu_pinned_tracks');
    }
    const v = safeJson(PINNED_TRACKS_KEY, {});
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  }

  function currentPinScope() {
    if (state.currentView === 'favorites') return 'favorites';
    if (state.currentView === 'playlist-detail' && state.currentPlaylistId) return 'pl:' + state.currentPlaylistId;
    return '';
  }

  function isTrackPinned(track, scope = currentPinScope()) {
    if (!track || !scope) return false;
    const list = getPinnedMap()[scope];
    const id = getTrackCanonicalId(track);
    return Array.isArray(list) && !!id && list.includes(id);
  }

  function togglePinTrack(track, scope = currentPinScope()) {
    const id = track ? getTrackCanonicalId(track) : '';
    if (!id || !scope) return;
    const map = getPinnedMap();
    const list = Array.isArray(map[scope]) ? map[scope] : [];
    const at = list.indexOf(id);
    if (at >= 0) list.splice(at, 1);
    else list.push(id);
    if (list.length) map[scope] = list;
    else delete map[scope];
    localStorage.setItem(PINNED_TRACKS_KEY, JSON.stringify(map));
    showToast(at >= 0 ? 'Track unpinned' : 'Track pinned');
    if (state.currentView === 'favorites') renderFavoritesView();
    else if (state.currentView === 'playlist-detail' && state.currentPlaylistId) openPlaylistDetail(state.currentPlaylistId);
  }

  function floatPinned(scope, tracks) {
    if (!scope || !Array.isArray(tracks)) return tracks;
    const ids = getPinnedMap()[scope];
    if (!Array.isArray(ids) || ids.length === 0) return tracks;
    const pinned = [];
    const rest = [];
    tracks.forEach(t => {
      const at = ids.indexOf(getTrackCanonicalId(t));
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
    const query = el.favoritesSearchInput ? el.favoritesSearchInput.value.trim().toLowerCase() : '';
    let filtered = state.favorites;
    if (query) {
      filtered = state.favorites.filter(t =>
      (t.title && t.title.toLowerCase().includes(query)) ||
      (t.artist && t.artist.toLowerCase().includes(query))
      );
    }
    filtered = sortTracksFor('favorites', filtered);
    if (el.favoritesSort) {
      el.favoritesSort.value = getTrackSortMode('favorites');
      const favLabel = document.getElementById('favorites-sort-label');
      const favMenu = document.getElementById('favorites-sort-menu');
      if (favMenu) {
        favMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const isSel = opt.dataset.value === el.favoritesSort.value;
          opt.classList.toggle('selected', isSel);
          if (isSel && favLabel) favLabel.textContent = opt.textContent;
        });
      }
    }
    const totalSec = (state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
    const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
    if (el.favoritesSubtitle) {
      el.favoritesSubtitle.textContent = query
        ? `${userNick} • ${filtered.length} of ${state.favorites.length} songs${totalDurStr}`
        : `${userNick} • ${state.favorites.length} songs${totalDurStr}`;
    }
    if (el.favoritesTracksList) renderTracks(el.favoritesTracksList, filtered, 'favorites');
    if (typeof prefetchVisibleTracks === 'function' && Array.isArray(filtered) && filtered.length > 0) {
      prefetchVisibleTracks(filtered);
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

  const btnToggleFavoritesSearch = document.getElementById('btn-toggle-favorites-search');
  const favoritesSearchBox = document.getElementById('favorites-search-box');
  if (btnToggleFavoritesSearch && favoritesSearchBox) {
    btnToggleFavoritesSearch.addEventListener('click', () => {
      const isOpen = favoritesSearchBox.classList.toggle('open');
      if (isOpen) {
        if (el.favoritesSearchInput) el.favoritesSearchInput.focus();
      } else {
        if (el.favoritesSearchInput) {
          el.favoritesSearchInput.value = '';
          renderFavoritesView();
        }
      }
    });
  }
  if (el.favoritesSearchInput) {
    let favSearchDebounce = null;
    el.favoritesSearchInput.addEventListener('input', () => {
      if (favSearchDebounce) clearTimeout(favSearchDebounce);
      favSearchDebounce = setTimeout(() => {
        favSearchDebounce = null;
        renderFavoritesView();
      }, 80);
    });
    if (favoritesSearchBox) {
      el.favoritesSearchInput.addEventListener('blur', () => {
        if (!el.favoritesSearchInput.value.trim()) {
          favoritesSearchBox.classList.remove('open');
        }
      });
    }
  }

  if (el.favoritesSort) {
    el.favoritesSort.addEventListener('change', () => {
      setTrackSortMode('favorites', el.favoritesSort.value);
      renderFavoritesView();
    });
    setupSortDropdown('favorites-sort-dropdown', 'favorites-sort-trigger', 'favorites-sort-menu', 'favorites-sort-label', el.favoritesSort);
  }

  var favoritesRecsCached = null;
  var isAddingFavRec = false;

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

    const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
    recs.forEach((track, idx) => {
      const row = createTrackRow(track, idx, currentCanonicalId, 'favorites-rec', recs, listEl);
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

          if (Array.isArray(favoritesRecsCached)) {
            const cIdx = favoritesRecsCached.findIndex(t => (t.id && t.id === track.id) || (typeof isSameTrack === 'function' && isSameTrack(t, track)));
            if (cIdx !== -1) favoritesRecsCached.splice(cIdx, 1);
          }

          row.remove();
          if (listEl.querySelectorAll('.track-row').length === 0 && sec) {
            sec.classList.add('hidden');
          }

          isAddingFavRec = true;
          try {
            toggleFavoriteTrack(track);
          } finally {
            isAddingFavRec = false;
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
    if (isAddingFavRec) return;

    if (localStorage.getItem('ailu_show_fav_recs') === '0' || !state.favorites || !state.favorites.length) {
      sec.classList.add('hidden');
      return;
    }

    sec.classList.remove('hidden');

    if (!forceRefresh && favoritesRecsCached) {
      renderFavoritesRecsRows(favoritesRecsCached, listEl, sec);
      return;
    }

    const rawSeeds = [...state.favorites.slice(0, 3), ...state.favorites.slice(-3)];
    const seedMap = new Map();
    for (const t of rawSeeds) {
      if (!t) continue;
      const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || t.id || `${t.artist}-${t.title}`;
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
      ids: state.favorites.map(t => t && t.id).filter(Boolean),
      keys: state.favorites.map(t => t && (typeof getTrackNormalizedKey === 'function' ? getTrackNormalizedKey(t.artist, t.title) : `${t.artist} - ${t.title}`)).filter(Boolean)
    };

    let recs = [];
    try {
      const port = state.serverPort || 38472;
      const res = await fetch(`http://127.0.0.1:${port}/api/vibe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seeds, avoid, limit: 10, refresh: forceRefresh })
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.tracks)) {
        const existingIds = new Set(state.favorites.map(t => t && t.id).filter(Boolean));
        const existingCanon = new Set(state.favorites.map(t => t && (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : t.id)).filter(Boolean));
        const existingKeys = new Set(state.favorites.map(t => t && (typeof getTrackNormalizedKey === 'function' ? getTrackNormalizedKey(t.artist, t.title) : '')).filter(Boolean));

        recs = data.tracks.filter(t => {
          if (!t) return false;
          const cid = typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : t.id;
          const k = typeof getTrackNormalizedKey === 'function' ? getTrackNormalizedKey(t.artist, t.title) : '';
          if (t.id && existingIds.has(t.id)) return false;
          if (cid && existingCanon.has(cid)) return false;
          if (k && existingKeys.has(k)) return false;
          return true;
        }).slice(0, 10);
      }
    } catch (err) {
      console.error('Failed to fetch favorites recommendations', err);
    }

    favoritesRecsCached = recs;
    if (state.currentView === 'favorites') {
      renderFavoritesRecsRows(recs, listEl, sec);
    }
  }

  const btnRefreshFavoritesRecs = document.getElementById('btn-refresh-favorites-recs');
  if (btnRefreshFavoritesRecs) {
    btnRefreshFavoritesRecs.addEventListener('click', () => {
      loadFavoritesRecommendations(true);
    });
  }

  const btnPlayFavorites = document.getElementById('btn-play-favorites');
  if (btnPlayFavorites) {
    btnPlayFavorites.addEventListener('click', () => {
      if (!state.favorites || !state.favorites.length) return;
      const list = sortTracksFor('favorites', state.favorites);
      state.isRadioQueue = false;
      state.queueHistory = [];
      if (state.isShuffle) {
        state.isShuffle = false;
        localStorage.setItem('ailu_shuffle', '0');
        if (el.btnShuffle) el.btnShuffle.classList.remove('active');
      }
      playTrack(list[0], list, 0, 'favorites');
    });
  }

  const btnShuffleFavorites = document.getElementById('btn-shuffle-favorites');
  if (btnShuffleFavorites) {
    btnShuffleFavorites.addEventListener('click', () => {
      if (!state.favorites || !state.favorites.length) return;
      const list = sortTracksFor('favorites', state.favorites);
      const shuffled = [...list];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      state.isRadioQueue = false;
      state.queueHistory = [];
      if (!state.isShuffle) {
        state.isShuffle = true;
        localStorage.setItem('ailu_shuffle', '1');
        if (el.btnShuffle) el.btnShuffle.classList.add('active');
      }
      playTrack(shuffled[0], shuffled, 0, 'favorites');
    });
  }

  function openFavoritesInAppMenu(e) {
    const items = [
      {
        id: 'rescan-source',
        label: 'Re-search streaming tracks',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6"/><path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>',
        action: () => {
          rescanTracksToCurrentPlatform(state.favorites, 'Liked Songs', () => {
            localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
            if (state.currentView === 'favorites') renderFavoritesView();
          });
        }
      },
      {
        id: 'download',
        label: 'Download all',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        action: () => document.getElementById('btn-download-favorites')?.click()
      }
    ];
    showInAppContextMenu(e, items);
  }
  window.openFavoritesInAppMenu = openFavoritesInAppMenu;

  const btnFavoritesMore = document.getElementById('btn-favorites-more');
