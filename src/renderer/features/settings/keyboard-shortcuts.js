import { app } from '../../runtime/app-context.js';

// Module-private state
let CYR;
let badgeDiscordRpc;
let btnDiscordRpc;
let lastfmModal;

function isTextInput(target) {
    if (!target) return false;
    const tag = (target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target.isContentEditable;
  }

function adjustVolume(delta) {
    app.vars.state.volume = Math.max(0, Math.min(1, Math.round((app.vars.state.volume + delta) * 100) / 100));
    app.vars.state.isMuted = false;
    if (app.vars.el.volumeSlider) app.vars.el.volumeSlider.value = app.vars.state.volume;
    if (app.vars.el.volumeIcon) app.vars.el.volumeIcon.classList.remove('hidden');
    if (app.vars.el.volumeMutedIcon) app.vars.el.volumeMutedIcon.classList.add('hidden');
    app.fn.persistVolumeState();
    app.fn.applyAudioSettings();
  }

function saveCustomShortcuts() {
    try {
      localStorage.setItem('ailu_keyboard_shortcuts', JSON.stringify(app.vars.activeShortcuts));
    } catch (_) {}
  }

function formatShortcutBadge(binding) {
    if (!binding || !binding.code) return 'None';
    const parts = [];
    if (binding.ctrl) parts.push('Ctrl');
    if (binding.alt) parts.push('Alt');
    if (binding.shift) parts.push('Shift');
    let c = binding.code;
    if (c === 'Space') c = 'Space';
    else if (c === 'ArrowRight') c = '→';
    else if (c === 'ArrowLeft') c = '←';
    else if (c === 'ArrowUp') c = '↑';
    else if (c === 'ArrowDown') c = '↓';
    else if (c === 'Escape') c = 'Esc';
    else if (c.startsWith('Key')) c = c.slice(3);
    else if (c.startsWith('Digit')) c = c.slice(5);
    else if (c.startsWith('Numpad')) c = 'Num ' + c.slice(6);
    parts.push(c);
    return parts.join(' + ');
  }

function shortcutMatches(event, binding) {
    if (!binding || event.code !== binding.code) return false;
    return (event.ctrlKey || event.metaKey) === binding.ctrl &&
      event.shiftKey === binding.shift &&
      event.altKey === binding.alt;
  }

function runKeyboardShortcut(event) {
    if (isTextInput(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey) return false;
    if (isTextInput(event.target) && /^Arrow/.test(event.code) &&
        (event.ctrlKey || event.metaKey || event.shiftKey)) return false;
    if (document.querySelector('.modal-backdrop:not(.hidden):not(#sync-mode-overlay)')) return false;

    if (event.code === 'MediaPlayPause' || event.key === 'MediaPlayPause') {
      app.fn.togglePlayPause();
      return true;
    }
    if (event.code === 'MediaTrackNext' || event.key === 'MediaTrackNext') {
      app.fn.playNext();
      return true;
    }
    if (event.code === 'MediaTrackPrevious' || event.key === 'MediaTrackPrevious') {
      app.fn.playPrev();
      return true;
    }
    if (event.code === 'MediaStop' || event.key === 'MediaStop') {
      if (app.vars.state.isPlaying) app.fn.pauseSmooth();
      return true;
    }

    const isMod = event.ctrlKey || event.metaKey;
    if (isMod && (event.shiftKey || event.altKey)) {
      if (event.code === 'Space') { app.fn.togglePlayPause(); return true; }
      if (event.code === 'ArrowRight') { app.fn.playNext(); return true; }
      if (event.code === 'ArrowLeft') { app.fn.playPrev(); return true; }
      if (event.code === 'ArrowUp') {
        const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
        if (audio) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
        return true;
      }
      if (event.code === 'ArrowDown') {
        const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
        if (audio) audio.currentTime = Math.max(0, audio.currentTime - 5);
        return true;
      }
    }

    const action = Object.keys(app.vars.activeShortcuts).find(key => shortcutMatches(event, app.vars.activeShortcuts[key]));
    if (!action) return false;
    if (action === 'playPause') {
      if (app.vars.syncState && app.vars.syncState.active) {
        if (app.vars.syncState.currentIndex < app.vars.syncState.lines.length) {
          app.fn.handleSyncLineClick(app.vars.syncState.currentIndex);
        }
      } else {
        app.fn.togglePlayPause();
      }
    } else if (action === 'next') {
      app.fn.playNext();
    } else if (action === 'previous') {
      app.fn.playPrev();
    } else if (action === 'seekForward' && app.vars.el.nativeAudio) {
      app.vars.el.nativeAudio.currentTime = Math.min(app.vars.el.nativeAudio.duration || 0, app.vars.el.nativeAudio.currentTime + 5);
    } else if (action === 'seekBack' && app.vars.el.nativeAudio) {
      app.vars.el.nativeAudio.currentTime = Math.max(0, app.vars.el.nativeAudio.currentTime - 5);
    } else if (action === 'volumeUp') {
      adjustVolume(0.05);
    } else if (action === 'volumeDown') {
      adjustVolume(-0.05);
    } else if (action === 'mute') {
      if (app.vars.el.btnVolumeMute) app.vars.el.btnVolumeMute.click();
    } else if (action === 'shuffle') {
      if (typeof window.toggleShuffle === 'function') window.toggleShuffle();
    } else if (action === 'repeat') {
      if (typeof window.toggleRepeat === 'function') window.toggleRepeat();
    } else if (action === 'lyrics') {
      if (typeof app.fn.isLyricsFullscreenOnly === 'function' && app.fn.isLyricsFullscreenOnly()) {
        if (typeof app.fn.openTvKaraoke === 'function') app.fn.openTvKaraoke();
        else if (app.vars.el.btnPlaybarKaraoke) app.vars.el.btnPlaybarKaraoke.click();
      } else if (app.vars.el.btnToggleLyricsPanel) {
        app.vars.el.btnToggleLyricsPanel.click();
      }
    } else if (action === 'karaoke') {
      if (typeof app.fn.openTvKaraoke === 'function') app.fn.openTvKaraoke();
    } else if (action === 'miniPlayer') {
      if (typeof app.fn.toggleMiniWindow === 'function') app.fn.toggleMiniWindow();
    } else if (action === 'search') {
      if (typeof app.fn.switchView === 'function' && app.vars.state.currentView !== 'discover') app.fn.switchView('discover');
      if (app.vars.el.searchInput) {
        app.vars.el.searchInput.focus();
        app.vars.el.searchInput.select();
      }
    }
    return true;
  }

function syncDiscordRpcUI() {
    if (btnDiscordRpc) {
      btnDiscordRpc.classList.toggle('active', app.vars.state.discordRpcEnabled);
      
    }
    if (badgeDiscordRpc) {
      badgeDiscordRpc.textContent = app.vars.state.discordRpcEnabled ? 'on' : 'off';
    }
    const card = document.getElementById('card-discord-rpc');
    if (card) card.classList.toggle('enabled', app.vars.state.discordRpcEnabled);
  }

function closeLastFmModal() {
    if (lastfmModal) {
      if (typeof app.fn.closeModal === 'function') {
        app.fn.closeModal(lastfmModal);
      } else {
        lastfmModal.classList.remove('visible');
        lastfmModal.classList.add('hidden');
      }
    }
    if (app.vars.lastfmState.pollTimer) {
      clearInterval(app.vars.lastfmState.pollTimer);
      app.vars.lastfmState.pollTimer = null;
    }
  }

function createWavyProgress(container) {
    const W = 240, H = 12, WL = 16; let d = `M0 ${H/2}`;
    for (let x = 0; x < W; x += WL) d += ` q ${WL/4} ${-H/2} ${WL/2} 0 t ${WL/2} 0`;
    container.innerHTML = `<svg class="wavy" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="wavy-track" pathLength="100" d="${d}"/><path class="wavy-fill" pathLength="100" d="${d}"/></svg>`;
    const fill = container.querySelector('.wavy-fill'); fill.style.strokeDasharray = '100'; fill.style.strokeDashoffset = '100';
    return { set(p) { fill.style.strokeDashoffset = String(100 - Math.max(0, Math.min(100, p))); } };
  }

async function pool(items, n, fn) {
    const results = new Array(items.length);
    let idx = 0;
    async function worker() {
      while (idx < items.length) {
        const cur = idx++;
        results[cur] = await fn(items[cur], cur);
      }
    }
    const workers = Array.from({ length: Math.min(n, items.length) }, () => worker());
    await Promise.all(workers);
    return results;
  }

function normalizeImportText(str) {
    if (!str) return '';
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s*[\(\[](?:feat|ft)\.?\s+[^)\]]+[)\]]/gi, '')
      .replace(/\s*-\s*remaster(?:ed)?\b.*/gi, '')
      .replace(/[\(\[][^)\]]*remaster(?:ed)?[^)\]]*[)\]]/gi, '')
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

