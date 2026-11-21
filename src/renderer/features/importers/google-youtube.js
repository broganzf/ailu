import { app } from '../../runtime/app-context.js';


async function checkGoogleAuthStatus() {
    try {
      if (window.electronAPI && window.electronAPI.googleAuthStatus) {
        const res = await window.electronAPI.googleAuthStatus();
        app.vars.googleConnected = !!(res && res.loggedIn);
        app.vars.googleUser = (res && res.user) ? res.user : null;
      } else {
        app.vars.googleConnected = false;
        app.vars.googleUser = null;
      }
    } catch (e) {
      app.vars.googleConnected = false;
      app.vars.googleUser = null;
    }
    updateGoogleAuthUI();
  }

function openGoogleLoginFallback() {
    const url = 'https://accounts.google.com/ServiceLogin?service=youtube';
    if (window.electronAPI && typeof window.electronAPI.openExternal === 'function') {
      window.electronAPI.openExternal(url);
    } else {
      window.open(url, '_blank');
    }
  }

function ensureGoogleLoginFallbackButtons() {
    let btnGoogleFallback = document.getElementById('btn-google-fallback-login');
    if (!btnGoogleFallback && app.vars.btnGoogleLogin && app.vars.btnGoogleLogin.parentNode) {
      btnGoogleFallback = document.createElement('button');
      btnGoogleFallback.type = 'button';
      btnGoogleFallback.id = 'btn-google-fallback-login';
      btnGoogleFallback.className = 'btn-outline-pill hidden';
      btnGoogleFallback.textContent = 'Open in browser';
      btnGoogleFallback.title = 'Open Google sign-in in your default browser';
      btnGoogleFallback.addEventListener('click', () => {
        openGoogleLoginFallback();
        app.vars.showToast('Opened Google sign-in in browser.', 'info');
      });
      app.vars.btnGoogleLogin.parentNode.insertBefore(btnGoogleFallback, app.vars.googleLoginStatus);
    }

    let btnAdvYtFallback = document.getElementById('btn-adv-yt-fallback-login');
    const advLogin = document.getElementById('btn-adv-yt-login');
    if (!btnAdvYtFallback && advLogin && advLogin.parentNode) {
      btnAdvYtFallback = document.createElement('button');
      btnAdvYtFallback.type = 'button';
      btnAdvYtFallback.id = 'btn-adv-yt-fallback-login';
      btnAdvYtFallback.className = 'btn-outline-pill hidden';
      btnAdvYtFallback.style.height = '32px';
      btnAdvYtFallback.style.padding = '0 12px';
      btnAdvYtFallback.style.fontSize = '12.5px';
      btnAdvYtFallback.textContent = 'Open in browser';
      btnAdvYtFallback.title = 'Open Google sign-in in your default browser';
      btnAdvYtFallback.addEventListener('click', () => {
        openGoogleLoginFallback();
        app.vars.showToast('Opened Google sign-in in browser.', 'info');
      });
      advLogin.parentNode.appendChild(btnAdvYtFallback);
    }

    let btnYtPlaybackFallback = document.getElementById('btn-yt-playback-fallback-login');
    if (!btnYtPlaybackFallback && app.vars.btnYoutubePlaybackLogin && app.vars.btnYoutubePlaybackLogin.parentNode) {
      btnYtPlaybackFallback = document.createElement('button');
      btnYtPlaybackFallback.type = 'button';
      btnYtPlaybackFallback.id = 'btn-yt-playback-fallback-login';
      btnYtPlaybackFallback.className = 'btn-outline-pill hidden';
      btnYtPlaybackFallback.textContent = 'Open in browser';
      btnYtPlaybackFallback.title = 'Open Google sign-in in your default browser';
      btnYtPlaybackFallback.addEventListener('click', () => {
        openGoogleLoginFallback();
        app.vars.showToast('Opened Google sign-in in browser.', 'info');
      });
      app.vars.btnYoutubePlaybackLogin.parentNode.appendChild(btnYtPlaybackFallback);
    }
  }

