import { app } from '../../runtime/app-context.js';


function isSpotifyAutosyncEnabled() {
    const raw = localStorage.getItem(app.vars.SPOTIFY_AUTOSYNC_KEY);
    return raw === null ? true : raw === '1';
  }

function getLastSpotifySyncTs() {
    const raw = Number(localStorage.getItem(app.vars.SPOTIFY_LAST_SYNC_KEY) || '0');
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
    if (!app.vars.spotifyBtnText || !app.vars.btnConfirmSpotifyImport) return;
    if (app.vars.currentSpotifyImportMode === 'login') {
      if (app.vars.spotifyConnected) {
        app.vars.btnConfirmSpotifyImport.style.display = 'flex';
        app.vars.spotifyBtnText.textContent = 'Sync Spotify Now';
        app.vars.btnConfirmSpotifyImport.disabled = false;
      } else {
        app.vars.btnConfirmSpotifyImport.style.display = 'none';
      }
    } else {
      app.vars.btnConfirmSpotifyImport.style.display = 'flex';
      app.vars.spotifyBtnText.textContent = 'Import from Spotify';
      if (app.vars.btnConfirmSpotifyImport.dataset.action !== 'done') {
        app.vars.btnConfirmSpotifyImport.disabled = false;
      }
    }
  }

function renderSpotifyConnectionUI(statusData = {}) {
    if (typeof statusData.connected === 'boolean') {
      app.vars.spotifyConnected = statusData.connected;
    }
    if (statusData.user !== undefined) {
      app.vars.spotifyAccountUser = statusData.user || null;
    }
    const autosyncOn = isSpotifyAutosyncEnabled();
    const lastSyncTs = getLastSpotifySyncTs();
    const lastSyncLabel = lastSyncTs && typeof app.fn.formatRelativeTime === 'function'
      ? app.fn.formatRelativeTime(lastSyncTs)
      : '';

    if (app.vars.spChkAutosync) app.vars.spChkAutosync.checked = autosyncOn;
    if (app.vars.toggleSpotifyAutosync) {
      app.vars.toggleSpotifyAutosync.classList.toggle('active', app.vars.spotifyConnected && autosyncOn);
    }

    if (app.vars.spotifyConnected) {
      const userName = app.vars.spotifyAccountUser?.name ? String(app.vars.spotifyAccountUser.name) : '';
      if (app.vars.spAccountTitle) {
        app.vars.spAccountTitle.textContent = userName ? `Connected as ${userName}` : 'Connected to Spotify';
      }
      if (app.vars.spLoginStatus) {
        if (statusData.error) {
          app.vars.spLoginStatus.textContent = `Connected · ${statusData.error}`;
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
        } else if (lastSyncLabel) {
          app.vars.spLoginStatus.textContent = `Last synced ${lastSyncLabel}${autosyncOn ? ' · Auto-sync active' : ''}`;
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-primary, #1ed760)';
        } else {
          app.vars.spLoginStatus.textContent = autosyncOn ? 'Auto-sync active · Ready to sync' : 'Connected · Ready to sync';
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-primary, #1ed760)';
        }
      }
      if (app.vars.spAccountAvatar && app.vars.spAccountBadgeIcon) {
        if (app.vars.spotifyAccountUser?.avatar) {
          app.vars.spAccountAvatar.src = app.vars.spotifyAccountUser.avatar;
          app.vars.spAccountAvatar.classList.remove('hidden');
          app.vars.spAccountBadgeIcon.classList.add('hidden');
        } else {
          app.vars.spAccountAvatar.classList.add('hidden');
          app.vars.spAccountBadgeIcon.classList.remove('hidden');
        }
      }
      if (app.vars.btnSpWebLogin) app.vars.btnSpWebLogin.classList.add('hidden');
      if (app.vars.btnSpDisconnect) app.vars.btnSpDisconnect.classList.remove('hidden');
      if (app.vars.btnSpotifySettingsSync) app.vars.btnSpotifySettingsSync.classList.remove('hidden');
      if (app.vars.btnOpenSpotifyImport) app.vars.btnOpenSpotifyImport.textContent = 'Manage';
      if (app.vars.spotifySettingsStatus) {
        const parts = [userName ? `Connected as ${userName}` : 'Connected'];
        parts.push(autosyncOn ? 'Auto-sync on' : 'Auto-sync paused');
        if (lastSyncLabel) parts.push(`Synced ${lastSyncLabel}`);
        app.vars.spotifySettingsStatus.textContent = parts.join(' · ');
      }
    } else {
      if (app.vars.spAccountTitle) app.vars.spAccountTitle.textContent = 'One-click Spotify sync';
      if (app.vars.spLoginStatus) {
        if (statusData.error) {
          app.vars.spLoginStatus.textContent = statusData.error;
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        } else {
          app.vars.spLoginStatus.textContent = 'Works with Free & Premium · No Developer setup needed';
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
        }
      }
      if (app.vars.spAccountAvatar) app.vars.spAccountAvatar.classList.add('hidden');
      if (app.vars.spAccountBadgeIcon) app.vars.spAccountBadgeIcon.classList.remove('hidden');
      if (app.vars.btnSpWebLogin) {
        app.vars.btnSpWebLogin.classList.remove('hidden');
        app.vars.btnSpWebLogin.disabled = false;
      }
      if (app.vars.btnSpWebLoginLabel) app.vars.btnSpWebLoginLabel.textContent = 'Continue with Spotify';
      if (app.vars.btnSpDisconnect) app.vars.btnSpDisconnect.classList.add('hidden');
      if (app.vars.btnSpotifySettingsSync) app.vars.btnSpotifySettingsSync.classList.add('hidden');
      if (app.vars.btnOpenSpotifyImport) app.vars.btnOpenSpotifyImport.textContent = 'Import';
      if (app.vars.spotifySettingsStatus) {
        app.vars.spotifySettingsStatus.textContent = 'Sign in once for automatic library sync';
      }
    }

    updateSpotifyModalActionLabel();
  }

