import { app } from '../../runtime/app-context.js';

// Module-private state
let customThemes = [];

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

      const port = app.vars.state.serverPort || 38472;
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
        app.vars.showToast('Please enter a proxy URL');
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
      app.vars.showToast('Proxy added and activated');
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
          app.vars.showToast('No active proxy to test');
          return;
        }
        btnProxyTest.disabled = true;
        app.vars.showToast('Testing proxy connection...');
        try {
          const port = app.vars.state.serverPort || 38472;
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
            app.vars.showToast('Proxy connected (' + data.pingMs + ' ms)');
          } else {
            app.vars.showToast('Proxy connection failed');
          }
        } catch (_) {
          app.vars.showToast('Proxy connection failed');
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

const LEGACY_CAT_MAP = {
    interface: 'general',
    overview: 'general',
    home: 'general',
    advanced: 'general',
    tracks: 'playback',
    theme: 'appearance',
    banners: 'appearance',
    'custom-themes': 'appearance',
    storage: 'integrations',
    plugins: 'about'
  };

function reorderSettingsNav() {
    const nav = document.getElementById('settings-nav');
    if (!nav) return;
    const searchBox = nav.querySelector('.settings-search-box');
    if (searchBox && nav.firstElementChild !== searchBox) {
      nav.insertBefore(searchBox, nav.firstElementChild);
    }
    const order = ['general', 'playback', 'appearance', 'lyrics', 'library', 'integrations', 'about'];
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

function showSettingsCategory(cat) {
    if (!cat) cat = 'general';
    if (LEGACY_CAT_MAP[cat]) cat = LEGACY_CAT_MAP[cat];
    try { localStorage.setItem('ailu_settings_cat', cat); } catch (e) {}
    reorderSettingsNav();
    const viewSettings = app.vars.el.viewSettings || document.getElementById('view-settings');
    if (!viewSettings) return;
    const isVisible = viewSettings.classList.contains('active') ||
                      viewSettings.classList.contains('modal-open') ||
                      (viewSettings.offsetParent !== null && getComputedStyle(viewSettings).display !== 'none');
    if (!isVisible) return;
    if (viewSettings._activeCat === cat) return;
    viewSettings._activeCat = cat;

    if (typeof app.fn.ensureMonoBrightnessSliderDOM === 'function') app.fn.ensureMonoBrightnessSliderDOM();
    if (typeof app.fn.ensureDisableAnimationsDOM === 'function') app.fn.ensureDisableAnimationsDOM();
    if (typeof app.fn.ensureTrackRowHeightSliderDOM === 'function') app.fn.ensureTrackRowHeightSliderDOM();
    if (typeof app.fn.ensureTopMomentIconSettingsDOM === 'function') app.fn.ensureTopMomentIconSettingsDOM();
    if (typeof app.fn.ensureAiluHomeIconSettingDOM === 'function') app.fn.ensureAiluHomeIconSettingDOM();
    if (typeof app.fn.ensureCoverBgSettingsDOM === 'function') app.fn.ensureCoverBgSettingsDOM();
    if (typeof app.fn.ensureAboutSupportDOM === 'function') app.fn.ensureAboutSupportDOM();
    if (typeof app.fn.updateAboutSupportLottieState === 'function') app.fn.updateAboutSupportLottieState(cat === 'about');
    if (cat === 'about' && typeof app.fn.initAboutSupportLottie === 'function') app.fn.initAboutSupportLottie();
    document.querySelectorAll('#view-settings .setting-item.hidden').forEach(i => i.classList.remove('hidden'));
    document.querySelectorAll('#view-settings .settings-section').forEach(s => {
      s.style.display = '';
      s.classList.toggle('cat-hidden', s.dataset.cat !== cat);
    });
    document.querySelectorAll('#settings-nav .settings-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
    const pane = document.querySelector('#view-settings .settings-pane'); if (pane) pane.scrollTop = 0;
    if (cat === 'appearance' && typeof renderThemeCards === 'function' && !document.getElementById('custom-themes-list')?.children.length) renderThemeCards();
    if (cat === 'about' && typeof app.fn.reloadPluginsList === 'function') app.fn.reloadPluginsList();
    if (cat === 'account' && typeof app.fn.syncLocalAccountUI === 'function') app.fn.syncLocalAccountUI();
    requestAnimationFrame(() => {
      app.fn.refreshStacks();
      if (typeof app.fn.syncAllThemeToggleIndicators === 'function') app.fn.syncAllThemeToggleIndicators();
    });
  }

function resetSettingsSearch() {
    const input = document.getElementById('settings-search-input');
    const clearBtn = document.getElementById('settings-search-clear');
    if (input && input.value) {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
    if (clearBtn) clearBtn.classList.add('hidden');
  }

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
    if (typeof app.fn.refreshCachedThemeColors === 'function') app.fn.refreshCachedThemeColors();
  }

function resetCustomStyling() {
    const userCss = localStorage.getItem('ailu_custom_css') || '';
    if (userCss.trim()) localStorage.setItem('ailu_custom_css_backup', userCss);
    localStorage.removeItem('ailu_custom_css');
    customThemes.forEach((t) => { t.enabled = false; });
    if (window.electronAPI && window.electronAPI.disableAllThemes) window.electronAPI.disableAllThemes();
    if (typeof app.vars.cssEditorInstance !== 'undefined' && app.vars.cssEditorInstance) app.vars.cssEditorInstance.setValue('');
    if (window.electronAPI && window.electronAPI.disableAllPlugins) window.electronAPI.disableAllPlugins();
    app.vars.pluginsCache.forEach((p) => { p.enabled = false; app.fn.stopPlugin(p, true); });
    app.fn.renderPluginCards();
    applyCustomStyles();
    renderThemeCards();
    app.vars.showToast('Custom CSS, themes and plugins reset (Ctrl+Shift+R)', 'info');
  }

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
        app.vars.showToast('Theme removed', 'info');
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

export function register() {
  app.fn.initProxyManager = initProxyManager;
  app.fn.initSongQualitySetting = initSongQualitySetting;
  app.fn.showSettingsCategory = showSettingsCategory;
  app.fn.resetSettingsSearch = resetSettingsSearch;
  app.fn.applyCustomStyles = applyCustomStyles;
  app.fn.loadCustomThemes = loadCustomThemes;
}

export async function init() {
window.reorderSettingsNav = reorderSettingsNav;
window.showSettingsCategory = showSettingsCategory;
const settingsSearchInput = document.getElementById('settings-search-input');
const settingsSearchClear = document.getElementById('settings-search-clear');
window.resetSettingsSearch = resetSettingsSearch;
if (settingsSearchInput) {
    settingsSearchInput.addEventListener('input', () => {
      const q = settingsSearchInput.value.trim().toLowerCase();
      const clearBtn = document.getElementById('settings-search-clear');
      const viewSettings = document.getElementById('view-settings');
      const emptyEl = document.getElementById('settings-search-empty');
      if (clearBtn) clearBtn.classList.toggle('hidden', !q);
      if (viewSettings) viewSettings.classList.toggle('is-searching', Boolean(q));

      const sections = document.querySelectorAll('#view-settings .settings-section');
      const activeNavBtn = document.querySelector('#view-settings .settings-nav-btn.active');
      const activeCat = activeNavBtn ? activeNavBtn.dataset.cat : 'general';

      if (!q) {
        if (emptyEl) emptyEl.classList.add('hidden');
        sections.forEach(sec => {
          sec.style.display = '';
          sec.classList.toggle('cat-hidden', sec.dataset.cat !== activeCat);
          sec.classList.toggle('active', sec.dataset.cat === activeCat);
          sec.querySelectorAll('.setting-item, .m3-group, .settings-section-title, .settings-subhead, .settings-subhead-row, details, .ct-head, .ct-list, .ct-card, .pl-card, .about-hero').forEach(elNode => {
            if (elNode.id === 'setting-win-media-keys' && elNode.dataset.platformHidden === '1') return;
            elNode.style.display = '';
          });
        });
        return;
      }

      let totalMatches = 0;
      sections.forEach(sec => {
        const items = Array.from(sec.querySelectorAll('.setting-item'));
        let sectionMatchCount = 0;

        items.forEach(item => {
          if (item.dataset.platformHidden === '1') {
            item.style.display = 'none';
            return;
          }
          const nameText = (item.querySelector('.setting-name')?.textContent || item.textContent || '').toLowerCase();
          const hintText = (item.querySelector('.setting-hint')?.textContent || '').toLowerCase();
          const matched = nameText.includes(q) || hintText.includes(q);
          item.style.display = matched ? '' : 'none';
          if (matched) sectionMatchCount++;
        });

        sec.querySelectorAll('.ct-card, .pl-card').forEach(card => {
          const text = (card.textContent || '').toLowerCase();
          const matched = text.includes(q);
          card.style.display = matched ? '' : 'none';
          if (matched) sectionMatchCount++;
        });

        sec.querySelectorAll('.ct-head').forEach(head => {
          const text = (head.textContent || '').toLowerCase();
          const list = head.nextElementSibling;
          const hasVisibleCard = list && Array.from(list.querySelectorAll('.ct-card, .pl-card')).some(c => c.style.display !== 'none');
          const matched = text.includes(q) || hasVisibleCard;
          head.style.display = matched ? '' : 'none';
          if (list && list.classList.contains('ct-list')) list.style.display = matched ? '' : 'none';
          if (matched && !hasVisibleCard) sectionMatchCount++;
        });

        sec.querySelectorAll('.m3-group, details').forEach(grp => {
          const visibleInGrp = Array.from(grp.querySelectorAll('.setting-item')).some(it => it.style.display !== 'none');
          grp.style.display = visibleInGrp ? '' : 'none';
          if (visibleInGrp && grp.tagName === 'DETAILS') grp.open = true;
        });

        sec.querySelectorAll('.settings-subhead, .settings-subhead-row').forEach(sub => {
          const next = sub.nextElementSibling;
          const visible = next && next.style.display !== 'none';
          sub.style.display = visible ? '' : 'none';
        });

        sec.querySelectorAll('.about-hero').forEach(extra => {
          extra.style.display = 'none';
        });

        totalMatches += sectionMatchCount;
        if (sectionMatchCount > 0) {
          sec.classList.remove('cat-hidden');
          sec.classList.add('active');
          sec.style.display = 'block';
        } else {
          sec.classList.add('cat-hidden');
          sec.classList.remove('active');
          sec.style.display = 'none';
        }
      });

      if (emptyEl) emptyEl.classList.toggle('hidden', totalMatches > 0);
    });
  }

const btnResetAppearance = document.getElementById('btn-reset-appearance');
if (btnResetAppearance) {
    btnResetAppearance.addEventListener('click', () => {
      const darkBtn = document.querySelector('.theme-mode-btn[data-theme-mode="dark"]');
      if (darkBtn) darkBtn.click();
      const sH = document.getElementById('slider-theme-hue');
      const sI = document.getElementById('slider-theme-intensity');
      const sB = document.getElementById('slider-theme-brightness');
      if (sH) { sH.value = '255'; sH.dispatchEvent(new Event('input', { bubbles: true })); sH.dispatchEvent(new Event('change', { bubbles: true })); }
      if (sI) { sI.value = '0'; sI.dispatchEvent(new Event('input', { bubbles: true })); sI.dispatchEvent(new Event('change', { bubbles: true })); }
      if (sB) { sB.value = '12'; sB.dispatchEvent(new Event('input', { bubbles: true })); sB.dispatchEvent(new Event('change', { bubbles: true })); }
      app.vars.showToast('Appearance reset to defaults', 'info');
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
if (sliderUiAlphaHome && app.vars.el.sliderUiAlpha) {
    sliderUiAlphaHome.value = app.vars.el.sliderUiAlpha.value;
    if (valUiAlphaHome) valUiAlphaHome.textContent = `${app.vars.el.sliderUiAlpha.value}%`;
    sliderUiAlphaHome.addEventListener('input', (e) => {
      app.vars.el.sliderUiAlpha.value = e.target.value;
      app.vars.el.sliderUiAlpha.dispatchEvent(new Event('input'));
      if (valUiAlphaHome) valUiAlphaHome.textContent = `${e.target.value}%`;
    });
    app.vars.el.sliderUiAlpha.addEventListener('input', () => {
      sliderUiAlphaHome.value = app.vars.el.sliderUiAlpha.value;
      if (valUiAlphaHome) valUiAlphaHome.textContent = `${app.vars.el.sliderUiAlpha.value}%`;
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
customThemes = [];
let appCssCache = null;
window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === 'KeyR') {
      e.preventDefault();
      e.stopPropagation();
      resetCustomStyling();
    }
  }, true);
const btnAddTheme = document.getElementById('btn-add-theme');
if (btnAddTheme && window.electronAPI && window.electronAPI.importThemes) {
    btnAddTheme.addEventListener('click', async () => {
      const added = await window.electronAPI.importThemes();
      if (!added.length) return;
      customThemes.push(...added);
      renderThemeCards();
      app.vars.showToast(`Added ${added.length} theme${added.length > 1 ? 's' : ''}. Turn one on to try it`, 'info');
    });
  }
app.vars.loadedPlugins = new Map();
app.vars.pluginListeners = [];
app.vars.shuffleProvider = null;
app.vars.TRUSTED_PLUGINS_KEY = 'ailu_trusted_plugins';
app.vars.pluginsCache = [];
app.vars.pluginsApi = window.electronAPI;
if (app.vars.pluginsApi && app.vars.pluginsApi.listPlugins) {
    document.getElementById('btn-plugins-folder').addEventListener('click', () => app.vars.pluginsApi.openPluginsFolder());
    document.getElementById('btn-plugins-reload').addEventListener('click', app.fn.reloadPluginsList);
    document.getElementById('btn-add-plugin').addEventListener('click', async () => {
      const added = await app.vars.pluginsApi.importPlugins();
      if (!added) return;
      app.vars.pluginsCache = await app.vars.pluginsApi.listPlugins();
      app.fn.renderPluginCards();
      app.vars.showToast(`Added ${added} plugin${added > 1 ? 's' : ''}. Turn one on to run it`, 'info');
    });
  }
app.vars.cssEditorInstance = null;
app.vars.cssEditorLoading = null;
const btnOpenCssEditor = document.getElementById('btn-open-css-editor');
if (btnOpenCssEditor) btnOpenCssEditor.addEventListener('click', app.fn.openCssEditor);
const btnCssClose = document.getElementById('btn-css-close');
if (btnCssClose) btnCssClose.addEventListener('click', () => document.getElementById('css-editor').classList.add('hidden'));
const btnCssClear = document.getElementById('btn-css-clear');
if (btnCssClear) btnCssClear.addEventListener('click', () => {
    const current = localStorage.getItem('ailu_custom_css') || '';
    if (current.trim()) localStorage.setItem('ailu_custom_css_backup', current);
    if (app.vars.cssEditorInstance) app.vars.cssEditorInstance.setValue('');
    else { localStorage.removeItem('ailu_custom_css'); applyCustomStyles(); }
  });
const btnCssRestore = document.getElementById('btn-css-restore');
if (btnCssRestore) btnCssRestore.addEventListener('click', () => {
    const backup = localStorage.getItem('ailu_custom_css_backup');
    if (!backup) { app.vars.showToast('Nothing to restore', 'info'); return; }
    if (app.vars.cssEditorInstance) app.vars.cssEditorInstance.setValue(backup);
    else { localStorage.setItem('ailu_custom_css', backup); applyCustomStyles(); }
  });
const scaleInput = document.getElementById('settings-slider-scale');
if (scaleInput) app.fn.addSliderTicks(scaleInput);
document.querySelectorAll('#view-settings .pill-range').forEach(input => {
    if (input === scaleInput) return;
    const item = input.closest('.setting-item') || input.parentElement;
    const hints = item ? item.querySelector('.setting-hints') : null;
    if (!hints) return;
    const min = +input.min, max = +input.max, step = +input.step || 1;
    if ((max - min) / step <= 20) {
      app.fn.addSliderTicks(input);
    }
  });
const audioModalEl = document.getElementById('audio-editor') || document.getElementById('audio-settings-modal') || document.querySelector('.audio-settings-modal');
if (audioModalEl) {
    new MutationObserver(() => app.fn.syncAudioEditorObserverState()).observe(audioModalEl, { attributes: true, attributeFilter: ['class', 'style'] });
  }
const audioCardEl = document.querySelector('.audio-menu-card');
if (audioCardEl) {
    new MutationObserver(() => app.fn.syncAudioEditorObserverState()).observe(audioCardEl, { attributes: true, attributeFilter: ['class', 'style'] });
  }
app.fn.decorateSwitches();
const settingWinMediaKeys = document.getElementById('setting-win-media-keys');
const btnWinMediaKeys = document.getElementById('btn-win-media-keys');
const isWindows = (window.electronAPI && typeof window.electronAPI.isWindows === 'boolean')
    ? window.electronAPI.isWindows
    : (navigator.userAgent.includes('Windows') || (navigator.platform && navigator.platform.includes('Win')));
if (settingWinMediaKeys) {
    settingWinMediaKeys.style.display = isWindows ? '' : 'none';
    settingWinMediaKeys.dataset.platformHidden = isWindows ? '0' : '1';
  }
const savedWinMediaKeys = localStorage.getItem('ailu_win_global_media_keys') === 'true';
if (btnWinMediaKeys) {
    btnWinMediaKeys.classList.toggle('active', savedWinMediaKeys);
    btnWinMediaKeys.addEventListener('click', () => {
      const next = !btnWinMediaKeys.classList.contains('active');
      btnWinMediaKeys.classList.toggle('active', next);
      localStorage.setItem('ailu_win_global_media_keys', next ? 'true' : 'false');
      if (window.electronAPI && window.electronAPI.setMediaKeys) {
        window.electronAPI.setMediaKeys(next);
      }
    });
  }
if (window.electronAPI && window.electronAPI.setMediaKeys) {
    window.electronAPI.setMediaKeys(savedWinMediaKeys);
  }
if (window.electronAPI) {
    if (typeof window.electronAPI.setGlobalShortcuts === 'function') {
      window.electronAPI.setGlobalShortcuts(true);
    }
    if (typeof window.electronAPI.mediaKeysActive === 'function') {
      window.electronAPI.mediaKeysActive();
    }
  }
if (window.electronAPI && window.electronAPI.onMediaCommand) {
    window.electronAPI.onMediaCommand((cmd) => app.fn.handleMediaCommand(cmd, 'ipc'));
  }
if (window.electronAPI && window.electronAPI.onMediaControl) {
    window.electronAPI.onMediaControl((action) => {
      if (action === 'play-pause') app.fn.togglePlayPause();
      else if (action === 'next') app.fn.playNext();
      else if (action === 'prev') app.fn.playPrev();
      else if (action === 'volume-up') app.fn.adjustVolume(0.05);
      else if (action === 'volume-down') app.fn.adjustVolume(-0.05);
      else if (action === 'seek-forward' && app.vars.el.nativeAudio) { app.vars.el.nativeAudio.currentTime = Math.min(app.vars.el.nativeAudio.duration || 0, app.vars.el.nativeAudio.currentTime + 5); }
      else if (action === 'seek-back' && app.vars.el.nativeAudio) { app.vars.el.nativeAudio.currentTime = Math.max(0, app.vars.el.nativeAudio.currentTime - 5); }
    });
  }
if (window.electronAPI && window.electronAPI.onWelcomeResult) window.electronAPI.onWelcomeResult((d) => app.fn.applyWelcomeResult(d));
window.addEventListener('resize', app.fn.checkCompactLayout);
app.fn.checkCompactLayout();
window.toggleMiniWindow = app.fn.toggleMiniWindow;
window.renderMiniLyrics = app.fn.renderMiniLyrics;
window.updateMiniLyricsHighlight = app.fn.updateMiniLyricsHighlight;
window.setSyncedLyrics = (lyrics) => { app.vars.state.syncedLyrics = lyrics; app.fn.renderMiniLyrics(); };
const btnMiniPlayer = document.getElementById('btn-mini-player');
if (btnMiniPlayer) {
    btnMiniPlayer.addEventListener('click', () => {
      app.fn.toggleMiniWindow();
    });
  }
const btnMiniLyrics = document.getElementById('btn-mini-lyrics');
if (btnMiniLyrics) {
    btnMiniLyrics.addEventListener('click', async () => {
      const nextOn = !document.body.classList.contains('mini-lyrics-on');
      localStorage.setItem('ailu_mini_lyrics', nextOn ? '1' : '0');
      document.body.classList.toggle('mini-lyrics-on', nextOn);
      btnMiniLyrics.classList.toggle('active', nextOn);
      if (window.electronAPI && window.electronAPI.setMiniLyrics) {
        await window.electronAPI.setMiniLyrics(nextOn);
      }
      if (nextOn) {
        app.fn.renderMiniLyrics();
        if (app.vars.el.nativeAudio) app.fn.updateMiniLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      }
    });
  }
app.vars.knownAudioOutputIds = new Set();
app.vars.currentAudioOutputDeviceId = localStorage.getItem('ailu_audio_output_device') || 'default';
const audioOutputDropdown = document.getElementById('audio-output-dropdown');
const audioOutputTrigger = document.getElementById('audio-output-trigger');
if (audioOutputTrigger && audioOutputDropdown) {
    audioOutputTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      audioOutputDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      audioOutputDropdown.classList.remove('open');
    });
  }
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioOutputs = devices.filter(d => d.kind === 'audiooutput');
        const currentIds = new Set(audioOutputs.map(d => d.deviceId));

        const decreased = (app.vars.knownAudioOutputIds.size > 0 && audioOutputs.length < app.vars.knownAudioOutputIds.size);
        const activeLost = (app.vars.currentAudioOutputDeviceId && app.vars.currentAudioOutputDeviceId !== 'default' && !currentIds.has(app.vars.currentAudioOutputDeviceId));

        if (app.vars.state.isPlaying && (decreased || activeLost)) {
          if (typeof app.fn.pauseSmooth === 'function') {
            app.fn.pauseSmooth();
          } else if (app.vars.el.nativeAudio) {
            app.vars.el.nativeAudio.pause();
          }
        }

        await app.fn.refreshAudioOutputDevices();
      } catch (e) {
        console.warn('devicechange error:', e);
      }
    });
  }
app.fn.refreshAudioOutputDevices().then(() => {
    if (app.vars.currentAudioOutputDeviceId && app.vars.currentAudioOutputDeviceId !== 'default') {
      app.fn.applyAudioOutputDevice(app.vars.currentAudioOutputDeviceId);
    }
  });
const sliderCrossfade = document.getElementById('slider-crossfade');
const valCrossfade = document.getElementById('val-crossfade');
if (sliderCrossfade) {
    const cf = parseInt(localStorage.getItem('ailu_crossfade') || '0', 10);
    sliderCrossfade.value = cf;
    if (valCrossfade) valCrossfade.textContent = cf > 0 ? `${cf}s` : 'Off';
    sliderCrossfade.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      if (valCrossfade) valCrossfade.textContent = v > 0 ? `${v}s` : 'Off';
      localStorage.setItem('ailu_crossfade', String(v));
    });
  }
