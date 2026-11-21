import { app } from '../../runtime/app-context.js';


function updateRulerTicks(wrap, rawRatio) {
    const ticks = wrap ? wrap.querySelectorAll('.sl-ruler i') : null;
    if (ticks && ticks.length) {
      const len = ticks.length;
      ticks.forEach((tick, idx) => {
        const tickRatio = len > 1 ? idx / (len - 1) : 0;
        const dist = Math.abs(tickRatio - rawRatio);
        const proximity = Math.max(0, 1 - dist / 0.28);
        const opacity = 0.22 + 0.78 * Math.pow(proximity, 1.6);
        tick.style.setProperty('--th', '10px');
        tick.style.setProperty('--to', opacity.toFixed(2));
        tick.style.setProperty('--tc', '#ffffff');
      });
    }
  }

function syncRulerTicks(wrap, rawRatio) {
    updateRulerTicks(wrap, rawRatio);
  }

function isSpeedLinkedToPitch() {
    return localStorage.getItem('ailu_link_speed_pitch') !== '0';
  }

function getEffectiveSpeed(s = app.vars.state.audioSettings) {
    if (!s) return 1.0;
    if (Math.abs((s.speedPitch ?? 1.0) - 1.0) > 0.001) return s.speedPitch;
    if (Math.abs((s.speed ?? 1.0) - 1.0) > 0.001) return s.speed;

    return 1.0;
  }

function setUnifiedSpeed(rawVal) {
    app.fn.initAudioContext();
    const val = Math.max(0.5, Math.min(2.0, Math.round((parseFloat(rawVal) || 1.0) * 100) / 100));
    if (isSpeedLinkedToPitch()) {
      app.vars.state.audioSettings.speedPitch = val;
      app.vars.state.audioSettings.speed = 1.0;
    } else {
      app.vars.state.audioSettings.speed = val;
      app.vars.state.audioSettings.speedPitch = 1.0;
    }
    app.vars.state.activePresetId = null;
    syncSettingsSlidersToState();
    app.fn.applyAudioSettings();
    app.fn.renderPresets();
  }

function setUnifiedPitch(rawVal) {
    app.fn.initAudioContext();
    const val = Math.max(-12, Math.min(12, Math.round((parseFloat(rawVal) || 0) * 10) / 10));
    app.vars.state.audioSettings.pitch = val;
    app.vars.state.activePresetId = null;
    syncSettingsSlidersToState();
    app.fn.applyAudioSettings();
    app.fn.renderPresets();
  }

function syncAudioKeepAcross() {
    const keepBtn = document.getElementById('btn-audio-keep-across');
    if (keepBtn) keepBtn.classList.toggle('active', Boolean(app.vars.soundPersistenceEnabled));
  }

