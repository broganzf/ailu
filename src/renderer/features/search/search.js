import { app } from '../../runtime/app-context.js';

// Module-private state
let SEARCH_HISTORY_KEY;
let SEARCH_STREAM_PREFETCH_LIMIT;
let STREAM_PREFETCH_MAX;
let VERIFIED_CHECK_SVG;
let cachedSpinners;
let prefetchedTrackKeys;
let streamPrefetchActive;
let streamPrefetchQueue;

function openTrackAlbum(track, albumName) {
    if (!track) return;
    const name = (albumName || track.album || track.albumTitle || '').trim();
    if (!name) return;

    if (track.platform === 'local' || String(track.id || '').startsWith('local_')) {
      const localTracks = Array.isArray(app.vars.state.localTracks) ? app.vars.state.localTracks : [];
      const matchingLocal = localTracks.filter(t => (t.album || '').trim().toLowerCase() === name.toLowerCase());
      if (matchingLocal.length > 0) {
        const sorted = [...matchingLocal].sort((a, b) => (a.trackNumber || a.no || 0) - (b.trackNumber || b.no || 0));
        app.fn.openAlbum({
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

    if (typeof app.fn.getSavedAlbums === 'function') {
      const saved = app.fn.getSavedAlbums();
      if (Array.isArray(saved)) {
        const match = saved.find(a => (a.title && a.title.toLowerCase() === name.toLowerCase()) && (!track.artist || !a.artist || a.artist.toLowerCase() === track.artist.toLowerCase()));
        if (match && match.id) {
          app.fn.openAlbum(match);
          return;
        }
      }
    }

    const albId = track.albumId || track.album_id || ('alb_' + encodeURIComponent((name + '_' + (track.artist || '')).trim()));
    app.fn.openAlbum({
      id: albId,
      title: name,
      artist: track.artist || '',
      cover: track.thumbnail || track.cover || '',
      type: 'Album'
    });
  }

function updateRowFade(row) {
    
    
    
    return;
  }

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

function attachAllHorizontalScroll(root = document) {
    const selector = '.sp-row, .search-albums-row, .search-playlists-row, .fav-artists-row, #sp-made, #sp-quick, #sp-trend, #sp-artists, #saved-albums-grid, #artist-albums-grid, #artist-albums-shelf, .artist-albums-shelf, #search-albums-container .search-albums-row, #search-playlists-container .search-playlists-row';
    (root || document).querySelectorAll(selector).forEach(bindHorizontalWheel);
  }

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
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/albums/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (app.vars.state.searchToken !== token) return;
      if (!data || !data.success || !Array.isArray(data.albums) || data.albums.length === 0) {
        container.innerHTML = '';
        return;
      }

      const albums = data.albums;
      if (app.vars.state._activeSearchCtx && app.vars.state._activeSearchCtx.token === token) {
        app.vars.state._activeSearchCtx.albums = albums;
        if (typeof window.updateSmartTopResult === 'function') window.updateSmartTopResult(token);
      }
      container.innerHTML = `
        <div class="search-albums-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Albums') : 'Albums'}</h3>
          </div>
          <div class="search-albums-row">
            ${albums.map(album => {
              const sub = album.year ? `${app.vars.escapeHtml(album.artist)} · ${app.vars.escapeHtml(album.year)}` : app.vars.escapeHtml(album.artist || '');
              return `
                <div class="search-album-card" role="button" tabindex="0">
                  ${album.cover ? `<img class="search-album-cover" src="${app.vars.escapeHtml(album.cover)}" alt="${app.vars.escapeHtml(album.title)}" loading="lazy" onerror="this.style.display='none'" />` : '<div class="search-album-cover" style="display:flex;align-items:center;justify-content:center;background:var(--md-sys-color-surface-container-high);"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--md-sys-color-outline);"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>'}
                  <div class="search-album-info">
                    <span class="search-album-title" title="${app.vars.escapeHtml(album.title)}">${app.vars.escapeHtml(album.title)}</span>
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
        card.addEventListener('click', () => app.fn.openAlbum(album));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            app.fn.openAlbum(album);
          }
        });
      });
      if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter(app.vars.currentSearchFilter);
    } catch (e) {
      if (app.vars.state.searchToken === token && container) {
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
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/playlists/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (app.vars.state.searchToken !== token) return;
      if (!data || !data.success || !Array.isArray(data.playlists) || data.playlists.length === 0) {
        container.innerHTML = '';
        return;
      }

      const playlists = data.playlists;
      container.innerHTML = `
        <div class="search-albums-section search-playlists-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Playlists') : 'Playlists'}</h3>
          </div>
          <div class="search-albums-row search-playlists-row">
            ${playlists.map((pl, idx) => {
              const sub = pl.author ? `By ${app.vars.escapeHtml(pl.author)}` : (pl.trackCount ? `${pl.trackCount} songs` : 'Playlist');
              const isSaved = Array.isArray(app.vars.state.playlists) && app.vars.state.playlists.some(p => (pl.url && p.syncUrl === pl.url) || (p.name && p.name.toLowerCase() === (pl.title || '').toLowerCase() && p.tracks && p.tracks.length > 0));
              const addTitle = isSaved ? (typeof app.fn.t === 'function' ? app.fn.t('Added to library') : 'Added to library') : (typeof app.fn.t === 'function' ? app.fn.t('Add to library') : 'Add to library');
              return `
                <div class="search-album-card search-playlist-card" role="button" tabindex="0">
                  <div class="search-playlist-cover-wrap">
                    ${pl.cover ? `<img class="search-album-cover" src="${app.vars.escapeHtml(pl.cover)}" alt="${app.vars.escapeHtml(pl.title)}" loading="lazy" onerror="this.style.display='none'" />` : '<div class="search-album-cover" style="display:flex;align-items:center;justify-content:center;background:var(--md-sys-color-surface-container-high);"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--md-sys-color-outline);"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>'}
                    <button class="search-playlist-add-btn${isSaved ? ' saved' : ''}" type="button" title="${app.vars.escapeHtml(addTitle)}" aria-label="${app.vars.escapeHtml(addTitle)}">
                      ${isSaved ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>'}
                    </button>
                  </div>
                  <div class="search-album-info">
                    <span class="search-album-title" title="${app.vars.escapeHtml(pl.title)}">${app.vars.escapeHtml(pl.title)}</span>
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
            addBtn.innerHTML = `<svg class="m3-btn-shape-spinner" viewBox="-180 -180 360 360" width="18" height="18"><path fill="currentColor" d="${app.vars.DEFAULT_SPINNER_SHAPE_PATH}"/></svg>`;
            try {
              app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Adding playlist to library...') : 'Adding playlist to library...');
              const pRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/playlist-import?url=${encodeURIComponent(pl.url)}`);
              const pData = await pRes.json();
              if (pData && pData.success && Array.isArray(pData.tracks) && pData.tracks.length > 0) {
                app.fn.createPlaylist(pData.name || pl.title || 'Playlist', pData.tracks, pData.cover || pl.cover || '', {
                  syncEnabled: false,
                  importedPlatform: 'spotify',
                  importedAt: Date.now(),
                  skipOpen: true
                });
                addBtn.classList.add('saved');
                addBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
                const doneTitle = typeof app.fn.t === 'function' ? app.fn.t('Added to library') : 'Added to library';
                addBtn.title = doneTitle;
                addBtn.setAttribute('aria-label', doneTitle);
                app.vars.showToast((typeof app.fn.t === 'function' ? app.fn.t('Playlist added to your library') : 'Playlist added to your library') + ` (${pData.tracks.length} tracks)`);
              } else {
                addBtn.disabled = false;
                addBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
                app.vars.showToast(pData?.error || 'Could not import playlist');
              }
            } catch (err) {
              addBtn.disabled = false;
              addBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
              app.vars.showToast('Failed to import playlist');
            }
          });
        }

        const clickHandler = async () => {
          try {
            app.vars.showToast('Loading playlist...');
            const pRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/playlist-import?url=${encodeURIComponent(pl.url)}`);
            const pData = await pRes.json();
            if (pData && pData.success && Array.isArray(pData.tracks) && pData.tracks.length > 0) {
              app.fn.openAlbum({
                id: pl.id,
                title: pl.title,
                artist: pl.author || 'Public Playlist',
                cover: pl.cover || pData.cover || '',
                trackCount: pData.tracks.length,
                tracks: pData.tracks,
                type: 'Playlist'
              });
            } else {
              app.vars.showToast(pData?.error || 'Could not load playlist');
            }
          } catch (err) {
            app.vars.showToast('Failed to open playlist');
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
      if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter(app.vars.currentSearchFilter);
    } catch (e) {
      if (app.vars.state.searchToken === token && container) {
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
            <path d="${app.vars.DEFAULT_SPINNER_SHAPE_PATH}" />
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
      return app.vars.DEFAULT_SPINNER_SHAPE_PATH;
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

function startButtonShapeSpinners() {
     
     
    refreshCachedSpinners();
  }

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
        <div class="m3-search-error-detail">${app.vars.escapeHtml(cleanErr)}</div>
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
        const fullReport = `Search Error: ${cleanErr}\nQuery: ${app.vars.state.searchQuery || ''}\nPlatform: ${app.vars.state.platform || ''}\n\n${diag}`.trim();
        try {
          await navigator.clipboard.writeText(fullReport);
          app.vars.showToast('Copied error & diagnostics to clipboard', 'success');
        } catch (_) {}
      });
    }
  }

