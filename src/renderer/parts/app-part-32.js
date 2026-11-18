// app-part-32.js - Ailu renderer application
      }
    }

    const btnDisable = document.getElementById('btn-disable-animations');
    if (btnDisable) btnDisable.classList.toggle('active', isDisableAnimations);

    let smoothWheelItem = document.getElementById('setting-smooth-wheel-scrolling');
    if (!smoothWheelItem) {
      smoothWheelItem = document.createElement('div');
      smoothWheelItem.className = 'setting-item';
      smoothWheelItem.id = 'setting-smooth-wheel-scrolling';
      smoothWheelItem.style.cssText = 'flex-direction: column; align-items: stretch;';
      smoothWheelItem.innerHTML = '<div class="setting-item-top" style="align-items: center; justify-content: space-between;"><div style="display: flex; flex-direction: column; gap: 2px;"><span class="setting-name" data-i18n>Smooth wheel scrolling</span><span style="font-size: calc(12px * var(--font-scale, 1)); color: var(--md-sys-color-outline);" data-i18n>Animates discrete mouse-wheel notches instead of instant 1:1 scrolling (requires restart).</span></div><button class="effect-switch-btn" id="btn-smooth-wheel-scrolling" type="button"><span class="thumb"></span></button></div>';
      if (item.nextSibling) pane.insertBefore(smoothWheelItem, item.nextSibling);
      else pane.appendChild(smoothWheelItem);

      const btnSmoothWheel = document.getElementById('btn-smooth-wheel-scrolling');
      if (btnSmoothWheel) {
        const initSmooth = localStorage.getItem('ailu_smooth_wheel_scrolling') === '1';
        btnSmoothWheel.classList.toggle('active', initSmooth);
        if (window.electronAPI && typeof window.electronAPI.getSmoothWheelScrolling === 'function') {
          window.electronAPI.getSmoothWheelScrolling().then((enabled) => {
            btnSmoothWheel.classList.toggle('active', !!enabled);
            localStorage.setItem('ailu_smooth_wheel_scrolling', enabled ? '1' : '0');
          }).catch(() => {});
        }
        btnSmoothWheel.addEventListener('click', () => {
          const next = !btnSmoothWheel.classList.contains('active');
          btnSmoothWheel.classList.toggle('active', next);
          localStorage.setItem('ailu_smooth_wheel_scrolling', next ? '1' : '0');
          if (window.electronAPI && typeof window.electronAPI.setSmoothWheelScrolling === 'function') {
            window.electronAPI.setSmoothWheelScrolling(next);
          }
          if (typeof showToast === 'function') {
            showToast(next ? 'Smooth wheel scrolling enabled (restart Ailu to apply fully)' : 'Instant wheel scrolling enabled (restart Ailu to apply fully)', 'info', 2600);
          }
        });
      }
    }

    const oldPerf = document.getElementById('btn-perf-mode');
    if (oldPerf) {
      const oldItem = oldPerf.closest('.setting-item');
      if (oldItem && oldItem !== item) oldItem.style.display = 'none';
    }
  }
  window.ensureDisableAnimationsDOM = ensureDisableAnimationsDOM;
  if (window.electronAPI && typeof window.electronAPI.getSmoothWheelScrolling === 'function') {
    window.electronAPI.getSmoothWheelScrolling().then((enabled) => {
      try { localStorage.setItem('ailu_smooth_wheel_scrolling', enabled ? '1' : '0'); } catch (_) {}
    }).catch(() => {});
  }

  setDisableAnimations(isDisableAnimations, false);

  const btnPerfMode = document.getElementById('btn-perf-mode');
  if (btnPerfMode) {
    btnPerfMode.addEventListener('click', () => {
      const next = !btnPerfMode.classList.contains('active');
      setDisableAnimations(next);
    });
  }

  if (btnWavyProgress) {
    btnWavyProgress.addEventListener('click', () => {
      const isWavy = localStorage.getItem('ailu_wavy_progress') !== 'false';
      const next = !isWavy;
      localStorage.setItem('ailu_wavy_progress', next ? 'true' : 'false');
      updateWavyProgressUI();
      hasDrawnPausedFrame = false;
    });
  }

  if (btnProgressKnob) {
    btnProgressKnob.addEventListener('click', () => {
      const isKnob = localStorage.getItem('ailu_progress_knob') === 'true';
      const next = !isKnob;
      localStorage.setItem('ailu_progress_knob', next ? 'true' : 'false');
      updateProgressKnobUI();
      hasDrawnPausedFrame = false;
      if (!animationFrameId && typeof startVisualizers === 'function') startVisualizers();
    });
  }

  if (btnProgressBg) {
    btnProgressBg.addEventListener('click', () => {
      const isBg = localStorage.getItem('ailu_progress_bg') !== 'false';
      const next = !isBg;
      localStorage.setItem('ailu_progress_bg', next ? 'true' : 'false');
      updateProgressBgUI();
      hasDrawnPausedFrame = false;
      if (!animationFrameId && typeof startVisualizers === 'function') startVisualizers();
    });
  }

  updateWavyProgressUI();
  updateProgressKnobUI();
  updateProgressBgUI();

  const btnTrayOnClose = document.getElementById('btn-tray-on-close');
  const storedTrayOnClose = localStorage.getItem('ailu_tray_on_close');
  const savedTrayOnClose = storedTrayOnClose !== null
    ? storedTrayOnClose === 'true'
    : /Windows|Mac/.test(navigator.userAgent);
  if (btnTrayOnClose) {
    btnTrayOnClose.classList.toggle('active', savedTrayOnClose);
    btnTrayOnClose.addEventListener('click', () => {
      const next = !btnTrayOnClose.classList.contains('active');
      btnTrayOnClose.classList.toggle('active', next);
      localStorage.setItem('ailu_tray_on_close', next ? 'true' : 'false');
      if (window.electronAPI && window.electronAPI.setTrayOnClose) {
        window.electronAPI.setTrayOnClose(next);
      }
    });
  }
  if (window.electronAPI && window.electronAPI.setTrayOnClose) {
    window.electronAPI.setTrayOnClose(savedTrayOnClose);
  }

  const btnMultiInstance = document.getElementById('btn-multi-instance');
  if (btnMultiInstance && window.electronAPI && window.electronAPI.getMultiInstance) {
    window.electronAPI.getMultiInstance().then((on) => btnMultiInstance.classList.toggle('active', !!on));
    btnMultiInstance.addEventListener('click', () => {
      const next = !btnMultiInstance.classList.contains('active');
      btnMultiInstance.classList.toggle('active', next);
      window.electronAPI.setMultiInstance(next);
      showToast(next ? 'Multiple instances will be allowed after restart' : 'Single instance mode after restart', 'info');
    });
  }

  const btnGlobalShortcuts = document.getElementById('btn-global-shortcuts');
  if (btnGlobalShortcuts && window.electronAPI && window.electronAPI.getGlobalShortcuts) {
    window.electronAPI.getGlobalShortcuts().then((on) => btnGlobalShortcuts.classList.toggle('active', !!on));
    btnGlobalShortcuts.addEventListener('click', () => {
      const next = !btnGlobalShortcuts.classList.contains('active');
      btnGlobalShortcuts.classList.toggle('active', next);
      window.electronAPI.setGlobalShortcuts(next);
    });
  }

  function normalizeProxyString(raw) {
    let clean = String(raw || '').trim();
    if (!clean) return '';
    if (clean.includes('://')) return clean;

    const quadMatch = clean.match(/^([^:]+):(\d+):([^:]+):(.+)$/);
    if (quadMatch) {
      const [, host, port, user, pass] = quadMatch;
      return `socks5://${user}:${pass}@${host}:${port}`;
    }

    const pairMatch = clean.match(/^([^:]+):(\d+)$/);
    if (pairMatch) {
      const [, host, port] = pairMatch;
      const httpPorts = ['8080', '8888', '3128', '10809'];
      const protocol = httpPorts.includes(port) ? 'http://' : 'socks5://';
      return `${protocol}${host}:${port}`;
    }

    return `socks5://${clean}`;
  }

  function initProxyManager() {
    const btnProxyEnable = document.getElementById('btn-proxy-enable');
    const proxyInputUrl = document.getElementById('proxy-input-url');
    const btnProxyAdd = document.getElementById('btn-proxy-add');
    const btnProxyTest = document.getElementById('btn-proxy-test');
    const proxyListContainer = document.getElementById('proxy-list-container');

    function getProxyList() {
      try {
        const raw = localStorage.getItem('ailu_proxy_list');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }

    function saveProxyList(list) {
      localStorage.setItem('ailu_proxy_list', JSON.stringify(list));
    }

    function isProxyEnabled() {
      return localStorage.getItem('ailu_proxy_enabled') === 'true';
    }

    function getActiveProxy() {
      const list = getProxyList();
      if (!list.length) return null;
      const activeId = localStorage.getItem('ailu_proxy_active_id');
      return list.find(p => p.id === activeId) || list[0];
    }

    function syncActiveProxyToBackend() {
      const enabled = isProxyEnabled();
      const activeProxy = getActiveProxy();
      const activeProxyUrl = (enabled && activeProxy) ? activeProxy.url : '';
      const payload = {
        enabled: Boolean(enabled && activeProxyUrl),
        proxyUrl: activeProxyUrl
      };

      const port = state.serverPort || 38472;
      fetch(`http://127.0.0.1:${port}/api/proxy-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(e => console.error('Failed to sync proxy config to server', e));

      if (window.electronAPI && typeof window.electronAPI.setAppProxy === 'function') {
        window.electronAPI.setAppProxy(payload.enabled ? activeProxyUrl : '').catch(e => console.error('Failed to set app proxy', e));
      }
    }

    function renderProxyList() {
      if (!proxyListContainer) return;
      const list = getProxyList();
      const activeProxy = getActiveProxy();
      const activeId = activeProxy ? activeProxy.id : null;

      if (!list.length) {
        proxyListContainer.innerHTML = '<div style="font-size: 12px; opacity: 0.6; padding: 6px 4px;">No proxies configured</div>';
        return;
      }

      proxyListContainer.innerHTML = '';
      list.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'proxy-list-item' + (item.id === activeId ? ' active' : '');
        row.dataset.proxyId = item.id;

        let proto = 'PROXY';
        try {
          const u = new URL(item.url);
          proto = u.protocol.replace(':', '').toUpperCase();
        } catch (_) {
          if (item.url.startsWith('socks5://')) proto = 'SOCKS5';
          else if (item.url.startsWith('http://')) proto = 'HTTP';
          else if (item.url.startsWith('https://')) proto = 'HTTPS';
        }

        const left = document.createElement('div');
        left.className = 'proxy-item-left';

        const badge = document.createElement('span');
        badge.className = 'proxy-item-badge';
        badge.textContent = proto;

        const urlSpan = document.createElement('span');
        urlSpan.className = 'proxy-item-url';
        urlSpan.textContent = item.url;
        urlSpan.title = item.url;

        left.appendChild(badge);
        left.appendChild(urlSpan);

        const right = document.createElement('div');
        right.style.display = 'flex';
        right.style.alignItems = 'center';
        right.style.gap = '8px';
        right.style.flexShrink = '0';

        if (typeof item.ping === 'number') {
          const pingSpan = document.createElement('span');
          pingSpan.className = 'proxy-item-ping';
          pingSpan.textContent = `${item.ping} ms`;
          right.appendChild(pingSpan);
        }

        const btnRemove = document.createElement('button');
        btnRemove.type = 'button';
        btnRemove.className = 'btn-proxy-remove';
        btnRemove.title = 'Remove proxy';
        btnRemove.setAttribute('aria-label', 'Remove proxy');
        btnRemove.innerHTML = '&minus;';

        btnRemove.addEventListener('click', (e) => {
          e.stopPropagation();
          let currentList = getProxyList();
          currentList = currentList.filter(p => p.id !== item.id);
          saveProxyList(currentList);
          if (localStorage.getItem('ailu_proxy_active_id') === item.id) {
            const nextActive = currentList[0];
            if (nextActive) {
              localStorage.setItem('ailu_proxy_active_id', nextActive.id);
            } else {
              localStorage.removeItem('ailu_proxy_active_id');
            }
          }
          renderProxyList();
          syncActiveProxyToBackend();
        });

        right.appendChild(btnRemove);

        row.appendChild(left);
        row.appendChild(right);

        row.addEventListener('click', () => {
          localStorage.setItem('ailu_proxy_active_id', item.id);
          renderProxyList();
          syncActiveProxyToBackend();
        });

        proxyListContainer.appendChild(row);
      });
    }

    if (btnProxyEnable) {
      btnProxyEnable.classList.toggle('active', isProxyEnabled());
      btnProxyEnable.addEventListener('click', () => {
        const next = !isProxyEnabled();
        localStorage.setItem('ailu_proxy_enabled', next ? 'true' : 'false');
        btnProxyEnable.classList.toggle('active', next);
        syncActiveProxyToBackend();
      });
    }

    function handleAdd() {
      if (!proxyInputUrl) return;
      const raw = proxyInputUrl.value.trim();
      const url = normalizeProxyString(raw);
      if (!url) {
        showToast('Please enter a proxy URL');
        return;
      }
      const list = getProxyList();
      const newProxy = {
        id: 'pxy_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        url,
        ping: null
      };
      list.push(newProxy);
      saveProxyList(list);
      localStorage.setItem('ailu_proxy_active_id', newProxy.id);
      localStorage.setItem('ailu_proxy_enabled', 'true');
      if (btnProxyEnable) btnProxyEnable.classList.add('active');
      proxyInputUrl.value = '';
      renderProxyList();
      syncActiveProxyToBackend();
      showToast('Proxy added and activated');
    }

    if (btnProxyAdd) {
      btnProxyAdd.addEventListener('click', handleAdd);
    }
    if (proxyInputUrl) {
      proxyInputUrl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleAdd();
        }
      });
    }

    if (btnProxyTest) {
      btnProxyTest.addEventListener('click', async () => {
        const activeProxy = getActiveProxy();
        if (!activeProxy) {
          showToast('No active proxy to test');
          return;
        }
        btnProxyTest.disabled = true;
        showToast('Testing proxy connection...');
        try {
          const port = state.serverPort || 38472;
          const res = await fetch(`http://127.0.0.1:${port}/api/proxy-test`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ proxyUrl: activeProxy.url })
          });
          const data = await res.json();
          if (data && data.success && typeof data.pingMs === 'number') {
            const list = getProxyList();
            const target = list.find(p => p.id === activeProxy.id);
            if (target) {
              target.ping = data.pingMs;
              saveProxyList(list);
            }
            renderProxyList();
            showToast('Proxy connected (' + data.pingMs + ' ms)');
          } else {
            showToast('Proxy connection failed');
          }
        } catch (_) {
          showToast('Proxy connection failed');
        } finally {
          btnProxyTest.disabled = false;
        }
      });
    }

    renderProxyList();
    syncActiveProxyToBackend();
  }

  function initSongQualitySetting() {
    const drop = document.getElementById('dropdown-song-quality');
    const trigger = document.getElementById('btn-song-quality-trigger');
    const label = document.getElementById('label-song-quality');
    const menu = document.getElementById('menu-song-quality');

    if (!drop || !trigger || !menu) return;

    const qualityNames = { low: 'Low', medium: 'Medium', high: 'High', max: 'Max' };
    const saved = localStorage.getItem('ailu_audio_quality') || 'medium';
    const active = qualityNames[saved] ? saved : 'medium';

    const applySelection = (val) => {
      if (label) label.textContent = qualityNames[val] || 'Medium';
      menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.classList.toggle('selected', opt.dataset.val === val);
      });
    };

    applySelection(active);

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      drop.classList.toggle('open');
    });

    menu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = opt.dataset.val;
        if (val) {
          localStorage.setItem('ailu_audio_quality', val);
          applySelection(val);
        }
        drop.classList.remove('open');
      });
    });

    document.addEventListener('click', () => {
      drop.classList.remove('open');
    });
  }

  function reorderSettingsNav() {
    const nav = document.getElementById('settings-nav');
    if (!nav) return;
    const searchBox = nav.querySelector('.settings-search-box');
    if (searchBox && nav.firstElementChild !== searchBox) {
      nav.insertBefore(searchBox, nav.firstElementChild);
    }
    const order = ['interface', 'theme', 'banners', 'tracks', 'integrations', 'storage', 'about', 'advanced', 'custom-themes', 'plugins'];
    const buttons = Array.from(nav.querySelectorAll('.settings-nav-btn'));
    if (!buttons.length) return;
    const btnMap = new Map();
    buttons.forEach(b => {
      if (b.dataset.cat) btnMap.set(b.dataset.cat, b);
    });
    order.forEach(cat => {
      const b = btnMap.get(cat);
      if (b) nav.appendChild(b);
    });
    let spacer = nav.querySelector('div[style*="flex"]') || nav.querySelector('.settings-nav-spacer');
    if (!spacer) {
      spacer = document.createElement('div');
      spacer.className = 'settings-nav-spacer';
      spacer.style.cssText = 'flex: 1 1 auto; min-height: 12px;';
    }
    nav.appendChild(spacer);
    const accountBtn = btnMap.get('account') || nav.querySelector('#settings-nav-account');
    if (accountBtn) {
      nav.appendChild(accountBtn);
    }
  }
  window.reorderSettingsNav = reorderSettingsNav;

  function showSettingsCategory(cat) {
    if (cat === 'appearance' || cat === 'overview' || !cat || cat === 'home') cat = 'interface';
    try { localStorage.setItem('ailu_settings_cat', cat); } catch (e) {}
    reorderSettingsNav();
    const viewSettings = el.viewSettings || document.getElementById('view-settings');
    if (!viewSettings) return;
    const isVisible = viewSettings.classList.contains('active') ||
                      viewSettings.classList.contains('modal-open') ||
                      (viewSettings.offsetParent !== null && getComputedStyle(viewSettings).display !== 'none');
    if (!isVisible) return;
    if (viewSettings._activeCat === cat) return;
    viewSettings._activeCat = cat;

    if (typeof ensureMonoBrightnessSliderDOM === 'function') ensureMonoBrightnessSliderDOM();
    if (typeof ensureDisableAnimationsDOM === 'function') ensureDisableAnimationsDOM();
    if (typeof ensureTrackRowHeightSliderDOM === 'function') ensureTrackRowHeightSliderDOM();
    if (typeof ensureTopMomentIconSettingsDOM === 'function') ensureTopMomentIconSettingsDOM();
    if (typeof ensureAiluHomeIconSettingDOM === 'function') ensureAiluHomeIconSettingDOM();
    if (typeof ensureCoverBgSettingsDOM === 'function') ensureCoverBgSettingsDOM();
    if (typeof ensureAboutSupportDOM === 'function') ensureAboutSupportDOM();
    if (typeof updateAboutSupportLottieState === 'function') updateAboutSupportLottieState(cat === 'about');
    if (cat === 'about' && typeof initAboutSupportLottie === 'function') initAboutSupportLottie();
    document.querySelectorAll('#view-settings .setting-item.hidden').forEach(i => i.classList.remove('hidden'));
    document.querySelectorAll('#view-settings .settings-section').forEach(s => {
      s.style.display = '';
      s.classList.toggle('cat-hidden', s.dataset.cat !== cat);
    });
    document.querySelectorAll('#settings-nav .settings-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
    const pane = document.querySelector('#view-settings .settings-pane'); if (pane) pane.scrollTop = 0;
    if (cat === 'custom-themes' && typeof renderThemeCards === 'function' && !document.getElementById('custom-themes-list')?.children.length) renderThemeCards();
    if (cat === 'plugins' && typeof reloadPluginsList === 'function') reloadPluginsList();
    if (cat === 'account' && typeof syncLocalAccountUI === 'function') syncLocalAccountUI();
    requestAnimationFrame(() => {
      refreshStacks();
      if (typeof syncAllThemeToggleIndicators === 'function') syncAllThemeToggleIndicators();
    });
  }
  window.showSettingsCategory = showSettingsCategory;

  const settingsSearchInput = document.getElementById('settings-search-input');
  const settingsSearchClear = document.getElementById('settings-search-clear');

  function resetSettingsSearch() {
    const input = document.getElementById('settings-search-input');
    const clearBtn = document.getElementById('settings-search-clear');
    if (input && input.value) {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
    if (clearBtn) clearBtn.classList.add('hidden');
  }
  window.resetSettingsSearch = resetSettingsSearch;

  if (settingsSearchInput) {
    settingsSearchInput.addEventListener('input', () => {
      const q = settingsSearchInput.value.trim().toLowerCase();
      const clearBtn = document.getElementById('settings-search-clear');
      if (clearBtn) clearBtn.classList.toggle('hidden', !q);

      const sections = document.querySelectorAll('#view-settings .settings-section');
      const activeNavBtn = document.querySelector('#view-settings .settings-nav-btn.active');
      const activeCat = activeNavBtn ? activeNavBtn.dataset.cat : 'interface';

      if (!q) {
        sections.forEach(sec => {
          sec.style.display = '';
          sec.classList.toggle('active', sec.dataset.cat === activeCat);
          sec.querySelectorAll('.setting-item, .m3-group, .settings-section-title, details, .ct-head, .ct-list, .about-hero').forEach(elNode => {
            elNode.style.display = '';
          });
        });
        return;
      }

      sections.forEach(sec => {
        const items = Array.from(sec.querySelectorAll('.setting-item'));
        let sectionMatchCount = 0;

        items.forEach(item => {
          const nameText = (item.querySelector('.setting-name')?.textContent || item.textContent || '').toLowerCase();
          const hintText = (item.querySelector('.setting-hint')?.textContent || '').toLowerCase();
          const matched = nameText.includes(q) || hintText.includes(q);
          item.style.display = matched ? '' : 'none';
          if (matched) sectionMatchCount++;
        });

        sec.querySelectorAll('.m3-group, details').forEach(grp => {
          const visibleInGrp = Array.from(grp.querySelectorAll('.setting-item')).some(it => it.style.display !== 'none');
          grp.style.display = visibleInGrp ? '' : 'none';
          if (visibleInGrp && grp.tagName === 'DETAILS') grp.open = true;
        });

        sec.querySelectorAll('.settings-section-title, .ct-head, .ct-list, .about-hero').forEach(extra => {
          extra.style.display = 'none';
        });

        if (sectionMatchCount > 0) {
          sec.classList.add('active');
          sec.style.display = 'block';
        } else {
          sec.classList.remove('active');
          sec.style.display = 'none';
        }
      });
    });
  }

  if (settingsSearchClear) {
    settingsSearchClear.addEventListener('click', () => {
      if (settingsSearchInput) {
        settingsSearchInput.value = '';
        settingsSearchInput.dispatchEvent(new Event('input'));
        settingsSearchInput.focus();
      }
    });
  }

  const settingsNav = document.getElementById('settings-nav');
  if (settingsNav) {
    reorderSettingsNav();
    settingsNav.addEventListener('click', (e) => {
      const btn = e.target.closest('.settings-nav-btn');
      if (btn && btn.dataset.cat) {
        resetSettingsSearch();
        showSettingsCategory(btn.dataset.cat);
      }
    });
  }

  document.querySelectorAll('.settings-home-card').forEach(card => {
    card.addEventListener('click', () => {
      const cat = card.dataset.target;
      if (cat) showSettingsCategory(cat);
    });
  });
  const sliderUiAlphaHome = document.getElementById('slider-ui-alpha-home');
  const valUiAlphaHome = document.getElementById('val-ui-alpha-home');
  if (sliderUiAlphaHome && el.sliderUiAlpha) {
    sliderUiAlphaHome.value = el.sliderUiAlpha.value;
    if (valUiAlphaHome) valUiAlphaHome.textContent = `${el.sliderUiAlpha.value}%`;
    sliderUiAlphaHome.addEventListener('input', (e) => {
      el.sliderUiAlpha.value = e.target.value;
      el.sliderUiAlpha.dispatchEvent(new Event('input'));
      if (valUiAlphaHome) valUiAlphaHome.textContent = `${e.target.value}%`;
    });
    el.sliderUiAlpha.addEventListener('input', () => {
      sliderUiAlphaHome.value = el.sliderUiAlpha.value;
      if (valUiAlphaHome) valUiAlphaHome.textContent = `${el.sliderUiAlpha.value}%`;
    });
  }
  const btnPerfHome = document.getElementById('btn-perf-mode-home');
  const btnPerfMain = document.getElementById('btn-perf-mode');
  if (btnPerfHome && btnPerfMain) {
    const syncPerfHome = () => btnPerfHome.classList.toggle('active', document.body.classList.contains('perf'));
    syncPerfHome();
    btnPerfHome.addEventListener('click', () => {
      btnPerfMain.click();
      syncPerfHome();
    });
    btnPerfMain.addEventListener('click', syncPerfHome);
  }

  let customThemes = [];
  let appCssCache = null;

  function applyCustomStyles() {
    document.querySelectorAll('style[data-ailu-custom]').forEach((n) => n.remove());
    customThemes.filter((t) => t.enabled).forEach((t) => {
      const s = document.createElement('style');
      s.dataset.ailuCustom = 'theme';
      s.dataset.themeId = t.id;
      s.textContent = t.css;
      document.head.appendChild(s);
    });
    const userCss = localStorage.getItem('ailu_custom_css') || '';
    if (userCss.trim()) {
      const s = document.createElement('style');
      s.dataset.ailuCustom = 'user';
      s.textContent = userCss;
      document.head.appendChild(s);
    }
    if (typeof refreshCachedThemeColors === 'function') refreshCachedThemeColors();
  }

  function resetCustomStyling() {
    const userCss = localStorage.getItem('ailu_custom_css') || '';
    if (userCss.trim()) localStorage.setItem('ailu_custom_css_backup', userCss);
    localStorage.removeItem('ailu_custom_css');
    customThemes.forEach((t) => { t.enabled = false; });
    if (window.electronAPI && window.electronAPI.disableAllThemes) window.electronAPI.disableAllThemes();
    if (typeof cssEditorInstance !== 'undefined' && cssEditorInstance) cssEditorInstance.setValue('');
    if (window.electronAPI && window.electronAPI.disableAllPlugins) window.electronAPI.disableAllPlugins();
    pluginsCache.forEach((p) => { p.enabled = false; stopPlugin(p, true); });
    renderPluginCards();
    applyCustomStyles();
    renderThemeCards();
    showToast('Custom CSS, themes and plugins reset (Ctrl+Shift+R)', 'info');
  }

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === 'KeyR') {
      e.preventDefault();
      e.stopPropagation();
      resetCustomStyling();
    }
  }, true);

  async function mountThemePreview(host, themeCss) {
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    root.textContent = '';
    const baseStyle = document.createElement('style');
    baseStyle.textContent = `
      :host { display: block; width: 100%; height: 100%; position: relative; overflow: hidden; background: #121214; font-family: sans-serif; }
      .ct-mini { width: 100%; height: 100%; display: grid; grid-template-columns: 26% 1fr; grid-template-rows: 1fr 22%; gap: 4px; padding: 6px; box-sizing: border-box; background: var(--md-sys-color-background, #121214); color: var(--md-sys-color-on-surface, #e6e6e8); }
      .m-sb { background: var(--md-sys-color-surface-container, #1e1f22); border-radius: 6px; padding: 5px; display: flex; flex-direction: column; gap: 4px; }
      .m-pill { height: 8px; border-radius: 4px; background: var(--md-sys-color-primary, #5247d1); width: 70%; }
      .m-row { height: 6px; border-radius: 3px; background: var(--md-sys-color-surface-container-high, #28292c); }
      .m-main { background: var(--md-sys-color-surface-container-low, #1a1b1e); border-radius: 6px; padding: 6px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; align-content: start; }
      .m-card { aspect-ratio: 1; border-radius: 5px; background: var(--md-sys-color-surface-container-high, #28292c); }
      .m-bar { grid-column: 1 / -1; background: var(--md-sys-color-surface-container, #1e1f22); border-radius: 6px; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 0 8px; }
      .m-play { width: 12px; height: 12px; border-radius: 50%; background: var(--md-sys-color-primary, #5247d1); }
      .m-line { flex: 1; height: 3px; border-radius: 2px; background: var(--md-sys-color-primary, #5247d1); opacity: 0.75; }
    `;
    const userStyle = document.createElement('style');
    userStyle.textContent = String(themeCss || '')
      .replace(/:root/g, ':host, .ct-mini')
      .replace(/(^|[\s,{};])html(?![\w-])/g, '$1:host')
      .replace(/(^|[\s,{};])body(?![\w-])/g, '$1.ct-mini');
    const mini = document.createElement('div');
    mini.className = 'ct-mini ' + document.body.className;
    mini.innerHTML = '<div class="m-sb"><div class="m-pill"></div><div class="m-row"></div><div class="m-row"></div></div><div class="m-main"><div class="m-card"></div><div class="m-card"></div><div class="m-card"></div></div><div class="m-bar"><div class="m-play"></div><div class="m-line"></div></div>';
    root.append(baseStyle, userStyle, mini);
  }

  function renderThemeCards() {
    const list = document.getElementById('custom-themes-list');
    if (!list) return;
    list.innerHTML = '';
    if (!customThemes.length) {
      const empty = document.createElement('div');
      empty.className = 'ct-empty';
      empty.textContent = 'No themes yet. Click Add and choose a .css file.';
      list.appendChild(empty);
      return;
    }
    customThemes.forEach((t) => {
      const card = document.createElement('div');
      card.className = 'ct-card';
      card.innerHTML = '<div class="ct-preview"></div><div class="ct-info"><div class="ct-name"></div><div class="ct-meta"></div></div><button class="btn-icon-pill ct-remove" title="Remove"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg></button><button class="effect-switch-btn"><span class="thumb"></span></button>';
      card.querySelector('.ct-name').textContent = t.name;
      card.querySelector('.ct-meta').textContent = [t.author && `by ${t.author}`, t.description].filter(Boolean).join(' · ');
      const preview = card.querySelector('.ct-preview');
      preview.style.aspectRatio = `${window.innerWidth} / ${window.innerHeight}`;
      const toggle = card.querySelector('.effect-switch-btn');
      toggle.classList.toggle('active', !!t.enabled);
      toggle.addEventListener('click', () => {
        t.enabled = !t.enabled;
        toggle.classList.toggle('active', t.enabled);
        window.electronAPI.setThemeEnabled(t.id, t.enabled);
        applyCustomStyles();
      });
      card.querySelector('.ct-remove').addEventListener('click', () => {
        window.electronAPI.removeTheme(t.id);
        customThemes = customThemes.filter((x) => x.id !== t.id);
        applyCustomStyles();
        renderThemeCards();
        showToast('Theme removed', 'info');
      });
      list.appendChild(card);
      mountThemePreview(preview, t.css);
    });
  }

  async function loadCustomThemes() {
    if (!window.electronAPI || !window.electronAPI.listThemes) {
      applyCustomStyles();
      return;
    }
    customThemes = await window.electronAPI.listThemes();
    applyCustomStyles();
  }

  const btnAddTheme = document.getElementById('btn-add-theme');
  if (btnAddTheme && window.electronAPI && window.electronAPI.importThemes) {
    btnAddTheme.addEventListener('click', async () => {
      const added = await window.electronAPI.importThemes();
      if (!added.length) return;
      customThemes.push(...added);
      renderThemeCards();
      showToast(`Added ${added.length} theme${added.length > 1 ? 's' : ''}. Turn one on to try it`, 'info');
    });
  }

  const loadedPlugins = new Map();
  const pluginListeners = [];
  let shuffleProvider = null;
  function emitPluginEvent(event, data) {
    pluginListeners.filter((l) => l.event === event).forEach((l) => { try { l.cb(data); } catch (e) { reportPluginError(l.file, e); } });
  }
  function reportPluginError(file, e) {
    console.error('[plugin ' + file + ']', e);
    showToast(`Plugin ${file} failed: ${e && e.message ? e.message : e}`, 'error');
  }
  function createPluginApi(p) {
    const prefix = `ailu_plugin_${p.file}_`;
    return {
      plugin: { file: p.file, name: p.name, author: p.author, version: p.version },
      on(event, cb) {
        const l = { event, cb, file: p.file };
        pluginListeners.push(l);
        return () => { const i = pluginListeners.indexOf(l); if (i >= 0) pluginListeners.splice(i, 1); };
      },
      toast: (message, type) => showToast(String(message), type || 'info'),
      addStyle(css) {
        const s = document.createElement('style');
        s.dataset.ailuCustom = 'plugin';
        s.dataset.plugin = p.file;
        s.textContent = css;
        document.head.appendChild(s);
        return () => s.remove();
      },
      storage: {
        get: (k, d) => { const v = localStorage.getItem(prefix + k); if (v === null) return d; try { return JSON.parse(v); } catch (_) { return d; } },
        set: (k, v) => localStorage.setItem(prefix + k, JSON.stringify(v))
      },
      getTrack: () => state.currentTrack,
      isPlaying: () => state.isPlaying,
      audio: () => el.nativeAudio,
      query: (sel) => document.querySelector(sel),
      sameTrack: (a, b) => isSameTrack(a, b),
      shuffle: {
        setProvider(fn) {
          shuffleProvider = typeof fn === 'function' ? { fn, file: p.file } : null;
          return () => {
            if (shuffleProvider && shuffleProvider.file === p.file) shuffleProvider = null;
          };
        },
        isOn: () => !!state.isShuffle
      },
      queue: {
        get: () => state.queue.slice(),
        getIndex: () => state.queueIndex,
        getContext: () => state.currentTrackContext,
        append(tracks) {
          const added = [];
          (Array.isArray(tracks) ? tracks : []).forEach(track => {
            if (!track || !track.title || (!track.id && !track.url)) return;
            if (state.queue.some(queued => isSameTrack(queued, track))) return;
            state.queue.push(track);
            added.push(track);
          });
          if (added.length) {
            updateQueueBadge();
            if (state.currentView === 'queue') renderQueueView();
          }
          return added;
        }
      },
      library: {
        favorites: () => (state.favorites || []).slice(),
        history: () => (state.history || []).slice()
      },
      api: {
        async search(query, options) {
          const opts = options || {};
          const limit = Math.max(1, Math.min(parseInt(opts.limit, 10) || 10, 30));
          const url = `http://127.0.0.1:${state.serverPort}/api/search?q=${encodeURIComponent(query)}&platform=${encodeURIComponent(opts.platform || state.platform)}&limit=${limit}`;
