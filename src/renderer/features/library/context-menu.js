import { app } from '../../runtime/app-context.js';


function isLyricsExplicit(lyrics) {
    if (!lyrics || typeof lyrics !== 'string') return false;
    return /\b(fuck|fucking|fucked|fucker|fucks|shit|bitch|bitches|bitching|asshole|cunt|nigger|nigga|dick|pussy)\b|ху[йеяёюи]|пизд|залуп|муда[кч]|мудил|г[ао]ндон|дерьм|дроч|(?:^|[^а-яё])(?:бля[а-яё]*|сук[аиуео]|суч[екьяа][а-яё]*)|(?:^|[^а-яё])(?:[её]б[а-яё]+|[её]б\b|(?:вы|за|на|до|по|пере|про|разъ|раз|съ|въ|под|от|у)[её]б[а-яё]*)/i.test(lyrics);
  }

function isTrackExplicit(track) {
    if (!track) return false;
    const canId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(track) : '') || track.id;
    if (canId && app.vars.explicitTrackCache.has(canId)) return true;
    if (track.isExplicit === true || track.explicit === true || track.explicit_lyrics === true || track.explicit_content_lyrics === 1) {
      if (canId) app.vars.explicitTrackCache.add(canId);
      return true;
    }
    if (Array.isArray(track.badges) && track.badges.some(b => /explicit|18\+/i.test(b?.label || b?.name || b?.iconType || ''))) {
      if (canId) app.vars.explicitTrackCache.add(canId);
      return true;
    }
    const text = `${track.title || ''} ${track.album || ''} ${track.searchQuery || ''} ${track.subtitle || ''}`;
    if (/\bexplicit\b|\[e\]|\(e\)|\[explicit\]|\(explicit\)|\b18\+\b|\[18\+\]|\(18\+\)|\b\+18\b|\[\+18\]|\(\+18\)|\buncensored\b|\[uncensored\]|\(uncensored\)|\bdirty\b|\[dirty\]|\(dirty\)|без\s+цензуры|нецензурн|\bмат\b|ху[йеяёю]|пизд|еба[тлнщ]|ёб[а-я]|бля[дт]/i.test(text)) {
      if (canId) app.vars.explicitTrackCache.add(canId);
      return true;
    }
    return false;
  }

function showShareSpinnerToast() {
    document.querySelectorAll('.ailu-share-spinner-toast').forEach(t => t.remove());
    const container = document.getElementById('toast-container');
    if (!container) return () => {};
    const toast = document.createElement('div');
    toast.className = 'ailu-toast info ailu-share-spinner-toast';
    toast.innerHTML = '<svg class="g-spinner" style="width:20px;height:20px;" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg>';
    container.appendChild(toast);
    return () => {
      toast.classList.add('leaving');
      setTimeout(() => { if (toast.parentNode) toast.remove(); }, 180);
    };
  }

async function resolveFullTrackStreamForShare(track) {
    if (!track) return '';
    const port = app.vars.state.serverPort || 38472;
    try {
      const streamInfoUrl = `http://127.0.0.1:${port}/api/stream-info?url=${encodeURIComponent(track.url || '')}&id=${encodeURIComponent(track.id || '')}&platform=${encodeURIComponent(track.platform || app.vars.state.platform || 'youtube')}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&duration=${encodeURIComponent(track.duration || 0)}&forShare=1`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      const response = await fetch(streamInfoUrl, { signal: ctrl.signal });
      clearTimeout(timer);
      const data = await response.json();
      if (data && data.success && data.streamUrl && !data.streamUrl.includes('.m3u8')) {
        return data.streamUrl;
      }
    } catch (_) {}
    return '';
  }

