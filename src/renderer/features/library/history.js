import { app } from '../../runtime/app-context.js';


function updateHistoryBadge() {
    app.fn.setNavCount(app.vars.el.historyCount, app.vars.state.history.length);
    if (typeof app.fn.renderSidebarLibraryFeed === 'function') app.fn.renderSidebarLibraryFeed();
  }

function renderHistoryView() {
    updateHistoryBadge();
    if (app.vars.el.historyTracksList) app.fn.renderTracks(app.vars.el.historyTracksList, app.vars.state.history, 'history');
  }

export function register() {
  app.fn.updateHistoryBadge = updateHistoryBadge;
  app.fn.renderHistoryView = renderHistoryView;
}

export async function init() {
const renderQueue = app.fn.renderQueueView;
window.renderQueue = renderQueue;
window.removeTrackFromQueue = app.fn.removeTrackFromQueue;
window.renderQueueView = app.fn.renderQueueView;
app.vars.localRescanDone = false;
app.vars.renderLocalTracks = app.fn.renderLocalFiles;
window.renderLocalTracks = app.vars.renderLocalTracks;
app.vars.renderLocalView = app.fn.renderLocalFiles;
window.renderLocalFiles = app.fn.renderLocalFiles;
window.renderLocalView = app.vars.renderLocalView;
const btnToggleLocalSearch = document.getElementById('btn-toggle-local-search');
const localSearchBox = document.getElementById('local-search-box');
if (btnToggleLocalSearch && localSearchBox) {
    btnToggleLocalSearch.addEventListener('click', () => {
      const isOpen = localSearchBox.classList.toggle('open');
      if (isOpen) {
        if (app.vars.el.localSearchInput) app.vars.el.localSearchInput.focus();
      } else {
        if (app.vars.el.localSearchInput) {
          app.vars.el.localSearchInput.value = '';
          app.fn.renderLocalFiles(false);
        }
      }
    });
  }
if (app.vars.el.localSearchInput) {
    let localSearchDebounce = null;
    app.vars.el.localSearchInput.addEventListener('input', () => {
      if (localSearchDebounce) clearTimeout(localSearchDebounce);
      localSearchDebounce = setTimeout(() => {
        localSearchDebounce = null;
        app.vars.renderLocalView(false);
      }, 80);
    });
    if (localSearchBox) {
      app.vars.el.localSearchInput.addEventListener('blur', () => {
        if (!app.vars.el.localSearchInput.value.trim()) {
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
      app.fn.renderLocalFiles(false);
    });
    app.fn.setupSortDropdown('local-sort-dropdown', 'local-sort-trigger', 'local-sort-menu', 'local-sort-label', localSortSelect);
  }
app.vars.lastPlaylistsSig = '';
app.fn.initListReordering({
    container: app.vars.el.playlistsList,
    itemSelector: '.playlist-item',
    setOrder: (fromIdx, toIdx) => {
      const [moved] = app.vars.state.playlists.splice(fromIdx, 1);
      app.vars.state.playlists.splice(toIdx, 0, moved);
      localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
    }
  });
app.fn.initListReordering({
    container: app.vars.el.presetsContainer,
    itemSelector: '.preset-chip',
    canDragItem: (chip) => chip.dataset.isCustom === 'true',
    setOrder: (fromIdx, toIdx) => {
      const [moved] = app.vars.state.customPresets.splice(fromIdx, 1);
      app.vars.state.customPresets.splice(toIdx, 0, moved);
      localStorage.setItem('devsize_custom_presets', JSON.stringify(app.vars.state.customPresets));
    }
  });
enableTrackSort({
    container: app.vars.el.favoritesTracksList,
    isFilterActive: () => Boolean(app.vars.el.favoritesSearchInput && app.vars.el.favoritesSearchInput.value.trim()),
    onReorder: (fromIdx, toIdx) => {
      if (app.vars.el.favoritesSort && app.vars.el.favoritesSort.value !== 'manual') {
        app.vars.el.favoritesSort.value = 'manual';
        app.fn.setTrackSortMode('favorites', 'manual');
        const favLabel = document.getElementById('favorites-sort-label');
        if (favLabel) favLabel.textContent = 'Manual order';
        const favMenu = document.getElementById('favorites-sort-menu');
        if (favMenu) {
          favMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
            opt.classList.toggle('selected', opt.dataset.value === 'manual');
          });
        }
      }
      const savedScroll = app.vars.el.mainContent ? app.vars.el.mainContent.scrollTop : 0;
      const displayed = Array.isArray(app.vars.el.favoritesTracksList._virtualTracks) ? app.vars.el.favoritesTracksList._virtualTracks : app.vars.state.favorites;
      const [moved] = displayed.splice(fromIdx, 1);
      displayed.splice(toIdx, 0, moved);
      app.vars.state.favorites = displayed.slice();
      localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
      app.vars.el.favoritesTracksList._lastStartIndex = -1;
      app.vars.el.favoritesTracksList._lastEndIndex = -1;
      if (app.vars.el.favoritesSubtitle) {
        const totalSec = (app.vars.state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
        const totalMin = Math.round(totalSec / 60);
        const hrs = Math.floor(totalSec / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
        const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
        app.vars.el.favoritesSubtitle.textContent = `${userNick} • ${app.vars.state.favorites.length} songs${totalDurStr}`;
      }
      if (app.vars.el.mainContent) app.vars.el.mainContent.scrollTop = savedScroll;
    }
  });
enableTrackSort({
    container: app.vars.el.playlistTracksList,
    isFilterActive: () => Boolean(app.vars.el.playlistSearchInput && app.vars.el.playlistSearchInput.value.trim()),
    onReorder: (fromIdx, toIdx) => {
      if (app.vars.el.playlistSort && app.vars.el.playlistSort.value !== 'manual') {
        app.vars.el.playlistSort.value = 'manual';
        app.fn.setTrackSortMode('playlist', 'manual');
        const plLabel = document.getElementById('playlist-sort-label');
        if (plLabel) plLabel.textContent = 'Manual order';
        const plMenu = document.getElementById('playlist-sort-menu');
        if (plMenu) {
          plMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
            opt.classList.toggle('selected', opt.dataset.value === 'manual');
          });
        }
      }
      const savedScroll = app.vars.el.mainContent ? app.vars.el.mainContent.scrollTop : 0;
      const pl = app.vars.state.currentPlaylist || (app.vars.state.playlists || []).find(p => p.id === app.vars.state.currentPlaylistId);
      if (pl && pl.tracks) {
        const displayed = Array.isArray(app.vars.el.playlistTracksList._virtualTracks) ? app.vars.el.playlistTracksList._virtualTracks : pl.tracks;
        const [moved] = displayed.splice(fromIdx, 1);
        displayed.splice(toIdx, 0, moved);
        pl.tracks = displayed.slice();
        localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
        app.vars.el.playlistTracksList._lastStartIndex = -1;
        app.vars.el.playlistTracksList._lastEndIndex = -1;
      }
      if (app.vars.el.mainContent) app.vars.el.mainContent.scrollTop = savedScroll;
    }
  });
if (window.AiluModules && window.AiluModules.smartPlaylistUI) {
    const spUI = window.AiluModules.smartPlaylistUI.createSmartPlaylistUI({
      getLibrarySnapshot: app.fn.getLibrarySnapshotForSmart,
      showToast: (msg, type) => { if (typeof app.vars.showToast === 'function') app.vars.showToast(msg, type); },
      onSaveSmartPlaylist: ({ editingPlaylistId, name, smartRules, tracks }) => {
        if (editingPlaylistId) {
          const existing = (app.vars.state.playlists || []).find(p => p.id === editingPlaylistId);
          if (existing) {
            existing.name = name;
            existing.isSmart = true;
            existing.smartRules = smartRules;
            existing.tracks = tracks;
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === existing.id) {
              app.fn.openPlaylistDetail(existing.id);
            }
            app.vars.showToast(`Updated smart playlist "${name}" (${tracks.length} tracks)`);
          }
        } else {
          app.fn.createPlaylist(name, tracks, '', { isSmart: true, smartRules });
          app.vars.showToast(`Created smart playlist "${name}" (${tracks.length} tracks)`);
        }
      },
      onApplyDedupe: (ctx) => {
        if (!ctx || !ctx.result) return;
        const { uniqueTracks, removedCount } = ctx.result;
        if (ctx.type === 'favorites') {
          app.vars.state.favorites = uniqueTracks;
          localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
          if (typeof app.fn.updateFavoritesBadge === 'function') app.fn.updateFavoritesBadge();
          if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
          app.vars.showToast(`Removed ${removedCount} duplicate${removedCount === 1 ? '' : 's'} from Liked Songs`);
        } else if (ctx.type === 'playlist' && ctx.playlistId) {
          const pl = (app.vars.state.playlists || []).find(p => p.id === ctx.playlistId);
          if (pl) {
            pl.tracks = uniqueTracks;
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === pl.id) {
              app.fn.openPlaylistDetail(pl.id);
            }
            app.vars.showToast(`Removed ${removedCount} duplicate${removedCount === 1 ? '' : 's'} from "${pl.name || 'Playlist'}"`);
          }
        }
      }
    });
    window.openSmartPlaylistModal = spUI.openSmartPlaylistModal;
    window.openDedupeModal = spUI.openDedupeModal;
  }
