import { app } from '../../runtime/app-context.js';

// Module-private state
let DEFAULT_AUDIO_SETTINGS;
let DEFAULT_HQ_SETTINGS;
let MEDIA_GROUP;
let closingSyncModal;
let i18nFailed;
let i18nLoadedDiskLangs;
let i18nPending;
let i18nQueue;
let i18nTimer;
let lastMedia;
let lastSendStateTime;
let pendingSendStateArgs;
let sendStateTimer;

function closeSbInlinePresets() {
    const sheet = document.getElementById('sb-inline-presets-sheet');
    if (sheet) sheet.classList.remove('open');
    const btn = document.getElementById('btn-sb-presets');
    if (btn) btn.classList.remove('active');
  }

function i18nFlush() {
    i18nTimer = null;
    const queued = i18nQueue;
    i18nQueue = new Map();
    for (const [lang, set] of queued) {
      const texts = [...set];
      const finish = (ok, translations) => {
        if (!app.vars.i18nSessionMap.has(lang)) app.vars.i18nSessionMap.set(lang, new Map());
        texts.forEach((s, i) => {
          const key = lang + '\u0000' + s;
          i18nPending.delete(key);
          const tr = ok && translations && translations[i];
          if (tr && tr !== s) app.vars.i18nSessionMap.get(lang).set(s, tr);
          else i18nFailed.add(key);  
        });
      };
      fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/i18n-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: lang, texts }),
        signal: AbortSignal.timeout(15000)
      }).then(r => r.json())
        .then(data => finish(!!(data && data.success), data && data.translations))
        .catch(() => finish(false, null));
    }
  }

function t(str) {
    if (!str || typeof str !== 'string') return str;
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    if (lang === 'en') return str;
    if (typeof app.vars.BUILTIN_UI_DICT !== 'undefined' && app.vars.BUILTIN_UI_DICT[lang] && app.vars.BUILTIN_UI_DICT[lang][str]) {
      return app.vars.BUILTIN_UI_DICT[lang][str];
    }
    if (typeof app.vars.i18nSessionMap !== 'undefined') {
      if (!i18nLoadedDiskLangs.has(lang)) {
        i18nLoadedDiskLangs.add(lang);
        try {
          const stored = JSON.parse(localStorage.getItem('ailu_i18n_' + lang) || '{}');
          if (stored && typeof stored === 'object') {
            if (!app.vars.i18nSessionMap.has(lang)) app.vars.i18nSessionMap.set(lang, new Map());
            const dict = app.vars.i18nSessionMap.get(lang);
            for (const [k, v] of Object.entries(stored)) {
              if (v && typeof v === 'string' && !/https?:\/\/|linux\.do/i.test(v) && !dict.has(k)) {
                dict.set(k, v);
              }
            }
          }
        } catch (_) {}
      }
      if (app.vars.i18nSessionMap.has(str) && typeof app.vars.i18nSessionMap.get(str) === 'string') {
        return app.vars.i18nSessionMap.get(str);
      }
      const langMap = app.vars.i18nSessionMap.get(lang);
      if (langMap && typeof langMap.has === 'function' && langMap.has(str)) {
        return langMap.get(str);
      }
    }
    if (str === 'Plays') return '▶';
    return str;
  }

function tSet(el, str) {
    if (!el) return;
    el.textContent = t(str);
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    if (lang === 'en') return;
    const dict = app.vars.i18nSessionMap.get(lang);
    if (dict && dict.has(str)) return;
    setTimeout(() => {
      const d = app.vars.i18nSessionMap.get(lang);
      if (d && d.has(str) && el.isConnected) el.textContent = d.get(str);
    }, 1500);
  }

function applyScale(scalePercent) {
    const factor = (scalePercent / 100) * 0.90;
    document.documentElement.style.setProperty('--app-scale', factor.toString());
    if (window.electronAPI && window.electronAPI.setZoomFactor) {
      window.electronAPI.setZoomFactor(factor);
    } else {
      document.body.style.zoom = factor;
    }
  }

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
      if (typeof app.fn.syncAudioEditorObserverState === 'function') app.fn.syncAudioEditorObserverState();
    }
  }

function closeModal(elModal) {
    if (!elModal) return;
    if (elModal.id === 'tools-install-modal' && (!app.vars.state || !app.vars.state.toolsReady)) return;
    if (typeof app.vars.el !== 'undefined' && app.vars.el && elModal === app.vars.el.syncModeOverlay) {
      if (!closingSyncModal && app.vars.syncState && app.vars.syncState.active) {
        closingSyncModal = true;
        try {
          app.fn.closeSyncMode();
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
        if (typeof app.fn.syncAudioEditorObserverState === 'function') app.fn.syncAudioEditorObserverState();
      }
    }, 200);
    if (elModal.id === 'audio-settings-modal' || elModal.id === 'audio-editor' || elModal.classList.contains('audio-settings-modal')) {
      if (typeof app.fn.syncAudioEditorObserverState === 'function') app.fn.syncAudioEditorObserverState();
    }
  }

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

