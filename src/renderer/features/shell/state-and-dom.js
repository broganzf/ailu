import { app } from '../../runtime/app-context.js';

// Module-private state
let activeDrawerMode;
let btnTogglePlaylists;
let btnTogglePresets;
let drawerTitle;
let railDrawer;
let railDrawerCloseTimeout;
let sectionPlaylists;
let sectionPresets;

function getSupportedUiLanguage(language) {
    if (!language) return 'en';
    const code = String(language).trim();
    return app.vars.TRANSLATION_LANGUAGES.some(l => l.code === code) ? code : 'en';
  }

function syncDocumentDirection(langCode) {
    const baseLang = String(langCode || 'en').toLowerCase().split(/[-_]/)[0];
    document.documentElement.setAttribute('dir', 'ltr');
    document.documentElement.setAttribute('lang', baseLang || 'en');
    document.body.classList.remove('rtl-ui');
  }

function isLyricsFullscreenOnly() {
    return localStorage.getItem('ailu_lyrics_fullscreen_only') === '1';
  }

function applyUiOpacity() {
    const rawUi = parseInt(localStorage.getItem('ailu_ui_alpha') || '50', 10);
    const uiAlpha = Math.max(20, Math.min(100, isNaN(rawUi) ? 50 : rawUi));

    document.documentElement.style.setProperty('--ui-alpha', `${uiAlpha}%`);
    document.documentElement.style.setProperty('--text-alpha', `100%`);

    if (app.vars.el.sliderUiAlpha) app.vars.el.sliderUiAlpha.value = uiAlpha;
    if (app.vars.el.valUiAlpha) app.vars.el.valUiAlpha.textContent = `${uiAlpha}%`;

    let rawBlur = parseInt(localStorage.getItem('ailu_panel_blur') ?? '18', 10);
    if (!localStorage.getItem('ailu_panel_blur_v2_migrated')) {
      localStorage.setItem('ailu_panel_blur_v2_migrated', '1');
      if (rawBlur === 48) {
        rawBlur = 18;
        localStorage.setItem('ailu_panel_blur', '18');
      }
    }
    const panelBlur = Math.max(0, Math.min(48, isNaN(rawBlur) ? 18 : rawBlur));
    document.documentElement.style.setProperty('--panel-blur', `${panelBlur}px`);
    document.body.style.setProperty('--panel-blur', `${panelBlur}px`);
    document.body.classList.toggle('no-panel-blur', panelBlur <= 0);
    if (app.vars.el.sliderPanelBlur) app.vars.el.sliderPanelBlur.value = panelBlur;
    if (app.vars.el.valPanelBlur) app.vars.el.valPanelBlur.textContent = `${panelBlur}px`;

    const savedPlayBtnBg = localStorage.getItem('ailu_play_btn_bg') !== 'false';
    document.body.classList.toggle('play-btn-nobg', !savedPlayBtnBg);
    if (app.vars.el.btnPlayBtnBg) app.vars.el.btnPlayBtnBg.classList.toggle('active', savedPlayBtnBg);

    const isHomeNext = localStorage.getItem('ailu_home_next_to_search') !== '0';
    document.body.classList.toggle('home-next-to-search', isHomeNext);
    const btnHomeNext = document.getElementById('btn-home-next-to-search');
    if (btnHomeNext) btnHomeNext.classList.toggle('active', isHomeNext);
  }

function applyDrawerState(triggerBtn) {
    if (!railDrawer) return;

    const btnSbP = document.getElementById('btn-sb-presets');
    if (btnSbP) btnSbP.classList.toggle('active', app.vars.openDrawerState === 'presets');

    if (!app.vars.openDrawerState) {
      if (activeDrawerMode !== null) {
        if (app.vars.sidebarEl) app.vars.sidebarEl.classList.remove('has-drawer-open');
        if (btnTogglePresets) btnTogglePresets.classList.remove('active');
        if (btnTogglePlaylists) btnTogglePlaylists.classList.remove('active');
        activeDrawerMode = null;
        if (railDrawerCloseTimeout) {
          clearTimeout(railDrawerCloseTimeout);
          railDrawerCloseTimeout = null;
        }
        railDrawer.classList.remove('open');
        document.body.classList.remove('rail-drawer-open');
        railDrawerCloseTimeout = setTimeout(() => {
          railDrawer.classList.add('hidden');
          railDrawerCloseTimeout = null;
        }, 200);
      }
    } else {
      const isPresets = app.vars.openDrawerState === 'presets';
      const trigger = triggerBtn || (isPresets ? btnTogglePresets : btnTogglePlaylists);

      if (btnTogglePresets) btnTogglePresets.classList.toggle('active', isPresets);
      if (btnTogglePlaylists) btnTogglePlaylists.classList.toggle('active', !isPresets);
      railDrawer.classList.toggle('drawer-presets-mode', isPresets);

      if (activeDrawerMode === null) {
        activeDrawerMode = app.vars.openDrawerState;
        if (railDrawerCloseTimeout) {
          clearTimeout(railDrawerCloseTimeout);
          railDrawerCloseTimeout = null;
        }
        railDrawer.classList.remove('hidden');
        void railDrawer.offsetWidth;
        railDrawer.classList.add('open');
        document.body.classList.add('rail-drawer-open');
        if (sectionPresets) sectionPresets.style.display = isPresets ? 'flex' : 'none';
        if (sectionPlaylists) sectionPlaylists.style.display = isPresets ? 'none' : 'flex';
        if (drawerTitle) drawerTitle.textContent = isPresets ? 'Presets' : 'Playlists';
        if (app.vars.el.btnSavePresetDialog) app.vars.el.btnSavePresetDialog.style.display = isPresets ? 'inline-flex' : 'none';
        if (app.vars.el.btnNewPlaylist) app.vars.el.btnNewPlaylist.style.display = isPresets ? 'none' : 'inline-flex';
        if (app.vars.sidebarEl) app.vars.sidebarEl.classList.add('has-drawer-open');
        if (isPresets) {
          app.fn.renderPresets();
          requestAnimationFrame(app.fn.updatePresetsFade);
        } else {
          app.fn.renderPlaylistsList();
        }
      } else if (activeDrawerMode !== app.vars.openDrawerState) {
        activeDrawerMode = app.vars.openDrawerState;
        const outgoing = isPresets ? sectionPlaylists : sectionPresets;
        const incoming = isPresets ? sectionPresets : sectionPlaylists;

        if (outgoing) outgoing.classList.add('section-switching-out');
        setTimeout(() => {
          if (outgoing) {
            outgoing.style.display = 'none';
            outgoing.classList.remove('section-switching-out');
          }
          if (drawerTitle) drawerTitle.textContent = isPresets ? 'Presets' : 'Playlists';
          railDrawer.classList.toggle('drawer-presets-mode', isPresets);
          if (app.vars.el.btnSavePresetDialog) app.vars.el.btnSavePresetDialog.style.display = isPresets ? 'inline-flex' : 'none';
          if (app.vars.el.btnNewPlaylist) app.vars.el.btnNewPlaylist.style.display = isPresets ? 'none' : 'inline-flex';
          if (incoming) {
            incoming.style.display = 'flex';
            incoming.classList.add('section-switching-in');
            setTimeout(() => incoming.classList.remove('section-switching-in'), 200);
            if (isPresets) {
              app.fn.renderPresets();
              requestAnimationFrame(app.fn.updatePresetsFade);
            } else {
              app.fn.renderPlaylistsList();
            }
          }
        }, 120);
      }
    }
  }