function toSeconds(dur) {
    if (typeof dur === 'string') {
      const trimmed = dur.trim();
      if (/^\d+(:\d{1,2}){1,2}$/.test(trimmed)) {
        return trimmed.split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0);
      }
      const num = Number(trimmed);
      if (!Number.isNaN(num) && num > 0) {
        return num > 1000 ? Math.round(num / 1000) : Math.round(num);
      }
      return 0;
    }
    if (typeof dur === 'number' && dur > 0) {
      return dur > 1000 ? Math.round(dur / 1000) : Math.round(dur);
    }
    return 0;
  }

function splitArtists(artistStr) {
    if (!artistStr) return [];
    const clean = String(artistStr).replace(/\u00a0/g, ' ');
    return clean
      .split(/[,;&]|(?:\bfeat\.?\b)|(?:\bft\.?\b)|(?:\s+[xX]\s+)/i)
      .map(a => normalizeImportText(a))
      .filter(Boolean);
  }

function normalizeForMatch(s) {
    return String(s || '').toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, ' ')
      .replace(/\b(feat|ft|remaster(ed)?|remix|version|official|audio|video|lyrics?)\b.*$/g, ' ')
      .split('').map((c) => (CYR[c] !== undefined ? CYR[c] : c)).join('')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

function tokenSimilarity(a, b) {
    const A = new Set(normalizeForMatch(a).split(' ').filter(Boolean));
    const B = new Set(normalizeForMatch(b).split(' ').filter(Boolean));
    if (!A.size || !B.size) return 0;
    let hit = 0;
    A.forEach((t) => { if (B.has(t)) hit++; });
    return hit / Math.max(A.size, B.size);
  }

