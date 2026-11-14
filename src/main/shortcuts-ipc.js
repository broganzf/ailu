const { BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');

function registerShortcutsAndMiniWindow({ getMainWindow, getMiniWindow, setMiniWindow, safeSend, getGlobalShortcutsEnabled }) {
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
              if ((typeof getMainWindow === "function" ? getMainWindow() : null) && !(typeof getMainWindow === "function" ? getMainWindow() : null).isDestroyed()) (typeof getMainWindow === "function" ? getMainWindow() : null).webContents.send('media-control', action);
            });
          } catch (e) {}
        }
      }

      let preMiniLyricsH = null;
      ipcMain.removeHandler('toggle-mini-window');
      ipcMain.handle('toggle-mini-window', () => {
        if (!(typeof getMainWindow === "function" ? getMainWindow() : null) || (typeof getMainWindow === "function" ? getMainWindow() : null).isDestroyed()) return false;
        if (!isMiniWindow) {
          isMiniWindow = true;
          preMiniBounds = (typeof getMainWindow === "function" ? getMainWindow() : null).isMaximized() ? (typeof getMainWindow === "function" ? getMainWindow() : null).getNormalBounds() : (typeof getMainWindow === "function" ? getMainWindow() : null).getBounds();
          if ((typeof getMainWindow === "function" ? getMainWindow() : null).isMaximized()) (typeof getMainWindow === "function" ? getMainWindow() : null).unmaximize();
          (typeof getMainWindow === "function" ? getMainWindow() : null).setMinimumSize(280, 115);
          (typeof getMainWindow === "function" ? getMainWindow() : null).setSize(380, 160);
          (typeof getMainWindow === "function" ? getMainWindow() : null).setAlwaysOnTop(true);
          syncWindowButtons();
          return true;
        } else {
          isMiniWindow = false;
          preMiniLyricsH = null;
          (typeof getMainWindow === "function" ? getMainWindow() : null).setAlwaysOnTop(false);
          syncWindowButtons();
          (typeof getMainWindow === "function" ? getMainWindow() : null).setMinimumSize(800, 540);
          if (preMiniBounds) {
            (typeof getMainWindow === "function" ? getMainWindow() : null).setBounds(clampBoundsToDisplay(preMiniBounds));
          } else {
            (typeof getMainWindow === "function" ? getMainWindow() : null).setSize(1000, 700);
          }
          return false;
        }
      });

      ipcMain.removeHandler('set-mini-lyrics');
      ipcMain.handle('set-mini-lyrics', (e, enabled) => {
        if (!(typeof getMainWindow === "function" ? getMainWindow() : null) || (typeof getMainWindow === "function" ? getMainWindow() : null).isDestroyed() || !isMiniWindow) return false;
        const bounds = (typeof getMainWindow === "function" ? getMainWindow() : null).getBounds();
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
