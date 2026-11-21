import { app } from '../../runtime/app-context.js';

// Module-private state
let ARTIST_SEP_RE;
let FEAT_BRACKET_RE;
let MULTI_ARTIST_EXCEPTIONS;
let _addedDateCache;
let _addedDateFormatter;
let _pendingPlayCountRequests;
let _compactNumberFormatter = null;
let _compactNumberFormatterLang = '';
const _playingRowElements = new Set();

function openPlaylistInAppMenu(e, plId) {
    const targetPlId = plId || app.vars.state.currentPlaylistId;
    if (!targetPlId) return;
    const targetPl = (app.vars.state.playlists || []).find(p => p.id === targetPlId);
    const pinned = app.fn.isPlaylistPinned(targetPlId);
    const items = [
      { section: 'Organize' },
      {
        id: 'pin-sidebar',
        active: pinned,
        label: pinned ? 'Unpin from sidebar' : 'Pin to sidebar',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="' + (pinned ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
        action: () => app.fn.togglePinPlaylist(targetPlId)
      },
      ...(targetPl && targetPl.isSmart ? [{
        id: 'edit-smart-rules',
        label: 'Edit smart rules',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"/></svg>',
        action: () => {
          if (typeof window.openSmartPlaylistModal === 'function') {
            window.openSmartPlaylistModal(targetPl);
          }
        }
      }] : [{
        id: 'remove-duplicates',
        label: 'Remove duplicates',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        action: () => {
          const pl = (app.vars.state.playlists || []).find(p => p.id === targetPlId);
          if (!pl || !Array.isArray(pl.tracks)) return;
          if (typeof window.openDedupeModal === 'function') {
            window.openDedupeModal({
              type: 'playlist',
              playlistId: pl.id,
              label: pl.name || 'Playlist',
              tracks: pl.tracks
            });
          }
        }
      }]),
      { section: 'Sync & Export' },
      {
        id: 'rescan-source',
        label: 'Re-search streaming tracks',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6"/><path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>',
        action: () => {
          const pl = (app.vars.state.playlists || []).find(p => p.id === targetPlId);
          if (!pl || !Array.isArray(pl.tracks)) return;
          app.fn.rescanTracksToCurrentPlatform(pl.tracks, pl.name || 'Playlist', () => {
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === pl.id) {
              app.fn.openPlaylistDetail(pl.id);
            }
          });
        }
      },
      {
        id: 'download',
        label: 'Download all',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        action: () => app.fn.triggerPlaylistMenuAction('download', targetPlId)
      },
      {
        id: 'export',
        label: 'Export as JSON',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
        action: () => app.fn.triggerPlaylistMenuAction('export', targetPlId)
      },
      { divider: true },
      {
        id: 'delete',
        label: 'Delete playlist',
        danger: true,
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
        action: () => app.fn.triggerPlaylistMenuAction('delete', targetPlId)
      }
    ];
    app.fn.showInAppContextMenu(e, items);
  }

function openAlbumInAppMenu(e, albumObj) {
    const curAlbum = albumObj || app.vars.state.currentAlbum;
    if (!curAlbum) return;
    const items = [
      {
        id: 'download',
        label: 'Download all',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        action: () => app.fn.openDownloadAllModal({ name: curAlbum.title || 'Album', tracks: curAlbum._tracks || [] })
      },
      {
        id: 'add-to-playlist',
        label: 'Add all to playlist',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
        action: () => app.fn.openAddToPlaylistModal(curAlbum._tracks || [])
      }
    ];
    app.fn.showInAppContextMenu(e, items);
  }