function setSpotifyAutosyncEnabled(enabled) {
    const next = Boolean(enabled);
    localStorage.setItem(app.vars.SPOTIFY_AUTOSYNC_KEY, next ? '1' : '0');
    renderSpotifyConnectionUI({ connected: app.vars.spotifyConnected, user: app.vars.spotifyAccountUser });
    refreshSpotifyAutoSyncTimer();
  }

async function checkSpotifyAuthStatus() {
    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-status`, { headers: app.vars.spotifyHeaders });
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
        <div class="import-error-title">${app.vars.escapeHtml(errInfo.title)}</div>
        <div class="import-error-hint">${app.vars.escapeHtml(errInfo.hint)}</div>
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
    app.vars.currentSpotifyImportMode = mode || 'link';
    if (app.vars.spModesContainer) {
      app.vars.spModesContainer.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === app.vars.currentSpotifyImportMode);
      });
    }
    clearImportError(app.vars.spotifyLinkError);
    if (app.vars.spotifyModal) {
      app.vars.spotifyModal.querySelectorAll('.sp-pane').forEach(pane => {
        pane.classList.toggle('hidden', pane.dataset.mode !== app.vars.currentSpotifyImportMode);
      });
    }
    if (app.vars.spotifyStatus) {
      app.vars.spotifyStatus.classList.add('hidden');
      app.vars.spotifyStatus.textContent = '';
      app.vars.spotifyStatus.style.color = '';
    }
    updateSpotifyModalActionLabel();
    if (app.vars.currentSpotifyImportMode === 'login') {
      checkSpotifyAuthStatus();
    }
  }

async function startOneClickSpotifyConnect(options = {}) {
    const autoImport = options.autoImport !== false;
    if (!window.electronAPI || typeof window.electronAPI.spotifyWebLogin !== 'function') {
      const adv = document.getElementById('sp-advanced-details');
      if (adv) adv.open = true;
      if (app.vars.spLoginStatus) {
        app.vars.spLoginStatus.textContent = 'Use a custom Client ID in browser mode';
        app.vars.spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
      }
      return false;
    }

    if (app.vars.btnSpWebLogin) app.vars.btnSpWebLogin.disabled = true;
    if (app.vars.btnSpWebLoginLabel) app.vars.btnSpWebLoginLabel.textContent = 'Opening Spotify sign-in...';
    if (app.vars.spLoginStatus) {
      app.vars.spLoginStatus.textContent = 'Sign in inside the Spotify window — Ailu will sync automatically';
      app.vars.spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
    }

    try {
      const res = await window.electronAPI.spotifyWebLogin();
      if (res && res.success) {
        if (app.vars.spChkAutosync) {
          setSpotifyAutosyncEnabled(app.vars.spChkAutosync.checked);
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

function attachDropdownSearch(menu) {
    if (!menu || (app.vars.state.playlists || []).length <= 4) return;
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
    if (!app.vars.spotifyModal) return;
    app.vars.spotifyModal._openedFromCpm = Boolean(fromCpm === true);
    if (app.vars.spLoginPollTimer) { clearInterval(app.vars.spLoginPollTimer); app.vars.spLoginPollTimer = null; }
    const startMode = typeof initialMode === 'string' && initialMode ? initialMode : 'login';
    app.vars.parsedSpotifyExport = { likes: [], playlists: [] };
    if (app.vars.spFileInput) app.vars.spFileInput.value = '';
    if (app.vars.spFileInfo) app.vars.spFileInfo.textContent = 'No files selected';
    if (app.vars.spChkLikes) { app.vars.spChkLikes.checked = true; app.vars.spChkLikes.disabled = false; }
    if (app.vars.spChkPlaylists) { app.vars.spChkPlaylists.checked = true; app.vars.spChkPlaylists.disabled = false; }
    if (app.vars.spChkLikes2) {
      app.vars.spChkLikes2.checked = localStorage.getItem(app.vars.SPOTIFY_SYNC_LIKES_KEY) !== '0';
      app.vars.spChkLikes2.disabled = false;
    }
    if (app.vars.spChkPlaylists2) {
      app.vars.spChkPlaylists2.checked = localStorage.getItem(app.vars.SPOTIFY_SYNC_PLAYLISTS_KEY) !== '0';
      app.vars.spChkPlaylists2.disabled = false;
    }
    if (app.vars.spChkAutosync) {
      app.vars.spChkAutosync.checked = isSpotifyAutosyncEnabled();
      app.vars.spChkAutosync.disabled = false;
    }
    if (app.vars.btnSpPickFiles) app.vars.btnSpPickFiles.disabled = false;
    const savedId = localStorage.getItem('ailu_spotify_client_id') || '';
    if (app.vars.spClientIdInput) app.vars.spClientIdInput.value = savedId;
    if (app.vars.btnSpLogin) app.vars.btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(savedId.trim());
    if (app.vars.spRedirectUri) app.vars.spRedirectUri.textContent = `http://127.0.0.1:${app.vars.state.serverPort || 38472}/api/spotify-callback`;
    if (app.vars.spotifyImportUrl) {
      app.vars.spotifyImportUrl.value = '';
      app.vars.spotifyImportUrl.disabled = false;
    }
    clearImportError(app.vars.spotifyLinkError);
    if (app.vars.spotifyTargetTrigger) app.vars.spotifyTargetTrigger.disabled = false;
    if (app.vars.spotifyImportTarget) {
      app.vars.spotifyImportTarget.disabled = false;
      app.vars.spotifyImportTarget.innerHTML = '<option value="new">New playlist (Spotify name)</option><option value="__favorites__">Add directly to Favorites</option>';
      app.vars.state.playlists.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `Merge into: ${p.name || 'untitled'}`;
        app.vars.spotifyImportTarget.appendChild(opt);
      });
      app.vars.spotifyImportTarget.value = 'new';
    }
    if (app.vars.spotifyTargetMenu) {
      app.vars.spotifyTargetMenu.innerHTML = '<button class="m3-dropdown-option selected" data-value="new" type="button">New playlist (Spotify name)</button><button class="m3-dropdown-option" data-value="__favorites__" type="button">Add directly to Favorites</button>';
      if (app.vars.spotifyTargetLabel) app.vars.spotifyTargetLabel.textContent = 'New playlist (Spotify name)';
      app.vars.state.playlists.forEach(p => {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = 'm3-dropdown-option';
        opt.dataset.value = p.id;
        opt.textContent = `Merge into: ${p.name || 'untitled'}`;
        app.vars.spotifyTargetMenu.appendChild(opt);
      });
      attachDropdownSearch(app.vars.spotifyTargetMenu);
      app.vars.spotifyTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = opt.dataset.value;
          if (app.vars.spotifyImportTarget) app.vars.spotifyImportTarget.value = val;
          if (app.vars.spotifyTargetLabel) app.vars.spotifyTargetLabel.textContent = opt.textContent;
          app.vars.spotifyTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
          opt.classList.add('selected');
          if (app.vars.spotifyTargetDropdown) app.vars.spotifyTargetDropdown.classList.remove('open');
        });
      });
    }
    if (app.vars.spotifyProgressWrap) app.vars.spotifyProgressWrap.classList.add('hidden');
    if (app.vars.spotifyWavyContainer) app.vars.spotifyWavyContainer.innerHTML = '';
    if (app.vars.spotifyStatus) {
      app.vars.spotifyStatus.classList.add('hidden');
      app.vars.spotifyStatus.textContent = '';
      app.vars.spotifyStatus.style.color = '';
    }
    if (app.vars.btnConfirmSpotifyImport) {
      app.vars.btnConfirmSpotifyImport.disabled = false;
      if (app.vars.spotifyBtnIcon) app.vars.spotifyBtnIcon.classList.remove('hidden');
      app.vars.btnConfirmSpotifyImport.dataset.action = 'import';
    }
    if (app.vars.btnCancelSpotifyImport) app.vars.btnCancelSpotifyImport.disabled = false;
    setSpotifyImportMode(startMode);
    app.fn.openModal(app.vars.spotifyModal);
    if (startMode === 'link' && app.vars.spotifyImportUrl) app.vars.spotifyImportUrl.focus();
  }

