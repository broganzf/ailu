import { app } from '../../runtime/app-context.js';

// Module-private state
let trackArtCurrentTrack;

function startShortcutRecording(actionKey, btnEl) {
    app.fn.stopShortcutRecording();
    app.vars.shortcutRecordingTarget = btnEl;
    btnEl.classList.add('recording');
    btnEl.textContent = 'Press key...';

    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (e.key === 'Escape' || e.code === 'Escape') {
        app.fn.stopShortcutRecording();
        renderShortcutsModalBody();
        return;
      }

      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        return;
      }

      app.vars.activeShortcuts[actionKey] = {
        code: e.code,
        ctrl: !!(e.ctrlKey || e.metaKey),
        shift: !!e.shiftKey,
        alt: !!e.altKey
      };
      app.fn.saveCustomShortcuts();
      app.fn.stopShortcutRecording();
      renderShortcutsModalBody();
      if (typeof app.vars.showToast === 'function') {
        app.vars.showToast('Shortcut updated', 'success');
      }
    };

    app.vars.shortcutRecordingCleanup = () => {
      window.removeEventListener('keydown', onKey, true);
    };
    window.addEventListener('keydown', onKey, true);
  }

function renderShortcutsModalBody() {
    if (!app.vars.shortcutsModal) return;
    const bodyContainer = app.vars.shortcutsModal.querySelector('.dialog-card > div:nth-child(2)');
    if (!bodyContainer) return;

    let rowsHtml = '';
    for (const item of app.vars.shortcutMetadata) {
      const binding = app.vars.activeShortcuts[item.key] || app.vars.defaultShortcuts[item.key];
      const badge = app.fn.formatShortcutBadge(binding);
      rowsHtml += `
        <div class="shortcut-row">
          <span class="shortcut-label">${app.vars.escapeHtml(item.label)}</span>
          <button type="button" class="shortcut-edit-btn" data-action="${item.key}" title="Click to change shortcut">
            ${app.vars.escapeHtml(badge)}
          </button>
        </div>
      `;
    }

    rowsHtml += `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08);">
        <span style="font-size: calc(11px * var(--font-scale, 1)); color: var(--md-sys-color-on-surface-variant); opacity: 0.85;">Click to rebind · Esc to cancel</span>
        <button type="button" class="btn-outline-pill" id="btn-reset-shortcuts" style="padding: 4px 12px; font-size: calc(11px * var(--font-scale, 1));">Reset to defaults</button>
      </div>
    `;

    bodyContainer.innerHTML = rowsHtml;

    bodyContainer.querySelectorAll('.shortcut-edit-btn').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        startShortcutRecording(btn.dataset.action, btn);
      });
    });

    const btnReset = bodyContainer.querySelector('#btn-reset-shortcuts');
    if (btnReset) {
      btnReset.addEventListener('click', (ev) => {
        ev.stopPropagation();
        app.fn.stopShortcutRecording();
        app.vars.activeShortcuts = { ...app.vars.defaultShortcuts };
        try { localStorage.removeItem('ailu_keyboard_shortcuts'); } catch (_) {}
        renderShortcutsModalBody();
        if (typeof app.vars.showToast === 'function') {
          app.vars.showToast('Shortcuts reset to defaults', 'info');
        }
      });
    }
  }

