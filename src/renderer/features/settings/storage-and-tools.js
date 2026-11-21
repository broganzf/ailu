import { app } from '../../runtime/app-context.js';


function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

function animateValue(obj, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      obj.textContent = formatBytes(Math.floor(progress * (end - start) + start));
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  }

function readCacheColors() {
    const rootStyle = getComputedStyle(document.documentElement);
    return {
      primary: rootStyle.getPropertyValue('--md-sys-color-primary').trim() || '#6750A4',
      dim: rootStyle.getPropertyValue('--md-sys-color-surface-container-highest-solid').trim() || '#E6E0E9',
      warn: '#F9A825',
      error: rootStyle.getPropertyValue('--md-sys-color-error').trim() || '#B3261E'
    };
  }

function setCacheBarTarget(bar, bytes, duration) {
    bar.from = bar.current;
    bar.to = bytes;
    bar.t0 = performance.now();
    bar.dur = duration;
  }

function drawCacheBar(canvas, bytes, phase) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const lineW = 6;
    const pad = lineW / 2;
    const centerY = h / 2;
    const usable = Math.max(1, w - lineW);

    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(pad, centerY);
    ctx.lineTo(w - pad, centerY);
    ctx.strokeStyle = app.vars.cacheColors.dim;
    ctx.stroke();

    if (bytes <= 0) return;
    const frac = Math.min(1, Math.max(0, bytes / app.vars.CACHE_BAR_MAX_BYTES));
    const fillW = Math.max(frac * usable, app.vars.CACHE_BAR_MIN_VISIBLE_PX);
    const endX = pad + fillW;

    const grad = ctx.createLinearGradient(pad, 0, w - pad, 0);
    grad.addColorStop(0, app.vars.cacheColors.primary);
    grad.addColorStop(app.vars.CACHE_BAR_SAFE_STOP, app.vars.cacheColors.primary);
    grad.addColorStop((app.vars.CACHE_BAR_SAFE_STOP + app.vars.CACHE_BAR_DANGER_STOP) / 2, app.vars.cacheColors.warn);
    grad.addColorStop(app.vars.CACHE_BAR_DANGER_STOP, app.vars.cacheColors.error);
    grad.addColorStop(1, app.vars.cacheColors.error);

    const amplitude = 4;
    const freq = 0.12;
    ctx.beginPath();
    for (let x = pad; x <= endX; x++) {
      const distFromEnd = endX - x;
      const damping = Math.min(1, distFromEnd / 14);
      const distFromStart = x - pad;
      const startDamping = Math.min(1, distFromStart / 14);
      const snakeWave = Math.sin(x * freq - phase) + 0.4 * Math.sin(x * freq * 0.5 - phase * 1.5);
      const y = centerY + snakeWave * (amplitude * damping * startDamping);
      if (x === pad) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = grad;
    ctx.stroke();
  }

function cacheFrame(now) {
    if (document.hidden || !app.vars.state.isWindowVisible || !app.vars.cacheModal || !app.vars.cacheModal.classList.contains('visible')) {
      app.vars.cacheRafId = 0;
      return;
    }
    app.vars.cacheSpeed += (app.vars.cacheTargetSpeed - app.vars.cacheSpeed) * 0.08;
    app.vars.cachePhase += app.vars.cacheSpeed;
    Object.keys(app.vars.cacheBars).forEach((key) => {
      const bar = app.vars.cacheBars[key];
      if (bar.dur > 0) {
        const p = Math.min(1, (now - bar.t0) / bar.dur);
        const ease = 1 - Math.pow(1 - p, 3);
        bar.current = bar.from + (bar.to - bar.from) * ease;
        if (p >= 1) bar.dur = 0;
      }
      drawCacheBar(bar.canvas, bar.current, app.vars.cachePhase);
    });
    app.vars.cacheRafId = requestAnimationFrame(cacheFrame);
  }

function closeCacheModal() {
    if (!app.vars.cacheModal) return;
    app.vars.cacheModal.classList.remove('visible');
    setTimeout(() => {
      if (app.vars.cacheModal.classList.contains('visible')) return;
      app.vars.cacheModal.classList.add('hidden');
      if (app.vars.cacheRafId) {
        cancelAnimationFrame(app.vars.cacheRafId);
        app.vars.cacheRafId = 0;
      }
      if (app.vars.cacheModalCard) app.vars.cacheModalCard.classList.remove('cleaning', 'finishing', 'done');
      if (app.vars.btnConfirmClearCache) app.vars.btnConfirmClearCache.disabled = false;
      if (app.vars.btnCancelCache) app.vars.btnCancelCache.disabled = false;
    }, 200);
  }

