// app-part-33.js - Ailu renderer application
          const response = await fetch(url, { signal: opts.signal });
          if (!response.ok) throw new Error(`Search failed (${response.status})`);
          const data = await response.json();
          if (!data || !data.success) throw new Error(data && data.error || 'Search failed');
          if (!Array.isArray(data.tracks)) throw new Error('Search returned an invalid response');
          return data.tracks;
        },
        async vibe(body) {
          const response = await fetch(`http://127.0.0.1:${state.serverPort}/api/vibe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body || {})
          });
          if (!response.ok) throw new Error(`Recommendations failed (${response.status})`);
          const data = await response.json();
          if (!data || !data.success) throw new Error(data && data.error || 'Recommendations failed');
          if (!Array.isArray(data.tracks)) throw new Error('Recommendations returned an invalid response');
          return data.tracks;
        }
      }
    };
  }
  function runPlugin(p) {
    if (loadedPlugins.has(p.file)) return;
    try {
      const api = createPluginApi(p);
      const fn = new Function('Ailu', 'plugin', `${p.code}\n//# sourceURL=ailu-plugin-${p.file}`);
      const result = fn(api, api.plugin);
      loadedPlugins.set(p.file, { stop: result && typeof result.stop === 'function' ? result.stop : null });
    } catch (e) { reportPluginError(p.file, e); }
  }
  function stopPlugin(p, silent) {
    const entry = loadedPlugins.get(p.file);
    try { if (entry && entry.stop) entry.stop(); } catch (e) { reportPluginError(p.file, e); }
    for (let i = pluginListeners.length - 1; i >= 0; i--) if (pluginListeners[i].file === p.file) pluginListeners.splice(i, 1);
    if (shuffleProvider && shuffleProvider.file === p.file) shuffleProvider = null;
    const safeFile = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(p.file) : String(p.file).replace(/["\\]/g, '\\$&');
    document.querySelectorAll(`style[data-plugin="${safeFile}"]`).forEach((n) => n.remove());
    const hadStop = !!(entry && entry.stop);
    loadedPlugins.delete(p.file);
    if (!silent && !hadStop) showToast(`Restart Ailu to fully unload "${p.name}"`, 'info');
  }
  let pluginsCache = [];
  function renderPluginCards() {
    const list = document.getElementById('plugins-list');
    if (!list) return;
    list.innerHTML = '';
    if (!pluginsCache.length) {
      const empty = document.createElement('div');
      empty.className = 'ct-empty';
      empty.textContent = 'No plugins. Put .js files into the plugins folder or click Add.';
      list.appendChild(empty);
      return;
    }
    pluginsCache.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'ct-card plugin-card';
      card.innerHTML = '<div class="ct-info"><div class="ct-name"></div><div class="ct-meta"></div></div><button class="btn-icon-pill ct-remove" title="Delete file"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg></button><button class="effect-switch-btn"><span class="thumb"></span></button>';
      card.querySelector('.ct-name').textContent = `${p.name}${p.version ? ' v' + p.version : ''}`;
      card.querySelector('.ct-meta').textContent = [p.author && `by ${p.author}`, p.description, p.file].filter(Boolean).join(' · ');
      const toggle = card.querySelector('.effect-switch-btn');
      toggle.classList.toggle('active', !!p.enabled);
      toggle.addEventListener('click', () => {
        p.enabled = !p.enabled;
        toggle.classList.toggle('active', p.enabled);
        window.electronAPI.setPluginEnabled(p.file, p.enabled);
        if (p.enabled) runPlugin(p); else stopPlugin(p, false);
      });
      card.querySelector('.ct-remove').addEventListener('click', () => {
        stopPlugin(p, true);
        window.electronAPI.removePlugin(p.file);
        pluginsCache = pluginsCache.filter((x) => x.file !== p.file);
        renderPluginCards();
        showToast('Plugin file deleted', 'info');
      });
      list.appendChild(card);
    });
  }
  async function loadPlugins() {
    if (!window.electronAPI || !window.electronAPI.listPlugins) return;
    pluginsCache = await window.electronAPI.listPlugins();
    pluginsCache.filter((p) => p.enabled).forEach(runPlugin);
    renderPluginCards();
  }
  const pluginsApi = window.electronAPI;
  async function reloadPluginsList() {
    if (pluginsApi && pluginsApi.listPlugins) {
      pluginsCache = await pluginsApi.listPlugins();
      const present = new Set(pluginsCache.map((x) => x.file));
      [...loadedPlugins.keys()].filter((f) => !present.has(f)).forEach((f) => stopPlugin({ file: f, name: f }, true));
    }
    renderPluginCards();
  }
  if (pluginsApi && pluginsApi.listPlugins) {
    document.getElementById('btn-plugins-folder').addEventListener('click', () => pluginsApi.openPluginsFolder());
    document.getElementById('btn-plugins-reload').addEventListener('click', reloadPluginsList);
    document.getElementById('btn-add-plugin').addEventListener('click', async () => {
      const added = await pluginsApi.importPlugins();
      if (!added) return;
      pluginsCache = await pluginsApi.listPlugins();
      renderPluginCards();
      showToast(`Added ${added} plugin${added > 1 ? 's' : ''}. Turn one on to run it`, 'info');
    });
  }

  let cssEditorInstance = null;
  let cssEditorLoading = null;

  function loadMonaco() {
    if (window.monaco) return Promise.resolve(window.monaco);
    if (cssEditorLoading) return cssEditorLoading;
    cssEditorLoading = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '../../vendor/monaco/vs/editor/editor.main.css';
      document.head.appendChild(link);
      const s = document.createElement('script');
      s.src = '../../vendor/monaco/vs/loader.js';
      s.onload = () => {
        const monacoBaseUrl = new URL('../../vendor/monaco/', window.location.href).href;
        window.MonacoEnvironment = {
          getWorkerUrl: function () {
            const blob = new Blob([
              `self.MonacoEnvironment = { baseUrl: '${monacoBaseUrl}' }; importScripts('${monacoBaseUrl}vs/base/worker/workerMain.js');`
            ], { type: 'text/javascript' });
            return URL.createObjectURL(blob);
          }
        };
        window.require.config({ paths: { vs: '../../vendor/monaco/vs' } });
        window.require(['vs/editor/editor.main'], () => resolve(window.monaco), reject);
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return cssEditorLoading;
  }

  function defineAiluMonacoTheme(monaco) {
    const cs = getComputedStyle(document.documentElement);
    const hex = (name, fallback) => { const v = cs.getPropertyValue(name).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback; };
    const bg = hex('--md-sys-color-surface-container-lowest-solid', '#141218');
    const high = hex('--md-sys-color-surface-container-high-solid', '#2b2930');
    const primary = hex('--md-sys-color-primary', '#d0bcff');
    const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
    const isDark = lum(bg) < 0.5;
    const fg = isDark ? '#e6e1e5' : '#1c1b1f';
    monaco.editor.defineTheme('ailu', {
      base: isDark ? 'vs-dark' : 'vs',
      inherit: true,
      rules: [
        { token: '', foreground: isDark ? 'e6e1e5' : '1c1b1f' },
        { token: 'comment', foreground: '8a8a8a', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'c586c0' },
        { token: 'string', foreground: 'ce9178' },
        { token: 'number', foreground: 'b5cea8' },
        { token: 'attribute.name', foreground: '9cdcfe' },
        { token: 'attribute.value', foreground: 'ce9178' },
        { token: 'tag', foreground: '4ec9b0' },
        { token: 'delimiter', foreground: isDark ? 'd4d4d4' : '222222' }
      ],
      colors: {
        'editor.background': bg,
        'editor.foreground': fg,
        'editorGutter.background': bg,
        'minimap.background': bg,
        'editor.lineHighlightBackground': high,
        'editorCursor.foreground': primary,
        'editor.selectionBackground': primary + '55'
      }
    });
    monaco.editor.setTheme('ailu');
  }

  async function openCssEditor() {
    if (typeof closeSettingsModal === 'function') {
      closeSettingsModal();
    }
    const overlay = document.getElementById('css-editor');
    overlay.classList.remove('hidden');
    let monaco;
    try { monaco = await loadMonaco(); } catch (e) { overlay.classList.add('hidden'); showToast('Could not load the CSS editor', 'error'); return; }
    defineAiluMonacoTheme(monaco);
    if (cssEditorInstance) {
      cssEditorInstance.layout();
      cssEditorInstance.focus();
      return;
    }
    cssEditorInstance = monaco.editor.create(document.getElementById('css-editor-host'), {
      value: localStorage.getItem('ailu_custom_css') || '/* Your CSS goes here. Example:\n.btn-pill-primary { border-radius: 8px; }\n*/\n',
      language: 'css',
      theme: 'ailu',
      automaticLayout: true,
      minimap: { enabled: true },
      fontSize: 14,
      fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
      fontLigatures: true,
      roundedSelection: true,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      cursorSmoothCaretAnimation: 'on',
      padding: { top: 12 },
      tabSize: 2,
      wordWrap: 'on',
      bracketPairColorization: { enabled: true },
      colorDecorators: true
    });
    let saveTimer = 0;
    cssEditorInstance.onDidChangeModelContent(() => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        localStorage.setItem('ailu_custom_css', cssEditorInstance.getValue());
        applyCustomStyles();
      }, 350);
    });
    setTimeout(() => {
      if (cssEditorInstance) {
        cssEditorInstance.layout();
        cssEditorInstance.focus();
      }
    }, 60);
  }

  const btnOpenCssEditor = document.getElementById('btn-open-css-editor');
  if (btnOpenCssEditor) btnOpenCssEditor.addEventListener('click', openCssEditor);
  const btnCssClose = document.getElementById('btn-css-close');
  if (btnCssClose) btnCssClose.addEventListener('click', () => document.getElementById('css-editor').classList.add('hidden'));
  const btnCssClear = document.getElementById('btn-css-clear');
  if (btnCssClear) btnCssClear.addEventListener('click', () => {
    const current = localStorage.getItem('ailu_custom_css') || '';
    if (current.trim()) localStorage.setItem('ailu_custom_css_backup', current);
    if (cssEditorInstance) cssEditorInstance.setValue('');
    else { localStorage.removeItem('ailu_custom_css'); applyCustomStyles(); }
  });
  const btnCssRestore = document.getElementById('btn-css-restore');
  if (btnCssRestore) btnCssRestore.addEventListener('click', () => {
    const backup = localStorage.getItem('ailu_custom_css_backup');
    if (!backup) { showToast('Nothing to restore', 'info'); return; }
    if (cssEditorInstance) cssEditorInstance.setValue(backup);
    else { localStorage.setItem('ailu_custom_css', backup); applyCustomStyles(); }
  });

  function addSliderTicks(input) {
    const item = input.closest('.setting-item') || input.parentElement;
    const hints = item ? item.querySelector('.setting-hints') : null;
    const spans = hints ? [...hints.querySelectorAll('span')].map(s => s.textContent) : [];
    const min = +input.min, max = +input.max, step = +input.step || 1;
    const def = +input.getAttribute('value');
    const labels = {};
    if (spans.length === 3) { labels[min] = spans[0]; labels[def] = spans[1]; labels[max] = spans[2]; }
    else if (spans.length === 2) { labels[min] = spans[0]; labels[max] = spans[1]; }
    const wrap = document.createElement('div'); wrap.className = 'slider-ticks';
    for (let v = min; v <= max; v += step) {
      const t = document.createElement('i'); t.style.setProperty('--p', (v - min) / (max - min));
      if (labels[v] != null) { t.className = 'major'; const s = document.createElement('span'); s.textContent = labels[v]; t.appendChild(s); }
      wrap.appendChild(t);
    }
    const host = input.closest('.sl') || input;
    host.insertAdjacentElement('afterend', wrap);
    if (hints) hints.remove();
  }

  const scaleInput = document.getElementById('settings-slider-scale');
  if (scaleInput) addSliderTicks(scaleInput);
  document.querySelectorAll('#view-settings .pill-range').forEach(input => {
    if (input === scaleInput) return;
    const item = input.closest('.setting-item') || input.parentElement;
    const hints = item ? item.querySelector('.setting-hints') : null;
    if (!hints) return;
    const min = +input.min, max = +input.max, step = +input.step || 1;
    if ((max - min) / step <= 20) {
      addSliderTicks(input);
    }
  });

  function decorateSwitches(root) {
    (root || document).querySelectorAll('.effect-switch-btn .thumb:not(.has-icon):not([data-enhanced="true"])').forEach((t) => {
      if (t.dataset.enhanced === 'true' || t.classList.contains('has-icon')) return;
      t.dataset.enhanced = 'true';
      t.classList.add('has-icon');
      t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sw-icon"/></svg>';
    });
  }

  function getAudioEditorContainer() {
    return document.getElementById('audio-editor') ||
           document.getElementById('audio-settings-modal') ||
           document.querySelector('.audio-settings-modal') ||
           document.querySelector('.audio-menu-card');
  }

  function isAudioEditorOpen() {
    const modal = document.getElementById('audio-editor') ||
                  document.getElementById('audio-settings-modal') ||
                  document.querySelector('.audio-settings-modal');
    if (modal && !modal.classList.contains('hidden')) {
      return true;
    }
    const card = document.querySelector('.audio-menu-card');
    if (card && card.classList.contains('connected-editor') && !card.classList.contains('connected-closing')) {
      return true;
    }
    return false;
  }

  function stopAudioEditorObserver() {
    if (audioEditorMaintTimer) {
      clearTimeout(audioEditorMaintTimer);
      audioEditorMaintTimer = null;
    }
    if (audioEditorObserver) {
      audioEditorObserver.disconnect();
      audioEditorObserver = null;
    }
  }

  function runAudioEditorMaintenance() {
    if (!isAudioEditorOpen()) {
      stopAudioEditorObserver();
      return;
    }
    const container = getAudioEditorContainer();
    if (!container) return;

    const unenhancedSliders = container.querySelectorAll('input[type="range"]:not(.sl-done):not([data-enhanced="true"]):not(#slider-theme-hue)');
    const unenhancedSwitches = container.querySelectorAll('.effect-switch-btn .thumb:not(.has-icon):not([data-enhanced="true"])');
    const needsDomUpgrade = container.dataset.enhanced !== 'true';

    if (unenhancedSliders.length === 0 && unenhancedSwitches.length === 0 && !needsDomUpgrade) {
      return;
    }

    if (audioEditorObserver) {
      audioEditorObserver.disconnect();
    }

    try {
      upgradeAudioEditorDOM();
      enhanceSliders(container);
      decorateSwitches(container);
      if (typeof scheduleI18nApply === 'function') {
        scheduleI18nApply();
      }
    } finally {
      if (isAudioEditorOpen() && audioEditorObserver && container) {
        try {
          audioEditorObserver.observe(container, { childList: true, subtree: true });
        } catch (_) {}
      }
    }
  }

  function startAudioEditorObserver() {
    if (!isAudioEditorOpen()) {
      stopAudioEditorObserver();
      return;
    }
    const container = getAudioEditorContainer();
    if (!container) return;

    if (!audioEditorObserver) {
      audioEditorObserver = new MutationObserver((mutations) => {
        let hasRelevantAdd = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (!m.addedNodes || m.addedNodes.length === 0) continue;
          for (let j = 0; j < m.addedNodes.length; j++) {
            const node = m.addedNodes[j];
            if (!node || node.nodeType !== 1) continue;
            if (node.dataset?.enhanced === 'true' || node.classList?.contains('sl') || node.classList?.contains('sl-ruler') || node.classList?.contains('sl-stepper-row')) {
              continue;
            }
            if (
              node.matches?.('input[type="range"]:not([data-enhanced="true"]):not(.sl-done)') ||
              node.matches?.('.effect-switch-btn .thumb:not([data-enhanced="true"]):not(.has-icon)') ||
              node.querySelector?.('input[type="range"]:not([data-enhanced="true"]):not(.sl-done)') ||
              node.querySelector?.('.effect-switch-btn .thumb:not([data-enhanced="true"]):not(.has-icon)')
            ) {
              hasRelevantAdd = true;
              break;
            }
          }
          if (hasRelevantAdd) break;
        }

        if (!hasRelevantAdd) return;

        if (audioEditorMaintTimer) {
          clearTimeout(audioEditorMaintTimer);
          audioEditorMaintTimer = null;
        }
        audioEditorMaintTimer = setTimeout(() => {
          audioEditorMaintTimer = null;
          runAudioEditorMaintenance();
        }, 250);
      });
    }

    try {
      audioEditorObserver.observe(container, { childList: true, subtree: true });
    } catch (_) {}

    runAudioEditorMaintenance();
  }

  function syncAudioEditorObserverState() {
    if (isAudioEditorOpen()) {
      startAudioEditorObserver();
    } else {
      stopAudioEditorObserver();
    }
  }

  const audioModalEl = document.getElementById('audio-editor') || document.getElementById('audio-settings-modal') || document.querySelector('.audio-settings-modal');
  if (audioModalEl) {
    new MutationObserver(() => syncAudioEditorObserverState()).observe(audioModalEl, { attributes: true, attributeFilter: ['class', 'style'] });
  }
  const audioCardEl = document.querySelector('.audio-menu-card');
  if (audioCardEl) {
    new MutationObserver(() => syncAudioEditorObserverState()).observe(audioCardEl, { attributes: true, attributeFilter: ['class', 'style'] });
  }

  decorateSwitches();

  const settingWinMediaKeys = document.getElementById('setting-win-media-keys');
  const btnWinMediaKeys = document.getElementById('btn-win-media-keys');
  const isWindows = (window.electronAPI && typeof window.electronAPI.isWindows === 'boolean')
    ? window.electronAPI.isWindows
    : (navigator.userAgent.includes('Windows') || (navigator.platform && navigator.platform.includes('Win')));

  if (settingWinMediaKeys) {
    settingWinMediaKeys.style.display = isWindows ? '' : 'none';
  }

  const savedWinMediaKeys = localStorage.getItem('ailu_win_global_media_keys') === 'true';
  if (btnWinMediaKeys) {
    btnWinMediaKeys.classList.toggle('active', savedWinMediaKeys);
    btnWinMediaKeys.addEventListener('click', () => {
      const next = !btnWinMediaKeys.classList.contains('active');
      btnWinMediaKeys.classList.toggle('active', next);
      localStorage.setItem('ailu_win_global_media_keys', next ? 'true' : 'false');
      if (window.electronAPI && window.electronAPI.setMediaKeys) {
        window.electronAPI.setMediaKeys(next);
      }
    });
  }
  if (window.electronAPI && window.electronAPI.setMediaKeys) {
    window.electronAPI.setMediaKeys(savedWinMediaKeys);
  }
  if (window.electronAPI) {
    if (typeof window.electronAPI.setGlobalShortcuts === 'function') {
      window.electronAPI.setGlobalShortcuts(true);
    }
    if (typeof window.electronAPI.mediaKeysActive === 'function') {
      window.electronAPI.mediaKeysActive();
    }
  }

  if (window.electronAPI && window.electronAPI.onMediaCommand) {
    window.electronAPI.onMediaCommand((cmd) => handleMediaCommand(cmd, 'ipc'));
  }
  if (window.electronAPI && window.electronAPI.onMediaControl) {
    window.electronAPI.onMediaControl((action) => {
      if (action === 'play-pause') togglePlayPause();
      else if (action === 'next') playNext();
      else if (action === 'prev') playPrev();
      else if (action === 'volume-up') adjustVolume(0.05);
      else if (action === 'volume-down') adjustVolume(-0.05);
      else if (action === 'seek-forward' && el.nativeAudio) { el.nativeAudio.currentTime = Math.min(el.nativeAudio.duration || 0, el.nativeAudio.currentTime + 5); }
      else if (action === 'seek-back' && el.nativeAudio) { el.nativeAudio.currentTime = Math.max(0, el.nativeAudio.currentTime - 5); }
    });
  }
  function applyWelcomeResult(d) {
    if (!d) return;
    function setSwitch(btn, on) { if (btn && btn.classList.contains('active') !== !!on) btn.click(); }
    if (d.theme) {
      const modeBtn = document.querySelector(`.theme-mode-btn[data-theme-mode="${d.theme.b < 50 ? 'dark' : 'light'}"]`);
      if (modeBtn) modeBtn.click();
      const sH = document.getElementById('slider-theme-hue');
      if (sH && d.theme.h !== undefined) { sH.value = d.theme.h; sH.dispatchEvent(new Event('input', { bubbles: true })); }
      const sB = document.getElementById('slider-theme-brightness');
      if (sB && d.theme.b !== undefined) {
        sB.value = Math.min(Math.max(d.theme.b, Number(sB.min) || 0), Number(sB.max) || 100);
        sB.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    if (d.toggles) {
      setSwitch(document.getElementById('btn-show-local'), d.toggles.ailu_show_local);
      setSwitch(document.getElementById('btn-search-artists'), d.toggles.ailu_search_artists);
      setSwitch(document.getElementById('btn-no-hand-cursor'), d.toggles.ailu_no_hand_cursor);
      setSwitch(document.getElementById('btn-perf-mode'), d.toggles.ailu_perf_mode);
      if (d.toggles.ailu_custom_bg_enabled && d.background) {
        localStorage.setItem('ailu_bg_url', d.background);
        if (typeof updateCustomBg === 'function') updateCustomBg();
        if (typeof onBackgroundChanged === 'function') onBackgroundChanged('custom', true);
      }
    }
    if (d.discord !== undefined) setSwitch(document.getElementById('btn-discord-rpc'), d.discord);
    if (d.spotify && d.spotify.url) {
      const btnOpen = document.getElementById('btn-open-spotify-import');
      if (btnOpen) btnOpen.click();
      const urlInput = document.getElementById('spotify-import-url');
      if (urlInput) urlInput.value = d.spotify.url;
      const targetInput = document.getElementById('spotify-import-target');
      if (targetInput) targetInput.value = 'new';
      const btnConfirm = document.getElementById('btn-confirm-spotify-import');
      if (btnConfirm) btnConfirm.click();
    }
    showToast('Welcome to Ailu!', 'info');
  }
  if (window.electronAPI && window.electronAPI.onWelcomeResult) window.electronAPI.onWelcomeResult((d) => applyWelcomeResult(d));

  function checkCompactLayout() {
    const isMini = window.innerWidth <= 520;
    document.body.classList.toggle('mini', isMini);
    const savedLyricsOn = localStorage.getItem('ailu_mini_lyrics') === '1';
    document.body.classList.toggle('mini-lyrics-on', isMini && savedLyricsOn);
    const btn = document.getElementById('btn-mini-lyrics');
    if (btn) btn.classList.toggle('active', isMini && savedLyricsOn);
    if (isMini && savedLyricsOn) {
      renderMiniLyrics();
      if (el.nativeAudio) updateMiniLyricsHighlight(el.nativeAudio.currentTime || 0);
    }
  }
  window.addEventListener('resize', checkCompactLayout);
  checkCompactLayout();

  async function toggleMiniWindow() {
    if (window.electronAPI && window.electronAPI.toggleMiniWindow) {
      const isNowMini = await window.electronAPI.toggleMiniWindow();
      if (isNowMini) {
        const savedLyricsOn = localStorage.getItem('ailu_mini_lyrics') === '1';
        if (savedLyricsOn && window.electronAPI.setMiniLyrics) {
          await window.electronAPI.setMiniLyrics(true);
        }
      }
    }
  }
  window.toggleMiniWindow = toggleMiniWindow;
  window.renderMiniLyrics = renderMiniLyrics;
  window.updateMiniLyricsHighlight = updateMiniLyricsHighlight;
  window.setSyncedLyrics = (lyrics) => { state.syncedLyrics = lyrics; renderMiniLyrics(); };

  const btnMiniPlayer = document.getElementById('btn-mini-player');
  if (btnMiniPlayer) {
    btnMiniPlayer.addEventListener('click', () => {
      toggleMiniWindow();
    });
  }

  const btnMiniLyrics = document.getElementById('btn-mini-lyrics');
  if (btnMiniLyrics) {
    btnMiniLyrics.addEventListener('click', async () => {
      const nextOn = !document.body.classList.contains('mini-lyrics-on');
      localStorage.setItem('ailu_mini_lyrics', nextOn ? '1' : '0');
      document.body.classList.toggle('mini-lyrics-on', nextOn);
      btnMiniLyrics.classList.toggle('active', nextOn);
      if (window.electronAPI && window.electronAPI.setMiniLyrics) {
        await window.electronAPI.setMiniLyrics(nextOn);
      }
      if (nextOn) {
        renderMiniLyrics();
        if (el.nativeAudio) updateMiniLyricsHighlight(el.nativeAudio.currentTime || 0);
      }
    });
  }

  let knownAudioOutputIds = new Set();
  let currentAudioOutputDeviceId = localStorage.getItem('ailu_audio_output_device') || 'default';

  async function applyAudioOutputDevice(deviceId) {
    currentAudioOutputDeviceId = deviceId || 'default';
    try {
      localStorage.setItem('ailu_audio_output_device', currentAudioOutputDeviceId);
    } catch (_) {}

    const targetId = (deviceId === 'default' || !deviceId) ? '' : deviceId;

    if (el.nativeAudio && typeof el.nativeAudio.setSinkId === 'function') {
      try {
        await el.nativeAudio.setSinkId(targetId);
      } catch (e) {
        console.warn('Failed to set sink ID on nativeAudio:', e);
      }
    }
    if (window.audioEngine && window.audioEngine.ctx && typeof window.audioEngine.ctx.setSinkId === 'function') {
      try {
        await window.audioEngine.ctx.setSinkId(targetId);
      } catch (_) {}
    }

    const labelEl = document.getElementById('audio-output-label');
    const menuEl = document.getElementById('audio-output-menu');
    if (menuEl) {
      let foundLabel = null;
      menuEl.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        const isMatch = (opt.dataset.value === currentAudioOutputDeviceId) ||
                        (opt.dataset.value === '' && currentAudioOutputDeviceId === 'default') ||
                        (opt.dataset.value === 'default' && currentAudioOutputDeviceId === '');
        if (isMatch) {
          opt.classList.add('selected');
          foundLabel = opt.textContent;
        } else {
          opt.classList.remove('selected');
        }
      });
      if (labelEl && foundLabel) {
        labelEl.textContent = foundLabel;
      }
    }
  }

  async function refreshAudioOutputDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioOutputs = devices.filter(d => d.kind === 'audiooutput');
      knownAudioOutputIds = new Set(audioOutputs.map(d => d.deviceId));

      const dropdown = document.getElementById('audio-output-dropdown');
      const label = document.getElementById('audio-output-label');
      const menu = document.getElementById('audio-output-menu');

      if (menu) {
        menu.innerHTML = '';

        const defaultOpt = document.createElement('button');
        defaultOpt.type = 'button';
        const isDefault = (!currentAudioOutputDeviceId || currentAudioOutputDeviceId === 'default' || currentAudioOutputDeviceId === '');
        defaultOpt.className = 'm3-dropdown-option' + (isDefault ? ' selected' : '');
        defaultOpt.dataset.value = 'default';
        defaultOpt.textContent = 'System default';
        defaultOpt.addEventListener('click', (e) => {
          e.stopPropagation();
          applyAudioOutputDevice('default');
          if (dropdown) dropdown.classList.remove('open');
        });
        menu.appendChild(defaultOpt);

        let foundActive = isDefault;
        let activeLabel = 'System default';

        audioOutputs.forEach(device => {
          if (!device.deviceId || device.deviceId === 'default') return;
          const opt = document.createElement('button');
          opt.type = 'button';
          const isSel = (device.deviceId === currentAudioOutputDeviceId);
          if (isSel) {
            foundActive = true;
            activeLabel = device.label || `Speaker (${device.deviceId.slice(0, 5)})`;
          }
          opt.className = 'm3-dropdown-option' + (isSel ? ' selected' : '');
          opt.dataset.value = device.deviceId;
          opt.textContent = device.label || `Speaker (${device.deviceId.slice(0, 5)})`;
          opt.addEventListener('click', (e) => {
            e.stopPropagation();
            applyAudioOutputDevice(device.deviceId);
            if (dropdown) dropdown.classList.remove('open');
          });
          menu.appendChild(opt);
        });

        if (label) {
          label.textContent = activeLabel;
        }
      }
    } catch (err) {
      console.warn('Failed to enumerate audio output devices:', err);
    }
  }

  const audioOutputDropdown = document.getElementById('audio-output-dropdown');
  const audioOutputTrigger = document.getElementById('audio-output-trigger');
  if (audioOutputTrigger && audioOutputDropdown) {
    audioOutputTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      audioOutputDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      audioOutputDropdown.classList.remove('open');
    });
  }

  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioOutputs = devices.filter(d => d.kind === 'audiooutput');
        const currentIds = new Set(audioOutputs.map(d => d.deviceId));

        const decreased = (knownAudioOutputIds.size > 0 && audioOutputs.length < knownAudioOutputIds.size);
        const activeLost = (currentAudioOutputDeviceId && currentAudioOutputDeviceId !== 'default' && !currentIds.has(currentAudioOutputDeviceId));

        if (state.isPlaying && (decreased || activeLost)) {
          if (typeof pauseSmooth === 'function') {
            pauseSmooth();
          } else if (el.nativeAudio) {
            el.nativeAudio.pause();
          }
        }

        await refreshAudioOutputDevices();
      } catch (e) {
        console.warn('devicechange error:', e);
      }
    });
  }

  refreshAudioOutputDevices().then(() => {
    if (currentAudioOutputDeviceId && currentAudioOutputDeviceId !== 'default') {
      applyAudioOutputDevice(currentAudioOutputDeviceId);
    }
  });

  const sliderCrossfade = document.getElementById('slider-crossfade');
  const valCrossfade = document.getElementById('val-crossfade');
  if (sliderCrossfade) {
    const cf = parseInt(localStorage.getItem('ailu_crossfade') || '0', 10);
    sliderCrossfade.value = cf;
    if (valCrossfade) valCrossfade.textContent = cf > 0 ? `${cf}s` : 'Off';
    sliderCrossfade.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valCrossfade) valCrossfade.textContent = v > 0 ? `${v}s` : 'Off';
      localStorage.setItem('ailu_crossfade', String(v));
    });
  }

  if (el.btnTrEnabled) {
    el.btnTrEnabled.addEventListener('click', () => {
      state.trEnabled = !state.trEnabled;
      localStorage.setItem('ailu_tr_enabled', String(state.trEnabled));
      updateLyricsTranslationUI();
      if (!state.trEnabled) {
        state.trActive = false;
        state.currentTranslations = null;
        renderLyricsView();
        if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
      } else if (state.trAuto) {
        state.trActive = true;
        updateLyricsTranslationUI();
        fetchAndApplyTranslation();
      }
    });
  }

  const trLangDropdown = document.getElementById('tr-lang-dropdown');
  const trLangTrigger = document.getElementById('tr-lang-trigger');
  const trLangLabel = document.getElementById('tr-lang-label');
  const trLangMenu = document.getElementById('tr-lang-menu');
  const trLangList = document.getElementById('tr-lang-list');
  const trLangSearch = document.getElementById('tr-lang-search');

  if (trLangDropdown && trLangTrigger && trLangMenu) {
    const curLang = state.trLang || 'en';
    if (trLangList) {
      trLangList.innerHTML = '';
      const frag = document.createDocumentFragment();
      TRANSLATION_LANGUAGES.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'm3-dropdown-option';
        btn.dataset.value = item.code;
        const text = `${item.flag} ${item.name} (${item.code})`;
        btn.textContent = text;
        if (item.code === curLang) {
          btn.classList.add('selected');
          if (trLangLabel) trLangLabel.textContent = text;
        }
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.trLang = item.code;
          state.lyricsTranslationLang = item.code;
          localStorage.setItem('ailu_tr_lang', state.trLang);
          if (trLangLabel) trLangLabel.textContent = text;
          trLangMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
          btn.classList.add('selected');
          if (el.selectTrLang) el.selectTrLang.value = item.code;
          trLangDropdown.classList.remove('open');
          if (state.trActive) {
            fetchAndApplyTranslation();
          }
        });
        frag.appendChild(btn);
      });
      trLangList.appendChild(frag);

      if (el.selectTrLang) {
        el.selectTrLang.innerHTML = '';
        TRANSLATION_LANGUAGES.forEach(item => {
          const opt = document.createElement('option');
          opt.value = item.code;
          opt.textContent = `${item.flag} ${item.name} (${item.code})`;
          el.selectTrLang.appendChild(opt);
        });
        el.selectTrLang.value = curLang;
      }
    }

    if (trLangSearch) {
      trLangSearch.addEventListener('click', (e) => e.stopPropagation());
      trLangSearch.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase().trim();