function updateGoogleAuthUI() {
    ensureGoogleLoginFallbackButtons();
    const btnGoogleFallback = document.getElementById('btn-google-fallback-login');
    const btnAdvYtFallback = document.getElementById('btn-adv-yt-fallback-login');
    if (app.vars.googleConnected) {
      if (btnGoogleFallback) btnGoogleFallback.classList.add('hidden');
      if (btnAdvYtFallback) btnAdvYtFallback.classList.add('hidden');
    }
    if (app.vars.googleLoginStatus) {
      if (app.vars.googleConnected) {
        const u = app.vars.googleUser;
        const avatar = u ? (u.avatar || u.avatarUrl) : '';
        const name = u ? (u.name || u.handle) : '';
        const handle = u && u.handle && u.name && u.handle !== u.name ? u.handle : '';
        if (name) {
          app.vars.googleLoginStatus.innerHTML = `
            <span class="yt-auth-user-badge">
              ${avatar ? `<img class="yt-auth-avatar" src="${app.vars.escapeHtml(avatar)}" alt="" onerror="this.style.display='none'">` : ''}
              <span class="yt-auth-user-text">
                <span class="yt-auth-user-name">${app.vars.escapeHtml(name)}</span>
                ${handle ? `<span class="yt-auth-user-handle">${app.vars.escapeHtml(handle)}</span>` : ''}
              </span>
            </span>
          `;
          app.vars.googleLoginStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
        } else {
          app.vars.googleLoginStatus.textContent = 'Connected';
          app.vars.googleLoginStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
        }
      } else {
        app.vars.googleLoginStatus.textContent = 'Not connected';
        app.vars.googleLoginStatus.style.color = 'var(--md-sys-color-outline)';
      }
    }
    if (app.vars.btnGoogleLogin) {
      app.vars.btnGoogleLogin.textContent = app.vars.googleConnected ? 'Switch account' : 'Log in with Google';
    }
    if (app.vars.btnGoogleLogout) {
      app.vars.btnGoogleLogout.classList.toggle('hidden', !app.vars.googleConnected);
    }
    if (app.vars.currentLinkImportMode === 'login' && app.vars.btnConfirmLinkImport && app.vars.btnConfirmLinkImport.dataset.action !== 'done') {
      app.vars.btnConfirmLinkImport.disabled = !app.vars.googleConnected;
    }
    const advStatus = document.getElementById('adv-yt-auth-status');
    const btnAdvLogin = document.getElementById('btn-adv-yt-login');
    const btnAdvLogout = document.getElementById('btn-adv-yt-logout');
    if (advStatus) {
      if (app.vars.googleConnected) {
        const u = app.vars.googleUser;
        const avatar = u ? (u.avatar || u.avatarUrl) : '';
        const name = u ? (u.name || u.handle) : '';
        const handle = u && u.handle && u.name && u.handle !== u.name ? u.handle : '';
        if (name) {
          advStatus.innerHTML = `
            <span class="yt-auth-user-badge">
              ${avatar ? `<img class="yt-auth-avatar" src="${app.vars.escapeHtml(avatar)}" alt="" onerror="this.style.display='none'">` : ''}
              <span class="yt-auth-user-text">
                <span>Connected as <strong style="color: var(--md-sys-color-primary);">${app.vars.escapeHtml(name)}</strong>${handle ? ` (${app.vars.escapeHtml(handle)})` : ''}</span>
              </span>
            </span>
          `;
          advStatus.style.color = 'var(--md-sys-color-primary)';
        } else {
          advStatus.textContent = 'Connected to import your YouTube library';
          advStatus.style.color = 'var(--md-sys-color-primary)';
        }
      } else {
        advStatus.textContent = 'Sign in to import your YouTube library';
        advStatus.style.color = '';
      }
    }
    if (btnAdvLogin) {
      btnAdvLogin.textContent = app.vars.googleConnected ? 'Switch account' : 'Sign in';
    }
    if (btnAdvLogout) {
      btnAdvLogout.classList.toggle('hidden', !app.vars.googleConnected);
    }
  }

function updateYoutubePlaybackAuthUI(loggedIn) {
    ensureGoogleLoginFallbackButtons();
    const btnYtPlaybackFallback = document.getElementById('btn-yt-playback-fallback-login');
    if (loggedIn && btnYtPlaybackFallback) {
      btnYtPlaybackFallback.classList.add('hidden');
    }
    if (app.vars.youtubePlaybackAuthStatus) {
      app.vars.youtubePlaybackAuthStatus.textContent = loggedIn
        ? 'YouTube session saved locally'
        : 'Sign in to reduce YouTube stream delays';
      app.vars.youtubePlaybackAuthStatus.style.color = loggedIn ? 'var(--md-sys-color-primary)' : '';
    }
    if (app.vars.btnYoutubePlaybackLogin) app.vars.btnYoutubePlaybackLogin.classList.toggle('hidden', !!loggedIn);
    if (app.vars.btnYoutubePlaybackLogout) app.vars.btnYoutubePlaybackLogout.classList.toggle('hidden', !loggedIn);
  }

async function checkYoutubePlaybackAuthStatus() {
    if (!window.electronAPI || !window.electronAPI.youtubePlaybackStatus) return;
    try {
      const result = await window.electronAPI.youtubePlaybackStatus();
      updateYoutubePlaybackAuthUI(!!(result && result.loggedIn));
    } catch (error) {
      app.vars.showToast(`Could not check YouTube playback sign-in: ${error.message || error}`, 'error');
    }
  }

