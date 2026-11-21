const electron = require('electron');
const app = electron.app;
const screen = electron.screen;
const ipcMain = electron.ipcMain;
const path = require('path');
const os = require('os');
const fs = require('fs');

function setupStorageAndWindow({
  getMainWindow,
  app: appInstance = app,
  screen: screenInstance = screen,
  ipcMain: ipcMainInstance = ipcMain,
  windowStatePath = (appInstance && appInstance.getPath ? path.join(appInstance.getPath('userData'), 'window-state.json') : ''),
  CACHE_FILE = (appInstance && appInstance.getPath ? path.join(appInstance.getPath('userData'), 'cache.json') : ''),
  FALLBACK_STORAGE_FILE = (appInstance && appInstance.getPath ? path.join(appInstance.getPath('userData'), 'storage.json') : ''),
  getIsMiniWindow = () => false
} = {}) {
  let writeSeq = 0;
  let asyncWriteChain = Promise.resolve();

  function getActiveStorageFile() {
    return FALLBACK_STORAGE_FILE;
  }

  function readStorageDiskSync() {
    try {
      const file = getActiveStorageFile();
      if (file && fs.existsSync(file)) {
        const raw = fs.readFileSync(file, 'utf8').trim();
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) return parsed;
        }
      }
    } catch (e) {
      console.warn('[ailu] storage.json read warning:', e.message);
    }
    return null;
  }

  function cleanStorageData(data) {
    if (!data || typeof data !== 'object') return {};
    const cleaned = {};
    for (const [k, v] of Object.entries(data)) {
      if (k === 'ailu_lottie_lib_cache') continue;
      cleaned[k] = v;
    }
    return cleaned;
  }

  function writeStorageDiskAsync(data) {
    if (!data || typeof data !== 'object') return Promise.resolve();
    const payload = JSON.stringify(cleanStorageData(data));
    asyncWriteChain = asyncWriteChain.then(async () => {
      try {
        const file = getActiveStorageFile();
        if (!file) return;
        await fs.promises.mkdir(path.dirname(file), { recursive: true });
        const tmpFile = `${file}.${process.pid}.${++writeSeq}.tmp`;
        try {
          await fs.promises.writeFile(tmpFile, payload, { encoding: 'utf8', mode: 0o600 });
          await fs.promises.rename(tmpFile, file);
        } catch (_) {
          try { await fs.promises.unlink(tmpFile); } catch (__) {}
          try {
            await fs.promises.writeFile(file, payload, { encoding: 'utf8', mode: 0o600 });
          } catch (__) {}
        }
      } catch (e) {
        console.warn('[ailu] writeStorageDiskAsync error:', e.message);
      }
    });
    return asyncWriteChain;
  }

  function writeStorageDiskSync(data) {
    if (!data || typeof data !== 'object') return;
    try {
      const file = getActiveStorageFile();
      if (!file) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmpFile = `${file}.${process.pid}.${++writeSeq}.tmp`;
      const payload = JSON.stringify(cleanStorageData(data));
      try {
        fs.writeFileSync(tmpFile, payload, { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tmpFile, file);
      } catch (_) {
        try { fs.unlinkSync(tmpFile); } catch (__) {}
        try {
          fs.writeFileSync(file, payload, { encoding: 'utf8', mode: 0o600 });
        } catch (__) {}
      }
    } catch (e) {
      console.warn('[ailu] writeStorageDiskSync error:', e.message);
    }
  }

  let storageFlushTimer = null;
  let latestStorageSnapshot = null;
  let storageDirty = false;

  // Pre-warm storage.json into RAM asynchronously right at startup so the first
  // storage-get-all-sync IPC from renderer hits memory instead of blocking on disk.
  (() => {
    try {
      const file = getActiveStorageFile();
      if (!file) return;
      fs.promises.readFile(file, 'utf8').then((raw) => {
        if (latestStorageSnapshot !== null) return;
        const trimmed = raw && raw.trim();
        if (!trimmed) return;
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          latestStorageSnapshot = parsed;
        }
      }).catch(() => {});
    } catch (_) {}
  })();

  if (ipcMainInstance && typeof ipcMainInstance.on === 'function') {
    ipcMainInstance.on('storage-get-all-sync', (event) => {
      try {
        event.returnValue = latestStorageSnapshot || readStorageDiskSync() || {};
      } catch (e) {
        console.warn('[ailu] storage-get-all-sync error:', e);
        event.returnValue = latestStorageSnapshot || {};
      }
    });

    ipcMainInstance.on('storage-save-batch', (event, data) => {
      if (!data || typeof data !== 'object') return;
      latestStorageSnapshot = data;
      storageDirty = true;
      if (storageFlushTimer) clearTimeout(storageFlushTimer);
      storageFlushTimer = setTimeout(() => {
        storageFlushTimer = null;
        storageDirty = false;
        writeStorageDiskAsync(latestStorageSnapshot);
      }, 250);
    });

    ipcMainInstance.on('storage-save-patch', (_event, patch) => {
      if (!patch || typeof patch !== 'object') return;
      if (!latestStorageSnapshot) {
        latestStorageSnapshot = patch.clear ? {} : (readStorageDiskSync() || {});
      } else if (patch.clear) {
        latestStorageSnapshot = {};
      }
      if (Array.isArray(patch.del)) {
        for (const k of patch.del) {
          if (typeof k === 'string') delete latestStorageSnapshot[k];
        }
      }
      if (patch.set && typeof patch.set === 'object') {
        for (const [k, v] of Object.entries(patch.set)) {
          latestStorageSnapshot[k] = v;
        }
      }
      storageDirty = true;
      if (storageFlushTimer) clearTimeout(storageFlushTimer);
      storageFlushTimer = setTimeout(() => {
        storageFlushTimer = null;
        storageDirty = false;
        writeStorageDiskAsync(latestStorageSnapshot);
      }, 250);
    });

    ipcMainInstance.on('storage-save-sync', (event, data) => {
      if (data && typeof data === 'object') {
        if (storageFlushTimer) { clearTimeout(storageFlushTimer); storageFlushTimer = null; }
        latestStorageSnapshot = data;
        storageDirty = false;
        writeStorageDiskSync(latestStorageSnapshot);
      }
      event.returnValue = true;
    });

    if (typeof ipcMainInstance.handle === 'function') {
      ipcMainInstance.handle('cache-read', async () => {
        try {
          if (fs.existsSync(CACHE_FILE)) {
            return JSON.parse(await fs.promises.readFile(CACHE_FILE, 'utf8'));
          }
        } catch (_) {}
        return null;
      });
    }

    let cacheWriteChain = Promise.resolve();
    ipcMainInstance.on('cache-write', (_event, data) => {
      if (!data || typeof data !== 'object' || !CACHE_FILE) return;
      const payload = JSON.stringify(data);
      cacheWriteChain = cacheWriteChain.then(async () => {
        const tmp = `${CACHE_FILE}.${process.pid}.${++writeSeq}.tmp`;
        try {
          await fs.promises.mkdir(path.dirname(CACHE_FILE), { recursive: true });
          await fs.promises.writeFile(tmp, payload, { encoding: 'utf8', mode: 0o600 });
          await fs.promises.rename(tmp, CACHE_FILE);
        } catch (_) {
          try { await fs.promises.unlink(tmp); } catch (__) {}
        }
      });
    });
  }

  if (appInstance && typeof appInstance.on === 'function') {
    appInstance.on('before-quit', () => {
      if (storageFlushTimer) {
        clearTimeout(storageFlushTimer);
        storageFlushTimer = null;
      }
      if (storageDirty && latestStorageSnapshot) {
        storageDirty = false;
        writeStorageDiskSync(latestStorageSnapshot);
      }
    });
  }

  function readWindowState() {
    const candidatePaths = [
      windowStatePath,
      path.join(os.homedir(), '.config', 'ailu', 'window-state.json'),
      path.join(os.homedir(), '.config', 'Ailu', 'window-state.json'),
      path.join(os.homedir(), '.config', 'devsize', 'window-state.json')
    ].filter(Boolean);

    for (const filePath of candidatePaths) {
      try {
        if (!fs.existsSync(filePath)) continue;
        const raw = fs.readFileSync(filePath, 'utf8').trim();
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      } catch (_) {}
    }
    return null;
  }

  function clampBoundsToDisplay(bounds) {
    if (!screenInstance || typeof screenInstance.getPrimaryDisplay !== 'function') {
      return bounds || { x: 0, y: 0, width: 1200, height: 800 };
    }
    const primaryDisplay = screenInstance.getPrimaryDisplay();
    const primaryWorkArea = primaryDisplay.workArea;

    const sourceBounds = bounds && Number.isFinite(bounds.width) && Number.isFinite(bounds.height)
      ? { ...bounds }
      : {};

    const minW = 800;
    const minH = 540;
    const fallbackW = Math.min(1440, Math.max(1024, Math.round(primaryWorkArea.width * 0.82)));
    const fallbackH = Math.min(900, Math.max(680, Math.round(primaryWorkArea.height * 0.86)));

    const width = Math.max(minW, Math.min(sourceBounds.width || fallbackW, primaryWorkArea.width));
    const height = Math.max(minH, Math.min(sourceBounds.height || fallbackH, primaryWorkArea.height));

    const display = (typeof screenInstance.getDisplayMatching === 'function' && screenInstance.getDisplayMatching({
      x: sourceBounds.x ?? primaryWorkArea.x,
      y: sourceBounds.y ?? primaryWorkArea.y,
      width,
      height
    })) || primaryDisplay;

    const workArea = display.workArea;
    const x = Math.min(
      Math.max(sourceBounds.x ?? workArea.x + Math.round((workArea.width - width) / 2), workArea.x),
      workArea.x + Math.max(0, workArea.width - width)
    );
    const y = Math.min(
      Math.max(sourceBounds.y ?? workArea.y + Math.round((workArea.height - height) / 2), workArea.y),
      workArea.y + Math.max(0, workArea.height - height)
    );

    return { x, y, width, height };
  }

  function getResponsiveWindowBounds(preloadedState) {
    if (!screenInstance || typeof screenInstance.getPrimaryDisplay !== 'function') {
      return { x: 100, y: 100, width: 1280, height: 820 };
    }
    const { workArea } = screenInstance.getPrimaryDisplay();
    const persisted = preloadedState !== undefined ? preloadedState : readWindowState();
    const responsiveBounds = {
      width: Math.min(1440, Math.max(1024, Math.round(workArea.width * 0.82))),
      height: Math.min(900, Math.max(680, Math.round(workArea.height * 0.86))),
      x: workArea.x + Math.round((workArea.width - Math.min(1440, Math.max(1024, Math.round(workArea.width * 0.82)))) / 2),
      y: workArea.y + Math.round((workArea.height - Math.min(900, Math.max(680, Math.round(workArea.height * 0.86)))) / 2)
    };

    if (persisted?.isMaximized) {
      return {
        x: workArea.x,
        y: workArea.y,
        width: workArea.width,
        height: workArea.height
      };
    }

    let targetBounds = responsiveBounds;
    if (persisted && persisted.bounds && Number.isFinite(persisted.bounds.width) && Number.isFinite(persisted.bounds.height)) {
      // If persisted bounds are comfortable (> 960x600), retain user's chosen window size
      if (persisted.bounds.width >= 960 && persisted.bounds.height >= 600) {
        targetBounds = {
          ...responsiveBounds,
          ...persisted.bounds
        };
      }
    }
    return clampBoundsToDisplay(targetBounds);
  }

  let _persistDebounceTimer = null;
  function _doPersistWindowState(useAsync = false) {
    if (typeof getIsMiniWindow === 'function' ? getIsMiniWindow() : false) return;
    const win = typeof getMainWindow === 'function' ? getMainWindow() : null;
    if (!win || win.isDestroyed()) return;
    try {
      if (typeof win.isVisible === 'function' && !win.isVisible()) return;
      if (typeof win.isMinimized === 'function' && win.isMinimized()) return;
    } catch (_) {
      return;
    }

    const isMaximized = typeof win.isMaximized === 'function' ? win.isMaximized() : false;
    const isFullScreen = typeof win.isFullScreen === 'function' ? win.isFullScreen() : false;
    let bounds = null;

    if (isMaximized || isFullScreen) {
      if (typeof win.getNormalBounds === 'function') {
        const nb = win.getNormalBounds();
        if (nb && nb.width >= 960 && nb.height >= 600) {
          bounds = {
            x: nb.x || 0,
            y: nb.y || 0,
            width: nb.width,
            height: nb.height
          };
        }
      }
      if (!bounds) {
        const prior = readWindowState();
        if (prior && prior.bounds && prior.bounds.width >= 960 && prior.bounds.height >= 600) {
          bounds = prior.bounds;
        } else {
          bounds = getResponsiveWindowBounds();
        }
      }
    } else {
      bounds = typeof win.getBounds === 'function' ? win.getBounds() : null;
    }

    if (!bounds || bounds.width < 500 || bounds.height < 400) return;

    const payload = JSON.stringify({
      bounds,
      isMaximized,
      isFullScreen
    }, null, 2);

    if (useAsync && windowStatePath) {
      const tmp = `${windowStatePath}.${process.pid}.${++writeSeq}.tmp`;
      fs.promises.mkdir(path.dirname(windowStatePath), { recursive: true })
        .then(() => fs.promises.writeFile(tmp, payload, { encoding: 'utf8', mode: 0o600 }))
        .then(() => fs.promises.rename(tmp, windowStatePath))
        .catch(() => { fs.promises.unlink(tmp).catch(() => {}); });
      return;
    }

    try {
      if (windowStatePath) {
        fs.mkdirSync(path.dirname(windowStatePath), { recursive: true });
        const tmp = `${windowStatePath}.${process.pid}.${++writeSeq}.tmp`;
        fs.writeFileSync(tmp, payload, { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tmp, windowStatePath);
      }
    } catch (error) {
      console.warn('Failed to persist window state:', error);
    }
  }

  function persistWindowState() {
    if (_persistDebounceTimer) {
      clearTimeout(_persistDebounceTimer);
      _persistDebounceTimer = null;
    }
    _doPersistWindowState(false);
  }

  function schedulePersistWindowState(delayMs = 250) {
    if (_persistDebounceTimer) clearTimeout(_persistDebounceTimer);
    _persistDebounceTimer = setTimeout(() => {
      _persistDebounceTimer = null;
      _doPersistWindowState(true);
    }, delayMs);
  }

  return {
    readWindowState,
    clampBoundsToDisplay,
    getResponsiveWindowBounds,
    persistWindowState,
    schedulePersistWindowState
  };
}

module.exports = { setupStorageAndWindow };
