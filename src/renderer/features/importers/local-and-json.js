import { app } from '../../runtime/app-context.js';


function formatTrackForExport(t) {
    if (!t) return null;
    const isLocal = t.platform === 'local' || t.source === 'local' || (typeof t.id === 'string' && t.id.startsWith('local_')) || (typeof t.url === 'string' && t.url.startsWith('file:'));
    function toBasename(val) {
      if (!val || typeof val !== 'string') return '';
      const clean = val.replace(/^file:\/\//i, '').replace(/\\/g, '/');
      const parts = clean.split('/').filter(Boolean);
      return parts.length ? parts[parts.length - 1] : val;
    }
    const id = isLocal ? toBasename(t.id) : String(t.id || '');
    const url = isLocal ? toBasename(t.url) : String(t.url || (id && (t.platform === 'ytmusic' || t.platform === 'youtube') ? `https://music.youtube.com/watch?v=${id}` : ''));
    let cover = String(t.cover || t.thumbnail || t.image || t.artworkUrl || '');
    if (cover.startsWith('file:') || cover.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(cover)) {
      cover = toBasename(cover);
    }
    const thumb = String(t.thumbnail || cover);
    return {
      title: t.title || '',
      artist: t.artist || '',
      album: t.album || '',
      duration: (typeof t.duration === 'number' && Number.isFinite(t.duration))
        ? t.duration
        : (t.duration ? Number(t.duration) : (t.durationMs ? Math.round(t.durationMs / 1000) : null)),
      source: t.source || t.platform || (isLocal ? 'local' : 'unknown'),
      platform: t.platform || t.source || (isLocal ? 'local' : 'unknown'),
      id,
      url,
      cover,
      thumbnail: thumb
    };
  }

async function exportPlaylistsAsJson(playlistsList, defaultFilename = 'playlists.json') {
    const list = Array.isArray(playlistsList) ? playlistsList : [playlistsList];
    const valid = list.filter(Boolean);
    if (!valid.length) {
      if (typeof app.vars.showToast === 'function') app.vars.showToast('No playlists to export', 'error');
      return;
    }
    let appVer = '0.7.5';
    try {
      if (window.electronAPI && window.electronAPI.getAppVersion) {
        const v = await window.electronAPI.getAppVersion();
        if (v) appVer = v;
      }
    } catch (e) {}

    const payload = {
      app: 'Ailu',
      appVersion: appVer,
      exportedAt: new Date().toISOString(),
      playlists: valid.map(pl => ({
        name: pl.name || 'untitled',
        description: pl.description || '',
        tracks: Array.isArray(pl.tracks) ? pl.tracks.map(formatTrackForExport).filter(Boolean) : []
      }))
    };

    if (window.electronAPI && window.electronAPI.savePlaylistsJson) {
      const res = await window.electronAPI.savePlaylistsJson({
        content: JSON.stringify(payload, null, 2),
        defaultName: defaultFilename
      });
      if (res && res.success) {
        const count = valid.length;
        if (typeof app.vars.showToast === 'function') {
          app.vars.showToast(`Exported ${count} playlist${count === 1 ? '' : 's'}`, 'success');
        }
      }
    }
  }

async function exportSinglePlaylist(playlistId) {
    const pl = app.vars.state.playlists.find(p => p.id === playlistId);
    if (!pl) return;
    const safeName = (pl.name || 'playlist').replace(/[/\\?%*:|"<>]/g, '_');
    await exportPlaylistsAsJson([pl], `${safeName}.json`);
  }

async function exportAllPlaylists() {
    await exportPlaylistsAsJson(app.vars.state.playlists, 'ailu-playlists.json');
  }

function parseJsonPlaylists(text) {
    if (!text || typeof text !== 'string') return [];
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return [];
    }
    const result = [];
    if (!parsed) return result;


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
      const livePl = (app.vars.state.playlists || []).find(p => p.id === targetPl.id) || targetPl;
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
      localStorage.setItem('devsize_playlists', JSON.stringify(app.vars.state.playlists));
      if (typeof app.fn.renderPlaylistsList === 'function') app.fn.renderPlaylistsList();
      if (app.vars.state.currentView === 'playlist-detail' && targetPlaylists.some(p => p.id === app.vars.state.currentPlaylistId)) {
        if (typeof app.fn.openPlaylistDetail === 'function') app.fn.openPlaylistDetail(app.vars.state.currentPlaylistId);
      }
      if (typeof app.vars.showToast === 'function') {
        app.vars.showToast(`Matched ${matchedCount} local track${matchedCount === 1 ? '' : 's'}`, 'success');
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

    app.fn.openModal(modal);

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
      if (typeof app.fn.mergeLocalFiles === 'function') {
        app.fn.mergeLocalFiles(tracks);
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
        app.fn.closeModal(modal);
      };
    }
  }

function triggerJsonPlaylistImport() {
    const input = document.getElementById('json-playlist-file-input');
    if (!input) return;
    input.value = '';
    input.click();
  }

export function register() {
  app.fn.exportSinglePlaylist = exportSinglePlaylist;
  app.fn.exportAllPlaylists = exportAllPlaylists;
  app.fn.parseJsonPlaylists = parseJsonPlaylists;
  app.fn.showLocalTracksImportModal = showLocalTracksImportModal;
  app.fn.triggerJsonPlaylistImport = triggerJsonPlaylistImport;
}

export async function init() {

}