function closeSpotifyImportModal() {
    if (app.vars.spLoginPollTimer) { clearInterval(app.vars.spLoginPollTimer); app.vars.spLoginPollTimer = null; }
    if (app.vars.spotifyModal) app.fn.closeModal(app.vars.spotifyModal);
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
      if (app.vars.spotifyStatus) {
        app.vars.spotifyStatus.textContent = 'No tracks found to import';
        app.vars.spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        app.vars.spotifyStatus.classList.remove('hidden');
      }
      return;
    }

    closeSpotifyImportModal();
    app.fn.showImportSpinnerToast('Importing Spotify library...');

    const hasBusy = typeof window.beginBusy === 'function';
    if (hasBusy) window.beginBusy('import');

    try {
      if (likesToImport.length > 0) {
        const foundLikes = await app.fn.matchSpotifyTracks(likesToImport, 'Liked Songs');
        let addedFav = false;
        const baseNow = Date.now();
        for (let i = 0; i < foundLikes.length; i++) {
          const track = foundLikes[i];
          if (!app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track))) {
            app.vars.state.favorites.push({ ...app.fn.stampAddedAt(track), addedAt: baseNow - i });
            addedFav = true;
          }
        }
        if (addedFav) {
          localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
          app.fn.updateFavoritesBadge();
          app.fn.updateFavoriteIcon();
          if (app.vars.state.currentView === 'favorites') app.fn.renderFavoritesView();
          app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
        }
      }

      if (playlistsToImport.length > 0) {
        for (let idx = 0; idx < playlistsToImport.length; idx++) {
          const pl = playlistsToImport[idx];
          const found = await app.fn.matchSpotifyTracks(pl.tracks || [], pl.name || 'Playlist');
          const syncUrl = pl.id ? `https://open.spotify.com/playlist/${pl.id}` : '';
          app.fn.createPlaylist(pl.name, found, pl.cover || '', {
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
      app.fn.dismissImportSpinnerToast();
      app.vars.showToast(err.message || 'Failed to import tracks', 'error');
    } finally {
      if (app.vars.btnConfirmSpotifyImport) app.vars.btnConfirmSpotifyImport.disabled = false;
      if (app.vars.btnCancelSpotifyImport) app.vars.btnCancelSpotifyImport.disabled = false;
      if (app.vars.btnSpPickFiles) app.vars.btnSpPickFiles.disabled = false;
      if (app.vars.btnSpLogin && app.vars.spClientIdInput) app.vars.btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(app.vars.spClientIdInput.value.trim());
      if (app.vars.spChkLikes) app.vars.spChkLikes.disabled = false;
      if (app.vars.spChkPlaylists) app.vars.spChkPlaylists.disabled = false;
      if (app.vars.spChkLikes2) app.vars.spChkLikes2.disabled = false;
      if (app.vars.spChkPlaylists2) app.vars.spChkPlaylists2.disabled = false;
      if (hasBusy && typeof window.endBusy === 'function') window.endBusy('import');
    }
  }

async function handleSpotifyFileImport() {
    const doLikes = !!(app.vars.spChkLikes && app.vars.spChkLikes.checked);
    const doPlaylists = !!(app.vars.spChkPlaylists && app.vars.spChkPlaylists.checked);

    if (!doLikes && !doPlaylists) {
      if (app.vars.spotifyStatus) {
        app.vars.spotifyStatus.textContent = 'Select at least Liked songs or Playlists';
        app.vars.spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        app.vars.spotifyStatus.classList.remove('hidden');
      }
      return;
    }

    const likesToImport = doLikes ? (app.vars.parsedSpotifyExport.likes || []) : [];
    const playlistsToImport = doPlaylists ? (app.vars.parsedSpotifyExport.playlists || []) : [];
    if (!likesToImport.length && !playlistsToImport.length) {
      if (app.vars.spotifyStatus) {
        app.vars.spotifyStatus.textContent = 'No tracks found in the selected files';
        app.vars.spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        app.vars.spotifyStatus.classList.remove('hidden');
      }
      return;
    }
    await runSpotifyImport({ likes: likesToImport, playlists: playlistsToImport });
  }

async function syncSpotifyAccountLibrary(options = {}) {
    const interactive = Boolean(options.interactive);
    if (app.vars.spotifySyncInFlight) {
      if (interactive) app.vars.showToast('Spotify sync is already in progress', 'info');
      return;
    }
    if (!navigator.onLine) {
      if (interactive) app.vars.showToast('Cannot sync Spotify while offline', 'warning');
      return;
    }

    const doLikes = interactive && app.vars.spChkLikes2
      ? Boolean(app.vars.spChkLikes2.checked)
      : localStorage.getItem(app.vars.SPOTIFY_SYNC_LIKES_KEY) !== '0';
    const doPlaylists = interactive && app.vars.spChkPlaylists2
      ? Boolean(app.vars.spChkPlaylists2.checked)
      : localStorage.getItem(app.vars.SPOTIFY_SYNC_PLAYLISTS_KEY) !== '0';

    if (!doLikes && !doPlaylists) {
      if (interactive && app.vars.spotifyStatus) {
        app.vars.spotifyStatus.textContent = 'Select at least Liked songs or Playlists';
        app.vars.spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        app.vars.spotifyStatus.classList.remove('hidden');
      }
      return;
    }

    if (interactive) {
      localStorage.setItem(app.vars.SPOTIFY_SYNC_LIKES_KEY, doLikes ? '1' : '0');
      localStorage.setItem(app.vars.SPOTIFY_SYNC_PLAYLISTS_KEY, doPlaylists ? '1' : '0');
      if (app.vars.spChkAutosync) setSpotifyAutosyncEnabled(app.vars.spChkAutosync.checked);
      closeSpotifyImportModal();
      app.fn.showImportSpinnerToast('Syncing Spotify library...');
    }

    app.vars.spotifySyncInFlight = true;
    const hasBusy = interactive && typeof window.beginBusy === 'function';
    if (hasBusy) window.beginBusy('import');

    try {
      const syncedLikeLedger = loadSpotifyIdLedger(app.vars.SPOTIFY_SYNCED_LIKES_KEY);
      for (const fav of (app.vars.state.favorites || [])) {
        if (fav && typeof fav.spotifyId === 'string' && fav.spotifyId) {
          syncedLikeLedger.add(fav.spotifyId);
        }
      }

      const knownPlaylistsLedger = loadSpotifyIdLedger(app.vars.SPOTIFY_KNOWN_PLAYLISTS_KEY);
      const knownSnapshots = {};
      for (const existing of (app.vars.state.playlists || [])) {
        if (existing && existing.spotifyId) {
          knownPlaylistsLedger.add(existing.spotifyId);
          if (existing.spotifySnapshotId) {
            knownSnapshots[existing.spotifyId] = existing.spotifySnapshotId;
          }
        }
      }

      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-library-sync`, {
        method: 'POST',
        headers: {
          ...app.vars.spotifyHeaders,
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
          app.vars.spotifyConnected = false;
          renderSpotifyConnectionUI({ connected: false, error: 'Spotify session expired. Sign in again.' });
        }
        if (interactive) {
          app.fn.dismissImportSpinnerToast();
          app.vars.showToast(data.error || 'Failed to sync Spotify library', 'error');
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
          app.fn.dismissImportSpinnerToast();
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
          app.fn.showImportSpinnerToast(`Syncing ${newRawLikes.length} liked song${newRawLikes.length === 1 ? '' : 's'}...`);
        }
        const matchedLikes = await app.fn.matchSpotifyTracks(newRawLikes, 'Liked Songs', null, { silent: true });
        const baseNow = Date.now();
        for (let i = 0; i < matchedLikes.length; i++) {
          const track = matchedLikes[i];
          if (track.spotifyId) syncedLikeLedger.add(track.spotifyId);
          if (!app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track))) {
            app.vars.state.favorites.push({ ...app.fn.stampAddedAt(track), addedAt: baseNow - i });
            addedLikesCount++;
          }
        }
        for (const raw of newRawLikes) {
          if (raw.spotifyId) syncedLikeLedger.add(raw.spotifyId);
        }
        saveSpotifyIdLedger(app.vars.SPOTIFY_SYNCED_LIKES_KEY, syncedLikeLedger);
        if (addedLikesCount > 0) {
          localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
          app.fn.updateFavoritesBadge();
          app.fn.updateFavoriteIcon();
          if (app.vars.state.currentView === 'favorites') app.fn.renderFavoritesView();
          app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
        }
      }

      const incomingPlaylists = Array.isArray(data.playlists) ? data.playlists : [];
      const changedPlaylistsTotal = incomingPlaylists.filter(p => p && !p.unchanged).length;
      let changedPlaylistIdx = 0;
      let playlistsMutated = false;
      for (const pl of incomingPlaylists) {
        if (!pl || !pl.name) continue;
        const existingPl = (app.vars.state.playlists || []).find(p => (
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
          app.fn.showImportSpinnerToast(`Syncing playlist ${changedPlaylistIdx}/${changedPlaylistsTotal}: ${pl.name}...`);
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
            const matchedNew = await app.fn.matchSpotifyTracks(unseenRaw, pl.name, null, { silent: true });
            if (!Array.isArray(existingPl.tracks)) existingPl.tracks = [];
            for (const mt of matchedNew) {
              if (!existingPl.tracks.some(et => app.fn.isSameTrack(et, mt))) {
                existingPl.tracks.push(app.fn.stampAddedAt(mt));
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
          if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === existingPl.id) {
            app.fn.openPlaylistDetail(existingPl.id);
          }
        } else {
          // Respect local deletions on background sync while importing brand-new Spotify playlists
          const deletedLocally = !interactive && pl.id && knownPlaylistsLedger.has(pl.id);
          if (deletedLocally) continue;
          const matchedTracks = (pl.tracks && pl.tracks.length > 0)
            ? await app.fn.matchSpotifyTracks(pl.tracks, pl.name, null, { silent: true })
            : [];
          const syncUrl = pl.id ? `https://open.spotify.com/playlist/${pl.id}` : '';
          app.fn.createPlaylist(pl.name, matchedTracks, pl.cover || '', {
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
        localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
        app.fn.renderPlaylistsList();
      }
      saveSpotifyIdLedger(app.vars.SPOTIFY_KNOWN_PLAYLISTS_KEY, knownPlaylistsLedger, 2000);

      const nowTs = Date.now();
      localStorage.setItem(app.vars.SPOTIFY_LAST_SYNC_KEY, String(nowTs));
      renderSpotifyConnectionUI({ connected: true, user: app.vars.spotifyAccountUser });

      const totalChanges = addedLikesCount + addedPlaylistTracksCount + createdPlaylistsCount;
      app.fn.dismissImportSpinnerToast();
      if (interactive) {
        if (totalChanges === 0) {
          app.vars.showToast('Spotify library is up to date', 'success');
        } else {
          const summary = [];
          if (addedLikesCount > 0) summary.push(`${addedLikesCount} liked song${addedLikesCount === 1 ? '' : 's'}`);
          if (createdPlaylistsCount > 0) summary.push(`${createdPlaylistsCount} playlist${createdPlaylistsCount === 1 ? '' : 's'}`);
          else if (addedPlaylistTracksCount > 0) summary.push(`${addedPlaylistTracksCount} playlist track${addedPlaylistTracksCount === 1 ? '' : 's'}`);
          app.vars.showToast(`Synced ${summary.join(' & ')} from Spotify`, 'success');
        }
      } else if (totalChanges > 0) {
        const addedTracksTotal = addedLikesCount + addedPlaylistTracksCount;
        app.vars.showToast(
          addedTracksTotal > 0
            ? `Auto-synced ${addedTracksTotal} new Spotify track${addedTracksTotal === 1 ? '' : 's'}`
            : `Auto-synced ${createdPlaylistsCount} new Spotify playlist${createdPlaylistsCount === 1 ? '' : 's'}`,
          'info'
        );
      }
    } catch (err) {
      if (interactive) {
        app.fn.dismissImportSpinnerToast();
        app.vars.showToast(err.message || 'Failed to sync Spotify library', 'error');
      }
    } finally {
      app.vars.spotifySyncInFlight = false;
      if (hasBusy && typeof window.endBusy === 'function') window.endBusy('import');
    }
  }

async function handleSpotifyLoginImport() {
    if (!app.vars.spotifyConnected) {
      await startOneClickSpotifyConnect({ autoImport: true });
      return;
    }
    await syncSpotifyAccountLibrary({ interactive: true });
  }

function refreshSpotifyAutoSyncTimer() {
    if (app.vars.spotifyAutoSyncInterval) {
      clearInterval(app.vars.spotifyAutoSyncInterval);
      app.vars.spotifyAutoSyncInterval = null;
    }
    if (app.vars.spotifyConnected && isSpotifyAutosyncEnabled()) {
      app.vars.spotifyAutoSyncInterval = setInterval(() => {
        if (app.vars.spotifyConnected && isSpotifyAutosyncEnabled() && !app.vars.spotifySyncInFlight) {
          syncSpotifyAccountLibrary({ interactive: false });
        }
      }, app.vars.SPOTIFY_AUTOSYNC_INTERVAL_MS);
    }
  }

async function handleSpotifyImportAction() {
    if (app.vars.currentSpotifyImportMode === 'file') {
      return handleSpotifyFileImport();
    }

    if (app.vars.currentSpotifyImportMode === 'login') {
      return handleSpotifyLoginImport();
    }

    const url = app.vars.spotifyImportUrl ? app.vars.spotifyImportUrl.value.trim() : '';
    if (!url) {
      const errInfo = classifyImportError('spotify', 404, 'invalid spotify playlist url');
      showImportError(app.vars.spotifyLinkError, errInfo);
      return;
    }

    clearImportError(app.vars.spotifyLinkError);
    const targetVal = app.vars.spotifyImportTarget ? app.vars.spotifyImportTarget.value : 'new';
    const doSync = !!document.getElementById('chk-sp-sync-playlist')?.checked;
    closeSpotifyImportModal();
    app.fn.showImportSpinnerToast('Importing playlist...');

    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-import?url=${encodeURIComponent(url)}`, { headers: app.vars.spotifyHeaders });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        app.fn.dismissImportSpinnerToast();
        const errInfo = classifyImportError('spotify', res.status, data);
        app.vars.showToast(errInfo.userMessage || 'Failed to import Spotify playlist', 'error');
        return;
      }

      const tracks = data.tracks;
      const foundTracks = await app.fn.matchSpotifyTracks(tracks, data.name || 'Spotify Playlist', null, { playlistCover: '' });

      if (targetVal === '__favorites__') {
        const existingMap = new Set(app.vars.state.favorites.map(f => app.fn.getTrackCanonicalId(f) || f.id));
        const newFavs = foundTracks.filter(t => !existingMap.has(app.fn.getTrackCanonicalId(t) || t.id));
        app.vars.state.favorites.push(...newFavs.map(app.fn.stampAddedAt));
        localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
        if (typeof app.fn.updateFavoritesBadge === 'function') app.fn.updateFavoritesBadge();
        if (typeof app.fn.updateFavoriteIcon === 'function') app.fn.updateFavoriteIcon();
        if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
        app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
      } else if (targetVal !== 'new' && targetVal !== '__new__') {
        const pl = app.vars.state.playlists.find(p => p.id === targetVal);
        if (pl) {
          if (!pl.cover && data.cover) pl.cover = data.cover;
          const existingIds = new Set(pl.tracks.map(t => t.id));
          const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
          pl.tracks.push(...newTracks.map(app.fn.stampAddedAt));
          localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
          app.fn.renderPlaylistsList();
          if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === targetVal) {
            app.fn.openPlaylistDetail(targetVal);
          }
          app.fn.hydrateMissingPlaylistCovers(pl);
        } else {
          app.fn.createPlaylist(data.name || 'Spotify Playlist', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? 'spotify' : '',
            importedPlatform: 'spotify',
            importedAt: Date.now(),
            lastSyncedAt: Date.now()
          });
        }
      } else {
        app.fn.createPlaylist(data.name || 'Spotify Playlist', foundTracks, data.cover || '', {
          syncEnabled: doSync,
          syncUrl: doSync ? url : '',
          syncPlatform: doSync ? 'spotify' : '',
          importedPlatform: 'spotify',
          importedAt: Date.now(),
          lastSyncedAt: Date.now()
        });
      }
    } catch (err) {
      app.fn.dismissImportSpinnerToast();
      const errInfo = classifyImportError('spotify', err, err.message);
      app.vars.showToast(errInfo.userMessage || 'Failed to import Spotify playlist', 'error');
    }
  }

async function importSpotifyTracksDirect(payload) {
    if (!payload) return null;
    try {
      let data = payload;
      if (!Array.isArray(data.tracks) || data.tracks.length === 0) {
        if (!data.url) return null;
        app.fn.showImportSpinnerToast('Importing Spotify playlist...');
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-import?url=${encodeURIComponent(data.url)}`, { headers: app.vars.spotifyHeaders });
        const fetched = await res.json().catch(() => ({}));
        if (!res.ok || !fetched.success || !Array.isArray(fetched.tracks) || fetched.tracks.length === 0) {
          app.fn.dismissImportSpinnerToast();
          app.vars.showToast(fetched.error || 'Failed to import Spotify playlist', 'error');
          return null;
        }
        data = { url: data.url, name: fetched.name, cover: fetched.cover, tracks: fetched.tracks };
      } else {
        app.fn.showImportSpinnerToast(`Importing "${data.name || 'Spotify Playlist'}"...`);
      }

      const foundTracks = await app.fn.matchSpotifyTracks(data.tracks, data.name || 'Spotify Playlist', null, { playlistCover: data.cover || '' });
      const created = app.fn.createPlaylist(data.name || 'Spotify Playlist', foundTracks, data.cover || '', {
        syncEnabled: Boolean(data.syncEnabled && data.url),
        syncUrl: data.url || '',
        syncPlatform: data.url ? 'spotify' : '',
        importedPlatform: 'spotify',
        importedAt: Date.now(),
        lastSyncedAt: Date.now()
      });
      return created;
    } catch (err) {
      app.fn.dismissImportSpinnerToast();
      const errInfo = classifyImportError('spotify', err, err.message);
      app.vars.showToast(errInfo.userMessage || 'Failed to import Spotify playlist', 'error');
      return null;
    }
  }

