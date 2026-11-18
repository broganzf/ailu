// app-part-37.js - Ailu renderer application
  if (btnOpenSpotifyImport) btnOpenSpotifyImport.addEventListener('click', () => openSpotifyImportModal('login', false));
  const btnCpmSpotify = document.getElementById('btn-cpm-spotify');
  if (btnCpmSpotify) btnCpmSpotify.addEventListener('click', () => {
    document.getElementById('create-playlist-modal')?.classList.add('hidden');
    openSpotifyImportModal('login', true);
    const card = document.querySelector('#spotify-import-modal .dialog-card');
    if (card) {
      card.classList.remove('cpm-slide-from-right');
      void card.offsetWidth;
      card.classList.add('cpm-slide-from-right');
      setTimeout(() => card.classList.remove('cpm-slide-from-right'), 250);
    }
  });
  const btnCpmApple = document.getElementById('btn-cpm-apple');
  if (btnCpmApple) btnCpmApple.addEventListener('click', () => {
    document.getElementById('create-playlist-modal')?.classList.add('hidden');
    openAppleImportModal();
    if (appleModal) appleModal._openedFromCpm = true;
    const card = document.querySelector('#apple-import-modal .dialog-card');
    if (card) {
      card.classList.remove('cpm-slide-from-right');
      void card.offsetWidth;
      card.classList.add('cpm-slide-from-right');
      setTimeout(() => card.classList.remove('cpm-slide-from-right'), 250);
    }
  });
  if (btnCancelSpotifyImport) btnCancelSpotifyImport.addEventListener('click', closeSpotifyImportModal);
  if (btnConfirmSpotifyImport) btnConfirmSpotifyImport.addEventListener('click', handleSpotifyImportAction);
  if (spotifyImportUrl) {
    spotifyImportUrl.addEventListener('input', () => clearImportError(spotifyLinkError));
    spotifyImportUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSpotifyImportAction();
      }
    });
  }

  const appleModal = document.getElementById('apple-import-modal');
  const btnOpenAppleImport = document.getElementById('btn-open-apple-import');
  const btnCancelAppleImport = document.getElementById('btn-cancel-apple-import');
  const btnConfirmAppleImport = document.getElementById('btn-confirm-apple-import');
  const appleImportUrl = document.getElementById('apple-import-url');
  const appleLinkError = document.getElementById('apple-link-error');
  const appleImportTarget = document.getElementById('apple-import-target');
  const appleTargetDropdown = document.getElementById('apple-target-dropdown');
  const appleTargetTrigger = document.getElementById('apple-target-trigger');
  const appleTargetLabel = document.getElementById('apple-target-label');
  const appleTargetMenu = document.getElementById('apple-target-menu');
  const appleModesContainer = document.getElementById('apple-modes');
  const btnApplePickFiles = document.getElementById('btn-apple-pick-files');
  const appleFileInput = document.getElementById('apple-file-input');
  const appleFileInfo = document.getElementById('apple-file-info');
  const appleChkContainer = document.getElementById('apple-chk-container');
  const appleChkLikes = document.getElementById('apple-chk-likes');
  const appleChkPlaylists = document.getElementById('apple-chk-playlists');
  const appleFileSummary = document.getElementById('apple-file-summary');
  const appleProgressWrap = document.getElementById('apple-import-progress-wrap');
  const appleWavyContainer = document.getElementById('apple-import-wavy-container');
  const appleProgressLabel = document.getElementById('apple-import-progress-label');
  const appleStatus = document.getElementById('apple-import-status');
  const appleBtnIcon = document.getElementById('apple-import-btn-icon');
  const appleBtnText = document.getElementById('apple-import-btn-text');

  let currentAppleImportMode = 'link';
  let parsedAppleExport = { likes: [], playlists: [] };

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
    currentAppleImportMode = mode || 'link';
    if (appleModesContainer) {
      appleModesContainer.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === currentAppleImportMode);
      });
    }
    clearImportError(appleLinkError);
    if (appleModal) {
      appleModal.querySelectorAll('.sp-pane').forEach(pane => {
        pane.classList.toggle('hidden', pane.dataset.mode !== currentAppleImportMode);
      });
    }
    if (appleStatus) {
      appleStatus.classList.add('hidden');
      appleStatus.textContent = '';
      appleStatus.style.color = '';
    }
    if (btnConfirmAppleImport && btnConfirmAppleImport.dataset.action !== 'done') {
      btnConfirmAppleImport.disabled = false;
    }
  }

  if (appleModesContainer) {
    appleModesContainer.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        setAppleImportMode(btn.dataset.mode);
      });
    });
  }

  if (btnApplePickFiles && appleFileInput) {
    btnApplePickFiles.addEventListener('click', () => {
      appleFileInput.click();
    });

    appleFileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      parsedAppleExport = { likes: [], playlists: [] };
      const names = [];
      for (const file of files) {
        names.push(file.name);
        try {
          const text = await file.text();
          if (file.name.toLowerCase().endsWith('.json')) {
            const json = JSON.parse(text);
            const res = parseAppleExportJSON(json);
            parsedAppleExport.likes.push(...res.likes);
            parsedAppleExport.playlists.push(...res.playlists);
          } else {
            const res = parseAppleExportCSV(text);
            parsedAppleExport.likes.push(...res.likes);
            parsedAppleExport.playlists.push(...res.playlists);
          }
        } catch (err) {}
      }
      if (appleFileInfo) appleFileInfo.textContent = names.join(', ');

      const hasLikes = parsedAppleExport.likes.length > 0;
      const hasPlaylists = parsedAppleExport.playlists.length > 0;

      if (hasLikes && hasPlaylists) {
        if (appleChkContainer) appleChkContainer.classList.remove('hidden');
        if (appleChkLikes) { appleChkLikes.checked = true; appleChkLikes.disabled = false; }
        if (appleChkPlaylists) { appleChkPlaylists.checked = true; appleChkPlaylists.disabled = false; }
        if (appleFileSummary) {
          appleFileSummary.classList.remove('hidden');
          appleFileSummary.textContent = `Found ${parsedAppleExport.likes.length} liked songs and ${parsedAppleExport.playlists.length} playlists`;
        }
      } else {
        if (appleChkContainer) appleChkContainer.classList.add('hidden');
        if (appleFileSummary) {
          appleFileSummary.classList.remove('hidden');
          if (hasPlaylists) {
            const totalTracks = parsedAppleExport.playlists.reduce((acc, p) => acc + (p.tracks ? p.tracks.length : 0), 0);
            appleFileSummary.textContent = `Found ${parsedAppleExport.playlists.length} playlists (${totalTracks} tracks)`;
          } else if (hasLikes) {
            appleFileSummary.textContent = `Found ${parsedAppleExport.likes.length} liked tracks`;
          } else {
            appleFileSummary.textContent = 'No tracks found in selected files';
          }
        }
      }
    });
  }

  if (appleTargetTrigger && appleTargetDropdown) {
    appleTargetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      appleTargetDropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      appleTargetDropdown.classList.remove('open');
    });
  }

  function openAppleImportModal() {
    if (!appleModal) return;
    setAppleImportMode('link');
    parsedAppleExport = { likes: [], playlists: [] };
    if (appleFileInput) appleFileInput.value = '';
    if (appleFileInfo) appleFileInfo.textContent = 'No files selected';
    if (appleChkContainer) appleChkContainer.classList.add('hidden');
    if (appleChkLikes) { appleChkLikes.checked = true; appleChkLikes.disabled = false; }
    if (appleChkPlaylists) { appleChkPlaylists.checked = true; appleChkPlaylists.disabled = false; }
    if (appleFileSummary) { appleFileSummary.classList.add('hidden'); appleFileSummary.textContent = ''; }
    if (btnApplePickFiles) btnApplePickFiles.disabled = false;
    if (appleImportUrl) {
      appleImportUrl.value = '';
      appleImportUrl.disabled = false;
    }
    clearImportError(appleLinkError);
    if (appleTargetTrigger) appleTargetTrigger.disabled = false;
    if (appleImportTarget) {
      appleImportTarget.disabled = false;
      appleImportTarget.innerHTML = '<option value="new">New playlist (Apple Music name)</option>';
      state.playlists.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        appleImportTarget.appendChild(opt);
      });
      appleImportTarget.value = 'new';
    }
    if (appleTargetMenu) {
      appleTargetMenu.innerHTML = '<button class="m3-dropdown-option selected" data-value="new" type="button">New playlist (Apple Music name)</button>';
      if (appleTargetLabel) appleTargetLabel.textContent = 'New playlist (Apple Music name)';
      state.playlists.forEach(p => {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = 'm3-dropdown-option';
        opt.dataset.value = p.id;
        opt.textContent = p.name || 'untitled';
        appleTargetMenu.appendChild(opt);
      });
      attachDropdownSearch(appleTargetMenu);
      appleTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = opt.dataset.value;
          if (appleImportTarget) appleImportTarget.value = val;
          if (appleTargetLabel) appleTargetLabel.textContent = opt.textContent;
          appleTargetMenu.querySelectorAll('.m3-dropdown-option').forEach(o => o.classList.remove('selected'));
          opt.classList.add('selected');
          if (appleTargetDropdown) appleTargetDropdown.classList.remove('open');
        });
      });
    }
    if (appleProgressWrap) appleProgressWrap.classList.add('hidden');
    if (appleWavyContainer) appleWavyContainer.innerHTML = '';
    if (appleStatus) {
      appleStatus.classList.add('hidden');
      appleStatus.textContent = '';
      appleStatus.style.color = '';
    }
    if (btnConfirmAppleImport) {
      btnConfirmAppleImport.disabled = false;
      if (appleBtnIcon) appleBtnIcon.classList.remove('hidden');
      if (appleBtnText) appleBtnText.textContent = 'Import from Apple Music';
      btnConfirmAppleImport.dataset.action = 'import';
    }
    if (btnCancelAppleImport) btnCancelAppleImport.disabled = false;
    if (appleModal) appleModal._openedFromCpm = false;
    openModal(appleModal);
    if (appleImportUrl) appleImportUrl.focus();
  }

  function closeAppleImportModal() {
    if (appleModal) closeModal(appleModal);
  }

  async function handleAppleImportAction() {
    if (currentAppleImportMode === 'file') {
      const hasLikes = parsedAppleExport.likes.length > 0;
      const hasPlaylists = parsedAppleExport.playlists.length > 0;
      let likesToImport = [];
      let playlistsToImport = [];

      if (hasLikes && hasPlaylists) {
        if (appleChkLikes && appleChkLikes.checked) likesToImport = parsedAppleExport.likes;
        if (appleChkPlaylists && appleChkPlaylists.checked) playlistsToImport = parsedAppleExport.playlists;
      } else if (hasPlaylists) {
        playlistsToImport = parsedAppleExport.playlists;
      } else if (hasLikes) {
        likesToImport = parsedAppleExport.likes;
      }

      const totalItemsCount = likesToImport.length + playlistsToImport.reduce((acc, p) => acc + (p.tracks ? p.tracks.length : 0), 0);
      if (totalItemsCount === 0) {
        if (appleStatus) {
          appleStatus.textContent = 'No tracks selected or found to import';
          appleStatus.style.color = 'var(--md-sys-color-error, #ba1a1a)';
          appleStatus.classList.remove('hidden');
        }
        return;
      }

      closeAppleImportModal();
      showImportSpinnerToast('Importing Apple Music files...');

      const hasBusy = typeof beginBusy === 'function';
      if (hasBusy) beginBusy('import');

      try {
        if (likesToImport.length > 0) {
          const foundLikes = await matchSpotifyTracks(likesToImport, 'Liked Songs');
          let addedFav = false;
          for (const track of foundLikes) {
            if (!state.favorites.some(f => isSameTrack(f, track))) {
              state.favorites.push(stampAddedAt(track));
              addedFav = true;
            }
          }
          if (addedFav) {
            localStorage.setItem('devsize_favorites', JSON.stringify(state.favorites));
            updateFavoritesBadge();
            updateFavoriteIcon();
            if (state.currentView === 'favorites') renderFavoritesView();
            hydrateMissingPlaylistCovers(state.favorites);
          }
        }

          for (const pl of playlistsToImport) {
            const found = await matchSpotifyTracks(pl.tracks || [], pl.name || 'Playlist');
            createPlaylist(pl.name, found, pl.cover || '', {
              importedPlatform: 'apple',
              importedAt: Date.now()
            });
          }
      } catch (err) {
        dismissImportSpinnerToast();
        showToast(err.message || 'Failed to import tracks', 'error');
      } finally {
        if (btnConfirmAppleImport) btnConfirmAppleImport.disabled = false;
        if (btnCancelAppleImport) btnCancelAppleImport.disabled = false;
        if (btnApplePickFiles) btnApplePickFiles.disabled = false;
        if (appleChkLikes) appleChkLikes.disabled = false;
        if (appleChkPlaylists) appleChkPlaylists.disabled = false;
        if (hasBusy && typeof endBusy === 'function') endBusy('import');
      }
      return;
    }

    const url = appleImportUrl ? appleImportUrl.value.trim() : '';
    if (!url) {
      const errInfo = classifyImportError('apple', 404, 'invalid apple music playlist url');
      showImportError(appleLinkError, errInfo);
      return;
    }

    clearImportError(appleLinkError);
    const targetVal = appleImportTarget ? appleImportTarget.value : 'new';
    closeAppleImportModal();
    showImportSpinnerToast('Importing playlist...');

    try {
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/apple-import?url=${encodeURIComponent(url)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        dismissImportSpinnerToast();
        const errInfo = classifyImportError('apple', res.status, data);
        showToast(errInfo.userMessage || 'Failed to import Apple Music playlist', 'error');
        return;
      }

      const tracks = data.tracks;
      const foundTracks = await matchSpotifyTracks(tracks, data.name || 'Apple Music Playlist', null, { playlistCover: '' });

      if (targetVal === 'new') {
        createPlaylist(data.name || 'Apple Music Playlist', foundTracks, data.cover || '', {
          syncUrl: url,
          syncPlatform: 'apple',
          importedPlatform: 'apple',
          importedAt: Date.now()
        });
      } else {
        const pl = state.playlists.find(p => p.id === targetVal);
        if (pl) {
          if (!pl.cover && data.cover) pl.cover = data.cover;
          const existingIds = new Set(pl.tracks.map(t => t.id));
          const newTracks = foundTracks.filter(t => !existingIds.has(t.id));
          pl.tracks.push(...newTracks.map(stampAddedAt));
          localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
          renderPlaylistsList();
          hydrateMissingPlaylistCovers(pl);
        }
      }
    } catch (err) {
      dismissImportSpinnerToast();
      const errInfo = classifyImportError('apple', err, err.message);
      showToast(errInfo.userMessage || 'Failed to import Apple Music playlist', 'error');
    }
  }

  if (btnOpenAppleImport) btnOpenAppleImport.addEventListener('click', openAppleImportModal);
  if (btnCancelAppleImport) btnCancelAppleImport.addEventListener('click', closeAppleImportModal);
  if (btnConfirmAppleImport) btnConfirmAppleImport.addEventListener('click', handleAppleImportAction);
  if (appleImportUrl) {
    appleImportUrl.addEventListener('input', () => clearImportError(appleLinkError));
    appleImportUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAppleImportAction();
      }
    });
  }

  const linkImportModal = document.getElementById('link-import-modal');
  const btnOpenLinkImport = document.getElementById('btn-open-link-import');
  const btnCancelLinkImport = document.getElementById('btn-cancel-link-import');
  const btnConfirmLinkImport = document.getElementById('btn-confirm-link-import');
  const linkImportUrl = document.getElementById('link-import-url');
  const linkImportStatus = document.getElementById('link-import-status');
  const linkImportError = document.getElementById('link-import-error');

  let googleConnected = false;
  let googleUser = null;
  let currentLinkImportMode = 'link';
  let currentLinkImportPlatform = 'youtube';

  const linkModesContainer = document.getElementById('link-modes');
  const btnGoogleLogin = document.getElementById('btn-google-login');
  const btnGoogleLogout = document.getElementById('btn-google-logout');
  const googleLoginStatus = document.getElementById('google-login-status');
  const googleChkLikes = document.getElementById('google-chk-likes');
  const googleChkPlaylists = document.getElementById('google-chk-playlists');
  const linkImportProgressWrap = document.getElementById('link-import-progress-wrap');
  const linkImportProgressLabel = document.getElementById('link-import-progress-label');
  const linkImportWavyContainer = document.getElementById('link-import-wavy-container');
  const linkImportBtnText = document.getElementById('link-import-btn-text');

  async function checkGoogleAuthStatus() {
    try {
      if (window.electronAPI && window.electronAPI.googleAuthStatus) {
        const res = await window.electronAPI.googleAuthStatus();
        googleConnected = !!(res && res.loggedIn);
        googleUser = (res && res.user) ? res.user : null;
      } else {
        googleConnected = false;
        googleUser = null;
      }
    } catch (e) {
      googleConnected = false;
      googleUser = null;
    }
    updateGoogleAuthUI();
  }

  function openGoogleLoginFallback() {
    const url = 'https://accounts.google.com/ServiceLogin?service=youtube';
    if (window.electronAPI && typeof window.electronAPI.openExternal === 'function') {
      window.electronAPI.openExternal(url);
    } else {
      window.open(url, '_blank');
    }
  }

  function ensureGoogleLoginFallbackButtons() {
    let btnGoogleFallback = document.getElementById('btn-google-fallback-login');
    if (!btnGoogleFallback && btnGoogleLogin && btnGoogleLogin.parentNode) {
      btnGoogleFallback = document.createElement('button');
      btnGoogleFallback.type = 'button';
      btnGoogleFallback.id = 'btn-google-fallback-login';
      btnGoogleFallback.className = 'btn-outline-pill hidden';
      btnGoogleFallback.textContent = 'Open in browser';
      btnGoogleFallback.title = 'Open Google sign-in in your default browser';
      btnGoogleFallback.addEventListener('click', () => {
        openGoogleLoginFallback();
        showToast('Opened Google sign-in in browser.', 'info');
      });
      btnGoogleLogin.parentNode.insertBefore(btnGoogleFallback, googleLoginStatus);
    }

    let btnAdvYtFallback = document.getElementById('btn-adv-yt-fallback-login');
    const advLogin = document.getElementById('btn-adv-yt-login');
    if (!btnAdvYtFallback && advLogin && advLogin.parentNode) {
      btnAdvYtFallback = document.createElement('button');
      btnAdvYtFallback.type = 'button';
      btnAdvYtFallback.id = 'btn-adv-yt-fallback-login';
      btnAdvYtFallback.className = 'btn-outline-pill hidden';
      btnAdvYtFallback.style.height = '32px';
      btnAdvYtFallback.style.padding = '0 12px';
      btnAdvYtFallback.style.fontSize = '12.5px';
      btnAdvYtFallback.textContent = 'Open in browser';
      btnAdvYtFallback.title = 'Open Google sign-in in your default browser';
      btnAdvYtFallback.addEventListener('click', () => {
        openGoogleLoginFallback();
        showToast('Opened Google sign-in in browser.', 'info');
      });
      advLogin.parentNode.appendChild(btnAdvYtFallback);
    }

    let btnYtPlaybackFallback = document.getElementById('btn-yt-playback-fallback-login');
    if (!btnYtPlaybackFallback && btnYoutubePlaybackLogin && btnYoutubePlaybackLogin.parentNode) {
      btnYtPlaybackFallback = document.createElement('button');
      btnYtPlaybackFallback.type = 'button';
      btnYtPlaybackFallback.id = 'btn-yt-playback-fallback-login';
      btnYtPlaybackFallback.className = 'btn-outline-pill hidden';
      btnYtPlaybackFallback.textContent = 'Open in browser';
      btnYtPlaybackFallback.title = 'Open Google sign-in in your default browser';
      btnYtPlaybackFallback.addEventListener('click', () => {
        openGoogleLoginFallback();
        showToast('Opened Google sign-in in browser.', 'info');
      });
      btnYoutubePlaybackLogin.parentNode.appendChild(btnYtPlaybackFallback);
    }
  }

  function updateGoogleAuthUI() {
    ensureGoogleLoginFallbackButtons();
    const btnGoogleFallback = document.getElementById('btn-google-fallback-login');
    const btnAdvYtFallback = document.getElementById('btn-adv-yt-fallback-login');
    if (googleConnected) {
      if (btnGoogleFallback) btnGoogleFallback.classList.add('hidden');
      if (btnAdvYtFallback) btnAdvYtFallback.classList.add('hidden');
    }
    if (googleLoginStatus) {
      if (googleConnected) {
        const u = googleUser;
        const avatar = u ? (u.avatar || u.avatarUrl) : '';
        const name = u ? (u.name || u.handle) : '';
        const handle = u && u.handle && u.name && u.handle !== u.name ? u.handle : '';
        if (name) {
          googleLoginStatus.innerHTML = `
            <span class="yt-auth-user-badge">
              ${avatar ? `<img class="yt-auth-avatar" src="${escapeHtml(avatar)}" alt="" onerror="this.style.display='none'">` : ''}
              <span class="yt-auth-user-text">
                <span class="yt-auth-user-name">${escapeHtml(name)}</span>
                ${handle ? `<span class="yt-auth-user-handle">${escapeHtml(handle)}</span>` : ''}
              </span>
            </span>
          `;
          googleLoginStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
        } else {
          googleLoginStatus.textContent = 'Connected';
          googleLoginStatus.style.color = 'var(--md-sys-color-primary, #6750A4)';
        }
      } else {
        googleLoginStatus.textContent = 'Not connected';
        googleLoginStatus.style.color = 'var(--md-sys-color-outline)';
      }
    }
    if (btnGoogleLogin) {
      btnGoogleLogin.textContent = googleConnected ? 'Switch account' : 'Log in with Google';
    }
    if (btnGoogleLogout) {
      btnGoogleLogout.classList.toggle('hidden', !googleConnected);
    }
    if (currentLinkImportMode === 'login' && btnConfirmLinkImport && btnConfirmLinkImport.dataset.action !== 'done') {
      btnConfirmLinkImport.disabled = !googleConnected;
    }
    const advStatus = document.getElementById('adv-yt-auth-status');
    const btnAdvLogin = document.getElementById('btn-adv-yt-login');
    const btnAdvLogout = document.getElementById('btn-adv-yt-logout');
    if (advStatus) {
      if (googleConnected) {
        const u = googleUser;
        const avatar = u ? (u.avatar || u.avatarUrl) : '';
        const name = u ? (u.name || u.handle) : '';
        const handle = u && u.handle && u.name && u.handle !== u.name ? u.handle : '';
        if (name) {
          advStatus.innerHTML = `
            <span class="yt-auth-user-badge">
              ${avatar ? `<img class="yt-auth-avatar" src="${escapeHtml(avatar)}" alt="" onerror="this.style.display='none'">` : ''}
              <span class="yt-auth-user-text">
                <span>Connected as <strong style="color: var(--md-sys-color-primary);">${escapeHtml(name)}</strong>${handle ? ` (${escapeHtml(handle)})` : ''}</span>
              </span>
            </span>
          `;
          advStatus.style.color = 'var(--md-sys-color-primary)';
        } else {
          advStatus.textContent = 'Connected to import your YouTube library';
          advStatus.style.color = 'var(--md-sys-color-primary)';
        }
      } else {
        advStatus.textContent = 'Sign in to import your YouTube library';
        advStatus.style.color = '';
      }
    }
    if (btnAdvLogin) {
      btnAdvLogin.textContent = googleConnected ? 'Switch account' : 'Sign in';
    }
    if (btnAdvLogout) {
      btnAdvLogout.classList.toggle('hidden', !googleConnected);
    }
  }

  const btnYoutubePlaybackLogin = document.getElementById('btn-yt-playback-login');
  const btnYoutubePlaybackLogout = document.getElementById('btn-yt-playback-logout');
  const youtubePlaybackAuthStatus = document.getElementById('yt-playback-auth-status');

  function updateYoutubePlaybackAuthUI(loggedIn) {
    ensureGoogleLoginFallbackButtons();
    const btnYtPlaybackFallback = document.getElementById('btn-yt-playback-fallback-login');
    if (loggedIn && btnYtPlaybackFallback) {
      btnYtPlaybackFallback.classList.add('hidden');
    }
    if (youtubePlaybackAuthStatus) {
      youtubePlaybackAuthStatus.textContent = loggedIn
        ? 'YouTube session saved locally'
        : 'Sign in to reduce YouTube stream delays';
      youtubePlaybackAuthStatus.style.color = loggedIn ? 'var(--md-sys-color-primary)' : '';
    }
    if (btnYoutubePlaybackLogin) btnYoutubePlaybackLogin.classList.toggle('hidden', !!loggedIn);
    if (btnYoutubePlaybackLogout) btnYoutubePlaybackLogout.classList.toggle('hidden', !loggedIn);
  }

  async function checkYoutubePlaybackAuthStatus() {
    if (!window.electronAPI || !window.electronAPI.youtubePlaybackStatus) return;
    try {
      const result = await window.electronAPI.youtubePlaybackStatus();
      updateYoutubePlaybackAuthUI(!!(result && result.loggedIn));
    } catch (error) {
      showToast(`Could not check YouTube playback sign-in: ${error.message || error}`, 'error');
    }
  }

  if (window.electronAPI && window.electronAPI.onYoutubePlaybackAuth) {
    window.electronAPI.onYoutubePlaybackAuth((result) => {
      const loggedIn = !!(result && result.success && result.loggedIn);
      updateYoutubePlaybackAuthUI(loggedIn);
      checkGoogleAuthStatus();
      if (loggedIn) showToast('YouTube playback sign-in saved.', 'success');
      else showToast((result && result.error) || 'YouTube playback sign-in was not completed.', 'error');
    });
  }
  checkYoutubePlaybackAuthStatus();

  function setLinkImportMode(mode) {
    currentLinkImportMode = mode || 'link';
    if (linkModesContainer) {
      linkModesContainer.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === currentLinkImportMode);
      });
    }
    clearImportError(linkImportError);
    if (linkImportModal) {
      linkImportModal.querySelectorAll('.link-pane').forEach(pane => {
        pane.classList.toggle('hidden', pane.dataset.mode !== currentLinkImportMode);
      });
    }
    if (linkImportStatus) {
      linkImportStatus.classList.add('hidden');
      linkImportStatus.textContent = '';
      linkImportStatus.style.color = '';
    }
    if (btnConfirmLinkImport && btnConfirmLinkImport.dataset.action !== 'done') {
      btnConfirmLinkImport.disabled = currentLinkImportMode === 'login' ? !googleConnected : false;
      if (linkImportBtnText) linkImportBtnText.textContent = 'Import';
    }
    if (currentLinkImportMode === 'login') {
      checkGoogleAuthStatus();
    }
  }

  function populateTargetDropdown(selectId, triggerId, dropdownId, menuId, labelId, defaultText, initialOptions = [{ value: 'new', label: defaultText }], playlistLabel = playlist => playlist.name || 'untitled') {
    const sel = document.getElementById(selectId);
    const trig = document.getElementById(triggerId);
    const drop = document.getElementById(dropdownId);
    const menu = document.getElementById(menuId);
    const lbl = document.getElementById(labelId);
    if (!sel || !menu) return;

    sel.innerHTML = '';
    menu.innerHTML = '';
    initialOptions.forEach((option, index) => {
      const selectOption = document.createElement('option');
      selectOption.value = option.value;
      selectOption.textContent = option.label;
      sel.appendChild(selectOption);

      const menuOption = document.createElement('button');
      menuOption.type = 'button';
      menuOption.className = `m3-dropdown-option${index === 0 ? ' selected' : ''}`;
      menuOption.dataset.value = option.value;
      menuOption.textContent = option.label;
      menuOption.setAttribute('role', 'option');
      menuOption.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
      menu.appendChild(menuOption);
    });
    if (lbl) lbl.textContent = initialOptions[0].label;
    if (trig) trig.setAttribute('aria-expanded', 'false');

    (state.playlists || []).forEach(p => {
      const label = playlistLabel(p);
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = label;
      sel.appendChild(opt);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'm3-dropdown-option';
      btn.dataset.value = p.id;
      btn.textContent = label;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');
      menu.appendChild(btn);
    });
    attachDropdownSearch(menu);

    if (trig && drop && !trig._dropdownBound) {
      trig._dropdownBound = true;
      trig.addEventListener('click', (e) => {
