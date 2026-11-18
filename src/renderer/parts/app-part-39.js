// app-part-39.js - Ailu renderer application
    let rawList = [];
    if (Array.isArray(parsed)) {
      if (parsed.length > 0 && (parsed[0].tracks || parsed[0].name)) {
        rawList = parsed;
      } else if (parsed.length > 0 && (parsed[0].title || parsed[0].id)) {
        rawList = [{ name: 'Imported Playlist', tracks: parsed }];
      }
    } else if (typeof parsed === 'object') {
      if (Array.isArray(parsed.playlists)) {
        rawList = parsed.playlists;
      } else if (Array.isArray(parsed.tracks)) {
        rawList = [{ name: parsed.name || 'Imported Playlist', tracks: parsed.tracks, cover: parsed.cover || '' }];
      } else if (parsed.name) {
        rawList = [parsed];
      }
    }

    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const name = (item.name || item.title || 'Imported Playlist').trim();
      const rawTracks = Array.isArray(item.tracks) ? item.tracks : [];
      const tracks = rawTracks.map(t => {
        if (!t || typeof t !== 'object') return null;
        const plat = (t.platform === 'soundcloud' || t.source === 'soundcloud')
          ? 'soundcloud'
          : (t.platform === 'local' || t.source === 'local' || Boolean(t.isLocal))
            ? 'local'
            : (t.platform === 'youtube' || t.source === 'youtube')
              ? 'youtube'
              : (t.platform || t.source || 'ytmusic');
        const hasUrl = typeof t.url === 'string' && t.url.trim().length > 0;
        const hasId = t.id !== undefined && t.id !== null && String(t.id).trim().length > 0;
        let trackId = '';
        if (hasId) {
          trackId = String(t.id).trim();
        } else if (hasUrl) {
          trackId = String(t.url).trim();
        } else {
          trackId = 'sp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        }
        const resolvedCover = t.cover || t.thumbnail || '';
        const resolvedThumb = t.thumbnail || t.cover || '';
        const isLoc = plat === 'local' || Boolean(t.isLocal);
        const resolvedPath = t.path || t.filePath || (isLoc && hasUrl && t.url.startsWith('file://') ? t.url : '');
        return {
          id: trackId,
          title: t.title || '',
          artist: t.artist || '',
          album: t.album || '',
          duration: Number(t.duration) || 0,
          url: hasUrl ? t.url : (trackId && (plat === 'ytmusic' || plat === 'youtube') && !trackId.startsWith('sp_') ? `https://music.youtube.com/watch?v=${trackId}` : (resolvedPath || '')),
          path: resolvedPath,
          filePath: t.filePath || t.path || '',
          thumbnail: resolvedThumb,
          cover: resolvedCover,
          platform: plat,
          source: t.source || plat,
          isLocal: isLoc,
          searchQuery: ((t.artist ? t.artist + ' - ' : '') + (t.title || '')).trim()
        };
      }).filter(Boolean);
      const cover = item.cover || '';
      result.push({ name, tracks, cover });
    }

    return result;
  }

  async function extractAudioTracksFromZip(file) {
    if (!file) return [];
    try {
      const buffer = await file.arrayBuffer();
      const view = new DataView(buffer);
      const bytes = new Uint8Array(buffer);
      const tracks = [];
      const AUDIO_EXTS = new Set(['mp3', 'flac', 'wav', 'ogg', 'm4a', 'aac', 'opus', 'wma']);
      let offset = 0;
      const len = buffer.byteLength;

      while (offset + 30 <= len) {
        if (view.getUint32(offset, true) !== 0x04034b50) {
          offset++;
          continue;
        }
        const compression = view.getUint16(offset + 8, true);
        const compressedSize = view.getUint32(offset + 18, true);
        const fileNameLen = view.getUint16(offset + 26, true);
        const extraFieldLen = view.getUint16(offset + 28, true);
        const fileNameBytes = bytes.subarray(offset + 30, offset + 30 + fileNameLen);
        const fileName = new TextDecoder('utf-8').decode(fileNameBytes);
        const dataOffset = offset + 30 + fileNameLen + extraFieldLen;

        const extMatch = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
        const ext = extMatch ? extMatch[1] : '';

        if (AUDIO_EXTS.has(ext) && compressedSize > 0 && dataOffset + compressedSize <= len) {
          try {
            let rawData = null;
            if (compression === 0) {
              rawData = bytes.subarray(dataOffset, dataOffset + compressedSize);
            } else if (compression === 8 && typeof DecompressionStream !== 'undefined') {
              const compressedData = bytes.subarray(dataOffset, dataOffset + compressedSize);
              const ds = new DecompressionStream('deflate-raw');
              const decompressedStream = new Response(compressedData).body.pipeThrough(ds);
              const decompressedBuf = await new Response(decompressedStream).arrayBuffer();
              rawData = new Uint8Array(decompressedBuf);
            }
            if (rawData) {
              const mimeTypes = {
                mp3: 'audio/mpeg',
                wav: 'audio/wav',
                flac: 'audio/flac',
                ogg: 'audio/ogg',
                m4a: 'audio/mp4',
                aac: 'audio/aac',
                opus: 'audio/opus'
              };
              const blob = new Blob([rawData], { type: mimeTypes[ext] || 'audio/mpeg' });
              const objectUrl = URL.createObjectURL(blob);
              const baseName = fileName.replace(/^.*[\\\/]/, '').replace(/\.[^/.]+$/, '');
              let title = baseName;
              let artist = 'Unknown Artist';
              if (baseName.includes(' - ')) {
                const parts = baseName.split(' - ');
                artist = parts[0].trim();
                title = parts.slice(1).join(' - ').trim();
              }
              tracks.push({
                id: 'local_zip_' + Math.random().toString(36).slice(2, 9),
                title,
                artist,
                duration: 0,
                path: fileName,
                filePath: fileName,
                url: objectUrl,
                platform: 'local',
                source: 'local',
                isLocal: true
              });
            }
          } catch (e) {
            console.warn('Failed to decompress zip track:', fileName, e);
          }
        }
        offset = dataOffset + compressedSize;
      }
      return tracks;
    } catch (err) {
      console.warn('Error reading archive file:', err);
      return [];
    }
  }

  function matchImportedLocalTracks(targetPlaylists, newTracks) {
    if (!Array.isArray(targetPlaylists) || !Array.isArray(newTracks) || newTracks.length === 0) return 0;
    let matchedCount = 0;

    const norm = (s) => (s || '').toLowerCase().replace(/[\s\-_.,()[\]{}'"]/g, '');
    const getBase = (p) => (p || '').replace(/^.*[\\\/]/, '').replace(/\.[^/.]+$/, '').trim();

    targetPlaylists.forEach(targetPl => {
      const livePl = (state.playlists || []).find(p => p.id === targetPl.id) || targetPl;
      if (!livePl || !Array.isArray(livePl.tracks)) return;

      livePl.tracks.forEach(tr => {
        if (!tr) return;
        const isLocal = tr.platform === 'local' || tr.source === 'local' || tr.isLocal || tr.filePath || tr.path;
        if (!isLocal) return;

        const tPath = (tr.path || tr.filePath || tr.url || '').toLowerCase();
        const tBase = getBase(tr.path || tr.filePath || tr.url || tr.title);
        const tTitle = norm(tr.title || tBase);
        const tArtist = norm(tr.artist);
        const tFull = norm(`${tr.artist || ''} ${tr.title || tBase}`);

        const candidate = newTracks.find(c => {
          if (!c) return false;
          const cPath = (c.path || c.filePath || c.url || '').toLowerCase();
          const cBase = getBase(c.path || c.filePath || c.url || c.title);
          if (tPath && cPath && (tPath === cPath || tPath.endsWith(cPath) || cPath.endsWith(tPath))) return true;
          if (tBase && cBase && (tBase.toLowerCase() === cBase.toLowerCase())) return true;

          const cTitle = norm(c.title || cBase);
          const cArtist = norm(c.artist);
          if (tTitle && cTitle && tTitle === cTitle) {
            if (!tArtist || !cArtist || tArtist === 'unknownartist' || cArtist === 'unknownartist' || tArtist === cArtist || tArtist.includes(cArtist) || cArtist.includes(tArtist)) {
              return true;
            }
          }

          const cFull = norm(`${c.artist || ''} ${c.title || cBase}`);
          if (tFull && cFull && (tFull === cFull || tFull === norm(cBase) || norm(tBase) === cFull)) {
            return true;
          }
          return false;
        });

        if (candidate) {
          tr.id = candidate.id || tr.id;
          tr.url = candidate.url || tr.url;
          tr.path = candidate.path || candidate.url || tr.path;
          tr.filePath = candidate.filePath || candidate.path || tr.filePath;
          if (candidate.duration && !tr.duration) tr.duration = candidate.duration;
          if (candidate.cover && !tr.cover) tr.cover = candidate.cover;
          if (candidate.thumbnail && !tr.thumbnail) tr.thumbnail = candidate.thumbnail;
          tr.platform = 'local';
          tr.source = 'local';
          tr.isLocal = true;
          matchedCount++;
        }
      });
    });

    if (matchedCount > 0) {
      localStorage.setItem('devsize_playlists', JSON.stringify(state.playlists));
      if (typeof renderPlaylistsList === 'function') renderPlaylistsList();
      if (state.currentView === 'playlist-detail' && targetPlaylists.some(p => p.id === state.currentPlaylistId)) {
        if (typeof openPlaylistDetail === 'function') openPlaylistDetail(state.currentPlaylistId);
      }
      if (typeof showToast === 'function') {
        showToast(`Matched ${matchedCount} local track${matchedCount === 1 ? '' : 's'}`, 'success');
      }
    }
    return matchedCount;
  }

  function showLocalTracksImportModal(playlistsWithLocal) {
    if (!Array.isArray(playlistsWithLocal) || playlistsWithLocal.length === 0) return;
    let modal = document.getElementById('local-tracks-import-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'local-tracks-import-modal';
      modal.className = 'modal-backdrop hidden';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div class="dialog-card" style="max-width: 440px; width: 100%; padding: 28px; border-radius: 28px; background: var(--md-sys-color-surface-container-high, #211f26); box-shadow: 0 16px 40px rgba(0,0,0,0.55); border: 1px solid rgba(255,255,255,0.08);">
        <div style="width: 48px; height: 48px; border-radius: 16px; background: var(--md-sys-color-primary-container, rgba(168, 85, 247, 0.16)); color: var(--accent, #a855f7); display: flex; align-items: center; justify-content: center; margin-bottom: 18px;">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
        </div>
        <h3 style="margin: 0 0 8px; font-size: calc(20px * var(--font-scale, 1)); font-weight: 600; color: var(--md-sys-color-on-surface, #fff); letter-spacing: -0.01em;">Some tracks are local</h3>
        <p style="margin: 0 0 18px; font-size: calc(13px * var(--font-scale, 1)); line-height: 1.5; color: var(--md-sys-color-on-surface-variant, #cac4d0);">Locate and import local audio files to link them to your imported playlists.</p>
        <div id="local-import-status" style="display: none; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 12px; font-size: calc(12px * var(--font-scale, 1)); font-weight: 500; background: rgba(168, 85, 247, 0.12); color: var(--accent, #a855f7); border: 1px solid rgba(168, 85, 247, 0.25); margin-bottom: 16px;"></div>
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <button type="button" class="btn-pill-primary" id="btn-local-import-folder" style="display: flex; align-items: center; justify-content: flex-start; gap: 12px; height: 44px; padding: 0 16px; font-weight: 500; font-size: calc(13px * var(--font-scale, 1)); border-radius: 14px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;"><path d="M20 6h-8l-2-2H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V8h16v10z"/></svg>
            <span>Import folder</span>
          </button>
          <button type="button" class="btn-pill-primary" id="btn-local-import-files" style="display: flex; align-items: center; justify-content: flex-start; gap: 12px; height: 44px; padding: 0 16px; font-weight: 500; font-size: calc(13px * var(--font-scale, 1)); border-radius: 14px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>
            <span>Import files</span>
          </button>
          <button type="button" class="btn-pill-primary" id="btn-local-import-archive" style="display: flex; align-items: center; justify-content: flex-start; gap: 12px; height: 44px; padding: 0 16px; font-weight: 500; font-size: calc(13px * var(--font-scale, 1)); border-radius: 14px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;"><path d="M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z"/></svg>
            <span>Import archive (.zip)</span>
          </button>
        </div>
        <div style="display: flex; justify-content: flex-end; margin-top: 14px;">
          <button type="button" class="btn-outline-pill" id="btn-local-import-close" style="height: 38px; padding: 0 20px; font-weight: 500; font-size: calc(13px * var(--font-scale, 1)); border-radius: 19px;">Close</button>
        </div>
        <input type="file" id="local-archive-input" accept=".zip" style="display: none;">
      </div>
    `;

    openModal(modal);

    const statusEl = modal.querySelector('#local-import-status');
    const btnFolder = modal.querySelector('#btn-local-import-folder');
    const btnFiles = modal.querySelector('#btn-local-import-files');
    const btnArchive = modal.querySelector('#btn-local-import-archive');
    const btnClose = modal.querySelector('#btn-local-import-close');
    const archiveInput = modal.querySelector('#local-archive-input');

    const handleImportedTracks = (tracks) => {
      if (!tracks || tracks.length === 0) {
        if (statusEl) {
          statusEl.textContent = 'No tracks selected.';
          statusEl.style.display = 'flex';
        }
        return;
      }
      if (typeof mergeLocalFiles === 'function') {
        mergeLocalFiles(tracks);
      }
      const count = matchImportedLocalTracks(playlistsWithLocal, tracks);
      if (statusEl) {
        statusEl.textContent = count > 0 ? `Matched ${count} track${count === 1 ? '' : 's'}!` : 'Tracks imported into local library, but no matching names found.';
        statusEl.style.display = 'flex';
      }
    };

    if (btnFolder) {
      btnFolder.onclick = async () => {
        if (window.electronAPI && window.electronAPI.pickLocalFolder) {
          try {
            const tracks = await window.electronAPI.pickLocalFolder();
            handleImportedTracks(tracks);
          } catch (e) {
            console.warn('Pick local folder error:', e);
          }
        }
      };
    }

    if (btnFiles) {
      btnFiles.onclick = async () => {
        if (window.electronAPI && window.electronAPI.pickLocalFiles) {
          try {
            const tracks = await window.electronAPI.pickLocalFiles();
            handleImportedTracks(tracks);
          } catch (e) {
            console.warn('Pick local files error:', e);
          }
        }
      };
    }

    if (btnArchive && archiveInput) {
      btnArchive.onclick = () => {
        archiveInput.value = '';
        archiveInput.click();
      };
      archiveInput.onchange = async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (statusEl) {
          statusEl.textContent = 'Extracting archive...';
          statusEl.style.display = 'flex';
        }
        const tracks = await extractAudioTracksFromZip(file);
        handleImportedTracks(tracks);
      };
    }

    if (btnClose) {
      btnClose.onclick = () => {
        closeModal(modal);
      };
    }
  }

  function triggerJsonPlaylistImport() {
    const input = document.getElementById('json-playlist-file-input');
    if (!input) return;
    input.value = '';
    input.click();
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
          const playlists = parseJsonPlaylists(text);
          for (const pl of playlists) {
            const created = createPlaylist(pl.name, pl.tracks, pl.cover, {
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
        if (typeof showToast === 'function') {
          showToast(`Imported ${totalCreated} playlist${totalCreated === 1 ? '' : 's'} (${totalTracks} tracks)`, 'success');
        }
        document.getElementById('create-playlist-modal')?.classList.add('hidden');
        if (createdPlaylistsWithLocal.length > 0) {
          showLocalTracksImportModal(createdPlaylistsWithLocal);
        }
      } else {
        if (typeof showToast === 'function') {
          showToast('No valid playlists found in file', 'error');
        }
      }
      jsonFileInput.value = '';
    });
  }

  const btnOpenJsonImport = document.getElementById('btn-open-json-import');
  if (btnOpenJsonImport) {
    btnOpenJsonImport.addEventListener('click', triggerJsonPlaylistImport);
  }

  const btnCpmJson = document.getElementById('btn-cpm-json');
  if (btnCpmJson) {
    btnCpmJson.addEventListener('click', () => {
      document.getElementById('create-playlist-modal')?.classList.add('hidden');
      triggerJsonPlaylistImport();
    });
  }

  const btnImportJsonPlaylists = document.getElementById('btn-import-json-playlists');
  if (btnImportJsonPlaylists) {
    btnImportJsonPlaylists.addEventListener('click', triggerJsonPlaylistImport);
  }

  function confirmChain({ title = 'Import Ailu account', message = 'Importing an account will replace your existing playlists, favorites, custom styles, and settings. Ailu will restart immediately.', confirmLabel = 'Import & Restart', seconds = 3 } = {}) {
    return new Promise((resolve) => {
      let modal = document.getElementById('confirm-chain-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'confirm-chain-modal';
        modal.className = 'modal-backdrop hidden';
        document.body.appendChild(modal);
      }
      let count = seconds;
      modal.innerHTML = `
        <div class="dialog-card" style="max-width: 420px;">
          <h3 style="margin-top: 0;">${escapeHtml(title)}</h3>
          <p style="margin: 8px 0 18px; color: var(--md-sys-color-on-surface-variant); font-size: calc(13px * var(--font-scale, 1)); line-height: 1.45;">${escapeHtml(message)}</p>
          <div class="dialog-actions" style="display: flex; justify-content: flex-end; gap: 10px;">
            <button type="button" class="btn-outline-pill" id="btn-confirm-chain-cancel">Cancel</button>
            <button type="button" class="btn-pill-primary" id="btn-confirm-chain-action" disabled style="opacity: 0.55; cursor: not-allowed;">${escapeHtml(confirmLabel)} (${count})</button>
          </div>
        </div>
      `;
      openModal(modal);

      const btnCancel = modal.querySelector('#btn-confirm-chain-cancel');
      const btnAction = modal.querySelector('#btn-confirm-chain-action');
      let timer = null;

      const cleanup = () => {
        if (timer) clearInterval(timer);
        closeModal(modal);
      };

      btnCancel.onclick = () => {
        cleanup();
        resolve(false);
      };

      timer = setInterval(() => {
        count--;
        if (count > 0) {
          btnAction.textContent = `${confirmLabel} (${count})`;
        } else {
          clearInterval(timer);
          timer = null;
          btnAction.disabled = false;
          btnAction.style.opacity = '1';
          btnAction.style.cursor = 'pointer';
          btnAction.textContent = confirmLabel;
        }
      }, 1000);

      btnAction.onclick = () => {
        if (btnAction.disabled) return;
        cleanup();
        resolve(true);
      };
    });
  }
  window.confirmChain = confirmChain;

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
          showToast('Account exported successfully', 'success');
        } else if (res && !res.canceled) {
          showToast(res.error || 'Account export failed', 'error');
        }
      }
    });
  }

  const btnImportAccount = document.getElementById('btn-import-account');
  if (btnImportAccount) {
    btnImportAccount.onclick = async () => {
      const confirmed = await confirmChain({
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
        showToast((res && res.error) || 'Failed to read account file', 'error');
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
      showToast('Account imported! Restarting...', 'success');
      setTimeout(() => {
        if (window.electronAPI && window.electronAPI.restartApp) {
          window.electronAPI.restartApp();
        } else {
          window.location.reload();
        }
      }, 350);
    };
  }

  function updateAccountHeroColors(imgSrc) {
    const hero = document.getElementById('tg-account-hero');
    if (!hero || !imgSrc) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let rS = 0, gS = 0, bS = 0, cnt = 0;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (a > 70 && (r + g + b) > 40 && (r + g + b) < 700) {
            rS += r; gS += g; bS += b; cnt++;
          }
        }
        const avgR = cnt > 0 ? Math.round(rS / cnt) : 120;
        const avgG = cnt > 0 ? Math.round(gS / cnt) : 60;
        const avgB = cnt > 0 ? Math.round(bS / cnt) : 90;
        const hsl = rgbToHsl(avgR, avgG, avgB);
        const h = hsl.h;
        const s = Math.max(24, Math.min(54, hsl.s || 40));
        hero.style.setProperty('--acc-c1', hslToHex(h, s, 38));
        hero.style.setProperty('--acc-c2', hslToHex((h + 8) % 360, Math.max(18, s - 8), 18));
      } catch (_) {}
    };
    img.src = imgSrc;
  }

  let devsizeMemes = [];
  let lastMemeUrl = '';
  async function loadEasterMemes() {
    const memeEl = document.getElementById('tg-easter-meme');
    if (!memeEl) return;
    if (devsizeMemes.length === 0) {
      try {
        const port = state.serverPort || 38472;
        const res = await fetch(`http://127.0.0.1:${port}/api/devsize-memes`);
        const data = await res.json();
        if (data && data.success && Array.isArray(data.files) && data.files.length > 0) {
          devsizeMemes = data.files;
          const initial = devsizeMemes[Math.floor(Math.random() * devsizeMemes.length)];
          lastMemeUrl = initial;
          memeEl.src = initial;
        }
      } catch (_) {}
    } else if (!memeEl.src || memeEl.src.endsWith('/')) {
      const initial = devsizeMemes[Math.floor(Math.random() * devsizeMemes.length)];
      lastMemeUrl = initial;
      memeEl.src = initial;
    }
  }

  const memeEl = document.getElementById('tg-easter-meme');
  if (memeEl) {
    let memeBusy = false;
    memeEl.onclick = (e) => {
      e.stopPropagation();
      if (memeBusy || !devsizeMemes || !devsizeMemes.length) return;
      memeBusy = true;
      let pool = devsizeMemes.filter(u => u !== lastMemeUrl);
      if (!pool.length) pool = devsizeMemes;
      const nextUrl = pool[Math.floor(Math.random() * pool.length)];
      lastMemeUrl = nextUrl;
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

  const DEFAULT_USER_AVATAR = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='32' fill='%232b2d31'/%3E%3Ccircle cx='32' cy='24' r='11' fill='%23949ba4'/%3E%3Cpath d='M12 56c0-11 9-18 20-18s20 7 20 18' fill='%23949ba4'/%3E%3C/svg%3E";

  function syncLocalAccountUI() {
    const nick = (localStorage.getItem('ailu_user_nickname') || '').trim() || 'User';
    const avatar = (localStorage.getItem('ailu_user_avatar') || '').trim() || DEFAULT_USER_AVATAR;
    const navName = document.getElementById('settings-nav-account-name');
    const nickInput = document.getElementById('account-nickname-input');
    const navAvatar = document.getElementById('settings-nav-avatar');
    const profAvatar = document.getElementById('account-profile-avatar');
    const topAvatar = document.getElementById('top-nav-avatar');

    if (navName) navName.textContent = nick;
    if (nickInput && document.activeElement !== nickInput) nickInput.value = nick;
    [navAvatar, profAvatar, topAvatar].forEach(img => {
      if (img) {
        img.onerror = () => { img.src = DEFAULT_USER_AVATAR; };
        img.src = avatar;
      }
    });

    if (!avatar.startsWith('data:image/svg+xml')) {
      updateAccountHeroColors(avatar);
    }
    loadEasterMemes();
  }
  window.syncLocalAccountUI = syncLocalAccountUI;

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
        syncLocalAccountUI();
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
          syncLocalAccountUI();
        }
      }
    });
  }

  const btnResetAccountAvatar = document.getElementById('btn-reset-account-avatar');
  if (btnResetAccountAvatar) {
    btnResetAccountAvatar.addEventListener('click', () => {
      localStorage.removeItem('ailu_user_avatar');
      syncLocalAccountUI();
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
      showSettingsCategory('integrations');
    });
  }

  document.querySelectorAll('#acc-orbital-widget .acc-satellite-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const plat = btn.dataset.platform;
      if (plat === 'spotify') openSpotifyImportModal();
      else if (plat === 'youtube' || plat === 'ytmusic' || plat === 'soundcloud') openLinkImportModal(plat);
      else if (plat === 'lastfm') {
        const b = document.getElementById('btn-lastfm-open-modal');
        if (b) b.click();
        else showSettingsCategory('integrations');
      } else if (plat === 'discord') {
        showSettingsCategory('integrations');
      } else if (plat === 'wave') {
        playMyWave();
      } else {
        showSettingsCategory('integrations');
      }
    };
  });

  const btnAccLogout = document.getElementById('btn-acc-logout');
  if (btnAccLogout) {
    btnAccLogout.addEventListener('click', async () => {
      const confirmed = await confirmChain({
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
      showToast('Logged out! Restarting...', 'info');
      setTimeout(() => {
        if (window.electronAPI && window.electronAPI.restartApp) {
          window.electronAPI.restartApp();
        } else {
          window.location.reload();
        }
      }, 350);
    });
  }

  syncLocalAccountUI();

  const btnTopProfileAvatar = document.getElementById('btn-top-profile-avatar');
  if (btnTopProfileAvatar) {
    btnTopProfileAvatar.addEventListener('click', (e) => {
      e.stopPropagation();
      openSettingsModal('account');
    });
  }
  function showTopAppMenu(e) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    showInAppContextMenu(e, [
      {
        label: typeof t === 'function' ? t('Settings') : 'Settings',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
        action: () => openSettingsModal('interface')
      },
      {
        label: typeof t === 'function' ? t('Account') : 'Account',
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        action: () => openSettingsModal('account')
      }
    ]);
  }

  const btnTopProfileMenu = document.getElementById('btn-top-profile-menu');
  if (btnTopProfileMenu) {
    btnTopProfileMenu.addEventListener('click', showTopAppMenu);
  }
  const btnTopNavMenu = document.getElementById('btn-top-nav-menu');
  if (btnTopNavMenu) {
    btnTopNavMenu.addEventListener('click', showTopAppMenu);
  }
