// app-part-18.js - Ailu renderer application
    }
    const targetPlat = (state.platform === 'soundcloud' || state.platform === 'youtube') ? state.platform : 'ytmusic';
    const platLabel = targetPlat === 'soundcloud' ? 'SoundCloud' : (targetPlat === 'youtube' ? 'YouTube' : 'YouTube Music');
    const isLocalTrackItem = (tr) => {
      if (!tr) return true;
      if (tr.platform === 'local' || tr.source === 'local' || tr.isLocal) return true;
      if (String(tr.id || '').startsWith('local_')) return true;
      if (String(tr.url || '').startsWith('file:')) return true;
      if (tr.path || tr.filePath) return true;
      if (typeof isStaticTikTokTrack === 'function' && isStaticTikTokTrack(tr)) return true;
      return false;
    };
    const streamingTracks = tracksList.filter(tr => !isLocalTrackItem(tr));
    if (streamingTracks.length === 0) {
      showToast(t('No streaming tracks to re-search (local files are ignored)'), 'info');
      return;
    }

    const total = streamingTracks.length;
    let done = 0;
    let updated = 0;
    showImportSpinnerToast(`${t('Re-searching streaming tracks')} (${platLabel})... (0/${total})`);

    await pool(streamingTracks, 3, async (tr) => {
      try {
        const q = `${tr.artist ? tr.artist + ' - ' : ''}${tr.title || ''}`.trim() || tr.searchQuery || '';
        if (!q) return;
        const prevId = tr.resolvedYtId || tr._sourceMeta?.id || tr.id || '';
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/search?q=${encodeURIComponent(q)}&platform=${encodeURIComponent(targetPlat)}&limit=5`).catch(() => null);
        if (!res || !res.ok) return;
        const data = await res.json().catch(() => null);
        const candidates = (data && Array.isArray(data.tracks)) ? data.tracks : [];
        const best = pickBestMatch(tr, candidates) || candidates[0];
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
          if (typeof cachedTrackIds !== 'undefined' && cachedTrackIds instanceof Set) {
            cachedTrackIds.delete(prevId);
            cachedTrackIds.delete(cleanTrackId(prevId));
          }
          await fetch(`http://127.0.0.1:${state.serverPort}/api/offline-delete?id=${encodeURIComponent(prevId)}&title=${encodeURIComponent(tr.title || '')}&artist=${encodeURIComponent(tr.artist || '')}`, { method: 'POST' }).catch(() => {});
        }

        tr.id = String(best.id);
        tr.platform = targetPlat;
        tr.url = best.url || (targetPlat !== 'soundcloud' ? `https://www.youtube.com/watch?v=${best.id}` : '');
        tr.searchQuery = q;
        if (best.duration > 0) tr.duration = best.duration;
        if (best.thumbnail && (!getTrackArt(tr)?.cover)) {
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
        await fetch(`http://127.0.0.1:${state.serverPort}/api/save-track-source`, {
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
        showImportSpinnerToast(`${t('Re-searching streaming tracks')} (${platLabel})... (${done}/${total})`);
      }
    });

    dismissImportSpinnerToast();
    if (typeof onSave === 'function') onSave();
    showToast(`${t('Updated')} ${updated}/${total} (${platLabel})`, 'success');
  }
  window.rescanTracksToCurrentPlatform = rescanTracksToCurrentPlatform;

  function openPlaylistInAppMenu(e, plId) {
    const targetPlId = plId || state.currentPlaylistId;
    if (!targetPlId) return;
    const pinned = isPlaylistPinned(targetPlId);
    const items = [
      {
        id: 'pin-sidebar',
        active: pinned,
        label: pinned ? 'Unpin from sidebar' : 'Pin to sidebar',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="' + (pinned ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
        action: () => togglePinPlaylist(targetPlId)
      },
      {
        id: 'rescan-source',
        label: 'Re-search streaming tracks',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6"/><path d="M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>',
        action: () => {
          const pl = (state.playlists || []).find(p => p.id === targetPlId);
          if (!pl || !Array.isArray(pl.tracks)) return;
          rescanTracksToCurrentPlatform(pl.tracks, pl.name || 'Playlist', () => {
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            renderPlaylistsList();
            if (state.currentView === 'playlist-detail' && state.currentPlaylistId === pl.id) {
              openPlaylistDetail(pl.id);
            }
          });
        }
      },
      {
        id: 'download',
        label: 'Download all',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        action: () => triggerPlaylistMenuAction('download', targetPlId)
      },
      {
        id: 'export',
        label: 'Export as JSON',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
        action: () => triggerPlaylistMenuAction('export', targetPlId)
      },
      { divider: true },
      {
        id: 'delete',
        label: 'Delete playlist',
        danger: true,
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
        action: () => triggerPlaylistMenuAction('delete', targetPlId)
      }
    ];
    showInAppContextMenu(e, items);
  }
  window.openPlaylistInAppMenu = openPlaylistInAppMenu;

  function openAlbumInAppMenu(e, albumObj) {
    const curAlbum = albumObj || state.currentAlbum;
    if (!curAlbum) return;
    const items = [
      {
        id: 'download',
        label: 'Download all',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        action: () => openDownloadAllModal({ name: curAlbum.title || 'Album', tracks: curAlbum._tracks || [] })
      },
      {
        id: 'add-to-playlist',
        label: 'Add all to playlist',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
        action: () => openAddToPlaylistModal(curAlbum._tracks || [])
      }
    ];
    showInAppContextMenu(e, items);
  }
  window.openAlbumInAppMenu = openAlbumInAppMenu;

  window.addEventListener('contextmenu', (ev) => {
    if (ctxMenuEl && ctxMenuEl.classList.contains('open')) {
      ev.preventDefault();
      ev.stopPropagation();
      closeTrackContextMenu();
      return;
    }
  }, true);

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
    if (typeof cachedTrackIds !== 'undefined' && cachedTrackIds instanceof Set) {
      if (track.id) cachedTrackIds.delete(track.id);
      if (prevId) cachedTrackIds.delete(prevId);
    }

    await fetch(`http://127.0.0.1:${state.serverPort}/api/offline-delete?id=${encodeURIComponent(prevId || track.id || '')}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`, { method: 'POST' }).catch(() => {});

    showToast(typeof t === 'function' ? t('Searching new audio source...') : 'Searching new audio source...');

    try {
      const q = `${track.artist ? track.artist + ' - ' : ''}${track.title || ''}`.trim();
      const platforms = track.fromGenius
        ? ['soundcloud', 'ytmusic', 'youtube']
        : ['ytmusic', 'soundcloud', 'youtube'];

      let chosen = null;
      for (const plat of platforms) {
        const sRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/search?q=${encodeURIComponent(q)}&platform=${plat}&limit=15`).catch(() => null);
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
        await fetch(`http://127.0.0.1:${state.serverPort}/api/save-track-source`, {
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
        showToast(`${typeof t === 'function' ? t('Audio source updated!') : 'Audio source updated!'} (${chosen.platform === 'soundcloud' ? 'SoundCloud' : 'YouTube'}: ${chosen.title || ''})`);
        if (state.currentTrack && isSameTrack(state.currentTrack, track)) {
          playTrack(track, state.queue, state.queueIndex, state.currentTrackContext);
        }
      } else {
        showToast(typeof t === 'function' ? t('No alternative audio source found') : 'No alternative audio source found', 'warn');
      }
    } catch (err) {
      showToast((typeof t === 'function' ? t('Failed to search new audio source') : 'Failed to search new audio source') + ': ' + err.message, 'error');
    }
  }

  function getTopMomentsMap() {
    if (typeof getMemoizedJsonObj === 'function') {
      return getMemoizedJsonObj('ailu_top_moments');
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
    const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(track) : '') || track.id;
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
    const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(track) : '') || track.id;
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
    const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(track) : '') || track.id;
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
    const track = state.currentTrack;
    if (!track) return;
    const momentTime = getTopMoment(track);
    const dur = getReliableTrackDuration();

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

      pin.title = `${typeof t === 'function' ? t('Top moment') : 'Top moment'}: ${formatDuration(momentTime)} (click to jump, right click to remove)`;

      pin.onclick = (e) => {
        e.stopPropagation();
        if (el.nativeAudio && Number.isFinite(momentTime)) {
          el.nativeAudio.currentTime = momentTime;
          updateMediaPositionState();
        }
      };
      pin.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        removeTopMoment(track);
        showToast(typeof t === 'function' ? t('Top moment removed') : 'Top moment removed');
      };
    });
  }

  function openTrackContextMenu(e, track, options = {}) {
    if (ctxMenuEl && ctxMenuEl.classList.contains('open')) {
      closeTrackContextMenu();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (!track) return;
    const capturedCurTime = (typeof options.timestamp === 'number' && Number.isFinite(options.timestamp))
      ? options.timestamp
      : ((state.currentTrack && isSameTrack(state.currentTrack, track) && el.nativeAudio) ? el.nativeAudio.currentTime : 0);
    ctxMenuOpenedAt = performance.now();
    setCtxTipCount(3);
    if (tgTipEl) tgTipEl.classList.remove('visible');

    ensureContextMenu();

    const isFav = typeof isTrackFavorited === 'function'
      ? isTrackFavorited(track)
      : state.favorites.some(f => (f.id && f.id === track.id) || (f.title === track.title && f.artist === track.artist));

    const ANIMATED_IMAGES_SVG = '<svg viewBox="0 -960 960 960" fill="currentColor"><path d="m460-380 280-180-280-180v360ZM320-240q-33 0-56.5-23.5T240-320v-480q0-33 23.5-56.5T320-880h480q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H320Zm0-80h480v-480H320v480ZM160-80q-33 0-56.5-23.5T80-160v-560h80v560h560v80H160Zm160-720v480-480Z"/></svg>';

    const items = [
      {
        id: 'fav',
        active: isFav,
        label: isFav ? 'Remove from Favorites' : 'Favorite',
        icon: isFav
          ? '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
        action: () => {
          const favBtn = options.row ? options.row.querySelector('.btn-fav, .btn-fav-track, .btn-row-fav') : null;
          if (favBtn) favBtn.click();
          else if (typeof toggleFavoriteTrack === 'function') toggleFavoriteTrack(track, options.row);
          else if (typeof toggleFavorite === 'function') toggleFavorite(track, options.row);
        }
      },
      {
        id: 'playlist',
        label: 'Add to playlist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
        action: () => {
          if (typeof openAddToPlaylistModal === 'function') openAddToPlaylistModal(track);
        }
      },
      {
        id: 'queue',
        label: 'Add to queue',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="16" y2="18"/><polygon points="3 6 3 10 6 8 3 6"/><line x1="19" y1="15" x2="19" y2="21"/><line x1="16" y1="18" x2="22" y2="18"/></svg>',
        action: () => addTrackToQueue(track)
      },
      {
        id: 'add-sidebar-lib',
        active: isTrackInSidebarLibrary(track),
        label: isTrackInSidebarLibrary(track) ? 'Remove from library' : 'Add to library',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
        action: () => toggleTrackInSidebarLibrary(track)
      },
      {
        id: 'pin-sidebar',
        active: isTrackPinnedToSidebar(track),
        label: isTrackPinnedToSidebar(track) ? 'Unpin from sidebar' : 'Pin to sidebar',
        icon: '<svg viewBox="0 0 24 24" fill="' + (isTrackPinnedToSidebar(track) ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
        action: () => togglePinTrackToSidebar(track)
      },
      ...(currentPinScope() ? [{
        id: 'pin',
        active: isTrackPinned(track),
        label: isTrackPinned(track) ? 'Unpin' : 'Pin to top',
        icon: '<svg viewBox="0 0 24 24" fill="' + (isTrackPinned(track) ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 3h6l-1 7 3 3v2H7v-2l3-3-1-7z"/></svg>',
        action: () => togglePinTrack(track)
      }] : []),
      ...(track && track.artist && track.platform !== 'local' && !String(track.id || '').startsWith('local_') ? [{
        id: 'go-to-artist',
        label: 'Go to artist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        action: () => {
          if (typeof openArtistProfile === 'function') openArtistProfile(track.artist, track);
        }
      }] : []),
      ...(track && (track.album || track.albumTitle || track.album_id || track.albumId) ? [{
        id: 'go-to-album',
        label: 'Go to album',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>',
        action: () => {
          if (typeof openTrackAlbum === 'function') openTrackAlbum(track, track.album || track.albumTitle);
          else if (typeof openAlbum === 'function') openAlbum({ id: track.albumId || track.album_id, title: track.album || track.albumTitle, artist: track.artist });
        }
      }] : []),
      {
        id: 'share',
        label: 'Share link',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
        action: () => {
          if (typeof executeCopyShareLink === 'function') executeCopyShareLink(track);
        }
      },
      {
        id: 'download',
        label: 'Download',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        action: () => {
          if (typeof openDownloadModalForTrack === 'function') openDownloadModalForTrack(track);
          else {
            const dlBtn = options.row ? options.row.querySelector('.btn-download, [title*="Download"]') : null;
            if (dlBtn) dlBtn.click();
          }
        }
      },
      {
        id: 'banner',
        label: 'Change banner',
        icon: ANIMATED_IMAGES_SVG,
        action: () => {
          if (typeof openTrackArtModal === 'function') openTrackArtModal(track);
        }
      },
      {
        id: 'rename',
        label: 'Rename track',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
        action: () => {
          if (typeof openRenameTrackModal === 'function') openRenameTrackModal(track);
          else if (el.renameTrackModal) {
            state.renamingTrack = track;
            if (el.renameTitleInput) el.renameTitleInput.value = track.title || '';
            if (el.renameArtistInput) el.renameArtistInput.value = track.artist || '';
            openModal(el.renameTrackModal);
          }
        }
      },
      ...(track && track.platform !== 'local' ? [(() => {
        const isNonSearchTrack = true;
        const origTitle = track._sourceMeta?.title || track.title || '';
        const origThumb = track._sourceMeta?.thumbnail || (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(track) : (track.thumbnail || track.cover || ''));
        const srcPlatInfo = getTrackPlatformInfo({
          platform: track._sourceMeta?.platform || track.platform || state.platform || 'ytmusic',
          url: track._sourceMeta?.url || track.url || '',
          id: track._sourceMeta?.id || track.id || ''
        });
        const iconSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>';
        
        return {
          id: 'reset-audio-source',
          label: 'Reset audio source',
          icon: iconSvg,
          isNonSearchTrack,
          origTitle,
          origThumb,
          sourcePlatformSvg: srcPlatInfo.svg,
          sourcePlatformName: srcPlatInfo.name,
          action: () => {
            resetTrackAudioSource(track);
          }
        };
      })()] : []),
      {
        id: 'top-moment',
        label: (track && getTopMoment(track) !== null)
          ? (typeof t === 'function' ? t('Remove top moment') : 'Remove top moment')
          : `${typeof t === 'function' ? t('Set top moment here') : 'Set top moment here'} (${formatDuration(capturedCurTime)})`,
        icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
        action: () => {
          if (!track) return;
          if (getTopMoment(track) !== null) {
            removeTopMoment(track);
            showToast(typeof t === 'function' ? t('Top moment removed') : 'Top moment removed');
          } else {
            setTopMoment(track, capturedCurTime);
            showToast((typeof t === 'function' ? t('Top moment set at') : 'Top moment set at') + ' ' + formatDuration(capturedCurTime));
          }
        }
      }
    ];

    if (state.currentView === 'playlist-detail' && state.currentPlaylist) {
      items.push({ divider: true });
      items.push({
        id: 'remove-pl',
        danger: true,
        label: 'Remove from playlist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
        action: () => {
          const targetTrack = track || options.track;
          const targetId = targetTrack ? (targetTrack.id || targetTrack._id || (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(targetTrack) : null)) : null;
          const targetRow = options.row || null;
          const targetIdx = typeof options.index === 'number' ? options.index : -1;
          const delBtn = options.row ? options.row.querySelector('.btn-delete, .btn-remove, .btn-row-remove-playlist') : null;
          if (delBtn) {
            delBtn.click();
          } else if (targetId) {
            removeTrackFromCurrentPlaylist(targetId, targetRow, targetIdx);
          }
        }
      });
    } else if (state.currentView === 'queue' && typeof options.index === 'number') {
      items.push({ divider: true });
      items.push({
        id: 'remove-q',
        danger: true,
        label: 'Remove from queue',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        action: () => {
          removeTrackFromQueue(options.index, options.row);
        }
      });
    } else if (state.currentView === 'local') {
      items.push({ divider: true });
      items.push({
        id: 'remove-local',
        danger: true,
        label: 'Remove from Ailu',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
        action: () => {
          removeTracksFromLocalLibrary([track]);
        }
      });
    }

    items.push({ divider: true });
    const trackBlocked = isTrackBlocked(track);
    items.push({
      id: 'block-track',
      danger: true,
      label: trackBlocked ? 'Unblock track' : 'Block track',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
      action: () => {
        toggleBlockTrack(track);
      }
    });
    if (track.artist) {
      const artistBlocked = isArtistBlocked(track.artist);
      items.push({
        id: 'block-artist',
        danger: true,
        label: artistBlocked ? 'Unblock artist' : 'Block artist',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="18" y1="8" x2="23" y2="13"/><line x1="23" y1="8" x2="18" y2="13"/></svg>',
        action: () => {
          toggleBlockArtist(track.artist);
        }
      });
    }

    ctxMenuEl.innerHTML = '';
    items.forEach((it) => {
      if (it.divider) {
        const div = document.createElement('div');
        div.className = 'ailu-ctx-divider';
        ctxMenuEl.appendChild(div);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ailu-ctx-item' + (it.active ? ' is-active' : '') + (it.danger ? ' danger' : '');
      const lbl = typeof t === 'function' ? t(it.label) : it.label;
      if (it.id === 'reset-audio-source' && it.isNonSearchTrack) {
        btn.innerHTML = `
          ${it.origThumb ? `<img class="ailu-ctx-thumb" src="${escapeHtml(it.origThumb)}" alt="" style="width: 32px !important; height: 32px !important; min-width: 32px !important; min-height: 32px !important; border-radius: 4px !important; object-fit: cover !important; flex-shrink: 0 !important; display: block !important; margin-right: 6px;" onerror="this.style.display='none'">` : it.icon}
          <div style="display:flex;flex-direction:column;align-items:flex-start;overflow:hidden;text-align:left;line-height:1.2;flex:1;min-width:0;">
            <span>${escapeHtml(lbl)}</span>
            <small style="display:inline-flex;align-items:center;gap:4px;font-size:10px;opacity:0.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px;">
              <span class="ailu-ctx-source-icon" title="${escapeHtml(it.sourcePlatformName || '')}" style="display:inline-flex;align-items:center;width:13px;height:13px;flex-shrink:0;">${it.sourcePlatformSvg || ''}</span>
              <span class="ailu-ctx-subtitle" style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(it.origTitle || '')}</span>
            </small>
          </div>
        `;
        if (!track._sourceMeta) {
          fetch(`http://127.0.0.1:${state.serverPort}/api/search?q=${encodeURIComponent((track.artist || '') + ' - ' + (track.title || ''))}&platform=${track.platform || 'ytmusic'}&limit=1`)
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
                if (subTxt && track._sourceMeta.title) {
                  subTxt.textContent = track._sourceMeta.title;
                }
                if (srcIconEl) {
                  const pInfo = getTrackPlatformInfo(track._sourceMeta);
                  srcIconEl.innerHTML = pInfo.svg;
                  srcIconEl.title = pInfo.name;
                }
              }
            }).catch(() => {});
        }
      } else {
        btn.innerHTML = `${it.icon}<span>${escapeHtml(lbl)}</span>`;
      }
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        closeTrackContextMenu();
        it.action();
      });
      ctxMenuEl.appendChild(btn);
    });

    ctxMenuEl.classList.remove('open');
    ctxMenuEl.style.left = '0px';
    ctxMenuEl.style.top = '0px';
    const rect = ctxMenuEl.getBoundingClientRect();
    const posX = (e.clientX + rect.width + 12 > window.innerWidth) ? (e.clientX - rect.width) : e.clientX;
    const posY = (e.clientY + rect.height + 12 > window.innerHeight) ? (e.clientY - rect.height) : e.clientY;
    ctxMenuEl.style.left = `${Math.max(8, posX)}px`;
    ctxMenuEl.style.top = `${Math.max(8, posY)}px`;
    requestAnimationFrame(() => {
      if (ctxMenuEl) ctxMenuEl.classList.add('open');
    });
  }
  window.openTrackContextMenu = openTrackContextMenu;

  const playbarLeftEl = document.querySelector('#playbar .playbar-left') || document.querySelector('.playbar-left');
  if (playbarLeftEl) {
    playbarLeftEl.addEventListener('contextmenu', (e) => {
      if (state.currentTrack) {
        openTrackContextMenu(e, state.currentTrack, { row: playbarLeftEl, index: state.queueIndex });
      }
    });
  }

  function getTrackSelectionKey(t) {
    if (!t) return '';
    return String(t.path || t.id || ((t.artist || '') + '::' + (t.title || ''))).trim();
  }
  window.getTrackSelectionKey = getTrackSelectionKey;

  function getLocalTracksArray() {
    if (Array.isArray(state.localTracks) && state.localTracks.length > 0) return state.localTracks;
    if (Array.isArray(state.localFiles) && state.localFiles.length > 0) return state.localFiles;
    return state.localTracks || state.localFiles || [];
  }
  window.getLocalTracksArray = getLocalTracksArray;

  function saveLocalTracks() {
    try {
      const updated = state.localTracks || state.localFiles || [];
      const serialized = JSON.stringify(updated);
      localStorage.setItem('devsize_local_tracks', serialized);
      localStorage.setItem('ailu_local_tracks', serialized);
      localStorage.setItem('devsize_local_files', serialized);
      localStorage.setItem('ailu_local_files', serialized);
    } catch (_) {}
  }
  window.saveLocalTracks = saveLocalTracks;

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

    if (Array.isArray(state.localTracks)) {
      state.localTracks = state.localTracks.filter(shouldKeep);
    }
    if (Array.isArray(state.localFiles)) {
      state.localFiles = state.localFiles.filter(shouldKeep);
    }
    const updated = state.localTracks || state.localFiles || [];

    fetch('http://127.0.0.1:' + state.serverPort + '/api/library-remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: tracksToRemove.map(t => t?.id).filter(Boolean), clearAll: (state.localFiles || []).length === 0 }) }).catch(() => {});

    try {
      const removedBlacklist = safeJson('ailu_removed_local_paths', []);
      const mergedBlacklist = Array.from(new Set([...removedBlacklist, ...pathsToRemove, ...idsToRemove]));
      localStorage.setItem('ailu_removed_local_paths', JSON.stringify(mergedBlacklist));
