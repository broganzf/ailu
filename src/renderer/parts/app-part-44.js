// app-part-44.js - Ailu renderer application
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
        if (typeof audioEngine !== 'undefined' && audioEngine && audioEngine.ctx && audioEngine.ctx.state !== 'running') {
          audioEngine.ctx.resume().catch(() => {});
        }
        if (typeof enqueueStreamPrefetch === 'function') {
          enqueueStreamPrefetch(prefetchTrackObj, { priority: true, warmBytes: true, interactive: true });
        }
      });
      card.addEventListener('mouseenter', () => {
        spHoverTimer = setTimeout(() => {
          if (typeof enqueueStreamPrefetch === 'function') {
            enqueueStreamPrefetch(prefetchTrackObj, { priority: true, warmBytes: true });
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
    const sample = [...(state.favorites || []), ...(state.history || [])];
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
    const hasCyrPlaylist = (state.playlists || []).some(p => p && p.name && /[а-яёіїєґ]/i.test(p.name));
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
    const allTracks = [...(state.favorites || []), ...(state.history || [])];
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

    const cachedTrend = regionMatches ? ((window.HomeCache && window.HomeCache.get('home_trending')) || safeJson('ailu_trending_cache', null)?.tracks) : null;
    const rawLocal = regionMatches ? safeJson('ailu_trending_cache', null) : null;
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
      const port = state.serverPort || 38472;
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
    const filteredTracks = (tracks || []).filter(t => !isTrackBlocked(t) && !isArtistBlocked(t.artist) && !isTrackFailedOrUnavailable(t) && Boolean(getTrackThumbUrl(t)));
    const sig = filteredTracks.map(t => t.id).join(',');
    if (row._lastHomeSig === sig && row.children.length > 0) return;
    row._lastHomeSig = sig;
    row.innerHTML = '';
    const isSpTrend = row.id === 'sp-trend';
    filteredTracks.forEach((track, idx) => {
      const card = spCard({
        cover: (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(track) : '') || track.thumbnail || track.cover || '',
        title: track.title || 'Untitled',
        sub: track.artist || track.uploader || 'Unknown artist',
        isExplicit: isTrackExplicit(track),
        prefetchTrackObj: track,
        onClick: () => {
          state.isRadioQueue = false;
          playTrack(track, [...filteredTracks], idx);
        }
      });
      if (isSpTrend) {
        const coverWrap = card.querySelector('.sp-card-cover');
        if (coverWrap) {
          const listenersStr = track.listenersText || ((Math.floor((idx * 173 + 240) % 900) + 120) + 'K');
          const badge = document.createElement('div');
          badge.className = 'sp-trend-listeners';
          badge.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="13px" width="13px" fill="currentColor"><path d="M7.15,17.65V6.35q0-0.7 0.47-1.14t1.1-0.44q0.2,0 0.43,0.05T9.58,5l8.9,5.67q0.35,0.22 0.54,0.59T19.2,12t-0.19,0.74q-0.19,0.36-0.54,0.59L9.58,19q-0.2,0.13-0.43,0.18T8.73,19.23q-0.63,0-1.1-0.44T7.15,17.65Z"/></svg><span>${escapeHtml(listenersStr)}</span>`;
          coverWrap.appendChild(badge);
        }
      }
      row.appendChild(card);
    });
    bindHorizontalWheel(row);
    requestAnimationFrame(() => updateRowFade(row));
    refreshOverflowFades(row);
  }

  const MIX_KEY = 'ailu_daily_mixes';

  function getLocalDateString() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  async function planMixes() {
    const profile = await computeTasteProfile(40);
    const seeds = (profile && Array.isArray(profile.seeds)) ? profile.seeds : [];
    if (seeds.length === 0) return [];

    const artistMap = new Map();
    for (const s of seeds) {
      if (!s || !s.artist) continue;
      const norm = normalizeArtistName(s.artist);
      if (!norm) continue;
      if (!artistMap.has(norm)) {
        artistMap.set(norm, { name: s.artist, tracks: [] });
      }
      artistMap.get(norm).tracks.push(s);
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

  if (typeof window !== 'undefined') {
    if (!window.crypto) {
      try { window.crypto = {}; } catch (_) {}
    }
    if (window.crypto && typeof window.crypto.createHash !== 'function') {
      try {
        let nodeCrypto = null;
        if (typeof require === 'function') {
          try { nodeCrypto = require('crypto'); } catch (_) {}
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

  async function generateDailyMixes(force = false) {
    if (!getAdv('my_wave', true)) return null;
    const sp = (localStorage.getItem('ailu_home_layout') || 'spotify') === 'spotify';
    if (!sp) return null;

    const today = getLocalDateString();
    let cached = (window.HomeCache && window.HomeCache.get('daily_mixes', 24 * 3600 * 1000)) || safeJson(MIX_KEY, null);
    if (!cached) {
      try {
        const raw = localStorage.getItem(MIX_KEY);
        if (raw) cached = JSON.parse(raw);
      } catch (_) {}
    }

    if (!force && cached && cached.day === today && Array.isArray(cached.mixes) && cached.mixes.length > 0) {
      const seenDayKeys = new Set();
      const seenDayIds = new Set();
      if (Array.isArray(myWaveCurrentTracks)) {
        myWaveCurrentTracks.forEach(t => {
          if (!t) return;
          const k = (t.artist && t.title && typeof getTrackNormalizedKey === 'function')
            ? getTrackNormalizedKey(t.artist, t.title)
            : '';
          if (k) seenDayKeys.add(k);
          const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
          if (cid) seenDayIds.add(cid);
        });
      }
      cached.mixes.forEach(m => {
        if (Array.isArray(m.tracks)) {
          const seenInMix = [];
          m.tracks = m.tracks.filter(tr => {
            if (isTrackBlocked(tr) || isArtistBlocked(tr.artist) || isTrackFailedOrUnavailable(tr) || !getTrackThumbUrl(tr)) return false;
            const k = (tr && tr.artist && tr.title && typeof getTrackNormalizedKey === 'function')
              ? getTrackNormalizedKey(tr.artist, tr.title)
              : '';
            const cid = (tr && typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(tr) : '') || (tr && tr.id ? String(tr.id).trim() : '');
            if (cid && seenDayIds.has(cid)) return false;
            if (k && seenDayKeys.has(k)) return false;
            if (seenInMix.some(existing => isDuplicateOrVariantTrack(tr, existing))) return false;
            if (cid) seenDayIds.add(cid);
            if (k) seenDayKeys.add(k);
            seenInMix.push(tr);
            return true;
          });
        }
      });
      return cached;
    }

    if (state.mixesBusy) return cached;
    state.mixesBusy = true;
    if (typeof beginBusy === 'function') beginBusy('vibe');

    let buckets = [];
    try {
      buckets = await planMixes();
    } catch (_) {}

    state._plannedMixCount = buckets.length;
    if (typeof renderMadeForYou === 'function') renderMadeForYou();

    const generatedMixes = [];
    const usedDayTrackKeys = new Set();
    const usedDayTrackIds = new Set();

    if (Array.isArray(myWaveCurrentTracks)) {
      myWaveCurrentTracks.forEach(t => {
        if (!t) return;
        const k = (t.artist && t.title && typeof getTrackNormalizedKey === 'function')
          ? getTrackNormalizedKey(t.artist, t.title)
          : '';
        if (k) usedDayTrackKeys.add(k);
        const cid = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(t) : '') || (t.id ? String(t.id).trim() : '');
        if (cid) usedDayTrackIds.add(cid);
      });
    }

    try {
      const profile = await computeTasteProfile();
      for (let i = 0; i < buckets.length; i++) {
        const bucket = buckets[i];
        const baseAvoid = typeof getWaveAvoid === 'function' ? getWaveAvoid() : { keys: [], artists: [], ids: [] };
        const avoidKeys = Array.from(new Set([
          ...(Array.isArray(baseAvoid?.keys) ? baseAvoid.keys : []),
          ...usedDayTrackKeys
        ]));
        const avoidIds = Array.from(new Set([
          ...(Array.isArray(baseAvoid?.ids) ? baseAvoid.ids : []),
          ...usedDayTrackIds
        ]));
        const payload = {
          history: (state.history || []).slice(0, 30),
          favorites: (state.favorites || []).slice(0, 25),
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
          const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/vibe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (data && data.success && Array.isArray(data.tracks)) {
            const uniqueMixTracks = [];
            for (const tr of data.tracks) {
              if (isTrackBlocked(tr) || isArtistBlocked(tr.artist) || isTrackFailedOrUnavailable(tr) || !getTrackThumbUrl(tr)) continue;
              const k = (tr && tr.artist && tr.title && typeof getTrackNormalizedKey === 'function')
                ? getTrackNormalizedKey(tr.artist, tr.title)
                : '';
              const cid = (tr && typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(tr) : '') || (tr && tr.id ? String(tr.id).trim() : '');
              if (cid && usedDayTrackIds.has(cid)) continue;
              if (k && usedDayTrackKeys.has(k)) continue;
              if (uniqueMixTracks.some(existing => isDuplicateOrVariantTrack(tr, existing))) continue;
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
              localStorage.setItem(MIX_KEY, JSON.stringify({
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
      state.mixesBusy = false;
      delete state._plannedMixCount;
      if (typeof endBusy === 'function') endBusy('vibe');
      localStorage.setItem(MIX_KEY, JSON.stringify({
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
    let cached = (window.HomeCache && window.HomeCache.get('daily_mixes', 24 * 3600 * 1000)) || safeJson(MIX_KEY, null);
    if (!cached) {
      try {
        const raw = localStorage.getItem(MIX_KEY);
        if (raw) cached = JSON.parse(raw);
      } catch (_) {}
    }

    const mixes = (cached && cached.day === today && Array.isArray(cached.mixes)) ? cached.mixes : [];
    const hasWave = Array.isArray(myWaveCurrentTracks) && myWaveCurrentTracks.length > 0;

    if (!cached || cached.day !== today) {
      setTimeout(() => {
        if (!state.mixesBusy) generateDailyMixes(false);
      }, 3000);
    }

    if (!hasWave && mixes.length === 0 && !state.mixesBusy) {
      sec.hidden = true;
      return;
    }

    sec.hidden = false;
    const sig = hasWave + '|' + (myWaveCurrentTracks[0]?.id || '') + '|' + mixes.map(m => m.id + ':' + m.tracks.length).join(',') + '|' + Boolean(state.mixesBusy);
    if (row._lastHomeSig === sig && row.children.length > 0) return;
    row._lastHomeSig = sig;
    row.innerHTML = '';

    let myWaveCard;
    if (hasWave) {
      myWaveCard = spCard({
        cover: coverCandidatesFromTracks(myWaveCurrentTracks),
        title: 'For you',
        sub: 'Based on your taste',
        onClick: playMyWave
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
      myWaveCard.addEventListener('click', playMyWave);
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
            openAlbum({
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

    if (state.mixesBusy) {
      const totalToRender = Math.max(mixes.length, state._plannedMixCount || 5);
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

    bindHorizontalWheel(row);
    requestAnimationFrame(() => updateRowFade(row));
    if (typeof updateSidebarSplitCovers === 'function') updateSidebarSplitCovers();
    refreshOverflowFades(row);
  }

  const btnRegenMixes = document.getElementById('btn-regen-mixes');
  if (btnRegenMixes) {
    btnRegenMixes.addEventListener('click', (e) => {
      e.stopPropagation();
      const spMade = document.getElementById('sp-made');
      if (spMade) spMade._lastHomeSig = '';
      fetchPersonalVibe(true).catch(() => {});
      if (state.mixesBusy) return;
      localStorage.removeItem(MIX_KEY);
      generateDailyMixes(true);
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

        state.vibeTracks = [];
        myWaveCurrentTracks = [];
        if (state.isRadioQueue || state.myWaveActive) {
          state.queue = state.currentTrack ? [state.currentTrack] : [];
          state.queueIndex = state.currentTrack ? 0 : -1;
          state.isRadioQueue = false;
          state.myWaveActive = false;
          updateQueueBadge();
        }

        await fetchPersonalVibe(true);
        await generateDailyMixes(true);
        btnResetRecommendations.disabled = false;
        showToast('Recommendations reset', 'success');
      } catch (err) {
        console.error('Failed to reset recommendations:', err);
      } finally {
        btnResetRecommendations.disabled = false;
      }
    });
  }

  let favArtistsFetchGen = 0;

  function renderFavArtistsHome() {
    const sec = document.getElementById('sp-artists-sec');
    const container = document.getElementById('sp-artists');
    if (!sec || !container) return;
    if (!getAdv('fav_artists', true)) {
      sec.style.display = 'none';
      return;
    }
    const artists = getFavoriteArtistsList();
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
      const card = buildFavArtistCircleCard(a, false, 0, false);
      frag.appendChild(card);
      if (!a.avatar || !a.fans) {
        toFetch.push({ artist: a, card });
      }
    });
    container.appendChild(frag);
    if (typeof bindHorizontalWheel === 'function') bindHorizontalWheel(container);

    if (toFetch.length > 0) {
      const gen = ++favArtistsFetchGen;
      const concurrency = Math.min(4, toFetch.length);
      let queueIdx = 0;
      const runWorker = async (initialDelay) => {
        if (initialDelay) await new Promise(r => setTimeout(r, initialDelay));
        while (queueIdx < toFetch.length) {
          if (gen !== favArtistsFetchGen) return;
          const item = toFetch[queueIdx++];
          if (!item) break;
          await fetchFavArtistMeta(item.artist, item.card);
          if (queueIdx < toFetch.length) {
            await new Promise(r => setTimeout(r, 200));
          }
        }
      };
      for (let i = 0; i < concurrency; i++) {
        runWorker(i * 200);
      }
    }
    refreshOverflowFades(container);
  }

  function renderSpotifyHome() {
    renderQuickAccess();
    renderTrending();
    renderMadeForYou();
    renderFavArtistsHome();
    refreshOverflowFades();
  }