const btnOpenSmartBuilder = document.getElementById('btn-open-smart-playlist-builder');
if (btnOpenSmartBuilder) {
    btnOpenSmartBuilder.addEventListener('click', () => {
      const cpm = document.getElementById('create-playlist-modal');
      if (cpm) cpm.classList.add('hidden');
      if (typeof window.openSmartPlaylistModal === 'function') {
        window.openSmartPlaylistModal(null);
      }
    });
  }
setInterval(async () => {
    try {
      const playlistsToSync = (app.vars.state.playlists || []).filter(p => p && p.syncEnabled && p.syncUrl);
      for (const pl of playlistsToSync) {
        if (!pl.lastSyncedAt || (Date.now() - pl.lastSyncedAt > 15 * 60 * 1000)) {
          await app.fn.syncPlaylistTracks(pl, false);
        }
      }
    } catch (_) {}
  }, 5 * 60 * 1000);
app.vars.playlistRecsCache = app.vars.playlistRecsCache || new Map();
window.addEventListener('resize', () => {
    if (app.vars.state.currentView === 'playlist-detail') {
      app.fn.updatePlaylistTitleFit();
    }
  });
app.vars._albumHydrateToken = 0;
const btnRefreshPlaylistRecs = document.getElementById('btn-refresh-playlist-recs');
if (btnRefreshPlaylistRecs) {
    btnRefreshPlaylistRecs.addEventListener('click', () => {
      app.fn.loadPlaylistRecommendations(app.vars.state.currentPlaylist, true);
    });
  }
