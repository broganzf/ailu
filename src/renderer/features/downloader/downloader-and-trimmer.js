import { app } from '../../runtime/app-context.js';

// Module-private state
let downloadAbort;
let losslessWarnTimeout;
let waveformPeakCache;

function updateDownloadBtnLabel() {
    const label = app.vars.downloadBatch
      ? `Download ${app.vars.downloadBatch.tracks.length} track${app.vars.downloadBatch.tracks.length === 1 ? '' : 's'}`
      : `Download ${app.vars.selectedFormat.toUpperCase()}`;
    if (app.vars.el.downloadBtnText) {
      app.vars.el.downloadBtnText.textContent = label;
    }
    if (app.vars.el.btnConfirmDownload) {
      app.vars.el.btnConfirmDownload.title = label;
      app.vars.el.btnConfirmDownload.setAttribute('aria-label', label);
    }
  }

function updateLosslessQualityState() {
    const isLossless = app.vars.selectedFormat === 'flac' || app.vars.selectedFormat === 'wav';
    const qualityGrid = document.getElementById('quality-chips-grid');
    if (qualityGrid) {
      qualityGrid.classList.toggle('disabled', isLossless);
    }
  }

async function updateDownloadCaptionPath() {
    const elPath = document.getElementById('download-caption-path');
    if (!elPath) return;
    try {
      if (window.electronAPI && window.electronAPI.getDownloadDir) {
        const info = await window.electronAPI.getDownloadDir();
        if (info && info.dir) {
          elPath.textContent = info.dir;
          return;
        }
      }
    } catch (e) {
      console.warn('getDownloadDir failed', e);
    }
    elPath.textContent = '~/Downloads';
  }

function formatPreciseTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec * 10) % 10);
    return `${m}:${s < 10 ? '0' : ''}${s}.${d}`;
  }

function computeFastWaveformPeaks(track, barCount = 84) {
    if (!track) return new Float32Array(barCount).fill(0.3);
    const cid = app.fn.getTrackCanonicalId(track);
    if (cid && waveformPeakCache.has(cid)) {
      return waveformPeakCache.get(cid);
    }
    let seed = 0;
    for (let i = 0; i < cid.length; i++) {
      seed = ((seed << 5) - seed + cid.charCodeAt(i)) | 0;
    }
    function pseudoRandom() {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    }
    const peaks = new Float32Array(barCount);
    for (let i = 0; i < barCount; i++) {
      const t = i / barCount;
      const env = Math.sin(t * Math.PI) * 0.45 + 0.35 +
                  0.15 * Math.sin(t * Math.PI * 4.2) +
                  0.1 * Math.sin(t * Math.PI * 7.8);
      const noise = pseudoRandom() * 0.45 + 0.15;
      const val = Math.max(0.12, Math.min(0.96, env * noise * 1.25));
      peaks[i] = Math.round(val * 100) / 100;
    }
    if (cid) {
      waveformPeakCache.set(cid, peaks);
      app.fn.boundMap(waveformPeakCache, 20);
    }

    
    (async () => {
      try {
        let targetUrl = '';
        if (track.url && String(track.url).startsWith('file:')) {
          targetUrl = track.url;
        } else if (track.path || track.filePath) {
          const p = track.path || track.filePath;
          const norm = String(p).replace(/\\/g, '/');
          targetUrl = norm.startsWith('file:') ? norm : ('file://' + (norm.startsWith('/') ? '' : '/') + encodeURI(norm));
        } else if (track.platform === 'local' && track.path) {
          targetUrl = `file://${encodeURI(track.path)}`;
        } else if (track.id && app.vars.state.serverPort) {
          const checkRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/check-cache?id=${encodeURIComponent(track.id)}`).catch(() => null);
          if (checkRes && checkRes.ok) {
            const checkData = await checkRes.json();
            if (checkData && checkData.cached) {
              targetUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/local-track?id=${encodeURIComponent(track.id)}`;
            }
          }
        }
        if (!targetUrl) return;

        let ab = null;
        if (targetUrl.startsWith('file:')) {
          const resp = await fetch(targetUrl).catch(() => null);
          if (resp && (resp.ok || resp.status === 200 || resp.status === 0)) {
            ab = await resp.arrayBuffer().catch(() => null);
          }
        } else {
          const resp = await fetch(targetUrl, { headers: { Range: 'bytes=0-15000000' } }).catch(() => null);
          if (resp && resp.ok) {
            ab = await resp.arrayBuffer().catch(() => null);
          }
        }
        if (!ab || ab.byteLength === 0) return;
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const audioBuffer = await ctx.decodeAudioData(ab.slice(0)).catch(() => null);
        ctx.close().catch(() => {});
        if (!audioBuffer) return;

        const channelData = audioBuffer.getChannelData(0);
        const blockSize = Math.floor(channelData.length / barCount);
        const upgraded = new Float32Array(barCount);
        let maxPeak = 0.001;
        for (let b = 0; b < barCount; b++) {
          let sum = 0;
          const startIdx = b * blockSize;
          for (let j = 0; j < blockSize; j += 4) {
            const v = Math.abs(channelData[startIdx + j]);
            if (v > sum) sum = v;
          }
          upgraded[b] = sum;
          if (sum > maxPeak) maxPeak = sum;
        }
        for (let b = 0; b < barCount; b++) {
          upgraded[b] = Math.max(0.12, Math.min(1.0, upgraded[b] / maxPeak));
        }
        if (cid) {
          waveformPeakCache.set(cid, upgraded);
          app.fn.boundMap(waveformPeakCache, 20);
          if (app.vars.trackToDownload && app.fn.getTrackCanonicalId(app.vars.trackToDownload) === cid) {
            renderTrimmerWaveform();
          }
        }
      } catch (_) {}
    })();

    return peaks;
  }

