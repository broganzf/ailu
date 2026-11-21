import { app } from '../../runtime/app-context.js';

// Module-private state
let artistSearchQuery;
let artistSortMode;
let currentArtistCatType;

function toggleFollowArtist(artistName, meta = {}) {
    if (!artistName || !artistName.trim()) return false;
    const cleanName = artistName.trim();
    const lower = cleanName.toLowerCase();

    let favs = app.fn.safeArray('ailu_favorite_artists');
    let unfollowed = app.fn.safeArray('ailu_unfollowed_artists');
    const metaCache = app.fn.safeJson('ailu_artist_meta_cache', {});

    const isFav = favs.some(x => (typeof x === 'string' ? x : x.name || '').toLowerCase().trim() === lower);

    if (isFav) {
      favs = favs.filter(x => (typeof x === 'string' ? x : x.name || '').toLowerCase().trim() !== lower);
      if (!unfollowed.some(x => (typeof x === 'string' ? x : x.name || '').toLowerCase().trim() === lower)) {
        unfollowed.push(cleanName);
      }
    } else {
      unfollowed = unfollowed.filter(x => (typeof x === 'string' ? x : x.name || '').toLowerCase().trim() !== lower);
      const existingObj = favs.find(x => (typeof x === 'string' ? x : x.name || '').toLowerCase().trim() === lower);
      const obj = (typeof existingObj === 'object' && existingObj) ? existingObj : {
        name: cleanName,
        avatar: meta.avatar || metaCache[lower]?.avatar || '',
        fans: meta.fans || metaCache[lower]?.fans || 0
      };
      if (meta.avatar) obj.avatar = meta.avatar;
      if (meta.fans) obj.fans = meta.fans;
      favs.push(obj);
    }

    if (meta && (meta.avatar || meta.fans)) {
      metaCache[lower] = { ...(metaCache[lower] || {}), ...meta };
      localStorage.setItem('ailu_artist_meta_cache', JSON.stringify(metaCache));
    }

    localStorage.setItem('ailu_favorite_artists', JSON.stringify(favs));
    localStorage.setItem('ailu_unfollowed_artists', JSON.stringify(unfollowed));

    const followed = !isFav;
    const btnFollow = document.getElementById('btn-artist-follow');
    const profName = document.getElementById('artist-profile-name');
    if (btnFollow && profName && profName.textContent.trim().toLowerCase() === lower) {
      btnFollow.classList.toggle('active', followed);
      btnFollow.classList.toggle('following', followed);
      btnFollow.innerHTML = followed
        ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>'
        : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>';
      btnFollow.title = followed ? 'Following' : 'Follow';
      btnFollow.setAttribute('aria-label', followed ? 'Following' : 'Follow');
    }

    if (typeof app.fn.renderSpotifyHome === 'function') app.fn.renderSpotifyHome();
    if (app.vars.homeMode === 'artists' && typeof app.fn.renderHomeCarousel === 'function') app.fn.renderHomeCarousel('artists');

    return followed;
  }