function pickBestMatch(sp, results) {
    let best = null;
    let bestScore = 0;
    for (const r of results) {
      const text = tokenSimilarity(`${sp.title} ${sp.artist}`, `${r.title} ${r.artist}`);
      const titleSim = tokenSimilarity(sp.title, r.title);
      const dDiff = sp.duration && r.duration ? Math.abs(sp.duration - r.duration) : 99;
      const durationOk = dDiff <= 3;
      const score = text + (durationOk ? 0.6 : 0) + titleSim * 0.3;
      const accept = (durationOk && text >= 0.2) || titleSim >= 0.6 || text >= 0.55;
      if (accept && score > bestScore) { best = r; bestScore = score; }
    }
    return best;
  }

function showImportSpinnerToast(msg = 'Importing playlist...') {
    const container = document.getElementById('toast-container');
    if (!container) return null;
    if (app.vars.activeImportToast && app.vars.activeImportToast.parentNode === container) {
      const textSpan = app.vars.activeImportToast.querySelector('.toast-text');
      if (textSpan) textSpan.textContent = msg;
      return app.vars.activeImportToast;
    }
    const toast = document.createElement('div');
    const spinnerSvg = '<svg class="g-spinner" style="width:18px;height:18px;" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg>';
    toast.className = 'ailu-toast info wide';
    toast.innerHTML = `<div class="toast-row info"><span class="toast-icon">${spinnerSvg}</span><span class="toast-text">${app.vars.escapeHtml(msg)}</span></div>`;
    container.appendChild(toast);
    app.vars.activeImportToast = toast;
    return toast;
  }

function dismissImportSpinnerToast() {
    if (app.vars.activeImportToast && app.vars.activeImportToast.parentNode) {
      app.vars.activeImportToast.remove();
    }
    app.vars.activeImportToast = null;
  }

function hydrateMissingPlaylistCovers() {}

