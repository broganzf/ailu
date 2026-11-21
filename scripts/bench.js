#!/usr/bin/env node
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn } = require('child_process');
const { performance } = require('perf_hooks');

const ROOT = path.resolve(__dirname, '..');

function resolveElectronBinary() {
  const localBin = path.join(ROOT, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
  if (fs.existsSync(localBin)) return localBin;
  const dotBin = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'electron.cmd' : 'electron');
  if (fs.existsSync(dotBin)) return dotBin;
  throw new Error('Electron binary not found in node_modules');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function httpGetJson(urlStr, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const req = http.get(urlStr, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('HTTP timeout'));
    });
    req.on('error', reject);
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stats(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return { min: 0, p50: 0, p95: 0, max: 0, avg: 0 };
  const pct = (p) => nums[Math.min(nums.length - 1, Math.floor((nums.length - 1) * p))];
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  return {
    min: Number(nums[0].toFixed(2)),
    p50: Number(pct(0.5).toFixed(2)),
    p95: Number(pct(0.95).toFixed(2)),
    max: Number(nums[nums.length - 1].toFixed(2)),
    avg: Number(avg.toFixed(2))
  };
}

function makeTrack(i, prefix = 'trk') {
  const artists = ['Daft Punk', 'Radiohead', 'Tame Impala', 'Massive Attack', 'Boards of Canada', 'Aphex Twin', 'Portishead', 'Nujabes', 'Bonobo', 'Four Tet'];
  const albums = ['Discovery', 'In Rainbows', 'Currents', 'Mezzanine', 'Geogaddi', 'Selected Ambient Works', 'Dummy', 'Modal Soul', 'Black Sands', 'There Is Love in You'];
  const id = `${prefix}_${String(i).padStart(5, '0')}a`;
  const artist = artists[i % artists.length];
  const album = albums[i % albums.length];
  return {
    id,
    title: `Benchmark Track ${i + 1} (${album})`,
    artist,
    album,
    duration: 180 + (i % 160),
    platform: 'ytmusic',
    thumbnail: '',
    url: `https://www.youtube.com/watch?v=dQw4w9WgXcQ`,
    addedAt: 1700000000000 + i * 60000
  };
}

