// app-part-23.js - Ailu renderer application

      draggedItem = item;
      startX = e.clientX;
      startY = e.clientY;
      lastClientY = e.clientY;
      activePointerId = e.pointerId;
      isDragging = false;

      pressTimer = setTimeout(() => {
        startDrag();
      }, 250);

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    };

    const updateTarget = () => {
      if (!draggedItem || itemMetrics.length <= 1) return;
      itemMetrics.forEach(metric => {
        metric.top = metric.startTop - (scrollParent.scrollTop - startScrollTop);
      });
      const currentCenter = draggedItem.getBoundingClientRect().top + draggedHeight / 2;
      let newTarget = 0;
      for (let i = 0; i < itemMetrics.length; i++) {
        const metric = itemMetrics[i];
        if (currentCenter > metric.top + metric.height / 2) newTarget = i;
      }
      newTarget = Math.max(0, Math.min(newTarget, itemMetrics.length - 1));
      if (newTarget === targetIndex) return;
      targetIndex = newTarget;
      const shiftDistance = itemMetrics.length > 1 && Math.abs(itemMetrics[1].top - itemMetrics[0].top) > 0
        ? Math.abs(itemMetrics[1].top - itemMetrics[0].top)
        : draggedHeight;

      itemMetrics.forEach(metric => {
        if (metric.el === draggedItem) return;
        if (startIndex < targetIndex && metric.index > startIndex && metric.index <= targetIndex) {
          metric.el.style.setProperty('transform', `translate3d(0, -${shiftDistance}px, 0)`, 'important');
          metric.el.style.transition = 'transform 180ms cubic-bezier(0.2, 0, 0, 1)';
        } else if (startIndex > targetIndex && metric.index >= targetIndex && metric.index < startIndex) {
          metric.el.style.setProperty('transform', `translate3d(0, ${shiftDistance}px, 0)`, 'important');
          metric.el.style.transition = 'transform 180ms cubic-bezier(0.2, 0, 0, 1)';
        } else {
          metric.el.style.removeProperty('transform');
          metric.el.style.transition = 'transform 180ms cubic-bezier(0.2, 0, 0, 1)';
        }
      });
    };

    const onPointerMove = (e) => {
      if (!draggedItem) return;

      if (!isDragging) {
        const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (dist > 7) {
          clearTimeout(pressTimer);
          startDrag();
        } else {
          return;
        }
      }

      lastClientY = e.clientY;
      const scrollDelta = scrollParent ? (scrollParent.scrollTop - startScrollTop) : 0;
      const currentDy = (e.clientY - startY) + scrollDelta;
      draggedDy = currentDy;

      if (scrollParent) {
        const scRect = scrollParent.getBoundingClientRect();
        clearInterval(autoScrollTimer);
        if (e.clientY < scRect.top + 40) {
          autoScrollTimer = setInterval(() => {
            const prev = scrollParent.scrollTop;
            scrollParent.scrollTop -= 8;
            if (scrollParent.scrollTop !== prev) {
              const sDelta = scrollParent.scrollTop - startScrollTop;
              const curDy = (lastClientY - startY) + sDelta;
              draggedDy = curDy;
              draggedItem.style.setProperty('transform', `translate3d(0, ${curDy}px, 0) scale(1.02)`, 'important');
              updateTarget();
            }
          }, 16);
        } else if (e.clientY > scRect.bottom - 40) {
          autoScrollTimer = setInterval(() => {
            const prev = scrollParent.scrollTop;
            scrollParent.scrollTop += 8;
            if (scrollParent.scrollTop !== prev) {
              const sDelta = scrollParent.scrollTop - startScrollTop;
              const curDy = (lastClientY - startY) + sDelta;
              draggedDy = curDy;
              draggedItem.style.setProperty('transform', `translate3d(0, ${curDy}px, 0) scale(1.02)`, 'important');
              updateTarget();
            }
          }, 16);
        }
      }

      draggedItem.style.setProperty('transform', `translate3d(0, ${currentDy}px, 0) scale(1.02)`, 'important');
      updateTarget();
    };

    const onPointerUp = () => {
      clearTimeout(pressTimer);
      clearInterval(autoScrollTimer);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      if (!draggedItem) return;

      const item = draggedItem;
      const currentActiveId = activePointerId;
      draggedItem = null;
      activePointerId = null;

      try {
        if (currentActiveId !== null && item.hasPointerCapture && item.hasPointerCapture(currentActiveId)) {
          item.releasePointerCapture(currentActiveId);
        }
      } catch (e) {}

      if (isDragging) {
        let targetSlotDy = 0;
        if (targetIndex >= 0 && targetIndex < itemMetrics.length && targetIndex !== startIndex) {
          const currentTop = item.getBoundingClientRect().top - draggedDy;
          targetSlotDy = itemMetrics[targetIndex].top - currentTop;
        }

        item.style.transition = 'transform 160ms cubic-bezier(0.2, 0, 0, 1)';
        item.style.setProperty('transform', `translate3d(0, ${targetSlotDy}px, 0) scale(1)`, 'important');

        setTimeout(() => {
          if (targetIndex !== startIndex && targetIndex >= 0 && targetIndex < items.length) {
            const targetItem = items[targetIndex];
            if (targetIndex > startIndex) {
              targetItem.after(item);
            } else {
              targetItem.before(item);
            }
          }

          item.classList.remove('is-dragging');
          item.style.removeProperty('transform');
          item.style.transition = '';
          item.style.willChange = '';

          items.forEach(el => {
            el.style.removeProperty('transform');
            el.style.transition = '';
          });

          container.style.userSelect = '';
          container.classList.add('no-enter-anim');

          container.querySelectorAll('.track-row').forEach((r, i) => {
            r.dataset.trackIndex = String(i);
            const num = r.querySelector('.track-num-text') || r.querySelector('.track-row-index');
            if (num) num.textContent = String(i + 1);
          });

          if (startIndex !== -1 && targetIndex !== -1 && startIndex !== targetIndex) {
            setOrder(startIndex, targetIndex);
          }

          container._isDraggingReorder = false;
          setTimeout(() => { suppressClick = false; }, 80);
        }, 160);
      } else {
        suppressClick = false;
      }
    };

    container.addEventListener('pointerdown', onPointerDown);
  }

  initListReordering({
    container: el.playlistsList,
    itemSelector: '.playlist-item',
    setOrder: (fromIdx, toIdx) => {
      const [moved] = state.playlists.splice(fromIdx, 1);
      state.playlists.splice(toIdx, 0, moved);
      localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
    }
  });

  initListReordering({
    container: el.presetsContainer,
    itemSelector: '.preset-chip',
    canDragItem: (chip) => chip.dataset.isCustom === 'true',
    setOrder: (fromIdx, toIdx) => {
      const [moved] = state.customPresets.splice(fromIdx, 1);
      state.customPresets.splice(toIdx, 0, moved);
      localStorage.setItem('devsize_custom_presets', JSON.stringify(state.customPresets));
    }
  });

  enableTrackSort({
    container: el.favoritesTracksList,
    isFilterActive: () => Boolean(el.favoritesSearchInput && el.favoritesSearchInput.value.trim()),
    onReorder: (fromIdx, toIdx) => {
      if (el.favoritesSort && el.favoritesSort.value !== 'manual') {
        el.favoritesSort.value = 'manual';
        setTrackSortMode('favorites', 'manual');
        const favLabel = document.getElementById('favorites-sort-label');
        if (favLabel) favLabel.textContent = 'Manual order';
        const favMenu = document.getElementById('favorites-sort-menu');
        if (favMenu) {
          favMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
            opt.classList.toggle('selected', opt.dataset.value === 'manual');
          });
        }
      }
      const savedScroll = el.mainContent ? el.mainContent.scrollTop : 0;
      const displayed = Array.isArray(el.favoritesTracksList._virtualTracks) ? el.favoritesTracksList._virtualTracks : state.favorites;
      const [moved] = displayed.splice(fromIdx, 1);
      displayed.splice(toIdx, 0, moved);
      state.favorites = displayed.slice();
      localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
      el.favoritesTracksList._lastStartIndex = -1;
      el.favoritesTracksList._lastEndIndex = -1;
      if (el.favoritesSubtitle) {
        const totalSec = (state.favorites || []).reduce((acc, t) => acc + (t.duration || 0), 0);
        const totalMin = Math.round(totalSec / 60);
        const hrs = Math.floor(totalSec / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const totalDurStr = totalSec > 0 ? (hrs > 0 ? `, ${hrs} hr ${mins} min` : `, ${totalMin || 1} min`) : '';
        const userNick = localStorage.getItem('ailu_user_nickname') || 'User';
        el.favoritesSubtitle.textContent = `${userNick} • ${state.favorites.length} songs${totalDurStr}`;
      }
      if (el.mainContent) el.mainContent.scrollTop = savedScroll;
    }
  });

  enableTrackSort({
    container: el.playlistTracksList,
    isFilterActive: () => Boolean(el.playlistSearchInput && el.playlistSearchInput.value.trim()),
    onReorder: (fromIdx, toIdx) => {
      if (el.playlistSort && el.playlistSort.value !== 'manual') {
        el.playlistSort.value = 'manual';
        setTrackSortMode('playlist', 'manual');
        const plLabel = document.getElementById('playlist-sort-label');
        if (plLabel) plLabel.textContent = 'Manual order';
        const plMenu = document.getElementById('playlist-sort-menu');
        if (plMenu) {
          plMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
            opt.classList.toggle('selected', opt.dataset.value === 'manual');
          });
        }
      }
      const savedScroll = el.mainContent ? el.mainContent.scrollTop : 0;
      const pl = state.currentPlaylist || (state.playlists || []).find(p => p.id === state.currentPlaylistId);
      if (pl && pl.tracks) {
        const displayed = Array.isArray(el.playlistTracksList._virtualTracks) ? el.playlistTracksList._virtualTracks : pl.tracks;
        const [moved] = displayed.splice(fromIdx, 1);
        displayed.splice(toIdx, 0, moved);
        pl.tracks = displayed.slice();
        localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
        el.playlistTracksList._lastStartIndex = -1;
        el.playlistTracksList._lastEndIndex = -1;
      }
      if (el.mainContent) el.mainContent.scrollTop = savedScroll;
    }
  });

  function createPlaylist(name, initialTracks = [], cover = '', extra = {}) {
    if (!name || !name.trim()) return;
    const newPl = {
      id: 'pl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: name.trim(),
      tracks: Array.isArray(initialTracks)
        ? initialTracks.map(t => (t && typeof t.addedAt === 'number') ? t : stampAddedAt(t))
        : [],
      ...(extra && typeof extra === 'object' ? extra : {})
    };
    if (cover && typeof cover === 'string' && cover.trim()) {
      newPl.cover = cover.trim();
    }
    if ((newPl.importedPlatform || newPl.syncPlatform) && !newPl.importedAt) {
      newPl.importedAt = Date.now();
    }
    state.playlists.push(newPl);
    localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
    renderPlaylistsList();
    if (!extra || !extra.skipOpen) {
      openPlaylistDetail(newPl.id);
    }
    if (typeof hydrateMissingPlaylistCovers === 'function') {
      hydrateMissingPlaylistCovers(newPl);
    }
    return newPl;
  }

  function formatRelativeTime(ts) {
    const lang = (localStorage.getItem('ailu_ui_lang') || localStorage.getItem('ailu_lang') || 'en').toLowerCase();
    if (!ts || typeof ts !== 'number' || isNaN(ts)) {
      if (lang === 'ru') return 'только что';
      if (lang === 'uk') return 'щойно';
      return 'just now';
    }
    const diffSec = Math.floor((Date.now() - ts) / 1000);
    if (diffSec < 60) {
      if (lang === 'ru') return 'только что';
      if (lang === 'uk') return 'щойно';
      return 'just now';
    }
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) {
      if (lang === 'ru') return `${diffMin} мин. назад`;
      if (lang === 'uk') return `${diffMin} хв. тому`;
      return `${diffMin} min ago`;
    }
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) {
      if (lang === 'ru') return `${diffHr} ч. назад`;
      if (lang === 'uk') return `${diffHr} год. тому`;
      return `${diffHr} h ago`;
    }
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays < 30) {
      if (lang === 'ru') return `${diffDays} дн. назад`;
      if (lang === 'uk') return `${diffDays} дн. тому`;
      return `${diffDays} d ago`;
    }
    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths < 12) {
      if (lang === 'ru') return `${diffMonths} мес. назад`;
      if (lang === 'uk') return `${diffMonths} міс. тому`;
      return `${diffMonths} mo ago`;
    }
    const diffYears = Math.floor(diffMonths / 12);
    if (lang === 'ru') return `${diffYears} г. назад`;
    if (lang === 'uk') return `${diffYears} р. тому`;
    return `${diffYears} y ago`;
  }

  function getPlaylistImportInfo(pl) {
    if (!pl || typeof pl !== 'object') return null;

    let platform = pl.importedPlatform || pl.importPlatform;
    const syncPlatform = pl.syncPlatform ? String(pl.syncPlatform).toLowerCase() : '';
    const syncUrl = String(pl.syncUrl || pl.sourceUrl || '').toLowerCase();

    if (!platform && syncPlatform) {
      platform = syncPlatform;
    }

    if (!platform && syncUrl) {
      if (syncUrl.includes('spotify.com')) platform = 'spotify';
      else if (syncUrl.includes('apple.com') || syncUrl.includes('itunes.apple.com')) platform = 'apple';
      else if (syncUrl.includes('music.yandex') || syncUrl.includes('yandex.')) platform = 'yandex';
      else if (syncUrl.includes('vk.com')) platform = 'vk';
      else if (syncUrl.includes('soundcloud.com')) platform = 'soundcloud';
      else if (syncUrl.includes('music.youtube.com')) platform = 'ytmusic';
      else if (syncUrl.includes('youtube.com') || syncUrl.includes('youtu.be')) platform = 'youtube';
      else if (syncUrl.includes('tiktok.com')) platform = 'tiktok';
      else if (syncUrl.includes('deezer.com')) platform = 'deezer';
    }

    if (!platform && pl.importedFrom) {
      platform = pl.importedFrom;
    }

    if (!platform && typeof pl.name === 'string') {
      const lowerName = pl.name.toLowerCase().trim();
      if (lowerName === 'spotify playlist' || lowerName.includes('spotify import')) platform = 'spotify';
      else if (lowerName === 'apple music playlist' || lowerName.includes('apple music')) platform = 'apple';
      else if (lowerName === 'yandex music playlist' || lowerName.includes('yandex music')) platform = 'yandex';
      else if (lowerName === 'vk music' || lowerName.includes('vk import')) platform = 'vk';
      else if (lowerName === 'tiktok track') platform = 'tiktok';
      else if (lowerName === 'imported playlist') platform = 'file';
    }

    if (!platform && pl.isImported) {
      platform = 'file';
    }

    if (!platform) return null;

    platform = String(platform).toLowerCase().trim();
    if (platform === 'applemusic') platform = 'apple';
    if (platform === 'yandexmusic') platform = 'yandex';
    if (platform === 'vkmusic') platform = 'vk';

    let rawTs = pl.importedAt ?? pl.lastSyncedAt ?? pl.createdAt;
    if (!rawTs && Array.isArray(pl.tracks) && pl.tracks[0] && typeof pl.tracks[0].addedAt === 'number') {
      rawTs = pl.tracks[0].addedAt;
    }
    let importedAt = Date.now();
    if (typeof rawTs === 'number' && !isNaN(rawTs) && rawTs > 0) {
      importedAt = rawTs;
    } else if (typeof rawTs === 'string' && rawTs.trim()) {
      const parsed = new Date(rawTs).getTime();
      if (!isNaN(parsed) && parsed > 0) importedAt = parsed;
    }

    return {
      platform,
      importedAt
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
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-import?url=${encodeURIComponent(pl.syncUrl)}`, { headers: typeof spotifyHeaders !== 'undefined' ? spotifyHeaders : {} });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks)) {
          return;
        }
        rawTracks = data.tracks;
        remoteName = data.name || '';
        remoteCover = data.cover || '';
      } else {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/playlist-import?url=${encodeURIComponent(pl.syncUrl)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data || !data.success || !Array.isArray(data.tracks)) {
          return;
        }
        rawTracks = data.tracks;
        remoteName = data.name || '';
        remoteCover = data.cover || '';
      }

      const foundTracks = await matchSpotifyTracks(rawTracks, remoteName || pl.name, null, { playlistCover: remoteCover || pl.cover || '', silent: true });
      if (!Array.isArray(foundTracks)) return;

      const existingMap = new Map();
      for (const tr of (pl.tracks || [])) {
        const key = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(tr) : '') || `${(tr.artist || '').trim().toLowerCase()} - ${(tr.title || '').trim().toLowerCase()}`;
        if (key) existingMap.set(key, tr);
      }

      const mergedTracks = foundTracks.map(tr => {
        const key = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(tr) : '') || `${(tr.artist || '').trim().toLowerCase()} - ${(tr.title || '').trim().toLowerCase()}`;
        const old = existingMap.get(key);
        if (old) {
          return { ...tr, addedAt: old.addedAt || tr.addedAt || Date.now() };
        }
        return stampAddedAt(tr);
      });

      pl.tracks = mergedTracks;
      pl.lastSyncedAt = Date.now();
      pl.updatedAt = Date.now();
      if (!pl.cover && remoteCover) pl.cover = remoteCover;

      localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
      renderPlaylistsList();
      if (state.currentView === 'playlist-detail' && state.currentPlaylistId === pl.id) {
        openPlaylistDetail(pl.id);
      }
      if (typeof hydrateMissingPlaylistCovers === 'function') {
        hydrateMissingPlaylistCovers(pl);
      }
    } catch (err) {
      console.warn('[SyncPlaylist] error:', err);
    }
  }

  
  setInterval(async () => {
    try {
      const playlistsToSync = (state.playlists || []).filter(p => p && p.syncEnabled && p.syncUrl);
      for (const pl of playlistsToSync) {
        if (!pl.lastSyncedAt || (Date.now() - pl.lastSyncedAt > 15 * 60 * 1000)) {
          await syncPlaylistTracks(pl, false);
        }
      }
    } catch (_) {}
  }, 5 * 60 * 1000);

  var playlistRecsCache = playlistRecsCache || new Map();

  function updatePlaylistTracksUpper(pl) {
    if (!pl) return;
    const query = el.playlistSearchInput ? el.playlistSearchInput.value.trim().toLowerCase() : '';
    let filtered = pl.tracks;
    if (query) {
      filtered = pl.tracks.filter(t =>
        (t.title && t.title.toLowerCase().includes(query)) ||
        (t.artist && t.artist.toLowerCase().includes(query))
      );
    }
    filtered = sortTracksFor('playlist', filtered, pl.id);
    const totalSec = (pl.tracks || []).reduce((acc, t) => acc + (t.duration || 0), 0);
    const durStr = totalSec > 0 ? ` • ${formatPlaylistDuration(totalSec)}` : '';
    if (el.playlistDetailCount) {
      el.playlistDetailCount.textContent = (query ? `${filtered.length} of ${pl.tracks.length} tracks` : `${pl.tracks.length} tracks`) + durStr;
    }
    if (el.playlistTracksList) renderTracks(el.playlistTracksList, filtered, 'playlist');
    if (typeof prefetchVisibleTracks === 'function' && Array.isArray(filtered) && filtered.length > 0) {
      prefetchVisibleTracks(filtered);
    }
    renderPlaylistsList();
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

    const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
    recs.forEach((track, idx) => {
      const row = createTrackRow(track, idx, currentCanonicalId, 'playlist-rec', recs, listEl);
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
          const stamped = typeof stampAddedAt === 'function' ? stampAddedAt(track) : { ...track, addedAt: Date.now() };
          if (!Array.isArray(pl.tracks)) pl.tracks = [];
          pl.tracks.push(stamped);
          try {
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
          } catch (_) {}

          const cached = playlistRecsCache.get(pl.id);
          if (Array.isArray(cached)) {
            const cIdx = cached.findIndex(t => (t.id && t.id === track.id) || (typeof isSameTrack === 'function' && isSameTrack(t, track)));
            if (cIdx !== -1) cached.splice(cIdx, 1);
          }

          row.remove();
          if (listEl.querySelectorAll('.track-row').length === 0 && sec) {
            sec.classList.add('hidden');
          }

          if (state.currentView === 'playlist-detail' && state.currentPlaylistId === pl.id) {
            animateAddPlaylistTrackRows([stamped], pl);
            renderPlaylistsList();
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
    if (!forceRefresh && playlistRecsCache.has(pl.id)) {
      renderPlaylistRecsRows(playlistRecsCache.get(pl.id) || [], pl, listEl, sec);
      return;
    }

    const rawSeeds = [...pl.tracks.slice(0, 3), ...pl.tracks.slice(-3)];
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
      ids: pl.tracks.map(t => t && t.id).filter(Boolean),
      keys: pl.tracks.map(t => t && (typeof getTrackNormalizedKey === 'function' ? getTrackNormalizedKey(t.artist, t.title) : `${t.artist} - ${t.title}`)).filter(Boolean)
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
        const existingIds = new Set(pl.tracks.map(t => t && t.id).filter(Boolean));
        const existingCanon = new Set(pl.tracks.map(t => t && (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : t.id)).filter(Boolean));
        const existingKeys = new Set(pl.tracks.map(t => t && (typeof getTrackNormalizedKey === 'function' ? getTrackNormalizedKey(t.artist, t.title) : '')).filter(Boolean));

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
      console.error('Failed to fetch playlist recommendations', err);
    }

    playlistRecsCache.set(pl.id, recs);
    if (state.currentPlaylistId === pl.id) {
      renderPlaylistRecsRows(recs, pl, listEl, sec);
    }
  }

  function updatePlaylistTitleFit() {
    const titleEl = el.playlistDetailTitle || document.getElementById('playlist-detail-title');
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
  window.addEventListener('resize', () => {
    if (state.currentView === 'playlist-detail') {
      updatePlaylistTitleFit();
    }
  });

  function openPlaylistDetail(playlistId) {
    const pl = state.playlists.find(p => p.id === playlistId);
    if (!pl) return;
    state.currentPlaylistId = playlistId;
    state.currentPlaylist = pl;
    pl.lastOpenedAt = Date.now();
    if (Array.isArray(pl.tracks)) {
      pl.tracks.forEach(t => { if (t && t._unavailNotice && !t.isUnavailable) delete t._unavailNotice; });
    }
    if (el.playlistDetailTitle) {
      el.playlistDetailTitle.textContent = pl.name || 'Untitled';
      el.playlistDetailTitle.contentEditable = 'false';
      el.playlistDetailTitle.classList.remove('playlist-inline-editable', 'is-editing');
      updatePlaylistTitleFit();
      const editBtn = el.btnEditPlaylistTitle || document.getElementById('btn-edit-playlist-title');
      if (editBtn) {
        editBtn.onclick = (e) => {
          e.stopPropagation();
          el.playlistDetailTitle.contentEditable = 'plaintext-only';
          el.playlistDetailTitle.classList.add('playlist-inline-editable', 'is-editing');
          el.playlistDetailTitle.focus();
          try {
            const range = document.createRange();
            range.selectNodeContents(el.playlistDetailTitle);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch (_) {}
        };
      }
      el.playlistDetailTitle.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          el.playlistDetailTitle.blur();
        }
      };
      el.playlistDetailTitle.onblur = () => {
        const newName = el.playlistDetailTitle.textContent.trim() || pl.name || 'Untitled';
        if (pl.name !== newName) {
          pl.name = newName;
          localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
          renderPlaylistsList();
        }
        el.playlistDetailTitle.textContent = pl.name;
        el.playlistDetailTitle.contentEditable = 'false';
        el.playlistDetailTitle.classList.remove('playlist-inline-editable', 'is-editing');
        updatePlaylistTitleFit();
      };
    }

    if (el.playlistDetailTitle) {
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
              <span class="sync-tip-head">${typeof t === 'function' ? escapeHtml(t('Playlist synchronization')) : 'Playlist synchronization'}</span>
              <span class="sync-tip-body" id="sync-tip-time"></span>
              <span class="sync-tip-cta">${typeof t === 'function' ? escapeHtml(t('Click to sync now')) : 'Click to sync now'}</span>
            </span>
          `;
          el.playlistDetailTitle.parentNode.insertBefore(syncWrap, el.playlistDetailTitle.nextSibling);
        }
        const timeAgoStr = typeof formatRelativeTime === 'function' ? formatRelativeTime(pl.lastSyncedAt || Date.now()) : 'just now';
        const syncTipTime = syncWrap.querySelector('#sync-tip-time');
        const lastSyncLabel = typeof t === 'function' ? t('Last synchronization') : 'Last synchronization';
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
