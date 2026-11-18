// app-part-35.js - Ailu renderer application
    }

    if (api && api.onUpdateError) {
      api.onUpdateError(() => {
        const wasManual = manualUpdateCheck;
        restoreButton();
        if (isWaitingToRestart) {
          isWaitingToRestart = false;
          if (latestUpdateInfo?.htmlUrl) {
            window.open(latestUpdateInfo.htmlUrl, '_blank');
          } else {
            try {
              if (window.electronAPI && window.electronAPI.installUpdateNow) {
                window.electronAPI.installUpdateNow();
              }
            } catch (_) {}
          }
        } else if (wasManual) {
          showToast('Could not check for updates', 'error');
        }
      });
    }

    if (api && api.onUpdateProgress) {
      api.onUpdateProgress((d) => {
        const fill = document.getElementById('update-progress-fill');
        const label = document.getElementById('update-progress-label');
        if (fill) fill.style.width = (d?.percent || 0) + '%';
        if (label) label.textContent = (d?.percent || 0) + '%';
      });
    }

    const btnUpdateNow = document.getElementById('btn-update-now');
    if (btnUpdateNow) {
      btnUpdateNow.addEventListener('click', () => {
        const sheet = document.getElementById('update-sheet-card');
        const spinnerBox = document.getElementById('update-center-spinner');
        if (sheet) sheet.classList.add('leaving');
        if (spinnerBox) spinnerBox.classList.remove('hidden');

        if (isUpdateDownloaded) {
          setTimeout(() => {
            if (window.electronAPI && window.electronAPI.installUpdateNow) {
              window.electronAPI.installUpdateNow();
            } else if (window.electronAPI && window.electronAPI.updateAction) {
              window.electronAPI.updateAction('now');
            }
          }, 900);
          return;
        }

        if (!canNativeInstall) {
          if (latestUpdateInfo?.htmlUrl) {
            window.open(latestUpdateInfo.htmlUrl, '_blank');
          } else {
            try {
              if (window.electronAPI && window.electronAPI.installUpdateNow) {
                window.electronAPI.installUpdateNow();
              }
            } catch (_) {}
          }
          return;
        }

        isWaitingToRestart = true;
        if (api && api.updateAction) {
          api.updateAction('now');
        }
      });
    }

    const btnUpdateLater = document.getElementById('btn-update-later');
    if (btnUpdateLater) {
      btnUpdateLater.addEventListener('click', () => {
        if (latestUpdateInfo?.version) {
          localStorage.setItem('ailu_ignored_update_ver', String(latestUpdateInfo.version).replace(/^v/i, ''));
        }
        if (api && api.updateAction) {
          api.updateAction('ignore');
        }
        const sheet = document.getElementById('update-sheet-card');
        const modal = document.getElementById('update-modal');
        if (sheet) sheet.classList.add('leaving');
        setTimeout(() => {
          if (modal) modal.classList.add('hidden');
        }, 260);
      });
    }
  })();

  function isTextInput(target) {
    if (!target) return false;
    const tag = (target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target.isContentEditable;
  }

  function adjustVolume(delta) {
    state.volume = Math.max(0, Math.min(1, Math.round((state.volume + delta) * 100) / 100));
    state.isMuted = false;
    if (el.volumeSlider) el.volumeSlider.value = state.volume;
    if (el.volumeIcon) el.volumeIcon.classList.remove('hidden');
    if (el.volumeMutedIcon) el.volumeMutedIcon.classList.add('hidden');
    persistVolumeState();
    applyAudioSettings();
  }

  const defaultShortcuts = {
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

  const shortcutMetadata = [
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

  let activeShortcuts = { ...defaultShortcuts };
  try {
    const rawShortcuts = localStorage.getItem('ailu_keyboard_shortcuts');
    if (rawShortcuts) {
      const parsed = JSON.parse(rawShortcuts);
      if (parsed && typeof parsed === 'object') {
        for (const k of Object.keys(defaultShortcuts)) {
          if (parsed[k] && parsed[k].code) {
            activeShortcuts[k] = {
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

  function saveCustomShortcuts() {
    try {
      localStorage.setItem('ailu_keyboard_shortcuts', JSON.stringify(activeShortcuts));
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
      togglePlayPause();
      return true;
    }
    if (event.code === 'MediaTrackNext' || event.key === 'MediaTrackNext') {
      playNext();
      return true;
    }
    if (event.code === 'MediaTrackPrevious' || event.key === 'MediaTrackPrevious') {
      playPrev();
      return true;
    }
    if (event.code === 'MediaStop' || event.key === 'MediaStop') {
      if (state.isPlaying) pauseSmooth();
      return true;
    }

    const isMod = event.ctrlKey || event.metaKey;
    if (isMod && (event.shiftKey || event.altKey)) {
      if (event.code === 'Space') { togglePlayPause(); return true; }
      if (event.code === 'ArrowRight') { playNext(); return true; }
      if (event.code === 'ArrowLeft') { playPrev(); return true; }
      if (event.code === 'ArrowUp') {
        const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
        if (audio) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
        return true;
      }
      if (event.code === 'ArrowDown') {
        const audio = (state.secondaryAudio && !state.secondaryAudio.paused) ? state.secondaryAudio : el.nativeAudio;
        if (audio) audio.currentTime = Math.max(0, audio.currentTime - 5);
        return true;
      }
    }

    const action = Object.keys(activeShortcuts).find(key => shortcutMatches(event, activeShortcuts[key]));
    if (!action) return false;
    if (action === 'playPause') {
      if (syncState && syncState.active) {
        if (syncState.currentIndex < syncState.lines.length) {
          handleSyncLineClick(syncState.currentIndex);
        }
      } else {
        togglePlayPause();
      }
    } else if (action === 'next') {
      playNext();
    } else if (action === 'previous') {
      playPrev();
    } else if (action === 'seekForward' && el.nativeAudio) {
      el.nativeAudio.currentTime = Math.min(el.nativeAudio.duration || 0, el.nativeAudio.currentTime + 5);
    } else if (action === 'seekBack' && el.nativeAudio) {
      el.nativeAudio.currentTime = Math.max(0, el.nativeAudio.currentTime - 5);
    } else if (action === 'volumeUp') {
      adjustVolume(0.05);
    } else if (action === 'volumeDown') {
      adjustVolume(-0.05);
    } else if (action === 'mute') {
      if (el.btnVolumeMute) el.btnVolumeMute.click();
    } else if (action === 'shuffle') {
      if (typeof window.toggleShuffle === 'function') window.toggleShuffle();
    } else if (action === 'repeat') {
      if (typeof window.toggleRepeat === 'function') window.toggleRepeat();
    } else if (action === 'lyrics') {
      if (el.btnToggleLyricsPanel) el.btnToggleLyricsPanel.click();
    } else if (action === 'karaoke') {
      if (typeof openTvKaraoke === 'function') openTvKaraoke();
    } else if (action === 'miniPlayer') {
      if (typeof toggleMiniWindow === 'function') toggleMiniWindow();
    } else if (action === 'search') {
      if (typeof switchView === 'function' && state.currentView !== 'discover') switchView('discover');
      if (el.searchInput) {
        el.searchInput.focus();
        el.searchInput.select();
      }
    }
    return true;
  }

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && !isTextInput(e.target)) {
      e.preventDefault();
    }
  }, true);

  window.addEventListener('keydown', (e) => {
    const inInput = isTextInput(e.target);

    if (!inInput && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (typeof switchView === 'function' && state.currentView !== 'discover') switchView('discover');
      if (el.searchInput) { el.searchInput.focus(); el.searchInput.select(); }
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
        if (topModal.id === 'tools-install-modal' && (!state || !state.toolsReady)) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        if (topModal.id === 'spotify-import-modal' && typeof closeSpotifyImportModal === 'function') {
          closeSpotifyImportModal();
        } else {
          closeModal(topModal);
        }
        return;
      }
      if (el.viewSettings && el.viewSettings.classList.contains('active')) {
        e.preventDefault();
        closeSettingsModal();
        return;
      }
      if (syncState && syncState.active) {
        e.preventDefault();
        closeSyncMode();
        return;
      }
      const tvkPanel = document.getElementById('tvk-panel');
      if (state.isTvKaraokeOpen && tvkPanel && tvkPanel.classList.contains('open')) {
        e.preventDefault();
        tvkPanel.classList.remove('open');
        const btnSettings = document.getElementById('btn-tvk-settings');
        if (btnSettings) btnSettings.classList.remove('open');
        resetTvIdleTimer();
        return;
      }
      if (state.isTvKaraokeOpen && typeof closeTvKaraoke === 'function') {
        e.preventDefault();
        closeTvKaraoke();
        return;
      }
      if (inInput) {
        e.preventDefault();
        e.target.blur();
        return;
      }
      if (state.currentView === 'album') {
        e.preventDefault();
        const target = (state.previousView && state.previousView !== 'album') ? state.previousView : 'discover';
        switchView(target);
        return;
      }
      if (state.currentView === 'artist') {
        e.preventDefault();
        const target = (state.previousView && state.previousView !== 'artist') ? state.previousView : 'discover';
        switchView(target);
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

  const btnDiscordRpc = document.getElementById('btn-discord-rpc');
  const badgeDiscordRpc = document.getElementById('badge-discord-rpc');

  function syncDiscordRpcUI() {
    if (btnDiscordRpc) {
      btnDiscordRpc.classList.toggle('active', state.discordRpcEnabled);
      
    }
    if (badgeDiscordRpc) {
      badgeDiscordRpc.textContent = state.discordRpcEnabled ? 'on' : 'off';
    }
    const card = document.getElementById('card-discord-rpc');
    if (card) card.classList.toggle('enabled', state.discordRpcEnabled);
  }

  if (btnDiscordRpc) {
    btnDiscordRpc.addEventListener('click', () => {
      state.discordRpcEnabled = !state.discordRpcEnabled;
      localStorage.setItem('devsize_discord_rpc', JSON.stringify(state.discordRpcEnabled));
      if (window.electronAPI && window.electronAPI.discordRpcSetEnabled) {
        window.electronAPI.discordRpcSetEnabled(state.discordRpcEnabled);
      }
      if (state.discordRpcEnabled && state.isPlaying && state.currentTrack) {
        sendDiscordRpcUpdate(state.currentTrack, true);
      }
      syncDiscordRpcUI();
    });
  }

  const btnDiscordReconnect = document.getElementById('btn-discord-reconnect');
  if (btnDiscordReconnect) {
    btnDiscordReconnect.addEventListener('click', async () => {
      if (window.electronAPI && window.electronAPI.discordRpcReconnect) {
        await window.electronAPI.discordRpcReconnect();
        if (state.discordRpcEnabled && state.isPlaying && state.currentTrack) {
          sendDiscordRpcUpdate(state.currentTrack, true);
        }
        showToast('Discord RPC reconnected', 'info');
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
      if (state.discordRpcEnabled && state.isPlaying && state.currentTrack) {
        sendDiscordRpcUpdate(state.currentTrack, true);
      }
    });
  }

  syncDiscordRpcUI();

  const lastfmModal = document.getElementById('lastfm-modal');
  const btnLastFmOpen = document.getElementById('btn-lastfm-open-modal');
  const btnCloseLfm = document.getElementById('btn-close-lastfm-modal');
  const btnCancelLfm = document.getElementById('btn-cancel-lastfm-modal');
  const btnLastFmToggle = document.getElementById('btn-lastfm-toggle');
  const btnLastFmWebAuth = document.getElementById('btn-lastfm-web-auth');
  const btnLastFmLoginDirect = document.getElementById('btn-lastfm-login-direct');
  const btnLastFmDisconnect = document.getElementById('btn-lastfm-disconnect');

  function closeLastFmModal() {
    if (lastfmModal) {
      if (typeof closeModal === 'function') {
        closeModal(lastfmModal);
      } else {
        lastfmModal.classList.remove('visible');
        lastfmModal.classList.add('hidden');
      }
    }
    if (lastfmState.pollTimer) {
      clearInterval(lastfmState.pollTimer);
      lastfmState.pollTimer = null;
    }
  }

  if (btnLastFmOpen && lastfmModal) {
    btnLastFmOpen.addEventListener('click', () => {
      const userInp = document.getElementById('lastfm-input-user');
      const keyInp = document.getElementById('lastfm-input-key');
      const secretInp = document.getElementById('lastfm-input-secret');
      if (userInp && !userInp.value) userInp.value = lastfmState.username || '';
      if (keyInp && !keyInp.value) keyInp.value = lastfmState.apiKey || '';
      if (secretInp && !secretInp.value) secretInp.value = lastfmState.apiSecret || '';
      const statusEl = document.getElementById('lastfm-modal-status');
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
      }
      if (typeof openModal === 'function') {
        openModal(lastfmModal);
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
      lastfmState.enabled = !lastfmState.enabled;
      localStorage.setItem('ailu_lastfm_enabled', String(lastfmState.enabled));
      syncLastFmUI();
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
        lastfmState.apiKey = customKey;
        lastfmState.apiSecret = customSecret;
        localStorage.setItem('ailu_lastfm_apikey', customKey);
        localStorage.setItem('ailu_lastfm_apisecret', customSecret);
      } else {
        lastfmState.apiKey = '';
        lastfmState.apiSecret = '';
        localStorage.removeItem('ailu_lastfm_apikey');
        localStorage.removeItem('ailu_lastfm_apisecret');
      }
      if (statusEl) {
        statusEl.textContent = 'Requesting Last.fm authorization...';
        statusEl.classList.remove('hidden');
      }
      try {
        const port = state.serverPort || 38472;
        const res = await fetch(`http://127.0.0.1:${port}/api/lastfm/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apiKey: lastfmState.apiKey,
            apiSecret: lastfmState.apiSecret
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

        if (lastfmState.pollTimer) clearInterval(lastfmState.pollTimer);
        const token = data.token;
        lastfmState.pollTimer = setInterval(async () => {
          try {
            const sRes = await fetch(`http://127.0.0.1:${port}/api/lastfm/session`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                token,
                apiKey: lastfmState.apiKey,
                apiSecret: lastfmState.apiSecret
              })
            });
            const sData = await sRes.json();
            if (sData.success && sData.sessionKey) {
              clearInterval(lastfmState.pollTimer);
              lastfmState.pollTimer = null;
              lastfmState.sessionKey = sData.sessionKey;
              lastfmState.username = sData.username;
              localStorage.setItem('ailu_lastfm_sk', sData.sessionKey);
              localStorage.setItem('ailu_lastfm_user', sData.username);
              syncLastFmUI();
              if (typeof showToast === 'function') showToast('Connected to Last.fm as @' + sData.username, 'info');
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
        lastfmState.apiKey = customKey;
        localStorage.setItem('ailu_lastfm_apikey', customKey);
      }
      if (customSecret) {
        lastfmState.apiSecret = customSecret;
        localStorage.setItem('ailu_lastfm_apisecret', customSecret);
      }

      if (statusEl) {
        statusEl.textContent = 'Signing in...';
        statusEl.classList.remove('hidden');
      }

      try {
        const port = state.serverPort || 38472;
        const res = await fetch(`http://127.0.0.1:${port}/api/lastfm/mobile-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            password,
            apiKey: lastfmState.apiKey,
            apiSecret: lastfmState.apiSecret
          })
        });
        const data = await res.json();
        if (data.success && data.sessionKey) {
          lastfmState.sessionKey = data.sessionKey;
          lastfmState.username = data.username || username;
          localStorage.setItem('ailu_lastfm_sk', data.sessionKey);
          localStorage.setItem('ailu_lastfm_user', lastfmState.username);
          if (passInp) passInp.value = '';
          if (statusEl) {
            statusEl.textContent = `Connected as @${lastfmState.username}!`;
            statusEl.classList.remove('hidden');
          }
          syncLastFmUI();
          if (typeof showToast === 'function') showToast(`Connected to Last.fm as @${lastfmState.username}`, 'info');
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
      lastfmState.sessionKey = '';
      lastfmState.username = '';
      localStorage.removeItem('ailu_lastfm_sk');
      localStorage.removeItem('ailu_lastfm_user');
      if (lastfmState.pollTimer) {
        clearInterval(lastfmState.pollTimer);
        lastfmState.pollTimer = null;
      }
      const statusEl = document.getElementById('lastfm-modal-status');
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
      }
      syncLastFmUI();
      if (typeof showToast === 'function') showToast('Disconnected from Last.fm', 'info');
    });
  }

  syncLastFmUI();

  function createWavyProgress(container) {
    const W = 240, H = 12, WL = 16; let d = `M0 ${H/2}`;
    for (let x = 0; x < W; x += WL) d += ` q ${WL/4} ${-H/2} ${WL/2} 0 t ${WL/2} 0`;
    container.innerHTML = `<svg class="wavy" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path class="wavy-track" pathLength="100" d="${d}"/><path class="wavy-fill" pathLength="100" d="${d}"/></svg>`;
    const fill = container.querySelector('.wavy-fill'); fill.style.strokeDasharray = '100'; fill.style.strokeDashoffset = '100';
    return { set(p) { fill.style.strokeDashoffset = String(100 - Math.max(0, Math.min(100, p))); } };
  }
  window.createWavyProgress = createWavyProgress;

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

  const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g' };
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

  let activeImportToast = null;

  function showImportSpinnerToast(msg = 'Importing playlist...') {
    const container = document.getElementById('toast-container');
    if (!container) return null;
    if (activeImportToast && activeImportToast.parentNode === container) {
      const textSpan = activeImportToast.querySelector('.toast-text');
      if (textSpan) textSpan.textContent = msg;
      return activeImportToast;
    }
    const toast = document.createElement('div');
    const spinnerSvg = '<svg class="g-spinner" style="width:18px;height:18px;" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg>';
    toast.className = 'ailu-toast info wide';
    toast.innerHTML = `<div class="toast-row info"><span class="toast-icon">${spinnerSvg}</span><span class="toast-text">${escapeHtml(msg)}</span></div>`;
    container.appendChild(toast);
    activeImportToast = toast;
    return toast;
  }

  function dismissImportSpinnerToast() {
    if (activeImportToast && activeImportToast.parentNode) {
      activeImportToast.remove();
    }
    activeImportToast = null;
  }

  function hydrateMissingPlaylistCovers() {}

  async function matchSpotifyTracks(rawTracks, playlistName = 'Playlist', onProgress, options = {}) {
    if (el && el.linkImportModal) closeModal(el.linkImportModal);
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