async function matchSpotifyTracks(rawTracks, playlistName = 'Playlist', onProgress, options = {}) {
    if (app.vars.el && app.vars.el.linkImportModal) app.fn.closeModal(app.vars.el.linkImportModal);
    if (typeof playlistName === 'function') {
      const origProg = playlistName;
      if (typeof onProgress === 'object' && onProgress !== null) {
        options = onProgress;
      }
      onProgress = origProg;
      playlistName = options.playlistName || options.name || 'Playlist';
    } else if (typeof playlistName === 'object' && playlistName !== null) {
      options = playlistName;
      playlistName = options.playlistName || options.name || 'Playlist';
    }
    if (!options || typeof options !== 'object') options = {};
    if (!playlistName || typeof playlistName !== 'string') playlistName = options.playlistName || options.name || 'Playlist';

    const list = Array.isArray(rawTracks) ? rawTracks : [];
    const total = list.length;

    const isSilent = Boolean(options && (options.silent || options.isSilent));
    const container = isSilent ? null : document.getElementById('toast-container');
    let toast = null;
    let textSpan = null;
    let iconSpan = null;
    const spinnerSvg = '<svg class="g-spinner" style="width:18px;height:18px;" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg>';
    const checkmarkSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>';

    if (!isSilent) {

      if (app.vars.activeImportToast && app.vars.activeImportToast.parentNode === container) {
        toast = app.vars.activeImportToast;
        textSpan = toast.querySelector('.toast-text');
        iconSpan = toast.querySelector('.toast-icon');
        if (textSpan) textSpan.textContent = `Importing ${app.vars.escapeHtml(playlistName)}... (0/${total})`;
      } else if (container) {
        toast = document.createElement('div');
        toast.className = 'ailu-toast info wide';
        toast.innerHTML = `<div class="toast-row info"><span class="toast-icon">${spinnerSvg}</span><span class="toast-text">Importing ${app.vars.escapeHtml(playlistName)}... (0/${total})</span></div>`;
        container.appendChild(toast);
        textSpan = toast.querySelector('.toast-text');
        iconSpan = toast.querySelector('.toast-icon');
        app.vars.activeImportToast = toast;
      }
    }

    const chunkSize = 100;
    const converted = [];
    let processed = 0;

    for (let i = 0; i < total; i += chunkSize) {
      const chunk = list.slice(i, i + chunkSize);
      for (const t of chunk) {
        if (!t) continue;
        if (app.vars.isStaticTikTokTrack(t)) {
          const tid = String(t.id || '').startsWith('tt_') ? String(t.id) : ('tt_' + String(t.id || Date.now()));
          converted.push({
            ...t,
            id: tid,
            isCached: true,
            isTikTok: true,
            staticAudio: true,
            platform: 'tiktok',
            url: 'http://127.0.0.1:' + app.vars.state.serverPort + '/api/local-track?id=' + encodeURIComponent(app.vars.cleanTrackId(tid)),
            addedAt: Date.now()
          });
          continue;
        }
        if (!t.title && t.name) t.title = t.name;
        if (!t.artist && t.artists) t.artist = t.artists;
        const title = String(t.title || t.name || '').trim();
        const artist = String(t.artist || t.artists || 'Unknown Artist').trim();
        const thumb = String(
          t.thumbnail || t.cover || t.image || t.artwork ||
          t.album?.images?.[0]?.url || t.albumCover ||
          (t.id && !/^(cand_|dz_|it_|sp_|ym_)/i.test(t.id) ? 'https://i.ytimg.com/vi/' + t.id + '/hqdefault.jpg' : '') ||
          ''
        ).trim();

        const albumArtist = '';
        const album = {};
        const albumName = typeof t.album === 'string'
          ? t.album.trim()
          : String(t.album?.name || t.albumName || t.albumOfTrack?.name || '').trim();
        const cleanTitleNoFeat = String(t.title || '').replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|prod\.?|featuring)[^)]*[\)\]]/gi, '').trim();
        const cleanArtistMain = String(t.artist || albumArtist || album.artist || '').split(/[,;&\/]|feat\.?|ft\.?/i)[0].trim();

        const srcPlat = (t.platform === 'youtube' || t.platform === 'ytmusic' || t.platform === 'soundcloud')
          ? t.platform
          : (options.sourcePlatform === 'youtube' || options.sourcePlatform === 'ytmusic' || options.sourcePlatform === 'soundcloud' ? options.sourcePlatform : '');

        if (srcPlat) {
          converted.push({
            id: t.id ? String(t.id) : ('cand_' + Math.random().toString(36).slice(2, 10)),
            title,
            artist,
            ...(albumName ? { album: albumName } : {}),
            duration: Number(t.duration) || 0,
            thumbnail: thumb,
            cover: thumb,
            url: t.url || '',
            searchQuery: `${cleanArtistMain} ${cleanTitleNoFeat}`.trim(),
            platform: srcPlat,
            addedAt: Date.now(),
            isUnavailable: Boolean(t.isUnavailable || t._unavailNotice),
            _unavailNotice: Boolean(t.isUnavailable || t._unavailNotice)
          });
        } else {
          const hasDirectUrl = t.url && /^https?:\/\//i.test(t.url);
          const hasRealId = t.id && !/^(cand_|dz_|it_|sp_|ym_)/i.test(String(t.id)) && hasDirectUrl;
          const spotifyId = /^[A-Za-z0-9]{22}$/.test(String(t.spotifyId || t.id || ''))
            ? String(t.spotifyId || t.id)
            : '';
          converted.push({
            id: hasRealId ? String(t.id) : (spotifyId ? `sp_${spotifyId}` : 'sp_' + Math.random().toString(36).slice(2, 10)),
            spotifyId,
            spotifyUrl: t.spotifyUrl || (spotifyId ? `https://open.spotify.com/track/${spotifyId}` : ''),
            title,
            artist,
            ...(albumName ? { album: albumName } : {}),
            duration: Number(t.duration) || 0,
            thumbnail: thumb,
            cover: thumb,
            url: hasDirectUrl ? t.url : '',
            searchQuery: `${cleanArtistMain} ${cleanTitleNoFeat}`.trim(),
            platform: 'ytmusic',
            addedAt: Date.now(),
            isUnavailable: Boolean(t.isUnavailable || t._unavailNotice),
            _unavailNotice: Boolean(t.isUnavailable || t._unavailNotice)
          });
        }
      }
      processed = Math.min(i + chunkSize, total);
      if (textSpan) {
        textSpan.textContent = `Importing ${playlistName}... (${processed}/${total})`;
      }
      if (typeof onProgress === 'function') {
        onProgress(processed, total);
      }
      if (total > chunkSize) {
        await new Promise(r => setTimeout(r, 0));
      }
    }

    const validTracks = converted.filter(t => t && t.title);
    const failedCount = total - validTracks.length;
    validTracks.failStats = {
      errors: 0,
      nomatch: failedCount,
      commonError: ''
    };

    if (toast && !isSilent) {
      toast.className = 'ailu-toast success wide';
      const row = toast.querySelector('.toast-row');
      if (row) row.className = 'toast-row success';
      if (iconSpan) iconSpan.innerHTML = checkmarkSvg;
      if (textSpan) textSpan.textContent = `Imported ${validTracks.length} tracks${failedCount > 0 ? ' (' + failedCount + ' not found)' : ''}`;
      if (app.vars.activeImportToast === toast) app.vars.activeImportToast = null;
      setTimeout(() => {
        toast.classList.add('leaving');
        setTimeout(() => { if (toast.parentNode) toast.remove(); }, 320);
      }, 4500);
    }

    return validTracks;
  }

export function register() {
  app.fn.adjustVolume = adjustVolume;
  app.fn.saveCustomShortcuts = saveCustomShortcuts;
  app.fn.formatShortcutBadge = formatShortcutBadge;
  app.fn.runKeyboardShortcut = runKeyboardShortcut;
  app.fn.createWavyProgress = createWavyProgress;
  app.fn.pool = pool;
  app.fn.toSeconds = toSeconds;
  app.fn.pickBestMatch = pickBestMatch;
  app.fn.showImportSpinnerToast = showImportSpinnerToast;
  app.fn.dismissImportSpinnerToast = dismissImportSpinnerToast;
  app.fn.hydrateMissingPlaylistCovers = hydrateMissingPlaylistCovers;
  app.fn.matchSpotifyTracks = matchSpotifyTracks;
}