function fetchFavArtistMeta(artistObj, card) {
    if (!artistObj || !artistObj.name) return Promise.resolve();
    const lower = (artistObj.name || '').toLowerCase();
    return fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/artist?name=${encodeURIComponent(artistObj.name)}`)
      .then(r => r.json())
      .then(data => {
        if (data && data.success && data.artist) {
          const newAvatar = data.artist.avatar || data.artist.banner || '';
          const newFans = data.artist.fans || data.artist.nb_fan || 0;
          if (newAvatar) {
            if (card) {
              const img = card.querySelector('.fav-artist-img');
              if (img) img.src = newAvatar;
            }
            artistObj.avatar = newAvatar;
          }
          if (newFans) {
            artistObj.fans = newFans;
            if (!artistObj.plays || artistObj.plays <= 0) {
              if (card) {
                const badgeSpan = card.querySelector('.fav-artist-plays span');
                if (badgeSpan) badgeSpan.textContent = `${app.fn.formatCount(newFans)} listeners`;
              }
            }
          }
          const cache = app.fn.safeJson('ailu_artist_meta_cache', {});
          cache[lower] = {
            avatar: artistObj.avatar || '',
            fans: artistObj.fans || 0,
            plays: artistObj.plays || 0
          };
          localStorage.setItem('ailu_artist_meta_cache', JSON.stringify(cache));
        }
      })
      .catch(() => {});
  }

function buildFavArtistCircleCard(artistObj, forCarousel = false, idx = 0, autoFetch = true) {
    const card = document.createElement('div');
    if (forCarousel) {
      card.className = 'my-wave-track-card fav-artist-carousel-card';
      if (typeof idx === 'number') card.dataset.index = String(idx);
    } else {
      card.className = 'fav-artist-card';
    }

    const metaCache = app.fn.safeJson('ailu_artist_meta_cache', {});
    const lower = (artistObj.name || '').toLowerCase();
    const cached = metaCache[lower];

    let avatar = artistObj.avatar || (cached && cached.avatar) || '';
    let fans = artistObj.fans || (cached && cached.fans) || 0;
    let plays = artistObj.plays || (cached && cached.plays) || 0;
    artistObj.avatar = avatar;
    artistObj.fans = fans;
    artistObj.plays = plays;

    const playText = plays > 0
      ? `${app.fn.formatCount(plays)} play${plays === 1 ? '' : 's'}`
      : (fans > 0 ? `${app.fn.formatCount(fans)} listeners` : '0 plays');

    const circleHtml = `
      <div class="fav-artist-circle">
        <img class="fav-artist-img" src="${app.vars.escapeHtml(avatar)}" alt="${app.vars.escapeHtml(artistObj.name)}" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'152\\' height=\\'152\\' fill=\\'%23333\\'><circle cx=\\'76\\' cy=\\'76\\' r=\\'76\\' fill=\\'%232a2a2a\\'/></svg>'">
        <div class="fav-artist-plays"><svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>${app.vars.escapeHtml(playText)}</span></div>
        <div class="fav-artist-hover">
          <button type="button" class="fav-artist-action-btn primary btn-play-fav" title="Play ${app.vars.escapeHtml(artistObj.name)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            <span>Play</span>
          </button>
          <button type="button" class="fav-artist-action-btn btn-view-fav" title="View profile">Profile</button>
        </div>
      </div>
    `;

    if (forCarousel) {
      card.innerHTML = circleHtml;
    } else {
      card.innerHTML = `
        ${circleHtml}
        <div class="fav-artist-name" title="${app.vars.escapeHtml(artistObj.name)}">${app.vars.escapeHtml(artistObj.name)}</div>
      `;
    }

    if (autoFetch && (!avatar || !fans)) {
      fetchFavArtistMeta(artistObj, card);
    }

    const btnPlay = card.querySelector('.btn-play-fav');
    if (btnPlay) {
      btnPlay.addEventListener('click', (e) => {
        e.stopPropagation();
        openArtistProfile(artistObj.name).then(() => {
          const btnPlayTracks = document.getElementById('btn-play-artist-tracks');
          if (btnPlayTracks) btnPlayTracks.click();
        }).catch(() => {});
      });
    }

    const btnView = card.querySelector('.btn-view-fav');
    if (btnView) {
      btnView.addEventListener('click', (e) => {
        e.stopPropagation();
        openArtistProfile(artistObj.name);
      });
    }

    const nameEl = card.querySelector('.fav-artist-name');
    if (nameEl) {
      nameEl.addEventListener('click', (e) => {
        e.stopPropagation();
        openArtistProfile(artistObj.name);
      });
    }

    if (forCarousel) {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.fav-artist-hover')) return;
        const row = document.getElementById('home-vibe-grid');
        const focusedIndex = (row && typeof row._focusedIndex === 'number') ? row._focusedIndex : 0;
        if (idx === focusedIndex) {
          openArtistProfile(artistObj.name);
        } else if (row) {
          app.fn.scrollCarouselTo(row, idx);
        }
      });
    } else {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.fav-artist-hover')) return;
        openArtistProfile(artistObj.name);
      });
    }

    return card;
  }

function renderM3Loader(container, size = 52) {
    if (!container) return;
    const dpr = window.devicePixelRatio || 1;
    container.innerHTML = `
      <div class="m3-loader-container" style="display:flex;justify-content:center;align-items:center;padding:48px 0;width:100%;">
        <canvas class="m3-spinner-canvas" width="${size * dpr}" height="${size * dpr}" style="width:${size}px;height:${size}px;"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.m3-spinner-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const shapes = window.AiluSpinnerShapes;
    if (!shapes || !shapes.list || shapes.list.length === 0) {
      container.innerHTML = `<div class="m3-loader-container" style="display:flex;justify-content:center;align-items:center;padding:48px 0;width:100%;"><svg class="g-spinner" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg></div>`;
      return;
    }

    let shapeIdx = 0;
    let stepStart = performance.now();
    const STEP_MS = 1200;

    function frame(now) {
      if (!canvas.isConnected) return;
      if (now - stepStart >= STEP_MS) {
        shapeIdx = (shapeIdx + 1) % shapes.list.length;
        stepStart = now;
      }
      const rot = ((now % 4000) / 4000) * Math.PI * 2;
      const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim() || '#a8c7fa';

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      shapes.drawShapeCentered(ctx, shapes.list[shapeIdx], cx, cy, size * dpr * 0.72, rot, primaryColor);

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

function ensureArtistTableHead(container) {
    if (!container || !container.parentElement) return;
    let tableHead = container.parentElement.querySelector(':scope > .artist-tracks-table-head');
    if (!tableHead) {
      tableHead = document.createElement('div');
      tableHead.className = 'sp-tracks-table-head artist-tracks-table-head';
      tableHead.innerHTML = `
        <span class="sp-th-num">#</span>
        <span></span>
        <span class="sp-th-title" data-i18n>Title</span>
        <span class="sp-th-album" data-i18n>Album</span>
        <span class="sp-th-plays" data-i18n-fixed title="Plays">▶</span>
        <span></span>
        <span class="sp-th-dur">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </span>
      `;
      container.parentElement.insertBefore(tableHead, container);
    }
  }

function renderArtistAlbumCards(container, albums, cleanName) {
    if (!container) return;
    if (!albums || albums.length === 0) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = albums.map(alb => {
      const sub = alb.year ? `${app.vars.escapeHtml(alb.artist || cleanName)} · ${app.vars.escapeHtml(alb.year)}` : app.vars.escapeHtml(alb.artist || cleanName);
      return `
        <div class="search-album-card" role="button" tabindex="0" title="${app.vars.escapeHtml(alb.title || '')}">
          <div class="search-album-cover-box">${alb.cover ? `<img class="search-album-cover" src="${app.vars.escapeHtml(alb.cover)}" alt="${app.vars.escapeHtml(alb.title || '')}" loading="lazy" onerror="this.style.display='none'" />` : '<div class="search-album-cover" style="display:flex;align-items:center;justify-content:center;background:var(--md-sys-color-surface-container-high);"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--md-sys-color-outline);"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>'}</div>
          <div class="search-album-info">
            <span class="search-album-title" title="${app.vars.escapeHtml(alb.title || '')}">${app.vars.escapeHtml(alb.title || '')}</span>
            <span class="search-album-sub" title="${sub}">${sub}</span>
          </div>
        </div>
      `;
    }).join('');

    const cards = container.querySelectorAll('.search-album-card');
    cards.forEach((card, idx) => {
      const alb = albums[idx];
      if (!alb) return;
      card.addEventListener('click', () => app.fn.openAlbum(alb));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          app.fn.openAlbum(alb);
        }
      });
    });
    app.fn.bindHorizontalWheel(container);
  }

function closeArtistCategory() {
    currentArtistCatType = null;
    const catDetail = document.getElementById('artist-category-detail');
    const mainContent = document.getElementById('artist-main-content');
    if (catDetail) catDetail.classList.add('hidden');
    if (mainContent) mainContent.classList.remove('hidden');
  }

