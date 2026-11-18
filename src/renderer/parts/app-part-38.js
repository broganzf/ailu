// app-part-38.js - Ailu renderer application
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

  if (linkModesContainer) {
    linkModesContainer.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        setLinkImportMode(btn.dataset.mode);
      });
    });
  }

  async function performGoogleLogin() {
    if (window.electronAPI && window.electronAPI.googleLogin) {
      if (googleLoginStatus) {
        googleLoginStatus.textContent = 'Signing in...';
        googleLoginStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
      }
      const advStatus = document.getElementById('adv-yt-auth-status');
      if (advStatus) {
        advStatus.textContent = 'Signing in...';
        advStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
      }
      try {
        const res = await window.electronAPI.googleLogin();
        if (res && res.loggedIn) {
          googleConnected = true;
          googleUser = res.user || null;
          updateGoogleAuthUI();
          updateYoutubePlaybackAuthUI(true);
          showToast('Signed in to YouTube!', 'success');
          return;
        }
      } catch (err) {
        console.warn('Google login error:', err);
      }
      await checkGoogleAuthStatus();
      checkYoutubePlaybackAuthStatus();
    } else {
      openGoogleLoginFallback();
      showToast('Opening Google sign-in in your default browser...', 'info');
    }
  }

  if (btnGoogleLogin) {
    btnGoogleLogin.addEventListener('click', performGoogleLogin);
  }

  if (btnGoogleLogout) {
    btnGoogleLogout.addEventListener('click', async () => {
      try {
        if (window.electronAPI && window.electronAPI.googleLogout) {
          const result = await window.electronAPI.googleLogout();
          if (result && result.warning) showToast(result.warning, 'warning');
        }
      } catch (e) {}
      googleConnected = false;
      googleUser = null;
      updateGoogleAuthUI();
      checkYoutubePlaybackAuthStatus();
    });
  }

  const btnAdvYtLogin = document.getElementById('btn-adv-yt-login');
  const btnAdvYtLogout = document.getElementById('btn-adv-yt-logout');
  if (btnAdvYtLogin) {
    btnAdvYtLogin.addEventListener('click', performGoogleLogin);
  }
  if (btnAdvYtLogout) {
    btnAdvYtLogout.addEventListener('click', async () => {
      try {
        if (window.electronAPI && window.electronAPI.googleLogout) {
          const result = await window.electronAPI.googleLogout();
          if (result && result.warning) showToast(result.warning, 'warning');
        }
      } catch (_) {}
      googleConnected = false;
      googleUser = null;
      updateGoogleAuthUI();
      checkYoutubePlaybackAuthStatus();
      showToast('Signed out of YouTube', 'info');
    });
  }

  if (btnYoutubePlaybackLogin) {
    btnYoutubePlaybackLogin.addEventListener('click', performGoogleLogin);
  }

  if (btnYoutubePlaybackLogout) {
    btnYoutubePlaybackLogout.addEventListener('click', async () => {
      if (!window.electronAPI || !window.electronAPI.youtubePlaybackLogout) return;
      btnYoutubePlaybackLogout.disabled = true;
      try {
        const result = await window.electronAPI.youtubePlaybackLogout();
        if (result && result.success) {
          updateYoutubePlaybackAuthUI(false);
          checkGoogleAuthStatus();
          showToast('YouTube playback session removed from this device.', 'info');
        } else {
          showToast((result && result.error) || 'Could not sign out of YouTube playback.', 'error');
        }
      } catch (error) {
        showToast(`Could not sign out of YouTube playback: ${error.message || error}`, 'error');
      } finally {
        btnYoutubePlaybackLogout.disabled = false;
      }
    });
  }
  checkGoogleAuthStatus();

  function openLinkImportModal(platform = '') {
    if (!linkImportModal) return;
    currentLinkImportPlatform = platform || 'youtube';
    clearImportError(linkImportError);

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

    if (linkModesContainer) {
      if (platform === 'soundcloud' || platform === 'yandex' || platform === 'deezer' || platform === 'tiktok' || platform === 'vk') {
        linkModesContainer.classList.add('hidden');
      } else {
        linkModesContainer.classList.remove('hidden');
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

    if (linkImportUrl) {
      linkImportUrl.value = '';
      linkImportUrl.disabled = false;
      if (platform === 'youtube') {
        linkImportUrl.placeholder = 'Paste a YouTube playlist or video link';
      } else if (platform === 'ytmusic') {
        linkImportUrl.placeholder = 'Paste a YouTube Music link';
      } else if (platform === 'soundcloud') {
        linkImportUrl.placeholder = 'Paste a SoundCloud playlist or track link';
      } else if (platform === 'yandex') {
        linkImportUrl.placeholder = 'Paste a Yandex Music playlist, album or track link';
      } else if (platform === 'deezer') {
        linkImportUrl.placeholder = 'Paste a Deezer public playlist link';
      } else if (platform === 'tiktok') {
        linkImportUrl.placeholder = 'Paste a TikTok video or sound link';
      } else if (platform === 'vk') {
        linkImportUrl.placeholder = 'Paste a public VK playlist link (optional)';
      } else {
        linkImportUrl.placeholder = 'Paste a YouTube, YouTube Music, SoundCloud, Yandex Music or Deezer link';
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

    if (linkImportProgressWrap) linkImportProgressWrap.classList.add('hidden');
    if (linkImportWavyContainer) linkImportWavyContainer.innerHTML = '';

    if (linkImportStatus) {
      linkImportStatus.classList.add('hidden');
      linkImportStatus.textContent = '';
      linkImportStatus.style.color = '';
    }

    if (btnConfirmLinkImport) {
      btnConfirmLinkImport.disabled = false;
      btnConfirmLinkImport.dataset.action = 'import';
      if (linkImportBtnText) linkImportBtnText.textContent = 'Import';
    }
    if (btnCancelLinkImport) btnCancelLinkImport.disabled = false;

    checkGoogleAuthStatus();
    openModal(linkImportModal);
    if (linkImportUrl) linkImportUrl.focus();
  }

  function closeLinkImportModal() {
    if (linkImportModal) closeModal(linkImportModal);
  }

  async function handleLinkImportAction() {
    if (btnConfirmLinkImport && btnConfirmLinkImport.dataset.action === 'done') {
      closeLinkImportModal();
      return;
    }

    if (currentLinkImportMode === 'login') {
      await handleGoogleLoginImport();
      return;
    }

    clearImportError(linkImportError);
    const url = linkImportUrl ? linkImportUrl.value.trim() : '';
    const vkText = (document.getElementById('vk-import-text')?.value || '').trim();
    if (!url && !(currentLinkImportPlatform === 'vk' && vkText)) {
      const errInfo = classifyImportError('link', 404, 'unsupported link');
      showImportError(linkImportError, errInfo);
      return;
    }

    const doSync = !!document.getElementById('chk-link-sync-playlist')?.checked;
    closeLinkImportModal();
    showImportSpinnerToast('Importing playlist...');

    if (currentLinkImportPlatform === 'tiktok' || url.includes('tiktok.com')) {
      const hasBusy = typeof beginBusy === 'function';
      if (hasBusy) beginBusy('import');

      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/tiktok-import?url=${encodeURIComponent(url)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          dismissImportSpinnerToast();
          const errInfo = classifyImportError('link', res.status, data);
          showToast(errInfo.userMessage || 'Failed to import TikTok track', 'error');
          return;
        }

        const foundTracks = await matchSpotifyTracks(data.tracks, data.name || 'TikTok Track', null, { playlistCover: data.cover || '' });

        const targetSel = document.getElementById('link-import-target');
        const targetPlId = targetSel ? targetSel.value : '__new__';
        if (targetPlId === '__favorites__') {
          const existingMap = new Set(state.favorites.map(f => getTrackCanonicalId(f) || f.id));
          const newFavs = foundTracks.filter(t => !existingMap.has(getTrackCanonicalId(t) || t.id));
          state.favorites.push(...newFavs.map(stampAddedAt));
          localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
          if (typeof updateFavoritesBadge === 'function') updateFavoritesBadge();
          if (typeof updateFavoriteIcon === 'function') updateFavoriteIcon();
          if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') renderFavoritesView();
          hydrateMissingPlaylistCovers(state.favorites);
        } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
          const targetPl = state.playlists.find(p => p.id === targetPlId);
          if (targetPl) {
            if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
            const existingIds = new Set(targetPl.tracks.map(t => t.id));
            const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
            targetPl.tracks.push(...newTracks.map(stampAddedAt));
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            renderPlaylistsList();
            if (state.currentView === 'playlist-detail' && state.currentPlaylistId === targetPlId) {
              openPlaylistDetail(targetPlId);
            }
            hydrateMissingPlaylistCovers(targetPl);
          } else {
            createPlaylist(data.name || 'TikTok Track', foundTracks, data.cover || '', {
              syncEnabled: doSync,
              syncUrl: doSync ? url : '',
              syncPlatform: doSync ? 'tiktok' : '',
              importedPlatform: 'tiktok',
              importedAt: Date.now(),
              lastSyncedAt: doSync ? Date.now() : 0
            });
          }
        } else {
          createPlaylist(data.name || 'TikTok Track', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? 'tiktok' : '',
            importedPlatform: 'tiktok',
            importedAt: Date.now(),
            lastSyncedAt: doSync ? Date.now() : 0
          });
        }
      } catch (err) {
        dismissImportSpinnerToast();
        const errInfo = classifyImportError('link', err, err.message);
        showToast(errInfo.userMessage || 'Failed to import TikTok track', 'error');
      } finally {
        if (hasBusy && typeof endBusy === 'function') {
          endBusy('import');
        }
      }
      return;
    }

    if (currentLinkImportPlatform === 'vk' || url.includes('vk.com')) {
      const hasBusy = typeof beginBusy === 'function';
      if (hasBusy) beginBusy('import');

      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/vk-import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, text: vkText })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          dismissImportSpinnerToast();
          const errInfo = classifyImportError('link', res.status, data);
          showToast(errInfo.userMessage || 'Failed to import VK Music', 'error');
          return;
        }

        const foundTracks = await matchSpotifyTracks(data.tracks, data.name || 'VK Music', null, { playlistCover: data.cover || '' });

        const targetSel = document.getElementById('link-import-target');
        const targetPlId = targetSel ? targetSel.value : '__new__';
        if (targetPlId === '__favorites__') {
          const existingMap = new Set(state.favorites.map(f => getTrackCanonicalId(f) || f.id));
          const newFavs = foundTracks.filter(t => !existingMap.has(getTrackCanonicalId(t) || t.id));
          state.favorites.push(...newFavs.map(stampAddedAt));
          localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
          if (typeof updateFavoritesBadge === 'function') updateFavoritesBadge();
          if (typeof updateFavoriteIcon === 'function') updateFavoriteIcon();
          if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') renderFavoritesView();
          hydrateMissingPlaylistCovers(state.favorites);
        } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
          const targetPl = state.playlists.find(p => p.id === targetPlId);
          if (targetPl) {
            if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
            const existingIds = new Set(targetPl.tracks.map(t => t.id));
            const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
            targetPl.tracks.push(...newTracks.map(stampAddedAt));
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            renderPlaylistsList();
            if (state.currentView === 'playlist-detail' && state.currentPlaylistId === targetPlId) {
              openPlaylistDetail(targetPlId);
            }
            hydrateMissingPlaylistCovers(targetPl);
          } else {
            createPlaylist(data.name || 'VK Music', foundTracks, data.cover || '', {
              syncUrl: url,
              syncPlatform: 'vk',
              importedPlatform: 'vk',
              importedAt: Date.now()
            });
          }
        } else {
          createPlaylist(data.name || 'VK Music', foundTracks, data.cover || '', {
            syncUrl: url,
            syncPlatform: 'vk',
            importedPlatform: 'vk',
            importedAt: Date.now()
          });
        }
      } catch (err) {
        dismissImportSpinnerToast();
        const errInfo = classifyImportError('link', err, err.message);
        showToast(errInfo.userMessage || 'Failed to import VK Music', 'error');
      } finally {
        if (hasBusy && typeof endBusy === 'function') {
          endBusy('import');
        }
      }
      return;
    }

    if (currentLinkImportPlatform === 'yandex' || url.includes('music.yandex.') || url.includes('yandex.')) {
      const hasBusy = typeof beginBusy === 'function';
      if (hasBusy) beginBusy('import');

      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/yandex-import?url=${encodeURIComponent(url)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          dismissImportSpinnerToast();
          const errInfo = classifyImportError('link', res.status, data);
          showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
          return;
        }

        const tracks = data.tracks;
        const total = tracks.length;

        const foundTracks = await matchSpotifyTracks(tracks, data.name || 'Yandex Music Playlist', null, { playlistCover: '' });

        const targetSel = document.getElementById('link-import-target');
        const targetPlId = targetSel ? targetSel.value : '__new__';
        if (targetPlId === '__favorites__') {
          const existingMap = new Set(state.favorites.map(f => getTrackCanonicalId(f) || f.id));
          const newFavs = foundTracks.filter(t => !existingMap.has(getTrackCanonicalId(t) || t.id));
          state.favorites.push(...newFavs.map(stampAddedAt));
          localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
          if (typeof updateFavoritesBadge === 'function') updateFavoritesBadge();
          if (typeof updateFavoriteIcon === 'function') updateFavoriteIcon();
          if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') renderFavoritesView();
          hydrateMissingPlaylistCovers(state.favorites);
        } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
          const targetPl = state.playlists.find(p => p.id === targetPlId);
          if (targetPl) {
            if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
            const existingIds = new Set(targetPl.tracks.map(t => t.id));
            const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
            targetPl.tracks.push(...newTracks.map(stampAddedAt));
            localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
            renderPlaylistsList();
            if (state.currentView === 'playlist-detail' && state.currentPlaylistId === targetPlId) {
              openPlaylistDetail(targetPlId);
            }
            hydrateMissingPlaylistCovers(targetPl);
          } else {
            createPlaylist(data.name || 'Yandex Music Playlist', foundTracks, data.cover || '', {
              syncEnabled: doSync,
              syncUrl: doSync ? url : '',
              syncPlatform: doSync ? 'yandex' : '',
              importedPlatform: 'yandex',
              importedAt: Date.now(),
              lastSyncedAt: doSync ? Date.now() : 0
            });
          }
        } else {
          createPlaylist(data.name || 'Yandex Music Playlist', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? 'yandex' : '',
            importedPlatform: 'yandex',
            importedAt: Date.now(),
            lastSyncedAt: doSync ? Date.now() : 0
          });
        }
      } catch (err) {
        dismissImportSpinnerToast();
        const errInfo = classifyImportError('link', err, err.message);
        showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
      } finally {
        if (hasBusy && typeof endBusy === 'function') {
          endBusy('import');
        }
      }
      return;
    }

    if (url.includes('soundcloud.com')) setPlatform('soundcloud', false);
    else if (url.includes('music.youtube.com')) setPlatform('ytmusic', false);
    else if (url.includes('youtube.com') || url.includes('youtu.be')) setPlatform('youtube', false);

    const hasBusy = typeof beginBusy === 'function';
    if (hasBusy) beginBusy('import');
    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/playlist-import?url=${encodeURIComponent(url)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        dismissImportSpinnerToast();
        const errInfo = classifyImportError('link', res.status, data);
        showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
        return;
      }

      const targetSel = document.getElementById('link-import-target');
      const targetPlId = targetSel ? targetSel.value : '__new__';
      const foundTracks = await matchSpotifyTracks(data.tracks || [], data.name || 'Playlist', null, { playlistCover: '' });
      if (targetPlId === '__favorites__') {
        const existingMap = new Set(state.favorites.map(f => getTrackCanonicalId(f) || f.id));
        const newFavs = foundTracks.filter(t => !existingMap.has(getTrackCanonicalId(t) || t.id));
        state.favorites.push(...newFavs.map(stampAddedAt));
        localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
        if (typeof updateFavoritesBadge === 'function') updateFavoritesBadge();
        if (typeof updateFavoriteIcon === 'function') updateFavoriteIcon();
        if (state.currentView === 'favorites' && typeof renderFavoritesView === 'function') renderFavoritesView();
        hydrateMissingPlaylistCovers(state.favorites);
      } else if (targetPlId !== '__new__' && targetPlId !== 'new') {
        const targetPl = state.playlists.find(p => p.id === targetPlId);
        if (targetPl) {
          if (!targetPl.cover && data.cover) targetPl.cover = data.cover;
          const existingIds = new Set(targetPl.tracks.map(t => t.id));
          const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
          targetPl.tracks.push(...newTracks.map(stampAddedAt));
          localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
          renderPlaylistsList();
          if (state.currentView === 'playlist-detail' && state.currentPlaylistId === targetPlId) {
            openPlaylistDetail(targetPlId);
          }
          hydrateMissingPlaylistCovers(targetPl);
        } else {
          const detectedPlatform = currentLinkImportPlatform || (url.includes('soundcloud.com') ? 'soundcloud' : (url.includes('music.youtube.com') ? 'ytmusic' : 'youtube'));
          createPlaylist(data.name || 'Playlist', foundTracks, data.cover || '', {
            syncEnabled: doSync,
            syncUrl: doSync ? url : '',
            syncPlatform: doSync ? detectedPlatform : '',
            importedPlatform: detectedPlatform,
            importedAt: Date.now(),
            lastSyncedAt: doSync ? Date.now() : 0
          });
        }
      } else {
        const detectedPlatform = currentLinkImportPlatform || (url.includes('soundcloud.com') ? 'soundcloud' : (url.includes('music.youtube.com') ? 'ytmusic' : 'youtube'));
        createPlaylist(data.name || 'Playlist', foundTracks, data.cover || '', {
          syncEnabled: doSync,
          syncUrl: doSync ? url : '',
          syncPlatform: doSync ? detectedPlatform : '',
          importedPlatform: detectedPlatform,
          importedAt: Date.now(),
          lastSyncedAt: doSync ? Date.now() : 0
        });
      }
    } catch (err) {
      dismissImportSpinnerToast();
      const errInfo = classifyImportError('link', err, err.message);
      showToast(errInfo.userMessage || 'Failed to import playlist', 'error');
    } finally {
      if (hasBusy && typeof endBusy === 'function') {
        endBusy('import');
      }
    }
  }

  async function handleGoogleLoginImport() {
    clearImportError(linkImportError);
    const doLikes = !!(googleChkLikes && googleChkLikes.checked);
    const doPlaylists = !!(googleChkPlaylists && googleChkPlaylists.checked);

    if (!doLikes && !doPlaylists) {
      if (linkImportStatus) {
        linkImportStatus.textContent = 'Select at least Liked songs or Playlists';
        linkImportStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        linkImportStatus.classList.remove('hidden');
      }
      return;
    }

    closeLinkImportModal();
    showImportSpinnerToast('Fetching Google library...');

    const hasBusy = typeof beginBusy === 'function';
    if (hasBusy) beginBusy('import');

    try {
      const res = await window.electronAPI.googleImportLibrary({
        platform: currentLinkImportPlatform,
        doLikes,
        doPlaylists
      });

      if (!res || !res.success) {
        dismissImportSpinnerToast();
        if (res && res.error) {
          showToast(res.error, 'error');
          return;
        }
        const errInfo = classifyImportError(currentLinkImportPlatform, 403, res || {});
        showToast(errInfo.userMessage || errInfo.title || 'Failed to import Google library', 'error');
        return;
      }

      const likes = res.likes || [];
      const playlists = res.playlists || [];
      const totalTracks = likes.length + playlists.reduce((acc, p) => acc + (p.tracks ? p.tracks.length : 0), 0);

      if (totalTracks === 0) {
        dismissImportSpinnerToast();
        showToast('No tracks found to import', 'warning');
        return;
      }

      showImportSpinnerToast(`Importing Google library... (0/${totalTracks})`);

      const targetSel = document.getElementById('google-import-target');
      const targetPlId = targetSel ? targetSel.value : 'new';

      let importedCount = 0;
      const updateProgress = (count) => {
        if (activeImportToast) {
          const textSpan = activeImportToast.querySelector('.toast-text');
          if (textSpan) textSpan.textContent = `Importing Google library... (${count}/${totalTracks})`;
        }
      };

      if (likes.length > 0) {
        let addedFav = false;
        for (const track of likes) {
          if (!state.favorites.some(f => isSameTrack(f, track))) {
            state.favorites.push(stampAddedAt(track));
            addedFav = true;
          }
          importedCount++;
          updateProgress(importedCount);
        }
        if (addedFav) {
          localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
          updateFavoritesBadge();
          updateFavoriteIcon();
          if (state.currentView === 'favorites') renderFavoritesView();
        }
        hydrateMissingPlaylistCovers(state.favorites);
      }

      if (playlists.length > 0) {
        for (const pl of playlists) {
          const plTracks = pl.tracks || [];
          if (targetPlId !== 'new') {
            const targetPl = state.playlists.find(p => p.id === targetPlId);
            if (targetPl) {
              for (const t of plTracks) {
                targetPl.tracks.push(stampAddedAt(t));
                importedCount++;
                updateProgress(importedCount);
              }
              localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
              renderPlaylistsList();
              if (state.currentView === 'playlist-detail' && state.currentPlaylistId === targetPlId) {
                openPlaylistDetail(targetPlId);
              }
              hydrateMissingPlaylistCovers(targetPl);
            }
          } else {
            createPlaylist(pl.name, plTracks, pl.cover || '', {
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
      if (activeImportToast) {
        const toast = activeImportToast;
        const iconSpan = toast.querySelector('.toast-icon');
        const textSpan = toast.querySelector('.toast-text');
        const checkmarkSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>';
        toast.className = 'ailu-toast success wide';
        const row = toast.querySelector('.toast-row');
        if (row) row.className = 'toast-row success';
        if (iconSpan) iconSpan.innerHTML = checkmarkSvg;
        if (textSpan) textSpan.textContent = finishMsg;
        activeImportToast = null;
        setTimeout(() => {
          toast.classList.add('leaving');
          setTimeout(() => { if (toast.parentNode) toast.remove(); }, 4000);
        }, 4000);
      } else {
        showToast(finishMsg, 'success');
      }
    } catch (err) {
      dismissImportSpinnerToast();
      const errInfo = classifyImportError(currentLinkImportPlatform, err, err.message);
      showToast(errInfo.userMessage || errInfo.title || 'Failed to import Google library', 'error');
    } finally {
      if (hasBusy && typeof endBusy === 'function') endBusy('import');
    }
  }

  function formatTrackForExport(t) {
    if (!t) return null;
    const isLocal = t.platform === 'local' || t.source === 'local' || (typeof t.id === 'string' && t.id.startsWith('local_')) || (typeof t.url === 'string' && t.url.startsWith('file:'));
    function toBasename(val) {
      if (!val || typeof val !== 'string') return '';
      const clean = val.replace(/^file:\/\//i, '').replace(/\\/g, '/');
      const parts = clean.split('/').filter(Boolean);
      return parts.length ? parts[parts.length - 1] : val;
    }
    const id = isLocal ? toBasename(t.id) : String(t.id || '');
    const url = isLocal ? toBasename(t.url) : String(t.url || (id && (t.platform === 'ytmusic' || t.platform === 'youtube') ? `https://music.youtube.com/watch?v=${id}` : ''));
    let cover = String(t.cover || t.thumbnail || t.image || t.artworkUrl || '');
    if (cover.startsWith('file:') || cover.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(cover)) {
      cover = toBasename(cover);
    }
    const thumb = String(t.thumbnail || cover);
    return {
      title: t.title || '',
      artist: t.artist || '',
      album: t.album || '',
      duration: (typeof t.duration === 'number' && Number.isFinite(t.duration))
        ? t.duration
        : (t.duration ? Number(t.duration) : (t.durationMs ? Math.round(t.durationMs / 1000) : null)),
      source: t.source || t.platform || (isLocal ? 'local' : 'unknown'),
      platform: t.platform || t.source || (isLocal ? 'local' : 'unknown'),
      id,
      url,
      cover,
      thumbnail: thumb
    };
  }

  async function exportPlaylistsAsJson(playlistsList, defaultFilename = 'playlists.json') {
    const list = Array.isArray(playlistsList) ? playlistsList : [playlistsList];
    const valid = list.filter(Boolean);
    if (!valid.length) {
      if (typeof showToast === 'function') showToast('No playlists to export', 'error');
      return;
    }
    let appVer = '0.7.5';
    try {
      if (window.electronAPI && window.electronAPI.getAppVersion) {
        const v = await window.electronAPI.getAppVersion();
        if (v) appVer = v;
      }
    } catch (e) {}

    const payload = {
      app: 'Ailu',
      appVersion: appVer,
      exportedAt: new Date().toISOString(),
      playlists: valid.map(pl => ({
        name: pl.name || 'untitled',
        description: pl.description || '',
        tracks: Array.isArray(pl.tracks) ? pl.tracks.map(formatTrackForExport).filter(Boolean) : []
      }))
    };

    if (window.electronAPI && window.electronAPI.savePlaylistsJson) {
      const res = await window.electronAPI.savePlaylistsJson({
        content: JSON.stringify(payload, null, 2),
        defaultName: defaultFilename
      });
      if (res && res.success) {
        const count = valid.length;
        if (typeof showToast === 'function') {
          showToast(`Exported ${count} playlist${count === 1 ? '' : 's'}`, 'success');
        }
      }
    }
  }

  async function exportSinglePlaylist(playlistId) {
    const pl = state.playlists.find(p => p.id === playlistId);
    if (!pl) return;
    const safeName = (pl.name || 'playlist').replace(/[/\\?%*:|"<>]/g, '_');
    await exportPlaylistsAsJson([pl], `${safeName}.json`);
  }

  async function exportAllPlaylists() {
    await exportPlaylistsAsJson(state.playlists, 'ailu-playlists.json');
  }

  const btnExportPl = document.getElementById('btn-export-playlist');
  if (btnExportPl) {
    btnExportPl.addEventListener('click', () => {
      if (state.currentPlaylistId) {
        exportSinglePlaylist(state.currentPlaylistId);
      }
    });
  }

  const btnExportAllPl = document.getElementById('btn-export-all-playlists');
  if (btnExportAllPl) {
    btnExportAllPl.addEventListener('click', () => {
      exportAllPlaylists();
    });
  }

  function parseJsonPlaylists(text) {
    if (!text || typeof text !== 'string') return [];
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return [];
    }
    const result = [];
    if (!parsed) return result;