function openDrawer(mode, triggerBtn) {
    app.vars.openDrawerState = mode;
    applyDrawerState(triggerBtn);
  }

function closeDrawer() {
    app.vars.openDrawerState = null;
    applyDrawerState();
  }

function openTrackRenameDialog() {
    const target = app.vars.state.renamingTrack || app.vars.state.currentTrack;
    const currentTitle = target?.title || '';
    const currentArtist = target?.artist || '';
    const currentAlbum = target?.album || '';
    const currentUrl = target?.url || '';

    if (app.vars.el.inputRenameTitle) app.vars.el.inputRenameTitle.value = currentTitle;
    if (app.vars.el.inputRenameArtist) app.vars.el.inputRenameArtist.value = currentArtist;
    const albumInput = app.vars.el.inputRenameAlbum || document.getElementById('rename-track-album');
    const urlInput = app.vars.el.inputRenameUrl || document.getElementById('rename-track-url');
    if (albumInput) albumInput.value = currentAlbum;
    if (urlInput) urlInput.value = currentUrl;
    if (app.vars.el.renameTrackModal) app.fn.openModal(app.vars.el.renameTrackModal);
    if (app.vars.el.inputRenameTitle) app.vars.el.inputRenameTitle.focus();
  }

export function register() {
  app.fn.getSupportedUiLanguage = getSupportedUiLanguage;
  app.fn.syncDocumentDirection = syncDocumentDirection;
  app.fn.isLyricsFullscreenOnly = isLyricsFullscreenOnly;
  app.fn.applyDrawerState = applyDrawerState;
}

