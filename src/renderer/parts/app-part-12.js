// app-part-12.js - Ailu renderer application
  function setupSeekOrSkipButton(button, onSkip, deltaSec) {
    if (!button) return;
    let holdTimer = null;
    let seekInterval = null;
    let isHold = false;

    const doSeek = () => {
      if (el.nativeAudio && Number.isFinite(el.nativeAudio.duration) && el.nativeAudio.duration > 0) {
        if (deltaSec > 0) {
          el.nativeAudio.currentTime = Math.min(el.nativeAudio.duration, el.nativeAudio.currentTime + deltaSec);
        } else {
          el.nativeAudio.currentTime = Math.max(0, el.nativeAudio.currentTime + deltaSec);
        }
        if (typeof updateMediaPositionState === 'function') updateMediaPositionState();
      }
    };

    const stopHold = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (seekInterval) { clearInterval(seekInterval); seekInterval = null; }
    };

    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      isHold = false;
      stopHold();
      holdTimer = setTimeout(() => {
        isHold = true;
        doSeek();
        seekInterval = setInterval(doSeek, 350);
      }, 350);
    });

    const onPointerEnd = () => stopHold();
    button.addEventListener('pointerup', onPointerEnd);
    button.addEventListener('pointercancel', onPointerEnd);
    button.addEventListener('pointerleave', onPointerEnd);

    button.addEventListener('click', (e) => {
      if (isHold) {
        e.preventDefault();
        e.stopImmediatePropagation();
        isHold = false;
        return;
      }
      onSkip();
    });
  }

  if (btnTvkPrev) setupSeekOrSkipButton(btnTvkPrev, playPrev, -5);
  if (btnTvkNext) setupSeekOrSkipButton(btnTvkNext, playNext, 5);
  if (btnTvkPlay) btnTvkPlay.addEventListener('click', () => togglePlayPause());

  if (btnTvkRepeat && el.btnRepeat) {
    btnTvkRepeat.addEventListener('click', () => el.btnRepeat.click());
    btnTvkRepeat.classList.toggle('active', el.btnRepeat.classList.contains('active'));
    const obsRepeat = new MutationObserver(() => {
      btnTvkRepeat.classList.toggle('active', el.btnRepeat.classList.contains('active'));
    });
    obsRepeat.observe(el.btnRepeat, { attributes: true, attributeFilter: ['class'] });
  }

  const tvkSeekSlider = el.tvkSeekSlider || document.getElementById('tvk-seek-slider');
  const tvkTimeCur = el.tvkTimeCurrent || document.getElementById('tvk-time-current');
  if (tvkSeekSlider) {
    const onTvkSeekInput = () => {
      const dur = getReliableTrackDuration();
      const frac = Math.max(0, Math.min(1, Number(tvkSeekSlider.value) / 1000));
      const targetTime = frac * dur;
      if (tvkTimeCur) tvkTimeCur.textContent = formatDuration(targetTime);
      if (el.timeCurrent) el.timeCurrent.textContent = formatDuration(targetTime);
      if (el.nativeAudio && Number.isFinite(targetTime) && dur > 0) {
        el.nativeAudio.currentTime = targetTime;
        updateMediaPositionState();
      }
    };
    tvkSeekSlider.addEventListener('pointerdown', () => { isDraggingTvkSeek = true; });
    tvkSeekSlider.addEventListener('input', onTvkSeekInput);
    const stopTvkSeek = () => { isDraggingTvkSeek = false; };
    tvkSeekSlider.addEventListener('pointerup', stopTvkSeek);
    tvkSeekSlider.addEventListener('change', stopTvkSeek);
  }

  if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
    navigator.mediaDevices.addEventListener('devicechange', () => {
      updateTvkOutput();
    });
  }

  const TVK_DEFAULTS = {
    font: 'Google Sans',
    align: 'center',
    size: 100,
    weight: 500,
    gap: 16,
    anim: 'slide',
    speed: 900,
    viscosity: 1450
  };

  const TVK_FONTS = {
    'Google Sans': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    'google-sans': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif": "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    'SF Pro': SF_FONT_STACK,
    'sf': SF_FONT_STACK,
    [SF_FONT_STACK]: SF_FONT_STACK,
    'System': 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'system': 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'inherit': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    'default': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif"
  };

  function getTvk() {
    try {
      const raw = localStorage.getItem('ailu_tvk');
      if (raw) {
        const parsed = JSON.parse(raw);
        let font = parsed.font || 'Google Sans';
        if (font === 'sf' || font === SF_FONT_STACK || font === 'SF Pro') font = 'SF Pro';
        else if (font === 'system' || font === 'System') font = 'System';
        else font = 'Google Sans';

        return {
          font,
          align: ['left', 'center', 'right'].includes(parsed.align) ? parsed.align : TVK_DEFAULTS.align,
          size: Number(parsed.size) || TVK_DEFAULTS.size,
          weight: (parsed.weight !== undefined && !isNaN(Number(parsed.weight))) ? Number(parsed.weight) : TVK_DEFAULTS.weight,
          gap: (parsed.gap !== undefined && !isNaN(Number(parsed.gap))) ? Number(parsed.gap) : TVK_DEFAULTS.gap,
          anim: parsed.anim || TVK_DEFAULTS.anim,
          speed: Number(parsed.speed) || TVK_DEFAULTS.speed,
          viscosity: (parsed.viscosity !== undefined && !isNaN(Number(parsed.viscosity))) ? Number(parsed.viscosity) : TVK_DEFAULTS.viscosity
        };
      }
    } catch (_) {}
    return { ...TVK_DEFAULTS };
  }

  function saveTvk(settings) {
    try {
      localStorage.setItem('ailu_tvk', JSON.stringify(settings));
    } catch (_) {}
  }

  function updateTvkVisualizerSetting(enabled) {
    const on = enabled !== false && enabled !== 'false';
    localStorage.setItem('ailu_tvk_visualizer', on ? 'true' : 'false');
    const tv = document.getElementById('tv-karaoke');
    if (tv) {
      tv.classList.toggle('no-tvk-visualizer', !on);
    }
    const btnTvkVis = document.getElementById('btn-tvk-visualizer');
    if (btnTvkVis) btnTvkVis.classList.toggle('active', on);
    const btnTvkVisSetting = document.getElementById('btn-tvk-visualizer-setting');
    if (btnTvkVisSetting) btnTvkVisSetting.classList.toggle('active', on);
    if (on && state.isPlaying) {
      if (audioEngine && audioEngine.setAnalyserEnabled) audioEngine.setAnalyserEnabled(true);
      startVisualizers();
    }
  }

  function updateTvkVisualizerLyricsSetting(enabled) {
    const on = enabled !== false && enabled !== 'false';
    localStorage.setItem('ailu_tvk_visualizer_lyrics', on ? 'true' : 'false');
    const tv = document.getElementById('tv-karaoke');
    if (tv) {
      tv.classList.toggle('tvk-show-lyrics-visualizer', on);
    }
    const btnTvkVisLyrics = document.getElementById('btn-tvk-visualizer-lyrics');
    if (btnTvkVisLyrics) btnTvkVisLyrics.classList.toggle('active', on);
    const btnTvkVisLyricsSetting = document.getElementById('btn-tvk-visualizer-lyrics-setting');
    if (btnTvkVisLyricsSetting) btnTvkVisLyricsSetting.classList.toggle('active', on);
    if (on && state.isPlaying) {
      if (audioEngine && audioEngine.setAnalyserEnabled) audioEngine.setAnalyserEnabled(true);
      startVisualizers();
    }
  }

  function updateTvkVisualizerOpacity(opacityVal) {
    let val = parseInt(opacityVal, 10);
    if (isNaN(val)) val = 85;
    val = Math.max(10, Math.min(100, val));
    localStorage.setItem('ailu_tvk_visualizer_opacity', val.toString());

    const norm = (val / 100).toFixed(2);
    const tv = document.getElementById('tv-karaoke');
    if (tv) {
      tv.style.setProperty('--tvk-vis-opacity', norm);
    }

    const sliderPanel = document.getElementById('tvk-vis-opacity');
    if (sliderPanel && parseInt(sliderPanel.value, 10) !== val) sliderPanel.value = val;
    const valPanel = document.getElementById('val-tvk-vis-opacity');
    if (valPanel) valPanel.textContent = `${val}%`;

    const sliderSetting = document.getElementById('slider-tvk-vis-opacity-setting');
    if (sliderSetting && parseInt(sliderSetting.value, 10) !== val) sliderSetting.value = val;
    const valSetting = document.getElementById('val-tvk-vis-opacity-setting');
    if (valSetting) valSetting.textContent = `${val}%`;
  }

  function updateRangeProg(slider) {
    if (!slider) return;
    const min = parseFloat(slider.min || 0);
    const max = parseFloat(slider.max || 100);
    const val = parseFloat(slider.value || 0);
    const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0.5;
    slider.style.setProperty('--prog', `${ratio * 100}%`);
    const sl = slider.closest('.sl');
    if (sl) sl.style.setProperty('--v', ratio);
  }

  function applyTvk() {
    const tv = document.getElementById('tv-karaoke');
    if (!tv) return;
    const s = getTvk();
    const font = TVK_FONTS[s.font] || TVK_FONTS['Google Sans'];
    if (s.font === 'SF Pro' || (typeof font === 'string' && font.includes('SF Pro'))) {
      ensureSfFontLoaded();
    }
    const align = ['left', 'center', 'right'].includes(s.align) ? s.align : 'center';
    const scale = (Number(s.size) || 100) / 100;
    const weight = Number(s.weight) || 500;
    const gap = (s.gap !== undefined && !isNaN(Number(s.gap))) ? Number(s.gap) : 16;
    const speed = Number(s.speed) || 900;
    const anim = ['smooth', 'slide', 'fade', 'pop', 'none'].includes(s.anim) ? s.anim : 'slide';

    tv.style.setProperty('--tvk-font', font);
    tv.style.setProperty('--tvk-scale', String(scale));
    tv.style.setProperty('--tvk-weight', String(weight));
    tv.style.setProperty('--tvk-gap', `${gap}px`);
    tv.style.setProperty('--tvk-speed', `${speed}ms`);
    tv.setAttribute('data-tvk-anim', anim);
    tv.setAttribute('data-tvk-align', align);

    const tvkVisOn = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
    tv.classList.toggle('no-tvk-visualizer', !tvkVisOn);
    const tvkVisLyricsOn = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
    tv.classList.toggle('tvk-show-lyrics-visualizer', tvkVisLyricsOn);
    const visOpacity = parseInt(localStorage.getItem('ailu_tvk_visualizer_opacity') || '85', 10);
    tv.style.setProperty('--tvk-vis-opacity', (Math.max(10, Math.min(100, visOpacity)) / 100).toFixed(2));
    const bgBlur = parseInt(localStorage.getItem('ailu_tvk_bg_blur') || '22', 10);
    tv.style.setProperty('--tvk-bg-blur', `${Math.max(0, Math.min(60, bgBlur))}px`);
    tv.classList.toggle('no-bg-blur', bgBlur <= 1);
    syncTvkAmbientBg();
    if (typeof layoutLyricsCascade === 'function' && state.isTvKaraokeOpen) {
      layoutLyricsCascade(state.lastActiveLyricIdx, true);
    }
  }

  function syncTvkUI() {
    const s = getTvk();
    const selFont = document.getElementById('tvk-font');
    const sliderSize = document.getElementById('tvk-size');
    const sliderWeight = document.getElementById('tvk-weight');
    const sliderGap = document.getElementById('tvk-gap');
    const selAnim = document.getElementById('tvk-anim');
    const sliderSpeed = document.getElementById('tvk-speed');

    const valSize = document.getElementById('val-tvk-size');
    const valWeight = document.getElementById('val-tvk-weight');
    const valGap = document.getElementById('val-tvk-gap');
    const valSpeed = document.getElementById('val-tvk-speed');

    const fontVal = s.font || 'Google Sans';
    if (selFont) {
      selFont.value = fontVal;
    }
    const fontLabel = document.getElementById('tvk-font-label');
    const fontMenu = document.getElementById('tvk-font-menu');
    if (fontMenu) {
      const options = fontMenu.querySelectorAll('.m3-dropdown-option');
      let matched = false;
      options.forEach(opt => {
        const isMatch = opt.dataset.value === fontVal;
        opt.classList.toggle('selected', isMatch);
        if (isMatch) {
          if (fontLabel) fontLabel.textContent = opt.textContent;
          matched = true;
        }
      });
      if (!matched && fontLabel) fontLabel.textContent = fontVal;
    }

    const alignGroup = document.getElementById('tvk-align-group');
    if (alignGroup) {
      alignGroup.querySelectorAll('.tvk-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === s.align);
      });
    }

    const animGroup = document.getElementById('tvk-anim-group');
    if (animGroup) {
      animGroup.querySelectorAll('.tvk-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === s.anim);
      });
    }
    if (selAnim) selAnim.value = s.anim;

    if (sliderSize) { sliderSize.value = s.size; updateRangeProg(sliderSize); }
    if (sliderWeight) { sliderWeight.value = s.weight; updateRangeProg(sliderWeight); }
    if (sliderGap) { sliderGap.value = s.gap; updateRangeProg(sliderGap); }
    if (sliderSpeed) { sliderSpeed.value = s.speed; updateRangeProg(sliderSpeed); }

    if (valSize) valSize.textContent = `${s.size}%`;
    if (valWeight) valWeight.textContent = `${s.weight}`;
    if (valGap) valGap.textContent = `${s.gap}px`;
    if (valSpeed) valSpeed.textContent = `${s.speed}ms`;
    const sliderViscosity = document.getElementById('tvk-viscosity');
    const valViscosity = document.getElementById('val-tvk-viscosity');
    const viscVal = s.viscosity || 1450;
    if (sliderViscosity) { sliderViscosity.value = viscVal; updateRangeProg(sliderViscosity); }
    if (valViscosity) valViscosity.textContent = `${(viscVal / 1000).toFixed(2)}s`;

    const tvkVisOn = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
    const btnTvkVis = document.getElementById('btn-tvk-visualizer');
    if (btnTvkVis) btnTvkVis.classList.toggle('active', tvkVisOn);
    const btnTvkVisSetting = document.getElementById('btn-tvk-visualizer-setting');
    if (btnTvkVisSetting) btnTvkVisSetting.classList.toggle('active', tvkVisOn);

    const tvkVisLyricsOn = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
    const btnTvkVisLyrics = document.getElementById('btn-tvk-visualizer-lyrics');
    if (btnTvkVisLyrics) btnTvkVisLyrics.classList.toggle('active', tvkVisLyricsOn);
    const btnTvkVisLyricsSetting = document.getElementById('btn-tvk-visualizer-lyrics-setting');
    if (btnTvkVisLyricsSetting) btnTvkVisLyricsSetting.classList.toggle('active', tvkVisLyricsOn);

    const tvkVizStyleDropEl = document.getElementById('tvk-viz-style-dropdown');
    if (tvkVizStyleDropEl) tvkVizStyleDropEl.value = getVizStyle();

    const visOpacity = parseInt(localStorage.getItem('ailu_tvk_visualizer_opacity') || '85', 10);
    const sliderTvkVisOpacity = document.getElementById('tvk-vis-opacity');
    if (sliderTvkVisOpacity) { sliderTvkVisOpacity.value = visOpacity; updateRangeProg(sliderTvkVisOpacity); }
    const valTvkVisOpacity = document.getElementById('val-tvk-vis-opacity');
    if (valTvkVisOpacity) valTvkVisOpacity.textContent = `${visOpacity}%`;

    const sliderTvkVisOpacitySetting = document.getElementById('slider-tvk-vis-opacity-setting');
    if (sliderTvkVisOpacitySetting) { sliderTvkVisOpacitySetting.value = visOpacity; updateRangeProg(sliderTvkVisOpacitySetting); }
    const valTvkVisOpacitySetting = document.getElementById('val-tvk-vis-opacity-setting');
    if (valTvkVisOpacitySetting) valTvkVisOpacitySetting.textContent = `${visOpacity}%`;

    const bgBlur = parseInt(localStorage.getItem('ailu_tvk_bg_blur') || '22', 10);
    const sliderTvkBgBlur = document.getElementById('tvk-bg-blur');
    if (sliderTvkBgBlur) { sliderTvkBgBlur.value = bgBlur; updateRangeProg(sliderTvkBgBlur); }
    const valTvkBgBlur = document.getElementById('val-tvk-bg-blur');
    if (valTvkBgBlur) valTvkBgBlur.textContent = `${bgBlur}px`;

    const sliderTvkBgBlurSetting = document.getElementById('slider-tvk-bg-blur-setting');
    if (sliderTvkBgBlurSetting) { sliderTvkBgBlurSetting.value = bgBlur; updateRangeProg(sliderTvkBgBlurSetting); }
    const valTvkBgBlurSetting = document.getElementById('val-tvk-bg-blur-setting');
    if (valTvkBgBlurSetting) valTvkBgBlurSetting.textContent = `${bgBlur}px`;
  }

  function initTvk() {
    if (localStorage.getItem('ailu_tvk_blur_reset_v1') !== '1') {
      localStorage.setItem('ailu_tvk_blur_reset_v1', '1');
      localStorage.setItem('ailu_tvk_bg_blur', '22');
    }

    const btnSettings = document.getElementById('btn-tvk-settings');
    const panel = document.getElementById('tvk-panel');
    const btnReset = document.getElementById('btn-tvk-reset');

    const selFont = document.getElementById('tvk-font');
    const fontDropdown = document.getElementById('tvk-font-dropdown');
    const fontTrigger = document.getElementById('tvk-font-trigger');
    const fontMenu = document.getElementById('tvk-font-menu');

    const alignGroup = document.getElementById('tvk-align-group');
    const animGroup = document.getElementById('tvk-anim-group');

    const sliderSize = document.getElementById('tvk-size');
    const sliderWeight = document.getElementById('tvk-weight');
    const sliderGap = document.getElementById('tvk-gap');
    const selAnim = document.getElementById('tvk-anim');
    const sliderSpeed = document.getElementById('tvk-speed');

    const valSize = document.getElementById('val-tvk-size');
    const valWeight = document.getElementById('val-tvk-weight');
    const valGap = document.getElementById('val-tvk-gap');
    const valSpeed = document.getElementById('val-tvk-speed');

    const allowedTvkFonts = [
      { id: 'Google Sans', label: 'Google Sans' },
      { id: 'SF Pro', label: 'SF Pro' },
      { id: 'System', label: 'System' }
    ];
    if (selFont) {
      selFont.innerHTML = allowedTvkFonts.map(f => `<option value="${f.id}">${f.label}</option>`).join('');
    }
    if (fontMenu) {
      fontMenu.innerHTML = allowedTvkFonts.map(f => `<button class="m3-dropdown-option" data-value="${f.id}" type="button">${f.label}</button>`).join('');
    }

    if (selAnim) {
      const r = selAnim.closest('.tvk-row');
      if (r) r.style.display = 'none';
    }
    if (animGroup) {
      const r = animGroup.closest('.tvk-row');
      if (r) r.style.display = 'none';
    }
    if (sliderSpeed) {
      const r = sliderSpeed.closest('.tvk-row');
      if (r) r.style.display = 'none';
    }
    if (panel && !document.getElementById('tvk-viscosity')) {
      const inner = panel.querySelector('.tvk-panel-inner') || panel;
      const gapRow = sliderGap ? sliderGap.closest('.tvk-row') : null;
      const viscRow = document.createElement('div');
      viscRow.className = 'tvk-row';
      const initVisc = getTvk().viscosity || 1450;
      viscRow.innerHTML = `
        <div class="tvk-row-header">
          <span class="tvk-label" data-i18n>${escapeHtml(t('Viscosity time'))}</span>
          <span class="tvk-val" id="val-tvk-viscosity">${(initVisc / 1000).toFixed(2)}s</span>
        </div>
        <input type="range" class="pill-range" id="tvk-viscosity" min="600" max="2400" step="50" value="${initVisc}">
      `;
      if (gapRow && gapRow.nextSibling) inner.insertBefore(viscRow, gapRow.nextSibling);
      else inner.appendChild(viscRow);
      if (typeof enhanceSliders === 'function') enhanceSliders(viscRow);
      const slVisc = viscRow.querySelector('#tvk-viscosity');
      const vlVisc = viscRow.querySelector('#val-tvk-viscosity');
      if (slVisc) {
        const onViscInput = () => {
          const cur = getTvk();
          cur.viscosity = Number(slVisc.value) || 1450;
          saveTvk(cur);
          if (vlVisc) vlVisc.textContent = `${(cur.viscosity / 1000).toFixed(2)}s`;
          updateRangeProg(slVisc);
          applyTvk();
        };
        slVisc.addEventListener('input', onViscInput);
        slVisc.addEventListener('change', onViscInput);
      }
    }

    applyTvk();
    syncTvkUI();
    syncTvkAmbientBg();
    syncTvkAmbientPlayback();

    let tvkCloseTimer = null;
    const openTvkPanel = () => {
      if (tvkCloseTimer) { clearTimeout(tvkCloseTimer); tvkCloseTimer = null; }
      if (panel) panel.classList.add('open');
      if (btnSettings) btnSettings.classList.add('open');
    };
    const closeTvkPanel = () => {
      if (panel) panel.classList.remove('open');
      if (btnSettings) btnSettings.classList.remove('open');
      const fontDropdown = document.getElementById('tvk-font-dropdown');
      if (fontDropdown) fontDropdown.classList.remove('open');
      resetTvIdleTimer();
    };
    const scheduleCloseTvkPanel = () => {
      if (tvkCloseTimer) clearTimeout(tvkCloseTimer);
      tvkCloseTimer = setTimeout(() => {
        const fontDropdown = document.getElementById('tvk-font-dropdown');
        if (fontDropdown && fontDropdown.classList.contains('open')) return;
        closeTvkPanel();
      }, 320);
    };

    const topZone = document.getElementById('tvk-top-hover-zone');
    if (topZone) {
      topZone.addEventListener('mouseenter', openTvkPanel);
      topZone.addEventListener('mouseleave', scheduleCloseTvkPanel);
    }
    if (panel) {
      panel.addEventListener('mouseenter', openTvkPanel);
      panel.addEventListener('mouseleave', scheduleCloseTvkPanel);
    }

    if (btnSettings && panel) {
      btnSettings.onclick = (e) => {
        e.stopPropagation();
        const isOpen = panel.classList.contains('open');
        if (!isOpen) {
          openTvkPanel();
        } else {
          closeTvkPanel();
        }
      };
    }

    document.addEventListener('click', (e) => {
      if (!panel || !panel.classList.contains('open')) return;
      if (!panel.contains(e.target) && (!btnSettings || !btnSettings.contains(e.target))) {
        closeTvkPanel();
      }
    });

    if (fontTrigger && fontDropdown) {
      fontTrigger.onclick = (e) => {
        e.stopPropagation();
        fontDropdown.classList.toggle('open');
      };
    }

    if (fontMenu) {
      fontMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = opt.dataset.value;
          if (selFont) selFont.value = val;
          const current = getTvk();
          current.font = val;
          saveTvk(current);
          applyTvk();
          syncTvkUI();
          if (fontDropdown) fontDropdown.classList.remove('open');
          if (panel && !panel.matches(':hover') && (!topZone || !topZone.matches(':hover'))) {
            scheduleCloseTvkPanel();
          }
        });
      });
    }

    if (alignGroup) {
      alignGroup.querySelectorAll('.tvk-pill-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = btn.dataset.value;
          const current = getTvk();
          current.align = val;
          saveTvk(current);
          applyTvk();
          syncTvkUI();
        });
      });
    }

    const onTvkInput = () => {
      const current = getTvk();
      const tvk = {
        font: (selFont && selFont.value) || current.font || 'Google Sans',
        align: current.align || 'center',
        size: Number(sliderSize && sliderSize.value) || 100,
        weight: Number(sliderWeight && sliderWeight.value) || 500,
        gap: (sliderGap && sliderGap.value !== undefined) ? Number(sliderGap.value) : 16,
        anim: current.anim || 'slide',
        speed: Number(sliderSpeed && sliderSpeed.value) || 900
      };
      saveTvk(tvk);
      applyTvk();
      if (valSize) valSize.textContent = `${tvk.size}%`;
      if (valWeight) valWeight.textContent = `${tvk.weight}`;
      if (valGap) valGap.textContent = `${tvk.gap}px`;
      if (sliderSize) updateRangeProg(sliderSize);
      if (sliderWeight) updateRangeProg(sliderWeight);
      if (sliderGap) updateRangeProg(sliderGap);
    };

    [sliderSize, sliderWeight, sliderGap].forEach(input => {
      if (!input) return;
      input.addEventListener('input', onTvkInput);
      input.addEventListener('change', onTvkInput);
    });

    if (btnReset) {
      btnReset.onclick = () => {
        saveTvk(TVK_DEFAULTS);
        updateTvkVisualizerSetting(true);
        updateTvkVisualizerLyricsSetting(true);
        updateTvkVisualizerOpacity(85);
        applyTvk();
        syncTvkUI();
      };
    }

    const btnTvkVis = document.getElementById('btn-tvk-visualizer');
    if (btnTvkVis) {
      btnTvkVis.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
        updateTvkVisualizerSetting(!cur);
      });
    }
    const btnTvkVisSetting = document.getElementById('btn-tvk-visualizer-setting');
    if (btnTvkVisSetting) {
      btnTvkVisSetting.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
        updateTvkVisualizerSetting(!cur);
      });
    }

    const btnTvkVisLyrics = document.getElementById('btn-tvk-visualizer-lyrics');
    if (btnTvkVisLyrics) {
      btnTvkVisLyrics.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
        updateTvkVisualizerLyricsSetting(!cur);
      });
    }
    const btnTvkVisLyricsSetting = document.getElementById('btn-tvk-visualizer-lyrics-setting');
    if (btnTvkVisLyricsSetting) {
      btnTvkVisLyricsSetting.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
        updateTvkVisualizerLyricsSetting(!cur);
      });
    }

    const sliderTvkVisOpacity = document.getElementById('tvk-vis-opacity');
    if (sliderTvkVisOpacity) {
      const onOpInput = (e) => {
        updateTvkVisualizerOpacity(e.target.value);
        updateRangeProg(e.target);
      };
      sliderTvkVisOpacity.addEventListener('input', onOpInput);
      sliderTvkVisOpacity.addEventListener('change', onOpInput);
    }
    const sliderTvkVisOpacitySetting = document.getElementById('slider-tvk-vis-opacity-setting');
    if (sliderTvkVisOpacitySetting) {
      const onOpInput = (e) => {
        updateTvkVisualizerOpacity(e.target.value);
        updateRangeProg(e.target);
      };
      sliderTvkVisOpacitySetting.addEventListener('input', onOpInput);
      sliderTvkVisOpacitySetting.addEventListener('change', onOpInput);
    }

    const sliderTvkBgBlur = document.getElementById('tvk-bg-blur');
    const sliderTvkBgBlurSetting = document.getElementById('slider-tvk-bg-blur-setting');
    const valTvkBgBlur = document.getElementById('val-tvk-bg-blur');
    const valTvkBgBlurSetting = document.getElementById('val-tvk-bg-blur-setting');
    const syncTvkBgBlurUI = (v) => {
      if (sliderTvkBgBlur && sliderTvkBgBlur.value !== String(v)) sliderTvkBgBlur.value = v;
      if (sliderTvkBgBlurSetting && sliderTvkBgBlurSetting.value !== String(v)) sliderTvkBgBlurSetting.value = v;
      if (sliderTvkBgBlur) updateRangeProg(sliderTvkBgBlur);
      if (sliderTvkBgBlurSetting) updateRangeProg(sliderTvkBgBlurSetting);
      if (valTvkBgBlur) valTvkBgBlur.textContent = `${v}px`;
      if (valTvkBgBlurSetting) valTvkBgBlurSetting.textContent = `${v}px`;
    };
    let tvkBlurDebounceTimer = null;
    const updateTvkBgBlur = (v, immediate = false) => {
      const val = Math.max(0, Math.min(60, parseInt(v, 10) || 0));
      localStorage.setItem('ailu_tvk_bg_blur', String(val));
      syncTvkBgBlurUI(val);
      applyTvk();
      if (immediate) {
        if (tvkBlurDebounceTimer) clearTimeout(tvkBlurDebounceTimer);
        syncTvkAmbientBg(true);
      } else {
        if (tvkBlurDebounceTimer) clearTimeout(tvkBlurDebounceTimer);
        tvkBlurDebounceTimer = setTimeout(() => {
          syncTvkAmbientBg(true);
        }, 40);
      }
    };
    syncTvkBgBlurUI(parseInt(localStorage.getItem('ailu_tvk_bg_blur') || '22', 10));
    [sliderTvkBgBlur, sliderTvkBgBlurSetting].forEach(s => {
      if (!s) return;
      s.addEventListener('input', (e) => updateTvkBgBlur(e.target.value, false));
      s.addEventListener('change', (e) => updateTvkBgBlur(e.target.value, true));
    });

    const sliderVizSmooth = document.getElementById('slider-viz-smooth');
    const valVizSmooth = document.getElementById('val-viz-smooth');
    const sliderBarVizSmooth = document.getElementById('slider-bar-viz-smooth');
    const valBarVizSmooth = document.getElementById('val-bar-viz-smooth');
    const initialVizSmooth = localStorage.getItem('ailu_viz_smooth') || '55';
    function syncSmooth(v) {
      if (sliderVizSmooth) sliderVizSmooth.value = v;
      if (valVizSmooth) valVizSmooth.textContent = `${v}%`;
      if (sliderBarVizSmooth) sliderBarVizSmooth.value = v;
      if (valBarVizSmooth) valBarVizSmooth.textContent = `${v}%`;
    }
    syncSmooth(initialVizSmooth);
    const onSmoothInput = (e) => {
      const v = e.target.value;
      localStorage.setItem('ailu_viz_smooth', v);
      syncSmooth(v);
    };
    if (sliderVizSmooth) {
      sliderVizSmooth.addEventListener('input', onSmoothInput);
      sliderVizSmooth.addEventListener('change', onSmoothInput);
    }
    if (sliderBarVizSmooth) {
      sliderBarVizSmooth.addEventListener('input', onSmoothInput);
      sliderBarVizSmooth.addEventListener('change', onSmoothInput);
    }

    const sliderVizSens = document.getElementById('slider-viz-sens');
    const valVizSens = document.getElementById('val-viz-sens');
    const sliderBarVizSens = document.getElementById('slider-bar-viz-sens');
    const valBarVizSens = document.getElementById('val-bar-viz-sens');
    const initialVizSens = localStorage.getItem('ailu_viz_sens') || '100';
    function syncSens(v) {
      if (sliderVizSens) sliderVizSens.value = v;
      if (valVizSens) valVizSens.textContent = `${v}%`;
      if (sliderBarVizSens) sliderBarVizSens.value = v;
      if (valBarVizSens) valBarVizSens.textContent = `${v}%`;
    }
    syncSens(initialVizSens);
    const onSensInput = (e) => {
      const v = e.target.value;
      localStorage.setItem('ailu_viz_sens', v);
      syncSens(v);
    };
    if (sliderVizSens) {
      sliderVizSens.addEventListener('input', onSensInput);
      sliderVizSens.addEventListener('change', onSensInput);
    }
    if (sliderBarVizSens) {
      sliderBarVizSens.addEventListener('input', onSensInput);
      sliderBarVizSens.addEventListener('change', onSensInput);
    }

    if (btnReset) {
      btnReset.addEventListener('click', () => {
        saveTvk(TVK_DEFAULTS);
        updateTvkVisualizerSetting(true);
        updateTvkVisualizerLyricsSetting(true);
        updateTvkVisualizerOpacity(85);
        applyTvk();
        syncTvkUI();
      });
    }
  }

  function openCustomLyricsEditor() {
    if (!state.currentTrack) {
      showToast('Play a track first to add lyrics', 'info');
      return;
    }
    if (el.customLyricsTrackTitle) el.customLyricsTrackTitle.textContent = (state.currentTrack.title || 'untitled');
    if (el.customLyricsTrackArtist) el.customLyricsTrackArtist.textContent = (state.currentTrack.artist || '');

    if (state.syncedLyrics && state.syncedLyrics.length > 0 && el.customLyricsTextarea) {
      el.customLyricsTextarea.value = state.syncedLyrics.map(l => l.isGap ? '[Instrumental]' : l.text).join('\n');
    } else {
      if (el.customLyricsTextarea) el.customLyricsTextarea.value = '';
    }
    if (el.customLyricsModal) {
      openModal(el.customLyricsModal);
      if (el.customLyricsTextarea) setTimeout(() => el.customLyricsTextarea.focus(), 100);
    }
  }

  function closeCustomLyricsEditor() {
    if (el.customLyricsModal) closeModal(el.customLyricsModal);
  }

  async function saveCustomLyrics() {
    if (!state.currentTrack || !el.customLyricsTextarea) return;
    const rawText = el.customLyricsTextarea.value;
    const text = rawText.trim();

    const title = state.currentTrack.title || '';
    const artist = state.currentTrack.artist || '';

    const oldLines = (state.syncedLyrics || []).filter(l => !l.isGap);
    const newTextLines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
    const hasSync = oldLines.some(l => typeof l.time === 'number' && l.time >= 0);
    const sameLineCount = hasSync && oldLines.length > 0 && oldLines.length === newTextLines.length;

    let textToSave = text;
    if (sameLineCount) {
      const lrcLines = newTextLines.map((lineText, idx) => {
        const oldLine = oldLines[idx];
        if (oldLine && typeof oldLine.time === 'number' && oldLine.time >= 0) {
          const m = Math.floor(oldLine.time / 60);
          const s = Math.floor(oldLine.time % 60);
          const ms = Math.floor((oldLine.time % 1) * 100);
          const timeTag = `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}]`;
          return `${timeTag}${lineText}`;
        }
        return lineText;
      });
      textToSave = lrcLines.join('\n');
    }

    try {
      const res = await fetch(
        `http://127.0.0.1:${state.serverPort}/api/save-custom-lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lyrics: textToSave })
        }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed');

      showToast(text ? 'Lyrics saved successfully' : 'Lyrics removed', 'info');
      closeCustomLyricsEditor();
      lyricsSessionCache.clear();
      wordsSessionCache.clear();
      state.lastActiveLyricIdx = -1;
      state.forceLyricsScroll = true;
      state.forceSnapLyrics = true;
      state.isCustomLyrics = true;
      if (!text) {
        state.syncedLyrics = [];
        if (el.lyricsStatus) el.lyricsStatus.textContent = 'Custom';
        if (el.lyricsContainer) {
          el.lyricsContainer.innerHTML = '';
          el.lyricsContainer.scrollTop = 0;
          el.lyricsContainer.style.opacity = '1';
        }
        setRightPanelLyricsEmptySmooth(true);
