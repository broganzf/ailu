// Storage daemon and user settings bootstrap
(function initAiluDiskStorageDaemon() {
if (!window.electronAPI || typeof window.electronAPI.storageInitSync !== 'function') return;
const origGet = Storage.prototype.getItem;
const origSet = Storage.prototype.setItem;
const origRemove = Storage.prototype.removeItem;
const origClear = Storage.prototype.clear;
const origKey = Storage.prototype.key;

let diskMap = window.electronAPI.storageInitSync();
let migrated = false;

if (!diskMap || typeof diskMap !== 'object' || Object.keys(diskMap).length === 0) {
diskMap = {};
try {
const len = window.localStorage.length;
for (let i = 0; i < len; i++) {
const k = origKey.call(window.localStorage, i);
if (k) diskMap[k] = origGet.call(window.localStorage, k);
}
if (Object.keys(diskMap).length > 0) migrated = true;
} catch (_) {}
} else {
try {
const len = window.localStorage.length;
for (let i = 0; i < len; i++) {
const k = origKey.call(window.localStorage, i);
if (k && !Object.prototype.hasOwnProperty.call(diskMap, k)) {
diskMap[k] = origGet.call(window.localStorage, k);
migrated = true;
}
}
} catch (_) {}
}

try { origClear.call(window.localStorage); } catch (_) {}
window.__AILU_STORAGE_MAP__ = diskMap;

if (migrated) {
window.electronAPI.storageSaveSync(diskMap);
}

let flushTimer = null;
function flushAsync() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    window.electronAPI.storageSaveBatch(diskMap);
  }, 200);
}
window.addEventListener('beforeunload', () => {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
    try { window.electronAPI.storageSaveSync(diskMap); } catch (_) {}
  }
});

Storage.prototype.getItem = function(key) {
if (this === window.localStorage) {
const k = String(key);
return Object.prototype.hasOwnProperty.call(diskMap, k) ? diskMap[k] : null;
}
return origGet.call(this, key);
};

Storage.prototype.setItem = function(key, val) {
if (this === window.localStorage) {
const k = String(key);
const v = String(val);
if (diskMap[k] === v) return;
diskMap[k] = v;
flushAsync();
return;
}
origSet.call(this, key, val);
};

Storage.prototype.removeItem = function(key) {
if (this === window.localStorage) {
const k = String(key);
if (Object.prototype.hasOwnProperty.call(diskMap, k)) {
delete diskMap[k];
flushAsync();
}
return;
}
origRemove.call(this, key);
};

Storage.prototype.clear = function() {
if (this === window.localStorage) {
diskMap = {};
window.__AILU_STORAGE_MAP__ = diskMap;
flushAsync();
return;
}
origClear.call(this);
};

Storage.prototype.key = function(index) {
if (this === window.localStorage) {
const keys = Object.keys(diskMap);
return keys[index] !== undefined ? keys[index] : null;
}
return origKey.call(this, index);
};

try {
Object.defineProperty(Storage.prototype, 'length', {
configurable: true,
get: function() {
if (this === window.localStorage) return Object.keys(diskMap).length;
return 0;
}
});
} catch (_) {}

window.addEventListener('beforeunload', () => {
try { window.electronAPI.storageSaveSync(diskMap); } catch (_) {}
});
})();

const EXCLUDED_PERSONAL_KEYS = new Set([
  'devsize_favorites', 'devsize_history', 'devsize_playlists',
  'ailu_local_tracks', 'ailu_local_files', 'devsize_local_tracks', 'devsize_local_files',
  'ailu_saved_albums', 'ailu_search_history_v2', 'ailu_favorite_artists',
  'ailu_unfollowed_artists', 'ailu_artist_meta_cache', 'ailu_daily_mixes',
  'ailu_my_wave_cache', 'ailu_trending_cache', 'ailu_wave_skips',
  'ailu_failed_tracks', 'ailu_mix_feedback', 'ailu_pinned_tracks',
  'ailu_sidebar_pinned_tracks', 'ailu_pinned_playlists', 'ailu_user_nickname',
  'ailu_user_avatar', 'ailu_lastfm_sk', 'ailu_lastfm_user',
  'ailu_spotify_client_id', 'ailu_owner_profile_backup',
  'devsize_custom_presets', 'ailu_track_trims', 'ailu_queue_state',
  'ailu_track_art', 'ailu_welcome_bg', 'ailu_track_renames',
  'ailu_last_playback_state', 'ailu_sidebar_library_tracks',
  'ailu_blocked_tracks', 'ailu_top_moments', 'ailu_blocked_audio_sources',
  'ailu_lottie_lib_cache'
]);

function getDefaultsJsonSync() {
  const paths = ['./defaults.json', 'defaults.json', '../../src/renderer/defaults.json'];
  for (const p of paths) {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', p, false);
      xhr.send(null);
      if ((xhr.status === 200 || xhr.status === 0) && xhr.responseText && xhr.responseText.trim().startsWith('{')) {
        return JSON.parse(xhr.responseText);
      }
    } catch (_) {}
  }
  return null;
}

try {
  if (localStorage.getItem('ailu_user_initialized_v1') !== '1') {
    const defs = getDefaultsJsonSync();
    if (defs && typeof defs === 'object') {
      for (const [k, v] of Object.entries(defs)) {
        if (EXCLUDED_PERSONAL_KEYS.has(k)) continue;
        if (localStorage.getItem(k) === null) {
          localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }
      }
    }
    localStorage.setItem('ailu_user_initialized_v1', '1');
  }
} catch (_) {}

if (localStorage.getItem('ailu_flat_prog_default_v1') !== '1') {
  localStorage.setItem('ailu_flat_prog_default_v1', '1');
  localStorage.setItem('ailu_wavy_progress', 'false');
  localStorage.setItem('ailu_progress_knob', 'false');
}

(() => {
  let lastErrLogReset = Date.now();
  let errLogCount = 0;
  function reportError(level, message, stack) {
    if (!window.electronAPI || typeof window.electronAPI.logError !== 'function') return;
    const now = Date.now();
    if (now - lastErrLogReset > 60000) {
      lastErrLogReset = now;
      errLogCount = 0;
    }
    if (errLogCount < 20) {
      errLogCount++;
      window.electronAPI.logError(level, message, stack);
    }
  }
  window.__ailuLogError = reportError;
  window.addEventListener('error', (e) => {
    const msg = e.message || '';
    if (!msg || /ResizeObserver loop|\[object ErrorEvent\]/i.test(msg)) return;
    reportError('ERROR', msg, e.error ? e.error.stack : null);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason;
    const msg = (reason && reason.message) ? reason.message : String(reason);
    const stack = (reason && reason.stack) ? reason.stack : null;
    reportError('ERROR', msg, stack);
  });
})();