function syncSettingsSlidersToState() {
    app.vars.el.sliderSpeed = document.getElementById('slider-speed');
    app.vars.el.valSpeed = document.getElementById('val-speed');
    const s = app.vars.state.audioSettings;
    const updateWrap = (input) => {
      if (!input) return;
      const wrap = input.closest('.sl');
      if (wrap) {
        const min = input.min === '' ? 0 : parseFloat(input.min);
        const max = input.max === '' ? 100 : parseFloat(input.max);
        const rawRatio = max > min ? (parseFloat(input.value) - min) / (max - min) : 0;
        wrap.style.setProperty('--v', rawRatio);
        updateRulerTicks(wrap, rawRatio);
      }
    };

    const effSpeed = getEffectiveSpeed(s);
    const slSpeed = app.vars.el.sliderSpeed || document.getElementById('slider-speed');
    if (slSpeed) { slSpeed.value = effSpeed; updateWrap(slSpeed); }
    const vlSpeed = app.vars.el.valSpeed || document.getElementById('val-speed');
    if (vlSpeed) vlSpeed.textContent = 'x' + Number(effSpeed).toFixed(2);

    document.querySelectorAll('#speed-preset-pills .speed-pill-btn, .speed-pill-btn').forEach(b => b.classList.toggle('active', Math.abs(parseFloat(b.dataset.speedVal) - effSpeed) < 0.015));
    if (typeof window.syncSpeedPillsIndicator === 'function') window.syncSpeedPillsIndicator();

    const btnLink = document.getElementById('btn-link-speed-pitch');
    if (btnLink) btnLink.classList.toggle('active', isSpeedLinkedToPitch());
    syncAudioKeepAcross();

    if (app.vars.el.sliderSpeedPitch) { app.vars.el.sliderSpeedPitch.value = s.speedPitch; updateWrap(app.vars.el.sliderSpeedPitch); }
    if (app.vars.el.valSpeedPitch) app.vars.el.valSpeedPitch.textContent = `${s.speedPitch.toFixed(2)}x`;

    const slPitch = document.getElementById('slider-pitch');
    const pVal = Number(s.pitch) || 0;
    if (slPitch) { slPitch.value = pVal; updateWrap(slPitch); }
    const vlPitch = document.getElementById('val-pitch');
    if (vlPitch) vlPitch.textContent = (pVal > 0 ? '+' : '') + pVal.toFixed(1) + ' st';

    if (app.vars.el.sliderReverb) { app.vars.el.sliderReverb.value = s.reverb; updateWrap(app.vars.el.sliderReverb); }
    if (app.vars.el.valReverb) app.vars.el.valReverb.textContent = `${s.reverb}%`;
    const activeReverbPreset = s.reverbPreset || 'studio';
    document.querySelectorAll('#reverb-preset-pills .reverb-room-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.reverbPreset === activeReverbPreset);
    });
    const btnQuickRev = document.getElementById('btn-quick-reverb');
    if (btnQuickRev) btnQuickRev.classList.toggle('active', (s.reverb || 0) > 0);

    if (app.vars.el.sliderDistortion) { app.vars.el.sliderDistortion.value = s.distortion; updateWrap(app.vars.el.sliderDistortion); }
    if (app.vars.el.valDistortion) app.vars.el.valDistortion.textContent = `${s.distortion}%`;

    if (app.vars.el.sliderGain) { app.vars.el.sliderGain.value = Math.round(s.volume * 100); updateWrap(app.vars.el.sliderGain); }
    if (app.vars.el.valGain) app.vars.el.valGain.textContent = `${Math.round(s.volume * 100)}%`;

    if (app.vars.el.sliderEcho) { app.vars.el.sliderEcho.value = s.echo; updateWrap(app.vars.el.sliderEcho); }
    if (app.vars.el.valEcho) app.vars.el.valEcho.textContent = `${s.echo}%`;

    const eq = s.eq || { low: 0, mid: 0, high: 0 };
    if (app.vars.el.sliderEqLow) { app.vars.el.sliderEqLow.value = eq.low; updateWrap(app.vars.el.sliderEqLow); }
    if (app.vars.el.valEqLow) app.vars.el.valEqLow.textContent = `${eq.low > 0 ? '+' : ''}${eq.low} dB`;
    if (app.vars.el.sliderEqMid) { app.vars.el.sliderEqMid.value = eq.mid; updateWrap(app.vars.el.sliderEqMid); }
    if (app.vars.el.valEqMid) app.vars.el.valEqMid.textContent = `${eq.mid > 0 ? '+' : ''}${eq.mid} dB`;
    if (app.vars.el.sliderEqHigh) { app.vars.el.sliderEqHigh.value = eq.high; updateWrap(app.vars.el.sliderEqHigh); }
    if (app.vars.el.valEqHigh) app.vars.el.valEqHigh.textContent = `${eq.high > 0 ? '+' : ''}${eq.high} dB`;

    const bands = s.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    if (typeof window.updateSpotifyEqUI === 'function') {
      window.updateSpotifyEqUI();
    }

    if (app.vars.state.hqSettings) {
      if (app.vars.el.sliderHqVocal) { app.vars.el.sliderHqVocal.value = app.vars.state.hqSettings.vocal; updateWrap(app.vars.el.sliderHqVocal); if (app.vars.el.valHqVocal) app.vars.el.valHqVocal.textContent = `${app.vars.state.hqSettings.vocal > 0 ? '+' : ''}${app.vars.state.hqSettings.vocal}%`; }
      if (app.vars.el.sliderHqAir) { app.vars.el.sliderHqAir.value = app.vars.state.hqSettings.air; updateWrap(app.vars.el.sliderHqAir); if (app.vars.el.valHqAir) app.vars.el.valHqAir.textContent = `${app.vars.state.hqSettings.air > 0 ? '+' : ''}${app.vars.state.hqSettings.air}%`; }
      if (app.vars.el.sliderHqBass) { app.vars.el.sliderHqBass.value = app.vars.state.hqSettings.bass; updateWrap(app.vars.el.sliderHqBass); if (app.vars.el.valHqBass) app.vars.el.valHqBass.textContent = `${app.vars.state.hqSettings.bass > 0 ? '+' : ''}${app.vars.state.hqSettings.bass}%`; }
      if (app.vars.el.hqPresetChips) app.vars.el.hqPresetChips.forEach(c => c.classList.toggle('active', c.dataset.preset === app.vars.state.hqSettings.preset));
    }
  }