async function executeCopyShareLink(track) {
    if (app.vars.isShareInProgress) return;
    if (!track) {
      app.vars.showToast('No track selected', 'error');
      return;
    }
    app.vars.isShareInProgress = true;
    const hideSpinner = showShareSpinnerToast();
    try {
      let directStream = '';
      if ((track.url || track.id) && track.platform !== 'local') {
        directStream = await resolveFullTrackStreamForShare(track);
      }
      const shareUrl = app.fn.buildAiluShareUrl(track, directStream, '', 0);
      await navigator.clipboard.writeText(shareUrl);
      app.vars.showToast('Share link copied to clipboard!', 'success');
    } catch (e) {
      app.vars.showToast('Failed to copy share link', 'error');
    } finally {
      hideSpinner();
      setTimeout(() => { app.vars.isShareInProgress = false; }, 400);
    }
  }

function addTrackToQueue(track) {
    if (!track) return;
    const cloned = Object.assign({}, track);
    if (!app.vars.state.currentTrack || app.vars.state.queue.length === 0) {
      app.vars.state.queue = [cloned];
      app.vars.state.queueIndex = 0;
      if (app.vars.el.queueCount) app.vars.el.queueCount.textContent = '1';
      app.fn.playTrack(cloned, 0);
      app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Added to queue') : 'Added to queue', 'success');
      return;
    }
    app.vars.state.queue.push(cloned);
    if (app.vars.el.queueCount) app.vars.el.queueCount.textContent = String(app.vars.state.queue.length);
    app.fn.updateQueueBadge();
    if (app.vars.state.currentView === 'queue' && app.vars.el.queueTracksList) {
      const emptyHint = app.vars.el.queueTracksList.querySelector('.empty-hint');
      if (emptyHint) emptyHint.remove();
      const qIdx = app.vars.state.queue.length - 1;
      const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
      const row = app.fn.createTrackRow(cloned, qIdx, currentCanonicalId, 'queue', app.vars.state.queue, app.vars.el.queueTracksList);
      row.classList.add('track-row-adding');

      const actions = row.querySelector('.track-row-actions');
      if (actions && !actions.querySelector('.btn-remove-from-queue')) {
        const btnRem = document.createElement('button');
        btnRem.type = 'button';
        btnRem.className = 'btn-icon-pill btn-remove-from-queue delete-btn';
        btnRem.title = typeof app.fn.t === 'function' ? app.fn.t('Remove from queue') : 'Remove from queue';
        btnRem.setAttribute('aria-label', 'Remove from queue');
        btnRem.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        btnRem.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetIdx = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : qIdx;
          app.fn.removeTrackFromQueue(Number.isNaN(targetIdx) ? qIdx : targetIdx, row);
        });
        actions.appendChild(btnRem);
      }

      app.vars.el.queueTracksList.appendChild(row);
      setTimeout(() => {
        row.classList.remove('track-row-adding');
      }, 280);
    }
    app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Added to queue') : 'Added to queue', 'success');
  }

function isTrackFavorited(track) {
    if (!track) return false;
    return app.vars.state.favorites.some(f => (f.id && f.id === track.id) || (f.title === track.title && f.artist === track.artist));
  }

function toggleFavorite(track) {
    if (typeof app.fn.toggleFavoriteTrack === 'function') app.fn.toggleFavoriteTrack(track);
  }

function openDownloadModalForTrack(track) {
    if (typeof app.fn.openDownloadModal === 'function') app.fn.openDownloadModal(track);
  }

function openRenameTrackModal(track) {
    if (!track) return;
    app.vars.state.renamingTrack = track;
    const titleInput = app.vars.el.renameTitleInput || app.vars.el.inputRenameTitle;
    const artistInput = app.vars.el.renameArtistInput || app.vars.el.inputRenameArtist;
    const albumInput = app.vars.el.renameAlbumInput || app.vars.el.inputRenameAlbum || document.getElementById('rename-track-album');
    const urlInput = app.vars.el.renameUrlInput || app.vars.el.inputRenameUrl || document.getElementById('rename-track-url');
    if (titleInput) titleInput.value = track.title || '';
    if (artistInput) artistInput.value = track.artist || '';
    if (albumInput) albumInput.value = track.album || '';
    if (urlInput) urlInput.value = track.url || '';
    if (app.vars.el.renameTrackModal) app.fn.openModal(app.vars.el.renameTrackModal);
    if (titleInput) titleInput.focus();
  }