function stripFeaturing(title) {
    return String(title || '')
      .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring)\s[^\)\]]*[\)\]]/gi, '')
      .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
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

function searchUserLibrary(query, limits = {}) {
    const q = String(query || '').trim();
    if (!q) return { playlists: [], tracks: [] };
    const maxPlaylists = limits.playlists || 6;
    const maxTracks = limits.tracks || 12;
    const scorer = window.AiluSearchText && typeof window.AiluSearchText.scoreSearchQueryMatch === 'function'
      ? window.AiluSearchText.scoreSearchQueryMatch
      : null;

    const matchedPlaylists = [];
    const userPlaylists = Array.isArray(app.vars.state.playlists) ? app.vars.state.playlists : [];
    for (let i = 0; i < userPlaylists.length; i++) {
      const pl = userPlaylists[i];
      if (!pl || !pl.name) continue;
      const ev = scorer ? scorer(q, { title: pl.name, artist: '' }) : { matched: app.fn.normalizeMatchText(pl.name).includes(app.fn.normalizeMatchText(q)), score: 50, exactTitle: app.fn.normalizeMatchText(pl.name) === app.fn.normalizeMatchText(q) };
      if (ev.matched) {
        const fallbackThumb = pl.cover || (Array.isArray(pl.tracks) && pl.tracks[0] ? app.fn.getTrackThumbUrl(pl.tracks[0]) : '');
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
      const cid = app.fn.getTrackCanonicalId(tr) || `${tr.title}::${tr.artist}`;
      if (seenTrackIds.has(cid)) return;
      const ev = scorer ? scorer(q, tr) : { matched: app.fn.normalizeMatchText(`${tr.title} ${tr.artist || ''}`).includes(app.fn.normalizeMatchText(q)), score: 40 };
      if (!ev.matched) return;
      seenTrackIds.add(cid);
      matchedTracks.push({
        track: Object.assign({}, tr, { _libSource: sourceBadge }),
        score: ev.score + (sourceBadge === 'Liked' ? 8 : 4)
      });
    };

    const favs = Array.isArray(app.vars.state.favorites) ? app.vars.state.favorites : [];
    for (let i = 0; i < favs.length; i++) considerTrack(favs[i], 'Liked');

    const locals = Array.isArray(app.vars.state.localTracks) ? app.vars.state.localTracks : [];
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

function rankSearchTracks(query, tracks) {
    if (!Array.isArray(tracks) || tracks.length < 2) return tracks;
    const scorer = window.AiluSearchText && typeof window.AiluSearchText.scoreSearchQueryMatch === 'function'
      ? window.AiluSearchText.scoreSearchQueryMatch
      : null;
    if (!scorer) {
      const q = app.fn.normalizeMatchText(stripFeaturing(query));
      if (!q) return tracks;
      const exact = [];
      const rest = [];
      tracks.forEach(t => {
        const title = app.fn.normalizeMatchText(stripFeaturing(t.title));
        const artist = app.fn.normalizeMatchText(t.artist);
        const hit = title === q || (artist && (q === artist + ' ' + title || q === title + ' ' + artist));
        (hit ? exact : rest).push(t);
      });
      return exact.length ? exact.concat(rest) : tracks;
    }
    const favSet = typeof app.fn.getFavoriteCanonicalSet === 'function' ? app.fn.getFavoriteCanonicalSet() : new Set();
    return tracks
      .map((tr, idx) => {
        const isLiked = favSet.has(app.fn.getTrackCanonicalId(tr));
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
    const v = app.fn.safeJson(SEARCH_HISTORY_KEY, []);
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
    recordSearchHistory({ kind: 'query', key: 'q:' + app.fn.normalizeMatchText(q), title: q, subtitle: '', query: q, thumb: thumb || '' });
  }

function recordSearchTrack(track) {
    if (!track || !track.title) return;
    const id = app.fn.getTrackCanonicalId(track);
    if (!id) return;
    let thumb = '';
    try { thumb = app.fn.getTrackThumbUrl(track); } catch (_) {}
    recordSearchHistory({
      kind: 'track',
      key: 't:' + id,
      title: stripFeaturing(track.title),
      subtitle: track.artist || '',
      thumb,
      explicit: !!app.fn.isTrackExplicit(track),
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
    recordSearchHistory({ kind: 'artist', key: 'a:' + app.fn.normalizeMatchText(n), title: n, subtitle: '', thumb: thumb || '', verified: !!verified });
  }

function initSearchHistory() {
    const wrapper = document.querySelector('.search-box-wrapper');
    const input = app.vars.el.searchInput;
    if (!wrapper || !input || document.getElementById('search-history-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'search-history-panel';
    panel.className = 'search-history-panel hidden';
    wrapper.appendChild(panel);

    let shCloseTimeout = null;
    let shRenderRaf = 0;
    let shInputDebounceTimer = null;
    const cancelScheduledHistoryRender = () => {
      if (shInputDebounceTimer) {
        clearTimeout(shInputDebounceTimer);
        shInputDebounceTimer = null;
      }
      if (shRenderRaf) {
        cancelAnimationFrame(shRenderRaf);
        shRenderRaf = 0;
      }
    };
    const hide = () => {
      cancelScheduledHistoryRender();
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
        app.fn.openPlaylistDetail(entry.playlistId);
      } else if (entry.kind === 'lyrics' && entry.query) {
        if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter('lyrics');
        performSearch(entry.query);
      } else if (entry.kind === 'track' && entry.track) {
        app.fn.playTrack(entry.track, [entry.track], 0, 'search');
        recordSearchTrack(entry.track);
      } else if (entry.kind === 'artist') {
        input.value = '';
        if (app.vars.el.searchClearBtn) app.vars.el.searchClearBtn.classList.add('hidden');
        recordSearchArtist(entry.title, entry.thumb, entry.verified);
        app.fn.openArtistProfile(entry.title);
      } else {
        input.value = entry.query || entry.title || '';

        if (app.vars.el.searchClearBtn) app.vars.el.searchClearBtn.classList.remove('hidden');
        performSearch(input.value);
      }
    };

    let kbIndex = -1;
    let selectableEntries = [];
    let suggestTimer = null;
    let suggestAbort = null;
    let lastSuggestQuery = '';
    let lastSuggestData = { suggestions: [], entities: [] };

    const syncKbHighlight = () => {
      const rows = panel.querySelectorAll('.sh-row');
      rows.forEach((r, idx) => {
        const active = idx === kbIndex;
        r.classList.toggle('is-kb-active', active);
        if (active && typeof r.scrollIntoView === 'function') {
          r.scrollIntoView({ block: 'nearest' });
        }
      });
    };

    const appendSectionHead = (titleText, rightEl) => {
      const head = document.createElement('div');
      head.className = 'sh-head';
      const label = document.createElement('span');
      label.textContent = typeof app.fn.t === 'function' ? app.fn.t(titleText) : titleText;
      head.appendChild(label);
      if (rightEl) head.appendChild(rightEl);
      panel.appendChild(head);
    };

    const buildOmniboxRow = (entry, opts = {}) => {
      const row = document.createElement('div');
      row.className = 'sh-row';
      if (opts.fillQuery) row.dataset.fillQuery = opts.fillQuery;
      row.addEventListener('mousedown', (ev) => ev.preventDefault());

      const thumb = document.createElement('div');
      thumb.className = 'sh-thumb' + (entry.kind === 'artist' ? ' round' : '');
      const resolvedThumb = entry.thumb || (entry.track ? app.fn.getTrackThumbUrl(entry.track) : '') || (entry.track && entry.track.id && !/^(cand_|dz_|it_|sp_|ym_|lyr_)/i.test(entry.track.id) ? `https://i.ytimg.com/vi/${entry.track.id}/hqdefault.jpg` : '');
      let fallbackSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.5" y2="16.5"></line></svg>';
      if (entry.kind === 'artist') {
        fallbackSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
      } else if (entry.kind === 'playlist') {
        fallbackSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
      } else if (entry.kind === 'url') {
        fallbackSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
      } else if (entry.kind === 'lyrics') {
        fallbackSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
      }
      thumb.innerHTML = fallbackSvg;
      if (resolvedThumb) {
        const img = document.createElement('img');
        img.alt = '';
        img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;';
        img.addEventListener('error', () => img.remove());
        img.src = resolvedThumb;
        thumb.style.position = 'relative';
        thumb.appendChild(img);
      }

      const info = document.createElement('div');
      info.className = 'sh-info';
      const title = document.createElement('div');
      title.className = 'sh-title';
      title.textContent = entry.title || '';
      if (entry.kind === 'artist' && entry.verified) title.insertAdjacentHTML('beforeend', VERIFIED_CHECK_SVG);
      if (opts.badge) {
        const pill = document.createElement('span');
        pill.className = 'sh-pill-badge';
        pill.textContent = opts.badge;
        title.appendChild(pill);
      }

      const sub = document.createElement('div');
      sub.className = 'sh-sub';
      if (entry.kind === 'track' && entry.explicit) {
        const badge = document.createElement('span');
        badge.className = 'explicit-badge';
        badge.textContent = 'E';
        sub.appendChild(badge);
      }
      const kindLabel = opts.subLabel || (entry.kind === 'track' ? 'Track' : entry.kind === 'artist' ? 'Artist' : entry.kind === 'playlist' ? 'Playlist' : 'Search');
      sub.appendChild(document.createTextNode(entry.subtitle ? `${kindLabel} \u2022 ${entry.subtitle}` : kindLabel));
      info.append(title, sub);
      row.append(thumb, info);

      if (opts.tabHint) {
        const hint = document.createElement('span');
        hint.className = 'sh-kbd-hint';
        hint.textContent = 'Tab';
        row.appendChild(hint);
      }

      if (opts.removable && entry.key) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'sh-remove';
        remove.setAttribute('aria-label', 'Remove');
        remove.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        remove.addEventListener('click', (ev) => {
          ev.stopPropagation();
          saveSearchHistory(getSearchHistory().filter(e => e.key !== entry.key));
          render();
        });
        row.appendChild(remove);
      }

      const rowIndex = selectableEntries.length;
      selectableEntries.push({ entry, fillQuery: opts.fillQuery || '' });
      row.addEventListener('mouseenter', () => {
        kbIndex = rowIndex;
        syncKbHighlight();
      });
      row.addEventListener('click', () => openEntry(entry));
      panel.appendChild(row);
    };

    const render = () => {
      const rawVal = String(input.value || '').trim();
      const typed = app.fn.normalizeMatchText(rawVal);
      kbIndex = -1;
      selectableEntries = [];
      panel.innerHTML = '';

      if (!rawVal) {
        const list = getSearchHistory();
        if (list.length === 0) {
          hide();
          return;
        }
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'sh-clear';
        clear.textContent = typeof app.fn.t === 'function' ? app.fn.t('Clear') : 'Clear';
        clear.addEventListener('mousedown', (ev) => ev.preventDefault());
        clear.addEventListener('click', () => { saveSearchHistory([]); hide(); });
        appendSectionHead('Search history', clear);
        list.slice(0, 10).forEach(entry => buildOmniboxRow(entry, { removable: true }));
        show();
        return;
      }

      if (isSupportedMusicUrl(rawVal)) {
        appendSectionHead('Direct link');
        buildOmniboxRow({
          kind: 'url',
          url: rawVal,
          title: 'Open pasted music link',
          subtitle: rawVal.slice(0, 56)
        }, { subLabel: 'Link', badge: 'Instant' });
        show();
        return;
      }

      const libHits = searchUserLibrary(rawVal, { playlists: 2, tracks: 3 });
      if (libHits.playlists.length > 0 || libHits.tracks.length > 0) {
        appendSectionHead('In your library');
        libHits.playlists.forEach((pl) => {
          buildOmniboxRow({
            kind: 'playlist',
            playlistId: pl.id,
            title: pl.name,
            subtitle: `${pl.trackCount} tracks`,
            thumb: pl.cover
          }, { badge: 'Library' });
        });
        libHits.tracks.forEach((tr) => {
          buildOmniboxRow({
            kind: 'track',
            title: stripFeaturing(tr.title),
            subtitle: tr.artist || '',
            thumb: app.fn.getTrackThumbUrl(tr),
            explicit: !!app.fn.isTrackExplicit(tr),
            track: tr
          }, { badge: tr._libSource === 'Liked' ? 'Liked' : 'Library' });
        });
      }

      const sugReady = lastSuggestQuery.toLowerCase() === rawVal.toLowerCase();
      const sugStrings = sugReady ? (lastSuggestData.suggestions || []) : [];
      const sugEntities = sugReady ? (lastSuggestData.entities || []) : [];
      if (sugEntities.length > 0 || sugStrings.length > 0) {
        appendSectionHead('Suggestions');
        sugEntities.slice(0, 3).forEach((ent) => {
          buildOmniboxRow(ent);
        });
        sugStrings.slice(0, 5).forEach((s) => {
          buildOmniboxRow({
            kind: 'query',
            query: s,
            title: s,
            subtitle: ''
          }, { fillQuery: s, tabHint: true, subLabel: 'Suggestion' });
        });
      }

      const wordCount = rawVal.split(/\s+/).filter(Boolean).length;
      if (wordCount >= 3 || /^lyrics\s*:/i.test(rawVal) || /^["“]/.test(rawVal)) {
        const cleanLyricQ = rawVal.replace(/^lyrics\s*:\s*/i, '').replace(/^["“”']+|["“”']+$/g, '').trim();
        if (cleanLyricQ) {
          buildOmniboxRow({
            kind: 'lyrics',
            query: cleanLyricQ,
            title: `Find song by lyrics: “${cleanLyricQ.slice(0, 44)}${cleanLyricQ.length > 44 ? '…' : ''}”`,
            subtitle: 'LRCLIB & Genius lyric matcher'
          }, { subLabel: 'Lyrics', badge: 'Lyrics' });
        }
      }

      const recentMatches = getSearchHistory().filter(e => app.fn.normalizeMatchText(e.title + ' ' + (e.subtitle || '')).includes(typed)).slice(0, 3);
      if (recentMatches.length > 0) {
        appendSectionHead('Recent');
        recentMatches.forEach(entry => buildOmniboxRow(entry, { removable: true }));
      }

      if (selectableEntries.length === 0) {
        hide();
      } else {
        show();
      }
    };

    const scheduleSuggestFetch = () => {
      const q = String(input.value || '').trim();
      if (suggestTimer) { clearTimeout(suggestTimer); suggestTimer = null; }
      if (suggestAbort) { suggestAbort.abort(); suggestAbort = null; }
      if (q.length < 2 || isSupportedMusicUrl(q) || /^lyrics\s*:/i.test(q)) return;
      if (lastSuggestQuery.toLowerCase() === q.toLowerCase()) return;
      suggestTimer = setTimeout(async () => {
        suggestTimer = null;
        if (!navigator.onLine) return;
        const ctrl = new AbortController();
        suggestAbort = ctrl;
        try {
          const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
          const data = await res.json();
          if (ctrl.signal.aborted) return;
          if (data && data.success) {
            lastSuggestQuery = q;
            lastSuggestData = {
              suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
              entities: Array.isArray(data.entities) ? data.entities : []
            };
            if (document.activeElement === input && String(input.value || '').trim().toLowerCase() === q.toLowerCase()) {
              render();
            }
          }
        } catch (_) {}
      }, 120);
    };

    window.closeSearchOmnibox = hide;
    window.isSearchOmniboxOpen = () => panel.classList.contains('open') && !panel.classList.contains('hidden');
    window.handleSearchOmniboxKeydown = (e) => {
      const isOpen = window.isSearchOmniboxOpen();
      if (e.key === 'ArrowDown') {
        if (!isOpen) render();
        if (selectableEntries.length > 0) {
          e.preventDefault();
          kbIndex = (kbIndex + 1) % selectableEntries.length;
          syncKbHighlight();
          return true;
        }
      } else if (e.key === 'ArrowUp') {
        if (isOpen && selectableEntries.length > 0) {
          e.preventDefault();
          kbIndex = kbIndex <= 0 ? selectableEntries.length - 1 : kbIndex - 1;
          syncKbHighlight();
          return true;
        }
      } else if (e.key === 'Tab') {
        if (isOpen && selectableEntries.length > 0) {
          const cand = kbIndex >= 0
            ? selectableEntries[kbIndex]
            : selectableEntries.find(x => x.fillQuery);
          if (cand && cand.fillQuery) {
            e.preventDefault();
            input.value = cand.fillQuery;
            if (app.vars.el.searchClearBtn) app.vars.el.searchClearBtn.classList.remove('hidden');
            render();
            scheduleSuggestFetch();
            return true;
          }
        }
      } else if (e.key === 'Enter') {
        if (isOpen && kbIndex >= 0 && selectableEntries[kbIndex]) {
          e.preventDefault();
          openEntry(selectableEntries[kbIndex].entry);
          return true;
        }
        hide();
        return false;
      } else if (e.key === 'Escape') {
        if (isOpen) {
          e.preventDefault();
          hide();
          return true;
        }
      }
      return false;
    };

    const scheduleHistoryRender = () => {
      if (shInputDebounceTimer) {
        clearTimeout(shInputDebounceTimer);
        shInputDebounceTimer = null;
      }
      if (shRenderRaf) return;
      shRenderRaf = requestAnimationFrame(() => {
        shRenderRaf = 0;
        render();
      });
    };
    const scheduleDebouncedInputRender = () => {
      if (shInputDebounceTimer) {
        clearTimeout(shInputDebounceTimer);
        shInputDebounceTimer = null;
      }
      if (!String(input.value || '').trim()) {
        scheduleHistoryRender();
        return;
      }
      shInputDebounceTimer = setTimeout(() => {
        shInputDebounceTimer = null;
        scheduleHistoryRender();
      }, 90);
    };
    input.addEventListener('focus', () => { scheduleHistoryRender(); scheduleSuggestFetch(); });
    input.addEventListener('click', () => { scheduleHistoryRender(); scheduleSuggestFetch(); });
    input.addEventListener('input', () => { scheduleDebouncedInputRender(); scheduleSuggestFetch(); });
    document.addEventListener('pointerdown', (e) => {
      if (!wrapper.contains(e.target)) hide();
    });
  }

function pumpStreamPrefetch() {
    while (streamPrefetchActive < STREAM_PREFETCH_MAX && streamPrefetchQueue.length) {
      const { run } = streamPrefetchQueue.shift();
      streamPrefetchActive++;
      run().finally(() => { streamPrefetchActive--; pumpStreamPrefetch(); });
    }
  }

function clearQueuedStreamPrefetch() {
    streamPrefetchQueue.splice(0).forEach(({ key }) => prefetchedTrackKeys.delete(key));
  }

function prioritizeTrackStream(track) {
    if (!track || track._preloadedStreamUrl) return;
    const curQuality = localStorage.getItem('ailu_audio_quality') || 'medium';
    const baseKey = app.fn.getTrackCanonicalId ? app.fn.getTrackCanonicalId(track) : (track.id || track.url || (track.artist + '_' + track.title));
    const key = baseKey ? (baseKey + '::' + curQuality) : '';
    const queuedIndex = streamPrefetchQueue.findIndex(job => job.key === key || job.key === baseKey);
    if (queuedIndex < 0) return;
    const [removed] = streamPrefetchQueue.splice(queuedIndex, 1);
    if (removed) prefetchedTrackKeys.delete(removed.key);
  }

function enqueueStreamPrefetch(track, opts = {}) {
    if (!track || track.platform === 'local' || track.isCached || app.vars.isStaticTikTokTrack(track)) return;
    if (opts && (opts.priority || opts.interactive) && typeof app.fn.prefetchLyricsForTrack === 'function') {
      app.fn.prefetchLyricsForTrack(track, { priority: true });
    }
    if (!track.id && !track.url && !track.title) return;
    const isInteractive = Boolean(opts && opts.interactive);
    if (!isInteractive && app.vars.state && app.vars.state.isLoadingTrack) return;
    const curQuality = localStorage.getItem('ailu_audio_quality') || 'medium';
    const isFresh = Boolean(
      track._preloadedStreamUrl &&
      (!track._preloadedStreamQuality || track._preloadedStreamQuality === curQuality) &&
      (!track._preloadedAt || (Date.now() - track._preloadedAt) < 45 * 60 * 1000)
    );
    if (isFresh) {
      if (opts && opts.warmBytes && typeof app.fn.warmUpNextAudioBuffer === 'function') {
        app.fn.warmUpNextAudioBuffer(track._preloadedStreamUrl);
      }
      return;
    }
    const baseKey = app.fn.getTrackCanonicalId ? app.fn.getTrackCanonicalId(track) : (track.id || track.url || (track.artist + '_' + track.title));
    if (!baseKey) return;
    const key = baseKey + '::' + curQuality;
    const existingIdx = streamPrefetchQueue.findIndex(job => job.key === key);
    if (existingIdx >= 0) {
      if (opts && opts.warmBytes) streamPrefetchQueue[existingIdx].warmBytes = true;
      if (opts && opts.priority && existingIdx > 0) {
        const [job] = streamPrefetchQueue.splice(existingIdx, 1);
        streamPrefetchQueue.unshift(job);
      }
      return;
    }
    if (prefetchedTrackKeys.has(key) && !track._preloadedStreamUrl) return;
    prefetchedTrackKeys.add(key);
    if (prefetchedTrackKeys.size > 300) {
      prefetchedTrackKeys.delete(prefetchedTrackKeys.values().next().value);
    }
    const jobObj = {
      key,
      warmBytes: Boolean(opts && opts.warmBytes),
      run: () => {
        const quality = localStorage.getItem('ailu_audio_quality') || 'medium';
        const qQuality = encodeURIComponent(quality);
        const resolvedId = track.resolvedYtId || track.id || '';
        const qSearch = encodeURIComponent(track.searchQuery || ((track.artist ? track.artist + ' - ' : '') + (track.title || '')));
        const isAiluStream = localStorage.getItem('ailu_library_streaming') === '1' ? '&ailuStream=1' : '';
        const effPlatform = (app.vars.state.platform === 'soundcloud' && (!track.url || !track.url.includes('youtube.com')) && !track.platform)
          ? 'soundcloud'
          : (track.platform || app.vars.state.platform || 'ytmusic');
        const prefetchFlag = isInteractive ? '' : '&prefetch=1';
        const u = `http://127.0.0.1:${app.vars.state.serverPort}/api/stream-info?url=${encodeURIComponent(track.url || '')}&id=${encodeURIComponent(resolvedId)}&platform=${encodeURIComponent(effPlatform)}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&duration=${encodeURIComponent(track.duration || 0)}&thumbnail=${encodeURIComponent(track.thumbnail || '')}&quality=${qQuality}&q=${qSearch}${isAiluStream}${prefetchFlag}`;
        return fetch(u)
          .then((r) => r.json())
          .then((d) => {
            if (d && d.success && d.streamUrl) {
              track._preloadedStreamUrl = d.streamUrl;
              track._preloadedStreamQuality = quality;
              track._preloadedAt = Date.now();
              if (d.isLocal) track.isCached = true;
              if (d.resolvedId && /^[a-zA-Z0-9_-]{11}$/.test(d.resolvedId) && !app.vars.isStaticTikTokTrack(track)) {
                track.resolvedYtId = d.resolvedId;
              }
              if (jobObj.warmBytes && typeof app.fn.warmUpNextAudioBuffer === 'function') {
                app.fn.warmUpNextAudioBuffer(d.streamUrl);
              }
            } else {
              prefetchedTrackKeys.delete(key);
            }
          })
          .catch(() => { prefetchedTrackKeys.delete(key); });
      }
    };
    if (opts && opts.priority) {
      streamPrefetchQueue.unshift(jobObj);
      while (streamPrefetchQueue.length > 8) {
        const dropped = streamPrefetchQueue.pop();
        if (dropped) prefetchedTrackKeys.delete(dropped.key);
      }
    } else if (streamPrefetchQueue.length < 8) {
      streamPrefetchQueue.push(jobObj);
    } else {
      prefetchedTrackKeys.delete(key);
      return;
    }
    pumpStreamPrefetch();
  }

function prefetchVisibleTracks(tracks) {
    if (!Array.isArray(tracks) || !tracks.length) return;
    tracks
      .filter(track => track && track.platform !== 'local' && !track.isCached && !app.vars.isStaticTikTokTrack(track))
      .slice(0, SEARCH_STREAM_PREFETCH_LIMIT)
      .forEach((track, idx) => enqueueStreamPrefetch(track, { warmBytes: idx === 0 }));
    if (typeof app.fn.prefetchTrackMetaList === 'function') {
      app.fn.prefetchTrackMetaList(tracks, 5);
    }
  }

function setSearchIconCover(thumb) {
    const btn = document.getElementById('search-icon-btn');
    if (!btn) return;
    let img = btn.querySelector('.search-icon-cover');
    if (!thumb) { if (img) img.remove(); const svg = btn.querySelector('.search-icon'); if (svg) svg.classList.remove('hidden'); return; }
    const svg = btn.querySelector('.search-icon');
    if (!img) { img = document.createElement('img'); img.className = 'search-icon-cover'; img.alt = ''; btn.appendChild(img); }
    img.src = thumb;
    if (svg) svg.classList.add('hidden');
  }

function ensureSearchLayoutDOM() {
    const root = document.getElementById('search-results-container');
    if (!root) return null;

    let spotifyTop = document.getElementById('search-spotify-top');
    if (!spotifyTop) {
      spotifyTop = document.createElement('div');
      spotifyTop.id = 'search-spotify-top';
      spotifyTop.className = 'search-spotify-top-section';
      spotifyTop.innerHTML = `
        <div class="search-top-result-col" id="search-top-result-col"></div>
        <div class="search-top-songs-col" id="search-top-songs-col">
          <div class="section-sub-header"><h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Songs') : 'Songs'}</h3></div>
          <div class="search-top-songs-list" id="search-top-songs-list"></div>
        </div>
      `;
    }

    const ensureSlot = (id) => {
      let node = document.getElementById(id);
      if (!node) {
        node = document.createElement('div');
        node.id = id;
        root.appendChild(node);
      }
      return node;
    };

    const chips = document.getElementById('search-filter-chips');
    const libSlot = ensureSlot('search-library-container');
    const artistsSlot = ensureSlot('search-artists-container');
    const lyricsSlot = ensureSlot('search-lyrics-container');
    const tracksList = document.getElementById('search-tracks-list');
    const albums = ensureSlot('search-albums-container');
    const playlists = ensureSlot('search-playlists-container');

    const ordered = [chips, spotifyTop, libSlot, artistsSlot, lyricsSlot, tracksList, albums, playlists].filter(Boolean);
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1];
      const cur = ordered[i];
      if (prev.nextSibling !== cur && prev.parentNode === root) {
        root.insertBefore(cur, prev.nextSibling);
      }
    }

    return { root, spotifyTop, libSlot, artistsSlot, lyricsSlot, tracksList, albums, playlists };
  }

function applyTopCardAmbientTint(topThumb) {
    if (!topThumb || typeof app.fn.getCoverDominantColors !== 'function') return;
    app.fn.getCoverDominantColors(topThumb).then((colors) => {
      const currentCard = document.getElementById('search-top-result-card');
      const c1 = colors && colors[0];
      if (currentCard && c1) {
        currentCard.style.background = `radial-gradient(circle at 100% 100%, color-mix(in srgb, ${c1} 38%, var(--md-sys-color-surface-container, #1e1e1e)) 0%, var(--md-sys-color-surface-container, #1e1e1e) 65%)`;
      }
    }).catch(() => {});
  }

function updateSmartTopResult(searchToken) {
    const ctx = app.vars.state._activeSearchCtx;
    if (!ctx || ctx.token !== searchToken || app.vars.state.searchToken !== searchToken) return;
    const topCol = document.getElementById('search-top-result-col');
    if (!topCol) return;

    const q = String(ctx.query || '').trim();
    const fold = window.AiluSearchText && typeof window.AiluSearchText.foldStylizedText === 'function'
      ? window.AiluSearchText.foldStylizedText
      : app.fn.normalizeMatchText;
    const scorer = window.AiluSearchText && typeof window.AiluSearchText.scoreSearchQueryMatch === 'function'
      ? window.AiluSearchText.scoreSearchQueryMatch
      : null;

    const qFold = fold(q);
    const tracks = Array.isArray(ctx.tracks) ? ctx.tracks : [];
    const artists = Array.isArray(ctx.artists) ? ctx.artists : [];
    const albums = Array.isArray(ctx.albums) ? ctx.albums : [];
    const libPlaylists = (ctx.library && Array.isArray(ctx.library.playlists)) ? ctx.library.playlists : [];

    const topTrack = tracks[0] || (ctx.library && ctx.library.tracks && ctx.library.tracks[0]) || null;
    const topArtist = artists[0] || null;
    const topAlbum = albums[0] || null;
    const topLibPl = libPlaylists[0] || null;

    const trackEval = (topTrack && scorer) ? scorer(q, topTrack) : { score: topTrack ? 60 : -999, exactTitle: false };
    const artistFold = topArtist ? fold(topArtist.name) : '';
    const isExactArtist = Boolean(artistFold && artistFold === qFold);
    const isStrongArtistPrefix = Boolean(
      artistFold && qFold.length >= 3 && artistFold.startsWith(qFold) &&
      (!topTrack || fold(topTrack.artist || '').includes(qFold)) &&
      !trackEval.exactTitle
    );

    const isExactLibPlaylist = Boolean(topLibPl && fold(topLibPl.name) === qFold);
    const isExactAlbum = Boolean(
      topAlbum && !trackEval.exactTitle &&
      (fold(topAlbum.title) === qFold || fold(`${topAlbum.artist} ${topAlbum.title}`) === qFold || fold(`${topAlbum.title} ${topAlbum.artist}`) === qFold)
    );

    const playSvg = '<svg viewBox="0 0 24 24" width="24" height="24" fill="#000000"><path d="M8 5.25C7 4.22 8.13 3.59 9.01 4.14L18.8 10.89C19.6 11.39 19.6 12.61 18.8 13.11L9.01 19.86C8.13 20.41 7 19.78 7 18.75V5.25Z" fill="#000000"/></svg>';

    if (topLibPl && isExactLibPlaylist) {
      const thumb = topLibPl.cover || '';
      topCol.innerHTML = `
        <div class="section-sub-header"><h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Top result') : 'Top result'}</h3></div>
        <div class="search-top-result-card" id="search-top-result-card" role="button" tabindex="0">
          ${thumb ? `<img class="search-top-result-cover" src="${app.vars.escapeHtml(thumb)}" alt="${app.vars.escapeHtml(topLibPl.name)}" onerror="this.style.display='none'" />` : '<div class="search-top-result-cover"></div>'}
          <span class="search-top-result-title" title="${app.vars.escapeHtml(topLibPl.name)}">${app.vars.escapeHtml(topLibPl.name)}</span>
          <div class="search-top-result-meta">
            <span class="sh-pill-badge">In Library</span>
            <span>Playlist \u2022 ${topLibPl.trackCount} tracks</span>
          </div>
          <button type="button" class="search-top-result-play-btn" aria-label="Play">${playSvg}</button>
        </div>
      `;
      applyTopCardAmbientTint(thumb);
      const card = document.getElementById('search-top-result-card');
      const playBtn = card && card.querySelector('.search-top-result-play-btn');
      if (playBtn) {
        playBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const pTracks = Array.isArray(topLibPl.playlist?.tracks) ? topLibPl.playlist.tracks : [];
          if (pTracks.length > 0) app.fn.playTrack(pTracks[0], pTracks, 0, 'playlist');
          else app.fn.openPlaylistDetail(topLibPl.id);
        });
      }
      if (card) card.addEventListener('click', () => app.fn.openPlaylistDetail(topLibPl.id));
      return;
    }

    if (topArtist && (isExactArtist || isStrongArtistPrefix)) {
      const avatar = topArtist.avatar || (topTrack ? app.fn.getTrackThumbUrl(topTrack) : '');
      const subMeta = topArtist.subscribers || (topArtist.fans ? `${Number(topArtist.fans).toLocaleString()} listeners` : 'Artist');
      topCol.innerHTML = `
        <div class="section-sub-header"><h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Top result') : 'Top result'}</h3></div>
        <div class="search-top-result-card is-artist" id="search-top-result-card" role="button" tabindex="0">
          ${avatar ? `<img class="search-top-result-cover" src="${app.vars.escapeHtml(avatar)}" alt="${app.vars.escapeHtml(topArtist.name)}" onerror="this.style.display='none'" />` : '<div class="search-top-result-cover"></div>'}
          <span class="search-top-result-title" title="${app.vars.escapeHtml(topArtist.name)}">${app.vars.escapeHtml(topArtist.name)}${topArtist.isVerified ? VERIFIED_CHECK_SVG : ''}</span>
          <div class="search-top-result-meta">
            <span class="sh-pill-badge">Artist</span>
            <span>${app.vars.escapeHtml(subMeta)}</span>
          </div>
          <button type="button" class="search-top-result-play-btn" aria-label="Play artist">${playSvg}</button>
        </div>
      `;
      applyTopCardAmbientTint(avatar);
      const card = document.getElementById('search-top-result-card');
      const playBtn = card && card.querySelector('.search-top-result-play-btn');
      if (playBtn) {
        playBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const artistTracks = tracks.filter(tr => fold(tr.artist || '').includes(artistFold));
          const listToPlay = artistTracks.length > 0 ? artistTracks : tracks;
          if (listToPlay.length > 0) app.fn.playTrack(listToPlay[0], listToPlay, 0, 'search');
          else app.fn.openArtistProfile(topArtist.name);
        });
      }
      if (card) {
        card.addEventListener('click', () => {
          recordSearchArtist(topArtist.name, avatar, topArtist.isVerified);
          app.fn.openArtistProfile(topArtist.name, topTrack || null);
        });
      }
      return;
    }

    if (topAlbum && isExactAlbum) {
      const thumb = topAlbum.cover || '';
      topCol.innerHTML = `
        <div class="section-sub-header"><h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Top result') : 'Top result'}</h3></div>
        <div class="search-top-result-card" id="search-top-result-card" role="button" tabindex="0">
          ${thumb ? `<img class="search-top-result-cover" src="${app.vars.escapeHtml(thumb)}" alt="${app.vars.escapeHtml(topAlbum.title)}" onerror="this.style.display='none'" />` : '<div class="search-top-result-cover"></div>'}
          <span class="search-top-result-title" title="${app.vars.escapeHtml(topAlbum.title)}">${app.vars.escapeHtml(topAlbum.title)}</span>
          <div class="search-top-result-meta">
            <span class="sh-pill-badge">Album</span>
            <span>${app.vars.escapeHtml(topAlbum.artist || '')}${topAlbum.year ? ' \u2022 ' + app.vars.escapeHtml(topAlbum.year) : ''}</span>
          </div>
          <button type="button" class="search-top-result-play-btn" aria-label="Open album">${playSvg}</button>
        </div>
      `;
      applyTopCardAmbientTint(thumb);
      const card = document.getElementById('search-top-result-card');
      if (card) card.addEventListener('click', () => app.fn.openAlbum(topAlbum));
      return;
    }

    if (!topTrack) {
      topCol.innerHTML = '';
      return;
    }

    const topThumb = app.fn.getTrackThumbUrl(topTrack);
    const favSet = typeof app.fn.getFavoriteCanonicalSet === 'function' ? app.fn.getFavoriteCanonicalSet() : new Set();
    const isLiked = favSet.has(app.fn.getTrackCanonicalId(topTrack));
    topCol.innerHTML = `
      <div class="section-sub-header">
        <h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Top result') : 'Top result'}</h3>
      </div>
      <div class="search-top-result-card" id="search-top-result-card" role="button" tabindex="0">
        <img class="search-top-result-cover" src="${app.vars.escapeHtml(topThumb)}" alt="${app.vars.escapeHtml(topTrack.title || '')}" onerror="this.style.display='none'" />
        <span class="search-top-result-title" title="${app.vars.escapeHtml(topTrack.title || '')}">${app.vars.escapeHtml(topTrack.title || 'untitled')}</span>
        <div class="search-top-result-meta">
          ${isLiked ? '<span class="sh-pill-badge">Liked</span>' : ''}
          <span>Song \u2022 ${app.vars.escapeHtml(topTrack.artist || 'Unknown Artist')}</span>
        </div>
        <button type="button" class="search-top-result-play-btn" aria-label="Play">${playSvg}</button>
      </div>
    `;
    applyTopCardAmbientTint(topThumb);
    const card = document.getElementById('search-top-result-card');
    if (card) {
      card.addEventListener('click', () => {
        const list = tracks.length > 0 ? tracks : [topTrack];
        app.fn.playTrack(topTrack, list, 0, 'search');
        recordSearchTrack(topTrack);
      });
    }
  }

function renderLibrarySearchResults(libData, searchToken) {
    if (app.vars.state.searchToken !== searchToken) return;
    ensureSearchLayoutDOM();
    const container = document.getElementById('search-library-container');
    if (!container) return;
    const playlists = (libData && Array.isArray(libData.playlists)) ? libData.playlists : [];
    const tracks = (libData && Array.isArray(libData.tracks)) ? libData.tracks : [];
    if (playlists.length === 0 && tracks.length === 0) {
      container.innerHTML = '';
      if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
      return;
    }

    container.innerHTML = `
      <div class="search-library-section">
        <div class="section-sub-header">
          <h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('In your library') : 'In your library'}</h3>
        </div>
        ${playlists.length > 0 ? `<div class="search-library-playlists-row"></div>` : ''}
        ${tracks.length > 0 ? `<div class="tracks-list search-library-tracks-list"></div>` : ''}
      </div>
    `;

    const plRow = container.querySelector('.search-library-playlists-row');
    if (plRow && playlists.length > 0) {
      playlists.forEach((pl) => {
        const pill = document.createElement('div');
        pill.className = 'search-lib-pl-card';
        pill.setAttribute('role', 'button');
        pill.tabIndex = 0;
        pill.innerHTML = `
          <div class="search-lib-pl-cover">
            ${pl.cover ? `<img src="${app.vars.escapeHtml(pl.cover)}" alt="${app.vars.escapeHtml(pl.name)}" loading="lazy" onerror="this.style.display='none'" />` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'}
          </div>
          <div class="search-lib-pl-meta">
            <span class="search-lib-pl-title">${app.vars.escapeHtml(pl.name)}</span>
            <span class="search-lib-pl-sub">${pl.trackCount} tracks</span>
          </div>
        `;
        pill.addEventListener('click', () => app.fn.openPlaylistDetail(pl.id));
        plRow.appendChild(pill);
      });
    }

    const trList = container.querySelector('.search-library-tracks-list');
    if (trList && tracks.length > 0) {
      const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
      const frag = document.createDocumentFragment();
      tracks.slice(0, 6).forEach((tr, idx) => {
        const row = app.fn.createTrackRow(tr, idx, currentCanonicalId, 'search', tracks, trList);
        frag.appendChild(row);
      });
      trList.appendChild(frag);
    }

    if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
  }

async function fetchArtistsForSearch(query, token) {
    ensureSearchLayoutDOM();
    const container = document.getElementById('search-artists-container');
    if (!container) return;
    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search/artists?q=${encodeURIComponent(query)}&limit=10`);
      const data = await res.json();
      if (app.vars.state.searchToken !== token) return;
      const artists = (data && data.success && Array.isArray(data.artists)) ? data.artists : [];
      if (app.vars.state._activeSearchCtx && app.vars.state._activeSearchCtx.token === token) {
        app.vars.state._activeSearchCtx.artists = artists;
        updateSmartTopResult(token);
      }
      if (artists.length === 0) {
        container.innerHTML = '';
        if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
        return;
      }
      container.innerHTML = `
        <div class="search-albums-section search-artists-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Artists') : 'Artists'}</h3>
          </div>
          <div class="search-albums-row search-artists-shelf">
            ${artists.map((a) => `
              <div class="search-artist-tile" role="button" tabindex="0">
                <div class="search-artist-tile-avatar">
                  ${a.avatar ? `<img src="${app.vars.escapeHtml(a.avatar)}" alt="${app.vars.escapeHtml(a.name)}" loading="lazy" onerror="this.style.display='none'" />` : '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}
                </div>
                <span class="search-artist-tile-name" title="${app.vars.escapeHtml(a.name)}">${app.vars.escapeHtml(a.name)}${a.isVerified ? VERIFIED_CHECK_SVG : ''}</span>
                <span class="search-artist-tile-sub">${app.vars.escapeHtml(a.subscribers || 'Artist')}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      const shelf = container.querySelector('.search-artists-shelf');
      if (shelf) bindHorizontalWheel(shelf);
      container.querySelectorAll('.search-artist-tile').forEach((tile, idx) => {
        const a = artists[idx];
        if (!a) return;
        const open = () => {
          recordSearchArtist(a.name, a.avatar, a.isVerified);
          app.fn.openArtistProfile(a.name);
        };
        tile.addEventListener('click', open);
        tile.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); open(); } });
      });
      if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
    } catch (_) {
      if (app.vars.state.searchToken === token && container) container.innerHTML = '';
    }
  }

async function fetchLyricsForSearch(query, token, forceShowEmpty = false) {
    ensureSearchLayoutDOM();
    const container = document.getElementById('search-lyrics-container');
    if (!container) return;
    if (app.vars.state._activeSearchCtx && app.vars.state._activeSearchCtx.token === token) {
      app.vars.state._activeSearchCtx.lyricsFetched = true;
    }
    if (forceShowEmpty) {
      container.innerHTML = '<div class="search-lyrics-loading">Searching lyrics across LRCLIB & Genius…</div>';
    }
    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search/lyrics?q=${encodeURIComponent(query)}&limit=8`);
      const data = await res.json();
      if (app.vars.state.searchToken !== token) return;
      const tracks = (data && data.success && Array.isArray(data.tracks)) ? data.tracks : [];
      if (tracks.length === 0) {
        container.innerHTML = forceShowEmpty
          ? '<div class="empty-hint" style="padding:28px 12px;">No matching lyrics found for this phrase.</div>'
          : '';
        if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
        return;
      }
      container.innerHTML = `
        <div class="search-lyrics-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof app.fn.t === 'function' ? app.fn.t('Matched by lyrics') : 'Matched by lyrics'}</h3>
          </div>
          <div class="search-lyrics-list"></div>
        </div>
      `;
      const listEl = container.querySelector('.search-lyrics-list');
      if (listEl) {
        tracks.forEach((tr, idx) => {
          const card = document.createElement('div');
          card.className = 'search-lyric-hit-row';
          card.setAttribute('role', 'button');
          card.tabIndex = 0;
          const thumb = tr.thumbnail || tr.cover || '';
          card.innerHTML = `
            <div class="search-lyric-hit-cover">
              ${thumb ? `<img src="${app.vars.escapeHtml(thumb)}" alt="" loading="lazy" onerror="this.style.display='none'" />` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'}
            </div>
            <div class="search-lyric-hit-body">
              <div class="search-lyric-hit-top">
                <span class="search-lyric-hit-title">${app.vars.escapeHtml(tr.title)}</span>
                <span class="search-lyric-hit-artist">${app.vars.escapeHtml(tr.artist)}</span>
              </div>
              ${tr.matchedLyric ? `<div class="search-lyric-snippet">“${app.vars.escapeHtml(tr.matchedLyric)}”</div>` : ''}
            </div>
          `;
          const playHit = () => {
            app.fn.playTrack(tr, tracks, idx, 'search');
            recordSearchTrack(tr);
          };
          card.addEventListener('click', playHit);
          card.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); playHit(); } });
          listEl.appendChild(card);
        });
      }
      prefetchVisibleTracks(tracks.slice(0, 2));
      if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
    } catch (_) {
      if (app.vars.state.searchToken === token && container) container.innerHTML = '';
    }
  }

