import { app } from '../../runtime/app-context.js';


let _cachedSbPinnedRaw = null;
let _cachedSbPinnedArr = [];
let _cachedSbLibRaw = null;
let _cachedSbLibArr = [];

function getSidebarPinnedTracks() {
    const raw = localStorage.getItem(app.vars.SIDEBAR_PINNED_TRACKS_KEY);
    if (raw === _cachedSbPinnedRaw) return _cachedSbPinnedArr;
    _cachedSbPinnedRaw = raw;
    const arr = app.fn.safeJson(app.vars.SIDEBAR_PINNED_TRACKS_KEY, []);
    _cachedSbPinnedArr = Array.isArray(arr) ? arr : [];
    return _cachedSbPinnedArr;
  }

function isTrackPinnedToSidebar(track) {
    if (!track) return false;
    const cid = app.fn.getTrackCanonicalId(track);
    return getSidebarPinnedTracks().some(t => app.fn.getTrackCanonicalId(t) === cid || app.fn.isSameTrack(t, track));
  }

function togglePinTrackToSidebar(track) {
    if (!track) return false;
    const list = getSidebarPinnedTracks();
    const cid = app.fn.getTrackCanonicalId(track);
    const idx = list.findIndex(t => app.fn.getTrackCanonicalId(t) === cid || app.fn.isSameTrack(t, track));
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
        thumbnail: app.fn.getTrackThumbUrl(track) || track.thumbnail || track.cover || '',
        cover: track.cover || track.thumbnail || '',
        url: track.url || '',
        platform: track.platform || app.vars.state.platform || 'ytmusic',
        searchQuery: track.searchQuery || ''
      });
      pinned = true;
    }
    try { localStorage.setItem(app.vars.SIDEBAR_PINNED_TRACKS_KEY, JSON.stringify(list.slice(0, 50))); } catch (_) {}
    renderSidebarLibraryFeed();
    app.vars.showToast(pinned ? 'Pinned to sidebar' : 'Unpinned from sidebar', 'info');
    return pinned;
  }

function getSidebarLibraryTracks() {
    const raw = localStorage.getItem(app.vars.SIDEBAR_LIBRARY_TRACKS_KEY);
    if (raw === _cachedSbLibRaw) return _cachedSbLibArr;
    _cachedSbLibRaw = raw;
    const arr = app.fn.safeJson(app.vars.SIDEBAR_LIBRARY_TRACKS_KEY, []);
    _cachedSbLibArr = Array.isArray(arr) ? arr : [];
    return _cachedSbLibArr;
  }

function isTrackInSidebarLibrary(track) {
    if (!track) return false;
    const cid = app.fn.getTrackCanonicalId(track);
    return getSidebarLibraryTracks().some(t => (cid && app.fn.getTrackCanonicalId(t) === cid) || app.fn.isSameTrack(t, track));
  }

function toggleTrackInSidebarLibrary(track) {
    if (!track) return false;
    const list = getSidebarLibraryTracks();
    const cid = app.fn.getTrackCanonicalId(track);
    const idx = list.findIndex(t => (cid && app.fn.getTrackCanonicalId(t) === cid) || app.fn.isSameTrack(t, track));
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
        thumbnail: (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || '',
        cover: track.cover || track.thumbnail || '',
        url: track.url || '',
        platform: track.platform || (typeof app.vars.state !== 'undefined' ? app.vars.state.platform : '') || 'ytmusic',
        searchQuery: track.searchQuery || '',
        addedAt: Date.now()
      });
      added = true;
    }
    try { localStorage.setItem(app.vars.SIDEBAR_LIBRARY_TRACKS_KEY, JSON.stringify(list.slice(0, 200))); } catch (_) {}
    renderSidebarLibraryFeed();
    app.vars.showToast(added ? app.fn.t('Added to library') : app.fn.t('Removed from library'), 'info');
    return added;
  }