function getCtxTipCount() {
    const raw = parseInt(localStorage.getItem('ailu_ctx_tip_v2') || '0', 10);
    return Number.isFinite(raw) ? raw : 0;
  }

function setCtxTipCount(val) {
    try { localStorage.setItem('ailu_ctx_tip_v2', String(val)); } catch (_) {}
  }

function ensureTrackHoverTipEl() {
    if (!app.vars.tgTipEl) {
      app.vars.tgTipEl = document.createElement('div');
      app.vars.tgTipEl.className = 'ailu-tg-tip';
      document.body.appendChild(app.vars.tgTipEl);
    }
    app.vars.tgTipEl.textContent = typeof app.fn.t === 'function' ? app.fn.t('Tip: press right mouse button to see more features') : 'Tip: press right mouse button to see more features';
    return app.vars.tgTipEl;
  }

function bindTrackHoverTip(row, track) {
    if (!row || getCtxTipCount() >= 3) return;
    let lastClientX = 0;

    row.addEventListener('pointermove', (e) => {
      lastClientX = e.clientX;
    }, { passive: true });

    row.addEventListener('mouseenter', (e) => {
      lastClientX = e.clientX;
      if (getCtxTipCount() >= 3) return;
      if (app.vars.ctxMenuEl && app.vars.ctxMenuEl.classList.contains('open')) return;

      if (app.vars.tgTipDwellTimer) clearTimeout(app.vars.tgTipDwellTimer);
      if (app.vars.tgTipCountTimer) clearTimeout(app.vars.tgTipCountTimer);
      if (app.vars.tgTipHideTimer) clearTimeout(app.vars.tgTipHideTimer);

      app.vars.tgTipDwellTimer = setTimeout(() => {
        if (getCtxTipCount() >= 3) return;
        if (app.vars.ctxMenuEl && app.vars.ctxMenuEl.classList.contains('open')) return;

        const tip = ensureTrackHoverTipEl();
        const r = row.getBoundingClientRect();
        const x = Math.min(window.innerWidth - 300, Math.max(16, (lastClientX || r.left + 80) + 12));
        const y = Math.max(12, r.top - 32);
        tip.style.left = `${x}px`;
        tip.style.top = `${y}px`;
        tip.classList.add('visible');

        const trackKey = String(track?.id || '') + '::' + String(track?.title || '');
        app.vars.tgTipCountTimer = setTimeout(() => {
          const now = Date.now();
          if (trackKey !== app.vars.lastCountedTrackKey && (now - app.vars.lastCountedTipTs > 3500)) {
            app.vars.lastCountedTrackKey = trackKey;
            app.vars.lastCountedTipTs = now;
            setCtxTipCount(getCtxTipCount() + 1);
          }
        }, 800);

        app.vars.tgTipHideTimer = setTimeout(() => {
          tip.classList.remove('visible');
        }, 2800);
      }, 420);
    });

    row.addEventListener('mouseleave', () => {
      if (app.vars.tgTipDwellTimer) { clearTimeout(app.vars.tgTipDwellTimer); app.vars.tgTipDwellTimer = null; }
      if (app.vars.tgTipCountTimer) { clearTimeout(app.vars.tgTipCountTimer); app.vars.tgTipCountTimer = null; }
      if (app.vars.tgTipHideTimer) { clearTimeout(app.vars.tgTipHideTimer); app.vars.tgTipHideTimer = null; }
      if (app.vars.tgTipEl) app.vars.tgTipEl.classList.remove('visible');
    });
  }