if (app.vars.el.btnTrEnabled) {
    app.vars.el.btnTrEnabled.addEventListener('click', () => {
      app.vars.state.trEnabled = !app.vars.state.trEnabled;
      localStorage.setItem('ailu_tr_enabled', String(app.vars.state.trEnabled));
      app.fn.updateLyricsTranslationUI();
      if (!app.vars.state.trEnabled) {
        app.vars.state.trActive = false;
        app.vars.state.currentTranslations = null;
        app.fn.renderLyricsView();
        if (app.vars.el.nativeAudio) app.fn.updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      } else if (app.vars.state.trAuto) {
        app.vars.state.trActive = true;
        app.fn.updateLyricsTranslationUI();
        app.fn.fetchAndApplyTranslation();
      }
    });
  }
const trLangDropdown = document.getElementById('tr-lang-dropdown');
const trLangTrigger = document.getElementById('tr-lang-trigger');
const trLangLabel = document.getElementById('tr-lang-label');
const trLangMenu = document.getElementById('tr-lang-menu');
const trLangList = document.getElementById('tr-lang-list');
const trLangSearch = document.getElementById('tr-lang-search');
if (trLangDropdown && trLangTrigger && trLangMenu) {
    const curLang = app.vars.state.trLang || 'en';
    if (trLangList) {
      trLangList.innerHTML = '';
      const frag = document.createDocumentFragment();
      app.vars.TRANSLATION_LANGUAGES.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'm3-dropdown-option';
        btn.dataset.value = item.code;
        const text = `${item.flag} ${item.name} (${item.code})`;
        btn.textContent = text;
        if (item.code === curLang) {
          btn.classList.add('selected');
          if (trLangLabel) trLangLabel.textContent = text;
        }
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          app.vars.state.trLang = item.code;
          app.vars.state.lyricsTranslationLang = item.code;
          localStorage.setItem('ailu_tr_lang', app.vars.state.trLang);
          if (trLangLabel) trLangLabel.textContent = text;
          trLangMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
          btn.classList.add('selected');
          if (app.vars.el.selectTrLang) app.vars.el.selectTrLang.value = item.code;
          trLangDropdown.classList.remove('open');
          if (app.vars.state.trActive) {
            app.fn.fetchAndApplyTranslation();
          }
        });
        frag.appendChild(btn);
      });
      trLangList.appendChild(frag);

      if (app.vars.el.selectTrLang) {
        app.vars.el.selectTrLang.innerHTML = '';
        app.vars.TRANSLATION_LANGUAGES.forEach(item => {
          const opt = document.createElement('option');
          opt.value = item.code;
          opt.textContent = `${item.flag} ${item.name} (${item.code})`;
          app.vars.el.selectTrLang.appendChild(opt);
        });
        app.vars.el.selectTrLang.value = curLang;
      }
    }

    if (trLangSearch) {
      trLangSearch.addEventListener('click', (e) => e.stopPropagation());
      trLangSearch.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase().trim();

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
    const curLang = app.fn.getSupportedUiLanguage(localStorage.getItem('ailu_ui_lang') || 'en');
    const foundCur = app.vars.UI_TRANSLATION_LANGUAGES.find(l => l.code === curLang);
    if (foundCur && uiLangLabel) {
      uiLangLabel.setAttribute('data-i18n-fixed', 'true');
      uiLangLabel.textContent = `${foundCur.flag} ${foundCur.name} (${foundCur.code})`;
    }

    if (uiLangList) {
      uiLangList.innerHTML = '';
      const frag = document.createDocumentFragment();
      app.vars.UI_TRANSLATION_LANGUAGES.forEach(item => {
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
          const result = await app.fn.runWithI18nLoadingOverlay(() => app.fn.applyI18n(item.code));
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
              const prevItem = app.vars.UI_TRANSLATION_LANGUAGES.find(l => l.code === prevLang);
              if (prevItem) {
                uiLangLabel.setAttribute('data-i18n-fixed', 'true');
                uiLangLabel.textContent = `${prevItem.flag} ${prevItem.name} (${prevItem.code})`;
              }
            }
            await app.fn.applyI18n(prevLang);
            app.vars.showToast('Could not translate interface', 'error');
          } else {
            app.vars.showToast(item.code === 'en' ? 'Language switched to English' : 'Language changed', 'success');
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
if (app.vars.el.btnTrAuto) {
    app.vars.el.btnTrAuto.addEventListener('click', () => {
      app.vars.state.trAuto = !app.vars.state.trAuto;
      localStorage.setItem('ailu_tr_auto', String(app.vars.state.trAuto));
      app.fn.updateLyricsTranslationUI();
      if (app.vars.state.trEnabled && app.vars.state.trAuto && !app.vars.state.trActive) {
        app.vars.state.trActive = true;
        app.fn.updateLyricsTranslationUI();
        app.fn.fetchAndApplyTranslation();
      }
    });
  }
app.vars.LANG_RESTART_TEXT = {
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
app.vars.langRestartModal = document.getElementById('lang-restart-modal');
const btnCancelLangRestart = document.getElementById('btn-lang-restart-cancel');
const btnConfirmLangRestart = document.getElementById('btn-lang-restart-confirm');
if (btnCancelLangRestart) {
    btnCancelLangRestart.addEventListener('click', () => app.fn.closeModal(app.vars.langRestartModal));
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
    const curEase = app.fn.getLyricsEase();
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
        app.fn.applyLyricsEase();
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
    const currentSpeed = app.fn.getLyricsSpeed();
    sliderLyricsSpeed.value = Math.round(currentSpeed * 10);
    valLyricsSpeed.textContent = `${currentSpeed.toFixed(1)}x`;

    sliderLyricsSpeed.addEventListener('input', () => {
      const val = parseInt(sliderLyricsSpeed.value, 10) / 10;
      valLyricsSpeed.textContent = `${val.toFixed(1)}x`;
      localStorage.setItem('ailu_lyrics_speed', val.toString());
      app.fn.applyLyricsEase();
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
        app.vars.lyricsSessionCache.clear();
        if (app.vars.state.currentTrack) {
          app.fn.loadSyncedLyrics(app.vars.state.currentTrack.title, app.vars.state.currentTrack.artist, app.vars.state.loadToken);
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
        app.vars.wordsSessionCache.clear();
        if (app.vars.state.currentTrack) {
          app.fn.loadSyncedLyrics(app.vars.state.currentTrack.title, app.vars.state.currentTrack.artist, app.vars.state.loadToken);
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
    const curStyle = app.fn.getLyricsWordStyle();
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
        app.fn.renderLyricsView();
        if (app.vars.el.nativeAudio) app.fn.updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      });
    });

    document.addEventListener('click', () => {
      lyricsWordStyleDropdown.classList.remove('open');
    });
  }
const sliderLyricsTightness = document.getElementById('slider-lyrics-tightness');
const valLyricsTightness = document.getElementById('val-lyrics-tightness');
if (sliderLyricsTightness && valLyricsTightness) {
    const currentTightness = app.fn.getLyricsGradientTightness();
    sliderLyricsTightness.value = currentTightness;
    valLyricsTightness.textContent = `${currentTightness}%`;

    sliderLyricsTightness.addEventListener('input', () => {
      const val = parseInt(sliderLyricsTightness.value, 10);
      valLyricsTightness.textContent = `${val}%`;
      localStorage.setItem('ailu_lyrics_gradient_tightness', val.toString());
      localStorage.setItem('ailu_gradient_tight', val.toString());
      app.fn.applyLyricsGradientTightness();
      app.fn.updateActiveGradient();
    });
  }
const handleResetAudio = () => {
    app.vars.state.activePresetId = 'p_default';
    app.vars.state.audioSettings = { speed: 1.0, speedPitch: 1.0, pitch: 0, reverb: 0, reverbPreset: 'studio', distortion: 0, volume: 1.0, echo: 0, eq: { low: 0, mid: 0, high: 0 }, eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    app.vars.state.hqSettings = { engine: 'hqmusic-3', preset: 'studio', vocal: 0, air: 0, bass: 0 };
    app.vars.state.hqEnabled = false;

    localStorage.setItem('ailu_hq_enabled', '0');
    app.fn.updateHqRouting();
    localStorage.setItem('ailu_audio_normalize', '0');
    app.vars.state._cachedNormalizeEnabled = false;
    const toggleNorm = document.getElementById('toggle-normalize');
    if (toggleNorm) toggleNorm.classList.remove('active');
    if (typeof app.fn.resetLevelWatcher === 'function') app.fn.resetLevelWatcher();
    if (app.vars.audioEngine && typeof app.vars.audioEngine.setNormalizeGainDb === 'function') {
      app.vars.audioEngine.setNormalizeGainDb(0);
    }
    document.querySelectorAll('#audio-settings-modal .effect-switch-btn').forEach(btn => btn.classList.remove('active'));

    app.fn.syncSettingsSlidersToState();

    document.querySelectorAll('#audio-settings-modal input[type="range"]').forEach(input => {
      const wrap = input.closest('.sl');
      if (wrap) {
        const min = input.min === '' ? 0 : parseFloat(input.min);
        const max = input.max === '' ? 100 : parseFloat(input.max);
        const rawRatio = max > min ? (parseFloat(input.value) - min) / (max - min) : 0;
        wrap.style.setProperty('--v', rawRatio);
        app.fn.updateRulerTicks(wrap, rawRatio);
      }
    });

    app.fn.applyAudioSettings();
    app.fn.applyHqSettings();
    app.fn.renderPresets();
    app.vars.showToast('Audio settings reset');
  };
const btnResetAudio = app.vars.el.btnResetAudio || document.getElementById('btn-reset-audio');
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
      app.vars.state._cachedNormalizeEnabled = active;
      if (!active) {
        if (typeof app.fn.resetLevelWatcher === 'function') app.fn.resetLevelWatcher();
      } else if (typeof app.fn.resetLevelWatcher === 'function') {
        app.fn.resetLevelWatcher();
      }
      if (typeof window.syncLevelWatcher === 'function') {
        window.syncLevelWatcher();
      }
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
      app.vars.showToast('Ailu is up to date', 'success');
    }

    if (btn) {
      btn.addEventListener('click', async () => {
        if (manualUpdateCheck) return;
        manualUpdateCheck = true;
        btn.disabled = true;
        btn.innerHTML = `<svg class="m3-btn-shape-spinner" style="width:16px;height:16px;margin-right:6px;" viewBox="-180 -180 360 360"><path fill="currentColor" d="${app.vars.DEFAULT_SPINNER_SHAPE_PATH}"/></svg><span>Checking...</span>`;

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
          app.vars.showToast('You are using the latest version of Ailu!', 'success');
        }
      });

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
          app.vars.showToast('Could not check for updates', 'error');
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
}