async function updateOfflineStorageUI() {
    const elSize = document.getElementById('offline-library-size');
    if (!elSize) return;
    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/offline-library`);
      const data = await res.json();
      if (data && data.success) {
        elSize.textContent = `${data.count} track${data.count === 1 ? '' : 's'} (${formatBytes(data.totalBytes)})`;
        if (Array.isArray(data.tracks)) {
          for (const t of data.tracks) {
            if (t.cleanId) app.vars.cachedTrackIds.add(t.cleanId);
            if (t.id) {
              const cid = typeof app.vars.cleanTrackId === 'function' ? app.vars.cleanTrackId(t.id) : String(t.id).replace(/[^a-zA-Z0-9_-]/g, '_');
              app.vars.cachedTrackIds.add(cid);
              app.vars.cachedTrackIds.add(t.id);
            }
          }
        }
      } else {
        elSize.textContent = '0 tracks (0 B)';
      }
    } catch (e) {
      elSize.textContent = 'Unavailable';
    }
  }

async function updateMusicFolderUI() {
    const elPath = document.getElementById('music-folder-path');
    if (!elPath) return;
    try {
      if (window.electronAPI && window.electronAPI.getDataDir) {
        const info = await window.electronAPI.getDataDir();
        if (info && info.dir) {
          elPath.textContent = info.isCustom ? info.dir : `${info.dir} (default)`;
          return;
        }
      }
    } catch (e) {
      console.warn('getDataDir failed', e);
    }
    elPath.textContent = 'Unavailable';
  }

async function updateDownloadFolderUI() {
    const elPath = document.getElementById('download-folder-path');
    const btnReset = document.getElementById('btn-reset-download-folder');
    if (elPath) {
      try {
        if (window.electronAPI && window.electronAPI.getDownloadDir) {
          const info = await window.electronAPI.getDownloadDir();
          if (info && info.dir) {
            elPath.textContent = info.isCustom ? info.dir : `${info.dir} (default)`;
            if (btnReset) btnReset.classList.toggle('hidden', !info.isCustom);
            return;
          }
        }
      } catch (e) {
        console.warn('getDownloadDir failed', e);
      }
      elPath.textContent = 'Unavailable';
    }
    if (btnReset) btnReset.classList.add('hidden');
  }

function updateToolsUI(status) {
    if (!status) return;

    const isYtDlp = Boolean(status.ytdlp !== undefined ? status.ytdlp : status.ytDlp);
    const isFfmpeg = Boolean(status.ffmpeg || status.ffmpegOptional);
    const isReady = isYtDlp && isFfmpeg;
    app.vars.state.toolsReady = isReady;

    const prog = status.progress || {};
    const errorMsg = status.error || prog.error || '';
    const isError = Boolean(errorMsg || prog.status === 'error');
    const pct = typeof status.percent === 'number' ? status.percent : (typeof prog.percent === 'number' ? prog.percent : 0);
    const step = status.step || (prog.tool ? `downloading ${prog.tool}` : '');

    let activeTool = null;
    if (step.includes('yt-dlp') || prog.tool === 'yt-dlp') activeTool = 'yt-dlp';
    else if (step.includes('ffmpeg') || prog.tool === 'ffmpeg') activeTool = 'ffmpeg';
    else if (!isYtDlp) activeTool = 'yt-dlp';
    else if (!isFfmpeg) activeTool = 'ffmpeg';

    let ytdlpStatus = 'pending';
    let ffmpegStatus = 'pending';

    if (isReady) {
      ytdlpStatus = 'done';
      ffmpegStatus = 'done';
    } else if (isError) {
      if (activeTool === 'yt-dlp') {
        ytdlpStatus = 'error';
        ffmpegStatus = isFfmpeg ? 'done' : 'pending';
      } else {
        ytdlpStatus = isYtDlp ? 'done' : 'pending';
        ffmpegStatus = 'error';
      }
    } else if (activeTool === 'yt-dlp') {
      ytdlpStatus = 'downloading';
      ffmpegStatus = isFfmpeg ? 'done' : 'pending';
    } else if (activeTool === 'ffmpeg') {
      ytdlpStatus = 'done';
      ffmpegStatus = 'downloading';
    } else {
      ytdlpStatus = isYtDlp ? 'done' : 'pending';
      ffmpegStatus = isFfmpeg ? 'done' : 'pending';
    }

    const iconYt = document.getElementById('tools-icon-ytdlp');
    const iconFf = document.getElementById('tools-icon-ffmpeg');
    if (iconYt) iconYt.innerHTML = app.vars.STATUS_ICONS[ytdlpStatus] || app.vars.STATUS_ICONS.pending;
    if (iconFf) iconFf.innerHTML = app.vars.STATUS_ICONS[ffmpegStatus] || app.vars.STATUS_ICONS.pending;

    const pctYt = document.getElementById('tools-pct-ytdlp');
    const pctFf = document.getElementById('tools-pct-ffmpeg');
    if (pctYt) {
      pctYt.textContent = ytdlpStatus === 'downloading' ? `${pct}%` : (ytdlpStatus === 'done' ? 'Ready' : (ytdlpStatus === 'error' ? 'Failed' : ''));
    }
    if (pctFf) {
      pctFf.textContent = ffmpegStatus === 'downloading' ? `${pct}%` : (ffmpegStatus === 'done' ? 'Ready' : (ffmpegStatus === 'error' ? 'Failed' : ''));
    }

    const wrapYt = document.getElementById('tools-wavy-ytdlp');
    const wrapFf = document.getElementById('tools-wavy-ffmpeg');
    if (activeTool === 'yt-dlp' && ytdlpStatus === 'downloading') {
      if (wrapYt) {
        wrapYt.style.display = 'block';
        wrapYt.style.setProperty('--tools-progress', pct.toString());
        if (!app.vars.toolsWavyYt && typeof app.fn.createWavyProgress === 'function') app.vars.toolsWavyYt = app.fn.createWavyProgress(wrapYt);
        if (app.vars.toolsWavyYt) app.vars.toolsWavyYt.set(pct);
      }
      if (wrapFf) wrapFf.style.display = 'none';
    } else if (activeTool === 'ffmpeg' && ffmpegStatus === 'downloading') {
      if (wrapYt) wrapYt.style.display = 'none';
      if (wrapFf) {
        wrapFf.style.display = 'block';
        wrapFf.style.setProperty('--tools-progress', pct.toString());
        if (!app.vars.toolsWavyFf && typeof app.fn.createWavyProgress === 'function') app.vars.toolsWavyFf = app.fn.createWavyProgress(wrapFf);
        if (app.vars.toolsWavyFf) app.vars.toolsWavyFf.set(pct);
      }
    } else {
      if (wrapYt) wrapYt.style.display = 'none';
      if (wrapFf) wrapFf.style.display = 'none';
    }

    const errEl = document.getElementById('tools-error-msg');
    const btnDownload = document.getElementById('btn-confirm-install-tools');
    const btnRetry = document.getElementById('btn-retry-tools');
    const btnDismiss = document.getElementById('btn-dismiss-tools-modal');
    const btnClose = document.getElementById('btn-close-tools-modal');

    

    if (btnClose) btnClose.style.display = 'none';
    if (btnDismiss) btnDismiss.style.display = 'none';
    if (btnDownload) btnDownload.style.display = 'none';

    if (isError) {
      if (errEl) {
        errEl.textContent = errorMsg || 'Installation failed';
        errEl.style.display = 'block';
      }
      if (btnRetry) {
        btnRetry.className = 'btn-pill-primary';
        btnRetry.textContent = 'Retry download';
        btnRetry.style.display = 'inline-flex';
      }
    } else {
      if (errEl) errEl.style.display = 'none';
      if (btnRetry) btnRetry.style.display = 'none';
    }

    const statusText = document.getElementById('tools-status-text');
    const btnInstall = document.getElementById('btn-install-tools');
    if (statusText) {
      if (isReady) {
        statusText.textContent = 'Installed';
        if (btnInstall) {
          btnInstall.classList.add('hidden');
          btnInstall.disabled = false;
        }
      } else if (isError) {
        statusText.textContent = 'Download failed';
        if (btnInstall) {
          btnInstall.classList.remove('hidden');
          btnInstall.disabled = false;
        }
      } else {
        const stepDesc = step || `downloading ${activeTool || 'tools'}`;
        statusText.textContent = `${stepDesc} ${pct}%`;
        if (btnInstall) {
          btnInstall.classList.remove('hidden');
          btnInstall.disabled = true;
        }
      }
    }

    if (isReady) {
      const modal = document.getElementById('tools-install-modal');
      if (modal) app.fn.closeModal(modal);
    }
  }

function pollToolsStatus() {
    if (app.vars.toolsPollInterval) return;
    app.vars.toolsPollInterval = setInterval(async () => {
      if (!app.vars.state.serverPort) return;
      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tools/status`);
        const status = await res.json();
        updateToolsUI(status);
        const isReady = Boolean(status.ytdlp !== undefined ? status.ytdlp : status.ytDlp) && Boolean(status.ffmpeg || status.ffmpegOptional);
        const isError = Boolean(status.error || (status.progress && status.progress.status === 'error'));
        if (isReady) {
          clearInterval(app.vars.toolsPollInterval);
          app.vars.toolsPollInterval = null;
          app.vars.state.toolsReady = true;
          const modal = document.getElementById('tools-install-modal');
          if (modal) app.fn.closeModal(modal);
        } else if (isError) {
          clearInterval(app.vars.toolsPollInterval);
          app.vars.toolsPollInterval = null;
        }
      } catch (e) {}
    }, 500);
  }