function renderSidebarLibraryFeed(forceAnim = false) {
    const sbPromo = document.getElementById('sb-import-promo-card');
    if (sbPromo && ((app.vars.state.playlists && app.vars.state.playlists.length > 0) || (app.vars.state.favorites && app.vars.state.favorites.length > 0))) {
      sbPromo.classList.add('hidden');
    }
    if (!document.body.classList.contains('sidebar-expanded')) return;
    if (typeof app.vars.currentSidebarLibFilter === 'undefined' || !app.vars.currentSidebarLibFilter) app.vars.currentSidebarLibFilter = 'playlists';
    const feed = document.getElementById('sidebar-library-feed');
    if (!feed) return;
    feed.dataset.tab = app.vars.currentSidebarLibFilter;

    const sbSortMode = localStorage.getItem('ailu_sb_lib_sort') || 'Recents';
    const structureSig = [
      app.vars.currentSidebarLibFilter,
      sbSortMode,
      localStorage.getItem('ailu_sidebar_custom_order') || '',
      getSidebarPinnedTracks().map(t => t.id || t.title).join(','),
      getSidebarLibraryTracks().map(t => t.id || t.title).join(','),
      (app.vars.state.playlists || []).map(p => `${p.id}:${p.name}:${p.cover || ''}:${app.fn.isPlaylistPinned(p.id)}:${p.tracks && p.tracks.length > 0 ? (p.tracks[0]?.id || '1') : '0'}`).join('|'),
      (typeof app.fn.getSavedAlbums === 'function' ? app.fn.getSavedAlbums() : []).map(a => a.id || a.title).join(','),
      app.vars.currentSidebarLibFilter === 'queue' ? `${app.vars.state.currentTrack?.id || ''}:${app.vars.state.queueIndex}:${(app.vars.state.queue || []).length}:${(app.vars.state.history || []).length}:${typeof app.fn.autoplayEnabled === 'function' && app.fn.autoplayEnabled() ? '1' : '0'}` : ''
    ].join('::');
    if (!forceAnim && feed._lastSig === structureSig && feed.children.length > 0) {
      const curId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
      const pinSvg = '<svg class="sb-lib-pin-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg>';
      feed.querySelectorAll('.sb-lib-row').forEach(r => {
        if (r.dataset.viewTarget) {
          r.classList.toggle('active', app.vars.state.currentView === r.dataset.viewTarget);
          if (r.dataset.viewTarget === 'favorites') {
            const favCount = (app.vars.state.favorites || []).length;
            const subSpan = r.querySelector('.sb-lib-sub span');
            if (subSpan) subSpan.textContent = `${favCount} ${favCount === 1 ? 'track' : 'tracks'}`;
          } else if (r.dataset.viewTarget === 'local') {
            const localCnt = (app.vars.state.localTracks && app.vars.state.localTracks.length) || 0;
            const sub = r.querySelector('.sb-lib-sub');
            if (sub) sub.textContent = `${localCnt} ${localCnt === 1 ? 'file' : 'files'}`;
          }
        } else if (r.dataset.playlistId) {
          r.classList.toggle('active', app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === r.dataset.playlistId);
          const pl = (app.vars.state.playlists || []).find(p => p.id === r.dataset.playlistId);
          if (pl) {
            const cnt = (pl.tracks || []).length;
            const nextTitle = `${pl.name || 'Untitled'} (${cnt})`;
            if (r.title !== nextTitle) r.title = nextTitle;
            const cntKey = `${cnt}:${app.fn.isPlaylistPinned(pl.id) ? 1 : 0}`;
            if (r.dataset.sbCntKey !== cntKey) {
              r.dataset.sbCntKey = cntKey;
              const sub = r.querySelector('.sb-lib-sub');
              if (sub) {
                const isPinned = app.fn.isPlaylistPinned(pl.id);
                sub.innerHTML = `${isPinned ? pinSvg : ''}${cnt} ${cnt === 1 ? 'track' : 'tracks'}`;
              }
            }
          }
        } else if (r.dataset.canonicalId) {
          r.classList.toggle('playing', Boolean(curId && r.dataset.canonicalId === curId));
        }
      });
      const btnSbSet = document.getElementById('btn-sb-settings');
      if (btnSbSet) btnSbSet.classList.toggle('active', app.vars.state.currentView === 'settings');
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
      const isPlaying = app.vars.state.currentTrack && app.fn.isSameTrack(app.vars.state.currentTrack, tr);
      row.className = 'sb-lib-row sb-lib-track' + (isPlaying ? ' playing' : '');
      row.title = `${tr.title || 'Untitled'} • ${tr.artist || 'Unknown artist'}`;
      row.dataset.canonicalId = app.fn.getTrackCanonicalId(tr);
      if (!forceAnim) row.classList.add('no-sb-anim');
      const thumb = typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(tr) : (tr.thumbnail || tr.cover || '');
      row.innerHTML = `
        <div class="sb-lib-cover">
          ${thumb ? `<img src="${app.vars.escapeHtml(thumb)}" alt="" loading="lazy" onerror="this.style.display='none'">` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'}
        </div>
        <div class="sb-lib-info">
          <span class="sb-lib-title">${app.vars.escapeHtml(tr.title || 'Untitled')}</span>
          <span class="sb-lib-sub">${opts.pinned ? pinSvg : ''}${app.vars.escapeHtml(tr.artist || 'Unknown artist')}</span>
        </div>
        ${opts.onAction ? `<button type="button" class="sb-lib-row-action" title="${app.vars.escapeHtml(opts.actionTitle || '')}">${opts.actionIcon}</button>` : ''}
      `;
      if (opts.onAction) {
        const actBtn = row.querySelector('.sb-lib-row-action');
        if (actBtn) actBtn.addEventListener('click', (e) => { e.stopPropagation(); opts.onAction(); });
      }
      row.addEventListener('click', () => {
        const matchFn = f => app.fn.isSameTrack(f, tr) || (f.title && tr.title && app.fn.getTrackNormalizedKey(f.artist, f.title) === app.fn.getTrackNormalizedKey(tr.artist, tr.title));
        const fullTrack = (app.vars.state.favorites || []).find(matchFn) ||
                          (app.vars.state.history || []).find(matchFn) || tr;
        app.fn.playTrack(fullTrack, [fullTrack], 0, 'sidebar-pinned');
      });
      row.addEventListener('contextmenu', (e) => app.fn.openTrackContextMenu(e, tr, { row, index: idx }));
      return row;
    };

    if (app.vars.currentSidebarLibFilter === 'playlists') {
      const likedRow = document.createElement('div');
      likedRow.className = 'sb-lib-row' + (app.vars.state.currentView === 'favorites' ? ' active' : '');
      likedRow.title = app.fn.t('Liked songs');
      likedRow.dataset.viewTarget = 'favorites';
      if (!forceAnim) likedRow.classList.add('no-sb-anim');
      const favCount = (app.vars.state.favorites || []).length;
      likedRow.innerHTML = `
        <div class="sb-lib-cover liked-grad">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
        </div>
        <div class="sb-lib-info">
          <span class="sb-lib-title">${app.vars.escapeHtml(app.fn.t('Liked songs'))}</span>
          <span class="sb-lib-sub">${pinSvg}<span>${favCount} ${favCount === 1 ? 'track' : 'tracks'}</span></span>
        </div>
      `;
      likedRow.addEventListener('click', () => app.fn.switchView('favorites'));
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
          row.dataset.sbKey = app.fn.getTrackCanonicalId(tr);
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
        const hist = (app.vars.state.history || []).slice(0, 30);
        const matchIdx = hist.findIndex(h => (pl.tracks || []).some(t => app.fn.isSameTrack(t, h)));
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

      const sortedSidebarPlaylists = [...(app.vars.state.playlists || [])].sort((a, b) => {
        const aPinned = app.fn.isPlaylistPinned(a.id) ? 1 : 0;
        const bPinned = app.fn.isPlaylistPinned(b.id) ? 1 : 0;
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
        return (app.vars.state.playlists.indexOf(b) - app.vars.state.playlists.indexOf(a));
      });
      sortedSidebarPlaylists.forEach(pl => {
        const row = document.createElement('div');
        row.className = 'sb-lib-row' + (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === pl.id ? ' active' : '');
        if (!forceAnim) row.classList.add('no-sb-anim');
        row.title = `${pl.name || 'Untitled'} (${(pl.tracks || []).length})`;
        const isPinned = app.fn.isPlaylistPinned(pl.id);
        row.dataset.sbGroup = isPinned ? 'pinned-pl' : 'unpinned-pl';
        row.dataset.playlistId = pl.id;
        const coverBox = document.createElement('div');
        coverBox.className = 'sb-lib-cover';
        app.fn.renderPlaylistCover(coverBox, pl, 60);
        const info = document.createElement('div');
        info.className = 'sb-lib-info';
        const cnt = (pl.tracks || []).length;
        info.innerHTML = `
          <span class="sb-lib-title">${app.vars.escapeHtml(pl.name || 'Untitled')}</span>
          <span class="sb-lib-sub">${isPinned ? pinSvg : ''}${cnt} ${cnt === 1 ? 'track' : 'tracks'}</span>
        `;
        row.append(coverBox, info);
        row.addEventListener('click', () => app.fn.openPlaylistDetail(pl.id));
        row.addEventListener('contextmenu', (e) => {
          app.fn.openPlaylistInAppMenu(e, pl.id);
        });
        frag.appendChild(row);
      });

      const libTracks = getSidebarLibraryTracks().filter(tr => {
        const cid = app.fn.getTrackCanonicalId(tr);
        return !pinnedTracks.some(p => (cid && app.fn.getTrackCanonicalId(p) === cid) || app.fn.isSameTrack(p, tr));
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
          actionTitle: app.fn.t('Remove from library'),
          actionIcon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
          onAction: () => toggleTrackInSidebarLibrary(tr)
        });
        row.dataset.sbGroup = 'unpinned-track';
        row.dataset.sbKey = app.fn.getTrackCanonicalId(tr);
        frag.appendChild(row);
      });
    } else if (app.vars.currentSidebarLibFilter === 'albums') {
      if (localStorage.getItem('ailu_show_local') !== 'false') {
        const localRow = document.createElement('div');
        localRow.className = 'sb-lib-row' + (app.vars.state.currentView === 'local' ? ' active' : '');
        localRow.title = app.fn.t('My files');
        localRow.dataset.viewTarget = 'local';
        if (!forceAnim) localRow.classList.add('no-sb-anim');
        const localCnt = (app.vars.state.localTracks && app.vars.state.localTracks.length) || 0;
        localRow.innerHTML = `
          <div class="sb-lib-cover local-grad">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </div>
          <div class="sb-lib-info">
            <span class="sb-lib-title">${app.vars.escapeHtml(app.fn.t('My files'))}</span>
            <span class="sb-lib-sub">${localCnt} ${localCnt === 1 ? 'file' : 'files'}</span>
          </div>
        `;
        localRow.addEventListener('click', () => app.fn.switchView('local'));
        frag.appendChild(localRow);
      }

      const albums = typeof app.fn.getSavedAlbums === 'function' ? [...app.fn.getSavedAlbums()] : [];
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
        empty.textContent = app.fn.t('No saved albums yet');
        frag.appendChild(empty);
      } else {
        albums.forEach(alb => {
          const row = document.createElement('div');
          row.className = 'sb-lib-row';
          if (!forceAnim) row.classList.add('no-sb-anim');
          row.title = `${alb.title || 'Album'}${alb.artist ? ' • ' + alb.artist : ''}`;
          row.innerHTML = `
            <div class="sb-lib-cover">
              ${alb.cover ? `<img src="${app.vars.escapeHtml(alb.cover)}" alt="" loading="lazy" onerror="this.style.display='none'">` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>'}
            </div>
            <div class="sb-lib-info">
              <span class="sb-lib-title">${app.vars.escapeHtml(alb.title || 'Album')}</span>
              <span class="sb-lib-sub">${app.vars.escapeHtml(alb.artist || '')}</span>
            </div>
          `;
          row.addEventListener('click', () => app.fn.openAlbum(alb));
          frag.appendChild(row);
        });
      }
    } else if (app.vars.currentSidebarLibFilter === 'queue') {
      if (typeof app.fn.autoplayEnabled === 'function' && app.fn.autoplayEnabled() && typeof app.fn.ensureAutoplayBuffer === 'function') {
        app.fn.ensureAutoplayBuffer();
      }
      if (app.vars.state.currentTrack) {
        const lblNow = document.createElement('div');
        lblNow.className = 'sb-lib-section-label';
        lblNow.textContent = app.fn.t('Now playing');
        frag.appendChild(lblNow);
        frag.appendChild(makeTrackCard(app.vars.state.currentTrack, app.vars.state.queue, app.vars.state.queueIndex));
      }

      const autoplayBar = document.createElement('div');
      autoplayBar.className = 'sb-lib-autoplay-bar';
      autoplayBar.innerHTML = `<div class="np-queue-autoplay-text"><span>${app.vars.escapeHtml(app.fn.t('Autoplay'))}</span><small>${app.vars.escapeHtml(app.fn.t('Similar songs'))}</small></div><button type="button" class="effect-switch-btn ${typeof app.fn.autoplayEnabled === 'function' && app.fn.autoplayEnabled() ? 'active' : ''}" id="btn-sb-queue-autoplay"><span class="thumb"></span></button>`;
      const btnSbQueueAutoplay = autoplayBar.querySelector('#btn-sb-queue-autoplay');
      if (btnSbQueueAutoplay) {
        btnSbQueueAutoplay.addEventListener('click', (e) => {
          e.stopPropagation();
          const next = !app.fn.autoplayEnabled();
          setAdv('autoplay', next);
          btnSbQueueAutoplay.classList.toggle('active', next);
          const rightBtn = document.getElementById('btn-queue-autoplay');
          if (rightBtn) rightBtn.classList.toggle('active', next);
          if (!next) {
            const head = (app.vars.state.queue || []).slice(0, app.vars.state.queueIndex + 1);
            const tail = (app.vars.state.queue || []).slice(app.vars.state.queueIndex + 1).filter(t => !t || t._isAutoplay !== true);
            app.vars.state.queue = [...head, ...tail];
            if (typeof app.fn.updateQueueBadge === 'function') app.fn.updateQueueBadge();
            if (app.vars.state.currentView === 'queue' && typeof app.fn.renderQueueView === 'function') {
              app.fn.renderQueueView();
            }
            if (typeof window.refreshQueuePanel === 'function') {
              window.refreshQueuePanel();
            }
            feed._lastSig = '';
            renderSidebarLibraryFeed(false);
          } else {
            const head = (app.vars.state.queue || []).slice(0, app.vars.state.queueIndex + 1);

            app.vars.state.queue = [...head];
            app.vars.state._autoplayPool = [];
            app.vars.state._autoplayAnchorSeeds = null;
            if (typeof app.fn.ensureAutoplayBuffer === 'function') app.fn.ensureAutoplayBuffer();
            if (typeof app.fn.updateQueueBadge === 'function') app.fn.updateQueueBadge();
            if (app.vars.state.currentView === 'queue' && typeof app.fn.renderQueueView === 'function') {
              app.fn.renderQueueView();
            }
            if (typeof window.refreshQueuePanel === 'function') {
              window.refreshQueuePanel();
            }
            feed._lastSig = '';
            renderSidebarLibraryFeed(false);
          }
        });
      }
      frag.appendChild(autoplayBar);

      const startIdx = Math.max(0, app.vars.state.queueIndex + 1);
      const upcoming = (app.vars.state.queue || []).slice(startIdx, startIdx + 40);
      if (upcoming.length > 0) {
        const lblNext = document.createElement('div');
        lblNext.className = 'sb-lib-section-label';
        lblNext.textContent = app.fn.t('Next up');
        frag.appendChild(lblNext);
        upcoming.forEach((tr, i) => {
          const qIdx = startIdx + i;
          frag.appendChild(makeTrackCard(tr, app.vars.state.queue, qIdx, {
            actionTitle: 'Remove from queue',
            actionIcon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
            onAction: () => { app.fn.removeTrackFromQueue(qIdx); renderSidebarLibraryFeed(); }
          }));
        });
      }
      const recent = (app.vars.state.history || []).slice(0, 20);
      if (recent.length > 0) {
        const lblRec = document.createElement('div');
        lblRec.className = 'sb-lib-section-label';
        lblRec.textContent = app.fn.t('Recently played');
        frag.appendChild(lblRec);
        recent.forEach((tr, idx) => {
          frag.appendChild(makeTrackCard(tr, recent, idx));
        });
      }
      if (!app.vars.state.currentTrack && upcoming.length === 0 && recent.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-hint';
        empty.style.padding = '28px 12px';
        empty.textContent = app.fn.t('Queue is empty');
        frag.appendChild(empty);
      }
    }

    Array.from(frag.querySelectorAll('.sb-lib-row')).forEach((r, i) => r.style.setProperty('--i', String(i)));
    feed.appendChild(frag);
    if (prevScrollTop > 0) feed.scrollTop = prevScrollTop;
    const btnSbSettings = document.getElementById('btn-sb-settings');
    if (btnSbSettings) btnSbSettings.classList.toggle('active', app.vars.state.currentView === 'settings');
    if (typeof window.applySidebarLibFilter === 'function') {
      window.applySidebarLibFilter();
    } else {
      feed.classList.toggle('sb-feed-sparse', feed.querySelectorAll('.sb-lib-row').length <= 4);
    }
  }

export function register() {
  app.fn.getSidebarPinnedTracks = getSidebarPinnedTracks;
  app.fn.isTrackPinnedToSidebar = isTrackPinnedToSidebar;
  app.fn.togglePinTrackToSidebar = togglePinTrackToSidebar;
  app.fn.getSidebarLibraryTracks = getSidebarLibraryTracks;
  app.fn.isTrackInSidebarLibrary = isTrackInSidebarLibrary;
  app.fn.toggleTrackInSidebarLibrary = toggleTrackInSidebarLibrary;
  app.fn.renderSidebarLibraryFeed = renderSidebarLibraryFeed;
}

export async function init() {

}
