// app-part-11.js - Ailu renderer application
        bannerType = 'fallback';
        bannerSrc = thumb;
      }
    }

    const newKey = `${bannerType}:${bannerSrc}`;
    if (newKey === activeTvBannerKey) return;

    const layers = [layerA, layerB];
    const prevLayer = layers[activeTvLayerIdx];
    const nextIdx = 1 - activeTvLayerIdx;
    const nextLayer = layers[nextIdx];

    if (tvBannerTransitionTimer) {
      clearTimeout(tvBannerTransitionTimer);
      tvBannerTransitionTimer = null;
    }

    nextLayer.innerHTML = '';
    nextLayer.style.backgroundImage = '';
    nextLayer.classList.remove('fallback');

    let transitionDone = false;
    const activateNext = () => {
      if (transitionDone) return;
      transitionDone = true;
      nextLayer.classList.add('active');
      prevLayer.classList.remove('active');
      activeTvLayerIdx = nextIdx;
      activeTvBannerKey = newKey;

      tvBannerTransitionTimer = setTimeout(() => {
        prevLayer.innerHTML = '';
        prevLayer.style.backgroundImage = '';
        prevLayer.classList.remove('fallback');
        tvBannerTransitionTimer = null;
      }, 550);
    };

    if (bannerType === 'video') {
      const vid = document.createElement('video');
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.src = bannerSrc;
      vid.onloadeddata = () => {
        vid.play().catch(() => {});
        activateNext();
      };
      vid.onerror = () => activateNext();
      nextLayer.appendChild(vid);
    } else if (bannerType === 'img') {
      const img = document.createElement('img');
      img.onload = () => activateNext();
      img.onerror = () => activateNext();
      img.src = bannerSrc;
      nextLayer.appendChild(img);
    } else if (bannerType === 'bg') {
      nextLayer.style.backgroundImage = bannerSrc;
      activateNext();
    } else if (bannerType === 'fallback') {
      nextLayer.classList.add('fallback');
      const img = new Image();
      img.onload = () => {
        nextLayer.style.backgroundImage = `url(${JSON.stringify(bannerSrc)})`;
        activateNext();
      };
      img.onerror = () => {
        nextLayer.style.backgroundImage = `url(${JSON.stringify(bannerSrc)})`;
        activateNext();
      };
      img.src = bannerSrc;
    } else {
      activateNext();
    }
  }

  function syncTvLayout(forcedNoLyrics) {
    const tv = el.tvKaraoke || document.getElementById('tv-karaoke');
    if (!tv) return;
    const noLyrics = typeof forcedNoLyrics === 'boolean'
      ? forcedNoLyrics
      : (state.isLoadingLyrics ? tv.classList.contains('tv-nolyrics') : (!state.syncedLyrics || state.syncedLyrics.length === 0));
    const wasNoLyrics = tv.classList.contains('tv-nolyrics');
    tv.classList.toggle('tv-nolyrics', !!noLyrics);
    if (wasNoLyrics !== !!noLyrics && typeof resizeCanvases === 'function') {
      requestAnimationFrame(resizeCanvases);
    }
    if (typeof updateTvkTitleMarquee === 'function') {
      requestAnimationFrame(updateTvkTitleMarquee);
    }
  }

  let activeTvkAmbientCover = '';
  let activeTvkBlurVal = -1;
  const tvkPaletteCache = new Map();
  const tvkBakedCoverCache = new Map();

  [tvkPaletteCache].forEach(m => {
    const origSet = m.set.bind(m);
    m.set = function(k, v) {
      const res = origSet(k, v);
      boundMap(m, 30);
      return res;
    };
  });

  function extract10CoverColors(imgSrc) {
    const defaultMono = [
      [22, 22, 26], [34, 34, 40], [48, 48, 56], [28, 28, 34], [42, 42, 50],
      [18, 18, 22], [58, 58, 68], [30, 30, 36], [40, 40, 46], [25, 25, 30]
    ];
    if (!imgSrc) return Promise.resolve(defaultMono);
    if (tvkPaletteCache.has(imgSrc)) return Promise.resolve(tvkPaletteCache.get(imgSrc));

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 40;
          c.height = 40;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 40, 40);
          const data = ctx.getImageData(0, 0, 40, 40).data;

          const colorful = [];
          for (let i = 0; i < data.length; i += 8) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            const hsl = rgbToHsl(r, g, b);
            if (hsl.l >= 12 && hsl.l <= 88 && hsl.s >= 18) {
              const weight = (hsl.s / 100) * (1 - Math.abs(hsl.l - 50) / 55);
              colorful.push({ r, g, b, h: hsl.h, s: hsl.s, l: hsl.l, weight });
            }
          }

          if (colorful.length < 12) {
            const monoPicked = [];
            for (let k = 0; k < 10; k++) {
              const v = 18 + Math.round((k / 9) * 52);
              monoPicked.push([v, v, Math.min(255, v + 3)]);
            }
            tvkPaletteCache.set(imgSrc, monoPicked);
            return resolve(monoPicked);
          }

          colorful.sort((a, b) => b.weight - a.weight);
          const pickedHsl = [];
          let minHueDiff = 22;
          while (pickedHsl.length < 6 && minHueDiff >= 4) {
            for (const p of colorful) {
              if (pickedHsl.length >= 6) break;
              const close = pickedHsl.some(ex => {
                const d = Math.abs(ex.h - p.h);
                return Math.min(d, 360 - d) < minHueDiff && Math.abs(ex.l - p.l) < 15;
              });
              if (!close) pickedHsl.push(p);
            }
            minHueDiff -= 6;
          }

          const finalRgb = [];
          for (let i = 0; i < 10; i++) {
            const base = pickedHsl[i % pickedHsl.length];
            const targetS = Math.max(35, Math.min(88, base.s));
            const lShift = (i >= pickedHsl.length) ? ((i % 2 === 0) ? 10 : -10) : 0;
            const targetL = Math.max(22, Math.min(56, base.l + lShift));
            const hex = hslToHex(base.h, targetS, targetL);
            const rgb = hexToRgb(hex);
            finalRgb.push([rgb.r, rgb.g, rgb.b]);
          }

          if (tvkPaletteCache.size >= 80) tvkPaletteCache.delete(tvkPaletteCache.keys().next().value);
          tvkPaletteCache.set(imgSrc, finalRgb);
          resolve(finalRgb);
        } catch (_) {
          resolve(defaultMono);
        }
      };
      img.onerror = () => resolve(defaultMono);
      img.src = imgSrc;
    });
  }

  function paintTvkLayerCanvas(canvas, colors, seedOffset = 0) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const c0 = colors[0] || [28, 28, 32];
    const c1 = colors[1] || c0;
    const c2 = colors[2] || c0;

    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, `rgb(${c0[0]}, ${c0[1]}, ${c0[2]})`);
    baseGrad.addColorStop(0.5, `rgb(${c1[0]}, ${c1[1]}, ${c1[2]})`);
    baseGrad.addColorStop(1, `rgb(${c2[0]}, ${c2[1]}, ${c2[2]})`);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    const positions = [
      [0.12, 0.18], [0.85, 0.15], [0.22, 0.82], [0.82, 0.78], [0.48, 0.32],
      [0.55, 0.68], [0.18, 0.48], [0.88, 0.46], [0.36, 0.14], [0.66, 0.88]
    ];
    for (let i = 0; i < 10; i++) {
      const pos = positions[(i + seedOffset) % positions.length];
      const cx = pos[0] * w;
      const cy = pos[1] * h;
      const rad = (0.48 + (i % 3) * 0.12) * Math.max(w, h);
      const col = colors[(i + seedOffset) % colors.length] || c0;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0.92)`);
      g.addColorStop(0.45, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0.48)`);
      g.addColorStop(1, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(0, 0, w, h);
  }

  function buildBakedTvkBlobUrl(img, cropX, cropY, cropW, cropH, blurPx, sat, bright) {
    const size = 192;
    const pad = Math.ceil(blurPx * 1.8);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.filter = `blur(${Math.max(1, blurPx)}px) saturate(${sat}) contrast(1.18) brightness(${bright})`;
    ctx.drawImage(img, cropX, cropY, cropW, cropH, -pad, -pad, size + pad * 2, size + pad * 2);
    return c.toDataURL('image/jpeg', 0.86);
  }

  const tvkBaseColorCache = new Map();

  function getCoverBaseColor(url) {
    if (!url) return Promise.resolve({ rgb: 'rgb(10, 10, 14)', r: 10, g: 10, b: 14, lum: 0.04 });
    if (tvkBaseColorCache.has(url)) {
      return Promise.resolve(tvkBaseColorCache.get(url));
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      const fallback = { rgb: 'rgb(10, 10, 14)', r: 10, g: 10, b: 14, lum: 0.04 };
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 32;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, 32, 32);
          const data = ctx.getImageData(0, 0, 32, 32).data;
          const buckets = new Map();
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 128) continue;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const qr = r >> 4;
            const qg = g >> 4;
            const qb = b >> 4;
            const key = (qr << 8) | (qg << 4) | qb;
            const entry = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
            entry.count++;
            entry.r += r;
            entry.g += g;
            entry.b += b;
            buckets.set(key, entry);
          }
          let best = null;
          for (const entry of buckets.values()) {
            if (!best || entry.count > best.count) {
              best = entry;
            }
          }
          if (best && best.count > 0) {
            const r = Math.round(best.r / best.count);
            const g = Math.round(best.g / best.count);
            const b = Math.round(best.b / best.count);
            const lum = 0.2126 * (r / 255) + 0.7152 * (g / 255) + 0.0722 * (b / 255);
            const res = { rgb: `rgb(${r}, ${g}, ${b})`, r, g, b, lum };
            tvkBaseColorCache.set(url, res);
            boundMap(tvkBaseColorCache, 30);
            resolve(res);
          } else {
            resolve(fallback);
          }
        } catch (_) {
          resolve(fallback);
        }
      };
      img.onerror = () => {
        if (img.crossOrigin) {
          img.crossOrigin = null;
          img.src = url;
          return;
        }
        resolve(fallback);
      };
      img.src = url;
    });
  }

  function syncTvkAmbientBg(force = false) {
    if (!state.isTvKaraokeOpen) return;
    const container = document.getElementById('tvk-ambient-bg');
    if (!container) return;
    if (!container.querySelector('.tvk-ambient-blob.b5')) {
      container.innerHTML = '<div class="tvk-ambient-blob b1"></div><div class="tvk-ambient-blob b2"></div><div class="tvk-ambient-blob b3"></div><div class="tvk-ambient-blob b4"></div><div class="tvk-ambient-blob b5"></div>';
    }
    const curTrack = state.currentTrack;
    const thumb = curTrack ? getTrackThumbUrl(curTrack) : '';
    const tv = el.tvKaraoke || document.getElementById('tv-karaoke');

    if (!thumb) {
      activeTvkAmbientCover = '';
      container.dataset.painted = '1';
      const blobs = container.querySelectorAll('.tvk-ambient-blob');
      blobs.forEach(b => { b.style.backgroundImage = 'none'; });
      if (tv) {
        tv.classList.remove('tvk-bright-bg');
        state.tvkFg = '#ffffff';
        tv.style.setProperty('--tvk-base', '#000000');
        tv.style.setProperty('--tvk-fg', '#ffffff');
        tv.style.setProperty('--tvk-vignette-opacity', '1');
      }
      return;
    }

    if (!force && thumb === activeTvkAmbientCover && container.dataset.painted === '1' && tv && tv.style.getPropertyValue('--tvk-base')) return;
    activeTvkAmbientCover = thumb;
    container.dataset.painted = '1';
    const blobs = container.querySelectorAll('.tvk-ambient-blob');
    const cssUrl = `url(${JSON.stringify(thumb)})`;
    blobs.forEach(b => { b.style.backgroundImage = cssUrl; });

    if (tv) {
      state.tvkFg = '#ffffff';
      tv.style.setProperty('--tvk-base', '#000000');
      tv.style.setProperty('--tvk-fg', '#ffffff');
      tv.style.setProperty('--tvk-vignette-opacity', '1');
      analyzeCover(thumb).then(res => {
        if (thumb !== activeTvkAmbientCover) return;
        tv.classList.toggle('tvk-bright-bg', Boolean(res && res.luminance > 0.44));
      }).catch(() => {});
    }
  }

  function syncTvkAmbientPlayback() {
    const tv = el.tvKaraoke || document.getElementById('tv-karaoke');
    if (!tv) return;
    const paused = !state.isTvKaraokeOpen || tv.classList.contains('hidden') || tv.classList.contains('closing') || document.hidden || document.body.classList.contains('perf');
    tv.classList.toggle('tvk-bg-paused', paused);
  }
  document.addEventListener('visibilitychange', syncTvkAmbientPlayback);

  function getTvkLyricsStatusText() {
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    const isRu = lang === 'ru';
    if (state.isLoadingLyrics || !state.lyricsLoaded) {
      return '';
    }
    if (!state.syncedLyrics || state.syncedLyrics.length === 0 || state.syncedLyrics.every(l => !l.text || l.isGap)) {
      return isRu ? 'Нет текста' : (typeof t === 'function' ? t('No lyrics') : 'No lyrics');
    }
    const hasSync = state.syncedLyrics.some(p => p.time >= 0);
    if (!hasSync) {
      return isRu ? 'Нет таймингов для текста' : (typeof t === 'function' ? t('No timing for lyrics') : 'No timing for lyrics');
    }
    return '';
  }

  function updateTvkLyricsStatus() {
    let stEl = document.getElementById('tv-karaoke-lyrics-status');
    if (!stEl) {
      const metaContainer = document.getElementById('tv-karaoke-meta');
      const artistRow = document.getElementById('tv-karaoke-artist-row');
      if (metaContainer || (artistRow && artistRow.parentNode)) {
        stEl = document.createElement('div');
        stEl.id = 'tv-karaoke-lyrics-status';
        stEl.className = 'tv-karaoke-lyrics-status';
        if (metaContainer) {
          metaContainer.appendChild(stEl);
        } else if (artistRow && artistRow.parentNode) {
          artistRow.parentNode.appendChild(stEl);
        }
      }
    }
    if (stEl) {
      const txt = getTvkLyricsStatusText();
      stEl.textContent = txt;
      stEl.style.display = txt ? '' : 'none';
    }
  }
  window.updateTvkLyricsStatus = updateTvkLyricsStatus;

  function updateTvkTitleMarquee() {
    const titleEl = el.tvKaraokeTitle || document.getElementById('tv-karaoke-title');
    if (!titleEl) return;
    let inner = titleEl.querySelector('.tvk-title-inner');
    if (!inner) {
      const txt = titleEl.textContent || '';
      titleEl.textContent = '';
      inner = document.createElement('span');
      inner.className = 'tvk-title-inner';
      inner.textContent = txt;
      titleEl.appendChild(inner);
    }
    titleEl.classList.remove('is-marquee');
    titleEl.style.removeProperty('--tvk-marquee-dist');
    titleEl.style.removeProperty('--tvk-marquee-dur');
    const boxW = titleEl.clientWidth;
    const textW = inner.scrollWidth;
    if (boxW > 20 && textW > boxW + 2) {
      const dist = Math.ceil(textW - boxW + 20);
      const dur = Math.max(7, Math.min(22, 6 + dist / 22));
      titleEl.style.setProperty('--tvk-marquee-dist', '-' + dist + 'px');
      titleEl.style.setProperty('--tvk-marquee-dur', dur.toFixed(1) + 's');
      titleEl.classList.add('is-marquee');
    }
  }
  window.updateTvkTitleMarquee = updateTvkTitleMarquee;

  let lastTvMetaTrackKey = '';
  function updateTvKaraokeMeta() {
    const curTrack = state.currentTrack;
    const isExp = typeof isTrackExplicit === 'function' && isTrackExplicit(curTrack);
    const trackKey = curTrack ? `${curTrack.id || ''}:${curTrack.title || ''}:${curTrack.artist || ''}:${isExp ? '1' : '0'}` : '';
    const isNew = trackKey !== lastTvMetaTrackKey;
    lastTvMetaTrackKey = trackKey;

    const titleText = (curTrack && curTrack.title) || 'No track';
    const artistText = (curTrack && curTrack.artist) || '';

    const setTitleDom = () => {
      if (!el.tvKaraokeTitle) return;
      el.tvKaraokeTitle.innerHTML = `<span class="tvk-title-inner">${escapeHtml(titleText)}</span>`;
      requestAnimationFrame(updateTvkTitleMarquee);
    };

    if (el.tvKaraokeTitle) {
      if (isNew && el.tvKaraokeTitle.textContent !== titleText) {
        el.tvKaraokeTitle.style.opacity = '0';
        el.tvKaraokeTitle.style.transform = 'translateY(6px)';
        setTimeout(() => {
          setTitleDom();
          el.tvKaraokeTitle.style.opacity = '1';
          el.tvKaraokeTitle.style.transform = 'none';
        }, 120);
      } else {
        setTitleDom();
      }
    }
    if (el.tvKaraokeArtist) {
      const renderArtist = () => {
        renderClickableArtists(el.tvKaraokeArtist, artistText);
        if (isExp) {
          const badge = document.createElement('span');
          badge.className = 'explicit-badge';
          badge.title = 'Explicit';
          badge.textContent = 'E';
          el.tvKaraokeArtist.prepend(badge);
        }
        let artistRow = document.getElementById('tv-karaoke-artist-row');
        if (!artistRow && el.tvKaraokeArtist && el.tvKaraokeArtist.parentNode) {
          artistRow = document.createElement('div');
          artistRow.id = 'tv-karaoke-artist-row';
          artistRow.className = 'tv-karaoke-artist-row';
          el.tvKaraokeArtist.parentNode.insertBefore(artistRow, el.tvKaraokeArtist);
          artistRow.appendChild(el.tvKaraokeArtist);
        }
        const tvkMain = document.getElementById('tv-karaoke');
        const controls = document.getElementById('tvk-controls');
        if (controls && tvkMain && controls.parentNode === artistRow) {
          tvkMain.appendChild(controls);
        }
        updateTvkLyricsStatus();
        requestAnimationFrame(() => {
          if (el.tvKaraokeArtist) {
            const isOverflow = el.tvKaraokeArtist.scrollWidth > el.tvKaraokeArtist.clientWidth + 1;
            el.tvKaraokeArtist.classList.toggle('is-overflowing', isOverflow);
          }
        });
      };

      if (isNew) {
        el.tvKaraokeArtist.style.opacity = '0';
        el.tvKaraokeArtist.style.transform = 'translateY(6px)';
        setTimeout(() => {
          renderArtist();
          el.tvKaraokeArtist.style.opacity = '1';
          el.tvKaraokeArtist.style.transform = 'none';
        }, 120);
      } else {
        renderArtist();
      }
    }

    const coverEl = el.tvCover || document.getElementById('tv-cover');
    if (coverEl) {
      if (typeof bindCoverHoldZoom === 'function') bindCoverHoldZoom(coverEl);
      const thumb = getTrackThumbUrl(curTrack);
      if (thumb) {
        if (coverEl.dataset.currentThumb !== thumb) {
          coverEl.dataset.currentThumb = thumb;
          const preImg = new Image();
          preImg.onload = () => {
            if (coverEl.dataset.currentThumb === thumb) {
              coverEl.style.opacity = '0';
              coverEl.style.transform = 'scale(0.96)';
              setTimeout(() => {
                coverEl.src = thumb;
                coverEl.style.display = 'block';
                coverEl.style.opacity = '1';
                coverEl.style.transform = 'scale(1)';
              }, 120);
            }
          };
          preImg.onerror = () => {
            coverEl.src = thumb;
            coverEl.style.display = 'block';
            coverEl.style.opacity = '1';
            coverEl.style.transform = 'scale(1)';
          };
          preImg.src = thumb;
        }
      } else {
        coverEl.dataset.currentThumb = '';
        coverEl.style.display = 'none';
        coverEl.src = '';
      }
    }
    syncTvBanner();
    syncTvLayout();
    syncTvkAmbientBg();
  }

  let tvkOutputInterval = null;
  async function updateTvkOutput() {
    const nameEl = document.getElementById('tvk-output-name');
    const batteryEl = document.getElementById('tvk-battery');
    const batteryPctEl = document.getElementById('tvk-battery-pct');
    const batteryLevelEl = document.getElementById('tvk-battery-level');
    const outputContainer = document.getElementById('tvk-output');
    if (!nameEl) return;

    let deviceName = '';
    let batteryLevel = null;

    if (window.electronAPI && typeof window.electronAPI.getAudioOutputInfo === 'function') {
      try {
        const info = await window.electronAPI.getAudioOutputInfo();
        if (info && info.name && info.name !== 'Default output') {
          deviceName = info.name;
        }
        if (info && typeof info.battery === 'number') {
          batteryLevel = info.battery;
        }
      } catch (e) {}
    }

    if (!deviceName) {
      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/audio-output-info`);
        if (res.ok) {
          const info = await res.json();
          if (info && info.name && info.name !== 'Default output') {
            deviceName = info.name;
          }
          if (info && typeof info.battery === 'number') {
            batteryLevel = info.battery;
          }
        }
      } catch (e) {}
    }

    if (!deviceName && !window.electronAPI?.getAudioOutputInfo && navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioOutputs = devices.filter(d => d.kind === 'audiooutput');
        const audioEl = el.nativeAudio || document.getElementById('native-audio');
        const sinkId = (audioEl && audioEl.sinkId) ? audioEl.sinkId : '';

        let matched = null;
        if (sinkId) {
          matched = audioOutputs.find(d => d.deviceId === sinkId);
        }
        if (!matched) {
          matched = audioOutputs.find(d => d.deviceId === 'default') || audioOutputs[0];
        }

        let label = matched && matched.label ? matched.label.trim() : '';
        label = label.replace(/^Default\s*[-–—:]\s*/i, '').trim();
        if (label && label.toLowerCase() !== 'default') {
          deviceName = label;
        }
      } catch (e) {}
    }

    const finalName = t(deviceName || 'Default output');
    nameEl.textContent = finalName;
    if (outputContainer) outputContainer.title = finalName;

    if (batteryEl && batteryPctEl && batteryLevelEl) {
      if (batteryLevel !== null && !isNaN(batteryLevel) && batteryLevel >= 0) {
        const clampedPct = Math.max(0, Math.min(100, Math.round(batteryLevel)));
        batteryPctEl.textContent = `${clampedPct}%`;
        const fillH = Math.max(clampedPct > 0 ? 1 : 0, Math.min(12, Math.round(12 * (clampedPct / 100))));
        const fillY = 19 - fillH;
        batteryLevelEl.setAttribute('y', fillY);
        batteryLevelEl.setAttribute('height', fillH);
        batteryLevelEl.setAttribute('x', '8');
        batteryLevelEl.setAttribute('width', '8');
        batteryEl.classList.remove('hidden');
        batteryEl.classList.toggle('battery-low', clampedPct <= 20);
        batteryEl.title = `Battery level: ${clampedPct}%`;
      } else {
        batteryEl.classList.add('hidden');
      }
    }
  }

  function openTvKaraoke() {
    if (!el.tvKaraoke || !el.lyricsContainer) return;
    if (state.isTvKaraokeOpen) return;
    state.isTvKaraokeOpen = true;
    const btnPlaybarKaraoke = el.btnPlaybarKaraoke || document.getElementById('btn-playbar-karaoke');
    if (btnPlaybarKaraoke) btnPlaybarKaraoke.classList.toggle('active', state.isTvKaraokeOpen);

    lyricsContainerParent = el.lyricsContainer.parentElement;
    lyricsContainerSibling = el.lyricsContainer.nextSibling;

    if (el.tvKaraokeContent) {
      el.tvKaraokeContent.appendChild(el.lyricsContainer);
    }
    if (el.lyricsContainer) {
      el.lyricsContainer.style.paddingTop = '';
      el.lyricsContainer.style.paddingBottom = '';
      el.lyricsContainer.scrollTop = 0;
    }
    updateTvKaraokeMeta();
    syncTvBanner();
    syncTvLayout();
    syncTvkAmbientBg();
    el.tvKaraoke.classList.remove('closing');
    el.tvKaraoke.classList.remove('hidden');
    syncTvkAmbientPlayback();
    applyTvk();
    syncTvkUI();
    resetTvIdleTimer();
    resizeCanvases();
    if (typeof updateTopMomentPin === 'function') updateTopMomentPin();
    requestAnimationFrame(() => {
      resizeCanvases();
      if (typeof updateTopMomentPin === 'function') updateTopMomentPin();
    });
    if (state.isPlaying) {
      if (audioEngine && audioEngine.setAnalyserEnabled) audioEngine.setAnalyserEnabled(true);
      startVisualizers();
    }

    cancelAnimationFrame(lyricsScrollRaf);
    renderLyricsView();
    const syncTvLyrics = () => {
      updateLyricsPadding();
      state.forceSnapLyrics = true;
      state.forceLyricsScroll = true;
      state.lastActiveLyricIdx = -1;
      if (el.nativeAudio) {
        const cur = el.nativeAudio.currentTime || 0;
        const dur = el.nativeAudio.duration || (state.currentTrack ? state.currentTrack.duration : 0);
        updateSyncedLyricsHighlight(cur);
        if (el.tvkTimeCurrent) el.tvkTimeCurrent.textContent = formatDuration(cur);
        if (el.tvkTimeDuration) el.tvkTimeDuration.textContent = formatDuration(dur);
        if (el.tvkSeekSlider && dur > 0) el.tvkSeekSlider.value = Math.round((cur / dur) * 1000);
      }
    };
    requestAnimationFrame(syncTvLyrics);
    const isTvPlaying = !!(state.isPlaying && el.nativeAudio && !el.nativeAudio.paused);
    updatePlayPauseButton(isTvPlaying, state.isBuffering);
    setPlayPauseState(isTvPlaying, false);
    updateTvkOutput();
    if (tvkOutputInterval) clearInterval(tvkOutputInterval);
    tvkOutputInterval = setInterval(updateTvkOutput, 30000);
  }

  function closeTvKaraoke() {
    if (!state.isTvKaraokeOpen || !el.tvKaraoke) return;
    state.isTvKaraokeOpen = false;
    const btnPlaybarKaraoke = el.btnPlaybarKaraoke || document.getElementById('btn-playbar-karaoke');
    if (btnPlaybarKaraoke) btnPlaybarKaraoke.classList.toggle('active', state.isTvKaraokeOpen);
    syncTvkAmbientPlayback();
    clearTimeout(tvIdleTimer);
    if (tvkOutputInterval) {
      clearInterval(tvkOutputInterval);
      tvkOutputInterval = null;
    }
    const tvkPanel = document.getElementById('tvk-panel');
    if (tvkPanel) {
      tvkPanel.classList.remove('open');
      const btnSettings = document.getElementById('btn-tvk-settings');
      if (btnSettings) btnSettings.classList.remove('open');
    }
    el.tvKaraoke.classList.remove('tv-idle');
    el.tvKaraoke.classList.add('closing');
    setTimeout(() => {
      el.tvKaraoke.classList.remove('closing');
      el.tvKaraoke.classList.add('hidden');
      syncTvkAmbientPlayback();
    }, 320);

    const targetParent = (lyricsContainerParent && lyricsContainerParent.isConnected)
      ? lyricsContainerParent
      : (document.querySelector('.lyrics-section') || (el.rightPanel && el.rightPanel.querySelector('.lyrics-section')));
    if (targetParent && el.lyricsContainer) {
      if (lyricsContainerSibling && lyricsContainerSibling.parentNode === targetParent) {
        targetParent.insertBefore(el.lyricsContainer, lyricsContainerSibling);
      } else {
        targetParent.appendChild(el.lyricsContainer);
      }
    }
    if (el.lyricsContainer) {
      el.lyricsContainer.style.paddingTop = '';
      el.lyricsContainer.style.paddingBottom = '';
      el.lyricsContainer.scrollTop = 0;
    }

    cancelAnimationFrame(lyricsScrollRaf);
    renderLyricsView();
    const syncSidebarLyrics = () => {
      updateLyricsPadding();
      state.forceSnapLyrics = true;
      state.forceLyricsScroll = true;
      state.lastActiveLyricIdx = -1;
      if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
    };
    syncSidebarLyrics();
    requestAnimationFrame(syncSidebarLyrics);
    setTimeout(syncSidebarLyrics, 50);
    setTimeout(syncSidebarLyrics, 150);
    setTimeout(syncSidebarLyrics, 300);
  }

  window.openTvKaraoke = openTvKaraoke;
  window.closeTvKaraoke = closeTvKaraoke;

  if (el.btnTvKaraoke) {
    el.btnTvKaraoke.addEventListener('click', openTvKaraoke);
  }
  if (el.tvKaraokeClose) {
    el.tvKaraokeClose.addEventListener('click', closeTvKaraoke);
  }
  const btnPlaybarKaraoke = el.btnPlaybarKaraoke || document.getElementById('btn-playbar-karaoke');
  if (btnPlaybarKaraoke) {
    btnPlaybarKaraoke.addEventListener('click', () => {
      if (state.isTvKaraokeOpen) {
        closeTvKaraoke();
      } else {
        openTvKaraoke();
      }
    });
  }
  if (el.tvKaraoke) {
    el.tvKaraoke.addEventListener('mousemove', resetTvIdleTimer);
  }

  const btnTvkCoverMode = document.getElementById('btn-tvk-cover-mode');
  if (btnTvkCoverMode && el.tvKaraoke) {
    const applyCoverMode = () => {
      const on = localStorage.getItem('ailu_tvk_cover_mode') === '1';
      el.tvKaraoke.classList.toggle('tv-cover-mode', on);
      btnTvkCoverMode.classList.toggle('active', on);
    };
    applyCoverMode();
    btnTvkCoverMode.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = localStorage.getItem('ailu_tvk_cover_mode') !== '1';
      localStorage.setItem('ailu_tvk_cover_mode', on ? '1' : '0');
      applyCoverMode();
      resetTvIdleTimer();
    });
  }

  const btnTvkShuffle = document.getElementById('btn-tvk-shuffle');
  const btnTvkPrev = document.getElementById('btn-tvk-prev');
  const btnTvkPlay = document.getElementById('btn-tvk-play');
  const btnTvkNext = document.getElementById('btn-tvk-next');
  const btnTvkRepeat = document.getElementById('btn-tvk-repeat');

  if (btnTvkShuffle && el.btnShuffle) {
    btnTvkShuffle.addEventListener('click', () => el.btnShuffle.click());
    btnTvkShuffle.classList.toggle('active', el.btnShuffle.classList.contains('active'));
    const obsShuffle = new MutationObserver(() => {
      btnTvkShuffle.classList.toggle('active', el.btnShuffle.classList.contains('active'));
    });
    obsShuffle.observe(el.btnShuffle, { attributes: true, attributeFilter: ['class'] });
  }

