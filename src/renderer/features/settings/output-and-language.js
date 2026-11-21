import { app } from '../../runtime/app-context.js';


async function applyWelcomeResult(d) {
    if (!d || d.skipped) return;
    function setSwitch(btn, on) { if (btn && btn.classList.contains('active') !== !!on) btn.click(); }
    function commitSlider(el, value) {
      if (!el || value === undefined || value === null) return;
      const min = el.min !== '' ? Number(el.min) : 0;
      const max = el.max !== '' ? Number(el.max) : 100;
      const clamped = Math.min(Math.max(Number(value), min), max);
      if (!Number.isFinite(clamped)) return;
      el.value = String(clamped);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (d.theme) {
      const modeBtn = document.querySelector(`.theme-mode-btn[data-theme-mode="${d.theme.b < 50 ? 'dark' : 'light'}"]`);
      if (modeBtn) modeBtn.click();
      commitSlider(document.getElementById('slider-theme-hue'), d.theme.h);
      commitSlider(document.getElementById('slider-theme-brightness'), d.theme.b);
      commitSlider(document.getElementById('slider-theme-intensity'), d.theme.s);
    }

    if (d.toggles) {
      if (d.toggles.ailu_show_local !== undefined) setSwitch(document.getElementById('btn-show-local'), d.toggles.ailu_show_local);
      if (d.toggles.ailu_no_hand_cursor !== undefined) setSwitch(document.getElementById('btn-no-hand-cursor'), d.toggles.ailu_no_hand_cursor);
      if (d.toggles.ailu_perf_mode !== undefined) setSwitch(document.getElementById('btn-perf-mode'), d.toggles.ailu_perf_mode);
      if (d.toggles.ailu_custom_bg_enabled && d.background) {
        localStorage.setItem('ailu_bg_url', d.background);
        if (typeof app.fn.updateCustomBg === 'function') app.fn.updateCustomBg();
        if (typeof app.fn.onBackgroundChanged === 'function') app.fn.onBackgroundChanged('custom', true);
      }
    }

    if (d.discord !== undefined) setSwitch(document.getElementById('btn-discord-rpc'), d.discord);

    if (Array.isArray(d.seedArtists) && d.seedArtists.length > 0) {
      try {
        const fb = typeof app.fn.getMixFeedback === 'function'
          ? app.fn.getMixFeedback()
          : { likedArtists: [], dislikedArtists: [], likedTracks: [], dislikedTracks: [], ratingsByMix: {} };
        const existing = new Set((fb.likedArtists || []).map(a => String(a).toLowerCase()));
        for (const artist of d.seedArtists) {
          const clean = String(artist || '').trim();
          if (clean && !existing.has(clean.toLowerCase())) {
            fb.likedArtists.push(clean);
            existing.add(clean.toLowerCase());
          }
        }
        if (typeof app.fn.saveMixFeedback === 'function') app.fn.saveMixFeedback(fb);
        else localStorage.setItem('ailu_mix_feedback', JSON.stringify(fb));
        setTimeout(() => {
          if (typeof app.fn.loadMyWave === 'function') app.fn.loadMyWave(true);
          if (typeof app.fn.generateDailyMixes === 'function') app.fn.generateDailyMixes(true);
          if (typeof app.fn.renderSpotifyHome === 'function') app.fn.renderSpotifyHome();
        }, 350);
      } catch (e) {
        console.warn('Welcome artist seeding failed:', e);
      }
    }

    if (Array.isArray(d.localTracks) && d.localTracks.length > 0) {
      setSwitch(document.getElementById('btn-show-local'), true);
      if (typeof app.fn.mergeLocalFiles === 'function') {
        app.fn.mergeLocalFiles(d.localTracks);
      }
    }

    if (d.spotifyConnected) {
      if (typeof app.fn.setSpotifyAutosyncEnabled === 'function') {
        app.fn.setSpotifyAutosyncEnabled(d.spotifyAutosync !== false);
      }
      if (typeof app.fn.syncSpotifyAccountLibrary === 'function') {
        app.fn.syncSpotifyAccountLibrary({ interactive: true });
      }
    } else if (d.spotify && (d.spotify.url || (Array.isArray(d.spotify.tracks) && d.spotify.tracks.length > 0))) {
      if (typeof app.fn.importSpotifyTracksDirect === 'function') {
        app.fn.importSpotifyTracksDirect(d.spotify);
      }
    }

    if (d.apple && (d.apple.url || (Array.isArray(d.apple.tracks) && d.apple.tracks.length > 0))) {
      if (typeof app.fn.importAppleTracksDirect === 'function') {
        app.fn.importAppleTracksDirect(d.apple);
      }
    } else if (d.appleOpenFileImport && typeof app.fn.openAppleImportModal === 'function') {
      app.fn.openAppleImportModal();
      if (typeof app.fn.setAppleImportMode === 'function') {
        app.fn.setAppleImportMode('file');
      }
    }

    if (d.youtubePlaylist && Array.isArray(d.youtubePlaylist.tracks) && d.youtubePlaylist.tracks.length > 0) {
      if (typeof app.fn.importSpotifyTracksDirect === 'function') {
        app.fn.importSpotifyTracksDirect({
          url: d.youtubePlaylist.url || '',
          name: d.youtubePlaylist.name || 'YouTube Playlist',
          cover: d.youtubePlaylist.cover || '',
          tracks: d.youtubePlaylist.tracks,
          syncEnabled: false
        });
      }
    }

    if (d.youtubeConnected && typeof app.fn.handleGoogleLoginImport === 'function') {
      app.fn.handleGoogleLoginImport();
    }

    app.vars.showToast('Welcome to Ailu!', 'info');
  }

function checkCompactLayout() {
    const isMini = window.innerWidth <= 520;
    document.body.classList.toggle('mini', isMini);
    const savedLyricsOn = localStorage.getItem('ailu_mini_lyrics') === '1';
    document.body.classList.toggle('mini-lyrics-on', isMini && savedLyricsOn);
    const btn = document.getElementById('btn-mini-lyrics');
    if (btn) btn.classList.toggle('active', isMini && savedLyricsOn);
    if (isMini && savedLyricsOn) {
      app.fn.renderMiniLyrics();
      if (app.vars.el.nativeAudio) app.fn.updateMiniLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
    }
  }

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

async function applyAudioOutputDevice(deviceId) {
    app.vars.currentAudioOutputDeviceId = deviceId || 'default';
    try {
      localStorage.setItem('ailu_audio_output_device', app.vars.currentAudioOutputDeviceId);
    } catch (_) {}

    const targetId = (deviceId === 'default' || !deviceId) ? '' : deviceId;

    if (app.vars.el.nativeAudio && typeof app.vars.el.nativeAudio.setSinkId === 'function') {
      try {
        await app.vars.el.nativeAudio.setSinkId(targetId);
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
        const isMatch = (opt.dataset.value === app.vars.currentAudioOutputDeviceId) ||
                        (opt.dataset.value === '' && app.vars.currentAudioOutputDeviceId === 'default') ||
                        (opt.dataset.value === 'default' && app.vars.currentAudioOutputDeviceId === '');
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
      app.vars.knownAudioOutputIds = new Set(audioOutputs.map(d => d.deviceId));

      const dropdown = document.getElementById('audio-output-dropdown');
      const label = document.getElementById('audio-output-label');
      const menu = document.getElementById('audio-output-menu');

      if (menu) {
        menu.innerHTML = '';

        const defaultOpt = document.createElement('button');
        defaultOpt.type = 'button';
        const isDefault = (!app.vars.currentAudioOutputDeviceId || app.vars.currentAudioOutputDeviceId === 'default' || app.vars.currentAudioOutputDeviceId === '');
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
          const isSel = (device.deviceId === app.vars.currentAudioOutputDeviceId);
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

async function runWithI18nLoadingOverlay(taskFn) {
    const overlay = document.getElementById('i18n-loading-overlay');
    if (!overlay) {
      if (taskFn) return await taskFn();
      return { ok: true };
    }
    overlay.classList.remove('hidden');
    requestAnimationFrame(() => overlay.classList.add('visible'));

    const S = window.AiluShapes;
    let animActive = true;
    if (S && S.ready()) {
      let fromIdx = 0, toIdx = S.next(0), stepStart = performance.now();
      const STEP_MS = 1000;
      const K = S.K;
      const pathEl = overlay.querySelector('path');
      const frame = (now) => {
        if (!animActive || !overlay.isConnected) return;
        if (now - stepStart >= STEP_MS) {
          fromIdx = toIdx;
          toIdx = S.next(fromIdx);
          stepStart = now;
        }
        const e = S.ease(Math.min(1, (now - stepStart) / STEP_MS));
        const a = S.profile(fromIdx), b = S.profile(toIdx);
        let d = '';
        for (let k = 0; k < K; k += 4) {
          const th = -Math.PI + (Math.PI * 2 * k) / K;
          const r = a[k] + (b[k] - a[k]) * e;
          d += `${k === 0 ? 'M' : 'L'}${(Math.cos(th) * r).toFixed(1)},${(Math.sin(th) * r).toFixed(1)}`;
        }
        d += 'Z';
        if (pathEl) pathEl.setAttribute('d', d);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }

    let result = { ok: false };
    try {
      const [r] = await Promise.all([
        typeof taskFn === 'function' ? taskFn() : Promise.resolve({ ok: true }),
        new Promise(res => setTimeout(res, 600))
      ]);
      result = r || { ok: true };
    } catch (error) {
      result = { ok: false, error: error && error.message ? error.message : String(error) };
    } finally {
      animActive = false;
      overlay.classList.remove('visible');
      setTimeout(() => {
        overlay.classList.add('hidden');
      }, 220);
    }
    return result;
  }

function showLangRestartDialog(lang) {
    if (!app.vars.langRestartModal) return;
    const tLang = app.vars.LANG_RESTART_TEXT[lang] || app.vars.LANG_RESTART_TEXT.en;
    const title = app.vars.langRestartModal.querySelector('h3');
    const msg = document.getElementById('lang-restart-msg');
    const cancel = document.getElementById('btn-lang-restart-cancel');
    const confirm = document.getElementById('btn-lang-restart-confirm');
    if (title) title.textContent = tLang.title;
    if (msg) msg.textContent = tLang.msg;
    if (cancel) cancel.textContent = tLang.cancel;
    if (confirm) confirm.textContent = tLang.restart;
    app.fn.openModal(app.vars.langRestartModal);
  }

export function register() {
  app.fn.applyWelcomeResult = applyWelcomeResult;
  window.__ailuApplyWelcomeResult = applyWelcomeResult;
  app.fn.checkCompactLayout = checkCompactLayout;
  app.fn.toggleMiniWindow = toggleMiniWindow;
  app.fn.applyAudioOutputDevice = applyAudioOutputDevice;
  app.fn.refreshAudioOutputDevices = refreshAudioOutputDevices;
  app.fn.runWithI18nLoadingOverlay = runWithI18nLoadingOverlay;
}

export async function init() {
  const btnReopenWelcome = document.getElementById('btn-reopen-welcome');
  if (btnReopenWelcome) {
    btnReopenWelcome.addEventListener('click', () => {
      if (window.electronAPI && typeof window.electronAPI.reopenWelcome === 'function') {
        window.electronAPI.reopenWelcome();
      }
    });
  }
}