export async function init() {
  app.vars.el = {
    btnMinimize: document.getElementById('btn-minimize'),
                          btnMaximize: document.getElementById('btn-maximize'),
                          btnClose: document.getElementById('btn-close'),

                          searchInput: document.getElementById('search-input'),
                          searchClearBtn: document.getElementById('search-clear-btn'),
                          searchIconBtn: document.getElementById('search-icon-btn'),
                          platformYt: document.getElementById('platform-yt'),
                          platformYtm: document.getElementById('platform-ytm'),
                          platformSc: document.getElementById('platform-sc'),

                          navActiveIndicator: document.getElementById('nav-active-indicator'),
                          navDiscover: document.getElementById('nav-discover'),
                          navFavorites: document.getElementById('nav-favorites'),
                          navAlbums: document.getElementById('nav-albums'),
                          navLocal: document.getElementById('nav-local'),
                          navHistory: document.getElementById('nav-history'),
                          navQueue: document.getElementById('nav-queue'),
                          navSettings: document.getElementById('nav-settings'),
                          favoritesCount: document.getElementById('favorites-count'),
                          albumsCount: document.getElementById('albums-count'),
                          localCount: document.getElementById('local-count'),
                          queueCount: document.getElementById('queue-count'),
                          historyCount: document.getElementById('history-count'),

                          presetsContainer: document.getElementById('presets-container'),
                          btnSavePresetDialog: document.getElementById('btn-save-preset-dialog'),
                          savePresetModal: document.getElementById('save-preset-modal'),
                          newPresetName: document.getElementById('new-preset-name'),
                          btnCancelPreset: document.getElementById('btn-cancel-preset'),
                          btnConfirmSavePreset: document.getElementById('btn-confirm-save-preset'),

                          renamePresetModal: document.getElementById('rename-preset-modal'),
                          renamePresetName: document.getElementById('rename-preset-name'),
                          btnCancelRenamePreset: document.getElementById('btn-cancel-rename-preset'),
                          btnConfirmRenamePreset: document.getElementById('btn-confirm-rename-preset'),

                          playlistsList: document.getElementById('playlists-list'),
                          btnNewPlaylist: document.getElementById('btn-new-playlist'),

                          viewDiscover: document.getElementById('view-discover'),
                          viewFavorites: document.getElementById('view-favorites'),
                          viewAlbums: document.getElementById('view-albums'),
                          savedAlbumsGrid: document.getElementById('saved-albums-grid'),
                          viewLocal: document.getElementById('view-local'),
                          viewHistory: document.getElementById('view-history'),
                          viewQueue: document.getElementById('view-queue'),
                          viewPlaylistDetail: document.getElementById('view-playlist-detail'),
                          viewAlbum: document.getElementById('view-album'),
                          viewArtist: document.getElementById('view-artist'),
                          viewSettings: document.getElementById('view-settings'),

                          btnBackAlbum: document.getElementById('btn-back-album'),
                          btnSaveAlbum: document.getElementById('btn-save-album'),
                          albumDetailCover: document.getElementById('album-detail-cover'),
                          albumDetailTitle: document.getElementById('album-detail-title'),

                          albumDetailArtist: document.getElementById('album-detail-artist'),
                          albumDetailCount: document.getElementById('album-detail-count'),
                          btnPlayAlbum: document.getElementById('btn-play-album'),
                          albumTracksList: document.getElementById('album-tracks-list'),

                          btnBackArtist: document.getElementById('btn-back-artist'),
                          artistHeroImg: document.getElementById('artist-hero-img'),
                          artistFansLine: document.getElementById('artist-fans-line'),
                          artistVerifiedBadge: document.getElementById('artist-verified-badge'),
                          artistProfileName: document.getElementById('artist-profile-name'),
                          artistProfileBio: document.getElementById('artist-profile-bio'),
                          btnPlayArtistTracks: document.getElementById('btn-play-artist-tracks'),
                          artistTracksCount: document.getElementById('artist-tracks-count'),
                          artistTracksList: document.getElementById('artist-tracks-list'),

                          discoverEmpty: document.getElementById('discover-empty'),
                          discoverHome: document.getElementById('discover-home'),
                          searchResultsContainer: document.getElementById('search-results-container'),
                          searchResults: document.getElementById('search-results-container'),
                          searchTracksList: document.getElementById('search-tracks-list'),
                          mainContent: document.getElementById('main-content') || document.querySelector('.main-content'),
                          suggestionChips: document.getElementById('suggestion-chips'),

                          favoritesTracksList: document.getElementById('favorites-tracks-list'),
                          favoritesSearchInput: document.getElementById('favorites-search-input'),
                          favoritesSort: document.getElementById('favorites-sort'),
                          localSort: document.getElementById('local-sort'),
                          playlistSearchInput: document.getElementById('playlist-search-input'),
                          playlistSort: document.getElementById('playlist-sort'),
                          favoritesSubtitle: document.getElementById('favorites-subtitle'),
                          localTracksList: document.getElementById('local-tracks-list'),
                          localSearchInput: document.getElementById('local-search-input'),
                          localSubtitle: document.getElementById('local-subtitle'),
                          btnPlayLocal: document.getElementById('btn-play-local'),
                          btnShuffleLocal: document.getElementById('btn-shuffle-local'),
                          btnAddLocal: document.getElementById('btn-add-local') || document.getElementById('btn-add-local-files'),
                          btnAddLocalFiles: document.getElementById('btn-add-local') || document.getElementById('btn-add-local-files'),
                          btnAddLocalFolder: document.getElementById('btn-add-local-folder'),
                          btnAddLocalFilesEmpty: document.getElementById('btn-add-local-files-empty'),
                          localAlbumsRow: document.getElementById('local-albums-row'),
                          historyTracksList: document.getElementById('history-tracks-list'),
                          btnClearHistory: document.getElementById('btn-clear-history'),
                          queueTracksList: document.getElementById('queue-tracks-list'),
                          btnClearQueue: document.getElementById('btn-clear-queue'),
                          playlistTracksList: document.getElementById('playlist-tracks-list'),
                          playlistDetailTitle: document.getElementById('playlist-detail-title'),
                          btnEditPlaylistTitle: document.getElementById('btn-edit-playlist-title'),
                          playlistDetailCount: document.getElementById('playlist-detail-count'),
                          btnBackPlaylists: document.getElementById('btn-back-playlists'),
                          btnPlayPlaylist: document.getElementById('btn-play-playlist'),
                          btnDeletePlaylist: document.getElementById('btn-delete-playlist'),

                          rightPanel: document.getElementById('right-panel'),
                          btnCloseRightPanel: document.getElementById('btn-close-right-panel'),
                          btnToggleLyricsPanel: document.getElementById('btn-toggle-lyrics-panel'),
                          btnPlaybarKaraoke: document.getElementById('btn-playbar-karaoke'),
                          btnLyricsMode: document.getElementById('btn-lyrics-mode'),
                          coverContainer: document.getElementById('cover-container'),
                          rightPanelArtworkBox: document.getElementById('right-panel-artwork-box'),
                          rightPanelCover: document.getElementById('right-panel-cover'),
                          rightPanelFallback: document.getElementById('right-panel-fallback'),
                          rightPanelTitle: document.getElementById('right-panel-title'),
                          rightPanelArtist: document.getElementById('right-panel-artist'),
                          lyricsStatus: document.getElementById('lyrics-status'),
                          lyricsContainer: document.getElementById('lyrics-container'),
                          lyricsHint: document.getElementById('lyrics-hint'),
                          btnTranslateLyrics: document.getElementById('btn-translate-lyrics'),
                          btnTrEnabled: document.getElementById('btn-tr-enabled'),
                          selectTrLang: document.getElementById('select-tr-lang'),
                          btnTrAuto: document.getElementById('btn-tr-auto'),
                          btnTvKaraoke: document.getElementById('btn-tv-karaoke'),
                          tvKaraoke: document.getElementById('tv-karaoke'),
                          tvBg: document.getElementById('tv-bg'),
                          tvCover: document.getElementById('tv-cover'),
                          tvKaraokeContent: document.getElementById('tv-karaoke-content'),
                          tvKaraokeClose: document.getElementById('btn-close-tv-karaoke'),
                          tvKaraokeTitle: document.getElementById('tv-karaoke-title'),
                          tvKaraokeArtist: document.getElementById('tv-karaoke-artist'),
                          tvkTimeCurrent: document.getElementById('tvk-time-current'),
                          tvkTimeDuration: document.getElementById('tvk-time-duration'),
                          tvkSeekSlider: document.getElementById('tvk-seek-slider'),

                          playbar: document.getElementById('playbar'),
                          playbarArtwork: document.getElementById('playbar-artwork'),
                          artworkFallback: document.getElementById('artwork-fallback'),
                          playbarTitle: document.getElementById('playbar-title'),
                          playbarArtist: document.getElementById('playbar-artist'),
                          btnToggleFav: document.getElementById('btn-toggle-fav'),
                          favIcon: document.getElementById('fav-icon'),
                          btnShuffle: document.getElementById('btn-shuffle'),
                          btnPrev: document.getElementById('btn-prev'),
                          btnPlayPause: document.getElementById('btn-play-pause'),
                          playIcon: document.getElementById('play-icon'),
                          pauseIcon: document.getElementById('pause-icon'),
                          playbarSpinner: document.getElementById('playbar-spinner'),
                          btnNext: document.getElementById('btn-next'),
                          btnRepeat: document.getElementById('btn-repeat'),

                          timeCurrent: document.getElementById('time-current'),
                          timeDuration: document.getElementById('time-duration'),
                          scrubberTrack: document.getElementById('scrubber-track'),
                          progressEl: document.getElementById('scrubber-track'),
                          scrubberCanvas: document.getElementById('squiggly-canvas'),
                          ccPlayhead: document.getElementById('cc-playhead'),

                          visualizerCanvas: document.getElementById('visualizer-canvas'),
                          btnOpenSettings: document.getElementById('btn-open-settings'),
                          btnOpenVisualSettings: document.getElementById('btn-open-visual-settings'),
                          settingsModifiedDot: document.getElementById('settings-modified-dot'),
                          btnVolumeMute: document.getElementById('btn-volume-mute'),
                          volumeIcon: document.getElementById('volume-icon'),
                          volumeMutedIcon: document.getElementById('volume-muted-icon'),
                          volumeSlider: document.getElementById('volume-slider'),

                          downloadModal: document.getElementById('download-modal'),
                          btnCloseDownloadModal: document.getElementById('btn-close-download-modal'),
                          btnCancelDownload: document.getElementById('btn-cancel-download'),
                          btnConfirmDownload: document.getElementById('btn-confirm-download'),
                          downloadSpinner: document.getElementById('download-spinner'),
                          downloadBtnText: document.getElementById('download-btn-text'),
                          downloadPreviewThumb: document.getElementById('download-preview-thumb'),
                          downloadPreviewFallback: document.getElementById('download-preview-fallback'),
                          downloadPreviewTitle: document.getElementById('download-preview-title'),
                          downloadPreviewArtist: document.getElementById('download-preview-artist'),
                          btnPlaybarMore: document.getElementById('btn-playbar-more'),
                          btnPlaybarShare: document.getElementById('btn-playbar-share'),

                          audioSettingsModal: document.getElementById('audio-settings-modal'),
                          btnCloseSettings: document.getElementById('btn-close-settings'),
                          sleepTimerStatus: document.getElementById('sleep-timer-status'),

                          btnToggleHqAudio: document.getElementById('toggle-hq-audio'),
                          hqEnhancerCard: document.querySelector('.hq-enhancer-card'),
                          hqPanelWrapper: document.getElementById('hq-panel-wrapper'),
                          hqEngineSelect: document.getElementById('hq-engine-select'),
                          sliderHqVocal: document.getElementById('slider-hq-vocal'),
                          valHqVocal: document.getElementById('val-hq-vocal'),
                          sliderHqAir: document.getElementById('slider-hq-air'),
                          valHqAir: document.getElementById('val-hq-air'),
                          sliderHqBass: document.getElementById('slider-hq-bass'),
                          valHqBass: document.getElementById('val-hq-bass'),
                          hqPresetChips: document.querySelectorAll('.hq-preset-chip'),

                          sliderSpeed: document.getElementById('slider-speed'),
                          valSpeed: document.getElementById('val-speed'),
                          sliderSpeedPitch: document.getElementById('slider-speed-pitch'),
                          valSpeedPitch: document.getElementById('val-speed-pitch'),
                          sliderPitch: document.getElementById('slider-pitch'),
                          valPitch: document.getElementById('val-pitch'),
                          sliderReverb: document.getElementById('slider-reverb'),
                          valReverb: document.getElementById('val-reverb'),
                          sliderDistortion: document.getElementById('slider-distortion'),
                          valDistortion: document.getElementById('val-distortion'),
                          sliderGain: document.getElementById('slider-gain'),
                          valGain: document.getElementById('val-gain'),
                          sliderEcho: document.getElementById('slider-echo'),
                          valEcho: document.getElementById('val-echo'),
                          sliderEqLow: document.getElementById('slider-eq-low'),
                          valEqLow: document.getElementById('val-eq-low'),
                          sliderEqMid: document.getElementById('slider-eq-mid'),
                          valEqMid: document.getElementById('val-eq-mid'),
                          sliderEqHigh: document.getElementById('slider-eq-high'),
                          valEqHigh: document.getElementById('val-eq-high'),
                          eqBands: document.getElementById('eq-bands'),
                          btnResetEqBands: document.getElementById('btn-reset-eq-bands'),
                          btnResetAudio: document.getElementById('btn-reset-audio'),

                          sliderScale: document.getElementById('settings-slider-scale') || document.getElementById('slider-scale'),
                          valScale: document.getElementById('settings-val-scale') || document.getElementById('val-scale'),
                          sliderFontScale: document.getElementById('slider-font-scale'),
                          valFontScale: document.getElementById('val-font-scale'),
                          sliderCornerRadius: document.getElementById('slider-corner-radius'),
                          valCornerRadius: document.getElementById('val-corner-radius'),
                          sliderUiAlpha: document.getElementById('slider-ui-alpha'),
                          valUiAlpha: document.getElementById('val-ui-alpha'),
                          btnResetUiAlpha: document.getElementById('btn-reset-ui-alpha'),
                          sliderPanelBlur: document.getElementById('slider-panel-blur'),
                          valPanelBlur: document.getElementById('val-panel-blur'),
                          btnResetPanelBlur: document.getElementById('btn-reset-panel-blur'),
                          btnPlayBtnBg: document.getElementById('btn-play-btn-bg'),
                          themeModeBtns: document.querySelectorAll('.theme-mode-btn[data-theme-mode]'),
                          themeSwatches: document.querySelectorAll('.theme-swatch'),
                          customColorInput: document.getElementById('settings-custom-color-input'),
                          sliderHue: document.getElementById('slider-theme-hue'),
                          valHue: document.getElementById('val-theme-hue'),
                          sliderIntensity: document.getElementById('slider-theme-intensity'),
                          valIntensity: document.getElementById('val-theme-intensity'),
                          sliderBrightness: document.getElementById('slider-theme-brightness'),
                          valBrightness: document.getElementById('val-theme-brightness'),

                          visualSettingsModal: document.getElementById('visual-settings-modal'),
                          btnCloseVisualSettings: document.getElementById('btn-close-visual-settings'),
                          btnResetVfx: document.getElementById('btn-reset-vfx'),

                          createPlaylistModal: document.getElementById('create-playlist-modal'),
                          newPlaylistInput: document.getElementById('new-playlist-input'),
                          btnCancelNewPlaylist: document.getElementById('btn-cancel-new-playlist'),
                          btnConfirmNewPlaylist: document.getElementById('btn-confirm-new-playlist'),

                          addToPlaylistModal: document.getElementById('add-to-playlist-modal'),
                          playlistPickList: document.getElementById('playlist-pick-list'),
                          btnCancelAddPlaylist: document.getElementById('btn-cancel-add-playlist'),
                          linkImportModal: document.getElementById('link-import-modal'),

                          nativeAudio: document.getElementById('native-audio'),
                          trackLoadingOverlay: document.getElementById('track-loading-overlay'),
                          trackLoadingTitle: document.getElementById('track-loading-title'),
                          trackLoadingSub: document.getElementById('track-loading-sub'),

                          btnAddCustomLyrics: document.getElementById('btn-add-custom-lyrics'),
                          btnSyncLyrics: document.getElementById('btn-sync-lyrics'),
                          btnTvkEditLyrics: document.getElementById('btn-tvk-edit-lyrics'),
                          btnTvkSyncLyrics: document.getElementById('btn-tvk-sync-lyrics'),
                          customLyricsModal: document.getElementById('custom-lyrics-modal'),
                          customLyricsTextarea: document.getElementById('custom-lyrics-textarea'),
                          customLyricsTrackTitle: document.getElementById('custom-lyrics-track-title'),
                          customLyricsTrackArtist: document.getElementById('custom-lyrics-track-artist'),
                          btnCloseCustomLyrics: document.getElementById('btn-close-custom-lyrics'),
                          btnCancelCustomLyrics: document.getElementById('btn-cancel-custom-lyrics'),
                          btnSaveCustomLyrics: document.getElementById('btn-save-custom-lyrics'),
                          syncModeOverlay: document.getElementById('sync-mode-overlay'),
                          syncModeLyrics: document.getElementById('sync-mode-lyrics'),
                          syncProgressText: document.getElementById('sync-progress-text'),
                          btnRestartSync: document.getElementById('btn-restart-sync'),
                          btnSaveSync: document.getElementById('btn-save-sync'),
                          btnCancelSync: document.getElementById('btn-cancel-sync'),

                          btnEditCurrentTrack: document.getElementById('btn-edit-current-track'),
                          renameTrackModal: document.getElementById('rename-track-modal'),
                          inputRenameTitle: document.getElementById('rename-track-title'),
                          inputRenameArtist: document.getElementById('rename-track-artist'),
                          inputRenameAlbum: document.getElementById('rename-track-album'),
                          inputRenameUrl: document.getElementById('rename-track-url'),
                          renameTitleInput: document.getElementById('rename-track-title'),
                          renameArtistInput: document.getElementById('rename-track-artist'),
                          renameAlbumInput: document.getElementById('rename-track-album'),
                          renameUrlInput: document.getElementById('rename-track-url'),
                          btnCancelRenameTrack: document.getElementById('btn-cancel-rename-track'),
                          btnConfirmRenameTrack: document.getElementById('btn-confirm-rename-track'),

                          btnRefreshVibe: document.getElementById('btn-refresh-vibe')
  };
if (app.vars.el.nativeAudio) app.vars.el.nativeAudio.preload = 'auto';
if (app.vars.el.viewSettings) {
    document.body.appendChild(app.vars.el.viewSettings);
    const sv = app.vars.el.viewSettings.querySelector('.settings-view');
    if (sv && !document.getElementById('btn-close-settings-modal')) {
      const closeWrap = document.createElement('button');
      closeWrap.type = 'button';
      closeWrap.id = 'btn-close-settings-modal';
      closeWrap.className = 'settings-modal-close-btn';
      closeWrap.title = 'Close Settings (Esc)';
      closeWrap.innerHTML = `<span class="settings-close-circle"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span><span class="settings-close-esc">ESC</span>`;
      closeWrap.addEventListener('click', () => app.fn.closeSettingsModal());
      sv.appendChild(closeWrap);
    }
    app.vars.el.viewSettings.addEventListener('mousedown', (e) => {
      if (e.target === app.vars.el.viewSettings) app.fn.closeSettingsModal();
    });
  }
  app.vars.TRANSLATION_LANGUAGES = [
    { code: 'af', name: 'Afrikaans', flag: '🇿🇦' },
    { code: 'sq', name: 'Albanian', flag: '🇦🇱' },
    { code: 'am', name: 'Amharic', flag: '🇪🇹' },
    { code: 'ar', name: 'Arabic', flag: '🇸🇦' },
    { code: 'hy', name: 'Armenian', flag: '🇦🇲' },
    { code: 'as', name: 'Assamese', flag: '🇮🇳' },
    { code: 'ay', name: 'Aymara', flag: '🇧🇴' },
    { code: 'az', name: 'Azerbaijani', flag: '🇦🇿' },
    { code: 'bm', name: 'Bambara', flag: '🇲🇱' },
    { code: 'eu', name: 'Basque', flag: '🇪🇸' },
    { code: 'be', name: 'Belarusian', flag: '🇧🇾' },
    { code: 'bn', name: 'Bengali', flag: '🇧🇩' },
    { code: 'bho', name: 'Bhojpuri', flag: '🇮🇳' },
    { code: 'bs', name: 'Bosnian', flag: '🇧🇦' },
    { code: 'bg', name: 'Bulgarian', flag: '🇧🇬' },
    { code: 'ca', name: 'Catalan', flag: '🇪🇸' },
    { code: 'ceb', name: 'Cebuano', flag: '🇵🇭' },
    { code: 'ny', name: 'Chichewa', flag: '🇲🇼' },
    { code: 'zh-CN', name: 'Chinese (Simplified)', flag: '🇨🇳' },
    { code: 'zh-TW', name: 'Chinese (Traditional)', flag: '🇹🇼' },
    { code: 'co', name: 'Corsican', flag: '🇫🇷' },
    { code: 'hr', name: 'Croatian', flag: '🇭🇷' },
    { code: 'cs', name: 'Czech', flag: '🇨🇿' },
    { code: 'da', name: 'Danish', flag: '🇩🇰' },
    { code: 'dv', name: 'Dhivehi', flag: '🇲🇻' },
    { code: 'doi', name: 'Dogri', flag: '🇮🇳' },
    { code: 'nl', name: 'Dutch', flag: '🇳🇱' },
    { code: 'en', name: 'English', flag: '🇺🇸' },
    { code: 'eo', name: 'Esperanto', flag: '🌐' },
    { code: 'et', name: 'Estonian', flag: '🇪🇪' },
    { code: 'ee', name: 'Ewe', flag: '🇬🇭' },
    { code: 'tl', name: 'Filipino', flag: '🇵🇭' },
    { code: 'fi', name: 'Finnish', flag: '🇫🇮' },
    { code: 'fr', name: 'French', flag: '🇫🇷' },
    { code: 'fy', name: 'Frisian', flag: '🇳🇱' },
    { code: 'gl', name: 'Galician', flag: '🇪🇸' },
    { code: 'ka', name: 'Georgian', flag: '🇬🇪' },
    { code: 'de', name: 'German', flag: '🇩🇪' },
    { code: 'el', name: 'Greek', flag: '🇬🇷' },
    { code: 'gn', name: 'Guarani', flag: '🇵🇾' },
    { code: 'gu', name: 'Gujarati', flag: '🇮🇳' },
    { code: 'ht', name: 'Haitian Creole', flag: '🇭🇹' },
    { code: 'ha', name: 'Hausa', flag: '🇳🇬' },
    { code: 'haw', name: 'Hawaiian', flag: '🇺🇸' },
    { code: 'he', name: 'Hebrew', flag: '🇮🇱' },
    { code: 'hi', name: 'Hindi', flag: '🇮🇳' },
    { code: 'hmn', name: 'Hmong', flag: '🇱🇦' },
    { code: 'hu', name: 'Hungarian', flag: '🇭🇺' },
    { code: 'is', name: 'Icelandic', flag: '🇮🇸' },
    { code: 'ig', name: 'Igbo', flag: '🇳🇬' },
    { code: 'ilo', name: 'Ilocano', flag: '🇵🇭' },
    { code: 'id', name: 'Indonesian', flag: '🇮🇩' },
    { code: 'ga', name: 'Irish', flag: '🇮🇪' },
    { code: 'it', name: 'Italian', flag: '🇮🇹' },
    { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
    { code: 'jw', name: 'Javanese', flag: '🇮🇩' },
    { code: 'kn', name: 'Kannada', flag: '🇮🇳' },
    { code: 'kk', name: 'Kazakh', flag: '🇰🇿' },
    { code: 'km', name: 'Khmer', flag: '🇰🇭' },
    { code: 'rw', name: 'Kinyarwanda', flag: '🇷🇼' },
    { code: 'gom', name: 'Konkani', flag: '🇮🇳' },
    { code: 'ko', name: 'Korean', flag: '🇰🇷' },
    { code: 'kri', name: 'Krio', flag: '🇸🇱' },
    { code: 'ku', name: 'Kurdish (Kurmanji)', flag: '🇹🇷' },
    { code: 'ckb', name: 'Kurdish (Sorani)', flag: '🇮🇶' },
    { code: 'ky', name: 'Kyrgyz', flag: '🇰🇬' },
    { code: 'lo', name: 'Lao', flag: '🇱🇦' },
    { code: 'la', name: 'Latin', flag: '🏛️' },
    { code: 'lv', name: 'Latvian', flag: '🇱🇻' },
    { code: 'ln', name: 'Lingala', flag: '🇨🇩' },
    { code: 'lt', name: 'Lithuanian', flag: '🇱🇹' },
    { code: 'lg', name: 'Luganda', flag: '🇺🇬' },
    { code: 'lb', name: 'Luxembourgish', flag: '🇱🇺' },
    { code: 'mk', name: 'Macedonian', flag: '🇲🇰' },
    { code: 'mai', name: 'Maithili', flag: '🇮🇳' },
    { code: 'mg', name: 'Malagasy', flag: '🇲🇬' },
    { code: 'ms', name: 'Malay', flag: '🇲🇾' },
    { code: 'ml', name: 'Malayalam', flag: '🇮🇳' },
    { code: 'mt', name: 'Maltese', flag: '🇲🇹' },
    { code: 'mi', name: 'Maori', flag: '🇳🇿' },
    { code: 'mr', name: 'Marathi', flag: '🇮🇳' },
    { code: 'mni-Mtei', name: 'Meiteilon (Manipuri)', flag: '🇮🇳' },
    { code: 'lus', name: 'Mizo', flag: '🇮🇳' },
    { code: 'mn', name: 'Mongolian', flag: '🇲🇳' },
    { code: 'my', name: 'Myanmar (Burmese)', flag: '🇲🇲' },
    { code: 'ne', name: 'Nepali', flag: '🇳🇵' },
    { code: 'no', name: 'Norwegian', flag: '🇳🇴' },
    { code: 'or', name: 'Odia (Oriya)', flag: '🇮🇳' },
    { code: 'om', name: 'Oromo', flag: '🇪🇹' },
    { code: 'ps', name: 'Pashto', flag: '🇦🇫' },
    { code: 'fa', name: 'Persian (فارسی)', flag: '🇮🇷' },
    { code: 'pl', name: 'Polish', flag: '🇵🇱' },
    { code: 'pt', name: 'Portuguese', flag: '🇵🇹' },
    { code: 'pa', name: 'Punjabi', flag: '🇮🇳' },
    { code: 'qu', name: 'Quechua', flag: '🇵🇪' },
    { code: 'ro', name: 'Romanian', flag: '🇷🇴' },
    { code: 'ru', name: 'Русский', flag: '🇷🇺' },
    { code: 'sm', name: 'Samoan', flag: '🇼🇸' },
    { code: 'sa', name: 'Sanskrit', flag: '🇮🇳' },
    { code: 'gd', name: 'Scots Gaelic', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
    { code: 'sr', name: 'Serbian', flag: '🇷🇸' },
    { code: 'st', name: 'Sesotho', flag: '🇱🇸' },
    { code: 'sn', name: 'Shona', flag: '🇿🇼' },
    { code: 'sd', name: 'Sindhi', flag: '🇵🇰' },
    { code: 'si', name: 'Sinhala', flag: '🇱🇰' },
    { code: 'sk', name: 'Slovak', flag: '🇸🇰' },
    { code: 'sl', name: 'Slovenian', flag: '🇸🇮' },
    { code: 'so', name: 'Somali', flag: '🇸🇴' },
    { code: 'es', name: 'Spanish', flag: '🇪🇸' },
    { code: 'su', name: 'Sundanese', flag: '🇮🇩' },
    { code: 'sw', name: 'Swahili', flag: '🇰🇪' },
    { code: 'sv', name: 'Swedish', flag: '🇸🇪' },
    { code: 'tg', name: 'Tajik', flag: '🇹🇯' },
    { code: 'ta', name: 'Tamil', flag: '🇮🇳' },
    { code: 'tt', name: 'Tatar', flag: '🇷🇺' },
    { code: 'te', name: 'Telugu', flag: '🇮🇳' },
    { code: 'th', name: 'Thai', flag: '🇹🇭' },
    { code: 'ti', name: 'Tigrinya', flag: '🇪🇷' },
    { code: 'ts', name: 'Tsonga', flag: '🇿🇦' },
    { code: 'tr', name: 'Turkish', flag: '🇹🇷' },
    { code: 'tk', name: 'Turkmen', flag: '🇹🇲' },
    { code: 'ak', name: 'Twi (Akan)', flag: '🇬🇭' },
    { code: 'uk', name: 'Українська', flag: '🇺🇦' },
    { code: 'ur', name: 'Urdu', flag: '🇵🇰' },
    { code: 'ug', name: 'Uyghur', flag: '🇨🇳' },
    { code: 'uz', name: 'Uzbek', flag: '🇺🇿' },
    { code: 'vi', name: 'Vietnamese', flag: '🇻🇳' },
    { code: 'cy', name: 'Welsh', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿' },
    { code: 'xh', name: 'Xhosa', flag: '🇿🇦' },
    { code: 'yi', name: 'Yiddish', flag: '🇮🇱' },
    { code: 'yo', name: 'Yoruba', flag: '🇳🇬' },
    { code: 'zu', name: 'Zulu', flag: '🇿🇦' }
  ];
window.TRANSLATION_LANGUAGES = app.vars.TRANSLATION_LANGUAGES;
  app.vars.UI_TRANSLATION_LANGUAGES = app.vars.TRANSLATION_LANGUAGES;
const UI_TRANSLATION_LANGUAGE_CODES = new Set(app.vars.UI_TRANSLATION_LANGUAGES.map(language => language.code));
['Vocal', 'Air', 'Bass'].forEach(type => {
    const slider = app.vars.el[`sliderHq${type}`];
    if (slider) {
      slider.min = -50;
      slider.max = 50;
      slider.value = app.vars.state.hqSettings[type.toLowerCase()];
    }
  });
if (app.vars.el.sliderScale) app.vars.el.sliderScale.value = app.vars.state.uiScale;
if (app.vars.el.valScale) app.vars.el.valScale.textContent = `${app.vars.state.uiScale}%`;
const savedFontScale = localStorage.getItem('ailu_font_scale') || '100';
const fontVal = parseInt(savedFontScale, 10) || 100;
if (app.vars.el.sliderFontScale) app.vars.el.sliderFontScale.value = fontVal.toString();
if (app.vars.el.valFontScale) app.vars.el.valFontScale.textContent = `${fontVal}%`;
document.documentElement.style.setProperty('--font-scale', ((fontVal / 100) * 0.95 * 1.25).toString());
const savedRadius = localStorage.getItem('ailu_corner_radius') || '16';
if (app.vars.el.sliderCornerRadius) app.vars.el.sliderCornerRadius.value = savedRadius;
if (app.vars.el.valCornerRadius) app.vars.el.valCornerRadius.textContent = savedRadius === '16' ? 'Default' : `${savedRadius}px`;
document.documentElement.style.setProperty('--md-shape-corner-l', `${savedRadius}px`);
document.documentElement.style.setProperty('--md-shape-corner-m', `${Math.max(0, parseInt(savedRadius) - 4)}px`);
window.isLyricsFullscreenOnly = isLyricsFullscreenOnly;
document.body.classList.toggle('lyrics-fullscreen-only', isLyricsFullscreenOnly());
applyReducedMotionSetting();
document.body.classList.toggle('hide-titlebar', !!getAdv('hide_titlebar', false));
document.body.classList.toggle('keep-bar-timestamps', !getAdv('autohide_timestamps', false));
document.body.classList.toggle('classic-sidebar', !!getAdv('classic_sidebar', false));
document.body.classList.toggle('classic-track-rows', localStorage.getItem('ailu_classic_track_rows') === '1');
document.body.classList.toggle('hide-sp-table-cols', localStorage.getItem('ailu_sp_table_cols') === '0');
document.body.classList.toggle('show-source-logo', localStorage.getItem('ailu_show_source_logo') === '1');
document.body.classList.toggle('art-font-on', localStorage.getItem('ailu_art_font') !== '0');
const npAlignInit = localStorage.getItem('ailu_np_align') || 'left';
document.body.classList.toggle('np-align-left', npAlignInit === 'left');
document.body.classList.toggle('np-align-center', npAlignInit === 'center');
document.body.classList.toggle('track-rows-compact', localStorage.getItem('ailu_track_row_style') === 'compact');
let titlebarRevealHideTimer = null;
let pointerY = Infinity;
const titlebar = document.querySelector('.titlebar');
const clearTitlebarRevealHideTimer = () => {
    if (titlebarRevealHideTimer) {
      clearTimeout(titlebarRevealHideTimer);
      titlebarRevealHideTimer = null;
    }
  };
const scheduleTitlebarRevealHide = (delay = 350) => {
    clearTitlebarRevealHideTimer();
    titlebarRevealHideTimer = setTimeout(() => {
      titlebarRevealHideTimer = null;
      if (pointerY > 48 || pointerY === Infinity) {
        document.body.classList.remove('titlebar-reveal');
      }
    }, delay);
  };
window.addEventListener('pointermove', (event) => {
    pointerY = event.clientY;
    if (!document.body.classList.contains('hide-titlebar')) return;
    if (pointerY <= 16) {
      clearTitlebarRevealHideTimer();
      if (!document.body.classList.contains('titlebar-reveal')) {
        document.body.classList.add('titlebar-reveal');
      }
    } else if (document.body.classList.contains('titlebar-reveal')) {
      if (pointerY <= 48) {
        clearTitlebarRevealHideTimer();
      } else if (!titlebarRevealHideTimer) {
        scheduleTitlebarRevealHide(350);
      }
    }
  }, { passive: true });
if (titlebar) {
    titlebar.addEventListener('pointerenter', clearTitlebarRevealHideTimer);
    titlebar.addEventListener('pointermove', clearTitlebarRevealHideTimer);
    titlebar.addEventListener('pointerleave', (event) => {
      if (document.body.classList.contains('hide-titlebar') && event.clientY > 40) {
        scheduleTitlebarRevealHide(350);
      }
    });
  }
document.addEventListener('mouseleave', (event) => {
    if (!document.body.classList.contains('hide-titlebar')) return;
    if (event.clientY > 0 && event.clientY <= 48) {
      return;
    }
    pointerY = Infinity;
    scheduleTitlebarRevealHide(600);
  });
window.addEventListener('blur', () => {
    if (!document.body.classList.contains('hide-titlebar')) return;
    pointerY = Infinity;
    scheduleTitlebarRevealHide(200);
  });
if (window.electronAPI && window.electronAPI.platform === 'darwin' && window.electronAPI.setWindowButtonsVisible) {
    let macButtonsVisible = null;
    const syncMacWindowButtons = () => {
      const cls = document.body.classList;
      const visible = !cls.contains('hide-titlebar') || cls.contains('titlebar-reveal');
      if (visible === macButtonsVisible) return;
      macButtonsVisible = visible;
      window.electronAPI.setWindowButtonsVisible(visible);
    };
    new MutationObserver(syncMacWindowButtons).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    syncMacWindowButtons();
  }
  app.vars.savedBannerBlur = parseInt(localStorage.getItem('ailu_banner_blur') || '3', 10);
  app.vars.savedBannerOpacity = parseInt(localStorage.getItem('ailu_banner_opacity') || '100', 10);
  app.vars.savedBannerFade = parseInt(localStorage.getItem('ailu_banner_fade') || '100', 10);
  app.vars.savedBannerFit = localStorage.getItem('ailu_banner_fit') || 'zoom';
document.documentElement.style.setProperty('--banner-blur', `${app.vars.savedBannerBlur}px`);
document.documentElement.style.setProperty('--banner-opacity', `${app.vars.savedBannerOpacity / 100}`);
document.documentElement.style.setProperty('--banner-fade-base', `${app.vars.savedBannerFade}%`);
document.documentElement.style.setProperty('--banner-fade-end', `${app.vars.savedBannerFade}%`);
app.fn.applyBannerFit(app.vars.savedBannerFit);
applyUiOpacity();
app.fn.updateThemeFromState();
if (app.vars.state.themeMode !== 'auto') {
    if (app.vars.el.sliderIntensity) app.vars.el.sliderIntensity.value = app.vars.state.themeIntensity;
    if (app.vars.el.valIntensity) app.vars.el.valIntensity.textContent = app.vars.state.themeIntensity + '%';
    if (app.vars.el.sliderBrightness) app.vars.el.sliderBrightness.value = app.vars.state.themeBrightness;
    if (app.vars.el.valBrightness) app.vars.el.valBrightness.textContent = app.vars.state.themeBrightness + '%';
  }
  railDrawer = document.getElementById('rail-drawer');
  app.vars.sidebarEl = document.querySelector('.sidebar');
  btnTogglePresets = document.getElementById('btn-toggle-presets-drawer');
  btnTogglePlaylists = document.getElementById('btn-toggle-playlists-drawer');
const btnCloseDrawer = document.getElementById('btn-close-rail-drawer');
  sectionPresets = document.getElementById('drawer-section-presets');
  sectionPlaylists = document.getElementById('drawer-section-playlists');
  drawerTitle = document.getElementById('rail-drawer-title');
  app.vars.openDrawerState = null;
  activeDrawerMode = null;
  railDrawerCloseTimeout = null;
if (btnTogglePresets) {
    btnTogglePresets.addEventListener('click', (e) => {
      e.stopPropagation();
      app.vars.openDrawerState = app.vars.openDrawerState === 'presets' ? null : 'presets';
      applyDrawerState(btnTogglePresets);
    });
  }
if (btnTogglePlaylists) {
    btnTogglePlaylists.addEventListener('click', (e) => {
      e.stopPropagation();
      app.vars.openDrawerState = app.vars.openDrawerState === 'playlists' ? null : 'playlists';
      applyDrawerState(btnTogglePlaylists);
    });
  }
if (btnCloseDrawer) {
    btnCloseDrawer.addEventListener('click', () => closeDrawer());
  }
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && app.vars.openDrawerState) closeDrawer();
  });
const resumeAudioOnce = () => {
    app.fn.initAudioContext();
    document.removeEventListener('click', resumeAudioOnce);
    document.removeEventListener('keydown', resumeAudioOnce);
  };
document.addEventListener('click', resumeAudioOnce);
document.addEventListener('keydown', resumeAudioOnce);
document.addEventListener('click', (e) => {
    if (app.vars.openDrawerState && railDrawer) {
      const btnSbPresets = document.getElementById('btn-sb-presets');
      if (!railDrawer.contains(e.target) &&
        (!btnTogglePresets || !btnTogglePresets.contains(e.target)) &&
        (!btnTogglePlaylists || !btnTogglePlaylists.contains(e.target)) &&
        (!btnSbPresets || !btnSbPresets.contains(e.target))) {
        closeDrawer();
      }
    }
  });
document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('button, .chip-btn, .mix-card, .track-row, .rail-icon-btn, .preset-chip');
    if (!el || el.closest('.settings-nav-btn')) return;
    el.classList.add('pressed');
    const release = () => {
      document.removeEventListener('pointerup', release, true);
      document.removeEventListener('pointercancel', release, true);
      el.classList.remove('pressed');
    };
    document.addEventListener('pointerup', release, true);
    document.addEventListener('pointercancel', release, true);
  }, true);