function openArtistCategory(type, artistData) {
    const data = artistData || app.vars.state.currentArtistData;
    if (!data) return;
    const catDetail = document.getElementById('artist-category-detail');
    const mainContent = document.getElementById('artist-main-content');
    const catTitle = document.getElementById('artist-category-title');
    const catSub = document.getElementById('artist-category-sub');
    const catTracksList = document.getElementById('artist-cat-tracks-list');
    const catAlbumsGrid = document.getElementById('artist-cat-albums-grid');

    if (!catDetail || !mainContent) return;
    currentArtistCatType = type;

    mainContent.classList.add('hidden');
    catDetail.classList.remove('hidden');

    const cleanName = data.name || app.vars.state.currentArtist || 'Artist';
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';

    if (type === 'albums') {
      if (catTitle) catTitle.textContent = lang === 'ru' ? 'Альбомы' : (app.fn.t('Albums') || 'Albums');
      const validAlbums = (Array.isArray(data.albums) ? data.albums : [])
        .filter(a => a && a.title && a.artist && a.artist.toLowerCase().trim() === cleanName.toLowerCase().trim())
        .filter(a => (a.trackCount === undefined || a.trackCount === 0 || a.trackCount > 1) && a.recordType !== 'single');
      const albSuffix = lang === 'ru' ? 'альбомов' : 'albums';
      if (catSub) catSub.textContent = `${validAlbums.length} ${albSuffix} · ${cleanName}`;
      if (catTracksList) catTracksList.classList.add('hidden');
      if (catAlbumsGrid) {
        catAlbumsGrid.classList.remove('hidden');
        renderArtistAlbumCards(catAlbumsGrid, validAlbums, cleanName);
      }
    } else if (type === 'popular') {
      if (catTitle) catTitle.textContent = lang === 'ru' ? 'Популярные треки' : (app.fn.t('Popular songs') || 'Popular songs');
      const tracks = data.tracks || [];
      if (catSub) catSub.textContent = cleanName;
      if (catAlbumsGrid) catAlbumsGrid.classList.add('hidden');
      if (catTracksList) {
        catTracksList.classList.remove('hidden');
        ensureArtistTableHead(catTracksList);
        app.fn.renderTracks(catTracksList, tracks, 'artist');
      }
    } else {  
      if (catTitle) catTitle.textContent = lang === 'ru' ? 'Все треки' : (app.fn.t('All tracks') || 'All tracks');
      const tracks = data.tracks || [];
      const trkSuffix = lang === 'ru' ? 'треков' : 'tracks';
      if (catSub) catSub.textContent = `${tracks.length} ${trkSuffix} · ${cleanName}`;
      if (catAlbumsGrid) catAlbumsGrid.classList.add('hidden');
      if (catTracksList) {
        catTracksList.classList.remove('hidden');
        ensureArtistTableHead(catTracksList);
        app.fn.renderTracks(catTracksList, tracks, 'artist');
      }
    }

    const scrollParent = document.querySelector('.main-content');
    if (scrollParent) scrollParent.scrollTop = 0;
  }

function getArtistTrackPlaysCount(t) {
    if (!t) return 0;
    const cleanTitle = (t.title || '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/official\s*(music)?\s*video|official\s*audio|lyrics|hd|4k|remastered|visualizer/gi, '').trim().toLowerCase();
    const cleanArtist = (t.artist || '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/- topic|vevo|records|official/gi, '').trim().toLowerCase();
    const cached = Number(
      app.vars.globalPlayCountCache.get(cleanArtist + ':::' + cleanTitle) ||
      app.vars.globalPlayCountCache.get(((t.artist || '') + ':::' + (t.title || '')).toLowerCase().trim()) ||
      0
    );
    const direct = Number(t.playCount || t.plays || t.listeners || 0);
    const fromTxt = (t.playsText || t.listenersText) ? (parseInt(String(t.playsText || t.listenersText).replace(/[^\d]/g, ''), 10) || 0) : 0;
    return Math.max(cached, direct, fromTxt);
  }

function sortAndFilterArtistTracks(rawTracks, mode = artistSortMode, query = artistSearchQuery) {
    if (!Array.isArray(rawTracks)) return [];
    let list = [...rawTracks];
    const q = String(query || '').trim().toLowerCase();
    if (q) {
      list = list.filter(t =>
        (t.title && t.title.toLowerCase().includes(q)) ||
        (t.artist && t.artist.toLowerCase().includes(q)) ||
        (t.album && t.album.toLowerCase().includes(q))
      );
    }
    if (mode === 'title-asc') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (mode === 'duration-desc') {
      list.sort((a, b) => (Number(b.duration) || 0) - (Number(a.duration) || 0));
    } else if (mode === 'duration-asc') {
      list.sort((a, b) => (Number(a.duration) || 0) - (Number(b.duration) || 0));
    } else {
      list.sort((a, b) => getArtistTrackPlaysCount(b) - getArtistTrackPlaysCount(a));
    }
    return list;
  }

function refreshArtistTracksView() {
    const artistData = app.vars.state.currentArtistData;
    if (!artistData) return;
    const allTracks = artistData.tracks || [];
    const sortedAll = sortAndFilterArtistTracks(allTracks, artistSortMode, artistSearchQuery);
    const popularSorted = sortAndFilterArtistTracks(allTracks, 'popular', artistSearchQuery).slice(0, 5);

    const popularList = document.getElementById('artist-popular-tracks-list');
    if (popularList && allTracks.length > 0) {
      renderArtistPopularTracks(popularList, popularSorted);
    }
    const allTracksList = document.getElementById('artist-all-tracks-list');
    if (allTracksList && allTracks.length > 0) {
      app.fn.renderTracks(allTracksList, sortedAll, 'artist');
    }
    const catTracksList = document.getElementById('artist-cat-tracks-list');
    if (catTracksList && currentArtistCatType && currentArtistCatType !== 'albums') {
      app.fn.renderTracks(catTracksList, sortedAll, 'artist');
    }
  }

function ensureArtistSearchSortToolbar() {
    const mainContent = document.getElementById('artist-main-content');
    const secPopular = document.getElementById('artist-section-popular');
    if (!mainContent || !secPopular) return;
    let bar = document.getElementById('artist-tracks-toolbar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'artist-tracks-toolbar';
      bar.className = 'playlist-table-toolbar artist-tracks-toolbar';
      bar.style.cssText = 'padding: 8px 32px 0 32px; margin-bottom: 0; justify-content: flex-end; gap: 6px;';
      bar.innerHTML = `
        <button class="btn-icon-pill sp-quiet-icon-btn" id="btn-toggle-artist-search" type="button" title="Search in artist tracks" aria-label="Search in artist tracks">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </button>
        <div class="view-search-box" id="artist-search-box">
          <input type="text" id="artist-search-input" class="view-search-input" placeholder="${app.vars.escapeHtml(app.fn.t('Search in playlist...'))}" autocomplete="off">
        </div>
        <div class="m3-dropdown" id="artist-sort-dropdown" style="width: auto; flex-shrink: 0;">
          <button class="m3-dropdown-trigger sp-quiet-icon-btn" id="artist-sort-trigger" type="button" title="Sort" aria-label="Sort">
            <span class="m3-dropdown-label" id="artist-sort-label" style="display:none;">Popular</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="13" y2="6"/><line x1="4" y1="12" x2="11" y2="12"/><line x1="4" y1="18" x2="11" y2="18"/><polyline points="15 15 18 18 21 15"/><line x1="18" y1="6" x2="18" y2="18"/></svg>
          </button>
          <div class="m3-dropdown-menu" id="artist-sort-menu" style="right: 0; left: auto; width: 190px;">
            <button class="m3-dropdown-option selected" data-value="popular" type="button">${app.vars.escapeHtml(app.fn.t('Popular Songs'))}</button>
            <button class="m3-dropdown-option" data-value="title-asc" type="button">Title (A–Z)</button>
            <button class="m3-dropdown-option" data-value="duration-desc" type="button">Duration (longest)</button>
            <button class="m3-dropdown-option" data-value="duration-asc" type="button">Duration (shortest)</button>
          </div>
        </div>
      `;
      mainContent.insertBefore(bar, secPopular);

      const btnSearch = bar.querySelector('#btn-toggle-artist-search');
      const searchBox = bar.querySelector('#artist-search-box');
      const searchInput = bar.querySelector('#artist-search-input');
      const sortDropdown = bar.querySelector('#artist-sort-dropdown');
      const sortTrigger = bar.querySelector('#artist-sort-trigger');
      const sortMenu = bar.querySelector('#artist-sort-menu');

      if (btnSearch && searchBox && searchInput) {
        btnSearch.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpen = searchBox.classList.toggle('open');
          if (isOpen) {
            searchInput.focus();
          } else {
            searchInput.value = '';
            artistSearchQuery = '';
            refreshArtistTracksView();
          }
        });
        searchInput.addEventListener('input', () => {
          artistSearchQuery = searchInput.value;
          refreshArtistTracksView();
        });
        searchInput.addEventListener('blur', () => {
          if (!searchInput.value.trim()) searchBox.classList.remove('open');
        });
      }

      if (sortDropdown && sortTrigger && sortMenu) {
        sortTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          sortDropdown.classList.toggle('open');
        });
        document.addEventListener('click', () => sortDropdown.classList.remove('open'));
        sortMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          opt.addEventListener('click', (e) => {
            e.stopPropagation();
            artistSortMode = opt.dataset.value || 'popular';
            sortMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.toggle('selected', o === opt));
            sortDropdown.classList.remove('open');
            refreshArtistTracksView();
          });
        });
      }
    }
  }

