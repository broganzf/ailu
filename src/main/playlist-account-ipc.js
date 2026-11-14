const { BrowserWindow, Menu, dialog, ipcMain, app } = require('electron');
const path = require('path');
const fs = require('fs');

function registerPlaylistAccountIPC({ getMainWindow, encryptAccount, decryptAccount }) {
      ipcMain.handle('save-playlists-json', async (event, payload) => {
        const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === "function" ? getMainWindow() : null);
        const defaultName = payload && payload.defaultName ? payload.defaultName : 'playlists.json';
        const content = payload && payload.content ? payload.content : '';
        const r = await dialog.showSaveDialog(win, {
          title: 'Export playlists as JSON',
          defaultPath: defaultName,
          filters: [{ name: 'JSON', extensions: ['json'] }]
        });
        if (r.canceled || !r.filePath) return { canceled: true };
        await fs.promises.writeFile(r.filePath, content, 'utf8');
        return { success: true, filePath: r.filePath };
      });

      ipcMain.handle('account-export', async (event, payload) => {
        try {
          const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === "function" ? getMainWindow() : null);
          const r = await dialog.showSaveDialog(win, {
            title: 'Export Ailu account',
            defaultPath: 'ailu-account.ailuacc',
            filters: [{ name: 'Ailu Account (.ailuacc)', extensions: ['ailuacc', 'rfacc'] }]
          });
          if (r.canceled || !r.filePath) return { canceled: true };
          const buffer = encryptAccount(payload || {});
          await fs.promises.writeFile(r.filePath, buffer);
          return { success: true, filePath: r.filePath };
        } catch (err) {
          return { success: false, error: err.message };
        }
      });

      ipcMain.handle('account-import', async (event) => {
        try {
          const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === "function" ? getMainWindow() : null);
          const r = await dialog.showOpenDialog(win, {
            title: 'Import Ailu account',
            properties: ['openFile'],
            filters: [{ name: 'Ailu Account (.ailuacc)', extensions: ['ailuacc', 'rfacc'] }]
          });
          if (r.canceled || !r.filePaths || !r.filePaths.length) return { canceled: true };
          const buffer = await fs.promises.readFile(r.filePaths[0]);
          const data = decryptAccount(buffer);
          return { success: true, data, filePath: r.filePaths[0] };
        } catch (err) {
          return { success: false, error: err.message };
        }
      });

      ipcMain.handle('show-playlist-context-menu', async (event, playlistId, options = {}) => {
        const win = BrowserWindow.fromWebContents(event.sender) || (typeof getMainWindow === "function" ? getMainWindow() : null);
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