function renderTrimmerWaveform() {
    const canvas = document.getElementById('capcut-wave-canvas');
    if (!canvas || !app.vars.trackToDownload) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const barCount = 84;
    const peaks = computeFastWaveformPeaks(app.vars.trackToDownload, barCount);
    const w = canvas.width || 420;
    const h = canvas.height || 88;
    ctx.clearRect(0, 0, w, h);

    const dur = Math.max(1, app.vars.trimDraft.dur);
    const startRatio = app.vars.trimDraft.start / dur;
    const endRatio = app.vars.trimDraft.end / dur;
    const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-primary').trim() || '#a8c7fa';

    const barW = (w / barCount) * 0.6;
    const step = w / barCount;
    for (let i = 0; i < barCount; i++) {
      const ratio = i / (barCount - 1);
      const inside = (ratio >= startRatio - 0.01 && ratio <= endRatio + 0.01);
      ctx.fillStyle = inside ? primaryColor : 'rgba(255, 255, 255, 0.22)';
      const barH = Math.max(6, (peaks[i] || 0.3) * (h - 16));
      const x = i * step + (step - barW) / 2;
      const y = (h - barH) / 2;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 2);
      ctx.fill();
    }
  }

function updateTrimmerUI() {
    const dur = Math.max(1, app.vars.trimDraft.dur);
    const startPct = (app.vars.trimDraft.start / dur) * 100;
    const endPct = (app.vars.trimDraft.end / dur) * 100;
    const widthPct = Math.max(0, endPct - startPct);

    const maskLeft = document.getElementById('cc-mask-left');
    const maskRight = document.getElementById('cc-mask-right');
    const selBox = document.getElementById('cc-selection-box');
    const startVal = document.getElementById('cc-trim-start-val');
    const durVal = document.getElementById('cc-trim-dur-val');
    const endVal = document.getElementById('cc-trim-end-val');
    const floatLeft = document.getElementById('cc-float-left');
    const floatRight = document.getElementById('cc-float-right');
    const trimStartEl = document.getElementById('trim-start');
    const trimEndEl = document.getElementById('trim-end');

    if (maskLeft) maskLeft.style.width = `${startPct}%`;
    if (maskRight) maskRight.style.width = `${100 - endPct}%`;
    if (selBox) {
      selBox.style.left = `${startPct}%`;
      selBox.style.width = `${widthPct}%`;
    }

    const sStr = formatPreciseTime(app.vars.trimDraft.start);
    const eStr = formatPreciseTime(app.vars.trimDraft.end);
    const dStr = formatPreciseTime(Math.max(0, app.vars.trimDraft.end - app.vars.trimDraft.start));

    if (startVal) startVal.textContent = sStr;
    if (durVal) durVal.textContent = dStr;
    if (endVal) endVal.textContent = eStr;
    if (floatLeft) floatLeft.textContent = sStr;
    if (floatRight) floatRight.textContent = eStr;

    if (trimStartEl) trimStartEl.value = sStr;
    if (trimEndEl) trimEndEl.value = eStr;

    renderTrimmerWaveform();
  }