async function resolveAndOpenMusicUrl(rawUrl, searchToken) {
    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search/resolve-url?url=${encodeURIComponent(rawUrl)}`);
      const data = await res.json();
      if (app.vars.state.searchToken !== searchToken) return;
      if (!data || !data.success) {
        if (app.vars.el.searchTracksList) stopM3SearchLoaderWithError(app.vars.el.searchTracksList, data?.error || 'Unsupported or unavailable music link');
        return;
      }
      if (data.kind === 'track' && data.track) {
        app.vars.state.searchResults = [data.track];
        if (app.vars.state._activeSearchCtx && app.vars.state._activeSearchCtx.token === searchToken) {
          app.vars.state._activeSearchCtx.tracks = [data.track];
        }
        renderSpotifySearchResults([data.track], rawUrl, searchToken);
        app.fn.playTrack(data.track, [data.track], 0, 'search');
        recordSearchTrack(data.track);
        app.vars.showToast(`Playing "${data.track.title}"`, 'success');
        return;
      }
      if (data.kind === 'album' && data.album) {
        app.fn.openAlbum(data.album);
        return;
      }
      if (data.kind === 'playlist' && data.playlist) {
        app.fn.openAlbum(Object.assign({}, data.playlist, { artist: data.playlist.author || 'Playlist', type: 'Playlist' }));
        return;
      }
      if (data.kind === 'playlist_url' && data.url) {
        app.vars.showToast('Loading playlist link…', 'info');
        const pRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/playlist-import?url=${encodeURIComponent(data.url)}`);
        const pData = await pRes.json();
        if (pData && pData.success && Array.isArray(pData.tracks) && pData.tracks.length > 0) {
          app.fn.openAlbum({
            id: 'urlpl_' + Date.now(),
            title: pData.name || 'Playlist',
            artist: 'Imported Link',
            cover: pData.cover || '',
            trackCount: pData.tracks.length,
            tracks: pData.tracks,
            type: 'Playlist'
          });
          return;
        }
        throw new Error(pData?.error || 'Could not load playlist link');
      }
      if (data.kind === 'artist' && data.artistName) {
        app.fn.openArtistProfile(data.artistName);
        return;
      }
    } catch (err) {
      if (app.vars.state.searchToken === searchToken && app.vars.el.searchTracksList) {
        stopM3SearchLoaderWithError(app.vars.el.searchTracksList, err?.message || 'Failed to open music link');
      }
    }
  }

