// app-part-16.js - Ailu renderer application
            if (localStorage.getItem('ailu_like_album_tracks') === 'true' && album._tracks && Array.isArray(album._tracks)) {
              let favAdded = false;
              album._tracks.forEach(tr => {
                if (tr && !state.favorites.some(f => isSameTrack(f, tr))) {
                  state.favorites.unshift(typeof stampAddedAt === 'function' ? stampAddedAt(tr) : tr);
                  favAdded = true;
                }
              });
              if (favAdded) {
                localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
                if (typeof updateFavoritesBadge === 'function') updateFavoritesBadge();
                if (typeof updateFavoriteIcon === 'function') updateFavoriteIcon();
                if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') renderFavoritesView();
              }
            }
          }
          setSavedAlbums(list);
          updateBtnState();
          if (state.currentView === 'albums') {
            renderSavedAlbums();
          }
        };
      }
    } else {
      if (btnSaveAlbum) {
        btnSaveAlbum.style.display = 'none';
      }
      if (mixFeedbackEl) {
        if (!existingRating) {
          mixFeedbackEl.classList.remove('hidden');
          mixFeedbackEl.style.display = 'inline-flex';
        } else {
          mixFeedbackEl.classList.add('hidden');
          mixFeedbackEl.style.display = 'none';
        }
      }
    }

    const btnPlayAlbum = document.getElementById('btn-play-album');
    if (btnPlayAlbum) {
      btnPlayAlbum.onclick = (e) => {
        if (e) e.stopPropagation();
        const list = album._tracks || [];
        if (!list.length) return;
        state.isRadioQueue = false;
        state.queueHistory = [];
        if (state.isShuffle) {
          state.isShuffle = false;
          localStorage.setItem('ailu_shuffle', '0');
          if (el.btnShuffle) el.btnShuffle.classList.remove('active');
        }
        playTrack(list[0], list, 0, 'album');
      };
    }

    const btnShuffleAlbum = document.getElementById('btn-shuffle-album');
    if (btnShuffleAlbum) {
      btnShuffleAlbum.onclick = (e) => {
        if (e) e.stopPropagation();
        const list = album._tracks || [];
        if (!list.length) return;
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
        playTrack(shuffled[0], shuffled, 0, 'album');
      };
    }

    const handleAlbumMore = (e) => {
      openAlbumInAppMenu(e, album);
    };
    const btnAlbumMore = document.getElementById('btn-album-more');
    if (btnAlbumMore) {
      btnAlbumMore.onclick = handleAlbumMore;
    }
    const albumSide = document.querySelector('.album-side');
    if (albumSide) {
      albumSide.oncontextmenu = handleAlbumMore;
    }

    const coverEl = document.getElementById('album-detail-cover');
    if (coverEl) {
      if (album.gridCovers && Array.isArray(album.gridCovers) && album.gridCovers.length >= 4) {
        coverEl.innerHTML = `
          <div class="sp-grid-cover" style="width:100%;height:100%;aspect-ratio:1;border-radius:20px;overflow:hidden;gap:3px;padding:3px;background:var(--md-sys-color-surface-container);">
            ${album.gridCovers.slice(0, 4).map(c => `<img src="${escapeHtml(c)}" style="border-radius:8px;" />`).join('')}
          </div>
        `;
      } else {
        coverEl.innerHTML = album.cover
          ? `<img src="${escapeHtml(album.cover)}" alt="${escapeHtml(album.title)}" style="width:100%;height:100%;aspect-ratio:1;border-radius:20px;object-fit:cover;box-shadow:none;" />`
          : '<div style="width:100%;height:100%;aspect-ratio:1;border-radius:20px;background:var(--md-sys-color-surface-container);"></div>';
      }
      if (typeof bindCoverHoldZoom === 'function') bindCoverHoldZoom(coverEl);
    }

    const titleEl = document.getElementById('album-detail-title');
    if (titleEl) titleEl.textContent = album.title || 'Untitled album';

    const artistBtn = document.getElementById('album-detail-artist');
    if (artistBtn) {
      if (isDailyMix) {
        artistBtn.textContent = '';
        artistBtn.style.display = 'none';
      } else {
        artistBtn.style.display = '';
        const artistName = album.artist || '';
        renderClickableArtists(artistBtn, artistName);
        artistBtn.title = `View ${artistName}`;
      }
      artistBtn.onclick = null;
    }

    const countEl = document.getElementById('album-detail-count');
    const baseCount = album.trackCount ? `${album.trackCount} track${album.trackCount === 1 ? '' : 's'}` : '';
    const initialMeta = [album.type || 'Album', album.year, baseCount].filter(Boolean).join(' · ');
    if (countEl) countEl.textContent = initialMeta || 'Album';

    const albumHeroFx = document.getElementById('album-hero-fx');
    const colorCover = album.cover || (album.gridCovers && album.gridCovers[0]) || '';
    if (colorCover) {
      getCoverDominantColors(colorCover).then(([domColor]) => {
        if (state.currentView === 'album' && currentAlbumRunId === runId) {
          if (albumView) albumView.style.setProperty('--playlist-accent-color', domColor);
          if (albumHeroFx) albumHeroFx.style.setProperty('--playlist-accent-color', domColor);
          document.documentElement.style.setProperty('--playlist-accent-color', domColor);
        }
      });
    } else {
      if (albumView) albumView.style.removeProperty('--playlist-accent-color');
      if (albumHeroFx) albumHeroFx.style.removeProperty('--playlist-accent-color');
      document.documentElement.style.removeProperty('--playlist-accent-color');
    }

    const listEl = document.getElementById('album-tracks-list');

    const renderAlbumTracks = (tracksToRender, albumArtistToUse, albumYearToUse, resetScroll = true) => {
      if (artistBtn) {
        if (album.type === 'Daily Mix') {
          artistBtn.textContent = '';
          artistBtn.style.display = 'none';
        } else if (albumArtistToUse) {
          artistBtn.style.display = '';
          renderClickableArtists(artistBtn, albumArtistToUse);
          artistBtn.title = `View ${albumArtistToUse}`;
          artistBtn.onclick = null;
        }
      }

      if (countEl) {
        const cnt = `${tracksToRender.length} track${tracksToRender.length === 1 ? '' : 's'}`;
        countEl.textContent = [album.type || 'Album', albumYearToUse, cnt].filter(Boolean).join(' · ');
      }

      const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
      const albumTrackItems = tracksToRender.map((t, idx) => {
        const cleanTitleNoFeat = String(t.title || '').replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|prod\.?|featuring)[^)]*[\)\]]/gi, '').trim();
        const cleanArtistMain = String(t.artist || albumArtistToUse || album.artist || '').split(/[,;&\/]|feat\.?|ft\.?/i)[0].trim();
        return {
          id: (t.url || t.platform === 'local') ? t.id : ('alb_' + album.id + '_' + idx),
          title: t.title,
          artist: t.artist || albumArtistToUse || album.artist || 'Unknown artist',
          albumArtist: albumArtistToUse || album.artist || '',
          album: album.title || '',
          duration: t.duration || Math.round((t.durationMs || 0) / 1000),
          durationMs: t.durationMs || (t.duration ? t.duration * 1000 : 0),
          cover: t.cover || t.thumbnail || album.cover || '',
          thumbnail: t.thumbnail || t.cover || album.cover || '',
          url: t.url || '',
          searchQuery: `${cleanArtistMain} ${cleanTitleNoFeat}`.trim(),
          platform: t.platform || 'ytmusic',
          no: t.no || (idx + 1),
          disc: t.disc || 1,
          isExplicit: t.isExplicit
        };
      });
      album._tracks = albumTrackItems;

      if (listEl) {
        const frag = document.createDocumentFragment();
        albumTrackItems.forEach((trackItem, idx) => {
          const row = createTrackRow(trackItem, idx, currentCanonicalId, 'album', albumTrackItems, listEl);
          row.addEventListener('click', (e) => {
            if (e.target.closest('.track-row-actions')) return;
            if (e.target.classList.contains('track-row-artist')) {
              e.stopPropagation();
              openArtistProfile(trackItem.artist, trackItem);
              return;
            }
            e.stopImmediatePropagation();
            playTrack(trackItem, albumTrackItems, idx, 'album');
          }, true);
          frag.appendChild(row);
        });
        listEl.innerHTML = '';
        listEl.appendChild(frag);
        highlightPlayingRow();
        const albumTracksCol = document.querySelector('#view-album .album-tracks-col');
        if (albumTracksCol) {
          if (resetScroll) albumTracksCol.scrollTop = 0;
          invalidateFadeCache(albumTracksCol);
          updateFade(albumTracksCol);
          if (!albumTracksCol._fadeBound) {
            albumTracksCol._fadeBound = true;
            albumTracksCol.addEventListener('scroll', () => updateFade(albumTracksCol), { passive: true });
          }
        }
      }
    };

    const albumCacheKey = 'album_tracks_' + album.id;
    const cachedAlbum = window.HomeCache && window.HomeCache.get(albumCacheKey, 24 * 3600 * 1000);

    let initialTracks = (album.tracks && Array.isArray(album.tracks) && album.tracks.length > 0)
      ? album.tracks
      : ((album._tracks && Array.isArray(album._tracks) && album._tracks.length > 0)
        ? album._tracks
        : (cachedAlbum && Array.isArray(cachedAlbum.tracks) && cachedAlbum.tracks.length > 0 ? cachedAlbum.tracks : null));

    let hasRenderedFromCache = false;
    let albumArtist = album.artist || (cachedAlbum && cachedAlbum.album && cachedAlbum.album.artist) || '';
    let albumYear = album.year || (cachedAlbum && cachedAlbum.album && cachedAlbum.album.year) || '';

    if (initialTracks) {
      if (cachedAlbum && (!album.tracks || !album.tracks.length) && (!album._tracks || !album._tracks.length)) {
        hasRenderedFromCache = true;
      }
      renderAlbumTracks(initialTracks, albumArtist, albumYear, true);
    } else if (listEl) {
      listEl.innerHTML = `<div class="m3-loader-container" style="display: flex; justify-content: center; align-items: center; padding: 64px 0; width: 100%;">
        <svg class="g-spinner" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg>
      </div>`;
    }

    if (!album.tracks || !album.tracks.length || hasRenderedFromCache) {
      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/albums/tracks?id=${encodeURIComponent(album.id)}&title=${encodeURIComponent(album.title || '')}&artist=${encodeURIComponent(album.artist || '')}`);
        const data = await res.json();
        if (currentAlbumRunId !== runId) return;

        if (!data || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          if (!hasRenderedFromCache) {
            throw new Error(data && data.error ? data.error : 'Failed to load album tracks');
          }
          return;
        }

        if (window.HomeCache) {
          window.HomeCache.set(albumCacheKey, { tracks: data.tracks, album: data.album });
        }

        if (data.album && data.album.artist) albumArtist = data.album.artist;
        if (data.album && data.album.year) albumYear = data.album.year;

        if (hasRenderedFromCache && initialTracks) {
          const sameTracks = initialTracks.length === data.tracks.length &&
            (initialTracks.length === 0 || initialTracks[0]?.id === data.tracks[0]?.id || initialTracks[0]?.title === data.tracks[0]?.title);
          if (sameTracks) {
            return;
          }
        }

        renderAlbumTracks(data.tracks, albumArtist, albumYear, !hasRenderedFromCache);
      } catch (err) {
        if (currentAlbumRunId !== runId) return;
        if (!hasRenderedFromCache && listEl) {
          listEl.innerHTML = `<div class="empty-hint" style="color: var(--md-sys-color-error, #ba1a1a);">Failed to load album: ${escapeHtml(err.message)}</div>`;
        }
      }
    }
  }
  window.openAlbum = openAlbum;

  function openTrackAlbum(track, albumName) {
    if (!track) return;
    const name = (albumName || track.album || track.albumTitle || '').trim();
    if (!name) return;

    if (track.platform === 'local' || String(track.id || '').startsWith('local_')) {
      const localTracks = Array.isArray(state.localTracks) ? state.localTracks : [];
      const matchingLocal = localTracks.filter(t => (t.album || '').trim().toLowerCase() === name.toLowerCase());
      if (matchingLocal.length > 0) {
        const sorted = [...matchingLocal].sort((a, b) => (a.trackNumber || a.no || 0) - (b.trackNumber || b.no || 0));
        openAlbum({
          id: 'local_alb_' + encodeURIComponent(name),
          title: name,
          artist: track.artist || matchingLocal[0].artist || '',
          cover: track.thumbnail || track.cover || matchingLocal[0].cover || '',
          tracks: sorted,
          type: 'Local Album'
        });
        return;
      }
    }

    if (typeof getSavedAlbums === 'function') {
      const saved = getSavedAlbums();
      if (Array.isArray(saved)) {
        const match = saved.find(a => (a.title && a.title.toLowerCase() === name.toLowerCase()) && (!track.artist || !a.artist || a.artist.toLowerCase() === track.artist.toLowerCase()));
        if (match && match.id) {
          openAlbum(match);
          return;
        }
      }
    }

    const albId = track.albumId || track.album_id || ('alb_' + encodeURIComponent((name + '_' + (track.artist || '')).trim()));
    openAlbum({
      id: albId,
      title: name,
      artist: track.artist || '',
      cover: track.thumbnail || track.cover || '',
      type: 'Album'
    });
  }
  window.openTrackAlbum = openTrackAlbum;

  function updateRowFade(row) {
    
    
    
    return;
  }
  window.updateRowFade = updateRowFade;

  function bindHorizontalWheel(row) {
    if (!row || row._wheelBound) return;
    row._wheelBound = true;
    row.style.scrollBehavior = 'auto';

    let isDown = false;
    let startX = 0;
    let scrollStart = 0;
    let dragged = false;

    row.addEventListener('dragstart', (e) => e.preventDefault());

    const onMouseMove = (e) => {
      if (!isDown) return;
      const walk = e.pageX - startX;
      if (Math.abs(walk) > 3) {
        dragged = true;
      }
      row.style.scrollBehavior = 'auto';
      row.scrollLeft = scrollStart - walk;
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      isDown = false;
      setTimeout(() => { dragged = false; }, 50);
    };

    row.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDown = true;
      dragged = false;
      startX = e.pageX;
      scrollStart = row.scrollLeft;
      row.style.scrollBehavior = 'auto';
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });

    row.addEventListener('click', (e) => {
      if (dragged) {
        e.preventDefault();
        e.stopPropagation();
        dragged = false;
      }
    }, true);
  }
  window.bindHorizontalWheel = bindHorizontalWheel;

  function attachAllHorizontalScroll(root = document) {
    const selector = '.sp-row, .search-albums-row, .search-playlists-row, .fav-artists-row, #sp-made, #sp-quick, #sp-trend, #sp-artists, #saved-albums-grid, #artist-albums-grid, #artist-albums-shelf, .artist-albums-shelf, #search-albums-container .search-albums-row, #search-playlists-container .search-playlists-row';
    (root || document).querySelectorAll(selector).forEach(bindHorizontalWheel);
  }
  window.attachAllHorizontalScroll = attachAllHorizontalScroll;

  const DEFAULT_SPINNER_SHAPE_PATH = 'M-148.0,-0.0L-142.9,-10.0L-138.6,-19.5L-136.1,-28.9L-135.0,-38.7L-135.3,-49.2L-135.0,-60.1L-132.9,-70.7L-129.1,-80.7L-123.7,-89.9L-116.8,-98.0L-108.6,-104.9L-99.4,-110.3L-89.2,-114.2L-78.5,-116.4L-68.6,-118.8L-59.7,-122.4L-51.5,-127.4L-43.5,-134.0L-35.1,-140.7L-25.7,-145.9L-15.7,-149.4L-5.3,-151.1L5.3,-151.1L15.7,-149.4L25.7,-145.9L35.1,-140.7L43.5,-134.0L51.5,-127.4L59.7,-122.4L68.6,-118.8L78.5,-116.4L89.2,-114.2L99.4,-110.3L108.6,-104.9L116.8,-98.0L123.7,-89.9L129.1,-80.7L132.9,-70.7L135.0,-60.1L135.3,-49.2L135.0,-38.7L136.1,-28.9L138.6,-19.5L142.9,-10.0L148.0,0.0L151.6,10.6L153.1,21.5L152.8,32.5L150.6,43.2L146.6,53.4L140.9,62.8L133.6,71.1L124.9,78.1L116.5,84.6L109.6,92.0L103.9,100.4L99.3,110.3L94.2,120.6L87.6,129.8L79.4,137.6L70.1,143.7L59.9,148.2L49.0,150.7L37.7,151.3L26.4,149.8L15.4,146.9L5.1,145.2L-5.1,145.2L-15.4,146.9L-26.4,149.8L-37.7,151.3L-49.0,150.7L-59.9,148.2L-70.1,143.7L-79.4,137.6L-87.6,129.8L-94.2,120.6L-99.3,110.3L-103.9,100.4L-109.6,92.0L-116.5,84.6L-124.9,78.1L-133.6,71.1L-140.9,62.8L-146.6,53.4L-150.6,43.2L-152.8,32.5L-153.1,21.5L-151.6,10.6Z';

  async function fetchAlbumsForSearch(query, token) {
    let container = document.getElementById('search-albums-container');
    if (!container) {
      const artistContainer = document.getElementById('search-artist-card-container');
      if (artistContainer && artistContainer.parentNode) {
        container = document.createElement('div');
        container.id = 'search-albums-container';
        artistContainer.parentNode.insertBefore(container, artistContainer.nextSibling);
      }
    }
    if (!container) return;

    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/albums/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (state.searchToken !== token) return;
      if (!data || !data.success || !Array.isArray(data.albums) || data.albums.length === 0) {
        container.innerHTML = '';
        return;
      }

      const albums = data.albums;
      if (state._activeSearchCtx && state._activeSearchCtx.token === token) {
        state._activeSearchCtx.albums = albums;
        if (typeof window.updateSmartTopResult === 'function') window.updateSmartTopResult(token);
      }
      container.innerHTML = `
        <div class="search-albums-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof t === 'function' ? t('Albums') : 'Albums'}</h3>
          </div>
          <div class="search-albums-row">
            ${albums.map(album => {
              const sub = album.year ? `${escapeHtml(album.artist)} · ${escapeHtml(album.year)}` : escapeHtml(album.artist || '');
              return `
                <div class="search-album-card" role="button" tabindex="0">
                  ${album.cover ? `<img class="search-album-cover" src="${escapeHtml(album.cover)}" alt="${escapeHtml(album.title)}" loading="lazy" onerror="this.style.display='none'" />` : '<div class="search-album-cover" style="display:flex;align-items:center;justify-content:center;background:var(--md-sys-color-surface-container-high);"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--md-sys-color-outline);"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>'}
                  <div class="search-album-info">
                    <span class="search-album-title" title="${escapeHtml(album.title)}">${escapeHtml(album.title)}</span>
                    <span class="search-album-sub" title="${sub}">${sub}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      const row = container.querySelector('.search-albums-row');
      if (row) {
        bindHorizontalWheel(row);
        requestAnimationFrame(() => updateRowFade(row));
      }

      const cards = container.querySelectorAll('.search-album-card');
      cards.forEach((card, idx) => {
        const album = albums[idx];
        if (!album) return;
        card.addEventListener('click', () => openAlbum(album));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            openAlbum(album);
          }
        });
      });
      if (typeof applySearchFilter === 'function') applySearchFilter(currentSearchFilter);
    } catch (e) {
      if (state.searchToken === token && container) {
        container.innerHTML = '';
      }
    }
  }

  async function fetchPlaylistsForSearch(query, token) {
    let container = document.getElementById('search-playlists-container');
    if (!container) {
      const albumsContainer = document.getElementById('search-albums-container');
      if (albumsContainer && albumsContainer.parentNode) {
        container = document.createElement('div');
        container.id = 'search-playlists-container';
        albumsContainer.parentNode.insertBefore(container, albumsContainer.nextSibling);
      }
    }
    if (!container) return;

    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/playlists/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (state.searchToken !== token) return;
      if (!data || !data.success || !Array.isArray(data.playlists) || data.playlists.length === 0) {
        container.innerHTML = '';
        return;
      }

      const playlists = data.playlists;
      container.innerHTML = `
        <div class="search-albums-section search-playlists-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof t === 'function' ? t('Playlists') : 'Playlists'}</h3>
          </div>
          <div class="search-albums-row search-playlists-row">
            ${playlists.map((pl, idx) => {
              const sub = pl.author ? `By ${escapeHtml(pl.author)}` : (pl.trackCount ? `${pl.trackCount} songs` : 'Playlist');
              const isSaved = Array.isArray(state.playlists) && state.playlists.some(p => (pl.url && p.syncUrl === pl.url) || (p.name && p.name.toLowerCase() === (pl.title || '').toLowerCase() && p.tracks && p.tracks.length > 0));
              const addTitle = isSaved ? (typeof t === 'function' ? t('Added to library') : 'Added to library') : (typeof t === 'function' ? t('Add to library') : 'Add to library');
              return `
                <div class="search-album-card search-playlist-card" role="button" tabindex="0">
                  <div class="search-playlist-cover-wrap">
                    ${pl.cover ? `<img class="search-album-cover" src="${escapeHtml(pl.cover)}" alt="${escapeHtml(pl.title)}" loading="lazy" onerror="this.style.display='none'" />` : '<div class="search-album-cover" style="display:flex;align-items:center;justify-content:center;background:var(--md-sys-color-surface-container-high);"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--md-sys-color-outline);"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>'}
                    <button class="search-playlist-add-btn${isSaved ? ' saved' : ''}" type="button" title="${escapeHtml(addTitle)}" aria-label="${escapeHtml(addTitle)}">
                      ${isSaved ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>'}
                    </button>
                  </div>
                  <div class="search-album-info">
                    <span class="search-album-title" title="${escapeHtml(pl.title)}">${escapeHtml(pl.title)}</span>
                    <span class="search-album-sub" title="${sub}">${sub}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      const row = container.querySelector('.search-playlists-row');
      if (row) {
        bindHorizontalWheel(row);
        requestAnimationFrame(() => updateRowFade(row));
      }

      const cards = container.querySelectorAll('.search-playlist-card');
      cards.forEach((card, idx) => {
        const pl = playlists[idx];
        if (!pl) return;

        const addBtn = card.querySelector('.search-playlist-add-btn');
        if (addBtn) {
          addBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            e.preventDefault();
            if (addBtn.classList.contains('saved') || addBtn.disabled) return;
            addBtn.disabled = true;
            addBtn.style.opacity = '1';
            addBtn.innerHTML = `<svg class="m3-btn-shape-spinner" viewBox="-180 -180 360 360" width="18" height="18"><path fill="currentColor" d="${DEFAULT_SPINNER_SHAPE_PATH}"/></svg>`;
            try {
              showToast(typeof t === 'function' ? t('Adding playlist to library...') : 'Adding playlist to library...');
              const pRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/playlist-import?url=${encodeURIComponent(pl.url)}`);
              const pData = await pRes.json();
              if (pData && pData.success && Array.isArray(pData.tracks) && pData.tracks.length > 0) {
                createPlaylist(pData.name || pl.title || 'Playlist', pData.tracks, pData.cover || pl.cover || '', {
                  syncEnabled: false,
                  importedPlatform: 'spotify',
                  importedAt: Date.now(),
                  skipOpen: true
                });
                addBtn.classList.add('saved');
                addBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
                const doneTitle = typeof t === 'function' ? t('Added to library') : 'Added to library';
                addBtn.title = doneTitle;
                addBtn.setAttribute('aria-label', doneTitle);
                showToast((typeof t === 'function' ? t('Playlist added to your library') : 'Playlist added to your library') + ` (${pData.tracks.length} tracks)`);
              } else {
                addBtn.disabled = false;
                addBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
                showToast(pData?.error || 'Could not import playlist');
              }
            } catch (err) {
              addBtn.disabled = false;
              addBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
              showToast('Failed to import playlist');
            }
          });
        }

        const clickHandler = async () => {
          try {
            showToast('Loading playlist...');
            const pRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/playlist-import?url=${encodeURIComponent(pl.url)}`);
            const pData = await pRes.json();
            if (pData && pData.success && Array.isArray(pData.tracks) && pData.tracks.length > 0) {
              openAlbum({
                id: pl.id,
                title: pl.title,
                artist: pl.author || 'Public Playlist',
                cover: pl.cover || pData.cover || '',
                trackCount: pData.tracks.length,
                tracks: pData.tracks,
                type: 'Playlist'
              });
            } else {
              showToast(pData?.error || 'Could not load playlist');
            }
          } catch (err) {
            showToast('Failed to open playlist');
          }
        };
        card.addEventListener('click', clickHandler);
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            clickHandler();
          }
        });
      });
      if (typeof applySearchFilter === 'function') applySearchFilter(currentSearchFilter);
    } catch (e) {
      if (state.searchToken === token && container) {
        container.innerHTML = '';
      }
    }
  }

  function easeInOutCubicFn(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function renderM3SearchLoader(container, size = 96) {
    if (!container) return;
    container.innerHTML = `
      <div class="m3-search-loader-wrap">
        <div class="m3-search-shape-stage">
          <svg class="m3-search-loader m3-btn-shape-spinner" width="${size}" height="${size}" viewBox="-180 -180 360 360">
            <path d="${DEFAULT_SPINNER_SHAPE_PATH}" />
          </svg>
          <div class="m3-search-error-icon">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </div>
        </div>
        <div class="m3-search-error-slot"></div>
      </div>
    `;
    if (typeof refreshCachedSpinners === 'function') refreshCachedSpinners();
    const stage = container.querySelector('.m3-search-shape-stage');
    const stateObj = {
      stopping: false,
      stopStart: 0,
      stopped: false
    };
    container._m3LoaderState = stateObj;

    stateObj.triggerGearStop = () => {
      if (stateObj.stopping) return;
      stateObj.stopping = true;
      stateObj.stopStart = performance.now();
      if (stage) stage.classList.add('is-error');
    };
  }

  let cachedSpinners = [];
  function refreshCachedSpinners() {
    const nodes = document.querySelectorAll('.m3-btn-shape-spinner');
    cachedSpinners = [];
    const defaultD = (function() {
      const S = window.AiluShapes;
      if (S && typeof S.ready === 'function' && S.ready()) {
        const a = S.spinnerProfile ? S.spinnerProfile(0) : S.profile(0);
        const K = S.K || 360;
        let d = '';
        for (let k = 0; k < K; k += 4) {
          const th = -Math.PI + (Math.PI * 2 * k) / K;
          const r = a[k];
          d += `${k === 0 ? 'M' : 'L'}${(Math.cos(th) * r).toFixed(1)},${(Math.sin(th) * r).toFixed(1)}`;
        }
        return d + 'Z';
      }
      return DEFAULT_SPINNER_SHAPE_PATH;
    })();

    for (let i = 0; i < nodes.length; i++) {
      const svg = nodes[i];
      const path = svg.querySelector('path') || svg.firstElementChild;
      if (path && !path.getAttribute('d')) {
        path.setAttribute('d', defaultD);
      }
      cachedSpinners.push({ svg, path });
    }
  }
  window.refreshCachedSpinners = refreshCachedSpinners;

  function startButtonShapeSpinners() {
     
     
    refreshCachedSpinners();
  }
  startButtonShapeSpinners();

  function stopM3SearchLoaderWithError(container, errMessage) {
    if (!container) return;
    if (!container.querySelector('.m3-search-loader-wrap')) {
      renderM3SearchLoader(container, 96);
    }
    const st = container._m3LoaderState;
    if (st && typeof st.triggerGearStop === 'function') {
      st.triggerGearStop();
    }
    const slot = container.querySelector('.m3-search-error-slot');
    if (!slot) return;
    const cleanErr = String(errMessage || 'Unknown network or extractor error').trim();
    slot.innerHTML = `
      <div class="m3-search-error-box">
        <div class="m3-search-error-title">Error while fetching tracks. Please report this to GitHub WITH logs / diagnostics.</div>
        <div class="m3-search-error-detail">${escapeHtml(cleanErr)}</div>
        <div style="display:flex;gap:8px;margin-top:4px;">
          <button type="button" class="btn-pill-primary" id="btn-copy-search-err" style="height:34px;padding:0 16px;font-size:12.5px;">Copy error & diagnostics</button>
        </div>
      </div>
    `;
    const copyBtn = slot.querySelector('#btn-copy-search-err');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        let diag = '';
        try {
          if (window.electronAPI && typeof window.electronAPI.getDiagnostics === 'function') {
            diag = await window.electronAPI.getDiagnostics();
          }
        } catch (_) {}
        const fullReport = `Search Error: ${cleanErr}\nQuery: ${state.searchQuery || ''}\nPlatform: ${state.platform || ''}\n\n${diag}`.trim();
        try {
          await navigator.clipboard.writeText(fullReport);
          showToast('Copied error & diagnostics to clipboard', 'success');
        } catch (_) {}
      });
    }
  }


  const SEARCH_HISTORY_KEY = 'ailu_search_history_v2';
  const VERIFIED_CHECK_SVG = '<svg class="verified-check" width="14" height="14" viewBox="0 0 24 24" aria-label="Verified artist"><circle cx="12" cy="12" r="11" fill="currentColor"></circle><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="var(--md-sys-color-on-primary, #000)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg>';

  function stripFeaturing(title) {
    return String(title || '')
      .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring)\s[^\)\]]*[\)\]]/gi, '')
      .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  if (!localStorage.getItem('ailu_search_v2_artists_migrated')) {
    localStorage.setItem('ailu_search_v2_artists_migrated', '1');
    localStorage.setItem('ailu_search_artists', '1');
    const btnArtistsToggle = document.getElementById('btn-search-artists');
    if (btnArtistsToggle) btnArtistsToggle.classList.add('active');
  }

  function isSupportedMusicUrl(raw) {
    const s = String(raw || '').trim();
    if (!s || /\s/.test(s)) return false;
    if (/^spotify:(track|album|playlist|artist):[A-Za-z0-9]{22}$/i.test(s)) return true;
    if (!/^https?:\/\//i.test(s)) return false;
    try {
      const u = new URL(s);
      const h = (u.hostname || '').toLowerCase();
      return (
        h === 'open.spotify.com' || h.endsWith('.spotify.com') ||
        h === 'youtube.com' || h === 'www.youtube.com' || h === 'music.youtube.com' || h === 'youtu.be' || h === 'm.youtube.com' ||
        h === 'soundcloud.com' || h === 'www.soundcloud.com' || h.endsWith('.soundcloud.com') ||
        h === 'music.apple.com' ||
        h === 'deezer.com' || h === 'www.deezer.com'
      );
    } catch (_) {
      return false;
    }
  }
  window.isSupportedMusicUrl = isSupportedMusicUrl;

  function searchUserLibrary(query, limits = {}) {
    const q = String(query || '').trim();
    if (!q) return { playlists: [], tracks: [] };
    const maxPlaylists = limits.playlists || 6;
    const maxTracks = limits.tracks || 12;
    const scorer = window.AiluSearchText && typeof window.AiluSearchText.scoreSearchQueryMatch === 'function'
      ? window.AiluSearchText.scoreSearchQueryMatch
      : null;

    const matchedPlaylists = [];
    const userPlaylists = Array.isArray(state.playlists) ? state.playlists : [];
    for (let i = 0; i < userPlaylists.length; i++) {
      const pl = userPlaylists[i];
      if (!pl || !pl.name) continue;
      const ev = scorer ? scorer(q, { title: pl.name, artist: '' }) : { matched: normalizeMatchText(pl.name).includes(normalizeMatchText(q)), score: 50, exactTitle: normalizeMatchText(pl.name) === normalizeMatchText(q) };
      if (ev.matched) {
        const fallbackThumb = pl.cover || (Array.isArray(pl.tracks) && pl.tracks[0] ? getTrackThumbUrl(pl.tracks[0]) : '');
        matchedPlaylists.push({
          playlist: pl,
          id: pl.id,
          name: pl.name,
          cover: fallbackThumb,
          trackCount: Array.isArray(pl.tracks) ? pl.tracks.length : 0,
          score: ev.score,
          exactTitle: !!ev.exactTitle
        });
      }
    }
    matchedPlaylists.sort((a, b) => b.score - a.score);

    const seenTrackIds = new Set();
    const matchedTracks = [];
    const considerTrack = (tr, sourceBadge) => {
      if (!tr || !tr.title) return;
      const cid = getTrackCanonicalId(tr) || `${tr.title}::${tr.artist}`;
      if (seenTrackIds.has(cid)) return;
      const ev = scorer ? scorer(q, tr) : { matched: normalizeMatchText(`${tr.title} ${tr.artist || ''}`).includes(normalizeMatchText(q)), score: 40 };
      if (!ev.matched) return;
      seenTrackIds.add(cid);
      matchedTracks.push({
        track: Object.assign({}, tr, { _libSource: sourceBadge }),
        score: ev.score + (sourceBadge === 'Liked' ? 8 : 4)
      });
    };

    const favs = Array.isArray(state.favorites) ? state.favorites : [];
    for (let i = 0; i < favs.length; i++) considerTrack(favs[i], 'Liked');

    const locals = Array.isArray(state.localTracks) ? state.localTracks : [];
    for (let i = 0; i < locals.length; i++) considerTrack(locals[i], 'Local');

    for (let p = 0; p < userPlaylists.length; p++) {
      const pl = userPlaylists[p];
      const pTracks = (pl && Array.isArray(pl.tracks)) ? pl.tracks : [];
      for (let i = 0; i < pTracks.length; i++) {
        considerTrack(pTracks[i], pl.name || 'Playlist');
      }
    }

    matchedTracks.sort((a, b) => b.score - a.score);
    return {
      playlists: matchedPlaylists.slice(0, maxPlaylists),
      tracks: matchedTracks.slice(0, maxTracks).map(x => x.track)
    };
  }
  window.searchUserLibrary = searchUserLibrary;

  function rankSearchTracks(query, tracks) {
    if (!Array.isArray(tracks) || tracks.length < 2) return tracks;
    const scorer = window.AiluSearchText && typeof window.AiluSearchText.scoreSearchQueryMatch === 'function'
      ? window.AiluSearchText.scoreSearchQueryMatch
      : null;
    if (!scorer) {
      const q = normalizeMatchText(stripFeaturing(query));
      if (!q) return tracks;
      const exact = [];
      const rest = [];
      tracks.forEach(t => {
        const title = normalizeMatchText(stripFeaturing(t.title));
        const artist = normalizeMatchText(t.artist);
        const hit = title === q || (artist && (q === artist + ' ' + title || q === title + ' ' + artist));
        (hit ? exact : rest).push(t);
      });
      return exact.length ? exact.concat(rest) : tracks;
    }
    const favSet = typeof getFavoriteCanonicalSet === 'function' ? getFavoriteCanonicalSet() : new Set();
    return tracks
      .map((tr, idx) => {
        const isLiked = favSet.has(getTrackCanonicalId(tr));
        const ev = scorer(query, Object.assign({}, tr, { isLiked }));
        return { tr, idx, score: ev.score };
      })
      .sort((a, b) => {
        const diff = b.score - a.score;
        if (Math.abs(diff) >= 12) return diff;
        return a.idx - b.idx;
      })
      .map(x => x.tr);
  }

  function getSearchHistory() {
    const v = safeJson(SEARCH_HISTORY_KEY, []);
    return Array.isArray(v) ? v : [];
  }

  function saveSearchHistory(list) {
    try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, 25))); } catch (_) {}
  }

  function recordSearchHistory(entry) {
    if (!entry || !entry.key) return;
    const list = getSearchHistory().filter(e => e && e.key !== entry.key);
    list.unshift(Object.assign({ ts: Date.now() }, entry));
    saveSearchHistory(list);
  }

  function recordSearchQuery(query, thumb) {
    const q = String(query || '').trim();
    if (!q) return;
    recordSearchHistory({ kind: 'query', key: 'q:' + normalizeMatchText(q), title: q, subtitle: '', query: q, thumb: thumb || '' });
  }

  function recordSearchTrack(track) {
    if (!track || !track.title) return;
    const id = getTrackCanonicalId(track);
    if (!id) return;
    let thumb = '';
    try { thumb = getTrackThumbUrl(track); } catch (_) {}
    recordSearchHistory({
      kind: 'track',
      key: 't:' + id,
      title: stripFeaturing(track.title),
      subtitle: track.artist || '',
      thumb,
      explicit: !!isTrackExplicit(track),
      track: {
        id: track.id, title: track.title, artist: track.artist, album: track.album,
        duration: track.duration, thumbnail: track.thumbnail || thumb, cover: track.cover,
        url: track.url, platform: track.platform, isExplicit: track.isExplicit,
        searchQuery: track.searchQuery
      }
    });
  }

  function recordSearchArtist(name, thumb, verified) {
    const n = String(name || '').trim();
    if (!n) return;
    recordSearchHistory({ kind: 'artist', key: 'a:' + normalizeMatchText(n), title: n, subtitle: '', thumb: thumb || '', verified: !!verified });
  }

  function initSearchHistory() {
    const wrapper = document.querySelector('.search-box-wrapper');
    const input = el.searchInput;
    if (!wrapper || !input || document.getElementById('search-history-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'search-history-panel';
    panel.className = 'search-history-panel hidden';
    wrapper.appendChild(panel);

    let shCloseTimeout = null;
    const hide = () => {
      if (shCloseTimeout) {
        clearTimeout(shCloseTimeout);
        shCloseTimeout = null;
      }
      panel.classList.remove('open');
      shCloseTimeout = setTimeout(() => {
        panel.classList.add('hidden');
        shCloseTimeout = null;
      }, 200);
    };
    const show = () => {
      if (shCloseTimeout) {
        clearTimeout(shCloseTimeout);
        shCloseTimeout = null;
      }
      if (panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        void panel.offsetWidth;
      }
      panel.classList.add('open');
    };

    const openEntry = (entry) => {
      hide();
      if (window.__ailuCancelTypingSearch) window.__ailuCancelTypingSearch();
      if (entry.kind === 'url' && entry.url) {
        performSearch(entry.url);
      } else if (entry.kind === 'playlist' && entry.playlistId) {
        openPlaylistDetail(entry.playlistId);
      } else if (entry.kind === 'lyrics' && entry.query) {
        if (typeof applySearchFilter === 'function') applySearchFilter('lyrics');
        performSearch(entry.query);
      } else if (entry.kind === 'track' && entry.track) {
        playTrack(entry.track, [entry.track], 0, 'search');
        recordSearchTrack(entry.track);
      } else if (entry.kind === 'artist') {
        input.value = '';
        if (el.searchClearBtn) el.searchClearBtn.classList.add('hidden');
        recordSearchArtist(entry.title, entry.thumb, entry.verified);
        openArtistProfile(entry.title);
      } else {
        input.value = entry.query || entry.title || '';