function openDownloadModal(track) {
    if (!track || !app.vars.el.downloadModal) return;
    app.vars.trackToDownload = track;
    app.vars.downloadBatch = null;
    app.vars.el.downloadModal.classList.remove('batch-mode');
    const dlModeTabs = document.getElementById('dl-mode-tabs');
    if (dlModeTabs) dlModeTabs.style.display = '';

    const modalTitle = document.getElementById('download-modal-title');
    const modalTitleText = document.getElementById('download-modal-title-text');
    if (modalTitleText) modalTitleText.textContent = 'Download track';
    else if (modalTitle) modalTitle.textContent = 'Download track';
    if (app.vars.el.downloadPreviewTitle) app.vars.el.downloadPreviewTitle.textContent = track.title || 'untitled';
    if (app.vars.el.downloadPreviewArtist) app.vars.el.downloadPreviewArtist.textContent = track.artist || 'unknown artist';

    const dur = (app.fn.isSameTrack(track, app.vars.state.currentTrack) && app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.duration) && app.vars.el.nativeAudio.duration > 0)
      ? app.vars.el.nativeAudio.duration
      : (track.duration && Number(track.duration) > 0 ? Number(track.duration) : 180);
    const tr = app.fn.getTrackTrim(track);
    app.vars.trimDraft = {
      start: tr ? Math.max(0, tr.start) : 0,
      end: tr ? Math.min(dur, tr.end) : dur,
      dur: dur
    };

    const btnCcReset = document.getElementById('btn-cc-reset');
    if (btnCcReset) {
      if (tr) btnCcReset.classList.remove('hidden');
      else btnCcReset.classList.add('hidden');
    }

    const dlTabs = document.querySelectorAll('.dl-mode-tab');
    dlTabs.forEach(t => t.classList.toggle('active', t.dataset.dlTab === 'download'));
    const dlPaneDownload = document.getElementById('dl-pane-download');
    const dlPaneTrim = document.getElementById('dl-pane-trim');
    if (dlPaneDownload) dlPaneDownload.classList.remove('hidden');
    if (dlPaneTrim) dlPaneTrim.classList.add('hidden');

    updateTrimmerUI();

    if (track.thumbnail) {
      if (app.vars.el.downloadPreviewThumb) {
        app.vars.el.downloadPreviewThumb.src = track.thumbnail;
        app.vars.el.downloadPreviewThumb.style.display = 'block';
      }
      if (app.vars.el.downloadPreviewFallback) app.vars.el.downloadPreviewFallback.style.display = 'none';
    } else {
      if (app.vars.el.downloadPreviewThumb) app.vars.el.downloadPreviewThumb.style.display = 'none';
      if (app.vars.el.downloadPreviewFallback) app.vars.el.downloadPreviewFallback.style.display = 'flex';
    }

    updateDownloadBtnLabel();
    updateLosslessQualityState();
    updateDownloadCaptionPath();

    const btnDeleteOfflineTrack = document.getElementById('btn-delete-offline-track');
    if (btnDeleteOfflineTrack) {
      btnDeleteOfflineTrack.classList.add('hidden');
      if (track && track.id) {
        fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/check-cache?id=${encodeURIComponent(track.id)}`)
          .then(r => r.json())
          .then(res => {
            if (res.cached) {
              btnDeleteOfflineTrack.classList.remove('hidden');
            }
          })
          .catch(() => {});
      }
    }

    app.fn.openModal(app.vars.el.downloadModal);
  }

function openDownloadAllModal(playlist) {
    if (!app.vars.el.downloadModal) return;
    const tracks = (playlist && Array.isArray(playlist.tracks) ? playlist.tracks : []).filter(t => t.platform !== 'local');
    if (!tracks.length) {
      app.vars.showToast('No remote tracks to download in this playlist', 'info');
      return;
    }
    app.vars.trackToDownload = null;
    app.vars.downloadBatch = { name: playlist.name || 'Playlist', tracks };
    app.vars.el.downloadModal.classList.add('batch-mode');
    const dlModeTabs = document.getElementById('dl-mode-tabs');
    if (dlModeTabs) dlModeTabs.style.display = 'none';
    const dlPaneDownload = document.getElementById('dl-pane-download');
    const dlPaneTrim = document.getElementById('dl-pane-trim');
    if (dlPaneDownload) dlPaneDownload.classList.remove('hidden');
    if (dlPaneTrim) dlPaneTrim.classList.add('hidden');
    const modalTitle = document.getElementById('download-modal-title');
    const modalTitleText = document.getElementById('download-modal-title-text');
    if (modalTitleText) modalTitleText.textContent = 'Download playlist';
    else if (modalTitle) modalTitle.textContent = 'Download playlist';
    if (app.vars.el.downloadPreviewTitle) app.vars.el.downloadPreviewTitle.textContent = playlist.name || 'Playlist';
    if (app.vars.el.downloadPreviewArtist) app.vars.el.downloadPreviewArtist.textContent = `${tracks.length} track${tracks.length === 1 ? '' : 's'}`;
    if (app.vars.el.downloadPreviewThumb) app.vars.el.downloadPreviewThumb.style.display = 'none';
    if (app.vars.el.downloadPreviewFallback) app.vars.el.downloadPreviewFallback.style.display = 'none';
    updateDownloadBtnLabel();
    updateLosslessQualityState();
    updateDownloadCaptionPath();
    app.fn.openModal(app.vars.el.downloadModal);
  }

function setDownloadFormat(fmt) {
    app.vars.selectedFormat = fmt || 'mp3';
    localStorage.setItem('ailu_download_format', app.vars.selectedFormat);
    document.querySelectorAll('.format-chip').forEach(c => {
      c.classList.toggle('active', c.dataset.format === app.vars.selectedFormat);
    });
    updateDownloadBtnLabel();
    updateLosslessQualityState();
  }

function showLosslessWarnBadge(fmt = 'flac') {
    let badge = document.getElementById('lossless-warn-badge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'lossless-warn-badge';
      badge.className = 'lossless-warn-badge hidden';
      document.body.appendChild(badge);
    }
    const isRu = (localStorage.getItem('ailu_ui_lang') || localStorage.getItem('ailu_lang') || 'en').startsWith('ru');
    const fmtName = (fmt || 'flac').toUpperCase();
    badge.textContent = isRu
      ? `${fmtName} — не магия: стриминговый звук не станет студийным lossless`
      : `${fmtName} is not magic: streaming audio won't become studio lossless`;

    if (losslessWarnTimeout) {
      clearTimeout(losslessWarnTimeout);
      losslessWarnTimeout = null;
    }
    badge.classList.remove('hidden', 'warn-animate');
    void badge.offsetWidth;
    badge.classList.add('warn-animate');

    losslessWarnTimeout = setTimeout(() => {
      badge.classList.add('hidden');
      badge.classList.remove('warn-animate');
    }, 5000);
  }

function cancelCurrentDownload() {
    if (downloadAbort) {
      try { downloadAbort.abort(); } catch (_) {}
      downloadAbort = null;
      const curSpinner = app.vars.el.downloadSpinner || document.getElementById('download-spinner');
      if (curSpinner) curSpinner.innerHTML = '';
      if (app.vars.el.btnConfirmDownload) {
        app.vars.el.btnConfirmDownload.style.display = '';
        app.vars.el.btnConfirmDownload.disabled = false;
      }
      updateDownloadBtnLabel();
      app.vars.showToast('Download cancelled', 'info');
      if (app.vars.el.downloadModal) app.fn.closeModal(app.vars.el.downloadModal);
      return true;
    }
    return false;
  }

function parseTimeInputToSeconds(str) {
    if (!str || typeof str !== 'string') return null;
    const s = str.trim();
    if (!s) return null;
    if (/^\d+(\.\d+)?$/.test(s)) {
      const val = parseFloat(s);
      return isNaN(val) ? null : Math.max(0, val);
    }
    const parts = s.split(':').map(p => p.trim());
    if (parts.length === 2) {
      const m = parseInt(parts[0], 10);
      const sec = parseFloat(parts[1]);
      if (!isNaN(m) && !isNaN(sec) && m >= 0 && sec >= 0) {
        return m * 60 + sec;
      }
    } else if (parts.length === 3) {
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const sec = parseFloat(parts[2]);
      if (!isNaN(h) && !isNaN(m) && !isNaN(sec) && h >= 0 && m >= 0 && sec >= 0) {
        return h * 3600 + m * 60 + sec;
      }
    }
    return null;
  }

function trimAudioBuffer(ctx, buffer, startSec, endSec) {
    const sampleRate = buffer.sampleRate;
    const numChannels = buffer.numberOfChannels;
    const totalDuration = buffer.duration;
    const start = Math.max(0, Math.min(startSec || 0, totalDuration));
    const end = (endSec !== null && endSec !== undefined && endSec > start)
      ? Math.min(endSec, totalDuration)
      : totalDuration;

    if (start <= 0 && end >= totalDuration) {
      return buffer;
    }

    const startSample = Math.floor(start * sampleRate);
    const endSample = Math.floor(end * sampleRate);
    const length = Math.max(1, endSample - startSample);

    const trimmed = ctx.createBuffer(numChannels, length, sampleRate);
    for (let ch = 0; ch < numChannels; ch++) {
      const srcData = buffer.getChannelData(ch);
      const dstData = trimmed.getChannelData(ch);
      dstData.set(srcData.subarray(startSample, startSample + length));
    }
    return trimmed;
  }

function audioBufferToWav(buffer) {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const bitDepth = 16;
    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;
    const length = buffer.length;
    const dataSize = length * blockAlign;
    const arrayBuffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(arrayBuffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let i = 0; i < length; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
        offset += 2;
      }
    }
    return new Blob([arrayBuffer], { type: 'audio/wav' });
  }