function seedFixtureProfile(baseDir) {
  const userDataDir = path.join(baseDir, 'userData');
  const configDir = path.join(baseDir, 'config');
  const dataDir = path.join(baseDir, 'data');
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(path.join(configDir, 'ailu'), { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });

  // Mark tutorial done so app boots directly into index.html
  fs.writeFileSync(path.join(dataDir, '.ailututorial'), '0.7.5', 'utf8');

  const favorites = Array.from({ length: 1000 }, (_, i) => makeTrack(i, 'fav'));
  const history = Array.from({ length: 200 }, (_, i) => makeTrack(i, 'his'));
  const localTracks = Array.from({ length: 300 }, (_, i) => ({
    ...makeTrack(i, 'local'),
    platform: 'local',
    source: 'local',
    path: `/tmp/ailu-bench-local/track-${i}.mp3`,
    url: `file:///tmp/ailu-bench-local/track-${i}.mp3`
  }));

  const bigPlaylistTracks = Array.from({ length: 1000 }, (_, i) => makeTrack(i, 'pl0'));
  const playlists = [
    { id: 'pl_bench_1000', name: 'Benchmark Mega Playlist (1000)', tracks: bigPlaylistTracks, createdAt: 1700000000000 },
    ...Array.from({ length: 19 }, (_, pIdx) => ({
      id: `pl_bench_${pIdx + 1}`,
      name: `Benchmark Playlist #${pIdx + 1}`,
      tracks: Array.from({ length: 40 }, (_, tIdx) => makeTrack(pIdx * 40 + tIdx, `pl${pIdx + 1}`)),
      createdAt: 1700000000000 + pIdx * 100000
    }))
  ];

  const storageData = {
    ailu_user_initialized_v1: '1',
    ailu_flat_prog_default_v1: '1',
    ailu_scale_rebased_v2: '1',
    ailu_defaults_v44_applied: '1',
    ailu_defaults_v44_hue246: '1',
    ailu_np_banners_off_v2: '1',
    ailu_welcome_done: '1',
    ailu_ui_lang: 'en',
    ailu_platform: 'ytmusic',
    ailu_theme_mode: 'dark',
    ailu_sidebar_width: '288',
    ailu_discord_rpc: 'false',
    ailu_perf_mode: '0',
    ailu_favorites: JSON.stringify(favorites),
    ailu_history: JSON.stringify(history),
    ailu_playlists: JSON.stringify(playlists),
    ailu_local_tracks: JSON.stringify(localTracks),
    ailu_local_files: JSON.stringify(localTracks),
    ailu_removed_local_paths: JSON.stringify(['/tmp/removed-1.mp3', '/tmp/removed-2.mp3']),
    ailu_last_playback_state: JSON.stringify({
      track: favorites[0],
      queue: favorites.slice(0, 50),
      queueIndex: 0,
      currentTime: 42
    })
  };
  fs.writeFileSync(path.join(userDataDir, 'storage.json'), JSON.stringify(storageData), 'utf8');

  const cacheData = {
    home_vibe: { ts: Date.now(), data: favorites.slice(0, 20) },
    daily_mixes: {
      ts: Date.now(),
      data: {
        mixes: Array.from({ length: 6 }, (_, i) => ({
          id: `mix_${i}`,
          title: `Daily Mix ${i + 1}`,
          subtitle: 'Daft Punk, Radiohead, Tame Impala',
          tracks: favorites.slice(i * 15, i * 15 + 15)
        }))
      }
    }
  };
  fs.writeFileSync(path.join(userDataDir, 'cache.json'), JSON.stringify(cacheData), 'utf8');

  fs.writeFileSync(
    path.join(userDataDir, 'window-state.json'),
    JSON.stringify({ bounds: { x: 40, y: 40, width: 1360, height: 860 }, isMaximized: false, isFullScreen: false }),
    'utf8'
  );

  return { userDataDir, configDir, dataDir, storageBytes: Buffer.byteLength(JSON.stringify(storageData)) };
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      const WS = globalThis.WebSocket;
      if (!WS) return reject(new Error('Global WebSocket not available (requires Node 22+)'));
      const ws = new WS(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve: res, reject: rej } = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) rej(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
            else res(msg.result);
          } else if (msg.method && this.events.has(msg.method)) {
            for (const fn of this.events.get(msg.method)) {
              try { fn(msg.params); } catch (_) {}
            }
          }
        } catch (_) {}
      });
      ws.addEventListener('close', () => {
        for (const { reject: rej } of this.pending.values()) {
          rej(new Error('CDP socket closed'));
        }
        this.pending.clear();
      });
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }

  async getPerfMetricsMap() {
    const { metrics } = await this.send('Performance.getMetrics');
    const out = {};
    for (const m of metrics) out[m.name] = m.value;
    return out;
  }

  close() {
    try { if (this.ws) this.ws.close(); } catch (_) {}
  }
}

