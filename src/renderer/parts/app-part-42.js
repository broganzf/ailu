// app-part-42.js - Ailu renderer application
      ids.push(...failed.ids);
    }
    if (Array.isArray(failed?.keys)) {
      keys.push(...failed.keys);
    }

    return {
      ids: Array.from(new Set(ids)).filter(Boolean),
      keys: Array.from(new Set(keys)).filter(Boolean),
      artists
    };
  }

  async function computeTasteProfile(maxSeeds = 8) {
    const avoid = typeof getWaveAvoid === 'function' ? getWaveAvoid() : { keys: [], artists: [] };
    const feedback = typeof getMixFeedback === 'function' ? getMixFeedback() : null;

    const dislikedArtistSet = new Set();
    if (avoid && Array.isArray(avoid.artists)) {
      avoid.artists.forEach(a => {
        if (a) dislikedArtistSet.add(normalizeArtistName(a));
      });
    }
    if (feedback && Array.isArray(feedback.dislikedArtists)) {
      feedback.dislikedArtists.forEach(a => {
        if (a) dislikedArtistSet.add(normalizeArtistName(a));
      });
    }

    const dislikedTrackKeySet = new Set();
    if (avoid && Array.isArray(avoid.keys)) {
      avoid.keys.forEach(k => {
        if (k) dislikedTrackKeySet.add(String(k).trim().toLowerCase());
      });
    }
    if (feedback && Array.isArray(feedback.dislikedTracks)) {
      feedback.dislikedTracks.forEach(t => {
        if (!t) return;
        if (typeof t === 'string') {
          dislikedTrackKeySet.add(t.trim().toLowerCase());
        } else {
          if (t.key) dislikedTrackKeySet.add(String(t.key).trim().toLowerCase());
          if (t.id) dislikedTrackKeySet.add(String(t.id).trim().toLowerCase());
          if (t.artist && t.title && typeof getTrackNormalizedKey === 'function') {
            dislikedTrackKeySet.add(getTrackNormalizedKey(t.artist, t.title).toLowerCase());
          }
        }
      });
    }

    const favs = Array.isArray(state.favorites) ? state.favorites : [];
    const hist = Array.isArray(state.history) ? state.history : [];

    let cyrillicCount = 0;
    const durations = [];
    const allTracks = [...favs, ...hist];

    allTracks.forEach(track => {
      if (!track) return;
      if (track.title && /[\u0400-\u04FF]/.test(track.title)) {
        cyrillicCount++;
      }
      if (track.duration > 0) {
        durations.push(track.duration);
      }
    });

    const seenHistCanIds = new Set();
    const canIdRepeatBonus = new Map();
    const canIdRecency = new Map();

    hist.forEach((track, index) => {
      if (!track) return;
      const rawCanId = String(track.id || track.url || track.key || (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(track) : '') || '').trim();
      const normKey = (track.artist && track.title && typeof getTrackNormalizedKey === 'function') ? getTrackNormalizedKey(track.artist, track.title) : '';
      const effectiveCanId = rawCanId || normKey;
      if (!effectiveCanId) return;

      if (!seenHistCanIds.has(effectiveCanId)) {
        seenHistCanIds.add(effectiveCanId);
        let recency;
        const ts = Number(track.playedAt || track.timestamp || track.date || track.time);
        if (ts && !isNaN(ts) && ts > 0) {
          const ageDays = Math.max(0, (Date.now() - ts) / (1000 * 60 * 60 * 24));
          recency = Math.pow(0.5, ageDays / 10);
        } else {
          recency = Math.pow(0.94, index);
        }
        canIdRecency.set(effectiveCanId, recency);
      } else {
        const curBonus = canIdRepeatBonus.get(effectiveCanId) || 0;
        if (curBonus < 2.0) {
          canIdRepeatBonus.set(effectiveCanId, Math.min(2.0, curBonus + 0.5));
        }
      }
    });

    const mergedMap = new Map();

    function getOrCreateEntry(track) {
      if (!track || !track.artist || !track.title) return null;
      const artist = String(track.artist).trim();
      const title = String(track.title).trim();
      if (!artist || !title) return null;
      if (dislikedArtistSet.has(normalizeArtistName(artist))) return null;
      const normKey = (typeof getTrackNormalizedKey === 'function') ? getTrackNormalizedKey(artist, title) : '';
      if (!normKey || normKey === '::') return null;
      if (dislikedTrackKeySet.has(normKey.toLowerCase()) || (track.id && dislikedTrackKeySet.has(String(track.id).trim().toLowerCase()))) return null;

      if (!mergedMap.has(normKey)) {
        mergedMap.set(normKey, {
          artist,
          title,
          id: track.id || '',
          platform: track.platform || state.platform || 'youtube',
          weight: 0,
          seenHistCanIds: new Set(),
          favAdded: false
        });
      }
      const entry = mergedMap.get(normKey);
      if (!entry.id && track.id) {
        entry.id = track.id;
        entry.platform = track.platform || state.platform || 'youtube';
      }
      return { entry, normKey };
    }

    favs.forEach((track, favIdx) => {
      const res = getOrCreateEntry(track);
      if (!res) return;
      const { entry } = res;
      if (!entry.favAdded) {
        const favRecency = track.addedAt ? Math.pow(0.5, Math.max(0, (Date.now() - track.addedAt) / (1000 * 60 * 60 * 24 * 21))) : Math.pow(0.95, favIdx);
        entry.weight += 3.0 + 2.5 * favRecency;
        entry.favAdded = true;
      }
    });

    hist.forEach(track => {
      const res = getOrCreateEntry(track);
      if (!res) return;
      const { entry, normKey } = res;
      const rawCanId = String(track.id || track.url || track.key || (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(track) : '') || '').trim();
      const effectiveCanId = rawCanId || normKey;

      if (!entry.seenHistCanIds.has(effectiveCanId)) {
        entry.seenHistCanIds.add(effectiveCanId);
        const recency = canIdRecency.get(effectiveCanId) || 0;
        const repeatBonus = canIdRepeatBonus.get(effectiveCanId) || 0;
        entry.weight += (recency + repeatBonus);
      }
    });

    if (feedback && Array.isArray(feedback.likedTracks)) {
      feedback.likedTracks.forEach(track => {
        const res = getOrCreateEntry(track);
        if (!res) return;
        const { entry } = res;
        entry.weight += 3;
      });
    }

    const skips = typeof getWaveSkips === 'function' ? getWaveSkips() : [];
    const skipCounts = {};
    for (const s of skips) {
      if (!s) continue;
      const rawArtist = s.artist || (s.key && s.key.includes('::') ? s.key.split('::')[0] : '');
      const normA = normalizeArtistName(rawArtist);
      if (normA) {
        skipCounts[normA] = (skipCounts[normA] || 0) + 1;
      }
    }

    mergedMap.forEach(entry => {
      const normArtist = normalizeArtistName(entry.artist);
      const skipCount = skipCounts[normArtist] || 0;
      if (skipCount > 0) {
        entry.weight *= Math.pow(0.6, skipCount);
      }
    });

    const artistWeights = {};
    const artistDisplayNames = {};
    mergedMap.forEach(item => {
      if (item.artist) {
        const a = item.artist.trim();
        const normArtist = normalizeArtistName(a);
        if (normArtist) {
          artistWeights[normArtist] = (artistWeights[normArtist] || 0) + item.weight;
          if (!artistDisplayNames[normArtist]) {
            artistDisplayNames[normArtist] = a;
          }
        }
      }
    });

    if (feedback && Array.isArray(feedback.likedArtists)) {
      feedback.likedArtists.forEach(a => {
        if (!a || typeof a !== 'string') return;
        const tr = a.trim();
        const normA = normalizeArtistName(tr);
        if (normA) {
          artistWeights[normA] = (artistWeights[normA] || 0) + 4;
          if (!artistDisplayNames[normA]) {
            artistDisplayNames[normA] = tr;
          }
        }
      });
    }

    Object.keys(artistWeights).forEach(normArtist => {
      const skipCount = skipCounts[normArtist] || 0;
      if (skipCount > 0) {
        artistWeights[normArtist] *= Math.pow(0.6, skipCount);
      }
    });

    const sortedArtists = Object.entries(artistWeights)
      .sort((a, b) => b[1] - a[1])
      .map(([normArtist]) => artistDisplayNames[normArtist]);

    const seeds = Array.from(mergedMap.values())
      .filter(s => s.artist && s.title && s.artist.trim() && s.title.trim())
      .sort((a, b) => b.weight - a.weight)
      .slice(0, maxSeeds)
      .map(s => ({
        artist: s.artist,
        title: s.title,
        id: s.id,
        platform: s.platform || 'youtube',
        weight: Math.round(s.weight * 1000) / 1000
      }));

    const dominantScript = cyrillicCount > (allTracks.length ? allTracks.length * 0.35 : 0) ? 'Cyrillic' : 'Latin';
    const avgDuration = durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null;

    return {
      trackCount: Math.max(mergedMap.size, favs.length),
      topArtists: sortedArtists.slice(0, 5),
      dominantScript,
      avgDuration,
      bpmLabel: null,
      energyLabel: null,
      seeds
    };
  }

  function renderMyWaveChips(profile) {
    const chipsContainer = document.getElementById('my-wave-chips');
    if (chipsContainer) chipsContainer.innerHTML = '';
  }

  const dominantColorsCache = new Map();

  function getCoverDominantColors(url) {
    if (!url) return Promise.resolve(['rgb(80, 80, 120)', 'rgb(120, 80, 100)']);
    if (dominantColorsCache.has(url)) {
      return Promise.resolve(dominantColorsCache.get(url));
    }
    const loadUrl = (/^https?:\/\//i.test(url) && !/^(https?:\/\/)?(127\.0\.0\.1|localhost)/i.test(url) && state.serverPort)
      ? `http://127.0.0.1:${state.serverPort}/api/image-proxy?url=${encodeURIComponent(url)}`
      : url;

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 32;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, 32, 32);
          const data = ctx.getImageData(0, 0, 32, 32).data;

          const buckets = new Map();
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const delta = maxC - minC;
            const saturation = maxC > 0 ? (delta / maxC) : 0;
            const brightness = (r * 299 + g * 587 + b * 114) / 1000;
            if (brightness < 25 || brightness > 235) continue;

            const qr = Math.round(r / 32) * 32;
            const qg = Math.round(g / 32) * 32;
            const qb = Math.round(b / 32) * 32;
            const key = `${qr},${qg},${qb}`;
            const weight = 1 + Math.round(saturation * 4);
            buckets.set(key, (buckets.get(key) || 0) + weight);
          }

          const clampAccentRgb = (csv, fallback) => {
            if (!csv) return fallback;
            const [r, g, b] = csv.split(',').map(Number);
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            if (maxC - minC < 24) {
              return 'rgb(52, 54, 62)';
            }
            return `rgb(${r}, ${g}, ${b})`;
          };
          const sorted = Array.from(buckets.entries()).sort((a, b) => b[1] - a[1]);
          const c1 = clampAccentRgb(sorted[0]?.[0], 'rgb(80, 100, 140)');
          const c2 = clampAccentRgb(sorted[1]?.[0] || sorted[0]?.[0], 'rgb(140, 80, 100)');

          const result = [c1, c2];
          dominantColorsCache.set(url, result);
          boundMap(dominantColorsCache, 20);
          canvas.width = 0;
          canvas.height = 0;
          img.onload = null;
          img.onerror = null;
          img.src = '';
          resolve(result);
        } catch (e) {
          const fallback = ['rgb(80, 100, 140)', 'rgb(140, 80, 100)'];
          dominantColorsCache.set(url, fallback);
          boundMap(dominantColorsCache, 20);
          img.onload = null;
          img.onerror = null;
          resolve(fallback);
        }
      };
      img.onerror = () => {
        if (img.crossOrigin) {
          img.crossOrigin = null;
          img.src = loadUrl;
          return;
        }
        const fallback = ['rgb(80, 100, 140)', 'rgb(140, 80, 100)'];
        dominantColorsCache.set(url, fallback);
        boundMap(dominantColorsCache, 20);
        img.onload = null;
        img.onerror = null;
        resolve(fallback);
      };
      img.src = loadUrl;
    });
  }

  const titleOverflowSelector = '#right-panel-title, #right-panel-artist, #playbar-title, #playbar-artist, .sp-card-title, .sp-card-sub, .sp-tile-title, .sp-tile-sub, .sp-fade, .search-album-title, .track-row-title, .track-title-text, .playlist-item-name, .fav-artist-name, .my-wave-focused-title, .my-wave-focused-artist';

  let _overflowRaf = null;
  const _overflowPendingElements = new Set();

  function flushOverflowChecks() {
    _overflowRaf = null;
    if (_overflowPendingElements.size === 0) return;
    const elements = Array.from(_overflowPendingElements);
    _overflowPendingElements.clear();

    
    const results = [];
    for (let i = 0; i < elements.length; i++) {
      const node = elements[i];
      if (!node || !node.isConnected) continue;
      const isOver = node.scrollWidth > (node.clientWidth + 1);
      results.push({ node, isOver });
    }

    
    for (let i = 0; i < results.length; i++) {
      const { node, isOver } = results[i];
      node.classList.toggle('fade-overflow', isOver);
      node.classList.toggle('fade-end', isOver);
      node.classList.toggle('is-overflowing', isOver);
    }
  }

  function updateTextFade(el) {
    if (!el) return;
    _overflowPendingElements.add(el);
    if (!_overflowRaf) {
      _overflowRaf = requestAnimationFrame(flushOverflowChecks);
    }
  }
  window.updateTextFade = updateTextFade;

  function refreshOverflowFades(root = document) {
    if (!root) return;
    try {
      if (root.matches && root.matches(titleOverflowSelector)) {
        _overflowPendingElements.add(root);
      }
      const list = root.querySelectorAll(titleOverflowSelector);
      for (let i = 0; i < list.length; i++) {
        _overflowPendingElements.add(list[i]);
      }
      if (!_overflowRaf) {
        _overflowRaf = requestAnimationFrame(flushOverflowChecks);
      }
    } catch (_) {}
  }
  window.refreshOverflowFades = refreshOverflowFades;

  function observeTitlesUnder(root) {
    refreshOverflowFades(root);
  }
  window.observeTitlesUnder = observeTitlesUnder;

  window.addEventListener('resize', () => {
    updateRightPanelTitleMarquee();
    refreshOverflowFades(document);
  });

  let ambientIdx = 0;
  let currentAmbientUrl = null;
  async function setHomeAmbient(url) {
    const box = document.getElementById('home-ambient');
    if (!box) return;
    const layers = box.querySelectorAll('.home-ambient-layer');
    if (!url) {
      currentAmbientUrl = null;
      layers.forEach(l => {
        l.classList.remove('on');
        l.style.background = '';
      });
      return;
    }
    currentAmbientUrl = url;
    try {
      const [c1, c2] = await getCoverDominantColors(url);
      if (currentAmbientUrl !== url) return;
      const next = layers[ambientIdx ^ 1];
      const prev = layers[ambientIdx];
      const gradient = `radial-gradient(circle 550px at 28% 35%, ${c1} 0%, transparent 68%), radial-gradient(circle 550px at 72% 65%, ${c2} 0%, transparent 68%)`;
      if (next) {
        next.style.backgroundImage = 'none';
        next.style.background = gradient;
        next.classList.add('on');
      }
      if (prev) {
        prev.classList.remove('on');
      }
      ambientIdx ^= 1;
    } catch (e) {
      console.warn('Ambient error:', e);
    }
  }

  function syncHomeAmbientVisibility() {
    const ambient = document.getElementById('home-ambient');
    if (!ambient) return;
    const isDiscoverActive = state.currentView === 'discover' && el.viewDiscover && el.viewDiscover.classList.contains('active');
    const isSearchShowing = el.searchResultsContainer && !el.searchResultsContainer.classList.contains('hidden');
    const isDiscoverEmptyShowing = el.discoverEmpty && !el.discoverEmpty.classList.contains('hidden');
    const hasModes = typeof availableModes === 'function' ? availableModes().length > 0 : true;
    const isAmbientEnabled = getAdv('my_wave_ambient', true);

    const shouldShow = isDiscoverActive && !isSearchShowing && isDiscoverEmptyShowing && hasModes && isAmbientEnabled;
    ambient.classList.toggle('ambient-hidden', !shouldShow);
    ambient.style.display = shouldShow ? '' : 'none';
  }

  async function updateAmbientLight(ambientEl, thumbnailUrl) {
    let url = '';
    if (typeof thumbnailUrl === 'string') {
      url = thumbnailUrl;
    } else if (typeof ambientEl === 'string') {
      if (ambientEl === 'my-wave-ambient-light' || ambientEl === 'jump-ambient-light') {
        url = typeof thumbnailUrl === 'string' ? thumbnailUrl : '';
      } else {
        url = ambientEl;
      }
    } else if (ambientEl && typeof ambientEl === 'object' && typeof thumbnailUrl === 'string') {
      url = thumbnailUrl;
    }

    syncHomeAmbientVisibility();
    setHomeAmbient(url);
  }

  let currentWaveFocusedIndex = 0;

  async function extendMyWaveQueue() {
    if (!state.myWaveActive || isExtendingMyWave) return false;
    isExtendingMyWave = true;
    try {
      const profile = await computeTasteProfile();
      const baseAvoid = typeof getWaveAvoid === 'function' ? getWaveAvoid() : { ids: [], keys: [], artists: [] };
      const avoidIds = new Set(Array.isArray(baseAvoid.ids) ? baseAvoid.ids : []);
      const avoidKeys = new Set(Array.isArray(baseAvoid.keys) ? baseAvoid.keys : []);
      (state.queue || []).forEach(t => {
        if (!t) return;
        const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        if (cid) avoidIds.add(cid);
        const k = (t.artist && t.title && typeof getTrackNormalizedKey === 'function') ? getTrackNormalizedKey(t.artist, t.title) : '';
        if (k && k !== '::') avoidKeys.add(k);
      });
      const mergedAvoid = {
        ids: Array.from(avoidIds),
        keys: Array.from(avoidKeys),
        artists: Array.isArray(baseAvoid.artists) ? baseAvoid.artists : []
      };
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/vibe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: (state.history || []).slice(0, 30),
          favorites: (state.favorites || []).slice(0, 25),
          platform: 'youtube',
          limit: 8,
          clientProfile: profile,
          seeds: profile.seeds,
          avoid: mergedAvoid
        })
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
        const existingIds = new Set(avoidIds);
        const existingKeys = new Set(avoidKeys);
        const newTracks = [];
        for (const t of data.tracks) {
          if (!t) continue;
          const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
          const nkey = (t.artist && t.title && typeof getTrackNormalizedKey === 'function') ? getTrackNormalizedKey(t.artist, t.title) : '';
          if ((cid && existingIds.has(cid)) || (nkey && existingKeys.has(nkey))) continue;
          if (cid) existingIds.add(cid);
          if (nkey) existingKeys.add(nkey);
          newTracks.push(t);
        }
        if (newTracks.length > 0) {
          state.queue.push(...newTracks);
          updateQueueBadge();
          renderQueueView();
          return true;
        }
      }
      return false;
    } catch (e) {
      return false;
    } finally {
      isExtendingMyWave = false;
    }
  }

  async function ensureInfiniteWaveQueue(force = false) {
    if (!state.isRadioQueue && !force) return false;
    if (state._waveReplenishBusy) return false;
    const remaining = state.queue.length - 1 - state.queueIndex;
    if (!force && remaining > 3) return false;
    state._waveReplenishBusy = true;
    try {
      const port = state.serverPort || 38472;
      const taste = typeof computeTasteProfile === 'function' ? await computeTasteProfile() : { seeds: [], topArtists: [] };
      const baseAvoid = typeof getWaveAvoid === 'function' ? getWaveAvoid() : { ids: [], keys: [], artists: [] };
      const seenIds = new Set(Array.isArray(baseAvoid.ids) ? baseAvoid.ids : []);
      const seenKeys = new Set(Array.isArray(baseAvoid.keys) ? baseAvoid.keys : []);
      (state.queue || []).forEach(t => {
        if (!t) return;
        const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        if (cid) seenIds.add(cid);
        const k = (t.artist && t.title && typeof getTrackNormalizedKey === 'function') ? getTrackNormalizedKey(t.artist, t.title) : '';
        if (k && k !== '::') seenKeys.add(k);
      });
      const mergedAvoid = {
        ids: Array.from(seenIds),
        keys: Array.from(seenKeys),
        artists: Array.isArray(baseAvoid.artists) ? baseAvoid.artists : []
      };
      const res = await fetch('http://127.0.0.1:' + port + '/api/vibe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: (state.history || []).slice(0, 30),
          favorites: (state.favorites || []).slice(0, 25),
          platform: 'youtube',
          limit: 12,
          clientProfile: taste,
          seeds: taste.seeds || [],
          avoid: mergedAvoid
        })
      });
      const data = await res.json();
      const incoming = Array.isArray(data && data.tracks) ? data.tracks : [];
      const fresh = [];
      for (const t of incoming) {
        if (!t || !t.title || (!t.id && !t.url)) continue;
        const tid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        const tkey = (t.artist && t.title && typeof getTrackNormalizedKey === 'function') ? getTrackNormalizedKey(t.artist, t.title) : '';
        if ((tid && seenIds.has(tid)) || (tkey && seenKeys.has(tkey))) continue;
        if (tid) seenIds.add(tid);
        if (tkey) seenKeys.add(tkey);
        fresh.push(t);
      }
      if (fresh.length > 0) {
        const startIdx = state.queue.length;
        state.queue.push(...fresh);
        if (typeof rememberWaveShown === 'function') rememberWaveShown(fresh);
        if (el.queueCount) el.queueCount.textContent = String(state.queue.length);
        if (state.currentView === 'queue' && el.queueTracksList) {
          el.queueTracksList.querySelector('.empty-hint')?.remove();
          fresh.forEach((tr, i) => {
            const qIdx = startIdx + i;
            el.queueTracksList.appendChild(createTrackRow(tr, qIdx, state.currentTrack ? getTrackCanonicalId(state.currentTrack) : '', 'queue', state.queue, el.queueTracksList));
          });
        }
        return true;
      }
    } catch (_) {} finally { state._waveReplenishBusy = false; }
    return false;
  }


  function blendFavoritesIntoWave(waveTracks) {
    try {
      if (!Array.isArray(waveTracks) || waveTracks.length === 0) return waveTracks;
      const recent = (state.history || []).filter(Boolean).slice(0, 20);
      const favs = (state.favorites || []).filter(Boolean);
      if (recent.length === 0 || favs.length === 0) return waveTracks;

      const artistKeys = (name) => String(name || '').split(/,|&| feat\.? | ft\.? | x /i).map(a => normalizeArtistName(a)).filter(Boolean);
      const recentArtists = new Set();
      recent.forEach(t => artistKeys(t.artist).forEach(a => recentArtists.add(a)));
      const inWaveIds = new Set(waveTracks.map(t => getTrackCanonicalId(t)).filter(Boolean));
      const inWaveKeys = new Set(waveTracks.map(t => getTrackNormalizedKey(t.artist, t.title)).filter(Boolean));
      const justPlayedSlice = recent.slice(0, 8);
      const justPlayedIds = new Set(justPlayedSlice.map(t => getTrackCanonicalId(t)).filter(Boolean));
      const justPlayedKeys = new Set(justPlayedSlice.map(t => getTrackNormalizedKey(t.artist, t.title)).filter(Boolean));

      const seenPoolKeys = new Set();
      const seenPoolIds = new Set();
      const pool = favs.filter(t => {
        const id = getTrackCanonicalId(t);
        const key = getTrackNormalizedKey(t.artist, t.title);
        if (!id && !key) return false;
        if (id && inWaveIds.has(id)) return false;
        if (key && inWaveKeys.has(key)) return false;
        if (id && justPlayedIds.has(id)) return false;
        if (key && justPlayedKeys.has(key)) return false;
        if (id && seenPoolIds.has(id)) return false;
        if (key && seenPoolKeys.has(key)) return false;
        if (isTrackBlocked(t) || isArtistBlocked(t.artist)) return false;
        if (id) seenPoolIds.add(id);
        if (key) seenPoolKeys.add(key);
        return artistKeys(t.artist).some(a => recentArtists.has(a));
      });
      if (pool.length === 0) return waveTracks;

      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picks = pool.slice(0, Math.max(2, Math.floor(waveTracks.length / 4)));
      const out = [];
      let next = 0;
      waveTracks.forEach((t, i) => {
        out.push(t);
        if ((i + 1) % 3 === 0 && next < picks.length) out.push(picks[next++]);
      });
      while (next < picks.length && out.length < waveTracks.length + picks.length) out.push(picks[next++]);
      return out;
    } catch (_) {
      return waveTracks;
    }
  }

  async function playMyWave() {
    if (!myWaveCurrentTracks || myWaveCurrentTracks.length === 0) {
      const profile = await computeTasteProfile();
      if (profile.trackCount < 5) {
        showToast('Save at least 5 tracks to tune For you');
        return;
      }
      await loadHomePage();
    }
    if (myWaveCurrentTracks && myWaveCurrentTracks.length > 0) {
      state.isRadioQueue = true;
      state.myWaveActive = true;
      const startIdx = (currentWaveFocusedIndex >= 0 && currentWaveFocusedIndex < myWaveCurrentTracks.length) ? currentWaveFocusedIndex : 0;
      playTrack(myWaveCurrentTracks[startIdx], [...myWaveCurrentTracks], startIdx);
      showToast('Playing For you');
    }
  }

  const btnPlayMyWave = document.getElementById('btn-play-my-wave');
  if (btnPlayMyWave) {
    btnPlayMyWave.addEventListener('click', playMyWave);
  }

  if (el.btnRefreshVibe) {
    el.btnRefreshVibe.addEventListener('click', async () => {
      const btn = el.btnRefreshVibe;
      if (btn.classList.contains('loading')) return;

      const wrapper = document.querySelector('#section-my-wave .my-wave-carousel-wrapper');
      btn.classList.add('loading');
      if (wrapper) wrapper.classList.add('loading');

      let spinner = wrapper ? wrapper.querySelector('.my-wave-carousel-spinner') : null;
      if (!spinner && wrapper) {
        spinner = document.createElement('div');
        spinner.className = 'my-wave-carousel-spinner';
        spinner.innerHTML = `
          <div class="m3-spinner-container">
            <svg class="m3-circular-progress" viewBox="0 0 48 48">
              <circle class="m3-spinner-track" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
              <circle class="m3-spinner-head" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle>
            </svg>
          </div>
        `;
        wrapper.appendChild(spinner);
      }
      if (spinner) spinner.style.display = 'flex';

      try {
        const ok = await fetchPersonalVibe(true);
        if (!ok) {
          showToast('Could not refresh', 'error');
        }
      } catch (err) {
        showToast('Could not refresh', 'error');
      } finally {
        btn.classList.remove('loading');
        if (wrapper) wrapper.classList.remove('loading');
        if (spinner) spinner.style.display = 'none';
      }
    });
  }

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
        ? (homeMode === 'recent' ? jumpBackCurrentTracks : (homeMode === 'artists' ? favArtistsCurrentList : myWaveCurrentTracks))
        : jumpBackCurrentTracks;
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
        currentWaveFocusedIndex = newFocused;
      }
      const item = tracks[newFocused];
      if (titleEl && artistEl) {
        if (homeMode === 'artists') {
          titleEl.textContent = item.name || 'Unknown';
          const pText = item.plays > 0
            ? `${formatCount(item.plays)} play${item.plays === 1 ? '' : 's'}`
            : (item.fans > 0 ? `${formatCount(item.fans)} listeners` : '0 plays');
          artistEl.textContent = pText;
        } else {
          titleEl.textContent = item.title || 'Untitled';
          artistEl.textContent = item.artist || 'Unknown';
        }
        updateTextFade(titleEl);
        updateTextFade(artistEl);
      }
      if (homeMode === 'artists') {
        updateAmbientLight(ambientEl, '');
      } else {
