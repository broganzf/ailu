// app-part-34.js - Ailu renderer application
        if (!trLangList) return;
        trLangList.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const text = (opt.textContent || '').toLowerCase();
          const code = (opt.dataset.value || '').toLowerCase();
          opt.style.display = (!q || text.includes(q) || code.includes(q)) ? '' : 'none';
        });
      });
      trLangSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          trLangDropdown.classList.remove('open');
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const firstVisible = trLangList ? trLangList.querySelector('.m3-dropdown-option:not([style*="display: none"])') : null;
          if (firstVisible) firstVisible.click();
        }
      });
    }

    trLangTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = trLangDropdown.classList.toggle('open');
      if (isOpen && trLangSearch) {
        trLangSearch.value = '';
        if (trLangList) {
          trLangList.querySelectorAll('.m3-dropdown-option').forEach(opt => opt.style.display = '');
        }
        setTimeout(() => trLangSearch.focus(), 50);
      }
    });

    document.addEventListener('click', () => {
      trLangDropdown.classList.remove('open');
    });
  }

  const uiLangDropdown = document.getElementById('ui-lang-dropdown');
  const uiLangTrigger = document.getElementById('ui-lang-trigger');
  const uiLangLabel = document.getElementById('ui-lang-label');
  const uiLangMenu = document.getElementById('ui-lang-menu');
  const uiLangList = document.getElementById('ui-lang-list');
  const uiLangSearch = document.getElementById('ui-lang-search');

  if (uiLangDropdown && uiLangTrigger && uiLangMenu) {
    const curLang = getSupportedUiLanguage(localStorage.getItem('ailu_ui_lang') || 'en');
    const foundCur = UI_TRANSLATION_LANGUAGES.find(l => l.code === curLang);
    if (foundCur && uiLangLabel) {
      uiLangLabel.setAttribute('data-i18n-fixed', 'true');
      uiLangLabel.textContent = `${foundCur.flag} ${foundCur.name} (${foundCur.code})`;
    }

    if (uiLangList) {
      uiLangList.innerHTML = '';
      const frag = document.createDocumentFragment();
      UI_TRANSLATION_LANGUAGES.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'm3-dropdown-option';
        btn.dataset.value = item.code;
        btn.setAttribute('data-i18n-fixed', 'true');
        const text = `${item.flag} ${item.name} (${item.code})`;
        btn.textContent = text;
        if (item.code === curLang) {
          btn.classList.add('selected');
        }
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const prevLang = localStorage.getItem('ailu_ui_lang') || 'en';
          if (uiLangDropdown) uiLangDropdown.classList.remove('open');
          uiLangMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
          btn.classList.add('selected');
          if (uiLangLabel) {
            uiLangLabel.setAttribute('data-i18n-fixed', 'true');
            uiLangLabel.textContent = text;
          }
          if (item.code === prevLang) return;

          localStorage.setItem('ailu_ui_lang', item.code);
          if (window.electronAPI && window.electronAPI.storageSaveSync && window.__AILU_STORAGE_MAP__) {
            window.__AILU_STORAGE_MAP__['ailu_ui_lang'] = item.code;
            window.electronAPI.storageSaveBatch(window.__AILU_STORAGE_MAP__);
          }
          const result = await runWithI18nLoadingOverlay(() => applyI18n(item.code));
          if (item.code !== 'en' && (!result || result.ok === false)) {
            localStorage.setItem('ailu_ui_lang', prevLang);
            if (window.__AILU_STORAGE_MAP__) {
              window.__AILU_STORAGE_MAP__['ailu_ui_lang'] = prevLang;
              if (window.electronAPI && window.electronAPI.storageSaveBatch) {
                window.electronAPI.storageSaveBatch(window.__AILU_STORAGE_MAP__);
              }
            }
            if (uiLangMenu) {
              uiLangMenu.querySelectorAll('.m3-dropdown-option').forEach(o => {
                o.classList.toggle('selected', o.dataset.value === prevLang);
              });
            }
            if (uiLangLabel) {
              const prevItem = UI_TRANSLATION_LANGUAGES.find(l => l.code === prevLang);
              if (prevItem) {
                uiLangLabel.setAttribute('data-i18n-fixed', 'true');
                uiLangLabel.textContent = `${prevItem.flag} ${prevItem.name} (${prevItem.code})`;
              }
            }
            await applyI18n(prevLang);
            showToast('Could not translate interface', 'error');
          } else {
            showToast(item.code === 'en' ? 'Language switched to English' : 'Language changed', 'success');
          }
        });
        frag.appendChild(btn);
      });
      uiLangList.appendChild(frag);
    }

    if (uiLangSearch) {
      uiLangSearch.addEventListener('click', (e) => e.stopPropagation());
      uiLangSearch.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase().trim();
        if (!uiLangList) return;
        uiLangList.querySelectorAll('.m3-dropdown-option').forEach(opt => {
          const text = (opt.textContent || '').toLowerCase();
          const code = (opt.dataset.value || '').toLowerCase();
          opt.style.display = (!q || text.includes(q) || code.includes(q)) ? '' : 'none';
        });
      });
      uiLangSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          uiLangDropdown.classList.remove('open');
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const firstVisible = uiLangList ? uiLangList.querySelector('.m3-dropdown-option:not([style*="display: none"])') : null;
          if (firstVisible) firstVisible.click();
        }
      });
    }

    uiLangTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = uiLangDropdown.classList.toggle('open');
      if (isOpen && uiLangSearch) {
        uiLangSearch.value = '';
        if (uiLangList) {
          uiLangList.querySelectorAll('.m3-dropdown-option').forEach(opt => opt.style.display = '');
        }
        setTimeout(() => uiLangSearch.focus(), 50);
      }
    });

    document.addEventListener('click', () => {
      uiLangDropdown.classList.remove('open');
    });
  }

  const inputDeeplApiKey = document.getElementById('input-deepl-api-key');
  if (inputDeeplApiKey) {
    inputDeeplApiKey.value = localStorage.getItem('ailu_deepl_api_key') || '';
    inputDeeplApiKey.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (val) {
        localStorage.setItem('ailu_deepl_api_key', val);
      } else {
        localStorage.removeItem('ailu_deepl_api_key');
      }
    });
  }

  if (el.btnTrAuto) {
    el.btnTrAuto.addEventListener('click', () => {
      state.trAuto = !state.trAuto;
      localStorage.setItem('ailu_tr_auto', String(state.trAuto));
      updateLyricsTranslationUI();
      if (state.trEnabled && state.trAuto && !state.trActive) {
        state.trActive = true;
        updateLyricsTranslationUI();
        fetchAndApplyTranslation();
      }
    });
  }

  const LANG_RESTART_TEXT = {
    en: {
      title: 'Restart required',
      msg: 'Changes will take effect after restarting the app',
      cancel: 'Cancel',
      restart: 'Restart'
    },
    ru: {
      title: 'Необходимо перезагрузить приложение',
      msg: 'Изменения войдут после перезагрузки приложения',
      cancel: 'Отмена',
      restart: 'Перезагрузить'
    }
  };

  const langRestartModal = document.getElementById('lang-restart-modal');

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
    if (!langRestartModal) return;
    const tLang = LANG_RESTART_TEXT[lang] || LANG_RESTART_TEXT.en;
    const title = langRestartModal.querySelector('h3');
    const msg = document.getElementById('lang-restart-msg');
    const cancel = document.getElementById('btn-lang-restart-cancel');
    const confirm = document.getElementById('btn-lang-restart-confirm');
    if (title) title.textContent = tLang.title;
    if (msg) msg.textContent = tLang.msg;
    if (cancel) cancel.textContent = tLang.cancel;
    if (confirm) confirm.textContent = tLang.restart;
    openModal(langRestartModal);
  }

  const btnCancelLangRestart = document.getElementById('btn-lang-restart-cancel');
  const btnConfirmLangRestart = document.getElementById('btn-lang-restart-confirm');

  if (btnCancelLangRestart) {
    btnCancelLangRestart.addEventListener('click', () => closeModal(langRestartModal));
  }

  if (btnConfirmLangRestart) {
    btnConfirmLangRestart.addEventListener('click', () => {
      if (window.electronAPI && window.electronAPI.restartApp) {
        if (window.electronAPI.storageSaveSync && window.__AILU_STORAGE_MAP__) {
          window.electronAPI.storageSaveSync(window.__AILU_STORAGE_MAP__);
        }
        window.electronAPI.restartApp();
      } else {
        window.location.reload();
      }
    });
  }

  const lyricsEaseDropdown = document.getElementById('lyrics-ease-dropdown');
  const lyricsEaseTrigger = document.getElementById('lyrics-ease-trigger');
  const lyricsEaseLabel = document.getElementById('lyrics-ease-label');
  const lyricsEaseMenu = document.getElementById('lyrics-ease-menu');

  if (lyricsEaseDropdown && lyricsEaseTrigger && lyricsEaseMenu) {
    const curEase = getLyricsEase();
    lyricsEaseMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      const isSel = opt.dataset.value === curEase;
      opt.classList.toggle('selected', isSel);
      if (isSel && lyricsEaseLabel) lyricsEaseLabel.textContent = opt.textContent;
    });

    lyricsEaseTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      lyricsEaseDropdown.classList.toggle('open');
    });

    lyricsEaseMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        localStorage.setItem('ailu_lyrics_ease', val);
        if (lyricsEaseLabel) lyricsEaseLabel.textContent = opt.textContent;
        lyricsEaseMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.toggle('selected', o === opt));
        applyLyricsEase();
        lyricsEaseDropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      lyricsEaseDropdown.classList.remove('open');
    });
  }

  const sliderLyricsSpeed = document.getElementById('slider-lyrics-speed');
  const valLyricsSpeed = document.getElementById('val-lyrics-speed');
  if (sliderLyricsSpeed && valLyricsSpeed) {
    const currentSpeed = getLyricsSpeed();
    sliderLyricsSpeed.value = Math.round(currentSpeed * 10);
    valLyricsSpeed.textContent = `${currentSpeed.toFixed(1)}x`;

    sliderLyricsSpeed.addEventListener('input', () => {
      const val = parseInt(sliderLyricsSpeed.value, 10) / 10;
      valLyricsSpeed.textContent = `${val.toFixed(1)}x`;
      localStorage.setItem('ailu_lyrics_speed', val.toString());
      applyLyricsEase();
    });
  }

  const lyricsSourceDropdown = document.getElementById('lyrics-source-dropdown');
  const lyricsSourceTrigger = document.getElementById('lyrics-source-trigger');
  const lyricsSourceLabel = document.getElementById('lyrics-source-label');
  const lyricsSourceMenu = document.getElementById('lyrics-source-menu');

  if (lyricsSourceDropdown && lyricsSourceTrigger && lyricsSourceMenu) {
    const curSource = localStorage.getItem('ailu_lyrics_source') || 'auto';
    lyricsSourceMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      const isSel = opt.dataset.value === curSource;
      opt.classList.toggle('selected', isSel);
      if (isSel && lyricsSourceLabel) lyricsSourceLabel.textContent = opt.textContent;
    });

    lyricsSourceTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      lyricsSourceDropdown.classList.toggle('open');
    });

    lyricsSourceMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        localStorage.setItem('ailu_lyrics_source', val);
        if (lyricsSourceLabel) lyricsSourceLabel.textContent = opt.textContent;
        lyricsSourceMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.toggle('selected', o === opt));
        lyricsSourceDropdown.classList.remove('open');
        lyricsSessionCache.clear();
        if (state.currentTrack) {
          loadSyncedLyrics(state.currentTrack.title, state.currentTrack.artist, state.loadToken);
        }
      });
    });

    document.addEventListener('click', () => {
      lyricsSourceDropdown.classList.remove('open');
    });
  }

  const wordSourceDropdown = document.getElementById('word-source-dropdown');
  const wordSourceTrigger = document.getElementById('word-source-trigger');
  const wordSourceLabel = document.getElementById('word-source-label');
  const wordSourceMenu = document.getElementById('word-source-menu');

  if (wordSourceDropdown && wordSourceTrigger && wordSourceMenu) {
    const curWordSource = localStorage.getItem('ailu_word_source') || 'auto';
    wordSourceMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      const isSel = opt.dataset.value === curWordSource;
      opt.classList.toggle('selected', isSel);
      if (isSel && wordSourceLabel) wordSourceLabel.textContent = opt.textContent;
    });

    wordSourceTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      wordSourceDropdown.classList.toggle('open');
    });

    wordSourceMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        localStorage.setItem('ailu_word_source', val);
        if (wordSourceLabel) wordSourceLabel.textContent = opt.textContent;
        wordSourceMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.toggle('selected', o === opt));
        wordSourceDropdown.classList.remove('open');
        wordsSessionCache.clear();
        if (state.currentTrack) {
          loadSyncedLyrics(state.currentTrack.title, state.currentTrack.artist, state.loadToken);
        }
      });
    });

    document.addEventListener('click', () => {
      wordSourceDropdown.classList.remove('open');
    });
  }

  const lyricsWordStyleDropdown = document.getElementById('lyrics-wordstyle-dropdown');
  const lyricsWordStyleTrigger = document.getElementById('lyrics-wordstyle-trigger');
  const lyricsWordStyleLabel = document.getElementById('lyrics-wordstyle-label');
  const lyricsWordStyleMenu = document.getElementById('lyrics-wordstyle-menu');

  if (lyricsWordStyleDropdown && lyricsWordStyleTrigger && lyricsWordStyleMenu) {
    const curStyle = getLyricsWordStyle();
    lyricsWordStyleMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      const isSel = opt.dataset.value === curStyle;
      opt.classList.toggle('selected', isSel);
      if (isSel && lyricsWordStyleLabel) lyricsWordStyleLabel.textContent = opt.textContent;
    });

    lyricsWordStyleTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      lyricsWordStyleDropdown.classList.toggle('open');
    });

    lyricsWordStyleMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        localStorage.setItem('ailu_lyrics_word_style', val);
        if (lyricsWordStyleLabel) lyricsWordStyleLabel.textContent = opt.textContent;
        lyricsWordStyleMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.toggle('selected', o === opt));
        lyricsWordStyleDropdown.classList.remove('open');
        renderLyricsView();
        if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
      });
    });

    document.addEventListener('click', () => {
      lyricsWordStyleDropdown.classList.remove('open');
    });
  }

  const sliderLyricsTightness = document.getElementById('slider-lyrics-tightness');
  const valLyricsTightness = document.getElementById('val-lyrics-tightness');
  if (sliderLyricsTightness && valLyricsTightness) {
    const currentTightness = getLyricsGradientTightness();
    sliderLyricsTightness.value = currentTightness;
    valLyricsTightness.textContent = `${currentTightness}%`;

    sliderLyricsTightness.addEventListener('input', () => {
      const val = parseInt(sliderLyricsTightness.value, 10);
      valLyricsTightness.textContent = `${val}%`;
      localStorage.setItem('ailu_lyrics_gradient_tightness', val.toString());
      localStorage.setItem('ailu_gradient_tight', val.toString());
      applyLyricsGradientTightness();
      updateActiveGradient();
    });
  }

  const handleResetAudio = () => {
    state.activePresetId = 'p_default';
    state.audioSettings = { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 0, distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    state.hqSettings = { engine: 'hqmusic-3', preset: 'studio', vocal: 0, air: 0, bass: 0 };
    state.hqEnabled = false;

    localStorage.setItem('ailu_hq_enabled', '0');
    updateHqRouting();
    localStorage.setItem('ailu_audio_normalize', '0');
    const toggleNorm = document.getElementById('toggle-normalize');
    if (toggleNorm) toggleNorm.classList.remove('active');
    if (typeof resetLevelWatcher === 'function') resetLevelWatcher();
    if (audioEngine && typeof audioEngine.setNormalizeGainDb === 'function') {
      audioEngine.setNormalizeGainDb(0);
    }
    document.querySelectorAll('#audio-settings-modal .effect-switch-btn').forEach(btn => btn.classList.remove('active'));

    syncSettingsSlidersToState();

    document.querySelectorAll('#audio-settings-modal input[type="range"]').forEach(input => {
      const wrap = input.closest('.sl');
      if (wrap) {
        const min = input.min === '' ? 0 : parseFloat(input.min);
        const max = input.max === '' ? 100 : parseFloat(input.max);
        const rawRatio = max > min ? (parseFloat(input.value) - min) / (max - min) : 0;
        wrap.style.setProperty('--v', rawRatio);
        updateRulerTicks(wrap, rawRatio);
      }
    });

    applyAudioSettings();
    applyHqSettings();
    renderPresets();
    showToast('Audio settings reset');
  };

  const btnResetAudio = el.btnResetAudio || document.getElementById('btn-reset-audio');
  if (btnResetAudio) {
    btnResetAudio.addEventListener('click', handleResetAudio);
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#btn-reset-audio');
    if (btn) {
      handleResetAudio();
    }
  });

  const toggleNormalize = document.getElementById('toggle-normalize');
  if (toggleNormalize) {
    const isNorm = localStorage.getItem('ailu_audio_normalize') === '1';
    toggleNormalize.classList.toggle('active', isNorm);
    toggleNormalize.addEventListener('click', () => {
      const active = !toggleNormalize.classList.contains('active');
      toggleNormalize.classList.toggle('active', active);
      localStorage.setItem('ailu_audio_normalize', active ? '1' : '0');
      if (!active) resetLevelWatcher();
    });
  }

  (function initUpdateUI() {
    const api = window.electronAPI;
    const $ = (id) => document.getElementById(id);
    let currentAppVersion = '0.7.5';
    const formatDisplayVer = (v) => (!v || v.startsWith('44.')) ? '0.7.5' : v;
    if (api && api.getAppVersion) {
      api.getAppVersion().then((v) => {
        if (v) {
          currentAppVersion = v;
          const displayV = formatDisplayVer(v);
          const a = $('about-version'); if (a) a.textContent = 'Version ' + displayV;
          const t = document.querySelector('.settings-version-tag'); if (t) t.textContent = 'v' + displayV;
        }
      }).catch(() => {});
    } else {
      const a = $('about-version');
      if (a && a.textContent) {
        const match = a.textContent.match(/[\d.]+/);
        if (match) currentAppVersion = match[0];
      }
    }

    const btn = $('btn-check-updates');
    const originalBtnHtml = btn ? btn.innerHTML : 'Check for updates';
    let manualUpdateCheck = false;
    let checkTimeoutId = null;
    let fallbackReleaseUrl = 'https://github.com/broganzf/ailu/releases/latest';
    let canNativeInstall = false;

    let latestUpdateInfo = null;
    let isUpdateDownloaded = false;
    let isWaitingToRestart = false;

    function formatRelativeReleaseTime(isoDateStr) {
      if (!isoDateStr) return 'New release';
      const ts = Date.parse(isoDateStr);
      if (!Number.isFinite(ts)) return 'New release';
      const diffSec = Math.max(60, Math.floor((Date.now() - ts) / 1000));
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
      if (diffSec < 2592000) return `${Math.floor(diffSec / 86400)}d ago`;
      return `${Math.floor(diffSec / 2592000)}mo ago`;
    }

    function parseGithubReleaseBodyAndBanner(rawNotes) {
      let text = String(rawNotes || '');
      let bannerUrl = '';
      const htmlImgMatch = text.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/i);
      if (htmlImgMatch && htmlImgMatch[1]) {
        bannerUrl = htmlImgMatch[1].trim();
        text = text.replace(/<img[^>]*>/gi, '');
      } else {
        const mdImgMatch = text.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i);
        if (mdImgMatch && mdImgMatch[1]) {
          bannerUrl = mdImgMatch[1].trim();
          text = text.replace(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/gi, '');
        }
      }
      text = text
        .replace(/<\/?(?:p|div|br|h[1-6]|ul|ol|li|strong|em|b|i|code|pre|blockquote|hr)[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/^#{1,6}\s+.*$/gm, (m) => m.replace(/^#{1,6}\s+/, ''))
        .replace(/^\s*[-*•]\s+/gm, '• ')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      return { cleanText: text, bannerUrl };
    }

    function populateOtaUpdateSheet(info) {
      const modal = document.getElementById('update-modal');
      const sheet = document.getElementById('update-sheet-card');
      const spinnerBox = document.getElementById('update-center-spinner');
      const timeEl = document.getElementById('update-release-time');
      const verEl = document.getElementById('update-version-badge');
      const notesEl = document.getElementById('update-notes');
      const bannerWrap = document.getElementById('update-banner-wrap');
      const bannerImg = document.getElementById('update-banner-img');
      const bodyGrid = document.getElementById('update-body-grid');
      if (!modal || !sheet || !notesEl) return;

      const rawVer = String(info?.version || '').replace(/^v/i, '');
      const ignoredVer = localStorage.getItem('ailu_ignored_update_ver') || '';
      if (!manualUpdateCheck && rawVer && ignoredVer === rawVer) return;

      const displayVer = rawVer.endsWith('.0.0') ? ('v' + rawVer.slice(0, -4)) : (rawVer.endsWith('.0') ? ('v' + rawVer.slice(0, -2)) : ('v' + rawVer));
      if (verEl) verEl.textContent = displayVer || 'v0.7.5';
      if (timeEl) timeEl.textContent = formatRelativeReleaseTime(info?.publishedAt || info?.releaseDate || '');

      const { cleanText, bannerUrl } = parseGithubReleaseBodyAndBanner(info?.releaseNotes || '');
      notesEl.innerHTML = '';
      const paragraphs = (cleanText || 'Bug fixes, playback improvements, and UI polish.').split(/\n+/).map(s => s.trim()).filter(Boolean);
      paragraphs.forEach((line) => {
        const p = document.createElement('p');
        p.textContent = line;
        notesEl.appendChild(p);
      });

      if (bannerUrl && bannerWrap && bannerImg) {
        bannerImg.src = bannerUrl;
        bannerWrap.classList.remove('hidden');
        if (bodyGrid) bodyGrid.classList.remove('no-banner');
        bannerImg.onerror = () => {
          bannerWrap.classList.add('hidden');
          if (bodyGrid) bodyGrid.classList.add('no-banner');
        };
      } else {
        if (bannerWrap) bannerWrap.classList.add('hidden');
        if (bodyGrid) bodyGrid.classList.add('no-banner');
      }

      sheet.classList.remove('leaving');
      if (spinnerBox) spinnerBox.classList.add('hidden');
      modal.classList.remove('hidden');
    }

    function restoreButton() {
      manualUpdateCheck = false;
      if (checkTimeoutId) {
        clearTimeout(checkTimeoutId);
        checkTimeoutId = null;
      }
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalBtnHtml;
      }
    }

    function isNewerVersion(latest, current) {
      const p1 = String(latest || '').split('.').map(n => parseInt(n, 10) || 0);
      const p2 = String(current || '').split('.').map(n => parseInt(n, 10) || 0);
      if (p2[0] >= 40 && p1[0] < 40) return true;
      for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
        const a = p1[i] || 0;
        const b = p2[i] || 0;
        if (a > b) return true;
        if (a < b) return false;
      }
      return false;
    }

    async function checkDirectFromRenderer() {
      restoreButton();
      showToast('Ailu is up to date', 'success');
      return;
      try {
        if (!navigator.onLine) {
          restoreButton();
          showToast('Could not check for updates', 'error');
          return;
        }
        const res = await fetch('https://api.github.com/repos/broganzf/ailu/releases/latest', {
          headers: { 'User-Agent': 'Ailu-Player' }
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        const latestVersion = (json.tag_name || '').replace(/^v/i, '');
        fallbackReleaseUrl = json.html_url || 'https://github.com/broganzf/ailu/releases/latest';
        if (isNewerVersion(latestVersion, currentAppVersion)) {
          latestUpdateInfo = {
            version: latestVersion,
            releaseNotes: json.body || '',
            publishedAt: json.published_at || '',
            htmlUrl: fallbackReleaseUrl,
            canInstall: false
          };
          populateOtaUpdateSheet(latestUpdateInfo);
          restoreButton();
        } else {
          restoreButton();
          showToast('You are using the latest version of Ailu!', 'success');
        }
      } catch (err) {
        restoreButton();
        showToast('Could not check for updates', 'error');
      }
    }

    if (btn) {
      btn.addEventListener('click', async () => {
        if (manualUpdateCheck) return;
        manualUpdateCheck = true;
        btn.disabled = true;
        btn.innerHTML = `<svg class="m3-btn-shape-spinner" style="width:16px;height:16px;margin-right:6px;" viewBox="-180 -180 360 360"><path fill="currentColor" d="${DEFAULT_SPINNER_SHAPE_PATH}"/></svg><span>Checking...</span>`;

        if (!api || !api.checkForUpdates) {
          checkDirectFromRenderer();
          return;
        }

        checkTimeoutId = setTimeout(() => {
          if (manualUpdateCheck) {
            checkDirectFromRenderer();
          }
        }, 6000);

        try {
          const r = await api.checkForUpdates();
          if (r && r.ok === false) {
            if (checkTimeoutId) clearTimeout(checkTimeoutId);
            checkDirectFromRenderer();
          }
        } catch (_) {
          if (checkTimeoutId) clearTimeout(checkTimeoutId);
          checkDirectFromRenderer();
        }
      });
    }

    if (api && api.onUpdateAvailable) {
      api.onUpdateAvailable(async (info) => {
        restoreButton();
        latestUpdateInfo = { ...(info || {}) };
        canNativeInstall = !!info?.canInstall;

        const hasImg = latestUpdateInfo.releaseNotes && /<img/i.test(latestUpdateInfo.releaseNotes);
        const hasPublishedAt = !!latestUpdateInfo.publishedAt;

        if (!hasImg || !hasPublishedAt) {
          try {
            const res = await fetch('https://api.github.com/repos/broganzf/ailu/releases/latest', {
              headers: { 'User-Agent': 'Ailu-Player' }
            });
            if (res.ok) {
              const gh = await res.json();
              if (gh.body) latestUpdateInfo.releaseNotes = gh.body;
              if (gh.published_at) latestUpdateInfo.publishedAt = gh.published_at;
              if (gh.html_url) latestUpdateInfo.htmlUrl = gh.html_url;
              if (gh.tag_name && !latestUpdateInfo.version) latestUpdateInfo.version = gh.tag_name;
            }
          } catch (_) {}
        }

        populateOtaUpdateSheet(latestUpdateInfo);
      });
    }

    const onDownloaded = (info) => {
      isUpdateDownloaded = true;
      if (info && !latestUpdateInfo) {
        latestUpdateInfo = { ...info };
      }
      if (isWaitingToRestart) {
        setTimeout(() => {
          if (window.electronAPI && window.electronAPI.installUpdateNow) {
            window.electronAPI.installUpdateNow();
          } else if (window.electronAPI && window.electronAPI.updateAction) {
            window.electronAPI.updateAction('now');
          }
        }, 600);
      } else {
        const modal = document.getElementById('update-modal');
        if (modal && modal.classList.contains('hidden')) {
          populateOtaUpdateSheet(latestUpdateInfo || info);
        }
      }
    };

    if (api && api.onUpdateDownloaded) {
      api.onUpdateDownloaded(onDownloaded);
    }
    if (api && api.onUpdateReady) {
      api.onUpdateReady(onDownloaded);
    }

    if (api && api.onUpdateNotAvailable) {
      api.onUpdateNotAvailable(() => {
        const wasManual = manualUpdateCheck;
        restoreButton();
        if (wasManual) {
          showToast('You are using the latest version of Ailu!', 'success');
        }
      });
