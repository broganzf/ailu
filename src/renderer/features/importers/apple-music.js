import { app } from '../../runtime/app-context.js';


function parseAppleDuration(val) {
    if (val == null) return undefined;
    const s = String(val).trim();
    if (!s) return undefined;
    if (s.includes(':')) {
      const parts = s.split(':').map(Number);
      if (parts.some(isNaN)) return undefined;
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    const n = Number(s);
    if (!isNaN(n)) return n > 1000 ? Math.round(n / 1000) : Math.round(n);
    return undefined;
  }

function parseAppleCSV(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) return { headers: [], rows: [] };
    const delim = lines[0].includes('\t') ? '\t' : (lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',');
    function splitRow(row) {
      const res = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < row.length; i++) {
        const c = row[i];
        if (c === '"') {
          if (inQuotes && row[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if (c === delim && !inQuotes) {
          res.push(cur.trim());
          cur = '';
        } else cur += c;
      }
      res.push(cur.trim());
      return res;
    }
    const headers = splitRow(lines[0]).map(h => h.toLowerCase().replace(/['"]/g, ''));
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitRow(lines[i]);
      const row = {};
      for (let j = 0; j < headers.length; j++) row[headers[j]] = cols[j] || '';
      rows.push(row);
    }
    return { headers, rows };
  }

function parseAppleExportCSV(text) {
    const { headers, rows } = parseAppleCSV(text);
    const titleCol = headers.find(h => /^(title|name|track\s*name|song(\s*name)?|track\s*description)$/i.test(h)) || headers.find(h => /(title|song|track)/i.test(h));
    const artistCol = headers.find(h => /^(artist(\s*name)?|artist\(s\)|creator|uploader)$/i.test(h)) || headers.find(h => /artist/i.test(h));
    const durCol = headers.find(h => /(duration|time|length)/i.test(h));
    const plCol = headers.find(h => /(playlist(\s*name)?|container(\s*description|\s*name)?)/i.test(h));

    const likes = [];
    const playlistsMap = new Map();

    for (const r of rows) {
      const title = titleCol ? r[titleCol] : '';
      const artist = artistCol ? r[artistCol] : '';
      if (!title || !artist) continue;
      const dur = durCol ? parseAppleDuration(r[durCol]) : undefined;
      const pl = plCol ? r[plCol].trim() : '';
      const track = { title: title.trim(), artist: artist.trim(), duration: dur };
      if (pl) {
        if (!playlistsMap.has(pl)) playlistsMap.set(pl, []);
        playlistsMap.get(pl).push(track);
      } else {
        likes.push(track);
      }
    }
    const playlists = [];
    for (const [name, tracks] of playlistsMap.entries()) playlists.push({ name, tracks });
    return { likes, playlists };
  }

function parseAppleExportJSON(json) {
    const likes = [];
    const playlistsMap = new Map();

    function walk(node, currentPl = '') {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item, currentPl);
        return;
      }

      let pl = currentPl;
      if (node.playlistName || node.playlist || node['playlist name']) {
        pl = node.playlistName || node.playlist || node['playlist name'];
      }

      if (Array.isArray(node.tracks) && (node.name || node.title)) {
        const pName = node.name || node.title;
        for (const t of node.tracks) walk(t, pName);
        return;
      }
      if (Array.isArray(node.items) && (node.name || node.title)) {
        const pName = node.name || node.title;
        for (const t of node.items) walk(t, pName);
        return;
      }

      const title = String(node.title || node.name || node.trackName || node.song || node['track name'] || node['song name'] || '').trim();
      const artist = String(node.artistName || node.artist || node.artist_name || node['artist name'] || '').trim();
      const durRaw = node.durationInMillis || node.duration || node.duration_ms || node.time || node.trackDuration;
      const duration = parseAppleDuration(durRaw);

      if (title && artist && (node.type === 'song' || node.type === 'songs' || duration || pl || node.contentDescriptor)) {
        const track = { title, artist, duration };
        if (pl) {
          if (!playlistsMap.has(pl)) playlistsMap.set(pl, []);
          playlistsMap.get(pl).push(track);
        } else {
          likes.push(track);
        }
        return;
      }

      for (const k of Object.keys(node)) {
        walk(node[k], pl);
      }
    }

    walk(json);
    const playlists = [];
    for (const [name, tracks] of playlistsMap.entries()) playlists.push({ name, tracks });
    return { likes, playlists };
  }

function setAppleImportMode(mode) {
    app.vars.currentAppleImportMode = mode || 'link';
    if (app.vars.appleModesContainer) {
      app.vars.appleModesContainer.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === app.vars.currentAppleImportMode);
      });
    }
    app.fn.clearImportError(app.vars.appleLinkError);
    if (app.vars.appleModal) {
      app.vars.appleModal.querySelectorAll('.sp-pane').forEach(pane => {
        pane.classList.toggle('hidden', pane.dataset.mode !== app.vars.currentAppleImportMode);
      });
    }
    if (app.vars.appleStatus) {
      app.vars.appleStatus.classList.add('hidden');
      app.vars.appleStatus.textContent = '';
      app.vars.appleStatus.style.color = '';
    }
    if (app.vars.btnConfirmAppleImport && app.vars.btnConfirmAppleImport.dataset.action !== 'done') {
      app.vars.btnConfirmAppleImport.disabled = false;
    }
  }

