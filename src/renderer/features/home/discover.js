import { app } from '../../runtime/app-context.js';


function scrollCarouselTo(row, idx) {
    if (!row) return;
    const cards = row.querySelectorAll('.my-wave-track-card');
    if (cards.length === 0) return;
    const clampedIdx = Math.max(0, Math.min(cards.length - 1, idx));
    row._targetIndex = clampedIdx;
    let step = 304;
    if (cards.length > 1) {
      step = cards[1].offsetLeft - cards[0].offsetLeft;
    } else if (cards.length === 1) {
      step = cards[0].offsetWidth + 24;
    }
    const maxScroll = Math.max(0, row.scrollWidth - row.clientWidth);
    const target = Math.max(0, Math.min(maxScroll, clampedIdx * step));
    row.scrollTo({ left: target, behavior: 'smooth' });
  }

function updateCoverflowCards(row, titleEl, artistEl, ambientEl, tracks) {
    if (!row) row = document.getElementById('home-vibe-grid');
    if (!row) return;
    if (!tracks) {
      tracks = (row.id === 'home-vibe-grid')
        ? (app.vars.homeMode === 'recent' ? app.vars.jumpBackCurrentTracks : (app.vars.homeMode === 'artists' ? app.vars.favArtistsCurrentList : app.vars.myWaveCurrentTracks))
        : app.vars.jumpBackCurrentTracks;
    }
    if (!tracks || tracks.length === 0) return;
    const cards = row.querySelectorAll('.my-wave-track-card');
    if (cards.length === 0) return;

    if (!titleEl) titleEl = document.getElementById(row.id === 'home-vibe-grid' ? 'my-wave-focused-title' : 'jump-focused-title');
    if (!artistEl) artistEl = document.getElementById(row.id === 'home-vibe-grid' ? 'my-wave-focused-artist' : 'jump-focused-artist');
    if (!ambientEl) ambientEl = document.getElementById(row.id === 'home-vibe-grid' ? 'my-wave-ambient-light' : 'jump-ambient-light');

    let step = 304;
    if (cards.length > 1) {
      step = cards[1].offsetLeft - cards[0].offsetLeft;
    } else if (cards.length === 1) {
      step = cards[0].offsetWidth + 24;
    }
    if (!step || step <= 0) step = 304;

    const floatIndex = row.scrollLeft / step;
    const newFocused = Math.max(0, Math.min(cards.length - 1, Math.round(floatIndex)));
    if (typeof row._targetIndex === 'number' && Math.abs(row.scrollLeft - (row._targetIndex * step)) < 12) {
      row._targetIndex = undefined;
    }

    cards.forEach((card, j) => {
      const dist = Math.abs(j - newFocused);
      card.classList.remove('near', 'far');
      if (dist === 0) {
        card.style.zIndex = '10';
      } else if (dist === 1) {
        card.classList.add('near');
        card.style.zIndex = '5';
      } else {
        card.classList.add('far');
        card.style.zIndex = '1';
      }
    });

    const prevFocused = (typeof row._focusedIndex === 'number') ? row._focusedIndex : -1;
    if (newFocused !== prevFocused && tracks[newFocused]) {
      row._focusedIndex = newFocused;
      if (row.id === 'home-vibe-grid') {
        app.vars.currentWaveFocusedIndex = newFocused;
      }
      const item = tracks[newFocused];
      if (titleEl && artistEl) {
        if (app.vars.homeMode === 'artists') {
          titleEl.textContent = item.name || 'Unknown';
          const pText = item.plays > 0
            ? `${app.fn.formatCount(item.plays)} play${item.plays === 1 ? '' : 's'}`
            : (item.fans > 0 ? `${app.fn.formatCount(item.fans)} listeners` : '0 plays');
          artistEl.textContent = pText;
        } else {
          titleEl.textContent = item.title || 'Untitled';
          artistEl.textContent = item.artist || 'Unknown';
        }
        app.fn.updateTextFade(titleEl);
        app.fn.updateTextFade(artistEl);
      }
      if (app.vars.homeMode === 'artists') {
        app.fn.updateAmbientLight(ambientEl, '');
      } else {

        const thumb = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(item) : '') || item.thumbnail || item.cover || item.image || '';
        app.fn.updateAmbientLight(ambientEl, thumb);
      }
    }
  }

