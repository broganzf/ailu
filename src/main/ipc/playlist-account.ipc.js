const { BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const SENSITIVE_EXPORT_KEYS = ['ailu_lastfm_sk', 'ailu_lastfm_apisecret'];
const DANGEROUS_IMPORT_KEYS = ['ailu_proxy_enabled', 'ailu_proxy_list', 'ailu_custom_proxy'];

function registerPlaylistAccountIPC({ getMainWindow, encryptAccount, decryptAccount }) {
  ipcMain.handle('save-playlists-json', async (event, payload) => {
    try {
      if (!payload || typeof payload.content !== 'string') {
        return { success: false, error: 'Invalid playlist content' };
      }
      const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === 'function' ? getMainWindow() : null);
      const defaultName = path.basename(String(payload.defaultName || 'playlists.json'));
      const r = await dialog.showSaveDialog(win, {
        title: 'Export playlists as JSON',
        defaultPath: defaultName,
        filters: [{ name: 'JSON', extensions: ['json'] }]
      });
      if (r.canceled || !r.filePath) return { canceled: true };
      await fs.promises.writeFile(r.filePath, payload.content, 'utf8');
      return { success: true, filePath: r.filePath };
    } catch (err) {
      return { success: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('account-export', async (event, payload, passphrase) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === 'function' ? getMainWindow() : null);
      const r = await dialog.showSaveDialog(win, {
        title: 'Export Ailu account',
        defaultPath: 'ailu-account.ailuacc',
        filters: [{ name: 'Ailu Account (.ailuacc)', extensions: ['ailuacc'] }]
      });
      if (r.canceled || !r.filePath) return { canceled: true };

      const rawPayload = payload && typeof payload === 'object' ? { ...payload } : {};
      const effectivePassphrase = typeof passphrase === 'string' && passphrase
        ? passphrase
        : (typeof rawPayload.__passphrase === 'string' ? rawPayload.__passphrase : '');
      const includeSecrets = !!rawPayload.__includeSecrets;
      delete rawPayload.__passphrase;
      delete rawPayload.__includeSecrets;

      if (!includeSecrets && rawPayload.localStorage && typeof rawPayload.localStorage === 'object') {
        rawPayload.localStorage = { ...rawPayload.localStorage };
        for (const k of SENSITIVE_EXPORT_KEYS) {
          delete rawPayload.localStorage[k];
        }
      }

      const buffer = encryptAccount(rawPayload, effectivePassphrase);
      await fs.promises.writeFile(r.filePath, buffer, { mode: 0o600 });
      return { success: true, filePath: r.filePath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('account-import', async (event, passphrase) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === 'function' ? getMainWindow() : null);
      const r = await dialog.showOpenDialog(win, {
        title: 'Import Ailu account',
        properties: ['openFile'],
        filters: [{ name: 'Ailu Account (.ailuacc)', extensions: ['ailuacc'] }]
      });
      if (r.canceled || !r.filePaths || !r.filePaths.length) return { canceled: true };
      const buffer = await fs.promises.readFile(r.filePaths[0]);
      const data = decryptAccount(buffer, typeof passphrase === 'string' ? passphrase : '');
      if (data && data.localStorage && typeof data.localStorage === 'object') {
        for (const k of DANGEROUS_IMPORT_KEYS) {
          delete data.localStorage[k];
        }
      }
      return { success: true, data, filePath: r.filePaths[0] };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('show-playlist-context-menu', async (event, playlistId, options = {}) => {
    const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === 'function' ? getMainWindow() : null);
    const currentSort = (options && options.currentSort) || (typeof playlistId === 'object' && playlistId ? playlistId.currentSort : '') || 'manual';
    return new Promise((resolve) => {
      const menu = Menu.buildFromTemplate([
        {
          label: 'Sort',
          submenu: [
            {
              label: 'Manual order',
              type: 'radio',
              checked: currentSort === 'manual',
              click: () => resolve('sort-manual')
            },
            {
              label: 'Date added (newest)',
              type: 'radio',
              checked: currentSort === 'added-desc',
              click: () => resolve('sort-added-desc')
            },
            {
              label: 'Date added (oldest)',
              type: 'radio',
              checked: currentSort === 'added-asc',
              click: () => resolve('sort-added-asc')
            }
          ]
        },
        { type: 'separator' },
        {
          label: 'Download all',
          click: () => resolve('download')
        },
        {
          label: 'Export as JSON',
          click: () => resolve('export')
        },
        { type: 'separator' },
        {
          label: 'Delete playlist',
          click: () => resolve('delete')
        }
      ]);
      menu.popup({
        window: win,
        callback: () => resolve(null)
      });
    });
  });
}

module.exports = { registerPlaylistAccountIPC };
