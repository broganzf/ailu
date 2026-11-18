const { app, BrowserWindow, dialog, ipcMain, screen, shell, Tray, Menu, nativeImage, globalShortcut, powerMonitor, session } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const url = require('url');
const { pathToFileURL } = url;
const { spawn } = require('child_process');
const zlib = require('zlib');
const { encryptAccount, decryptAccount } = require('./account-crypto');
const APP_ID = 'io.github.rootscripts.ailu';
const IS_MAC = process.platform === 'darwin';

const TRUSTED_EXTERNAL_HOSTS = new Set([
  'accounts.spotify.com',
  'accounts.google.com',
  'music.youtube.com',
  'youtube.com',
  'www.youtube.com',
  'ko-fi.com',
  'last.fm',
  'www.last.fm',
  'github.com',
  't.me'
]);

function safeOpenExternal(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    if (parsed.protocol === 'https:') {
      const host = parsed.hostname.toLowerCase();
      if (TRUSTED_EXTERNAL_HOSTS.has(host)) {
        shell.openExternal(parsed.toString());
        return true;
      }
    } else if (parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1') {
      shell.openExternal(parsed.toString());
      return true;
    }
  } catch (_) {}
  return false;
}

const VALID_PROXY_RE = /^(https?|socks4|socks5):\/\/[a-zA-Z0-9.-]+:\d{1,5}$/i;

app.setName('Ailu');
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);
const { DATA_DIR, resolveBinary, tutorialDone, markTutorialDone, readStartupConfig, writeStartupConfig } = require('../shared/platform');
const { getLauncherInfo, installLauncher } = require('./launcher');
const { getSystemAudioOutputInfo } = require('../shared/audio-output');
const { log, tail, LOG_DIR } = require('../shared/logger');
const logger = { log, tail, LOG_DIR, error: (msg, err) => log('ERROR', `${msg}: ${err && err.message ? err.message : err}`) };

try {
  if (process.stdout && typeof process.stdout.on === 'function') process.stdout.on('error', () => {});
  if (process.stderr && typeof process.stderr.on === 'function') process.stderr.on('error', () => {});
} catch (_) {}

process.on('uncaughtException', (err) => {
  if (err && (err.code === 'EPIPE' || /EPIPE|broken pipe/i.test(err.message || ''))) return;
  try { logger.error('Uncaught exception in main', err); } catch (_) {}
});
process.on('unhandledRejection', (reason) => {
  try {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    if (/object has been destroyed/i.test(err.message || '')) return;
    logger.error('Unhandled rejection in main', err);
  } catch (_) {}
});

function safeSend(win, channel, ...args) {
  try {
    if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, ...args);
    }
  } catch (_) {}
}

const startupCfg = readStartupConfig();
const enabledFeatures = [];
if (process.platform === 'linux') {
  enabledFeatures.push('WaylandWindowDecorations', 'UseOzonePlatform', 'WaylandFractionalScaleV1', 'MediaSessionService', 'HardwareMediaKeyHandling');
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  app.commandLine.appendSwitch('disable-features', 'Vulkan,DefaultANGLEVulkan,VulkanFromANGLE,MediaRouter,OptimizationGuideModelDownloading,Translate');

  if (process.env.AILU_SKIP_GPU_BUFFER_FLAGS !== '1') {
    app.commandLine.appendSwitch('disable-gpu-memory-buffer-video-frames');
  }
}

if (process.platform === 'win32') {
  enabledFeatures.push('HardwareMediaKeyHandling', 'MediaSessionService');
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,MediaRouter,OptimizationGuideModelDownloading,Translate');
}