const RIPPLE_SEL = '.btn-pill-primary, .btn-outline-pill, .btn-icon-pill, .chip-btn, .preset-chip, .theme-mode-btn, .titlebar-btn';
document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || document.body.classList.contains('perf')) return;
    const el = e.target.closest(RIPPLE_SEL);
    if (!el || el.disabled || el.closest('#sidebar, .sidebar, #playbar, .playbar, #btn-back-album, .btn-back-artist, #btn-back-playlists, #btn-back-artist-cat, .settings-nav-btn, .audio-tab, .playback-controls, .tvk-controls, .control-btn, .btn-play-pause, #btn-shuffle, #btn-repeat, #btn-prev, #btn-next, #btn-tvk-shuffle, #btn-tvk-prev, #btn-tvk-play, #btn-tvk-next, #btn-tvk-repeat, .track-row, .mix-card, .track-card, .sp-card, .sp-tile, .song-card')) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    requestAnimationFrame(() => {
      if (!el.isConnected) return;
      const r = el.getBoundingClientRect();
      let host = el.querySelector(':scope > .ripple-host');
      if (!host) {
        host = document.createElement('span'); host.className = 'ripple-host'; el.appendChild(host);
      }
      const size = Math.hypot(Math.max(clientX - r.left, r.right - clientX), Math.max(clientY - r.top, r.bottom - clientY)) * 2;
      const d = document.createElement('span'); d.className = 'ripple';
      d.style.cssText = `width:${size}px;height:${size}px;left:${clientX - r.left - size / 2}px;top:${clientY - r.top - size / 2}px`;
      host.appendChild(d);
      d.addEventListener('animationend', () => d.remove());
    });
  }, true);