function updateRightPanelTitleMarquee() {
    const titleEl = app.vars.el.rightPanelTitle || document.getElementById('right-panel-title');
    if (!titleEl) return;
    let inner = titleEl.querySelector('.rp-title-inner');
    if (!inner) {
      const txt = titleEl.textContent || '';
      titleEl.textContent = '';
      inner = document.createElement('span');
      inner.className = 'rp-title-inner';
      inner.textContent = txt;
      titleEl.appendChild(inner);
    }
    titleEl.classList.remove('is-marquee', 'fade-end');
    titleEl.style.removeProperty('--rp-marquee-dist');
    titleEl.style.removeProperty('--rp-marquee-dur');
    const boxW = titleEl.clientWidth;
    const textW = inner.scrollWidth;
    if (boxW > 20 && textW > boxW + 2) {
      const dist = Math.ceil(textW - boxW + 16);
      const dur = Math.max(7, Math.min(20, 5 + dist / 24));
      titleEl.style.setProperty('--rp-marquee-dist', '-' + dist + 'px');
      titleEl.style.setProperty('--rp-marquee-dur', dur.toFixed(1) + 's');
      titleEl.classList.add('is-marquee');
    }
  }

function updateNowPlayingUI(track) {
    if (app.vars.el.playbarTitle) {
      app.vars.el.playbarTitle.textContent = track.title || 'Untitled';
      app.vars.el.playbarTitle.dataset.origTitle = track.title || '';
    }
    if (app.vars.el.playbarArtist) {
      app.fn.renderClickableArtists(app.vars.el.playbarArtist, track.artist, track);
      app.vars.el.playbarArtist.insertAdjacentHTML('afterbegin', getTrackSourceBadgeHtml(track));
      if (typeof app.fn.isTrackExplicit === 'function' && app.fn.isTrackExplicit(track)) {
        const badge = document.createElement('span');
        badge.className = 'explicit-badge';
        badge.title = 'Explicit';
        badge.textContent = 'E';
        app.vars.el.playbarArtist.prepend(badge);
      }
    }

    const artWrap = document.getElementById('playbar-artwork-wrapper');
    const thumb = app.fn.getTrackThumbUrl(track);
    if (thumb) {
      if (artWrap) artWrap.classList.add('has-artwork');
      if (app.vars.el.playbarArtwork) {
        if (app.vars.el.playbarArtwork.dataset.loadedThumb !== thumb) {
          app.vars.el.playbarArtwork.dataset.loadedThumb = thumb;
          app.vars.el.playbarArtwork.onload = () => {
            if (app.vars.state.currentTrack && 'mediaSession' in navigator && navigator.mediaSession.metadata) {
              const curThumb = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(app.vars.state.currentTrack) : '') || app.vars.state.currentTrack.thumbnail || '';
              const art = app.fn.getMediaArtwork(curThumb);
              if (art.length > 0) {
                navigator.mediaSession.metadata.artwork = art;
              }
            }
          };
          app.vars.el.playbarArtwork.src = thumb;
          if (typeof app.fn.m3cSetImage === 'function') app.fn.m3cSetImage(thumb);
        }
        app.vars.el.playbarArtwork.style.display = 'block';
        app.vars.el.playbarArtwork.onerror = () => {
          if (app.vars.state.currentTrack && app.fn.getTrackArt(app.vars.state.currentTrack).cover) {
            app.fn.setTrackArt(app.vars.state.currentTrack, { cover: undefined });
            const defThumb = app.vars.state.currentTrack.thumbnail || '';
            app.vars.el.playbarArtwork.src = defThumb;
            if (typeof app.fn.m3cSetImage === 'function') app.fn.m3cSetImage(defThumb);
            if (app.vars.el.rightPanelCover) app.vars.el.rightPanelCover.src = defThumb;
            updateRightPanelBanner(defThumb);
            app.fn.updateThemeFromState();
            return;
          }
          if (artWrap) artWrap.classList.remove('has-artwork');
          app.vars.el.playbarArtwork.removeAttribute('src');
          app.vars.el.playbarArtwork.style.display = 'none';
          if (app.vars.el.artworkFallback) app.vars.el.artworkFallback.style.display = 'flex';
        };
      }
      if (app.vars.el.artworkFallback) app.vars.el.artworkFallback.style.display = 'none';
      if (app.vars.el.rightPanelCover) {
        if (app.vars.el.rightPanelCover.dataset.loadedThumb !== thumb) {
          app.vars.el.rightPanelCover.dataset.loadedThumb = thumb;
          app.vars.el.rightPanelCover.src = thumb;
        }
        app.vars.el.rightPanelCover.style.display = 'block';
        app.vars.el.rightPanelCover.onerror = () => {
          if (app.vars.state.currentTrack && app.fn.getTrackArt(app.vars.state.currentTrack).cover) {
            app.fn.setTrackArt(app.vars.state.currentTrack, { cover: undefined });
            const defThumb = app.vars.state.currentTrack.thumbnail || '';
            app.vars.el.rightPanelCover.src = defThumb;
            if (app.vars.el.playbarArtwork) {
              app.vars.el.playbarArtwork.src = defThumb;
              if (typeof app.fn.m3cSetImage === 'function') app.fn.m3cSetImage(defThumb);
            }
            updateRightPanelBanner(defThumb);
            app.fn.updateThemeFromState();
            return;
          }
          app.vars.el.rightPanelCover.style.display = 'none';
          if (app.vars.el.rightPanelFallback) app.vars.el.rightPanelFallback.style.display = 'flex';
          app.vars.el.rightPanelArtworkBox?.classList.remove('has-cover');
        };
      }
      if (app.vars.el.rightPanelFallback) app.vars.el.rightPanelFallback.style.display = 'none';
      app.vars.el.rightPanelArtworkBox?.classList.add('has-cover');
    } else {
      if (artWrap) artWrap.classList.remove('has-artwork');
      if (app.vars.el.playbarArtwork) {
        app.vars.el.playbarArtwork.removeAttribute('src');
        app.vars.el.playbarArtwork.style.display = 'none';
      }
      if (typeof app.fn.m3cSetImage === 'function') app.fn.m3cSetImage('');
      if (app.vars.el.artworkFallback) app.vars.el.artworkFallback.style.display = 'flex';
      if (app.vars.el.rightPanelCover) {
        app.vars.el.rightPanelCover.removeAttribute('src');
        app.vars.el.rightPanelCover.style.display = 'none';
      }
      if (app.vars.el.rightPanelFallback) app.vars.el.rightPanelFallback.style.display = 'flex';
      app.vars.el.rightPanelArtworkBox?.classList.remove('has-cover');
    }

    if (app.vars.el.rightPanelTitle) {
      app.vars.el.rightPanelTitle.innerHTML = '<span class="rp-title-inner">' + app.vars.escapeHtml(track.title || 'Untitled') + '</span>';
      requestAnimationFrame(updateRightPanelTitleMarquee);
    }
    if (app.vars.el.rightPanelArtist) {
      app.fn.renderClickableArtists(app.vars.el.rightPanelArtist, track.artist, track);
      if (typeof app.fn.isTrackExplicit === 'function' && app.fn.isTrackExplicit(track)) {
        const badge = document.createElement('span');
        badge.className = 'explicit-badge';
        badge.title = 'Explicit';
        badge.textContent = 'E';
        app.vars.el.rightPanelArtist.prepend(badge);
      }
    }

    if (app.vars.el.btnPlaybarMore) app.vars.el.btnPlaybarMore.style.display = '';
    if (app.vars.el.timeDuration && track && track.duration) app.vars.el.timeDuration.textContent = app.fn.formatDuration(track.duration);

    updateRightPanelBanner(thumb);
    updateRightPanelGradientColor(thumb);
    app.fn.refreshMeshCover();
    app.fn.updateActiveCoverBg();
    app.fn.syncTvkAmbientBg();
    app.fn.updateFavoriteIcon();
    if (typeof app.fn.updateRpSaveButton === 'function') app.fn.updateRpSaveButton();
    app.fn.applyVisualEffects();
    app.fn.highlightPlayingRow();
    app.fn.updateThemeFromState();
    app.fn.updateMediaSession();
    if (app.vars.state.isTvKaraokeOpen) app.fn.updateTvKaraokeMeta();
    updateRightPanelCredits(track);
    requestAnimationFrame(() => {
      app.fn.updateTextFade(app.vars.el.rightPanelTitle);
      app.fn.updateTextFade(app.vars.el.rightPanelArtist);
      app.fn.updateTextFade(app.vars.el.playbarTitle);
      app.fn.updateTextFade(app.vars.el.playbarArtist);
    });
  }