export function register() {
  app.fn.classifyImportError = classifyImportError;
  app.fn.showImportError = showImportError;
  app.fn.clearImportError = clearImportError;
  app.fn.attachDropdownSearch = attachDropdownSearch;
  app.fn.openSpotifyImportModal = openSpotifyImportModal;
  app.fn.closeSpotifyImportModal = closeSpotifyImportModal;
  app.fn.syncSpotifyAccountLibrary = syncSpotifyAccountLibrary;
  app.fn.setSpotifyAutosyncEnabled = setSpotifyAutosyncEnabled;
  app.fn.importSpotifyTracksDirect = importSpotifyTracksDirect;
}

export async function init() {
if (app.vars.spModesContainer) {
    app.vars.spModesContainer.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        setSpotifyImportMode(btn.dataset.mode);
      });
    });
  }
if (app.vars.spChkAutosync) {
    app.vars.spChkAutosync.checked = isSpotifyAutosyncEnabled();
    app.vars.spChkAutosync.addEventListener('change', () => {
      setSpotifyAutosyncEnabled(app.vars.spChkAutosync.checked);
    });
  }
if (app.vars.spChkLikes2) {
    app.vars.spChkLikes2.checked = localStorage.getItem(app.vars.SPOTIFY_SYNC_LIKES_KEY) !== '0';
    app.vars.spChkLikes2.addEventListener('change', () => {
      localStorage.setItem(app.vars.SPOTIFY_SYNC_LIKES_KEY, app.vars.spChkLikes2.checked ? '1' : '0');
    });
  }
