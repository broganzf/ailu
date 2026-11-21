// Ailu Renderer Entry Point
// Bundled via esbuild into src/renderer/app.bundle.js.

import '../shared/search-text.js';
import './core/audio.js';
import './core/shapes.js';
import './core/lyrics-rtl.js';
import './core/track-sort.js';
import './core/home-cache.js';
import './core/toast-manager.js';
import './core/dom-utils.js';
import './core/i18n-dict.js';
import './core/bootstrap-storage.js';
import './core/m3-palette.js';
import './modules/index.js';
import './core/boot.js';

import * as feat_i18n_i18n from './features/i18n/i18n.js';
import * as feat_theme_palette from './features/theme/palette.js';
import * as feat_shell_state_and_dom from './features/shell/state-and-dom.js';
import * as feat_playback_visualizer_and_clock from './features/playback/visualizer-and-clock.js';
import * as feat_playback_now_playing_panel from './features/playback/now-playing-panel.js';
import * as feat_playback_track_metadata_and_lastfm from './features/playback/track-metadata-and-lastfm.js';
import * as feat_playback_player from './features/playback/player.js';
import * as feat_lyrics_lyrics from './features/lyrics/lyrics.js';
import * as feat_tv_karaoke_tv_karaoke from './features/tv-karaoke/tv-karaoke.js';
import * as feat_lyrics_sync_and_editor from './features/lyrics/sync-and-editor.js';
import * as feat_playback_transport from './features/playback/transport.js';
import * as feat_playback_autoplay from './features/playback/autoplay.js';
import * as feat_audio_fx_presets from './features/audio-fx/presets.js';
import * as feat_library_albums from './features/library/albums.js';
import * as feat_search_search from './features/search/search.js';
import * as feat_library_context_menu from './features/library/context-menu.js';
import * as feat_library_track_rows from './features/library/track-rows.js';
import * as feat_library_artists from './features/library/artists.js';
import * as feat_library_favorites from './features/library/favorites.js';
import * as feat_library_history from './features/library/history.js';
import * as feat_library_queue from './features/library/queue.js';
import * as feat_library_playlists from './features/library/playlists.js';
import * as feat_shell_navigation from './features/shell/navigation.js';
import * as feat_shell_playbar from './features/shell/playbar.js';
import * as feat_audio_fx_equalizer from './features/audio-fx/equalizer.js';
import * as feat_audio_fx_sleep_timer from './features/audio-fx/sleep-timer.js';
import * as feat_theme_appearance from './features/theme/appearance.js';
import * as feat_theme_backgrounds from './features/theme/backgrounds.js';
import * as feat_settings_proxy_and_themes from './features/settings/proxy-and-themes.js';
import * as feat_settings_plugins_host from './features/settings/plugins-host.js';
import * as feat_settings_css_and_audio_editor_ui from './features/settings/css-and-audio-editor-ui.js';
import * as feat_settings_output_and_language from './features/settings/output-and-language.js';
import * as feat_settings_keyboard_shortcuts from './features/settings/keyboard-shortcuts.js';
import * as feat_importers_spotify from './features/importers/spotify.js';
import * as feat_importers_apple_music from './features/importers/apple-music.js';
import * as feat_importers_google_youtube from './features/importers/google-youtube.js';
import * as feat_importers_local_and_json from './features/importers/local-and-json.js';
import * as feat_shell_account_and_menu from './features/shell/account-and-menu.js';
import * as feat_downloader_downloader_and_trimmer from './features/downloader/downloader-and-trimmer.js';
import * as feat_home_wave_filters_and_blocks from './features/home/wave-filters-and-blocks.js';
import * as feat_home_my_wave from './features/home/my-wave.js';
import * as feat_home_discover from './features/home/discover.js';
import * as feat_settings_storage_and_tools from './features/settings/storage-and-tools.js';
import * as feat_shell_modals from './features/shell/modals.js';
import * as feat_settings_preferences from './features/settings/preferences.js';
import * as feat_shell_sidebar_library from './features/shell/sidebar-library.js';
import * as feat_shell_sidebar_and_offline from './features/shell/sidebar-and-offline.js';

const CRITICAL_FEATURE_ENTRIES = [
  ['i18n/i18n', feat_i18n_i18n],
  ['theme/palette', feat_theme_palette],
  ['shell/state-and-dom', feat_shell_state_and_dom],
  ['playback/player', feat_playback_player],
  ['lyrics/lyrics', feat_lyrics_lyrics],
  ['playback/transport', feat_playback_transport],
  ['search/search', feat_search_search],
  ['library/track-rows', feat_library_track_rows],
  ['library/favorites', feat_library_favorites],
  ['library/playlists', feat_library_playlists],
  ['shell/navigation', feat_shell_navigation],
  ['shell/playbar', feat_shell_playbar],
  ['theme/appearance', feat_theme_appearance],
  ['theme/backgrounds', feat_theme_backgrounds],
  ['home/wave-filters-and-blocks', feat_home_wave_filters_and_blocks],
  ['home/my-wave', feat_home_my_wave],
  ['home/discover', feat_home_discover],
  ['shell/sidebar-library', feat_shell_sidebar_library],
  ['shell/sidebar-and-offline', feat_shell_sidebar_and_offline]
];

