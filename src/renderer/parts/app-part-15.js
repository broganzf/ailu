// app-part-15.js - Ailu renderer application
    tvkProgRowEl.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      if (e.target.closest('#tvk-top-moment-pin')) {
        e.stopPropagation();
        e.preventDefault();
        const trk = state.currentTrack;
        const mt = typeof getTopMoment === 'function' ? getTopMoment(trk) : null;
        if (el.nativeAudio && mt !== null && Number.isFinite(mt)) {
          el.nativeAudio.currentTime = mt;
          updateMediaPositionState();
        }
        return;
      }
      isDraggingTvkScrubber = true;
      isDraggingScrubber = true;
      hasDrawnPausedFrame = false;
      if (!animationFrameId) startVisualizers();
      updateTvkScrubberPositionFromEvent(e);
      try { tvkProgRowEl.setPointerCapture(e.pointerId); } catch (_) {}
    });
    tvkProgRowEl.addEventListener('contextmenu', (e) => {
      if (e.target.closest('#tvk-top-moment-pin')) {
        e.preventDefault();
        e.stopPropagation();
        if (state.currentTrack) {
          removeTopMoment(state.currentTrack);
          showToast(typeof t === 'function' ? t('Top moment removed') : 'Top moment removed');
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (!state.currentTrack) return;
      const targetTime = updateTvkScrubberPositionFromEvent(e);
      openTrackContextMenu(e, state.currentTrack, { timestamp: targetTime });
    });
    tvkProgRowEl.addEventListener('pointermove', (e) => {
      if (!isDraggingTvkScrubber) return;
      updateTvkScrubberPositionFromEvent(e);
    });
    const finishTvkSeek = (e) => {
      if (!isDraggingTvkScrubber) return;
      isDraggingTvkScrubber = false;
      isDraggingScrubber = false;
      const targetTime = updateTvkScrubberPositionFromEvent(e);
      if (!isNaN(targetTime) && el.nativeAudio) {
        el.nativeAudio.currentTime = targetTime;
        updateMediaPositionState();
      }
      state.scrubberDragTargetTime = undefined;
      try { tvkProgRowEl.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    tvkProgRowEl.addEventListener('pointerup', finishTvkSeek);
    tvkProgRowEl.addEventListener('pointercancel', finishTvkSeek);
  }

  let playbarTimelineTimer = null;
  if (el.playbar) {
    const showBarTimeline = () => {
      if (playbarTimelineTimer) { clearTimeout(playbarTimelineTimer); playbarTimelineTimer = null; }
      if (!el.playbar.classList.contains('bar-timeline-visible')) {
        el.playbar.classList.add('bar-timeline-visible');
      }
    };
    const hideBarTimelineDelayed = () => {
      if (playbarTimelineTimer) clearTimeout(playbarTimelineTimer);
      playbarTimelineTimer = setTimeout(() => {
        playbarTimelineTimer = null;
        if (!isDraggingScrubber && el.playbar) el.playbar.classList.remove('bar-timeline-visible');
      }, 500);
    };
    el.playbar.addEventListener('mouseenter', showBarTimeline, { passive: true });
    el.playbar.addEventListener('pointermove', () => {
      if (playbarTimelineTimer) showBarTimeline();
    }, { passive: true });
    el.playbar.addEventListener('mouseleave', hideBarTimelineDelayed, { passive: true });
    el.playbar.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.03 : -0.03;
      if (typeof adjustVolume === 'function') adjustVolume(step);
    }, { passive: false });
  }

  function getAllPresets() {
    return [...defaultPresets, ...state.customPresets];
  }

  function renderPresets() {
    const all = getAllPresets();

    const createPresetChip = (p) => {
      const chip = document.createElement('div');
      chip.className = 'preset-chip';
      if (state.activePresetId === p.id) chip.classList.add('active');

      const isCustom = p.id.startsWith('custom_');
      chip.dataset.isCustom = isCustom ? 'true' : 'false';
      chip.dataset.presetId = p.id;

      chip.innerHTML = `
      <span class="preset-name-label">${escapeHtml(p.name)}</span>
      ${isCustom ? `
        <div class="preset-actions">
          <button type="button" class="preset-btn-action btn-rename-p" title="Rename" aria-label="Rename preset">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
          </button>
          <button type="button" class="preset-btn-action btn-delete-p" title="Delete" aria-label="Delete preset">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>` : ''}
      `;

      if (isCustom) {
        const btnRename = chip.querySelector('.btn-rename-p');
        const btnDelete = chip.querySelector('.btn-delete-p');
        if (btnRename) {
          btnRename.addEventListener('click', (e) => {
            e.stopPropagation();
            openRenamePresetModal(p);
          });
        }
        if (btnDelete) {
          btnDelete.addEventListener('click', (e) => {
            e.stopPropagation();
            openDeletePresetConfirm(p);
          });
        }
      }

      chip.addEventListener('click', (e) => {
        if (e.target.closest('.btn-delete-p') || e.target.closest('.btn-rename-p')) return;
        applyPreset(p);
      });

      return chip;
    };

    if (el.presetsContainer) {
      el.presetsContainer.innerHTML = '';
      all.forEach(p => {
        el.presetsContainer.appendChild(createPresetChip(p));
      });
      invalidateFadeCache(el.presetsContainer);
      updatePresetsFade();
    }
  }

  function invalidateFadeCache(targetEl) {
    if (targetEl) {
      targetEl._cachedClientH = undefined;
      targetEl._cachedScrollH = undefined;
    }
  }
  window.invalidateFadeCache = invalidateFadeCache;

  function updateFade(targetEl) {
    if (!targetEl) return;
    if (targetEl._fadeRaf) return;
    targetEl._fadeRaf = requestAnimationFrame(() => {
      targetEl._fadeRaf = 0;
      const st = targetEl.scrollTop;
      const needTop = st > 4;
      if (targetEl._cachedClientH === undefined || targetEl._cachedScrollH === undefined) {
        targetEl._cachedClientH = targetEl.clientHeight;
        targetEl._cachedScrollH = targetEl.scrollHeight;
      }
      const needBottom = st + targetEl._cachedClientH < targetEl._cachedScrollH - 4;
      if (targetEl._lastFadeTop !== needTop) {
        targetEl._lastFadeTop = needTop;
        targetEl.classList.toggle('fade-top', needTop);
      }
      if (targetEl._lastFadeBottom !== needBottom) {
        targetEl._lastFadeBottom = needBottom;
        targetEl.classList.toggle('fade-bottom', needBottom);
      }
    });
  }
  window.updateFade = updateFade;

  function updatePresetsFade() {
    const pc = document.getElementById('presets-container') || el.presetsContainer;
    if (pc) updateFade(pc);
  }

  if (el.presetsContainer) {
    el.presetsContainer.addEventListener('scroll', updatePresetsFade, { passive: true });
  }
  window.addEventListener('resize', () => {
    const pc = document.getElementById('presets-container') || el.presetsContainer;
    invalidateFadeCache(pc);
    updatePresetsFade();
    const c = document.querySelector('#view-album .album-tracks-col');
    if (c) {
      invalidateFadeCache(c);
      updateFade(c);
    }
  });

  let activeTweenRaf = null;
  function tweenSettings(from, to, ms, apply) {
    if (activeTweenRaf) cancelAnimationFrame(activeTweenRaf);
    const t0 = performance.now();
    (function step(t) {
      const k = Math.min(1, (t - t0) / ms), e = k * k * (3 - 2 * k);
      const cur = {};
      for (const key in to) {
        if (typeof to[key] === 'number') cur[key] = from[key] + (to[key] - from[key]) * e;
        else if (Array.isArray(to[key])) {
          cur[key] = to[key].map((v, idx) => (from[key]?.[idx] ?? 0) + (v - (from[key]?.[idx] ?? 0)) * e);
        } else if (typeof to[key] === 'object' && to[key] !== null) {
          cur[key] = { ...from[key] };
          for (const subKey in to[key]) cur[key][subKey] = (from[key]?.[subKey] ?? 0) + (to[key][subKey] - (from[key]?.[subKey] ?? 0)) * e;
        } else cur[key] = to[key];
      }
      apply(cur);
      if (k < 1) activeTweenRaf = requestAnimationFrame(step);
      else activeTweenRaf = null;
    })(t0);
  }

  function applyPreset(preset) {
    const normalized = normalizePreset(preset);
    if (!normalized) return;
    state.activePresetId = normalized.id;
    initAudioContext();
    renderPresets();
    if (Math.abs((normalized.settings.speedPitch ?? 1.0) - 1.0) > 0.001) {
      localStorage.setItem('ailu_link_speed_pitch', '1');
    } else if (Math.abs((normalized.settings.speed ?? 1.0) - 1.0) > 0.001) {
      localStorage.setItem('ailu_link_speed_pitch', '0');
    }
    if (activeTweenRaf) { cancelAnimationFrame(activeTweenRaf); activeTweenRaf = null; }
    if (localStorage.getItem('ailu_smooth_presets') === 'false') {
      state.audioSettings = { ...normalized.settings };
      syncSettingsSlidersToState();
      applyAudioSettings();
      return;
    }
    const fromAudio = JSON.parse(JSON.stringify(state.audioSettings));
    const toAudio = JSON.parse(JSON.stringify(normalized.settings));
    tweenSettings(fromAudio, toAudio, 400, (cur) => {
      state.audioSettings = { ...state.audioSettings, ...cur };
      syncSettingsSlidersToState();
      applyAudioSettings();
    });
  }

  function saveCustomPreset(name) {
    if (!name || !name.trim()) return;
    const newPreset = {
      id: 'custom_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: name.trim(),
      settings: {
        ...state.audioSettings,
        eq: { ...(state.audioSettings.eq || {}) },
        eqBands: [...(state.audioSettings.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])]
      }
    };
    state.customPresets.push(newPreset);
    state.activePresetId = newPreset.id;
    localStorage.setItem('devsize_custom_presets', JSON.stringify(state.customPresets));
    renderPresets();
    persistSoundSettings();
  }

  function openRenamePresetModal(preset) {
    state.presetToRenameId = preset.id;
    if (el.renamePresetName) el.renamePresetName.value = preset.name;
    if (el.renamePresetModal) openModal(el.renamePresetModal);
    if (el.renamePresetName) el.renamePresetName.focus();
  }

  function renameCustomPreset(id, newName) {
    if (!newName || !newName.trim()) return;
    const p = state.customPresets.find(x => x.id === id);
    if (p) {
      p.name = newName.trim();
      localStorage.setItem('devsize_custom_presets', JSON.stringify(state.customPresets));
      renderPresets();
    }
  }

  function deleteCustomPreset(id) {
    state.customPresets = state.customPresets.filter(p => p.id !== id);
    if (state.activePresetId === id) state.activePresetId = 'p_default';
    localStorage.setItem('devsize_custom_presets', JSON.stringify(state.customPresets));
    renderPresets();
    persistSoundSettings();
  }

  function openDeletePresetConfirm(preset) {
    state.presetToDeleteId = preset.id;
    const msg = document.getElementById('delete-preset-msg');
    if (msg) msg.textContent = `Delete preset "${preset.name}"?`;
    const modal = document.getElementById('delete-preset-modal');
    if (modal) openModal(modal);
  }

  const albumResolved = new Map();

  function normalizeMatchText(str) {
    if (!str) return '';
    return str
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function resolveAlbumTrack(album, t) {
    if (!album || !t) return null;
    if (t.url || t.platform === 'local') return t;
    const albumId = album.id || '';
    const trackNo = t.no != null ? t.no : 1;
    const cacheKey = `${albumId}:${trackNo}`;
    if (albumResolved.has(cacheKey)) {
      return albumResolved.get(cacheKey);
    }

    const query = `${t.artist || album.artist || ''} ${t.title || ''}`.trim();
    const platform = state.platform || 'youtube';
    let picked = null;
    try {
      const url = `http://127.0.0.1:${state.serverPort}/api/search?q=${encodeURIComponent(query)}&platform=${platform}&limit=5`;
      const res = await fetch(url);
      const data = await res.json();
      const results = (data && Array.isArray(data.tracks)) ? data.tracks.slice(0, 5) : [];
      if (results.length > 0) {
        const normAlbumTitle = normalizeMatchText(t.title);
        const matching = normAlbumTitle
          ? results.filter(cand => normalizeMatchText(cand.title).includes(normAlbumTitle))
          : results;
        const targetSec = t.durationMs ? t.durationMs / 1000 : null;

        if (matching.length > 0) {
          if (targetSec != null) {
            picked = matching.find(c => {
              const cSec = toSeconds(c.duration);
              return cSec > 0 && Math.abs(cSec - targetSec) <= 6;
            }) || matching[0];
          } else {
            picked = matching[0];
          }
        } else {
          picked = results[0];
        }
      }
    } catch (err) {
      console.warn('[albums] resolve error:', err);
    }

    if (picked) {
      albumResolved.set(cacheKey, picked);
    }
    return picked;
  }

  async function playAlbumFrom(album, tracks, startIndex = 0) {
    if (!album || !tracks || !tracks.length) return;
    const runId = ++currentAlbumPlayRunId;

    const startIdx = Math.max(0, Math.min(startIndex, tracks.length - 1));
    const firstResolved = await resolveAlbumTrack(album, tracks[startIdx]);

    if (currentAlbumPlayRunId !== runId) return;

    if (!firstResolved) {
      showToast('Track not found', 'warning');
      return;
    }

    playTrack(firstResolved, [firstResolved], 0, 'album');

    const hasBusy = typeof beginBusy === 'function';
    if (hasBusy) beginBusy('import');

    try {
      const remaining = tracks.map((t, idx) => ({ t, idx })).filter(item => item.idx !== startIdx);
      const resolvedMap = new Map();
      let skippedCount = 0;

      await pool(remaining, 4, async (item) => {
        if (currentAlbumPlayRunId !== runId) return;
        const resTrack = await resolveAlbumTrack(album, item.t);
        if (currentAlbumPlayRunId !== runId) return;
        if (resTrack) {
          resolvedMap.set(item.idx, resTrack);
        } else {
          skippedCount++;
        }
      });

      if (currentAlbumPlayRunId !== runId) return;

      for (let i = 0; i < tracks.length; i++) {
        if (i === startIdx) continue;
        const cand = resolvedMap.get(i);
        if (!cand) continue;
        const alreadyInQueue = state.queue.some(q => isSameTrack(q, cand));
        if (!alreadyInQueue) {
          state.queue.push(cand);
        }
      }
      updateQueueBadge();
      if (state.currentView === 'queue') renderQueueView();

      if (skippedCount > 0) {
        showToast(`${skippedCount} tracks not found`, 'warning');
      }
    } finally {
      if (hasBusy) endBusy('import');
    }
  }

  let currentAlbumForFeedback = null;
  let mixFeedbackBusy = false;

  function getMixFeedback() {
    const defaultVal = { likedArtists: [], dislikedArtists: [], likedTracks: [], dislikedTracks: [], ratingsByMix: {} };
    try {
      const raw = localStorage.getItem('ailu_mix_feedback');
      const val = raw ? JSON.parse(raw) : defaultVal;
      if (!val || typeof val !== 'object') return defaultVal;
      if (!Array.isArray(val.likedArtists)) val.likedArtists = [];
      if (!Array.isArray(val.dislikedArtists)) val.dislikedArtists = [];
      if (!Array.isArray(val.likedTracks)) val.likedTracks = [];
      if (!Array.isArray(val.dislikedTracks)) val.dislikedTracks = [];
      if (!val.ratingsByMix || typeof val.ratingsByMix !== 'object') val.ratingsByMix = {};
      return val;
    } catch (_) {
      return defaultVal;
    }
  }
  window.getMixFeedback = getMixFeedback;

  function saveMixFeedback(data) {
    try {
      localStorage.setItem('ailu_mix_feedback', JSON.stringify(data || {}));
    } catch (_) {}
  }
  window.saveMixFeedback = saveMixFeedback;

    function syncDailyMixRatingButtons(rating) {
    const bLike = document.getElementById('btn-dm-like');
    const bDislike = document.getElementById('btn-dm-dislike');
    if (bLike) {
      bLike.classList.toggle('active', rating === 'like');
      const svg = bLike.querySelector('svg');
      if (svg) svg.setAttribute('fill', rating === 'like' ? 'currentColor' : 'none');
    }
    if (bDislike) {
      bDislike.classList.toggle('active', rating === 'dislike');
      const svg = bDislike.querySelector('svg');
      if (svg) svg.setAttribute('fill', rating === 'dislike' ? 'currentColor' : 'none');
    }
  }
  window.syncDailyMixRatingButtons = syncDailyMixRatingButtons;

  async function handleDailyMixRating(isLike) {
    if (mixFeedbackBusy) return;
    const album = currentAlbumForFeedback || state.currentAlbum;
    if (!album || !album.id) return;
    mixFeedbackBusy = true;

    try {
      const bLike = document.getElementById('btn-dm-like');
      const bDislike = document.getElementById('btn-dm-dislike');
      const mixFeedbackEl = document.getElementById('daily-mix-feedback');

      const feedback = getMixFeedback();
      if (!feedback.ratingsByMix) feedback.ratingsByMix = {};
      const currentRating = (feedback.ratingsByMix && album.id) ? feedback.ratingsByMix[album.id] : null;

      const tracks = album.tracks || album._tracks || [];
      const artists = new Set();
      if (album.artist && album.artist !== 'Daily Mix') {
        album.artist.split(',').forEach(a => { const tr = a.trim(); if (tr) artists.add(tr); });
      }
      const keyFn = typeof getTrackNormalizedKey === 'function'
        ? getTrackNormalizedKey
        : (art, tit) => String(art || '').toLowerCase().trim() + '::' + String(tit || '').toLowerCase().trim();

      const trackObjs = [];
      tracks.forEach(t => {
        if (!t) return;
        if (t.artist) { const tr = t.artist.trim(); if (tr) artists.add(tr); }
        trackObjs.push({
          id: t.id || '',
          title: t.title || '',
          artist: t.artist || '',
          key: (t.artist && t.title) ? keyFn(t.artist, t.title) : (t.id || '')
        });
      });

      if ((isLike && currentRating === 'like') || (!isLike && currentRating === 'dislike')) {
        delete feedback.ratingsByMix[album.id];
        feedback.likedTracks = feedback.likedTracks.filter(lt => !trackObjs.some(to => (to.id && lt.id === to.id) || (to.key && lt.key === to.key)));
        feedback.dislikedTracks = feedback.dislikedTracks.filter(dt => !trackObjs.some(to => (to.id && dt.id === to.id) || (to.key && dt.key === to.key)));
        feedback.likedArtists = feedback.likedArtists.filter(a => !artists.has(a));
        feedback.dislikedArtists = feedback.dislikedArtists.filter(a => !artists.has(a));
        saveMixFeedback(feedback);
        syncDailyMixRatingButtons(null);
        showToast(t('Rating removed'), 'info');
        return;
      }

      if (currentRating) {
        if (isLike) {
          feedback.dislikedTracks = feedback.dislikedTracks.filter(dt => !trackObjs.some(to => (to.id && dt.id === to.id) || (to.key && dt.key === to.key)));
          feedback.dislikedArtists = feedback.dislikedArtists.filter(a => !artists.has(a));
        } else {
          feedback.likedTracks = feedback.likedTracks.filter(lt => !trackObjs.some(to => (to.id && lt.id === to.id) || (to.key && lt.key === to.key)));
          feedback.likedArtists = feedback.likedArtists.filter(a => !artists.has(a));
        }
      }

      feedback.ratingsByMix[album.id] = isLike ? 'like' : 'dislike';

      trackObjs.forEach(trackObj => {
        if (isLike) {
          if (!feedback.likedTracks.some(lt => (lt.id && lt.id === trackObj.id) || (lt.key && lt.key === trackObj.key))) {
            feedback.likedTracks.push(trackObj);
          }
          feedback.dislikedTracks = feedback.dislikedTracks.filter(dt => (dt.id && dt.id !== trackObj.id) && (!dt.key || dt.key !== trackObj.key));
        } else {
          if (!feedback.dislikedTracks.some(dt => (dt.id && dt.id === trackObj.id) || (dt.key && dt.key === trackObj.key))) {
            feedback.dislikedTracks.push(trackObj);
          }
          feedback.likedTracks = feedback.likedTracks.filter(lt => (lt.id && lt.id !== trackObj.id) && (!lt.key || lt.key !== trackObj.key));
        }
      });

      artists.forEach(a => {
        if (isLike) {
          if (!feedback.likedArtists.includes(a)) feedback.likedArtists.push(a);
          feedback.dislikedArtists = feedback.dislikedArtists.filter(x => x !== a);
        } else {
          if (!feedback.dislikedArtists.includes(a)) feedback.dislikedArtists.push(a);
          feedback.likedArtists = feedback.likedArtists.filter(x => x !== a);
        }
      });

      saveMixFeedback(feedback);
      syncDailyMixRatingButtons(isLike ? 'like' : 'dislike');

      if (mixFeedbackEl) {
        mixFeedbackEl.classList.add('hidden');
      }

      showToast(isLike ? t('Glad you like this mix!') : t('Thanks, we will play this less'), 'info');
    } finally {
      setTimeout(() => { mixFeedbackBusy = false; }, 450);
    }
  }
  window.handleDailyMixRating = handleDailyMixRating;

  function getSavedAlbums() {
    try {
      const raw = localStorage.getItem('ailu_saved_albums');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function setSavedAlbums(list) {
    try {
      localStorage.setItem('ailu_saved_albums', JSON.stringify(list));
    } catch (_) {}
    updateAlbumsCount();
    if (typeof renderSidebarLibraryFeed === 'function') renderSidebarLibraryFeed();
  }

  function updateAlbumsCount() {
    setNavCount(document.getElementById('albums-count'), getSavedAlbums().length);
  }

  function renderSavedAlbums() {
    const container = document.getElementById('saved-albums-grid');
    if (!container) return;
    const saved = typeof getSavedAlbums === 'function' ? [...getSavedAlbums()] : [];
    const showLocal = localStorage.getItem('ailu_show_local') !== 'false';
    const localCnt = (state.localTracks && state.localTracks.length) || 0;

    if (!showLocal && saved.length === 0) {
      container.innerHTML = '<div class="empty-hint" style="padding: 48px 0; text-align: center; width: 100%;">No saved albums yet. Save albums from the album view.</div>';
      return;
    }

    let html = '';
    if (showLocal) {
      html += `
        <div class="search-album-card local-album-card" id="card-saved-local" role="button" tabindex="0">
          <div class="search-album-cover local-grad" style="display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg, #1e293b, #0f172a);">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </div>
          <div class="search-album-info">
            <span class="search-album-title">${escapeHtml(t('My files'))}</span>
            <span class="search-album-sub">${localCnt} ${localCnt === 1 ? 'file' : 'files'}</span>
          </div>
        </div>
      `;
    }

    html += saved.map((album, idx) => {
      const sub = [album.type || 'Album', album.artist || ''].filter(Boolean).join(' · ');
      return `
        <div class="search-album-card" data-album-idx="${idx}" role="button" tabindex="0">
          ${album.cover ? `<img class="search-album-cover" src="${escapeHtml(album.cover)}" alt="${escapeHtml(album.title || '')}" loading="lazy" onerror="this.style.display='none'" />` : '<div class="search-album-cover" style="display:flex;align-items:center;justify-content:center;background:var(--md-sys-color-surface-container-high);"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--md-sys-color-outline);"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>'}
          <div class="search-album-info">
            <span class="search-album-title" title="${escapeHtml(album.title || '')}">${escapeHtml(album.title || '')}</span>
            <span class="search-album-sub" title="${escapeHtml(sub)}">${escapeHtml(sub)}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;

    const localCard = container.querySelector('#card-saved-local');
    if (localCard) {
      localCard.addEventListener('click', () => switchView('local'));
      localCard.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          switchView('local');
        }
      });
    }

    const cards = container.querySelectorAll('.search-album-card[data-album-idx]');
    cards.forEach(card => {
      const idx = parseInt(card.dataset.albumIdx, 10);
      const alb = saved[idx];
      if (!alb) return;
      card.addEventListener('click', () => openAlbum(alb));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          openAlbum(alb);
        }
      });
    });
  }
  window.renderSavedAlbums = renderSavedAlbums;

  let currentAlbumRunId = 0;

  async function openAlbum(album) {
    if (!album) return;
    if (!album.id && album.title) {
      album.id = 'alb_' + encodeURIComponent((album.title + '_' + (album.artist || '')).trim());
    }
    if (!album.id) return;
    if (state.currentView === 'album' && state.currentAlbum && state.currentAlbum.id === album.id && state.currentAlbum._tracks && state.currentAlbum._tracks.length > 0) {
      return;
    }
    const runId = ++currentAlbumRunId;

    state.currentAlbum = album;
    currentAlbumForFeedback = album;
    state.previousView = state.currentView;
    switchView('album');

    const albumView = document.getElementById('view-album');
    const isDailyMix = album.type === 'Daily Mix' || !!album.isDailyMix || String(album.id || '').startsWith('daily-mix') || String(album.id || '').startsWith('dm_');
    if (albumView) {
      albumView.classList.toggle('is-daily-mix', isDailyMix);
    }
    const feedbackData = getMixFeedback();
    const existingRating = (feedbackData.ratingsByMix && album.id) ? feedbackData.ratingsByMix[album.id] : null;

    const bLike = document.getElementById('btn-dm-like');
    const bDislike = document.getElementById('btn-dm-dislike');
    if (bLike && bDislike) {
      if (isDailyMix) {
        bLike.style.display = 'inline-flex';
        bDislike.style.display = 'inline-flex';
        syncDailyMixRatingButtons(existingRating);
        bLike.onclick = (e) => { e.preventDefault(); e.stopPropagation(); handleDailyMixRating(true); };
        bDislike.onclick = (e) => { e.preventDefault(); e.stopPropagation(); handleDailyMixRating(false); };
      } else {
        bLike.style.display = 'none';
        bDislike.style.display = 'none';
      }
    }

    const mixFeedbackEl = document.getElementById('daily-mix-feedback');
    const btnSaveAlbum = document.getElementById('btn-save-album');
    if (!isDailyMix) {
      if (mixFeedbackEl) {
        mixFeedbackEl.classList.add('hidden');
        mixFeedbackEl.style.display = 'none';
      }
      if (btnSaveAlbum) {
        btnSaveAlbum.style.display = 'inline-flex';
        const updateBtnState = () => {
          const list = getSavedAlbums();
          const isSaved = list.some(a => (album.id && a.id === album.id) || (album.title && a.title === album.title && a.artist === album.artist));
          const svg = btnSaveAlbum.querySelector('svg');
          if (svg) svg.setAttribute('fill', isSaved ? 'currentColor' : 'none');
          btnSaveAlbum.classList.toggle('active', isSaved);
          btnSaveAlbum.title = isSaved ? 'Remove from saved albums' : 'Save album';
        };
        updateBtnState();
        btnSaveAlbum.onclick = (e) => {
          e.stopPropagation();
          let list = getSavedAlbums();
          const idx = list.findIndex(a => (album.id && a.id === album.id) || (album.title && a.title === album.title && a.artist === album.artist));
          if (idx >= 0) {
            list.splice(idx, 1);
          } else {
            list.unshift({
              id: album.id,
              title: album.title || '',
              artist: album.artist || '',
              cover: album.cover || '',
              type: album.type || 'Album',
              year: album.year || '',
              trackCount: album.trackCount || (album._tracks ? album._tracks.length : 0)
            });