function updateRightPanelGradientColor(thumbUrl) {
    const panel = app.vars.el.rightPanel || document.getElementById('right-panel');
    if (!panel) return;
    const setNeutralGray = () => {
      panel.style.removeProperty('--rp-grad-top');
      panel.style.removeProperty('--rp-grad-mid');
    };
    if (!thumbUrl) {
      setNeutralGray();
      return;
    }
    app.fn.analyzeCover(thumbUrl).then(analysis => {
      if (!analysis || analysis.saturation < 0.14 || analysis.luminance < 0.06 || analysis.luminance > 0.88) {
        setNeutralGray();
        return;
      }
      const c = hexToRgb(analysis.accent || '#ffffff');
      panel.style.setProperty('--rp-grad-top', 'rgba(' + c.r + ', ' + c.g + ', ' + c.b + ', 0.24)');
      panel.style.setProperty('--rp-grad-mid', 'rgba(' + c.r + ', ' + c.g + ', ' + c.b + ', 0.08)');
    }).catch(() => setNeutralGray());
  }

function updateRightPanelBanner(thumbUrl) {
    const banner = document.getElementById('right-panel-banner');
    if (!banner) return;
    const trackArt = app.vars.state.currentTrack ? app.fn.getTrackArt(app.vars.state.currentTrack) : {};
    const trackBanner = trackArt.banner || null;
    const hasPerTrackBanner = !!trackBanner;
    if ((!getAdv('banners', true) || !getAdv('track_banners', false)) && !hasPerTrackBanner) {
      banner.style.display = 'none';
      if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
      return;
    }
    banner.style.display = '';
    const bannerImg = banner.querySelector('.banner-image') || banner;
    const globalMedia = localStorage.getItem('ailu_banner_media');
    const mediaToUse = trackBanner || globalMedia || thumbUrl;

    const hasCustomFx = !!(trackArt.bannerCustomFx || (trackArt.bannerFx && trackArt.bannerFx.enabled));
    if (hasCustomFx) {
      const isPerf = document.body.classList.contains('perf');
      const bBlur = isPerf ? 0 : (trackArt.bannerBlur !== undefined ? trackArt.bannerBlur : (trackArt.bannerFx && trackArt.bannerFx.blur !== undefined ? trackArt.bannerFx.blur : 3));
      const bOpacity = trackArt.bannerOpacity !== undefined ? (trackArt.bannerOpacity / 100) : (trackArt.bannerFx && trackArt.bannerFx.opacity !== undefined ? (trackArt.bannerFx.opacity / 100) : 1);
      const bFade = trackArt.bannerFade !== undefined ? trackArt.bannerFade : (trackArt.bannerFx && trackArt.bannerFx.fade !== undefined ? trackArt.bannerFx.fade : 100);
      banner.style.setProperty('--banner-blur', `${bBlur}px`);
      banner.style.setProperty('--banner-opacity', `${bOpacity}`);
      banner.style.setProperty('--banner-fade-base', `${bFade}%`);
      banner.style.setProperty('--banner-fade-end', `${bFade}%`);
    } else {
      banner.style.removeProperty('--banner-blur');
      banner.style.removeProperty('--banner-opacity');
      banner.style.removeProperty('--banner-fade-base');
      banner.style.removeProperty('--banner-fade-end');
    }

    if (!mediaToUse) {
      banner.classList.add('fading-out');
      setTimeout(() => {
        bannerImg.style.backgroundImage = 'none';
        const vid = banner.querySelector('video.banner-video');
        if (vid) vid.remove();
        banner.style.opacity = '0';
        banner.classList.remove('fading-out');
        if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
      }, 300);
      if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
      return;
    }

    const isVideo = /\.(mp4|webm)($|\?)/i.test(mediaToUse);
    if (isVideo) {
      bannerImg.style.backgroundImage = 'none';
      let vid = banner.querySelector('video.banner-video');
      if (!vid) {
        vid = document.createElement('video');
        vid.className = 'banner-video';
        vid.autoplay = true;
        vid.loop = true;
        vid.muted = true;
        vid.playsInline = true;
        banner.appendChild(vid);
      }
      vid.onerror = () => {
        if (trackBanner && app.vars.state.currentTrack) {
          app.fn.setTrackArt(app.vars.state.currentTrack, { banner: undefined });
          updateRightPanelBanner(thumbUrl);
        } else {
          banner.style.opacity = '0';
          if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
        }
      };
      if (vid.src !== mediaToUse) {
        vid.src = mediaToUse;
        vid.play().catch(() => {});
      }
      banner.style.opacity = '1';
      if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
      return;
    }

    const vid = banner.querySelector('video.banner-video');
    if (vid) vid.remove();

    if (banner.dataset.currentBannerUrl === mediaToUse && banner.style.opacity === '1') {
      return;
    }
    banner.dataset.currentBannerUrl = mediaToUse;

    const img = new Image();
    img.src = mediaToUse;
    img.onload = () => {
      banner.classList.add('fading-out');
      setTimeout(() => {
        bannerImg.style.backgroundImage = `url(${JSON.stringify(mediaToUse)})`;
        banner.classList.remove('fading-out');
        banner.style.opacity = '1';
        if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
      }, 150);
    };
    img.onerror = () => {
      if (trackBanner && app.vars.state.currentTrack) {
        app.fn.setTrackArt(app.vars.state.currentTrack, { banner: undefined });
        updateRightPanelBanner(thumbUrl);
      } else {
        banner.style.opacity = '0';
        if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
      }
    };
    if (app.vars.state.isTvKaraokeOpen) app.fn.syncTvBanner();
  }