const DEFERRED_FEATURE_ENTRIES = [
  ['playback/visualizer-and-clock', feat_playback_visualizer_and_clock],
  ['playback/now-playing-panel', feat_playback_now_playing_panel],
  ['playback/track-metadata-and-lastfm', feat_playback_track_metadata_and_lastfm],
  ['playback/autoplay', feat_playback_autoplay],
  ['audio-fx/presets', feat_audio_fx_presets],
  ['audio-fx/equalizer', feat_audio_fx_equalizer],
  ['library/albums', feat_library_albums],
  ['library/artists', feat_library_artists],
  ['library/history', feat_library_history],
  ['library/queue', feat_library_queue],
  ['library/context-menu', feat_library_context_menu],
  ['settings/proxy-and-themes', feat_settings_proxy_and_themes],
  ['settings/keyboard-shortcuts', feat_settings_keyboard_shortcuts],
  ['settings/preferences', feat_settings_preferences],
  ['shell/account-and-menu', feat_shell_account_and_menu],
  ['shell/modals', feat_shell_modals],
  ['tv-karaoke/tv-karaoke', feat_tv_karaoke_tv_karaoke],
  ['lyrics/sync-and-editor', feat_lyrics_sync_and_editor],
  ['audio-fx/sleep-timer', feat_audio_fx_sleep_timer],
  ['settings/plugins-host', feat_settings_plugins_host],
  ['settings/css-and-audio-editor-ui', feat_settings_css_and_audio_editor_ui],
  ['settings/output-and-language', feat_settings_output_and_language],
  ['importers/spotify', feat_importers_spotify],
  ['importers/apple-music', feat_importers_apple_music],
  ['importers/google-youtube', feat_importers_google_youtube],
  ['importers/local-and-json', feat_importers_local_and_json],
  ['downloader/downloader-and-trimmer', feat_downloader_downloader_and_trimmer],
  ['settings/storage-and-tools', feat_settings_storage_and_tools]
];

const ALL_FEATURE_ENTRIES = [...CRITICAL_FEATURE_ENTRIES, ...DEFERRED_FEATURE_ENTRIES];

window.__AILU_BUNDLE_LOADED__ = true;

// Start disk cache & server port IPCs immediately in parallel with HTML parsing
if (window.HomeCache && typeof window.HomeCache.init === 'function') {
  window.__ailuHomeCachePromise = window.HomeCache.init().catch(() => {});
}
if (window.electronAPI && typeof window.electronAPI.getServerPort === 'function') {
  window.__ailuServerPortPromise = window.electronAPI.getServerPort().catch(() => 38472);
}

const _perfEnabled = Boolean(window.electronAPI && window.electronAPI.perfEnabled);
if (_perfEnabled) {
  window.__ailuPerf = Object.assign(window.__ailuPerf || {}, {
    bundleEvalEndAt: Number(performance.now().toFixed(2)),
    featureInits: []
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const dclStart = _perfEnabled ? performance.now() : 0;
  try {
    const regStart = _perfEnabled ? performance.now() : 0;
    for (const [, feature] of ALL_FEATURE_ENTRIES) {
      feature.register();
    }
    if (_perfEnabled) {
      window.__ailuPerf.domContentLoadedAt = Number(dclStart.toFixed(2));
      window.__ailuPerf.registerTotalMs = Number((performance.now() - regStart).toFixed(2));
    }
    const initStart = _perfEnabled ? performance.now() : 0;
    for (const [name, feature] of CRITICAL_FEATURE_ENTRIES) {
      const t0 = _perfEnabled ? performance.now() : 0;
      await feature.init();
      if (_perfEnabled) {
        window.__ailuPerf.featureInits.push({
          name,
          ms: Number((performance.now() - t0).toFixed(2))
        });
      }
    }
    if (_perfEnabled) {
      window.__ailuPerf.initTotalMs = Number((performance.now() - initStart).toFixed(2));
      window.__ailuPerf.bootCompleteAt = Number(performance.now().toFixed(2));
    }
  } catch (err) {
    if (_perfEnabled) window.__ailuPerf.bootError = String((err && err.stack) || err);
    console.error('Renderer initialization error:', err);
  } finally {
    if (typeof window.dismissBootSkeleton === 'function') {
      window.dismissBootSkeleton();
    }
  }

  // Initialize non-critical features right after first paint so startup is never blocked
  const runDeferredInits = async () => {
    const defStart = _perfEnabled ? performance.now() : 0;
    for (const [name, feature] of DEFERRED_FEATURE_ENTRIES) {
      try {
        const t0 = _perfEnabled ? performance.now() : 0;
        await feature.init();
        if (_perfEnabled) {
          window.__ailuPerf.featureInits.push({
            name: `[deferred] ${name}`,
            ms: Number((performance.now() - t0).toFixed(2))
          });
        }
      } catch (err) {
        console.error(`Deferred feature init error (${name}):`, err);
      }
    }
    if (_perfEnabled) {
      window.__ailuPerf.deferredTotalMs = Number((performance.now() - defStart).toFixed(2));
    }
    try {
      if (window.electronAPI && typeof window.electronAPI.consumeWelcomeResult === 'function') {
        const welcomeResult = await window.electronAPI.consumeWelcomeResult();
        if (welcomeResult && typeof window.__ailuApplyWelcomeResult === 'function') {
          await window.__ailuApplyWelcomeResult(welcomeResult);
        }
      }
    } catch (err) {
      console.error('Welcome result handoff error:', err);
    }
  };
  requestAnimationFrame(() => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => { runDeferredInits(); }, { timeout: 250 });
    } else {
      setTimeout(runDeferredInits, 0);
    }
  });
});
