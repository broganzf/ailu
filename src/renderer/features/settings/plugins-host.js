import { app } from '../../runtime/app-context.js';


function emitPluginEvent(event, data) {
    if (!Array.isArray(app.vars.pluginListeners)) return;
    app.vars.pluginListeners.filter((l) => l.event === event).forEach((l) => { try { l.cb(data); } catch (e) { reportPluginError(l.file, e); } });
  }

function reportPluginError(file, e) {
    console.error('[plugin ' + file + ']', e);
    app.vars.showToast(`Plugin ${file} failed: ${e && e.message ? e.message : e}`, 'error');
  }

function createPluginApi(p) {
    const prefix = `ailu_plugin_${p.file}_`;
    return {
      plugin: { file: p.file, name: p.name, author: p.author, version: p.version },
      on(event, cb) {
        const l = { event, cb, file: p.file };
        app.vars.pluginListeners.push(l);
        return () => { const i = app.vars.pluginListeners.indexOf(l); if (i >= 0) app.vars.pluginListeners.splice(i, 1); };
      },
      toast: (message, type) => app.vars.showToast(String(message), type || 'info'),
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
      getTrack: () => app.vars.state.currentTrack,
      isPlaying: () => app.vars.state.isPlaying,
      audio: () => app.vars.el.nativeAudio,
      query: (sel) => document.querySelector(sel),
      sameTrack: (a, b) => app.fn.isSameTrack(a, b),
      shuffle: {
        setProvider(fn) {
          app.vars.shuffleProvider = typeof fn === 'function' ? { fn, file: p.file } : null;
          return () => {
            if (app.vars.shuffleProvider && app.vars.shuffleProvider.file === p.file) app.vars.shuffleProvider = null;
          };
        },
        isOn: () => !!app.vars.state.isShuffle
      },
      queue: {
        get: () => app.vars.state.queue.slice(),
        getIndex: () => app.vars.state.queueIndex,
        getContext: () => app.vars.state.currentTrackContext,
        append(tracks) {
          const added = [];
          (Array.isArray(tracks) ? tracks : []).forEach(track => {
            if (!track || !track.title || (!track.id && !track.url)) return;
            if (app.vars.state.queue.some(queued => app.fn.isSameTrack(queued, track))) return;
            app.vars.state.queue.push(track);
            added.push(track);
          });
          if (added.length) {
            app.fn.updateQueueBadge();
            if (app.vars.state.currentView === 'queue') app.fn.renderQueueView();
          }
          return added;
        }
      },
      library: {
        favorites: () => (app.vars.state.favorites || []).slice(),
        history: () => (app.vars.state.history || []).slice()
      },
      api: {
        async search(query, options) {
          const opts = options || {};
          const limit = Math.max(1, Math.min(parseInt(opts.limit, 10) || 10, 30));
          const url = `http://127.0.0.1:${app.vars.state.serverPort}/api/search?q=${encodeURIComponent(query)}&platform=${encodeURIComponent(opts.platform || app.vars.state.platform)}&limit=${limit}`;

          const response = await fetch(url, { signal: opts.signal });
          if (!response.ok) throw new Error(`Search failed (${response.status})`);
          const data = await response.json();
          if (!data || !data.success) throw new Error(data && data.error || 'Search failed');
          if (!Array.isArray(data.tracks)) throw new Error('Search returned an invalid response');
          return data.tracks;
        },
        async vibe(body) {
          const response = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/vibe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body || {})
          });
          if (!response.ok) throw new Error(`Recommendations failed (${response.status})`);
          const data = await response.json();
          if (!data || !data.success) throw new Error(data && data.error || 'Recommendations failed');
          if (!Array.isArray(data.tracks)) throw new Error('Recommendations returned an invalid response');
          return data.tracks;
        }
      }
    };
  }