function setLinkImportMode(mode) {
    app.vars.currentLinkImportMode = mode || 'link';
    if (app.vars.linkModesContainer) {
      app.vars.linkModesContainer.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === app.vars.currentLinkImportMode);
      });
    }
    app.fn.clearImportError(app.vars.linkImportError);
    if (app.vars.linkImportModal) {
      app.vars.linkImportModal.querySelectorAll('.link-pane').forEach(pane => {
        pane.classList.toggle('hidden', pane.dataset.mode !== app.vars.currentLinkImportMode);
      });
    }
    if (app.vars.linkImportStatus) {
      app.vars.linkImportStatus.classList.add('hidden');
      app.vars.linkImportStatus.textContent = '';
      app.vars.linkImportStatus.style.color = '';
    }
    if (app.vars.btnConfirmLinkImport && app.vars.btnConfirmLinkImport.dataset.action !== 'done') {
      app.vars.btnConfirmLinkImport.disabled = app.vars.currentLinkImportMode === 'login' ? !app.vars.googleConnected : false;
      if (app.vars.linkImportBtnText) app.vars.linkImportBtnText.textContent = 'Import';
    }
    if (app.vars.currentLinkImportMode === 'login') {
      checkGoogleAuthStatus();
    }
  }

function populateTargetDropdown(selectId, triggerId, dropdownId, menuId, labelId, defaultText, initialOptions = [{ value: 'new', label: defaultText }], playlistLabel = playlist => playlist.name || 'untitled') {
    const sel = document.getElementById(selectId);
    const trig = document.getElementById(triggerId);
    const drop = document.getElementById(dropdownId);
    const menu = document.getElementById(menuId);
    const lbl = document.getElementById(labelId);
    if (!sel || !menu) return;

    sel.innerHTML = '';
    menu.innerHTML = '';
    initialOptions.forEach((option, index) => {
      const selectOption = document.createElement('option');
      selectOption.value = option.value;
      selectOption.textContent = option.label;
      sel.appendChild(selectOption);

      const menuOption = document.createElement('button');
      menuOption.type = 'button';
      menuOption.className = `m3-dropdown-option${index === 0 ? ' selected' : ''}`;
      menuOption.dataset.value = option.value;
      menuOption.textContent = option.label;
      menuOption.setAttribute('role', 'option');
      menuOption.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
      menu.appendChild(menuOption);
    });
    if (lbl) lbl.textContent = initialOptions[0].label;
    if (trig) trig.setAttribute('aria-expanded', 'false');

    (app.vars.state.playlists || []).forEach(p => {
      const label = playlistLabel(p);
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = label;
      sel.appendChild(opt);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'm3-dropdown-option';
      btn.dataset.value = p.id;
      btn.textContent = label;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');
      menu.appendChild(btn);
    });
    app.fn.attachDropdownSearch(menu);

    if (trig && drop && !trig._dropdownBound) {
      trig._dropdownBound = true;
      trig.addEventListener('click', (e) => {

        e.stopPropagation();
        drop.classList.toggle('open');
        trig.setAttribute('aria-expanded', drop.classList.contains('open') ? 'true' : 'false');
      });
      document.addEventListener('click', () => {
        drop.classList.remove('open');
        trig.setAttribute('aria-expanded', 'false');
      });
    }

    menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        sel.value = val;
        if (lbl) lbl.textContent = opt.textContent;
        menu.querySelectorAll('.m3-dropdown-option').forEach(o => {
          o.classList.remove('selected');
          o.setAttribute('aria-selected', 'false');
        });
        opt.classList.add('selected');
        opt.setAttribute('aria-selected', 'true');
        if (drop) drop.classList.remove('open');
        if (trig) trig.setAttribute('aria-expanded', 'false');
      });
    });
  }

async function performGoogleLogin() {
    if (window.electronAPI && window.electronAPI.googleLogin) {
      if (app.vars.googleLoginStatus) {
        app.vars.googleLoginStatus.textContent = 'Signing in...';
        app.vars.googleLoginStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
      }
      const advStatus = document.getElementById('adv-yt-auth-status');
      if (advStatus) {
        advStatus.textContent = 'Signing in...';
        advStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
      }
      try {
        const res = await window.electronAPI.googleLogin();
        if (res && res.loggedIn) {
          app.vars.googleConnected = true;
          app.vars.googleUser = res.user || null;
          updateGoogleAuthUI();
          updateYoutubePlaybackAuthUI(true);
          app.vars.showToast('Signed in to YouTube!', 'success');
          return;
        }
      } catch (err) {
        console.warn('Google login error:', err);
      }
      await checkGoogleAuthStatus();
      checkYoutubePlaybackAuthStatus();
    } else {
      openGoogleLoginFallback();
      app.vars.showToast('Opening Google sign-in in your default browser...', 'info');
    }
  }

