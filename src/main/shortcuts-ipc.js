const { BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');

function registerShortcutsAndMiniWindow({
  getMainWindow,
  getMiniWindow,
  setMiniWindow,
  safeSend,
  getGlobalShortcutsEnabled,
  GLOBAL_SHORTCUTS = {
    'CommandOrControl+Shift+Space': 'play-pause',
    'CommandOrControl+Shift+Right': 'next',
    'CommandOrControl+Shift+Left': 'prev',
    'CommandOrControl+Shift+Up': 'seek-forward',
    'CommandOrControl+Shift+Down': 'seek-back'
  },
  syncWindowButtons = () => {},
  clampBoundsToDisplay = (b) => b,
  getIsMiniWindow = () => false,
  setIsMiniWindow = () => {}
}) {
      function syncGlobalShortcuts() {
        const legacy = [
          'CommandOrControl+Alt+Shift+Right',
          'CommandOrControl+Alt+Shift+Left',
          'CommandOrControl+Alt+Shift+Up',
          'CommandOrControl+Alt+Shift+Down'
        ];
        for (const k of [...Object.keys(GLOBAL_SHORTCUTS), ...legacy]) {
          try { globalShortcut.unregister(k); } catch (e) {}
        }
        if (!(typeof getGlobalShortcutsEnabled === "function" ? getGlobalShortcutsEnabled() : false)) return;
        for (const [accel, action] of Object.entries(GLOBAL_SHORTCUTS)) {
          try {
            globalShortcut.register(accel, () => {
              const win = typeof getMainWindow === "function" ? getMainWindow() : null;
              if (win && !win.isDestroyed()) win.webContents.send('media-control', action);
            });
          } catch (e) {}
        }
      }

      let preMiniBounds = null;
      let preMiniLyricsH = null;
      ipcMain.removeHandler('toggle-mini-window');
      ipcMain.handle('toggle-mini-window', () => {
        const win = typeof getMainWindow === "function" ? getMainWindow() : null;
        if (!win || win.isDestroyed()) return false;
        if (!getIsMiniWindow()) {
          setIsMiniWindow(true);
          preMiniBounds = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
          if (win.isMaximized()) win.unmaximize();
          win.setMinimumSize(280, 115);
          win.setSize(380, 160);
          win.setAlwaysOnTop(true);
          syncWindowButtons();
          return true;
        } else {
          setIsMiniWindow(false);
          preMiniLyricsH = null;
          win.setAlwaysOnTop(false);
          syncWindowButtons();
          win.setMinimumSize(800, 540);
          if (preMiniBounds) {
            win.setBounds(clampBoundsToDisplay(preMiniBounds));
          } else {
            win.setSize(1000, 700);
          }
          return false;
        }
      });

      ipcMain.removeHandler('set-mini-lyrics');
      ipcMain.handle('set-mini-lyrics', (e, enabled) => {
        const win = typeof getMainWindow === "function" ? getMainWindow() : null;
        if (!win || win.isDestroyed() || !getIsMiniWindow()) return false;
        const bounds = win.getBounds();
        const display = screen.getDisplayMatching(bounds);
        const maxH = Math.floor(display.workArea.height * 0.9);
        if (enabled) {
          if (!preMiniLyricsH) preMiniLyricsH = bounds.height;
          (typeof getMainWindow === "function" ? getMainWindow() : null).setMinimumSize(320, 240);
          const targetH = Math.min(Math.max(bounds.height, 360), maxH);
          if (bounds.y + targetH > display.workArea.y + display.workArea.height) {
            const newY = Math.max(display.workArea.y, display.workArea.y + display.workArea.height - targetH);
            (typeof getMainWindow === "function" ? getMainWindow() : null).setBounds({ x: bounds.x, y: newY, width: bounds.width, height: targetH });
          } else {
            (typeof getMainWindow === "function" ? getMainWindow() : null).setSize(bounds.width, targetH);
          }
        } else {
          (typeof getMainWindow === "function" ? getMainWindow() : null).setMinimumSize(320, 140);
          const targetH = preMiniLyricsH || 160;
          (typeof getMainWindow === "function" ? getMainWindow() : null).setSize(bounds.width, targetH);
          preMiniLyricsH = null;
        }
        return true;
      });


  return {
    syncGlobalShortcuts
  };
}

module.exports = { registerShortcutsAndMiniWindow };