export async function init() {
  app.vars.defaultShortcuts = {
    playPause: { code: 'Space', ctrl: false, shift: false, alt: false },
    next: { code: 'ArrowRight', ctrl: true, shift: false, alt: false },
    previous: { code: 'ArrowLeft', ctrl: true, shift: false, alt: false },
    seekForward: { code: 'ArrowRight', ctrl: false, shift: true, alt: false },
    seekBack: { code: 'ArrowLeft', ctrl: false, shift: true, alt: false },
    volumeUp: { code: 'ArrowUp', ctrl: true, shift: false, alt: false },
    volumeDown: { code: 'ArrowDown', ctrl: true, shift: false, alt: false },
    mute: { code: 'KeyM', ctrl: false, shift: false, alt: false },
    shuffle: { code: 'KeyH', ctrl: false, shift: false, alt: false },
    repeat: { code: 'KeyR', ctrl: false, shift: false, alt: false },
    lyrics: { code: 'KeyL', ctrl: false, shift: false, alt: false },
    karaoke: { code: 'KeyF', ctrl: false, shift: false, alt: false },
    miniPlayer: { code: 'KeyP', ctrl: false, shift: false, alt: false },
    search: { code: 'KeyK', ctrl: true, shift: false, alt: false }
  };
  app.vars.shortcutMetadata = [
    { key: 'playPause', label: 'Play / Pause' },
    { key: 'next', label: 'Next' },
    { key: 'previous', label: 'Previous' },
    { key: 'seekForward', label: 'Seek +5s' },
    { key: 'seekBack', label: 'Seek -5s' },
    { key: 'volumeUp', label: 'Volume +5%' },
    { key: 'volumeDown', label: 'Volume -5%' },
    { key: 'mute', label: 'Mute / Unmute' },
    { key: 'shuffle', label: 'Shuffle' },
    { key: 'repeat', label: 'Repeat' },
    { key: 'lyrics', label: 'Lyrics' },
    { key: 'karaoke', label: 'TV Karaoke' },
    { key: 'miniPlayer', label: 'Mini player' },
    { key: 'search', label: 'Search' }
  ];
  app.vars.activeShortcuts = { ...app.vars.defaultShortcuts };
try {
    const rawShortcuts = localStorage.getItem('ailu_keyboard_shortcuts');
    if (rawShortcuts) {
      const parsed = JSON.parse(rawShortcuts);
      if (parsed && typeof parsed === 'object') {
        for (const k of Object.keys(app.vars.defaultShortcuts)) {
          if (parsed[k] && parsed[k].code) {
            app.vars.activeShortcuts[k] = {
              code: String(parsed[k].code),
              ctrl: !!parsed[k].ctrl,
              shift: !!parsed[k].shift,
              alt: !!parsed[k].alt
            };
          }
        }
      }
    }
  } catch (_) {}
window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && !isTextInput(e.target)) {
      e.preventDefault();
    }
  }, true);
window.addEventListener('keydown', (e) => {
    const inInput = isTextInput(e.target);

    if (!inInput && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (typeof app.fn.switchView === 'function' && app.vars.state.currentView !== 'discover') app.fn.switchView('discover');
      if (app.vars.el.searchInput) { app.vars.el.searchInput.focus(); app.vars.el.searchInput.select(); }
      return;
    }

    if (!inInput && !e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
      const activeView = document.querySelector('.content-view.active');
      if (activeView) {
        const rows = Array.from(activeView.querySelectorAll('.track-row:not(.track-row-hidden)'));
        if (rows.length > 0) {
          e.preventDefault();
          const curIdx = rows.findIndex(r => r.classList.contains('kb-focused') || r === document.activeElement);
          let nextIdx = curIdx;
          if (e.code === 'ArrowDown') nextIdx = curIdx < rows.length - 1 ? curIdx + 1 : 0;
          else nextIdx = curIdx > 0 ? curIdx - 1 : rows.length - 1;
          rows.forEach(r => r.classList.remove('kb-focused'));
          const targetRow = rows[nextIdx];
          if (targetRow) {
            targetRow.classList.add('kb-focused');
            targetRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
          return;
        }
      }
    }

    if (!inInput && e.code === 'Enter') {
      const kbRow = document.querySelector('.content-view.active .track-row.kb-focused');
      if (kbRow) {
        e.preventDefault();
        kbRow.click();
        return;
      }
    }

    if (e.code === 'Escape' || e.key === 'Escape') {
      const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)'));
      if (openModals.length > 0) {
        const topModal = openModals[openModals.length - 1];
        if (topModal.id === 'tools-install-modal' && (!app.vars.state || !app.vars.state.toolsReady)) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        if (topModal.id === 'spotify-import-modal' && typeof app.fn.closeSpotifyImportModal === 'function') {
          app.fn.closeSpotifyImportModal();
        } else {
          app.fn.closeModal(topModal);
        }
        return;
      }
      if (app.vars.el.viewSettings && app.vars.el.viewSettings.classList.contains('active')) {
        e.preventDefault();
        app.fn.closeSettingsModal();
        return;
      }
      if (app.vars.syncState && app.vars.syncState.active) {
        e.preventDefault();
        app.fn.closeSyncMode();
        return;
      }
      const tvkPanel = document.getElementById('tvk-panel');
      if (app.vars.state.isTvKaraokeOpen && tvkPanel && tvkPanel.classList.contains('open')) {
        e.preventDefault();
        tvkPanel.classList.remove('open');
        const btnSettings = document.getElementById('btn-tvk-settings');
        if (btnSettings) btnSettings.classList.remove('open');
        app.fn.resetTvIdleTimer();
        return;
      }
      if (app.vars.state.isTvKaraokeOpen && typeof app.fn.closeTvKaraoke === 'function') {
        e.preventDefault();
        app.fn.closeTvKaraoke();
        return;
      }
      if (inInput) {
        e.preventDefault();
        e.target.blur();
        return;
      }
      if (app.vars.state.currentView === 'album') {
        e.preventDefault();
        const target = (app.vars.state.previousView && app.vars.state.previousView !== 'album') ? app.vars.state.previousView : 'discover';
        app.fn.switchView(target);
        return;
      }
      if (app.vars.state.currentView === 'artist') {
        e.preventDefault();
        const target = (app.vars.state.previousView && app.vars.state.previousView !== 'artist') ? app.vars.state.previousView : 'discover';
        app.fn.switchView(target);
        return;
      }
      return;
    }

    if (inInput) {
      if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (e.ctrlKey || e.metaKey || e.shiftKey)) {
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        return;
      }
    }

  }, true);
  btnDiscordRpc = document.getElementById('btn-discord-rpc');
  badgeDiscordRpc = document.getElementById('badge-discord-rpc');