function getTrustedPlugins() {
    try {
      const parsed = JSON.parse(localStorage.getItem(app.vars.TRUSTED_PLUGINS_KEY) || '[]');
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch (_) {
      return new Set();
    }
  }

function markPluginTrusted(file) {
    const trusted = getTrustedPlugins();
    trusted.add(file);
    try { localStorage.setItem(app.vars.TRUSTED_PLUGINS_KEY, JSON.stringify([...trusted])); } catch (_) {}
  }

function createPluginWindowProxy() {
    return new Proxy(window, {
      get(target, prop) {
        if (prop === 'electronAPI' || prop === 'globalThis' || prop === 'self' || prop === 'window' || prop === 'top' || prop === 'parent') {
          return prop === 'electronAPI' ? undefined : createPluginWindowProxy();
        }
        const value = target[prop];
        return typeof value === 'function' ? value.bind(target) : value;
      },
      has(target, prop) {
        if (prop === 'electronAPI') return false;
        return prop in target;
      }
    });
  }

function runPlugin(p) {
    if (app.vars.loadedPlugins.has(p.file)) return;
    try {
      const api = createPluginApi(p);
      const safeWin = createPluginWindowProxy();
      const fn = new Function('Ailu', 'plugin', 'electronAPI', 'window', 'globalThis', 'self', `'use strict';\n${p.code}\n//# sourceURL=ailu-plugin-${p.file}`);
      const result = fn(api, api.plugin, undefined, safeWin, safeWin, safeWin);
      app.vars.loadedPlugins.set(p.file, { stop: result && typeof result.stop === 'function' ? result.stop : null });
    } catch (e) { reportPluginError(p.file, e); }
  }

function stopPlugin(p, silent) {
    const entry = app.vars.loadedPlugins.get(p.file);
    try { if (entry && entry.stop) entry.stop(); } catch (e) { reportPluginError(p.file, e); }
    for (let i = app.vars.pluginListeners.length - 1; i >= 0; i--) if (app.vars.pluginListeners[i].file === p.file) app.vars.pluginListeners.splice(i, 1);
    if (app.vars.shuffleProvider && app.vars.shuffleProvider.file === p.file) app.vars.shuffleProvider = null;
    const safeFile = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(p.file) : String(p.file).replace(/["\\]/g, '\\$&');
    document.querySelectorAll(`style[data-plugin="${safeFile}"]`).forEach((n) => n.remove());
    const hadStop = !!(entry && entry.stop);
    app.vars.loadedPlugins.delete(p.file);
    if (!silent && !hadStop) app.vars.showToast(`Restart Ailu to fully unload "${p.name}"`, 'info');
  }

function renderPluginCards() {
    const list = document.getElementById('plugins-list');
    if (!list) return;
    list.innerHTML = '';
    if (!app.vars.pluginsCache.length) {
      const empty = document.createElement('div');
      empty.className = 'ct-empty';
      empty.textContent = 'No plugins. Put .js files into the plugins folder or click Add.';
      list.appendChild(empty);
      return;
    }
    app.vars.pluginsCache.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'ct-card plugin-card';
      card.innerHTML = '<div class="ct-info"><div class="ct-name"></div><div class="ct-meta"></div></div><button class="btn-icon-pill ct-remove" title="Delete file"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg></button><button class="effect-switch-btn"><span class="thumb"></span></button>';
      card.querySelector('.ct-name').textContent = `${p.name}${p.version ? ' v' + p.version : ''}`;
      card.querySelector('.ct-meta').textContent = [p.author && `by ${p.author}`, p.description, p.file].filter(Boolean).join(' · ');
      const toggle = card.querySelector('.effect-switch-btn');
      toggle.classList.toggle('active', !!p.enabled);
      toggle.addEventListener('click', () => {
        if (!p.enabled && !getTrustedPlugins().has(p.file)) {
          const ok = window.confirm(
            `Enable third-party plugin "${p.name}" (${p.file})?\n\nOnly enable plugins from authors you trust.`
          );
          if (!ok) return;
          markPluginTrusted(p.file);
        }
        p.enabled = !p.enabled;
        toggle.classList.toggle('active', p.enabled);
        window.electronAPI.setPluginEnabled(p.file, p.enabled);
        if (p.enabled) runPlugin(p); else stopPlugin(p, false);
      });
      card.querySelector('.ct-remove').addEventListener('click', () => {
        stopPlugin(p, true);
        window.electronAPI.removePlugin(p.file);
        app.vars.pluginsCache = app.vars.pluginsCache.filter((x) => x.file !== p.file);
        renderPluginCards();
        app.vars.showToast('Plugin file deleted', 'info');
      });
      list.appendChild(card);
    });
  }

async function loadPlugins() {
    if (!window.electronAPI || !window.electronAPI.listPlugins) return;
    app.vars.pluginsCache = await window.electronAPI.listPlugins();
    app.vars.pluginsCache.filter((p) => p.enabled).forEach(runPlugin);
    renderPluginCards();
  }

async function reloadPluginsList() {
    if (app.vars.pluginsApi && app.vars.pluginsApi.listPlugins) {
      app.vars.pluginsCache = await app.vars.pluginsApi.listPlugins();
      const present = new Set(app.vars.pluginsCache.map((x) => x.file));
      [...app.vars.loadedPlugins.keys()].filter((f) => !present.has(f)).forEach((f) => stopPlugin({ file: f, name: f }, true));
    }
    renderPluginCards();
  }

export function register() {
  app.fn.emitPluginEvent = emitPluginEvent;
  app.fn.reportPluginError = reportPluginError;
  app.fn.stopPlugin = stopPlugin;
  app.fn.renderPluginCards = renderPluginCards;
  app.fn.loadPlugins = loadPlugins;
  app.fn.reloadPluginsList = reloadPluginsList;
}

export async function init() {

}