function onTrackArtUpdated(track) {
    if (!track) return;

    const currentCover = app.fn.getTrackThumbUrl(track);
    if (currentCover) app.vars.coverAnalysisCache.delete(currentCover);
    if (track.thumbnail) app.vars.coverAnalysisCache.delete(track.thumbnail);
    const art = app.fn.getTrackArt(track);
    if (art.cover) app.vars.coverAnalysisCache.delete(art.cover);

    if (track.id) {
      const cleanId = String(track.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      if (typeof app.vars.analysisCache !== 'undefined' && app.vars.analysisCache.delete) {
        app.vars.analysisCache.delete(cleanId);
      }
    }

    if (app.vars.state.currentTrack && app.fn.isSameTrack(app.vars.state.currentTrack, track)) {
      const thumb = app.fn.getTrackThumbUrl(app.vars.state.currentTrack);
      if (thumb) {
        if (app.vars.el.playbarArtwork) {
          app.vars.el.playbarArtwork.src = thumb;
          if (typeof app.fn.m3cSetImage === 'function') app.fn.m3cSetImage(thumb);
          app.vars.el.playbarArtwork.style.display = 'block';
        }
        if (app.vars.el.artworkFallback) app.vars.el.artworkFallback.style.display = 'none';
        if (app.vars.el.rightPanelCover) {
          app.vars.el.rightPanelCover.src = thumb;
          app.vars.el.rightPanelCover.style.display = 'block';
        }
        if (app.vars.el.rightPanelFallback) app.vars.el.rightPanelFallback.style.display = 'none';
      }
      app.fn.updateRightPanelBanner(thumb);
      app.fn.updateMediaSession();
      app.fn.updateThemeFromState();
    }

    const canonical = app.fn.getTrackCanonicalId(track);
    document.querySelectorAll('.track-row').forEach(row => {
      if (row.dataset && row.dataset.canonicalId === canonical) {
        const wrap = row.querySelector('.track-row-thumb-wrap');
        const img = row.querySelector('.track-row-thumb');
        const newThumb = app.fn.getTrackThumbUrl(track);
        if (img) {
          if (newThumb) {
            img.src = newThumb;
            img.style.display = '';
          } else {
            img.style.display = 'none';
          }
        } else if (wrap && newThumb) {
          const newImg = document.createElement('img');
          newImg.className = 'track-row-thumb';
          newImg.src = newThumb;
          newImg.alt = '';
          newImg.onerror = () => { newImg.style.display = 'none'; };
          wrap.appendChild(newImg);
        }
      }
    });
  }

function renderTrackArtModal() {
    if (!trackArtCurrentTrack) return;
    const t = trackArtCurrentTrack;
    const titleEl = document.getElementById('track-art-modal-title');
    if (titleEl) titleEl.textContent = `Art: ${t.title || 'Untitled'}`;

    const art = app.fn.getTrackArt(t);

    const coverImg = document.getElementById('track-art-cover-img');
    const coverPh = document.getElementById('track-art-cover-placeholder');
    const coverStatus = document.getElementById('track-art-cover-status');
    const activeCover = art.cover || t.thumbnail || '';
    if (activeCover) {
      if (coverImg) {
        coverImg.src = activeCover;
        coverImg.style.display = 'block';
      }
      if (coverPh) coverPh.style.display = 'none';
    } else {
      if (coverImg) coverImg.style.display = 'none';
      if (coverPh) coverPh.style.display = 'block';
    }
    if (coverStatus) coverStatus.textContent = art.cover ? 'Custom cover' : 'Default art';

    const bannerImg = document.getElementById('track-art-banner-img');
    const bannerVid = document.getElementById('track-art-banner-vid');
    const bannerPh = document.getElementById('track-art-banner-placeholder');
    const bannerStatus = document.getElementById('track-art-banner-status');
    const activeBanner = art.banner || localStorage.getItem('ailu_banner_media') || activeCover;
    const isVideo = activeBanner && /\.(mp4|webm)($|\?)/i.test(activeBanner);

    if (activeBanner) {
      if (isVideo) {
        if (bannerImg) bannerImg.style.display = 'none';
        if (bannerVid) {
          bannerVid.src = activeBanner;
          bannerVid.style.display = 'block';
        }
      } else {
        if (bannerVid) bannerVid.style.display = 'none';
        if (bannerImg) {
          bannerImg.src = activeBanner;
          bannerImg.style.display = 'block';
        }
      }
      if (bannerPh) bannerPh.style.display = 'none';
    } else {
      if (bannerImg) bannerImg.style.display = 'none';
      if (bannerVid) bannerVid.style.display = 'none';
      if (bannerPh) bannerPh.style.display = 'block';
    }
    if (bannerStatus) bannerStatus.textContent = art.banner ? 'Custom banner' : (localStorage.getItem('ailu_banner_media') ? 'Global banner' : 'Default art');

    const btnCustomFx = document.getElementById('btn-track-banner-custom-fx');
    const fxControls = document.getElementById('track-banner-fx-controls');
    const sliderBlur = document.getElementById('slider-track-banner-blur');
    const sliderOpacity = document.getElementById('slider-track-banner-opacity');
    const sliderFade = document.getElementById('slider-track-banner-fade');
    const valBlur = document.getElementById('val-track-banner-blur');
    const valOpacity = document.getElementById('val-track-banner-opacity');
    const valFade = document.getElementById('val-track-banner-fade');

    const isFxOn = !!(art.bannerCustomFx || (art.bannerFx && art.bannerFx.enabled));
    if (btnCustomFx) btnCustomFx.classList.toggle('active', isFxOn);
    if (fxControls) fxControls.style.display = isFxOn ? 'flex' : 'none';

    const curBlur = art.bannerBlur !== undefined ? art.bannerBlur : (art.bannerFx && art.bannerFx.blur !== undefined ? art.bannerFx.blur : 3);
    const curOpacity = art.bannerOpacity !== undefined ? art.bannerOpacity : (art.bannerFx && art.bannerFx.opacity !== undefined ? art.bannerFx.opacity : 100);
    const curFade = art.bannerFade !== undefined ? art.bannerFade : (art.bannerFx && art.bannerFx.fade !== undefined ? art.bannerFx.fade : 100);

    if (sliderBlur) {
      sliderBlur.value = curBlur;
      if (valBlur) valBlur.textContent = `${curBlur}px`;
      if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(sliderBlur);
    }
    if (sliderOpacity) {
      sliderOpacity.value = curOpacity;
      if (valOpacity) valOpacity.textContent = `${curOpacity}%`;
      if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(sliderOpacity);
    }
    if (sliderFade) {
      sliderFade.value = curFade;
      if (valFade) valFade.textContent = `${curFade}%`;
      if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(sliderFade);
    }

    if (btnCustomFx) {
      btnCustomFx.onclick = () => {
        const next = !btnCustomFx.classList.contains('active');
        btnCustomFx.classList.toggle('active', next);
        if (fxControls) fxControls.style.display = next ? 'flex' : 'none';
        const b = sliderBlur ? parseInt(sliderBlur.value, 10) : curBlur;
        const o = sliderOpacity ? parseInt(sliderOpacity.value, 10) : curOpacity;
        const f = sliderFade ? parseInt(sliderFade.value, 10) : curFade;
        app.fn.setTrackArt(t, {
          bannerCustomFx: next,
          bannerBlur: b,
          bannerOpacity: o,
          bannerFade: f,
          bannerFx: { enabled: next, blur: b, opacity: o, fade: f }
        });
        onTrackArtUpdated(t);
      };
    }

    if (sliderBlur) {
      sliderBlur.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valBlur) valBlur.textContent = `${v}px`;
        if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(e.target);
        const o = sliderOpacity ? parseInt(sliderOpacity.value, 10) : 100;
        const f = sliderFade ? parseInt(sliderFade.value, 10) : 100;
        const active = btnCustomFx ? btnCustomFx.classList.contains('active') : true;
        app.fn.setTrackArt(t, {
          bannerCustomFx: active,
          bannerBlur: v,
          bannerOpacity: o,
          bannerFade: f,
          bannerFx: { enabled: active, blur: v, opacity: o, fade: f }
        });
        onTrackArtUpdated(t);
      };
    }

    if (sliderOpacity) {
      sliderOpacity.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valOpacity) valOpacity.textContent = `${v}%`;
        if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(e.target);
        const b = sliderBlur ? parseInt(sliderBlur.value, 10) : 3;
        const f = sliderFade ? parseInt(sliderFade.value, 10) : 100;
        const active = btnCustomFx ? btnCustomFx.classList.contains('active') : true;
        app.fn.setTrackArt(t, {
          bannerCustomFx: active,
          bannerBlur: b,
          bannerOpacity: v,
          bannerFade: f,
          bannerFx: { enabled: active, blur: b, opacity: v, fade: f }
        });
        onTrackArtUpdated(t);
      };
    }

    if (sliderFade) {
      sliderFade.oninput = (e) => {
        const v = parseInt(e.target.value, 10);
        if (valFade) valFade.textContent = `${v}%`;
        if (typeof app.fn.updateRangeProg === 'function') app.fn.updateRangeProg(e.target);
        const b = sliderBlur ? parseInt(sliderBlur.value, 10) : 3;
        const o = sliderOpacity ? parseInt(sliderOpacity.value, 10) : 100;
        const active = btnCustomFx ? btnCustomFx.classList.contains('active') : true;
        app.fn.setTrackArt(t, {
          bannerCustomFx: active,
          bannerBlur: b,
          bannerOpacity: o,
          bannerFade: v,
          bannerFx: { enabled: active, blur: b, opacity: v, fade: v }
        });
        onTrackArtUpdated(t);
      };
    }
  }

