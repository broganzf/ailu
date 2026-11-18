// app-part-01.js - Ailu renderer application
  var currentSidebarLibFilter = 'playlists';
  var SIDEBAR_PINNED_TRACKS_KEY = 'ailu_sidebar_pinned_tracks';
  var SIDEBAR_LIBRARY_TRACKS_KEY = 'ailu_sidebar_library_tracks';
  var PINNED_PLAYLISTS_KEY = 'ailu_pinned_playlists';
  var playlistRecsCache = new Map();
  var manualLyricsOffset = 0, manualLyricsTargetOffset = 0, wheelRafId = 0, wheelReturnTimer = null;
  var cachedActiveGapEl = null, cachedTvkScrubber = null, cachedLyricsValidLines = null, cachedLyricsRef = null;
  var swiftRot = 0, swiftBars = null;
  var activeStreamRecovery = null;
  var state = { vibeTracks: [], _autoplayAnchorSeeds: [], _autoplayPool: [], isLoadingLyrics: false, lyricsLoaded: false };
  var myWaveCurrentTracks = [];
  var maybeShowYtAuthSheet = async function() {};
  window.maybeShowYtAuthSheet = maybeShowYtAuthSheet;
  try { localStorage.removeItem('ailu_stats'); } catch (e) {}

  await HomeCache.init();

  const cachedVibe = HomeCache.get('home_vibe') || safeJson('ailu_my_wave_cache', null)?.tracks;
  if (cachedVibe && cachedVibe.length > 0) {
    state.vibeTracks = cachedVibe;
    myWaveCurrentTracks = cachedVibe;
  }

  const cachedMixes = HomeCache.get('daily_mixes', 24 * 3600 * 1000) || safeJson('ailu_daily_mixes', null);
  if (cachedMixes && Array.isArray(cachedMixes.mixes) && cachedMixes.mixes.length > 0) {
    try {
      localStorage.setItem('ailu_daily_mixes', JSON.stringify(cachedMixes));
    } catch (_) {}
  }

  var lyricsScrollRaf = 0;
  var gradientRaf = 0;
  var cacheRafId = 0;
  var cacheModal = null;
  var syncState = { active: false, canTap: false, track: null, lines: [], currentIndex: 0 };
  var isDraggingTvkSeek = false;
  var m3c = { canvas: null, ctx: null, img: new Image(), imgReady: false, from: 0, to: 0, start: 0, raf: 0, last: 0, phase: 0, hoverProgress: 0, isHovered: false, rotation: 0, rotRate: 0.25, targetRate: 0.25 };

  const escapeHtml = window.escapeHtml;
  const cleanTrackId = window.cleanTrackId;
  const isStaticTikTokTrack = window.isStaticTikTokTrack;
  const repairTikTokTrack = window.repairTikTokTrack;

  function closeSbInlinePresets() {
    const sheet = document.getElementById('sb-inline-presets-sheet');
    if (sheet) sheet.classList.remove('open');
    const btn = document.getElementById('btn-sb-presets');
    if (btn) btn.classList.remove('active');
  }
  window.closeSbInlinePresets = closeSbInlinePresets;

  const LiquidMotion = {
    setAnchor(element, triggerEl, axis = 'x') {
      if (!element) return;
      if (triggerEl) {
        const rect = triggerEl.getBoundingClientRect();
        const parentRect = element.parentElement ? element.parentElement.getBoundingClientRect() : { top: 0, left: 0 };
        if (axis === 'x') {
          const anchorY = (rect.top + rect.height / 2) - parentRect.top;
          element.style.setProperty('--liquid-anchor-y', `${anchorY}px`);
          element.style.setProperty('--liquid-anchor-x', '0px');
          element.style.transformOrigin = `0px ${anchorY}px`;
        } else {
          const anchorX = (rect.left + rect.width / 2) - parentRect.left;
          element.style.setProperty('--liquid-anchor-x', `${anchorX}px`);
          element.style.setProperty('--liquid-anchor-y', '0px');
          element.style.transformOrigin = `${anchorX}px 0px`;
        }
      } else {
        if (axis === 'x') {
          element.style.setProperty('--liquid-anchor-y', '50%');
          element.style.setProperty('--liquid-anchor-x', '0px');
          element.style.transformOrigin = '0px 50%';
        } else {
          element.style.setProperty('--liquid-anchor-x', '50%');
          element.style.setProperty('--liquid-anchor-y', '0px');
          element.style.transformOrigin = '50% 0px';
        }
      }
    },
    open(element, triggerEl, axis = 'x', onDone) {
      if (!element) return;
      this.setAnchor(element, triggerEl, axis);
      element.classList.remove('liquid-closing');
      element.classList.add('liquid-surface', `liquid-${axis}`, 'liquid-open');
      if (onDone) setTimeout(onDone, 480);
    },
    close(element, onDone) {
      if (!element) return;
      element.classList.add('liquid-closing');
      element.classList.remove('liquid-open');
      setTimeout(() => {
        element.classList.remove('liquid-closing', 'liquid-open');
        if (onDone) onDone();
      }, 300);
    }
  };
  window.LiquidMotion = LiquidMotion;


    // injectM3Shapes extracted to shapes.js

  const i18nSessionMap = new Map();

  const i18nPending = new Set();
  const i18nFailed = new Set();
  let i18nQueue = new Map();
  let i18nTimer = null;
  function i18nFlush() {
    i18nTimer = null;
    const queued = i18nQueue;
    i18nQueue = new Map();
    for (const [lang, set] of queued) {
      const texts = [...set];
      const finish = (ok, translations) => {
        if (!i18nSessionMap.has(lang)) i18nSessionMap.set(lang, new Map());
        texts.forEach((s, i) => {
          const key = lang + '\u0000' + s;
          i18nPending.delete(key);
          const tr = ok && translations && translations[i];
          if (tr && tr !== s) i18nSessionMap.get(lang).set(s, tr);
          else i18nFailed.add(key);  
        });
      };
      fetch(`http://127.0.0.1:${state.serverPort}/api/i18n-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: lang, texts }),
        signal: AbortSignal.timeout(15000)
      }).then(r => r.json())
        .then(data => finish(!!(data && data.success), data && data.translations))
        .catch(() => finish(false, null));
    }
  }

  const i18nLoadedDiskLangs = new Set();
  function t(str) {
    if (!str || typeof str !== 'string') return str;
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    if (lang === 'en') return str;
    if (typeof BUILTIN_UI_DICT !== 'undefined' && BUILTIN_UI_DICT[lang] && BUILTIN_UI_DICT[lang][str]) {
      return BUILTIN_UI_DICT[lang][str];
    }
    if (typeof i18nSessionMap !== 'undefined') {
      if (!i18nLoadedDiskLangs.has(lang)) {
        i18nLoadedDiskLangs.add(lang);
        try {
          const stored = JSON.parse(localStorage.getItem('ailu_i18n_' + lang) || '{}');
          if (stored && typeof stored === 'object') {
            if (!i18nSessionMap.has(lang)) i18nSessionMap.set(lang, new Map());
            const dict = i18nSessionMap.get(lang);
            for (const [k, v] of Object.entries(stored)) {
              if (v && typeof v === 'string' && !/https?:\/\/|linux\.do/i.test(v) && !dict.has(k)) {
                dict.set(k, v);
              }
            }
          }
        } catch (_) {}
      }
      if (i18nSessionMap.has(str) && typeof i18nSessionMap.get(str) === 'string') {
        return i18nSessionMap.get(str);
      }
      const langMap = i18nSessionMap.get(lang);
      if (langMap && typeof langMap.has === 'function' && langMap.has(str)) {
        return langMap.get(str);
      }
    }
    if (str === 'Plays') return '▶';
    return str;
  }
  window.t = t;

  function tSet(el, str) {
    if (!el) return;
    el.textContent = t(str);
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    if (lang === 'en') return;
    const dict = i18nSessionMap.get(lang);
    if (dict && dict.has(str)) return;
    setTimeout(() => {
      const d = i18nSessionMap.get(lang);
      if (d && d.has(str) && el.isConnected) el.textContent = d.get(str);
    }, 1500);
  }

  const showToast = window.showToast;
  const removeToastRow = window.removeToastRow;

  if (localStorage.getItem('ailu_scale_rebased_v2') !== '1') {
    localStorage.setItem('ailu_scale_rebased_v2', '1');
    if (localStorage.getItem('devsize_ui_scale') === '90') {
      localStorage.removeItem('devsize_ui_scale');
    }
    if (localStorage.getItem('ailu_font_scale') === '95') {
      localStorage.removeItem('ailu_font_scale');
    }
  }

  if (localStorage.getItem('ailu_defaults_v44_applied') !== '1') {
    localStorage.setItem('ailu_defaults_v44_applied', '1');
    if (!localStorage.getItem('ailu_platform') || localStorage.getItem('ailu_platform') === 'youtube') {
      localStorage.setItem('ailu_platform', 'ytmusic');
    }
    if (!localStorage.getItem('ailu_ui_alpha') || localStorage.getItem('ailu_ui_alpha') === '20') {
      localStorage.setItem('ailu_ui_alpha', '50');
    }
    if (localStorage.getItem('ailu_adv_cover_bg') === null) {
      localStorage.setItem('ailu_adv_cover_bg', 'true');
    }
    if (localStorage.getItem('ailu_adv_track_banners') === null) {
      localStorage.setItem('ailu_adv_track_banners', 'false');
    }
    if (localStorage.getItem('ailu_bar_wave') === null) {
      localStorage.setItem('ailu_bar_wave', '0');
    }
    if (!localStorage.getItem('ailu_theme_accent') || localStorage.getItem('ailu_theme_accent') === '#6750A4') {
      localStorage.setItem('ailu_theme_accent', '#F48FB1');
      if (!localStorage.getItem('ailu_theme_intensity') || localStorage.getItem('ailu_theme_intensity') === '0') {
        localStorage.setItem('ailu_theme_intensity', '50');
      }
      if (!localStorage.getItem('ailu_theme_brightness') || localStorage.getItem('ailu_theme_brightness') === '0') {
        localStorage.setItem('ailu_theme_brightness', '50');
      }
    }
    if (!localStorage.getItem('devsize_ui_scale') || localStorage.getItem('devsize_ui_scale') === '100') {
      localStorage.setItem('devsize_ui_scale', '105');
    }
  }

  if (localStorage.getItem('ailu_defaults_v44_hue246') !== '1') {
    localStorage.setItem('ailu_defaults_v44_hue246', '1');
    localStorage.setItem('ailu_theme_accent', '#F48FB1');
    localStorage.setItem('ailu_theme_brightness', '20');
    localStorage.setItem('ailu_theme_intensity', '50');
  }

  if (localStorage.getItem('ailu_np_banners_off_v2') !== '1') {
    localStorage.setItem('ailu_np_banners_off_v2', '1');
    localStorage.setItem('ailu_adv_track_banners', 'false');
  }

  const savedScale = parseFloat(localStorage.getItem('devsize_ui_scale') || '105');
  applyScale(savedScale);

  function applyScale(scalePercent) {
    const factor = (scalePercent / 100) * 0.90;
    document.documentElement.style.setProperty('--app-scale', factor.toString());
    if (window.electronAPI && window.electronAPI.setZoomFactor) {
      window.electronAPI.setZoomFactor(factor);
    } else {
      document.body.style.zoom = factor;
    }
  }

  window.addEventListener('scroll', () => {
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
  }, { passive: true });

  function openModal(elModal) {
    if (!elModal) return;
    if (elModal._closeTimer) { clearTimeout(elModal._closeTimer); elModal._closeTimer = null; }
    elModal.setAttribute('role', 'dialog');
    elModal.setAttribute('aria-modal', 'true');
    elModal.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        elModal.classList.add('visible');
      });
    });
    if (elModal.id === 'audio-settings-modal' || elModal.id === 'audio-editor' || elModal.classList.contains('audio-settings-modal')) {
      if (typeof syncAudioEditorObserverState === 'function') syncAudioEditorObserverState();
    }
  }

  let closingSyncModal = false;
  function closeModal(elModal) {
    if (!elModal) return;
    if (elModal.id === 'tools-install-modal' && (!state || !state.toolsReady)) return;
    if (typeof el !== 'undefined' && el && elModal === el.syncModeOverlay) {
      if (!closingSyncModal && syncState && syncState.active) {
        closingSyncModal = true;
        try {
          closeSyncMode();
        } finally {
          closingSyncModal = false;
        }
      }
    }
    elModal.classList.remove('visible');
    if (elModal._closeTimer) clearTimeout(elModal._closeTimer);
    elModal._closeTimer = setTimeout(() => {
      elModal._closeTimer = null;
      elModal.classList.add('hidden');
      if (elModal.id === 'audio-settings-modal' || elModal.id === 'audio-editor' || elModal.classList.contains('audio-settings-modal')) {
        if (typeof syncAudioEditorObserverState === 'function') syncAudioEditorObserverState();
      }
    }, 200);
    if (elModal.id === 'audio-settings-modal' || elModal.id === 'audio-editor' || elModal.classList.contains('audio-settings-modal')) {
      if (typeof syncAudioEditorObserverState === 'function') syncAudioEditorObserverState();
    }
  }

  const defaultPresets = [
    { id: 'p_default', name: 'Default', settings: { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 0, distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
    { id: 'p_ailu_signature', name: 'Ailu Signature Clarity', settings: { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 8, distortion: 0, volume: 1.05, echo: 0, eq: { low: 2, mid: 1, high: 3 }, eqBands: [2, 1, 0, 1, 2, 2, 3, 2, 3, 4] } },
    { id: 'p_sub_bass', name: 'Sub-Bass Bloom', settings: { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 0, distortion: 0, volume: 1.0, echo: 0, eq: { low: 5, mid: 0, high: 1 }, eqBands: [6, 5, 3, 1, 0, 0, 0, 1, 2, 2] } },
    { id: 'p_spatial_air', name: 'Acoustic & Spatial Air', settings: { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 16, distortion: 0, volume: 1.0, echo: 5, eq: { low: 1, mid: 2, high: 4 }, eqBands: [1, 0, 0, 1, 2, 3, 4, 5, 5, 6] } },
    { id: 'p_warm_vinyl', name: 'Warm Tape & Vinyl', settings: { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 12, distortion: 4, volume: 1.0, echo: 0, eq: { low: 3, mid: 1, high: -2 }, eqBands: [3, 3, 2, 1, 0, -1, -2, -2, -3, -4] } },
    { id: 'p_speedup', name: 'Speed up (orig pitch)', settings: { speed: 1.35, speedPitch: 1.0, pitch: 0, reverb: 0, distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
    { id: 'p_speedup_pitch', name: 'Speed up', settings: { speed: 1.0, speedPitch: 1.30, pitch: 0, reverb: 0, distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
    { id: 'p_slowed', name: 'Slowed + reverb', settings: { speed: 1.0, speedPitch: 0.82, pitch: 0, reverb: 65, distortion: 0, volume: 1.0, echo: 15, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
    { id: 'p_nightcore', name: 'Nightcore', settings: { speed: 1.0, speedPitch: 1.25, pitch: 0, reverb: 20, distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
    { id: 'p_distortion', name: 'Distortion', settings: { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 0, distortion: 75, volume: 1.25, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } }
  ];

  const defaultVfx = {
    ambientGlow: true,
    bassPulse: false,
    vinylSpin: false,
    soundwaveRings: false,
    borderGlow: false,
    particles: false,
    backdropBlur: false,
    crt: false,
    grain: false,
    lyricsSpotlight: false
  };

  function normalizePreset(p) {
    if (!p) return null;
    const s = p.settings || p.values || {};
    const eq = s.eq || {};
    return {
      id: p.id,
      name: p.name || 'preset',
      settings: {
        speed: typeof s.speed === 'number' ? s.speed : 1.0,
        speedPitch: typeof s.speedPitch === 'number' ? s.speedPitch : 1.0,
        pitch: typeof s.pitch === 'number' ? s.pitch : (typeof s.pitchSemitones === 'number' ? s.pitchSemitones : 0),
                          reverb: typeof s.reverb === 'number' ? s.reverb : 0,
                          distortion: typeof s.distortion === 'number' ? s.distortion : 0,
                          volume: typeof s.volume === 'number' ? s.volume : (typeof s.gain === 'number' ? s.gain : 1.0),
                          echo: typeof s.echo === 'number' ? s.echo : 0,
                          eq: {
                            low: typeof eq.low === 'number' ? eq.low : 0,
                            mid: typeof eq.mid === 'number' ? eq.mid : 0,
                            high: typeof eq.high === 'number' ? eq.high : 0
                          },
                          eqBands: Array.isArray(s.eqBands) && s.eqBands.length === 10 ? s.eqBands.map(v => typeof v === 'number' ? v : 0) : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      }
    };
  }

  function safeJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function safeArray(key) {
    const value = safeJson(key, []);
    return Array.isArray(value) ? value : [];
  }

  const rawCustomPresets = safeArray('devsize_custom_presets');
  const normalizedCustomPresets = rawCustomPresets.map(normalizePreset).filter(Boolean);

  const savedVolumeRaw = parseFloat(localStorage.getItem('ailu_volume'));
  const savedVolume = Number.isFinite(savedVolumeRaw) ? Math.max(0, Math.min(1, savedVolumeRaw)) : 0.85;

  const DEFAULT_AUDIO_SETTINGS = { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 0, distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
  const DEFAULT_HQ_SETTINGS = { engine: 'hqmusic-3', preset: 'studio', vocal: 0, air: 0, bass: 0 };
  let soundPersistenceEnabled = localStorage.getItem('ailu_persist_sound_settings') === '1';

  function loadSoundSettings() {
    if (!soundPersistenceEnabled) {
      return {
        audioSettings: { ...DEFAULT_AUDIO_SETTINGS, eq: { ...DEFAULT_AUDIO_SETTINGS.eq }, eqBands: [...DEFAULT_AUDIO_SETTINGS.eqBands] },
        hqEnabled: false,
        hqSettings: { ...DEFAULT_HQ_SETTINGS }
      };
    }
    const savedAudio = safeJson('ailu_audio_settings', null);
    const savedHq = safeJson('ailu_hq_settings', null);
    const audioObj = savedAudio && typeof savedAudio === 'object' ? savedAudio : {};
    const hqObj = savedHq && typeof savedHq === 'object' ? savedHq : {};
    return {
      audioSettings: {
        ...DEFAULT_AUDIO_SETTINGS,
        ...audioObj,
        eq: { ...DEFAULT_AUDIO_SETTINGS.eq, ...(audioObj.eq && typeof audioObj.eq === 'object' ? audioObj.eq : {}) },
        eqBands: Array.isArray(audioObj.eqBands) && audioObj.eqBands.length === 10 ? audioObj.eqBands.map(v => typeof v === 'number' ? v : 0) : [...DEFAULT_AUDIO_SETTINGS.eqBands]
      },
      hqEnabled: localStorage.getItem('ailu_hq_enabled') === '1',
      hqSettings: { ...DEFAULT_HQ_SETTINGS, ...hqObj }
    };
  }

  const savedSound = loadSoundSettings();

  const SF_FONT_STACK = `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", sans-serif`;

  function ensureSfFontLoaded() {
    if (!document.getElementById('font-sf-pro')) {
      const link = document.createElement('link');
      link.id = 'font-sf-pro';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.cdnfonts.com/css/sf-pro-display';
      document.head.appendChild(link);
    }
  }

  function ensureInterFontLoaded() {
    if (!document.getElementById('font-inter')) {
      const link = document.createElement('link');
      link.id = 'font-inter';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap';
      document.head.appendChild(link);
    }
  }

  function applyFont(font) {
    const f = (typeof font === 'string' && font) ? font : (localStorage.getItem('ailu_font') || 'sf');
    if (typeof state !== 'undefined' && state) {
      state.ailuFont = f;
    }
    if (f === 'inter') {
      ensureInterFontLoaded();
      document.documentElement.style.setProperty('--font-family', "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif");
    } else if (f === 'sf') {
      ensureSfFontLoaded();
      document.documentElement.style.setProperty('--font-family', SF_FONT_STACK);
    } else if (f === 'system') {
      document.documentElement.style.setProperty('--font-family', 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
    } else {
      document.documentElement.style.removeProperty('--font-family');
    }
    const fontOptGoogle = document.getElementById('font-opt-google');
    const fontOptSf = document.getElementById('font-opt-sf');
    const fontOptSystem = document.getElementById('font-opt-system');
    const fontOptInter = document.getElementById('font-opt-inter');
    if (fontOptGoogle) fontOptGoogle.classList.toggle('active', f === 'google');
    if (fontOptSf) fontOptSf.classList.toggle('active', f === 'sf');
    if (fontOptSystem) fontOptSystem.classList.toggle('active', f === 'system');
    if (fontOptInter) fontOptInter.classList.toggle('active', f === 'inter');
  }

  Object.assign(state, {
    selectedTracks: new Map(),
    lastClickedTrackRow: null,
    platform: localStorage.getItem('ailu_platform') || 'ytmusic',
    currentView: 'discover',
    previousView: 'discover',
    currentPlaylistId: null,
    currentArtistData: null,
    searchQuery: '',
    searchResults: [],
    queue: [],
    queueIndex: -1,
    queueHistory: [],
    currentTrack: null,
    currentTrackContext: null,
    currentTrackIndexInContext: -1,
    isPlaying: false,
    toolsReady: false,
    isMuted: localStorage.getItem('ailu_muted') === '1',
    volume: savedVolume,
    isRepeat: localStorage.getItem('ailu_repeat') === '1',
    isShuffle: localStorage.getItem('ailu_shuffle') === '1',
    isAutoRemix: false,
    myWaveActive: false,
    isRadioQueue: false,
    _waveReplenishBusy: false,
    vibeTracks: (Array.isArray(state.vibeTracks) && state.vibeTracks.length > 0) ? state.vibeTracks : [],
    _isNaturalEnding: false,
    _skipRecordedFor: null,
    isRightPanelOpen: true,
    lyricsMode: 'word',
    uiScale: savedScale,
    activePresetId: soundPersistenceEnabled ? (localStorage.getItem('ailu_active_preset') || 'p_default') : 'p_default',
    themeMode: ['light', 'dark', 'auto'].includes(localStorage.getItem('ailu_theme_mode')) ? localStorage.getItem('ailu_theme_mode') : 'dark',
    paletteStyle: localStorage.getItem('ailu_palette_style') || 'classic',
    meshBrightness: parseInt(localStorage.getItem('ailu_mesh_brightness') || '100', 10),
    themeAccent: localStorage.getItem('ailu_theme_accent') || '#F48FB1',
    themeIntensity: parseInt(localStorage.getItem('ailu_theme_intensity') || '50', 10),
    themeBrightness: parseInt(localStorage.getItem('ailu_theme_brightness') || '20', 10),
    monoBrightness: parseInt(localStorage.getItem('ailu_theme_mono_brightness') || '100', 10),
    trEnabled: localStorage.getItem('ailu_tr_enabled') === 'true',
    trLang: localStorage.getItem('ailu_tr_lang') || 'en',
    lyricsTranslationLang: localStorage.getItem('ailu_tr_lang') || 'en',
    trAuto: localStorage.getItem('ailu_tr_auto') === 'true',
    trActive: false,
    currentTranslations: null,
    isTvKaraokeOpen: false,
    tvkFg: '#ffffff',
                          audioSettings: savedSound.audioSettings,
                          hqEnabled: savedSound.hqEnabled,
                          hqSettings: savedSound.hqSettings,
                          vfx: { ...defaultVfx, ...safeJson('devsize_vfx', {}), bassPulse: false, particles: false, soundwaveRings: false, borderGlow: false, backdropBlur: false, crt: false, grain: false, lyricsSpotlight: false },
                          favorites: safeArray('devsize_favorites'),
                          history: safeArray('devsize_history'),
                          playlists: safeArray('devsize_playlists'),
                          customPresets: normalizedCustomPresets,
                          localTracks: (safeArray('ailu_local_tracks').length > 0 ? safeArray('ailu_local_tracks') : safeArray('devsize_local_tracks')).filter(t => {
                            const b = safeJson('ailu_removed_local_paths', []);
                            const p = String(t?.path || t?.filePath || t?.url || '');
                            const id = String(t?.id || '');
                            return (!p || !b.includes(p)) && (!id || !b.includes(id));
                          }),
                          localFiles: (safeArray('ailu_local_files').length > 0 ? safeArray('ailu_local_files') : safeArray('devsize_local_files')).filter(t => {
                            const b = safeJson('ailu_removed_local_paths', []);
                            const p = String(t?.path || t?.filePath || t?.url || '');
                            const id = String(t?.id || '');
                            return (!p || !b.includes(p)) && (!id || !b.includes(id));
                          }),
                          syncedLyrics: [],
                          glitchTimes: [],
                          lastGlitchedIndex: -1,
                          isGlitching: false,
                          isWindowVisible: true,
                          loadToken: 0,
                          isLoadingLyrics: false,
                          lyricsLoaded: false,
                          audioDurationStale: false,
                          currentAbortController: null,
                          presetToRenameId: null,
                          serverPort: 38472,
                          discordRpcEnabled: safeJson('devsize_discord_rpc', true),
                          lastBroadcastStateKey: null,
                          syncTimeout: null,
                          scrubberDragTargetTime: undefined,
                          ailuFont: localStorage.getItem('ailu_font') || 'sf'
  });

  function migrateAddedAt() {
    let favChanged = false;
    if (Array.isArray(state.favorites)) {
      for (const f of state.favorites) {
        if (repairTikTokTrack(f)) favChanged = true;
      }
    }
    const favorites = backfillAddedAt(state.favorites, true);
    if (favChanged || favorites !== state.favorites) {
      state.favorites = favorites;
      localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
    }
    let playlistsChanged = false;
    for (const pl of state.playlists) {
      if (!pl || !Array.isArray(pl.tracks)) continue;
      for (const pt of pl.tracks) {
        if (repairTikTokTrack(pt)) playlistsChanged = true;
      }
      const tracks = backfillAddedAt(pl.tracks, false);
      if (tracks !== pl.tracks) {
        pl.tracks = tracks;
        playlistsChanged = true;
      }
    }
    if (playlistsChanged) localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
  }

  migrateAddedAt();

  applyFont(state.ailuFont);

  const cachedTrackIds = new Set();
  window.cachedTrackIds = cachedTrackIds;

  async function refreshCachedTrackIds() {
    try {
      const port = (state && state.serverPort) || 38472;
      const res = await fetch(`http://127.0.0.1:${port}/api/offline-library`);
      const data = await res.json();
      if (data && data.success && Array.isArray(data.tracks)) {
        for (const t of data.tracks) {
          if (t.cleanId) cachedTrackIds.add(t.cleanId);
          if (t.id) {
            const cid = typeof cleanTrackId === 'function' ? cleanTrackId(t.id) : String(t.id).replace(/[^a-zA-Z0-9_-]/g, '_');
            cachedTrackIds.add(cid);
            cachedTrackIds.add(t.id);
          }
        }
      }
    } catch (_) {}
  }
  window.refreshCachedTrackIds = refreshCachedTrackIds;

  function isTrackLocallyCached(t) {
    if (!t) return false;
    if (t.isCached || (typeof isStaticTikTokTrack === 'function' && isStaticTikTokTrack(t))) return true;
    const cid = typeof cleanTrackId === 'function' ? cleanTrackId(t.id) : String(t.id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    if (cid && cachedTrackIds.has(cid)) return true;
    if (t.id && cachedTrackIds.has(t.id)) return true;
    return false;
  }
  window.isTrackLocallyCached = isTrackLocallyCached;

  if (window.electronAPI && window.electronAPI.getServerPort) {
    try {
      state.serverPort = await window.electronAPI.getServerPort();
      refreshCachedTrackIds();
    } catch (e) {
      console.warn('Failed to get server port:', e);
    }
  } else {
    refreshCachedTrackIds();
  }

  checkToolsStatus(true);

  if (window.electronAPI && window.electronAPI.discordRpcSetEnabled) {
    window.electronAPI.discordRpcSetEnabled(state.discordRpcEnabled);
  }

  function sendDiscordRpcUpdate(track, isPlaying) {
    if (!window.electronAPI || !window.electronAPI.discordRpcUpdate) return;
    if (!track || !isPlaying) {
      if (window.electronAPI.discordRpcClear) window.electronAPI.discordRpcClear();
      return;
    }
    track.artist = stripYoutubeTopic(track.artist);
    applyTrackRenames(track);
    const customArt = typeof getTrackArt === 'function' ? getTrackArt(track) : null;
    const isHttpUrl = (u) => typeof u === 'string' && (u.startsWith('http://') || u.startsWith('https://')) && !u.includes('127.0.0.1');
    let rpcThumb = '';
    if (customArt && isHttpUrl(customArt.cover)) rpcThumb = customArt.cover;
    else if (isHttpUrl(track.thumbnail)) rpcThumb = track.thumbnail;
    else if (isHttpUrl(track.cover)) rpcThumb = track.cover;
    const shareUrl = buildAiluShareUrl(track, '', '', 500);
    const curSec = (el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0;
    window.electronAPI.discordRpcUpdate({
      title: track.title || 'Unknown Track',
      artist: track.artist || 'Unknown Artist',
      artistInStatus: localStorage.getItem('ailu_discord_artist_status') !== '0',
      duration: track.duration || 0,
      thumbnail: rpcThumb,
      url: shareUrl,
      platform: track.platform || state.platform,
      startTimestamp: Math.floor(Date.now() / 1000 - curSec)
    });
  }

  function sendStateToServer(currentWordText = '', wordIndex = -1, lineIndex = -1) {
    if (!state.currentTrack) return;
    fetch(`http://127.0.0.1:${state.serverPort}/api/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: state.currentTrack.title,
        artist: state.currentTrack.artist,
        isPlaying: state.isPlaying,
        word: currentWordText,
        wordIndex: wordIndex,
        lineIndex: lineIndex
      })
    }).catch(() => {});
  }

  let lastSendStateTime = 0;
  let pendingSendStateArgs = null;
  let sendStateTimer = null;
  function throttledSendStateToServer(wordText = '', wordIdx = -1, lineIdx = -1) {
    const now = performance.now();
    if (now - lastSendStateTime > 350) {
      lastSendStateTime = now;
      sendStateToServer(wordText, wordIdx, lineIdx);
    } else {
      pendingSendStateArgs = [wordText, wordIdx, lineIdx];
      if (!sendStateTimer) {
        sendStateTimer = setTimeout(() => {
          sendStateTimer = null;
          lastSendStateTime = performance.now();
          if (pendingSendStateArgs) {
            sendStateToServer(...pendingSendStateArgs);
            pendingSendStateArgs = null;
          }
        }, 350);
      }
    }
  }

  function getMediaArtwork(thumb) {
    if (!thumb || typeof thumb !== 'string') return [];
    let trimmed = thumb.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(trimmed)) {
      trimmed = 'file://' + (trimmed.startsWith('/') ? '' : '/') + trimmed.replace(/\\/g, '/');
    }
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('file://') && !trimmed.startsWith('data:')) {
      return [];
    }
    let type = 'image/jpeg';
    if (trimmed.startsWith('data:image/png') || /\.png(\?|$)/i.test(trimmed)) type = 'image/png';
    else if (trimmed.startsWith('data:image/webp') || /\.webp(\?|$)/i.test(trimmed)) type = 'image/webp';
    else if (trimmed.startsWith('data:image/gif') || /\.gif(\?|$)/i.test(trimmed)) type = 'image/gif';
    return [
      { src: trimmed, sizes: '256x256', type },
      { src: trimmed, sizes: '512x512', type }
    ];
  }

  function updateMediaPositionState() {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    try {
      const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
      let duration = (audio && Number.isFinite(audio.duration) && audio.duration > 0)
        ? audio.duration
        : (state.currentTrack && Number.isFinite(state.currentTrack.duration) && state.currentTrack.duration > 0 ? state.currentTrack.duration : 0);
      let position = (audio && Number.isFinite(audio.currentTime) && audio.currentTime >= 0) ? audio.currentTime : 0;
      let playbackRate = (audio && Number.isFinite(audio.playbackRate) && audio.playbackRate > 0) ? audio.playbackRate : 1.0;
      if (duration > 0) {
        if (position > duration) position = duration;
        navigator.mediaSession.setPositionState({
          duration,
          playbackRate,
          position
        });
      } else {
        navigator.mediaSession.setPositionState();
      }
    } catch (_) {}
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator)) return;
    const current = track || state.currentTrack;
    if (current) {
      const rawTitle = (typeof current.title === 'string' ? current.title.trim() : '');
      const rawArtist = (typeof current.artist === 'string' ? current.artist.trim() : '');
      const title = rawTitle || 'Unknown track';
      const artist = rawArtist || 'Unknown artist';
      const album = current.album || 'Ailu';
      const thumb = (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(current) : '') || current.thumbnail || current.cover || '';
      const artwork = getMediaArtwork(thumb);
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album,
        artwork
      });
      updateMediaPositionState();
    } else {
      navigator.mediaSession.metadata = null;
    }
    navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
  }

  const MEDIA_GROUP = { toggle: 'pp', play: 'pp', pause: 'pp', next: 'next', prev: 'prev', stop: 'stop' };
  let lastMedia = { g: '', t: 0 };
  let hasNotifiedMediaKeysActive = false;
  function handleMediaCommand(cmd, src) {
    const g = MEDIA_GROUP[cmd];
    if (!g) return;
    const now = performance.now();
    if (lastMedia.g === g && now - lastMedia.t < 350) return;
    lastMedia = { g, t: now };
    if (cmd === 'toggle') togglePlayPause();
    else if (cmd === 'play') { if (!state.isPlaying) playSmooth(); }
    else if (cmd === 'pause') { if (state.isPlaying) pauseSmooth(); }
    else if (cmd === 'next') playNext();
    else if (cmd === 'prev') playPrev();
    else if (cmd === 'stop') { if (state.isPlaying) pauseSmooth(); }
  }

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => handleMediaCommand('play', 'session'));
      navigator.mediaSession.setActionHandler('pause', () => handleMediaCommand('pause', 'session'));
      navigator.mediaSession.setActionHandler('previoustrack', () => handleMediaCommand('prev', 'session'));
      navigator.mediaSession.setActionHandler('nexttrack', () => handleMediaCommand('next', 'session'));
      navigator.mediaSession.setActionHandler('stop', () => handleMediaCommand('stop', 'session'));
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = (details && details.seekOffset) || 10;
        const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
        if (audio) {
          audio.currentTime = Math.max(0, (audio.currentTime || 0) - offset);
          if (typeof updateSyncedLyricsHighlight === 'function') {
            updateSyncedLyricsHighlight(audio.currentTime);
          }
          updateMediaPositionState();
        }
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = (details && details.seekOffset) || 10;
        const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
        if (audio) {
          const maxDur = (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) ? audio.duration : Infinity;
          audio.currentTime = Math.min(maxDur, (audio.currentTime || 0) + offset);
          if (typeof updateSyncedLyricsHighlight === 'function') {
            updateSyncedLyricsHighlight(audio.currentTime);
          }
          updateMediaPositionState();
        }
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && details.seekTime !== null) {
          const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
          if (audio) audio.currentTime = details.seekTime;
          if (typeof updateSyncedLyricsHighlight === 'function') {
            updateSyncedLyricsHighlight(details.seekTime);
          }
          updateMediaPositionState();
        }
      });
    } catch (_) {}
  }

  // M3 Palette & color math extracted to m3-palette.js

  function extractDominantColor(imgSrc) {
    return new Promise((resolve) => {
      if (!imgSrc) return resolve('#6750A4');
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = 10;
        canvas.height = 10;
        ctx.drawImage(img, 0, 0, 10, 10);
        const data = ctx.getImageData(0, 0, 10, 10).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i]; g += data[i+1]; b += data[i+2];
        }