if (btnDiscordRpc) {
    btnDiscordRpc.addEventListener('click', () => {
      app.vars.state.discordRpcEnabled = !app.vars.state.discordRpcEnabled;
      localStorage.setItem('devsize_discord_rpc', JSON.stringify(app.vars.state.discordRpcEnabled));
      if (window.electronAPI && window.electronAPI.discordRpcSetEnabled) {
        window.electronAPI.discordRpcSetEnabled(app.vars.state.discordRpcEnabled);
      }
      if (app.vars.state.discordRpcEnabled && app.vars.state.isPlaying && app.vars.state.currentTrack) {
        app.fn.sendDiscordRpcUpdate(app.vars.state.currentTrack, true);
      }
      syncDiscordRpcUI();
    });
  }
const btnDiscordReconnect = document.getElementById('btn-discord-reconnect');
if (btnDiscordReconnect) {
    btnDiscordReconnect.addEventListener('click', async () => {
      if (window.electronAPI && window.electronAPI.discordRpcReconnect) {
        await window.electronAPI.discordRpcReconnect();
        if (app.vars.state.discordRpcEnabled && app.vars.state.isPlaying && app.vars.state.currentTrack) {
          app.fn.sendDiscordRpcUpdate(app.vars.state.currentTrack, true);
        }
        app.vars.showToast('Discord RPC reconnected', 'info');
      }
    });
  }
const btnDiscordArtistStatus = document.getElementById('btn-discord-artist-status');
if (btnDiscordArtistStatus) {
    const on = localStorage.getItem('ailu_discord_artist_status') !== '0';
    btnDiscordArtistStatus.classList.toggle('active', on);
    btnDiscordArtistStatus.addEventListener('click', () => {
      const next = !btnDiscordArtistStatus.classList.contains('active');
      btnDiscordArtistStatus.classList.toggle('active', next);
      localStorage.setItem('ailu_discord_artist_status', next ? '1' : '0');
      if (app.vars.state.discordRpcEnabled && app.vars.state.isPlaying && app.vars.state.currentTrack) {
        app.fn.sendDiscordRpcUpdate(app.vars.state.currentTrack, true);
      }
    });
  }
syncDiscordRpcUI();
  lastfmModal = document.getElementById('lastfm-modal');
const btnLastFmOpen = document.getElementById('btn-lastfm-open-modal');
const btnCloseLfm = document.getElementById('btn-close-lastfm-modal');
const btnCancelLfm = document.getElementById('btn-cancel-lastfm-modal');
const btnLastFmToggle = document.getElementById('btn-lastfm-toggle');
const btnLastFmWebAuth = document.getElementById('btn-lastfm-web-auth');
const btnLastFmLoginDirect = document.getElementById('btn-lastfm-login-direct');
const btnLastFmDisconnect = document.getElementById('btn-lastfm-disconnect');
if (btnLastFmOpen && lastfmModal) {
    btnLastFmOpen.addEventListener('click', () => {
      const userInp = document.getElementById('lastfm-input-user');
      const keyInp = document.getElementById('lastfm-input-key');
      const secretInp = document.getElementById('lastfm-input-secret');
      if (userInp && !userInp.value) userInp.value = app.vars.lastfmState.username || '';
      if (keyInp && !keyInp.value) keyInp.value = app.vars.lastfmState.apiKey || '';
      if (secretInp && !secretInp.value) secretInp.value = app.vars.lastfmState.apiSecret || '';
      const statusEl = document.getElementById('lastfm-modal-status');
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
      }
      if (typeof app.fn.openModal === 'function') {
        app.fn.openModal(lastfmModal);
      } else {
        lastfmModal.classList.remove('hidden');
        lastfmModal.classList.add('visible');
      }
    });
  }
if (btnCloseLfm) btnCloseLfm.addEventListener('click', closeLastFmModal);
if (btnCancelLfm) btnCancelLfm.addEventListener('click', closeLastFmModal);
if (lastfmModal) {
    lastfmModal.addEventListener('click', (e) => {
      if (e.target === lastfmModal) closeLastFmModal();
    });
  }
if (btnLastFmToggle) {
    btnLastFmToggle.addEventListener('click', () => {
      app.vars.lastfmState.enabled = !app.vars.lastfmState.enabled;
      localStorage.setItem('ailu_lastfm_enabled', String(app.vars.lastfmState.enabled));
      app.fn.syncLastFmUI();
    });
  }