function openTrackArtModal(track, triggerEl = null) {
    if (!track) return;
    trackArtCurrentTrack = track;
    const modal = document.getElementById('track-art-modal');
    if (!modal) return;
    renderTrackArtModal();
    const card = modal.querySelector('.dialog-card') || modal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    app.fn.openModal(modal);
  }

function closeTrackArtModal() {
    const modal = document.getElementById('track-art-modal');
    if (!modal) return;
    const card = modal.querySelector('.dialog-card') || modal;
    if (card) {
      card.classList.remove('liquid-surface', 'liquid-x', 'liquid-y', 'liquid-open', 'liquid-closing');
    }
    app.fn.closeModal(modal);
  }

export function register() {
  app.fn.openTrackArtModal = openTrackArtModal;
}

export async function init() {
if (app.vars.btnOpenShortcuts && app.vars.shortcutsModal) {
    app.vars.btnOpenShortcuts.addEventListener('click', () => {
      app.fn.stopShortcutRecording();
      renderShortcutsModalBody();
      app.fn.openModal(app.vars.shortcutsModal);
    });
    app.vars.shortcutsModal.addEventListener('click', (event) => {
      if (event.target === app.vars.shortcutsModal) {
        app.fn.stopShortcutRecording();
        app.fn.closeModal(app.vars.shortcutsModal);
      }
    });
  }
if (app.vars.btnCloseShortcutsModal && app.vars.shortcutsModal) {
    app.vars.btnCloseShortcutsModal.addEventListener('click', () => {
      app.fn.stopShortcutRecording();
      app.fn.closeModal(app.vars.shortcutsModal);
    });
  }
if (app.vars.btnCopyDiagnostics) {
    app.vars.btnCopyDiagnostics.addEventListener('click', async () => {
      if (window.electronAPI && typeof window.electronAPI.getDiagnostics === 'function') {
        navigator.clipboard.writeText(await window.electronAPI.getDiagnostics());
        app.vars.showToast('Diagnostics copied. Paste it into your report', 'info');
      }
    });
  }
const btnOpenLogs = document.getElementById('btn-open-logs');
if (btnOpenLogs) {
    btnOpenLogs.addEventListener('click', () => {
      if (window.electronAPI && typeof window.electronAPI.openLogsFolder === 'function') {
        window.electronAPI.openLogsFolder();
      }
    });
  }
trackArtCurrentTrack = null;
window.openTrackArtModal = openTrackArtModal;
const trackArtModal = document.getElementById('track-art-modal');
const btnCloseTrackArtModal = document.getElementById('btn-close-track-art-modal');
const btnChooseTrackCover = document.getElementById('btn-choose-track-cover');
const btnResetTrackCover = document.getElementById('btn-reset-track-cover');
const btnChooseTrackBanner = document.getElementById('btn-choose-track-banner');
const btnResetTrackBanner = document.getElementById('btn-reset-track-banner');
const btnRightPanelArt = document.getElementById('btn-right-panel-art');
if (btnRightPanelArt) {
    btnRightPanelArt.addEventListener('click', () => {
      if (app.vars.state.currentTrack) {
        openTrackArtModal(app.vars.state.currentTrack, btnRightPanelArt);
      }
    });
  }
if (btnCloseTrackArtModal) {
    btnCloseTrackArtModal.addEventListener('click', closeTrackArtModal);
  }
if (trackArtModal) {
    trackArtModal.addEventListener('click', (e) => {
      if (e.target === trackArtModal) closeTrackArtModal();
    });
  }
const isImageFile = (u) => /\.(png|jpe?g|webp|gif)($|\?)/i.test(u);
const isMediaFile = (u) => /\.(png|jpe?g|webp|gif|mp4|webm)($|\?)/i.test(u);
if (btnChooseTrackCover) {
    btnChooseTrackCover.addEventListener('click', async () => {
      if (!trackArtCurrentTrack) return;
      if (window.electronAPI && window.electronAPI.pickMedia) {
        const url = await window.electronAPI.pickMedia();
        if (url) {
          if (!isImageFile(url)) {
            app.vars.showToast('Cover must be an image (PNG, JPG, WebP, GIF)');
            return;
          }
          app.fn.setTrackArt(trackArtCurrentTrack, { cover: url });
          onTrackArtUpdated(trackArtCurrentTrack);
          renderTrackArtModal();
        }
      }
    });
  }
if (btnResetTrackCover) {
    btnResetTrackCover.addEventListener('click', () => {
      if (!trackArtCurrentTrack) return;
      app.fn.setTrackArt(trackArtCurrentTrack, { cover: undefined });
      onTrackArtUpdated(trackArtCurrentTrack);
      renderTrackArtModal();
    });
  }
if (btnChooseTrackBanner) {
    btnChooseTrackBanner.addEventListener('click', async () => {
      if (!trackArtCurrentTrack) return;
      if (window.electronAPI && window.electronAPI.pickMedia) {
        const url = await window.electronAPI.pickMedia();
        if (url) {
          if (!isMediaFile(url)) {
            app.vars.showToast('Banner must be image or video (PNG, JPG, WebP, GIF, MP4, WebM)');
            return;
          }
          app.fn.setTrackArt(trackArtCurrentTrack, { banner: url });
          onTrackArtUpdated(trackArtCurrentTrack);
          renderTrackArtModal();
        }
      }
    });
  }
if (btnResetTrackBanner) {
    btnResetTrackBanner.addEventListener('click', () => {
      if (!trackArtCurrentTrack) return;
      app.fn.setTrackArt(trackArtCurrentTrack, { banner: undefined });
      onTrackArtUpdated(trackArtCurrentTrack);
      renderTrackArtModal();
    });
  }
window.getSidebarLibraryTracks = app.fn.getSidebarLibraryTracks;
window.isTrackInSidebarLibrary = app.fn.isTrackInSidebarLibrary;
window.toggleTrackInSidebarLibrary = app.fn.toggleTrackInSidebarLibrary;
window.renderSidebarLibraryFeed = app.fn.renderSidebarLibraryFeed;
}