function renderArtistPopularTracks(container, tracks) {
    if (!container) return;
    container.innerHTML = '';
    if (!tracks || tracks.length === 0) return;
    const sorted = [...tracks].sort((a, b) => getArtistTrackPlaysCount(b) - getArtistTrackPlaysCount(a));
    const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
    const fragment = document.createDocumentFragment();
    for (let idx = 0; idx < sorted.length; idx++) {
      const row = app.fn.createTrackRow(sorted[idx], idx, currentCanonicalId, 'artist', sorted, container);
      row.style.setProperty('--row-idx', String(idx));
      fragment.appendChild(row);
    }
    container.appendChild(fragment);
    app.fn.highlightPlayingRow();
    if (typeof app.fn.refreshOverflowFades === 'function') app.fn.refreshOverflowFades(container);
  }

function applyArtistDataToUI(artistData, cleanName, myArtistToken) {
    if (app.vars.state.artistLoadToken !== myArtistToken) return;
    app.vars.state.currentArtistData = artistData;

    const hero = document.getElementById('artist-hero');
    const btnBioModal = document.getElementById('btn-artist-bio-modal');
    const btnFollow = document.getElementById('btn-artist-follow');
    const btnBlock = document.getElementById('btn-artist-block');

    if (app.vars.el.artistProfileName) app.vars.el.artistProfileName.textContent = artistData.name || cleanName;

     
    if (btnFollow) {
      const isFollowed = app.fn.isArtistFollowed(cleanName);
      btnFollow.classList.toggle('active', isFollowed);
      btnFollow.classList.toggle('following', isFollowed);
      btnFollow.innerHTML = isFollowed
        ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>'
        : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>';
      btnFollow.title = isFollowed ? 'Following' : 'Follow';
      btnFollow.setAttribute('aria-label', isFollowed ? 'Following' : 'Follow');
      btnFollow.onclick = () => {
        const meta = {
          avatar: (artistData && (artistData.avatar || artistData.banner)) || '',
          fans: (artistData && (artistData.fans || artistData.nb_fan)) || 0
        };
        const nowFollowed = toggleFollowArtist(cleanName, meta);
        btnFollow.classList.toggle('active', nowFollowed);
        btnFollow.classList.toggle('following', nowFollowed);
        btnFollow.innerHTML = nowFollowed
          ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>'
          : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>';
        btnFollow.title = nowFollowed ? 'Following' : 'Follow';
        btnFollow.setAttribute('aria-label', nowFollowed ? 'Following' : 'Follow');
        app.vars.showToast(nowFollowed ? `Following ${cleanName}` : `Unfollowed ${cleanName}`, 'info');
      };
    }

     
    if (btnBlock) {
      const isBlocked = app.fn.isArtistBlocked(cleanName);
      btnBlock.classList.toggle('active', isBlocked);
      btnBlock.classList.toggle('blocked', isBlocked);
      btnBlock.title = isBlocked ? 'Blocked' : 'Block artist';
      btnBlock.setAttribute('aria-label', isBlocked ? 'Blocked' : 'Block artist');
      btnBlock.onclick = () => {
        const nowBlocked = app.fn.toggleBlockArtist(cleanName);
        btnBlock.classList.toggle('active', nowBlocked);
        btnBlock.classList.toggle('blocked', nowBlocked);
        btnBlock.title = nowBlocked ? 'Blocked' : 'Block artist';
        btnBlock.setAttribute('aria-label', nowBlocked ? 'Blocked' : 'Block artist');
      };
    }

     
    const bioCacheKey = cleanName.toLowerCase();
    const rawBio = (artistData && artistData.bio) ? artistData.bio : '';
    const cleanBio = rawBio.replace(/<[^>]*>/g, '').trim();
    if (cleanBio) {
      app.vars.artistBioCache.set(bioCacheKey, cleanBio);
      app.fn.boundMap(app.vars.artistBioCache, 20);
      if (app.vars.el.artistProfileBio) app.vars.el.artistProfileBio.textContent = cleanBio;
      if (btnBioModal) btnBioModal.classList.remove('hidden');
    } else {
      app.vars.artistBioCache.set(bioCacheKey, '');
      app.fn.boundMap(app.vars.artistBioCache, 20);
      if (app.vars.el.artistProfileBio) {
        app.vars.el.artistProfileBio.textContent = '';
        app.vars.el.artistProfileBio.classList.remove('fade-end');
      }
      if (btnBioModal) btnBioModal.classList.add('hidden');
    }

     
    if (app.vars.el.artistVerifiedBadge) app.vars.el.artistVerifiedBadge.classList.toggle('hidden', !artistData.isVerified);

     
    const fans = artistData.fans || artistData.nb_fan || 0;
    let numListeners = 0;
    if (artistData.monthlyListeners) {
      const digits = String(artistData.monthlyListeners).replace(/[^\d]/g, '');
      if (digits) numListeners = parseInt(digits, 10);
    }
    if (!numListeners) numListeners = Number(fans || 0);
    if (app.vars.el.artistFansLine) {
      if (numListeners > 0) {
        const lang = localStorage.getItem('ailu_ui_lang') || 'en';
        const formattedCount = app.fn.formatCount(numListeners);
        const isMonthly = Boolean(artistData.monthlyListeners);
        const suffix = lang === 'ru'
          ? (isMonthly ? 'слушателей в месяц' : 'слушателей')
          : (isMonthly ? 'monthly listeners' : 'listeners');
        app.vars.el.artistFansLine.textContent = `${formattedCount} ${suffix}`;
        app.vars.el.artistFansLine.style.display = 'block';
      } else {
        app.vars.el.artistFansLine.textContent = '';
        app.vars.el.artistFansLine.style.display = 'none';
      }
    }

     
    const rawBanners = Array.isArray(artistData.banners) && artistData.banners.length > 0
      ? artistData.banners
      : [artistData.banner || artistData.avatar].filter(Boolean);
    const banners = [];
    const seenNorm = new Set();
    for (const u of rawBanners) {
      const s = String(u || '').trim();
      if (!s) continue;
      const key = s.split('?')[0].toLowerCase();
      if (seenNorm.has(key)) continue;
      seenNorm.add(key);
      banners.push(s);
    }
    const avatar = artistData.avatar || '';

    if (hero) {
      hero.querySelectorAll('.artist-banner-carousel, .artist-banner-controls, .artist-banner-dots, .artist-banner-nav').forEach(n => n.remove());
    }

    const updateAccentFromBanner = (bannerUrl) => {
      if (!bannerUrl) return;
      if (typeof app.fn.getCoverBaseColor === 'function') {
        app.fn.getCoverBaseColor(bannerUrl).then(info => {
          const isLight = info && info.lum > 0.6;
          if (hero) {
            hero.style.setProperty('--artist-fg', isLight ? '#121214' : '#ffffff');
            hero.style.setProperty('--artist-fg-bg', isLight ? '#ffffff' : '#000000');
          }
        }).catch(() => {});
      }
      if (typeof app.fn.getCoverDominantColors === 'function') {
        app.fn.getCoverDominantColors(bannerUrl).then(([domColor]) => {
          if (app.vars.state.currentView === 'artist' && hero) {
            const c = domColor || 'var(--md-sys-color-primary-container)';
            hero.style.setProperty('--artist-accent-color', c);
            document.documentElement.style.setProperty('--artist-accent-color', c);
          }
        }).catch(() => {});
      }
    };

    if (banners.length > 1 && hero) {
      if (app.vars.el.artistHeroImg) app.vars.el.artistHeroImg.style.display = 'none';

      const carouselEl = document.createElement('div');
      carouselEl.className = 'artist-banner-carousel';
      carouselEl.innerHTML = `
        <div class="artist-banner-track">
          ${banners.map(u => `<img class="artist-banner-slide" src="${app.vars.escapeHtml(u)}" alt="" draggable="false" />`).join('')}
        </div>
        <div class="artist-banner-controls">
          <button type="button" class="artist-banner-nav prev" aria-label="Previous photo">&lsaquo;</button>
          <div class="artist-banner-dots">
            ${banners.map((_, i) => `<span class="artist-banner-dot ${i === 0 ? 'active' : ''}" data-idx="${i}"></span>`).join('')}
          </div>
          <button type="button" class="artist-banner-nav next" aria-label="Next photo">&rsaquo;</button>
        </div>
      `;
      hero.insertBefore(carouselEl, hero.firstChild);

      const trackEl = carouselEl.querySelector('.artist-banner-track');
      const dots = carouselEl.querySelectorAll('.artist-banner-dot');
      let curIdx = 0;

      const goToSlide = (idx) => {
        curIdx = (idx + banners.length) % banners.length;
        if (trackEl) trackEl.style.transform = `translate3d(-${curIdx * 100}%, 0, 0)`;
        dots.forEach((d, i) => d.classList.toggle('active', i === curIdx));
        updateAccentFromBanner(banners[curIdx]);
      };

      carouselEl.querySelector('.artist-banner-nav.prev')?.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide(curIdx - 1);
      });
      carouselEl.querySelector('.artist-banner-nav.next')?.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide(curIdx + 1);
      });
      dots.forEach((dot) => {
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          const target = parseInt(dot.dataset.idx || dot.dataset.index, 10);
          if (!Number.isNaN(target)) goToSlide(target);
        });
      });

      let pStartX = 0;
      let pStartY = 0;
      let isPointerDown = false;
      hero.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.btn-back-artist, .artist-action-buttons, .artist-banner-controls, .artist-banner-nav, .artist-banner-dots')) return;
        isPointerDown = true;
        pStartX = e.clientX;
        pStartY = e.clientY;
      });
      hero.addEventListener('pointerup', (e) => {
        if (!isPointerDown) return;
        isPointerDown = false;
        const diffX = e.clientX - pStartX;
        const diffY = e.clientY - pStartY;
        if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY)) {
          if (diffX < 0) goToSlide(curIdx + 1);
          else goToSlide(curIdx - 1);
        }
      });
      hero.addEventListener('pointercancel', () => { isPointerDown = false; });

      updateAccentFromBanner(banners[0]);
    } else {
      const banner = banners[0] || '';
      if (app.vars.el.artistHeroImg) {
        if (banner) {
          app.vars.el.artistHeroImg.style.opacity = '0';
          app.vars.el.artistHeroImg.style.display = 'block';
          app.vars.el.artistHeroImg.onload = () => {
            if (app.vars.state.artistLoadToken === myArtistToken) app.vars.el.artistHeroImg.style.opacity = '1';
          };
          app.vars.el.artistHeroImg.onerror = () => {
            if (app.vars.state.artistLoadToken !== myArtistToken) return;
            if (avatar && app.vars.el.artistHeroImg.src !== avatar) {
              app.vars.el.artistHeroImg.src = avatar;
            } else {
              app.vars.el.artistHeroImg.style.display = 'none';
            }
          };
          app.vars.el.artistHeroImg.src = banner;
        } else {
          app.vars.el.artistHeroImg.onload = null;
          app.vars.el.artistHeroImg.onerror = null;
          app.vars.el.artistHeroImg.removeAttribute('src');
          app.vars.el.artistHeroImg.style.opacity = '0';
          app.vars.el.artistHeroImg.style.display = 'none';
        }
      }
      if (banner || avatar) {
        updateAccentFromBanner(banner || avatar);
      } else if (hero) {
        hero.style.setProperty('--artist-accent-color', 'var(--md-sys-color-primary-container)');
      }
    }

     
    const lower = cleanName.toLowerCase();
    const metaCache = app.fn.safeJson('ailu_artist_meta_cache', {});
    metaCache[lower] = {
      avatar: artistData.avatar || artistData.banner || (metaCache[lower] && metaCache[lower].avatar) || '',
      fans: artistData.fans || artistData.nb_fan || (metaCache[lower] && metaCache[lower].fans) || 0,
      plays: (metaCache[lower] && metaCache[lower].plays) || 0
    };
    localStorage.setItem('ailu_artist_meta_cache', JSON.stringify(metaCache));

    const allTracks = artistData.tracks || [];
    app.vars.state.artistTracks = allTracks;

    const validAlbums = (Array.isArray(artistData.albums) ? artistData.albums : [])
      .filter(a => a && a.title && a.artist && a.artist.toLowerCase().trim() === cleanName.toLowerCase().trim())
      .filter(a => (a.trackCount === undefined || a.trackCount === 0 || a.trackCount > 1) && a.recordType !== 'single');

    ensureArtistSearchSortToolbar();
    allTracks.sort((a, b) => getArtistTrackPlaysCount(b) - getArtistTrackPlaysCount(a));

     
    const secPopular = document.getElementById('artist-section-popular');
    const popularList = document.getElementById('artist-popular-tracks-list');
    const topTracks = sortAndFilterArtistTracks(allTracks, 'popular', artistSearchQuery).slice(0, 5);

    if (popularList) {
      if (allTracks.length === 0 && validAlbums.length === 0) {
        if (secPopular) secPopular.style.display = '';
        popularList.innerHTML = `<div class="m3-search-error-box" style="margin: 20px 32px;"><div class="m3-search-error-title">${app.vars.escapeHtml(app.fn.t('No official releases found for this artist'))}</div></div>`;
      } else if (topTracks.length === 0) {
        if (secPopular) secPopular.style.display = 'none';
        popularList.innerHTML = '';
      } else {
        if (secPopular) secPopular.style.display = '';
        ensureArtistTableHead(popularList);
        renderArtistPopularTracks(popularList, topTracks);
        if (typeof app.fn.prefetchVisibleTracks === 'function' && topTracks.length > 0) {
          app.fn.prefetchVisibleTracks(topTracks.slice(0, 3));
        }
      }
    }

     
    const secAlbums = document.getElementById('artist-section-albums');
    const albumsShelf = document.getElementById('artist-albums-shelf');
    if (albumsShelf) {
      if (validAlbums.length === 0) {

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
        app.fn.renderTracks(allTracksList, allTracks, 'artist');
      }
    }
  }

