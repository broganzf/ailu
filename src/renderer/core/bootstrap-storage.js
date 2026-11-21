// Storage daemon and user settings bootstrap
(function initAiluDiskStorageDaemon() {
if (!window.electronAPI || typeof window.electronAPI.storageInitSync !== 'function') return;
const origGet = Storage.prototype.getItem;
const origSet = Storage.prototype.setItem;
const origRemove = Storage.prototype.removeItem;
const origClear = Storage.prototype.clear;
const origKey = Storage.prototype.key;
const origLengthGetter = Object.getOwnPropertyDescriptor(Storage.prototype, 'length')?.get;

const ONBOARDING_OVERRIDE_KEYS = new Set([
  'ailu_welcome_done',
  'ailu_ui_lang',
  'ailu_discord_rpc',
  'ailu_Dynamic_theme',
  'ailu_lyrics_glow',
  'ailu_minimize_to_tray',
  'ailu_welcome_theme',
  'ailu_welcome_bg',
  'ailu_show_local',
  'ailu_custom_bg_enabled',
  'ailu_no_hand_cursor',
  'ailu_perf_mode'
]);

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
if (k && (!Object.prototype.hasOwnProperty.call(diskMap, k) || ONBOARDING_OVERRIDE_KEYS.has(k))) {
const v = origGet.call(window.localStorage, k);
if (diskMap[k] !== v) {
diskMap[k] = v;
migrated = true;
}
}
}
} catch (_) {}
}

const KEY_PAIR_MAP = {
  devsize_favorites: 'ailu_favorites',
  devsize_history: 'ailu_history',
  devsize_playlists: 'ailu_playlists',
  devsize_local_tracks: 'ailu_local_tracks',
  devsize_local_files: 'ailu_local_files',
  devsize_custom_presets: 'ailu_custom_presets',
  devsize_discord_rpc: 'ailu_discord_rpc',
  devsize_ui_scale: 'ailu_ui_scale',
  devsize_vfx: 'ailu_vfx'
};
const KEY_ALIAS_LOOKUP = {};
for (const [k, v] of Object.entries(KEY_PAIR_MAP)) {
  KEY_ALIAS_LOOKUP[k] = v;
  KEY_ALIAS_LOOKUP[v] = k;
}

for (const [legacyKey, newKey] of Object.entries(KEY_PAIR_MAP)) {
  if (diskMap[legacyKey] !== undefined) {
    if (diskMap[newKey] === undefined) {
      diskMap[newKey] = diskMap[legacyKey];
    }
    delete diskMap[legacyKey];
    migrated = true;
  }
}

// Clean up dead lottie cache from storage map
if (diskMap.ailu_lottie_lib_cache) { delete diskMap.ailu_lottie_lib_cache; migrated = true; }

try { origClear.call(window.localStorage); } catch (_) {}
window.__AILU_STORAGE_MAP__ = diskMap;

if (migrated) {
window.electronAPI.storageSaveBatch(diskMap);
}

let flushTimer = null;
let pendingSet = {};
let pendingDel = new Set();
let pendingCleared = false;

function notifyStorageKeyChanged(k) {
  try {
    if (typeof window.__ailuOnStorageKeyWrite === 'function') {
      window.__ailuOnStorageKeyWrite(k);
    }
  } catch (_) {}
}

function flushAsync() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const setObj = pendingSet;
    const delArr = Array.from(pendingDel);
    const wasCleared = pendingCleared;
    pendingSet = {};
    pendingDel = new Set();
    pendingCleared = false;
    if (typeof window.electronAPI.storageSavePatch === 'function') {
      window.electronAPI.storageSavePatch({ set: setObj, del: delArr, clear: wasCleared });
    } else {
      window.electronAPI.storageSaveBatch(diskMap);
    }
  }, 200);
}
window.flushAsync = flushAsync;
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
if (Object.prototype.hasOwnProperty.call(diskMap, k)) return diskMap[k];
const alias = KEY_ALIAS_LOOKUP[k];
if (alias && Object.prototype.hasOwnProperty.call(diskMap, alias)) return diskMap[alias];
return null;
}
return origGet.call(this, key);
};

Storage.prototype.setItem = function(key, val) {
if (this === window.localStorage) {
let k = String(key);
const v = String(val);
if (k === 'ailu_lottie_lib_cache') return;
if (KEY_PAIR_MAP[k]) k = KEY_PAIR_MAP[k];
if (diskMap[k] === v) return;
diskMap[k] = v;
pendingDel.delete(k);
pendingSet[k] = v;
notifyStorageKeyChanged(k);
flushAsync();
return;
}
origSet.call(this, key, val);
};

Storage.prototype.removeItem = function(key) {
if (this === window.localStorage) {
const k = String(key);
const alias = KEY_ALIAS_LOOKUP[k];
let changed = false;
if (Object.prototype.hasOwnProperty.call(diskMap, k)) {
delete diskMap[k];
delete pendingSet[k];
pendingDel.add(k);
notifyStorageKeyChanged(k);
changed = true;
}
if (alias && Object.prototype.hasOwnProperty.call(diskMap, alias)) {
delete diskMap[alias];
delete pendingSet[alias];
pendingDel.add(alias);
notifyStorageKeyChanged(alias);
changed = true;
}
if (changed) flushAsync();
return;
}
return origRemove.call(this, key);
};

Storage.prototype.clear = function() {
if (this === window.localStorage) {
diskMap = {};
window.__AILU_STORAGE_MAP__ = diskMap;
pendingSet = {};
pendingDel = new Set();
pendingCleared = true;
notifyStorageKeyChanged('*');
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
return origLengthGetter ? origLengthGetter.call(this) : 0;
}
});
} catch (_) {}
})();

const EXCLUDED_PERSONAL_KEYS = new Set([
  'ailu_favorites', 'devsize_favorites', 'ailu_history', 'devsize_history',
  'ailu_playlists', 'devsize_playlists',
  'ailu_local_tracks', 'ailu_local_files', 'devsize_local_tracks', 'devsize_local_files',
  'ailu_saved_albums', 'ailu_search_history_v2', 'ailu_favorite_artists',
  'ailu_unfollowed_artists', 'ailu_artist_meta_cache', 'ailu_daily_mixes',
  'ailu_my_wave_cache', 'ailu_trending_cache', 'ailu_wave_skips',
  'ailu_failed_tracks', 'ailu_mix_feedback', 'ailu_pinned_tracks',
  'ailu_sidebar_pinned_tracks', 'ailu_pinned_playlists', 'ailu_user_nickname',
  'ailu_user_avatar', 'ailu_lastfm_sk', 'ailu_lastfm_user',
  'ailu_spotify_client_id', 'ailu_owner_profile_backup',
  'ailu_custom_presets', 'devsize_custom_presets', 'ailu_track_trims', 'ailu_queue_state',
  'ailu_discord_rpc', 'devsize_discord_rpc', 'ailu_ui_scale', 'devsize_ui_scale',
  'ailu_vfx', 'devsize_vfx',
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

if (typeof window !== 'undefined') {
  window.EXCLUDED_PERSONAL_KEYS = EXCLUDED_PERSONAL_KEYS;
  window.getDefaultsJsonSync = getDefaultsJsonSync;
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

