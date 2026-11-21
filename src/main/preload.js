const { contextBridge, ipcRenderer, webFrame } = require('electron');

function bindIpcListener(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => {
    try {
      ipcRenderer.removeListener(channel, listener);
    } catch (_) {}
  };
}

const resolvedServerToken = (() => {
  const arg = process.argv.find((a) => a.startsWith('--ailu-token='));
  if (arg) {
    const val = arg.slice('--ailu-token='.length);
    if (val) return val;
  }
  try {
    const syncToken = ipcRenderer.sendSync('get-server-token-sync');
    if (typeof syncToken === 'string' && syncToken) return syncToken;
  } catch (_) {}
  return '';
})();

const isPerfMode = process.argv.includes('--ailu-perf=1');

contextBridge.exposeInMainWorld('electronAPI', {
  serverToken: resolvedServerToken,
  perfEnabled: isPerfMode,
  getPerfSnapshot: isPerfMode ? () => ipcRenderer.invoke('ailu-perf-snapshot') : undefined,
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  maximizeWindow: () => ipcRenderer.send('window-maximize'),
  closeWindow: () => ipcRenderer.send('window-close'),
  getServerPort: () => ipcRenderer.invoke('get-server-port'),
  setAppProxy: (proxyUrl) => ipcRenderer.invoke('set-app-proxy', proxyUrl),
  getGpuCompositing: () => ipcRenderer.invoke('get-gpu-compositing'),
  pickMedia: () => ipcRenderer.invoke('pick-media'),
  importAudioFiles: () => ipcRenderer.invoke('import-audio-files'),
  pickLocalFiles: () => ipcRenderer.invoke('pick-local-files'),
  pickLocalFolder: () => ipcRenderer.invoke('pick-local-folder'),
  detectLocalMusic: () => ipcRenderer.invoke('detect-local-music'),
  scanDefaultMusicDir: () => ipcRenderer.invoke('scan-default-music-dir'),
  rescanLocalMetadata: (paths) => ipcRenderer.invoke('rescan-local-metadata', paths),
  onWindowVisibility: (callback) => bindIpcListener('window-visibility', callback),
  onMemoryTrim: (callback) => bindIpcListener('memory-trim', callback),
  setZoomFactor: (factor) => {
    try {
      webFrame.setZoomFactor(factor);
    } catch (e) {}
  },
  getZoomFactor: () => {
    try {
      return webFrame.getZoomFactor();
    } catch (e) {
      return 1.0;
    }
  },
  clearWebFrameCache: () => {
    try {
      webFrame.clearCache();
    } catch (_) {}
  },

  discordRpcUpdate: (trackInfo) => ipcRenderer.send('discord-rpc-update', trackInfo),
  discordRpcClear: () => ipcRenderer.send('discord-rpc-clear'),
  discordRpcSetEnabled: (enabled) => ipcRenderer.send('discord-rpc-set-enabled', enabled),
  discordRpcGetEnabled: () => ipcRenderer.invoke('discord-rpc-get-enabled'),
  discordRpcGetConnected: () => ipcRenderer.invoke('discord-rpc-get-connected'),
  discordRpcReconnect: () => ipcRenderer.invoke('discord-rpc-reconnect'),
  getCacheSize: () => ipcRenderer.invoke('get-cache-size'),
  clearCache: () => ipcRenderer.invoke('clear-cache'),
  getDataDir: () => ipcRenderer.invoke('get-data-dir'),
  pickDataDir: () => ipcRenderer.invoke('pick-data-dir'),
  setDataDir: (dir, move) => ipcRenderer.invoke('set-data-dir', { dir, move }),
  getDownloadDir: () => ipcRenderer.invoke('get-download-dir'),
  pickDownloadDir: () => ipcRenderer.invoke('pick-download-dir'),
  setDownloadDir: (dir) => ipcRenderer.invoke('set-download-dir', { dir }),
  resetDownloadDir: () => ipcRenderer.invoke('set-download-dir', { reset: true }),
  restartApp: () => ipcRenderer.send('restart-app'),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  checkForUpdates: () => ipcRenderer.invoke('update-check'),
  updateAction: (action) => ipcRenderer.send('update-action', action),
  installUpdateNow: () => {
    try { ipcRenderer.send('install-update-now'); } catch (_) {}
    try { ipcRenderer.send('update-action', 'now'); } catch (_) {}
  },
  onUpdateAvailable: (cb) => bindIpcListener('update-available', cb),
  onUpdateDownloaded: (cb) => bindIpcListener('update-downloaded', cb),
  onUpdateProgress: (cb) => bindIpcListener('update-progress', cb),
  onUpdateReady: (cb) => bindIpcListener('update-ready', cb),
  onUpdateError: (cb) => bindIpcListener('update-error', cb),
  onUpdateNotAvailable: (cb) => bindIpcListener('update-not-available', cb),
  onUpdateStatus: (cb) => bindIpcListener('update-status', cb),
  onLyricsUpdate: (cb) => bindIpcListener('lyrics-update', cb),
  onStartupDeepLink: (cb) => bindIpcListener('deep-link', cb),
  onThemeChanged: (cb) => bindIpcListener('theme-changed', cb),
  onPluginChanged: (cb) => bindIpcListener('plugin-changed', cb),
  onGlobalShortcut: (cb) => bindIpcListener('media-control', cb),
  setTrayOnClose: (enabled) => ipcRenderer.send('set-tray-on-close', enabled),
  getMultiInstance: () => ipcRenderer.invoke('get-multi-instance'),
  setMultiInstance: (v) => ipcRenderer.send('set-multi-instance', v),
  getSmoothWheelScrolling: () => ipcRenderer.invoke('get-smooth-wheel-scrolling'),
  setSmoothWheelScrolling: (v) => ipcRenderer.send('set-smooth-wheel-scrolling', !!v),
  getGlobalShortcuts: () => ipcRenderer.invoke('get-global-shortcuts'),
  setGlobalShortcuts: (v) => ipcRenderer.send('set-global-shortcuts', v),
  onMediaCommand: (cb) => bindIpcListener('media-command', cb),
  onMediaControl: (cb) => bindIpcListener('media-control', cb),
  toggleMiniWindow: () => ipcRenderer.invoke('toggle-mini-window'),
  setMiniLyrics: (enabled) => ipcRenderer.invoke('set-mini-lyrics', enabled),
  isWindows: process.platform === 'win32',
  platform: process.platform,
  setWindowButtonsVisible: (visible) => ipcRenderer.send('set-window-buttons-visible', visible),
  setMediaKeys: (v) => ipcRenderer.send('set-media-keys', v),
  mediaKeysActive: () => ipcRenderer.send('media-keys-active'),
  welcomeFinish: (detail) => ipcRenderer.send('welcome-finish', detail),
  consumeWelcomeResult: () => ipcRenderer.invoke('consume-welcome-result'),
  reopenWelcome: () => ipcRenderer.send('reopen-welcome'),
  onWelcomeResult: (cb) => bindIpcListener('welcome-result', cb),
  getLauncherInfo: () => ipcRenderer.invoke('launcher-info'),
  installLauncher: () => ipcRenderer.invoke('install-launcher'),
  listThemes: () => ipcRenderer.invoke('themes-list'),
  importThemes: () => ipcRenderer.invoke('themes-import'),
  setThemeEnabled: (id, on) => ipcRenderer.send('themes-set-enabled', id, on),
  disableAllThemes: () => ipcRenderer.send('themes-disable-all'),
  removeTheme: (id) => ipcRenderer.send('themes-remove', id),
  listPlugins: () => ipcRenderer.invoke('plugins-list'),
  setPluginEnabled: (file, on) => ipcRenderer.send('plugins-set-enabled', file, on),
  disableAllPlugins: () => ipcRenderer.send('plugins-disable-all'),
  openPluginsFolder: () => ipcRenderer.send('plugins-open-folder'),
  removePlugin: (file) => ipcRenderer.send('plugins-remove', file),
  importPlugins: () => ipcRenderer.invoke('plugins-import'),
  getAppCss: () => ipcRenderer.invoke('read-app-css'),
  openExternal: (u) => ipcRenderer.send('open-external', u),
  logError: (level, message, stack) => ipcRenderer.send('log-error', { level, message, stack }),
  openLogsFolder: () => ipcRenderer.send('open-logs-folder'),
  getDiagnostics: () => ipcRenderer.invoke('get-diagnostics'),
  getAudioOutputInfo: () => ipcRenderer.invoke('get-audio-output-info'),
  googleLogin: () => ipcRenderer.invoke('google-login'),
  googleLogout: () => ipcRenderer.invoke('google-logout'),
  googleAuthStatus: () => ipcRenderer.invoke('google-auth-status'),
  googleAccountInfo: () => ipcRenderer.invoke('google-account-info'),
  googleImportLibrary: (opts) => ipcRenderer.invoke('google-import-library', opts),
  youtubePlaybackLogin: () => ipcRenderer.invoke('youtube-playback-login'),
  youtubePlaybackLogout: () => ipcRenderer.invoke('youtube-playback-logout'),
  youtubePlaybackStatus: () => ipcRenderer.invoke('youtube-playback-status'),
  onYoutubePlaybackAuth: (callback) => bindIpcListener('youtube-playback-auth', callback),
  spotifyWebLogin: () => ipcRenderer.invoke('spotify-web-login'),
  spotifyWebRefresh: () => ipcRenderer.invoke('spotify-web-refresh'),
  spotifyWebLogout: () => ipcRenderer.invoke('spotify-web-logout'),
  onSpotifyWebAuth: (callback) => bindIpcListener('spotify-web-auth', callback),
  savePlaylistsJson: (payload) => ipcRenderer.invoke('save-playlists-json', payload),
  showPlaylistContextMenu: (playlistId, options) => ipcRenderer.invoke('show-playlist-context-menu', playlistId, options),
  accountExport: (payload, passphrase) => ipcRenderer.invoke('account-export', payload, passphrase),
  accountImport: (passphrase) => ipcRenderer.invoke('account-import', passphrase),
  storageInitSync: () => ipcRenderer.sendSync('storage-get-all-sync'),
  storageSaveBatch: (data) => ipcRenderer.send('storage-save-batch', data),
  storageSavePatch: (patch) => ipcRenderer.send('storage-save-patch', patch),
  storageSaveSync: (data) => ipcRenderer.sendSync('storage-save-sync', data),
  readCacheFile: () => ipcRenderer.invoke('cache-read'),
  writeCacheFile: (data) => ipcRenderer.send('cache-write', data),
  onDeepLink: (callback) => bindIpcListener('deep-link', callback),
});
