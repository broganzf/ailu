// app-part-17.js - Ailu renderer application
        if (el.searchClearBtn) el.searchClearBtn.classList.remove('hidden');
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
      label.textContent = typeof t === 'function' ? t(titleText) : titleText;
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
      const resolvedThumb = entry.thumb || (entry.track ? getTrackThumbUrl(entry.track) : '') || (entry.track && entry.track.id && !/^(cand_|dz_|it_|sp_|ym_|lyr_)/i.test(entry.track.id) ? `https://i.ytimg.com/vi/${entry.track.id}/hqdefault.jpg` : '');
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
      const typed = normalizeMatchText(rawVal);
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
        clear.textContent = typeof t === 'function' ? t('Clear') : 'Clear';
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
            thumb: getTrackThumbUrl(tr),
            explicit: !!isTrackExplicit(tr),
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

      const recentMatches = getSearchHistory().filter(e => normalizeMatchText(e.title + ' ' + (e.subtitle || '')).includes(typed)).slice(0, 3);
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
          const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/search/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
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
            if (el.searchClearBtn) el.searchClearBtn.classList.remove('hidden');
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

    input.addEventListener('focus', () => { render(); scheduleSuggestFetch(); });
    input.addEventListener('click', () => { render(); scheduleSuggestFetch(); });
    input.addEventListener('input', () => { render(); scheduleSuggestFetch(); });
    document.addEventListener('pointerdown', (e) => {
      if (!wrapper.contains(e.target)) hide();
    });
  }

  const streamPrefetchQueue = [];
  let streamPrefetchActive = 0;
  const STREAM_PREFETCH_MAX = 2;
  const SEARCH_STREAM_PREFETCH_LIMIT = 4;
  const prefetchedTrackKeys = new Set();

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
    const baseKey = getTrackCanonicalId ? getTrackCanonicalId(track) : (track.id || track.url || (track.artist + '_' + track.title));
    const key = baseKey ? (baseKey + '::' + curQuality) : '';
    const queuedIndex = streamPrefetchQueue.findIndex(job => job.key === key || job.key === baseKey);
    if (queuedIndex < 0) return;
    const [removed] = streamPrefetchQueue.splice(queuedIndex, 1);
    if (removed) prefetchedTrackKeys.delete(removed.key);
  }

  function enqueueStreamPrefetch(track, opts = {}) {
    if (!track || track.platform === 'local' || track.isCached || isStaticTikTokTrack(track)) return;
    if (!track.id && !track.url && !track.title) return;
    const isInteractive = Boolean(opts && opts.interactive);
    if (!isInteractive && state && state.isLoadingTrack) return;
    const curQuality = localStorage.getItem('ailu_audio_quality') || 'medium';
    const isFresh = Boolean(
      track._preloadedStreamUrl &&
      (!track._preloadedStreamQuality || track._preloadedStreamQuality === curQuality) &&
      (!track._preloadedAt || (Date.now() - track._preloadedAt) < 45 * 60 * 1000)
    );
    if (isFresh) {
      if (opts && opts.warmBytes && typeof warmUpNextAudioBuffer === 'function') {
        warmUpNextAudioBuffer(track._preloadedStreamUrl);
      }
      return;
    }
    const baseKey = getTrackCanonicalId ? getTrackCanonicalId(track) : (track.id || track.url || (track.artist + '_' + track.title));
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
        const effPlatform = (state.platform === 'soundcloud' && (!track.url || !track.url.includes('youtube.com')) && !track.platform)
          ? 'soundcloud'
          : (track.platform || state.platform || 'ytmusic');
        const prefetchFlag = isInteractive ? '' : '&prefetch=1';
        const u = `http://127.0.0.1:${state.serverPort}/api/stream-info?url=${encodeURIComponent(track.url || '')}&id=${encodeURIComponent(resolvedId)}&platform=${encodeURIComponent(effPlatform)}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&duration=${encodeURIComponent(track.duration || 0)}&thumbnail=${encodeURIComponent(track.thumbnail || '')}&quality=${qQuality}&q=${qSearch}${isAiluStream}${prefetchFlag}`;
        return fetch(u)
          .then((r) => r.json())
          .then((d) => {
            if (d && d.success && d.streamUrl) {
              track._preloadedStreamUrl = d.streamUrl;
              track._preloadedStreamQuality = quality;
              track._preloadedAt = Date.now();
              if (d.isLocal) track.isCached = true;
              if (d.resolvedId && /^[a-zA-Z0-9_-]{11}$/.test(d.resolvedId) && !isStaticTikTokTrack(track)) {
                track.resolvedYtId = d.resolvedId;
              }
              if (jobObj.warmBytes && typeof warmUpNextAudioBuffer === 'function') {
                warmUpNextAudioBuffer(d.streamUrl);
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
      .filter(track => track && track.platform !== 'local' && !track.isCached && !isStaticTikTokTrack(track))
      .slice(0, SEARCH_STREAM_PREFETCH_LIMIT)
      .forEach((track, idx) => enqueueStreamPrefetch(track, { warmBytes: idx === 0 }));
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
          <div class="section-sub-header"><h3 data-i18n>${typeof t === 'function' ? t('Songs') : 'Songs'}</h3></div>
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
    if (!topThumb || typeof getCoverDominantColors !== 'function') return;
    getCoverDominantColors(topThumb).then((colors) => {
      const currentCard = document.getElementById('search-top-result-card');
      const c1 = colors && colors[0];
      if (currentCard && c1) {
        currentCard.style.background = `radial-gradient(circle at 100% 100%, color-mix(in srgb, ${c1} 38%, var(--md-sys-color-surface-container, #1e1e1e)) 0%, var(--md-sys-color-surface-container, #1e1e1e) 65%)`;
      }
    }).catch(() => {});
  }

  function updateSmartTopResult(searchToken) {
    const ctx = state._activeSearchCtx;
    if (!ctx || ctx.token !== searchToken || state.searchToken !== searchToken) return;
    const topCol = document.getElementById('search-top-result-col');
    if (!topCol) return;

    const q = String(ctx.query || '').trim();
    const fold = window.AiluSearchText && typeof window.AiluSearchText.foldStylizedText === 'function'
      ? window.AiluSearchText.foldStylizedText
      : normalizeMatchText;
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
        <div class="section-sub-header"><h3 data-i18n>${typeof t === 'function' ? t('Top result') : 'Top result'}</h3></div>
        <div class="search-top-result-card" id="search-top-result-card" role="button" tabindex="0">
          ${thumb ? `<img class="search-top-result-cover" src="${escapeHtml(thumb)}" alt="${escapeHtml(topLibPl.name)}" onerror="this.style.display='none'" />` : '<div class="search-top-result-cover"></div>'}
          <span class="search-top-result-title" title="${escapeHtml(topLibPl.name)}">${escapeHtml(topLibPl.name)}</span>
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
          if (pTracks.length > 0) playTrack(pTracks[0], pTracks, 0, 'playlist');
          else openPlaylistDetail(topLibPl.id);
        });
      }
      if (card) card.addEventListener('click', () => openPlaylistDetail(topLibPl.id));
      return;
    }

    if (topArtist && (isExactArtist || isStrongArtistPrefix)) {
      const avatar = topArtist.avatar || (topTrack ? getTrackThumbUrl(topTrack) : '');
      const subMeta = topArtist.subscribers || (topArtist.fans ? `${Number(topArtist.fans).toLocaleString()} listeners` : 'Artist');
      topCol.innerHTML = `
        <div class="section-sub-header"><h3 data-i18n>${typeof t === 'function' ? t('Top result') : 'Top result'}</h3></div>
        <div class="search-top-result-card is-artist" id="search-top-result-card" role="button" tabindex="0">
          ${avatar ? `<img class="search-top-result-cover" src="${escapeHtml(avatar)}" alt="${escapeHtml(topArtist.name)}" onerror="this.style.display='none'" />` : '<div class="search-top-result-cover"></div>'}
          <span class="search-top-result-title" title="${escapeHtml(topArtist.name)}">${escapeHtml(topArtist.name)}${topArtist.isVerified ? VERIFIED_CHECK_SVG : ''}</span>
          <div class="search-top-result-meta">
            <span class="sh-pill-badge">Artist</span>
            <span>${escapeHtml(subMeta)}</span>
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
          if (listToPlay.length > 0) playTrack(listToPlay[0], listToPlay, 0, 'search');
          else openArtistProfile(topArtist.name);
        });
      }
      if (card) {
        card.addEventListener('click', () => {
          recordSearchArtist(topArtist.name, avatar, topArtist.isVerified);
          openArtistProfile(topArtist.name, topTrack || null);
        });
      }
      return;
    }

    if (topAlbum && isExactAlbum) {
      const thumb = topAlbum.cover || '';
      topCol.innerHTML = `
        <div class="section-sub-header"><h3 data-i18n>${typeof t === 'function' ? t('Top result') : 'Top result'}</h3></div>
        <div class="search-top-result-card" id="search-top-result-card" role="button" tabindex="0">
          ${thumb ? `<img class="search-top-result-cover" src="${escapeHtml(thumb)}" alt="${escapeHtml(topAlbum.title)}" onerror="this.style.display='none'" />` : '<div class="search-top-result-cover"></div>'}
          <span class="search-top-result-title" title="${escapeHtml(topAlbum.title)}">${escapeHtml(topAlbum.title)}</span>
          <div class="search-top-result-meta">
            <span class="sh-pill-badge">Album</span>
            <span>${escapeHtml(topAlbum.artist || '')}${topAlbum.year ? ' \u2022 ' + escapeHtml(topAlbum.year) : ''}</span>
          </div>
          <button type="button" class="search-top-result-play-btn" aria-label="Open album">${playSvg}</button>
        </div>
      `;
      applyTopCardAmbientTint(thumb);
      const card = document.getElementById('search-top-result-card');
      if (card) card.addEventListener('click', () => openAlbum(topAlbum));
      return;
    }

    if (!topTrack) {
      topCol.innerHTML = '';
      return;
    }

    const topThumb = getTrackThumbUrl(topTrack);
    const favSet = typeof getFavoriteCanonicalSet === 'function' ? getFavoriteCanonicalSet() : new Set();
    const isLiked = favSet.has(getTrackCanonicalId(topTrack));
    topCol.innerHTML = `
      <div class="section-sub-header">
        <h3 data-i18n>${typeof t === 'function' ? t('Top result') : 'Top result'}</h3>
      </div>
      <div class="search-top-result-card" id="search-top-result-card" role="button" tabindex="0">
        <img class="search-top-result-cover" src="${escapeHtml(topThumb)}" alt="${escapeHtml(topTrack.title || '')}" onerror="this.style.display='none'" />
        <span class="search-top-result-title" title="${escapeHtml(topTrack.title || '')}">${escapeHtml(topTrack.title || 'untitled')}</span>
        <div class="search-top-result-meta">
          ${isLiked ? '<span class="sh-pill-badge">Liked</span>' : ''}
          <span>Song \u2022 ${escapeHtml(topTrack.artist || 'Unknown Artist')}</span>
        </div>
        <button type="button" class="search-top-result-play-btn" aria-label="Play">${playSvg}</button>
      </div>
    `;
    applyTopCardAmbientTint(topThumb);
    const card = document.getElementById('search-top-result-card');
    if (card) {
      card.addEventListener('click', () => {
        const list = tracks.length > 0 ? tracks : [topTrack];
        playTrack(topTrack, list, 0, 'search');
        recordSearchTrack(topTrack);
      });
    }
  }
  window.updateSmartTopResult = updateSmartTopResult;

  function renderLibrarySearchResults(libData, searchToken) {
    if (state.searchToken !== searchToken) return;
    ensureSearchLayoutDOM();
    const container = document.getElementById('search-library-container');
    if (!container) return;
    const playlists = (libData && Array.isArray(libData.playlists)) ? libData.playlists : [];
    const tracks = (libData && Array.isArray(libData.tracks)) ? libData.tracks : [];
    if (playlists.length === 0 && tracks.length === 0) {
      container.innerHTML = '';
      if (typeof applySearchFilter === 'function') applySearchFilter();
      return;
    }

    container.innerHTML = `
      <div class="search-library-section">
        <div class="section-sub-header">
          <h3 data-i18n>${typeof t === 'function' ? t('In your library') : 'In your library'}</h3>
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
            ${pl.cover ? `<img src="${escapeHtml(pl.cover)}" alt="${escapeHtml(pl.name)}" loading="lazy" onerror="this.style.display='none'" />` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'}
          </div>
          <div class="search-lib-pl-meta">
            <span class="search-lib-pl-title">${escapeHtml(pl.name)}</span>
            <span class="search-lib-pl-sub">${pl.trackCount} tracks</span>
          </div>
        `;
        pill.addEventListener('click', () => openPlaylistDetail(pl.id));
        plRow.appendChild(pill);
      });
    }

    const trList = container.querySelector('.search-library-tracks-list');
    if (trList && tracks.length > 0) {
      const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
      const frag = document.createDocumentFragment();
      tracks.slice(0, 6).forEach((tr, idx) => {
        const row = createTrackRow(tr, idx, currentCanonicalId, 'search', tracks, trList);
        frag.appendChild(row);
      });
      trList.appendChild(frag);
    }

    if (typeof applySearchFilter === 'function') applySearchFilter();
  }

  async function fetchArtistsForSearch(query, token) {
    ensureSearchLayoutDOM();
    const container = document.getElementById('search-artists-container');
    if (!container) return;
    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/search/artists?q=${encodeURIComponent(query)}&limit=10`);
      const data = await res.json();
      if (state.searchToken !== token) return;
      const artists = (data && data.success && Array.isArray(data.artists)) ? data.artists : [];
      if (state._activeSearchCtx && state._activeSearchCtx.token === token) {
        state._activeSearchCtx.artists = artists;
        updateSmartTopResult(token);
      }
      if (artists.length === 0) {
        container.innerHTML = '';
        if (typeof applySearchFilter === 'function') applySearchFilter();
        return;
      }
      container.innerHTML = `
        <div class="search-albums-section search-artists-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof t === 'function' ? t('Artists') : 'Artists'}</h3>
          </div>
          <div class="search-albums-row search-artists-shelf">
            ${artists.map((a) => `
              <div class="search-artist-tile" role="button" tabindex="0">
                <div class="search-artist-tile-avatar">
                  ${a.avatar ? `<img src="${escapeHtml(a.avatar)}" alt="${escapeHtml(a.name)}" loading="lazy" onerror="this.style.display='none'" />` : '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}
                </div>
                <span class="search-artist-tile-name" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}${a.isVerified ? VERIFIED_CHECK_SVG : ''}</span>
                <span class="search-artist-tile-sub">${escapeHtml(a.subscribers || 'Artist')}</span>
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
          openArtistProfile(a.name);
        };
        tile.addEventListener('click', open);
        tile.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); open(); } });
      });
      if (typeof applySearchFilter === 'function') applySearchFilter();
    } catch (_) {
      if (state.searchToken === token && container) container.innerHTML = '';
    }
  }

  async function fetchLyricsForSearch(query, token, forceShowEmpty = false) {
    ensureSearchLayoutDOM();
    const container = document.getElementById('search-lyrics-container');
    if (!container) return;
    if (state._activeSearchCtx && state._activeSearchCtx.token === token) {
      state._activeSearchCtx.lyricsFetched = true;
    }
    if (forceShowEmpty) {
      container.innerHTML = '<div class="search-lyrics-loading">Searching lyrics across LRCLIB & Genius…</div>';
    }
    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/search/lyrics?q=${encodeURIComponent(query)}&limit=8`);
      const data = await res.json();
      if (state.searchToken !== token) return;
      const tracks = (data && data.success && Array.isArray(data.tracks)) ? data.tracks : [];
      if (tracks.length === 0) {
        container.innerHTML = forceShowEmpty
          ? '<div class="empty-hint" style="padding:28px 12px;">No matching lyrics found for this phrase.</div>'
          : '';
        if (typeof applySearchFilter === 'function') applySearchFilter();
        return;
      }
      container.innerHTML = `
        <div class="search-lyrics-section">
          <div class="section-sub-header">
            <h3 data-i18n>${typeof t === 'function' ? t('Matched by lyrics') : 'Matched by lyrics'}</h3>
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
              ${thumb ? `<img src="${escapeHtml(thumb)}" alt="" loading="lazy" onerror="this.style.display='none'" />` : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'}
            </div>
            <div class="search-lyric-hit-body">
              <div class="search-lyric-hit-top">
                <span class="search-lyric-hit-title">${escapeHtml(tr.title)}</span>
                <span class="search-lyric-hit-artist">${escapeHtml(tr.artist)}</span>
              </div>
              ${tr.matchedLyric ? `<div class="search-lyric-snippet">“${escapeHtml(tr.matchedLyric)}”</div>` : ''}
            </div>
          `;
          const playHit = () => {
            playTrack(tr, tracks, idx, 'search');
            recordSearchTrack(tr);
          };
          card.addEventListener('click', playHit);
          card.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); playHit(); } });
          listEl.appendChild(card);
        });
      }
      prefetchVisibleTracks(tracks.slice(0, 2));
      if (typeof applySearchFilter === 'function') applySearchFilter();
    } catch (_) {
      if (state.searchToken === token && container) container.innerHTML = '';
    }
  }
  window.fetchLyricsForSearch = fetchLyricsForSearch;

  async function resolveAndOpenMusicUrl(rawUrl, searchToken) {
    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/search/resolve-url?url=${encodeURIComponent(rawUrl)}`);
      const data = await res.json();
      if (state.searchToken !== searchToken) return;
      if (!data || !data.success) {
        if (el.searchTracksList) stopM3SearchLoaderWithError(el.searchTracksList, data?.error || 'Unsupported or unavailable music link');
        return;
      }
      if (data.kind === 'track' && data.track) {
        state.searchResults = [data.track];
        if (state._activeSearchCtx && state._activeSearchCtx.token === searchToken) {
          state._activeSearchCtx.tracks = [data.track];
        }
        renderSpotifySearchResults([data.track], rawUrl, searchToken);
        playTrack(data.track, [data.track], 0, 'search');
        recordSearchTrack(data.track);
        showToast(`Playing "${data.track.title}"`, 'success');
        return;
      }
      if (data.kind === 'album' && data.album) {
        openAlbum(data.album);
        return;
      }
      if (data.kind === 'playlist' && data.playlist) {
        openAlbum(Object.assign({}, data.playlist, { artist: data.playlist.author || 'Playlist', type: 'Playlist' }));
        return;
      }
      if (data.kind === 'playlist_url' && data.url) {
        showToast('Loading playlist link…', 'info');
        const pRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/playlist-import?url=${encodeURIComponent(data.url)}`);
        const pData = await pRes.json();
        if (pData && pData.success && Array.isArray(pData.tracks) && pData.tracks.length > 0) {
          openAlbum({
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
        openArtistProfile(data.artistName);
        return;
      }
    } catch (err) {
      if (state.searchToken === searchToken && el.searchTracksList) {
        stopM3SearchLoaderWithError(el.searchTracksList, err?.message || 'Failed to open music link');
      }
    }
  }

  function renderSpotifySearchResults(tracks, query, searchToken) {
    if (state.searchToken !== searchToken) return;
    const dom = ensureSearchLayoutDOM();
    if (!dom) return;
    if (!Array.isArray(tracks) || tracks.length === 0) {
      const topSongsList = document.getElementById('search-top-songs-list');
      if (topSongsList) topSongsList.innerHTML = '';
      updateSmartTopResult(searchToken);
      if (el.searchTracksList) renderTracks(el.searchTracksList, [], 'search');
      if (typeof applySearchFilter === 'function') applySearchFilter();
      return;
    }

    updateSmartTopResult(searchToken);

    const topSongsList = document.getElementById('search-top-songs-list');
    if (topSongsList) {
      topSongsList.innerHTML = '';
      const top4 = tracks.slice(0, 4);
      const frag = document.createDocumentFragment();
      const currentCanonicalId = state.currentTrack ? (getTrackCanonicalId(state.currentTrack) || state.currentTrack.id) : null;
      top4.forEach((t, i) => {
        const row = createTrackRow(t, i, currentCanonicalId, 'search', tracks, topSongsList);
        frag.appendChild(row);
      });
      topSongsList.appendChild(frag);
    }

    if (el.searchTracksList) {
      const restTracks = tracks.length > 4 ? tracks.slice(4) : [];
      if (restTracks.length > 0) {
        renderTracks(el.searchTracksList, restTracks, 'search');
      } else {
        el.searchTracksList.innerHTML = '';
      }
    }

    if (typeof applySearchFilter === 'function') applySearchFilter();
  }

  async function performSearch(query, opts = {}) {
    if (!query || !query.trim()) return;
    if (!opts.fromTypingPause && typeof window.closeSearchOmnibox === 'function') {
      window.closeSearchOmnibox();
    }

    clearQueuedStreamPrefetch();
    const searchToken = (state.searchToken || 0) + 1;
    state.searchToken = searchToken;

    const rawTrimmed = query.trim();
    const isExplicitLyricsPrefix = /^lyrics\s*:/i.test(rawTrimmed);
    const trimmedQuery = isExplicitLyricsPrefix ? rawTrimmed.replace(/^lyrics\s*:\s*/i, '').trim() : rawTrimmed;
    if (!trimmedQuery) return;
    if (isExplicitLyricsPrefix && typeof applySearchFilter === 'function') {
      applySearchFilter('lyrics');
    }

    state.searchQuery = trimmedQuery;
    state.searchOffset = 0;
    state.searchHasMore = false;
    state.searchLoadingMore = false;
    switchView('discover');

    if (el.discoverEmpty) el.discoverEmpty.classList.add('hidden');
    if (el.searchResultsContainer) {
      el.searchResultsContainer.classList.remove('hidden', 'view-hidden');
      el.searchResultsContainer.style.display = '';
    }
    if (el.searchResults) {
      el.searchResults.classList.remove('hidden', 'view-hidden');
      el.searchResults.style.display = '';
    }
    if (typeof syncHomeAmbientVisibility === 'function') syncHomeAmbientVisibility();

    ensureSearchLayoutDOM();
    ['search-artist-card-container', 'search-top-result-col', 'search-top-songs-list', 'search-library-container', 'search-artists-container', 'search-lyrics-container', 'search-albums-container', 'search-playlists-container'].forEach((id) => {
      const node = document.getElementById(id);
      if (node) node.innerHTML = '';
    });

    if (isSupportedMusicUrl(rawTrimmed)) {
      state._activeSearchCtx = { token: searchToken, query: rawTrimmed, tracks: [], artists: [], albums: [], library: { playlists: [], tracks: [] }, lyricsFetched: false };
      if (el.searchTracksList) renderM3SearchLoader(el.searchTracksList);
      await resolveAndOpenMusicUrl(rawTrimmed, searchToken);
      return;
    }

    const libMatches = searchUserLibrary(trimmedQuery, { playlists: 6, tracks: 10 });
    state._activeSearchCtx = {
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
      if (el.searchTracksList) {
        if (libMatches.playlists.length > 0 || libMatches.tracks.length > 0) {
          el.searchTracksList.innerHTML = '<div class="empty-hint" style="padding:18px 12px;">Offline: showing matches from your saved library.</div>';
        } else {
          stopM3SearchLoaderWithError(el.searchTracksList, 'Offline: no internet connection');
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
    const isLyricsTab = typeof currentSearchFilter !== 'undefined' && currentSearchFilter === 'lyrics';
    if (isExplicitLyricsPrefix || isLyricsTab || wordCount >= 3 || /^["“]/.test(rawTrimmed)) {
      fetchLyricsForSearch(trimmedQuery, searchToken, isLyricsTab || isExplicitLyricsPrefix);
    }

    if (el.searchTracksList) {
      renderM3SearchLoader(el.searchTracksList);
    }

    try {
      const searchPlat = localStorage.getItem('ailu_library_enabled') !== '0' ? 'ailulibrary' : state.platform;
      const searchUrl = `http://127.0.0.1:${state.serverPort}/api/search?q=${encodeURIComponent(trimmedQuery)}&platform=${searchPlat}&limit=16&offset=0`;
      const res = await fetch(searchUrl);
      const data = await res.json();
      if (state.searchToken !== searchToken) return;

      if (!data.success || !data.tracks) {
        if (state.platform === 'ytmusic') showToast('YouTube Music is unavailable');
        throw new Error(data.error || 'Failed to load search results');
      }

      data.tracks = rankSearchTracks(trimmedQuery, data.tracks);
      state.searchResults = data.tracks;
      state.searchOffset = data.tracks.length;
      state.searchHasMore = !!data.hasMore;
      if (state._activeSearchCtx && state._activeSearchCtx.token === searchToken) {
        state._activeSearchCtx.tracks = data.tracks;
      }
      const firstThumb = data.tracks.length ? getTrackThumbUrl(data.tracks[0]) : '';
      setSearchIconCover(firstThumb);
      if (!opts.fromTypingPause) {
        recordSearchQuery(trimmedQuery, firstThumb);
      }
      prefetchVisibleTracks(data.tracks);

      requestAnimationFrame(() => {
        renderSpotifySearchResults(data.tracks, trimmedQuery, searchToken);
      });
    } catch (err) {
      if (state.searchToken !== searchToken) return;
      console.error('Search error:', err);
      const isOff = !navigator.onLine;
      if (el.searchTracksList) {
        stopM3SearchLoaderWithError(el.searchTracksList, isOff ? 'Offline: no internet connection' : (err && err.message ? err.message : String(err)));
      }
    }
  }

  if (el.mainContent) {
    let mainScrollRaf = 0;
    el.mainContent.addEventListener('scroll', () => {
      if (state.currentView !== 'discover' || !state.searchHasMore || state.searchLoadingMore || !state.searchQuery) return;
      if (mainScrollRaf) return;
      mainScrollRaf = requestAnimationFrame(async () => {
        mainScrollRaf = 0;
        const isSearchShowing = (el.searchResults && !el.searchResults.classList.contains('hidden')) || (el.searchResultsContainer && !el.searchResultsContainer.classList.contains('hidden'));
        if (state.currentView === 'discover' && isSearchShowing) {
          if (el.mainContent.scrollTop + el.mainContent.clientHeight >= el.mainContent.scrollHeight - 280) {
          if (state.searchHasMore && !state.searchLoadingMore && state.searchQuery) {
            state.searchLoadingMore = true;
            try {
              const searchPlat = localStorage.getItem('ailu_library_enabled') !== '0' ? 'ailulibrary' : state.platform;
              const reqToken = state.searchToken;
              const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/search?q=${encodeURIComponent(state.searchQuery)}&platform=${searchPlat}&limit=12&offset=${state.searchOffset}`);
              const moreData = await res.json();
              if (state.searchToken !== reqToken) return;
              if (moreData && moreData.success && Array.isArray(moreData.tracks) && moreData.tracks.length > 0) {
                const moreTracks = moreData.tracks;
                const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
                const startIdx = (state.searchResults || []).length;
                state.searchResults = (state.searchResults || []).concat(moreTracks);
                if (el.searchTracksList) el.searchTracksList._virtualTracks = state.searchResults;
                if (el.searchTracksList) {
                  const fragment = document.createDocumentFragment();
                  moreTracks.forEach((t, i) => {
                    const row = createTrackRow(t, startIdx + i, currentCanonicalId, 'search', state.searchResults, el.searchTracksList);
                    fragment.appendChild(row);
                  });
                  el.searchTracksList.appendChild(fragment);
                  if (typeof applySearchFilter === 'function') applySearchFilter(currentSearchFilter);
                }
                state.searchOffset += moreTracks.length;
                state.searchHasMore = !!moreData.hasMore;
                prefetchVisibleTracks(moreTracks);
              } else {
                state.searchHasMore = false;
              }
            } catch (err) {
              console.error('Infinite scroll search error:', err);
            } finally {
              state.searchLoadingMore = false;
            }
          }
        }
      }
      });
    }, { passive: true });
  }


  var explicitTrackCache = window.explicitTrackCache || new Set();
  window.explicitTrackCache = explicitTrackCache;

  function isLyricsExplicit(lyrics) {
    if (!lyrics || typeof lyrics !== 'string') return false;
    return /\b(fuck|fucking|fucked|fucker|fucks|shit|bitch|bitches|bitching|asshole|cunt|nigger|nigga|dick|pussy)\b|ху[йеяёюи]|пизд|залуп|муда[кч]|мудил|г[ао]ндон|дерьм|дроч|(?:^|[^а-яё])(?:бля[а-яё]*|сук[аиуео]|суч[екьяа][а-яё]*)|(?:^|[^а-яё])(?:[её]б[а-яё]+|[её]б\b|(?:вы|за|на|до|по|пере|про|разъ|раз|съ|въ|под|от|у)[её]б[а-яё]*)/i.test(lyrics);
  }
  window.isLyricsExplicit = isLyricsExplicit;

  function isTrackExplicit(track) {
    if (!track) return false;
    const canId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(track) : '') || track.id;
    if (canId && explicitTrackCache.has(canId)) return true;
    if (track.isExplicit === true || track.explicit === true || track.explicit_lyrics === true || track.explicit_content_lyrics === 1) {
      if (canId) explicitTrackCache.add(canId);
      return true;
    }
    if (Array.isArray(track.badges) && track.badges.some(b => /explicit|18\+/i.test(b?.label || b?.name || b?.iconType || ''))) {
      if (canId) explicitTrackCache.add(canId);
      return true;
    }
    const text = `${track.title || ''} ${track.album || ''} ${track.searchQuery || ''} ${track.subtitle || ''}`;
    if (/\bexplicit\b|\[e\]|\(e\)|\[explicit\]|\(explicit\)|\b18\+\b|\[18\+\]|\(18\+\)|\b\+18\b|\[\+18\]|\(\+18\)|\buncensored\b|\[uncensored\]|\(uncensored\)|\bdirty\b|\[dirty\]|\(dirty\)|без\s+цензуры|нецензурн|\bмат\b|ху[йеяёю]|пизд|еба[тлнщ]|ёб[а-я]|бля[дт]/i.test(text)) {
      if (canId) explicitTrackCache.add(canId);
      return true;
    }
    return false;
  }
  window.isTrackExplicit = isTrackExplicit;

  let isShareInProgress = false;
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
    const port = state.serverPort || 38472;
    try {
      const streamInfoUrl = `http://127.0.0.1:${port}/api/stream-info?url=${encodeURIComponent(track.url || '')}&id=${encodeURIComponent(track.id || '')}&platform=${encodeURIComponent(track.platform || state.platform || 'youtube')}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&duration=${encodeURIComponent(track.duration || 0)}&forShare=1`;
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
    if (isShareInProgress) return;
    if (!track) {
      showToast('No track selected', 'error');
      return;
    }
    isShareInProgress = true;
    const hideSpinner = showShareSpinnerToast();
    try {
      let directStream = '';
      if ((track.url || track.id) && track.platform !== 'local') {
        directStream = await resolveFullTrackStreamForShare(track);
      }
      const shareUrl = buildAiluShareUrl(track, directStream, '', 0);
      await navigator.clipboard.writeText(shareUrl);
      showToast('Share link copied to clipboard!', 'success');
    } catch (e) {
      showToast('Failed to copy share link', 'error');
    } finally {
      hideSpinner();
      setTimeout(() => { isShareInProgress = false; }, 400);
    }
  }
  window.executeCopyShareLink = executeCopyShareLink;

  function addTrackToQueue(track) {
    if (!track) return;
    const cloned = Object.assign({}, track);
    if (!state.currentTrack || state.queue.length === 0) {
      state.queue = [cloned];
      state.queueIndex = 0;
      if (el.queueCount) el.queueCount.textContent = '1';
      playTrack(cloned, 0);
      showToast(typeof t === 'function' ? t('Added to queue') : 'Added to queue', 'success');
      return;
    }
    state.queue.push(cloned);
    if (el.queueCount) el.queueCount.textContent = String(state.queue.length);
    updateQueueBadge();
    if (state.currentView === 'queue' && el.queueTracksList) {
      const emptyHint = el.queueTracksList.querySelector('.empty-hint');
      if (emptyHint) emptyHint.remove();
      const qIdx = state.queue.length - 1;
      const currentCanonicalId = state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '';
      const row = createTrackRow(cloned, qIdx, currentCanonicalId, 'queue', state.queue, el.queueTracksList);
      row.classList.add('track-row-adding');

      const actions = row.querySelector('.track-row-actions');
      if (actions && !actions.querySelector('.btn-remove-from-queue')) {
        const btnRem = document.createElement('button');
        btnRem.type = 'button';
        btnRem.className = 'btn-icon-pill btn-remove-from-queue delete-btn';
        btnRem.title = typeof t === 'function' ? t('Remove from queue') : 'Remove from queue';
        btnRem.setAttribute('aria-label', 'Remove from queue');
        btnRem.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        btnRem.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetIdx = typeof row.dataset.trackIndex !== 'undefined' ? parseInt(row.dataset.trackIndex, 10) : qIdx;
          removeTrackFromQueue(Number.isNaN(targetIdx) ? qIdx : targetIdx, row);
        });
        actions.appendChild(btnRem);
      }

      el.queueTracksList.appendChild(row);
      setTimeout(() => {
        row.classList.remove('track-row-adding');
      }, 280);
    }
    showToast(typeof t === 'function' ? t('Added to queue') : 'Added to queue', 'success');
  }
  window.addTrackToQueue = addTrackToQueue;

  function isTrackFavorited(track) {
    if (!track) return false;
    return state.favorites.some(f => (f.id && f.id === track.id) || (f.title === track.title && f.artist === track.artist));
  }

  function toggleFavorite(track) {
    if (typeof toggleFavoriteTrack === 'function') toggleFavoriteTrack(track);
  }

  function openDownloadModalForTrack(track) {
    if (typeof openDownloadModal === 'function') openDownloadModal(track);
  }

  function openRenameTrackModal(track) {
    if (!track) return;
    state.renamingTrack = track;
    const titleInput = el.renameTitleInput || el.inputRenameTitle;
    const artistInput = el.renameArtistInput || el.inputRenameArtist;
    const albumInput = el.renameAlbumInput || el.inputRenameAlbum || document.getElementById('rename-track-album');
    const urlInput = el.renameUrlInput || el.inputRenameUrl || document.getElementById('rename-track-url');
    if (titleInput) titleInput.value = track.title || '';
    if (artistInput) artistInput.value = track.artist || '';
    if (albumInput) albumInput.value = track.album || '';
    if (urlInput) urlInput.value = track.url || '';
    if (el.renameTrackModal) openModal(el.renameTrackModal);
    if (titleInput) titleInput.focus();
  }

  let ctxMenuEl = null;
  let ctxMenuOpenedAt = 0;
  let tgTipEl = null;
  let tgTipHideTimer = null;
  let tgTipDwellTimer = null;
  let tgTipCountTimer = null;
  let lastCountedTipTs = 0;
  let lastCountedTrackKey = '';

  function getCtxTipCount() {
    const raw = parseInt(localStorage.getItem('ailu_ctx_tip_v2') || '0', 10);
    return Number.isFinite(raw) ? raw : 0;
  }

  function setCtxTipCount(val) {
    try { localStorage.setItem('ailu_ctx_tip_v2', String(val)); } catch (_) {}
  }

  function ensureTrackHoverTipEl() {
    if (!tgTipEl) {
      tgTipEl = document.createElement('div');
      tgTipEl.className = 'ailu-tg-tip';
      document.body.appendChild(tgTipEl);
    }
    tgTipEl.textContent = typeof t === 'function' ? t('Tip: press right mouse button to see more features') : 'Tip: press right mouse button to see more features';
    return tgTipEl;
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
      if (ctxMenuEl && ctxMenuEl.classList.contains('open')) return;

      if (tgTipDwellTimer) clearTimeout(tgTipDwellTimer);
      if (tgTipCountTimer) clearTimeout(tgTipCountTimer);
      if (tgTipHideTimer) clearTimeout(tgTipHideTimer);

      tgTipDwellTimer = setTimeout(() => {
        if (getCtxTipCount() >= 3) return;
        if (ctxMenuEl && ctxMenuEl.classList.contains('open')) return;

        const tip = ensureTrackHoverTipEl();
        const r = row.getBoundingClientRect();
        const x = Math.min(window.innerWidth - 300, Math.max(16, (lastClientX || r.left + 80) + 12));
        const y = Math.max(12, r.top - 32);
        tip.style.left = `${x}px`;
        tip.style.top = `${y}px`;
        tip.classList.add('visible');

        const trackKey = String(track?.id || '') + '::' + String(track?.title || '');
        tgTipCountTimer = setTimeout(() => {
          const now = Date.now();
          if (trackKey !== lastCountedTrackKey && (now - lastCountedTipTs > 3500)) {
            lastCountedTrackKey = trackKey;
            lastCountedTipTs = now;
            setCtxTipCount(getCtxTipCount() + 1);
          }
        }, 800);

        tgTipHideTimer = setTimeout(() => {
          tip.classList.remove('visible');
        }, 2800);
      }, 420);
    });

    row.addEventListener('mouseleave', () => {
      if (tgTipDwellTimer) { clearTimeout(tgTipDwellTimer); tgTipDwellTimer = null; }
      if (tgTipCountTimer) { clearTimeout(tgTipCountTimer); tgTipCountTimer = null; }
      if (tgTipHideTimer) { clearTimeout(tgTipHideTimer); tgTipHideTimer = null; }
      if (tgTipEl) tgTipEl.classList.remove('visible');
    });
  }

  function closeTrackContextMenu() {
    if (ctxMenuEl) ctxMenuEl.classList.remove('open');
  }

  function ensureContextMenu() {
    if (!ctxMenuEl) {
      ctxMenuEl = document.createElement('div');
      ctxMenuEl.className = 'ailu-ctx-menu';
      document.body.appendChild(ctxMenuEl);
      document.addEventListener('pointerdown', (ev) => {
        if (!ctxMenuEl || !ctxMenuEl.classList.contains('open')) return;
        if (performance.now() - ctxMenuOpenedAt < 180) return;
        if (ctxMenuEl.contains(ev.target)) return;
        closeTrackContextMenu();
      });
      window.addEventListener('wheel', (ev) => {
        if (!ctxMenuEl || !ctxMenuEl.classList.contains('open')) return;
        if (ctxMenuEl.contains(ev.target) || ctxMenuEl.matches(':hover')) return;
        closeTrackContextMenu();
      }, { passive: true });
      window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') closeTrackContextMenu();
      });
    }
    return ctxMenuEl;
  }

  function showInAppContextMenu(e, items) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (ctxMenuEl && ctxMenuEl.classList.contains('open')) {
      closeTrackContextMenu();
      return;
    }
    ctxMenuOpenedAt = performance.now();
    ensureContextMenu();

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
      btn.innerHTML = `${it.icon || ''}<span>${escapeHtml(lbl)}</span>`;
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
    let clientX = e ? e.clientX : 0;
    let clientY = e ? e.clientY : 0;
    if ((!clientX && !clientY) && e && e.currentTarget) {
      const b = e.currentTarget.getBoundingClientRect();
      clientX = b.left;
      clientY = b.bottom + 4;
    }
    const posX = (clientX + rect.width + 12 > window.innerWidth) ? (clientX - rect.width) : clientX;
    const posY = (clientY + rect.height + 12 > window.innerHeight) ? (clientY - rect.height) : clientY;
    ctxMenuEl.style.left = `${Math.max(8, posX)}px`;
    ctxMenuEl.style.top = `${Math.max(8, posY)}px`;
    requestAnimationFrame(() => {
      if (ctxMenuEl) ctxMenuEl.classList.add('open');
    });
  }

  function getPinnedPlaylists() {
    return safeJson('ailu_pinned_playlists', []);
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
    if (typeof renderPlaylistsList === 'function') renderPlaylistsList();
    if (typeof renderSidebarLibraryFeed === 'function') renderSidebarLibraryFeed();
    showToast(pinned ? 'Playlist pinned' : 'Playlist unpinned');
    return pinned;
  }

  async function rescanTracksToCurrentPlatform(tracksList, listName, onSave) {
    if (!Array.isArray(tracksList) || tracksList.length === 0) {
      showToast(t('No tracks to show'), 'info');
      return;
