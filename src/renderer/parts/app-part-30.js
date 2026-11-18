// app-part-30.js - Ailu renderer application
          media.style.filter = v > 0 ? `blur(${v / q}px)` : 'none';
        }
      }
    });
  }

  updateCustomBg();

  const sliderCoverBgBrightness = document.getElementById('slider-cover-bg-brightness');
  const valCoverBgBrightness = document.getElementById('val-cover-bg-brightness');
  if (sliderCoverBgBrightness) {
    const savedBrightness = parseInt(localStorage.getItem('ailu_cover_bg_brightness') ?? '45', 10);
    sliderCoverBgBrightness.value = savedBrightness;
    if (valCoverBgBrightness) valCoverBgBrightness.textContent = `${savedBrightness}%`;
    document.documentElement.style.setProperty('--cover-bg-brightness', (savedBrightness / 100).toString());

    sliderCoverBgBrightness.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valCoverBgBrightness) valCoverBgBrightness.textContent = `${v}%`;
    });
    sliderCoverBgBrightness.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valCoverBgBrightness) valCoverBgBrightness.textContent = `${v}%`;
      localStorage.setItem('ailu_cover_bg_brightness', String(v));
      document.documentElement.style.setProperty('--cover-bg-brightness', (v / 100).toString());
    });
  }

  const savedCoverDrift = localStorage.getItem('ailu_cover_bg_drift') !== 'false';
  document.body.classList.toggle('cover-bg-drift', savedCoverDrift);
  const savedCoverBgSpeed = parseInt(localStorage.getItem('ailu_cover_bg_speed') || '24', 10);
  document.documentElement.style.setProperty('--cover-bg-speed', `${savedCoverBgSpeed}s`);

  function ensureCoverBgSettingsDOM() {
    if (document.getElementById('setting-cover-bg-drift')) return;
    const refInput = document.getElementById('slider-cover-bg-brightness');
    const refItem = refInput ? refInput.closest('.setting-item') : null;
    if (!refItem || !refItem.parentNode) return;

    const isDrift = localStorage.getItem('ailu_cover_bg_drift') !== 'false';
    const speed = parseInt(localStorage.getItem('ailu_cover_bg_speed') || '24', 10);

    const driftItem = document.createElement('div');
    driftItem.className = 'setting-item';
    driftItem.id = 'setting-cover-bg-drift';
    driftItem.innerHTML = `
      <div class="setting-item-top" style="align-items: center;">
        <span class="setting-name" data-i18n>Animate blurred background</span>
        <button type="button" class="effect-switch-btn ${isDrift ? 'active' : ''}" id="btn-cover-bg-drift">
          <span class="thumb"></span>
        </button>
      </div>
      <div class="setting-hint" data-i18n>Subtle floating drift motion for blurred cover art</div>
    `;

    const speedItem = document.createElement('div');
    speedItem.className = 'setting-item';
    speedItem.id = 'setting-cover-bg-speed';
    speedItem.innerHTML = `
      <div class="setting-item-top">
        <span class="setting-name" data-i18n>Animation speed</span>
        <span class="setting-value" id="val-cover-bg-speed">${speed}s</span>
      </div>
      <input type="range" class="pill-range" id="slider-cover-bg-speed" min="12" max="48" step="2" value="${speed}">
      <div class="setting-hints"><span>12s (fast)</span><span>24s</span><span>48s (slow)</span></div>
    `;

    refItem.parentNode.insertBefore(driftItem, refItem.nextSibling);
    refItem.parentNode.insertBefore(speedItem, driftItem.nextSibling);

    const btnDrift = driftItem.querySelector('#btn-cover-bg-drift');
    if (btnDrift) {
      btnDrift.onclick = () => {
        const next = !btnDrift.classList.contains('active');
        btnDrift.classList.toggle('active', next);
        localStorage.setItem('ailu_cover_bg_drift', String(next));
        document.body.classList.toggle('cover-bg-drift', next);
      };
    }

    const slSpeed = speedItem.querySelector('#slider-cover-bg-speed');
    const vlSpeed = speedItem.querySelector('#val-cover-bg-speed');
    if (slSpeed) {
      slSpeed.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (vlSpeed) vlSpeed.textContent = `${v}s`;
        document.documentElement.style.setProperty('--cover-bg-speed', `${v}s`);
      };
      slSpeed.onchange = (e) => {
        const v = parseInt(e.target.value, 10);
        localStorage.setItem('ailu_cover_bg_speed', String(v));
        document.documentElement.style.setProperty('--cover-bg-speed', `${v}s`);
      };
    }
  }
  window.ensureCoverBgSettingsDOM = ensureCoverBgSettingsDOM;
  ensureCoverBgSettingsDOM();

  updateActiveCoverBg();

  registerFx(document.getElementById('home-ambient'), 'ambient', document.getElementById('view-discover'));
  document.body.classList.toggle('no-clip-fx', !getAdv('clip_fx', false));
  document.body.classList.toggle('no-page-glow', !getAdv('page_glow_gradients', true));
  applyFxClip();

  const sliderMeshBrightness = document.getElementById('slider-mesh-brightness');
  const valMeshBrightness = document.getElementById('val-mesh-brightness');
  if (sliderMeshBrightness) {
    sliderMeshBrightness.value = state.meshBrightness;
    if (valMeshBrightness) valMeshBrightness.textContent = `${state.meshBrightness}%`;
    sliderMeshBrightness.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valMeshBrightness) valMeshBrightness.textContent = `${v}%`;
    });
    sliderMeshBrightness.addEventListener('change', (e) => {
      const v = parseInt(e.target.value, 10);
      state.meshBrightness = v;
      if (valMeshBrightness) valMeshBrightness.textContent = `${v}%`;
      localStorage.setItem('ailu_mesh_brightness', v.toString());
      updateThemeFromState();
    });
  }

  const DEFAULT_MESH_CFG = {
    p1: { x: 20, y: 0 },
    p2: { x: 85, y: 5 },
    speed: 0,
    blur: 0
  };

  let meshCfg = { ...DEFAULT_MESH_CFG };
  try {
    const raw = localStorage.getItem('ailu_mesh_cfg');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.p1 && parsed.p2) {
        meshCfg = {
          p1: { x: Math.max(0, Math.min(100, Number(parsed.p1.x) ?? 20)), y: Math.max(0, Math.min(100, Number(parsed.p1.y) ?? 0)) },
          p2: { x: Math.max(0, Math.min(100, Number(parsed.p2.x) ?? 85)), y: Math.max(0, Math.min(100, Number(parsed.p2.y) ?? 5)) },
          speed: Math.max(0, Math.min(100, Number(parsed.speed) || 0)),
          blur: Math.max(0, Math.min(60, Number(parsed.blur) || 0))
        };
      }
    }
  } catch (_) {}

  function applyMeshCfg(cfg, save = true) {
    meshCfg = cfg;
    const root = document.documentElement;
    root.style.setProperty('--mesh-p1x', `${cfg.p1.x}%`);
    root.style.setProperty('--mesh-p1y', `${cfg.p1.y}%`);
    root.style.setProperty('--mesh-p2x', `${cfg.p2.x}%`);
    root.style.setProperty('--mesh-p2y', `${cfg.p2.y}%`);
    const speedDur = cfg.speed > 0 ? `${(120 / (cfg.speed * 0.2 + 1)).toFixed(1)}s` : '0s';
    root.style.setProperty('--mesh-speed', speedDur);
    root.style.setProperty('--mesh-blur', `${cfg.blur}px`);

    const d1 = document.getElementById('mesh-dot-1');
    const d2 = document.getElementById('mesh-dot-2');
    if (d1) {
      d1.style.left = `${cfg.p1.x}%`;
      d1.style.top = `${cfg.p1.y}%`;
    }
    if (d2) {
      d2.style.left = `${cfg.p2.x}%`;
      d2.style.top = `${cfg.p2.y}%`;
    }

    const slSpeed = document.getElementById('slider-mesh-speed');
    const vlSpeed = document.getElementById('val-mesh-speed');
    if (slSpeed) slSpeed.value = cfg.speed;
    if (vlSpeed) vlSpeed.textContent = cfg.speed === 0 ? '0 (static)' : `${cfg.speed}`;

    const slBlur = document.getElementById('slider-mesh-blur');
    const vlBlur = document.getElementById('val-mesh-blur');
    if (slBlur) slBlur.value = cfg.blur;
    if (vlBlur) vlBlur.textContent = `${cfg.blur}px`;

    if (save) {
      localStorage.setItem('ailu_mesh_cfg', JSON.stringify(cfg));
    }
  }

  applyMeshCfg(meshCfg, false);

  const btnConfigureMesh = document.getElementById('btn-configure-mesh');
  const meshModal = document.getElementById('mesh-customizer-modal');
  const btnCloseMeshModal = document.getElementById('btn-close-mesh-modal');
  const btnResetMesh = document.getElementById('btn-reset-mesh');
  const sliderMeshSpeed = document.getElementById('slider-mesh-speed');
  const sliderMeshBlur = document.getElementById('slider-mesh-blur');

  function openMeshModal() {
    if (!meshModal) return;
    const card = meshModal.querySelector('.settings-card') || meshModal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    const previewBg = document.getElementById('mesh-preview-bg');
    const meshA = document.getElementById('bg-mesh-a');
    const meshB = document.getElementById('bg-mesh-b');
    const curBg = (activeMeshLayer === 'a' ? meshB : meshA)?.style.background || meshA?.style.background;
    if (previewBg && curBg) previewBg.style.background = curBg;

    applyMeshCfg(meshCfg, false);
    openModal(meshModal);
  }

  function closeMeshModal() {
    if (!meshModal) return;
    const card = meshModal.querySelector('.settings-card') || meshModal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    closeModal(meshModal);
  }

  if (btnConfigureMesh) btnConfigureMesh.addEventListener('click', openMeshModal);
  if (btnCloseMeshModal) btnCloseMeshModal.addEventListener('click', closeMeshModal);
  if (meshModal) {
    meshModal.addEventListener('click', (e) => {
      if (e.target === meshModal) closeMeshModal();
    });
  }

  if (sliderMeshSpeed) {
    sliderMeshSpeed.addEventListener('input', (e) => {
      meshCfg.speed = parseInt(e.target.value, 10);
      applyMeshCfg(meshCfg, true);
    });
  }

  if (sliderMeshBlur) {
    sliderMeshBlur.addEventListener('input', (e) => {
      meshCfg.blur = parseInt(e.target.value, 10);
      applyMeshCfg(meshCfg, true);
    });
  }

  if (btnResetMesh) {
    btnResetMesh.addEventListener('click', () => {
      applyMeshCfg({
        p1: { x: 20, y: 0 },
        p2: { x: 85, y: 5 },
        speed: 0,
        blur: 0
      }, true);
    });
  }

  const previewBox = document.getElementById('mesh-preview-box');
  const dot1 = document.getElementById('mesh-dot-1');
  const dot2 = document.getElementById('mesh-dot-2');

  function attachDotDrag(dotEl, key) {
    if (!dotEl || !previewBox) return;
    let isDragging = false;

    dotEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isDragging = true;
      dotEl.setPointerCapture(e.pointerId);
      dotEl.style.cursor = 'grabbing';
      dotEl.focus();
    });

    dotEl.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const rect = previewBox.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
      const y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
      meshCfg[key] = { x, y };
      applyMeshCfg(meshCfg, true);
    });

    const endDrag = (e) => {
      if (isDragging) {
        isDragging = false;
        try { dotEl.releasePointerCapture(e.pointerId); } catch (_) {}
        dotEl.style.cursor = 'grab';
      }
    };
    dotEl.addEventListener('pointerup', endDrag);
    dotEl.addEventListener('pointercancel', endDrag);

    dotEl.addEventListener('keydown', (e) => {
      let dx = 0, dy = 0;
      if (e.key === 'ArrowLeft') dx = -1;
      else if (e.key === 'ArrowRight') dx = 1;
      else if (e.key === 'ArrowUp') dy = -1;
      else if (e.key === 'ArrowDown') dy = 1;
      else return;
      e.preventDefault();
      const cur = meshCfg[key];
      const x = Math.max(0, Math.min(100, cur.x + dx));
      const y = Math.max(0, Math.min(100, cur.y + dy));
      meshCfg[key] = { x, y };
      applyMeshCfg(meshCfg, true);
    });
  }

  attachDotDrag(dot1, 'p1');
  attachDotDrag(dot2, 'p2');

  const paletteDropdown = document.getElementById('palette-style-dropdown');
  const paletteTrigger = document.getElementById('palette-style-trigger');
  const paletteLabel = document.getElementById('palette-style-trigger-label');
  const paletteMenu = document.getElementById('palette-style-menu');
  if (paletteDropdown && paletteTrigger && paletteMenu) {
    const currentStyle = state.paletteStyle || 'classic';
    const styleObj = PALETTE_STYLES[currentStyle] || PALETTE_STYLES.classic;
    if (paletteLabel) paletteLabel.textContent = styleObj.label;
    paletteMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.classList.toggle('selected', opt.dataset.value === currentStyle);
    });

    paletteTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      paletteDropdown.classList.toggle('open');
    });

    paletteMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        state.paletteStyle = val;
        localStorage.setItem('ailu_palette_style', state.paletteStyle);
        if (paletteLabel) paletteLabel.textContent = opt.textContent;
        paletteMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        paletteDropdown.classList.remove('open');
        updateThemeFromState();
      });
    });

    document.addEventListener('click', () => {
      paletteDropdown.classList.remove('open');
    });
  }

  const btnToggleAdv = document.getElementById('btn-toggle-adv-section');
  const advWrapper = document.getElementById('adv-collapsible-wrapper');
  if (btnToggleAdv && advWrapper) {
    const isAdvOpen = localStorage.getItem('ailu_adv_open') === 'true';
    if (isAdvOpen) {
      btnToggleAdv.classList.add('is-open');
      advWrapper.classList.add('is-open');
    }
    btnToggleAdv.addEventListener('click', () => {
      const nowOpen = advWrapper.classList.toggle('is-open');
      btnToggleAdv.classList.toggle('is-open', nowOpen);
      localStorage.setItem('ailu_adv_open', nowOpen ? 'true' : 'false');
    });
  }

  const advButtons = document.querySelectorAll('.effect-switch-btn[data-adv]');
  advButtons.forEach(btn => {
    const key = btn.dataset.adv;
    const defaultVal = key === 'reduce_motion' ? systemPrefersReducedMotion() : (key === 'mesh_gradient' || key === 'mesh_cover_color' || key === 'clip_fx' || key === 'intensity_bg' || key === 'hide_titlebar' || key === 'classic_sidebar' || key === 'track_banners' || key === 'autohide_timestamps') ? false : true;
    const currentVal = getAdv(key, defaultVal);
    btn.classList.toggle('active', currentVal);

    btn.addEventListener('click', () => {
      const newVal = !btn.classList.contains('active');
      document.querySelectorAll(`.effect-switch-btn[data-adv="${key}"]`).forEach(b => b.classList.toggle('active', newVal));
      setAdv(key, newVal);

      if (key === 'reduce_motion') {
        applyReducedMotionSetting();
      } else if (key === 'classic_sidebar') {
        document.body.classList.toggle('classic-sidebar', !!newVal);
        setTimeout(() => {
          if (typeof updateNavIndicator === 'function') updateNavIndicator(false);
          if (typeof resizeCanvases === 'function') resizeCanvases();
        }, 260);
      } else if (key === 'hide_titlebar') {
        document.body.classList.toggle('hide-titlebar', !!newVal);
      } else if (key === 'autohide_timestamps') {
        document.body.classList.toggle('keep-bar-timestamps', !newVal);
      } else if (key === 'intensity_bg') {
        updateThemeFromState();
      } else if (key === 'mesh_gradient') {
        updateThemeFromState();
      } else if (key === 'mesh_follow_intensity') {
        lastMeshKey = '';
        if (lastMeshArgs) updateMeshGradient(...lastMeshArgs);
      } else if (key === 'mesh_cover_color') {
        refreshMeshCover();
        lastMeshKey = '';
        if (lastMeshArgs) updateMeshGradient(...lastMeshArgs);
      } else if (key === 'cover_bg') {
        updateActiveCoverBg();
        if (typeof onBackgroundChanged === 'function') onBackgroundChanged('cover', newVal);
      } else if (key === 'clip_fx') {
        document.body.classList.toggle('no-clip-fx', !newVal);
        applyFxClip();
      } else if (key === 'page_glow_gradients') {
        document.body.classList.toggle('no-page-glow', !newVal);
      } else if (key === 'albums') {
        if (!newVal && state.currentView === 'album') {
          const target = (state.previousView && state.previousView !== 'album') ? state.previousView : 'discover';
          switchView(target);
        }
      } else if (key === 'my_wave' || key === 'jump_back' || key === 'fav_artists') {
        initHomeHero();
        if (newVal) loadHomePage();
        applyHomeLayout();
      } else if (key === 'my_wave_ambient') {
        const homeAmb = document.getElementById('home-ambient');
        if (homeAmb) homeAmb.style.display = newVal ? '' : 'none';
        const ambientEl = document.getElementById('my-wave-ambient-light');
        if (ambientEl) ambientEl.style.display = newVal ? '' : 'none';
        const jumpAmbient = document.getElementById('jump-ambient-light');
        if (jumpAmbient) jumpAmbient.style.display = newVal ? '' : 'none';
      } else if (key === 'banners' || key === 'track_banners') {
        const bannerR = document.getElementById('right-panel-banner');
        const bannerP = document.getElementById('playlist-header-banner');
        const showR = getAdv('banners', true) && getAdv('track_banners', false);
        const showP = getAdv('banners', true);
        if (bannerR) {
          bannerR.style.display = showR ? '' : 'none';
          if (!showR) {
            bannerR.style.opacity = '0';
            const vid = bannerR.querySelector('video.banner-video');
            if (vid) vid.remove();
          }
        }
        if (bannerP) {
          bannerP.style.display = showP ? '' : 'none';
          if (!showP) {
            bannerP.style.opacity = '0';
          }
        }
        if (showR && state.currentTrack) {
          updateRightPanelBanner(getTrackThumbUrl(state.currentTrack));
        }
        if (state.isTvKaraokeOpen) syncTvBanner();
      } else if (key === 'karaoke_words') {
        renderLyricsView();
      } else if (key === 'track_credits' || key === 'credits_fallback') {
        updateRightPanelCredits(state.currentTrack);
      }
    });
  });

  const btnSearchArtists = document.getElementById('btn-search-artists');
  if (btnSearchArtists) {
    btnSearchArtists.classList.toggle('active', localStorage.getItem('ailu_search_artists') !== '0');
    btnSearchArtists.addEventListener('click', () => {
      const v = !btnSearchArtists.classList.contains('active');
      btnSearchArtists.classList.toggle('active', v);
      localStorage.setItem('ailu_search_artists', v ? '1' : '0');
    });
  }

  const btnClassicTrackRows = document.getElementById('btn-classic-track-rows');
  if (btnClassicTrackRows) {
    const isClassic = localStorage.getItem('ailu_classic_track_rows') === '1';
    btnClassicTrackRows.classList.toggle('active', isClassic);
    document.body.classList.toggle('classic-track-rows', isClassic);
    btnClassicTrackRows.addEventListener('click', () => {
      const on = !document.body.classList.contains('classic-track-rows');
      document.body.classList.toggle('classic-track-rows', on);
      btnClassicTrackRows.classList.toggle('active', on);
      localStorage.setItem('ailu_classic_track_rows', on ? '1' : '0');
    });
  }

  const btnSpTableCols = document.getElementById('btn-sp-table-cols');
  if (btnSpTableCols) {
    const isColsOn = localStorage.getItem('ailu_sp_table_cols') !== '0';
    btnSpTableCols.classList.toggle('active', isColsOn);
    document.body.classList.toggle('hide-sp-table-cols', !isColsOn);
    btnSpTableCols.addEventListener('click', () => {
      const on = !btnSpTableCols.classList.contains('active');
      btnSpTableCols.classList.toggle('active', on);
      document.body.classList.toggle('hide-sp-table-cols', !on);
      localStorage.setItem('ailu_sp_table_cols', on ? '1' : '0');
    });
  }

  const btnShowSourceLogo = document.getElementById('btn-show-source-logo');
  const showSourceLogo = localStorage.getItem('ailu_show_source_logo') === '1';
  document.body.classList.toggle('show-source-logo', showSourceLogo);
  if (btnShowSourceLogo) {
    btnShowSourceLogo.classList.toggle('active', showSourceLogo);
    btnShowSourceLogo.addEventListener('click', () => {
      const next = !document.body.classList.contains('show-source-logo');
      document.body.classList.toggle('show-source-logo', next);
      btnShowSourceLogo.classList.toggle('active', next);
      localStorage.setItem('ailu_show_source_logo', next ? '1' : '0');
    });
  }

  const btnLyricsFullscreenOnly = document.getElementById('btn-lyrics-fullscreen-only');
  if (btnLyricsFullscreenOnly) {
    btnLyricsFullscreenOnly.classList.toggle('active', isLyricsFullscreenOnly());
    document.body.classList.toggle('lyrics-fullscreen-only', isLyricsFullscreenOnly());
    btnLyricsFullscreenOnly.addEventListener('click', () => {
      const next = !btnLyricsFullscreenOnly.classList.contains('active');
      btnLyricsFullscreenOnly.classList.toggle('active', next);
      localStorage.setItem('ailu_lyrics_fullscreen_only', next ? '1' : '0');
      document.body.classList.toggle('lyrics-fullscreen-only', next);
      updateRightPanelCredits(state.currentTrack);
    });
  }

  const btnSmooth = document.getElementById('btn-smooth-presets');
  if (btnSmooth) {
    btnSmooth.classList.toggle('active', localStorage.getItem('ailu_smooth_presets') !== 'false');
    btnSmooth.addEventListener('click', () => {
      const v = !btnSmooth.classList.contains('active');
      btnSmooth.classList.toggle('active', v);
      localStorage.setItem('ailu_smooth_presets', String(v));
    });
  }
  if (sidebarEl) {
    sidebarEl.classList.add('no-nav-anim');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        sidebarEl.classList.remove('no-nav-anim');
      });
    });
  }

  const btnShowLocal = document.getElementById('btn-show-local');
  function updateShowLocalUI(animate = false) {
    const show = localStorage.getItem('ailu_show_local') !== 'false';
    if (el.navLocal) el.navLocal.classList.toggle('nav-collapsed', !show);
    if (btnShowLocal) btnShowLocal.classList.toggle('active', show);
    if (!show && state.currentView === 'local') {
      switchView('discover');
    }
    if (animate) {
      const t0 = performance.now();
      (function f() {
        refreshStacks();
        updateNavIndicator(false);
        if (performance.now() - t0 < 350) requestAnimationFrame(f);
      })();
    } else {
      refreshStacks();
      updateNavIndicator(false);
    }
  }
  if (btnShowLocal) {
    btnShowLocal.addEventListener('click', () => {
      const show = localStorage.getItem('ailu_show_local') !== 'false';
      localStorage.setItem('ailu_show_local', (!show) ? 'true' : 'false');
      updateShowLocalUI(true);
      refreshStacks();
    });
  }
  updateShowLocalUI(false);

  const showAlbumsSaved = localStorage.getItem('ailu_show_albums') === '1';
  document.body.classList.toggle('hide-albums-tab', !showAlbumsSaved);
  const btnShowAlbums = document.getElementById('btn-show-albums');
  if (btnShowAlbums) {
    btnShowAlbums.classList.toggle('active', showAlbumsSaved);
    btnShowAlbums.addEventListener('click', () => {
      const next = !btnShowAlbums.classList.contains('active');
      btnShowAlbums.classList.toggle('active', next);
      localStorage.setItem('ailu_show_albums', next ? '1' : '0');
      document.body.classList.toggle('hide-albums-tab', !next);
      if (!next && state.currentView === 'albums') {
        switchView('discover');
      }
      if (typeof refreshStacks === 'function') refreshStacks();
      if (typeof updateNavIndicator === 'function') updateNavIndicator(false);
    });
  }

  const btnShowPlaylistRecs = document.getElementById('btn-show-playlist-recs');
  const showPlaylistRecs = localStorage.getItem('ailu_show_playlist_recs') !== '0';
  if (btnShowPlaylistRecs) {
    btnShowPlaylistRecs.classList.toggle('active', showPlaylistRecs);
    btnShowPlaylistRecs.addEventListener('click', () => {
      const next = !btnShowPlaylistRecs.classList.contains('active');
      btnShowPlaylistRecs.classList.toggle('active', next);
      localStorage.setItem('ailu_show_playlist_recs', next ? '1' : '0');
      const recsSec = document.getElementById('playlist-recs-section');
      if (next) {
        if (state.currentView === 'playlist-detail' && state.currentPlaylist) {
          loadPlaylistRecommendations(state.currentPlaylist, false);
        }
      } else {
        if (recsSec) recsSec.classList.add('hidden');
      }
    });
  }

  function applyFavHeader(show) {
    document.body.classList.toggle('hide-favorites-header', !show);
  }
  const btnFavHeaderSetting = document.getElementById('btn-fav-header-setting');
  const favHeaderPref = localStorage.getItem('ailu_fav_header') !== '0';
  applyFavHeader(favHeaderPref);
  if (btnFavHeaderSetting) {
    btnFavHeaderSetting.classList.toggle('active', favHeaderPref);
    btnFavHeaderSetting.addEventListener('click', () => {
      const next = !btnFavHeaderSetting.classList.contains('active');
      btnFavHeaderSetting.classList.toggle('active', next);
      localStorage.setItem('ailu_fav_header', next ? '1' : '0');
      applyFavHeader(next);
    });
  }

  const btnShowFavRecs = document.getElementById('btn-show-fav-recs');
  const showFavRecs = localStorage.getItem('ailu_show_fav_recs') !== '0';
  if (btnShowFavRecs) {
    btnShowFavRecs.classList.toggle('active', showFavRecs);
    btnShowFavRecs.addEventListener('click', () => {
      const next = !btnShowFavRecs.classList.contains('active');
      btnShowFavRecs.classList.toggle('active', next);
      localStorage.setItem('ailu_show_fav_recs', next ? '1' : '0');
      const recsSec = document.getElementById('favorites-recs-section');
      if (next) {
        if (state.currentView === 'favorites') {
          loadFavoritesRecommendations(false);
        }
      } else {
        if (recsSec) recsSec.classList.add('hidden');
      }
    });
  }

  function applyHideTrackNumbers(hide) {
    document.body.classList.toggle('hide-track-numbers', !!hide);
  }
  const btnShowTrackNumbers = document.getElementById('btn-show-track-numbers') || document.getElementById('btn-hide-track-numbers');
  const hideTrackNumbersPref = localStorage.getItem('ailu_hide_track_numbers') === '1';
  applyHideTrackNumbers(hideTrackNumbersPref);
  if (btnShowTrackNumbers) {
    btnShowTrackNumbers.classList.toggle('active', !hideTrackNumbersPref);
    btnShowTrackNumbers.addEventListener('click', () => {
      const nextShow = !btnShowTrackNumbers.classList.contains('active');
      btnShowTrackNumbers.classList.toggle('active', nextShow);
      const hide = !nextShow;
      localStorage.setItem('ailu_hide_track_numbers', hide ? '1' : '0');
      applyHideTrackNumbers(hide);
    });
  }

  function applyNoHandCursor(on) {
    document.body.classList.toggle('no-hand-cursor', !!on);
  }
  const btnNoHandCursor = document.getElementById('btn-no-hand-cursor');
  const noHand = localStorage.getItem('ailu_no_hand_cursor') !== '0';
  applyNoHandCursor(noHand);
  if (btnNoHandCursor) {
    btnNoHandCursor.classList.toggle('active', noHand);
    btnNoHandCursor.addEventListener('click', () => {
      const next = !btnNoHandCursor.classList.contains('active');
      btnNoHandCursor.classList.toggle('active', next);
      localStorage.setItem('ailu_no_hand_cursor', next ? '1' : '0');
      applyNoHandCursor(next);
    });
  }

  function applyHighlightButtons(on) {
    document.body.classList.toggle('highlight-buttons', !!on);
  }
  const btnHighlightButtons = document.getElementById('btn-highlight-buttons');
  const initialHighlightButtons = localStorage.getItem('ailu_highlight_buttons') !== '0';
  applyHighlightButtons(initialHighlightButtons);
  if (btnHighlightButtons) {
    btnHighlightButtons.classList.toggle('active', initialHighlightButtons);
    btnHighlightButtons.addEventListener('click', () => {
      const next = !btnHighlightButtons.classList.contains('active');
      btnHighlightButtons.classList.toggle('active', next);
      localStorage.setItem('ailu_highlight_buttons', next ? '1' : '0');
      applyHighlightButtons(next);
    });
  }

  const AILU_APP_ICONS = [
    { id: '01-default.svg', label: 'Default' },
    { id: '02-editor.svg', label: 'Editor' },
    { id: '03-orbit.svg', label: 'Orbit' },
    { id: '04-vinyl.svg', label: 'Vinyl' },
    { id: '06-cosmos.svg', label: 'Cosmos' },
    { id: '07-aurora.svg', label: 'Aurora' },
    { id: '08-sunset.svg', label: 'Sunset' },
    { id: '09-amethyst.svg', label: 'Amethyst' },
    { id: '10-y2k-disc.svg', label: 'Y2K Disc' },
    { id: '11-cassette.svg', label: 'Cassette' },
    { id: '12-invincible.svg', label: 'Invincible' },
    { id: '13-blueprint.svg', label: 'Blueprint' },
    { id: '14-galaxy.svg', label: 'Galaxy' },
    { id: '15-opal.svg', label: 'Opal' },
    { id: '16-chrome.svg', label: 'Chrome' },
    { id: '17-eclipse.svg', label: 'Eclipse' },
    { id: '18-nebula.svg', label: 'Nebula' },
    { id: '19-horizon.svg', label: 'Horizon' },
    { id: '20-halloween.svg', label: 'Halloween 2026' }
  ];
  function resolveAppIconSrc(val) {
    if (!val) return '../../assets/02-editor.svg';
    if (val.startsWith('file:') || val.startsWith('http') || val.startsWith('data:')) return val;
    return '../../assets/' + val.replace(/^.*assets\//, '');
  }
  function updateHomeBannerColorsFromIcon(imgSrc) {
    const navBtn = document.getElementById('nav-discover');
    if (!navBtn || !imgSrc) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        const picked = [];
        const quads = [[0, 0, 12, 12], [12, 0, 24, 12], [0, 12, 12, 24], [12, 12, 24, 24]];
        for (const [x0, y0, x1, y1] of quads) {
          let rS = 0, gS = 0, bS = 0, cnt = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = (y * 24 + x) * 4;
              const a = data[idx + 3];
              const r = data[idx], g = data[idx + 1], b = data[idx + 2];
              if (a > 60 && (r + g + b) > 30) {
                rS += r; gS += g; bS += b; cnt++;
              }
            }
          }
          if (cnt > 0) {
            let avgR = Math.round(rS / cnt);
            let avgG = Math.round(gS / cnt);
            let avgB = Math.round(bS / cnt);
            const lum = (avgR * 299 + avgG * 587 + avgB * 114) / 1000;
            if (lum > 140) {
              const dim = Math.max(0.35, 140 / lum);
              avgR = Math.round(avgR * dim);
              avgG = Math.round(avgG * dim);
              avgB = Math.round(avgB * dim);
            }
            picked.push(`rgb(${avgR}, ${avgG}, ${avgB})`);
          }
        }
        while (picked.length < 4) picked.push(picked[0] || 'var(--md-sys-color-primary)');
        navBtn.style.setProperty('--sb-ban-c1', picked[0]);
        navBtn.style.setProperty('--sb-ban-c2', picked[1]);
        navBtn.style.setProperty('--sb-ban-c3', picked[2]);
        navBtn.style.setProperty('--sb-ban-c4', picked[3]);
      } catch (_) {}
    };
    img.src = imgSrc;
  }
  function applyHomeAppIcon(val) {
    const chosen = val || localStorage.getItem('ailu_app_icon') || '02-editor.svg';
    localStorage.setItem('ailu_app_icon', chosen);
    const resolved = resolveAppIconSrc(chosen);
    const homeImg = document.getElementById('nav-home-app-icon');
    if (homeImg) homeImg.src = resolved;
    const settingHomeImg = document.getElementById('setting-home-app-icon');
    if (settingHomeImg) settingHomeImg.src = resolved;
    let linkIcon = document.querySelector('link[rel="icon"]');
    if (!linkIcon) {
      linkIcon = document.createElement('link');
      linkIcon.rel = 'icon';
      document.head.appendChild(linkIcon);
    }
    linkIcon.href = resolved;
    let linkShortcut = document.querySelector('link[rel="shortcut icon"]');
    if (!linkShortcut) {
      linkShortcut = document.createElement('link');
      linkShortcut.rel = 'shortcut icon';
      document.head.appendChild(linkShortcut);
    }
    linkShortcut.href = resolved;
    if (window.electronAPI && typeof window.electronAPI.installLauncher === 'function') {
      try { window.electronAPI.installLauncher(); } catch (_) {}
    }
    const grid = document.getElementById('app-icon-picker-grid');
    if (grid) {
      grid.querySelectorAll('.app-icon-option').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.icon === chosen);
      });
    }
    updateHomeBannerColorsFromIcon(resolved);
  }
  function initAppIconPicker() {
    const grid = document.getElementById('app-icon-picker-grid');
    const saved = localStorage.getItem('ailu_app_icon') || '02-editor.svg';
    if (grid) {
      grid.innerHTML = '';
      AILU_APP_ICONS.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'app-icon-option' + (saved === item.id ? ' active' : '');
        btn.dataset.icon = item.id;
        btn.innerHTML = '<div class="app-icon-option-box"><img src="' + escapeHtml(resolveAppIconSrc(item.id)) + '" alt="' + escapeHtml(item.label) + '" draggable="false" /></div><span class="app-icon-option-label">' + escapeHtml(item.label) + '</span>';
        btn.addEventListener('click', () => applyHomeAppIcon(item.id));
        grid.appendChild(btn);
      });
    }