function renderSpotifySearchResults(tracks, query, searchToken) {
    if (app.vars.state.searchToken !== searchToken) return;
    const dom = ensureSearchLayoutDOM();
    if (!dom) return;
    if (!Array.isArray(tracks) || tracks.length === 0) {
      const topSongsList = document.getElementById('search-top-songs-list');
      if (topSongsList) topSongsList.innerHTML = '';
      updateSmartTopResult(searchToken);
      if (app.vars.el.searchTracksList) app.fn.renderTracks(app.vars.el.searchTracksList, [], 'search');
      if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
      return;
    }

    updateSmartTopResult(searchToken);

    const topSongsList = document.getElementById('search-top-songs-list');
    if (topSongsList) {
      topSongsList.innerHTML = '';
      const top4 = tracks.slice(0, 4);
      const frag = document.createDocumentFragment();
      const currentCanonicalId = app.vars.state.currentTrack ? (app.fn.getTrackCanonicalId(app.vars.state.currentTrack) || app.vars.state.currentTrack.id) : null;
      top4.forEach((t, i) => {
        const row = app.fn.createTrackRow(t, i, currentCanonicalId, 'search', tracks, topSongsList);
        frag.appendChild(row);
      });
      topSongsList.appendChild(frag);
    }

    if (app.vars.el.searchTracksList) {
      const restTracks = tracks.length > 4 ? tracks.slice(4) : [];
      if (restTracks.length > 0) {
        app.fn.renderTracks(app.vars.el.searchTracksList, restTracks, 'search');
      } else {
        app.vars.el.searchTracksList.innerHTML = '';
      }
    }

    if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter();
  }