function closeTrackContextMenu() {
    if (app.vars.ctxMenuCtrl) {
      app.vars.ctxMenuCtrl.close();
      return;
    }
    if (app.vars.ctxMenuEl) app.vars.ctxMenuEl.classList.remove('open');
  }

function ensureContextMenu() {
    if (app.vars.ctxMenuCtrl) {
      app.vars.ctxMenuEl = app.vars.ctxMenuCtrl.getMenuElement();
      return app.vars.ctxMenuEl;
    }
    if (!app.vars.ctxMenuEl) {
      app.vars.ctxMenuEl = document.createElement('div');
      app.vars.ctxMenuEl.className = 'ailu-ctx-menu';
      document.body.appendChild(app.vars.ctxMenuEl);
    }
    return app.vars.ctxMenuEl;
  }

function showInAppContextMenu(e, items) {
    if (app.vars.ctxMenuCtrl) {
      app.vars.ctxMenuOpenedAt = performance.now();
      app.vars.ctxMenuEl = app.vars.ctxMenuCtrl.getMenuElement();
      app.vars.ctxMenuCtrl.show(e, items);
      return;
    }
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
  }

function getPinnedPlaylists() {
    return app.fn.safeJson('ailu_pinned_playlists', []);
  }

function isPlaylistPinned(plId) {
    if (!plId) return false;
    const list = getPinnedPlaylists();
    return Array.isArray(list) && list.some(id => String(id) === String(plId));
  }

function togglePinPlaylist(plId) {
    if (!plId) return false;
    const sId = String(plId);
    let list = getPinnedPlaylists();
    if (!Array.isArray(list)) list = [];
    const idx = list.findIndex(id => String(id) === sId);
    let pinned = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      pinned = false;
    } else {
      list.unshift(sId);
      pinned = true;
    }
    localStorage.setItem('ailu_pinned_playlists', JSON.stringify(list));
    if (typeof app.fn.renderPlaylistsList === 'function') app.fn.renderPlaylistsList();
    if (typeof app.fn.renderSidebarLibraryFeed === 'function') app.fn.renderSidebarLibraryFeed();
    app.vars.showToast(pinned ? 'Playlist pinned' : 'Playlist unpinned');
    return pinned;
  }

