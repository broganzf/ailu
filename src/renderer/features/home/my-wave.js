import { app } from '../../runtime/app-context.js';

// Module-private state
let _overflowPendingElements;
let _overflowRaf;
let ambientIdx;
let currentAmbientUrl;
let dominantColorsCache;
let titleOverflowSelector;

async function computeTasteProfile(maxSeeds = 8) {
    const avoid = typeof app.fn.getWaveAvoid === 'function' ? app.fn.getWaveAvoid() : { keys: [], artists: [] };
    const feedback = typeof app.fn.getMixFeedback === 'function' ? app.fn.getMixFeedback() : null;

    const dislikedArtistSet = new Set();
    if (avoid && Array.isArray(avoid.artists)) {
      avoid.artists.forEach(a => {
        if (a) dislikedArtistSet.add(app.fn.normalizeArtistName(a));
      });
    }
    if (feedback && Array.isArray(feedback.dislikedArtists)) {
      feedback.dislikedArtists.forEach(a => {
        if (a) dislikedArtistSet.add(app.fn.normalizeArtistName(a));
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
          if (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function') {
            dislikedTrackKeySet.add(app.fn.getTrackNormalizedKey(t.artist, t.title).toLowerCase());
          }
        }
      });
    }

    const favs = Array.isArray(app.vars.state.favorites) ? app.vars.state.favorites : [];
    const hist = Array.isArray(app.vars.state.history) ? app.vars.state.history : [];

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
      const rawCanId = String(track.id || track.url || track.key || (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(track) : '') || '').trim();
      const normKey = (track.artist && track.title && typeof app.fn.getTrackNormalizedKey === 'function') ? app.fn.getTrackNormalizedKey(track.artist, track.title) : '';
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
      if (dislikedArtistSet.has(app.fn.normalizeArtistName(artist))) return null;
      const normKey = (typeof app.fn.getTrackNormalizedKey === 'function') ? app.fn.getTrackNormalizedKey(artist, title) : '';
      if (!normKey || normKey === '::') return null;
      if (dislikedTrackKeySet.has(normKey.toLowerCase()) || (track.id && dislikedTrackKeySet.has(String(track.id).trim().toLowerCase()))) return null;

      if (!mergedMap.has(normKey)) {
        mergedMap.set(normKey, {
          artist,
          title,
          id: track.id || '',
          platform: track.platform || app.vars.state.platform || 'youtube',
          weight: 0,
          seenHistCanIds: new Set(),
          favAdded: false
        });
      }
      const entry = mergedMap.get(normKey);
      if (!entry.id && track.id) {
        entry.id = track.id;
        entry.platform = track.platform || app.vars.state.platform || 'youtube';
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
      const rawCanId = String(track.id || track.url || track.key || (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(track) : '') || '').trim();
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

    const skips = typeof app.fn.getWaveSkips === 'function' ? app.fn.getWaveSkips() : [];
    const skipCounts = {};
    for (const s of skips) {
      if (!s) continue;
      const rawArtist = s.artist || (s.key && s.key.includes('::') ? s.key.split('::')[0] : '');
      const normA = app.fn.normalizeArtistName(rawArtist);
      if (normA) {
        skipCounts[normA] = (skipCounts[normA] || 0) + 1;
      }
    }

    mergedMap.forEach(entry => {
      const normArtist = app.fn.normalizeArtistName(entry.artist);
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
        const normArtist = app.fn.normalizeArtistName(a);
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
        const normA = app.fn.normalizeArtistName(tr);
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

function getCoverDominantColors(url) {
    if (!url) return Promise.resolve(['rgb(80, 80, 120)', 'rgb(120, 80, 100)']);
    if (dominantColorsCache.has(url)) {
      return Promise.resolve(dominantColorsCache.get(url));
    }
    const loadUrl = (/^https?:\/\//i.test(url) && !/^(https?:\/\/)?(127\.0\.0\.1|localhost)/i.test(url) && app.vars.state.serverPort)
      ? `http://127.0.0.1:${app.vars.state.serverPort}/api/image-proxy?url=${encodeURIComponent(url)}`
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
          app.fn.boundMap(dominantColorsCache, 20);
          canvas.width = 0;
          canvas.height = 0;
          img.onload = null;
          img.onerror = null;
          img.src = '';
          resolve(result);
        } catch (e) {
          const fallback = ['rgb(80, 100, 140)', 'rgb(140, 80, 100)'];
          dominantColorsCache.set(url, fallback);
          app.fn.boundMap(dominantColorsCache, 20);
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
        app.fn.boundMap(dominantColorsCache, 20);
        img.onload = null;
        img.onerror = null;
        resolve(fallback);
      };
      img.src = loadUrl;
    });
  }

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

function observeTitlesUnder(root) {
    refreshOverflowFades(root);
  }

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
    const isSearchShowing = Boolean(app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden'));
    if (app.vars.el.viewDiscover) {
      app.vars.el.viewDiscover.classList.toggle('is-search-active', isSearchShowing);
    }
    const ambient = document.getElementById('home-ambient');
    if (!ambient) return;
    const isDiscoverActive = app.vars.state.currentView === 'discover' && app.vars.el.viewDiscover && app.vars.el.viewDiscover.classList.contains('active');
    const isDiscoverEmptyShowing = app.vars.el.discoverEmpty && !app.vars.el.discoverEmpty.classList.contains('hidden');
    const hasModes = typeof app.fn.availableModes === 'function' ? app.fn.availableModes().length > 0 : true;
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

async function extendMyWaveQueue() {
    if (!app.vars.state.myWaveActive || app.vars.isExtendingMyWave) return false;
    app.vars.isExtendingMyWave = true;
    try {
      const profile = await computeTasteProfile();
      const baseAvoid = typeof app.fn.getWaveAvoid === 'function' ? app.fn.getWaveAvoid() : { ids: [], keys: [], artists: [] };
      const avoidIds = new Set(Array.isArray(baseAvoid.ids) ? baseAvoid.ids : []);
      const avoidKeys = new Set(Array.isArray(baseAvoid.keys) ? baseAvoid.keys : []);
      (app.vars.state.queue || []).forEach(t => {
        if (!t) return;
        const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        if (cid) avoidIds.add(cid);
        const k = (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function') ? app.fn.getTrackNormalizedKey(t.artist, t.title) : '';
        if (k && k !== '::') avoidKeys.add(k);
      });
      const mergedAvoid = {
        ids: Array.from(avoidIds),
        keys: Array.from(avoidKeys),
        artists: Array.isArray(baseAvoid.artists) ? baseAvoid.artists : []
      };
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/vibe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: (app.vars.state.history || []).slice(0, 30),
          favorites: (app.vars.state.favorites || []).slice(0, 25),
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
          const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
          const nkey = (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function') ? app.fn.getTrackNormalizedKey(t.artist, t.title) : '';
          if ((cid && existingIds.has(cid)) || (nkey && existingKeys.has(nkey))) continue;
          if (cid) existingIds.add(cid);
          if (nkey) existingKeys.add(nkey);
          newTracks.push(t);
        }
        if (newTracks.length > 0) {
          app.vars.state.queue.push(...newTracks);
          app.fn.updateQueueBadge();
          app.fn.renderQueueView();
          return true;
        }
      }
      return false;
    } catch (e) {
      return false;
    } finally {
      app.vars.isExtendingMyWave = false;
    }
  }

async function ensureInfiniteWaveQueue(force = false) {
    if (!app.vars.state.isRadioQueue && !force) return false;
    if (app.vars.state._waveReplenishBusy) return false;
    const remaining = app.vars.state.queue.length - 1 - app.vars.state.queueIndex;
    if (!force && remaining > 3) return false;
    app.vars.state._waveReplenishBusy = true;
    try {
      const port = app.vars.state.serverPort || 38472;
      const taste = typeof computeTasteProfile === 'function' ? await computeTasteProfile() : { seeds: [], topArtists: [] };
      const baseAvoid = typeof app.fn.getWaveAvoid === 'function' ? app.fn.getWaveAvoid() : { ids: [], keys: [], artists: [] };
      const seenIds = new Set(Array.isArray(baseAvoid.ids) ? baseAvoid.ids : []);
      const seenKeys = new Set(Array.isArray(baseAvoid.keys) ? baseAvoid.keys : []);
      (app.vars.state.queue || []).forEach(t => {
        if (!t) return;
        const cid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        if (cid) seenIds.add(cid);
        const k = (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function') ? app.fn.getTrackNormalizedKey(t.artist, t.title) : '';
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
          history: (app.vars.state.history || []).slice(0, 30),
          favorites: (app.vars.state.favorites || []).slice(0, 25),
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
        const tid = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        const tkey = (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function') ? app.fn.getTrackNormalizedKey(t.artist, t.title) : '';
        if ((tid && seenIds.has(tid)) || (tkey && seenKeys.has(tkey))) continue;
        if (tid) seenIds.add(tid);
        if (tkey) seenKeys.add(tkey);
        fresh.push(t);
      }
      if (fresh.length > 0) {
        const startIdx = app.vars.state.queue.length;
        app.vars.state.queue.push(...fresh);
        if (typeof window.rememberWaveShown === 'function') window.rememberWaveShown(fresh);
        if (app.vars.el.queueCount) app.vars.el.queueCount.textContent = String(app.vars.state.queue.length);
        if (app.vars.state.currentView === 'queue' && app.vars.el.queueTracksList) {
          app.vars.el.queueTracksList.querySelector('.empty-hint')?.remove();
          fresh.forEach((tr, i) => {
            const qIdx = startIdx + i;
            app.vars.el.queueTracksList.appendChild(app.fn.createTrackRow(tr, qIdx, app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '', 'queue', app.vars.state.queue, app.vars.el.queueTracksList));
          });
        }
        return true;
      }
    } catch (_) {} finally { app.vars.state._waveReplenishBusy = false; }
    return false;
  }

function blendFavoritesIntoWave(waveTracks) {
    try {
      if (!Array.isArray(waveTracks) || waveTracks.length === 0) return waveTracks;
      const recent = (app.vars.state.history || []).filter(Boolean).slice(0, 20);
      const favs = (app.vars.state.favorites || []).filter(Boolean);
      if (recent.length === 0 || favs.length === 0) return waveTracks;

      const artistKeys = (name) => String(name || '').split(/,|&| feat\.? | ft\.? | x /i).map(a => app.fn.normalizeArtistName(a)).filter(Boolean);
      const recentArtists = new Set();
      recent.forEach(t => artistKeys(t.artist).forEach(a => recentArtists.add(a)));
      const inWaveIds = new Set(waveTracks.map(t => app.fn.getTrackCanonicalId(t)).filter(Boolean));
      const inWaveKeys = new Set(waveTracks.map(t => app.fn.getTrackNormalizedKey(t.artist, t.title)).filter(Boolean));
      const justPlayedSlice = recent.slice(0, 8);
      const justPlayedIds = new Set(justPlayedSlice.map(t => app.fn.getTrackCanonicalId(t)).filter(Boolean));
      const justPlayedKeys = new Set(justPlayedSlice.map(t => app.fn.getTrackNormalizedKey(t.artist, t.title)).filter(Boolean));

      const seenPoolKeys = new Set();
      const seenPoolIds = new Set();
      const pool = favs.filter(t => {
        const id = app.fn.getTrackCanonicalId(t);
        const key = app.fn.getTrackNormalizedKey(t.artist, t.title);
        if (!id && !key) return false;
        if (id && inWaveIds.has(id)) return false;
        if (key && inWaveKeys.has(key)) return false;
        if (id && justPlayedIds.has(id)) return false;
        if (key && justPlayedKeys.has(key)) return false;
        if (id && seenPoolIds.has(id)) return false;
        if (key && seenPoolKeys.has(key)) return false;
        if (app.fn.isTrackBlocked(t) || app.fn.isArtistBlocked(t.artist)) return false;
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
    if (!app.vars.myWaveCurrentTracks || app.vars.myWaveCurrentTracks.length === 0) {
      const profile = await computeTasteProfile();
      if (profile.trackCount < 5) {
        app.vars.showToast('Save at least 5 tracks to tune For you');
        return;
      }
      await app.fn.loadHomePage();
    }
    if (app.vars.myWaveCurrentTracks && app.vars.myWaveCurrentTracks.length > 0) {
      app.vars.state.isRadioQueue = true;
      app.vars.state.myWaveActive = true;
      const startIdx = (app.vars.currentWaveFocusedIndex >= 0 && app.vars.currentWaveFocusedIndex < app.vars.myWaveCurrentTracks.length) ? app.vars.currentWaveFocusedIndex : 0;
      app.fn.playTrack(app.vars.myWaveCurrentTracks[startIdx], [...app.vars.myWaveCurrentTracks], startIdx);
      app.vars.showToast('Playing For you');
    }
  }

export function register() {
  app.fn.computeTasteProfile = computeTasteProfile;
  app.fn.getCoverDominantColors = getCoverDominantColors;
  app.fn.updateTextFade = updateTextFade;
  app.fn.refreshOverflowFades = refreshOverflowFades;
  app.fn.syncHomeAmbientVisibility = syncHomeAmbientVisibility;
  app.fn.updateAmbientLight = updateAmbientLight;
  app.fn.extendMyWaveQueue = extendMyWaveQueue;
  app.fn.ensureInfiniteWaveQueue = ensureInfiniteWaveQueue;
  app.fn.blendFavoritesIntoWave = blendFavoritesIntoWave;
  app.fn.playMyWave = playMyWave;
}

export async function init() {
dominantColorsCache = new Map();
titleOverflowSelector = '#right-panel-title, #right-panel-artist, #playbar-title, #playbar-artist, .sp-card-title, .sp-card-sub, .sp-tile-title, .sp-tile-sub, .sp-fade, .search-album-title, .track-row-title, .track-title-text, .playlist-item-name, .fav-artist-name, .my-wave-focused-title, .my-wave-focused-artist';
_overflowRaf = null;
_overflowPendingElements = new Set();
window.updateTextFade = updateTextFade;
window.refreshOverflowFades = refreshOverflowFades;
window.observeTitlesUnder = observeTitlesUnder;
window.addEventListener('resize', () => {
    app.fn.updateRightPanelTitleMarquee();
    refreshOverflowFades(document);
  });
ambientIdx = 0;
currentAmbientUrl = null;
app.vars.currentWaveFocusedIndex = 0;
const btnPlayMyWave = document.getElementById('btn-play-my-wave');
if (btnPlayMyWave) {
    btnPlayMyWave.addEventListener('click', playMyWave);
  }
if (app.vars.el.btnRefreshVibe) {
    app.vars.el.btnRefreshVibe.addEventListener('click', async () => {
      const btn = app.vars.el.btnRefreshVibe;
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
        const ok = await app.fn.fetchPersonalVibe(true);
        if (!ok) {
          app.vars.showToast('Could not refresh', 'error');
        }
      } catch (err) {
        app.vars.showToast('Could not refresh', 'error');
      } finally {
        btn.classList.remove('loading');
        if (wrapper) wrapper.classList.remove('loading');
        if (spinner) spinner.style.display = 'none';
      }
    });
  }
let isCarouselWheelLocked = false;
app.vars.discoverWheelBound = false;
app.vars.viewDiscoverEl = document.getElementById('view-discover');
app.vars.handleDiscoverCoverflowWheel = (e) => {
    if (document.body.classList.contains('home-spotify')) return;
    if (!app.fn.isDiscoverActive() || app.fn.isFormInputFocused()) return;
    if (app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden')) return;
    if (e.target.closest('#search-results-container')) return;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(delta) < 8) return;
    if (isCarouselWheelLocked) return;
    e.preventDefault();
    isCarouselWheelLocked = true;
    setTimeout(() => { isCarouselWheelLocked = false; }, 85);
    app.fn.stepCarouselFocus(delta > 0 ? 1 : -1);
  };
window.syncDiscoverWheelListener = app.fn.syncDiscoverWheelListener;
if (app.vars.viewDiscoverEl) {
    app.fn.syncDiscoverWheelListener((localStorage.getItem('ailu_home_layout') || 'spotify') === 'ailu');

    let touchStartY = 0;
    let touchStartX = 0;
    app.vars.viewDiscoverEl.addEventListener('touchstart', (e) => {
      if (!app.fn.isDiscoverActive()) return;
      if (app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden')) return;
      if (e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
        touchStartX = e.touches[0].clientX;
      }
    }, { passive: true });

    app.vars.viewDiscoverEl.addEventListener('touchend', (e) => {
      if (!app.fn.isDiscoverActive()) return;
      if (app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden')) return;
      if (e.changedTouches.length > 0) {
        const touchEndY = e.changedTouches[0].clientY;
        const touchEndX = e.changedTouches[0].clientX;
        const diffY = touchStartY - touchEndY;
        const diffX = touchStartX - touchEndX;
        const diff = Math.abs(diffX) >= Math.abs(diffY) ? diffX : diffY;
        if (Math.abs(diff) > 40) {
          app.fn.stepCarouselFocus(diff > 0 ? 1 : -1);
        }
      }
    }, { passive: true });
  }
window.addEventListener('keydown', (e) => {
    if (!app.fn.isDiscoverActive() || app.fn.isFormInputFocused()) return;
    if (app.vars.el.searchResultsContainer && !app.vars.el.searchResultsContainer.classList.contains('hidden')) return;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      app.fn.stepCarouselFocus(-1);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      app.fn.stepCarouselFocus(1);
    }
  });
const vibeGridEl = document.getElementById('home-vibe-grid');
if (vibeGridEl) {
    vibeGridEl.addEventListener('scroll', () => {
      const curTracks = (app.vars.homeMode === 'recent') ? app.vars.jumpBackCurrentTracks : app.vars.myWaveCurrentTracks;
      app.fn.updateCoverflowCards(vibeGridEl, document.getElementById('my-wave-focused-title'), document.getElementById('my-wave-focused-artist'), document.getElementById('my-wave-ambient-light'), curTracks);
    }, { passive: true });
  }
const quickRowEl = document.getElementById('home-quick-play-row');
if (quickRowEl) {
    quickRowEl.addEventListener('scroll', () => {
      app.fn.updateCoverflowCards(quickRowEl, document.getElementById('jump-focused-title'), document.getElementById('jump-focused-artist'), document.getElementById('jump-ambient-light'), app.vars.jumpBackCurrentTracks);
    }, { passive: true });
  }
app.vars.MIX_KEY = 'ailu_daily_mixes';
if (typeof window !== 'undefined') {
    if (!window.crypto) {
      try { window.crypto = {}; } catch (_) {}
    }
    if (window.crypto && typeof window.crypto.createHash !== 'function') {
      try {
        let nodeCrypto = null;
        if (typeof window.require === 'function') {
          try { nodeCrypto = window.require('crypto'); } catch (_) {}
        }
        if (nodeCrypto && typeof nodeCrypto.createHash === 'function') {
          window.crypto.createHash = nodeCrypto.createHash.bind(nodeCrypto);
        } else {
          window.crypto.createHash = function() {
            let str = '';
            return {
              update(data) { str += String(data || ''); return this; },
              digest() {
                let h = 0x811c9dc5;
                for (let i = 0; i < str.length; i++) {
                  h ^= str.charCodeAt(i);
                  h = Math.imul(h, 0x01000193);
                }
                return (h >>> 0).toString(16).padStart(8, '0');
              }
            };
          };
        }
      } catch (_) {}
    }
  }
const btnRegenMixes = document.getElementById('btn-regen-mixes');
if (btnRegenMixes) {
    btnRegenMixes.addEventListener('click', (e) => {
      e.stopPropagation();
      const spMade = document.getElementById('sp-made');
      if (spMade) spMade._lastHomeSig = '';
      app.fn.fetchPersonalVibe(true).catch(() => {});
      if (app.vars.state.mixesBusy) return;
      localStorage.removeItem(app.vars.MIX_KEY);
      app.fn.generateDailyMixes(true);
    });
  }
const btnResetRecommendations = document.getElementById('btn-reset-recommendations');
if (btnResetRecommendations) {
    btnResetRecommendations.addEventListener('click', async (e) => {
      e.stopPropagation();
      const spMade = document.getElementById('sp-made');
      if (spMade) spMade._lastHomeSig = '';
      if (btnResetRecommendations.disabled) return;
      btnResetRecommendations.disabled = true;
      try {
        const recKeys = [
          'ailu_daily_mixes',
          'ailu_my_wave_cache',
          'ailu_wave_skips',
          'ailu_failed_tracks',
          'ailu_mix_feedback'
        ];
        recKeys.forEach(k => {
          try { localStorage.removeItem(k); } catch (_) {}
        });

        if (typeof HomeCache !== 'undefined' && HomeCache.store) {
          delete HomeCache.store['daily_mixes'];
          delete HomeCache.store['home_vibe'];
          try {
            window.electronAPI?.writeCacheFile?.(HomeCache.store);
          } catch (_) {}
        }

        app.vars.state.vibeTracks = [];
        app.vars.myWaveCurrentTracks = [];
        if (app.vars.state.isRadioQueue || app.vars.state.myWaveActive) {
          app.vars.state.queue = app.vars.state.currentTrack ? [app.vars.state.currentTrack] : [];
          app.vars.state.queueIndex = app.vars.state.currentTrack ? 0 : -1;
          app.vars.state.isRadioQueue = false;
          app.vars.state.myWaveActive = false;
          app.fn.updateQueueBadge();
        }

        await app.fn.fetchPersonalVibe(true);
        await app.fn.generateDailyMixes(true);
        btnResetRecommendations.disabled = false;
        app.vars.showToast('Recommendations reset', 'success');
      } catch (err) {
        console.error('Failed to reset recommendations:', err);
      } finally {
        btnResetRecommendations.disabled = false;
      }
    });
  }
app.vars.favArtistsFetchGen = 0;
const btnToggleAiluHome = document.getElementById('btn-toggle-ailu-home');
if (btnToggleAiluHome) {
    btnToggleAiluHome.addEventListener('click', () => {
      const cur = localStorage.getItem('ailu_home_layout') || 'spotify';
      const next = cur === 'ailu' ? 'spotify' : 'ailu';
      localStorage.setItem('ailu_home_layout', next);
      app.fn.applyHomeLayout();
    });
  }
const btnHomeSpotify = document.getElementById('home-layout-spotify');
const btnHomeAilu = document.getElementById('home-layout-ailu');
if (btnHomeSpotify) {
    btnHomeSpotify.addEventListener('click', () => {
      localStorage.setItem('ailu_home_layout', 'spotify');
      app.fn.applyHomeLayout();
    });
  }
if (btnHomeAilu) {
    btnHomeAilu.addEventListener('click', () => {
      localStorage.setItem('ailu_home_layout', 'ailu');
      app.fn.applyHomeLayout();
    });
  }
app.vars.cacheModal = document.getElementById('cache-modal');
app.vars.cacheModalCard = document.querySelector('.cache-modal-card');
app.vars.btnCancelCache = document.getElementById('btn-cancel-cache');
app.vars.btnConfirmClearCache = document.getElementById('btn-confirm-clear-cache');
const cacheAudioSize = document.getElementById('cache-audio-size');
const cacheWebSize = document.getElementById('cache-web-size');
app.vars.CACHE_BAR_MAX_BYTES = 4 * 1024 * 1024 * 1024;
app.vars.CACHE_BAR_SAFE_STOP = 0.25;
app.vars.CACHE_BAR_DANGER_STOP = 0.75;
app.vars.CACHE_BAR_MIN_VISIBLE_PX = 4;
app.vars.cacheBars = {
    audio: { canvas: document.getElementById('cache-audio-bar'), current: 0, from: 0, to: 0, t0: 0, dur: 0 },
    web: { canvas: document.getElementById('cache-web-bar'), current: 0, from: 0, to: 0, t0: 0, dur: 0 }
  };
app.vars.cacheRafId = 0;
app.vars.cachePhase = 0;
app.vars.cacheSpeed = 0.06;
app.vars.cacheTargetSpeed = 0.06;
let cacheBusy = false;
app.vars.cacheColors = { primary: '#6750A4', dim: '#E6E0E9', warn: '#F9A825', error: '#B3261E' };
const cacheWait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
document.addEventListener('click', async (e) => {
    const btn = e.target.closest('#btn-open-clear-cache');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (!app.vars.cacheModal || cacheBusy) return;

    app.vars.cacheColors = app.fn.readCacheColors();
    app.vars.cacheSpeed = 0.06;
    app.vars.cacheTargetSpeed = 0.06;
    Object.keys(app.vars.cacheBars).forEach((key) => {
      const bar = app.vars.cacheBars[key];
      bar.current = 0;
      bar.from = 0;
      bar.to = 0;
      bar.dur = 0;
    });
    if (cacheAudioSize) { cacheAudioSize.textContent = 'calculating...'; cacheAudioSize.dataset.val = '0'; }
    if (cacheWebSize) { cacheWebSize.textContent = 'calculating...'; cacheWebSize.dataset.val = '0'; }

    app.vars.cacheModal.classList.remove('hidden');
    requestAnimationFrame(() => app.vars.cacheModal.classList.add('visible'));
    if (!app.vars.cacheRafId) app.vars.cacheRafId = requestAnimationFrame(app.fn.cacheFrame);

    let sizes = { audio: 0, web: 0 };
    try {
      if (window.electronAPI && window.electronAPI.getCacheSize) {
        sizes = await window.electronAPI.getCacheSize();
      }
    } catch (err) {
      console.warn('getCacheSize failed', err);
    }
    if (cacheAudioSize) { cacheAudioSize.textContent = app.fn.formatBytes(sizes.audio); cacheAudioSize.dataset.val = String(sizes.audio); }
    if (cacheWebSize) { cacheWebSize.textContent = app.fn.formatBytes(sizes.web); cacheWebSize.dataset.val = String(sizes.web); }
    app.fn.setCacheBarTarget(app.vars.cacheBars.audio, sizes.audio, 900);
    app.fn.setCacheBarTarget(app.vars.cacheBars.web, sizes.web, 900);
  });
if (app.vars.btnCancelCache) {
    app.vars.btnCancelCache.addEventListener('click', () => {
      if (cacheBusy) return;
      app.fn.closeCacheModal();
    });
  }
if (app.vars.btnConfirmClearCache) {
    app.vars.btnConfirmClearCache.addEventListener('click', async () => {
      if (cacheBusy) return;
      cacheBusy = true;
      app.vars.btnConfirmClearCache.disabled = true;
      if (app.vars.btnCancelCache) app.vars.btnCancelCache.disabled = true;

      app.vars.cacheModalCard.classList.add('cleaning');
      app.vars.cacheTargetSpeed = 0.2;

      const startAudio = parseInt(cacheAudioSize.dataset.val || '0', 10);
      const startWeb = parseInt(cacheWebSize.dataset.val || '0', 10);
      app.fn.animateValue(cacheAudioSize, startAudio, 0, 1500);
      app.fn.animateValue(cacheWebSize, startWeb, 0, 1500);
      app.fn.setCacheBarTarget(app.vars.cacheBars.audio, 0, 1500);
      app.fn.setCacheBarTarget(app.vars.cacheBars.web, 0, 1500);

      const startedAt = Date.now();
      try {
        await window.electronAPI.clearCache();
      } catch (err) {
        console.warn('clearCache failed', err);
      }
      await cacheWait(Math.max(0, 1500 - (Date.now() - startedAt)));

      app.vars.cacheModalCard.classList.add('finishing');
      app.vars.cacheTargetSpeed = 0;
      await cacheWait(350);

      app.vars.cacheModalCard.classList.remove('cleaning', 'finishing');
      app.vars.cacheModalCard.classList.add('done');
      cacheAudioSize.dataset.val = '0';
      cacheWebSize.dataset.val = '0';
      await cacheWait(1200);

      cacheBusy = false;
      app.fn.closeCacheModal();
    });
  }
const btnChangeMusicFolder = document.getElementById('btn-change-music-folder');
if (btnChangeMusicFolder) {
    btnChangeMusicFolder.addEventListener('click', async () => {
      if (!window.electronAPI || !window.electronAPI.pickDataDir) return;
      if (btnChangeMusicFolder.disabled) return;
      let info = null;
      try { info = await window.electronAPI.getDataDir(); } catch (e) {}
      const dir = await window.electronAPI.pickDataDir();
      if (!dir) return;
      if (info && info.dir && dir === info.dir) {
        app.vars.showToast('This is already the music folder');
        return;
      }
      const move = window.confirm(
        'Move your existing music to the new folder?\n\n' +
        'OK: move all downloaded and imported files, then restart Ailu.\n' +
        'Cancel: switch to the new folder without moving (files stay in the old one).'
      );
      btnChangeMusicFolder.disabled = true;
      const originalLabel = btnChangeMusicFolder.textContent;
      btnChangeMusicFolder.textContent = move ? 'Moving...' : 'Switching...';
      app.vars.showToast(move ? 'Moving your music, this may take a while...' : 'Switching music folder...');
      let res = null;
      try {
        res = await window.electronAPI.setDataDir(dir, move);
      } catch (e) {
        res = { ok: false, error: e.message };
      }
      if (!res || !res.ok) {
        app.vars.showToast((res && res.error) || 'Could not change the music folder', 'error');
        btnChangeMusicFolder.disabled = false;
        btnChangeMusicFolder.textContent = originalLabel;
        return;
      }
      btnChangeMusicFolder.textContent = 'Restarting...';
      app.vars.showToast('Restarting Ailu...');
      setTimeout(() => { if (window.electronAPI.restartApp) window.electronAPI.restartApp(); }, 400);
    });
  }
const btnChangeDownloadFolder = document.getElementById('btn-change-download-folder');
if (btnChangeDownloadFolder) {
    btnChangeDownloadFolder.addEventListener('click', async () => {
      if (!window.electronAPI || !window.electronAPI.pickDownloadDir) return;
      if (btnChangeDownloadFolder.disabled) return;
      let info = null;
      try { info = await window.electronAPI.getDownloadDir(); } catch (e) {}
      const dir = await window.electronAPI.pickDownloadDir();
      if (!dir) return;
      if (info && info.dir && dir === info.dir) {
        app.vars.showToast('This is already the download folder');
        return;
      }
      btnChangeDownloadFolder.disabled = true;
      let res = null;
      try {
        res = await window.electronAPI.setDownloadDir(dir);
      } catch (e) {
        res = { ok: false, error: e.message };
      }
      btnChangeDownloadFolder.disabled = false;
      if (!res || !res.ok) {
        app.vars.showToast((res && res.error) || 'Could not change the download folder', 'error');
        return;
      }
      app.fn.updateDownloadFolderUI();
      app.fn.updateDownloadCaptionPath();
      app.vars.showToast('Downloads will be saved to ' + res.dir);
    });
  }
const btnResetDownloadFolder = document.getElementById('btn-reset-download-folder');
if (btnResetDownloadFolder) {
    btnResetDownloadFolder.addEventListener('click', async () => {
      if (!window.electronAPI || !window.electronAPI.resetDownloadDir) return;
      if (btnResetDownloadFolder.disabled) return;
      btnResetDownloadFolder.disabled = true;
      let res = null;
      try {
        res = await window.electronAPI.resetDownloadDir();
      } catch (e) {
        res = { ok: false, error: e.message };
      }
      btnResetDownloadFolder.disabled = false;
      if (!res || !res.ok) {
        app.vars.showToast((res && res.error) || 'Could not reset the download folder', 'error');
        return;
      }
      app.fn.updateDownloadFolderUI();
      app.vars.showToast('Download folder reset to default');
    });
  }
const btnDeleteOfflineTrack = document.getElementById('btn-delete-offline-track');
if (btnDeleteOfflineTrack) {
    btnDeleteOfflineTrack.addEventListener('click', async () => {
      if (!app.vars.trackToDownload || !app.vars.trackToDownload.id) return;
      try {
        await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/offline-delete?id=${encodeURIComponent(app.vars.trackToDownload.id)}`, { method: 'POST' });
        app.vars.showToast('Track removed from offline cache');
        app.fn.updateOfflineStorageUI();
        if (app.vars.el.downloadModal) app.fn.closeModal(app.vars.el.downloadModal);
      } catch (e) {
        app.vars.showToast('Failed to delete offline track');
      }
    });
  }
const btnClearOffline = document.getElementById('btn-clear-offline');
const clearOfflineModal = document.getElementById('clear-offline-modal');
const btnCancelClearOffline = document.getElementById('btn-cancel-clear-offline');
const btnConfirmClearOffline = document.getElementById('btn-confirm-clear-offline');
if (btnClearOffline && clearOfflineModal) {
    btnClearOffline.addEventListener('click', () => {
      app.fn.openModal(clearOfflineModal);
    });
  }
if (btnCancelClearOffline && clearOfflineModal) {
    btnCancelClearOffline.addEventListener('click', () => {
      app.fn.closeModal(clearOfflineModal);
    });
  }
if (btnConfirmClearOffline && clearOfflineModal) {
    btnConfirmClearOffline.addEventListener('click', async () => {
      try {
        await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/clear-offline-library`, { method: 'POST' });
        app.vars.showToast('Offline library cleared');
        app.fn.updateOfflineStorageUI();
      } catch (e) {
        app.vars.showToast('Failed to clear offline library');
      }
      app.fn.closeModal(clearOfflineModal);
    });
  }
app.vars.toolsPollInterval = null;
app.vars.toolsWavyYt = null;
app.vars.toolsWavyFf = null;
app.vars.STATUS_ICONS = {
    pending: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--md-sys-color-outline);"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    downloading: '<svg class="g-spinner" style="width: 18px; height: 18px;" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg>',
    done: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color: #4cd964;"><polyline points="20 6 9 17 4 12"/></svg>',
    error: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--md-sys-color-error, #ff5449);"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
  };
const btnInstallTools = document.getElementById('btn-install-tools');
if (btnInstallTools) {
    btnInstallTools.addEventListener('click', () => {
      app.fn.startToolsInstall();
    });
  }
const toolsModal = document.getElementById('tools-install-modal');
const btnConfirmInstallTools = document.getElementById('btn-confirm-install-tools');
const btnDismissToolsModal = document.getElementById('btn-dismiss-tools-modal');
const btnCloseToolsModal = document.getElementById('btn-close-tools-modal');
const btnRetryTools = document.getElementById('btn-retry-tools');
if (btnConfirmInstallTools) {
    btnConfirmInstallTools.addEventListener('click', () => {
      app.fn.startToolsInstall();
    });
  }
if (btnRetryTools) {
    btnRetryTools.addEventListener('click', () => {
      app.fn.startToolsInstall();
    });
  }
if (btnDismissToolsModal && toolsModal) {
    btnDismissToolsModal.addEventListener('click', () => {
      if (!app.vars.state.toolsReady) return;
      app.fn.closeModal(toolsModal);
    });
  }
if (btnCloseToolsModal && toolsModal) {
    btnCloseToolsModal.addEventListener('click', () => {
      if (!app.vars.state.toolsReady) return;
      app.fn.closeModal(toolsModal);
    });
  }
if (toolsModal) {
    toolsModal.addEventListener('click', (e) => {
      if (e.target === toolsModal) {
        if (!app.vars.state.toolsReady) {
          e.stopPropagation();
          e.preventDefault();
        } else {
          app.fn.closeModal(toolsModal);
        }
      }
    });
  }
app.vars.btnCopyDiagnostics = document.getElementById('btn-copy-diagnostics');
app.vars.btnOpenShortcuts = document.getElementById('btn-open-shortcuts');
app.vars.shortcutsModal = document.getElementById('shortcuts-modal');
app.vars.btnCloseShortcutsModal = document.getElementById('btn-close-shortcuts-modal');
app.vars.shortcutRecordingTarget = null;
app.vars.shortcutRecordingCleanup = null;
}