if (app.vars.el.btnEditCurrentTrack) app.vars.el.btnEditCurrentTrack.addEventListener('click', openTrackRenameDialog);
if (app.vars.el.btnCancelRenameTrack) app.vars.el.btnCancelRenameTrack.addEventListener('click', () => {
    app.vars.state.renamingTrack = null;
    app.fn.closeModal(app.vars.el.renameTrackModal);
  });
if (app.vars.el.btnConfirmRenameTrack) {
    app.vars.el.btnConfirmRenameTrack.addEventListener('click', () => {
      const newTitle = app.vars.el.inputRenameTitle ? app.vars.el.inputRenameTitle.value.trim() || 'Untitled track' : 'Untitled track';
      const newArtist = app.vars.el.inputRenameArtist ? app.vars.el.inputRenameArtist.value.trim() || 'Unknown artist' : 'Unknown artist';
      const newAlbum = document.getElementById('rename-track-album')?.value.trim() || '';
      const newUrl = document.getElementById('rename-track-url')?.value.trim() || '';

      const targetTrack = app.vars.state.renamingTrack || app.vars.state.currentTrack;
      const prevUrl = targetTrack?.url || '';
      const urlChanged = Boolean(targetTrack && newUrl !== prevUrl);

      const ytMatch = newUrl.match(/(?:[?&]v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      const ytId = ytMatch ? ytMatch[1] : null;


      const origCanonicalId = targetTrack ? app.fn.getTrackCanonicalId(targetTrack) : '';
      if (origCanonicalId) {
        app.fn.saveTrackRename(origCanonicalId, newTitle, newArtist, newAlbum, newUrl);
      }

      const applyUpdatesToTrack = (t) => {
        if (!t) return;
        t.title = newTitle;
        t.artist = newArtist;
        t.album = newAlbum;
        t.url = newUrl;
        if (urlChanged) {
          delete t._preloadedStreamUrl;
          delete t.resolvedYtId;
        }
        if (ytId) {
          t.id = ytId;
          t.resolvedYtId = ytId;
        }
      };

      if (targetTrack) {
        applyUpdatesToTrack(targetTrack);
        const newCanonicalId = app.fn.getTrackCanonicalId(targetTrack);
        if (newCanonicalId && newCanonicalId !== origCanonicalId) {
          app.fn.saveTrackRename(newCanonicalId, newTitle, newArtist, newAlbum, newUrl);
        }
      }

      const isCurrentPlayingTarget = app.vars.state.currentTrack && targetTrack && (
        app.vars.state.currentTrack === targetTrack ||
        app.fn.isSameTrack(app.vars.state.currentTrack, targetTrack) ||
        (origCanonicalId && app.fn.getTrackCanonicalId(app.vars.state.currentTrack) === origCanonicalId)
      );

      if (app.vars.state.currentTrack && isCurrentPlayingTarget) {
        applyUpdatesToTrack(app.vars.state.currentTrack);
        app.fn.updateNowPlayingUI(app.vars.state.currentTrack);
      }

      const updateArr = (arr) => {
        let updated = false;
        if (!Array.isArray(arr)) return false;
        arr.forEach(t => {
          if (!t) return;
          const matchTarget = (targetTrack?.id && t.id === targetTrack.id) ||
                              (origCanonicalId && app.fn.getTrackCanonicalId(t) === origCanonicalId) ||
                              (targetTrack && app.fn.isSameTrack(t, targetTrack));
          if (matchTarget) {
            applyUpdatesToTrack(t);
            updated = true;
          }
        });
        return updated;
      };

      if (updateArr(app.vars.state.history)) localStorage.setItem('devsize_history', JSON.stringify(app.vars.state.history));
      if (updateArr(app.vars.state.favorites)) localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
      if (updateArr(app.vars.state.queue)) app.fn.renderQueueView();

      if (Array.isArray(app.vars.state.playlists)) {
        let plChanged = false;
        app.vars.state.playlists.forEach(pl => {
          if (Array.isArray(pl.tracks) && updateArr(pl.tracks)) plChanged = true;
        });
        if (plChanged) localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
      }

      if (isCurrentPlayingTarget) {
        if (urlChanged) {
          app.fn.playTrack(app.vars.state.currentTrack);
        }
      }

      if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
      if (app.vars.state.currentView === 'playlist-detail' && typeof window.renderPlaylistDetailView === 'function' && app.vars.state.selectedPlaylist) window.renderPlaylistDetailView(app.vars.state.selectedPlaylist);
      if (app.vars.state.currentView === 'history' && typeof app.fn.renderHistoryView === 'function') app.fn.renderHistoryView();

      app.fn.sendStateToServer();
      app.fn.sendDiscordRpcUpdate(app.vars.state.currentTrack, app.vars.state.isPlaying);
      app.fn.updateMediaSession();

      if (app.vars.el.renameTrackModal) app.fn.closeModal(app.vars.el.renameTrackModal);
      app.vars.state.renamingTrack = null;
      app.vars.showToast('Track info updated', 'info');
    });
  }
  app.vars.audioEngine = new window.AiluAudioEngine();
window.audioEngine = app.vars.audioEngine;
  app.vars.hlsInstance = null;
app.vars.animationFrameId = null;
  app.vars.lastKnownAudioTime = 0;
  app.vars.lastAudioTimePerf = 0;
}