if (btnLastFmWebAuth) {
    btnLastFmWebAuth.addEventListener('click', async () => {
      const statusEl = document.getElementById('lastfm-modal-status');
      const keyInp = document.getElementById('lastfm-input-key');
      const secretInp = document.getElementById('lastfm-input-secret');
      const customKey = (keyInp?.value || '').trim();
      const customSecret = (secretInp?.value || '').trim();
      if (customKey && customSecret) {
        app.vars.lastfmState.apiKey = customKey;
        app.vars.lastfmState.apiSecret = customSecret;
        localStorage.setItem('ailu_lastfm_apikey', customKey);
        localStorage.setItem('ailu_lastfm_apisecret', customSecret);
      } else {
        app.vars.lastfmState.apiKey = '';
        app.vars.lastfmState.apiSecret = '';
        localStorage.removeItem('ailu_lastfm_apikey');
        localStorage.removeItem('ailu_lastfm_apisecret');
      }
      if (statusEl) {
        statusEl.textContent = 'Requesting Last.fm authorization...';
        statusEl.classList.remove('hidden');
      }
      try {
        const port = app.vars.state.serverPort || 38472;
        const res = await fetch(`http://127.0.0.1:${port}/api/lastfm/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apiKey: app.vars.lastfmState.apiKey,
            apiSecret: app.vars.lastfmState.apiSecret
          })
        });
        const data = await res.json();
        if (!data.success || !data.token || !data.authUrl) {
          if (statusEl) statusEl.textContent = data.error || 'Failed to get auth token';
          return;
        }
        if (window.electronAPI && window.electronAPI.openExternal) window.electronAPI.openExternal(data.authUrl);
        else window.open(data.authUrl, '_blank');

        if (statusEl) {
          statusEl.textContent = 'Waiting for authorization in browser...';
          statusEl.classList.remove('hidden');
        }

        if (app.vars.lastfmState.pollTimer) clearInterval(app.vars.lastfmState.pollTimer);
        const token = data.token;
        app.vars.lastfmState.pollTimer = setInterval(async () => {
          try {
            const sRes = await fetch(`http://127.0.0.1:${port}/api/lastfm/session`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                token,
                apiKey: app.vars.lastfmState.apiKey,
                apiSecret: app.vars.lastfmState.apiSecret
              })
            });
            const sData = await sRes.json();
            if (sData.success && sData.sessionKey) {
              clearInterval(app.vars.lastfmState.pollTimer);
              app.vars.lastfmState.pollTimer = null;
              app.vars.lastfmState.sessionKey = sData.sessionKey;
              app.vars.lastfmState.username = sData.username;
              localStorage.setItem('ailu_lastfm_sk', sData.sessionKey);
              localStorage.setItem('ailu_lastfm_user', sData.username);
              app.fn.syncLastFmUI();
              if (typeof app.vars.showToast === 'function') app.vars.showToast('Connected to Last.fm as @' + sData.username, 'info');
              closeLastFmModal();
            }
          } catch (_) {}
        }, 2500);
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = 'Error: ' + err.message;
          statusEl.classList.remove('hidden');
        }
      }
    });
  }