function openAppleImportModal() {
    if (!app.vars.appleModal) return;
    setAppleImportMode('link');
    app.vars.parsedAppleExport = { likes: [], playlists: [] };
    if (app.vars.appleFileInput) app.vars.appleFileInput.value = '';
    if (app.vars.appleFileInfo) app.vars.appleFileInfo.textContent = 'No files selected';
    if (app.vars.appleChkContainer) app.vars.appleChkContainer.classList.add('hidden');
    if (app.vars.appleChkLikes) { app.vars.appleChkLikes.checked = true; app.vars.appleChkLikes.disabled = false; }
    if (app.vars.appleChkPlaylists) { app.vars.appleChkPlaylists.checked = true; app.vars.appleChkPlaylists.disabled = false; }
    if (app.vars.appleFileSummary) { app.vars.appleFileSummary.classList.add('hidden'); app.vars.appleFileSummary.textContent = ''; }
    if (app.vars.btnApplePickFiles) app.vars.btnApplePickFiles.disabled = false;
    if (app.vars.appleImportUrl) {
      app.vars.appleImportUrl.value = '';
      app.vars.appleImportUrl.disabled = false;
    }
    app.fn.clearImportError(app.vars.appleLinkError);
    if (app.vars.appleTargetTrigger) app.vars.appleTargetTrigger.disabled = false;
    if (app.vars.appleImportTarget) {
      app.vars.appleImportTarget.disabled = false;
      app.vars.appleImportTarget.innerHTML = '<option value="new">New playlist (Apple Music name)</option>';
      app.vars.state.playlists.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        app.vars.appleImportTarget.appendChild(opt);
      });
      app.vars.appleImportTarget.value = 'new';
    }
    if (app.vars.appleTargetMenu) {
      app.vars.appleTargetMenu.innerHTML = '<button class="m3-dropdown-option selected" data-value="new" type="button">New playlist (Apple Music name)</button>';
      if (app.vars.appleTargetLabel) app.vars.appleTargetLabel.textContent = 'New playlist (Apple Music name)';
      app.vars.state.playlists.forEach(p => {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = 'm3-dropdown-option';
        opt.dataset.value = p.id;
        opt.textContent = p.name || 'untitled';
        app.vars.appleTargetMenu.appendChild(opt);
      });
      app.fn.attachDropdownSearch(app.vars.appleTargetMenu);
      app.vars.appleTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = opt.dataset.value;
          if (app.vars.appleImportTarget) app.vars.appleImportTarget.value = val;
          if (app.vars.appleTargetLabel) app.vars.appleTargetLabel.textContent = opt.textContent;
          app.vars.appleTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
          opt.classList.add('selected');
          if (app.vars.appleTargetDropdown) app.vars.appleTargetDropdown.classList.remove('open');
        });
      });
    }
    if (app.vars.appleProgressWrap) app.vars.appleProgressWrap.classList.add('hidden');
    if (app.vars.appleWavyContainer) app.vars.appleWavyContainer.innerHTML = '';
    if (app.vars.appleStatus) {
      app.vars.appleStatus.classList.add('hidden');
      app.vars.appleStatus.textContent = '';
      app.vars.appleStatus.style.color = '';
    }
    if (app.vars.btnConfirmAppleImport) {
      app.vars.btnConfirmAppleImport.disabled = false;
      if (app.vars.appleBtnIcon) app.vars.appleBtnIcon.classList.remove('hidden');
      if (app.vars.appleBtnText) app.vars.appleBtnText.textContent = 'Import from Apple Music';
      app.vars.btnConfirmAppleImport.dataset.action = 'import';
    }
    if (app.vars.btnCancelAppleImport) app.vars.btnCancelAppleImport.disabled = false;
    if (app.vars.appleModal) app.vars.appleModal._openedFromCpm = false;
    app.fn.openModal(app.vars.appleModal);
    if (app.vars.appleImportUrl) app.vars.appleImportUrl.focus();
  }

function closeAppleImportModal() {
    if (app.vars.appleModal) app.fn.closeModal(app.vars.appleModal);
  }