async function performSearch(query, opts = {}) {
    if (!query || !query.trim()) return;
    if (!opts.fromTypingPause && typeof window.closeSearchOmnibox === 'function') {
      window.closeSearchOmnibox();
    }

    clearQueuedStreamPrefetch();
    const searchToken = (app.vars.state.searchToken || 0) + 1;
    app.vars.state.searchToken = searchToken;

    const rawTrimmed = query.trim();
    const isExplicitLyricsPrefix = /^lyrics\s*:/i.test(rawTrimmed);
    const trimmedQuery = isExplicitLyricsPrefix ? rawTrimmed.replace(/^lyrics\s*:\s*/i, '').trim() : rawTrimmed;
    if (!trimmedQuery) return;
    if (isExplicitLyricsPrefix && typeof app.fn.applySearchFilter === 'function') {
      app.fn.applySearchFilter('lyrics');
    }

    app.vars.state.searchQuery = trimmedQuery;
    app.vars.state.searchOffset = 0;
    app.vars.state.searchHasMore = false;
    app.vars.state.searchLoadingMore = false;
    app.fn.switchView('discover');

    if (app.vars.el.discoverEmpty) app.vars.el.discoverEmpty.classList.add('hidden');
    if (app.vars.el.searchResultsContainer) {
      app.vars.el.searchResultsContainer.classList.remove('hidden', 'view-hidden');
      app.vars.el.searchResultsContainer.style.display = '';
    }
    if (app.vars.el.searchResults) {
      app.vars.el.searchResults.classList.remove('hidden', 'view-hidden');
      app.vars.el.searchResults.style.display = '';
    }
    if (typeof app.fn.syncHomeAmbientVisibility === 'function') app.fn.syncHomeAmbientVisibility();

    ensureSearchLayoutDOM();
    ['search-artist-card-container', 'search-top-result-col', 'search-top-songs-list', 'search-library-container', 'search-artists-container', 'search-lyrics-container', 'search-albums-container', 'search-playlists-container'].forEach((id) => {
      const node = document.getElementById(id);
      if (node) node.innerHTML = '';
    });

    if (isSupportedMusicUrl(rawTrimmed)) {
      app.vars.state._activeSearchCtx = { token: searchToken, query: rawTrimmed, tracks: [], artists: [], albums: [], library: { playlists: [], tracks: [] }, lyricsFetched: false };
      if (app.vars.el.searchTracksList) renderM3SearchLoader(app.vars.el.searchTracksList);
      await resolveAndOpenMusicUrl(rawTrimmed, searchToken);
      return;
    }

    const libMatches = searchUserLibrary(trimmedQuery, { playlists: 6, tracks: 10 });
    app.vars.state._activeSearchCtx = {
      token: searchToken,
      query: trimmedQuery,
      tracks: [],
      artists: [],
      albums: [],
      library: libMatches,
      lyricsFetched: false
    };
    renderLibrarySearchResults(libMatches, searchToken);
    updateSmartTopResult(searchToken);

    if (!navigator.onLine) {
      if (app.vars.el.searchTracksList) {
        if (libMatches.playlists.length > 0 || libMatches.tracks.length > 0) {
          app.vars.el.searchTracksList.innerHTML = '<div class="empty-hint" style="padding:18px 12px;">Offline: showing matches from your saved library.</div>';
        } else {
          stopM3SearchLoaderWithError(app.vars.el.searchTracksList, 'Offline: no internet connection');
        }
      }
      return;
    }

    if (getAdv('albums', true) && trimmedQuery.length >= 2) {
      fetchAlbumsForSearch(trimmedQuery, searchToken);
    }
    if (trimmedQuery.length >= 2) {
      fetchPlaylistsForSearch(trimmedQuery, searchToken);
    }
    const showArtists = localStorage.getItem('ailu_search_artists') !== '0';
    if (showArtists && trimmedQuery.length >= 2) {
      fetchArtistsForSearch(trimmedQuery, searchToken);
    }
    const wordCount = trimmedQuery.split(/\s+/).filter(Boolean).length;
    const isLyricsTab = typeof app.vars.currentSearchFilter !== 'undefined' && app.vars.currentSearchFilter === 'lyrics';
    if (isExplicitLyricsPrefix || isLyricsTab || wordCount >= 3 || /^["“]/.test(rawTrimmed)) {
      fetchLyricsForSearch(trimmedQuery, searchToken, isLyricsTab || isExplicitLyricsPrefix);
    }

    if (app.vars.el.searchTracksList) {
      renderM3SearchLoader(app.vars.el.searchTracksList);
    }

    try {
      const searchPlat = localStorage.getItem('ailu_library_enabled') !== '0' ? 'ailulibrary' : app.vars.state.platform;
      const searchUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/search?q=${encodeURIComponent(trimmedQuery)}&platform=${searchPlat}&limit=16&offset=0`;
      const res = await fetch(searchUrl);
      const data = await res.json();
      if (app.vars.state.searchToken !== searchToken) return;

      if (!data.success || !data.tracks) {
        if (app.vars.state.platform === 'ytmusic') app.vars.showToast('YouTube Music is unavailable');
        throw new Error(data.error || 'Failed to load search results');
      }

      data.tracks = rankSearchTracks(trimmedQuery, data.tracks);
      app.vars.state.searchResults = data.tracks;
      app.vars.state.searchOffset = data.tracks.length;
      app.vars.state.searchHasMore = !!data.hasMore;
      if (app.vars.state._activeSearchCtx && app.vars.state._activeSearchCtx.token === searchToken) {
        app.vars.state._activeSearchCtx.tracks = data.tracks;
      }
      const firstThumb = data.tracks.length ? app.fn.getTrackThumbUrl(data.tracks[0]) : '';
      setSearchIconCover(firstThumb);
      if (!opts.fromTypingPause) {
        recordSearchQuery(trimmedQuery, firstThumb);
      }
      prefetchVisibleTracks(data.tracks);

      requestAnimationFrame(() => {
        renderSpotifySearchResults(data.tracks, trimmedQuery, searchToken);
      });
    } catch (err) {
      if (app.vars.state.searchToken !== searchToken) return;
      console.error('Search error:', err);
      const isOff = !navigator.onLine;
      if (app.vars.el.searchTracksList) {
        stopM3SearchLoaderWithError(app.vars.el.searchTracksList, isOff ? 'Offline: no internet connection' : (err && err.message ? err.message : String(err)));
      }
    }
  }

export function register() {
  app.fn.openTrackAlbum = openTrackAlbum;
  app.fn.updateRowFade = updateRowFade;
  app.fn.bindHorizontalWheel = bindHorizontalWheel;
  app.fn.renderM3SearchLoader = renderM3SearchLoader;
  app.fn.refreshCachedSpinners = refreshCachedSpinners;
  app.fn.recordSearchTrack = recordSearchTrack;
  app.fn.initSearchHistory = initSearchHistory;
  app.fn.clearQueuedStreamPrefetch = clearQueuedStreamPrefetch;
  app.fn.prioritizeTrackStream = prioritizeTrackStream;
  app.fn.enqueueStreamPrefetch = enqueueStreamPrefetch;
  app.fn.prefetchVisibleTracks = prefetchVisibleTracks;
  app.fn.performSearch = performSearch;
}

export async function init() {
window.openTrackAlbum = openTrackAlbum;
window.updateRowFade = updateRowFade;
window.bindHorizontalWheel = bindHorizontalWheel;
window.attachAllHorizontalScroll = attachAllHorizontalScroll;
app.vars.DEFAULT_SPINNER_SHAPE_PATH = 'M-148.0,-0.0L-142.9,-10.0L-138.6,-19.5L-136.1,-28.9L-135.0,-38.7L-135.3,-49.2L-135.0,-60.1L-132.9,-70.7L-129.1,-80.7L-123.7,-89.9L-116.8,-98.0L-108.6,-104.9L-99.4,-110.3L-89.2,-114.2L-78.5,-116.4L-68.6,-118.8L-59.7,-122.4L-51.5,-127.4L-43.5,-134.0L-35.1,-140.7L-25.7,-145.9L-15.7,-149.4L-5.3,-151.1L5.3,-151.1L15.7,-149.4L25.7,-145.9L35.1,-140.7L43.5,-134.0L51.5,-127.4L59.7,-122.4L68.6,-118.8L78.5,-116.4L89.2,-114.2L99.4,-110.3L108.6,-104.9L116.8,-98.0L123.7,-89.9L129.1,-80.7L132.9,-70.7L135.0,-60.1L135.3,-49.2L135.0,-38.7L136.1,-28.9L138.6,-19.5L142.9,-10.0L148.0,0.0L151.6,10.6L153.1,21.5L152.8,32.5L150.6,43.2L146.6,53.4L140.9,62.8L133.6,71.1L124.9,78.1L116.5,84.6L109.6,92.0L103.9,100.4L99.3,110.3L94.2,120.6L87.6,129.8L79.4,137.6L70.1,143.7L59.9,148.2L49.0,150.7L37.7,151.3L26.4,149.8L15.4,146.9L5.1,145.2L-5.1,145.2L-15.4,146.9L-26.4,149.8L-37.7,151.3L-49.0,150.7L-59.9,148.2L-70.1,143.7L-79.4,137.6L-87.6,129.8L-94.2,120.6L-99.3,110.3L-103.9,100.4L-109.6,92.0L-116.5,84.6L-124.9,78.1L-133.6,71.1L-140.9,62.8L-146.6,53.4L-150.6,43.2L-152.8,32.5L-153.1,21.5L-151.6,10.6Z';
cachedSpinners = [];
window.refreshCachedSpinners = refreshCachedSpinners;
startButtonShapeSpinners();
SEARCH_HISTORY_KEY = 'ailu_search_history_v2';
VERIFIED_CHECK_SVG = '<svg class="verified-check" width="14" height="14" viewBox="0 0 24 24" aria-label="Verified artist"><circle cx="12" cy="12" r="11" fill="currentColor"></circle><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="var(--md-sys-color-on-primary, #000)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
if (!localStorage.getItem('ailu_search_v2_artists_migrated')) {
    localStorage.setItem('ailu_search_v2_artists_migrated', '1');
    localStorage.setItem('ailu_search_artists', '1');
    const btnArtistsToggle = document.getElementById('btn-search-artists');
    if (btnArtistsToggle) btnArtistsToggle.classList.add('active');
  }
window.isSupportedMusicUrl = isSupportedMusicUrl;
window.searchUserLibrary = searchUserLibrary;
streamPrefetchQueue = [];
streamPrefetchActive = 0;
STREAM_PREFETCH_MAX = 2;
SEARCH_STREAM_PREFETCH_LIMIT = 4;
prefetchedTrackKeys = new Set();
window.updateSmartTopResult = updateSmartTopResult;
window.fetchLyricsForSearch = fetchLyricsForSearch;
if (app.vars.el.mainContent) {
    let mainScrollRaf = 0;
    app.vars.el.mainContent.addEventListener('scroll', () => {
      if (app.vars.state.currentView !== 'discover' || !app.vars.state.searchHasMore || app.vars.state.searchLoadingMore || !app.vars.state.searchQuery) return;
      if (mainScrollRaf) return;
      mainScrollRaf = requestAnimationFrame(async () => {
        mainScrollRaf = 0;
        const isSearchShowing = (app.vars.el.searchResults && !app.vars.el.searchResults.classList.contains('hidden')) || (app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden'));
        if (app.vars.state.currentView === 'discover' && isSearchShowing) {
          if (app.vars.el.mainContent.scrollTop + app.vars.el.mainContent.clientHeight >= app.vars.el.mainContent.scrollHeight - 280) {
          if (app.vars.state.searchHasMore && !app.vars.state.searchLoadingMore && app.vars.state.searchQuery) {
            app.vars.state.searchLoadingMore = true;
            try {
              const searchPlat = localStorage.getItem('ailu_library_enabled') !== '0' ? 'ailulibrary' : app.vars.state.platform;
              const reqToken = app.vars.state.searchToken;
              const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search?q=${encodeURIComponent(app.vars.state.searchQuery)}&platform=${searchPlat}&limit=12&offset=${app.vars.state.searchOffset}`);
              const moreData = await res.json();
              if (app.vars.state.searchToken !== reqToken) return;
              if (moreData && moreData.success && Array.isArray(moreData.tracks) && moreData.tracks.length > 0) {
                const moreTracks = moreData.tracks;
                const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
                const startIdx = (app.vars.state.searchResults || []).length;
                app.vars.state.searchResults = (app.vars.state.searchResults || []).concat(moreTracks);
                if (app.vars.el.searchTracksList) app.vars.el.searchTracksList._virtualTracks = app.vars.state.searchResults;
                if (app.vars.el.searchTracksList) {
                  const fragment = document.createDocumentFragment();
                  moreTracks.forEach((t, i) => {
                    const row = app.fn.createTrackRow(t, startIdx + i, currentCanonicalId, 'search', app.vars.state.searchResults, app.vars.el.searchTracksList);
                    fragment.appendChild(row);
                  });
                  app.vars.el.searchTracksList.appendChild(fragment);
                  if (typeof app.fn.applySearchFilter === 'function') app.fn.applySearchFilter(app.vars.currentSearchFilter);
                }
                app.vars.state.searchOffset += moreTracks.length;
                app.vars.state.searchHasMore = !!moreData.hasMore;
                prefetchVisibleTracks(moreTracks);
              } else {
                app.vars.state.searchHasMore = false;
              }
            } catch (err) {
              console.error('Infinite scroll search error:', err);
            } finally {
              app.vars.state.searchLoadingMore = false;
            }
          }
        }
      }
      });
    }, { passive: true });
  }