if (app.vars.el.playlistSort) {
    app.vars.el.playlistSort.addEventListener('change', () => {
      app.fn.setTrackSortMode('playlist', app.vars.el.playlistSort.value);
      if (app.vars.state.currentPlaylistId) app.fn.openPlaylistDetail(app.vars.state.currentPlaylistId);
    });
    app.fn.setupSortDropdown('playlist-sort-dropdown', 'playlist-sort-trigger', 'playlist-sort-menu', 'playlist-sort-label', app.vars.el.playlistSort);
  }
const plHeader = document.querySelector('.playlist-detail-header') || document.querySelector('.playlist-header') || document.querySelector('.playlist-actions');
if (plHeader) {
    plHeader.addEventListener('contextmenu', (e) => {
      const plId = app.vars.state.currentPlaylistId;
      if (!plId) return;
      app.fn.openPlaylistInAppMenu(e, plId);
    });
  }
app.vars.trackToAddToPlaylist = null;
app.vars.settingsCloseTimer = null;
window.openSettingsModal = app.fn.openSettingsModal;
window.closeSettingsModal = app.fn.closeSettingsModal;
app.vars.pageNavHistory = {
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
          app.fn.openPlaylistDetail(entry.id);
        } else if (entry.view === 'album' && entry.album) {
          app.fn.openAlbum(entry.album);
        } else if (entry.view === 'artist' && entry.artist) {
          app.fn.openArtistProfile(entry.artist);
        } else if (entry.view && entry.view !== 'settings') {
          app.fn.switchView(entry.view);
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
window.pageNavHistory = app.vars.pageNavHistory;
app.vars.cachedSidebarNav = null;
app.vars.cachedSidebarNavItems = null;
app.vars.cachedSettingsNav = null;
app.vars.cachedAudioTabs = null;
app.vars.stackRetry = false;
app.vars.isRefreshingStacks = false;
let stackRaf = 0;
app.vars.stackObserver = new MutationObserver(() => {
    if (app.vars.isRefreshingStacks) return;
    if (stackRaf) return;
    stackRaf = requestAnimationFrame(() => {
      stackRaf = 0;
      app.fn.refreshStacks();
    });
  });
['.sidebar-nav', '.settings-nav'].forEach((s) => {
    const n = document.querySelector(s);
    if (n) app.vars.stackObserver.observe(n, { attributes: true, attributeFilter: ['class', 'style'], childList: true, subtree: true });
  });
app.vars.navIndicatorAnimId = 0;
app.vars.navIndicatorCurTop = null;
app.vars.navIndicatorCurBot = null;
app.vars.navItemCoordsCache = new Map();
}