if (app.vars.spChkPlaylists2) {
    app.vars.spChkPlaylists2.checked = localStorage.getItem(app.vars.SPOTIFY_SYNC_PLAYLISTS_KEY) !== '0';
    app.vars.spChkPlaylists2.addEventListener('change', () => {
      localStorage.setItem(app.vars.SPOTIFY_SYNC_PLAYLISTS_KEY, app.vars.spChkPlaylists2.checked ? '1' : '0');
    });
  }
if (app.vars.toggleSpotifyAutosync) {
    app.vars.toggleSpotifyAutosync.addEventListener('click', async () => {
      if (!app.vars.spotifyConnected) {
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
if (app.vars.btnSpotifySettingsSync) {
    app.vars.btnSpotifySettingsSync.addEventListener('click', () => {
      syncSpotifyAccountLibrary({ interactive: true });
    });
  }
if (app.vars.btnSpWebLogin) {
    app.vars.btnSpWebLogin.addEventListener('click', () => {
      startOneClickSpotifyConnect({ autoImport: true });
    });
  }
if (app.vars.btnSpDisconnect) {
    app.vars.btnSpDisconnect.addEventListener('click', async () => {
      try {
        if (window.electronAPI && typeof window.electronAPI.spotifyWebLogout === 'function') {
          await window.electronAPI.spotifyWebLogout();
        }
      } catch (_) {}
      try {
        await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-logout`, { headers: app.vars.spotifyHeaders });
      } catch (_) {}
      app.vars.spotifyConnected = false;
      app.vars.spotifyAccountUser = null;
      renderSpotifyConnectionUI({ connected: false, user: null });
      refreshSpotifyAutoSyncTimer();
      app.vars.showToast('Disconnected from Spotify', 'info');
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
if (app.vars.spClientIdInput) {
    const savedId = localStorage.getItem('ailu_spotify_client_id') || '';
    app.vars.spClientIdInput.value = savedId;
    if (app.vars.btnSpLogin) {
      app.vars.btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(savedId.trim());
    }
    app.vars.spClientIdInput.addEventListener('input', () => {
      const val = app.vars.spClientIdInput.value.trim();
      localStorage.setItem('ailu_spotify_client_id', val);
      if (app.vars.btnSpLogin) {
        app.vars.btnSpLogin.disabled = !/^[a-f0-9]{32}$/i.test(val);
      }
    });
  }
if (app.vars.btnSpLogin) {
    app.vars.btnSpLogin.addEventListener('click', async () => {
      const clientId = app.vars.spClientIdInput ? app.vars.spClientIdInput.value.trim() : '';
      if (!/^[a-f0-9]{32}$/i.test(clientId)) {
        if (app.vars.spLoginStatus) {
          app.vars.spLoginStatus.textContent = 'Invalid Client ID';
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        }
        return;
      }

      if (app.vars.spLoginStatus) {
        app.vars.spLoginStatus.textContent = 'Starting login...';
        app.vars.spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
      }

      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-auth-start?clientId=${encodeURIComponent(clientId)}`, { headers: app.vars.spotifyHeaders });
        const data = await res.json();
        if (!data.success) {
          if (app.vars.spLoginStatus) {
            app.vars.spLoginStatus.textContent = data.error || 'Failed to start auth';
            app.vars.spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
          }
          return;
        }

        if (app.vars.spRedirectUri && data.redirectUri) {
          app.vars.spRedirectUri.textContent = data.redirectUri;
        }

        if (window.electronAPI && typeof window.electronAPI.openExternal === 'function') {
          window.electronAPI.openExternal(data.url);
        } else {
          window.open(data.url, '_blank');
        }

        if (app.vars.spLoginStatus) {
          app.vars.spLoginStatus.textContent = 'Waiting for login in browser...';
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-on-surface-variant)';
        }

        if (app.vars.spLoginPollTimer) clearInterval(app.vars.spLoginPollTimer);
        let elapsed = 0;
        app.vars.spLoginPollTimer = setInterval(async () => {
          elapsed += 2000;
          if (elapsed > 180000) {
            clearInterval(app.vars.spLoginPollTimer);
            app.vars.spLoginPollTimer = null;
            if (app.vars.spLoginStatus) {
              app.vars.spLoginStatus.textContent = 'Login timed out';
              app.vars.spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
            }
            return;
          }
          try {
            const sRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/spotify-status`, { headers: app.vars.spotifyHeaders });
            const sData = await sRes.json();
            if (sData.connected) {
              clearInterval(app.vars.spLoginPollTimer);
              app.vars.spLoginPollTimer = null;
              renderSpotifyConnectionUI(sData);
              setSpotifyAutosyncEnabled(app.vars.spChkAutosync ? app.vars.spChkAutosync.checked : true);
              if (app.vars.spotifyModal && !app.vars.spotifyModal.classList.contains('hidden') && app.vars.currentSpotifyImportMode === 'login') {
                syncSpotifyAccountLibrary({ interactive: true });
              }
            } else if (sData.error) {
              clearInterval(app.vars.spLoginPollTimer);
              app.vars.spLoginPollTimer = null;
              renderSpotifyConnectionUI(sData);
              return;
            }
          } catch (_) {}
        }, 2000);
      } catch (err) {
        if (app.vars.spLoginStatus) {
          app.vars.spLoginStatus.textContent = err.message || 'Error connecting to server';
          app.vars.spLoginStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        }
      }
    });
  }
if (app.vars.btnSpPickFiles && app.vars.spFileInput) {
    app.vars.btnSpPickFiles.addEventListener('click', () => app.vars.spFileInput.click());
    app.vars.spFileInput.addEventListener('change', async () => {
      app.vars.parsedSpotifyExport = { likes: [], playlists: [] };
      const files = Array.from(app.vars.spFileInput.files || []);
      if (!files.length) {
        if (app.vars.spFileInfo) app.vars.spFileInfo.textContent = 'No files selected';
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
                app.vars.parsedSpotifyExport.likes.push({ title: String(title).trim(), artist: String(artist).trim(), duration });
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
                app.vars.parsedSpotifyExport.playlists.push({ name: plName, tracks: plTracks });
              }
            }
          }
        } catch (e) {}
      }
      if (app.vars.spFileInfo) app.vars.spFileInfo.textContent = names.join(', ');
    });
  }
if (app.vars.spotifyTargetTrigger && app.vars.spotifyTargetDropdown) {
    app.vars.spotifyTargetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      app.vars.spotifyTargetDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      app.vars.spotifyTargetDropdown.classList.remove('open');
    });
  }
setTimeout(async () => {
    const status = await checkSpotifyAuthStatus();
    if (status && status.connected && isSpotifyAutosyncEnabled()) {
      refreshSpotifyAutoSyncTimer();
      setTimeout(() => {
        if (app.vars.spotifyConnected && isSpotifyAutosyncEnabled()) {
          syncSpotifyAccountLibrary({ interactive: false });
        }
      }, 4500);
    }
  }, 3500);
if (app.vars.btnOpenSpotifyImport) app.vars.btnOpenSpotifyImport.addEventListener('click', () => openSpotifyImportModal('login', false));
const btnCpmSpotify = document.getElementById('btn-cpm-spotify');
if (btnCpmSpotify) btnCpmSpotify.addEventListener('click', () => {
    document.getElementById('create-playlist-modal')?.classList.add('hidden');
    openSpotifyImportModal('login', true);
    const card = document.querySelector('#spotify-import-modal .dialog-card');
    if (card) {
      card.classList.remove('cpm-slide-from-right');
      void card.offsetWidth;
      card.classList.add('cpm-slide-from-right');
      setTimeout(() => card.classList.remove('cpm-slide-from-right'), 250);
    }
  });
const btnCpmApple = document.getElementById('btn-cpm-apple');
if (btnCpmApple) btnCpmApple.addEventListener('click', () => {
    document.getElementById('create-playlist-modal')?.classList.add('hidden');
    app.fn.openAppleImportModal();
    if (app.vars.appleModal) app.vars.appleModal._openedFromCpm = true;
    const card = document.querySelector('#apple-import-modal .dialog-card');
    if (card) {
      card.classList.remove('cpm-slide-from-right');
      void card.offsetWidth;
      card.classList.add('cpm-slide-from-right');
      setTimeout(() => card.classList.remove('cpm-slide-from-right'), 250);
    }
  });
if (app.vars.btnCancelSpotifyImport) app.vars.btnCancelSpotifyImport.addEventListener('click', closeSpotifyImportModal);
if (app.vars.btnConfirmSpotifyImport) app.vars.btnConfirmSpotifyImport.addEventListener('click', handleSpotifyImportAction);
if (app.vars.spotifyImportUrl) {
    app.vars.spotifyImportUrl.addEventListener('input', () => clearImportError(app.vars.spotifyLinkError));
    app.vars.spotifyImportUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSpotifyImportAction();
      }
    });
  }
  app.vars.appleModal = document.getElementById('apple-import-modal');
  app.vars.btnOpenAppleImport = document.getElementById('btn-open-apple-import');
  app.vars.btnCancelAppleImport = document.getElementById('btn-cancel-apple-import');
  app.vars.btnConfirmAppleImport = document.getElementById('btn-confirm-apple-import');
  app.vars.appleImportUrl = document.getElementById('apple-import-url');
  app.vars.appleLinkError = document.getElementById('apple-link-error');
  app.vars.appleImportTarget = document.getElementById('apple-import-target');
  app.vars.appleTargetDropdown = document.getElementById('apple-target-dropdown');
  app.vars.appleTargetTrigger = document.getElementById('apple-target-trigger');
  app.vars.appleTargetLabel = document.getElementById('apple-target-label');
  app.vars.appleTargetMenu = document.getElementById('apple-target-menu');
  app.vars.appleModesContainer = document.getElementById('apple-modes');
  app.vars.btnApplePickFiles = document.getElementById('btn-apple-pick-files');
  app.vars.appleFileInput = document.getElementById('apple-file-input');
  app.vars.appleFileInfo = document.getElementById('apple-file-info');
  app.vars.appleChkContainer = document.getElementById('apple-chk-container');
  app.vars.appleChkLikes = document.getElementById('apple-chk-likes');
  app.vars.appleChkPlaylists = document.getElementById('apple-chk-playlists');
  app.vars.appleFileSummary = document.getElementById('apple-file-summary');
  app.vars.appleProgressWrap = document.getElementById('apple-import-progress-wrap');
  app.vars.appleWavyContainer = document.getElementById('apple-import-wavy-container');
const appleProgressLabel = document.getElementById('apple-import-progress-label');
  app.vars.appleStatus = document.getElementById('apple-import-status');
  app.vars.appleBtnIcon = document.getElementById('apple-import-btn-icon');
  app.vars.appleBtnText = document.getElementById('apple-import-btn-text');
  app.vars.currentAppleImportMode = 'link';
  app.vars.parsedAppleExport = { likes: [], playlists: [] };
}