function openLinkImportModal(platform = '') {
    if (!app.vars.linkImportModal) return;
    app.vars.currentLinkImportPlatform = platform || 'youtube';
    app.fn.clearImportError(app.vars.linkImportError);

    const titleEl = document.getElementById('link-import-title');
    if (titleEl) {
      if (platform === 'youtube') titleEl.textContent = 'Import from YouTube';
      else if (platform === 'ytmusic') titleEl.textContent = 'Import from YouTube Music';
      else if (platform === 'soundcloud') titleEl.textContent = 'Import from SoundCloud';
      else if (platform === 'yandex') titleEl.textContent = 'Import from Yandex Music';
      else if (platform === 'deezer') titleEl.textContent = 'Import from Deezer';
      else if (platform === 'tiktok') titleEl.textContent = 'Import from TikTok';
      else if (platform === 'vk') titleEl.textContent = 'Import from VK Music';
      else titleEl.textContent = 'Import from link';
    }

    if (app.vars.linkModesContainer) {
      if (platform === 'soundcloud' || platform === 'yandex' || platform === 'deezer' || platform === 'tiktok' || platform === 'vk') {
        app.vars.linkModesContainer.classList.add('hidden');
      } else {
        app.vars.linkModesContainer.classList.remove('hidden');
      }
    }

    const vkTextEl = document.getElementById('vk-import-text');
    if (vkTextEl) {
      if (platform === 'vk') {
        vkTextEl.classList.remove('hidden');
        vkTextEl.value = '';
      } else {
        vkTextEl.classList.add('hidden');
        vkTextEl.value = '';
      }
    }

    setLinkImportMode('link');

    if (app.vars.linkImportUrl) {
      app.vars.linkImportUrl.value = '';
      app.vars.linkImportUrl.disabled = false;
      if (platform === 'youtube') {
        app.vars.linkImportUrl.placeholder = 'Paste a YouTube playlist or video link';
      } else if (platform === 'ytmusic') {
        app.vars.linkImportUrl.placeholder = 'Paste a YouTube Music link';
      } else if (platform === 'soundcloud') {
        app.vars.linkImportUrl.placeholder = 'Paste a SoundCloud playlist or track link';
      } else if (platform === 'yandex') {
        app.vars.linkImportUrl.placeholder = 'Paste a Yandex Music playlist, album or track link';
      } else if (platform === 'deezer') {
        app.vars.linkImportUrl.placeholder = 'Paste a Deezer public playlist link';
      } else if (platform === 'tiktok') {
        app.vars.linkImportUrl.placeholder = 'Paste a TikTok video or sound link';
      } else if (platform === 'vk') {
        app.vars.linkImportUrl.placeholder = 'Paste a public VK playlist link (optional)';
      } else {
        app.vars.linkImportUrl.placeholder = 'Paste a YouTube, YouTube Music, SoundCloud, Yandex Music or Deezer link';
      }
    }

    populateTargetDropdown(
      'link-import-target',
      'link-target-trigger',
      'link-target-dropdown',
      'link-target-menu',
      'link-target-label',
      'Create new playlist',
      [
        { value: '__new__', label: 'Create new playlist' },
        { value: '__favorites__', label: 'Add directly to Favorites' }
      ],
      playlist => `Merge into: ${playlist.name || 'untitled'}`
    );
    populateTargetDropdown('google-import-target', 'google-target-trigger', 'google-target-dropdown', 'google-target-menu', 'google-target-label', 'Separate playlists');

    if (app.vars.linkImportProgressWrap) app.vars.linkImportProgressWrap.classList.add('hidden');
    if (app.vars.linkImportWavyContainer) app.vars.linkImportWavyContainer.innerHTML = '';

    if (app.vars.linkImportStatus) {
      app.vars.linkImportStatus.classList.add('hidden');
      app.vars.linkImportStatus.textContent = '';
      app.vars.linkImportStatus.style.color = '';
    }

    if (app.vars.btnConfirmLinkImport) {
      app.vars.btnConfirmLinkImport.disabled = false;
      app.vars.btnConfirmLinkImport.dataset.action = 'import';
      if (app.vars.linkImportBtnText) app.vars.linkImportBtnText.textContent = 'Import';
    }
    if (app.vars.btnCancelLinkImport) app.vars.btnCancelLinkImport.disabled = false;

    checkGoogleAuthStatus();
    app.fn.openModal(app.vars.linkImportModal);
    if (app.vars.linkImportUrl) app.vars.linkImportUrl.focus();
  }

function closeLinkImportModal() {
    if (app.vars.linkImportModal) app.fn.closeModal(app.vars.linkImportModal);
  }