async function waitForPageTarget(debugPort, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${debugPort}/json/list`, 1000);
      const target = list.find((t) => {
        const url = String(t.url || '');
        return t.type === 'page' && (url.includes('index.html') || url.includes('index.bundle.html'));
      });
      if (target && target.webSocketDebuggerUrl) return target;
    } catch (_) {}
    await sleep(60);
  }
  throw new Error(`Timed out waiting for Electron index.html CDP target on port ${debugPort}`);
}

async function waitForBootReady(cdp, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const status = await cdp.eval(`(() => {
        const p = window.__ailuPerf || {};
        if (p.bootError) return { error: p.bootError };
        const sk = document.getElementById('boot-skeleton');
        const dismissed = !sk || sk.classList.contains('hide') || Boolean(p.skeletonDismissedAt);
        return { ready: Boolean(p.bootCompleteAt && dismissed) };
      })()`);
      if (status && status.error) throw new Error(`Renderer boot error: ${status.error}`);
      if (status && status.ready) return;
    } catch (_) {}
    await sleep(50);
  }
  const diag = await cdp.eval('JSON.stringify(window.__ailuPerf || {})').catch(() => 'eval-failed');
  throw new Error(`Timed out waiting for renderer boot completion (perf=${diag})`);
}

async function measureDelta(cdp, fn) {
  const before = await cdp.getPerfMetricsMap();
  const t0 = performance.now();
  const result = await fn();
  const wallMs = Number((performance.now() - t0).toFixed(2));
  const after = await cdp.getPerfMetricsMap();
  const msDelta = (k) => Number((((after[k] || 0) - (before[k] || 0)) * 1000).toFixed(2));
  return {
    wallMs,
    scriptMs: msDelta('ScriptDuration'),
    layoutMs: msDelta('LayoutDuration'),
    recalcStyleMs: msDelta('RecalcStyleDuration'),
    layoutCount: (after.LayoutCount || 0) - (before.LayoutCount || 0),
    recalcStyleCount: (after.RecalcStyleCount || 0) - (before.RecalcStyleCount || 0),
    nodesDelta: (after.Nodes || 0) - (before.Nodes || 0),
    nodesAfter: after.Nodes || 0,
    jsHeapUsedMB: Number(((after.JSHeapUsedSize || 0) / 1048576).toFixed(2)),
    result
  };
}

async function runSingleElectronBench(electronBin, profileDir, runInteractions = false, screenshotsDir = '') {
  const debugPort = await getFreePort();
  const spawnStart = performance.now();
  const env = Object.assign({}, process.env, {
    AILU_PERF: '1',
    AILU_DATA_DIR: profileDir.dataDir,
    XDG_CONFIG_HOME: profileDir.configDir,
    ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
  });
  delete env.ELECTRON_RUN_AS_NODE;

  const args = [
    ROOT,
    `--user-data-dir=${profileDir.userDataDir}`,
    `--remote-debugging-port=${debugPort}`,
    '--no-first-run'
  ];

  const child = spawn(electronBin, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderrTail = '';
  child.stderr.on('data', (d) => { stderrTail = (stderrTail + d.toString()).slice(-2000); });

  let cdp = null;
  const pageExceptions = [];
  try {
    const target = await waitForPageTarget(debugPort, 20000);
    cdp = new CDPClient(target.webSocketDebuggerUrl);
    await cdp.connect();
    cdp.events.set('Runtime.exceptionThrown', [(params) => {
      const txt = params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || 'unknown';
      pageExceptions.push(txt);
    }]);
    await cdp.send('Runtime.enable');
    await cdp.send('Performance.enable');
    if (screenshotsDir) {
      await cdp.send('Page.enable');
      fs.mkdirSync(screenshotsDir, { recursive: true });
    }

    await waitForBootReady(cdp, 20000);
    const wallToBootReadyMs = Number((performance.now() - spawnStart).toFixed(2));

    // Wait briefly so paint entries and deferred main startup settle
    await sleep(350);

    const startupSnapshot = await cdp.eval(`(async () => {
      const nav = performance.getEntriesByType('navigation')[0];
      const paints = {};
      for (const p of performance.getEntriesByType('paint')) {
        paints[p.name] = Number(p.startTime.toFixed(2));
      }
      const mainSnap = window.electronAPI && window.electronAPI.getPerfSnapshot
        ? await window.electronAPI.getPerfSnapshot()
        : null;
      let styleRules = 0;
      for (const sheet of document.styleSheets) {
        try { styleRules += sheet.cssRules ? sheet.cssRules.length : 0; } catch (_) {}
      }
      const fontsLoaded = [];
      if (document.fonts) {
        for (const f of document.fonts) {
          if (f.status === 'loaded') fontsLoaded.push(f.family);
        }
      }
      const perf = window.__ailuPerf || {};
      const sortedInits = (perf.featureInits || []).slice().sort((a, b) => b.ms - a.ms);
      return {
        main: mainSnap,
        renderer: {
          domInteractiveMs: nav ? Number(nav.domInteractive.toFixed(2)) : 0,
          domContentLoadedMs: nav ? Number(nav.domContentLoadedEventEnd.toFixed(2)) : 0,
          loadEventEndMs: nav ? Number(nav.loadEventEnd.toFixed(2)) : 0,
          firstPaintMs: paints['first-paint'] || 0,
          firstContentfulPaintMs: paints['first-contentful-paint'] || 0,
          bundleEvalEndAtMs: perf.bundleEvalEndAt || 0,
          registerTotalMs: perf.registerTotalMs || 0,
          initTotalMs: perf.initTotalMs || 0,
          bootCompleteAtMs: perf.bootCompleteAt || 0,
          skeletonDismissedAtMs: perf.skeletonDismissedAt || 0,
          deferredTotalMs: perf.deferredTotalMs || 0,
          topSlowestInits: sortedInits.slice(0, 10)
        },
        dom: {
          elementCount: document.getElementsByTagName('*').length,
          styleRules,
          uniqueLoadedFonts: [...new Set(fontsLoaded)]
        }
      };
    })()`);

    const cdpMetrics = await cdp.getPerfMetricsMap();
    const totalWorkingSetMB = startupSnapshot.main && startupSnapshot.main.metrics
      ? Number((startupSnapshot.main.metrics.reduce((s, m) => s + (m.workingSetKB || 0), 0) / 1024).toFixed(2))
      : 0;
    const rendererMetric = startupSnapshot.main && startupSnapshot.main.metrics
      ? startupSnapshot.main.metrics.find((m) => m.type === 'Tab')
      : null;

    const startup = {
      wallToBootReadyMs,
      mainMarks: startupSnapshot.main ? startupSnapshot.main.marks : {},
      serverRequireMs: startupSnapshot.main && startupSnapshot.main.marks
        ? Number(((startupSnapshot.main.marks.serverRequireEnd || 0) - (startupSnapshot.main.marks.serverRequireStart || 0)).toFixed(2))
        : 0,
      renderer: startupSnapshot.renderer,
      dom: startupSnapshot.dom,
      cdpNodes: cdpMetrics.Nodes || 0,
      jsHeapUsedMB: Number(((cdpMetrics.JSHeapUsedSize || 0) / 1048576).toFixed(2)),
      totalWorkingSetMB,
      rendererWorkingSetMB: rendererMetric ? Number(((rendererMetric.workingSetKB || 0) / 1024).toFixed(2)) : 0,
      mainRssMB: startupSnapshot.main && startupSnapshot.main.mainMemory
        ? Number((startupSnapshot.main.mainMemory.rss / 1048576).toFixed(2))
        : 0
    };

    let interactions = null;
    if (runInteractions) {
      if (screenshotsDir) {
        const snap = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(screenshotsDir, '01-home.png'), Buffer.from(snap.data, 'base64'));
      }
      interactions = await runInteractionSuite(cdp, screenshotsDir);
    }

    return { startup, interactions, pageExceptions };
  } catch (err) {
    err.message += stderrTail ? `\n--- Electron stderr ---\n${stderrTail}` : '';
    throw err;
  } finally {
    if (cdp) cdp.close();
    try { child.kill('SIGTERM'); } catch (_) {}
    await new Promise((resolve) => {
      const t = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch (_) {}
        resolve();
      }, 2500);
      child.once('exit', () => { clearTimeout(t); resolve(); });
    });
  }
}

async function runInteractionSuite(cdp, screenshotsDir = '') {
  const out = {};
  const captureShot = async (filename) => {
    if (!screenshotsDir) return;
    await sleep(340);
    const snap = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(screenshotsDir, filename), Buffer.from(snap.data, 'base64'));
  };

  const waitTwoFrames = `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`;

  // 1. View switch: Discover -> Liked Songs (1,000 tracks)
  out.viewSwitchLiked1000 = await measureDelta(cdp, async () => {
    await cdp.eval(`(async () => {
      const btn = document.getElementById('nav-favorites') || document.querySelector('[data-view-target="favorites"]');
      if (btn) btn.click();
      await ${waitTwoFrames};
    })()`);
  });

  // Let any background chunk rendering finish or settle for 200ms before measuring scroll
  await sleep(250);
  const likedRowCount = await cdp.eval(`document.querySelectorAll('#favorites-tracks-list .track-row').length`);
  out.viewSwitchLiked1000.renderedRows = likedRowCount;
  await captureShot('02-liked-top.png');

  // Verify mid-list scroll renders the exact mid-list tracks cleanly
  if (screenshotsDir) {
    const midInfo = await cdp.eval(`(async () => {
      const scroller = document.getElementById('main-content') || document.querySelector('.main-content');
      if (!scroller) return null;
      const midY = Math.round((scroller.scrollHeight - scroller.clientHeight) * 0.5);
      scroller.scrollTop = midY;
      await ${waitTwoFrames};
      await ${waitTwoFrames};
      const nums = Array.from(document.querySelectorAll('#favorites-tracks-list .track-row .track-num-text')).slice(0, 6).map((n) => n.textContent);
      return { midY, scrollHeight: scroller.scrollHeight, visibleFirstNums: nums };
    })()`);
    out.midScrollVerify = midInfo;
    await captureShot('03-liked-mid-scroll.png');
    await cdp.eval(`(async () => {
      const scroller = document.getElementById('main-content') || document.querySelector('.main-content');
      if (scroller) scroller.scrollTop = 0;
      await ${waitTwoFrames};
    })()`);
  }

  // 2. Large list scroll sweep (60 rAF-paced steps across Liked Songs 1000 tracks)
  out.scrollLiked1000 = await measureDelta(cdp, async () => {
    return await cdp.eval(`(async () => {
      const scroller = document.getElementById('main-content') || document.querySelector('.main-content');
      if (!scroller) return { error: 'no scroller' };
      scroller.scrollTop = 0;
      await ${waitTwoFrames};
      const maxScroll = Math.max(2000, scroller.scrollHeight - scroller.clientHeight);
      const steps = 60;
      const frameDeltas = [];
      let prev = performance.now();
      for (let i = 1; i <= steps; i++) {
        const target = Math.round((maxScroll * i) / steps);
        scroller.scrollTop = target;
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now();
        frameDeltas.push(now - prev);
        prev = now;
      }
      scroller.scrollTop = 0;
      await ${waitTwoFrames};
      const sorted = frameDeltas.slice().sort((a, b) => a - b);
      const avg = frameDeltas.reduce((a, b) => a + b, 0) / frameDeltas.length;
      const p95 = sorted[Math.floor((sorted.length - 1) * 0.95)] || 0;
      const over16 = frameDeltas.filter((d) => d > 16.7).length;
      const over33 = frameDeltas.filter((d) => d > 33.3).length;
      return {
        steps,
        fps: Number((1000 / Math.max(1, avg)).toFixed(1)),
        frameAvgMs: Number(avg.toFixed(2)),
        frameP95Ms: Number(p95.toFixed(2)),
        frameMaxMs: Number((sorted[sorted.length - 1] || 0).toFixed(2)),
        jankFramesOver16ms: over16,
        jankFramesOver33ms: over33,
        maxScrollPx: maxScroll
      };
    })()`);
  });

  // 3. In-playlist/Liked search filter typing burst
  out.favoritesFilterTyping = await measureDelta(cdp, async () => {
    return await cdp.eval(`(async () => {
      const inp = document.getElementById('favorites-search-input');
      if (!inp) return { skipped: true };
      const keys = ['d', 'da', 'daf', 'daft', 'daft ', 'daft p', 'daft pu', 'daft pun', 'daft punk', 'daft', 'da', ''];
      const latencies = [];
      for (const val of keys) {
        const t0 = performance.now();
        inp.value = val;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => requestAnimationFrame(r));
        latencies.push(performance.now() - t0);
      }
      await new Promise((r) => setTimeout(r, 120));
      const sorted = latencies.slice().sort((a, b) => a - b);
      return {
        keystrokes: keys.length,
        p50Ms: Number((sorted[Math.floor((sorted.length - 1) * 0.5)] || 0).toFixed(2)),
        p95Ms: Number((sorted[Math.floor((sorted.length - 1) * 0.95)] || 0).toFixed(2)),
        maxMs: Number((sorted[sorted.length - 1] || 0).toFixed(2))
      };
    })()`);
  });

  // 4. Bulk Select All + Clear on 1,000 tracks
  out.bulkSelectAll1000 = await measureDelta(cdp, async () => {
    await cdp.eval(`(async () => {
      const btn = document.getElementById('btn-bulk-select-all');
      if (btn) {
        btn.click();
        await ${waitTwoFrames};
        btn.click();
        await ${waitTwoFrames};
      }
    })()`);
  });

  // 5. Track row hover + context menu open/close
  out.trackHoverAndContextMenu = await measureDelta(cdp, async () => {
    await cdp.eval(`(async () => {
      const rows = Array.from(document.querySelectorAll('#favorites-tracks-list .track-row')).slice(0, 20);
      for (const row of rows) {
        row.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
        row.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
      }
      if (rows[0]) {
        const r = rows[0].getBoundingClientRect();
        rows[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 10 }));
        await ${waitTwoFrames};
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await ${waitTwoFrames};
      }
    })()`);
  });

  // 6. View switch: Liked Songs -> 1,000-track Playlist
  out.viewSwitchPlaylist1000 = await measureDelta(cdp, async () => {
    await cdp.eval(`(async () => {
      const plRow = document.querySelector('#sidebar-library-feed [data-playlist-id="pl_bench_1000"]');
      if (plRow) plRow.click();
      await ${waitTwoFrames};
    })()`);
  });
  await sleep(200);
  await captureShot('04-playlist-1000.png');

  // 7. View switch cycle: History -> Local -> Queue -> Discover
  out.viewSwitchCycle = await measureDelta(cdp, async () => {
    await cdp.eval(`(async () => {
      for (const id of ['nav-history', 'nav-local', 'nav-queue', 'nav-discover']) {
        const btn = document.getElementById(id);
        if (btn) btn.click();
        await ${waitTwoFrames};
      }
    })()`);
  });

  // 8. Global Search Box typing burst (UI input responsiveness)
  out.globalSearchTyping = await measureDelta(cdp, async () => {
    return await cdp.eval(`(async () => {
      const inp = document.getElementById('search-input');
      if (!inp) return { skipped: true };
      inp.focus();
      const seq = ['r', 'ra', 'rad', 'radi', 'radio', 'radioh', 'radiohe', 'radiohea', 'radiohead', 'radio', ''];
      const latencies = [];
      for (const val of seq) {
        const t0 = performance.now();
        inp.value = val;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => requestAnimationFrame(r));
        latencies.push(performance.now() - t0);
      }
      inp.blur();
      const sorted = latencies.slice().sort((a, b) => a - b);
      return {
        keystrokes: seq.length,
        p50Ms: Number((sorted[Math.floor((sorted.length - 1) * 0.5)] || 0).toFixed(2)),
        p95Ms: Number((sorted[Math.floor((sorted.length - 1) * 0.95)] || 0).toFixed(2)),
        maxMs: Number((sorted[sorted.length - 1] || 0).toFixed(2))
      };
    })()`);
  });

  // 9. Settings Modal open -> switch 4 categories -> close
  out.settingsModalCycle = await measureDelta(cdp, async () => {
    await cdp.eval(`(async () => {
      if (typeof window.openSettingsModal === 'function') window.openSettingsModal();
      else {
        const btn = document.getElementById('btn-sb-settings') || document.getElementById('nav-settings');
        if (btn) btn.click();
      }
      await ${waitTwoFrames};
      const tabs = Array.from(document.querySelectorAll('#settings-nav .settings-nav-btn')).slice(0, 5);
      for (const tab of tabs) {
        tab.click();
        await ${waitTwoFrames};
      }
    })()`);
  });
  await captureShot('05-settings-modal.png');
  await cdp.eval(`(async () => {
    if (typeof window.closeSettingsModal === 'function') window.closeSettingsModal();
    await ${waitTwoFrames};
  })()`);

  // 10. Sidebar filter tabs + collapse/expand
  out.sidebarInteractions = await measureDelta(cdp, async () => {
    await cdp.eval(`(async () => {
      const tabs = Array.from(document.querySelectorAll('.sb-lib-tab-btn, [data-sb-filter]')).slice(0, 4);
      for (const t of tabs) {
        t.click();
        await ${waitTwoFrames};
      }
      if (tabs[0]) { tabs[0].click(); await ${waitTwoFrames}; }
    })()`);
  });

  return out;
}

async function runBackendMicrobenchmarks(electronBin) {
  const script = `
    const { performance } = require('perf_hooks');
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-srv-bench-'));
    process.env.AILU_DATA_DIR = tmp;
    (async () => {
      const t0 = performance.now();
      const srv = require(${JSON.stringify(path.join(ROOT, 'src/server/server.js'))});
      const requireMs = performance.now() - t0;
      const t1 = performance.now();
      const port = await srv.startServer(0, 'bench-token-0123456789abcdef');
      const listenMs = performance.now() - t1;
      const sc = require(${JSON.stringify(path.join(ROOT, 'src/server/controllers/storage-cache.controller.js'))});
      const t2 = performance.now();
      for (let i = 0; i < 20; i++) {
        sc.saveTrackSource('Artist ' + i, 'Song ' + i, { resolvedId: 'dQw4w9WgXcQ', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
      }
      const save20Ms = performance.now() - t2;
      await srv.stopServer();
      fs.rmSync(tmp, { recursive: true, force: true });
      console.log(JSON.stringify({
        serverRequireMs: Number(requireMs.toFixed(2)),
        serverListenMs: Number(listenMs.toFixed(2)),
        saveTrackSource20xMs: Number(save20Ms.toFixed(2)),
        port
      }));
      process.exit(0);
    })().catch((e) => { console.error(e); process.exit(1); });
  `;

  return new Promise((resolve, reject) => {
    const child = spawn(electronBin, ['-e', script], {
      env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' }),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('exit', (code) => {
      if (code !== 0) return reject(new Error(`Server microbench failed (${code}): ${stderr}`));
      const lines = stdout.trim().split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const parsed = JSON.parse(lines[i]);
          if (parsed && typeof parsed.serverRequireMs === 'number') return resolve(parsed);
        } catch (_) {}
      }
      reject(new Error(`Could not parse server microbench output: ${stdout}`));
    });
  });
}

function measureAssets() {
  const sizeKB = (rel) => {
    const p = path.join(ROOT, rel);
    return fs.existsSync(p) ? Number((fs.statSync(p).size / 1024).toFixed(1)) : 0;
  };
  return {
    appBundleKB: sizeKB('src/renderer/app.bundle.js'),
    stylesBundleKB: sizeKB('src/renderer/styles.bundle.css'),
    indexHtmlKB: sizeKB('src/renderer/index.html'),
    lottieKB: sizeKB('assets/lottie.min.js')
  };
}

function flattenSummary(report) {
  const s = report.startupSummary;
  const inter = report.interactions || {};
  return {
    'Asset: app.bundle.js (KB)': report.assets.appBundleKB,
    'Asset: styles.bundle.css (KB)': report.assets.stylesBundleKB,
    'Asset: index.html (KB)': report.assets.indexHtmlKB,
    'Server: cold require() (ms)': report.backend.serverRequireMs,
    'Server: startServer() bind (ms)': report.backend.serverListenMs,
    'Server: 20x saveTrackSource (ms)': report.backend.saveTrackSource20xMs,
    'Boot: Wall to Interactive p50 (ms)': s.wallToBootReadyMs.p50,
    'Boot: Main readyToShow p50 (ms)': s.readyToShowMs.p50,
    'Boot: Main serverReady p50 (ms)': s.serverReadyMs.p50,
    'Boot: Renderer FCP p50 (ms)': s.firstContentfulPaintMs.p50,
    'Boot: Renderer DOMContentLoaded p50 (ms)': s.domContentLoadedMs.p50,
    'Boot: Renderer initTotal p50 (ms)': s.initTotalMs.p50,
    'Boot: Skeleton Dismissed p50 (ms)': s.skeletonDismissedAtMs.p50,
    'Boot: Initial DOM Elements': s.elementCount.p50,
    'Boot: Initial CDP Nodes': s.cdpNodes.p50,
    'Boot: CSS Rules Count': s.styleRules.p50,
    'Boot: JS Heap Used (MB)': s.jsHeapUsedMB.p50,
    'Boot: Total App Memory (MB)': s.totalWorkingSetMB.p50,
    'Interact: Switch Liked 1000 wall (ms)': inter.viewSwitchLiked1000?.wallMs ?? 0,
    'Interact: Liked 1000 DOM rows': inter.viewSwitchLiked1000?.renderedRows ?? 0,
    'Interact: Scroll 1000 FPS': inter.scrollLiked1000?.result?.fps ?? 0,
    'Interact: Scroll 1000 frame p95 (ms)': inter.scrollLiked1000?.result?.frameP95Ms ?? 0,
    'Interact: Scroll 1000 layout+style (ms)': Number(((inter.scrollLiked1000?.layoutMs || 0) + (inter.scrollLiked1000?.recalcStyleMs || 0)).toFixed(2)),
    'Interact: Liked filter typing p95 (ms)': inter.favoritesFilterTyping?.result?.p95Ms ?? 0,
    'Interact: Bulk SelectAll 1000 (ms)': inter.bulkSelectAll1000?.wallMs ?? 0,
    'Interact: Hover+CtxMenu wall (ms)': inter.trackHoverAndContextMenu?.wallMs ?? 0,
    'Interact: Switch Playlist 1000 wall (ms)': inter.viewSwitchPlaylist1000?.wallMs ?? 0,
    'Interact: 4-View Switch Cycle wall (ms)': inter.viewSwitchCycle?.wallMs ?? 0,
    'Interact: Global Search typing p95 (ms)': inter.globalSearchTyping?.result?.p95Ms ?? 0,
    'Interact: Settings Modal Cycle wall (ms)': inter.settingsModalCycle?.wallMs ?? 0,
    'Interact: Sidebar Tabs wall (ms)': inter.sidebarInteractions?.wallMs ?? 0
  };
}

function printReport(report, compareReport = null) {
  const cur = flattenSummary(report);
  const base = compareReport ? flattenSummary(compareReport) : null;
  console.log('\n====================================================================');
  console.log('                      AILU PERFORMANCE BENCHMARK                    ');
  console.log('====================================================================');
  for (const [label, val] of Object.entries(cur)) {
    if (base && typeof base[label] === 'number') {
      const prev = base[label];
      const delta = val - prev;
      const pct = prev !== 0 ? ((delta / prev) * 100).toFixed(1) : '0.0';
      const sign = delta > 0 ? '+' : '';
      console.log(`${label.padEnd(42)} ${String(prev).padStart(8)} -> ${String(val).padStart(8)}  (${sign}${delta.toFixed(1)}, ${sign}${pct}%)`);
    } else {
      console.log(`${label.padEnd(42)} ${String(val).padStart(8)}`);
    }
  }
  const slow = report.runs[0]?.startup?.renderer?.topSlowestInits || [];
  if (slow.length) {
    console.log('\nTop Slowest Feature init()s (Run #1):');
    for (const item of slow) {
      console.log(`  - ${item.name.padEnd(38)} ${item.ms} ms`);
    }
  }
  const loadedFonts = report.runs[0]?.startup?.dom?.uniqueLoadedFonts || [];
  console.log(`\nLoaded Fonts at Boot: ${loadedFonts.join(', ') || '(none)'}`);
  console.log('====================================================================\n');
}

async function main() {
  const args = process.argv.slice(2);
  let runs = 3;
  let outPath = '';
  let comparePath = '';
  let screenshotsDir = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--runs' && args[i + 1]) runs = Math.max(1, parseInt(args[++i], 10) || 3);
    else if (args[i] === '--out' && args[i + 1]) outPath = args[++i];
    else if (args[i] === '--compare' && args[i + 1]) comparePath = args[++i];
    else if (args[i] === '--screenshots' && args[i + 1]) screenshotsDir = path.resolve(ROOT, args[++i]);
  }

  const electronBin = resolveElectronBinary();
  const assets = measureAssets();
  console.log(`[bench] Measuring backend microbenchmarks...`);
  const backend = await runBackendMicrobenchmarks(electronBin);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-bench-'));
  const runResults = [];
  try {
    const profile = seedFixtureProfile(tmpRoot);
    console.log(`[bench] Seeded isolated fixture profile (${(profile.storageBytes / 1024).toFixed(1)} KB storage.json, 1,000 liked, 20 playlists)`);
    for (let i = 0; i < runs; i++) {
      const isLast = i === runs - 1;
      console.log(`[bench] Electron run ${i + 1}/${runs}${isLast ? ' (+ interaction suite)' : ''}...`);
      const res = await runSingleElectronBench(electronBin, profile, isLast, isLast ? screenshotsDir : '');
      if (res.pageExceptions && res.pageExceptions.length) {
        console.warn(`[bench] Run ${i + 1} page exceptions:`, res.pageExceptions);
      }
      runResults.push(res);
    }
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch (_) {}
  }

  const startups = runResults.map((r) => r.startup);
  const startupSummary = {
    wallToBootReadyMs: stats(startups.map((s) => s.wallToBootReadyMs)),
    appReadyMs: stats(startups.map((s) => s.mainMarks.appReady || 0)),
    readyToShowMs: stats(startups.map((s) => s.mainMarks.readyToShow || 0)),
    serverRequireMs: stats(startups.map((s) => s.serverRequireMs || 0)),
    serverReadyMs: stats(startups.map((s) => s.mainMarks.serverReady || 0)),
    domInteractiveMs: stats(startups.map((s) => s.renderer.domInteractiveMs)),
    domContentLoadedMs: stats(startups.map((s) => s.renderer.domContentLoadedMs)),
    firstPaintMs: stats(startups.map((s) => s.renderer.firstPaintMs)),
    firstContentfulPaintMs: stats(startups.map((s) => s.renderer.firstContentfulPaintMs)),
    registerTotalMs: stats(startups.map((s) => s.renderer.registerTotalMs)),
    initTotalMs: stats(startups.map((s) => s.renderer.initTotalMs)),
    skeletonDismissedAtMs: stats(startups.map((s) => s.renderer.skeletonDismissedAtMs)),
    elementCount: stats(startups.map((s) => s.dom.elementCount)),
    cdpNodes: stats(startups.map((s) => s.cdpNodes)),
    styleRules: stats(startups.map((s) => s.dom.styleRules)),
    jsHeapUsedMB: stats(startups.map((s) => s.jsHeapUsedMB)),
    totalWorkingSetMB: stats(startups.map((s) => s.totalWorkingSetMB)),
    rendererWorkingSetMB: stats(startups.map((s) => s.rendererWorkingSetMB)),
    mainRssMB: stats(startups.map((s) => s.mainRssMB))
  };

  const report = {
    timestamp: new Date().toISOString(),
    platform: `${process.platform}-${process.arch}`,
    runsCount: runs,
    assets,
    backend,
    startupSummary,
    interactions: runResults[runResults.length - 1].interactions,
    runs: runResults
  };

  if (outPath) {
    const absOut = path.resolve(ROOT, outPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2), 'utf8');
    console.log(`[bench] Saved report to ${path.relative(ROOT, absOut)}`);
  }

  let compareReport = null;
  if (comparePath) {
    const absCmp = path.resolve(ROOT, comparePath);
    if (fs.existsSync(absCmp)) {
      compareReport = JSON.parse(fs.readFileSync(absCmp, 'utf8'));
    }
  }
  printReport(report, compareReport);
}

main().catch((err) => {
  console.error('[bench] FAILED:', err);
  process.exit(1);
});
