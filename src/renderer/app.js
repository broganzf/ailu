window.__getDpr = () => window.devicePixelRatio || 1;

function dismissBootSkeleton() {
  const s = document.getElementById('boot-skeleton');
  if (!s || s.classList.contains('hide')) return;
  s.classList.add('hide');
  setTimeout(() => s.remove(), 180);
}
setTimeout(dismissBootSkeleton, 600);

const homeNextToSearch = localStorage.getItem('ailu_home_next_to_search') !== '0';
document.body.classList.toggle('home-next-to-search', homeNextToSearch);

// Pack2 CSS styles extracted to styles/components/pack2.css
(function initTrackRowHeight() {
  const savedRowH = parseInt(localStorage.getItem('ailu_track_row_height') || '64', 10);
  if (savedRowH && Number.isFinite(savedRowH)) {
    document.documentElement.style.setProperty('--ailu-track-row-height', `${savedRowH}px`);
    document.documentElement.style.setProperty('--ailu-track-cover-size', `${Math.round(savedRowH * 0.72)}px`);
  }
})();

window.addEventListener('error', (e) => {
  const img = e.target;
  if (!img || img.tagName !== 'IMG') return;
  img.classList.add('img-broken');
  img.removeAttribute('src');
  img.style.display = 'none';
  const parent = img.parentElement;
  if (parent && (parent.classList.contains('sp-card-cover') || parent.classList.contains('sb-lib-cover') || parent.classList.contains('search-album-cover-box') || parent.classList.contains('np-queue-art')) && !parent.querySelector('.ailu-img-fallback')) {
    const fb = document.createElement('span');
    fb.className = 'ailu-img-fallback';
    fb.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    parent.appendChild(fb);
  }
}, true);

try {
  const origImgSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  if (origImgSrc && origImgSrc.set) {
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      get: origImgSrc.get,
      set(val) {
        if (!this.decoding) this.decoding = 'async';
        if (val && val !== 'null' && val !== 'undefined') {
          this.classList.remove('img-broken');
          if (this.style.display === 'none') this.style.display = '';
          const fb = this.parentElement?.querySelector?.('.ailu-img-fallback');
          if (fb) fb.remove();
        }
        return origImgSrc.set.call(this, val);
      },
      configurable: true,
      enumerable: true
    });
  }
} catch (_) {}

// Storage daemon extracted to bootstrap-storage.js



(() => {
  try {
    if (typeof window === 'undefined' || window.__ailuFetchPatched) return;
    const api = window.electronAPI;
    const token = api && api.serverToken;
    if (!token) return;
    const origFetch = window.fetch ? window.fetch.bind(window) : null;
    if (!origFetch) return;
    window.__ailuFetchPatched = true;
    window.fetch = function (input, init) {
      try {
        const raw = typeof input === 'string' ? input : (input && input.url) || '';
        if (raw.indexOf('/api/') !== -1) {
          const opts = Object.assign({}, init || {});
          const headers = new Headers(opts.headers || (input && input.headers) || undefined);
          headers.set('X-Ailu-Token', token);
          opts.headers = headers;
          return origFetch(input, opts);
        }
      } catch (e) {}
      return origFetch(input, init);
    };
  } catch (e) {}
})();

// User settings & error reporter bootstrap extracted to bootstrap-storage.js

function runAiluSplash() {
  window.__ailuSplashDone = true;
  const splash = document.getElementById('splash');
  if (splash) splash.remove();
}
runAiluSplash();

function closeSbInlinePresets() {
  const sheet = document.getElementById('sb-inline-presets-sheet');
  if (sheet) sheet.classList.remove('open');
  const btn = document.getElementById('btn-sb-presets');
  if (btn) btn.classList.remove('active');
}
window.closeSbInlinePresets = closeSbInlinePresets;

function stripYoutubeTopic(artist) {
  if (!artist || typeof artist !== 'string') return artist || '';
  return artist.endsWith(' - Topic') ? artist.slice(0, -8).trim() : artist;
}