async function handleLinkImportAction() {
    if (app.vars.btnConfirmLinkImport && app.vars.btnConfirmLinkImport.dataset.action === 'done') {
      closeLinkImportModal();
      return;
    }

    if (app.vars.currentLinkImportMode === 'login') {
      await handleGoogleLoginImport();
      return;
    }

    app.fn.clearImportError(app.vars.linkImportError);
    const url = app.vars.linkImportUrl ? app.vars.linkImportUrl.value.trim() : '';
    const vkText = (document.getElementById('vk-import-text')?.value || '').trim();
    if (!url && !(app.vars.currentLinkImportPlatform === 'vk' && vkText)) {
      const errInfo = app.fn.classifyImportError('link', 404, 'unsupported link');
      app.fn.showImportError(app.vars.linkImportError, errInfo);
      return;
    }

    const doSync = !!document.getElementById('chk-link-sync-playlist')?.checked;
    closeLinkImportModal();
    app.fn.showImportSpinnerToast('Importing playlist...');

    if (app.vars.currentLinkImportPlatform === 'tiktok' || url.includes('tiktok.com')) {
      const hasBusy = typeof window.beginBusy === 'function';
      if (hasBusy) window.beginBusy('import');

      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tiktok-import?url=${encodeURIComponent(url)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          app.fn.dismissImportSpinnerToast();
          const errInfo = app.fn.classifyImportError('link', res.status, data);
          app.vars.showToast(errInfo.userMessage || 'Failed to import TikTok track', 'error');
          return;
        }

        const foundTracks = await app.fn.matchSpotifyTracks(data.tracks, data.name || 'TikTok Track', null, { playlistCover: data.cover || '' });

        const targetSel = document.getElementById('link-import-target');
        const targetPlId = targetSel ? targetSel.value : '__new__';
        if (targetPlId === '__favorites__') {
          const existingMap = new Set(app.vars.state.favorites.map(f => app.fn.getTrackCanonicalId(f) || f.id));
          const newFavs = foundTracks.filter(t => !existingMap.has(app.fn.getTrackCanonicalId(t) || t.id));
          app.vars.state.favorites.push(...newFavs.map(app.fn.stampAddedAt));
          localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
          if (typeof app.fn.updateFavoritesBadge === 'function') app.fn.updateFavoritesBadge();
          if (typeof app.fn.updateFavoriteIcon === 'function') app.fn.updateFavoriteIcon();
          if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
          app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
        } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
          const targetPl = app.vars.state.playlists.find(p => p.id === targetPlId);
          if (targetPl) {
            if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
            const existingIds = new Set(targetPl.tracks.map(t => t.id));
            const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
            targetPl.tracks.push(...newTracks.map(app.fn.stampAddedAt));
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === targetPlId) {
              app.fn.openPlaylistDetail(targetPlId);
            }
            app.fn.hydrateMissingPlaylistCovers(targetPl);
          } else {
            app.fn.createPlaylist(data.name || 'TikTok Track', foundTracks, data.cover || '', {
              syncEnabled: doSync,
              syncUrl: doSync ? url : '',
              syncPlatform: doSync ? 'tiktok' : '',
              importedPlatform: 'tiktok',
              importedAt: Date.now(),
              lastSyncedAt: doSync ? Date.now() : 0
            });
          }
        } else {
          app.fn.createPlaylist(data.name || 'TikTok Track', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? 'tiktok' : '',
            importedPlatform: 'tiktok',
            importedAt: Date.now(),
            lastSyncedAt: doSync ? Date.now() : 0
          });
        }
      } catch (err) {
        app.fn.dismissImportSpinnerToast();
        const errInfo = app.fn.classifyImportError('link', err, err.message);
        app.vars.showToast(errInfo.userMessage || 'Failed to import TikTok track', 'error');
      } finally {
        if (hasBusy && typeof endBusy === 'function') {
          window.endBusy('import');
        }
      }
      return;
    }

    if (app.vars.currentLinkImportPlatform === 'vk' || url.includes('vk.com')) {
      const hasBusy = typeof window.beginBusy === 'function';
      if (hasBusy) window.beginBusy('import');

      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/vk-import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, text: vkText })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          app.fn.dismissImportSpinnerToast();
          const errInfo = app.fn.classifyImportError('link', res.status, data);
          app.vars.showToast(errInfo.userMessage || 'Failed to import VK Music', 'error');
          return;
        }

        const foundTracks = await app.fn.matchSpotifyTracks(data.tracks, data.name || 'VK Music', null, { playlistCover: data.cover || '' });

        const targetSel = document.getElementById('link-import-target');
        const targetPlId = targetSel ? targetSel.value : '__new__';
        if (targetPlId === '__favorites__') {
          const existingMap = new Set(app.vars.state.favorites.map(f => app.fn.getTrackCanonicalId(f) || f.id));
          const newFavs = foundTracks.filter(t => !existingMap.has(app.fn.getTrackCanonicalId(t) || t.id));
          app.vars.state.favorites.push(...newFavs.map(app.fn.stampAddedAt));
          localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
          if (typeof app.fn.updateFavoritesBadge === 'function') app.fn.updateFavoritesBadge();
          if (typeof app.fn.updateFavoriteIcon === 'function') app.fn.updateFavoriteIcon();
          if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
          app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
        } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
          const targetPl = app.vars.state.playlists.find(p => p.id === targetPlId);
          if (targetPl) {
            if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
            const existingIds = new Set(targetPl.tracks.map(t => t.id));
            const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
            targetPl.tracks.push(...newTracks.map(app.fn.stampAddedAt));
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === targetPlId) {
              app.fn.openPlaylistDetail(targetPlId);
            }
            app.fn.hydrateMissingPlaylistCovers(targetPl);
          } else {
            app.fn.createPlaylist(data.name || 'VK Music', foundTracks, data.cover || '', {
              syncUrl: url,
              syncPlatform: 'vk',
              importedPlatform: 'vk',
              importedAt: Date.now()
            });
          }
        } else {
          app.fn.createPlaylist(data.name || 'VK Music', foundTracks, data.cover || '', {
            syncUrl: url,
            syncPlatform: 'vk',
            importedPlatform: 'vk',
            importedAt: Date.now()
          });
        }
      } catch (err) {
        app.fn.dismissImportSpinnerToast();
        const errInfo = app.fn.classifyImportError('link', err, err.message);
        app.vars.showToast(errInfo.userMessage || 'Failed to import VK Music', 'error');
      } finally {
        if (hasBusy && typeof endBusy === 'function') {
          window.endBusy('import');
        }
      }
      return;
    }

    if (app.vars.currentLinkImportPlatform === 'yandex' || url.includes('music.yandex.') || url.includes('yandex.')) {
      const hasBusy = typeof window.beginBusy === 'function';
      if (hasBusy) window.beginBusy('import');

      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/yandex-import?url=${encodeURIComponent(url)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          app.fn.dismissImportSpinnerToast();
          const errInfo = app.fn.classifyImportError('link', res.status, data);
          app.vars.showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
          return;
        }

        const tracks = data.tracks;
        const total = tracks.length;

        const foundTracks = await app.fn.matchSpotifyTracks(tracks, data.name || 'Yandex Music Playlist', null, { playlistCover: '' });

        const targetSel = document.getElementById('link-import-target');
        const targetPlId = targetSel ? targetSel.value : '__new__';
        if (targetPlId === '__favorites__') {
          const existingMap = new Set(app.vars.state.favorites.map(f => app.fn.getTrackCanonicalId(f) || f.id));
          const newFavs = foundTracks.filter(t => !existingMap.has(app.fn.getTrackCanonicalId(t) || t.id));
          app.vars.state.favorites.push(...newFavs.map(app.fn.stampAddedAt));
          localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
          if (typeof app.fn.updateFavoritesBadge === 'function') app.fn.updateFavoritesBadge();
          if (typeof app.fn.updateFavoriteIcon === 'function') app.fn.updateFavoriteIcon();
          if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
          app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
        } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
          const targetPl = app.vars.state.playlists.find(p => p.id === targetPlId);
          if (targetPl) {
            if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
            const existingIds = new Set(targetPl.tracks.map(t => t.id));
            const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
            targetPl.tracks.push(...newTracks.map(app.fn.stampAddedAt));
            localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
            app.fn.renderPlaylistsList();
            if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === targetPlId) {
              app.fn.openPlaylistDetail(targetPlId);
            }
            app.fn.hydrateMissingPlaylistCovers(targetPl);
          } else {
            app.fn.createPlaylist(data.name || 'Yandex Music Playlist', foundTracks, data.cover || '', {
              syncEnabled: doSync,
              syncUrl: doSync ? url : '',
              syncPlatform: doSync ? 'yandex' : '',
              importedPlatform: 'yandex',
              importedAt: Date.now(),
              lastSyncedAt: doSync ? Date.now() : 0
            });
          }
        } else {
          app.fn.createPlaylist(data.name || 'Yandex Music Playlist', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? 'yandex' : '',
            importedPlatform: 'yandex',
            importedAt: Date.now(),
            lastSyncedAt: doSync ? Date.now() : 0
          });
        }
      } catch (err) {
        app.fn.dismissImportSpinnerToast();
        const errInfo = app.fn.classifyImportError('link', err, err.message);
        app.vars.showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
      } finally {
        if (hasBusy && typeof endBusy === 'function') {
          window.endBusy('import');
        }
      }
      return;
    }

    if (url.includes('soundcloud.com')) app.fn.setPlatform('soundcloud', false);
    else if (url.includes('music.youtube.com')) app.fn.setPlatform('ytmusic', false);
    else if (url.includes('youtube.com') || url.includes('youtu.be')) app.fn.setPlatform('youtube', false);

    const hasBusy = typeof window.beginBusy === 'function';
    if (hasBusy) window.beginBusy('import');
    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/playlist-import?url=${encodeURIComponent(url)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        app.fn.dismissImportSpinnerToast();
        const errInfo = app.fn.classifyImportError('link', res.status, data);
        app.vars.showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
        return;
      }

      const targetSel = document.getElementById('link-import-target');
      const targetPlId = targetSel ? targetSel.value : '__new__';
      const foundTracks = await app.fn.matchSpotifyTracks(data.tracks || [], data.name || 'Playlist', null, { playlistCover: '' });
      if (targetPlId === '__favorites__') {
        const existingMap = new Set(app.vars.state.favorites.map(f => app.fn.getTrackCanonicalId(f) || f.id));
        const newFavs = foundTracks.filter(t => !existingMap.has(app.fn.getTrackCanonicalId(t) || t.id));
        app.vars.state.favorites.push(...newFavs.map(app.fn.stampAddedAt));
        localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
        if (typeof app.fn.updateFavoritesBadge === 'function') app.fn.updateFavoritesBadge();
        if (typeof app.fn.updateFavoriteIcon === 'function') app.fn.updateFavoriteIcon();
        if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
        app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
      } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
        const targetPl = app.vars.state.playlists.find(p => p.id === targetPlId);
        if (targetPl) {
          if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
          const existingIds = new Set(targetPl.tracks.map(t => t.id));
          const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
          targetPl.tracks.push(...newTracks.map(app.fn.stampAddedAt));
          localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
          app.fn.renderPlaylistsList();
          if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === targetPlId) {
            app.fn.openPlaylistDetail(targetPlId);
          }
          app.fn.hydrateMissingPlaylistCovers(targetPl);
        } else {
          const detectedPlatform = app.vars.currentLinkImportPlatform || (url.includes('soundcloud.com') ? 'soundcloud' : (url.includes('music.youtube.com') ? 'ytmusic' : 'youtube'));
          app.fn.createPlaylist(data.name || 'Playlist', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? detectedPlatform : '',
            importedPlatform: detectedPlatform,
            importedAt: Date.now(),
            lastSyncedAt: doSync ? Date.now() : 0
          });
        }
      } else {
        const detectedPlatform = app.vars.currentLinkImportPlatform || (url.includes('soundcloud.com') ? 'soundcloud' : (url.includes('music.youtube.com') ? 'ytmusic' : 'youtube'));
        app.fn.createPlaylist(data.name || 'Playlist', foundTracks, data.cover || '', {
          syncEnabled: doSync,
          syncUrl: doSync ? url : '',
          syncPlatform: doSync ? detectedPlatform : '',
          importedPlatform: detectedPlatform,
          importedAt: Date.now(),
          lastSyncedAt: doSync ? Date.now() : 0
        });
      }
    } catch (err) {
      app.fn.dismissImportSpinnerToast();
      const errInfo = app.fn.classifyImportError('link', err, err.message);
      app.vars.showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
    } finally {
      if (hasBusy && typeof endBusy === 'function') {
        window.endBusy('import');
      }
    }
  }

