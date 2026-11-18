// app-part-36.js - Ailu renderer application
      if (activeImportToast && activeImportToast.parentNode === container) {
        toast = activeImportToast;
        textSpan = toast.querySelector('.toast-text');
        iconSpan = toast.querySelector('.toast-icon');
        if (textSpan) textSpan.textContent = `Importing ${escapeHtml(playlistName)}... (0/${total})`;
      } else if (container) {
        toast = document.createElement('div');
        toast.className = 'ailu-toast info wide';
        toast.innerHTML = `<div class="toast-row info"><span class="toast-icon">${spinnerSvg}</span><span class="toast-text">Importing ${escapeHtml(playlistName)}... (0/${total})</span></div>`;
        container.appendChild(toast);
        textSpan = toast.querySelector('.toast-text');
        iconSpan = toast.querySelector('.toast-icon');
        activeImportToast = toast;
      }
    }

    const chunkSize = 100;
    const converted = [];
    let processed = 0;

    for (let i = 0; i < total; i += chunkSize) {
      const chunk = list.slice(i, i + chunkSize);
      for (const t of chunk) {
        if (!t) continue;
        if (isStaticTikTokTrack(t)) {
          const tid = String(t.id || '').startsWith('tt_') ? String(t.id) : ('tt_' + String(t.id || Date.now()));
          converted.push({
            ...t,
            id: tid,
            isCached: true,
            isTikTok: true,
            staticAudio: true,
            platform: 'tiktok',
            url: 'http://127.0.0.1:' + state.serverPort + '/api/local-track?id=' + encodeURIComponent(cleanTrackId(tid)),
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
      if (activeImportToast === toast) activeImportToast = null;
      setTimeout(() => {
        toast.classList.add('leaving');
        setTimeout(() => { if (toast.parentNode) toast.remove(); }, 320);
      }, 4500);
    }

    return validTracks;
  }

  const spotifyModal = document.getElementById('spotify-import-modal');
  const btnOpenSpotifyImport = document.getElementById('btn-open-spotify-import');
  const btnCancelSpotifyImport = document.getElementById('btn-cancel-spotify-import');
  const btnConfirmSpotifyImport = document.getElementById('btn-confirm-spotify-import');
  const spotifyImportUrl = document.getElementById('spotify-import-url');
  const spotifyImportTarget = document.getElementById('spotify-import-target');
  const spotifyTargetDropdown = document.getElementById('spotify-target-dropdown');
  const spotifyTargetTrigger = document.getElementById('spotify-target-trigger');
  const spotifyTargetLabel = document.getElementById('spotify-target-label');
  const spotifyTargetMenu = document.getElementById('spotify-target-menu');
  const spotifyProgressWrap = document.getElementById('spotify-import-progress-wrap');
  const spotifyWavyContainer = document.getElementById('spotify-import-wavy-container');
  const spotifyProgressLabel = document.getElementById('spotify-import-progress-label');
  const spotifyStatus = document.getElementById('spotify-import-status');
  const spotifyLinkError = document.getElementById('spotify-link-error');
  const spotifyBtnIcon = document.getElementById('spotify-import-btn-icon');
  const spotifyBtnText = document.getElementById('spotify-import-btn-text');

  const spModesContainer = document.getElementById('sp-modes');
  const btnSpPickFiles = document.getElementById('btn-sp-pick-files');
  const spFileInput = document.getElementById('sp-file-input');
  const spFileInfo = document.getElementById('sp-file-info');
  const spChkLikes = document.getElementById('sp-chk-likes');
  const spChkPlaylists = document.getElementById('sp-chk-playlists');
  const spClientIdInput = document.getElementById('sp-client-id');
  const btnSpLogin = document.getElementById('btn-sp-login');
  const spRedirectUri = document.getElementById('sp-redirect-uri');
  const spLoginStatus = document.getElementById('sp-login-status');
  const spChkLikes2 = document.getElementById('sp-chk-likes-2');
  const spChkPlaylists2 = document.getElementById('sp-chk-playlists-2');
  const spChkAutosync = document.getElementById('sp-chk-autosync');
  const spAccountTitle = document.getElementById('sp-account-title');
  const spAccountAvatar = document.getElementById('sp-account-avatar');
  const spAccountBadgeIcon = document.getElementById('sp-account-badge-icon');
  const btnSpWebLogin = document.getElementById('btn-sp-web-login');
  const btnSpWebLoginLabel = document.getElementById('btn-sp-web-login-label');
  const btnSpDisconnect = document.getElementById('btn-sp-disconnect');
  const spotifySettingsStatus = document.getElementById('spotify-settings-status');
  const btnSpotifySettingsSync = document.getElementById('btn-spotify-settings-sync');
  const toggleSpotifyAutosync = document.getElementById('toggle-spotify-autosync');

  const SPOTIFY_AUTOSYNC_KEY = 'ailu_spotify_autosync';
  const SPOTIFY_SYNC_LIKES_KEY = 'ailu_spotify_sync_likes';
  const SPOTIFY_SYNC_PLAYLISTS_KEY = 'ailu_spotify_sync_playlists';
  const SPOTIFY_SYNCED_LIKES_KEY = 'ailu_spotify_synced_likes';
  const SPOTIFY_KNOWN_PLAYLISTS_KEY = 'ailu_spotify_known_playlists';
  const SPOTIFY_LAST_SYNC_KEY = 'ailu_spotify_last_sync';
  const SPOTIFY_AUTOSYNC_INTERVAL_MS = 30 * 60 * 1000;

  let currentSpotifyImportMode = 'login';
  let parsedSpotifyExport = { likes: [], playlists: [] };
  let spLoginPollTimer = null;
  let spotifyConnected = false;
  let spotifyAccountUser = null;
  let spotifySyncInFlight = false;
  let spotifyAutoSyncInterval = null;
  const spotifyHeaders = { 'X-Ailu-Token': window.electronAPI?.serverToken || '' };

  function isSpotifyAutosyncEnabled() {
    const raw = localStorage.getItem(SPOTIFY_AUTOSYNC_KEY);
    return raw === null ? true : raw === '1';
  }

  function getLastSpotifySyncTs() {
    const raw = Number(localStorage.getItem(SPOTIFY_LAST_SYNC_KEY) || '0');
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  }

  function loadSpotifyIdLedger(storageKey) {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(parsed)) return new Set(parsed.filter(v => typeof v === 'string' && v));
    } catch (_) {}
    return new Set();
  }

  function saveSpotifyIdLedger(storageKey, idSet, maxItems = 10000) {
    try {
      const arr = Array.from(idSet);
      const trimmed = arr.length > maxItems ? arr.slice(arr.length - maxItems) : arr;
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
    } catch (_) {}
  }

  function updateSpotifyModalActionLabel() {
    if (!spotifyBtnText || !btnConfirmSpotifyImport) return;
    if (currentSpotifyImportMode === 'login') {
      if (spotifyConnected) {
        btnConfirmSpotifyImport.style.display = 'flex';
        spotifyBtnText.textContent = 'Sync Spotify Now';
        btnConfirmSpotifyImport.disabled = false;
      } else {
        btnConfirmSpotifyImport.style.display = 'none';
      }
    } else {
      btnConfirmSpotifyImport.style.display = 'flex';
      spotifyBtnText.textContent = 'Import from Spotify';
      if (btnConfirmSpotifyImport.dataset.action !== 'done') {
        btnConfirmSpotifyImport.disabled = false;
      }
    }
  }

  function renderSpotifyConnectionUI(statusData = {}) {
    if (typeof statusData.connected === 'boolean') {
      spotifyConnected = statusData.connected;
    }
    if (statusData.user !== undefined) {
      spotifyAccountUser = statusData.user || null;
    }
    const autosyncOn = isSpotifyAutosyncEnabled();
    const lastSyncTs = getLastSpotifySyncTs();
    const lastSyncLabel = lastSyncTs && typeof formatRelativeTime === 'function'
      ? formatRelativeTime(lastSyncTs)
      : '';

    if (spChkAutosync) spChkAutosync.checked = autosyncOn;
    if (toggleSpotifyAutosync) {
      toggleSpotifyAutosync.classList.toggle('active', spotifyConnected && autosyncOn);
    }

    if (spotifyConnected) {
      const userName = spotifyAccountUser?.name ? String(spotifyAccountUser.name) : '';
      if (spAccountTitle) {
        spAccountTitle.textContent = userName ? `Connected as ${userName}` : 'Connected to Spotify';
      }
      if (spLoginStatus) {
        if (statusData.error) {
          spLoginStatus.textContent = `Connected · ${statusData.error}`;
          spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
        } else if (lastSyncLabel) {
          spLoginStatus.textContent = `Last synced ${lastSyncLabel}${autosyncOn ? ' · Auto-sync active' : ''}`;
          spLoginStatus.style.color = 'var(--md-sys-color-primary, #1ed760)';
        } else {
          spLoginStatus.textContent = autosyncOn ? 'Auto-sync active · Ready to sync' : 'Connected · Ready to sync';
          spLoginStatus.style.color = 'var(--md-sys-color-primary, #1ed760)';
        }
      }
      if (spAccountAvatar && spAccountBadgeIcon) {
        if (spotifyAccountUser?.avatar) {
          spAccountAvatar.src = spotifyAccountUser.avatar;
          spAccountAvatar.classList.remove('hidden');
          spAccountBadgeIcon.classList.add('hidden');
        } else {
          spAccountAvatar.classList.add('hidden');
          spAccountBadgeIcon.classList.remove('hidden');
        }
      }
      if (btnSpWebLogin) btnSpWebLogin.classList.add('hidden');
      if (btnSpDisconnect) btnSpDisconnect.classList.remove('hidden');
      if (btnSpotifySettingsSync) btnSpotifySettingsSync.classList.remove('hidden');
      if (btnOpenSpotifyImport) btnOpenSpotifyImport.textContent = 'Manage';
      if (spotifySettingsStatus) {
        const parts = [userName ? `Connected as ${userName}` : 'Connected'];
        parts.push(autosyncOn ? 'Auto-sync on' : 'Auto-sync paused');
        if (lastSyncLabel) parts.push(`Synced ${lastSyncLabel}`);
        spotifySettingsStatus.textContent = parts.join(' · ');
      }
    } else {
      if (spAccountTitle) spAccountTitle.textContent = 'One-click Spotify sync';
      if (spLoginStatus) {
        if (statusData.error) {
          spLoginStatus.textContent = statusData.error;
          spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        } else {
          spLoginStatus.textContent = 'Works with Free & Premium · No Developer setup needed';
          spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
        }
      }
      if (spAccountAvatar) spAccountAvatar.classList.add('hidden');
      if (spAccountBadgeIcon) spAccountBadgeIcon.classList.remove('hidden');
      if (btnSpWebLogin) {
        btnSpWebLogin.classList.remove('hidden');
        btnSpWebLogin.disabled = false;
      }
      if (btnSpWebLoginLabel) btnSpWebLoginLabel.textContent = 'Continue with Spotify';
      if (btnSpDisconnect) btnSpDisconnect.classList.add('hidden');
      if (btnSpotifySettingsSync) btnSpotifySettingsSync.classList.add('hidden');
      if (btnOpenSpotifyImport) btnOpenSpotifyImport.textContent = 'Import';
      if (spotifySettingsStatus) {
        spotifySettingsStatus.textContent = 'Sign in once for automatic library sync';
      }
    }

    updateSpotifyModalActionLabel();
  }

  function setSpotifyAutosyncEnabled(enabled) {
    const next = Boolean(enabled);
    localStorage.setItem(SPOTIFY_AUTOSYNC_KEY, next ? '1' : '0');
    renderSpotifyConnectionUI({ connected: spotifyConnected, user: spotifyAccountUser });
    refreshSpotifyAutoSyncTimer();
  }

  async function checkSpotifyAuthStatus() {
    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-status`, { headers: spotifyHeaders });
      const data = await res.json();
      renderSpotifyConnectionUI(data);
      return data;
    } catch (_) {
      return { connected: false };
    }
  }

  function classifyImportError(provider, statusOrError, body) {
    let status = typeof statusOrError === 'number' ? statusOrError : 0;
    let rawMsg = '';
    if (statusOrError instanceof Error) {
      rawMsg = statusOrError.message || String(statusOrError);
    }
    if (typeof body === 'string') {
      rawMsg = rawMsg ? `${rawMsg} ${body}` : body;
    } else if (body && typeof body === 'object') {
      if (body.status && !status) status = Number(body.status);
      if (body.error) rawMsg = rawMsg ? `${rawMsg} ${body.error}` : String(body.error);
    }
    const msg = (rawMsg || '').toLowerCase();

    const lockIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
    const searchIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
    const clockIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
    const networkIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`;
    const restrictedIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`;
    const unknownIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

    if (body && typeof body === 'object') {
      if (body.code === 'spotify_forbidden' || (provider === 'spotify' && status === 403)) {
        return { code: 'spotify_forbidden', title: 'Spotify refused the request from your network (403). Try again later, use a VPN, or use the Export files tab.', hint: '', icon: restrictedIcon };
      }
      if (body.code === 'spotify_rate_limited' || (provider === 'spotify' && status === 429)) {
        return { code: 'spotify_rate_limited', title: 'Spotify is rate limiting requests. Wait a minute and try again.', hint: '', icon: clockIcon };
      }
      if (body.code === 'spotify_not_found' || (provider === 'spotify' && status === 404)) {
        return { code: 'spotify_not_found', title: 'Playlist not found. Is it public?', hint: '', icon: searchIcon };
      }
    }

    if (!navigator.onLine || msg.includes('network') || msg.includes('fetch') || msg.includes('dns') || msg.includes('econnrefused') || msg.includes('timeout') || msg.includes('offline') || msg.includes('etimedout')) {
      return { code: 'network', title: "Can't reach the service", hint: 'Check your connection', icon: networkIcon };
    }
    if (status === 429 || msg.includes('429') || msg.includes('too many requests')) {
      let hint = 'Try again in a minute';
      const mRetry = msg.match(/retry-after:?\s*(\d+)/i) || msg.match(/try again in\s*(\d+)/i);
      if (mRetry) hint = `Try again in ${mRetry[1]}s`;
      return { code: 'rate_limit', title: 'Too many requests', hint, icon: clockIcon };
    }
    if (status === 404 || msg.includes('404') || msg.includes('not found') || msg.includes('deleted') || msg.includes('does not exist') || msg.includes('incomplete youtube id') || msg.includes('unsupported link') || msg.includes('invalid spotify playlist url') || msg.includes('invalid apple music playlist url')) {
      return { code: 'not_found', title: 'Playlist not found', hint: 'Check the link', icon: searchIcon };
    }
    if (msg.includes('private') || msg.includes('isprivate') || msg.includes('sign in') || msg.includes('signin') || status === 401 || (provider !== 'spotify' && (status === 403 || msg.includes('403')))) {
      return { code: 'private', title: 'Your playlist is private', hint: 'Make it public and try again', icon: lockIcon };
    }
    if (status === 403 || msg.includes('403') || msg.includes('forbidden') || msg.includes('restricted') || msg.includes('refused')) {
      return { code: 'restricted', title: "Spotify doesn't allow reading this playlist", hint: 'Try the Export files method', icon: restrictedIcon };
    }
    return { code: 'unknown', title: "Couldn't read this playlist", hint: (provider === 'spotify' || provider === 'apple') ? 'Try the Export files method' : 'Check the link', icon: unknownIcon };
  }

  function showImportError(containerEl, errInfo) {
    if (!containerEl) return;
    containerEl.innerHTML = `
      <div class="import-error-icon">${errInfo.icon}</div>
      <div class="import-error-content">
        <div class="import-error-title">${escapeHtml(errInfo.title)}</div>
        <div class="import-error-hint">${escapeHtml(errInfo.hint)}</div>
      </div>
    `;
    containerEl.classList.remove('hidden');
  }

  function clearImportError(containerEl) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    containerEl.classList.add('hidden');
  }

  function setSpotifyImportMode(mode) {
    currentSpotifyImportMode = mode || 'link';
    if (spModesContainer) {
      spModesContainer.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === currentSpotifyImportMode);
      });
    }
    clearImportError(spotifyLinkError);
    if (spotifyModal) {
      spotifyModal.querySelectorAll('.sp-pane').forEach(pane => {
        pane.classList.toggle('hidden', pane.dataset.mode !== currentSpotifyImportMode);
      });
    }
    if (spotifyStatus) {
      spotifyStatus.classList.add('hidden');
      spotifyStatus.textContent = '';
      spotifyStatus.style.color = '';
    }
    updateSpotifyModalActionLabel();
    if (currentSpotifyImportMode === 'login') {
      checkSpotifyAuthStatus();
    }
  }

  if (spModesContainer) {
    spModesContainer.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        setSpotifyImportMode(btn.dataset.mode);
      });
    });
  }

  if (spChkAutosync) {
    spChkAutosync.checked = isSpotifyAutosyncEnabled();
    spChkAutosync.addEventListener('change', () => {
      setSpotifyAutosyncEnabled(spChkAutosync.checked);
    });
  }

  if (spChkLikes2) {
    spChkLikes2.checked = localStorage.getItem(SPOTIFY_SYNC_LIKES_KEY) !== '0';
    spChkLikes2.addEventListener('change', () => {
      localStorage.setItem(SPOTIFY_SYNC_LIKES_KEY, spChkLikes2.checked ? '1' : '0');
    });
  }

  if (spChkPlaylists2) {
    spChkPlaylists2.checked = localStorage.getItem(SPOTIFY_SYNC_PLAYLISTS_KEY) !== '0';
    spChkPlaylists2.addEventListener('change', () => {
      localStorage.setItem(SPOTIFY_SYNC_PLAYLISTS_KEY, spChkPlaylists2.checked ? '1' : '0');
    });
  }

  if (toggleSpotifyAutosync) {
    toggleSpotifyAutosync.addEventListener('click', async () => {
      if (!spotifyConnected) {
        openSpotifyImportModal('login');
        return;
      }
      const next = !isSpotifyAutosyncEnabled();
      setSpotifyAutosyncEnabled(next);
      if (next) {
        syncSpotifyAccountLibrary({ interactive: false });
      }
    });
  }

  if (btnSpotifySettingsSync) {
    btnSpotifySettingsSync.addEventListener('click', () => {
      syncSpotifyAccountLibrary({ interactive: true });
    });
  }

  async function startOneClickSpotifyConnect(options = {}) {
    const autoImport = options.autoImport !== false;
    if (!window.electronAPI || typeof window.electronAPI.spotifyWebLogin !== 'function') {
      const adv = document.getElementById('sp-advanced-details');
      if (adv) adv.open = true;
      if (spLoginStatus) {
        spLoginStatus.textContent = 'Use a custom Client ID in browser mode';
        spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
      }
      return false;
    }

    if (btnSpWebLogin) btnSpWebLogin.disabled = true;
    if (btnSpWebLoginLabel) btnSpWebLoginLabel.textContent = 'Opening Spotify sign-in...';
    if (spLoginStatus) {
      spLoginStatus.textContent = 'Sign in inside the Spotify window — Ailu will sync automatically';
      spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
    }

    try {
      const res = await window.electronAPI.spotifyWebLogin();
      if (res && res.success) {
        if (spChkAutosync) {
          setSpotifyAutosyncEnabled(spChkAutosync.checked);
        } else {
          setSpotifyAutosyncEnabled(true);
        }
        renderSpotifyConnectionUI({ connected: true, user: res.user || null });
        if (autoImport) {
          await syncSpotifyAccountLibrary({ interactive: true });
        }
        return true;
      }
      renderSpotifyConnectionUI({
        connected: false,
        error: res && res.cancelled ? '' : (res?.error || 'Could not sign in to Spotify')
      });
      return false;
    } catch (err) {
      renderSpotifyConnectionUI({
        connected: false,
        error: err?.message || 'Could not sign in to Spotify'
      });
      return false;
    }
  }

  if (btnSpWebLogin) {
    btnSpWebLogin.addEventListener('click', () => {
      startOneClickSpotifyConnect({ autoImport: true });
    });
  }

  if (btnSpDisconnect) {
    btnSpDisconnect.addEventListener('click', async () => {
      try {
        if (window.electronAPI && typeof window.electronAPI.spotifyWebLogout === 'function') {
          await window.electronAPI.spotifyWebLogout();
        }
      } catch (_) {}
      try {
        await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-logout`, { headers: spotifyHeaders });
      } catch (_) {}
      spotifyConnected = false;
      spotifyAccountUser = null;
      renderSpotifyConnectionUI({ connected: false, user: null });
      refreshSpotifyAutoSyncTimer();
      showToast('Disconnected from Spotify', 'info');
    });
  }

  if (window.electronAPI && typeof window.electronAPI.onSpotifyWebAuth === 'function') {
    window.electronAPI.onSpotifyWebAuth((payload) => {
      if (payload && typeof payload === 'object') {
        renderSpotifyConnectionUI({
          connected: Boolean(payload.connected),
          user: payload.user || null
        });
        refreshSpotifyAutoSyncTimer();
      }
    });
  }

  if (spClientIdInput) {
    const savedId = localStorage.getItem('ailu_spotify_client_id') || '';
    spClientIdInput.value = savedId;
    if (btnSpLogin) {
      btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(savedId.trim());
    }
    spClientIdInput.addEventListener('input', () => {
      const val = spClientIdInput.value.trim();
      localStorage.setItem('ailu_spotify_client_id', val);
      if (btnSpLogin) {
        btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(val);
      }
    });
  }

  if (btnSpLogin) {
    btnSpLogin.addEventListener('click', async () => {
      const clientId = spClientIdInput ? spClientIdInput.value.trim() : '';
      if (!/^[a-f0-9]{32}$/i.test(clientId)) {
        if (spLoginStatus) {
          spLoginStatus.textContent = 'Invalid Client ID';
          spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        }
        return;
      }

      if (spLoginStatus) {
        spLoginStatus.textContent = 'Starting login...';
        spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
      }

      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-auth-start?clientId=${encodeURIComponent(clientId)}`, { headers: spotifyHeaders });
        const data = await res.json();
        if (!data.success) {
          if (spLoginStatus) {
            spLoginStatus.textContent = data.error || 'Failed to start auth';
            spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
          }
          return;
        }

        if (spRedirectUri && data.redirectUri) {
          spRedirectUri.textContent = data.redirectUri;
        }

        if (window.electronAPI && typeof window.electronAPI.openExternal === 'function') {
          window.electronAPI.openExternal(data.url);
        } else {
          window.open(data.url, '_blank');
        }

        if (spLoginStatus) {
          spLoginStatus.textContent = 'Waiting for login in browser...';
          spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
        }

        if (spLoginPollTimer) clearInterval(spLoginPollTimer);
        let elapsed = 0;
        spLoginPollTimer = setInterval(async () => {
          elapsed += 2000;
          if (elapsed > 180000) {
            clearInterval(spLoginPollTimer);
            spLoginPollTimer = null;
            if (spLoginStatus) {
              spLoginStatus.textContent = 'Login timed out';
              spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
            }
            return;
          }
          try {
            const sRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-status`, { headers: spotifyHeaders });
            const sData = await sRes.json();
            if (sData.connected) {
              clearInterval(spLoginPollTimer);
              spLoginPollTimer = null;
              renderSpotifyConnectionUI(sData);
              setSpotifyAutosyncEnabled(spChkAutosync ? spChkAutosync.checked : true);
              if (spotifyModal && !spotifyModal.classList.contains('hidden') && currentSpotifyImportMode === 'login') {
                syncSpotifyAccountLibrary({ interactive: true });
              }
            } else if (sData.error) {
              clearInterval(spLoginPollTimer);
              spLoginPollTimer = null;
              renderSpotifyConnectionUI(sData);
              return;
            }
          } catch (_) {}
        }, 2000);
      } catch (err) {
        if (spLoginStatus) {
          spLoginStatus.textContent = err.message || 'Error connecting to server';
          spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        }
      }
    });
  }

  if (btnSpPickFiles && spFileInput) {
    btnSpPickFiles.addEventListener('click', () => spFileInput.click());
    spFileInput.addEventListener('change', async () => {
      parsedSpotifyExport = { likes: [], playlists: [] };
      const files = Array.from(spFileInput.files || []);
      if (!files.length) {
        if (spFileInfo) spFileInfo.textContent = 'No files selected';
        return;
      }
      const names = [];
      for (const file of files) {
        names.push(file.name);
        try {
          const text = await file.text();
          const json = JSON.parse(text);
          const rawTracks = Array.isArray(json?.tracks) ? json.tracks : (Array.isArray(json) ? json : null);
          if (rawTracks) {
            for (const item of rawTracks) {
              const title = item.track || item.trackName;
              const artist = item.artist || item.artistName;
              const durMs = item.durationMs || item.duration_ms || item.msPlayed;
              const duration = durMs ? Math.round(durMs / 1000) : undefined;
              if (title && artist) {
                parsedSpotifyExport.likes.push({ title: String(title).trim(), artist: String(artist).trim(), duration });
              }
            }
          }
          const rawPlaylists = Array.isArray(json?.playlists) ? json.playlists : (Array.isArray(json) && json[0]?.items ? json : null);
          if (rawPlaylists) {
            for (const pl of rawPlaylists) {
              const plName = pl.name || 'Imported Playlist';
              const plTracks = [];
              const items = Array.isArray(pl.items) ? pl.items : [];
              for (const it of items) {
                if (!it || !it.track) continue;
                const title = it.track.trackName || it.track.track;
                const artist = it.track.artistName || it.track.artist;
                const durMs = it.track.durationMs || it.track.duration_ms;
                const duration = durMs ? Math.round(durMs / 1000) : undefined;
                if (title && artist) {
                  plTracks.push({ title: String(title).trim(), artist: String(artist).trim(), duration });
                }
              }
              if (plTracks.length) {
                parsedSpotifyExport.playlists.push({ name: plName, tracks: plTracks });
              }
            }
          }
        } catch (e) {}
      }
      if (spFileInfo) spFileInfo.textContent = names.join(', ');
    });
  }

  if (spotifyTargetTrigger && spotifyTargetDropdown) {
    spotifyTargetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      spotifyTargetDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      spotifyTargetDropdown.classList.remove('open');
    });
  }

    function attachDropdownSearch(menu) {
    if (!menu || (state.playlists || []).length <= 4) return;
    const searchWrap = document.createElement('div');
    searchWrap.className = 'm3-dropdown-search-wrap';
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'm3-dropdown-search';
    searchInput.placeholder = 'Search playlist...';
    searchInput.autocomplete = 'off';
    searchWrap.appendChild(searchInput);
    searchWrap.addEventListener('click', (e) => e.stopPropagation());
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.toLowerCase().trim();
      menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        const match = !q || (opt.textContent || '').toLowerCase().includes(q);
        opt.classList.toggle('hidden', !match);
        opt.style.setProperty('display', match ? 'block' : 'none', 'important');
      });
    });
    menu.prepend(searchWrap);
  }

  function openSpotifyImportModal(initialMode, fromCpm = false) {
    if (!spotifyModal) return;
    spotifyModal._openedFromCpm = Boolean(fromCpm === true);
    if (spLoginPollTimer) { clearInterval(spLoginPollTimer); spLoginPollTimer = null; }
    const startMode = typeof initialMode === 'string' && initialMode ? initialMode : 'login';
    parsedSpotifyExport = { likes: [], playlists: [] };
    if (spFileInput) spFileInput.value = '';
    if (spFileInfo) spFileInfo.textContent = 'No files selected';
    if (spChkLikes) { spChkLikes.checked = true; spChkLikes.disabled = false; }
    if (spChkPlaylists) { spChkPlaylists.checked = true; spChkPlaylists.disabled = false; }
    if (spChkLikes2) {
      spChkLikes2.checked = localStorage.getItem(SPOTIFY_SYNC_LIKES_KEY) !== '0';
      spChkLikes2.disabled = false;
    }
    if (spChkPlaylists2) {
      spChkPlaylists2.checked = localStorage.getItem(SPOTIFY_SYNC_PLAYLISTS_KEY) !== '0';
      spChkPlaylists2.disabled = false;
    }
    if (spChkAutosync) {
      spChkAutosync.checked = isSpotifyAutosyncEnabled();
      spChkAutosync.disabled = false;
    }
    if (btnSpPickFiles) btnSpPickFiles.disabled = false;
    const savedId = localStorage.getItem('ailu_spotify_client_id') || '';
    if (spClientIdInput) spClientIdInput.value = savedId;
    if (btnSpLogin) btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(savedId.trim());
    if (spRedirectUri) spRedirectUri.textContent = `http://127.0.0.1:${state.serverPort || 38472}/api/spotify-callback`;
    if (spotifyImportUrl) {
      spotifyImportUrl.value = '';
      spotifyImportUrl.disabled = false;
    }
    clearImportError(spotifyLinkError);
    if (spotifyTargetTrigger) spotifyTargetTrigger.disabled = false;
    if (spotifyImportTarget) {
      spotifyImportTarget.disabled = false;
      spotifyImportTarget.innerHTML = '<option value="new">New playlist (Spotify name)</option><option value="__favorites__">Add directly to Favorites</option>';
      state.playlists.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `Merge into: ${p.name || 'untitled'}`;
        spotifyImportTarget.appendChild(opt);
      });
      spotifyImportTarget.value = 'new';
    }
    if (spotifyTargetMenu) {
      spotifyTargetMenu.innerHTML = '<button class="m3-dropdown-option selected" data-value="new" type="button">New playlist (Spotify name)</button><button class="m3-dropdown-option" data-value="__favorites__" type="button">Add directly to Favorites</button>';
      if (spotifyTargetLabel) spotifyTargetLabel.textContent = 'New playlist (Spotify name)';
      state.playlists.forEach(p => {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = 'm3-dropdown-option';
        opt.dataset.value = p.id;
        opt.textContent = `Merge into: ${p.name || 'untitled'}`;
        spotifyTargetMenu.appendChild(opt);
      });
      attachDropdownSearch(spotifyTargetMenu);
      spotifyTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = opt.dataset.value;
          if (spotifyImportTarget) spotifyImportTarget.value = val;
          if (spotifyTargetLabel) spotifyTargetLabel.textContent = opt.textContent;
          spotifyTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
          opt.classList.add('selected');
          if (spotifyTargetDropdown) spotifyTargetDropdown.classList.remove('open');
        });
      });
    }
    if (spotifyProgressWrap) spotifyProgressWrap.classList.add('hidden');
    if (spotifyWavyContainer) spotifyWavyContainer.innerHTML = '';
    if (spotifyStatus) {
      spotifyStatus.classList.add('hidden');
      spotifyStatus.textContent = '';
      spotifyStatus.style.color = '';
    }
    if (btnConfirmSpotifyImport) {
      btnConfirmSpotifyImport.disabled = false;
      if (spotifyBtnIcon) spotifyBtnIcon.classList.remove('hidden');
      btnConfirmSpotifyImport.dataset.action = 'import';
    }
    if (btnCancelSpotifyImport) btnCancelSpotifyImport.disabled = false;
    setSpotifyImportMode(startMode);
    openModal(spotifyModal);
    if (startMode === 'link' && spotifyImportUrl) spotifyImportUrl.focus();
  }

  function closeSpotifyImportModal() {
    if (spLoginPollTimer) { clearInterval(spLoginPollTimer); spLoginPollTimer = null; }
    if (spotifyModal) closeModal(spotifyModal);
  }

  function getNormalizedSpotifyTrackKey(t) {
    if (!t) return '';
    const spId = typeof t.spotifyId === 'string' && t.spotifyId
      ? t.spotifyId
      : (/^[A-Za-z0-9]{22}$/.test(String(t.id || '')) ? String(t.id) : '');
    if (spId) return `sp:${spId}`;
    const title = String(t.title || t.name || '').toLowerCase().trim();
    const artist = String(t.artist || t.artists || '').toLowerCase().trim();
    return title ? `${artist}::${title}` : '';
  }

  async function runSpotifyImport({ likes = [], playlists = [] }) {
    const likesToImport = likes || [];
    const playlistsToImport = playlists || [];
    const totalItemsCount = likesToImport.length + playlistsToImport.reduce((acc, p) => acc + (p.tracks ? p.tracks.length : 0), 0);

    if (totalItemsCount === 0) {
      if (spotifyStatus) {
        spotifyStatus.textContent = 'No tracks found to import';
        spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        spotifyStatus.classList.remove('hidden');
      }
      return;
    }

    closeSpotifyImportModal();
    showImportSpinnerToast('Importing Spotify library...');

    const hasBusy = typeof beginBusy === 'function';
    if (hasBusy) beginBusy('import');

    try {
      if (likesToImport.length > 0) {
        const foundLikes = await matchSpotifyTracks(likesToImport, 'Liked Songs');
        let addedFav = false;
        const baseNow = Date.now();
        for (let i = 0; i < foundLikes.length; i++) {
          const track = foundLikes[i];
          if (!state.favorites.some(f => isSameTrack(f, track))) {
            state.favorites.push({ ...stampAddedAt(track), addedAt: baseNow - i });
            addedFav = true;
          }
        }
        if (addedFav) {
          localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
          updateFavoritesBadge();
          updateFavoriteIcon();
          if (state.currentView === 'favorites') renderFavoritesView();
          hydrateMissingPlaylistCovers(state.favorites);
        }
      }

      if (playlistsToImport.length > 0) {
        for (let idx = 0; idx < playlistsToImport.length; idx++) {
          const pl = playlistsToImport[idx];
          const found = await matchSpotifyTracks(pl.tracks || [], pl.name || 'Playlist');
          const syncUrl = pl.id ? `https://open.spotify.com/playlist/${pl.id}` : '';
          createPlaylist(pl.name, found, pl.cover || '', {
            spotifyId: pl.id || '',
            spotifySnapshotId: pl.snapshotId || '',
            syncEnabled: Boolean(syncUrl),
            syncUrl,
            syncPlatform: syncUrl ? 'spotify' : '',
            importedPlatform: 'spotify',
            importedAt: Date.now(),
            lastSyncedAt: Date.now(),
            skipOpen: idx < playlistsToImport.length - 1
          });
        }
      }
    } catch (err) {
      dismissImportSpinnerToast();
      showToast(err.message || 'Failed to import tracks', 'error');
    } finally {
      if (btnConfirmSpotifyImport) btnConfirmSpotifyImport.disabled = false;
      if (btnCancelSpotifyImport) btnCancelSpotifyImport.disabled = false;
      if (btnSpPickFiles) btnSpPickFiles.disabled = false;
      if (btnSpLogin && spClientIdInput) btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(spClientIdInput.value.trim());
      if (spChkLikes) spChkLikes.disabled = false;
      if (spChkPlaylists) spChkPlaylists.disabled = false;
      if (spChkLikes2) spChkLikes2.disabled = false;
      if (spChkPlaylists2) spChkPlaylists2.disabled = false;
      if (hasBusy && typeof endBusy === 'function') endBusy('import');
    }
  }

  async function handleSpotifyFileImport() {
    const doLikes = !!(spChkLikes && spChkLikes.checked);
    const doPlaylists = !!(spChkPlaylists && spChkPlaylists.checked);

    if (!doLikes && !doPlaylists) {
      if (spotifyStatus) {
        spotifyStatus.textContent = 'Select at least Liked songs or Playlists';
        spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        spotifyStatus.classList.remove('hidden');
      }
      return;
    }

    const likesToImport = doLikes ? (parsedSpotifyExport.likes || []) : [];
    const playlistsToImport = doPlaylists ? (parsedSpotifyExport.playlists || []) : [];
    if (!likesToImport.length && !playlistsToImport.length) {
      if (spotifyStatus) {
        spotifyStatus.textContent = 'No tracks found in the selected files';
        spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        spotifyStatus.classList.remove('hidden');
      }
      return;
    }
    await runSpotifyImport({ likes: likesToImport, playlists: playlistsToImport });
  }

  async function syncSpotifyAccountLibrary(options = {}) {
    const interactive = Boolean(options.interactive);
    if (spotifySyncInFlight) {
      if (interactive) showToast('Spotify sync is already in progress', 'info');
      return;
    }
    if (!navigator.onLine) {
      if (interactive) showToast('Cannot sync Spotify while offline', 'warning');
      return;
    }

    const doLikes = interactive && spChkLikes2
      ? Boolean(spChkLikes2.checked)
      : localStorage.getItem(SPOTIFY_SYNC_LIKES_KEY) !== '0';
    const doPlaylists = interactive && spChkPlaylists2
      ? Boolean(spChkPlaylists2.checked)
      : localStorage.getItem(SPOTIFY_SYNC_PLAYLISTS_KEY) !== '0';

    if (!doLikes && !doPlaylists) {
      if (interactive && spotifyStatus) {
        spotifyStatus.textContent = 'Select at least Liked songs or Playlists';
        spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        spotifyStatus.classList.remove('hidden');
      }
      return;
    }

    if (interactive) {
      localStorage.setItem(SPOTIFY_SYNC_LIKES_KEY, doLikes ? '1' : '0');
      localStorage.setItem(SPOTIFY_SYNC_PLAYLISTS_KEY, doPlaylists ? '1' : '0');
      if (spChkAutosync) setSpotifyAutosyncEnabled(spChkAutosync.checked);
      closeSpotifyImportModal();
      showImportSpinnerToast('Syncing Spotify library...');
    }

    spotifySyncInFlight = true;
    const hasBusy = interactive && typeof beginBusy === 'function';
    if (hasBusy) beginBusy('import');

    try {
      const syncedLikeLedger = loadSpotifyIdLedger(SPOTIFY_SYNCED_LIKES_KEY);
      for (const fav of (state.favorites || [])) {
        if (fav && typeof fav.spotifyId === 'string' && fav.spotifyId) {
          syncedLikeLedger.add(fav.spotifyId);
        }
      }

      const knownPlaylistsLedger = loadSpotifyIdLedger(SPOTIFY_KNOWN_PLAYLISTS_KEY);
      const knownSnapshots = {};
      for (const existing of (state.playlists || [])) {
        if (existing && existing.spotifyId) {
          knownPlaylistsLedger.add(existing.spotifyId);
          if (existing.spotifySnapshotId) {
            knownSnapshots[existing.spotifyId] = existing.spotifySnapshotId;
          }
        }
      }

      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-library-sync`, {
        method: 'POST',
        headers: {
          ...spotifyHeaders,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          likes: doLikes,
          playlists: doPlaylists,
          knownSnapshots,
          knownLikeIds: Array.from(syncedLikeLedger)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (res.status === 401) {
          spotifyConnected = false;
          renderSpotifyConnectionUI({ connected: false, error: 'Spotify session expired. Sign in again.' });
        }
        if (interactive) {
          dismissImportSpinnerToast();
          showToast(data.error || 'Failed to sync Spotify library', 'error');
        }
        return;
      }

      const skippedPlaylists = Array.isArray(data.skippedPlaylists) ? data.skippedPlaylists : [];
      if (interactive && skippedPlaylists.length > 0) {
        const skippedDetails = skippedPlaylists
          .map(playlist => `${playlist.name || 'Untitled playlist'}: ${playlist.error || 'Unavailable'}`)
          .join('\n');
        const shouldContinue = window.confirm(
          `Some Spotify playlists could not be loaded:\n\n${skippedDetails}\n\nSync the tracks that are available?`
        );
        if (!shouldContinue) {
          dismissImportSpinnerToast();
          return;
        }
      }

      let addedLikesCount = 0;
      let addedPlaylistTracksCount = 0;
      let createdPlaylistsCount = 0;

      const rawLikes = Array.isArray(data.likes) ? data.likes : [];
      const newRawLikes = rawLikes.filter(t => !(t.spotifyId && syncedLikeLedger.has(t.spotifyId)));
      if (newRawLikes.length > 0) {
        if (interactive) {
          showImportSpinnerToast(`Syncing ${newRawLikes.length} liked song${newRawLikes.length === 1 ? '' : 's'}...`);
        }
        const matchedLikes = await matchSpotifyTracks(newRawLikes, 'Liked Songs', null, { silent: true });
        const baseNow = Date.now();
        for (let i = 0; i < matchedLikes.length; i++) {
          const track = matchedLikes[i];
          if (track.spotifyId) syncedLikeLedger.add(track.spotifyId);
          if (!state.favorites.some(f => isSameTrack(f, track))) {
            state.favorites.push({ ...stampAddedAt(track), addedAt: baseNow - i });
            addedLikesCount++;
          }
        }
        for (const raw of newRawLikes) {
          if (raw.spotifyId) syncedLikeLedger.add(raw.spotifyId);
        }
        saveSpotifyIdLedger(SPOTIFY_SYNCED_LIKES_KEY, syncedLikeLedger);
        if (addedLikesCount > 0) {
          localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
          updateFavoritesBadge();
          updateFavoriteIcon();
          if (state.currentView === 'favorites') renderFavoritesView();
          hydrateMissingPlaylistCovers(state.favorites);
        }
      }

      const incomingPlaylists = Array.isArray(data.playlists) ? data.playlists : [];
      const changedPlaylistsTotal = incomingPlaylists.filter(p => p && !p.unchanged).length;
      let changedPlaylistIdx = 0;
      let playlistsMutated = false;
      for (const pl of incomingPlaylists) {
        if (!pl || !pl.name) continue;
        const existingPl = (state.playlists || []).find(p => (
          (pl.id && p.spotifyId === pl.id) ||
          (!p.spotifyId && p.importedPlatform === 'spotify' && p.name === pl.name)
        ));

        if (pl.unchanged) {
          if (existingPl) {
            existingPl.lastSyncedAt = Date.now();
            if (pl.id) existingPl.spotifyId = pl.id;
            if (!existingPl.cover && pl.cover) existingPl.cover = pl.cover;
            playlistsMutated = true;
          }
          if (pl.id) knownPlaylistsLedger.add(pl.id);
          continue;
        }

        changedPlaylistIdx++;
        if (interactive) {
          showImportSpinnerToast(`Syncing playlist ${changedPlaylistIdx}/${changedPlaylistsTotal}: ${pl.name}...`);
        }

        if (existingPl) {
          const existingKeys = new Set();
          for (const et of (existingPl.tracks || [])) {
            const k = getNormalizedSpotifyTrackKey(et);
            if (k) existingKeys.add(k);
            const titleKey = `${String(et.artist || '').toLowerCase().trim()}::${String(et.title || '').toLowerCase().trim()}`;
            if (et.title) existingKeys.add(titleKey);
          }
          const unseenRaw = (pl.tracks || []).filter(rt => {
            const k = getNormalizedSpotifyTrackKey(rt);
            const titleKey = `${String(rt.artist || '').toLowerCase().trim()}::${String(rt.title || '').toLowerCase().trim()}`;
            return !(k && existingKeys.has(k)) && !existingKeys.has(titleKey);
          });
          if (unseenRaw.length > 0) {
            const matchedNew = await matchSpotifyTracks(unseenRaw, pl.name, null, { silent: true });
            if (!Array.isArray(existingPl.tracks)) existingPl.tracks = [];
            for (const mt of matchedNew) {
              if (!existingPl.tracks.some(et => isSameTrack(et, mt))) {
                existingPl.tracks.push(stampAddedAt(mt));
                addedPlaylistTracksCount++;
              }
            }
          }
          if (pl.id) {
            existingPl.spotifyId = pl.id;
            knownPlaylistsLedger.add(pl.id);
          }
          if (pl.snapshotId) existingPl.spotifySnapshotId = pl.snapshotId;
          if (!existingPl.cover && pl.cover) existingPl.cover = pl.cover;
          existingPl.lastSyncedAt = Date.now();
          playlistsMutated = true;
          if (state.currentView === 'playlist-detail' && state.currentPlaylistId === existingPl.id) {
            openPlaylistDetail(existingPl.id);
          }
        } else {
          // Respect local deletions on background sync while importing brand-new Spotify playlists
          const deletedLocally = !interactive && pl.id && knownPlaylistsLedger.has(pl.id);
          if (deletedLocally) continue;
          const matchedTracks = (pl.tracks && pl.tracks.length > 0)
            ? await matchSpotifyTracks(pl.tracks, pl.name, null, { silent: true })
            : [];
          const syncUrl = pl.id ? `https://open.spotify.com/playlist/${pl.id}` : '';
          createPlaylist(pl.name, matchedTracks, pl.cover || '', {
            spotifyId: pl.id || '',
            spotifySnapshotId: pl.snapshotId || '',
            syncEnabled: Boolean(syncUrl),
            syncUrl,
            syncPlatform: syncUrl ? 'spotify' : '',
            importedPlatform: 'spotify',
            importedAt: Date.now(),
            lastSyncedAt: Date.now(),
            skipOpen: true
          });
          if (pl.id) knownPlaylistsLedger.add(pl.id);
          createdPlaylistsCount++;
          addedPlaylistTracksCount += matchedTracks.length;
        }
      }

      if (playlistsMutated) {
        localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
        renderPlaylistsList();
      }
      saveSpotifyIdLedger(SPOTIFY_KNOWN_PLAYLISTS_KEY, knownPlaylistsLedger, 2000);

      const nowTs = Date.now();
      localStorage.setItem(SPOTIFY_LAST_SYNC_KEY, String(nowTs));
      renderSpotifyConnectionUI({ connected: true, user: spotifyAccountUser });

      const totalChanges = addedLikesCount + addedPlaylistTracksCount + createdPlaylistsCount;
      dismissImportSpinnerToast();
      if (interactive) {
        if (totalChanges === 0) {
          showToast('Spotify library is up to date', 'success');
        } else {
          const summary = [];
          if (addedLikesCount > 0) summary.push(`${addedLikesCount} liked song${addedLikesCount === 1 ? '' : 's'}`);
          if (createdPlaylistsCount > 0) summary.push(`${createdPlaylistsCount} playlist${createdPlaylistsCount === 1 ? '' : 's'}`);
          else if (addedPlaylistTracksCount > 0) summary.push(`${addedPlaylistTracksCount} playlist track${addedPlaylistTracksCount === 1 ? '' : 's'}`);
          showToast(`Synced ${summary.join(' & ')} from Spotify`, 'success');
        }
      } else if (totalChanges > 0) {
        const addedTracksTotal = addedLikesCount + addedPlaylistTracksCount;
        showToast(
          addedTracksTotal > 0
            ? `Auto-synced ${addedTracksTotal} new Spotify track${addedTracksTotal === 1 ? '' : 's'}`
            : `Auto-synced ${createdPlaylistsCount} new Spotify playlist${createdPlaylistsCount === 1 ? '' : 's'}`,
          'info'
        );
      }
    } catch (err) {
      if (interactive) {
        dismissImportSpinnerToast();
        showToast(err.message || 'Failed to sync Spotify library', 'error');
      }
    } finally {
      spotifySyncInFlight = false;
      if (hasBusy && typeof endBusy === 'function') endBusy('import');
    }
  }

  async function handleSpotifyLoginImport() {
    if (!spotifyConnected) {
      await startOneClickSpotifyConnect({ autoImport: true });
      return;
    }
    await syncSpotifyAccountLibrary({ interactive: true });
  }

  function refreshSpotifyAutoSyncTimer() {
    if (spotifyAutoSyncInterval) {
      clearInterval(spotifyAutoSyncInterval);
      spotifyAutoSyncInterval = null;
    }
    if (spotifyConnected && isSpotifyAutosyncEnabled()) {
      spotifyAutoSyncInterval = setInterval(() => {
        if (spotifyConnected && isSpotifyAutosyncEnabled() && !spotifySyncInFlight) {
          syncSpotifyAccountLibrary({ interactive: false });
        }
      }, SPOTIFY_AUTOSYNC_INTERVAL_MS);
    }
  }

  setTimeout(async () => {
    const status = await checkSpotifyAuthStatus();
    if (status && status.connected && isSpotifyAutosyncEnabled()) {
      refreshSpotifyAutoSyncTimer();
      setTimeout(() => {
        if (spotifyConnected && isSpotifyAutosyncEnabled()) {
          syncSpotifyAccountLibrary({ interactive: false });
        }
      }, 4500);
    }
  }, 3500);

  async function handleSpotifyImportAction() {
    if (currentSpotifyImportMode === 'file') {
      return handleSpotifyFileImport();
    }

    if (currentSpotifyImportMode === 'login') {
      return handleSpotifyLoginImport();
    }

    const url = spotifyImportUrl ? spotifyImportUrl.value.trim() : '';
    if (!url) {
      const errInfo = classifyImportError('spotify', 404, 'invalid spotify playlist url');
      showImportError(spotifyLinkError, errInfo);
      return;
    }

    clearImportError(spotifyLinkError);
    const targetVal = spotifyImportTarget ? spotifyImportTarget.value : 'new';
    const doSync = !!document.getElementById('chk-sp-sync-playlist')?.checked;
    closeSpotifyImportModal();
    showImportSpinnerToast('Importing playlist...');

    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-import?url=${encodeURIComponent(url)}`, { headers: spotifyHeaders });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        dismissImportSpinnerToast();
        const errInfo = classifyImportError('spotify', res.status, data);
        showToast(errInfo.userMessage || 'Failed to import Spotify playlist', 'error');
        return;
      }

      const tracks = data.tracks;
      const foundTracks = await matchSpotifyTracks(tracks, data.name || 'Spotify Playlist', null, { playlistCover: '' });

      if (targetVal === '__favorites__') {
        const existingMap = new Set(state.favorites.map(f => getTrackCanonicalId(f) || f.id));
        const newFavs = foundTracks.filter(t => !existingMap.has(getTrackCanonicalId(t) || t.id));
        state.favorites.push(...newFavs.map(stampAddedAt));
        localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
        if (typeof updateFavoritesBadge === 'function') updateFavoritesBadge();
        if (typeof updateFavoriteIcon === 'function') updateFavoriteIcon();
        if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') renderFavoritesView();
        hydrateMissingPlaylistCovers(state.favorites);
      } else if (targetVal !== 'new' && targetVal !== '__new__') {
        const pl = state.playlists.find(p => p.id === targetVal);
        if (pl) {
          if (!pl.cover && data.cover) pl.cover = data.cover;
          const existingIds = new Set(pl.tracks.map(t => t.id));
          const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
          pl.tracks.push(...newTracks.map(stampAddedAt));
          localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
          renderPlaylistsList();
          if (state.currentView === 'playlist-detail' && state.currentPlaylistId === targetVal) {
            openPlaylistDetail(targetVal);
          }
          hydrateMissingPlaylistCovers(pl);
        } else {
          createPlaylist(data.name || 'Spotify Playlist', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? 'spotify' : '',
            importedPlatform: 'spotify',
            importedAt: Date.now(),
            lastSyncedAt: Date.now()
          });
        }
      } else {
        createPlaylist(data.name || 'Spotify Playlist', foundTracks, data.cover || '', {
          syncEnabled: doSync,
          syncUrl: doSync ? url : '',
          syncPlatform: doSync ? 'spotify' : '',
          importedPlatform: 'spotify',
          importedAt: Date.now(),
          lastSyncedAt: Date.now()
        });
      }
    } catch (err) {
      dismissImportSpinnerToast();
      const errInfo = classifyImportError('spotify', err, err.message);
      showToast(errInfo.userMessage || 'Failed to import Spotify playlist', 'error');
    }
  }