async function resetTrackAudioSource(track) {
    if (!track) return;
    let blockedSources = [];
    try { blockedSources = JSON.parse(localStorage.getItem('ailu_blocked_audio_sources') || '[]'); } catch (_) {}
    const addBlock = (val) => {
      const s = String(val || '').trim();
      if (s && !/^(sp_|dz_|it_|ym_|vk_|alb_|gn_|lfm_|cand_|ailu-)/i.test(s) && !blockedSources.includes(s)) {
        blockedSources.push(s);
      }
    };
    addBlock(track.resolvedYtId);
    addBlock(track._sourceMeta?.id);
    addBlock(track._sourceMeta?.url);
    addBlock(track.id);
    addBlock(track.url);
    try { localStorage.setItem('ailu_blocked_audio_sources', JSON.stringify(blockedSources.slice(-300))); } catch (_) {}

    const prevId = track.resolvedYtId || track._sourceMeta?.id || track.id || '';
    delete track._preloadedStreamUrl;
    delete track._preloadedStreamQuality;
    delete track._preloadedAt;
    delete track.streamUrl;
    delete track.resolvedYtId;
    track.isCached = false;
    if (typeof app.vars.cachedTrackIds !== 'undefined' && app.vars.cachedTrackIds instanceof Set) {
      if (track.id) app.vars.cachedTrackIds.delete(track.id);
      if (prevId) app.vars.cachedTrackIds.delete(prevId);
    }

    await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/offline-delete?id=${encodeURIComponent(prevId || track.id || '')}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`, { method: 'POST' }).catch(() => {});

    app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Searching new audio source...') : 'Searching new audio source...');

    try {
      const q = `${track.artist ? track.artist + ' - ' : ''}${track.title || ''}`.trim();
      const platforms = track.fromGenius
        ? ['soundcloud', 'ytmusic', 'youtube']
        : ['ytmusic', 'soundcloud', 'youtube'];

      let chosen = null;
      for (const plat of platforms) {
        const sRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search?q=${encodeURIComponent(q)}&platform=${plat}&limit=15`).catch(() => null);
        if (!sRes || !sRes.ok) continue;
        const sData = await sRes.json().catch(() => ({}));
        const results = (sData && (sData.tracks || sData.results)) || [];
        const cand = results.find(c => {
          if (!c) return false;
          const cid = String(c.id || c.videoId || '').trim();
          const curl = String(c.url || '').trim();
          if (!cid && !curl) return false;
          if (cid && blockedSources.includes(cid)) return false;
          if (curl && blockedSources.includes(curl)) return false;
          return true;
        });
        if (cand) {
          chosen = { ...cand, platform: cand.platform || plat };
          break;
        }
      }

      if (chosen) {
        const cid = String(chosen.id || chosen.videoId || '').trim();
        addBlock(cid);
        addBlock(chosen.url);
        try { localStorage.setItem('ailu_blocked_audio_sources', JSON.stringify(blockedSources.slice(-300))); } catch (_) {}

        track._sourceMeta = {
          id: cid,
          title: chosen.title || track.title,
          artist: chosen.artist || track.artist,
          thumbnail: chosen.thumbnail || chosen.cover || '',
          platform: chosen.platform,
          url: chosen.url || ''
        };
        if (chosen.platform === 'soundcloud') {
          track.platform = 'soundcloud';
          track.url = chosen.url || '';
          track.id = cid || track.id;
        } else {
          track.platform = chosen.platform || 'ytmusic';
          track.resolvedYtId = cid;
          track.url = chosen.url || (cid ? `https://www.youtube.com/watch?v=${cid}` : '');
        }
        if (chosen.duration && (!track.duration || track._hadNoDurationOnImport)) {
          track.duration = chosen.duration;
        }
        await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/save-track-source`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            artist: track.artist || '',
            title: track.title || '',
            resolvedId: cid,
            url: track.url || '',
            platform: track.platform || 'ytmusic',
            sourceMeta: track._sourceMeta
          })
        }).catch(() => {});
        app.vars.showToast(`${typeof app.fn.t === 'function' ? app.fn.t('Audio source updated!') : 'Audio source updated!'} (${chosen.platform === 'soundcloud' ? 'SoundCloud' : 'YouTube'}: ${chosen.title || ''})`);
        if (app.vars.state.currentTrack && app.fn.isSameTrack(app.vars.state.currentTrack, track)) {
          app.fn.playTrack(track, app.vars.state.queue, app.vars.state.queueIndex, app.vars.state.currentTrackContext);
        }
      } else {
        app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('No alternative audio source found') : 'No alternative audio source found', 'warn');
      }
    } catch (err) {
      app.vars.showToast((typeof app.fn.t === 'function' ? app.fn.t('Failed to search new audio source') : 'Failed to search new audio source') + ': ' + err.message, 'error');
    }
  }

function getTopMomentsMap() {
    if (typeof app.fn.getMemoizedJsonObj === 'function') {
      return app.fn.getMemoizedJsonObj('ailu_top_moments');
    }
    try {
      return JSON.parse(localStorage.getItem('ailu_top_moments') || '{}');
    } catch (_) {
      return {};
    }
  }

function getTopMoment(track) {
    if (!track) return null;
    const map = getTopMomentsMap();
    if (typeof track === 'string' || typeof track === 'number') {
      const v = map[String(track)];
      return (typeof v === 'number' && Number.isFinite(v)) ? v : null;
    }
    const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(track) : '') || track.id;
    if (cid && typeof map[cid] === 'number') return map[cid];
    if (track.id && typeof map[track.id] === 'number') return map[track.id];
    const norm = (track.artist && track.title) ? `${track.artist.trim().toLowerCase()} - ${track.title.trim().toLowerCase()}` : '';
    if (norm && typeof map[norm] === 'number') return map[norm];
    return null;
  }

function setTopMoment(track, timestamp) {
    if (!track || typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return;
    const map = getTopMomentsMap();
    const val = Math.max(0, Math.round(timestamp * 100) / 100);
    const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(track) : '') || track.id;
    if (cid) map[cid] = val;
    if (track.id) map[track.id] = val;
    const norm = (track.artist && track.title) ? `${track.artist.trim().toLowerCase()} - ${track.title.trim().toLowerCase()}` : '';
    if (norm) map[norm] = val;
    localStorage.setItem('ailu_top_moments', JSON.stringify(map));
    updateTopMomentPin();
  }

function removeTopMoment(track) {
    if (!track) return;
    const map = getTopMomentsMap();
    const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(track) : '') || track.id;
    if (cid) delete map[cid];
    if (track.id) delete map[track.id];
    const norm = (track.artist && track.title) ? `${track.artist.trim().toLowerCase()} - ${track.title.trim().toLowerCase()}` : '';
    if (norm) delete map[norm];
    localStorage.setItem('ailu_top_moments', JSON.stringify(map));
    updateTopMomentPin();
  }

function getTopMomentIconHtml() {
    const iconType = localStorage.getItem('ailu_top_moment_icon') || 'heart';
    if (iconType === 'minecraft') {
      const mcSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" shape-rendering="crispEdges" width="18" height="18" style="display:block;image-rendering:pixelated;"><rect x="2" y="0" width="1" height="1" fill="#000000"/><rect x="3" y="0" width="1" height="1" fill="#000000"/><rect x="5" y="0" width="1" height="1" fill="#000000"/><rect x="6" y="0" width="1" height="1" fill="#000000"/><rect x="1" y="1" width="1" height="1" fill="#000000"/><rect x="2" y="1" width="1" height="1" fill="#ff1313"/><rect x="3" y="1" width="1" height="1" fill="#ff1313"/><rect x="4" y="1" width="1" height="1" fill="#000000"/><rect x="5" y="1" width="1" height="1" fill="#ff1313"/><rect x="6" y="1" width="1" height="1" fill="#ff1313"/><rect x="7" y="1" width="1" height="1" fill="#000000"/><rect x="0" y="2" width="1" height="1" fill="#000000"/><rect x="1" y="2" width="1" height="1" fill="#ff1313"/><rect x="2" y="2" width="1" height="1" fill="#ffc8c8"/><rect x="3" y="2" width="1" height="1" fill="#ff1313"/><rect x="4" y="2" width="1" height="1" fill="#ff1313"/><rect x="5" y="2" width="1" height="1" fill="#ff1313"/><rect x="6" y="2" width="1" height="1" fill="#ff1313"/><rect x="7" y="2" width="1" height="1" fill="#ff1313"/><rect x="8" y="2" width="1" height="1" fill="#000000"/><rect x="0" y="3" width="1" height="1" fill="#000000"/><rect x="1" y="3" width="1" height="1" fill="#ff1313"/><rect x="2" y="3" width="1" height="1" fill="#ff1313"/><rect x="3" y="3" width="1" height="1" fill="#ff1313"/><rect x="4" y="3" width="1" height="1" fill="#ff1313"/><rect x="5" y="3" width="1" height="1" fill="#ff1313"/><rect x="6" y="3" width="1" height="1" fill="#ff1313"/><rect x="7" y="3" width="1" height="1" fill="#ff1313"/><rect x="8" y="3" width="1" height="1" fill="#000000"/><rect x="0" y="4" width="1" height="1" fill="#000000"/><rect x="1" y="4" width="1" height="1" fill="#bb1313"/><rect x="2" y="4" width="1" height="1" fill="#ff1313"/><rect x="3" y="4" width="1" height="1" fill="#ff1313"/><rect x="4" y="4" width="1" height="1" fill="#ff1313"/><rect x="5" y="4" width="1" height="1" fill="#ff1313"/><rect x="6" y="4" width="1" height="1" fill="#ff1313"/><rect x="7" y="4" width="1" height="1" fill="#bb1313"/><rect x="8" y="4" width="1" height="1" fill="#000000"/><rect x="1" y="5" width="1" height="1" fill="#000000"/><rect x="2" y="5" width="1" height="1" fill="#bb1313"/><rect x="3" y="5" width="1" height="1" fill="#ff1313"/><rect x="4" y="5" width="1" height="1" fill="#ff1313"/><rect x="5" y="5" width="1" height="1" fill="#ff1313"/><rect x="6" y="5" width="1" height="1" fill="#bb1313"/><rect x="7" y="5" width="1" height="1" fill="#000000"/><rect x="2" y="6" width="1" height="1" fill="#000000"/><rect x="3" y="6" width="1" height="1" fill="#bb1313"/><rect x="4" y="6" width="1" height="1" fill="#ff1313"/><rect x="5" y="6" width="1" height="1" fill="#bb1313"/><rect x="6" y="6" width="1" height="1" fill="#000000"/><rect x="3" y="7" width="1" height="1" fill="#000000"/><rect x="4" y="7" width="1" height="1" fill="#bb1313"/><rect x="5" y="7" width="1" height="1" fill="#000000"/><rect x="4" y="8" width="1" height="1" fill="#000000"/></svg>';
      return `<div class="top-moment-inner top-moment-mc" style="width:18px;height:18px;position:relative;background:none !important;border-radius:0 !important;mask:none !important;-webkit-mask:none !important;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.5));">
        <div style="position:absolute;inset:0;opacity:0.42;pointer-events:none;">${mcSvg}</div>
        <div style="position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--fill-pct, 0%)) 0 0);pointer-events:none;">${mcSvg}</div>
      </div>`;
    }
    let maskUrl = '';
    if (iconType === 'honey') {
      maskUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#000" stroke="#000" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="M12 3.5c-.38 0-.73.16-1 .44L6.44 8.7C4.9 10.3 4 12.44 4 14.7 4 19.12 7.58 22.7 12 22.7s8-3.58 8-8c0-2.26-.9-4.4-2.44-6l-4.56-4.76c-.27-.28-.62-.44-1-.44z"/></svg>');
    } else if (iconType === 'star') {
      maskUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#000" stroke="#000" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="m12 17.27 4.15 2.51c.76.46 1.69-.22 1.49-1.08l-1.1-4.73 3.67-3.18c.67-.58.31-1.68-.57-1.75l-4.83-.41-1.89-4.46c-.34-.81-1.5-.81-1.84 0L9.19 8.63l-4.83.41c-.88.07-1.24 1.17-.57 1.75l3.67 3.18-1.1 4.73c-.2.86.73 1.54 1.49 1.08l4.15-2.5z"/></svg>');
    } else if (iconType === 'fire') {
      maskUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#000" stroke="#000" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" d="M13.5 1.5s.74 2.3.74 4.17c0 1.8-.9 3.25-2.7 3.25-1.8 0-3.15-1.45-3.15-3.25l.03-.31C6.2 7.36 5 9.8 5 13c0 4.1 3.13 7.5 7 7.5s7-3.4 7-7.5c0-4.7-2.25-8.9-5.5-11.5z"/></svg>');
    } else {
      maskUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#000" stroke="#000" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" d="M12 20.4c-.38 0-.74-.15-1.02-.42-1.3-1.18-2.61-2.29-3.8-3.32C4.1 14.01 2 11.75 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.25-2.1 5.51-5.18 8.16-1.19 1.03-2.5 2.14-3.8 3.32-.28.27-.64.42-1.02.42z"/></svg>');
    }
    return `<div class="top-moment-inner" style="-webkit-mask-image: url('${maskUrl}'); mask-image: url('${maskUrl}'); border-radius: 6px;"></div>`;
  }

function updateTopMomentPin() {
    const track = app.vars.state.currentTrack;
    if (!track) return;
    const momentTime = getTopMoment(track);
    const dur = app.fn.getReliableTrackDuration();

    ['scrubber-track', 'tvk-progress-row'].forEach(containerId => {
      const container = document.getElementById(containerId);
      if (!container) return;
      let pin = container.querySelector('.top-moment-pin');
      if (momentTime === null || dur <= 0 || momentTime > dur) {
        if (pin) {
          pin.classList.remove('visible');
          setTimeout(() => { if (pin && !pin.classList.contains('visible')) pin.style.display = 'none'; }, 240);
        }
        return;
      }
      const isNewPin = !pin;
      if (!pin) {
        pin = document.createElement('div');
        pin.className = 'top-moment-pin';
        pin.id = containerId === 'scrubber-track' ? 'top-moment-pin' : 'tvk-top-moment-pin';
        container.appendChild(pin);
      }

      const currentIconType = localStorage.getItem('ailu_top_moment_icon') || 'heart';
      if (!pin.firstElementChild || pin.dataset.iconType !== currentIconType) {
        pin.innerHTML = getTopMomentIconHtml();
        pin.dataset.iconType = currentIconType;
      }

      const ratio = Math.max(0, Math.min(1, momentTime / dur));
      let targetLeft = '';
      if (containerId === 'tvk-progress-row') {
        targetLeft = `calc(10px + (100% - 20px) * ${ratio.toFixed(4)})`;
      } else {
        targetLeft = `calc(5.5px + (100% - 11px) * ${ratio.toFixed(4)})`;
      }

      const wasVisible = !isNewPin && pin.classList.contains('visible');
      pin.style.display = 'flex';

      if (!wasVisible) {
        pin.style.transition = 'none';
        pin.style.left = targetLeft;
        void pin.offsetWidth;
        pin.style.transition = '';
        requestAnimationFrame(() => pin.classList.add('visible'));
      } else {
        pin.classList.add('visible');
        pin.style.left = targetLeft;
      }

      pin.title = `${typeof app.fn.t === 'function' ? app.fn.t('Top moment') : 'Top moment'}: ${app.fn.formatDuration(momentTime)} (click to jump, right click to remove)`;

      pin.onclick = (e) => {
        e.stopPropagation();
        if (app.vars.el.nativeAudio && Number.isFinite(momentTime)) {
          app.vars.el.nativeAudio.currentTime = momentTime;
          app.fn.updateMediaPositionState();
        }
      };
      pin.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        removeTopMoment(track);
        app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Top moment removed') : 'Top moment removed');
      };
    });
  }

function openTrackContextMenu(e, track, options = {}) {
    if (app.vars.ctxMenuEl && app.vars.ctxMenuEl.classList.contains('open')) {
      app.fn.closeTrackContextMenu();
      return;
    }
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (!track) return;
    const capturedCurTime = (typeof options.timestamp === 'number' && Number.isFinite(options.timestamp))
      ? options.timestamp
      : ((app.vars.state.currentTrack && app.fn.isSameTrack(app.vars.state.currentTrack, track) && app.vars.el.nativeAudio) ? app.vars.el.nativeAudio.currentTime : 0);
    app.fn.setCtxTipCount(3);
    if (app.vars.tgTipEl) app.vars.tgTipEl.classList.remove('visible');

    const isFav = typeof app.fn.isTrackFavorited === 'function'
      ? app.fn.isTrackFavorited(track)
      : app.vars.state.favorites.some(f => (f.id && f.id === track.id) || (f.title === track.title && f.artist === track.artist));

    const ANIMATED_IMAGES_SVG = '<svg viewBox="0 -960 960 960" fill="currentColor"><path d="m460-380 280-180-280-180v360ZM320-240q-33 0-56.5-23.5T240-320v-480q0-33 23.5-56.5T320-880h480q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H320Zm0-80h480v-480H320v480ZM160-80q-33 0-56.5-23.5T80-160v-560h80v560h560v80H160Zm160-720v480-480Z"/></svg>';
    const trackThumb = typeof app.fn.getTrackThumbUrl === 'function'
      ? app.fn.getTrackThumbUrl(track)
      : (track.thumbnail || track.cover || '');

    const pinSubmenu = [];
    if (app.fn.currentPinScope()) {
      pinSubmenu.push({
        id: 'pin',
        active: app.fn.isTrackPinned(track),
        label: app.fn.isTrackPinned(track) ? 'Unpin from top' : 'Pin to top',
        icon: '<svg viewBox="0 0 24 24" fill="' + (app.fn.isTrackPinned(track) ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
        action: () => app.fn.togglePinTrack(track)
      });
    }
    pinSubmenu.push({
      id: 'pin-sidebar',
      active: app.fn.isTrackPinnedToSidebar(track),
      label: app.fn.isTrackPinnedToSidebar(track) ? 'Unpin from sidebar' : 'Pin to sidebar',
      icon: '<svg viewBox="0 0 24 24" fill="' + (app.fn.isTrackPinnedToSidebar(track) ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>',
      action: () => app.fn.togglePinTrackToSidebar(track)
    });

    const exploreItems = [];
    if (track && track.artist && track.platform !== 'local' && !String(track.id || '').startsWith('local_')) {
      exploreItems.push({
        id: 'go-to-artist',
        label: 'Go to artist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        action: () => {
          if (typeof app.fn.openArtistProfile === 'function') app.fn.openArtistProfile(track.artist, track);
        }
      });
    }
    if (track && (track.album || track.albumTitle || track.album_id || track.albumId)) {
      exploreItems.push({
        id: 'go-to-album',
        label: 'Go to album',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>',
        action: () => {
          if (typeof app.fn.openTrackAlbum === 'function') app.fn.openTrackAlbum(track, track.album || track.albumTitle);
          else if (typeof app.fn.openAlbum === 'function') app.fn.openAlbum({ id: track.albumId || track.album_id, title: track.album || track.albumTitle, artist: track.artist });
        }
      });
    }

    const manageSubmenu = [
      {
        id: 'rename',
        label: 'Rename track',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
        action: () => {
          if (typeof app.fn.openRenameTrackModal === 'function') app.fn.openRenameTrackModal(track);
          else if (app.vars.el.renameTrackModal) {
            app.vars.state.renamingTrack = track;
            if (app.vars.el.renameTitleInput) app.vars.el.renameTitleInput.value = track.title || '';
            if (app.vars.el.renameArtistInput) app.vars.el.renameArtistInput.value = track.artist || '';
            app.fn.openModal(app.vars.el.renameTrackModal);
          }
        }
      },
      {
        id: 'banner',
        label: 'Change banner',
        icon: ANIMATED_IMAGES_SVG,
        action: () => {
          if (typeof app.fn.openTrackArtModal === 'function') app.fn.openTrackArtModal(track);
        }
      },
      {
        id: 'top-moment',
        label: (track && getTopMoment(track) !== null)
          ? (typeof app.fn.t === 'function' ? app.fn.t('Remove top moment') : 'Remove top moment')
          : `${typeof app.fn.t === 'function' ? app.fn.t('Set top moment here') : 'Set top moment here'} (${app.fn.formatDuration(capturedCurTime)})`,
        icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
        action: () => {
          if (!track) return;
          if (getTopMoment(track) !== null) {
            removeTopMoment(track);
            app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t('Top moment removed') : 'Top moment removed');
          } else {
            setTopMoment(track, capturedCurTime);
            app.vars.showToast((typeof app.fn.t === 'function' ? app.fn.t('Top moment set at') : 'Top moment set at') + ' ' + app.fn.formatDuration(capturedCurTime));
          }
        }
      }
    ];

    if (track && track.platform !== 'local') {
      const origTitle = track._sourceMeta?.title || track.title || '';
      const origThumb = track._sourceMeta?.thumbnail || trackThumb;
      const srcPlatInfo = app.fn.getTrackPlatformInfo({
        platform: track._sourceMeta?.platform || track.platform || app.vars.state.platform || 'ytmusic',
        url: track._sourceMeta?.url || track.url || '',
        id: track._sourceMeta?.id || track.id || ''
      });
      const resetIconSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>';
      manageSubmenu.push({ divider: true });
      manageSubmenu.push({
        id: 'reset-audio-source',
        label: 'Reset audio source',
        icon: resetIconSvg,
        renderCustom: (btn, lbl) => {
          btn.innerHTML = `
            ${origThumb ? `<img class="ailu-ctx-thumb" src="${app.vars.escapeHtml(origThumb)}" alt="" style="width: 30px !important; height: 30px !important; min-width: 30px !important; min-height: 30px !important; border-radius: 5px !important; object-fit: cover !important; flex-shrink: 0 !important; display: block !important;" onerror="this.style.display='none'">` : resetIconSvg}
            <div style="display:flex;flex-direction:column;align-items:flex-start;overflow:hidden;text-align:left;line-height:1.2;flex:1;min-width:0;">
              <span>${app.vars.escapeHtml(lbl)}</span>
              <small style="display:inline-flex;align-items:center;gap:4px;font-size:10px;opacity:0.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:175px;">
                <span class="ailu-ctx-source-icon" title="${app.vars.escapeHtml(srcPlatInfo.name || '')}" style="display:inline-flex;align-items:center;width:12px;height:12px;flex-shrink:0;">${srcPlatInfo.svg || ''}</span>
                <span class="ailu-ctx-subtitle" style="overflow:hidden;text-overflow:ellipsis;">${app.vars.escapeHtml(origTitle || '')}</span>
              </small>
            </div>
          `;
          if (!track._sourceMeta) {
            fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/search?q=${encodeURIComponent((track.artist || '') + ' - ' + (track.title || ''))}&platform=${track.platform || 'ytmusic'}&limit=1`)
              .then(r => r.json())
              .then(sData => {
                const res = (sData && (sData.tracks || sData.results))?.[0];
                if (res) {
                  track._sourceMeta = {
                    id: res.id || res.videoId,
                    title: res.title,
                    artist: res.artist,
                    thumbnail: res.thumbnail || res.cover || '',
                    platform: res.platform || track.platform || 'ytmusic',
                    url: res.url || ''
                  };
                  const thumbImg = btn.querySelector('.ailu-ctx-thumb');
                  const subTxt = btn.querySelector('.ailu-ctx-subtitle');
                  const srcIconEl = btn.querySelector('.ailu-ctx-source-icon');
                  if (thumbImg && track._sourceMeta.thumbnail) {
                    thumbImg.src = track._sourceMeta.thumbnail;
                    thumbImg.style.display = 'block';
                  }
                  if (subTxt && track._sourceMeta.title) subTxt.textContent = track._sourceMeta.title;
                  if (srcIconEl) {
                    const pInfo = app.fn.getTrackPlatformInfo(track._sourceMeta);
                    srcIconEl.innerHTML = pInfo.svg;
                    srcIconEl.title = pInfo.name;
                  }
                }
              }).catch(() => {});
          }
        },
        action: () => resetTrackAudioSource(track)
      });
    }

    const blockSubmenu = [
      {
        id: 'block-track',
        danger: true,
        label: app.fn.isTrackBlocked(track) ? 'Unblock track' : 'Block track',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
        action: () => app.fn.toggleBlockTrack(track)
      }
    ];
    if (track.artist) {
      blockSubmenu.push({
        id: 'block-artist',
        danger: true,
        label: app.fn.isArtistBlocked(track.artist) ? 'Unblock artist' : 'Block artist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="18" y1="8" x2="23" y2="13"/><line x1="23" y1="8" x2="18" y2="13"/></svg>',
        action: () => app.fn.toggleBlockArtist(track.artist)
      });
    }

    const items = [
      {
        header: {
          title: track.title || 'Untitled',
          subtitle: track.artist || '',
          thumb: trackThumb
        }
      },
      {
        quickActions: [
          {
            id: 'fav',
            active: isFav,
            label: isFav ? 'Liked' : 'Like',
            tooltip: isFav ? 'Remove from Favorites' : 'Favorite',
            icon: isFav
              ? '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
              : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
            action: () => {
              const favBtn = options.row ? options.row.querySelector('.btn-fav, .btn-fav-track, .btn-row-fav') : null;
              if (favBtn) favBtn.click();
              else if (typeof app.fn.toggleFavoriteTrack === 'function') app.fn.toggleFavoriteTrack(track, options.row);
              else if (typeof app.fn.toggleFavorite === 'function') app.fn.toggleFavorite(track, options.row);
            }
          },
          {
            id: 'queue',
            label: 'Queue',
            tooltip: 'Add to queue',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="16" y2="18"/><polygon points="3 6 3 10 6 8 3 6"/><line x1="19" y1="15" x2="19" y2="21"/><line x1="16" y1="18" x2="22" y2="18"/></svg>',
            action: () => app.fn.addTrackToQueue(track)
          },
          {
            id: 'download',
            label: 'Save',
            tooltip: 'Download',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
            action: () => {
              if (typeof app.fn.openDownloadModalForTrack === 'function') app.fn.openDownloadModalForTrack(track);
              else {
                const dlBtn = options.row ? options.row.querySelector('.btn-download, [title*="Download"]') : null;
                if (dlBtn) dlBtn.click();
              }
            }
          },
          {
            id: 'share',
            label: 'Share',
            tooltip: 'Share link',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
            action: () => {
              if (typeof app.fn.executeCopyShareLink === 'function') app.fn.executeCopyShareLink(track);
            }
          }
        ]
      },
      { section: 'Library' },
      {
        id: 'playlist',
        label: 'Add to playlist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
        action: () => {
          if (typeof app.fn.openAddToPlaylistModal === 'function') app.fn.openAddToPlaylistModal(track);
        }
      },
      {
        id: 'add-sidebar-lib',
        active: app.fn.isTrackInSidebarLibrary(track),
        label: app.fn.isTrackInSidebarLibrary(track) ? 'Remove from library' : 'Add to library',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
        action: () => app.fn.toggleTrackInSidebarLibrary(track)
      },
      {
        id: 'pin-group',
        active: app.fn.isTrackPinned(track) || app.fn.isTrackPinnedToSidebar(track),
        label: 'Pin',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
        submenu: pinSubmenu
      },
      ...(exploreItems.length > 0 ? [{ section: 'Explore' }, ...exploreItems] : []),
      { section: 'Manage' },
      {
        id: 'customize-source',
        label: 'Customize & source',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        submenu: manageSubmenu
      },
      { divider: true }
    ];

    if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylist) {
      items.push({
        id: 'remove-pl',
        danger: true,
        label: 'Remove from playlist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
        action: () => {
          const targetTrack = track || options.track;
          const targetId = targetTrack ? (targetTrack.id || targetTrack._id || (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(targetTrack) : null)) : null;
          const targetRow = options.row || null;
          const targetIdx = typeof options.index === 'number' ? options.index : -1;
          const delBtn = options.row ? options.row.querySelector('.btn-delete, .btn-remove, .btn-row-remove-playlist') : null;
          if (delBtn) delBtn.click();
          else if (targetId) app.fn.removeTrackFromCurrentPlaylist(targetId, targetRow, targetIdx);
        }
      });
    } else if (app.vars.state.currentView === 'queue' && typeof options.index === 'number') {
      items.push({
        id: 'remove-q',
        danger: true,
        label: 'Remove from queue',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        action: () => app.fn.removeTrackFromQueue(options.index, options.row)
      });
    } else if (app.vars.state.currentView === 'local') {
      items.push({
        id: 'remove-local',
        danger: true,
        label: 'Remove from Ailu',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
        action: () => removeTracksFromLocalLibrary([track])
      });
    }

    items.push({
      id: 'block-group',
      danger: true,
      label: 'Block',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
      submenu: blockSubmenu
    });

    app.fn.showInAppContextMenu(e, items);
  }

