'use strict';

const HomeCache = {
  store: {},
  async init() {
    try {
      if (window.electronAPI && window.electronAPI.readCacheFile) {
        const disk = await window.electronAPI.readCacheFile();
        if (disk && typeof disk === 'object') this.store = disk;
      }
    } catch (_) {}
  },
  get(key, maxAgeMs = 12 * 3600 * 1000) {
    const item = this.store[key];
    if (!item || !item.ts || !item.data) return null;
    if (Date.now() - item.ts > maxAgeMs) return null;
    return item.data;
  },
  set(key, data) {
    this.store[key] = { ts: Date.now(), data };
    try {
      if (window.electronAPI && window.electronAPI.writeCacheFile) {
        window.electronAPI.writeCacheFile(this.store);
      }
    } catch (_) {}
  }
};

window.HomeCache = HomeCache;