async function openArtistProfile(artistName, hintTrack = null) {
    if (!artistName || !artistName.trim()) return;
    const cleanName = artistName.replace(/ - Topic|VEVO|Official|Records/gi, '').trim();
    if (app.vars.state.currentView === 'artist' && app.vars.state.currentArtist === cleanName && app.vars.state.currentArtistData && !hintTrack) {
      return;
    }
    app.fn.prefetchArtistPlayCounts(cleanName);

    app.vars.state.artistLoadToken = (app.vars.state.artistLoadToken || 0) + 1;
    const myArtistToken = app.vars.state.artistLoadToken;

    app.vars.state.currentArtist = cleanName;
    app.vars.state.previousView = app.vars.state.currentView;
    app.fn.switchView('artist');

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

    if (app.vars.el.artistProfileName) app.vars.el.artistProfileName.textContent = cleanName;
    if (app.vars.el.artistProfileBio) {
      app.vars.el.artistProfileBio.textContent = '';
      app.vars.el.artistProfileBio.classList.remove('fade-end');
    }
    if (app.vars.el.artistTracksCount) app.vars.el.artistTracksCount.textContent = 'Searching...';
    if (app.vars.el.artistHeroImg) {
      app.vars.el.artistHeroImg.onload = null;
      app.vars.el.artistHeroImg.onerror = null;
      app.vars.el.artistHeroImg.removeAttribute('src');
      app.vars.el.artistHeroImg.style.opacity = '0';
      app.vars.el.artistHeroImg.style.display = 'none';
    }
    if (app.vars.el.artistFansLine) {
      app.vars.el.artistFansLine.textContent = '';
      app.vars.el.artistFansLine.style.display = 'none';
    }
    if (app.vars.el.artistVerifiedBadge) app.vars.el.artistVerifiedBadge.classList.add('hidden');

     
    const hdrPopular = document.getElementById('artist-hdr-popular');
    const btnMorePopular = document.getElementById('btn-more-popular');
    const hdrAlbums = document.getElementById('artist-hdr-albums');
    const btnMoreAlbums = document.getElementById('btn-more-albums');
    const hdrAllTracks = document.getElementById('artist-hdr-all-tracks');
    const btnMoreAllTracks = document.getElementById('btn-more-all-tracks');

    const onOpenPopular = () => openArtistCategory('popular', app.vars.state.currentArtistData);
    const onOpenAlbums = () => openArtistCategory('albums', app.vars.state.currentArtistData);
    const onOpenAllTracks = () => openArtistCategory('all-tracks', app.vars.state.currentArtistData);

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
      const matched = (app.vars.state.currentTrack && app.vars.state.currentTrack.artist && app.vars.state.currentTrack.artist.toLowerCase().includes(normTargetArtist) ? app.vars.state.currentTrack : null)
        || findArtistHintTrack(app.vars.state.searchResults)
        || findArtistHintTrack(app.vars.state.history)
        || findArtistHintTrack(app.vars.state.favorites);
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
      if (popularList) app.fn.renderM3SearchLoader(popularList, 64);

      const secAlb = document.getElementById('artist-section-albums');
      if (secAlb) secAlb.style.display = '';
      if (albumsShelf) renderM3Loader(albumsShelf);

      const secAll = document.getElementById('artist-section-all-tracks');
      if (secAll) secAll.style.display = '';
      if (allTracksList) app.fn.renderM3SearchLoader(allTracksList, 64);
    }

     
    const bioController = new AbortController();
    const bioTimeout = setTimeout(() => bioController.abort(), 9000);

    try {
      const hint = resolvedHint;
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/artist?name=${encodeURIComponent(cleanName)}&hintTrack=${encodeURIComponent(hint)}`, { signal: bioController.signal });
      clearTimeout(bioTimeout);
      const data = await res.json();
      if (app.vars.state.artistLoadToken !== myArtistToken) return;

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
          app.vars.state.currentArtistData = data.artist;
          return;
        }
      }

      applyArtistDataToUI(data.artist, cleanName, myArtistToken);

      if (currentArtistCatType) {
        openArtistCategory(currentArtistCatType, data.artist);
      }
    } catch (e) {
      clearTimeout(bioTimeout);
      if (app.vars.state.artistLoadToken !== myArtistToken) return;
      if (!hasRenderedFromCache) {
        console.warn('Artist load error:', e);
        if (app.vars.el.artistHeroImg) {
          app.vars.el.artistHeroImg.onload = null;
          app.vars.el.artistHeroImg.onerror = null;
          app.vars.el.artistHeroImg.removeAttribute('src');
          app.vars.el.artistHeroImg.style.opacity = '0';
          app.vars.el.artistHeroImg.style.display = 'none';
        }
        if (hero) hero.style.setProperty('--artist-accent-color', 'var(--md-sys-color-primary-container)');
        if (popularList) {
          popularList.innerHTML = `<div class="m3-search-error-box" style="margin: 20px 32px;"><div class="m3-search-error-title">${app.vars.escapeHtml(app.fn.t('No official releases found for this artist'))}</div></div>`;
        }
        if (albumsShelf) albumsShelf.innerHTML = '';
        if (allTracksList) allTracksList.innerHTML = '';
      }
    }
  }

export function register() {
  app.fn.toggleFollowArtist = toggleFollowArtist;
  app.fn.fetchFavArtistMeta = fetchFavArtistMeta;
  app.fn.buildFavArtistCircleCard = buildFavArtistCircleCard;
  app.fn.getArtistTrackPlaysCount = getArtistTrackPlaysCount;
  app.fn.openArtistProfile = openArtistProfile;
}

export async function init() {
currentArtistCatType = null;
artistSearchQuery = '';
artistSortMode = 'popular';
const btnArtistBioMore = document.getElementById('btn-artist-bio-modal') || document.getElementById('btn-artist-bio-more');
const artistBioModal = document.getElementById('artist-bio-modal');
const btnCloseArtistBio = document.getElementById('btn-close-artist-bio');
if (btnArtistBioMore) {
    btnArtistBioMore.addEventListener('click', () => {
      const modalTitle = document.getElementById('artist-bio-modal-title');
      const modalBody = document.getElementById('artist-bio-modal-body');
      if (modalTitle) modalTitle.textContent = app.vars.state.currentArtistData?.name || app.vars.el.artistProfileName?.textContent || 'Artist';
      if (modalBody) modalBody.textContent = (app.vars.el.artistProfileBio ? app.vars.el.artistProfileBio.textContent : '');
      if (artistBioModal) app.fn.openModal(artistBioModal);
    });
  }
if (btnCloseArtistBio) {
    btnCloseArtistBio.addEventListener('click', () => {
      if (artistBioModal) app.fn.closeModal(artistBioModal);
    });
  }
if (artistBioModal) {
    artistBioModal.addEventListener('click', (e) => {
      if (e.target === artistBioModal) app.fn.closeModal(artistBioModal);
    });
  }
if (app.vars.el.btnBackArtist) {
    app.vars.el.btnBackArtist.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const catDetail = document.getElementById('artist-category-detail');
      if (catDetail && !catDetail.classList.contains('hidden')) {
        closeArtistCategory();
        return;
      }
      const target = (app.vars.state.previousView && app.vars.state.previousView !== 'artist') ? app.vars.state.previousView : 'discover';
      app.fn.switchView(target);
    };
  }
if (app.vars.el.btnBackAlbum) {
    app.vars.el.btnBackAlbum.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const target = (app.vars.state.previousView && app.vars.state.previousView !== 'album') ? app.vars.state.previousView : 'discover';
      app.fn.switchView(target);
    };
  }
if (app.vars.el.playbarArtist) {
    app.vars.el.playbarArtist.addEventListener('click', (e) => {
      e.stopPropagation();
      if (app.vars.state.currentTrack && app.vars.state.currentTrack.platform !== 'local') openArtistProfile(app.vars.state.currentTrack.artist);
    });
  }
if (app.vars.el.rightPanelArtist) {
    app.vars.el.rightPanelArtist.addEventListener('click', (e) => {
      e.stopPropagation();
      if (app.vars.state.currentTrack && app.vars.state.currentTrack.platform !== 'local') openArtistProfile(app.vars.state.currentTrack.artist);
    });
  }
const btnRpSaveTrack = document.getElementById('btn-rp-save-track');
if (btnRpSaveTrack) {
    btnRpSaveTrack.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!app.vars.state.currentTrack) return;
      const inFav = (app.vars.state.favorites || []).some(f => app.fn.isSameTrack(f, app.vars.state.currentTrack));
      const inPl = (app.vars.state.playlists || []).some(p => (p.tracks || []).some(t => app.fn.isSameTrack(t, app.vars.state.currentTrack)));
      if (!inFav && !inPl) {
        app.fn.toggleFavoriteTrack(app.vars.state.currentTrack);
      }
      app.fn.openAddToPlaylistModal(app.vars.state.currentTrack);
      app.fn.updateRpSaveButton();
    });
  }
app.vars.TRACK_SORT_KEYS = { favorites: 'ailu_favorites_sort', playlist: 'ailu_playlist_sort' };
app.vars.PINNED_TRACKS_KEY = 'ailu_pinned_tracks';
const btnToggleFavoritesSearch = document.getElementById('btn-toggle-favorites-search');
const favoritesSearchBox = document.getElementById('favorites-search-box');
if (btnToggleFavoritesSearch && favoritesSearchBox) {
    btnToggleFavoritesSearch.addEventListener('click', () => {
      const isOpen = favoritesSearchBox.classList.toggle('open');
      if (isOpen) {
        if (app.vars.el.favoritesSearchInput) app.vars.el.favoritesSearchInput.focus();
      } else {
        if (app.vars.el.favoritesSearchInput) {
          app.vars.el.favoritesSearchInput.value = '';
          app.fn.renderFavoritesView();
        }
      }
    });
  }
if (app.vars.el.favoritesSearchInput) {
    let favSearchDebounce = null;
    app.vars.el.favoritesSearchInput.addEventListener('input', () => {
      if (favSearchDebounce) clearTimeout(favSearchDebounce);
      favSearchDebounce = setTimeout(() => {
        favSearchDebounce = null;
        app.fn.renderFavoritesView();
      }, 80);
    });
    if (favoritesSearchBox) {
      app.vars.el.favoritesSearchInput.addEventListener('blur', () => {
        if (!app.vars.el.favoritesSearchInput.value.trim()) {
          favoritesSearchBox.classList.remove('open');
        }
      });
    }
  }
if (app.vars.el.favoritesSort) {
    app.vars.el.favoritesSort.addEventListener('change', () => {
      app.fn.setTrackSortMode('favorites', app.vars.el.favoritesSort.value);
      app.fn.renderFavoritesView();
    });
    app.fn.setupSortDropdown('favorites-sort-dropdown', 'favorites-sort-trigger', 'favorites-sort-menu', 'favorites-sort-label', app.vars.el.favoritesSort);
  }
app.vars.favoritesRecsCached = null;
app.vars.isAddingFavRec = false;
const btnRefreshFavoritesRecs = document.getElementById('btn-refresh-favorites-recs');
if (btnRefreshFavoritesRecs) {
    btnRefreshFavoritesRecs.addEventListener('click', () => {
      app.fn.loadFavoritesRecommendations(true);
    });
  }
const btnPlayFavorites = document.getElementById('btn-play-favorites');
if (btnPlayFavorites) {
    btnPlayFavorites.addEventListener('click', () => {
      if (!app.vars.state.favorites || !app.vars.state.favorites.length) return;
      const list = app.fn.sortTracksFor('favorites', app.vars.state.favorites);
      app.vars.state.isRadioQueue = false;
      app.vars.state.queueHistory = [];
      if (app.vars.state.isShuffle) {
        app.vars.state.isShuffle = false;
        localStorage.setItem('ailu_shuffle', '0');
        if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.remove('active');
      }
      app.fn.playTrack(list[0], list, 0, 'favorites');
    });
  }
const btnShuffleFavorites = document.getElementById('btn-shuffle-favorites');
if (btnShuffleFavorites) {
    btnShuffleFavorites.addEventListener('click', () => {
      if (!app.vars.state.favorites || !app.vars.state.favorites.length) return;
      const list = app.fn.sortTracksFor('favorites', app.vars.state.favorites);
      const shuffled = [...list];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      app.vars.state.isRadioQueue = false;
      app.vars.state.queueHistory = [];
      if (!app.vars.state.isShuffle) {
        app.vars.state.isShuffle = true;
        localStorage.setItem('ailu_shuffle', '1');
        if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.add('active');
      }
      app.fn.playTrack(shuffled[0], shuffled, 0, 'favorites');
    });
  }
window.openFavoritesInAppMenu = app.fn.openFavoritesInAppMenu;
const btnFavoritesMore = document.getElementById('btn-favorites-more');
if (btnFavoritesMore) {
    btnFavoritesMore.addEventListener('click', (e) => {
      app.fn.openFavoritesInAppMenu(e);
    });
  }
const favoritesPlaylistHeader = document.getElementById('favorites-playlist-header');
if (favoritesPlaylistHeader) {
    favoritesPlaylistHeader.addEventListener('contextmenu', (e) => {
      app.fn.openFavoritesInAppMenu(e);
    });
  }
const btnDownloadFavorites = document.getElementById('btn-download-favorites');
if (btnDownloadFavorites) {
    btnDownloadFavorites.addEventListener('click', () => {
      app.fn.openDownloadAllModal({ name: 'Liked Songs', tracks: app.vars.state.favorites });
    });
  }
}