function getTrackSelectionKey(t) {
    if (!t) return '';
    return String(t.path || t.id || ((t.artist || '') + '::' + (t.title || ''))).trim();
  }

function getLocalTracksArray() {
    if (Array.isArray(app.vars.state.localTracks) && app.vars.state.localTracks.length > 0) return app.vars.state.localTracks;
    if (Array.isArray(app.vars.state.localFiles) && app.vars.state.localFiles.length > 0) return app.vars.state.localFiles;
    return app.vars.state.localTracks || app.vars.state.localFiles || [];
  }

function saveLocalTracks() {
    try {
      const updated = app.vars.state.localTracks || app.vars.state.localFiles || [];
      const serialized = JSON.stringify(updated);
      localStorage.setItem('devsize_local_tracks', serialized);
      localStorage.setItem('ailu_local_tracks', serialized);
      localStorage.setItem('devsize_local_files', serialized);
      localStorage.setItem('ailu_local_files', serialized);
    } catch (_) {}
  }

function removeTracksFromLocalLibrary(tracksToRemove) {
    if (!Array.isArray(tracksToRemove) || tracksToRemove.length === 0) return;
    const keysToRemove = new Set(tracksToRemove.map(t => getTrackSelectionKey(t)).filter(Boolean));
    const pathsToRemove = new Set(tracksToRemove.map(t => String(t?.path || t?.filePath || t?.url || '')).filter(Boolean));
    const idsToRemove = new Set(tracksToRemove.map(t => String(t?.id || '')).filter(Boolean));

    const shouldKeep = (t) => {
      if (!t) return false;
      if (keysToRemove.has(getTrackSelectionKey(t))) return false;
      if (t.id && idsToRemove.has(String(t.id))) return false;
      const p = String(t.path || t.filePath || t.url || '');
      if (p && pathsToRemove.has(p)) return false;
      return true;
    };

    if (Array.isArray(app.vars.state.localTracks)) {
      app.vars.state.localTracks = app.vars.state.localTracks.filter(shouldKeep);
    }
    if (Array.isArray(app.vars.state.localFiles)) {
      app.vars.state.localFiles = app.vars.state.localFiles.filter(shouldKeep);
    }
    const updated = app.vars.state.localTracks || app.vars.state.localFiles || [];

    fetch('http://127.0.0.1:' + app.vars.state.serverPort + '/api/library-remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: tracksToRemove.map(t => t?.id).filter(Boolean), clearAll: (app.vars.state.localFiles || []).length === 0 }) }).catch(() => {});

    try {
      const removedBlacklist = app.fn.safeJson('ailu_removed_local_paths', []);
      const mergedBlacklist = Array.from(new Set([...removedBlacklist, ...pathsToRemove, ...idsToRemove]));
      localStorage.setItem('ailu_removed_local_paths', JSON.stringify(mergedBlacklist));

      const serialized = JSON.stringify(updated);
      localStorage.setItem('devsize_local_tracks', serialized);
      localStorage.setItem('ailu_local_tracks', serialized);
      localStorage.setItem('devsize_local_files', serialized);
      localStorage.setItem('ailu_local_files', serialized);
      if (typeof saveLocalTracks === 'function') saveLocalTracks();
    } catch (_) {}

    if (app.vars.el.localCount) app.vars.el.localCount.textContent = String(updated.length);
    if (typeof app.fn.updateLocalBadge === 'function') app.fn.updateLocalBadge();
    if (typeof app.vars.renderLocalTracks === 'function') app.vars.renderLocalTracks();
    if (typeof app.fn.renderLocalFiles === 'function') app.fn.renderLocalFiles();
  }

function getActiveViewTracksArray() {
    switch (app.vars.state.currentView) {
      case 'playlist-detail':
        return (app.vars.state.currentPlaylist && app.vars.state.currentPlaylist.tracks) || (app.vars.state.playlists && app.vars.state.playlists.find(p => p.id === app.vars.state.currentPlaylistId)?.tracks) || [];
      case 'favorites':
        return app.vars.state.favorites || [];
      case 'local':
        return getLocalTracksArray();
      case 'queue':
        return app.vars.state.queue || [];
      case 'artist':
        return app.vars.state.artistTracks || (app.vars.state.currentArtistData && app.vars.state.currentArtistData.tracks) || [];
      case 'album':
        return (app.vars.state.currentAlbum && app.vars.state.currentAlbum.tracks) || (app.vars.currentAlbumForFeedback && app.vars.currentAlbumForFeedback.tracks) || [];
      case 'history':
        return app.vars.state.history || [];
      case 'discover':
        return app.vars.state.searchResults || Array.from(document.querySelectorAll('#search-tracks-list .track-row')).map(r => r._trackData).filter(Boolean);
      default:
        return Array.from(document.querySelectorAll('.track-row')).map(r => r._trackData).filter(Boolean);
    }
  }

function clearTrackSelection() {
    if (app.vars.state.selectedTracks) {
      app.vars.state.selectedTracks.clear();
    }
    document.querySelectorAll('.track-row.track-selected').forEach(row => {
      row.classList.remove('track-selected');
    });
    app.vars.state.lastClickedTrackRow = null;
    if (document.body) document.body.classList.remove('track-selection-mode');
    updateBulkSelectBar();
  }

function updateBulkSelectBar() {
    const bar = document.getElementById('bulk-select-bar');
    const countEl = document.getElementById('bulk-select-count');
    const btnRemove = document.getElementById('btn-bulk-remove');
    const count = (app.vars.state.selectedTracks && app.vars.state.selectedTracks.size) || 0;
    if (document.body) document.body.classList.toggle('track-selection-mode', count > 0);
    if (!bar) return;
    if (count > 0) {
      bar.classList.remove('hidden');
      if (countEl) countEl.textContent = `${count} selected`;
      if (btnRemove) {
        const canRemove = app.vars.state.currentView === 'playlist-detail' || app.vars.state.currentView === 'queue' || app.vars.state.currentView === 'local';
        btnRemove.style.display = canRemove ? '' : 'none';
      }
    } else {
      bar.classList.add('hidden');
    }
  }

function formatTrackDateAdded(ts) {
    if (!ts || !Number.isFinite(Number(ts))) return '';
    try {
      return new Date(Number(ts)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return '';
    }
  }

function requestTrackPlayCount(track, cb) {
    if (!track || !track.title || !track.artist) return;
    const cleanTitle = (track.title || '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/official\s*(music)?\s*video|official\s*audio|lyrics|hd|4k|remastered|visualizer/gi, '').trim();
    const cleanArtist = (track.artist || '').replace(/\[.*?\]|\(.*?\)/g, '').replace(/- topic|vevo|records|official/gi, '').trim();
    const key = (cleanArtist + ':::' + cleanTitle).toLowerCase();
    if (app.vars.globalPlayCountCache.has(key)) {
      cb(app.vars.globalPlayCountCache.get(key));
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
          app.vars.globalPlayCountCache.set(key, playcount);
          cb(playcount);
        } else {
          app.vars.globalPlayCountCache.set(key, 0);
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
              app.vars.globalPlayCountCache.set(k, cnt);
              updated = true;
            }
          }
        });
        if (updated && app.vars.state.currentView === 'artist') {
          document.querySelectorAll('#view-artist .track-row').forEach(row => {
            if (row._trackData) {
              const cnt = app.fn.getArtistTrackPlaysCount(row._trackData);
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

function handleDelegatedTrackRowAction(e, row, container) {
  const track = row._trackData;
  if (!track) return;
  const context = row._trackContext || container._virtualContext || 'search';
  const tracks = row._trackList || container._virtualTracks || [];
  const rawIdx = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : 0;
  const idx = Number.isNaN(rawIdx) ? 0 : rawIdx;
  const canonicalId = row.dataset.canonicalId || app.fn.getTrackCanonicalId(track);

  const artistLink = e.target.closest('.artist-link-part');
  if (artistLink && !artistLink.classList.contains('is-local-artist')) {
    e.stopPropagation();
    const artistVal = artistLink.dataset.artist || artistLink.textContent || '';
    if (artistVal && artistVal.toLowerCase() !== 'unknown artist') {
      if (app.vars.el.tvKaraoke && !app.vars.el.tvKaraoke.classList.contains('hidden') && typeof app.fn.closeTvKaraoke === 'function') app.fn.closeTvKaraoke();
      app.fn.openArtistProfile(artistVal, track || app.vars.state.currentTrack);
    }
    return;
  }

  const btnShare = e.target.closest('.btn-row-share');
  if (btnShare) {
    e.stopPropagation();
    app.fn.executeCopyShareLink(track);
    return;
  }

  const btnFav = e.target.closest('.btn-row-fav');
  if (btnFav) {
    e.stopPropagation();
    app.fn.toggleFavoriteTrack(track, row);
    const favSetNow = typeof app.fn.getFavoriteCanonicalSet === 'function' ? app.fn.getFavoriteCanonicalSet() : null;
    const isFavNow = favSetNow ? favSetNow.has(canonicalId) : app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track));
    row.classList.toggle('is-fav', isFavNow);
    const svg = btnFav.querySelector('svg');
    if (svg) svg.setAttribute('fill', isFavNow ? 'currentColor' : 'none');
    return;
  }

  const btnArt = e.target.closest('.btn-row-art');
  if (btnArt) {
    e.stopPropagation();
    app.fn.openTrackArtModal(track, btnArt);
    return;
  }

  const btnMore = e.target.closest('.btn-row-more');
  if (btnMore) {
    e.stopPropagation();
    openTrackContextMenu(e, track, { row, index: idx });
    return;
  }

  const btnAddPl = e.target.closest('.btn-row-add-playlist');
  if (btnAddPl) {
    e.stopPropagation();
    app.fn.openAddToPlaylistModal(track);
    return;
  }

  const btnRemPl = e.target.closest('.btn-row-remove-playlist');
  if (btnRemPl) {
    e.stopPropagation();
    app.fn.removeTrackFromCurrentPlaylist(track.id, row);
    return;
  }

  const btnRemLocal = e.target.closest('.btn-row-remove-local, .btn-remove-local');
  if (btnRemLocal) {
    e.stopPropagation();
    removeTracksFromLocalLibrary([track]);
    return;
  }

  const btnRemQueue = e.target.closest('.btn-remove-from-queue');
  if (btnRemQueue) {
    e.stopPropagation();
    app.fn.removeTrackFromQueue(idx, row);
    return;
  }

  if (e.target.closest('.track-row-actions')) return;

  if (e.target.classList.contains('track-row-artist')) {
    e.stopPropagation();
    if (track.platform === 'local' || String(track.id || '').startsWith('local_')) return;
    app.fn.openArtistProfile(track.artist, track);
    return;
  }

  const albumEl = e.target.closest('.track-row-col-album');
  if (albumEl) {
    const albumName = (track.album || albumEl.textContent || '').trim();
    if (albumName) {
      e.stopPropagation();
      if (typeof app.fn.openTrackAlbum === 'function') {
        app.fn.openTrackAlbum(track, albumName);
      } else if (typeof app.fn.openAlbum === 'function') {
        app.fn.openAlbum({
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
    if (!app.vars.state.selectedTracks) app.vars.state.selectedTracks = new Map();
    if (e.shiftKey && app.vars.state.lastClickedTrackRow && app.vars.state.lastClickedTrackRow.parentElement === row.parentElement) {
      const idxA = parseInt(app.vars.state.lastClickedTrackRow.dataset.trackIndex, 10);
      const idxB = idx;
      if (!Number.isNaN(idxA) && !Number.isNaN(idxB) && Array.isArray(tracks) && tracks.length > 0) {
        const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        for (let i = start; i <= end && i < tracks.length; i++) {
          const t = tracks[i];
          if (t) app.vars.state.selectedTracks.set(getTrackSelectionKey(t), t);
        }
        container.querySelectorAll('.track-row').forEach((r) => {
          const rIdx = parseInt(r.dataset.trackIndex, 10);
          if (!Number.isNaN(rIdx) && rIdx >= start && rIdx <= end) r.classList.add('track-selected');
        });
      }
    } else {
      const key = getTrackSelectionKey(track);
      if (app.vars.state.selectedTracks.has(key)) {
        app.vars.state.selectedTracks.delete(key);
        row.classList.remove('track-selected');
      } else {
        app.vars.state.selectedTracks.set(key, track);
        row.classList.add('track-selected');
      }
    }
    app.vars.state.lastClickedTrackRow = row;
    updateBulkSelectBar();
    return;
  }

  app.vars.state.lastClickedTrackRow = row;
  if (typeof app.fn.autoplayEnabled === 'function' && app.fn.autoplayEnabled() && context === 'history') {
    app.fn.playTrack(track, [track], 0, context);
    row.blur();
    return;
  }
  if (context === 'search') {
    app.vars.state.isRadioQueue = false;
    app.vars.state.queue = [...tracks];
    app.fn.recordSearchTrack(track);
    app.fn.playTrack(track, tracks, idx, 'search');
    row.blur();
    return;
  }
  let clickIndex = idx;
  let currentList = tracks;
  if (context === 'favorites') {
    currentList = tracks || app.fn.sortTracksFor('favorites', app.vars.state.favorites);
    clickIndex = (currentList && currentList[idx] && app.fn.isSameTrack(currentList[idx], track)) ? idx : currentList.findIndex(t => app.fn.isSameTrack(t, track));
  } else if (context === 'playlist') {
    if (!currentList) {
      const pl = app.vars.state.playlists.find(p => p.id === app.vars.state.currentPlaylistId);
      if (pl && pl.tracks) currentList = app.fn.sortTracksFor('playlist', pl.tracks, pl.id);
    }
    clickIndex = (currentList && currentList[idx] && app.fn.isSameTrack(currentList[idx], track)) ? idx : (currentList ? currentList.findIndex(t => app.fn.isSameTrack(t, track)) : idx);
  } else if (context === 'artist') {
    const artistTracks = (app.vars.state.currentArtistData && app.vars.state.currentArtistData.tracks) || tracks;
    if (artistTracks) {
      currentList = artistTracks;
      clickIndex = (artistTracks[idx] && app.fn.isSameTrack(artistTracks[idx], track)) ? idx : artistTracks.findIndex(t => app.fn.isSameTrack(t, track));
    }
  } else if (context === 'queue') {
    app.vars.state.queueIndex = idx;
    if (typeof app.fn.recordPlayedIndex === 'function') app.fn.recordPlayedIndex(idx);
    app.fn.playTrack(app.vars.state.queue[idx]);
    row.blur();
    return;
  }
  app.fn.playTrack(track, currentList, clickIndex >= 0 ? clickIndex : idx, context);
  row.blur();
}

function ensureTrackContainerDelegated(container) {
  if (!container || container._delegatedTrackEvents) return;
  container._delegatedTrackEvents = true;
  let hoverPrefetchTimer = null;
  let hoveredRow = null;

  container.addEventListener('click', (e) => {
    const row = e.target.closest('.track-row');
    if (!row || !container.contains(row)) return;
    handleDelegatedTrackRowAction(e, row, container);
  });

  container.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const row = e.target.closest('.track-row');
    if (!row || !container.contains(row)) return;
    e.preventDefault();
    row.click();
  });

  container.addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.track-row');
    if (!row || !container.contains(row) || !row._trackData) return;
    const rawIdx = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : 0;
    openTrackContextMenu(e, row._trackData, { row, index: Number.isNaN(rawIdx) ? 0 : rawIdx });
  });

  container.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const row = e.target.closest('.track-row');
    if (!row || !row._trackData) return;
    if (e.target.closest('.track-row-actions') || e.target.closest('.artist-link-part') || e.target.closest('.track-row-col-album')) return;
    const track = row._trackData;
    if (typeof app.vars.audioEngine !== 'undefined' && app.vars.audioEngine && app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.state !== 'running') {
      app.vars.audioEngine.ctx.resume().catch(() => {});
    }
    if (track.platform !== 'local' && !track.isCached && (track.url || track.id || track.title) && typeof app.fn.enqueueStreamPrefetch === 'function') {
      app.fn.enqueueStreamPrefetch(track, { priority: true, warmBytes: true, interactive: true });
    }
  });

  container.addEventListener('pointerover', (e) => {
    const row = e.target.closest('.track-row');
    if (!row || row === hoveredRow || !row._trackData) return;
    hoveredRow = row;
    if (hoverPrefetchTimer) { clearTimeout(hoverPrefetchTimer); hoverPrefetchTimer = null; }
    const track = row._trackData;
    if (track.platform !== 'local' && !track.isCached && (track.url || track.id || track.title)) {
      hoverPrefetchTimer = setTimeout(() => {
        hoverPrefetchTimer = null;
        if (hoveredRow !== row) return;
        if (typeof app.fn.enqueueStreamPrefetch === 'function') {
          app.fn.enqueueStreamPrefetch(track, { priority: true, warmBytes: true });
        }
      }, 400);
    }
  }, { passive: true });

  container.addEventListener('pointerout', (e) => {
    if (!hoveredRow) return;
    const nextRow = e.relatedTarget && typeof e.relatedTarget.closest === 'function' ? e.relatedTarget.closest('.track-row') : null;
    if (nextRow !== hoveredRow) {
      hoveredRow = null;
      if (hoverPrefetchTimer) { clearTimeout(hoverPrefetchTimer); hoverPrefetchTimer = null; }
    }
  }, { passive: true });
}

function createTrackRow(track, idx, currentCanonicalId, context, tracks, container, favSetOpt) {
      const isDelegated = Boolean(container && container._delegatedTrackEvents && typeof currentCanonicalId !== 'function');
      if (track && track.artist) track.artist = stripYoutubeTopic(track.artist);
      app.fn.applyTrackRenames(track);
      const row = document.createElement('div');
      row.className = 'track-row';
      row._trackData = track;
      row._trackContext = context;
      row._trackList = tracks;
      row.tabIndex = 0;
      const selKey = getTrackSelectionKey(track);
      if (app.vars.state.selectedTracks && app.vars.state.selectedTracks.has(selKey)) {
        row.classList.add('track-selected');
      }
      const canonicalId = app.fn.getTrackCanonicalId(track);
      row.dataset.canonicalId = canonicalId;
      row.dataset.trackIndex = String(idx);
      row.dataset.trackId = track.id || '';
      row.dataset.trackTitle = track.title || '';
      row.dataset.trackArtist = track.artist || '';

      if (!isDelegated) {
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            row.click();
          }
        });
      }

      const isMatch = currentCanonicalId && canonicalId === currentCanonicalId;
      if (isMatch) {
        if (app.vars.state.currentTrackContext === context && app.vars.state.currentTrackIndexInContext >= 0) {
          if (app.vars.state.currentTrackIndexInContext === idx) {
            row.classList.add('playing');
            _playingRowElements.add(row);
          }
        } else {
          row.classList.add('playing');
          _playingRowElements.add(row);
        }
      }

      const activeFavSet = favSetOpt || (typeof app.fn.getFavoriteCanonicalSet === 'function' ? app.fn.getFavoriteCanonicalSet() : null);
      const isFav = activeFavSet ? activeFavSet.has(canonicalId) : app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track));
      if (isFav) row.classList.add('is-fav');
      const rowThumb = app.fn.getTrackThumbUrl(track);
      const isAlbum = context === 'album' && !(app.vars.state.currentAlbum && (app.vars.state.currentAlbum.type === 'Daily Mix' || String(app.vars.state.currentAlbum.id || '').startsWith('daily-mix') || String(app.vars.state.currentAlbum.id || '').startsWith('dm_')));
      const index = (isAlbum && track.no) ? (Number(track.no) - 1) : idx;
      const showArtist = true;
      const explicitTag = app.fn.isTrackExplicit(track) ? '<span class="explicit-badge" title="Explicit">E</span>' : '';
      const isUnavail = context === 'playlist' && Boolean(track.isUnavailable || track._gaveUp);
      const unavailBadgeHtml = isUnavail
        ? `<span class="track-unavail-wrap"><span class="track-unavail-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></span><span class="track-unavail-tip">${app.vars.escapeHtml(app.fn.t('Track was removed from the platform, so a cover or remix may play'))}</span></span>`
        : '';
      const titleContent = `<span class="track-title-text">${app.vars.escapeHtml(track.title || 'untitled')}</span>`;
      const dateAddedStr = (context === 'favorites' || context === 'playlist') ? formatTrackAddedDateFast(track.addedAt) : '';
      const albumStr = track.album || '';
      let playsStr = track.listenersText || track.playsText || '';
      const cacheKey = ((track.artist || '') + ':::' + (track.title || '')).toLowerCase().trim();
      if (!playsStr && (context === 'artist' || context === 'favorites' || context === 'playlist')) {
        const trackDirectPlays = Number(track.playCount || track.plays || 0);
        const cachedPlays = Number(app.vars.globalPlayCountCache.get(cacheKey) || 0);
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
        ? `<span class="track-row-col-album" title="${app.vars.escapeHtml(albumStr)}">${app.vars.escapeHtml(albumStr)}</span><span class="track-row-col-plays">${app.vars.escapeHtml(playsStr)}</span><span class="track-row-col-date">${context !== 'artist' ? app.vars.escapeHtml(dateAddedStr) : ''}</span>`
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
        ${rowThumb ? `<img class="track-row-thumb" src="${app.vars.escapeHtml(rowThumb)}" alt="" ${idx >= 18 ? 'loading="lazy" ' : ''}decoding="async" onerror="this.style.display='none'">` : ''}
      </div>` : ''}
      <div class="track-row-info">
      <div class="track-row-title-row">
        <span class="track-row-title${isUnavail ? ' has-unavail' : ''}">${(context === 'favorites' || context === 'playlist') && app.fn.isTrackPinned(track) ? '<svg class="track-pin-mark" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>' : ''}${titleContent}</span>
        ${unavailBadgeHtml}
      </div>
      <div class="track-row-artist-wrap">${explicitTag}${app.fn.getTrackSourceBadgeHtml(track)}${showArtist ? `<span class="track-row-artist" title="view artist profile">${app.vars.escapeHtml(track.artist || 'unknown artist')}</span>` : ''}</div>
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
      <span class="track-row-duration">${app.fn.formatDuration(track.duration)}</span>
      `;

        const artistEl = row.querySelector('.track-row-artist');
        if (artistEl) renderClickableArtists(artistEl, track.artist, track, isDelegated);

        if (!isDelegated) {
        let prefetchTimer = null;
        row.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.target.closest('.track-row-actions') || e.target.closest('.artist-link-part') || e.target.closest('.track-row-col-album')) return;
          if (typeof app.vars.audioEngine !== 'undefined' && app.vars.audioEngine && app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.state !== 'running') {
            app.vars.audioEngine.ctx.resume().catch(() => {});
          }
          if (track.platform !== 'local' && !track.isCached && (track.url || track.id || track.title) && typeof app.fn.enqueueStreamPrefetch === 'function') {
            app.fn.enqueueStreamPrefetch(track, { priority: true, warmBytes: true, interactive: true });
          }
        });
        row.addEventListener('mouseenter', () => {
          if (track.platform !== 'local' && !track.isCached && (track.url || track.id || track.title)) {
            prefetchTimer = setTimeout(() => {
              if (typeof app.fn.enqueueStreamPrefetch === 'function') {
                app.fn.enqueueStreamPrefetch(track, { priority: true, warmBytes: true });
              } else if (track.url) {
                const curQuality = encodeURIComponent(localStorage.getItem('ailu_audio_quality') || 'medium');
                fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/prefetch?url=${encodeURIComponent(track.url)}&id=${encodeURIComponent(track.id || '')}&platform=${encodeURIComponent(track.platform || app.vars.state.platform || 'ytmusic')}&quality=${curQuality}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`).catch(() => {});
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
            app.fn.openArtistProfile(track.artist, track);
            return;
          }
          const albumEl = e.target.closest('.track-row-col-album');
          if (albumEl) {
            const albumName = (track.album || albumEl.textContent || '').trim();
            if (albumName) {
              e.stopPropagation();
              if (typeof app.fn.openTrackAlbum === 'function') {
                app.fn.openTrackAlbum(track, albumName);
              } else if (typeof app.fn.openAlbum === 'function') {
                app.fn.openAlbum({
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
            if (!app.vars.state.selectedTracks) app.vars.state.selectedTracks = new Map();
            if (e.shiftKey && app.vars.state.lastClickedTrackRow && app.vars.state.lastClickedTrackRow.parentElement && app.vars.state.lastClickedTrackRow.parentElement === row.parentElement) {
              const siblings = Array.from(row.parentElement.querySelectorAll('.track-row'));
              const idxA = siblings.indexOf(app.vars.state.lastClickedTrackRow);
              const idxB = siblings.indexOf(row);
              if (idxA !== -1 && idxB !== -1) {
                const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
                for (let i = start; i <= end; i++) {
                  const r = siblings[i];
                  r.classList.add('track-selected');
                  if (r._trackData) app.vars.state.selectedTracks.set(getTrackSelectionKey(r._trackData), r._trackData);
                }
              }
            } else {
              const key = getTrackSelectionKey(track);
              if (app.vars.state.selectedTracks.has(key)) {
                app.vars.state.selectedTracks.delete(key);
                row.classList.remove('track-selected');
              } else {
                app.vars.state.selectedTracks.set(key, track);
                row.classList.add('track-selected');
              }
            }
            app.vars.state.lastClickedTrackRow = row;
            updateBulkSelectBar();
            return;
          }
          app.vars.state.lastClickedTrackRow = row;
          if (typeof currentCanonicalId === 'function') {
            currentCanonicalId(track, idx);
            row.blur();
            return;
          }
          if (typeof app.fn.autoplayEnabled === 'function' && app.fn.autoplayEnabled() && context === 'history') {
            app.fn.playTrack(track, [track], 0, context);
            row.blur();
            return;
          }
          if (context === 'search') {
            app.vars.state.isRadioQueue = false;
            app.vars.state.queue = [...tracks];
            app.fn.recordSearchTrack(track);
            app.fn.playTrack(track, tracks, idx, 'search');
            row.blur();
            return;
          }
          let clickIndex = idx;
          let currentList = tracks;
          if (context === 'favorites') {
            currentList = tracks || app.fn.sortTracksFor('favorites', app.vars.state.favorites);
            clickIndex = (currentList && currentList[idx] && app.fn.isSameTrack(currentList[idx], track)) ? idx : currentList.findIndex(t => app.fn.isSameTrack(t, track));
          } else if (context === 'playlist') {
            if (!currentList) {
              const pl = app.vars.state.playlists.find(p => p.id === app.vars.state.currentPlaylistId);
              if (pl && pl.tracks) currentList = app.fn.sortTracksFor('playlist', pl.tracks, pl.id);
            }
            clickIndex = (currentList && currentList[idx] && app.fn.isSameTrack(currentList[idx], track)) ? idx : (currentList ? currentList.findIndex(t => app.fn.isSameTrack(t, track)) : idx);
          } else if (context === 'artist') {
            const artistTracks = (app.vars.state.currentArtistData && app.vars.state.currentArtistData.tracks) || tracks;
            if (artistTracks) {
              currentList = artistTracks;
              clickIndex = (artistTracks[idx] && app.fn.isSameTrack(artistTracks[idx], track)) ? idx : artistTracks.findIndex(t => app.fn.isSameTrack(t, track));
            }
          } else if (context === 'queue') {
            app.vars.state.queueIndex = idx;
            if (typeof app.fn.recordPlayedIndex === 'function') app.fn.recordPlayedIndex(idx);
            app.fn.playTrack(app.vars.state.queue[idx]);
            row.blur();
            return;
          }
          app.fn.playTrack(track, currentList, clickIndex >= 0 ? clickIndex : idx, context);
          row.blur();
        });

        const btnShare = row.querySelector('.btn-row-share');
        if (btnShare) {
          btnShare.addEventListener('click', (e) => {
            e.stopPropagation();
            app.fn.executeCopyShareLink(track);
          });
        }

        const btnFav = row.querySelector('.btn-row-fav');
        if (btnFav) {
          btnFav.addEventListener('click', (e) => {
            e.stopPropagation();
            app.fn.toggleFavoriteTrack(track, row);
            const favSetNow = typeof app.fn.getFavoriteCanonicalSet === 'function' ? app.fn.getFavoriteCanonicalSet() : null;
            const isFavNow = favSetNow ? favSetNow.has(canonicalId) : app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track));
            row.classList.toggle('is-fav', isFavNow);
            const svg = btnFav.querySelector('svg');
            if (svg) svg.setAttribute('fill', isFavNow ? 'currentColor' : 'none');
          });
        }

        const btnArt = row.querySelector('.btn-row-art');
        if (btnArt) {
          btnArt.addEventListener('click', (e) => {
            e.stopPropagation();
            app.fn.openTrackArtModal(track, btnArt);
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
          btnAddPl.title = typeof app.fn.t === 'function' ? app.fn.t('Add to playlist') : 'Add to playlist';
          btnAddPl.addEventListener('click', (e) => {
            e.stopPropagation();
            app.fn.openAddToPlaylistModal(track);
          });
        }

        const btnRemPl = row.querySelector('.btn-row-remove-playlist');
        if (btnRemPl) {
          btnRemPl.addEventListener('click', (e) => {
            e.stopPropagation();
            app.fn.removeTrackFromCurrentPlaylist(track.id, row);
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
            app.fn.removeTrackFromQueue(Number.isNaN(targetIdx) ? idx : targetIdx, row);
          });
        }

        app.fn.bindTrackHoverTip(row, track);
        row.addEventListener('contextmenu', (e) => {
          const currentIndex = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : idx;
          openTrackContextMenu(e, track, { row, index: Number.isNaN(currentIndex) ? idx : currentIndex });
        });
        }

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

function cacheTrackRowRefs(row) {
  if (row._vRefs) return row._vRefs;
  const refs = {
    numEl: row.querySelector('.track-num-text'),
    thumbWrap: row.querySelector('.track-row-thumb-wrap'),
    thumbImg: row.querySelector('.track-row-thumb'),
    titleWrap: row.querySelector('.track-row-title'),
    titleTextEl: row.querySelector('.track-title-text'),
    artistWrap: row.querySelector('.track-row-artist-wrap'),
    artistEl: row.querySelector('.track-row-artist'),
    albumEl: row.querySelector('.track-row-col-album'),
    playsEl: row.querySelector('.track-row-col-plays'),
    dateEl: row.querySelector('.track-row-col-date'),
    durEl: row.querySelector('.track-row-duration'),
    favSvg: row.querySelector('.btn-row-fav svg')
  };
  row._vRefs = refs;
  return refs;
}

function updateTrackRowInPlace(row, track, idx, currentCanonicalId, context, tracks, favSet) {
  if (!row || !track) return;
  if (track.artist) track.artist = stripYoutubeTopic(track.artist);
  app.fn.applyTrackRenames(track);

  const refs = cacheTrackRowRefs(row);
  row._trackData = track;
  row._trackContext = context;
  row._trackList = tracks;

  const selKey = getTrackSelectionKey(track);
  const isSelected = Boolean(app.vars.state.selectedTracks && app.vars.state.selectedTracks.has(selKey));
  if (row.classList.contains('track-selected') !== isSelected) {
    row.classList.toggle('track-selected', isSelected);
  }

  const canonicalId = app.fn.getTrackCanonicalId(track);
  if (row.dataset.canonicalId !== canonicalId) row.dataset.canonicalId = canonicalId;
  const idxStr = String(idx);
  if (row.dataset.trackIndex !== idxStr) row.dataset.trackIndex = idxStr;
  const tid = track.id || '';
  if (row.dataset.trackId !== tid) row.dataset.trackId = tid;
  const titleStr = track.title || 'untitled';
  if (row.dataset.trackTitle !== titleStr) row.dataset.trackTitle = titleStr;
  const artistStr = track.artist || '';
  if (row.dataset.trackArtist !== artistStr) row.dataset.trackArtist = artistStr;

  let isPlaying = false;
  if (currentCanonicalId && canonicalId === currentCanonicalId) {
    if (app.vars.state.currentTrackContext === context && app.vars.state.currentTrackIndexInContext >= 0) {
      isPlaying = app.vars.state.currentTrackIndexInContext === idx;
    } else {
      isPlaying = true;
    }
  }
  if (row.classList.contains('playing') !== isPlaying) {
    row.classList.toggle('playing', isPlaying);
  }
  if (isPlaying) _playingRowElements.add(row);
  else _playingRowElements.delete(row);

  const isFav = favSet ? favSet.has(canonicalId) : app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track));
  if (row.classList.contains('is-fav') !== isFav) {
    row.classList.toggle('is-fav', isFav);
    if (refs.favSvg) refs.favSvg.setAttribute('fill', isFav ? 'currentColor' : 'none');
  }

  const numStr = String(idx + 1);
  if (refs.numEl && refs.numEl.textContent !== numStr) refs.numEl.textContent = numStr;
  if (refs.titleTextEl && refs.titleTextEl.textContent !== titleStr) refs.titleTextEl.textContent = titleStr;

  if (refs.artistEl && row._vLastArtist !== artistStr) {
    row._vLastArtist = artistStr;
    const isLocal = Boolean(track.platform === 'local' || track.source === 'local' || String(track.id || '').startsWith('local_') || String(track.url || '').startsWith('file:'));
    const singleSpan = refs.artistEl.childElementCount === 1 ? refs.artistEl.firstElementChild : null;
    const hasMultiSep = /[,;&\/+]|\b(?:feat|ft|featuring|with|vs)\b/i.test(artistStr);
    if (!hasMultiSep && singleSpan && singleSpan.classList.contains('artist-link-part') && singleSpan.classList.contains('is-local-artist') === isLocal) {
      const displayArtist = artistStr || 'Unknown artist';
      singleSpan.textContent = displayArtist;
      if (!isLocal) singleSpan.dataset.artist = displayArtist;
    } else {
      renderClickableArtists(refs.artistEl, artistStr, track, true);
    }
  }

  if (refs.thumbWrap) {
    const rowThumb = app.fn.getTrackThumbUrl(track) || '';
    if (row._vThumb !== rowThumb) {
      row._vThumb = rowThumb;
      if (rowThumb) {
        if (!refs.thumbImg) {
          const img = document.createElement('img');
          img.className = 'track-row-thumb';
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          img.onerror = function() { this.style.display = 'none'; };
          refs.thumbWrap.appendChild(img);
          refs.thumbImg = img;
        }
        refs.thumbImg.style.display = '';
        refs.thumbImg.src = rowThumb;
      } else if (refs.thumbImg) {
        refs.thumbImg.style.display = 'none';
      }
    }
  }

  if (refs.albumEl) {
    const albumStr = track.album || '';
    if (refs.albumEl.textContent !== albumStr) {
      refs.albumEl.textContent = albumStr;
      refs.albumEl.title = albumStr;
    }
  }
  if (refs.playsEl) {
    let playsStr = track.listenersText || track.playsText || '';
    if (!playsStr) {
      const direct = Number(track.playCount || track.plays || 0);
      if (direct > 0) playsStr = direct.toLocaleString('en-US');
      else if (track.listeners) playsStr = Number(track.listeners).toLocaleString('en-US');
    }
    if (refs.playsEl.textContent !== playsStr) refs.playsEl.textContent = playsStr;
  }
  if (refs.dateEl && (context === 'favorites' || context === 'playlist')) {
    const dateStr = formatTrackAddedDateFast(track.addedAt);
    if (refs.dateEl.textContent !== dateStr) refs.dateEl.textContent = dateStr;
  }
  if (refs.durEl) {
    const durStr = app.fn.formatDuration(track.duration);
    if (refs.durEl.textContent !== durStr) refs.durEl.textContent = durStr;
  }
}

function renderTracks(container, tracks, context = 'search') {
    if (!container) return;
    ensureTrackContainerDelegated(container);
    container._virtualTracks = tracks;
    container._virtualContext = context;
    const renderToken = (container._chunkRenderToken || 0) + 1;
    container._chunkRenderToken = renderToken;
    if (container._chunkRenderRaf) {
      cancelAnimationFrame(container._chunkRenderRaf);
      container._chunkRenderRaf = 0;
    }

    const scrollParent = app.vars.el.mainContent || document.querySelector('.main-content');
    if (container._vScrollHandler && scrollParent) {
      scrollParent.removeEventListener('scroll', container._vScrollHandler);
      container._vScrollHandler = null;
    }
    if (container._vResizeHandler) {
      window.removeEventListener('resize', container._vResizeHandler);
      container._vResizeHandler = null;
    }
    if (container._vResizeObserver) {
      container._vResizeObserver.disconnect();
      container._vResizeObserver = null;
    }
    if (container._vScrollRaf) {
      cancelAnimationFrame(container._vScrollRaf);
      container._vScrollRaf = 0;
    }
    container._virtualMounted = null;

    container.innerHTML = '';
    container.style.paddingTop = '0px';
    container.style.paddingBottom = '0px';
    container.style.height = '';
    container.style.position = '';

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

    const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
    const favSet = typeof app.fn.getFavoriteCanonicalSet === 'function' ? app.fn.getFavoriteCanonicalSet() : null;
    const VIRTUAL_THRESHOLD = 70;

    if (!scrollParent || tracks.length <= VIRTUAL_THRESHOLD) {
      const fragment = document.createDocumentFragment();
      for (let idx = 0; idx < tracks.length; idx++) {
        const row = createTrackRow(tracks[idx], idx, currentCanonicalId, context, tracks, container, favSet);
        if (idx < 20) row.style.setProperty('--row-idx', String(idx));
        else row.classList.add('no-row-anim');
        fragment.appendChild(row);
      }
      container.appendChild(fragment);
      highlightPlayingRow();
      return;
    }

    // Windowed virtual scroller with fixed-height container, GPU-translated window,
    // and in-place DOM row recycling (zero innerHTML / DOM churn / container reflow on scroll).
    const savedRowH = parseInt(localStorage.getItem('ailu_track_row_height') || '64', 10);
    let rowStride = (savedRowH && Number.isFinite(savedRowH) ? savedRowH : 64) + 4;
    const OVERSCAN = 6;
    const viewportHInit = scrollParent.clientHeight || 800;
    const poolSize = Math.min(tracks.length, Math.max(24, Math.ceil(viewportHInit / rowStride) + OVERSCAN * 2));

    container.style.position = 'relative';

    const spacer = document.createElement('div');
    spacer.className = 'vlist-spacer';
    spacer.setAttribute('aria-hidden', 'true');
    spacer.style.cssText = `width:100%;height:${tracks.length * rowStride}px;pointer-events:none;flex-shrink:0;`;

    const windowEl = document.createElement('div');
    windowEl.className = 'vlist-window';
    windowEl.style.cssText = 'position:absolute;top:0;left:0;right:0;display:flex;flex-direction:column;gap:4px;contain:layout style;will-change:transform;';

    const pool = [];
    const initFrag = document.createDocumentFragment();
    for (let s = 0; s < poolSize; s++) {
      const row = createTrackRow(tracks[s], s, currentCanonicalId, context, tracks, container, favSet);
      if (s < 12) row.style.setProperty('--row-idx', String(s));
      else row.classList.add('no-row-anim');
      row._vThumb = app.fn.getTrackThumbUrl(tracks[s]) || '';
      row._vLastArtist = tracks[s]?.artist || '';
      row._vSlotIdx = s;
      cacheTrackRowRefs(row);
      pool.push(row);
      initFrag.appendChild(row);
    }
    windowEl.appendChild(initFrag);
    container.appendChild(spacer);
    container.appendChild(windowEl);
    highlightPlayingRow();

    let renderedStart = 0;
    let cachedContainerOffset = 0;
    let geometryDirty = true;

    const computeOffsetTopInScroller = () => {
      let top = 0;
      let node = container;
      while (node && node !== scrollParent) {
        top += node.offsetTop || 0;
        node = node.offsetParent;
      }
      if (node === scrollParent) return Math.max(0, Math.round(top));
      return Math.max(0, Math.round(container.offsetTop || 0));
    };

    const measureVirtualGeometry = () => {
      if (container._chunkRenderToken !== renderToken || !container.isConnected) return;
      // Batch all layout reads before any style writes to avoid synchronous reflow thrash.
      const nextOffset = computeOffsetTopInScroller();
      let nextStride = rowStride;
      if (pool.length >= 2) {
        const delta = pool[1].offsetTop - pool[0].offsetTop;
        if (delta >= 36 && delta <= 160) {
          nextStride = delta;
        }
      }
      cachedContainerOffset = nextOffset;
      geometryDirty = false;
      if (nextStride !== rowStride) {
        rowStride = nextStride;
        spacer.style.height = `${tracks.length * rowStride}px`;
      }
    };

    const renderWindow = () => {
      if (container._chunkRenderToken !== renderToken || !container.isConnected) return;
      if (geometryDirty) {
        measureVirtualGeometry();
      }

      const relScrollTop = Math.max(0, scrollParent.scrollTop - cachedContainerOffset);
      const maxStart = Math.max(0, tracks.length - poolSize);
      const startIdx = Math.min(maxStart, Math.max(0, Math.floor(relScrollTop / rowStride) - OVERSCAN));

      if (startIdx === renderedStart) return;
      renderedStart = startIdx;

      windowEl.style.transform = `translate3d(0, ${startIdx * rowStride}px, 0)`;

      const liveCurrentId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
      const liveFavSet = typeof app.fn.getFavoriteCanonicalSet === 'function' ? app.fn.getFavoriteCanonicalSet() : null;

      for (let s = 0; s < pool.length; s++) {
        const row = pool[s];
        const targetIdx = startIdx + s;
        if (targetIdx < tracks.length) {
          if (row.style.display === 'none') row.style.display = '';
          if (!row.classList.contains('no-row-anim')) row.classList.add('no-row-anim');
          if (row._vSlotIdx !== targetIdx) {
            row._vSlotIdx = targetIdx;
            updateTrackRowInPlace(row, tracks[targetIdx], targetIdx, liveCurrentId, context, tracks, liveFavSet);
          }
        } else if (row.style.display !== 'none') {
          row.style.display = 'none';
        }
      }
    };

    const onScroll = () => {
      if (container._vScrollRaf) return;
      container._vScrollRaf = requestAnimationFrame(() => {
        container._vScrollRaf = 0;
        renderWindow();
      });
    };
    const onResize = () => {
      geometryDirty = true;
      onScroll();
    };
    container._vScrollHandler = onScroll;
    container._vResizeHandler = onResize;
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        geometryDirty = true;
      });
      ro.observe(scrollParent);
      container._vResizeObserver = ro;
    }
    scrollParent.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    // Pre-measure once on the next frame so the first scroll frame has zero layout reads.
    requestAnimationFrame(() => {
      measureVirtualGeometry();
    });
  }

function highlightPlayingRow() {
    const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
    for (const r of _playingRowElements) {
      if (!r.isConnected || !currentCanonicalId || r.dataset.canonicalId !== currentCanonicalId) {
        r.classList.remove('playing');
        _playingRowElements.delete(r);
      }
    }

    if (!currentCanonicalId) return;

    try {
      const matches = document.querySelectorAll(`.track-row[data-canonical-id="${CSS.escape(currentCanonicalId)}"]`);
      if (matches.length === 1) {
        matches[0].classList.add('playing');
        _playingRowElements.add(matches[0]);
      } else if (matches.length > 1) {
        const targetIdx = String(app.vars.state.currentTrackIndexInContext);
        const exact = Array.from(matches).find(r => r.dataset.trackIndex === targetIdx);
        const target = exact || matches[0];
        target.classList.add('playing');
        _playingRowElements.add(target);
      }
    } catch (_) {}
  }

function formatCount(num) {
    if (!num || isNaN(num) || num <= 0) return '';
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    try {
      if (!_compactNumberFormatter || _compactNumberFormatterLang !== lang) {
        _compactNumberFormatterLang = lang;
        _compactNumberFormatter = new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 });
      }
      return _compactNumberFormatter.format(num);
    } catch (e) {
      if (num >= 1000000) {
        const v = (num / 1000000).toFixed(1);
        return (v.endsWith('.0') ? v.slice(0, -2) : v) + 'M';
      }
      if (num >= 1000) return Math.round(num / 1000) + 'K';
      return String(num);
    }
  }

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

function renderClickableArtists(container, rawArtist, hintTrack = null, skipListeners = false) {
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
      if (!skipListeners) {
        span.addEventListener('click', (e) => {
          e.stopPropagation();
          if (tok.value && tok.value.toLowerCase() !== 'unknown artist') {
            if (app.vars.el.tvKaraoke && !app.vars.el.tvKaraoke.classList.contains('hidden') && typeof app.fn.closeTvKaraoke === 'function') app.fn.closeTvKaraoke();
            app.fn.openArtistProfile(tok.value, hintTrack || app.vars.state.currentTrack);
          }
        });
      }
      container.appendChild(span);
    }
  });
}

function isArtistFollowed(artistName) {
    if (!artistName) return false;
    const lower = artistName.trim().toLowerCase();
    const favs = app.fn.safeArray('ailu_favorite_artists');
    return favs.some(x => (typeof x === 'string' ? x : x.name || '').toLowerCase().trim() === lower);
  }

function getFavoriteArtistsList() {
    const favsRaw = app.fn.safeArray('ailu_favorite_artists');
    if (!favsRaw || favsRaw.length === 0) return [];

    const unfollowedList = app.fn.safeArray('ailu_unfollowed_artists');
    const unfollowed = new Set(unfollowedList.map(a => (typeof a === 'string' ? a : a.name || '').toLowerCase().trim()));
    const metaCache = app.fn.safeJson('ailu_artist_meta_cache', {});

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

export function register() {
  app.fn.openPlaylistInAppMenu = openPlaylistInAppMenu;
  app.fn.openAlbumInAppMenu = openAlbumInAppMenu;
  app.fn.getTopMoment = getTopMoment;
  app.fn.removeTopMoment = removeTopMoment;
  app.fn.updateTopMomentPin = updateTopMomentPin;
  app.fn.openTrackContextMenu = openTrackContextMenu;
  app.fn.getLocalTracksArray = getLocalTracksArray;
  app.fn.saveLocalTracks = saveLocalTracks;
  app.fn.clearTrackSelection = clearTrackSelection;
  app.fn.prefetchArtistPlayCounts = prefetchArtistPlayCounts;
  app.fn.createTrackRow = createTrackRow;
  app.fn.renderTracks = renderTracks;
  app.fn.highlightPlayingRow = highlightPlayingRow;
  app.fn.formatCount = formatCount;
  app.fn.splitArtistTokens = splitArtistTokens;
  app.fn.renderClickableArtists = renderClickableArtists;
  app.fn.isArtistFollowed = isArtistFollowed;
  app.fn.getFavoriteArtistsList = getFavoriteArtistsList;
}

export async function init() {
window.openPlaylistInAppMenu = openPlaylistInAppMenu;
window.openAlbumInAppMenu = openAlbumInAppMenu;
window.addEventListener('contextmenu', (ev) => {
    if (app.vars.ctxMenuEl && app.vars.ctxMenuEl.classList.contains('open')) {
      ev.preventDefault();
      ev.stopPropagation();
      app.fn.closeTrackContextMenu();
      return;
    }
  }, true);
window.openTrackContextMenu = openTrackContextMenu;
const playbarLeftEl = document.querySelector('#playbar .playbar-left') || document.querySelector('.playbar-left');
if (playbarLeftEl) {
    playbarLeftEl.addEventListener('contextmenu', (e) => {
      if (app.vars.state.currentTrack) {
        openTrackContextMenu(e, app.vars.state.currentTrack, { row: playbarLeftEl, index: app.vars.state.queueIndex });
      }
    });
  }
window.getTrackSelectionKey = getTrackSelectionKey;
window.getLocalTracksArray = getLocalTracksArray;
window.saveLocalTracks = saveLocalTracks;
window.removeTracksFromLocalLibrary = removeTracksFromLocalLibrary;
window.getActiveViewTracksArray = getActiveViewTracksArray;
window.clearTrackSelection = clearTrackSelection;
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
      if (!app.vars.state.selectedTracks) app.vars.state.selectedTracks = new Map();

      const allSelected = activeTracks.every(t => {
        const k = getTrackSelectionKey(t);
        return k && app.vars.state.selectedTracks.has(k);
      });

      if (allSelected) {
        clearTrackSelection();
      } else {
        activeTracks.forEach(t => {
          const k = getTrackSelectionKey(t);
          if (k) app.vars.state.selectedTracks.set(k, t);
        });
        document.querySelectorAll('.track-row').forEach(row => {
          if (row._trackData) {
            const k = getTrackSelectionKey(row._trackData);
            if (app.vars.state.selectedTracks.has(k)) {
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
      if (!app.vars.state.selectedTracks || app.vars.state.selectedTracks.size === 0) return;
      const selected = Array.from(app.vars.state.selectedTracks.values());
      app.fn.openAddToPlaylistModal(selected);
    });
  }
const btnBulkAddFav = document.getElementById('btn-bulk-add-fav');
if (btnBulkAddFav) {
    btnBulkAddFav.addEventListener('click', () => {
      if (!app.vars.state.selectedTracks || app.vars.state.selectedTracks.size === 0) return;
      const selected = Array.from(app.vars.state.selectedTracks.values());
      let added = 0;
      selected.forEach(track => {
        if (!app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track))) {
          app.vars.state.favorites.unshift(app.fn.stampAddedAt(track));
          added++;
        }
      });
      localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
      app.fn.updateFavoritesBadge();
      app.fn.updateFavoriteIcon();
      if (app.vars.state.currentView === 'favorites') {
        selected.slice().reverse().forEach(t => app.fn.animateAddFavoriteTrackRow(t));
      }
      document.querySelectorAll('.track-row.track-selected .btn-row-fav svg').forEach(svg => {
        svg.setAttribute('fill', 'currentColor');
      });
      app.vars.showToast(typeof app.fn.t === 'function' ? app.fn.t(`Added ${selected.length} tracks to favorites`) : `Added ${selected.length} tracks to favorites`, 'success');
      clearTrackSelection();
    });
  }
const btnBulkRemove = document.getElementById('btn-bulk-remove');
if (btnBulkRemove) {
    btnBulkRemove.addEventListener('click', () => {
      if (!app.vars.state.selectedTracks || app.vars.state.selectedTracks.size === 0) return;
      const selected = Array.from(app.vars.state.selectedTracks.values());
      if (app.vars.state.currentView === 'local') {
        removeTracksFromLocalLibrary(Array.from(app.vars.state.selectedTracks.values()));
        app.vars.state.selectedTracks.clear();
        if (document.body) document.body.classList.remove('track-selection-mode');
        const bulkBar = document.getElementById('bulk-select-bar');
        if (bulkBar) bulkBar.classList.add('hidden');
        clearTrackSelection();
        app.vars.showToast('Removed from Local Files');
        return;
      }
      if (app.vars.state.currentView === 'playlist-detail') {
        const pl = app.vars.state.playlists.find(p => p.id === app.vars.state.currentPlaylistId);
        if (pl && Array.isArray(pl.tracks)) {
          const selKeys = new Set(Array.from(app.vars.state.selectedTracks.keys()));
          pl.tracks = pl.tracks.filter(t => !selKeys.has(getTrackSelectionKey(t)));
          localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
          app.fn.renderPlaylistsList();
          if (app.vars.el.playlistTracksList) {
            app.vars.el.playlistTracksList.querySelectorAll('.track-row.track-selected').forEach(r => {
              r.classList.add('track-row-removing');
            });
            setTimeout(() => {
              app.vars.el.playlistTracksList.querySelectorAll('.track-row.track-row-removing').forEach(r => r.remove());
              let idx = 1;
              app.vars.el.playlistTracksList.querySelectorAll('.track-row .track-row-num').forEach(numEl => {
                numEl.textContent = String(idx++);
              });
              if (pl.tracks.length === 0) {
                app.vars.el.playlistTracksList.innerHTML = '<div class="empty-hint">This playlist is empty</div>';
              }
            }, 260);
          } else {
            app.fn.openPlaylistDetail(app.vars.state.currentPlaylistId);
          }
          app.vars.showToast(`Removed ${selected.length} track${selected.length === 1 ? '' : 's'}`);
        }
      } else if (app.vars.state.currentView === 'queue') {
        const selKeys = new Set(Array.from(app.vars.state.selectedTracks.keys()));
        const removedIndices = [];
        app.vars.state.queue.forEach((track, index) => {
          if (selKeys.has(getTrackSelectionKey(track))) removedIndices.push(index);
        });
        app.fn.removeQueueTracks(removedIndices);
        app.vars.showToast(`Removed tracks from queue`);
      }
      clearTrackSelection();
    });
  }
const btnBulkClear = document.getElementById('btn-bulk-clear');
if (btnBulkClear) {
    btnBulkClear.addEventListener('click', clearTrackSelection);
  }
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && app.vars.state.selectedTracks && app.vars.state.selectedTracks.size > 0) {
      clearTrackSelection();
    }
  });
  app.vars.globalPlayCountCache = window.globalPlayCountCache || new Map();
window.globalPlayCountCache = app.vars.globalPlayCountCache;
  _pendingPlayCountRequests = new Set();
  _addedDateFormatter = typeof Intl !== 'undefined' && Intl.DateTimeFormat
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
  _addedDateCache = new Map();
  app.vars.artistBioCache = new Map();
  MULTI_ARTIST_EXCEPTIONS = new Set([
  'simon & garfunkel', 'hall & oates', 'brooks & dunn', 'tegan and sara',
  'earth, wind & fire', 'crosby, stills & nash', 'crosby, stills, nash & young',
  'mumford & sons', 'florence + the machine', 'florence & the machine',
  'belle & sebastian', 'belle and sebastian', 'emerson, lake & palmer',
  'kc & the sunshine band', 'kool & the gang', 'sly & the family stone',
  'echo & the bunnymen', 'coheed and cambria', 'angus & julia stone',
  'above & beyond', 'chase & status', 'gnarls barkley',
  'twenty one pilots', 'ac/dc', 't.a.t.u.', 'tylerthecreator', 'tyler, the creator'
]);
  FEAT_BRACKET_RE = new RegExp('\\s*[\\(\\[]\\s*(?:feat\\.?|ft\\.?|featuring|prod\\.?\\s*by)\\s+([^\\)\\]]+)[\\)\\]]', 'gi');
  ARTIST_SEP_RE = new RegExp('(\\s+(?:feat\\.?|ft\\.?|featuring|with|vs\\.?|\\u00d7|x)\\s+|\\s*(?:&|,|;|\\/|\\+)\\s*)', 'gi');
  app.vars.favArtistsCurrentList = [];
}
