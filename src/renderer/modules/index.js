'use strict';

/**
 * Modular entry point for the Ailu renderer.
 *
 * New renderer features and incremental extractions from src/renderer/features/
 * are authored as unit-tested modules under src/renderer/modules/ and
 * imported here. scripts/build-renderer.js bundles this entry with esbuild
 * before the renderer feature files.
 */

const dspPresets = require('./dsp-presets');
const loudnessCache = require('./loudness-cache');
const smartPlaylists = require('./smart-playlists');
const smartPlaylistUI = require('./smart-playlist-ui');
const playlistDedupe = require('./playlist-dedupe');
const playlistHelpers = require('./playlist-helpers');
const contextMenu = require('./context-menu');

let hlsLoadPromise = null;
function ensureHlsLoaded() {
  if (typeof window !== 'undefined' && window.Hls) {
    return Promise.resolve(window.Hls);
  }
  if (hlsLoadPromise) return hlsLoadPromise;
  hlsLoadPromise = new Promise((resolve) => {
    try {
      const script = document.createElement('script');
      script.src = '../../assets/hls.min.js';
      script.onload = () => resolve(window.Hls || null);
      script.onerror = () => {
        hlsLoadPromise = null;
        resolve(null);
      };
      document.head.appendChild(script);
    } catch (_) {
      hlsLoadPromise = null;
      resolve(null);
    }
  });
  return hlsLoadPromise;
}

const AiluModules = {
  dspPresets,
  loudnessCache,
  smartPlaylists,
  smartPlaylistUI,
  playlistDedupe,
  playlistHelpers,
  contextMenu
};

if (typeof window !== 'undefined') {
  window.__AILU_MODULES_READY__ = true;
  window.ensureHlsLoaded = ensureHlsLoaded;
  window.AiluModules = AiluModules;
}

module.exports = AiluModules;