function loadSoundSettings() {
    if (!app.vars.soundPersistenceEnabled) {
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
    if (typeof app.vars.state !== 'undefined' && app.vars.state) {
      app.vars.state.ailuFont = f;
    }
    if (f === 'inter') {
      ensureInterFontLoaded();
      document.documentElement.style.setProperty('--font-family', "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif");
    } else if (f === 'sf') {
      ensureSfFontLoaded();
      document.documentElement.style.setProperty('--font-family', app.vars.SF_FONT_STACK);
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

function migrateAddedAt() {
    let favChanged = false;
    if (Array.isArray(app.vars.state.favorites)) {
      for (const f of app.vars.state.favorites) {
        if (app.vars.repairTikTokTrack(f)) favChanged = true;
      }
    }
    const favorites = backfillAddedAt(app.vars.state.favorites, true);
    if (favChanged || favorites !== app.vars.state.favorites) {
      app.vars.state.favorites = favorites;
      localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
    }
    let playlistsChanged = false;
    for (const pl of app.vars.state.playlists) {
      if (!pl || !Array.isArray(pl.tracks)) continue;
      for (const pt of pl.tracks) {
        if (app.vars.repairTikTokTrack(pt)) playlistsChanged = true;
      }
      const tracks = backfillAddedAt(pl.tracks, false);
      if (tracks !== pl.tracks) {
        pl.tracks = tracks;
        playlistsChanged = true;
      }
    }
    if (playlistsChanged) localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
  }

async function refreshCachedTrackIds() {
    try {
      const port = (app.vars.state && app.vars.state.serverPort) || 38472;
      const res = await fetch(`http://127.0.0.1:${port}/api/offline-library`);
      const data = await res.json();
      if (data && data.success && Array.isArray(data.tracks)) {
        for (const t of data.tracks) {
          if (t.cleanId) app.vars.cachedTrackIds.add(t.cleanId);
          if (t.id) {
            const cid = typeof app.vars.cleanTrackId === 'function' ? app.vars.cleanTrackId(t.id) : String(t.id).replace(/[^a-zA-Z0-9_-]/g, '_');
            app.vars.cachedTrackIds.add(cid);
            app.vars.cachedTrackIds.add(t.id);
          }
        }
      }
    } catch (_) {}
  }

function isTrackLocallyCached(t) {
    if (!t) return false;
    if (t.isCached || (typeof app.vars.isStaticTikTokTrack === 'function' && app.vars.isStaticTikTokTrack(t))) return true;
    const cid = typeof app.vars.cleanTrackId === 'function' ? app.vars.cleanTrackId(t.id) : String(t.id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    if (cid && app.vars.cachedTrackIds.has(cid)) return true;
    if (t.id && app.vars.cachedTrackIds.has(t.id)) return true;
    return false;
  }

function sendDiscordRpcUpdate(track, isPlaying) {
    if (!window.electronAPI || !window.electronAPI.discordRpcUpdate) return;
    if (!track || !isPlaying) {
      if (window.electronAPI.discordRpcClear) window.electronAPI.discordRpcClear();
      return;
    }
    track.artist = stripYoutubeTopic(track.artist);
    app.fn.applyTrackRenames(track);
    const customArt = typeof app.fn.getTrackArt === 'function' ? app.fn.getTrackArt(track) : null;
    const isHttpUrl = (u) => typeof u === 'string' && (u.startsWith('http://') || u.startsWith('https://')) && !u.includes('127.0.0.1');
    let rpcThumb = '';
    if (customArt && isHttpUrl(customArt.cover)) rpcThumb = customArt.cover;
    else if (isHttpUrl(track.thumbnail)) rpcThumb = track.thumbnail;
    else if (isHttpUrl(track.cover)) rpcThumb = track.cover;
    const shareUrl = app.fn.buildAiluShareUrl(track, '', '', 500);
    const curSec = (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0;
    window.electronAPI.discordRpcUpdate({
      title: track.title || 'Unknown Track',
      artist: track.artist || 'Unknown Artist',
      artistInStatus: localStorage.getItem('ailu_discord_artist_status') !== '0',
      duration: track.duration || 0,
      thumbnail: rpcThumb,
      url: shareUrl,
      platform: track.platform || app.vars.state.platform,
      startTimestamp: Math.floor(Date.now() / 1000 - curSec)
    });
  }

function sendStateToServer(currentWordText = '', wordIndex = -1, lineIndex = -1) {
    if (!app.vars.state.currentTrack) return;
    fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: app.vars.state.currentTrack.title,
        artist: app.vars.state.currentTrack.artist,
        isPlaying: app.vars.state.isPlaying,
        word: currentWordText,
        wordIndex: wordIndex,
        lineIndex: lineIndex
      })
    }).catch(() => {});
  }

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
      const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
      let duration = (audio && Number.isFinite(audio.duration) && audio.duration > 0)
        ? audio.duration
        : (app.vars.state.currentTrack && Number.isFinite(app.vars.state.currentTrack.duration) && app.vars.state.currentTrack.duration > 0 ? app.vars.state.currentTrack.duration : 0);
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
    const current = track || app.vars.state.currentTrack;
    if (current) {
      const rawTitle = (typeof current.title === 'string' ? current.title.trim() : '');
      const rawArtist = (typeof current.artist === 'string' ? current.artist.trim() : '');
      const title = rawTitle || 'Unknown track';
      const artist = rawArtist || 'Unknown artist';
      const album = current.album || 'Ailu';
      const thumb = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(current) : '') || current.thumbnail || current.cover || '';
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
    navigator.mediaSession.playbackState = app.vars.state.isPlaying ? 'playing' : 'paused';
  }