function getTrackPlatformInfo(track) {
    if (app.vars.isStaticTikTokTrack(track) || (track && track.platform === 'tiktok')) {
      return {
        id: 'tiktok',
        name: 'TikTok',
        svg: '<svg width="16" height="16" viewBox="0 0 24 24"><path fill="#25F4EE" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" transform="translate(1, 1)"/><path fill="#FE2C55" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" transform="translate(-1, -1)"/><path fill="#FFFFFF" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>'
      };
    }
    let p = (track && track.platform) || (app.vars.state && app.vars.state.platform) || 'ytmusic';
    if (track && (track.platform === 'local' || track.isLocal || String(track.id || '').startsWith('local_') || (track.url && (track.url.startsWith('file:') || track.url.startsWith('/'))))) {
      p = 'local';
    } else if (track && track.url) {
      if (track.url.includes('soundcloud.com')) p = 'soundcloud';
      else if (track.url.includes('music.youtube.com')) p = 'ytmusic';
      else if (track.url.includes('youtube.com') || track.url.includes('youtu.be')) p = (track.platform === 'youtube') ? 'youtube' : (p === 'youtube' ? 'youtube' : 'ytmusic');
    }
    if (p === 'soundcloud') {
      return {
        id: 'soundcloud',
        name: 'SoundCloud',
        svg: '<svg width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#FF5500"/><path fill="#FFFFFF" d="M11.5 15.5c0 .3-.2.5-.5.5s-.5-.2-.5-.5v-5c0-.3.2-.5.5-.5s.5.2.5.5v5zm-2.2 0c0 .3-.2.5-.5.5s-.5-.2-.5-.5v-3.5c0-.3.2-.5.5-.5s.5.2.5.5v3.5zm-2.2 0c0 .3-.2.5-.5.5s-.5-.2-.5-.5v-2c0-.3.2-.5.5-.5s.5.2.5.5v2zm11.9-.5c0 1.7-1.3 3-3 3h-3.5v-6.8c.6-.5 1.4-.9 2.3-.9 1.9 0 3.5 1.4 3.8 3.3.3-.1.6-.2.9-.2 1.2 0 2.2 1 2.2 2.2z" transform="translate(-1,-1)"/></svg>'
      };
    }
    if (p === 'youtube') {
      return {
        id: 'youtube',
        name: 'YouTube',
        svg: '<svg width="16" height="16" viewBox="0 0 24 24"><path fill="#FF0033" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8z"/><polygon fill="#FFFFFF" points="9.5,15.5 15.8,12 9.5,8.5"/></svg>'
      };
    }
    if (p === 'local') {
      return {
        id: 'local',
        name: 'Local file',
        svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="#6DD58C"><path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>'
      };
    }
    return {
      id: 'ytmusic',
      name: 'YouTube Music',
      svg: '<svg width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#FF0033"/><circle cx="12" cy="12" r="7.2" fill="none" stroke="#FFFFFF" stroke-width="1.5"/><polygon fill="#FFFFFF" points="10.2,15 15.2,12 10.2,9"/></svg>'
    };
  }