async function handleGoogleLoginImport() {
    app.fn.clearImportError(app.vars.linkImportError);
    const doLikes = !!(app.vars.googleChkLikes && app.vars.googleChkLikes.checked);
    const doPlaylists = !!(app.vars.googleChkPlaylists && app.vars.googleChkPlaylists.checked);

    if (!doLikes && !doPlaylists) {
      if (app.vars.linkImportStatus) {
        app.vars.linkImportStatus.textContent = 'Select at least Liked songs or Playlists';
        app.vars.linkImportStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        app.vars.linkImportStatus.classList.remove('hidden');
      }
      return;
    }

    closeLinkImportModal();
    app.fn.showImportSpinnerToast('Fetching Google library...');

    const hasBusy = typeof window.beginBusy === 'function';
    if (hasBusy) window.beginBusy('import');

    try {
      const res = await window.electronAPI.googleImportLibrary({
        platform: app.vars.currentLinkImportPlatform,
        doLikes,
        doPlaylists
      });

      if (!res || !res.success) {
        app.fn.dismissImportSpinnerToast();
        if (res && res.error) {
          app.vars.showToast(res.error, 'error');
          return;
        }
        const errInfo = app.fn.classifyImportError(app.vars.currentLinkImportPlatform, 403, res || {});
        app.vars.showToast(errInfo.userMessage || errInfo.title || 'Failed to import Google library', 'error');
        return;
      }

      const likes = res.likes || [];
      const playlists = res.playlists || [];
      const totalTracks = likes.length + playlists.reduce((acc, p) => acc + (p.tracks ? p.tracks.length : 0), 0);

      if (totalTracks === 0) {
        app.fn.dismissImportSpinnerToast();
        app.vars.showToast('No tracks found to import', 'warning');
        return;
      }

      app.fn.showImportSpinnerToast(`Importing Google library... (0/${totalTracks})`);

      const targetSel = document.getElementById('google-import-target');
      const targetPlId = targetSel ? targetSel.value : 'new';

      let importedCount = 0;
      const updateProgress = (count) => {
        if (app.vars.activeImportToast) {
          const textSpan = app.vars.activeImportToast.querySelector('.toast-text');
          if (textSpan) textSpan.textContent = `Importing Google library... (${count}/${totalTracks})`;
        }
      };

      if (likes.length > 0) {
        let addedFav = false;
        for (const track of likes) {
          if (!app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track))) {
            app.vars.state.favorites.push(app.fn.stampAddedAt(track));
            addedFav = true;
          }
          importedCount++;
          updateProgress(importedCount);
        }
        if (addedFav) {
          localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
          app.fn.updateFavoritesBadge();
          app.fn.updateFavoriteIcon();
          if (app.vars.state.currentView === 'favorites') app.fn.renderFavoritesView();
        }
        app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
      }

      if (playlists.length > 0) {
        for (const pl of playlists) {
          const plTracks = pl.tracks || [];
          if (targetPlId !== 'new') {
            const targetPl = app.vars.state.playlists.find(p => p.id === targetPlId);
            if (targetPl) {
              for (const t of plTracks) {
                targetPl.tracks.push(app.fn.stampAddedAt(t));
                importedCount++;
                updateProgress(importedCount);
              }
              localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
              app.fn.renderPlaylistsList();
              if (app.vars.state.currentView === 'playlist-detail' && app.vars.state.currentPlaylistId === targetPlId) {
                app.fn.openPlaylistDetail(targetPlId);
              }
              app.fn.hydrateMissingPlaylistCovers(targetPl);
            }
          } else {
            app.fn.createPlaylist(pl.name, plTracks, pl.cover || '', {
              importedPlatform: 'youtube',
              importedAt: Date.now()
            });
            importedCount += plTracks.length;
            updateProgress(importedCount);
          }
        }
      }

      const finishMsg = res.warning
        ? `Imported ${totalTracks} tracks. ${res.warning}`
        : `Imported ${totalTracks} tracks`;
      if (app.vars.activeImportToast) {
        const toast = app.vars.activeImportToast;
        const iconSpan = toast.querySelector('.toast-icon');
        const textSpan = toast.querySelector('.toast-text');
        const checkmarkSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>';
        toast.className = 'ailu-toast success wide';
        const row = toast.querySelector('.toast-row');
        if (row) row.className = 'toast-row success';
        if (iconSpan) iconSpan.innerHTML = checkmarkSvg;
        if (textSpan) textSpan.textContent = finishMsg;
        app.vars.activeImportToast = null;
        setTimeout(() => {
          toast.classList.add('leaving');
          setTimeout(() => { if (toast.parentNode) toast.remove(); }, 4000);
        }, 4000);
      } else {
        app.vars.showToast(finishMsg, 'success');
      }
    } catch (err) {
      app.fn.dismissImportSpinnerToast();
      const errInfo = app.fn.classifyImportError(app.vars.currentLinkImportPlatform, err, err.message);
      app.vars.showToast(errInfo.userMessage || errInfo.title || 'Failed to import Google library', 'error');
    } finally {
      if (hasBusy && typeof window.endBusy === 'function') window.endBusy('import');
    }
  }

export function register() {
  app.fn.checkGoogleAuthStatus = checkGoogleAuthStatus;
  app.fn.updateGoogleAuthUI = updateGoogleAuthUI;
  app.fn.updateYoutubePlaybackAuthUI = updateYoutubePlaybackAuthUI;
  app.fn.checkYoutubePlaybackAuthStatus = checkYoutubePlaybackAuthStatus;
  app.fn.setLinkImportMode = setLinkImportMode;
  app.fn.performGoogleLogin = performGoogleLogin;
  app.fn.openLinkImportModal = openLinkImportModal;
  app.fn.closeLinkImportModal = closeLinkImportModal;
  app.fn.handleLinkImportAction = handleLinkImportAction;
  app.fn.handleGoogleLoginImport = handleGoogleLoginImport;
}

export async function init() {

}
