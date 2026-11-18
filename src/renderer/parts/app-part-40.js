// app-part-40.js - Ailu renderer application

  const btnNavBack = document.getElementById('btn-nav-back');
  if (btnNavBack) {
    btnNavBack.addEventListener('click', () => {
      pageNavHistory.back();
    });
  }
  const btnNavForward = document.getElementById('btn-nav-forward');
  if (btnNavForward) {
    btnNavForward.addEventListener('click', () => {
      pageNavHistory.forward();
    });
  }

  window.addEventListener('mouseup', (e) => {
    if (e.button === 3) {
      e.preventDefault();
      pageNavHistory.back();
    } else if (e.button === 4) {
      e.preventDefault();
      pageNavHistory.forward();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      pageNavHistory.back();
    } else if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      pageNavHistory.forward();
    }
  });

  if (pageNavHistory) {
    pageNavHistory.updateButtons();
  }

  const linkImportBtns = document.querySelectorAll('.btn-open-link-import, #btn-open-link-import');
  linkImportBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const fromCpm = !!btn.closest('#create-playlist-modal');
      document.getElementById('create-playlist-modal')?.classList.add('hidden');
      if (btn.dataset.platform && !['deezer', 'tiktok', 'vk', 'yandex'].includes(btn.dataset.platform)) setPlatform(btn.dataset.platform, false);
      openLinkImportModal(btn.dataset.platform || '');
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
  if (btnCancelLinkImport) btnCancelLinkImport.addEventListener('click', closeLinkImportModal);
  if (btnConfirmLinkImport) btnConfirmLinkImport.addEventListener('click', handleLinkImportAction);
  if (linkImportUrl) {
    linkImportUrl.addEventListener('input', () => clearImportError(linkImportError));
    linkImportUrl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleLinkImportAction();
      }
    });
  }

  let trackToDownload = null;
  let downloadBatch = null;
  let selectedFormat = localStorage.getItem('ailu_download_format') || 'mp3';
  let selectedQuality = '0';

  function updateDownloadBtnLabel() {
    const label = downloadBatch
      ? `Download ${downloadBatch.tracks.length} track${downloadBatch.tracks.length === 1 ? '' : 's'}`
      : `Download ${selectedFormat.toUpperCase()}`;
    if (el.downloadBtnText) {
      el.downloadBtnText.textContent = label;
    }
    if (el.btnConfirmDownload) {
      el.btnConfirmDownload.title = label;
      el.btnConfirmDownload.setAttribute('aria-label', label);
    }
  }

  function updateLosslessQualityState() {
    const isLossless = selectedFormat === 'flac' || selectedFormat === 'wav';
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

  let trimDraft = { start: 0, end: 180, dur: 180 };
  const waveformPeakCache = new Map();

  function formatPreciseTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec * 10) % 10);
    return `${m}:${s < 10 ? '0' : ''}${s}.${d}`;
  }

  function computeFastWaveformPeaks(track, barCount = 84) {
    if (!track) return new Float32Array(barCount).fill(0.3);
    const cid = getTrackCanonicalId(track);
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
      boundMap(waveformPeakCache, 20);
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
        } else if (track.id && state.serverPort) {
          const checkRes = await fetch(`http://127.0.0.1:${state.serverPort}/api/check-cache?id=${encodeURIComponent(track.id)}`).catch(() => null);
          if (checkRes && checkRes.ok) {
            const checkData = await checkRes.json();
            if (checkData && checkData.cached) {
              targetUrl = `http://127.0.0.1:${state.serverPort}/api/local-track?id=${encodeURIComponent(track.id)}`;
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
          boundMap(waveformPeakCache, 20);
          if (trackToDownload && getTrackCanonicalId(trackToDownload) === cid) {
            renderTrimmerWaveform();
          }
        }
      } catch (_) {}
    })();

    return peaks;
  }

  function renderTrimmerWaveform() {
    const canvas = document.getElementById('capcut-wave-canvas');
    if (!canvas || !trackToDownload) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const barCount = 84;
    const peaks = computeFastWaveformPeaks(trackToDownload, barCount);
    const w = canvas.width || 420;
    const h = canvas.height || 88;
    ctx.clearRect(0, 0, w, h);

    const dur = Math.max(1, trimDraft.dur);
    const startRatio = trimDraft.start / dur;
    const endRatio = trimDraft.end / dur;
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
    const dur = Math.max(1, trimDraft.dur);
    const startPct = (trimDraft.start / dur) * 100;
    const endPct = (trimDraft.end / dur) * 100;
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

    const sStr = formatPreciseTime(trimDraft.start);
    const eStr = formatPreciseTime(trimDraft.end);
    const dStr = formatPreciseTime(Math.max(0, trimDraft.end - trimDraft.start));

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
    if (!track || !el.downloadModal) return;
    trackToDownload = track;
    downloadBatch = null;
    el.downloadModal.classList.remove('batch-mode');
    const dlModeTabs = document.getElementById('dl-mode-tabs');
    if (dlModeTabs) dlModeTabs.style.display = '';

    const modalTitle = document.getElementById('download-modal-title');
    const modalTitleText = document.getElementById('download-modal-title-text');
    if (modalTitleText) modalTitleText.textContent = 'Download track';
    else if (modalTitle) modalTitle.textContent = 'Download track';
    if (el.downloadPreviewTitle) el.downloadPreviewTitle.textContent = track.title || 'untitled';
    if (el.downloadPreviewArtist) el.downloadPreviewArtist.textContent = track.artist || 'unknown artist';

    const dur = (isSameTrack(track, state.currentTrack) && el.nativeAudio && Number.isFinite(el.nativeAudio.duration) && el.nativeAudio.duration > 0)
      ? el.nativeAudio.duration
      : (track.duration && Number(track.duration) > 0 ? Number(track.duration) : 180);
    const tr = getTrackTrim(track);
    trimDraft = {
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
      if (el.downloadPreviewThumb) {
        el.downloadPreviewThumb.src = track.thumbnail;
        el.downloadPreviewThumb.style.display = 'block';
      }
      if (el.downloadPreviewFallback) el.downloadPreviewFallback.style.display = 'none';
    } else {
      if (el.downloadPreviewThumb) el.downloadPreviewThumb.style.display = 'none';
      if (el.downloadPreviewFallback) el.downloadPreviewFallback.style.display = 'flex';
    }

    updateDownloadBtnLabel();
    updateLosslessQualityState();
    updateDownloadCaptionPath();

    const btnDeleteOfflineTrack = document.getElementById('btn-delete-offline-track');
    if (btnDeleteOfflineTrack) {
      btnDeleteOfflineTrack.classList.add('hidden');
      if (track && track.id) {
        fetch(`http://127.0.0.1:${state.serverPort}/api/check-cache?id=${encodeURIComponent(track.id)}`)
          .then(r => r.json())
          .then(res => {
            if (res.cached) {
              btnDeleteOfflineTrack.classList.remove('hidden');
            }
          })
          .catch(() => {});
      }
    }

    openModal(el.downloadModal);
  }

  function openDownloadAllModal(playlist) {
    if (!el.downloadModal) return;
    const tracks = (playlist && Array.isArray(playlist.tracks) ? playlist.tracks : []).filter(t => t.platform !== 'local');
    if (!tracks.length) {
      showToast('No remote tracks to download in this playlist', 'info');
      return;
    }
    trackToDownload = null;
    downloadBatch = { name: playlist.name || 'Playlist', tracks };
    el.downloadModal.classList.add('batch-mode');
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
    if (el.downloadPreviewTitle) el.downloadPreviewTitle.textContent = playlist.name || 'Playlist';
    if (el.downloadPreviewArtist) el.downloadPreviewArtist.textContent = `${tracks.length} track${tracks.length === 1 ? '' : 's'}`;
    if (el.downloadPreviewThumb) el.downloadPreviewThumb.style.display = 'none';
    if (el.downloadPreviewFallback) el.downloadPreviewFallback.style.display = 'none';
    updateDownloadBtnLabel();
    updateLosslessQualityState();
    updateDownloadCaptionPath();
    openModal(el.downloadModal);
  }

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
      const maxRatio = (trimDraft.end - 1.0) / trimDraft.dur;
      ratio = Math.max(0, Math.min(ratio, maxRatio));
      trimDraft.start = Math.round(ratio * trimDraft.dur * 10) / 10;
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
      const minRatio = (trimDraft.start + 1.0) / trimDraft.dur;
      ratio = Math.min(1.0, Math.max(ratio, minRatio));
      trimDraft.end = Math.round(ratio * trimDraft.dur * 10) / 10;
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
      const targetSec = ratio * trimDraft.dur;
      if (isSameTrack(state.currentTrack, trackToDownload)) {
        if (el.nativeAudio) {
          el.nativeAudio.currentTime = targetSec;
          playSmooth();
        }
      } else if (trackToDownload) {
        playTrack(trackToDownload).then(() => {
          if (el.nativeAudio) {
            el.nativeAudio.currentTime = targetSec;
            playSmooth();
          }
        });
      }
    });
  }

  const btnCcPreview = document.getElementById('btn-cc-preview');
  if (btnCcPreview) {
    btnCcPreview.addEventListener('click', async () => {
      if (!trackToDownload) return;
      if (!isSameTrack(state.currentTrack, trackToDownload)) {
        await playTrack(trackToDownload);
      }
      if (el.nativeAudio) {
        el.nativeAudio.currentTime = trimDraft.start;
        playSmooth();
      }
    });
  }

  const btnCcSave = document.getElementById('btn-cc-save');
  if (btnCcSave) {
    btnCcSave.addEventListener('click', () => {
      if (!trackToDownload) return;
      saveTrackTrim(trackToDownload, trimDraft.start, trimDraft.end, trimDraft.dur);
      showToast('Track trim saved (' + formatPreciseTime(trimDraft.start) + ' – ' + formatPreciseTime(trimDraft.end) + ')');
      const btnCcReset = document.getElementById('btn-cc-reset');
      if (btnCcReset) btnCcReset.classList.remove('hidden');
      if (isSameTrack(state.currentTrack, trackToDownload) && el.nativeAudio) {
        if (el.nativeAudio.currentTime < trimDraft.start || el.nativeAudio.currentTime > trimDraft.end) {
          el.nativeAudio.currentTime = trimDraft.start;
        }
      }
    });
  }

  const btnCcReset = document.getElementById('btn-cc-reset');
  if (btnCcReset) {
    btnCcReset.addEventListener('click', () => {
      if (!trackToDownload) return;
      const cid = getTrackCanonicalId(trackToDownload);
      if (cid) {
        const all = getTrackTrims();
        delete all[cid];
        try { localStorage.setItem('ailu_track_trims', JSON.stringify(all)); } catch (_) {}
      }
      trimDraft.start = 0;
      trimDraft.end = trimDraft.dur;
      updateTrimmerUI();
      btnCcReset.classList.add('hidden');
      showToast('Track trim removed');
    });
  }

  function setDownloadFormat(fmt) {
    selectedFormat = fmt || 'mp3';
    localStorage.setItem('ailu_download_format', selectedFormat);
    document.querySelectorAll('.format-chip').forEach(c => {
      c.classList.toggle('active', c.dataset.format === selectedFormat);
    });
    updateDownloadBtnLabel();
    updateLosslessQualityState();
  }

  let losslessWarnTimeout = null;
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

  document.querySelectorAll('.format-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const fmt = chip.dataset.format;
      setDownloadFormat(fmt);
      if (fmt === 'flac' || fmt === 'wav') {
        showLosslessWarnBadge(fmt);
      }
    });
  });

  setDownloadFormat(selectedFormat);

  document.querySelectorAll('.quality-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.quality-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      selectedQuality = chip.dataset.quality;
    });
  });

  let downloadAbort = null;

  function cancelCurrentDownload() {
    if (downloadAbort) {
      try { downloadAbort.abort(); } catch (_) {}
      downloadAbort = null;
      const curSpinner = el.downloadSpinner || document.getElementById('download-spinner');
      if (curSpinner) curSpinner.innerHTML = '';
      if (el.btnConfirmDownload) {
        el.btnConfirmDownload.style.display = '';
        el.btnConfirmDownload.disabled = false;
      }
      updateDownloadBtnLabel();
      showToast('Download cancelled', 'info');
      if (el.downloadModal) closeModal(el.downloadModal);
      return true;
    }
    return false;
  }

  if (el.btnCloseDownloadModal) {
    el.btnCloseDownloadModal.addEventListener('click', () => {
      if (!cancelCurrentDownload()) {
        if (el.downloadModal) closeModal(el.downloadModal);
      }
    });
  }

  if (el.btnCancelDownload) {
    el.btnCancelDownload.addEventListener('click', () => {
      if (!cancelCurrentDownload()) {
        if (el.downloadModal) closeModal(el.downloadModal);
      }
    });
  }

  if (el.btnPlaybarMore) {
    el.btnPlaybarMore.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.currentTrack) {
        openTrackContextMenu(e, state.currentTrack, { row: el.btnPlaybarMore, index: state.queueIndex });
      } else {
        showToast('No track currently playing', 'info');
      }
    });
  }

  const btnPlaybarShare = document.getElementById('btn-playbar-share');
  if (btnPlaybarShare) {
    btnPlaybarShare.addEventListener('click', () => {
      if (state.currentTrack) {
        executeCopyShareLink(state.currentTrack);
      } else {
        showToast('No track currently playing', 'info');
      }
    });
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

  if (el.btnConfirmDownload) {
    el.btnConfirmDownload.addEventListener('click', async () => {
      if (downloadBatch) {
        const tracks = downloadBatch.tracks;
        el.btnConfirmDownload.disabled = true;
        let done = 0;
        let failed = 0;
        let lastDir = null;
        for (let i = 0; i < tracks.length; i++) {
          const t = tracks[i];
          if (el.downloadBtnText) el.downloadBtnText.textContent = `Downloading ${i + 1}/${tracks.length}`;
          if (el.btnConfirmDownload) el.btnConfirmDownload.title = `Downloading ${i + 1}/${tracks.length}`;
          try {
            const customDir = state.downloadDir || localStorage.getItem('ailu_download_dir') || '';
            const thumbUrl = getTrackThumbUrl(t) || t.thumbnail || t.cover || '';
            const downloadUrl = `http://127.0.0.1:${state.serverPort}/api/download?url=${encodeURIComponent(t.url || '')}&id=${encodeURIComponent(t.id || '')}&title=${encodeURIComponent(t.title || '')}&artist=${encodeURIComponent(t.artist || '')}&format=${selectedFormat}&quality=${selectedQuality}&thumbnail=${encodeURIComponent(thumbUrl)}&customDir=${encodeURIComponent(customDir)}`;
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
        el.btnConfirmDownload.disabled = false;
        downloadBatch = null;
        if (el.downloadModal) closeModal(el.downloadModal);
        showToast(failed > 0 ? `Downloaded ${done}/${tracks.length} (${failed} failed)` : `Downloaded ${tracks.length} tracks${lastDir ? ' to ' + lastDir : ''}`, failed > 0 ? 'error' : 'success');
        return;
      }
      if (!trackToDownload) return;
      const t = trackToDownload;

      const trimStartEl = document.getElementById('trim-start');
      const trimEndEl = document.getElementById('trim-end');
      const rawStart = trimStartEl ? trimStartEl.value.trim() : '';
      const rawEnd = trimEndEl ? trimEndEl.value.trim() : '';