function getJumpBackTracks() {
    const raw = Array.isArray(app.vars.state.history) ? app.vars.state.history : [];
    const seen = new Set();
    const tracks = [];
    for (const t of raw) {
      if (!t || typeof t !== 'object') continue;
      const canId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || t.id || `${t.artist || ''}::${t.title || ''}`;
      if (seen.has(canId)) continue;
      seen.add(canId);
      const thumb = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(t) : '') || t.thumbnail || t.cover || t.image || t.localThumbnail || '';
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
      : [(typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || track.image || '']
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
      if (typeof app.vars.audioEngine !== 'undefined' && app.vars.audioEngine && app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.state !== 'running') {
        app.vars.audioEngine.ctx.resume().catch(() => {});
      }
      if (track && track.platform !== 'local' && !track.isCached && typeof app.fn.enqueueStreamPrefetch === 'function') {
        app.fn.enqueueStreamPrefetch(track, { priority: true, warmBytes: true, interactive: true });
      }
    });
    card.addEventListener('mouseenter', () => {
      if (track && track.platform !== 'local' && !track.isCached && typeof app.fn.enqueueStreamPrefetch === 'function') {
        cardPrefetchTimer = setTimeout(() => {
          app.fn.enqueueStreamPrefetch(track, { priority: true, warmBytes: true });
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
          app.vars.state.isRadioQueue = true;
          app.vars.state.myWaveActive = true;
          const waveQueue = [...app.vars.myWaveCurrentTracks];
          app.fn.playTrack(track, waveQueue, curIdx);
        } else {
          app.vars.state.isRadioQueue = false;
          app.vars.state.myWaveActive = false;
          const recentTracks = app.vars.jumpBackCurrentTracks.length > 0 ? app.vars.jumpBackCurrentTracks : getJumpBackTracks();
          app.fn.playTrack(track, [...recentTracks], curIdx);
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
    if (!mode) mode = app.vars.homeMode || 'wave';
    app.vars.homeMode = mode;

    const headerLabel = document.querySelector('#section-my-wave .home-pane-label');
    if (headerLabel) {
      const waveLabel = (app.vars.state.isHotPicks && app.vars.state.hotPicksTitle) ? app.vars.state.hotPicksTitle : 'For you';
      headerLabel.textContent = (mode === 'recent') ? 'Jump back in' : (mode === 'artists' ? 'Favorite artists' : waveLabel);
      headerLabel.style.cursor = availableModes().length > 1 ? 'pointer' : 'default';
      headerLabel.style.pointerEvents = 'auto';
      if (!headerLabel._hasToggleListener) {
        headerLabel._hasToggleListener = true;
        headerLabel.addEventListener('click', () => {
          const avail = availableModes();
          if (avail.length > 1) {
            const curIdx = avail.indexOf(app.vars.homeMode);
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
      app.vars.jumpBackCurrentTracks = getJumpBackTracks();
    } else if (mode === 'artists') {
      app.vars.favArtistsCurrentList = app.fn.getFavoriteArtistsList();
    }
    const rawSource = (mode === 'recent') ? app.vars.jumpBackCurrentTracks : (mode === 'artists' ? app.vars.favArtistsCurrentList : app.vars.myWaveCurrentTracks);
    const source = (mode === 'artists')
      ? rawSource
      : (Array.isArray(rawSource) ? rawSource.filter(t => !app.fn.isTrackBlocked(t) && !app.fn.isArtistBlocked(t.artist) && !app.fn.isTrackFailedOrUnavailable(t) && Boolean(app.fn.getTrackThumbUrl(t))) : []);
    if (mode === 'wave') app.vars.myWaveCurrentTracks = source;
    else if (mode === 'recent') app.vars.jumpBackCurrentTracks = source;

    vibeGrid.innerHTML = '';

    if (!source || source.length === 0) {
      if (focusedMeta) focusedMeta.innerHTML = '';
      if (mode === 'recent') {
        vibeGrid.innerHTML = `<div class="vibe-empty-hint">Play some tracks to see them here</div>`;
      } else if (mode === 'artists') {
        vibeGrid.innerHTML = `<div class="vibe-empty-hint">Follow some artists to see them here</div>`;
      } else {
        const cachedVibe = (window.HomeCache && window.HomeCache.get('home_vibe')) || app.fn.safeJson('ailu_my_wave_cache', null)?.tracks;
        if (!cachedVibe || cachedVibe.length === 0) {
          vibeGrid.innerHTML = getWaveSpinnerHtml();
        }
      }
      app.fn.updateAmbientLight('my-wave-ambient-light', '');
      return;
    }

    const fragment = document.createDocumentFragment();
    if (mode === 'artists') {
      source.forEach((artistObj, idx) => {
        fragment.appendChild(app.fn.buildFavArtistCircleCard(artistObj, true, idx));
      });
    } else {
      source.forEach((track, idx) => {
        fragment.appendChild(buildHomeCard(track, mode, idx));
      });
    }
    vibeGrid.appendChild(fragment);

    const firstThumb = (mode === 'artists') ? '' : ((typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(source[0]) : '') || source[0].thumbnail || source[0].cover || source[0].image || '');

    if (focusedMeta && source[0]) {
      if (mode === 'artists') {
        const item = source[0];
        const pText = item.plays > 0
          ? `${app.fn.formatCount(item.plays)} play${item.plays === 1 ? '' : 's'}`
          : (item.fans > 0 ? `${app.fn.formatCount(item.fans)} listeners` : '0 plays');
        focusedMeta.innerHTML = `
          <div class="my-wave-focused-title" id="my-wave-focused-title">${app.vars.escapeHtml(item.name || 'Unknown')}</div>
          <div class="my-wave-focused-artist" id="my-wave-focused-artist">${app.vars.escapeHtml(pText)}</div>
        `;
        const titleEl = document.getElementById('my-wave-focused-title');
        const artistEl = document.getElementById('my-wave-focused-artist');
        if (titleEl) app.fn.updateTextFade(titleEl);
        if (artistEl) app.fn.updateTextFade(artistEl);
        app.fn.updateAmbientLight('my-wave-ambient-light', '');
      } else {
        focusedMeta.innerHTML = `
          <div class="my-wave-focused-title" id="my-wave-focused-title">${app.vars.escapeHtml(source[0].title || 'Untitled')}</div>
          <div class="my-wave-focused-artist" id="my-wave-focused-artist">${app.vars.escapeHtml(source[0].artist || 'Unknown')}</div>
        `;
        const titleEl = document.getElementById('my-wave-focused-title');
        const artistEl = document.getElementById('my-wave-focused-artist');
        if (titleEl) app.fn.updateTextFade(titleEl);
        if (artistEl) app.fn.updateTextFade(artistEl);
        app.fn.updateAmbientLight('my-wave-ambient-light', firstThumb);
      }
    }

    vibeGrid.scrollLeft = 0;
    vibeGrid._focusedIndex = -1;
    updateCoverflowCards(vibeGrid, document.getElementById('my-wave-focused-title'), document.getElementById('my-wave-focused-artist'), document.getElementById('my-wave-ambient-light'), source);
    app.fn.refreshOverflowFades();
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
      if (m === app.vars.homeMode) btn.classList.add('active');
      btn.addEventListener('click', () => {
        if (m !== app.vars.homeMode) {
          const curIdx = avail.indexOf(app.vars.homeMode);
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
    const curIdx = avail.indexOf(app.vars.homeMode);
    if (curIdx === -1) return;
    const targetIdx = curIdx + dir;
    if (targetIdx < 0 || targetIdx >= avail.length) return;
    const newMode = avail[targetIdx];
    if (newMode === app.vars.homeMode) return;

    app.vars.homeMode = newMode;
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

    if (!avail.includes(app.vars.homeMode)) {
      app.vars.homeMode = avail[0];
      localStorage.setItem('ailu_home_pane', app.vars.homeMode);
    }

    updateHomeDots();
    renderHomeCarousel(app.vars.homeMode);
    app.fn.syncHomeAmbientVisibility();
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

function syncDiscoverWheelListener(enableCoverflowWheel) {
    if (!app.vars.viewDiscoverEl) return;
    if (enableCoverflowWheel && !app.vars.discoverWheelBound) {
      app.vars.viewDiscoverEl.addEventListener('wheel', app.vars.handleDiscoverCoverflowWheel, { passive: false });
      app.vars.discoverWheelBound = true;
    } else if (!enableCoverflowWheel && app.vars.discoverWheelBound) {
      app.vars.viewDiscoverEl.removeEventListener('wheel', app.vars.handleDiscoverCoverflowWheel, { passive: false });
      app.vars.discoverWheelBound = false;
    }
  }

function renderVibeCards(tracks) {
    if (!Array.isArray(tracks)) return;
    app.vars.state.vibeTracks = tracks;
    app.vars.myWaveCurrentTracks = tracks;
    app.vars.currentWaveFocusedIndex = 0;
    if (typeof renderHomeCarousel === 'function') renderHomeCarousel('wave');
  }

async function fetchPersonalVibe(forceRefresh = false) {
    const cachedVibe = !forceRefresh && ((window.HomeCache && window.HomeCache.get('home_vibe')) || app.fn.safeJson('ailu_my_wave_cache', null)?.tracks);
    if (cachedVibe && Array.isArray(cachedVibe) && cachedVibe.length > 0) {
      app.vars.state.vibeTracks = cachedVibe.filter(t => !app.fn.isTrackBlocked(t) && !app.fn.isArtistBlocked(t.artist) && !app.fn.isTrackFailedOrUnavailable(t) && Boolean(app.fn.getTrackThumbUrl(t)));
      app.vars.myWaveCurrentTracks = app.vars.state.vibeTracks;
      renderVibeCards(app.vars.state.vibeTracks);
      if (typeof renderSpotifyHome === 'function') renderSpotifyHome();
      const item = window.HomeCache && window.HomeCache.store && window.HomeCache.store['home_vibe'];
      const ts = (item && item.ts) ? item.ts : (app.fn.safeJson('ailu_my_wave_cache', null)?.ts || 0);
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
      app.vars.jumpBackCurrentTracks = getJumpBackTracks();
      initHomeHero();
    }
    if (availableModes().length === 0) return false;

    if (!getAdv('my_wave', true)) {
      if (app.vars.homeMode === 'recent') {
        renderHomeCarousel('recent');
      } else if (app.vars.homeMode === 'artists') {
        renderHomeCarousel('artists');
      }
      return false;
    }

    const vibeGrid = document.getElementById('home-vibe-grid');
    const focusedMeta = document.getElementById('my-wave-focused-meta');
    const cachedVibe = (window.HomeCache && window.HomeCache.get('home_vibe')) || app.fn.safeJson('ailu_my_wave_cache', null)?.tracks;

    if (!isRefresh && focusedMeta && app.vars.homeMode === 'wave' && app.vars.myWaveCurrentTracks.length === 0 && (!cachedVibe || cachedVibe.length === 0)) {
      focusedMeta.innerHTML = `
        <div class="my-wave-skeleton-title-bar skeleton-shimmer"></div>
        <div class="my-wave-skeleton-artist-bar skeleton-shimmer"></div>
      `;
    }

    if (!isRefresh && vibeGrid && app.vars.homeMode === 'wave' && app.vars.myWaveCurrentTracks.length === 0 && (!cachedVibe || cachedVibe.length === 0)) {
      vibeGrid.style.opacity = '1';
      vibeGrid.innerHTML = getWaveSpinnerHtml();
    }

    try {
      const profile = await app.fn.computeTasteProfile();
      const vibePayload = {
        history: (app.vars.state.history || []).slice(0, 30),
        favorites: (app.vars.state.favorites || []).slice(0, 25),
        platform: 'youtube',
        limit: 10,
        clientProfile: profile,
        seeds: profile.seeds,
        avoid: app.fn.getWaveAvoid()
      };
      if (isRefresh) {
        vibePayload.refresh = true;
      }
      let uniqueTracks = [];
      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/vibe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(vibePayload)
        });

        const data = await res.json();
        if (data && data.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
          const seenIds = new Set();
          const seenKeys = new Set();
          for (const t of data.tracks) {
            if (app.fn.isTrackBlocked(t) || app.fn.isArtistBlocked(t.artist) || app.fn.isTrackFailedOrUnavailable(t) || !app.fn.getTrackThumbUrl(t)) continue;
            const cid = app.fn.getTrackCanonicalId(t);
            const nkey = app.fn.getTrackNormalizedKey(t.artist, t.title);
            if (!seenIds.has(cid) && !seenKeys.has(nkey)) {
              seenIds.add(cid);
              seenKeys.add(nkey);
              uniqueTracks.push(t);
            }
          }
          if (uniqueTracks.length > 0) {
            app.vars.state.vibeTracks = uniqueTracks;
            try { localStorage.setItem('ailu_my_wave_cache', JSON.stringify({ ts: Date.now(), tracks: app.vars.state.vibeTracks })); } catch (_) {}
            if (window.HomeCache) {
              window.HomeCache.set('home_vibe', uniqueTracks);
            }
          }
        }
      } catch (_) {}

      app.vars.state.isHotPicks = false;
      app.vars.state.hotPicksTitle = '';

      if (uniqueTracks.length < 5) {
        try {
          const hotRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/hot?limit=12`);
          const hotData = await hotRes.json();
          if (hotData && hotData.success && Array.isArray(hotData.tracks) && hotData.tracks.length > 0) {
            uniqueTracks = hotData.tracks.filter(t => !app.fn.isTrackBlocked(t) && !app.fn.isArtistBlocked(t.artist) && !app.fn.isTrackFailedOrUnavailable(t) && Boolean(app.fn.getTrackThumbUrl(t)));
            app.vars.state.isHotPicks = true;
            app.vars.state.hotPicksTitle = hotData.title || `Hot picks ${new Date().getFullYear()}`;
          }
        } catch (_) {}
      }

      if (uniqueTracks.length === 0) {
        if (!isRefresh) {
          app.vars.myWaveCurrentTracks = [];
          if (app.vars.homeMode === 'wave') {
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
                  if (app.vars.el.btnRefreshVibe) app.vars.el.btnRefreshVibe.click();
                  else loadHomePage(true);
                });
              }
            }
            app.fn.updateAmbientLight('my-wave-ambient-light', '');
          }
        }
        return false;
      }

      if (!app.vars.state.isHotPicks) uniqueTracks = app.fn.blendFavoritesIntoWave(uniqueTracks);
      uniqueTracks = uniqueTracks.filter(t => !app.fn.isTrackBlocked(t) && !app.fn.isArtistBlocked(t.artist) && !app.fn.isTrackFailedOrUnavailable(t) && Boolean(app.fn.getTrackThumbUrl(t)));
      app.vars.myWaveCurrentTracks = uniqueTracks;
      app.vars.state.vibeTracks = uniqueTracks;
      try { localStorage.setItem('ailu_my_wave_cache', JSON.stringify({ ts: Date.now(), tracks: app.vars.state.vibeTracks })); } catch (_) {}
      if (window.HomeCache) {
        window.HomeCache.set('home_vibe', uniqueTracks);
      }
      app.vars.currentWaveFocusedIndex = 0;
      if (app.vars.homeMode === 'wave') {
        if (vibeGrid) {
          vibeGrid.style.transition = 'none';
          vibeGrid.style.opacity = '0';
        }
        renderHomeCarousel('wave');
        app.vars.currentWaveFocusedIndex = 0;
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
        app.vars.myWaveCurrentTracks = [];
        if (app.vars.homeMode === 'wave') {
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
                if (app.vars.el.btnRefreshVibe) app.vars.el.btnRefreshVibe.click();
                else loadHomePage(true);
              });
            }
          }
          app.fn.updateAmbientLight('my-wave-ambient-light', '');
        }
      }
      return false;
    }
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

    const favCount = (app.vars.state.favorites || []).length;
    const rawHist = Array.isArray(app.vars.state.history) ? app.vars.state.history : [];
    const seenTracks = new Set();
    const recentTracks = [];
    for (const t of rawHist) {
      if (!t) continue;
      const canId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || t.id || `${t.artist || ''}::${t.title || ''}`;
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
        <div class="sp-tile-title sp-fade">${app.vars.escapeHtml(app.fn.t('Liked songs'))}</div>
        ${favCount > 0 ? `<div class="sp-tile-sub sp-fade">${favCount} songs</div>` : ''}
      </div>
    `;
    likedTile.addEventListener('click', () => {
      app.fn.switchView('favorites');
    });
    container.appendChild(likedTile);

    recentTracks.forEach(track => {
      const tile = document.createElement('div');
      tile.className = 'sp-tile';
      const thumb = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || '';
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
        app.fn.playTrack(track);
      });
      container.appendChild(tile);
    });

    if (recentTracks.length < 5 && Array.isArray(app.vars.state.playlists)) {
      const needed = 5 - recentTracks.length;
      const playlists = app.vars.state.playlists.slice(0, needed);
      playlists.forEach(pl => {
        const tile = document.createElement('div');
        tile.className = 'sp-tile';
        const plThumb = pl.cover || (pl.tracks && pl.tracks[0] ? app.fn.getTrackThumbUrl(pl.tracks[0]) : '');
        applyCoverTintToCard(tile, plThumb);
        const coverDiv = document.createElement('div');
        coverDiv.className = 'playlist-cover-art';
        app.fn.renderPlaylistCover(coverDiv, pl, 64);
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
          app.fn.openPlaylistDetail(pl.id);
        });
        container.appendChild(tile);
      });
    }
    app.fn.refreshOverflowFades(container);
  }

function getMix4Covers(mix) {
    if (!mix || !Array.isArray(mix.tracks)) return [];
    const covers = [];
    const seen = new Set();
    for (const t of mix.tracks) {
      if (!t) continue;
      const c = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(t) : '') || t.thumbnail || t.cover || '';
      if (c && !seen.has(c)) {
        seen.add(c);
        covers.push(c);
        if (covers.length === 4) break;
      }
    }
    if (covers.length < 4) {
      for (const t of mix.tracks) {
        if (!t) continue;
        const c = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(t) : '') || t.thumbnail || t.cover || '';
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
    try { add(app.fn.getTrackThumbUrl(track)); } catch (_) {}
    add(track.thumbnail);
    add(track.cover);
    add(track.image);
    add(track.artworkUrl);
    const id = String(track.id || '');
    if (/^[A-Za-z0-9_-]{11}$/.test(id) && !/^(cand_|dz_|it_|sp_|ym_)/i.test(id)) {
      add('https://i.ytimg.com/vi/' + id + '/hqdefault.jpg');

      add('https://i.ytimg.com/vi/' + id + '/mqdefault.jpg');
    }
    return out;
  }

function coverCandidatesFromTracks(tracks, max = 8) {
    const out = [];
    (Array.isArray(tracks) ? tracks.slice(0, max) : []).forEach(t => {
      coverCandidates(t).forEach(u => { if (!out.includes(u)) out.push(u); });
    });
    return out;
  }

function appendCoverImage(wrap, cover) {
    const list = (Array.isArray(cover) ? cover : [cover]).filter(Boolean);
    if (list.length === 0) {
      const card = wrap?.closest?.('.my-wave-track-card');
      if (card) {
        card.remove();
        return null;
      }
      showCoverPlaceholder(wrap);
      return null;
    }
    const img = document.createElement('img');
    img.alt = '';
    let attempt = 0;
    img.addEventListener('error', () => {
      attempt++;
      if (attempt < list.length) {
        img.src = list[attempt];
      } else {
        const card = img.closest?.('.my-wave-track-card') || wrap?.closest?.('.my-wave-track-card');
        if (card) {
          card.remove();
        } else {
          showCoverPlaceholder(wrap);
        }
      }
    });
    img.src = list[0];
    wrap.appendChild(img);
    return img;
  }

function spCard({ cover, gridCovers, title, sub, onClick, isExplicit = false, prefetchTrackObj = null }) {
    const card = document.createElement('div');
    card.className = 'sp-card';
    applyCoverTintToCard(card, (gridCovers && gridCovers[0]) || cover);

    const coverWrap = document.createElement('div');
    coverWrap.className = 'sp-card-cover';
    if (gridCovers && Array.isArray(gridCovers) && gridCovers.length >= 4) {
      const grid = document.createElement('div');
      grid.className = 'sp-grid-cover';
      gridCovers.slice(0, 4).forEach(c => {
        const gImg = document.createElement('img');
        gImg.alt = '';
        gImg.addEventListener('error', () => { gImg.style.visibility = 'hidden'; });
        gImg.src = c || '';
        grid.appendChild(gImg);
      });
      coverWrap.appendChild(grid);
    } else {
      appendCoverImage(coverWrap, cover);
    }

    const titleEl = document.createElement('div');
    titleEl.className = 'sp-card-title sp-fade';
    titleEl.textContent = title || '';

    const subEl = document.createElement('div');
    subEl.className = 'sp-card-sub sp-fade';
    if (isExplicit) {
      const badge = document.createElement('span');
      badge.className = 'explicit-badge';
      badge.title = 'Explicit';
      badge.textContent = 'E';
      subEl.appendChild(badge);
    }
    const subText = document.createTextNode(sub || '');
    subEl.appendChild(subText);

    card.appendChild(coverWrap);
    card.appendChild(titleEl);
    card.appendChild(subEl);

    if (prefetchTrackObj && prefetchTrackObj.platform !== 'local' && !prefetchTrackObj.isCached) {
      let spHoverTimer = null;
      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (typeof app.vars.audioEngine !== 'undefined' && app.vars.audioEngine && app.vars.audioEngine.ctx && app.vars.audioEngine.ctx.state !== 'running') {
          app.vars.audioEngine.ctx.resume().catch(() => {});
        }
        if (typeof app.fn.enqueueStreamPrefetch === 'function') {
          app.fn.enqueueStreamPrefetch(prefetchTrackObj, { priority: true, warmBytes: true, interactive: true });
        }
      });
      card.addEventListener('mouseenter', () => {
        spHoverTimer = setTimeout(() => {
          if (typeof app.fn.enqueueStreamPrefetch === 'function') {
            app.fn.enqueueStreamPrefetch(prefetchTrackObj, { priority: true, warmBytes: true });
          }
        }, 180);
      });
      card.addEventListener('mouseleave', () => {
        if (spHoverTimer) {
          clearTimeout(spHoverTimer);
          spHoverTimer = null;
        }
      });
    }
    if (typeof onClick === 'function') {
      card.addEventListener('click', onClick);
    }
    return card;
  }

function detectUserMusicRegion() {
    const sample = [...(app.vars.state.favorites || []), ...(app.vars.state.history || [])];
    let cyrCount = 0;
    let uaCount = 0;
    for (const t of sample) {
      if (!t) continue;
      const str = `${t.title || ''} ${t.artist || ''}`;
      if (/[а-яёіїєґ]/i.test(str)) cyrCount++;
      if (/[іїєґ]/i.test(str)) uaCount++;
    }
    const uiLang = (localStorage.getItem('ailu_ui_lang') || '').toLowerCase();
    if (uiLang === 'uk' || (sample.length > 0 && uaCount / sample.length >= 0.15)) return 'ua';
    if (uiLang === 'ru' || (sample.length > 0 && cyrCount / sample.length >= 0.18) || (navigator.languages || []).some(l => /^ru/i.test(l))) return 'ru';
    if (uiLang === 'kz') return 'kz';
    const hasCyrPlaylist = (app.vars.state.playlists || []).some(p => p && p.name && /[а-яёіїєґ]/i.test(p.name));
    if (hasCyrPlaylist) return 'ru';
    return 'us';
  }

async function renderTrending() {
    const sec = document.getElementById('sp-trend-sec');
    const row = document.getElementById('sp-trend');
    if (!sec || !row) return;
    if (!getAdv('my_wave', true)) {
      sec.hidden = true;
      return;
    }

    const region = detectUserMusicRegion();
    const artistCounts = new Map();
    const allTracks = [...(app.vars.state.favorites || []), ...(app.vars.state.history || [])];
    for (const t of allTracks) {
      const art = (t && (t.artist || t.uploader || '')).trim();
      if (art && !/^unknown artist$/i.test(art)) {
        artistCounts.set(art, (artistCounts.get(art) || 0) + 1);
      }
    }
    const topArtists = [...artistCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(e => e[0]);

    const cachedTrendRegion = localStorage.getItem('ailu_trending_region');
    const regionMatches = cachedTrendRegion === region;

    const cachedTrend = regionMatches ? ((window.HomeCache && window.HomeCache.get('home_trending')) || app.fn.safeJson('ailu_trending_cache', null)?.tracks) : null;
    const rawLocal = regionMatches ? app.fn.safeJson('ailu_trending_cache', null) : null;
    const cacheItem = (regionMatches && window.HomeCache && window.HomeCache.store) ? window.HomeCache.store['home_trending'] : null;
    const cacheTs = (cacheItem && cacheItem.ts) ? cacheItem.ts : (rawLocal?.ts || 0);
    const isFresh = regionMatches && cacheTs > 0 && (Date.now() - cacheTs < 12 * 3600 * 1000);

    if (cachedTrend && cachedTrend.length > 0) {
      renderTrendingCards(row, cachedTrend);
      sec.hidden = false;
      if (isFresh) {
        return;
      }
    } else {
      sec.hidden = false;
      row.innerHTML = `
        <div class="m3-spinner-container" style="margin: 24px auto; grid-column: 1 / -1;">
          <svg class="m3-circular-progress" viewBox="0 0 48 48">
            <circle class="m3-spinner-track" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
            <circle class="m3-spinner-head" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
          </svg>
        </div>
      `;
    }

    try {
      const port = app.vars.state.serverPort || 38472;
      const res = await fetch(`http://127.0.0.1:${port}/api/trending?region=${encodeURIComponent(region)}&artists=${encodeURIComponent(topArtists.join(','))}`);
      const data = await res.json();
      if (data && data.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
        localStorage.setItem('ailu_trending_region', region);
        if (window.HomeCache) {
          window.HomeCache.set('home_trending', data.tracks);
        }
        try {
          localStorage.setItem('ailu_trending_cache', JSON.stringify({ ts: Date.now(), tracks: data.tracks }));
        } catch (_) {}
        renderTrendingCards(row, data.tracks);
        sec.hidden = false;
      } else if (!cachedTrend || cachedTrend.length === 0) {
        sec.hidden = true;
      }
    } catch (_) {
      if (!cachedTrend || cachedTrend.length === 0) {
        sec.hidden = true;
      }
    }
  }

function renderTrendingCards(row, tracks) {
    if (!row) return;
    const filteredTracks = (tracks || []).filter(t => !app.fn.isTrackBlocked(t) && !app.fn.isArtistBlocked(t.artist) && !app.fn.isTrackFailedOrUnavailable(t) && Boolean(app.fn.getTrackThumbUrl(t)));
    const sig = filteredTracks.map(t => t.id).join(',');
    if (row._lastHomeSig === sig && row.children.length > 0) return;
    row._lastHomeSig = sig;
    row.innerHTML = '';
    if (typeof app.fn.prefetchTrackMetaList === 'function' && filteredTracks.length > 0) {
      app.fn.prefetchTrackMetaList(filteredTracks, 4);
    }
    const isSpTrend = row.id === 'sp-trend';
    filteredTracks.forEach((track, idx) => {
      const card = spCard({
        cover: (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || '',
        title: track.title || 'Untitled',
        sub: track.artist || track.uploader || 'Unknown artist',
        isExplicit: app.fn.isTrackExplicit(track),
        prefetchTrackObj: track,
        onClick: () => {
          app.vars.state.isRadioQueue = false;
          app.fn.playTrack(track, [...filteredTracks], idx);
        }
      });
      if (isSpTrend) {
        const coverWrap = card.querySelector('.sp-card-cover');
        if (coverWrap) {
          const listenersStr = track.listenersText || ((Math.floor((idx * 173 + 240) % 900) + 120) + 'K');
          const badge = document.createElement('div');
          badge.className = 'sp-trend-listeners';
          badge.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="13px" width="13px" fill="currentColor"><path d="M7.15,17.65V6.35q0-0.7 0.47-1.14t1.1-0.44q0.2,0 0.43,0.05T9.58,5l8.9,5.67q0.35,0.22 0.54,0.59T19.2,12t-0.19,0.74q-0.19,0.36-0.54,0.59L9.58,19q-0.2,0.13-0.43,0.18T8.73,19.23q-0.63,0-1.1-0.44T7.15,17.65Z"/></svg><span>${app.vars.escapeHtml(listenersStr)}</span>`;
          coverWrap.appendChild(badge);
        }
      }
      row.appendChild(card);
    });
    app.fn.bindHorizontalWheel(row);
    requestAnimationFrame(() => app.fn.updateRowFade(row));
    app.fn.refreshOverflowFades(row);
  }

function getLocalDateString() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

async function planMixes() {
    const profile = await app.fn.computeTasteProfile(40);
    const seeds = (profile && Array.isArray(profile.seeds)) ? profile.seeds : [];
    if (seeds.length === 0) return [];

    const artistMap = new Map();
    for (const s of seeds) {
      if (!s || !s.artist) continue;
      const norm = app.fn.normalizeArtistName(s.artist);
      if (!norm) continue;
      if (!artistMap.has(norm)) {
        artistMap.set(norm, { name: s.artist, tracks: [] });
      }
      artistMap.get(norm).tracks.push(s);
    }

    // Also seed Daily Mixes from liked/onboarding artists when a new user has no track history yet
    const likedTopArtists = Array.isArray(profile?.topArtists) ? profile.topArtists : [];
    for (const artName of likedTopArtists) {
      if (!artName || typeof artName !== 'string') continue;
      const norm = app.fn.normalizeArtistName(artName);
      if (!norm || artistMap.has(norm)) continue;
      artistMap.set(norm, {
        name: artName.trim(),
        tracks: [{ artist: artName.trim(), title: '', weight: 4 }]
      });
    }

    const artists = [];
    for (const [norm, entry] of artistMap.entries()) {
      entry.tracks.sort(() => Math.random() - 0.5);
      const topTracks = entry.tracks.slice(0, 2);
      const summedWeight = topTracks.reduce((sum, t) => sum + (t.weight || 0), 0);
      artists.push({
        norm,
        name: entry.name,
        tracks: topTracks,
        weight: summedWeight
      });
    }

    artists.sort((a, b) => b.weight - a.weight);
    const topArtists = artists.slice(0, 28);
    topArtists.sort((a, b) => (b.weight * (0.65 + Math.random() * 0.7)) - (a.weight * (0.65 + Math.random() * 0.7)));
    if (topArtists.length < 1) return [];

    const bucketCount = topArtists.length >= 4 ? Math.min(5, Math.floor(topArtists.length / 2)) : topArtists.length;
    const buckets = [];
    for (let i = 0; i < bucketCount; i++) {
      buckets.push({
        title: `Daily Mix ${i + 1}`,
        artists: [],
        seeds: []
      });
    }

    topArtists.forEach((art, rank) => {
      const b = buckets[rank % bucketCount];
      b.artists.push(art.name);
      b.seeds.push(...art.tracks);
    });

    buckets.forEach(b => {
      if (b.seeds.length > 6) b.seeds = b.seeds.slice(0, 6);
    });

    let validBuckets = buckets.filter(b => b.artists.length >= 1);
    if (validBuckets.length === 0 && buckets.length > 0) {
      validBuckets = [buckets[0]];
    }

    validBuckets.forEach((b, i) => {
      b.id = `daily-mix-${i + 1}`;
      b.title = `Daily Mix ${i + 1}`;
    });

    return validBuckets;
  }

async function generateDailyMixes(force = false) {
    if (!getAdv('my_wave', true)) return null;
    const sp = (localStorage.getItem('ailu_home_layout') || 'spotify') === 'spotify';
    if (!sp) return null;

    const today = getLocalDateString();
    let cached = (window.HomeCache && window.HomeCache.get('daily_mixes', 24 * 3600 * 1000)) || app.fn.safeJson(app.vars.MIX_KEY, null);
    if (!cached) {
      try {
        const raw = localStorage.getItem(app.vars.MIX_KEY);
        if (raw) cached = JSON.parse(raw);
      } catch (_) {}
    }

    if (!force && cached && cached.day === today && Array.isArray(cached.mixes) && cached.mixes.length > 0) {
      const seenDayKeys = new Set();
      const seenDayIds = new Set();
      if (Array.isArray(app.vars.myWaveCurrentTracks)) {
        app.vars.myWaveCurrentTracks.forEach(t => {
          if (!t) return;
          const k = (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function')
            ? app.fn.getTrackNormalizedKey(t.artist, t.title)
            : '';
          if (k) seenDayKeys.add(k);
          const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
          if (cid) seenDayIds.add(cid);
        });
      }
      cached.mixes.forEach(m => {
        if (Array.isArray(m.tracks)) {
          const seenInMix = [];
          m.tracks = m.tracks.filter(tr => {
            if (app.fn.isTrackBlocked(tr) || app.fn.isArtistBlocked(tr.artist) || app.fn.isTrackFailedOrUnavailable(tr) || !app.fn.getTrackThumbUrl(tr)) return false;
            const k = (tr && tr.artist && tr.title && typeof app.fn.getTrackNormalizedKey === 'function')
              ? app.fn.getTrackNormalizedKey(tr.artist, tr.title)
              : '';
            const cid = (tr && typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(tr) : '') || (tr && tr.id ? String(tr.id).trim() : '');
            if (cid && seenDayIds.has(cid)) return false;
            if (k && seenDayKeys.has(k)) return false;
            if (seenInMix.some(existing => app.fn.isDuplicateOrVariantTrack(tr, existing))) return false;
            if (cid) seenDayIds.add(cid);
            if (k) seenDayKeys.add(k);
            seenInMix.push(tr);
            return true;
          });
        }
      });
      return cached;
    }

    if (app.vars.state.mixesBusy) return cached;
    app.vars.state.mixesBusy = true;
    if (typeof window.beginBusy === 'function') window.beginBusy('vibe');

    let buckets = [];
    try {
      buckets = await planMixes();
    } catch (_) {}

    app.vars.state._plannedMixCount = buckets.length;
    if (typeof renderMadeForYou === 'function') renderMadeForYou();

    const generatedMixes = [];
    const usedDayTrackKeys = new Set();
    const usedDayTrackIds = new Set();

    if (Array.isArray(app.vars.myWaveCurrentTracks)) {
      app.vars.myWaveCurrentTracks.forEach(t => {
        if (!t) return;
        const k = (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function')
          ? app.fn.getTrackNormalizedKey(t.artist, t.title)
          : '';
        if (k) usedDayTrackKeys.add(k);
        const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        if (cid) usedDayTrackIds.add(cid);
      });
    }

    try {
      const profile = await app.fn.computeTasteProfile();
      for (let i = 0; i < buckets.length; i++) {
        const bucket = buckets[i];
        const baseAvoid = typeof app.fn.getWaveAvoid === 'function' ? app.fn.getWaveAvoid() : { keys: [], artists: [], ids: [] };
        const avoidKeys = Array.from(new Set([
          ...(Array.isArray(baseAvoid?.keys) ? baseAvoid.keys : []),
          ...usedDayTrackKeys
        ]));
        const avoidIds = Array.from(new Set([
          ...(Array.isArray(baseAvoid?.ids) ? baseAvoid.ids : []),
          ...usedDayTrackIds
        ]));
        const payload = {
          history: (app.vars.state.history || []).slice(0, 30),
          favorites: (app.vars.state.favorites || []).slice(0, 25),
          platform: 'youtube',
          limit: 20,
          clientProfile: profile,
          seeds: bucket.seeds,
          avoid: {
            keys: avoidKeys,
            artists: Array.isArray(baseAvoid?.artists) ? baseAvoid.artists : [],
            ids: avoidIds
          }
        };

        try {
          const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/vibe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (data && data.success && Array.isArray(data.tracks)) {
            const uniqueMixTracks = [];
            for (const tr of data.tracks) {
              if (app.fn.isTrackBlocked(tr) || app.fn.isArtistBlocked(tr.artist) || app.fn.isTrackFailedOrUnavailable(tr) || !app.fn.getTrackThumbUrl(tr)) continue;
              const k = (tr && tr.artist && tr.title && typeof app.fn.getTrackNormalizedKey === 'function')
                ? app.fn.getTrackNormalizedKey(tr.artist, tr.title)
                : '';
              const cid = (tr && typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(tr) : '') || (tr && tr.id ? String(tr.id).trim() : '');
              if (cid && usedDayTrackIds.has(cid)) continue;
              if (k && usedDayTrackKeys.has(k)) continue;
              if (uniqueMixTracks.some(existing => app.fn.isDuplicateOrVariantTrack(tr, existing))) continue;
              if (cid) usedDayTrackIds.add(cid);
              if (k) usedDayTrackKeys.add(k);
              uniqueMixTracks.push(tr);
            }
            if (uniqueMixTracks.length >= 4) {
              const mixSeed = (uniqueMixTracks[0]?.id || '') + (uniqueMixTracks[1]?.id || '') + Date.now().toString(36);
              const mixId = 'dm_' + today + '_' + (i + 1) + '_' + crypto.createHash('md5').update(mixSeed).digest('hex').slice(0, 8);
              generatedMixes.push({
                id: mixId,
                title: 'Daily Mix ' + (i + 1),
                type: 'Daily Mix',
                isDailyMix: true,
                artists: bucket.artists,
                tracks: uniqueMixTracks
              });
              localStorage.setItem(app.vars.MIX_KEY, JSON.stringify({
                day: today,
                mixes: generatedMixes
              }));
              if (window.HomeCache) {
                window.HomeCache.set('daily_mixes', { day: today, mixes: generatedMixes });
              }
              if (typeof renderMadeForYou === 'function') renderMadeForYou();
            }
          }
        } catch (err) {
          break;
        }
      }
    } catch (err) {
    } finally {
      app.vars.state.mixesBusy = false;
      delete app.vars.state._plannedMixCount;
      if (typeof window.endBusy === 'function') window.endBusy('vibe');
      localStorage.setItem(app.vars.MIX_KEY, JSON.stringify({
        day: today,
        mixes: generatedMixes
      }));
      if (window.HomeCache && generatedMixes.length > 0) {
        window.HomeCache.set('daily_mixes', { day: today, mixes: generatedMixes });
      }
      if (typeof renderMadeForYou === 'function') renderMadeForYou();
    }
    return { day: today, mixes: generatedMixes };
  }

function renderMadeForYou() {
    const sec = document.getElementById('sp-made-sec');
    const row = document.getElementById('sp-made');
    if (!sec || !row) return;

    if (!getAdv('my_wave', true)) {
      sec.hidden = true;
      return;
    }

    const today = getLocalDateString();
    let cached = (window.HomeCache && window.HomeCache.get('daily_mixes', 24 * 3600 * 1000)) || app.fn.safeJson(app.vars.MIX_KEY, null);
    if (!cached) {
      try {
        const raw = localStorage.getItem(app.vars.MIX_KEY);
        if (raw) cached = JSON.parse(raw);
      } catch (_) {}
    }

    const mixes = (cached && cached.day === today && Array.isArray(cached.mixes)) ? cached.mixes : [];
    const hasWave = Array.isArray(app.vars.myWaveCurrentTracks) && app.vars.myWaveCurrentTracks.length > 0;

    if (!cached || cached.day !== today) {
      setTimeout(() => {
        if (!app.vars.state.mixesBusy) generateDailyMixes(false);
      }, 3000);
    }

    if (!hasWave && mixes.length === 0 && !app.vars.state.mixesBusy) {
      sec.hidden = true;
      return;
    }

    sec.hidden = false;
    const sig = hasWave + '|' + (app.vars.myWaveCurrentTracks[0]?.id || '') + '|' + mixes.map(m => m.id + ':' + m.tracks.length).join(',') + '|' + Boolean(app.vars.state.mixesBusy);
    if (row._lastHomeSig === sig && row.children.length > 0) return;
    row._lastHomeSig = sig;
    row.innerHTML = '';
    if (hasWave && typeof app.fn.prefetchTrackMetaList === 'function' && Array.isArray(app.vars.myWaveCurrentTracks) && app.vars.myWaveCurrentTracks.length > 0) {
      app.fn.prefetchTrackMetaList(app.vars.myWaveCurrentTracks, 2);
    }

    let myWaveCard;
    if (hasWave) {
      myWaveCard = spCard({
        cover: coverCandidatesFromTracks(app.vars.myWaveCurrentTracks),
        title: 'For you',
        sub: 'Based on your taste',
        onClick: app.fn.playMyWave
      });
    } else {
      myWaveCard = document.createElement('div');
      myWaveCard.className = 'sp-card';
      const coverWrap = document.createElement('div');
      coverWrap.className = 'sp-card-cover';
      coverWrap.style.display = 'flex';
      coverWrap.style.alignItems = 'center';
      coverWrap.style.justifyContent = 'center';
      coverWrap.innerHTML = `
        <div class="m3-spinner-container" style="width: 32px; height: 32px; background: transparent;">
          <svg class="m3-circular-progress" viewBox="0 0 48 48" style="width: 24px; height: 24px;">
            <circle class="m3-spinner-track" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
            <circle class="m3-spinner-head" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
          </svg>
        </div>
      `;
      const titleEl = document.createElement('div');
      titleEl.className = 'sp-card-title sp-fade';
      titleEl.textContent = 'For you';
      const subEl = document.createElement('div');
      subEl.className = 'sp-card-sub sp-fade';
      subEl.textContent = 'Based on your taste';
      myWaveCard.appendChild(coverWrap);
      myWaveCard.appendChild(titleEl);
      myWaveCard.appendChild(subEl);
      myWaveCard.addEventListener('click', app.fn.playMyWave);
    }
    row.appendChild(myWaveCard);

    mixes.forEach((mix, i) => {
      const fourCovers = getMix4Covers(mix);
      const cover = coverCandidatesFromTracks(mix.tracks);

      let sub = '';
      if (mix && Array.isArray(mix.tracks) && mix.tracks.length > 0) {
        const counts = new Map();
        const order = [];
        for (const t of mix.tracks) {
          const raw = t.artist || t.uploader;
          if (!raw || typeof raw !== 'string') continue;
          const names = raw.split(/[,/&;•|]|\s+(?:feat|ft|featuring)\.?\s+/i)
            .map(s => s.trim().replace(/^\.+\s*/, '').replace(/^[-–—]\s*/, ''))
            .filter(Boolean);
          for (const name of names) {
            const clean = typeof stripYoutubeTopic === 'function' ? stripYoutubeTopic(name).trim() : name.trim();
            if (!clean || clean.toLowerCase() === 'various artists' || clean.toLowerCase() === 'unknown artist') continue;
            if (!counts.has(clean)) {
              counts.set(clean, 1);
              order.push(clean);
            } else {
              counts.set(clean, counts.get(clean) + 1);
            }
          }
        }
        order.sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0));
        if (order.length === 0 && Array.isArray(mix.artists) && mix.artists.length > 0) {
          mix.artists.forEach(a => {
            const clean = typeof stripYoutubeTopic === 'function' ? stripYoutubeTopic(a).trim() : String(a).trim();
            if (clean && !order.includes(clean)) order.push(clean);
          });
        }
        if (order.length <= 3) {
          sub = order.join(', ');
        } else {
          sub = order.slice(0, 3).join(', ') + '...';
        }
      } else if (Array.isArray(mix.artists) && mix.artists.length > 0) {
        const cleanList = mix.artists.map(a => typeof stripYoutubeTopic === 'function' ? stripYoutubeTopic(a).trim() : String(a).trim()).filter(Boolean);
        sub = cleanList.slice(0, 3).join(', ') + (cleanList.length > 3 ? '...' : '');
      }

      const card = spCard({
        cover,
        gridCovers: fourCovers.length >= 4 ? fourCovers : null,
        title: mix.title || `Daily Mix ${i + 1}`,
        sub,
        onClick: () => {
          if (mix.tracks && mix.tracks.length > 0) {
            app.fn.openAlbum({
              id: mix.id || `daily-mix-${i + 1}`,
              title: mix.title || `Daily Mix ${i + 1}`,
              type: 'Daily Mix',
              isDailyMix: true,
              artist: (mix.artists && mix.artists.length > 0) ? mix.artists.join(', ') : 'Daily Mix',
              trackCount: mix.tracks.length,
              tracks: [...mix.tracks],
              gridCovers: fourCovers.length >= 4 ? fourCovers : null,
              cover: cover
            });
          }
        }
      });
      row.appendChild(card);
    });

    if (app.vars.state.mixesBusy) {
      const totalToRender = Math.max(mixes.length, app.vars.state._plannedMixCount || 5);
      for (let n = mixes.length + 1; n <= totalToRender; n++) {
        const phCard = document.createElement('div');
        phCard.className = 'sp-card';
        const coverWrap = document.createElement('div');
        coverWrap.className = 'sp-card-cover';
        coverWrap.style.display = 'flex';
        coverWrap.style.alignItems = 'center';
        coverWrap.style.justifyContent = 'center';
        coverWrap.innerHTML = `
          <div class="m3-spinner-container" style="width: 32px; height: 32px; background: transparent;">
            <svg class="m3-circular-progress" viewBox="0 0 48 48" style="width: 24px; height: 24px;">
              <circle class="m3-spinner-track" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
              <circle class="m3-spinner-head" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
            </svg>
          </div>
        `;
        const titleEl = document.createElement('div');
        titleEl.className = 'sp-card-title sp-fade';
        titleEl.textContent = `Daily Mix ${n}`;
        phCard.appendChild(coverWrap);
        phCard.appendChild(titleEl);
        row.appendChild(phCard);
      }
    }

    app.fn.bindHorizontalWheel(row);
    requestAnimationFrame(() => app.fn.updateRowFade(row));
    if (typeof window.updateSidebarSplitCovers === 'function') window.updateSidebarSplitCovers();
    app.fn.refreshOverflowFades(row);
  }

function renderFavArtistsHome() {
    const sec = document.getElementById('sp-artists-sec');
    const container = document.getElementById('sp-artists');
    if (!sec || !container) return;
    if (!getAdv('fav_artists', true)) {
      sec.style.display = 'none';
      return;
    }
    const artists = app.fn.getFavoriteArtistsList();
    if (!artists || artists.length === 0) {
      sec.style.display = 'none';
      return;
    }
    sec.style.display = '';
    const sig = artists.map(a => a.name + ':' + a.avatar).join(',');
    if (container._lastHomeSig === sig && container.children.length > 0) return;
    container._lastHomeSig = sig;
    container.innerHTML = '';
    const frag = document.createDocumentFragment();
    const toFetch = [];
    artists.forEach(a => {
      const card = app.fn.buildFavArtistCircleCard(a, false, 0, false);
      frag.appendChild(card);
      if (!a.avatar || !a.fans) {
        toFetch.push({ artist: a, card });
      }
    });
    container.appendChild(frag);
    if (typeof app.fn.bindHorizontalWheel === 'function') app.fn.bindHorizontalWheel(container);

    if (toFetch.length > 0) {
      const gen = ++app.vars.favArtistsFetchGen;
      const concurrency = Math.min(4, toFetch.length);
      let queueIdx = 0;
      const runWorker = async (initialDelay) => {
        if (initialDelay) await new Promise(r => setTimeout(r, initialDelay));
        while (queueIdx < toFetch.length) {
          if (gen !== app.vars.favArtistsFetchGen) return;
          const item = toFetch[queueIdx++];
          if (!item) break;
          await app.fn.fetchFavArtistMeta(item.artist, item.card);
          if (queueIdx < toFetch.length) {
            await new Promise(r => setTimeout(r, 200));
          }
        }
      };
      for (let i = 0; i < concurrency; i++) {
        runWorker(i * 200);
      }
    }
    app.fn.refreshOverflowFades(container);
  }

function renderSpotifyHome() {
    renderQuickAccess();
    renderTrending();
    renderMadeForYou();
    renderFavArtistsHome();
    app.fn.refreshOverflowFades();
  }

function applyHomeLayout() {
    const isAilu = (localStorage.getItem('ailu_home_layout') || 'spotify') === 'ailu';
    const sp = !isAilu;
    document.body.classList.toggle('home-spotify', sp);
    if (typeof window.syncDiscoverWheelListener === 'function') {
      window.syncDiscoverWheelListener(isAilu);
    }
    const btnToggle = document.getElementById('btn-toggle-ailu-home');
    if (btnToggle) btnToggle.classList.toggle('active', isAilu);
    const btnSp = document.getElementById('home-layout-spotify');
    const btnAilu = document.getElementById('home-layout-ailu');
    if (btnSp) btnSp.classList.toggle('active', sp);
    if (btnAilu) btnAilu.classList.toggle('active', !sp);
    const settingHomeImg = document.getElementById('setting-home-app-icon');
    if (settingHomeImg && typeof app.fn.resolveAppIconSrc === 'function') {
      settingHomeImg.src = app.fn.resolveAppIconSrc(localStorage.getItem('ailu_app_icon'));
    }
    const descEl = document.querySelector('#setting-home-layout div[style*="margin-top"]');
    if (descEl) descEl.style.display = 'none';
    if (sp) {
      renderSpotifyHome();
    } else {
      const spHome = document.getElementById('sp-home');
      const homeHero = document.getElementById('home-hero');
      if (spHome) spHome.style.display = 'none';
      if (homeHero) {
        homeHero.classList.remove('hidden');
        homeHero.style.display = '';
      }
      initHomeHero();
      if (!app.vars.myWaveCurrentTracks || app.vars.myWaveCurrentTracks.length === 0) {
        loadHomePage();
      }
    }
  }

export function register() {
  app.fn.scrollCarouselTo = scrollCarouselTo;
  app.fn.updateCoverflowCards = updateCoverflowCards;
  app.fn.renderHomeCarousel = renderHomeCarousel;
  app.fn.availableModes = availableModes;
  app.fn.initHomeHero = initHomeHero;
  app.fn.stepCarouselFocus = stepCarouselFocus;
  app.fn.isDiscoverActive = isDiscoverActive;
  app.fn.isFormInputFocused = isFormInputFocused;
  app.fn.syncDiscoverWheelListener = syncDiscoverWheelListener;
  app.fn.fetchPersonalVibe = fetchPersonalVibe;
  app.fn.loadHomePage = loadHomePage;
  app.fn.detectUserMusicRegion = detectUserMusicRegion;
  app.fn.renderTrendingCards = renderTrendingCards;
  app.fn.generateDailyMixes = generateDailyMixes;
  app.fn.renderSpotifyHome = renderSpotifyHome;
  app.fn.applyHomeLayout = applyHomeLayout;
}

export async function init() {

}
