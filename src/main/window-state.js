const { app, screen, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

function setupStorageAndWindow({
  DATA_DIR,
  getMainWindow,
  windowStatePath = path.join(app.getPath('userData'), 'window-state.json'),
  CACHE_FILE = path.join(app.getPath('userData'), 'cache.json'),
  PRIMARY_STORAGE_FILE = path.join(__dirname, '../storage.json'),
  FALLBACK_STORAGE_FILE = path.join(app.getPath('userData'), 'storage.json'),
  getIsMiniWindow = () => false
} = {}) {
  function getActiveStorageFile() {
    if (process.platform === 'darwin' || app.isPackaged) {
      return FALLBACK_STORAGE_FILE;
    }
    try {
      fs.accessSync(path.dirname(PRIMARY_STORAGE_FILE), fs.constants.W_OK);
      return PRIMARY_STORAGE_FILE;
    } catch (_) {
      return FALLBACK_STORAGE_FILE;
    }
  }

  function readStorageDiskSync() {
    try {
      const file = getActiveStorageFile();
      if (fs.existsSync(file)) {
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

  function writeStorageDiskSync(data) {
    if (!data || typeof data !== 'object') return;
    try {
      const file = getActiveStorageFile();
      const tmpFile = file + '.tmp';
      try {
        fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
        fs.renameSync(tmpFile, file);
      } catch (_) {
        try {
          fs.writeFileSync(FALLBACK_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
        } catch (_) {}
      }
    } catch (e) {
      console.warn('[ailu] writeStorageDiskSync error:', e.message);
    }
  }

  let storageFlushTimer = null;
  let latestStorageSnapshot = null;
  let storageDirty = false;

  ipcMain.on('storage-get-all-sync', (event) => {
    try {
      event.returnValue = latestStorageSnapshot || readStorageDiskSync() || {};
    } catch (e) {
      console.warn('[ailu] storage-get-all-sync error:', e);
      event.returnValue = latestStorageSnapshot || {};
    }
  });

  ipcMain.on('storage-save-batch', (event, data) => {
    if (!data || typeof data !== 'object') return;
    latestStorageSnapshot = data;
    storageDirty = true;
    if (storageFlushTimer) clearTimeout(storageFlushTimer);
    storageFlushTimer = setTimeout(() => {
      storageFlushTimer = null;
      storageDirty = false;
      writeStorageDiskSync(latestStorageSnapshot);
    }, 250);
  });

  ipcMain.on('storage-save-sync', (event, data) => {
    if (data && typeof data === 'object') {
      if (storageFlushTimer) { clearTimeout(storageFlushTimer); storageFlushTimer = null; }
      latestStorageSnapshot = data;
      storageDirty = false;
      writeStorageDiskSync(latestStorageSnapshot);
    }
    event.returnValue = true;
  });

  app.on('before-quit', () => {
    if (storageFlushTimer) {
      clearTimeout(storageFlushTimer);
      storageFlushTimer = null;
    }
    if (storageDirty && latestStorageSnapshot) {
      storageDirty = false;
      writeStorageDiskSync(latestStorageSnapshot);
    }
  });

  ipcMain.handle('cache-read', async () => {
    try {
      if (fs.existsSync(CACHE_FILE)) {
        return JSON.parse(await fs.promises.readFile(CACHE_FILE, 'utf8'));
      }
    } catch (_) {}
    return null;
  });

  ipcMain.on('cache-write', (event, data) => {
    if (!data || typeof data !== 'object') return;
    const tmp = CACHE_FILE + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
      fs.renameSync(tmp, CACHE_FILE);
    } catch (_) {
      try { fs.unlinkSync(tmp); } catch (_) {}
    }
  });

  app.on('before-quit', () => {
    if (storageFlushTimer) {
      clearTimeout(storageFlushTimer);
      storageFlushTimer = null;
      if (latestStorageSnapshot) writeStorageDiskSync(latestStorageSnapshot);
    }
  });

  function readWindowState() {
    try {
      const raw = fs.readFileSync(windowStatePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch (error) {
      return null;
    }
  }

  function clampBoundsToDisplay(bounds) {
    const primaryDisplay = screen.getPrimaryDisplay();
    const primaryWorkArea = primaryDisplay.workArea;
    const scaleFactor = primaryDisplay.scaleFactor;

    const sourceBounds = bounds && Number.isFinite(bounds.width) && Number.isFinite(bounds.height)
    ? { ...bounds }
    : {};

    const minW = 800;
    const minH = 540;

    const width = Math.max(minW, Math.min(sourceBounds.width || 0, primaryWorkArea.width));
    const height = Math.max(minH, Math.min(sourceBounds.height || 0, primaryWorkArea.height));

    const display = screen.getDisplayMatching({
      x: sourceBounds.x ?? primaryWorkArea.x,
      y: sourceBounds.y ?? primaryWorkArea.y,
      width,
      height
    }) || primaryDisplay;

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

  function getResponsiveWindowBounds() {
    const { workArea } = screen.getPrimaryDisplay();
    const persisted = readWindowState();
    const responsiveBounds = {
      width: Math.round(workArea.width * 0.82),
      height: Math.round(workArea.height * 0.86),
      x: workArea.x + Math.round(workArea.width * 0.09),
      y: workArea.y + Math.round(workArea.height * 0.07)
    };
    const merged = {
      ...responsiveBounds,
      ...(persisted && persisted.bounds ? persisted.bounds : {})
    };
    return clampBoundsToDisplay(merged);
  }

  function persistWindowState() {
    if (typeof getIsMiniWindow === 'function' ? getIsMiniWindow() : false) return;
    const win = typeof getMainWindow === 'function' ? getMainWindow() : null;
    if (!win || win.isDestroyed()) return;
    const isMaximized = win.isMaximized();
    const isFullScreen = win.isFullScreen();
    const bounds = isMaximized || isFullScreen ? win.getNormalBounds() : win.getBounds();
    try {
      fs.mkdirSync(path.dirname(windowStatePath), { recursive: true });
      fs.writeFileSync(windowStatePath, JSON.stringify({
        bounds,
        isMaximized,
        isFullScreen
      }, null, 2));
    } catch (error) {
      console.warn('Failed to persist window state:', error);
    }
  }

  
  return {
    readWindowState,
    clampBoundsToDisplay,
    getResponsiveWindowBounds,
    persistWindowState
  };
}

module.exports = { setupStorageAndWindow };