async function handleAppleImportAction() {
    if (app.vars.currentAppleImportMode === 'file') {
      const hasLikes = app.vars.parsedAppleExport.likes.length > 0;
      const hasPlaylists = app.vars.parsedAppleExport.playlists.length > 0;
      let likesToImport = [];
      let playlistsToImport = [];

      if (hasLikes && hasPlaylists) {
        if (app.vars.appleChkLikes && app.vars.appleChkLikes.checked) likesToImport = app.vars.parsedAppleExport.likes;
        if (app.vars.appleChkPlaylists && app.vars.appleChkPlaylists.checked) playlistsToImport = app.vars.parsedAppleExport.playlists;
      } else if (hasPlaylists) {
        playlistsToImport = app.vars.parsedAppleExport.playlists;
      } else if (hasLikes) {
        likesToImport = app.vars.parsedAppleExport.likes;
      }

      const totalItemsCount = likesToImport.length + playlistsToImport.reduce((acc, p) => acc + (p.tracks ? p.tracks.length : 0), 0);
      if (totalItemsCount === 0) {
        if (app.vars.appleStatus) {
          app.vars.appleStatus.textContent = 'No tracks selected or found to import';
          app.vars.appleStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
          app.vars.appleStatus.classList.remove('hidden');
        }
        return;
      }

      closeAppleImportModal();
      app.fn.showImportSpinnerToast('Importing Apple Music files...');

      const hasBusy = typeof window.beginBusy === 'function';
      if (hasBusy) window.beginBusy('import');

      try {
        if (likesToImport.length > 0) {
          const foundLikes = await app.fn.matchSpotifyTracks(likesToImport, 'Liked Songs');
          let addedFav = false;
          for (const track of foundLikes) {
            if (!app.vars.state.favorites.some(f => app.fn.isSameTrack(f, track))) {
              app.vars.state.favorites.push(app.fn.stampAddedAt(track));
              addedFav = true;
            }
          }
          if (addedFav) {
            localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
            app.fn.updateFavoritesBadge();
            app.fn.updateFavoriteIcon();
            if (app.vars.state.currentView === 'favorites') app.fn.renderFavoritesView();
            app.fn.hydrateMissingPlaylistCovers(app.vars.state.favorites);
          }
        }

          for (const pl of playlistsToImport) {
            const found = await app.fn.matchSpotifyTracks(pl.tracks || [], pl.name || 'Playlist');
            app.fn.createPlaylist(pl.name, found, pl.cover || '', {
              importedPlatform: 'apple',
              importedAt: Date.now()
            });
          }
      } catch (err) {
        app.fn.dismissImportSpinnerToast();
        app.vars.showToast(err.message || 'Failed to import tracks', 'error');
      } finally {
        if (app.vars.btnConfirmAppleImport) app.vars.btnConfirmAppleImport.disabled = false;
        if (app.vars.btnCancelAppleImport) app.vars.btnCancelAppleImport.disabled = false;
        if (app.vars.btnApplePickFiles) app.vars.btnApplePickFiles.disabled = false;
        if (app.vars.appleChkLikes) app.vars.appleChkLikes.disabled = false;
        if (app.vars.appleChkPlaylists) app.vars.appleChkPlaylists.disabled = false;
        if (hasBusy && typeof window.endBusy === 'function') window.endBusy('import');
      }
      return;
    }

    const url = app.vars.appleImportUrl ? app.vars.appleImportUrl.value.trim() : '';
    if (!url) {
      const errInfo = app.fn.classifyImportError('apple', 404, 'invalid apple music playlist url');
      app.fn.showImportError(app.vars.appleLinkError, errInfo);
      return;
    }

    app.fn.clearImportError(app.vars.appleLinkError);
    const targetVal = app.vars.appleImportTarget ? app.vars.appleImportTarget.value : 'new';
    closeAppleImportModal();
    app.fn.showImportSpinnerToast('Importing playlist...');

    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/apple-import?url=${encodeURIComponent(url)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        app.fn.dismissImportSpinnerToast();
        const errInfo = app.fn.classifyImportError('apple', res.status, data);
        app.vars.showToast(errInfo.userMessage || 'Failed to import Apple Music playlist', 'error');
        return;
      }

      const tracks = data.tracks;
      const foundTracks = await app.fn.matchSpotifyTracks(tracks, data.name || 'Apple Music Playlist', null, { playlistCover: '' });

      if (targetVal === 'new') {
        app.fn.createPlaylist(data.name || 'Apple Music Playlist', foundTracks, data.cover || '', {
          syncUrl: url,
          syncPlatform: 'apple',
          importedPlatform: 'apple',
          importedAt: Date.now()
        });
      } else {
        const pl = app.vars.state.playlists.find(p => p.id === targetVal);
        if (pl) {
          if (!pl.cover && data.cover) pl.cover = data.cover;
          const existingIds = new Set(pl.tracks.map(t => t.id));
          const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
          pl.tracks.push(...newTracks.map(app.fn.stampAddedAt));
          localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
          app.fn.renderPlaylistsList();
          app.fn.hydrateMissingPlaylistCovers(pl);
        }
      }
    } catch (err) {
      app.fn.dismissImportSpinnerToast();
      const errInfo = app.fn.classifyImportError('apple', err, err.message);
      app.vars.showToast(errInfo.userMessage || 'Failed to import Apple Music playlist', 'error');
    }
  }