export function register() {
  app.fn.updateDownloadCaptionPath = updateDownloadCaptionPath;
  app.fn.computeFastWaveformPeaks = computeFastWaveformPeaks;
  app.fn.openDownloadModal = openDownloadModal;
  app.fn.openDownloadAllModal = openDownloadAllModal;
}

export async function init() {
app.vars.trimDraft = { start: 0, end: 180, dur: 180 };
waveformPeakCache = new Map();
const dlTabs = document.querySelectorAll('.dl-mode-tab');
dlTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.dlTab;
      dlTabs.forEach(t => t.classList.toggle('active', t === tab));
      const dlPaneDownload = document.getElementById('dl-pane-download');
      const dlPaneTrim = document.getElementById('dl-pane-trim');
      if (target === 'trim') {
        if (dlPaneDownload) dlPaneDownload.classList.add('hidden');
        if (dlPaneTrim) dlPaneTrim.classList.remove('hidden');
        updateTrimmerUI();
      } else {
        if (dlPaneDownload) dlPaneDownload.classList.remove('hidden');
        if (dlPaneTrim) dlPaneTrim.classList.add('hidden');
      }
    });
  });
const ccStage = document.getElementById('capcut-wave-stage');
const ccHandleLeft = document.getElementById('cc-handle-left');
const ccHandleRight = document.getElementById('cc-handle-right');
if (ccHandleLeft && ccStage) {
    let isDraggingLeft = false;
    ccHandleLeft.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      isDraggingLeft = true;
      ccHandleLeft.setPointerCapture(e.pointerId);
      ccHandleLeft.classList.add('dragging');
    });
    ccHandleLeft.addEventListener('pointermove', (e) => {
      if (!isDraggingLeft) return;
      const rect = ccStage.getBoundingClientRect();
      if (!rect.width) return;
      let ratio = (e.clientX - rect.left) / rect.width;
      const maxRatio = (app.vars.trimDraft.end - 1.0) / app.vars.trimDraft.dur;
      ratio = Math.max(0, Math.min(ratio, maxRatio));
      app.vars.trimDraft.start = Math.round(ratio * app.vars.trimDraft.dur * 10) / 10;
      updateTrimmerUI();
    });
    const stopDragLeft = (e) => {
      if (!isDraggingLeft) return;
      isDraggingLeft = false;
      try { ccHandleLeft.releasePointerCapture(e.pointerId); } catch (_) {}
      ccHandleLeft.classList.remove('dragging');
    };
    ccHandleLeft.addEventListener('pointerup', stopDragLeft);
    ccHandleLeft.addEventListener('pointercancel', stopDragLeft);
  }