async function rescanTracksToCurrentPlatform(tracksList, listName, onSave) {
    if (!Array.isArray(tracksList) || tracksList.length === 0) {
      app.vars.showToast(app.fn.t('No tracks to show'), 'info');
      return;

    }
    const targetPlat = (app.vars.state.platform === 'soundcloud' || app.vars.state.platform === 'youtube') ? app.vars.state.platform : 'ytmusic';
    const platLabel = targetPlat === 'soundcloud' ? 'SoundCloud' : (targetPlat === 'youtube' ? 'YouTube' : 'YouTube Music');
    const isLocalTrackItem = (tr) => {
      if (!tr) return true;
      if (tr.platform === 'local' || tr.source === 'local' || tr.isLocal) return true;
      if (String(tr.id || '').startsWith('local_')) return true;
      if (String(tr.url || '').startsWith('file:')) return true;
      if (tr.path || tr.filePath) return true;
      if (typeof app.vars.isStaticTikTokTrack === 'function' && app.vars.isStaticTikTokTrack(tr)) return true;
      return false;
    };
    const streamingTracks = tracksList.filter(tr => !isLocalTrackItem(tr));
    if (streamingTracks.length === 0) {
      app.vars.showToast(app.fn.t('No streaming tracks to re-search (local files are ignored)'), 'info');
      return;
    }

    const total = streamingTracks.length;
    let done = 0;
    let updated = 0;
    app.fn.showImportSpinnerToast(`${app.fn.t('Re-searching streaming tracks')} (${platLabel})... (0/${total})`);

    await app.fn.pool(streamingTracks, 3, async (tr) => {
      try {
        const q = `${tr.artist ? tr.artist + ' - ' : ''}${tr.title || ''}`.trim() || tr.searchQuery || '';
        if (!q) return;
        const prevId = tr.resolvedYtId || tr._sourceMeta?.id || tr.id || '';
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search?q=${encodeURIComponent(q)}&platform=${encodeURIComponent(targetPlat)}&limit=5`).catch(() => null);
        if (!res || !res.ok) return;
        const data = await res.json().catch(() => null);
        const candidates = (data && Array.isArray(data.tracks)) ? data.tracks : [];
        const best = app.fn.pickBestMatch(tr, candidates) || candidates[0];
        if (!best || !best.id) return;

        delete tr._preloadedStreamUrl;
        delete tr._preloadedStreamQuality;
        delete tr._preloadedAt;
        delete tr.streamUrl;
        delete tr.resolvedYtId;
        delete tr._gaveUp;
        delete tr._unavailNotice;
        tr.isUnavailable = false;
        tr.isCached = false;

        if (prevId) {
          if (typeof app.vars.cachedTrackIds !== 'undefined' && app.vars.cachedTrackIds instanceof Set) {
            app.vars.cachedTrackIds.delete(prevId);
            app.vars.cachedTrackIds.delete(app.vars.cleanTrackId(prevId));
          }
          await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/offline-delete?id=${encodeURIComponent(prevId)}&title=${encodeURIComponent(tr.title || '')}&artist=${encodeURIComponent(tr.artist || '')}`, { method: 'POST' }).catch(() => {});
        }

        tr.id = String(best.id);
        tr.platform = targetPlat;
        tr.url = best.url || (targetPlat !== 'soundcloud' ? `https://www.youtube.com/watch?v=${best.id}` : '');
        tr.searchQuery = q;
        if (best.duration > 0) tr.duration = best.duration;
        if (best.thumbnail && (!app.fn.getTrackArt(tr)?.cover)) {
          tr.thumbnail = best.thumbnail;
          tr.cover = best.thumbnail;
        }
        tr._sourceMeta = {
          id: String(best.id),
          title: best.title || tr.title,
          artist: best.artist || tr.artist,
          thumbnail: best.thumbnail || tr.thumbnail || '',
          platform: targetPlat,
          url: tr.url
        };
        await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/save-track-source`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            artist: tr.artist || '',
            title: tr.title || '',
            resolvedId: String(best.id),
            url: tr.url,
            platform: targetPlat,
            sourceMeta: tr._sourceMeta
          })
        }).catch(() => {});
        updated++;
      } catch (_) {
      } finally {
        done++;
        app.fn.showImportSpinnerToast(`${app.fn.t('Re-searching streaming tracks')} (${platLabel})... (${done}/${total})`);
      }
    });

    app.fn.dismissImportSpinnerToast();
    if (typeof onSave === 'function') onSave();
    app.vars.showToast(`${app.fn.t('Updated')} ${updated}/${total} (${platLabel})`, 'success');
  }

export function register() {
  app.fn.isLyricsExplicit = isLyricsExplicit;
  app.fn.isTrackExplicit = isTrackExplicit;
  app.fn.executeCopyShareLink = executeCopyShareLink;
  app.fn.addTrackToQueue = addTrackToQueue;
  app.fn.isTrackFavorited = isTrackFavorited;
  app.fn.toggleFavorite = toggleFavorite;
  app.fn.openDownloadModalForTrack = openDownloadModalForTrack;
  app.fn.openRenameTrackModal = openRenameTrackModal;
  app.fn.setCtxTipCount = setCtxTipCount;
  app.fn.bindTrackHoverTip = bindTrackHoverTip;
  app.fn.closeTrackContextMenu = closeTrackContextMenu;
  app.fn.showInAppContextMenu = showInAppContextMenu;
  app.fn.isPlaylistPinned = isPlaylistPinned;
  app.fn.togglePinPlaylist = togglePinPlaylist;
  app.fn.rescanTracksToCurrentPlatform = rescanTracksToCurrentPlatform;
}

export async function init() {

}