async function importAppleTracksDirect(payload) {
    if (!payload) return null;
    try {
      let data = payload;
      if (!Array.isArray(data.tracks) || data.tracks.length === 0) {
        if (!data.url) return null;
        app.fn.showImportSpinnerToast('Importing Apple Music playlist...');
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/apple-import?url=${encodeURIComponent(data.url)}`);
        const fetched = await res.json().catch(() => ({}));
        if (!res.ok || !fetched.success || !Array.isArray(fetched.tracks) || fetched.tracks.length === 0) {
          app.fn.dismissImportSpinnerToast();
          app.vars.showToast(fetched.error || 'Failed to import Apple Music playlist', 'error');
          return null;
        }
        data = { url: data.url, name: fetched.name, cover: fetched.cover, tracks: fetched.tracks };
      } else {
        app.fn.showImportSpinnerToast(`Importing "${data.name || 'Apple Music Playlist'}"...`);
      }

      const foundTracks = await app.fn.matchSpotifyTracks(data.tracks, data.name || 'Apple Music Playlist', null, { playlistCover: data.cover || '' });
      const created = app.fn.createPlaylist(data.name || 'Apple Music Playlist', foundTracks, data.cover || '', {
        syncUrl: data.url || '',
        syncPlatform: data.url ? 'apple' : '',
        importedPlatform: 'apple',
        importedAt: Date.now()
      });
      return created;
    } catch (err) {
      app.fn.dismissImportSpinnerToast();
      const errInfo = app.fn.classifyImportError('apple', err, err.message);
      app.vars.showToast(errInfo.userMessage || 'Failed to import Apple Music playlist', 'error');
      return null;
    }
  }

export function register() {
  app.fn.openAppleImportModal = openAppleImportModal;
  app.fn.setAppleImportMode = setAppleImportMode;
  app.fn.importAppleTracksDirect = importAppleTracksDirect;
}

export async function init() {
if (app.vars.appleModesContainer) {
    app.vars.appleModesContainer.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        setAppleImportMode(btn.dataset.mode);
      });
    });
  }
if (app.vars.btnApplePickFiles && app.vars.appleFileInput) {
    app.vars.btnApplePickFiles.addEventListener('click', () => {
      app.vars.appleFileInput.click();
    });

    app.vars.appleFileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      app.vars.parsedAppleExport = { likes: [], playlists: [] };
      const names = [];
      for (const file of files) {
        names.push(file.name);
        try {
          const text = await file.text();
          if (file.name.toLowerCase().endsWith('.json')) {
            const json = JSON.parse(text);
            const res = parseAppleExportJSON(json);
            app.vars.parsedAppleExport.likes.push(...res.likes);
            app.vars.parsedAppleExport.playlists.push(...res.playlists);
          } else {
            const res = parseAppleExportCSV(text);
            app.vars.parsedAppleExport.likes.push(...res.likes);
            app.vars.parsedAppleExport.playlists.push(...res.playlists);
          }
        } catch (err) {}
      }
      if (app.vars.appleFileInfo) app.vars.appleFileInfo.textContent = names.join(', ');

      const hasLikes = app.vars.parsedAppleExport.likes.length > 0;
      const hasPlaylists = app.vars.parsedAppleExport.playlists.length > 0;

      if (hasLikes && hasPlaylists) {
        if (app.vars.appleChkContainer) app.vars.appleChkContainer.classList.remove('hidden');
        if (app.vars.appleChkLikes) { app.vars.appleChkLikes.checked = true; app.vars.appleChkLikes.disabled = false; }
        if (app.vars.appleChkPlaylists) { app.vars.appleChkPlaylists.checked = true; app.vars.appleChkPlaylists.disabled = false; }
        if (app.vars.appleFileSummary) {
          app.vars.appleFileSummary.classList.remove('hidden');
          app.vars.appleFileSummary.textContent = `Found ${app.vars.parsedAppleExport.likes.length} liked songs and ${app.vars.parsedAppleExport.playlists.length} playlists`;
        }
      } else {
        if (app.vars.appleChkContainer) app.vars.appleChkContainer.classList.add('hidden');
        if (app.vars.appleFileSummary) {
          app.vars.appleFileSummary.classList.remove('hidden');
          if (hasPlaylists) {
            const totalTracks = app.vars.parsedAppleExport.playlists.reduce((acc, p) => acc + (p.tracks ? p.tracks.length : 0), 0);
            app.vars.appleFileSummary.textContent = `Found ${app.vars.parsedAppleExport.playlists.length} playlists (${totalTracks} tracks)`;
          } else if (hasLikes) {
            app.vars.appleFileSummary.textContent = `Found ${app.vars.parsedAppleExport.likes.length} liked tracks`;
          } else {
            app.vars.appleFileSummary.textContent = 'No tracks found in selected files';
          }
        }
      }
    });
  }
if (app.vars.appleTargetTrigger && app.vars.appleTargetDropdown) {
    app.vars.appleTargetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      app.vars.appleTargetDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      app.vars.appleTargetDropdown.classList.remove('open');
    });
  }
if (app.vars.btnOpenAppleImport) app.vars.btnOpenAppleImport.addEventListener('click', openAppleImportModal);
if (app.vars.btnCancelAppleImport) app.vars.btnCancelAppleImport.addEventListener('click', closeAppleImportModal);
if (app.vars.btnConfirmAppleImport) app.vars.btnConfirmAppleImport.addEventListener('click', handleAppleImportAction);
if (app.vars.appleImportUrl) {
    app.vars.appleImportUrl.addEventListener('input', () => app.fn.clearImportError(app.vars.appleLinkError));
    app.vars.appleImportUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAppleImportAction();
      }
    });
  }
app.vars.linkImportModal = document.getElementById('link-import-modal');
const btnOpenLinkImport = document.getElementById('btn-open-link-import');
app.vars.btnCancelLinkImport = document.getElementById('btn-cancel-link-import');
app.vars.btnConfirmLinkImport = document.getElementById('btn-confirm-link-import');
app.vars.linkImportUrl = document.getElementById('link-import-url');
app.vars.linkImportStatus = document.getElementById('link-import-status');
app.vars.linkImportError = document.getElementById('link-import-error');
app.vars.googleConnected = false;
app.vars.googleUser = null;
app.vars.currentLinkImportMode = 'link';
app.vars.currentLinkImportPlatform = 'youtube';
app.vars.linkModesContainer = document.getElementById('link-modes');
app.vars.btnGoogleLogin = document.getElementById('btn-google-login');
app.vars.btnGoogleLogout = document.getElementById('btn-google-logout');
app.vars.googleLoginStatus = document.getElementById('google-login-status');
app.vars.googleChkLikes = document.getElementById('google-chk-likes');
app.vars.googleChkPlaylists = document.getElementById('google-chk-playlists');
app.vars.linkImportProgressWrap = document.getElementById('link-import-progress-wrap');
const linkImportProgressLabel = document.getElementById('link-import-progress-label');
app.vars.linkImportWavyContainer = document.getElementById('link-import-wavy-container');
app.vars.linkImportBtnText = document.getElementById('link-import-btn-text');
app.vars.btnYoutubePlaybackLogin = document.getElementById('btn-yt-playback-login');
app.vars.btnYoutubePlaybackLogout = document.getElementById('btn-yt-playback-logout');
app.vars.youtubePlaybackAuthStatus = document.getElementById('yt-playback-auth-status');
if (window.electronAPI && window.electronAPI.onYoutubePlaybackAuth) {
    window.electronAPI.onYoutubePlaybackAuth((result) => {
      const loggedIn = !!(result && result.success && result.loggedIn);
      app.fn.updateYoutubePlaybackAuthUI(loggedIn);
      app.fn.checkGoogleAuthStatus();
      if (loggedIn) app.vars.showToast('YouTube playback sign-in saved.', 'success');
      else app.vars.showToast((result && result.error) || 'YouTube playback sign-in was not completed.', 'error');
    });
  }
app.fn.checkYoutubePlaybackAuthStatus();
if (app.vars.linkModesContainer) {
    app.vars.linkModesContainer.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        app.fn.setLinkImportMode(btn.dataset.mode);
      });
    });
  }
if (app.vars.btnGoogleLogin) {
    app.vars.btnGoogleLogin.addEventListener('click', app.fn.performGoogleLogin);
  }
if (app.vars.btnGoogleLogout) {
    app.vars.btnGoogleLogout.addEventListener('click', async () => {
      try {
        if (window.electronAPI && window.electronAPI.googleLogout) {
          const result = await window.electronAPI.googleLogout();
          if (result && result.warning) app.vars.showToast(result.warning, 'warning');
        }
      } catch (e) {}
      app.vars.googleConnected = false;
      app.vars.googleUser = null;
      app.fn.updateGoogleAuthUI();
      app.fn.checkYoutubePlaybackAuthStatus();
    });
  }
const btnAdvYtLogin = document.getElementById('btn-adv-yt-login');
const btnAdvYtLogout = document.getElementById('btn-adv-yt-logout');
if (btnAdvYtLogin) {
    btnAdvYtLogin.addEventListener('click', app.fn.performGoogleLogin);
  }
if (btnAdvYtLogout) {
    btnAdvYtLogout.addEventListener('click', async () => {
      try {
        if (window.electronAPI && window.electronAPI.googleLogout) {
          const result = await window.electronAPI.googleLogout();
          if (result && result.warning) app.vars.showToast(result.warning, 'warning');
        }
      } catch (_) {}
      app.vars.googleConnected = false;
      app.vars.googleUser = null;
      app.fn.updateGoogleAuthUI();
      app.fn.checkYoutubePlaybackAuthStatus();
      app.vars.showToast('Signed out of YouTube', 'info');
    });
  }
if (app.vars.btnYoutubePlaybackLogin) {
    app.vars.btnYoutubePlaybackLogin.addEventListener('click', app.fn.performGoogleLogin);
  }
if (app.vars.btnYoutubePlaybackLogout) {
    app.vars.btnYoutubePlaybackLogout.addEventListener('click', async () => {
      if (!window.electronAPI || !window.electronAPI.youtubePlaybackLogout) return;
      app.vars.btnYoutubePlaybackLogout.disabled = true;
      try {
        const result = await window.electronAPI.youtubePlaybackLogout();
        if (result && result.success) {
          app.fn.updateYoutubePlaybackAuthUI(false);
          app.fn.checkGoogleAuthStatus();
          app.vars.showToast('YouTube playback session removed from this device.', 'info');
        } else {
          app.vars.showToast((result && result.error) || 'Could not sign out of YouTube playback.', 'error');
        }
      } catch (error) {
        app.vars.showToast(`Could not sign out of YouTube playback: ${error.message || error}`, 'error');
      } finally {
        app.vars.btnYoutubePlaybackLogout.disabled = false;
      }
    });
  }
app.fn.checkGoogleAuthStatus();
const btnExportPl = document.getElementById('btn-export-playlist');
if (btnExportPl) {
    btnExportPl.addEventListener('click', () => {
      if (app.vars.state.currentPlaylistId) {
        app.fn.exportSinglePlaylist(app.vars.state.currentPlaylistId);
      }
    });
  }
const btnExportAllPl = document.getElementById('btn-export-all-playlists');
if (btnExportAllPl) {
    btnExportAllPl.addEventListener('click', () => {
      app.fn.exportAllPlaylists();
    });
  }
const jsonFileInput = document.getElementById('json-playlist-file-input');
if (jsonFileInput) {
    jsonFileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      let totalCreated = 0;
      let totalTracks = 0;
      const createdPlaylistsWithLocal = [];
      for (const file of files) {
        try {
          const text = file.text ? await file.text() : await new Promise(res => {
            const fr = new FileReader();
            fr.onload = () => res(fr.result);
            fr.readAsText(file);
          });
          const playlists = app.fn.parseJsonPlaylists(text);
          for (const pl of playlists) {
            const created = app.fn.createPlaylist(pl.name, pl.tracks, pl.cover, {
              importedPlatform: pl.importedPlatform || 'json',
              importedAt: pl.importedAt || Date.now()
            });
            totalCreated++;
            totalTracks += (pl.tracks || []).length;
            const hasLocal = (pl.tracks || []).some(t => t && (t.platform === 'local' || t.source === 'local' || t.isLocal || t.filePath || t.path));
            if (hasLocal && created) {
              createdPlaylistsWithLocal.push(created);
            }
          }
        } catch (err) {
          console.error('Error importing JSON playlist:', err);
        }
      }
      if (totalCreated > 0) {
        if (typeof app.vars.showToast === 'function') {
          app.vars.showToast(`Imported ${totalCreated} playlist${totalCreated === 1 ? '' : 's'} (${totalTracks} tracks)`, 'success');
        }
        document.getElementById('create-playlist-modal')?.classList.add('hidden');
        if (createdPlaylistsWithLocal.length > 0) {
          app.fn.showLocalTracksImportModal(createdPlaylistsWithLocal);
        }
      } else {
        if (typeof app.vars.showToast === 'function') {
          app.vars.showToast('No valid playlists found in file', 'error');
        }
      }
      jsonFileInput.value = '';
    });
  }
const btnOpenJsonImport = document.getElementById('btn-open-json-import');
if (btnOpenJsonImport) {
    btnOpenJsonImport.addEventListener('click', app.fn.triggerJsonPlaylistImport);
  }
const btnCpmJson = document.getElementById('btn-cpm-json');
if (btnCpmJson) {
    btnCpmJson.addEventListener('click', () => {
      document.getElementById('create-playlist-modal')?.classList.add('hidden');
      app.fn.triggerJsonPlaylistImport();
    });
  }
const btnImportJsonPlaylists = document.getElementById('btn-import-json-playlists');
if (btnImportJsonPlaylists) {
    btnImportJsonPlaylists.addEventListener('click', app.fn.triggerJsonPlaylistImport);
  }
window.confirmChain = app.fn.confirmChain;
const btnExportAccount = document.getElementById('btn-export-account');
if (btnExportAccount) {
    btnExportAccount.addEventListener('click', async () => {
      const dump = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k) dump[k] = localStorage.getItem(k);
        }
      } catch (_) {}
      const payload = {
        app: 'Ailu',
        version: '1.0',
        exportedAt: Date.now(),
        localStorage: dump
      };
      if (window.electronAPI && window.electronAPI.accountExport) {
        const res = await window.electronAPI.accountExport(payload);
        if (res && res.success) {
          app.vars.showToast('Account exported successfully', 'success');
        } else if (res && !res.canceled) {
          app.vars.showToast(res.error || 'Account export failed', 'error');
        }
      }
    });
  }
const btnImportAccount = document.getElementById('btn-import-account');
if (btnImportAccount) {
    btnImportAccount.onclick = async () => {
      const confirmed = await app.fn.confirmChain({
        title: 'Import Ailu account',
        message: 'Importing an account will replace your existing playlists, favorites, custom styles, and settings. Ailu will restart immediately.',
        confirmLabel: 'Import & Restart',
        seconds: 3
      });
      if (!confirmed) return;

      if (!window.electronAPI || !window.electronAPI.accountImport) return;
      const res = await window.electronAPI.accountImport();
      if (res && res.canceled) return;
      if (!res || !res.success || !res.data) {
        app.vars.showToast((res && res.error) || 'Failed to read account file', 'error');
        return;
      }
      const data = res.data;
      const store = data.localStorage || data;
      if (typeof store === 'object' && store !== null) {
        try { localStorage.clear(); } catch (_) {}
        for (const [key, val] of Object.entries(store)) {
          if (val !== undefined && val !== null) {
            try {
              localStorage.setItem(key, typeof val === 'string' ? val : JSON.stringify(val));
            } catch (_) {}
          }
        }
        if (window.electronAPI.storageSaveSync && window.__AILU_STORAGE_MAP__) {
          try { window.electronAPI.storageSaveSync(window.__AILU_STORAGE_MAP__); } catch (_) {}
        }
      }
      app.vars.showToast('Account imported! Restarting...', 'success');
      setTimeout(() => {
        if (window.electronAPI && window.electronAPI.restartApp) {
          window.electronAPI.restartApp();
        } else {
          window.location.reload();
        }
      }, 350);
    };
  }
app.vars.devsizeMemes = [];
app.vars.lastMemeUrl = '';
const memeEl = document.getElementById('tg-easter-meme');
if (memeEl) {
    let memeBusy = false;
    memeEl.onclick = (e) => {
      e.stopPropagation();
      if (memeBusy || !app.vars.devsizeMemes || !app.vars.devsizeMemes.length) return;
      memeBusy = true;
      let pool = app.vars.devsizeMemes.filter(u => u !== app.vars.lastMemeUrl);
      if (!pool.length) pool = app.vars.devsizeMemes;
      const nextUrl = pool[Math.floor(Math.random() * pool.length)];
      app.vars.lastMemeUrl = nextUrl;
      memeEl.classList.add('switching');
      setTimeout(() => {
        memeEl.src = nextUrl;
        memeEl.onload = () => {
          memeEl.classList.remove('switching');
          memeBusy = false;
        };
        setTimeout(() => {
          memeEl.classList.remove('switching');
          memeBusy = false;
        }, 150);
      }, 120);
    };
  }
app.vars.DEFAULT_USER_AVATAR = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='32' fill='%232b2d31'/%3E%3Ccircle cx='32' cy='24' r='11' fill='%23949ba4'/%3E%3Cpath d='M12 56c0-11 9-18 20-18s20 7 20 18' fill='%23949ba4'/%3E%3C/svg%3E";
window.syncLocalAccountUI = app.fn.syncLocalAccountUI;
const accountNicknameInput = document.getElementById('account-nickname-input');
if (accountNicknameInput) {
    accountNicknameInput.addEventListener('input', (e) => {
      const val = e.target.value;
      localStorage.setItem('ailu_user_nickname', val);
      const navName = document.getElementById('settings-nav-account-name');
      if (navName) navName.textContent = val.trim() || 'User';
    });
    accountNicknameInput.addEventListener('blur', () => {
      if (!accountNicknameInput.value.trim()) {
        accountNicknameInput.value = 'User';
        localStorage.setItem('ailu_user_nickname', 'User');
        app.fn.syncLocalAccountUI();
      }
    });
  }
const btnPickAccountAvatar = document.getElementById('btn-pick-account-avatar');
if (btnPickAccountAvatar) {
    btnPickAccountAvatar.addEventListener('click', async () => {
      if (window.electronAPI && window.electronAPI.pickMedia) {
        const url = await window.electronAPI.pickMedia();
        if (url) {
          localStorage.setItem('ailu_user_avatar', url);
          app.fn.syncLocalAccountUI();
        }
      }
    });
  }
const btnResetAccountAvatar = document.getElementById('btn-reset-account-avatar');
if (btnResetAccountAvatar) {
    btnResetAccountAvatar.addEventListener('click', () => {
      localStorage.removeItem('ailu_user_avatar');
      app.fn.syncLocalAccountUI();
    });
  }
const btnAccExportAiluacc = document.getElementById('btn-acc-export-ailuacc');
if (btnAccExportAiluacc) {
    btnAccExportAiluacc.addEventListener('click', () => {
      if (btnExportAccount) {
        btnExportAccount.click();
      }
    });
  }
const btnAccImportAiluacc = document.getElementById('btn-acc-import-ailuacc');
if (btnAccImportAiluacc) {
    btnAccImportAiluacc.addEventListener('click', () => {
      if (btnImportAccount) {
        btnImportAccount.click();
      }
    });
  }
const btnAccOpenIntegrations = document.getElementById('btn-acc-open-integrations');
if (btnAccOpenIntegrations) {
    btnAccOpenIntegrations.addEventListener('click', () => {
      app.fn.showSettingsCategory('integrations');
    });
  }
document.querySelectorAll('#acc-orbital-widget .acc-satellite-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const plat = btn.dataset.platform;
      if (plat === 'spotify') app.fn.openSpotifyImportModal();
      else if (plat === 'youtube' || plat === 'ytmusic' || plat === 'soundcloud') app.fn.openLinkImportModal(plat);
      else if (plat === 'lastfm') {
        const b = document.getElementById('btn-lastfm-open-modal');
        if (b) b.click();
        else app.fn.showSettingsCategory('integrations');
      } else if (plat === 'discord') {
        app.fn.showSettingsCategory('integrations');
      } else if (plat === 'wave') {
        app.fn.playMyWave();
      } else {
        app.fn.showSettingsCategory('integrations');
      }
    };
  });
const btnAccLogout = document.getElementById('btn-acc-logout');
if (btnAccLogout) {
    btnAccLogout.addEventListener('click', async () => {
      const confirmed = await app.fn.confirmChain({
        title: 'Log out of account?',
        message: 'This will sign you out and clear your local account data (playlists, favorites, history, and settings). Make sure you exported your .ailuacc backup first!',
        confirmLabel: 'Log out',
        seconds: 3
      });
      if (!confirmed) return;

      try { await window.electronAPI?.googleLogout?.(); } catch (_) {}
      try { localStorage.clear(); } catch (_) {}
      if (window.electronAPI?.storageSaveSync) {
        try { window.electronAPI.storageSaveSync({}); } catch (_) {}
      }
      app.vars.showToast('Logged out! Restarting...', 'info');
      setTimeout(() => {
        if (window.electronAPI && window.electronAPI.restartApp) {
          window.electronAPI.restartApp();
        } else {
          window.location.reload();
        }
      }, 350);
    });
  }
app.fn.syncLocalAccountUI();
const btnTopProfileAvatar = document.getElementById('btn-top-profile-avatar');
if (btnTopProfileAvatar) {
    btnTopProfileAvatar.addEventListener('click', (e) => {
      e.stopPropagation();
      app.fn.openSettingsModal('account');
    });
  }
const btnTopProfileMenu = document.getElementById('btn-top-profile-menu');
if (btnTopProfileMenu) {
    btnTopProfileMenu.addEventListener('click', app.fn.showTopAppMenu);
  }
const btnTopNavMenu = document.getElementById('btn-top-nav-menu');
if (btnTopNavMenu) {
    btnTopNavMenu.addEventListener('click', app.fn.showTopAppMenu);
  }
const btnNavBack = document.getElementById('btn-nav-back');
if (btnNavBack) {
    btnNavBack.addEventListener('click', () => {
      app.vars.pageNavHistory.back();
    });
  }
const btnNavForward = document.getElementById('btn-nav-forward');
if (btnNavForward) {
    btnNavForward.addEventListener('click', () => {
      app.vars.pageNavHistory.forward();
    });
  }
window.addEventListener('mouseup', (e) => {
    if (e.button === 3) {
      e.preventDefault();
      app.vars.pageNavHistory.back();
    } else if (e.button === 4) {
      e.preventDefault();
      app.vars.pageNavHistory.forward();
    }
  });
window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      app.vars.pageNavHistory.back();
    } else if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      app.vars.pageNavHistory.forward();
    }
  });
if (app.vars.pageNavHistory) {
    app.vars.pageNavHistory.updateButtons();
  }
const linkImportBtns = document.querySelectorAll('.btn-open-link-import, #btn-open-link-import');
linkImportBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const fromCpm = !!btn.closest('#create-playlist-modal');
      document.getElementById('create-playlist-modal')?.classList.add('hidden');
      if (btn.dataset.platform && !['deezer', 'tiktok', 'vk', 'yandex'].includes(btn.dataset.platform)) app.fn.setPlatform(btn.dataset.platform, false);
      app.fn.openLinkImportModal(btn.dataset.platform || '');
      const lm = document.getElementById('link-import-modal');
      if (lm) lm._openedFromCpm = fromCpm;
      if (fromCpm) {
        const card = document.querySelector('#link-import-modal .dialog-card');
        if (card) {
          card.classList.remove('cpm-slide-from-right');
          void card.offsetWidth;
          card.classList.add('cpm-slide-from-right');
          setTimeout(() => card.classList.remove('cpm-slide-from-right'), 250);
        }
      }
    });
  });
if (app.vars.btnCancelLinkImport) app.vars.btnCancelLinkImport.addEventListener('click', app.fn.closeLinkImportModal);
if (app.vars.btnConfirmLinkImport) app.vars.btnConfirmLinkImport.addEventListener('click', app.fn.handleLinkImportAction);
if (app.vars.linkImportUrl) {
    app.vars.linkImportUrl.addEventListener('input', () => app.fn.clearImportError(app.vars.linkImportError));
    app.vars.linkImportUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        app.fn.handleLinkImportAction();
      }
    });
  }
app.vars.trackToDownload = null;
app.vars.downloadBatch = null;
app.vars.selectedFormat = localStorage.getItem('ailu_download_format') || 'mp3';
app.vars.selectedQuality = '0';
}