function getTrackSourceBadgeHtml(track) {
    const info = getTrackPlatformInfo(track);
    return `<span class="track-source-logo-badge" title="${app.vars.escapeHtml(info.name)}">${info.svg}</span>`;
  }

async function updateRightPanelCredits(track) {
    const card = document.getElementById('rp-credits-card');
    const panel = app.vars.el.rightPanel || document.getElementById('right-panel');
    if (!card || !panel) return;

    if (!track) {
      if (card) { card.classList.add('hidden'); card.innerHTML = ''; }
      panel?.classList.remove('has-credits');
      return;
    }

    if (!getAdv('track_credits', true)) {
      card.classList.add('hidden');
      card.innerHTML = '';
      if (panel.classList.contains('has-credits')) {
        const artworkBox = app.vars.el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
        if (artworkBox) {
          app.fn.flipAnimate([artworkBox], () => {
            panel.classList.remove('has-credits');
          });
        } else {
          panel.classList.remove('has-credits');
        }
      }
      return;
    }

    const isLocal = track.platform === 'local' || String(track.id || '').startsWith('local_') || Boolean(track.isLocal);
    const isTikTok = app.vars.isStaticTikTokTrack(track) || (track && track.platform === 'tiktok');

    const token = ++app.vars.currentCreditsToken;
    try {
      let credits = null;
      let writers = [];
      let composers = [];
      let producers = [];
      let performers = track.artist ? [track.artist] : [];

      if (!isLocal && !isTikTok) {
        const creditsCacheKey = `${String(track.artist || '').trim().toLowerCase()}::${String(track.title || '').trim().toLowerCase()}`;
        let data = app.vars.creditsSessionCache ? app.vars.creditsSessionCache.get(creditsCacheKey) : null;
        if (!data) {
          const serverBase = app.vars.state.serverPort ? `http://127.0.0.1:${app.vars.state.serverPort}` : '';
          const res = await fetch(`${serverBase}/api/track-credits?title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`);
          data = await res.json();
          if (data && data.success) {
            if (!app.vars.creditsSessionCache) app.vars.creditsSessionCache = new Map();
            app.vars.creditsSessionCache.set(creditsCacheKey, data);
          }
        }
        if (token !== app.vars.currentCreditsToken) return;

        if (!getAdv('track_credits', true)) {
          card.classList.add('hidden');
          card.innerHTML = '';
          if (panel.classList.contains('has-credits')) {
            const artworkBox = app.vars.el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
            if (artworkBox) {
              app.fn.flipAnimate([artworkBox], () => {
                panel.classList.remove('has-credits');
              });
            } else {
              panel.classList.remove('has-credits');
            }
          }
          return;
        }

        credits = data && data.success ? data.credits : null;
        writers = (credits && credits.writers) || [];
        composers = (credits && credits.composers) || [];
        producers = (credits && credits.producers) || [];
        performers = (credits && credits.performers && credits.performers.length) ? credits.performers : (track.artist ? [track.artist] : []);
      }

      const matchedAlbum = (credits && credits.album && credits.album.title) ? credits.album : null;
      if (matchedAlbum && !track.album) {
        track.album = matchedAlbum.title;
      }

    const hasRealCredits = (composers.length > 0 || writers.length > 0 || producers.length > 0);
    const useFallback = isLocal || isTikTok || (!hasRealCredits && getAdv('credits_fallback', true));
    if (!hasRealCredits && !useFallback) {
      card.classList.add('hidden');
      card.innerHTML = '';
      if (panel.classList.contains('has-credits')) {
        const artworkBox = app.vars.el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
        if (artworkBox) {
          app.fn.flipAnimate([artworkBox], () => {
            panel.classList.remove('has-credits');
          });
        } else {
          panel.classList.remove('has-credits');
        }
      }
      return;
    }

      const peopleMap = new Map();
      const addPersonRole = (rawName, role) => {
        if (!rawName || typeof rawName !== 'string') return;
        const tokens = (typeof app.fn.splitArtistTokens === 'function')
          ? app.fn.splitArtistTokens(rawName).filter(tok => tok.type === 'artist')
          : [{ type: 'artist', value: rawName }];
        for (const tok of tokens) {
          const name = (tok.value || '').trim();
          if (!name) continue;
          const key = name.toLowerCase();
          if (!peopleMap.has(key)) {
            peopleMap.set(key, { displayName: name, roles: new Set() });
          }
          peopleMap.get(key).roles.add(role);
        }
      };

      if (useFallback) {
        const fallbackArtist = track.artist || 'Unknown Artist';
        ['Main Artist', 'Lyricist', 'Producer'].forEach(r => addPersonRole(fallbackArtist, r));
      } else {
        performers.forEach(name => addPersonRole(name, 'Main Artist'));
        composers.forEach(name => addPersonRole(name, 'Composer'));
        writers.forEach(name => addPersonRole(name, 'Lyricist'));
        producers.forEach(name => addPersonRole(name, 'Producer'));
      }

      const platInfo = getTrackPlatformInfo(track);

      let rowsHtml = '';
      let idx = 0;
      for (const p of peopleMap.values()) {
        const rolesStr = Array.from(p.roles).map(r => app.vars.escapeHtml(app.fn.t(r))).join(' • ');
        const isFollowed = typeof app.fn.isArtistFollowed === 'function' ? app.fn.isArtistFollowed(p.displayName) : false;
        const followBtn = (idx === 0 || p.roles.has('Main Artist'))
          ? `<button type="button" class="rp-credit-follow-btn ${isFollowed ? 'following' : ''}" data-artist="${app.vars.escapeHtml(p.displayName)}">${app.vars.escapeHtml(app.fn.t(isFollowed ? 'Following' : 'Follow'))}</button>`
          : '';
        rowsHtml += `
          <div class="rp-credit-person-row">
            <div class="rp-credit-person-info">
              <span class="rp-credit-person-name" data-artist="${app.vars.escapeHtml(p.displayName)}">${app.vars.escapeHtml(p.displayName)}</span>
              <span class="rp-credit-person-roles">${rolesStr}</span>
            </div>
            ${followBtn}
          </div>
        `;
        idx++;
      }

      const albumRowHtml = matchedAlbum ? `
        <div class="rp-credits-album-row" id="rp-credits-album-btn"><img class="rp-credits-album-cover" src="${app.vars.escapeHtml(matchedAlbum.cover || '')}" alt="" onerror="this.style.display='none'" /><div class="rp-credit-person-info"><span class="rp-credit-person-roles">${app.vars.escapeHtml(app.fn.t('Album'))}</span><span class="rp-credits-album-name">${app.vars.escapeHtml(matchedAlbum.title)}${matchedAlbum.year ? ' • ' + app.vars.escapeHtml(matchedAlbum.year) : ''}</span></div></div>
      ` : '';

      card.innerHTML = `
        <div class="rp-credits-head"><span class="rp-credits-heading">${app.vars.escapeHtml(app.fn.t('Credits'))}</span></div>
        ${rowsHtml}
        ${albumRowHtml}
        <div class="rp-credits-source-row"><span class="rp-credit-person-roles">${app.vars.escapeHtml(app.fn.t('Audio source'))}</span><div class="rp-credits-source-badge">${platInfo.svg}<span>${app.vars.escapeHtml(platInfo.name)}</span></div></div>
      `;
      card.classList.remove('hidden');

      const albumBtn = card.querySelector('#rp-credits-album-btn');
      if (albumBtn && matchedAlbum) {
        albumBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof app.fn.openAlbum === 'function') {
            app.fn.openAlbum(matchedAlbum);
          }
        });
      }

      card.querySelectorAll('.rp-credit-person-name').forEach(elem => {
        elem.addEventListener('click', (e) => {
          e.stopPropagation();
          const artistName = elem.getAttribute('data-artist');
          if (artistName && typeof app.fn.openArtistProfile === 'function') {
            app.fn.openArtistProfile(artistName);
          }
        });
      });

      card.querySelectorAll('.rp-credit-follow-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const artistName = btn.getAttribute('data-artist');
          if (artistName && typeof app.fn.toggleFollowArtist === 'function') {
            const nowFollowed = app.fn.toggleFollowArtist(artistName);
            btn.classList.toggle('following', !!nowFollowed);
            btn.textContent = app.fn.t(nowFollowed ? 'Following' : 'Follow');
          }
        });
      });

      const artworkBox = app.vars.el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
      const creditsVisibleNow = panel.classList.contains('lyrics-empty') || app.fn.isLyricsFullscreenOnly() || document.body.classList.contains('playback-paused');
      if (!panel.classList.contains('has-credits')) {
        if (artworkBox && creditsVisibleNow) {
          app.fn.flipAnimate([artworkBox], () => {
            panel.classList.add('has-credits');
          });
        } else {
          panel.classList.add('has-credits');
        }
      } else {
        panel.classList.add('has-credits');
      }
    } catch (_) {
      if (token !== app.vars.currentCreditsToken) return;
      card.classList.add('hidden');
      card.innerHTML = '';
      if (panel.classList.contains('has-credits')) {
        const artworkBox = app.vars.el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
        if (artworkBox) {
          app.fn.flipAnimate([artworkBox], () => {
            panel.classList.remove('has-credits');
          });
        } else {
          panel.classList.remove('has-credits');
        }
      }
    }
  }

