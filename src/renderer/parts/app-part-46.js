// app-part-46.js - Ailu renderer application

  function startShortcutRecording(actionKey, btnEl) {
    stopShortcutRecording();
    shortcutRecordingTarget = btnEl;
    btnEl.classList.add('recording');
    btnEl.textContent = 'Press key...';

    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (e.key === 'Escape' || e.code === 'Escape') {
        stopShortcutRecording();
        renderShortcutsModalBody();
        return;
      }

      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        return;
      }

      activeShortcuts[actionKey] = {
        code: e.code,
        ctrl: !!(e.ctrlKey || e.metaKey),
        shift: !!e.shiftKey,
        alt: !!e.altKey
      };
      saveCustomShortcuts();
      stopShortcutRecording();
      renderShortcutsModalBody();
      if (typeof showToast === 'function') {
        showToast('Shortcut updated', 'success');
      }
    };

    shortcutRecordingCleanup = () => {
      window.removeEventListener('keydown', onKey, true);
    };
    window.addEventListener('keydown', onKey, true);
  }

  function renderShortcutsModalBody() {
    if (!shortcutsModal) return;
    const bodyContainer = shortcutsModal.querySelector('.dialog-card > div:nth-child(2)');
    if (!bodyContainer) return;

    let rowsHtml = '';
    for (const item of shortcutMetadata) {
      const binding = activeShortcuts[item.key] || defaultShortcuts[item.key];
      const badge = formatShortcutBadge(binding);
      rowsHtml += `
        <div class="shortcut-row">
          <span class="shortcut-label">${escapeHtml(item.label)}</span>
          <button type="button" class="shortcut-edit-btn" data-action="${item.key}" title="Click to change shortcut">
            ${escapeHtml(badge)}
          </button>
        </div>
      `;
    }

    rowsHtml += `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08);">
        <span style="font-size: calc(11px * var(--font-scale, 1)); color: var(--md-sys-color-on-surface-variant); opacity: 0.85;">Click to rebind · Esc to cancel</span>
        <button type="button" class="btn-outline-pill" id="btn-reset-shortcuts" style="padding: 4px 12px; font-size: calc(11px * var(--font-scale, 1));">Reset to defaults</button>
      </div>
    `;

    bodyContainer.innerHTML = rowsHtml;

    bodyContainer.querySelectorAll('.shortcut-edit-btn').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        startShortcutRecording(btn.dataset.action, btn);
      });
    });

    const btnReset = bodyContainer.querySelector('#btn-reset-shortcuts');
    if (btnReset) {
      btnReset.addEventListener('click', (ev) => {
        ev.stopPropagation();
        stopShortcutRecording();
        activeShortcuts = { ...defaultShortcuts };
        try { localStorage.removeItem('ailu_keyboard_shortcuts'); } catch (_) {}
        renderShortcutsModalBody();
        if (typeof showToast === 'function') {
          showToast('Shortcuts reset to defaults', 'info');
        }
      });
    }
  }

  if (btnOpenShortcuts && shortcutsModal) {
    btnOpenShortcuts.addEventListener('click', () => {
      stopShortcutRecording();
      renderShortcutsModalBody();
      openModal(shortcutsModal);
    });
    shortcutsModal.addEventListener('click', (event) => {
      if (event.target === shortcutsModal) {
        stopShortcutRecording();
        closeModal(shortcutsModal);
      }
    });
  }
  if (btnCloseShortcutsModal && shortcutsModal) {
    btnCloseShortcutsModal.addEventListener('click', () => {
      stopShortcutRecording();
      closeModal(shortcutsModal);
    });
  }

  if (btnCopyDiagnostics) {
    btnCopyDiagnostics.addEventListener('click', async () => {
      if (window.electronAPI && typeof window.electronAPI.getDiagnostics === 'function') {
        navigator.clipboard.writeText(await window.electronAPI.getDiagnostics());
        showToast('Diagnostics copied. Paste it into your report', 'info');
      }
    });
  }

  const btnOpenLogs = document.getElementById('btn-open-logs');
  if (btnOpenLogs) {
    btnOpenLogs.addEventListener('click', () => {
      if (window.electronAPI && typeof window.electronAPI.openLogsFolder === 'function') {
        window.electronAPI.openLogsFolder();
      }
    });
  }

  let trackArtCurrentTrack = null;

  function onTrackArtUpdated(track) {
    if (!track) return;

    const currentCover = getTrackThumbUrl(track);
    if (currentCover) coverAnalysisCache.delete(currentCover);
    if (track.thumbnail) coverAnalysisCache.delete(track.thumbnail);
    const art = getTrackArt(track);
    if (art.cover) coverAnalysisCache.delete(art.cover);

    if (track.id) {
      const cleanId = String(track.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      if (typeof analysisCache !== 'undefined' && analysisCache.delete) {
        analysisCache.delete(cleanId);
      }
    }

    if (state.currentTrack && isSameTrack(state.currentTrack, track)) {
      const thumb = getTrackThumbUrl(state.currentTrack);
      if (thumb) {
        if (el.playbarArtwork) {
          el.playbarArtwork.src = thumb;
          if (typeof m3cSetImage === 'function') m3cSetImage(thumb);
          el.playbarArtwork.style.display = 'block';
        }
        if (el.artworkFallback) el.artworkFallback.style.display = 'none';
        if (el.rightPanelCover) {
          el.rightPanelCover.src = thumb;
          el.rightPanelCover.style.display = 'block';
        }
        if (el.rightPanelFallback) el.rightPanelFallback.style.display = 'none';
      }
      updateRightPanelBanner(thumb);
      updateMediaSession();
      updateThemeFromState();
    }

    const canonical = getTrackCanonicalId(track);
    document.querySelectorAll('.track-row').forEach(row => {
      if (row.dataset && row.dataset.canonicalId === canonical) {
        const wrap = row.querySelector('.track-row-thumb-wrap');
        const img = row.querySelector('.track-row-thumb');
        const newThumb = getTrackThumbUrl(track);
        if (img) {
          if (newThumb) {
            img.src = newThumb;
            img.style.display = '';
          } else {
            img.style.display = 'none';
          }
        } else if (wrap && newThumb) {
          const newImg = document.createElement('img');
          newImg.className = 'track-row-thumb';
          newImg.src = newThumb;
          newImg.alt = '';
          newImg.onerror = () => { newImg.style.display = 'none'; };
          wrap.appendChild(newImg);
        }
      }
    });
  }

  function renderTrackArtModal() {
    if (!trackArtCurrentTrack) return;
    const t = trackArtCurrentTrack;
    const titleEl = document.getElementById('track-art-modal-title');
    if (titleEl) titleEl.textContent = `Art: ${t.title || 'Untitled'}`;

    const art = getTrackArt(t);

    const coverImg = document.getElementById('track-art-cover-img');
    const coverPh = document.getElementById('track-art-cover-placeholder');
    const coverStatus = document.getElementById('track-art-cover-status');
    const activeCover = art.cover || t.thumbnail || '';
    if (activeCover) {
      if (coverImg) {
        coverImg.src = activeCover;
        coverImg.style.display = 'block';
      }
      if (coverPh) coverPh.style.display = 'none';
    } else {
      if (coverImg) coverImg.style.display = 'none';
      if (coverPh) coverPh.style.display = 'block';
    }
    if (coverStatus) coverStatus.textContent = art.cover ? 'Custom cover' : 'Default art';

    const bannerImg = document.getElementById('track-art-banner-img');
    const bannerVid = document.getElementById('track-art-banner-vid');
    const bannerPh = document.getElementById('track-art-banner-placeholder');
    const bannerStatus = document.getElementById('track-art-banner-status');
    const activeBanner = art.banner || localStorage.getItem('ailu_banner_media') || activeCover;
    const isVideo = activeBanner && /\.(mp4|webm)($|\?)/i.test(activeBanner);

    if (activeBanner) {
      if (isVideo) {
        if (bannerImg) bannerImg.style.display = 'none';
        if (bannerVid) {
          bannerVid.src = activeBanner;
          bannerVid.style.display = 'block';
        }
      } else {
        if (bannerVid) bannerVid.style.display = 'none';
        if (bannerImg) {
          bannerImg.src = activeBanner;
          bannerImg.style.display = 'block';
        }
      }
      if (bannerPh) bannerPh.style.display = 'none';
    } else {
      if (bannerImg) bannerImg.style.display = 'none';
      if (bannerVid) bannerVid.style.display = 'none';
      if (bannerPh) bannerPh.style.display = 'block';
    }
    if (bannerStatus) bannerStatus.textContent = art.banner ? 'Custom banner' : (localStorage.getItem('ailu_banner_media') ? 'Global banner' : 'Default art');

    const btnCustomFx = document.getElementById('btn-track-banner-custom-fx');
    const fxControls = document.getElementById('track-banner-fx-controls');
    const sliderBlur = document.getElementById('slider-track-banner-blur');
    const sliderOpacity = document.getElementById('slider-track-banner-opacity');
    const sliderFade = document.getElementById('slider-track-banner-fade');
    const valBlur = document.getElementById('val-track-banner-blur');
    const valOpacity = document.getElementById('val-track-banner-opacity');
    const valFade = document.getElementById('val-track-banner-fade');

    const isFxOn = !!(art.bannerCustomFx || (art.bannerFx && art.bannerFx.enabled));
    if (btnCustomFx) btnCustomFx.classList.toggle('active', isFxOn);
    if (fxControls) fxControls.style.display = isFxOn ? 'flex' : 'none';

    const curBlur = art.bannerBlur !== undefined ? art.bannerBlur : (art.bannerFx && art.bannerFx.blur !== undefined ? art.bannerFx.blur : 3);
    const curOpacity = art.bannerOpacity !== undefined ? art.bannerOpacity : (art.bannerFx && art.bannerFx.opacity !== undefined ? art.bannerFx.opacity : 100);
    const curFade = art.bannerFade !== undefined ? art.bannerFade : (art.bannerFx && art.bannerFx.fade !== undefined ? art.bannerFx.fade : 100);

    if (sliderBlur) {
      sliderBlur.value = curBlur;
      if (valBlur) valBlur.textContent = `${curBlur}px`;
      if (typeof updateRangeProg === 'function') updateRangeProg(sliderBlur);
    }
    if (sliderOpacity) {
      sliderOpacity.value = curOpacity;
      if (valOpacity) valOpacity.textContent = `${curOpacity}%`;
      if (typeof updateRangeProg === 'function') updateRangeProg(sliderOpacity);
    }
    if (sliderFade) {
      sliderFade.value = curFade;
      if (valFade) valFade.textContent = `${curFade}%`;
      if (typeof updateRangeProg === 'function') updateRangeProg(sliderFade);
    }

    if (btnCustomFx) {
      btnCustomFx.onclick = () => {
        const next = !btnCustomFx.classList.contains('active');
        btnCustomFx.classList.toggle('active', next);
        if (fxControls) fxControls.style.display = next ? 'flex' : 'none';
        const b = sliderBlur ? parseInt(sliderBlur.value, 10) : curBlur;
        const o = sliderOpacity ? parseInt(sliderOpacity.value, 10) : curOpacity;
        const f = sliderFade ? parseInt(sliderFade.value, 10) : curFade;
        setTrackArt(t, {
          bannerCustomFx: next,
          bannerBlur: b,
          bannerOpacity: o,
          bannerFade: f,
          bannerFx: { enabled: next, blur: b, opacity: o, fade: f }
        });
        onTrackArtUpdated(t);
      };
    }

    if (sliderBlur) {
      sliderBlur.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valBlur) valBlur.textContent = `${v}px`;
        if (typeof updateRangeProg === 'function') updateRangeProg(e.target);
        const o = sliderOpacity ? parseInt(sliderOpacity.value, 10) : 100;
        const f = sliderFade ? parseInt(sliderFade.value, 10) : 100;
        const active = btnCustomFx ? btnCustomFx.classList.contains('active') : true;
        setTrackArt(t, {
          bannerCustomFx: active,
          bannerBlur: v,
          bannerOpacity: o,
          bannerFade: f,
          bannerFx: { enabled: active, blur: v, opacity: o, fade: f }
        });
        onTrackArtUpdated(t);
      };
    }

    if (sliderOpacity) {
      sliderOpacity.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valOpacity) valOpacity.textContent = `${v}%`;
        if (typeof updateRangeProg === 'function') updateRangeProg(e.target);
        const b = sliderBlur ? parseInt(sliderBlur.value, 10) : 3;
        const f = sliderFade ? parseInt(sliderFade.value, 10) : 100;
        const active = btnCustomFx ? btnCustomFx.classList.contains('active') : true;
        setTrackArt(t, {
          bannerCustomFx: active,
          bannerBlur: b,
          bannerOpacity: v,
          bannerFade: f,
          bannerFx: { enabled: active, blur: b, opacity: v, fade: f }
        });
        onTrackArtUpdated(t);
      };
    }

    if (sliderFade) {
      sliderFade.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valFade) valFade.textContent = `${v}%`;
        if (typeof updateRangeProg === 'function') updateRangeProg(e.target);
        const b = sliderBlur ? parseInt(sliderBlur.value, 10) : 3;
        const o = sliderOpacity ? parseInt(sliderOpacity.value, 10) : 100;
        const active = btnCustomFx ? btnCustomFx.classList.contains('active') : true;
        setTrackArt(t, {
          bannerCustomFx: active,
          bannerBlur: b,
          bannerOpacity: o,
          bannerFade: v,
          bannerFx: { enabled: active, blur: b, opacity: v, fade: v }
        });
        onTrackArtUpdated(t);
      };
    }
  }

  function openTrackArtModal(track, triggerEl = null) {
    if (!track) return;
    trackArtCurrentTrack = track;
    const modal = document.getElementById('track-art-modal');
    if (!modal) return;
    renderTrackArtModal();
    const card = modal.querySelector('.dialog-card') || modal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    openModal(modal);
  }
  window.openTrackArtModal = openTrackArtModal;

  function closeTrackArtModal() {
    const modal = document.getElementById('track-art-modal');
    if (!modal) return;
    const card = modal.querySelector('.dialog-card') || modal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    closeModal(modal);
  }

  const trackArtModal = document.getElementById('track-art-modal');
  const btnCloseTrackArtModal = document.getElementById('btn-close-track-art-modal');
  const btnChooseTrackCover = document.getElementById('btn-choose-track-cover');
  const btnResetTrackCover = document.getElementById('btn-reset-track-cover');
  const btnChooseTrackBanner = document.getElementById('btn-choose-track-banner');
  const btnResetTrackBanner = document.getElementById('btn-reset-track-banner');
  const btnRightPanelArt = document.getElementById('btn-right-panel-art');

  if (btnRightPanelArt) {
    btnRightPanelArt.addEventListener('click', () => {
      if (state.currentTrack) {
        openTrackArtModal(state.currentTrack, btnRightPanelArt);
      }
    });
  }

  if (btnCloseTrackArtModal) {
    btnCloseTrackArtModal.addEventListener('click', closeTrackArtModal);
  }

  if (trackArtModal) {
    trackArtModal.addEventListener('click', (e) => {
      if (e.target === trackArtModal) closeTrackArtModal();
    });
  }

  const isImageFile = (u) => /\.(png|jpe?g|webp|gif)($|\?)/i.test(u);
  const isMediaFile = (u) => /\.(png|jpe?g|webp|gif|mp4|webm)($|\?)/i.test(u);

  if (btnChooseTrackCover) {
    btnChooseTrackCover.addEventListener('click', async () => {
      if (!trackArtCurrentTrack) return;
      if (window.electronAPI && window.electronAPI.pickMedia) {
        const url = await window.electronAPI.pickMedia();
        if (url) {
          if (!isImageFile(url)) {
            showToast('Cover must be an image (PNG, JPG, WebP, GIF)');
            return;
          }
          setTrackArt(trackArtCurrentTrack, { cover: url });
          onTrackArtUpdated(trackArtCurrentTrack);
          renderTrackArtModal();
        }
      }
    });
  }

  if (btnResetTrackCover) {
    btnResetTrackCover.addEventListener('click', () => {
      if (!trackArtCurrentTrack) return;
      setTrackArt(trackArtCurrentTrack, { cover: undefined });
      onTrackArtUpdated(trackArtCurrentTrack);
      renderTrackArtModal();
    });
  }

  if (btnChooseTrackBanner) {
    btnChooseTrackBanner.addEventListener('click', async () => {
      if (!trackArtCurrentTrack) return;
      if (window.electronAPI && window.electronAPI.pickMedia) {
        const url = await window.electronAPI.pickMedia();
        if (url) {
          if (!isMediaFile(url)) {
            showToast('Banner must be image or video (PNG, JPG, WebP, GIF, MP4, WebM)');
            return;
          }
          setTrackArt(trackArtCurrentTrack, { banner: url });
          onTrackArtUpdated(trackArtCurrentTrack);
          renderTrackArtModal();
        }
      }
    });
  }

  if (btnResetTrackBanner) {
    btnResetTrackBanner.addEventListener('click', () => {
      if (!trackArtCurrentTrack) return;
      setTrackArt(trackArtCurrentTrack, { banner: undefined });
      onTrackArtUpdated(trackArtCurrentTrack);
      renderTrackArtModal();
    });
  }

  const DEFAULT_SIDEBAR_ORDER = ['discover', 'favorites', 'albums', 'local', 'history', 'queue'];

  const SIDEBAR_ITEM_DEFS = {
    discover: { name: 'Home', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4,19V10Q4,9.52 4.21,9.1Q4.43,8.67 4.8,8.4l6-4.5Q11.33,3.5 12,3.5t1.2,0.4l6,4.5q0.38,0.28 0.59,0.7Q20,9.52 20,10v9q0,0.82-0.59,1.41T18,21H15q-0.42,0-0.71-0.29Q14,20.43 14,20V15q0-0.43-0.29-0.71T13,14H11q-0.42,0-0.71,0.29T10,15v5q0,0.43-0.29,0.71T9,21H6q-0.82,0-1.41-0.59T4,19Z"/></svg>' },
    favorites: { name: 'Favorites', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>' },
    albums: { name: 'Albums', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>' },
    local: { name: 'My files', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>' },
    history: { name: 'History', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' },
    queue: { name: 'Queue', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="14" y2="17"/></svg>' }
  };

  function getSidebarOrder() {
    try {
      const raw = localStorage.getItem('ailu_sidebar_order');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(id => DEFAULT_SIDEBAR_ORDER.includes(id));
          DEFAULT_SIDEBAR_ORDER.forEach(id => {
            if (!valid.includes(id)) valid.push(id);
          });
          return valid;
        }
      }
    } catch (_) {}
    return [...DEFAULT_SIDEBAR_ORDER];
  }

  function applySidebarOrder(order) {
    const currentOrder = order || getSidebarOrder();
    const nav = document.querySelector('#sidebar .sidebar-nav');
    const divider = nav ? nav.querySelector('.rail-divider') : null;
    if (!nav || !divider) return;
    currentOrder.forEach(viewId => {
      const btn = nav.querySelector(`.nav-item[data-view="${viewId}"]`);
      if (btn) {
        divider.parentNode.insertBefore(btn, divider);
      }
    });
    if (typeof updateNavIndicator === 'function') {
      requestAnimationFrame(() => updateNavIndicator(false));
    }
  }

  const DEFAULT_HOME_ORDER = ['sp-made-sec', 'sp-quick-sec', 'sp-trend-sec', 'sp-artists-sec'];

  const HOME_SECTION_DEFS = {
    'sp-made-sec': { name: 'For you', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10v2M8 6v10M12 2v18M16 6v10M20 10v2"/></svg>' },
    'sp-quick-sec': { name: 'Home / Quick picks', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4,19V10Q4,9.52 4.21,9.1Q4.43,8.67 4.8,8.4l6-4.5Q11.33,3.5 12,3.5t1.2,0.4l6,4.5q0.38,0.28 0.59,0.7Q20,9.52 20,10v9q0,0.82-0.59,1.41T18,21H15q-0.42,0-0.71-0.29Q14,20.43 14,20V15q0-0.43-0.29-0.71T13,14H11q-0.42,0-0.71,0.29T10,15v5q0,0.43-0.29,0.71T9,21H6q-0.82,0-1.41-0.59T4,19Z"/></svg>' },
    'sp-trend-sec': { name: 'Trending now', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/></svg>' },
    'sp-artists-sec': { name: 'Favorite artists', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>' }
  };

  function getHomeSectionsOrder() {
    try {
      const raw = localStorage.getItem('ailu_home_order');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(id => DEFAULT_HOME_ORDER.includes(id));
          DEFAULT_HOME_ORDER.forEach(id => {
            if (!valid.includes(id)) valid.push(id);
          });
          return valid;
        }
      }
    } catch (_) {}
    return [...DEFAULT_HOME_ORDER];
  }

  function applyHomeSectionsOrder(order) {
    const currentOrder = order || getHomeSectionsOrder();
    const container = document.getElementById('sp-home');
    if (!container) return;
    currentOrder.forEach(secId => {
      const secEl = document.getElementById(secId);
      if (secEl && secEl.parentNode === container) {
        container.appendChild(secEl);
      }
    });
  }

  function makeCustomizerList(container, getOrderFn, saveKey, defsMap, applyFn) {
    if (!container) return () => {};
    const render = () => {
      const currentOrder = getOrderFn();
      container.innerHTML = '';
      currentOrder.forEach((id, index) => {
        const def = defsMap[id] || { name: id, icon: '' };
        const row = document.createElement('div');
        row.className = 'customizer-drag-row';
        row.setAttribute('draggable', 'true');
        row.setAttribute('data-id', id);
        row.innerHTML = `
          <span class="drag-handle" title="Drag to reorder">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="9" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="15" cy="19" r="1.5"/></svg>
          </span>
          <span class="customizer-icon">${def.icon}</span>
          <span style="flex:1; font-weight:500;">${escapeHtml(def.name)}</span>
          <div style="display:flex; gap:4px;">
            <button type="button" class="btn-icon-pill btn-move-up" style="width:24px;height:24px;padding:0;min-width:24px;" title="Move up" ${index === 0 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg>
            </button>
            <button type="button" class="btn-icon-pill btn-move-down" style="width:24px;height:24px;padding:0;min-width:24px;" title="Move down" ${index === currentOrder.length - 1 ? 'disabled' : ''}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
          </div>
        `;

        const btnUp = row.querySelector('.btn-move-up');
        if (btnUp) {
          btnUp.addEventListener('click', (e) => {
            e.stopPropagation();
            const prev = row.previousElementSibling;
            if (prev) {
              container.insertBefore(row, prev);
              saveAndApply();
            }
          });
        }

        const btnDown = row.querySelector('.btn-move-down');
        if (btnDown) {
          btnDown.addEventListener('click', (e) => {
            e.stopPropagation();
            const next = row.nextElementSibling;
            if (next) {
              container.insertBefore(next, row);
              saveAndApply();
            }
          });
        }

        row.addEventListener('dragstart', (e) => {
          row.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', id);
        });

        row.addEventListener('dragend', () => {
          row.classList.remove('dragging');
          container.querySelectorAll('.customizer-drag-row').forEach(r => r.classList.remove('drag-over'));
          saveAndApply();
        });

        row.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          const dragging = container.querySelector('.customizer-drag-row.dragging');
          if (dragging && dragging !== row) {
            const rect = row.getBoundingClientRect();
            const midY = rect.top + rect.height / 2;
            if (e.clientY < midY) {
              container.insertBefore(dragging, row);
            } else {
              container.insertBefore(dragging, row.nextElementSibling);
            }
          }
        });

        container.appendChild(row);
      });
    };

    const saveAndApply = () => {
      const newOrder = Array.from(container.children).map(c => c.getAttribute('data-id')).filter(Boolean);
      localStorage.setItem(saveKey, JSON.stringify(newOrder));
      applyFn(newOrder);
      render();
    };

    render();
    return render;
  }

  function initSidebarOrderCustomizer() {
    const sidebarContainer = document.getElementById('settings-sidebar-replica');
    const homeContainer = document.getElementById('settings-home-order-list');
    const resetBtn = document.getElementById('btn-reset-sidebar-order');

    let renderSidebar, renderHome;
    if (sidebarContainer) {
      renderSidebar = makeCustomizerList(
        sidebarContainer,
        getSidebarOrder,
        'ailu_sidebar_order',
        SIDEBAR_ITEM_DEFS,
        applySidebarOrder
      );
    }
    if (homeContainer) {
      renderHome = makeCustomizerList(
        homeContainer,
        getHomeSectionsOrder,
        'ailu_home_order',
        HOME_SECTION_DEFS,
        applyHomeSectionsOrder
      );
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        localStorage.removeItem('ailu_sidebar_order');
        localStorage.removeItem('ailu_home_order');
        applySidebarOrder(DEFAULT_SIDEBAR_ORDER);
        applyHomeSectionsOrder(DEFAULT_HOME_ORDER);
        if (renderSidebar) renderSidebar();
        if (renderHome) renderHome();
        showToast('Sidebar & home layout reset to default');
      });
    }
  }

  let currentSearchFilter = 'all';

  function applySearchFilter(filter) {
    if (filter) currentSearchFilter = filter;
    const chips = document.querySelectorAll('#search-filter-chips .search-chip');
    chips.forEach(chip => {
      chip.classList.toggle('active', chip.getAttribute('data-filter') === currentSearchFilter);
    });

    const spotifyTop = document.getElementById('search-spotify-top');
    const topResultCol = document.getElementById('search-top-result-col');
    const songsCol = document.getElementById('search-top-songs-col');
    const artistCardLegacy = document.getElementById('search-artist-card-container');
    const libContainer = document.getElementById('search-library-container');
    const artistsContainer = document.getElementById('search-artists-container');
    const lyricsContainer = document.getElementById('search-lyrics-container');
    const albumsContainer = document.getElementById('search-albums-container');
    const playlistsContainer = document.getElementById('search-playlists-container');
    const tracksList = document.getElementById('search-tracks-list');

    if (artistCardLegacy) artistCardLegacy.style.display = 'none';

    const isAll = currentSearchFilter === 'all';
    const showSongs = isAll || currentSearchFilter === 'songs';
    const showLibrary = isAll || currentSearchFilter === 'library';
    const showArtists = isAll || currentSearchFilter === 'artists';
    const showAlbums = isAll || currentSearchFilter === 'albums';
    const showPlaylists = isAll || currentSearchFilter === 'playlists';
    const showLyrics = isAll || currentSearchFilter === 'lyrics';

    if (spotifyTop) {
      if (isAll) {
        spotifyTop.style.display = '';
        if (topResultCol) topResultCol.style.display = '';
        if (songsCol) songsCol.style.display = '';
      } else if (currentSearchFilter === 'songs') {
        spotifyTop.style.display = '';
        if (topResultCol) topResultCol.style.display = 'none';
        if (songsCol) songsCol.style.display = '';
      } else {
        spotifyTop.style.display = 'none';
      }
    }

    if (libContainer) {
      libContainer.style.display = showLibrary ? '' : 'none';
    }
    if (artistsContainer) {
      artistsContainer.style.display = showArtists ? '' : 'none';
      artistsContainer.classList.toggle('is-grid-mode', currentSearchFilter === 'artists');
    }
    if (lyricsContainer) {
      lyricsContainer.style.display = showLyrics ? '' : 'none';
      if (currentSearchFilter === 'lyrics' && state.searchQuery && state._activeSearchCtx && state._activeSearchCtx.token === state.searchToken && !state._activeSearchCtx.lyricsFetched) {
        if (typeof window.fetchLyricsForSearch === 'function') {
          window.fetchLyricsForSearch(state.searchQuery, state.searchToken, true);
        }
      }
    }
    if (albumsContainer) {
      albumsContainer.style.display = showAlbums ? '' : 'none';
      albumsContainer.classList.toggle('is-grid-mode', currentSearchFilter === 'albums');
    }
    if (playlistsContainer) {
      playlistsContainer.style.display = showPlaylists ? '' : 'none';
      playlistsContainer.classList.toggle('is-grid-mode', currentSearchFilter === 'playlists');
    }
    if (tracksList) {
      tracksList.style.display = showSongs ? '' : 'none';
    }
  }



  function initSpotifyPromo() {
    const card = document.getElementById('spotify-promo');
    const btnImport = document.getElementById('btn-spotify-promo-import');
    const btnClose = document.getElementById('btn-spotify-promo-close');
    if (!card || !btnImport || !btnClose) return;
    const isDismissed = localStorage.getItem('ailu_spotify_promo_dismissed') === '1' || (Array.isArray(state.playlists) && state.playlists.length > 0);
    const dismissForever = () => {
      card.hidden = true;
      card.classList.add('hidden');
      localStorage.setItem('ailu_spotify_promo_dismissed', '1');
    };
    if (isDismissed) {
      dismissForever();
      return;
    }
    card.hidden = false;
    card.classList.remove('hidden');
    const syncOrbitPaused = () => {
      const stage = card.querySelector('.ailu-orbit-stage');
      if (stage) stage.classList.toggle('orbit-paused', document.hidden);
    };
    document.addEventListener('visibilitychange', syncOrbitPaused);
    if (window.electronAPI && window.electronAPI.onWindowVisibility) {
      window.electronAPI.onWindowVisibility(visible => {
        const stage = card.querySelector('.ailu-orbit-stage');
        if (stage) stage.classList.toggle('orbit-paused', !visible || document.hidden);
      });
    }
    btnImport.addEventListener('click', () => {
      dismissForever();
      localStorage.setItem('ailu_settings_cat', 'integrations');
      switchView('settings');
      if (typeof showSettingsCategory === 'function') showSettingsCategory('integrations');
    });
    btnClose.addEventListener('click', dismissForever);
  }

  function initQueuePanel() {
    const btn = document.getElementById('btn-toggle-queue-panel');
    if (!btn || document.getElementById('np-queue-panel')) return;

    const panel = document.createElement('aside');
    panel.id = 'np-queue-panel';
    panel.className = 'np-queue-panel';
    panel.innerHTML = `
      <div class="np-queue-head">
        <nav class="np-queue-tabs" id="np-queue-tabs">
          <button type="button" class="np-queue-tab active" data-tab="queue">
            <span data-i18n>Queue</span>
          </button>
          <button type="button" class="np-queue-tab" data-tab="recent">
            <span data-i18n>Recently played</span>
          </button>
          <span class="np-queue-tab-line" id="np-queue-tab-line"></span>
        </nav>
        <button type="button" class="btn-icon-pill np-queue-close" aria-label="Close" title="Close">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
      <div class="np-queue-autoplay-bar">
        <span class="np-queue-autoplay-label" data-i18n>Autoplay</span>
        <button type="button" class="effect-switch-btn" id="btn-queue-autoplay"><span class="thumb"></span></button>
      </div>
      <div class="np-queue-body" id="np-queue-body"></div>`;