function startToolsInstall() {
    const btnInstall = document.getElementById('btn-install-tools');
    if (btnInstall) btnInstall.disabled = true;

    const modal = document.getElementById('tools-install-modal');
    if (modal) app.fn.openModal(modal);

    const btnClose = document.getElementById('btn-close-tools-modal');
    const btnDismiss = document.getElementById('btn-dismiss-tools-modal');
    const btnDownload = document.getElementById('btn-confirm-install-tools');
    const btnRetry = document.getElementById('btn-retry-tools');
    const errEl = document.getElementById('tools-error-msg');

    if (btnClose) btnClose.style.display = 'none';
    if (btnDismiss) btnDismiss.style.display = 'none';
    if (btnDownload) btnDownload.style.display = 'none';
    if (btnRetry) btnRetry.style.display = 'none';
    if (errEl) errEl.style.display = 'none';

    if (app.vars.state.serverPort) {
      fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tools/install`, { method: 'POST' }).catch(() => {
        fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tools-install`, { method: 'POST' }).catch(() => {});
      });
    }
    pollToolsStatus();
  }

async function checkToolsStatus(promptUser = false) {
    if (!app.vars.state.serverPort) return;
    try {
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/tools/status`);
      const status = await res.json();
      updateToolsUI(status);

      const isYtDlp = Boolean(status.ytdlp !== undefined ? status.ytdlp : status.ytDlp);
      const isFfmpeg = Boolean(status.ffmpeg || status.ffmpegOptional);
      if (!isYtDlp || !isFfmpeg) {
        app.vars.state.toolsReady = false;
        const modal = document.getElementById('tools-install-modal');
        if (modal) app.fn.openModal(modal);
        startToolsInstall();
      } else {
        app.vars.state.toolsReady = true;
        const modal = document.getElementById('tools-install-modal');
        if (modal && !modal.classList.contains('hidden')) {
          app.fn.closeModal(modal);
        }
      }
    } catch (e) {}
  }

function stopShortcutRecording() {
    if (app.vars.shortcutRecordingCleanup) {
      try { app.vars.shortcutRecordingCleanup(); } catch (_) {}
      app.vars.shortcutRecordingCleanup = null;
    }
    if (app.vars.shortcutRecordingTarget) {
      app.vars.shortcutRecordingTarget.classList.remove('recording');
      app.vars.shortcutRecordingTarget = null;
    }
  }

export function register() {
  app.fn.formatBytes = formatBytes;
  app.fn.animateValue = animateValue;
  app.fn.readCacheColors = readCacheColors;
  app.fn.setCacheBarTarget = setCacheBarTarget;
  app.fn.cacheFrame = cacheFrame;
  app.fn.closeCacheModal = closeCacheModal;
  app.fn.updateOfflineStorageUI = updateOfflineStorageUI;
  app.fn.updateMusicFolderUI = updateMusicFolderUI;
  app.fn.updateDownloadFolderUI = updateDownloadFolderUI;
  app.fn.startToolsInstall = startToolsInstall;
  app.fn.checkToolsStatus = checkToolsStatus;
  app.fn.stopShortcutRecording = stopShortcutRecording;
}

export async function init() {

}