app.vars.explicitTrackCache = window.explicitTrackCache || new Set();
window.explicitTrackCache = app.vars.explicitTrackCache;
window.isLyricsExplicit = app.fn.isLyricsExplicit;
window.isTrackExplicit = app.fn.isTrackExplicit;
app.vars.isShareInProgress = false;
window.executeCopyShareLink = app.fn.executeCopyShareLink;
window.addTrackToQueue = app.fn.addTrackToQueue;
app.vars.ctxMenuEl = null;
app.vars.ctxMenuOpenedAt = 0;
app.vars.tgTipEl = null;
app.vars.tgTipHideTimer = null;
app.vars.tgTipDwellTimer = null;
app.vars.tgTipCountTimer = null;
app.vars.lastCountedTipTs = 0;
app.vars.lastCountedTrackKey = '';
app.vars.ctxMenuCtrl = (window.AiluModules && window.AiluModules.contextMenu)
    ? window.AiluModules.contextMenu.createContextMenuController({
      translate: (s) => (typeof app.fn.t === 'function' ? app.fn.t(s) : s),
      escapeHtml: (s) => (typeof app.vars.escapeHtml === 'function' ? app.vars.escapeHtml(s) : String(s ?? ''))
    })
    : null;
window.rescanTracksToCurrentPlatform = app.fn.rescanTracksToCurrentPlatform;
}