if (enabledFeatures.length > 0) {
  app.commandLine.appendSwitch('enable-features', enabledFeatures.join(','));
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-prefer-compositing-to-lcd-text');
if (startupCfg.smoothWheelScrolling !== true) {
  app.commandLine.appendSwitch('disable-smooth-scrolling');
}
app.commandLine.appendSwitch('renderer-process-limit', '1');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('disable-speech-api');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=2048');
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');

function performAppMemoryTrim() {}

setInterval(performAppMemoryTrim, 180000).unref();
app.on('ready', () => {
  const cleanUA = (app.userAgentFallback || '').replace(/\s*Electron\/[^\s]+/gi, '').replace(/\s*ailu\/[^\s]+/gi, '');
  if (cleanUA) app.userAgentFallback = cleanUA;
});

const extraFlags = (process.env.AILU_FLAGS || '').split(';').map((s) => s.trim()).filter(Boolean);
for (const flag of extraFlags) {
  const eq = flag.indexOf('=');
  if (eq > 0) app.commandLine.appendSwitch(flag.slice(0, eq), flag.slice(eq + 1));
  else app.commandLine.appendSwitch(flag);
}

if (process.env.AILU_DEBUG === '1') {
  app.whenReady().then(async () => {
    console.log('[gpu] features', JSON.stringify(app.getGPUFeatureStatus()));
    try {
      console.log('[gpu] info', JSON.stringify(await app.getGPUInfo('basic')));
    } catch (e) {}
    setInterval(() => {
      const rows = app.getAppMetrics().map((m) => `${m.type}:${Math.round(m.cpu.percentCPUUsage)}%`);
      console.log('[cpu]', rows.join('  '));
    }, 5000).unref();
  });
}

if (process.argv.includes('lyrics') || process.argv.includes('--lyrics')) {
  const cliPath = path.join(__dirname, 'cli.js');
  const child = spawn(process.execPath, [cliPath, 'lyrics'], { stdio: 'inherit', env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' }) });
  child.on('exit', (code) => process.exit(code || 0));
} else {
  runGUI();
}

function runGUI() {
  const { startServer, stopServer, PORT, getServerToken } = require('../server/server');
  const discordRPC = require('./discord');

  let mainWindow = null;
  const allowMulti = !!readStartupConfig().multiInstance;
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock && !allowMulti) { app.quit(); return; }
  if (!gotLock && allowMulti) app.setPath('userData', `${app.getPath('userData')}-instance-${process.pid}`);

  if (process.defaultApp) {
    if (process.argv.length >= 2) {
      app.setAsDefaultProtocolClient('ailu', process.execPath, [path.resolve(process.argv[1])]);
    }
  } else {
    app.setAsDefaultProtocolClient('ailu');
  }

  let pendingDeepLink = null;
  function handleDeepLinkUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.startsWith('ailu://')) return;
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
      mainWindow.webContents.send('deep-link', rawUrl);
    } else {
      pendingDeepLink = rawUrl;
    }
  }

  const initialArg = process.argv.find((arg) => typeof arg === 'string' && arg.startsWith('ailu://'));
  if (initialArg) pendingDeepLink = initialArg;

  app.on('second-instance', (event, commandLine) => {
    if (allowMulti) return;
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    if (Array.isArray(commandLine)) {
      const deepLink = commandLine.find((arg) => typeof arg === 'string' && arg.startsWith('ailu://'));
      if (deepLink) handleDeepLinkUrl(deepLink);
    }
  });

  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLinkUrl(url);
  });
  let serverPort = PORT;
  let tray = null;
  let isQuitting = false;
  let trayOnClose = process.platform !== 'linux';
  let isMiniWindow = false;
  let miniWindow = null;
  const approvedDirs = new Set();

  const windowStatePath = path.join(app.getPath('userData'), 'window-state.json');
  const CACHE_FILE = path.join(app.getPath('userData'), 'cache.json');
  const FALLBACK_STORAGE_FILE = path.join(app.getPath('userData'), 'storage.json');

  const { setupStorageAndWindow } = require('./window-state');
  const {
    readWindowState,
    clampBoundsToDisplay,
    getResponsiveWindowBounds,
    persistWindowState,
    schedulePersistWindowState
  } = setupStorageAndWindow({
    DATA_DIR,
    getMainWindow: () => mainWindow,
    windowStatePath,
    CACHE_FILE,
    FALLBACK_STORAGE_FILE,
    getIsMiniWindow: () => isMiniWindow
  });

  async function createWindow() {
    serverPort = await startServer(PORT);
    const firstRun = !tutorialDone();
    const initialBounds = getResponsiveWindowBounds();
    const savedState = readWindowState();

    const primaryDisplay = screen.getPrimaryDisplay();

    mainWindow = new BrowserWindow({
      x: initialBounds.x,
      y: initialBounds.y,
      width: initialBounds.width,
      height: initialBounds.height,
      minWidth: 800,
      minHeight: 540,
      backgroundColor: firstRun ? '#8d5ef2' : '#000000',
      title: 'Ailu',
      icon: path.join(__dirname, '../../assets', 'icon.png'),
      frame: IS_MAC,
      titleBarStyle: IS_MAC ? 'hiddenInset' : 'hidden',
      ...(IS_MAC ? { trafficLightPosition: { x: 14, y: 13 } } : {}),
      show: false,
      useContentSize: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: false,
        backgroundThrottling: false,
        spellcheck: false
      }
    });

    const shouldMaximize = !!savedState?.isMaximized;

    mainWindow.once('ready-to-show', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.show();
      if (shouldMaximize) {
        if (process.platform === 'linux') {
          // On Linux (especially Wayland/Hyprland tiling WMs with suppress_event = "maximize"),
          // calling mainWindow.maximize() causes Wayland to reject the request and collapse
          // the surface to minWidth/minHeight (800x540). Setting workArea bounds directly fills
          // the screen cleanly without triggering compositor maximize suppression.
          mainWindow.setBounds(primaryDisplay.workArea);
        } else {
          mainWindow.maximize();
        }
      }
    });
    // Fallback show in case Wayland delays or skips ready-to-show
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
        mainWindow.show();
        if (shouldMaximize) {
          if (process.platform === 'linux') {
            mainWindow.setBounds(primaryDisplay.workArea);
          } else {
            mainWindow.maximize();
          }
        }
      }
    }, 600);

    let _trimDebounceTimer = null;
    const scheduleWindowTrim = (delayMs = 1500) => {
      if (_trimDebounceTimer) clearTimeout(_trimDebounceTimer);
      _trimDebounceTimer = setTimeout(() => {
        _trimDebounceTimer = null;
        performAppMemoryTrim();
      }, delayMs);
    };

    mainWindow.on('minimize', () => scheduleWindowTrim(400));
    mainWindow.on('hide', () => scheduleWindowTrim(400));

    mainWindow.loadFile(path.join(__dirname, '../renderer', firstRun ? 'welcome.html' : 'index.html'));
    if (firstRun) {
      ipcMain.removeAllListeners('welcome-finish');
      ipcMain.once('welcome-finish', (e, detail) => {
        markTutorialDone();
        if (detail && detail.launcher) installLauncher();
        if (!mainWindow || mainWindow.isDestroyed()) return;
        const result = detail && !detail.skipped ? detail : null;
        mainWindow.setBackgroundColor('#000000');
        if (!mainWindow.isMaximized() && !mainWindow.isFullScreen()) {
          const cur = mainWindow.getBounds();
          if (cur.width <= 920 || cur.height <= 600) {
            mainWindow.setBounds(getResponsiveWindowBounds());
          }
        }
        mainWindow.webContents.once('did-finish-load', () => { if (result) mainWindow.webContents.send('welcome-result', result); });
        mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
        require('./updater').initUpdater(() => mainWindow);
      });
    }



    const allowedLocalUrls = new Set([
      pathToFileURL(path.join(__dirname, '../renderer/index.html')).href,
      pathToFileURL(path.join(__dirname, '../renderer/welcome.html')).href
    ]);
    const isAllowedRendererNavigation = (navUrl) => {
      try {
        const clean = String(navUrl || '').split('#')[0].split('?')[0];
        return allowedLocalUrls.has(clean);
      } catch (_) {
        return false;
      }
    };

    mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
      safeOpenExternal(targetUrl);
      return { action: 'deny' };
    });

    mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
      if (!isAllowedRendererNavigation(targetUrl)) {
        event.preventDefault();
        safeOpenExternal(targetUrl);
      }
    });

    mainWindow.webContents.on('will-redirect', (event, targetUrl) => {
      if (!isAllowedRendererNavigation(targetUrl)) {
        event.preventDefault();
      }
    });

    mainWindow.webContents.on('did-finish-load', () => {
      try {
        const curUrl = mainWindow.webContents.getURL() || '';
        if (curUrl.includes('index.html')) {
          if (pendingDeepLink) {
            mainWindow.webContents.send('deep-link', pendingDeepLink);
            pendingDeepLink = null;
          }
          if (mainWindow.webContents.navigationHistory?.clear) {
            mainWindow.webContents.navigationHistory.clear();
          } else if (mainWindow.webContents.clearHistory) {
            mainWindow.webContents.clearHistory();
          }
        }
      } catch (_) {}
    });

    mainWindow.on('minimize', () => {
      safeSend(mainWindow, 'window-visibility', false);
    });

    mainWindow.on('blur', () => {
      // Memory trim is debounced smoothly via scheduleWindowTrim to prevent UI stutter
    });

    mainWindow.on('restore', () => {
      safeSend(mainWindow, 'window-visibility', true);
    });

    mainWindow.on('hide', () => {
      safeSend(mainWindow, 'window-visibility', false);
    });

    mainWindow.on('show', () => {
      safeSend(mainWindow, 'window-visibility', true);
      updateWindowsThumbar(lastThumbarPlaying);
    });
    mainWindow.once('ready-to-show', () => {
      updateWindowsThumbar(false);
    });
    mainWindow.on('resize', () => schedulePersistWindowState(300));
    mainWindow.on('move', () => schedulePersistWindowState(300));
    mainWindow.on('maximize', () => schedulePersistWindowState(100));
    mainWindow.on('unmaximize', () => schedulePersistWindowState(100));
    mainWindow.on('enter-full-screen', () => schedulePersistWindowState(100));
    mainWindow.on('leave-full-screen', () => schedulePersistWindowState(100));
    mainWindow.on('close', (e) => {
      persistWindowState();
      if (trayOnClose && tray && !isQuitting) {
        e.preventDefault();
        mainWindow.hide();
      }
    });

    discordRPC.initRPC();
  }

  ipcMain.removeHandler('get-server-port');
  ipcMain.removeHandler('discord-rpc-get-enabled');
  ipcMain.removeHandler('discord-rpc-get-connected');
  ipcMain.removeHandler('discord-rpc-reconnect');
  ipcMain.removeHandler('account-export');
  ipcMain.removeHandler('account-import');
  ipcMain.removeHandler('pick-media');
  ipcMain.removeHandler('import-audio-files');
  ipcMain.removeHandler('pick-local-files');
  ipcMain.removeHandler('pick-local-folder');
  ipcMain.removeHandler('rescan-local-metadata');

  ipcMain.on('window-minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

    ipcMain.on('window-maximize', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        if (process.platform === 'linux') {
          const currentBounds = mainWindow.getBounds();
          const display = screen.getDisplayMatching(currentBounds) || screen.getPrimaryDisplay();
          const workArea = display.workArea;
          const isPracticallyMaximized =
            Math.abs(currentBounds.width - workArea.width) <= 12 &&
            Math.abs(currentBounds.height - workArea.height) <= 12;

          if (isPracticallyMaximized) {
            const targetW = Math.min(1440, Math.max(1024, Math.round(workArea.width * 0.82)));
            const targetH = Math.min(900, Math.max(680, Math.round(workArea.height * 0.86)));
            mainWindow.setBounds({
              x: workArea.x + Math.round((workArea.width - targetW) / 2),
              y: workArea.y + Math.round((workArea.height - targetH) / 2),
              width: targetW,
              height: targetH
            });
          } else {
            try { mainWindow.maximize(); } catch (_) {}
            mainWindow.setBounds(workArea);
          }
        } else {
          mainWindow.maximize();
        }
      }
    });

    ipcMain.on('window-close', () => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
    });

    ipcMain.removeAllListeners('get-server-token-sync');
    ipcMain.on('get-server-token-sync', (event) => {
      try {
        const frameUrl = event.senderFrame && event.senderFrame.url ? String(event.senderFrame.url) : '';
        if (event.senderFrame && (!frameUrl || frameUrl.startsWith('file://'))) {
          event.returnValue = getServerToken();
          return;
        }
      } catch (_) {}
      event.returnValue = '';
    });

    ipcMain.on('open-external', (e, u) => {
      safeOpenExternal(u);
    });

    const thumbarIconCache = new Map();
    function createThumbarIcon(type) {
      if (thumbarIconCache.has(type)) return thumbarIconCache.get(type);
      const W = 32, H = 32;
      const raw = Buffer.alloc((W * 4 + 1) * H, 0);
      const setPx = (x, y, a = 255) => {
        const ix = Math.round(x), iy = Math.round(y);
        if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
        const off = iy * (W * 4 + 1) + 1 + ix * 4;
        raw[off] = 255; raw[off + 1] = 255; raw[off + 2] = 255;
        raw[off + 3] = Math.max(raw[off + 3], Math.min(255, Math.round(a)));
      };
      const fillRect = (x0, y0, w, h) => {
        for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) setPx(x, y, 255);
      };
      const fillTri = (x1, y1, x2, y2, x3, y3) => {
        const minX = Math.floor(Math.min(x1, x2, x3)), maxX = Math.ceil(Math.max(x1, x2, x3));
        const minY = Math.floor(Math.min(y1, y2, y3)), maxY = Math.ceil(Math.max(y1, y2, y3));
        const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);
        const area = edge(x1, y1, x2, y2, x3, y3);
        const sign = area < 0 ? -1 : 1;
        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const w0 = edge(x2, y2, x3, y3, x + 0.5, y + 0.5) * sign;
            const w1 = edge(x3, y3, x1, y1, x + 0.5, y + 0.5) * sign;
            const w2 = edge(x1, y1, x2, y2, x + 0.5, y + 0.5) * sign;
            if (w0 >= 0 && w1 >= 0 && w2 >= 0) setPx(x, y, 255);
          }
        }
      };

      if (type === 'play') {
        fillTri(9, 6, 25, 16, 9, 26);
      } else if (type === 'pause') {
        fillRect(8, 6, 5, 20);
        fillRect(19, 6, 5, 20);
      } else if (type === 'prev') {
        fillRect(6, 7, 3, 18);
        fillTri(24, 7, 10, 16, 24, 25);
      } else if (type === 'next') {
        fillTri(8, 7, 22, 16, 8, 25);
        fillRect(23, 7, 3, 18);
      } else if (type === 'seek-back') {
        fillTri(16, 8, 5, 16, 16, 24);
        fillTri(27, 8, 16, 16, 27, 24);
      } else if (type === 'seek-forward') {
        fillTri(5, 8, 16, 16, 5, 24);
        fillTri(16, 8, 27, 16, 16, 24);
      }

      const crcTable = (() => {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
          let c = n;
          for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
          t[n] = c >>> 0;
        }
        return t;
      })();
      const crc32 = (buf) => {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
      };
      const chunk = (typeStr, dataBuf) => {
        const len = Buffer.alloc(4); len.writeUInt32BE(dataBuf.length, 0);
        const tp = Buffer.from(typeStr, 'ascii');
        const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([tp, dataBuf])), 0);
        return Buffer.concat([len, tp, dataBuf, crc]);
      };
      const ihdr = Buffer.alloc(13);
      ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
      ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
      const png = Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', ihdr),
        chunk('IDAT', zlib.deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0))
      ]);
      const img = nativeImage.createFromBuffer(png);
      thumbarIconCache.set(type, img);
      return img;
    }

    let lastThumbarPlaying = null;
    function updateWindowsThumbar(isPlaying = false) {
      if (process.platform !== 'win32' || !mainWindow || mainWindow.isDestroyed()) return;
      lastThumbarPlaying = !!isPlaying;
      try {
        mainWindow.setThumbarButtons([
          {
            tooltip: 'Previous',
            icon: createThumbarIcon('prev'),
            click: () => safeSend(mainWindow, 'media-control', 'prev')
          },
          {
            tooltip: '-5s',
            icon: createThumbarIcon('seek-back'),
            click: () => safeSend(mainWindow, 'media-control', 'seek-back')
          },
          {
            tooltip: isPlaying ? 'Pause' : 'Play',
            icon: createThumbarIcon(isPlaying ? 'pause' : 'play'),
            click: () => safeSend(mainWindow, 'media-control', 'play-pause')
          },
          {
            tooltip: '+5s',
            icon: createThumbarIcon('seek-forward'),
            click: () => safeSend(mainWindow, 'media-control', 'seek-forward')
          },
          {
            tooltip: 'Next',
            icon: createThumbarIcon('next'),
            click: () => safeSend(mainWindow, 'media-control', 'next')
          }
        ]);
      } catch (_) {}
    }

    let mainLogCount = 0;
    let mainLogReset = Date.now();
    ipcMain.on('log-error', (e, data) => {
      const now = Date.now();
      if (now - mainLogReset > 60000) {
        mainLogReset = now;
        mainLogCount = 0;
      }
      if (mainLogCount < 20) {
        mainLogCount++;
        if (data && typeof data === 'object') {
          logger.log(data.level || 'ERROR', data.message || '', data.stack || null);
        }
      }
    });

    ipcMain.handle('get-diagnostics', async () => {
      const lines = [`Ailu ${app.getVersion()}`, `OS ${process.platform} ${process.arch} ${os.release()}`, `Electron ${process.versions.electron} Chromium ${process.versions.chrome} Node ${process.versions.node}`, `Locale ${app.getLocale()}`, `Data ${DATA_DIR}`];
      for (const name of ['yt-dlp', 'ffmpeg']) {
        const bin = resolveBinary(name);
        lines.push(`${name}: ${bin || 'NOT FOUND'}`);
      }
      lines.push('--- last log lines ---', ...tail(60));
      return lines.join('\n');
    });
    ipcMain.on('open-logs-folder', () => { shell.openPath(LOG_DIR); });

      ipcMain.handle('get-server-port', () => serverPort);
      ipcMain.handle('set-app-proxy', async (event, proxyUrl) => {
        try {
          const clean = String(proxyUrl || '').trim();
          if (clean && !VALID_PROXY_RE.test(clean)) {
            return { success: false, error: 'Invalid proxy URL format' };
          }
          const config = clean
            ? { proxyRules: clean, proxyBypassRules: '<local>,127.0.0.1,localhost' }
            : { mode: 'direct' };
          await session.defaultSession.setProxy(config);
          const googleSess = session.fromPartition('persist:ailu-google');
          if (googleSess) await googleSess.setProxy(config);
          return { success: true };
        } catch (e) {
          return { success: false, error: e.message };
        }
      });
      ipcMain.handle('get-gpu-compositing', () => { try { return String(app.getGPUFeatureStatus().gpu_compositing || ''); } catch (e) { return ''; } });
      ipcMain.handle('launcher-info', () => getLauncherInfo());
      ipcMain.handle('install-launcher', () => {
        try {
          return installLauncher();
        } catch (err) {
          return { ok: false, error: err.message || String(err) };
        }
      });
      ipcMain.handle('get-audio-output-info', async () => getSystemAudioOutputInfo());
      require('./themes').register(() => mainWindow);
      require('./plugins').register(() => mainWindow);

      ipcMain.on('discord-rpc-update', (event, trackInfo) => {
        discordRPC.updatePresence(trackInfo);
        updateWindowsThumbar(true);
      });

      ipcMain.on('discord-rpc-clear', () => {
        discordRPC.clearPresence();
        updateWindowsThumbar(false);
      });

      ipcMain.on('discord-rpc-set-enabled', (event, enabled) => {
        discordRPC.setEnabled(enabled);
      });

      ipcMain.handle('discord-rpc-get-enabled', () => discordRPC.getEnabled());
      ipcMain.handle('discord-rpc-get-connected', () => discordRPC.getConnected());
      ipcMain.handle('discord-rpc-reconnect', () => {
        if (discordRPC && discordRPC.reconnectRPC) discordRPC.reconnectRPC();
        return true;
      });

      ipcMain.handle('get-cache-size', async () => {
        let webSize = 0;
        try { webSize = await session.defaultSession.getCacheSize(); } catch (e) {}

        let audioSize = 0;
        const tracksDir = require('../shared/platform').CACHE_DIR;
        const thumbnailsDir = require('../shared/platform').THUMBNAILS_DIR;
        const audioExtRegex = /\.(opus|webm|m4a|mp3)$/i;
        try {
          if (fs.existsSync(tracksDir)) {
            for (const file of fs.readdirSync(tracksDir)) {
              if (audioExtRegex.test(file)) {
                try { audioSize += fs.statSync(path.join(tracksDir, file)).size; } catch (e) {}
              }
            }
          }
        } catch (e) {}
        try {
          if (fs.existsSync(thumbnailsDir)) {
            for (const file of fs.readdirSync(thumbnailsDir)) {
              try { audioSize += fs.statSync(path.join(thumbnailsDir, file)).size; } catch (e) {}
            }
          }
        } catch (e) {}

        return { audio: audioSize, web: webSize };
      });

      ipcMain.handle('clear-cache', async () => {
        try { await session.defaultSession.clearCache(); } catch (e) {}
        try { await session.defaultSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] }); } catch (e) {}

        const tracksDir = require('../shared/platform').CACHE_DIR;
        const thumbnailsDir = require('../shared/platform').THUMBNAILS_DIR;
        const audioExtRegex = /\.(opus|webm|m4a|mp3)$/i;
        try {
          if (fs.existsSync(tracksDir)) {
            for (const file of fs.readdirSync(tracksDir)) {
              if (audioExtRegex.test(file)) {
                try { fs.unlinkSync(path.join(tracksDir, file)); } catch (e) {}
              }
            }
          }
        } catch (e) {}
        try {
          if (fs.existsSync(thumbnailsDir)) {
            for (const file of fs.readdirSync(thumbnailsDir)) {
              try { fs.unlinkSync(path.join(thumbnailsDir, file)); } catch (e) {}
            }
          }
        } catch (e) {}

        return true;
      });

      ipcMain.handle('pick-media', async () => {
        const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Media', extensions: ['png','jpg','jpeg','webp','gif','mp4','webm'] }] });
        return r.canceled ? null : pathToFileURL(r.filePaths[0]).href;
      });

      const { registerLocalAudioIPC } = require('./local-audio-ipc');
      registerLocalAudioIPC({
        getMainWindow: () => mainWindow,
        THUMBNAILS_DIR: require('../shared/platform').THUMBNAILS_DIR
      });

      ipcMain.handle('get-data-dir', () => {
        const platform = require('../shared/platform');
        return {
          dir: platform.DATA_DIR,
          defaultDir: platform.DEFAULT_DATA_DIR,
          isCustom: platform.DATA_DIR !== platform.DEFAULT_DATA_DIR
        };
      });

      ipcMain.handle('pick-data-dir', async () => {
        const platform = require('../shared/platform');
        const r = await dialog.showOpenDialog(mainWindow, {
          title: 'Choose music folder',
          defaultPath: platform.DATA_DIR,
          properties: ['openDirectory', 'createDirectory']
        });
        if (r.canceled || !r.filePaths || !r.filePaths[0]) return null;
        const picked = path.resolve(r.filePaths[0]);
        approvedDirs.add(picked);
        return picked;
      });

      ipcMain.handle('set-data-dir', async (event, payload) => {
        const platform = require('../shared/platform');
        const rawDir = payload && payload.dir ? String(payload.dir).trim() : '';
        const move = !!(payload && payload.move);
        if (!rawDir) return { ok: false, error: 'No folder selected' };
        if (rawDir.startsWith('\\\\') || rawDir.includes('\0')) {
          return { ok: false, error: 'Invalid folder path' };
        }
        const target = path.resolve(rawDir);
        if (target !== path.resolve(platform.DEFAULT_DATA_DIR) && !approvedDirs.has(target)) {
          return { ok: false, error: 'Please select the folder using the directory picker' };
        }

        const current = path.resolve(platform.DATA_DIR);
        if (target === current) return { ok: true, dir: target, moved: false };

        const rel = path.relative(current, target);
        const insideCurrent = rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
        const relBack = path.relative(target, current);
        const currentInsideTarget = relBack === '' || (!relBack.startsWith('..') && !path.isAbsolute(relBack));
        if (insideCurrent || currentInsideTarget) {
          return { ok: false, error: 'Choose a folder outside the current music folder' };
        }

        try {
          fs.mkdirSync(target, { recursive: true });
          fs.accessSync(target, fs.constants.W_OK);
        } catch (e) {
          return { ok: false, error: 'That folder is not writable' };
        }

        if (move) {
          try {
            await platform.copyDataEntries(current, target);
          } catch (e) {
            return { ok: false, error: 'Could not move files: ' + e.message };
          }
        }

        platform.setDataDir(target);

        if (move) {
          try { await platform.removeDataEntries(current); } catch (e) {}
        }

        return { ok: true, dir: target, moved: move, restartRequired: true };
      });

      const defaultDownloadsDir = () => require('../shared/platform').defaultDownloadDir();

      ipcMain.handle('get-download-dir', () => {
        const platform = require('../shared/platform');
        const def = defaultDownloadsDir();
        const custom = platform.resolveDownloadDir();
        return {
          dir: custom || def,
          defaultDir: def,
          isCustom: !!custom
        };
      });

      ipcMain.handle('pick-download-dir', async () => {
        const platform = require('../shared/platform');
        const r = await dialog.showOpenDialog(mainWindow, {
          title: 'Choose download folder',
          defaultPath: platform.resolveDownloadDir() || defaultDownloadsDir() || undefined,
          properties: ['openDirectory', 'createDirectory']
        });
        if (r.canceled || !r.filePaths || !r.filePaths[0]) return null;
        const picked = path.resolve(r.filePaths[0]);
        approvedDirs.add(picked);
        return picked;
      });

      ipcMain.handle('set-download-dir', async (event, payload) => {
        const platform = require('../shared/platform');
        const reset = !!(payload && payload.reset);
        if (reset) {
          platform.setDownloadDir(null);
          return { ok: true, dir: defaultDownloadsDir(), reset: true };
        }
        const rawDir = payload && payload.dir ? String(payload.dir).trim() : '';
        if (!rawDir) return { ok: false, error: 'No folder selected' };
        if (rawDir.startsWith('\\\\') || rawDir.includes('\0')) {
          return { ok: false, error: 'Invalid folder path' };
        }
        const target = path.resolve(rawDir);
        if (!approvedDirs.has(target) && target !== path.resolve(defaultDownloadsDir())) {
          return { ok: false, error: 'Please select the folder using the directory picker' };
        }
        try {
          fs.mkdirSync(target, { recursive: true });
          fs.accessSync(target, fs.constants.W_OK);
        } catch (e) {
          return { ok: false, error: 'That folder is not writable' };
        }
        platform.setDownloadDir(target);
        return { ok: true, dir: target };
      });

      ipcMain.on('restart-app', () => {
        isQuitting = true;
        app.relaunch();
        app.quit();
      });

      ipcMain.on('set-tray-on-close', (e, v) => {
        trayOnClose = !!v;
      });

      ipcMain.handle('get-multi-instance', () => !!readStartupConfig().multiInstance);
      ipcMain.on('set-multi-instance', (e, value) => { writeStartupConfig({ multiInstance: !!value }); });

      ipcMain.handle('get-smooth-wheel-scrolling', () => !!readStartupConfig().smoothWheelScrolling);
      ipcMain.on('set-smooth-wheel-scrolling', (_e, value) => { writeStartupConfig({ smoothWheelScrolling: !!value }); });

      ipcMain.handle('get-global-shortcuts', () => !!readStartupConfig().globalShortcuts);
      ipcMain.on('set-global-shortcuts', (e, val) => {
        globalShortcutsEnabled = !!val;
        writeStartupConfig({ globalShortcuts: globalShortcutsEnabled });
        syncGlobalShortcuts();
      });

      const MEDIA_KEYS = { MediaPlayPause: 'toggle', MediaNextTrack: 'next', MediaPreviousTrack: 'prev', MediaStop: 'stop' };
      let mediaKeysWanted = true;
      let mediaKeysActive = false;
      const sendMedia = (cmd) => {
        if (process.env.AILU_DEBUG === '1') console.log('[media] globalShortcut', cmd);
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('media-command', cmd);
      };
      function unregisterMediaKeys() {
        for (const k of Object.keys(MEDIA_KEYS)) {
          try { globalShortcut.unregister(k); } catch (e) {}
        }
      }
      function registerMediaKeys() {
        if (process.platform !== 'win32') return;
        unregisterMediaKeys();
        if (!mediaKeysWanted || !mediaKeysActive) return;
        for (const [k, cmd] of Object.entries(MEDIA_KEYS)) {
          try {
            if (!globalShortcut.register(k, () => sendMedia(cmd))) {
              console.warn('[media] could not register', k);
            }
          } catch (e) {}
        }
      }
      ipcMain.on('set-media-keys', (e, enabled) => { mediaKeysWanted = !!enabled; registerMediaKeys(); });
      ipcMain.on('media-keys-active', () => { if (!mediaKeysActive) { mediaKeysActive = true; registerMediaKeys(); } });
      powerMonitor.on('resume', registerMediaKeys);
      powerMonitor.on('unlock-screen', registerMediaKeys);
      app.on('will-quit', () => {
        try {
          globalShortcut.unregister('MediaPlayPause');
          globalShortcut.unregister('MediaNextTrack');
          globalShortcut.unregister('MediaPreviousTrack');
        } catch (e) {}
        globalShortcut.unregisterAll();
      });

      let windowButtonsWanted = true;
      function syncWindowButtons() {
        if (!IS_MAC || !mainWindow || mainWindow.isDestroyed()) return;
        try { mainWindow.setWindowButtonVisibility(windowButtonsWanted && !isMiniWindow); } catch (_) {}
      }
      ipcMain.on('set-window-buttons-visible', (e, visible) => {
        windowButtonsWanted = !!visible;
        syncWindowButtons();
      });

      const GLOBAL_SHORTCUTS = {
        'CommandOrControl+Shift+Space': 'play-pause',
        'CommandOrControl+Shift+Right': 'next',
        'CommandOrControl+Shift+Left': 'prev',
        'CommandOrControl+Shift+Up': 'seek-forward',
        'CommandOrControl+Shift+Down': 'seek-back'
      };
      let globalShortcutsEnabled = !!readStartupConfig().globalShortcuts;
      const { registerShortcutsAndMiniWindow } = require('./shortcuts-ipc');
      const { syncGlobalShortcuts } = registerShortcutsAndMiniWindow({
        getMainWindow: () => mainWindow,
        getMiniWindow: () => miniWindow,
        setMiniWindow: (w) => { miniWindow = w; },
        safeSend,
        getGlobalShortcutsEnabled: () => globalShortcutsEnabled,
        GLOBAL_SHORTCUTS,
        syncWindowButtons,
        clampBoundsToDisplay,
        getIsMiniWindow: () => isMiniWindow,
        setIsMiniWindow: (v) => { isMiniWindow = v; }
      });

        ipcMain.handle('get-app-version', () => app.getVersion());

      const { registerPlaylistAccountIPC } = require('./playlist-account-ipc');
      registerPlaylistAccountIPC({
        getMainWindow: () => mainWindow,
        encryptAccount,
        decryptAccount
      });

      const { registerYouTubeAuthIPC } = require('./youtube-auth-ipc');
      const { exportYoutubeCookiesToDisk, YT_LOGOUT_FLAG } = registerYouTubeAuthIPC({
        DATA_DIR,
        getMainWindow: () => mainWindow,
        safeSend
      });

      const { registerSpotifyWebAuthIPC } = require('./spotify-web-auth-ipc');
      registerSpotifyWebAuthIPC({
        DATA_DIR,
        getMainWindow: () => mainWindow,
        safeSend
      });
      function setupTray() {
        try {
          const iconPath = path.join(__dirname, '../../assets', 'icon.png');
          let trayIcon = nativeImage.createFromPath(iconPath);
          trayIcon = trayIcon.resize({ width: 22, height: 22 });
          tray = new Tray(trayIcon);
          tray.setToolTip('Ailu');
          const contextMenu = Menu.buildFromTemplate([
            {
              label: 'Show/Hide',
              click: () => {
                if (!mainWindow || mainWindow.isDestroyed()) return;
                if (mainWindow.isVisible()) mainWindow.hide();
                else { mainWindow.show(); mainWindow.focus(); }
              }
            },
            {
              label: 'Play/Pause',
              click: () => {
                safeSend(mainWindow, 'media-command', 'toggle');
              }
            },
            { type: 'separator' },
            {
              label: 'Quit',
              click: () => {
                isQuitting = true;
                app.quit();
              }
            }
          ]);
          tray.setContextMenu(contextMenu);
          tray.on('click', () => {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            if (mainWindow.isVisible()) mainWindow.hide();
            else { mainWindow.show(); mainWindow.focus(); }
          });
        } catch (err) {
          console.warn('Tray creation failed:', err);
          tray = null;
        }
      }

      app.on('before-quit', () => {
        isQuitting = true;
        try { stopServer(); } catch (_) {}
      });

      app.whenReady().then(() => {
        try {
          session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
          session.defaultSession.setPermissionCheckHandler(() => false);
          const googleSess = session.fromPartition('persist:ailu-google');
          if (googleSess) {
            googleSess.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
            googleSess.setPermissionCheckHandler(() => false);
          }
          const spotifySess = session.fromPartition('persist:ailu-spotify');
          if (spotifySess) {
            spotifySess.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
            spotifySess.setPermissionCheckHandler(() => false);
          }
        } catch (_) {}
        if (!fs.existsSync(YT_LOGOUT_FLAG)) exportYoutubeCookiesToDisk().catch(() => {});
        global.ailuSessionFetch = (urlStr, opts) => session.defaultSession.fetch(urlStr, opts);
        if (process.platform === 'darwin' && app.dock) {
          try {
            const dockIcon = nativeImage.createFromPath(path.join(__dirname, '../../assets', 'icon.png'));
            if (!dockIcon.isEmpty()) app.dock.setIcon(dockIcon);
          } catch (_) {}
        }
        setupTray();
        try { require('./launcher').refreshLauncherOnStartup?.(); } catch (_) {}
        try {
          session.defaultSession.webRequest.onBeforeSendHeaders(
            { urls: ['*://*.googlevideo.com/*'] },
            (details, callback) => {
              const h = details.requestHeaders || {};
              try {
                const u = new URL(details.url);
                const c = (u.searchParams.get('c') || '').toUpperCase();
                if (c === 'ANDROID_VR') {
                  h['User-Agent'] = 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
                } else if (c === 'IOS') {
                  h['User-Agent'] = 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)';
                } else if (c === 'ANDROID_MUSIC') {
                  h['User-Agent'] = 'com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; en_US; sdk_gphone64_x86_64 Build/UE1A.230829.036) gzip';
                } else if (c === 'TVHTML5_SIMPLY_EMBEDDED_PLAYER' || c.startsWith('TVHTML5')) {
                  h['User-Agent'] = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
                } else if (c === 'ANDROID_TESTSUITE') {
                  h['User-Agent'] = 'com.google.android.youtube/1.9 (Linux; U; Android 11; en_US) gzip';
                } else if (c.startsWith('ANDROID')) {
                  h['User-Agent'] = 'com.google.android.youtube/19.44.38 (Linux; U; Android 14; en_US; sdk_gphone64_x86_64 Build/UE1A.230829.036) gzip';
                }
                delete h['Origin'];
                delete h['origin'];
                delete h['Referer'];
                delete h['referer'];
              } catch (_) {}
              callback({ requestHeaders: h });
            }
          );
        } catch (_) {}
        try {
          session.defaultSession.webRequest.onHeadersReceived(
            {
              urls: ['*://*.googlevideo.com/*']
            },
            (details, callback) => {
              const rh = Object.assign({}, details.responseHeaders || {});
              delete rh['access-control-allow-origin'];
              delete rh['Access-Control-Allow-Origin'];
              rh['Access-Control-Allow-Origin'] = ['*'];
              rh['Access-Control-Allow-Headers'] = ['*'];
              rh['Access-Control-Expose-Headers'] = ['Content-Length, Content-Range, Accept-Ranges'];
              callback({ responseHeaders: rh });
            }
          );
        } catch (_) {}
        createWindow();
        syncGlobalShortcuts();
        if (tutorialDone()) require('./updater').initUpdater(() => mainWindow);
        app.on('activate', () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
          } else {
            createWindow();
          }
        });
      });

      app.on('window-all-closed', () => {
        discordRPC.destroyRPC();
        if (process.platform !== 'darwin') app.quit();
      });
}