if (ccHandleRight && ccStage) {
    let isDraggingRight = false;
    ccHandleRight.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      isDraggingRight = true;
      ccHandleRight.setPointerCapture(e.pointerId);
      ccHandleRight.classList.add('dragging');
    });
    ccHandleRight.addEventListener('pointermove', (e) => {
      if (!isDraggingRight) return;
      const rect = ccStage.getBoundingClientRect();
      if (!rect.width) return;
      let ratio = (e.clientX - rect.left) / rect.width;
      const minRatio = (app.vars.trimDraft.start + 1.0) / app.vars.trimDraft.dur;
      ratio = Math.min(1.0, Math.max(ratio, minRatio));
      app.vars.trimDraft.end = Math.round(ratio * app.vars.trimDraft.dur * 10) / 10;
      updateTrimmerUI();
    });
    const stopDragRight = (e) => {
      if (!isDraggingRight) return;
      isDraggingRight = false;
      try { ccHandleRight.releasePointerCapture(e.pointerId); } catch (_) {}
      ccHandleRight.classList.remove('dragging');
    };
    ccHandleRight.addEventListener('pointerup', stopDragRight);
    ccHandleRight.addEventListener('pointercancel', stopDragRight);
  }
if (ccStage) {
    ccStage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.cc-handle')) return;
      const rect = ccStage.getBoundingClientRect();
      if (!rect.width) return;
      let ratio = (e.clientX - rect.left) / rect.width;
      ratio = Math.max(0, Math.min(1.0, ratio));
      const targetSec = ratio * app.vars.trimDraft.dur;
      if (app.fn.isSameTrack(app.vars.state.currentTrack, app.vars.trackToDownload)) {
        if (app.vars.el.nativeAudio) {
          app.vars.el.nativeAudio.currentTime = targetSec;
          app.fn.playSmooth();
        }
      } else if (app.vars.trackToDownload) {
        app.fn.playTrack(app.vars.trackToDownload).then(() => {
          if (app.vars.el.nativeAudio) {
            app.vars.el.nativeAudio.currentTime = targetSec;
            app.fn.playSmooth();
          }
        });
      }
    });
  }
const btnCcPreview = document.getElementById('btn-cc-preview');
if (btnCcPreview) {
    btnCcPreview.addEventListener('click', async () => {
      if (!app.vars.trackToDownload) return;
      if (!app.fn.isSameTrack(app.vars.state.currentTrack, app.vars.trackToDownload)) {
        await app.fn.playTrack(app.vars.trackToDownload);
      }
      if (app.vars.el.nativeAudio) {
        app.vars.el.nativeAudio.currentTime = app.vars.trimDraft.start;
        app.fn.playSmooth();
      }
    });
  }
const btnCcSave = document.getElementById('btn-cc-save');
if (btnCcSave) {
    btnCcSave.addEventListener('click', () => {
      if (!app.vars.trackToDownload) return;
      app.fn.saveTrackTrim(app.vars.trackToDownload, app.vars.trimDraft.start, app.vars.trimDraft.end, app.vars.trimDraft.dur);
      app.vars.showToast('Track trim saved (' + formatPreciseTime(app.vars.trimDraft.start) + ' – ' + formatPreciseTime(app.vars.trimDraft.end) + ')');
      const btnCcReset = document.getElementById('btn-cc-reset');
      if (btnCcReset) btnCcReset.classList.remove('hidden');
      if (app.fn.isSameTrack(app.vars.state.currentTrack, app.vars.trackToDownload) && app.vars.el.nativeAudio) {
        if (app.vars.el.nativeAudio.currentTime < app.vars.trimDraft.start || app.vars.el.nativeAudio.currentTime > app.vars.trimDraft.end) {
          app.vars.el.nativeAudio.currentTime = app.vars.trimDraft.start;
        }
      }
    });
  }
const btnCcReset = document.getElementById('btn-cc-reset');
if (btnCcReset) {
    btnCcReset.addEventListener('click', () => {
      if (!app.vars.trackToDownload) return;
      const cid = app.fn.getTrackCanonicalId(app.vars.trackToDownload);
      if (cid) {
        const all = app.fn.getTrackTrims();
        delete all[cid];
        try { localStorage.setItem('ailu_track_trims', JSON.stringify(all)); } catch (_) {}
      }
      app.vars.trimDraft.start = 0;
      app.vars.trimDraft.end = app.vars.trimDraft.dur;
      updateTrimmerUI();
      btnCcReset.classList.add('hidden');
      app.vars.showToast('Track trim removed');
    });
  }
losslessWarnTimeout = null;
document.querySelectorAll('.format-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const fmt = chip.dataset.format;
      setDownloadFormat(fmt);
      if (fmt === 'flac' || fmt === 'wav') {
        showLosslessWarnBadge(fmt);
      }
    });
  });
setDownloadFormat(app.vars.selectedFormat);
document.querySelectorAll('.quality-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.quality-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      app.vars.selectedQuality = chip.dataset.quality;
    });
  });
downloadAbort = null;
if (app.vars.el.btnCloseDownloadModal) {
    app.vars.el.btnCloseDownloadModal.addEventListener('click', () => {
      if (!cancelCurrentDownload()) {
        if (app.vars.el.downloadModal) app.fn.closeModal(app.vars.el.downloadModal);
      }
    });
  }
if (app.vars.el.btnCancelDownload) {
    app.vars.el.btnCancelDownload.addEventListener('click', () => {
      if (!cancelCurrentDownload()) {
        if (app.vars.el.downloadModal) app.fn.closeModal(app.vars.el.downloadModal);
      }
    });
  }
if (app.vars.el.btnPlaybarMore) {
    app.vars.el.btnPlaybarMore.addEventListener('click', (e) => {
      e.stopPropagation();
      if (app.vars.state.currentTrack) {
        app.fn.openTrackContextMenu(e, app.vars.state.currentTrack, { row: app.vars.el.btnPlaybarMore, index: app.vars.state.queueIndex });
      } else {
        app.vars.showToast('No track currently playing', 'info');
      }
    });
  }