function handleMediaCommand(cmd, src) {
    const g = MEDIA_GROUP[cmd];
    if (!g) return;
    const now = performance.now();
    if (lastMedia.g === g && now - lastMedia.t < 350) return;
    lastMedia = { g, t: now };
    if (cmd === 'toggle') app.fn.togglePlayPause();
    else if (cmd === 'play') { if (!app.vars.state.isPlaying) app.fn.playSmooth(); }
    else if (cmd === 'pause') { if (app.vars.state.isPlaying) app.fn.pauseSmooth(); }
    else if (cmd === 'next') app.fn.playNext();
    else if (cmd === 'prev') app.fn.playPrev();
    else if (cmd === 'stop') { if (app.vars.state.isPlaying) app.fn.pauseSmooth(); }
  }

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

        const count = data.length / 4;
        r = Math.floor(r / count);
        g = Math.floor(g / count);
        b = Math.floor(b / count);
        const hex = '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
        resolve(hex);
      };
      img.onerror = () => resolve('#6750A4');
      img.src = imgSrc;
    });
  }

export function register() {
  app.fn.t = t;
  app.fn.tSet = tSet;
  app.fn.applyScale = applyScale;
  app.fn.openModal = openModal;
  app.fn.closeModal = closeModal;
  app.fn.normalizePreset = normalizePreset;
  app.fn.safeJson = safeJson;
  app.fn.safeArray = safeArray;
  app.fn.ensureSfFontLoaded = ensureSfFontLoaded;
  app.fn.applyFont = applyFont;
  app.fn.isTrackLocallyCached = isTrackLocallyCached;
  app.fn.sendDiscordRpcUpdate = sendDiscordRpcUpdate;
  app.fn.sendStateToServer = sendStateToServer;
  app.fn.throttledSendStateToServer = throttledSendStateToServer;
  app.fn.getMediaArtwork = getMediaArtwork;
  app.fn.updateMediaPositionState = updateMediaPositionState;
  app.fn.updateMediaSession = updateMediaSession;
  app.fn.handleMediaCommand = handleMediaCommand;
}

