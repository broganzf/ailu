import { app } from '../../runtime/app-context.js';


function createPlaylist(name, initialTracks = [], cover = '', extra = {}) {
    if (!name || !name.trim()) return;
    const newPl = {
      id: 'pl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: name.trim(),
      tracks: Array.isArray(initialTracks)
        ? initialTracks.map(t => (t && typeof t.addedAt === 'number') ? t : app.fn.stampAddedAt(t))
        : [],
      ...(extra && typeof extra === 'object' ? extra : {})
    };
    if (cover && typeof cover === 'string' && cover.trim()) {
      newPl.cover = cover.trim();
    }
    if ((newPl.importedPlatform || newPl.syncPlatform) && !newPl.importedAt) {
      newPl.importedAt = Date.now();
    }
    app.vars.state.playlists.push(newPl);
    localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
    app.fn.renderPlaylistsList();
    if (!extra || !extra.skipOpen) {
      openPlaylistDetail(newPl.id);
    }
    if (typeof app.fn.hydrateMissingPlaylistCovers === 'function') {
      app.fn.hydrateMissingPlaylistCovers(newPl);
    }
    return newPl;
  }

function formatRelativeTime(ts) {
    const helpers = window.AiluModules && window.AiluModules.playlistHelpers;
    if (helpers && typeof helpers.formatRelativeTime === 'function') {
      return helpers.formatRelativeTime(ts);
    }
    return 'just now';
  }

function getPlaylistImportInfo(pl) {
    const helpers = window.AiluModules && window.AiluModules.playlistHelpers;
    if (helpers && typeof helpers.getPlaylistImportInfo === 'function') {
      return helpers.getPlaylistImportInfo(pl);
    }
    return null;
  }

function getLibrarySnapshotForSmart() {
    return {
      favorites: app.vars.state.favorites || [],
      playlists: app.vars.state.playlists || [],
      localTracks: app.vars.state.localTracks || [],
      localFiles: app.vars.state.localFiles || [],
      history: app.vars.state.history || []
    };
  }

function getPlatformIconSvg(platform) {
    const p = String(platform || '').toLowerCase();
    if (p === 'spotify') {
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="#1ED760"><path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424c-.18.295-.563.387-.857.207-2.35-1.434-5.308-1.758-8.793-.963-.335.077-.67-.133-.746-.469-.077-.334.132-.67.467-.747 3.812-.871 7.085-.506 9.721 1.107.294.18.387.564.208.865zm1.224-2.72c-.226.367-.706.482-1.072.257-2.687-1.652-6.785-2.131-9.965-1.166-.413.127-.848-.106-.973-.517-.125-.413.108-.848.52-.973 3.632-1.102 8.147-.568 11.233 1.328.366.226.481.707.257 1.071zm.105-2.835C14.692 8.95 8.085 8.731 4.708 9.756c-.494.15-1.018-.129-1.168-.623-.15-.495.13-1.018.624-1.168 3.943-1.197 11.23-.944 15.045 1.32.444.264.59.84.327 1.284-.264.444-.84.59-1.284.327z"/></svg>';
    }
    if (p === 'apple') {
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="#FA243C"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.58-.71.97-1.7 1.01-2.69-.85.04-1.88.58-2.49 1.29-.54.63-.98 1.64-.86 2.62.95.07 1.76-.51 2.34-1.22z"/></svg>';
    }
    if (p === 'vk') {
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="#0077FF"><path d="M15.684 0H8.316C1.592 0 0 1.592 0 8.316v7.368C0 22.408 1.592 24 8.316 24h7.368C22.408 24 24 22.408 24 15.684V8.316C24 1.592 22.408 0 15.684 0zm3.692 16.945h-1.668c-.63 0-.824-.5-1.957-1.636-1-.986-1.443-1.113-1.689-1.113-.346 0-.444.1-.444.577v1.547c0 .414-.133.625-1.23.625-1.815 0-3.83-1.101-5.253-3.155-2.14-3.033-2.73-5.319-2.73-5.787 0-.256.1-.495.59-.495h1.668c.444 0 .61.205.78.69.854 2.476 2.28 4.646 2.872 4.646.222 0 .324-.102.324-.662V9.827c-.07-.946-.554-1.026-.554-1.365 0-.166.138-.33.364-.33h2.3c.312 0 .424.164.424.536v3.29c0 .354.156.495.259.495.223 0 .408-.141.818-.55 1.254-1.405 2.148-3.565 2.148-3.565.118-.256.326-.406.77-.406h1.668c.501 0 .607.256.499.614-.205.952-2.186 3.73-2.287 3.883-.242.36-.337.52 0 .967.238.32 1.026.997 1.554 1.611.968 1.121 1.705 2.062 1.902 2.712.197.64-.108.971-.74.971z"/></svg>';
    }
    if (p === 'yandex') {
      return '<svg width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#FC3F1D"/><path fill="#fff" d="M13.5 17.5h-2.1l-3.2-6.5v6.5H6.2V6.5h2.2l3.2 6.4V6.5h1.9v11z"/></svg>';
    }
    if (p === 'youtube' || p === 'ytmusic') {
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="#FF0000"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>';
    }
    if (p === 'soundcloud') {
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="#FF5500"><path d="M11.56 8.87V17h8.77c1.47 0 2.67-1.19 2.67-2.66s-1.2-2.67-2.67-2.67c-.24 0-.46.03-.68.1-.38-1.74-1.92-3.03-3.76-3.03-.89 0-1.72.3-2.39.81-.35-.4-.83-.68-1.94-.68zm-1.5 1.48v6.65h.75V9.75c-.28.16-.54.36-.75.6zm-1.5.73v5.92h.75v-6.3c-.28.11-.53.24-.75.38zm-1.5.38v5.54h.75v-5.74c-.27.05-.52.12-.75.2zm-1.5.21v5.33h.75v-5.42c-.27.01-.52.05-.75.09zm-1.5.17v5.16h.75v-5.2c-.26 0-.51.01-.75.04zm-1.5.34v4.82h.75v-4.88c-.26.01-.51.03-.75.06zm-1.5.4v4.42h.75v-4.47c-.26.01-.5.03-.75.05zm-1.06.65v3.77h.75v-3.8c-.26.01-.5.02-.75.03z"/></svg>';
    }
    if (p === 'tiktok') {
      return '<svg width="20" height="20" viewBox="0 0 24 24"><path fill="#25F4EE" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" transform="translate(1, 1)"/><path fill="#FE2C55" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" transform="translate(-1, -1)"/><path fill="#FFFFFF" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>';
    }
    if (p === 'deezer') {
      return '<svg width="20" height="20" viewBox="0 0 24 24" fill="#A238FF"><path d="M18.8 6.7h4.8v2.7h-4.8zm0 3.7h4.8v2.7h-4.8zm0 3.7h4.8v2.7h-4.8zm0 3.7h4.8v2.7h-4.8zM12.6 10.4h4.8v2.7h-4.8zm0 3.7h4.8v2.7h-4.8zm0 3.7h4.8v2.7h-4.8zM6.3 14.1h4.8v2.7H6.3zm0 3.7h4.8v2.7H6.3zM0 17.8h4.8v2.7H0z"/></svg>';
    }
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>';
  }