const btnPlaybarShare = document.getElementById('btn-playbar-share');
if (btnPlaybarShare) {
    btnPlaybarShare.addEventListener('click', () => {
      if (app.vars.state.currentTrack) {
        app.fn.executeCopyShareLink(app.vars.state.currentTrack);
      } else {
        app.vars.showToast('No track currently playing', 'info');
      }
    });
  }
if (app.vars.el.btnConfirmDownload) {
    app.vars.el.btnConfirmDownload.addEventListener('click', async () => {
      if (app.vars.downloadBatch) {
        const tracks = app.vars.downloadBatch.tracks;
        app.vars.el.btnConfirmDownload.disabled = true;
        let done = 0;
        let failed = 0;
        let lastDir = null;
        for (let i = 0; i < tracks.length; i++) {
          const t = tracks[i];
          if (app.vars.el.downloadBtnText) app.vars.el.downloadBtnText.textContent = `Downloading ${i + 1}/${tracks.length}`;
          if (app.vars.el.btnConfirmDownload) app.vars.el.btnConfirmDownload.title = `Downloading ${i + 1}/${tracks.length}`;
          try {
            const customDir = app.vars.state.downloadDir || localStorage.getItem('ailu_download_dir') || '';
            const thumbUrl = app.fn.getTrackThumbUrl(t) || t.thumbnail || t.cover || '';
            const downloadUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/download?url=${encodeURIComponent(t.url || '')}&id=${encodeURIComponent(t.id || '')}&title=${encodeURIComponent(t.title || '')}&artist=${encodeURIComponent(t.artist || '')}&format=${app.vars.selectedFormat}&quality=${app.vars.selectedQuality}&thumbnail=${encodeURIComponent(thumbUrl)}&customDir=${encodeURIComponent(customDir)}`;
            const res = await fetch(downloadUrl);
            const text = await res.text();
            let data;
            try {
              data = JSON.parse(text);
            } catch (e) {
              throw new Error(text || 'server error');
            }
            if (!data.success) throw new Error(data.error || 'Failed to download');
            done++;
            if (data.directory) lastDir = data.directory;
          } catch (err) {
            failed++;
            console.error('Download failed:', t.title || t.url || '', err.message);
          }
        }
        app.vars.el.btnConfirmDownload.disabled = false;
        app.vars.downloadBatch = null;
        if (app.vars.el.downloadModal) app.fn.closeModal(app.vars.el.downloadModal);
        app.vars.showToast(failed > 0 ? `Downloaded ${done}/${tracks.length} (${failed} failed)` : `Downloaded ${tracks.length} tracks${lastDir ? ' to ' + lastDir : ''}`, failed > 0 ? 'error' : 'success');
        return;
      }
      if (!app.vars.trackToDownload) return;
      const t = app.vars.trackToDownload;

      const trimStartEl = document.getElementById('trim-start');
      const trimEndEl = document.getElementById('trim-end');
      const rawStart = trimStartEl ? trimStartEl.value.trim() : '';
      const rawEnd = trimEndEl ? trimEndEl.value.trim() : '';


      const parsedStart = parseTimeInputToSeconds(rawStart);
      const startSec = (parsedStart !== null && parsedStart >= 0) ? parsedStart : 0;
      const endSec = rawEnd ? parseTimeInputToSeconds(rawEnd) : null;

      if (endSec !== null && endSec <= startSec) {
        app.vars.showToast('Trim end must be after start', 'error');
        return;
      }

      if (app.vars.el.btnConfirmDownload) {
        app.vars.el.btnConfirmDownload.disabled = true;
        app.vars.el.btnConfirmDownload.style.display = 'none';
      }
      const spinnerEl = app.vars.el.downloadSpinner || document.getElementById('download-spinner');
      if (spinnerEl) {
        spinnerEl.innerHTML = `<div class="m3-spinner-container" style="width: 32px; height: 32px; padding: 4px; background: transparent; color: var(--md-sys-color-primary);"><svg class="m3-btn-shape-spinner" viewBox="-180 -180 360 360" style="width: 24px; height: 24px;"><path fill="currentColor" d="${app.vars.DEFAULT_SPINNER_SHAPE_PATH}"/></svg></div>`;
      }

      app.vars.showToast(`Downloading: ${t.title || 'Track'} (.${app.vars.selectedFormat})`, 'info');
      downloadAbort = new AbortController();

      try {
        let audioSourceUrl = null;
        const isLocal = Boolean(
          t.platform === 'local' ||
          t.source === 'local' ||
          (typeof t.id === 'string' && t.id.startsWith('local_')) ||
          (typeof t.url === 'string' && t.url.startsWith('file:')) ||
          Boolean(t.path) ||
          Boolean(t.filePath)
        );

        const isCurrent = app.fn.isSameTrack(t, app.vars.state.currentTrack);
        if (isCurrent && app.vars.el.nativeAudio && app.vars.el.nativeAudio.src && !app.vars.el.nativeAudio.src.startsWith('blob:')) {
          audioSourceUrl = app.vars.el.nativeAudio.src;
        }

        if (isLocal) {
          if (!audioSourceUrl) {
            const localMatch = (app.vars.state.localFiles || []).concat(app.vars.state.localTracks || []).find(item => item && (
              (t.id && item.id === t.id) ||
              (t.path && (item.path === t.path || item.filePath === t.path)) ||
              (t.url && item.url === t.url)
            ));
            const p = t.path || t.filePath || localMatch?.path || localMatch?.filePath;
            const u = t.url || localMatch?.url;
            if (u && String(u).startsWith('file:')) {
              audioSourceUrl = u;
            } else if (p) {
              const norm = String(p).replace(/\\/g, '/');
              audioSourceUrl = norm.startsWith('file:') ? norm : ('file://' + (norm.startsWith('/') ? '' : '/') + encodeURI(norm));
            } else if (u) {
              audioSourceUrl = u;
            }
          }

          if (!audioSourceUrl && t.id) {
            try {
              const libUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/library-file?id=${encodeURIComponent(t.id)}`;
              const checkLib = await fetch(libUrl, { method: 'HEAD', signal: downloadAbort.signal }).catch(() => null);
              if (checkLib && checkLib.ok) {
                audioSourceUrl = libUrl;
              }
            } catch (_) {}
          }

          if (!audioSourceUrl && t.id) {
            try {
              const checkRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/check-cache?id=${encodeURIComponent(t.id)}`, { signal: downloadAbort.signal });
              const checkData = await checkRes.json();
              if (checkData && checkData.cached) {
                audioSourceUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/local-track?id=${encodeURIComponent(t.id)}`;
              }
            } catch (_) {}
          }

          if (!audioSourceUrl) {
            throw new Error('Local file not found on disk');
          }
        } else {
          if (!audioSourceUrl && t.id) {
            try {
              const checkRes = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/check-cache?id=${encodeURIComponent(t.id)}`, { signal: downloadAbort.signal });
              const checkData = await checkRes.json();
              if (checkData && checkData.cached) {
                audioSourceUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/local-track?id=${encodeURIComponent(t.id)}`;
              }
            } catch (_) {}
          }

          if (!audioSourceUrl) {
            const streamInfoUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/stream-info?url=${encodeURIComponent(t.url || '')}&id=${encodeURIComponent(t.id || '')}&platform=${t.platform || 'ytmusic'}&title=${encodeURIComponent(t.title || '')}&artist=${encodeURIComponent(t.artist || '')}&duration=${encodeURIComponent(t.duration || 0)}`;
            const streamRes = await fetch(streamInfoUrl, { signal: downloadAbort.signal });
            const streamData = await streamRes.json();
            if (!streamData || !streamData.success || (!streamData.streamUrl && !streamData.proxyUrl)) {
              throw new Error((streamData && streamData.error) || 'Failed to locate track audio stream');
            }
            audioSourceUrl = streamData.isLocal ? streamData.streamUrl : (streamData.proxyUrl || streamData.streamUrl);
          }
        }

        let fetchUrl = audioSourceUrl;
        const isFile = fetchUrl.startsWith('file:');
        const isLoopback = isFile || fetchUrl.startsWith('http://127.0.0.1') || fetchUrl.startsWith('http://localhost');
        if (!isLoopback) {
          fetchUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/audio-proxy?url=${encodeURIComponent(audioSourceUrl)}`;
        }

        let arrayBuffer = null;
        if (isFile) {
          try {
            const resFile = await fetch(fetchUrl, { signal: downloadAbort.signal });
            if (resFile.ok || resFile.status === 200 || resFile.status === 0) {
              const ab = await resFile.arrayBuffer();
              if (ab && ab.byteLength > 0) arrayBuffer = ab;
            }
          } catch (fe) {
            console.warn('Fetch local file warning, will try XHR fallback:', fe);
          }
          if (!arrayBuffer) {
            arrayBuffer = await new Promise((resolve, reject) => {
              const xhr = new XMLHttpRequest();
              xhr.open('GET', fetchUrl, true);
              xhr.responseType = 'arraybuffer';
              xhr.onload = () => {
                if ((xhr.status === 200 || xhr.status === 0) && xhr.response && xhr.response.byteLength > 0) {
                  resolve(xhr.response);
                } else {
                  reject(new Error(`Failed to load audio (${xhr.status || 'empty'})`));
                }
              };
              xhr.onerror = () => reject(new Error('Failed to load local audio file'));
              if (downloadAbort?.signal) {
                downloadAbort.signal.addEventListener('abort', () => {
                  try { xhr.abort(); } catch (_) {}
                  reject(new DOMException('Aborted', 'AbortError'));
                });
              }
              xhr.send();
            });
          }
        } else {
          const resFile = await fetch(fetchUrl, { signal: downloadAbort.signal });
          if (!resFile.ok) throw new Error(`Failed to load audio (${resFile.status})`);
          arrayBuffer = await resFile.arrayBuffer();
        }

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        const decodeCtx = app.vars.audioEngine.ctx || new (window.AudioContext || window.webkitAudioContext)();
        const decodedBuffer = await new Promise((resolve, reject) => {
          decodeCtx.decodeAudioData(arrayBuffer.slice(0), resolve, reject);
        });

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        let bufferToProcess = decodedBuffer;
        if (startSec > 0 || (endSec !== null && endSec < decodedBuffer.duration)) {
          bufferToProcess = trimAudioBuffer(decodeCtx, decodedBuffer, startSec, endSec);
        }

        const applyEffects = Boolean(document.getElementById('download-apply-effects')?.checked);
        let finalBuffer = bufferToProcess;
        if (applyEffects) {
          const currentSettings = {
            ...app.vars.state.audioSettings,
            volume: 1.0,
            eq: { ...(app.vars.state.audioSettings.eq || {}) },
            eqBands: Array.isArray(app.vars.state.audioSettings.eqBands) ? [...app.vars.state.audioSettings.eqBands] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
          };
          finalBuffer = await app.vars.audioEngine.renderOffline(bufferToProcess, currentSettings);
        }

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        const wavBlob = audioBufferToWav(finalBuffer);

        if (downloadAbort?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        let thumbUrl = app.fn.getTrackThumbUrl(t) || t.thumbnail || t.cover || '';
        if (thumbUrl && String(thumbUrl).startsWith('file://')) {
          try {
            thumbUrl = decodeURIComponent(new URL(thumbUrl).pathname);
          } catch (_) {
            thumbUrl = decodeURIComponent(String(thumbUrl).replace(/^file:\/\//, ''));
          }
        }
        const customDir = app.vars.state.downloadDir || localStorage.getItem('ailu_download_dir') || '';
        const encodeUrl = `http://127.0.0.1:${app.vars.state.serverPort}/api/encode?title=${encodeURIComponent(t.title || 'untitled')}&artist=${encodeURIComponent(t.artist || 'unknown artist')}&format=${app.vars.selectedFormat}&quality=${app.vars.selectedQuality}&thumbnail=${encodeURIComponent(thumbUrl)}&customDir=${encodeURIComponent(customDir)}`;
        const resEncode = await fetch(encodeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: wavBlob,
          signal: downloadAbort.signal
        });
        const textEncode = await resEncode.text();
        let dataEncode;
        try {
          dataEncode = JSON.parse(textEncode);
        } catch (e) {
          throw new Error(textEncode || 'Server error');
        }
        if (!dataEncode.success) throw new Error(dataEncode.error || 'Failed to encode');

        app.vars.showToast(`Download complete: saved to ${dataEncode.directory ? dataEncode.directory + '/' : ''}${dataEncode.filename}`, 'info');
        if (app.vars.el.downloadModal) app.fn.closeModal(app.vars.el.downloadModal);
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error('Download error:', err);
        app.vars.showToast(`Download failed: ${err.message}`, 'error');
      } finally {
        downloadAbort = null;
        const curSpinner = app.vars.el.downloadSpinner || document.getElementById('download-spinner');
        if (curSpinner) curSpinner.innerHTML = '';
        if (app.vars.el.btnConfirmDownload) {
          app.vars.el.btnConfirmDownload.style.display = '';
          app.vars.el.btnConfirmDownload.disabled = false;
        }
        updateDownloadBtnLabel();
      }
    });
  }