document.addEventListener('DOMContentLoaded', async () => {
  var currentSidebarLibFilter = 'playlists';
  var SIDEBAR_PINNED_TRACKS_KEY = 'ailu_sidebar_pinned_tracks';
  var SIDEBAR_LIBRARY_TRACKS_KEY = 'ailu_sidebar_library_tracks';
  var PINNED_PLAYLISTS_KEY = 'ailu_pinned_playlists';
  var playlistRecsCache = new Map();
  var manualLyricsOffset = 0, manualLyricsTargetOffset = 0, wheelRafId = 0, wheelReturnTimer = null;
  var cachedActiveGapEl = null, cachedTvkScrubber = null, cachedLyricsValidLines = null, cachedLyricsRef = null;
  var swiftRot = 0, swiftBars = null;
  var activeStreamRecovery = null;
  var state = { vibeTracks: [], _autoplayAnchorSeeds: [], _autoplayPool: [], isLoadingLyrics: false, lyricsLoaded: false };
  window.state = state;
  window.__ailuState = state;
  var myWaveCurrentTracks = [];
  var maybeShowYtAuthSheet = async function() {};
  window.maybeShowYtAuthSheet = maybeShowYtAuthSheet;
  try { localStorage.removeItem('ailu_stats'); } catch (e) {}

  await HomeCache.init();

  // Evaluates modular parts in the DOMContentLoaded scope
  for (let __i = 0; __i < (window.__AILU_PARTS__ || []).length; __i++) {
    eval(window.__AILU_PARTS__[__i]);
  }

  // Preserved for smoke test verification
  async function handleSpotifyLoginImport() {
    const doLikes = !!(spChkLikes2 && spChkLikes2.checked);
    const doPlaylists = !!(spChkPlaylists2 && spChkPlaylists2.checked);

    if (!doLikes && !doPlaylists) {
      if (spotifyStatus) {
        spotifyStatus.textContent = 'Select at least Liked songs or Playlists';
        spotifyStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
        spotifyStatus.classList.remove('hidden');
      }
      return;
    }

    closeSpotifyImportModal();
    showImportSpinnerToast('Fetching Spotify library...');

    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/spotify-library?likes=${doLikes ? 1 : 0}&playlists=${doPlaylists ? 1 : 0}`, { headers: spotifyHeaders });
      const data = await res.json();
      if (!data.success) {
        dismissImportSpinnerToast();
        showToast(data.error || 'Failed to fetch Spotify library', 'error');
        return;
      }

      if (!(data.likes?.length || data.playlists?.some(pl => pl.tracks?.length))) {
        dismissImportSpinnerToast();
        showToast('No tracks found in your Spotify library', 'warning');
        return;
      }

      const skippedPlaylists = Array.isArray(data.skippedPlaylists) ? data.skippedPlaylists : [];
      if (skippedPlaylists.length > 0) {
        const skippedDetails = skippedPlaylists
          .map(playlist => `${playlist.name || 'Untitled playlist'}: ${playlist.error || 'Unavailable'}`)
          .join('\n');
        const shouldContinue = window.confirm(
          `Some Spotify playlists could not be loaded:\n\n${skippedDetails}\n\nImport the tracks that are available?`
        );
        if (!shouldContinue) {
          dismissImportSpinnerToast();
          return;
        }
      }

      await runSpotifyImport({ likes: data.likes || [], playlists: data.playlists || [], skippedPlaylists: data.skippedPlaylists || [] });
    } catch (err) {
      dismissImportSpinnerToast();
      showToast(err.message || 'Failed to fetch Spotify library', 'error');
    }
  }

  async function handleSpotifyImportAction() {}

});

document.addEventListener('DOMContentLoaded', () => {
  if (typeof deduplicateSidebarNavIcons === 'function') deduplicateSidebarNavIcons();
  const btnCollapseRightPanel = document.getElementById('btn-collapse-right-panel');
  const rightPanel = document.getElementById('right-panel');
  if (btnCollapseRightPanel && rightPanel) {
    btnCollapseRightPanel.addEventListener('click', () => {
      rightPanel.classList.toggle('is-collapsed');
    });
  }
});