export async function init() {
  app.vars.currentSidebarLibFilter = 'playlists';
  app.vars.SIDEBAR_PINNED_TRACKS_KEY = 'ailu_sidebar_pinned_tracks';
  app.vars.SIDEBAR_LIBRARY_TRACKS_KEY = 'ailu_sidebar_library_tracks';
var PINNED_PLAYLISTS_KEY = 'ailu_pinned_playlists';
  app.vars.playlistRecsCache = new Map();
  app.vars.manualLyricsOffset = 0;
  app.vars.manualLyricsTargetOffset = 0;
  app.vars.wheelRafId = 0;
  app.vars.wheelReturnTimer = null;
  app.vars.cachedActiveGapEl = null;
  app.vars.cachedTvkScrubber = null;
  app.vars.cachedLyricsValidLines = null;
  app.vars.cachedLyricsRef = null;
  app.vars.swiftRot = 0;
  app.vars.swiftBars = null;
  app.vars.activeStreamRecovery = null;
  app.vars.state = { vibeTracks: [], _autoplayAnchorSeeds: [], _autoplayPool: [], isLoadingLyrics: false, lyricsLoaded: false };
  app.vars.myWaveCurrentTracks = [];
var maybeShowYtAuthSheet = async function() {};
window.maybeShowYtAuthSheet = maybeShowYtAuthSheet;
try { localStorage.removeItem('ailu_stats'); } catch (e) {}
const applyHomeCacheData = () => {
  const cachedVibe = HomeCache.get('home_vibe') || safeJson('ailu_my_wave_cache', null)?.tracks;
  if (cachedVibe && cachedVibe.length > 0 && (!app.vars.state.vibeTracks || app.vars.state.vibeTracks.length === 0)) {
    app.vars.state.vibeTracks = cachedVibe;
    app.vars.myWaveCurrentTracks = cachedVibe;
  }
  const cachedMixes = HomeCache.get('daily_mixes', 24 * 3600 * 1000) || safeJson('ailu_daily_mixes', null);
  if (cachedMixes && Array.isArray(cachedMixes.mixes) && cachedMixes.mixes.length > 0) {
    try {
      localStorage.setItem('ailu_daily_mixes', JSON.stringify(cachedMixes));
    } catch (_) {}
  }
};
applyHomeCacheData();
const homeCacheInitPromise = window.__ailuHomeCachePromise || HomeCache.init();
app.vars.homeCacheReadyPromise = Promise.resolve(homeCacheInitPromise).then(() => {
  applyHomeCacheData();
}).catch(() => {});
  app.vars.lyricsScrollRaf = 0;
  app.vars.gradientRaf = 0;
  app.vars.cacheRafId = 0;
  app.vars.cacheModal = null;
  app.vars.syncState = { active: false, canTap: false, track: null, lines: [], currentIndex: 0 };
  app.vars.isDraggingTvkSeek = false;
  app.vars.m3c = { canvas: null, ctx: null, img: new Image(), imgReady: false, from: 0, to: 0, start: 0, raf: 0, last: 0, phase: 0, hoverProgress: 0, isHovered: false, rotation: 0, rotRate: 0.25, targetRate: 0.25 };
  app.vars.escapeHtml = window.escapeHtml;
  app.vars.cleanTrackId = window.cleanTrackId;
  app.vars.isStaticTikTokTrack = window.isStaticTikTokTrack;
  app.vars.repairTikTokTrack = window.repairTikTokTrack;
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
  app.vars.i18nSessionMap = new Map();
  i18nPending = new Set();
  i18nFailed = new Set();
  i18nQueue = new Map();
  i18nTimer = null;
  i18nLoadedDiskLangs = new Set();
window.t = t;
  app.vars.showToast = window.showToast;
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
window.addEventListener('scroll', () => {
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
  }, { passive: true });
  closingSyncModal = false;
  app.vars.defaultPresets = [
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
  app.vars.defaultVfx = {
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
const rawCustomPresets = safeArray('devsize_custom_presets');
const normalizedCustomPresets = rawCustomPresets.map(normalizePreset).filter(Boolean);
const savedVolumeRaw = parseFloat(localStorage.getItem('ailu_volume'));
const savedVolume = Number.isFinite(savedVolumeRaw) ? Math.max(0, Math.min(1, savedVolumeRaw)) : 0.85;
  DEFAULT_AUDIO_SETTINGS = { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 0, distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
  DEFAULT_HQ_SETTINGS = { engine: 'hqmusic-3', preset: 'studio', vocal: 0, air: 0, bass: 0 };
  app.vars.soundPersistenceEnabled = localStorage.getItem('ailu_persist_sound_settings') === '1';
const savedSound = loadSoundSettings();
  app.vars.SF_FONT_STACK = `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", sans-serif`;
const removedLocalPathsArr = safeJson('ailu_removed_local_paths', []);
const removedLocalPathsSet = new Set(Array.isArray(removedLocalPathsArr) ? removedLocalPathsArr.map(String) : []);
const filterRemovedLocal = (arr) => {
  if (!arr.length || removedLocalPathsSet.size === 0) return arr;
  return arr.filter((t) => {
    const p = String(t?.path || t?.filePath || t?.url || '');
    const id = String(t?.id || '');
    return (!p || !removedLocalPathsSet.has(p)) && (!id || !removedLocalPathsSet.has(id));
  });
};
const rawLocalTracks = safeArray('ailu_local_tracks');
const rawLocalFiles = safeArray('ailu_local_files');
Object.assign(app.vars.state, {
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
    vibeTracks: (Array.isArray(app.vars.state.vibeTracks) && app.vars.state.vibeTracks.length > 0) ? app.vars.state.vibeTracks : [],
    _isNaturalEnding: false,
    _skipRecordedFor: null,
    isRightPanelOpen: true,
    lyricsMode: 'word',
    uiScale: savedScale,
    activePresetId: app.vars.soundPersistenceEnabled ? (localStorage.getItem('ailu_active_preset') || 'p_default') : 'p_default',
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
                          vfx: { ...app.vars.defaultVfx, ...safeJson('devsize_vfx', {}), bassPulse: false, particles: false, soundwaveRings: false, borderGlow: false, backdropBlur: false, crt: false, grain: false, lyricsSpotlight: false },
                          favorites: safeArray('devsize_favorites'),
                          history: safeArray('devsize_history'),
                          playlists: safeArray('devsize_playlists'),
                          customPresets: normalizedCustomPresets,
                          localTracks: filterRemovedLocal(rawLocalTracks.length > 0 ? rawLocalTracks : safeArray('devsize_local_tracks')),
                          localFiles: filterRemovedLocal(rawLocalFiles.length > 0 ? rawLocalFiles : safeArray('devsize_local_files')),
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
migrateAddedAt();
applyFont(app.vars.state.ailuFont);
  app.vars.cachedTrackIds = new Set();
window.cachedTrackIds = app.vars.cachedTrackIds;
window.refreshCachedTrackIds = refreshCachedTrackIds;
window.isTrackLocallyCached = isTrackLocallyCached;
if (window.electronAPI && window.electronAPI.getServerPort) {
    const portPromise = window.__ailuServerPortPromise || window.electronAPI.getServerPort();
    app.vars.serverPortPromise = Promise.resolve(portPromise).then((port) => {
      if (port) app.vars.state.serverPort = port;
      refreshCachedTrackIds();
      app.fn.checkToolsStatus(true);
      return app.vars.state.serverPort;
    }).catch((e) => {
      console.warn('Failed to get server port:', e);
      refreshCachedTrackIds();
      return app.vars.state.serverPort;
    });
  } else {
    refreshCachedTrackIds();
    app.fn.checkToolsStatus(true);
  }
if (window.electronAPI && window.electronAPI.discordRpcSetEnabled) {
    window.electronAPI.discordRpcSetEnabled(app.vars.state.discordRpcEnabled);
  }
  lastSendStateTime = 0;
  pendingSendStateArgs = null;
  sendStateTimer = null;
  MEDIA_GROUP = { toggle: 'pp', play: 'pp', pause: 'pp', next: 'next', prev: 'prev', stop: 'stop' };
  lastMedia = { g: '', t: 0 };
  app.vars.hasNotifiedMediaKeysActive = false;
if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => handleMediaCommand('play', 'session'));
      navigator.mediaSession.setActionHandler('pause', () => handleMediaCommand('pause', 'session'));
      navigator.mediaSession.setActionHandler('previoustrack', () => handleMediaCommand('prev', 'session'));
      navigator.mediaSession.setActionHandler('nexttrack', () => handleMediaCommand('next', 'session'));
      navigator.mediaSession.setActionHandler('stop', () => handleMediaCommand('stop', 'session'));
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = (details && details.seekOffset) || 10;
        const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
        if (audio) {
          audio.currentTime = Math.max(0, (audio.currentTime || 0) - offset);
          if (typeof app.fn.updateSyncedLyricsHighlight === 'function') {
            app.fn.updateSyncedLyricsHighlight(audio.currentTime);
          }
          updateMediaPositionState();
        }
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = (details && details.seekOffset) || 10;
        const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
        if (audio) {
          const maxDur = (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) ? audio.duration : Infinity;
          audio.currentTime = Math.min(maxDur, (audio.currentTime || 0) + offset);
          if (typeof app.fn.updateSyncedLyricsHighlight === 'function') {
            app.fn.updateSyncedLyricsHighlight(audio.currentTime);
          }
          updateMediaPositionState();
        }
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && details.seekTime !== null) {
          const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
          if (audio) audio.currentTime = details.seekTime;
          if (typeof app.fn.updateSyncedLyricsHighlight === 'function') {
            app.fn.updateSyncedLyricsHighlight(details.seekTime);
          }
          updateMediaPositionState();
        }
      });
    } catch (_) {}
  }
  app.vars.hasDrawnPausedFrame = false;
  app.vars.cachedPrimaryColor = '';
  app.vars.cachedDimColor = '';
  app.vars.cachedSurfaceColor = '';
  app.vars.animationFrameId = null;
  app.vars._tempColorCanvas = null;
  app.vars._tempColorCtx = null;
}