const btnDownloadPlaylist = document.getElementById('btn-download-playlist');
if (btnDownloadPlaylist) {
    btnDownloadPlaylist.addEventListener('click', () => {
      const pl = (app.vars.state.playlists || []).find(p => p.id === app.vars.state.currentPlaylistId);
      openDownloadAllModal(pl);
    });
  }
const btnPlayPlaylistShuffle = document.getElementById('btn-play-playlist-shuffle');
if (btnPlayPlaylistShuffle) {
    btnPlayPlaylistShuffle.addEventListener('click', () => {
      const pl = (app.vars.state.playlists || []).find(p => p.id === app.vars.state.currentPlaylistId);
      if (!pl || !pl.tracks || pl.tracks.length === 0) return;
      const list = app.fn.sortTracksFor('playlist', pl.tracks, pl.id);
      const shuffled = [...list];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      app.vars.state.isRadioQueue = false;
      app.vars.state.queueHistory = [];
      if (!app.vars.state.isShuffle) {
        app.vars.state.isShuffle = true;
        localStorage.setItem('ailu_shuffle', '1');
        if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.add('active');
      }
      app.fn.playTrack(shuffled[0], shuffled, 0, 'playlist');
    });
  }
const btnPlayPlaylist = app.vars.el.btnPlayPlaylist || document.getElementById('btn-play-playlist');
if (btnPlayPlaylist) {
    btnPlayPlaylist.addEventListener('click', () => {
      const pl = (app.vars.state.playlists || []).find(p => p.id === app.vars.state.currentPlaylistId);
      if (!pl || !pl.tracks?.length) return;
      const list = app.fn.sortTracksFor('playlist', pl.tracks, pl.id);
      app.vars.state.isRadioQueue = false;
      app.vars.state.queueHistory = [];
      if (app.vars.state.isShuffle) {
        app.vars.state.isShuffle = false;
        localStorage.setItem('ailu_shuffle', '0');
        if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.remove('active');
      }
      app.fn.playTrack(list[0], list, 0, 'playlist');
    });
  }
const btnPlaylistMore = document.getElementById('btn-playlist-more');
if (btnPlaylistMore) {
    btnPlaylistMore.addEventListener('click', (e) => {
      app.fn.openPlaylistInAppMenu(e, app.vars.state.currentPlaylistId);
    });
  }
app.fn.refreshNavBadges();
app.fn.renderPlaylistsList();
app.fn.renderPresets();
app.fn.syncSettingsSlidersToState();
app.fn.applyVisualEffects();
app.vars.analysisCache = new Map();
app.vars.myWaveCurrentTracks = (Array.isArray(app.vars.myWaveCurrentTracks) && app.vars.myWaveCurrentTracks.length > 0) ? app.vars.myWaveCurrentTracks : [];
app.vars.jumpBackCurrentTracks = [];
app.vars.homeMode = localStorage.getItem('ailu_home_pane') === 'recent' ? 'recent' : 'wave';
app.vars.isExtendingMyWave = false;
app.vars.WAVE_SKIPS_KEY = 'ailu_wave_skips';
app.vars.FAILED_TRACKS_KEY = 'ailu_failed_tracks';
}