if (btnLastFmLoginDirect) {
    btnLastFmLoginDirect.addEventListener('click', async () => {
      const statusEl = document.getElementById('lastfm-modal-status');
      const userInp = document.getElementById('lastfm-input-user');
      const passInp = document.getElementById('lastfm-input-pass');
      const keyInp = document.getElementById('lastfm-input-key');
      const secretInp = document.getElementById('lastfm-input-secret');
      const username = (userInp?.value || '').trim();
      const password = passInp?.value || '';
      const customKey = (keyInp?.value || '').trim();
      const customSecret = (secretInp?.value || '').trim();

      if (!username || !password) {
        if (statusEl) {
          statusEl.textContent = 'Please enter username and password';
          statusEl.classList.remove('hidden');
        }
        return;
      }

      if (customKey) {
        app.vars.lastfmState.apiKey = customKey;
        localStorage.setItem('ailu_lastfm_apikey', customKey);
      }
      if (customSecret) {
        app.vars.lastfmState.apiSecret = customSecret;
        localStorage.setItem('ailu_lastfm_apisecret', customSecret);
      }

      if (statusEl) {
        statusEl.textContent = 'Signing in...';
        statusEl.classList.remove('hidden');
      }

      try {
        const port = app.vars.state.serverPort || 38472;
        const res = await fetch(`http://127.0.0.1:${port}/api/lastfm/mobile-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            password,
            apiKey: app.vars.lastfmState.apiKey,
            apiSecret: app.vars.lastfmState.apiSecret
          })
        });
        const data = await res.json();
        if (data.success && data.sessionKey) {
          app.vars.lastfmState.sessionKey = data.sessionKey;
          app.vars.lastfmState.username = data.username || username;
          localStorage.setItem('ailu_lastfm_sk', data.sessionKey);
          localStorage.setItem('ailu_lastfm_user', app.vars.lastfmState.username);
          if (passInp) passInp.value = '';
          if (statusEl) {
            statusEl.textContent = `Connected as @${app.vars.lastfmState.username}!`;
            statusEl.classList.remove('hidden');
          }
          app.fn.syncLastFmUI();
          if (typeof app.vars.showToast === 'function') app.vars.showToast(`Connected to Last.fm as @${app.vars.lastfmState.username}`, 'info');
        } else {
          if (statusEl) {
            statusEl.textContent = data.error || 'Authentication failed';
            statusEl.classList.remove('hidden');
          }
        }
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = 'Error: ' + err.message;
          statusEl.classList.remove('hidden');
        }
      }
    });
  }
if (btnLastFmDisconnect) {
    btnLastFmDisconnect.addEventListener('click', () => {
      app.vars.lastfmState.sessionKey = '';
      app.vars.lastfmState.username = '';
      localStorage.removeItem('ailu_lastfm_sk');
      localStorage.removeItem('ailu_lastfm_user');
      if (app.vars.lastfmState.pollTimer) {
        clearInterval(app.vars.lastfmState.pollTimer);
        app.vars.lastfmState.pollTimer = null;
      }
      const statusEl = document.getElementById('lastfm-modal-status');
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
      }
      app.fn.syncLastFmUI();
      if (typeof app.vars.showToast === 'function') app.vars.showToast('Disconnected from Last.fm', 'info');
    });
  }
app.fn.syncLastFmUI();
window.createWavyProgress = createWavyProgress;
  CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g' };
  app.vars.activeImportToast = null;
  app.vars.spotifyModal = document.getElementById('spotify-import-modal');
  app.vars.btnOpenSpotifyImport = document.getElementById('btn-open-spotify-import');
  app.vars.btnCancelSpotifyImport = document.getElementById('btn-cancel-spotify-import');
  app.vars.btnConfirmSpotifyImport = document.getElementById('btn-confirm-spotify-import');
  app.vars.spotifyImportUrl = document.getElementById('spotify-import-url');
  app.vars.spotifyImportTarget = document.getElementById('spotify-import-target');
  app.vars.spotifyTargetDropdown = document.getElementById('spotify-target-dropdown');
  app.vars.spotifyTargetTrigger = document.getElementById('spotify-target-trigger');
  app.vars.spotifyTargetLabel = document.getElementById('spotify-target-label');
  app.vars.spotifyTargetMenu = document.getElementById('spotify-target-menu');
  app.vars.spotifyProgressWrap = document.getElementById('spotify-import-progress-wrap');
  app.vars.spotifyWavyContainer = document.getElementById('spotify-import-wavy-container');
const spotifyProgressLabel = document.getElementById('spotify-import-progress-label');
  app.vars.spotifyStatus = document.getElementById('spotify-import-status');
  app.vars.spotifyLinkError = document.getElementById('spotify-link-error');
  app.vars.spotifyBtnIcon = document.getElementById('spotify-import-btn-icon');
  app.vars.spotifyBtnText = document.getElementById('spotify-import-btn-text');
  app.vars.spModesContainer = document.getElementById('sp-modes');
  app.vars.btnSpPickFiles = document.getElementById('btn-sp-pick-files');
  app.vars.spFileInput = document.getElementById('sp-file-input');
  app.vars.spFileInfo = document.getElementById('sp-file-info');
  app.vars.spChkLikes = document.getElementById('sp-chk-likes');
  app.vars.spChkPlaylists = document.getElementById('sp-chk-playlists');
  app.vars.spClientIdInput = document.getElementById('sp-client-id');
  app.vars.btnSpLogin = document.getElementById('btn-sp-login');
  app.vars.spRedirectUri = document.getElementById('sp-redirect-uri');
  app.vars.spLoginStatus = document.getElementById('sp-login-status');
  app.vars.spChkLikes2 = document.getElementById('sp-chk-likes-2');
  app.vars.spChkPlaylists2 = document.getElementById('sp-chk-playlists-2');
  app.vars.spChkAutosync = document.getElementById('sp-chk-autosync');
  app.vars.spAccountTitle = document.getElementById('sp-account-title');
  app.vars.spAccountAvatar = document.getElementById('sp-account-avatar');
  app.vars.spAccountBadgeIcon = document.getElementById('sp-account-badge-icon');
  app.vars.btnSpWebLogin = document.getElementById('btn-sp-web-login');
  app.vars.btnSpWebLoginLabel = document.getElementById('btn-sp-web-login-label');
  app.vars.btnSpDisconnect = document.getElementById('btn-sp-disconnect');
  app.vars.spotifySettingsStatus = document.getElementById('spotify-settings-status');
  app.vars.btnSpotifySettingsSync = document.getElementById('btn-spotify-settings-sync');
  app.vars.toggleSpotifyAutosync = document.getElementById('toggle-spotify-autosync');
  app.vars.SPOTIFY_AUTOSYNC_KEY = 'ailu_spotify_autosync';
  app.vars.SPOTIFY_SYNC_LIKES_KEY = 'ailu_spotify_sync_likes';
  app.vars.SPOTIFY_SYNC_PLAYLISTS_KEY = 'ailu_spotify_sync_playlists';
  app.vars.SPOTIFY_SYNCED_LIKES_KEY = 'ailu_spotify_synced_likes';
  app.vars.SPOTIFY_KNOWN_PLAYLISTS_KEY = 'ailu_spotify_known_playlists';
  app.vars.SPOTIFY_LAST_SYNC_KEY = 'ailu_spotify_last_sync';
  app.vars.SPOTIFY_AUTOSYNC_INTERVAL_MS = 30 * 60 * 1000;
  app.vars.currentSpotifyImportMode = 'login';
  app.vars.parsedSpotifyExport = { likes: [], playlists: [] };
  app.vars.spLoginPollTimer = null;
  app.vars.spotifyConnected = false;
  app.vars.spotifyAccountUser = null;
  app.vars.spotifySyncInFlight = false;
  app.vars.spotifyAutoSyncInterval = null;
  app.vars.spotifyHeaders = { 'X-Ailu-Token': window.electronAPI?.serverToken || '' };
}
