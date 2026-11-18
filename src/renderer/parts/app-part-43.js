// app-part-43.js - Ailu renderer application
        const thumb = (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(item) : '') || item.thumbnail || item.cover || item.image || '';
        updateAmbientLight(ambientEl, thumb);
      }
    }
  }

  function getJumpBackTracks() {
    const raw = Array.isArray(state.history) ? state.history : [];
    const seen = new Set();
    const tracks = [];
    for (const t of raw) {
      if (!t || typeof t !== 'object') continue;
      const canId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || t.id || `${t.artist || ''}::${t.title || ''}`;
      if (seen.has(canId)) continue;
      seen.add(canId);
      const thumb = (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(t) : '') || t.thumbnail || t.cover || t.image || t.localThumbnail || '';
      tracks.push({
        ...t,
        thumbnail: thumb,
        title: t.title || 'Untitled',
        artist: t.artist || t.uploader || 'Unknown artist'
      });
      if (tracks.length >= 15) break;
    }
    return tracks;
  }

  function buildHomeCard(track, mode, idx) {
    const card = document.createElement('div');
    card.className = 'my-wave-track-card';
    if (typeof idx === 'number') card.dataset.index = String(idx);
    const candidates = (typeof coverCandidates === 'function'
      ? coverCandidates(track)
      : [(typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || track.image || '']
    ).filter(Boolean);

    card.innerHTML = `
      <div class="my-wave-track-cover-wrap">
        <img class="my-wave-track-cover" alt="">
        <div class="my-wave-track-play-overlay">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
        </div>
      </div>
    `;

    const img = card.querySelector('img.my-wave-track-cover');
    if (img) {
      if (candidates.length === 0) {
        setTimeout(() => {
          const cardEl = img.closest('.my-wave-track-card') || card;
          if (cardEl && cardEl.parentNode) cardEl.remove();
        }, 0);
      } else {
        let attempt = 0;
        img.addEventListener('error', () => {
          attempt++;
          if (attempt < candidates.length) {
            img.src = candidates[attempt];
          } else {
            const cardEl = img.closest('.my-wave-track-card') || card;
            if (cardEl && cardEl.parentNode) {
              cardEl.remove();
            }
          }
        });
        img.src = candidates[0];
      }
    }

    let cardPrefetchTimer = null;
    card.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (typeof audioEngine !== 'undefined' && audioEngine && audioEngine.ctx && audioEngine.ctx.state !== 'running') {
        audioEngine.ctx.resume().catch(() => {});
      }
      if (track && track.platform !== 'local' && !track.isCached && typeof enqueueStreamPrefetch === 'function') {
        enqueueStreamPrefetch(track, { priority: true, warmBytes: true, interactive: true });
      }
    });
    card.addEventListener('mouseenter', () => {
      if (track && track.platform !== 'local' && !track.isCached && typeof enqueueStreamPrefetch === 'function') {
        cardPrefetchTimer = setTimeout(() => {
          enqueueStreamPrefetch(track, { priority: true, warmBytes: true });
        }, 180);
      }
    });
    card.addEventListener('mouseleave', () => {
      if (cardPrefetchTimer) {
        clearTimeout(cardPrefetchTimer);
        cardPrefetchTimer = null;
      }
    });

    card.addEventListener('click', () => {
      const row = document.getElementById('home-vibe-grid');
      const curIdx = (typeof idx === 'number') ? idx : parseInt(card.dataset.index, 10);
      const focusedIndex = (row && typeof row._focusedIndex === 'number') ? row._focusedIndex : 0;
      if (curIdx === focusedIndex) {
        if (mode === 'wave') {
          state.isRadioQueue = true;
          state.myWaveActive = true;
          const waveQueue = [...myWaveCurrentTracks];
          playTrack(track, waveQueue, curIdx);
        } else {
          state.isRadioQueue = false;
          state.myWaveActive = false;
          const recentTracks = jumpBackCurrentTracks.length > 0 ? jumpBackCurrentTracks : getJumpBackTracks();
          playTrack(track, [...recentTracks], curIdx);
        }
      } else if (row) {
        scrollCarouselTo(row, curIdx);
      }
    });

    return card;
  }

  function getWaveSpinnerHtml() {
    return `
      <div class="m3-spinner-container" style="margin: auto;">
        <svg class="m3-circular-progress" viewBox="0 0 48 48">
          <circle class="m3-spinner-track" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
          <circle class="m3-spinner-head" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
        </svg>
      </div>
    `;
  }

  function renderHomeCarousel(mode) {
    if (!mode) mode = homeMode || 'wave';
    homeMode = mode;

    const headerLabel = document.querySelector('#section-my-wave .home-pane-label');
    if (headerLabel) {
      const waveLabel = (state.isHotPicks && state.hotPicksTitle) ? state.hotPicksTitle : 'For you';
      headerLabel.textContent = (mode === 'recent') ? 'Jump back in' : (mode === 'artists' ? 'Favorite artists' : waveLabel);
      headerLabel.style.cursor = availableModes().length > 1 ? 'pointer' : 'default';
      headerLabel.style.pointerEvents = 'auto';
      if (!headerLabel._hasToggleListener) {
        headerLabel._hasToggleListener = true;
        headerLabel.addEventListener('click', () => {
          const avail = availableModes();
          if (avail.length > 1) {
            const curIdx = avail.indexOf(homeMode);
            const nextIdx = (curIdx + 1) % avail.length;
            if (nextIdx !== -1) {
              switchHomeMode(nextIdx - curIdx);
            }
          }
        });
      }
    }
    const actions = document.querySelector('#section-my-wave .my-wave-actions');
    if (actions) {
      actions.style.display = (mode === 'wave') ? '' : 'none';
    }

    const vibeGrid = document.getElementById('home-vibe-grid');
    const focusedMeta = document.getElementById('my-wave-focused-meta');
    if (!vibeGrid) return;

    if (mode === 'recent') {
      jumpBackCurrentTracks = getJumpBackTracks();
    } else if (mode === 'artists') {
      favArtistsCurrentList = getFavoriteArtistsList();
    }
    const rawSource = (mode === 'recent') ? jumpBackCurrentTracks : (mode === 'artists' ? favArtistsCurrentList : myWaveCurrentTracks);
    const source = (mode === 'artists')
      ? rawSource
      : (Array.isArray(rawSource) ? rawSource.filter(t => !isTrackBlocked(t) && !isArtistBlocked(t.artist) && !isTrackFailedOrUnavailable(t) && Boolean(getTrackThumbUrl(t))) : []);
    if (mode === 'wave') myWaveCurrentTracks = source;
    else if (mode === 'recent') jumpBackCurrentTracks = source;

    vibeGrid.innerHTML = '';

    if (!source || source.length === 0) {
      if (focusedMeta) focusedMeta.innerHTML = '';
      if (mode === 'recent') {
        vibeGrid.innerHTML = `<div class="vibe-empty-hint">Play some tracks to see them here</div>`;
      } else if (mode === 'artists') {
        vibeGrid.innerHTML = `<div class="vibe-empty-hint">Follow some artists to see them here</div>`;
      } else {
        const cachedVibe = (window.HomeCache && window.HomeCache.get('home_vibe')) || safeJson('ailu_my_wave_cache', null)?.tracks;
        if (!cachedVibe || cachedVibe.length === 0) {
          vibeGrid.innerHTML = getWaveSpinnerHtml();
        }
      }
      updateAmbientLight('my-wave-ambient-light', '');
      return;
    }

    const fragment = document.createDocumentFragment();
    if (mode === 'artists') {
      source.forEach((artistObj, idx) => {
        fragment.appendChild(buildFavArtistCircleCard(artistObj, true, idx));
      });
    } else {
      source.forEach((track, idx) => {
        fragment.appendChild(buildHomeCard(track, mode, idx));
      });
    }
    vibeGrid.appendChild(fragment);

    const firstThumb = (mode === 'artists') ? '' : ((typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(source[0]) : '') || source[0].thumbnail || source[0].cover || source[0].image || '');

    if (focusedMeta && source[0]) {
      if (mode === 'artists') {
        const item = source[0];
        const pText = item.plays > 0
          ? `${formatCount(item.plays)} play${item.plays === 1 ? '' : 's'}`
          : (item.fans > 0 ? `${formatCount(item.fans)} listeners` : '0 plays');
        focusedMeta.innerHTML = `
          <div class="my-wave-focused-title" id="my-wave-focused-title">${escapeHtml(item.name || 'Unknown')}</div>
          <div class="my-wave-focused-artist" id="my-wave-focused-artist">${escapeHtml(pText)}</div>
        `;
        const titleEl = document.getElementById('my-wave-focused-title');
        const artistEl = document.getElementById('my-wave-focused-artist');
        if (titleEl) updateTextFade(titleEl);
        if (artistEl) updateTextFade(artistEl);
        updateAmbientLight('my-wave-ambient-light', '');
      } else {
        focusedMeta.innerHTML = `
          <div class="my-wave-focused-title" id="my-wave-focused-title">${escapeHtml(source[0].title || 'Untitled')}</div>
          <div class="my-wave-focused-artist" id="my-wave-focused-artist">${escapeHtml(source[0].artist || 'Unknown')}</div>
        `;
        const titleEl = document.getElementById('my-wave-focused-title');
        const artistEl = document.getElementById('my-wave-focused-artist');
        if (titleEl) updateTextFade(titleEl);
        if (artistEl) updateTextFade(artistEl);
        updateAmbientLight('my-wave-ambient-light', firstThumb);
      }
    }

    vibeGrid.scrollLeft = 0;
    vibeGrid._focusedIndex = -1;
    updateCoverflowCards(vibeGrid, document.getElementById('my-wave-focused-title'), document.getElementById('my-wave-focused-artist'), document.getElementById('my-wave-ambient-light'), source);
    refreshOverflowFades();
  }


  function availableModes() {
    const modes = [];
    if (getAdv('my_wave', true)) modes.push('wave');
    if (getAdv('jump_back', true)) modes.push('recent');
    if (getAdv('fav_artists', true)) modes.push('artists');
    return modes;
  }

  function updateHomeDots() {
    const dotsContainer = document.getElementById('home-hero-dots');
    if (!dotsContainer) return;
    const avail = availableModes();
    if (avail.length <= 1) {
      dotsContainer.style.display = 'none';
      dotsContainer.innerHTML = '';
      return;
    }
    dotsContainer.style.display = '';
    dotsContainer.innerHTML = '';
    avail.forEach(m => {
      const btn = document.createElement('button');
      const label = m === 'recent' ? 'Jump back in' : (m === 'artists' ? 'Favorite artists' : 'For you');
      btn.setAttribute('aria-label', label);
      btn.title = label;
      if (m === homeMode) btn.classList.add('active');
      btn.addEventListener('click', () => {
        if (m !== homeMode) {
          const curIdx = avail.indexOf(homeMode);
          const targetIdx = avail.indexOf(m);
          switchHomeMode(targetIdx - curIdx);
        }
      });
      dotsContainer.appendChild(btn);
    });
  }

  function switchHomeMode(dir) {
    const avail = availableModes();
    if (avail.length <= 1) return;
    const curIdx = avail.indexOf(homeMode);
    if (curIdx === -1) return;
    const targetIdx = curIdx + dir;
    if (targetIdx < 0 || targetIdx >= avail.length) return;
    const newMode = avail[targetIdx];
    if (newMode === homeMode) return;

    homeMode = newMode;
    localStorage.setItem('ailu_home_pane', newMode);
    updateHomeDots();

    const isPerf = document.body.classList.contains('perf') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isPerf) {
      renderHomeCarousel(newMode);
      return;
    }

    const vibeGrid = document.getElementById('home-vibe-grid');
    const focusedMeta = document.getElementById('my-wave-focused-meta');
    const animTargets = [vibeGrid, focusedMeta].filter(Boolean);

    const shiftOut = dir > 0 ? '-16px' : '16px';
    const shiftIn = dir > 0 ? '16px' : '-16px';

    animTargets.forEach(el => {
      el.style.setProperty('--home-shift', shiftOut);
      el.classList.remove('home-in');
      el.classList.add('home-out');
    });

    setTimeout(() => {
      renderHomeCarousel(newMode);
      const newVibeGrid = document.getElementById('home-vibe-grid');
      const newFocusedMeta = document.getElementById('my-wave-focused-meta');
      const newTargets = [newVibeGrid, newFocusedMeta].filter(Boolean);
      newTargets.forEach(el => {
        el.style.setProperty('--home-in-shift', shiftIn);
        el.classList.remove('home-out');
        el.classList.add('home-in');
        setTimeout(() => {
          el.classList.remove('home-in');
        }, 260);
      });
    }, 180);
  }

  function initHomeHero() {
    const avail = availableModes();
    const hero = document.getElementById('home-hero') || document.querySelector('#view-discover .discover-content');
    const dots = document.getElementById('home-hero-dots');

    if (avail.length === 0) {
      if (hero) hero.style.display = 'none';
      if (dots) dots.style.display = 'none';
      const homeAmbient = document.getElementById('home-ambient');
      if (homeAmbient) homeAmbient.style.display = 'none';
      return;
    }

    if (hero) hero.style.display = '';

    if (!avail.includes(homeMode)) {
      homeMode = avail[0];
      localStorage.setItem('ailu_home_pane', homeMode);
    }

    updateHomeDots();
    renderHomeCarousel(homeMode);
    syncHomeAmbientVisibility();
  }

  function stepCarouselFocus(delta) {
    const row = document.getElementById('home-vibe-grid');
    if (!row) return;
    const cards = row.querySelectorAll('.my-wave-track-card');
    if (cards.length === 0) return;
    const base = (typeof row._targetIndex === 'number')
      ? row._targetIndex
      : ((typeof row._focusedIndex === 'number') ? row._focusedIndex : 0);
    const next = Math.max(0, Math.min(cards.length - 1, base + delta));
    scrollCarouselTo(row, next);
  }

  function isDiscoverActive() {
    const view = document.getElementById('view-discover');
    return !!(view && view.classList.contains('active'));
  }

  function isFormInputFocused() {
    const activeEl = document.activeElement;
    if (!activeEl) return false;
    const tag = activeEl.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || activeEl.isContentEditable;
  }

  let isCarouselWheelLocked = false;
  let discoverWheelBound = false;

  const viewDiscoverEl = document.getElementById('view-discover');
  const handleDiscoverCoverflowWheel = (e) => {
    if (document.body.classList.contains('home-spotify')) return;
    if (!isDiscoverActive() || isFormInputFocused()) return;
    if (el.searchResultsContainer && !el.searchResultsContainer.classList.contains('hidden')) return;
    if (e.target.closest('#search-results-container')) return;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(delta) < 8) return;
    if (isCarouselWheelLocked) return;
    e.preventDefault();
    isCarouselWheelLocked = true;
    setTimeout(() => { isCarouselWheelLocked = false; }, 85);
    stepCarouselFocus(delta > 0 ? 1 : -1);
  };

  function syncDiscoverWheelListener(enableCoverflowWheel) {
    if (!viewDiscoverEl) return;
    if (enableCoverflowWheel && !discoverWheelBound) {
      viewDiscoverEl.addEventListener('wheel', handleDiscoverCoverflowWheel, { passive: false });
      discoverWheelBound = true;
    } else if (!enableCoverflowWheel && discoverWheelBound) {
      viewDiscoverEl.removeEventListener('wheel', handleDiscoverCoverflowWheel, { passive: false });
      discoverWheelBound = false;
    }
  }
  window.syncDiscoverWheelListener = syncDiscoverWheelListener;

  if (viewDiscoverEl) {
    syncDiscoverWheelListener((localStorage.getItem('ailu_home_layout') || 'spotify') === 'ailu');

    let touchStartY = 0;
    let touchStartX = 0;
    viewDiscoverEl.addEventListener('touchstart', (e) => {
      if (!isDiscoverActive()) return;
      if (el.searchResultsContainer && !el.searchResultsContainer.classList.contains('hidden')) return;
      if (e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
        touchStartX = e.touches[0].clientX;
      }
    }, { passive: true });

    viewDiscoverEl.addEventListener('touchend', (e) => {
      if (!isDiscoverActive()) return;
      if (el.searchResultsContainer && !el.searchResultsContainer.classList.contains('hidden')) return;
      if (e.changedTouches.length > 0) {
        const touchEndY = e.changedTouches[0].clientY;
        const touchEndX = e.changedTouches[0].clientX;
        const diffY = touchStartY - touchEndY;
        const diffX = touchStartX - touchEndX;
        const diff = Math.abs(diffX) >= Math.abs(diffY) ? diffX : diffY;
        if (Math.abs(diff) > 40) {
          stepCarouselFocus(diff > 0 ? 1 : -1);
        }
      }
    }, { passive: true });
  }

  window.addEventListener('keydown', (e) => {
    if (!isDiscoverActive() || isFormInputFocused()) return;
    if (el.searchResultsContainer && !el.searchResultsContainer.classList.contains('hidden')) return;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      stepCarouselFocus(-1);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      stepCarouselFocus(1);
    }
  });

  function renderVibeCards(tracks) {
    if (!Array.isArray(tracks)) return;
    state.vibeTracks = tracks;
    myWaveCurrentTracks = tracks;
    currentWaveFocusedIndex = 0;
    if (typeof renderHomeCarousel === 'function') renderHomeCarousel('wave');
  }

  async function fetchPersonalVibe(forceRefresh = false) {
    const cachedVibe = !forceRefresh && ((window.HomeCache && window.HomeCache.get('home_vibe')) || safeJson('ailu_my_wave_cache', null)?.tracks);
    if (cachedVibe && Array.isArray(cachedVibe) && cachedVibe.length > 0) {
      state.vibeTracks = cachedVibe.filter(t => !isTrackBlocked(t) && !isArtistBlocked(t.artist) && !isTrackFailedOrUnavailable(t) && Boolean(getTrackThumbUrl(t)));
      myWaveCurrentTracks = state.vibeTracks;
      renderVibeCards(state.vibeTracks);
      if (typeof renderSpotifyHome === 'function') renderSpotifyHome();
      const item = window.HomeCache && window.HomeCache.store && window.HomeCache.store['home_vibe'];
      const ts = (item && item.ts) ? item.ts : (safeJson('ailu_my_wave_cache', null)?.ts || 0);
      if (Date.now() - ts < 4 * 3600 * 1000) return true;
    }
    return await loadHomePage(forceRefresh);
  }

  async function loadHomePage(isRefresh = false) {
    const jumpSection = document.getElementById('section-jump-back');
    if (jumpSection) {
      jumpSection.style.display = 'none';
    }

    const waveSection = document.getElementById('section-my-wave');
    if (waveSection) {
      waveSection.style.display = '';
    }

    if (!isRefresh) {
      jumpBackCurrentTracks = getJumpBackTracks();
      initHomeHero();
    }
    if (availableModes().length === 0) return false;

    if (!getAdv('my_wave', true)) {
      if (homeMode === 'recent') {
        renderHomeCarousel('recent');
      } else if (homeMode === 'artists') {
        renderHomeCarousel('artists');
      }
      return false;
    }

    const vibeGrid = document.getElementById('home-vibe-grid');
    const focusedMeta = document.getElementById('my-wave-focused-meta');
    const cachedVibe = (window.HomeCache && window.HomeCache.get('home_vibe')) || safeJson('ailu_my_wave_cache', null)?.tracks;

    if (!isRefresh && focusedMeta && homeMode === 'wave' && myWaveCurrentTracks.length === 0 && (!cachedVibe || cachedVibe.length === 0)) {
      focusedMeta.innerHTML = `
        <div class="my-wave-skeleton-title-bar skeleton-shimmer"></div>
        <div class="my-wave-skeleton-artist-bar skeleton-shimmer"></div>
      `;
    }

    if (!isRefresh && vibeGrid && homeMode === 'wave' && myWaveCurrentTracks.length === 0 && (!cachedVibe || cachedVibe.length === 0)) {
      vibeGrid.style.opacity = '1';
      vibeGrid.innerHTML = getWaveSpinnerHtml();
    }

    try {
      const profile = await computeTasteProfile();
      const vibePayload = {
        history: (state.history || []).slice(0, 30),
        favorites: (state.favorites || []).slice(0, 25),
        platform: 'youtube',
        limit: 10,
        clientProfile: profile,
        seeds: profile.seeds,
        avoid: getWaveAvoid()
      };
      if (isRefresh) {
        vibePayload.refresh = true;
      }
      let uniqueTracks = [];
      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/vibe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(vibePayload)
        });

        const data = await res.json();
        if (data && data.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
          const seenIds = new Set();
          const seenKeys = new Set();
          for (const t of data.tracks) {
            if (isTrackBlocked(t) || isArtistBlocked(t.artist) || isTrackFailedOrUnavailable(t) || !getTrackThumbUrl(t)) continue;
            const cid = getTrackCanonicalId(t);
            const nkey = getTrackNormalizedKey(t.artist, t.title);
            if (!seenIds.has(cid) && !seenKeys.has(nkey)) {
              seenIds.add(cid);
              seenKeys.add(nkey);
              uniqueTracks.push(t);
            }
          }
          if (uniqueTracks.length > 0) {
            state.vibeTracks = uniqueTracks;
            try { localStorage.setItem('ailu_my_wave_cache', JSON.stringify({ ts: Date.now(), tracks: state.vibeTracks })); } catch (_) {}
            if (window.HomeCache) {
              window.HomeCache.set('home_vibe', uniqueTracks);
            }
          }
        }
      } catch (_) {}

      state.isHotPicks = false;
      state.hotPicksTitle = '';

      if (uniqueTracks.length < 5) {
        try {
          const hotRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/hot?limit=12`);
          const hotData = await hotRes.json();
          if (hotData && hotData.success && Array.isArray(hotData.tracks) && hotData.tracks.length > 0) {
            uniqueTracks = hotData.tracks.filter(t => !isTrackBlocked(t) && !isArtistBlocked(t.artist) && !isTrackFailedOrUnavailable(t) && Boolean(getTrackThumbUrl(t)));
            state.isHotPicks = true;
            state.hotPicksTitle = hotData.title || `Hot picks ${new Date().getFullYear()}`;
          }
        } catch (_) {}
      }

      if (uniqueTracks.length === 0) {
        if (!isRefresh) {
          myWaveCurrentTracks = [];
          if (homeMode === 'wave') {
            if (focusedMeta) focusedMeta.innerHTML = '';
            if (vibeGrid) {
              vibeGrid.innerHTML = `
                <div class="my-wave-retry-container" style="display: flex; align-items: center; justify-content: center; gap: 8px; margin: auto; padding: 24px; color: var(--md-sys-color-on-surface-variant); font-size: 14px;">
                  <span>Couldn't load recommendations</span>
                  <button class="btn-icon-pill" id="btn-retry-vibe" title="Retry" aria-label="Retry" style="width: 32px; height: 32px;">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
                  </button>
                </div>
              `;
              const retryBtn = vibeGrid.querySelector('#btn-retry-vibe');
              if (retryBtn) {
                retryBtn.addEventListener('click', () => {
                  if (el.btnRefreshVibe) el.btnRefreshVibe.click();
                  else loadHomePage(true);
                });
              }
            }
            updateAmbientLight('my-wave-ambient-light', '');
          }
        }
        return false;
      }

      if (!state.isHotPicks) uniqueTracks = blendFavoritesIntoWave(uniqueTracks);
      uniqueTracks = uniqueTracks.filter(t => !isTrackBlocked(t) && !isArtistBlocked(t.artist) && !isTrackFailedOrUnavailable(t) && Boolean(getTrackThumbUrl(t)));
      myWaveCurrentTracks = uniqueTracks;
      state.vibeTracks = uniqueTracks;
      try { localStorage.setItem('ailu_my_wave_cache', JSON.stringify({ ts: Date.now(), tracks: state.vibeTracks })); } catch (_) {}
      if (window.HomeCache) {
        window.HomeCache.set('home_vibe', uniqueTracks);
      }
      currentWaveFocusedIndex = 0;
      if (homeMode === 'wave') {
        if (vibeGrid) {
          vibeGrid.style.transition = 'none';
          vibeGrid.style.opacity = '0';
        }
        renderHomeCarousel('wave');
        currentWaveFocusedIndex = 0;
        if (vibeGrid) {
          vibeGrid.scrollLeft = 0;
          vibeGrid._focusedIndex = 0;
          const firstCard = vibeGrid.querySelector('.my-wave-track-card');
          if (firstCard && document.activeElement && document.activeElement.closest('#home-vibe-grid')) {
            firstCard.focus();
          }
          vibeGrid.offsetHeight;
          vibeGrid.style.transition = 'opacity 250ms ease';
          vibeGrid.style.opacity = '1';
        }
      }
      return true;
    } catch (err) {
      if (!isRefresh) {
        myWaveCurrentTracks = [];
        if (homeMode === 'wave') {
          if (focusedMeta) focusedMeta.innerHTML = '';
          if (vibeGrid) {
            vibeGrid.innerHTML = `
              <div class="my-wave-retry-container" style="display: flex; align-items: center; justify-content: center; gap: 8px; margin: auto; padding: 24px; color: var(--md-sys-color-on-surface-variant); font-size: 14px;">
                <span>Couldn't load recommendations</span>
                <button class="btn-icon-pill" id="btn-retry-vibe" title="Retry" aria-label="Retry" style="width: 32px; height: 32px;">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
                </button>
              </div>
            `;
            const retryBtn = vibeGrid.querySelector('#btn-retry-vibe');
            if (retryBtn) {
              retryBtn.addEventListener('click', () => {
                if (el.btnRefreshVibe) el.btnRefreshVibe.click();
                else loadHomePage(true);
              });
            }
          }
          updateAmbientLight('my-wave-ambient-light', '');
        }
      }
      return false;
    }
  }

  const vibeGridEl = document.getElementById('home-vibe-grid');
  if (vibeGridEl) {
    vibeGridEl.addEventListener('scroll', () => {
      const curTracks = (homeMode === 'recent') ? jumpBackCurrentTracks : myWaveCurrentTracks;
      updateCoverflowCards(vibeGridEl, document.getElementById('my-wave-focused-title'), document.getElementById('my-wave-focused-artist'), document.getElementById('my-wave-ambient-light'), curTracks);
    }, { passive: true });
  }

  const quickRowEl = document.getElementById('home-quick-play-row');
  if (quickRowEl) {
    quickRowEl.addEventListener('scroll', () => {
      updateCoverflowCards(quickRowEl, document.getElementById('jump-focused-title'), document.getElementById('jump-focused-artist'), document.getElementById('jump-ambient-light'), jumpBackCurrentTracks);
    }, { passive: true });
  }

  function applyCoverTintToCard() {}

  function renderQuickAccess() {
    const sec = document.getElementById('sp-quick-sec');
    const container = document.getElementById('sp-quick');
    if (!sec || !container) return;
    if (!getAdv('jump_back', true)) {
      sec.hidden = true;
      return;
    }
    sec.hidden = false;

    const favCount = (state.favorites || []).length;
    const rawHist = Array.isArray(state.history) ? state.history : [];
    const seenTracks = new Set();
    const recentTracks = [];
    for (const t of rawHist) {
      if (!t) continue;
      const canId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || t.id || `${t.artist || ''}::${t.title || ''}`;
      if (!canId || seenTracks.has(canId)) continue;
      seenTracks.add(canId);
      recentTracks.push(t);
      if (recentTracks.length >= 5) break;
    }

    const sig = favCount + '|' + recentTracks.map(t => t.id || t.title).join(',');
    if (container._lastHomeSig === sig && container.children.length > 0) return;
    container._lastHomeSig = sig;
    container.innerHTML = '';

    const likedTile = document.createElement('div');
    likedTile.className = 'sp-tile';
    likedTile.innerHTML = `
      <div class="sp-heart">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
        </svg>
      </div>
      <div class="sp-tile-text">
        <div class="sp-tile-title sp-fade">${escapeHtml(t('Liked songs'))}</div>
        ${favCount > 0 ? `<div class="sp-tile-sub sp-fade">${favCount} songs</div>` : ''}
      </div>
    `;
    likedTile.addEventListener('click', () => {
      switchView('favorites');
    });
    container.appendChild(likedTile);

    recentTracks.forEach(track => {
      const tile = document.createElement('div');
      tile.className = 'sp-tile';
      const thumb = (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || '';
      applyCoverTintToCard(tile, thumb);
      const tileCover = document.createElement('div');
      tileCover.className = 'sp-tile-cover';
      appendCoverImage(tileCover, thumb);
      tile.appendChild(tileCover);
      const text = document.createElement('div');
      text.className = 'sp-tile-text';
      const title = document.createElement('div');
      title.className = 'sp-tile-title sp-fade';
      title.textContent = track.title || 'Untitled';
      const sub = document.createElement('div');
      sub.className = 'sp-tile-sub sp-fade';
      sub.textContent = track.artist || track.uploader || 'Unknown artist';
      text.appendChild(title);
      text.appendChild(sub);
      tile.appendChild(text);
      tile.addEventListener('click', () => {
        playTrack(track);
      });
      container.appendChild(tile);
    });

    if (recentTracks.length < 5 && Array.isArray(state.playlists)) {
      const needed = 5 - recentTracks.length;
      const playlists = state.playlists.slice(0, needed);
      playlists.forEach(pl => {
        const tile = document.createElement('div');
        tile.className = 'sp-tile';
        const plThumb = pl.cover || (pl.tracks && pl.tracks[0] ? getTrackThumbUrl(pl.tracks[0]) : '');
        applyCoverTintToCard(tile, plThumb);
        const coverDiv = document.createElement('div');
        coverDiv.className = 'playlist-cover-art';
        renderPlaylistCover(coverDiv, pl, 64);
        const text = document.createElement('div');
        text.className = 'sp-tile-text';
        const title = document.createElement('div');
        title.className = 'sp-tile-title sp-fade';
        title.textContent = pl.name || 'Untitled';
        const sub = document.createElement('div');
        sub.className = 'sp-tile-sub sp-fade';
        const trackCount = (pl.tracks || []).length;
        sub.textContent = `${trackCount} tracks`;
        text.appendChild(title);
        text.appendChild(sub);
        tile.appendChild(coverDiv);
        tile.appendChild(text);
        tile.addEventListener('click', () => {
          openPlaylistDetail(pl.id);
        });
        container.appendChild(tile);
      });
    }
    refreshOverflowFades(container);
  }

  function getMix4Covers(mix) {
    if (!mix || !Array.isArray(mix.tracks)) return [];
    const covers = [];
    const seen = new Set();
    for (const t of mix.tracks) {
      if (!t) continue;
      const c = (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(t) : '') || t.thumbnail || t.cover || '';
      if (c && !seen.has(c)) {
        seen.add(c);
        covers.push(c);
        if (covers.length === 4) break;
      }
    }
    if (covers.length < 4) {
      for (const t of mix.tracks) {
        if (!t) continue;
        const c = (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(t) : '') || t.thumbnail || t.cover || '';
        if (c) {
          covers.push(c);
          if (covers.length === 4) break;
        }
      }
    }
    return covers;
  }

  

  

  function showCoverPlaceholder(wrap) {
    wrap.classList.add('sp-card-cover-empty');
    wrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>';
  }

  function normalizeCoverUrl(u) {
    if (!u || typeof u !== 'string') return '';
    u = u.trim();
    if (u.startsWith('//')) return 'https:' + u;
    if (/^http:\/\/(?!127\.0\.0\.1|localhost)/i.test(u)) return 'https://' + u.slice(7);
    return u;
  }

  function coverCandidates(track) {
    if (!track) return [];
    const out = [];
    const add = (u) => {
      u = normalizeCoverUrl(u);
      if (u && !out.includes(u)) out.push(u);
    };
    try { add(getTrackThumbUrl(track)); } catch (_) {}
    add(track.thumbnail);
    add(track.cover);
    add(track.image);
    add(track.artworkUrl);
    const id = String(track.id || '');
    if (/^[A-Za-z0-9_-]{11}$/.test(id) && !/^(cand_|dz_|it_|sp_|ym_)/i.test(id)) {
      add('https://i.ytimg.com/vi/' + id + '/hqdefault.jpg');