async function syncPlaylistTracks(pl) {
    if (!pl || !pl.syncUrl) return;
    try {
      let rawTracks = [];
      let remoteName = '';
      let remoteCover = '';

      const isSpotify = (pl.syncPlatform === 'spotify') || (typeof pl.syncUrl === 'string' && pl.syncUrl.includes('spotify.com'));
      if (isSpotify) {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-import?url=${encodeURIComponent(pl.syncUrl)}`, { headers: typeof app.vars.spotifyHeaders !== 'undefined' ? app.vars.spotifyHeaders : {} });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks)) {
          return;
        }
        rawTracks = data.tracks;
        remoteName = data.name || '';
        remoteCover = data.cover || '';
      } else {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/playlist-import?url=${encodeURIComponent(pl.syncUrl)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data || !data.success || !Array.isArray(data.tracks)) {
          return;
        }
        rawTracks = data.tracks;
        remoteName = data.name || '';
        remoteCover = data.cover || '';
      }

      const foundTracks = await app.fn.matchSpotifyTracks(rawTracks, remoteName || pl.name, null, { playlistCover: remoteCover || pl.cover || '', silent: true });
      if (!Array.isArray(foundTracks)) return;

      const existingMap = new Map();
      for (const tr of (pl.tracks || [])) {
        const key = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(tr) : '') || `${(tr.artist || '').trim().toLowerCase()} - ${(tr.title || '').trim().toLowerCase()}`;
        if (key) existingMap.set(key, tr);
      }

      const mergedTracks = foundTracks.map(tr => {
        const key = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(tr) : '') || `${(tr.artist || '').trim().toLowerCase()} - ${(tr.title || '').trim().toLowerCase()}`;
        const old = existingMap.get(key);
        if (old) {
          return { ...tr, addedAt: old.addedAt || tr.addedAt || Date.now() };
        }
        return app.fn.stampAddedAt(tr);
      });

      pl.tracks = mergedTracks;
      pl.lastSyncedAt = Date.now();
      pl.updatedAt = Date.now();
      if (!pl.cover && remoteCover) pl.cover = remoteCover;

      localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
      app.fn.renderPlaylistsList();
      if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === pl.id) {
        openPlaylistDetail(pl.id);
      }
      if (typeof app.fn.hydrateMissingPlaylistCovers === 'function') {
        app.fn.hydrateMissingPlaylistCovers(pl);
      }
    } catch (err) {
      console.warn('[SyncPlaylist] error:', err);
    }
  }

function updatePlaylistTracksUpper(pl) {
    if (!pl) return;
    const query = app.vars.el.playlistSearchInput ? app.vars.el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filtered = pl.tracks;
    if (query) {
      filtered = pl.tracks.filter(t =>
        (t.title && t.title.toLowerCase().includes(query)) ||
        (t.artist && t.artist.toLowerCase().includes(query))
      );
    }
    filtered = app.fn.sortTracksFor('playlist', filtered, pl.id);
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${app.fn.formatPlaylistDuration(totalSec)}` : '';
    if (app.vars.el.playlistDetailCount) {
      app.vars.el.playlistDetailCount.textContent = (query ? `${filtered.length} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    }
    if (app.vars.el.playlistTracksList) app.fn.renderTracks(app.vars.el.playlistTracksList, filtered, 'playlist');
    if (typeof app.fn.prefetchVisibleTracks === 'function' && Array.isArray(filtered) && filtered.length > 0) {
      app.fn.prefetchVisibleTracks(filtered);
    }
    app.fn.renderPlaylistsList();
  }

function renderPlaylistRecsRows(recs, pl, listEl, sec) {
    if (!listEl) return;
    if (listEl._renderedRecs === recs && listEl.children.length > 0) return;
    listEl._renderedRecs = recs;
    listEl.innerHTML = '';
    listEl.style.paddingTop = '0px';
    listEl.style.paddingBottom = '0px';
    if (!Array.isArray(recs) || recs.length === 0) {
      if (sec) sec.classList.add('hidden');
      return;
    }
    if (sec) sec.classList.remove('hidden');

    const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
    recs.forEach((track, idx) => {
      const row = app.fn.createTrackRow(track, idx, currentCanonicalId, 'playlist-rec', recs, listEl);
      const actions = row.querySelector('.track-row-actions');
      if (actions) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-add-rec-to-pl';
        addBtn.title = 'Add to playlist';
        addBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
        addBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          e.preventDefault();
          const stamped = typeof app.fn.stampAddedAt === 'function' ? app.fn.stampAddedAt(track) : { ...track, addedAt: Date.now() };
          if (!Array.isArray(pl.tracks)) pl.tracks = [];
          pl.tracks.push(stamped);
          try {
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
          } catch (_) {}

          const cached = app.vars.playlistRecsCache.get(pl.id);
          if (Array.isArray(cached)) {
            const cIdx = cached.findIndex(t => (t.id && t.id === track.id) || (typeof app.fn.isSameTrack === 'function' && app.fn.isSameTrack(t, track)));
            if (cIdx !== -1) cached.splice(cIdx, 1);
          }

          row.remove();
          if (listEl.querySelectorAll('.track-row').length === 0 && sec) {
            sec.classList.add('hidden');
          }

          if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === pl.id) {
            animateAddPlaylistTrackRows([stamped], pl);
            app.fn.renderPlaylistsList();
          } else {
            updatePlaylistTracksUpper(pl);
          }
        });
        actions.appendChild(addBtn);
      }
      listEl.appendChild(row);
    });
  }

async function loadPlaylistRecommendations(pl, forceRefresh = false) {
    const sec = document.getElementById('playlist-recs-section');
    const listEl = document.getElementById('playlist-recs-list');
    if (!sec || !listEl) return;

    if (localStorage.getItem('ailu_show_playlist_recs') === '0') {
      sec.classList.add('hidden');
      return;
    }

    if (!pl || !Array.isArray(pl.tracks) || pl.tracks.length === 0) {
      sec.classList.add('hidden');
      return;
    }

    sec.classList.remove('hidden');
    if (!forceRefresh && app.vars.playlistRecsCache.has(pl.id)) {
      renderPlaylistRecsRows(app.vars.playlistRecsCache.get(pl.id) || [], pl, listEl, sec);
      return;
    }

    const rawSeeds = [...pl.tracks.slice(0, 3), ...pl.tracks.slice(-3)];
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
      ids: pl.tracks.map(t => t && t.id).filter(Boolean),
      keys: pl.tracks.map(t => t && (typeof app.fn.getTrackNormalizedKey === 'function' ? app.fn.getTrackNormalizedKey(t.artist, t.title) : `${t.artist} - ${t.title}`)).filter(Boolean)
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
        const existingIds = new Set(pl.tracks.map(t => t && t.id).filter(Boolean));
        const existingCanon = new Set(pl.tracks.map(t => t && (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : t.id)).filter(Boolean));
        const existingKeys = new Set(pl.tracks.map(t => t && (typeof app.fn.getTrackNormalizedKey === 'function' ? app.fn.getTrackNormalizedKey(t.artist, t.title) : '')).filter(Boolean));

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
      console.error('Failed to fetch playlist recommendations', err);
    }

    app.vars.playlistRecsCache.set(pl.id, recs);
    if (app.vars.state.currentPlaylistId === pl.id) {
      renderPlaylistRecsRows(recs, pl, listEl, sec);
    }
  }

function updatePlaylistTitleFit() {
    const titleEl = app.vars.el.playlistDetailTitle || document.getElementById('playlist-detail-title');
    if (!titleEl) return;
    const text = (titleEl.textContent || '').trim();
    const len = text.length;
    titleEl.classList.remove('title-size-md', 'title-size-lg', 'title-overflow-mask');

    if (len > 32) {
      titleEl.classList.add('title-size-lg');
    } else if (len > 15) {
      titleEl.classList.add('title-size-md');
    }

    requestAnimationFrame(() => {
      if (titleEl.scrollWidth > titleEl.clientWidth + 2) {
        if (!titleEl.classList.contains('title-size-lg')) {
          if (titleEl.classList.contains('title-size-md')) {
            titleEl.classList.remove('title-size-md');
            titleEl.classList.add('title-size-lg');
          } else {
            titleEl.classList.add('title-size-md');
          }
        }
        if (titleEl.scrollWidth > titleEl.clientWidth + 2) {
          titleEl.classList.add('title-overflow-mask');
        }
      }
    });
  }

function openPlaylistDetail(playlistId) {
    const pl = app.vars.state.playlists.find(p => p.id === playlistId);
    if (!pl) return;
    if (pl.isSmart && pl.smartRules && window.AiluModules && window.AiluModules.smartPlaylists) {
      pl.tracks = window.AiluModules.smartPlaylists.evaluateSmartPlaylist(pl.smartRules, getLibrarySnapshotForSmart());
      app.fn.renderPlaylistsList();
    }
    app.vars.state.currentPlaylistId = playlistId;
    app.vars.state.currentPlaylist = pl;
    pl.lastOpenedAt = Date.now();
    if (Array.isArray(pl.tracks)) {
      pl.tracks.forEach(t => { if (t && t._unavailNotice && !t.isUnavailable) delete t._unavailNotice; });
    }
    if (app.vars.el.playlistDetailTitle) {
      app.vars.el.playlistDetailTitle.textContent = pl.name || 'Untitled';
      app.vars.el.playlistDetailTitle.contentEditable = 'false';
      app.vars.el.playlistDetailTitle.classList.remove('playlist-inline-editable', 'is-editing');
      updatePlaylistTitleFit();
      const editBtn = app.vars.el.btnEditPlaylistTitle || document.getElementById('btn-edit-playlist-title');
      if (editBtn) {
        editBtn.onclick = (e) => {
          e.stopPropagation();
          app.vars.el.playlistDetailTitle.contentEditable = 'plaintext-only';
          app.vars.el.playlistDetailTitle.classList.add('playlist-inline-editable', 'is-editing');
          app.vars.el.playlistDetailTitle.focus();
          try {
            const range = document.createRange();
            range.selectNodeContents(app.vars.el.playlistDetailTitle);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch (_) {}
        };
      }
      app.vars.el.playlistDetailTitle.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          app.vars.el.playlistDetailTitle.blur();
        }
      };
      app.vars.el.playlistDetailTitle.onblur = () => {
        const newName = app.vars.el.playlistDetailTitle.textContent.trim() || pl.name || 'Untitled';
        if (pl.name !== newName) {
          pl.name = newName;
          localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
          app.fn.renderPlaylistsList();
        }
        app.vars.el.playlistDetailTitle.textContent = pl.name;
        app.vars.el.playlistDetailTitle.contentEditable = 'false';
        app.vars.el.playlistDetailTitle.classList.remove('playlist-inline-editable', 'is-editing');
        updatePlaylistTitleFit();
      };
    }

    if (app.vars.el.playlistDetailTitle) {
      const oldBadge = document.getElementById('playlist-sync-badge');
      if (oldBadge) oldBadge.remove();

      let syncWrap = document.getElementById('playlist-sync-wrap');
      if (pl.syncEnabled === true && pl.syncUrl) {
        if (!syncWrap) {
          syncWrap = document.createElement('span');
          syncWrap.id = 'playlist-sync-wrap';
          syncWrap.className = 'playlist-sync-wrap';
          syncWrap.innerHTML = `
            <button type="button" class="playlist-sync-btn" id="btn-playlist-sync" aria-label="Synchronize playlist">
              <svg class="sync-check-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
              <svg class="sync-spin-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                <path d="M3 3v5h5"/>
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
                <path d="M16 16h5v5"/>
              </svg>
            </button>
            <span class="playlist-sync-tip" id="playlist-sync-tip">
              <span class="sync-tip-head">${typeof app.fn.t === 'function' ? app.vars.escapeHtml(app.fn.t('Playlist synchronization')) : 'Playlist synchronization'}</span>
              <span class="sync-tip-body" id="sync-tip-time"></span>
              <span class="sync-tip-cta">${typeof app.fn.t === 'function' ? app.vars.escapeHtml(app.fn.t('Click to sync now')) : 'Click to sync now'}</span>
            </span>
          `;
          app.vars.el.playlistDetailTitle.parentNode.insertBefore(syncWrap, app.vars.el.playlistDetailTitle.nextSibling);
        }
        const timeAgoStr = typeof formatRelativeTime === 'function' ? formatRelativeTime(pl.lastSyncedAt || Date.now()) : 'just now';
        const syncTipTime = syncWrap.querySelector('#sync-tip-time');
        const lastSyncLabel = typeof app.fn.t === 'function' ? app.fn.t('Last synchronization') : 'Last synchronization';
        if (syncTipTime) {
          syncTipTime.textContent = `${lastSyncLabel}: ${timeAgoStr}`;
        }
        syncWrap.classList.remove('hidden');
        syncWrap.style.display = 'inline-flex';
        const syncBtn = syncWrap.querySelector('.playlist-sync-btn');
        if (syncBtn) {
          syncBtn.onclick = async (e) => {
            e.stopPropagation();
            if (syncBtn.classList.contains('syncing')) return;
            syncBtn.classList.add('syncing');
            try {
              await syncPlaylistTracks(pl);
            } finally {
              syncBtn.classList.remove('syncing');
              openPlaylistDetail(pl.id);
            }
          };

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
        <span class="playlist-import-source-icon" aria-label="${app.vars.escapeHtml(importInfo.platform)}">
          ${getPlatformIconSvg(importInfo.platform)}
        </span>
        <div class="playlist-import-tooltip" role="tooltip">${app.vars.escapeHtml(timeAgoStr)}</div>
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
          localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
        }
        descEl.textContent = pl.description || '';
      };
    }
    const query = app.vars.el.playlistSearchInput ? app.vars.el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filtered = pl.tracks;
    if (query) {
      filtered = pl.tracks.filter(t =>
      (t.title && t.title.toLowerCase().includes(query)) ||
      (t.artist && t.artist.toLowerCase().includes(query))
      );
    }
    filtered = app.fn.sortTracksFor('playlist', filtered, pl.id);
    if (app.vars.el.playlistSort) {
      app.vars.el.playlistSort.value = app.fn.getTrackSortMode('playlist');
      const plLabel = document.getElementById('playlist-sort-label');
      const plMenu = document.getElementById('playlist-sort-menu');
      if (plMenu) {
        plMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const isSel = opt.dataset.value === app.vars.el.playlistSort.value;
          opt.classList.toggle('selected', isSel);
          if (isSel && plLabel) plLabel.textContent = opt.textContent;
        });
      }
    }
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${app.fn.formatPlaylistDuration(totalSec)}` : '';
    if (app.vars.el.playlistDetailCount) app.vars.el.playlistDetailCount.textContent = (query ? `${filtered.length} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    const detailCover = document.getElementById('playlist-detail-cover');
    if (detailCover) {
      app.fn.renderPlaylistCover(detailCover, pl, 204);
      detailCover.style.cursor = 'pointer';
      detailCover.onclick = async () => {
        if (detailCover._zoomedFlag) return;
        if (window.electronAPI && window.electronAPI.pickMedia) {
          const url = await window.electronAPI.pickMedia();
          if (url) {
            pl.cover = url;
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            openPlaylistDetail(playlistId);
          }
        }
      };
      if (typeof app.fn.bindCoverHoldZoom === 'function') app.fn.bindCoverHoldZoom(detailCover);
    }
    const coverSrc = (pl && pl.cover) ? app.fn.proxiedThumb(pl.cover) : ((pl.tracks && pl.tracks[0]) ? app.fn.getTrackThumbUrl(pl.tracks[0]) : '');
    const headerEl = app.vars.el.viewPlaylistDetail ? app.vars.el.viewPlaylistDetail.querySelector('.playlist-detail-header') : document.querySelector('.playlist-detail-header');
    const plHeroFx = document.getElementById('playlist-hero-fx');
    if (plHeroFx && headerEl) {
      if (plHeroFx.parentElement !== headerEl) {
        headerEl.prepend(plHeroFx);
      }
    }
    if (coverSrc) {
      app.fn.getCoverDominantColors(coverSrc).then(([domColor]) => {
        if (app.vars.state.currentPlaylistId === playlistId) {
          if (app.vars.el.viewPlaylistDetail) app.vars.el.viewPlaylistDetail.style.setProperty('--playlist-accent-color', domColor);
          if (plHeroFx) plHeroFx.style.setProperty('--playlist-accent-color', domColor);
          if (headerEl) headerEl.style.setProperty('--playlist-accent-color', domColor);
          document.documentElement.style.setProperty('--playlist-accent-color', domColor);
        }
      });
    } else {
      if (app.vars.el.viewPlaylistDetail) app.vars.el.viewPlaylistDetail.style.removeProperty('--playlist-accent-color');
      if (plHeroFx) plHeroFx.style.removeProperty('--playlist-accent-color');
      if (headerEl) headerEl.style.setProperty('--playlist-accent-color', 'var(--md-sys-color-primary)');
      document.documentElement.style.removeProperty('--playlist-accent-color');
    }
    if (app.vars.el.playlistTracksList) app.fn.renderTracks(app.vars.el.playlistTracksList, filtered, 'playlist');
    switchView('playlist-detail');
    app.fn.renderPlaylistsList();
    loadPlaylistRecommendations(pl, false);
    app.fn.refreshOverflowFades();
    hydrateMissingPlaylistAlbums(pl);
  }

async function hydrateMissingPlaylistAlbums(pl) {
    if (!pl || !Array.isArray(pl.tracks) || !app.vars.state.serverPort) return;
    const missing = pl.tracks.filter(tr => tr && !tr.album && tr.artist && tr.title && tr.platform !== 'local').slice(0, 20);
    if (missing.length === 0) return;
    const token = ++app.vars._albumHydrateToken;
    let mutated = false;
    for (const tr of missing) {
      if (token !== app.vars._albumHydrateToken || app.vars.state.currentPlaylistId !== pl.id) break;
      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/track-cover?artist=${encodeURIComponent(tr.artist || '')}&title=${encodeURIComponent(tr.title || '')}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.album) {
            tr.album = String(data.album).trim();
            if (!tr.thumbnail && data.cover) tr.thumbnail = data.cover;
            mutated = true;
            if (app.vars.state.currentPlaylistId === pl.id && app.vars.el.playlistTracksList) {
              app.vars.el.playlistTracksList.querySelectorAll('.track-row').forEach(row => {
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
        localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
      } catch (_) {}
    }
  }

function animateRemovePlaylistTrackRow(trackId, pl, sourceRow = null) {
    if (!app.vars.el.playlistTracksList) return;
    let targetRow = sourceRow;
    if (!targetRow || !targetRow.isConnected) {
      app.vars.el.playlistTracksList.querySelectorAll('.track-row').forEach(r => {
        if (!targetRow && ((r._trackData && (r._trackData.id === trackId || (typeof app.fn.getTrackCanonicalId === 'function' && app.fn.getTrackCanonicalId(r._trackData) === trackId))) || (r.dataset && (r.dataset.trackId === trackId || r.dataset.canonicalId === trackId)))) {
          targetRow = r;
        }
      });
    }

    const query = app.vars.el.playlistSearchInput ? app.vars.el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filteredCount = pl.tracks.length;
    if (query) {
      filteredCount = pl.tracks.filter(t =>
        (t.title && t.title.toLowerCase().includes(query)) ||
        (t.artist && t.artist.toLowerCase().includes(query))
      ).length;
    }
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${app.fn.formatPlaylistDuration(totalSec)}` : '';
    if (app.vars.el.playlistDetailCount) {
      app.vars.el.playlistDetailCount.textContent = (query ? `${filteredCount} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    }

    const detailCover = document.getElementById('playlist-detail-cover');
    if (detailCover && !pl.cover) {
      app.fn.renderPlaylistCover(detailCover, pl, 204);
    }

    if (targetRow) {
      targetRow.classList.add('track-row-removing');
      setTimeout(() => {
        if (targetRow.parentNode) targetRow.remove();
        let idx = 1;
        app.vars.el.playlistTracksList.querySelectorAll('.track-row:not(.track-row-removing) .track-row-num').forEach(numEl => {
          const numSpan = numEl.querySelector('.track-num-text');
          if (numSpan) numSpan.textContent = String(idx++);
          else numEl.textContent = String(idx++);
        });
        if (pl.tracks.length === 0) {
          app.vars.el.playlistTracksList.innerHTML = '<div class="empty-hint">This playlist is empty</div>';
        }
      }, 260);
    } else if (pl.tracks.length === 0) {
      app.vars.el.playlistTracksList.innerHTML = '<div class="empty-hint">This playlist is empty</div>';
    }
  }

function animateAddPlaylistTrackRows(tracks, pl) {
    if (!app.vars.el.playlistTracksList || !pl) return;
    const trackList = Array.isArray(tracks) ? tracks : [tracks];
    if (trackList.length === 0) return;

    const emptyHint = app.vars.el.playlistTracksList.querySelector('.empty-hint');
    if (emptyHint) emptyHint.remove();

    const query = app.vars.el.playlistSearchInput ? app.vars.el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filteredCount = pl.tracks.length;
    if (query) {
      filteredCount = pl.tracks.filter(t =>
        (t.title && t.title.toLowerCase().includes(query)) ||
        (t.artist && t.artist.toLowerCase().includes(query))
      ).length;
    }
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${app.fn.formatPlaylistDuration(totalSec)}` : '';
    if (app.vars.el.playlistDetailCount) {
      app.vars.el.playlistDetailCount.textContent = (query ? `${filteredCount} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    }

    const detailCover = document.getElementById('playlist-detail-cover');
    if (detailCover && !pl.cover) {
      app.fn.renderPlaylistCover(detailCover, pl, 204);
    }

    const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
    const frag = document.createDocumentFragment();
    const newRows = [];

    const existingCount = app.vars.el.playlistTracksList.querySelectorAll('.track-row:not(.track-row-removing)').length;
    trackList.forEach((t, i) => {
      const rowIdx = existingCount + i;
      const row = app.fn.createTrackRow(t, rowIdx, currentCanonicalId, 'playlist', pl.tracks, app.vars.el.playlistTracksList);
      row.classList.add('track-row-adding');
      frag.appendChild(row);
      newRows.push(row);
    });

    app.vars.el.playlistTracksList.appendChild(frag);

    setTimeout(() => {
      newRows.forEach(r => r.classList.remove('track-row-adding'));
    }, 280);
  }

function removeTrackFromCurrentPlaylist(trackId, sourceRow = null, targetIndex = -1) {
    const pl = app.vars.state.playlists.find(p => p.id === app.vars.state.currentPlaylistId);
    if (!pl || !Array.isArray(pl.tracks)) return;
    if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex < pl.tracks.length) {
      pl.tracks.splice(targetIndex, 1);
    } else {
      const idx = pl.tracks.findIndex(t => (t && (t.id === trackId || (typeof app.fn.getTrackCanonicalId === 'function' && app.fn.getTrackCanonicalId(t) === trackId))));
      if (idx !== -1) {
        pl.tracks.splice(idx, 1);
      } else {
        pl.tracks = pl.tracks.filter(t => t && t.id !== trackId);
      }
    }
    localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
    if (typeof app.fn.updateRpSaveButton === 'function') app.fn.updateRpSaveButton();
    app.fn.renderPlaylistsList();
    animateRemovePlaylistTrackRow(trackId, pl, sourceRow);
  }

function deleteCurrentPlaylist() {
    if (!app.vars.state.currentPlaylistId) return;
    app.vars.state.playlists = app.vars.state.playlists.filter(p => p.id !== app.vars.state.currentPlaylistId);
    localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
    app.vars.state.currentPlaylistId = null;
    app.fn.renderPlaylistsList();
    switchView('discover');
  }

function openAddToPlaylistModal(track) {
    app.vars.trackToAddToPlaylist = track;
    if (!app.vars.el.playlistPickList) return;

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
        const thumb = app.fn.getTrackThumbUrl(track) || '';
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

    app.vars.el.playlistPickList.innerHTML = '';
    if (app.vars.state.playlists.length === 0) {
      app.vars.el.playlistPickList.innerHTML = '<div class="empty-hint" style="padding: 24px 0; text-align: center; color: var(--md-sys-color-outline);">No playlists yet. Create one first.</div>';
    } else {
      app.vars.state.playlists.forEach((pl, idx) => {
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
        app.fn.renderPlaylistCover(thumbEl, pl, 44);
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
              pl.tracks.push(app.fn.stampAddedAt(t));
              addedCount++;
            });
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === pl.id) {
              animateAddPlaylistTrackRows(track, pl);
            }
            app.vars.showToast(`Added ${addedCount} tracks to "${pl.name}"`, 'success');
            app.fn.clearTrackSelection();
          } else if (track) {
            const stamped = app.fn.stampAddedAt(track);
            pl.tracks.push(stamped);
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === pl.id) {
              animateAddPlaylistTrackRows([stamped], pl);
            }
            app.vars.showToast(`Added to "${pl.name}"`, 'success');
          }
          if (typeof app.fn.updateRpSaveButton === 'function') app.fn.updateRpSaveButton();
          if (app.vars.el.addToPlaylistModal) app.fn.closeModal(app.vars.el.addToPlaylistModal);
        });

        app.vars.el.playlistPickList.appendChild(item);
      });
    }
    if (app.vars.el.addToPlaylistModal) app.fn.openModal(app.vars.el.addToPlaylistModal);
  }

function restoreDiscoverHomeState(forceHome = false) {
    const hasSearchQuery = !forceHome && app.vars.el.searchInput && app.vars.el.searchInput.value.trim().length > 0;
    const isSearchActive = hasSearchQuery && app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden');

    if (isSearchActive) {
      if (app.vars.el.discoverEmpty) app.vars.el.discoverEmpty.classList.add('hidden');
      if (app.vars.el.searchResultsContainer) {
        app.vars.el.searchResultsContainer.classList.remove('hidden', 'view-hidden');
        app.vars.el.searchResultsContainer.style.display = '';
      }
      if (typeof app.fn.syncHomeAmbientVisibility === 'function') app.fn.syncHomeAmbientVisibility();
      return;
    }

    if (forceHome || !hasSearchQuery) {
      if (app.vars.el.searchInput) app.vars.el.searchInput.value = '';
      if (app.vars.el.searchClearBtn) app.vars.el.searchClearBtn.classList.add('hidden');
      app.vars.state.searchQuery = '';
      app.vars.state.searchHasMore = false;
      const artistCardContainer = document.getElementById('search-artist-card-container');
      if (artistCardContainer) artistCardContainer.innerHTML = '';
      const albumsContainer = document.getElementById('search-albums-container');
      if (albumsContainer) albumsContainer.innerHTML = '';
      const playlistsContainer = document.getElementById('search-playlists-container');
      if (playlistsContainer) playlistsContainer.innerHTML = '';
    }

    if (app.vars.el.searchResultsContainer) {
      app.vars.el.searchResultsContainer.classList.add('hidden', 'view-hidden');
      app.vars.el.searchResultsContainer.style.display = 'none';
    }
    if (app.vars.el.discoverEmpty) {
      app.vars.el.discoverEmpty.classList.remove('hidden');
      app.vars.el.discoverEmpty.style.display = '';
    }
    if (app.vars.el.discoverHome) {
      app.vars.el.discoverHome.classList.remove('hidden');
      app.vars.el.discoverHome.style.display = 'contents';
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
      if (typeof app.fn.renderSpotifyHome === 'function') app.fn.renderSpotifyHome();
    } else {
      if (spHome) spHome.style.display = 'none';
      if (homeHero) {
        homeHero.classList.remove('hidden');
        homeHero.style.display = '';
      }
      if (typeof app.fn.initHomeHero === 'function') app.fn.initHomeHero();
    }
    if (typeof app.fn.syncHomeAmbientVisibility === 'function') app.fn.syncHomeAmbientVisibility();
  }

function openSettingsModal(cat) {
    if (typeof app.fn.ensureAppearanceSettingsReady === 'function') app.fn.ensureAppearanceSettingsReady();
    if (!app.vars.el.viewSettings) return;
    if (typeof app.fn.resetSettingsSearch === 'function') app.fn.resetSettingsSearch();
    if (app.vars.settingsCloseTimer) { clearTimeout(app.vars.settingsCloseTimer); app.vars.settingsCloseTimer = null; }
    const savedCat = cat || localStorage.getItem('ailu_settings_cat');
    app.vars.el.viewSettings.classList.add('active', 'modal-open');
    app.vars.el.viewSettings._activeCat = null;
    app.fn.showSettingsCategory((savedCat === 'overview' || !savedCat) ? 'general' : savedCat);
    setTimeout(() => {
      if (typeof app.fn.syncAllThemeToggleIndicators === 'function') app.fn.syncAllThemeToggleIndicators();
      app.fn.updateOfflineStorageUI();
      app.fn.updateMusicFolderUI();
      app.fn.updateDownloadFolderUI();
      app.fn.updateDownloadCaptionPath();
      app.fn.checkToolsStatus(false);
    }, 60);
  }

function closeSettingsModal() {
    if (typeof app.fn.resetSettingsSearch === 'function') app.fn.resetSettingsSearch();
    if (typeof app.fn.updateAboutSupportLottieState === 'function') app.fn.updateAboutSupportLottieState(false);
    const btnSbSettings = document.getElementById('btn-sb-settings');
    if (btnSbSettings) btnSbSettings.classList.remove('active');
    if (!app.vars.el.viewSettings || !app.vars.el.viewSettings.classList.contains('active')) return;
    app.vars.el.viewSettings._activeCat = null;
    app.vars.el.viewSettings.classList.remove('modal-open');
    if (app.vars.settingsCloseTimer) clearTimeout(app.vars.settingsCloseTimer);
    app.vars.settingsCloseTimer = setTimeout(() => {
      app.vars.settingsCloseTimer = null;
      if (app.vars.el.viewSettings && !app.vars.el.viewSettings.classList.contains('modal-open')) {
        app.vars.el.viewSettings.classList.remove('active');
      }
    }, 200);
  }

function switchView(viewName) {
    if (typeof app.fn.resetSettingsSearch === 'function') app.fn.resetSettingsSearch();
    const btnSbSettings = document.getElementById('btn-sb-settings');
    if (btnSbSettings) btnSbSettings.classList.toggle('active', viewName === 'settings');
    if (viewName === 'settings') {
      openSettingsModal();
      return;
    }
    closeSettingsModal();
    app.fn.clearTrackSelection();
    if (app.vars.state.currentView === viewName) {
      if (viewName === 'playlist-detail' && app.vars.state._activePlaylistDetailId !== app.vars.state.currentPlaylistId) {
        app.vars.state._activePlaylistDetailId = app.vars.state.currentPlaylistId;
      } else {
        return;
      }
    }
    if (viewName === 'playlist-detail') {
      app.vars.state._activePlaylistDetailId = app.vars.state.currentPlaylistId;
    }
    if (app.vars.state.currentView && app.vars.state.currentView !== viewName) {
      app.vars.state.previousView = app.vars.state.currentView;
    }
    app.vars.state.currentView = viewName;
    if (app.vars.el.mainContent) app.vars.el.mainContent.dataset.activeView = viewName;

    if (app.vars.pageNavHistory && !app.vars.pageNavHistory.isNavigating && viewName !== 'settings') {
      if (viewName === 'playlist-detail') {
        if (app.vars.state.currentPlaylistId) {
          app.vars.pageNavHistory.push({ view: 'playlist-detail', id: app.vars.state.currentPlaylistId });
        }
      } else if (viewName === 'album') {
        if (app.vars.state.currentAlbum) {
          app.vars.pageNavHistory.push({ view: 'album', album: app.vars.state.currentAlbum });
        }
      } else if (viewName === 'artist') {
        if (app.vars.state.currentArtist) {
          app.vars.pageNavHistory.push({ view: 'artist', artist: app.vars.state.currentArtist });
        }
      } else {
        app.vars.pageNavHistory.push({ view: viewName });
      }
    }

    [app.vars.el.viewDiscover, app.vars.el.viewFavorites, app.vars.el.viewAlbums, app.vars.el.viewLocal, app.vars.el.viewHistory, app.vars.el.viewQueue, app.vars.el.viewPlaylistDetail, app.vars.el.viewAlbum, app.vars.el.viewArtist].forEach(v => {
      if (v) v.classList.remove('active');
    });

    const nestedView = viewName === 'playlist-detail' || viewName === 'album' || viewName === 'artist';
    if (!nestedView) {
      [app.vars.el.navDiscover, app.vars.el.navFavorites, app.vars.el.navAlbums, app.vars.el.navLocal, app.vars.el.navHistory, app.vars.el.navQueue, app.vars.el.navSettings].forEach(n => {
        if (n) n.classList.remove('active');
      });
      const navMap = {
        discover: app.vars.el.navDiscover,
        favorites: app.vars.el.navFavorites,
        albums: app.vars.el.navAlbums,
        local: app.vars.el.navLocal,
        history: app.vars.el.navHistory,
        queue: app.vars.el.navQueue
      };
      if (navMap[viewName]) navMap[viewName].classList.add('active');
    }

    app.fn.updateNavIndicator(true);
    const btnTopSearchHome = document.getElementById('btn-top-search-home');
    if (btnTopSearchHome) btnTopSearchHome.classList.toggle('active', viewName === 'discover');

    if (viewName === 'discover') {
      if (app.vars.el.viewDiscover) app.vars.el.viewDiscover.classList.add('active');
      restoreDiscoverHomeState(false);
      if (app.vars.el.navDiscover) app.vars.el.navDiscover.classList.add('active');
    } else if (viewName === 'favorites') {
      if (app.vars.el.viewFavorites) app.vars.el.viewFavorites.classList.add('active');
      if (app.vars.el.navFavorites) app.vars.el.navFavorites.classList.add('active');
      app.fn.renderFavoritesView();
    } else if (viewName === 'albums') {
      if (app.vars.el.viewAlbums) app.vars.el.viewAlbums.classList.add('active');
      if (app.vars.el.navAlbums) app.vars.el.navAlbums.classList.add('active');
      app.fn.renderSavedAlbums();
    } else if (viewName === 'local') {
      if (app.vars.el.viewLocal) app.vars.el.viewLocal.classList.add('active');
      if (app.vars.el.navLocal) app.vars.el.navLocal.classList.add('active');
      app.vars.renderLocalView();
    } else if (viewName === 'history') {
      if (app.vars.el.viewHistory) app.vars.el.viewHistory.classList.add('active');
      if (app.vars.el.navHistory) app.vars.el.navHistory.classList.add('active');
      app.fn.renderHistoryView();
    } else if (viewName === 'queue') {
      if (app.vars.el.viewQueue) app.vars.el.viewQueue.classList.add('active');
      if (app.vars.el.navQueue) app.vars.el.navQueue.classList.add('active');
      app.fn.renderQueueView();
    } else if (viewName === 'playlist-detail') {
      if (app.vars.el.viewPlaylistDetail) app.vars.el.viewPlaylistDetail.classList.add('active');
    } else if (viewName === 'album') {
      if (app.vars.el.viewAlbum) app.vars.el.viewAlbum.classList.add('active');
    } else if (viewName === 'artist') {
      if (app.vars.el.viewArtist) app.vars.el.viewArtist.classList.add('active');
    } else if (viewName === 'settings') {
      openSettingsModal();
    }

    app.fn.refreshNavBadges();
    app.fn.highlightPlayingRow();
    if (typeof app.fn.syncHomeAmbientVisibility === 'function') app.fn.syncHomeAmbientVisibility();
    app.fn.updateFxVisibility();
    if (typeof app.fn.renderSidebarLibraryFeed === 'function') app.fn.renderSidebarLibraryFeed();
    if (typeof app.fn.updateActiveCoverBg === 'function') app.fn.updateActiveCoverBg();
  }

function getCachedSidebarNav() {
    if (!app.vars.cachedSidebarNav || !app.vars.cachedSidebarNav.isConnected) {
      app.vars.cachedSidebarNav = document.querySelector('.sidebar-nav');
      app.vars.cachedSidebarNavItems = null;
    }
    return app.vars.cachedSidebarNav;
  }

function getCachedSidebarNavItems() {
    const sNav = getCachedSidebarNav();
    if (!sNav) return [];
    if (!app.vars.cachedSidebarNavItems || app.vars.cachedSidebarNavItems.length === 0 || !app.vars.cachedSidebarNavItems[0].isConnected) {
      app.vars.cachedSidebarNavItems = [...sNav.querySelectorAll('.nav-item')];
    }
    return app.vars.cachedSidebarNavItems;
  }

function getCachedSettingsNav() {
    if (!app.vars.cachedSettingsNav || !app.vars.cachedSettingsNav.isConnected) {
      app.vars.cachedSettingsNav = document.querySelector('.settings-nav');
    }
    return app.vars.cachedSettingsNav;
  }

function getCachedAudioTabs() {
    if (!app.vars.cachedAudioTabs || !app.vars.cachedAudioTabs.isConnected) {
      app.vars.cachedAudioTabs = document.getElementById('audio-tabs');
    }
    return app.vars.cachedAudioTabs;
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

function refreshStacks() {
    if (app.vars.isRefreshingStacks) return;
    app.vars.isRefreshingStacks = true;
    try {
      const sNav = getCachedSidebarNav();
      if (sNav) {
        const all = getCachedSidebarNavItems();
        const visible = all.filter((n) => !n.classList.contains('hidden') && n.style.display !== 'none' && !n.hidden);
        if (all.length > 0 && visible.length === 0) {
          if (!app.vars.stackRetry) {
            app.vars.stackRetry = true;
            requestAnimationFrame(() => { app.vars.stackRetry = false; refreshStacks(); });
          }
          return;
        }
        const stackClasses = ['stack-only', 'stack-first', 'stack-mid', 'stack-last', 'stack-h'];
        all.forEach((n) => {
          for (let c = 0; c < stackClasses.length; c++) {
            if (n.classList.contains(stackClasses[c])) n.classList.remove(stackClasses[c]);
          }

        });
      }
      applyStackedRadius(getCachedSettingsNav(), '.settings-nav-btn', false);
    } finally {
      if (app.vars.stackObserver) app.vars.stackObserver.takeRecords();
      app.vars.isRefreshingStacks = false;
    }
  }

export function register() {
  app.fn.createPlaylist = createPlaylist;
  app.fn.formatRelativeTime = formatRelativeTime;
  app.fn.getLibrarySnapshotForSmart = getLibrarySnapshotForSmart;
  app.fn.syncPlaylistTracks = syncPlaylistTracks;
  app.fn.loadPlaylistRecommendations = loadPlaylistRecommendations;
  app.fn.updatePlaylistTitleFit = updatePlaylistTitleFit;
  app.fn.openPlaylistDetail = openPlaylistDetail;
  app.fn.removeTrackFromCurrentPlaylist = removeTrackFromCurrentPlaylist;
  app.fn.deleteCurrentPlaylist = deleteCurrentPlaylist;
  app.fn.openAddToPlaylistModal = openAddToPlaylistModal;
  app.fn.restoreDiscoverHomeState = restoreDiscoverHomeState;
  app.fn.openSettingsModal = openSettingsModal;
  app.fn.closeSettingsModal = closeSettingsModal;
  app.fn.switchView = switchView;
  app.fn.getCachedSidebarNavItems = getCachedSidebarNavItems;
  app.fn.refreshStacks = refreshStacks;
}

export async function init() {

}
