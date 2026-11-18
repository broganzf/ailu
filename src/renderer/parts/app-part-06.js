// app-part-06.js - Ailu renderer application
    return 1.0;
  }

  function setUnifiedSpeed(rawVal) {
    initAudioContext();
    const val = Math.max(0.5, Math.min(2.0, Math.round((parseFloat(rawVal) || 1.0) * 100) / 100));
    if (isSpeedLinkedToPitch()) {
      state.audioSettings.speedPitch = val;
      state.audioSettings.speed = 1.0;
    } else {
      state.audioSettings.speed = val;
      state.audioSettings.speedPitch = 1.0;
    }
    state.activePresetId = null;
    syncSettingsSlidersToState();
    applyAudioSettings();
    renderPresets();
  }

  function setUnifiedPitch(rawVal) {
    initAudioContext();
    const val = Math.max(-12, Math.min(12, Math.round((parseFloat(rawVal) || 0) * 10) / 10));
    state.audioSettings.pitch = val;
    state.activePresetId = null;
    syncSettingsSlidersToState();
    applyAudioSettings();
    renderPresets();
  }

  function syncAudioKeepAcross() {
    const keepBtn = document.getElementById('btn-audio-keep-across');
    if (keepBtn) keepBtn.classList.toggle('active', Boolean(soundPersistenceEnabled));
  }

  function syncSettingsSlidersToState() {
    el.sliderSpeed = document.getElementById('slider-speed');
    el.valSpeed = document.getElementById('val-speed');
    const s = state.audioSettings;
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
    const slSpeed = el.sliderSpeed || document.getElementById('slider-speed');
    if (slSpeed) { slSpeed.value = effSpeed; updateWrap(slSpeed); }
    const vlSpeed = el.valSpeed || document.getElementById('val-speed');
    if (vlSpeed) vlSpeed.textContent = 'x' + Number(effSpeed).toFixed(2);

    document.querySelectorAll('#speed-preset-pills .speed-pill-btn, .speed-pill-btn').forEach(b => b.classList.toggle('active', Math.abs(parseFloat(b.dataset.speedVal) - effSpeed) < 0.015));
    if (typeof window.syncSpeedPillsIndicator === 'function') window.syncSpeedPillsIndicator();

    const btnLink = document.getElementById('btn-link-speed-pitch');
    if (btnLink) btnLink.classList.toggle('active', isSpeedLinkedToPitch());
    syncAudioKeepAcross();

    if (el.sliderSpeedPitch) { el.sliderSpeedPitch.value = s.speedPitch; updateWrap(el.sliderSpeedPitch); }
    if (el.valSpeedPitch) el.valSpeedPitch.textContent = `${s.speedPitch.toFixed(2)}x`;

    const slPitch = document.getElementById('slider-pitch');
    const pVal = Number(s.pitch) || 0;
    if (slPitch) { slPitch.value = pVal; updateWrap(slPitch); }
    const vlPitch = document.getElementById('val-pitch');
    if (vlPitch) vlPitch.textContent = (pVal > 0 ? '+' : '') + pVal.toFixed(1) + ' st';

    if (el.sliderReverb) { el.sliderReverb.value = s.reverb; updateWrap(el.sliderReverb); }
    if (el.valReverb) el.valReverb.textContent = `${s.reverb}%`;
    const btnQuickRev = document.getElementById('btn-quick-reverb');
    if (btnQuickRev) btnQuickRev.classList.toggle('active', (s.reverb || 0) > 0);

    if (el.sliderDistortion) { el.sliderDistortion.value = s.distortion; updateWrap(el.sliderDistortion); }
    if (el.valDistortion) el.valDistortion.textContent = `${s.distortion}%`;

    if (el.sliderGain) { el.sliderGain.value = Math.round(s.volume * 100); updateWrap(el.sliderGain); }
    if (el.valGain) el.valGain.textContent = `${Math.round(s.volume * 100)}%`;

    if (el.sliderEcho) { el.sliderEcho.value = s.echo; updateWrap(el.sliderEcho); }
    if (el.valEcho) el.valEcho.textContent = `${s.echo}%`;

    const eq = s.eq || { low: 0, mid: 0, high: 0 };
    if (el.sliderEqLow) { el.sliderEqLow.value = eq.low; updateWrap(el.sliderEqLow); }
    if (el.valEqLow) el.valEqLow.textContent = `${eq.low > 0 ? '+' : ''}${eq.low} dB`;
    if (el.sliderEqMid) { el.sliderEqMid.value = eq.mid; updateWrap(el.sliderEqMid); }
    if (el.valEqMid) el.valEqMid.textContent = `${eq.mid > 0 ? '+' : ''}${eq.mid} dB`;
    if (el.sliderEqHigh) { el.sliderEqHigh.value = eq.high; updateWrap(el.sliderEqHigh); }
    if (el.valEqHigh) el.valEqHigh.textContent = `${eq.high > 0 ? '+' : ''}${eq.high} dB`;

    const bands = s.eqBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    if (typeof window.updateSpotifyEqUI === 'function') {
      window.updateSpotifyEqUI();
    }

    if (state.hqSettings) {
      if (el.sliderHqVocal) { el.sliderHqVocal.value = state.hqSettings.vocal; updateWrap(el.sliderHqVocal); if (el.valHqVocal) el.valHqVocal.textContent = `${state.hqSettings.vocal > 0 ? '+' : ''}${state.hqSettings.vocal}%`; }
      if (el.sliderHqAir) { el.sliderHqAir.value = state.hqSettings.air; updateWrap(el.sliderHqAir); if (el.valHqAir) el.valHqAir.textContent = `${state.hqSettings.air > 0 ? '+' : ''}${state.hqSettings.air}%`; }
      if (el.sliderHqBass) { el.sliderHqBass.value = state.hqSettings.bass; updateWrap(el.sliderHqBass); if (el.valHqBass) el.valHqBass.textContent = `${state.hqSettings.bass > 0 ? '+' : ''}${state.hqSettings.bass}%`; }
      if (el.hqPresetChips) el.hqPresetChips.forEach(c => c.classList.toggle('active', c.dataset.preset === state.hqSettings.preset));
    }
  }

  function updateRightPanelTitleMarquee() {
    const titleEl = el.rightPanelTitle || document.getElementById('right-panel-title');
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
    if (el.playbarTitle) {
      el.playbarTitle.textContent = track.title || 'Untitled';
      el.playbarTitle.dataset.origTitle = track.title || '';
    }
    if (el.playbarArtist) {
      renderClickableArtists(el.playbarArtist, track.artist, track);
      el.playbarArtist.insertAdjacentHTML('afterbegin', getTrackSourceBadgeHtml(track));
      if (typeof isTrackExplicit === 'function' && isTrackExplicit(track)) {
        const badge = document.createElement('span');
        badge.className = 'explicit-badge';
        badge.title = 'Explicit';
        badge.textContent = 'E';
        el.playbarArtist.prepend(badge);
      }
    }

    const artWrap = document.getElementById('playbar-artwork-wrapper');
    const thumb = getTrackThumbUrl(track);
    if (thumb) {
      if (artWrap) artWrap.classList.add('has-artwork');
      if (el.playbarArtwork) {
        if (el.playbarArtwork.dataset.loadedThumb !== thumb) {
          el.playbarArtwork.dataset.loadedThumb = thumb;
          el.playbarArtwork.onload = () => {
            if (state.currentTrack && 'mediaSession' in navigator && navigator.mediaSession.metadata) {
              const curThumb = (typeof getTrackThumbUrl === 'function' ? getTrackThumbUrl(state.currentTrack) : '') || state.currentTrack.thumbnail || '';
              const art = getMediaArtwork(curThumb);
              if (art.length > 0) {
                navigator.mediaSession.metadata.artwork = art;
              }
            }
          };
          el.playbarArtwork.src = thumb;
          if (typeof m3cSetImage === 'function') m3cSetImage(thumb);
        }
        el.playbarArtwork.style.display = 'block';
        el.playbarArtwork.onerror = () => {
          if (state.currentTrack && getTrackArt(state.currentTrack).cover) {
            setTrackArt(state.currentTrack, { cover: undefined });
            const defThumb = state.currentTrack.thumbnail || '';
            el.playbarArtwork.src = defThumb;
            if (typeof m3cSetImage === 'function') m3cSetImage(defThumb);
            if (el.rightPanelCover) el.rightPanelCover.src = defThumb;
            updateRightPanelBanner(defThumb);
            updateThemeFromState();
            return;
          }
          if (artWrap) artWrap.classList.remove('has-artwork');
          el.playbarArtwork.removeAttribute('src');
          el.playbarArtwork.style.display = 'none';
          if (el.artworkFallback) el.artworkFallback.style.display = 'flex';
        };
      }
      if (el.artworkFallback) el.artworkFallback.style.display = 'none';
      if (el.rightPanelCover) {
        if (el.rightPanelCover.dataset.loadedThumb !== thumb) {
          el.rightPanelCover.dataset.loadedThumb = thumb;
          el.rightPanelCover.src = thumb;
        }
        el.rightPanelCover.style.display = 'block';
        el.rightPanelCover.onerror = () => {
          if (state.currentTrack && getTrackArt(state.currentTrack).cover) {
            setTrackArt(state.currentTrack, { cover: undefined });
            const defThumb = state.currentTrack.thumbnail || '';
            el.rightPanelCover.src = defThumb;
            if (el.playbarArtwork) {
              el.playbarArtwork.src = defThumb;
              if (typeof m3cSetImage === 'function') m3cSetImage(defThumb);
            }
            updateRightPanelBanner(defThumb);
            updateThemeFromState();
            return;
          }
          el.rightPanelCover.style.display = 'none';
          if (el.rightPanelFallback) el.rightPanelFallback.style.display = 'flex';
          el.rightPanelArtworkBox?.classList.remove('has-cover');
        };
      }
      if (el.rightPanelFallback) el.rightPanelFallback.style.display = 'none';
      el.rightPanelArtworkBox?.classList.add('has-cover');
    } else {
      if (artWrap) artWrap.classList.remove('has-artwork');
      if (el.playbarArtwork) {
        el.playbarArtwork.removeAttribute('src');
        el.playbarArtwork.style.display = 'none';
      }
      if (typeof m3cSetImage === 'function') m3cSetImage('');
      if (el.artworkFallback) el.artworkFallback.style.display = 'flex';
      if (el.rightPanelCover) {
        el.rightPanelCover.removeAttribute('src');
        el.rightPanelCover.style.display = 'none';
      }
      if (el.rightPanelFallback) el.rightPanelFallback.style.display = 'flex';
      el.rightPanelArtworkBox?.classList.remove('has-cover');
    }

    if (el.rightPanelTitle) {
      el.rightPanelTitle.innerHTML = '<span class="rp-title-inner">' + escapeHtml(track.title || 'Untitled') + '</span>';
      requestAnimationFrame(updateRightPanelTitleMarquee);
    }
    if (el.rightPanelArtist) {
      renderClickableArtists(el.rightPanelArtist, track.artist, track);
      if (typeof isTrackExplicit === 'function' && isTrackExplicit(track)) {
        const badge = document.createElement('span');
        badge.className = 'explicit-badge';
        badge.title = 'Explicit';
        badge.textContent = 'E';
        el.rightPanelArtist.prepend(badge);
      }
    }

    if (el.btnPlaybarMore) el.btnPlaybarMore.style.display = '';
    if (el.timeDuration && track && track.duration) el.timeDuration.textContent = formatDuration(track.duration);

    updateRightPanelBanner(thumb);
    updateRightPanelGradientColor(thumb);
    refreshMeshCover();
    updateActiveCoverBg();
    syncTvkAmbientBg();
    updateFavoriteIcon();
    if (typeof updateRpSaveButton === 'function') updateRpSaveButton();
    applyVisualEffects();
    highlightPlayingRow();
    updateThemeFromState();
    updateMediaSession();
    if (state.isTvKaraokeOpen) updateTvKaraokeMeta();
    updateRightPanelCredits(track);
    requestAnimationFrame(() => {
      updateTextFade(el.rightPanelTitle);
      updateTextFade(el.rightPanelArtist);
      updateTextFade(el.playbarTitle);
      updateTextFade(el.playbarArtist);
    });
  }

  function updateRightPanelGradientColor(thumbUrl) {
    const panel = el.rightPanel || document.getElementById('right-panel');
    if (!panel) return;
    const setNeutralGray = () => {
      panel.style.removeProperty('--rp-grad-top');
      panel.style.removeProperty('--rp-grad-mid');
    };
    if (!thumbUrl) {
      setNeutralGray();
      return;
    }
    analyzeCover(thumbUrl).then(analysis => {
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
    const trackArt = state.currentTrack ? getTrackArt(state.currentTrack) : {};
    const trackBanner = trackArt.banner || null;
    const hasPerTrackBanner = !!trackBanner;
    if ((!getAdv('banners', true) || !getAdv('track_banners', false)) && !hasPerTrackBanner) {
      banner.style.display = 'none';
      if (state.isTvKaraokeOpen) syncTvBanner();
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
        if (state.isTvKaraokeOpen) syncTvBanner();
      }, 300);
      if (state.isTvKaraokeOpen) syncTvBanner();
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
        if (trackBanner && state.currentTrack) {
          setTrackArt(state.currentTrack, { banner: undefined });
          updateRightPanelBanner(thumbUrl);
        } else {
          banner.style.opacity = '0';
          if (state.isTvKaraokeOpen) syncTvBanner();
        }
      };
      if (vid.src !== mediaToUse) {
        vid.src = mediaToUse;
        vid.play().catch(() => {});
      }
      banner.style.opacity = '1';
      if (state.isTvKaraokeOpen) syncTvBanner();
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
        if (state.isTvKaraokeOpen) syncTvBanner();
      }, 150);
    };
    img.onerror = () => {
      if (trackBanner && state.currentTrack) {
        setTrackArt(state.currentTrack, { banner: undefined });
        updateRightPanelBanner(thumbUrl);
      } else {
        banner.style.opacity = '0';
        if (state.isTvKaraokeOpen) syncTvBanner();
      }
    };
    if (state.isTvKaraokeOpen) syncTvBanner();
  }

  function getTrackPlatformInfo(track) {
    if (isStaticTikTokTrack(track) || (track && track.platform === 'tiktok')) {
      return {
        id: 'tiktok',
        name: 'TikTok',
        svg: '<svg width="16" height="16" viewBox="0 0 24 24"><path fill="#25F4EE" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" transform="translate(1, 1)"/><path fill="#FE2C55" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" transform="translate(-1, -1)"/><path fill="#FFFFFF" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>'
      };
    }
    let p = (track && track.platform) || (state && state.platform) || 'ytmusic';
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
    return `<span class="track-source-logo-badge" title="${escapeHtml(info.name)}">${info.svg}</span>`;
  }

  let currentCreditsToken = 0;
  async function updateRightPanelCredits(track) {
    const card = document.getElementById('rp-credits-card');
    const panel = el.rightPanel || document.getElementById('right-panel');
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
        const artworkBox = el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
        if (artworkBox) {
          flipAnimate([artworkBox], () => {
            panel.classList.remove('has-credits');
          });
        } else {
          panel.classList.remove('has-credits');
        }
      }
      return;
    }

    const isLocal = track.platform === 'local' || String(track.id || '').startsWith('local_') || Boolean(track.isLocal);
    const isTikTok = isStaticTikTokTrack(track) || (track && track.platform === 'tiktok');

    const hasInlineLyrics = !isLyricsFullscreenOnly() && ((state.syncedLyrics && state.syncedLyrics.length > 0) || !panel.classList.contains('lyrics-empty'));
    if (!isLocal && !isTikTok && hasInlineLyrics) {
      card.classList.add('hidden');
      card.innerHTML = '';
      if (panel.classList.contains('has-credits')) {
        const artworkBox = el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
        if (artworkBox) {
          flipAnimate([artworkBox], () => {
            panel.classList.remove('has-credits');
          });
        } else {
          panel.classList.remove('has-credits');
        }
      }
      return;
    }

    const token = ++currentCreditsToken;
    try {
      let credits = null;
      let writers = [];
      let composers = [];
      let producers = [];
      let performers = track.artist ? [track.artist] : [];

      if (!isLocal && !isTikTok) {
        const serverBase = state.serverPort ? `http://127.0.0.1:${state.serverPort}` : '';
        const res = await fetch(`${serverBase}/api/track-credits?title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`);
        const data = await res.json();
        if (token !== currentCreditsToken) return;

        const hasInlineLyricsAfterFetch = !isLyricsFullscreenOnly() && ((state.syncedLyrics && state.syncedLyrics.length > 0) || !panel.classList.contains('lyrics-empty'));
        if (!getAdv('track_credits', true) || hasInlineLyricsAfterFetch) {
          card.classList.add('hidden');
          card.innerHTML = '';
          if (panel.classList.contains('has-credits')) {
            const artworkBox = el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
            if (artworkBox) {
              flipAnimate([artworkBox], () => {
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
        const artworkBox = el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
        if (artworkBox) {
          flipAnimate([artworkBox], () => {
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
        const tokens = (typeof splitArtistTokens === 'function')
          ? splitArtistTokens(rawName).filter(tok => tok.type === 'artist')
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
        const rolesStr = Array.from(p.roles).map(r => escapeHtml(t(r))).join(' • ');
        const isFollowed = typeof isArtistFollowed === 'function' ? isArtistFollowed(p.displayName) : false;
        const followBtn = (idx === 0 || p.roles.has('Main Artist'))
          ? `<button type="button" class="rp-credit-follow-btn ${isFollowed ? 'following' : ''}" data-artist="${escapeHtml(p.displayName)}">${escapeHtml(t(isFollowed ? 'Following' : 'Follow'))}</button>`
          : '';
        rowsHtml += `
          <div class="rp-credit-person-row">
            <div class="rp-credit-person-info">
              <span class="rp-credit-person-name" data-artist="${escapeHtml(p.displayName)}">${escapeHtml(p.displayName)}</span>
              <span class="rp-credit-person-roles">${rolesStr}</span>
            </div>
            ${followBtn}
          </div>
        `;
        idx++;
      }

      const albumRowHtml = matchedAlbum ? `
        <div class="rp-credits-album-row" id="rp-credits-album-btn"><img class="rp-credits-album-cover" src="${escapeHtml(matchedAlbum.cover || '')}" alt="" onerror="this.style.display='none'" /><div class="rp-credit-person-info"><span class="rp-credit-person-roles">${escapeHtml(t('Album'))}</span><span class="rp-credits-album-name">${escapeHtml(matchedAlbum.title)}${matchedAlbum.year ? ' • ' + escapeHtml(matchedAlbum.year) : ''}</span></div></div>
      ` : '';

      card.innerHTML = `
        <div class="rp-credits-head"><span class="rp-credits-heading">${escapeHtml(t('Credits'))}</span></div>
        ${rowsHtml}
        ${albumRowHtml}
        <div class="rp-credits-source-row"><span class="rp-credit-person-roles">${escapeHtml(t('Audio source'))}</span><div class="rp-credits-source-badge">${platInfo.svg}<span>${escapeHtml(platInfo.name)}</span></div></div>
      `;
      card.classList.remove('hidden');

      const albumBtn = card.querySelector('#rp-credits-album-btn');
      if (albumBtn && matchedAlbum) {
        albumBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openAlbum === 'function') {
            openAlbum(matchedAlbum);
          }
        });
      }

      card.querySelectorAll('.rp-credit-person-name').forEach(elem => {
        elem.addEventListener('click', (e) => {
          e.stopPropagation();
          const artistName = elem.getAttribute('data-artist');
          if (artistName && typeof openArtistProfile === 'function') {
            openArtistProfile(artistName);
          }
        });
      });

      card.querySelectorAll('.rp-credit-follow-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const artistName = btn.getAttribute('data-artist');
          if (artistName && typeof toggleFollowArtist === 'function') {
            const nowFollowed = toggleFollowArtist(artistName);
            btn.classList.toggle('following', !!nowFollowed);
            btn.textContent = t(nowFollowed ? 'Following' : 'Follow');
          }
        });
      });

      const artworkBox = el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
      if (!panel.classList.contains('has-credits')) {
        if (artworkBox) {
          flipAnimate([artworkBox], () => {
            panel.classList.add('has-credits');
          });
        } else {
          panel.classList.add('has-credits');
        }
      } else {
        panel.classList.add('has-credits');
      }
    } catch (_) {
      if (token !== currentCreditsToken) return;
      card.classList.add('hidden');
      card.innerHTML = '';
      if (panel.classList.contains('has-credits')) {
        const artworkBox = el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
        if (artworkBox) {
          flipAnimate([artworkBox], () => {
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

  function getTrackCanonicalId(track) {
    if (!track) return '';
    if (isStaticTikTokTrack(track)) {
      let tid = track.id;
      if (!tid || !String(tid).startsWith('tt_')) {
        const m = String(track.url || '').match(/[?&]id=(tt_[^&]+)/) || String(track._preloadedStreamUrl || '').match(/[?&]id=(tt_[^&]+)/);
        if (m && m[1]) tid = decodeURIComponent(m[1]);
      }
      return `tiktok:${tid || 'unknown'}`;
    }
    const platform = track.platform || state.platform || 'yt';
    if (track.id) return `${platform}:${track.id}`;
    if (track.url || track.videoId) return `${platform}:${track.url || track.videoId}`;
    const t = (track.title || '').trim().toLowerCase();
    const a = (track.artist || '').trim().toLowerCase();
    const d = Math.round(Number(track.duration) || 0);
    return `${platform}:${t}|${a}|${d}`;
  }

  const _memoJsonStore = {
    ailu_track_trims: null,
    ailu_track_art: null,
    ailu_track_renames: null,
    ailu_top_moments: null,
    ailu_pinned_tracks: null
  };
  let _cachedFavRef = null;
  let _cachedFavLen = -1;
  let _cachedFavCanonicalSet = null;

  const prevStorageHook = window.__ailuOnStorageKeyWrite;
  window.__ailuOnStorageKeyWrite = (k) => {
    if (typeof prevStorageHook === 'function') prevStorageHook(k);
    if (k === '*') {
      for (const mk of Object.keys(_memoJsonStore)) _memoJsonStore[mk] = null;
      _cachedFavCanonicalSet = null;
      state._cachedNormalizeEnabled = null;
      state._cachedVizSettings = null;
      return;
    }
    if (Object.prototype.hasOwnProperty.call(_memoJsonStore, k)) {
      _memoJsonStore[k] = null;
    } else if (k === 'ailu_favorites' || k === 'devsize_favorites') {
      _cachedFavCanonicalSet = null;
    } else if (k === 'ailu_audio_normalize') {
      state._cachedNormalizeEnabled = null;
    } else if (k === 'ailu_viz_smooth' || k === 'ailu_viz_sens') {
      state._cachedVizSettings = null;
    }
  };

  function getMemoizedJsonObj(key) {
    if (_memoJsonStore[key] !== null && _memoJsonStore[key] !== undefined) {
      return _memoJsonStore[key];
    }
    const parsed = safeJson(key, {});
    const obj = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    _memoJsonStore[key] = obj;
    return obj;
  }

  function getFavoriteCanonicalSet() {
    const favs = state.favorites || [];
    if (_cachedFavCanonicalSet && _cachedFavRef === favs && _cachedFavLen === favs.length) {
      return _cachedFavCanonicalSet;
    }
    const set = new Set();
    for (let i = 0; i < favs.length; i++) {
      const cid = getTrackCanonicalId(favs[i]);
      if (cid) set.add(cid);
    }
    _cachedFavRef = favs;
    _cachedFavLen = favs.length;
    _cachedFavCanonicalSet = set;
    return set;
  }

  function isSameTrack(a, b) {
    if (!a || !b) return false;
    return getTrackCanonicalId(a) === getTrackCanonicalId(b);
  }

  function getTrackTrims() { return getMemoizedJsonObj('ailu_track_trims'); }
  function getTrackTrim(track) {
    if (!track) return null;
    const cid = getTrackCanonicalId(track);
    return cid ? (getTrackTrims()[cid] || null) : null;
  }
  function saveTrackTrim(track, startSec, endSec, totalDur) {
    if (!track) return;
    const cid = getTrackCanonicalId(track);
    if (!cid) return;
    const all = { ...getTrackTrims() };
    if (startSec <= 0.15 && (!endSec || endSec >= totalDur - 0.25)) {
      delete all[cid];
    } else {
      all[cid] = { start: Math.round(startSec * 10) / 10, end: Math.round(endSec * 10) / 10, updatedAt: Date.now() };
    }
    _memoJsonStore.ailu_track_trims = all;
    try { localStorage.setItem('ailu_track_trims', JSON.stringify(all)); } catch (_) {}
  }

  function getTrackArt(t) {
    if (!t) return {};
    const cid = getTrackCanonicalId(t);
    return cid ? (getMemoizedJsonObj('ailu_track_art')[cid] || {}) : {};
  }

  function setTrackArt(t, patch) {
    const all = { ...getMemoizedJsonObj('ailu_track_art') };
    const id = getTrackCanonicalId(t);
    if (!id) return;
    const cur = { ...(all[id] || {}), ...patch };
    for (const k in cur) if (cur[k] === undefined || cur[k] === null || cur[k] === '') delete cur[k];
    if (Object.keys(cur).length) all[id] = cur; else delete all[id];
    _memoJsonStore.ailu_track_art = all;
    localStorage.setItem('ailu_track_art', JSON.stringify(all));
  }

  function getTrackRenames() { return getMemoizedJsonObj('ailu_track_renames'); }