function updatePlaylistDetailBanner(thumbUrl) {
    const banner = document.getElementById('playlist-header-banner');
    if (!banner) return;
    if (!getAdv('banners', true)) {
      banner.style.display = 'none';
      return;
    }
    banner.style.display = '';
    const bannerImg = banner.querySelector('.banner-image') || banner;
    const globalMedia = localStorage.getItem('ailu_banner_media');
    const mediaToUse = globalMedia || thumbUrl;

    if (!mediaToUse) {
      banner.style.opacity = '0';
      bannerImg.style.backgroundImage = 'none';
      const vid = banner.querySelector('video.banner-video');
      if (vid) vid.remove();
      return;
    }

    const isVideo = /\.(mp4|webm)($|\?)/i.test(mediaToUse);
    if (isVideo) {
      bannerImg.style.backgroundImage = 'none';
      let vid = banner.querySelector('video.banner-video');
      if (!vid) {
        vid = document.createElement('video');
        vid.className = 'banner-video';
        vid.autoplay = true;
        vid.loop = true;
        vid.muted = true;
        vid.playsInline = true;
        banner.appendChild(vid);
      }
      if (vid.src !== mediaToUse) {
        vid.src = mediaToUse;
        vid.play().catch(() => {});
      }
      banner.style.opacity = '1';
      return;
    }

    const vid = banner.querySelector('video.banner-video');
    if (vid) vid.remove();

    const img = new Image();
    img.src = mediaToUse;
    img.onload = () => {
      bannerImg.style.backgroundImage = `url(${JSON.stringify(mediaToUse)})`;
      banner.style.opacity = '1';
    };
    img.onerror = () => {
      banner.style.opacity = '0';
    };
  }

export function register() {
  app.fn.updateRulerTicks = updateRulerTicks;
  app.fn.isSpeedLinkedToPitch = isSpeedLinkedToPitch;
  app.fn.getEffectiveSpeed = getEffectiveSpeed;
  app.fn.setUnifiedSpeed = setUnifiedSpeed;
  app.fn.setUnifiedPitch = setUnifiedPitch;
  app.fn.syncAudioKeepAcross = syncAudioKeepAcross;
  app.fn.syncSettingsSlidersToState = syncSettingsSlidersToState;
  app.fn.updateRightPanelTitleMarquee = updateRightPanelTitleMarquee;
  app.fn.updateNowPlayingUI = updateNowPlayingUI;
  app.fn.updateRightPanelBanner = updateRightPanelBanner;
  app.fn.getTrackPlatformInfo = getTrackPlatformInfo;
  app.fn.getTrackSourceBadgeHtml = getTrackSourceBadgeHtml;
  app.fn.updateRightPanelCredits = updateRightPanelCredits;
  app.fn.updatePlaylistDetailBanner = updatePlaylistDetailBanner;
}

export async function init() {

}
