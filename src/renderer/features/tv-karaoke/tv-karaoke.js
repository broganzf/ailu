import { app } from '../../runtime/app-context.js';

// Module-private state
let TVK_DEFAULTS;
let TVK_FONTS;
let activeTvkAmbientCover;
let lastTvMetaTrackKey;
let tvkBaseColorCache;
let tvkOutputInterval;
let tvkPaletteCache;

function syncTvLayout(forcedNoLyrics) {
    const tv = app.vars.el.tvKaraoke || document.getElementById('tv-karaoke');
    if (!tv) return;
    const noLyrics = typeof forcedNoLyrics === 'boolean'
      ? forcedNoLyrics
      : (app.vars.state.isLoadingLyrics ? tv.classList.contains('tv-nolyrics') : (!app.vars.state.syncedLyrics || app.vars.state.syncedLyrics.length === 0));
    const wasNoLyrics = tv.classList.contains('tv-nolyrics');
    tv.classList.toggle('tv-nolyrics', !!noLyrics);
    if (wasNoLyrics !== !!noLyrics && typeof app.fn.resizeCanvases === 'function') {
      requestAnimationFrame(app.fn.resizeCanvases);
    }
    if (typeof updateTvkTitleMarquee === 'function') {
      requestAnimationFrame(updateTvkTitleMarquee);
    }
  }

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
            app.fn.boundMap(tvkBaseColorCache, 30);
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
    if (!app.vars.state.isTvKaraokeOpen) return;
    const container = document.getElementById('tvk-ambient-bg');
    if (!container) return;
    if (!container.querySelector('.tvk-ambient-blob.b5')) {
      container.innerHTML = '<div class="tvk-ambient-blob b1"></div><div class="tvk-ambient-blob b2"></div><div class="tvk-ambient-blob b3"></div><div class="tvk-ambient-blob b4"></div><div class="tvk-ambient-blob b5"></div>';
    }
    const curTrack = app.vars.state.currentTrack;
    const thumb = curTrack ? app.fn.getTrackThumbUrl(curTrack) : '';
    const tv = app.vars.el.tvKaraoke || document.getElementById('tv-karaoke');

    if (!thumb) {
      activeTvkAmbientCover = '';
      container.dataset.painted = '1';
      const blobs = container.querySelectorAll('.tvk-ambient-blob');
      blobs.forEach(b => { b.style.backgroundImage = 'none'; });
      if (tv) {
        tv.classList.remove('tvk-bright-bg');
        app.vars.state.tvkFg = '#ffffff';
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
      app.vars.state.tvkFg = '#ffffff';
      tv.style.setProperty('--tvk-base', '#000000');
      tv.style.setProperty('--tvk-fg', '#ffffff');
      tv.style.setProperty('--tvk-vignette-opacity', '1');
      app.fn.analyzeCover(thumb).then(res => {
        if (thumb !== activeTvkAmbientCover) return;
        tv.classList.toggle('tvk-bright-bg', Boolean(res && res.luminance > 0.44));
      }).catch(() => {});
    }
  }

function syncTvkAmbientPlayback() {
    const tv = app.vars.el.tvKaraoke || document.getElementById('tv-karaoke');
    if (!tv) return;
    const paused = !app.vars.state.isTvKaraokeOpen || tv.classList.contains('hidden') || tv.classList.contains('closing') || document.hidden || document.body.classList.contains('perf');
    tv.classList.toggle('tvk-bg-paused', paused);
  }

function getTvkLyricsStatusText() {
    const lang = localStorage.getItem('ailu_ui_lang') || 'en';
    const isRu = lang === 'ru';
    if (app.vars.state.isLoadingLyrics || !app.vars.state.lyricsLoaded) {
      return '';
    }
    if (!app.vars.state.syncedLyrics || app.vars.state.syncedLyrics.length === 0 || app.vars.state.syncedLyrics.every(l => !l.text || l.isGap)) {
      return isRu ? 'Нет текста' : (typeof app.fn.t === 'function' ? app.fn.t('No lyrics') : 'No lyrics');
    }
    const hasSync = app.vars.state.syncedLyrics.some(p => p.time >= 0);
    if (!hasSync) {
      return isRu ? 'Нет таймингов для текста' : (typeof app.fn.t === 'function' ? app.fn.t('No timing for lyrics') : 'No timing for lyrics');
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

function updateTvkTitleMarquee() {
    const titleEl = app.vars.el.tvKaraokeTitle || document.getElementById('tv-karaoke-title');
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

function updateTvKaraokeMeta() {
    const curTrack = app.vars.state.currentTrack;
    const isExp = typeof app.fn.isTrackExplicit === 'function' && app.fn.isTrackExplicit(curTrack);
    const trackKey = curTrack ? `${curTrack.id || ''}:${curTrack.title || ''}:${curTrack.artist || ''}:${isExp ? '1' : '0'}` : '';
    const isNew = trackKey !== lastTvMetaTrackKey;
    lastTvMetaTrackKey = trackKey;

    const titleText = (curTrack && curTrack.title) || 'No track';
    const artistText = (curTrack && curTrack.artist) || '';

    const setTitleDom = () => {
      if (!app.vars.el.tvKaraokeTitle) return;
      app.vars.el.tvKaraokeTitle.innerHTML = `<span class="tvk-title-inner">${app.vars.escapeHtml(titleText)}</span>`;
      requestAnimationFrame(updateTvkTitleMarquee);
    };

    if (app.vars.el.tvKaraokeTitle) {
      if (isNew && app.vars.el.tvKaraokeTitle.textContent !== titleText) {
        app.vars.el.tvKaraokeTitle.style.opacity = '0';
        app.vars.el.tvKaraokeTitle.style.transform = 'translateY(6px)';
        setTimeout(() => {
          setTitleDom();
          app.vars.el.tvKaraokeTitle.style.opacity = '1';
          app.vars.el.tvKaraokeTitle.style.transform = 'none';
        }, 120);
      } else {
        setTitleDom();
      }
    }
    if (app.vars.el.tvKaraokeArtist) {
      const renderArtist = () => {
        app.fn.renderClickableArtists(app.vars.el.tvKaraokeArtist, artistText);
        if (isExp) {
          const badge = document.createElement('span');
          badge.className = 'explicit-badge';
          badge.title = 'Explicit';
          badge.textContent = 'E';
          app.vars.el.tvKaraokeArtist.prepend(badge);
        }
        let artistRow = document.getElementById('tv-karaoke-artist-row');
        if (!artistRow && app.vars.el.tvKaraokeArtist && app.vars.el.tvKaraokeArtist.parentNode) {
          artistRow = document.createElement('div');
          artistRow.id = 'tv-karaoke-artist-row';
          artistRow.className = 'tv-karaoke-artist-row';
          app.vars.el.tvKaraokeArtist.parentNode.insertBefore(artistRow, app.vars.el.tvKaraokeArtist);
          artistRow.appendChild(app.vars.el.tvKaraokeArtist);
        }
        const tvkMain = document.getElementById('tv-karaoke');
        const controls = document.getElementById('tvk-controls');
        if (controls && tvkMain && controls.parentNode === artistRow) {
          tvkMain.appendChild(controls);
        }
        updateTvkLyricsStatus();
        requestAnimationFrame(() => {
          if (app.vars.el.tvKaraokeArtist) {
            const isOverflow = app.vars.el.tvKaraokeArtist.scrollWidth > app.vars.el.tvKaraokeArtist.clientWidth + 1;
            app.vars.el.tvKaraokeArtist.classList.toggle('is-overflowing', isOverflow);
          }
        });
      };

      if (isNew) {
        app.vars.el.tvKaraokeArtist.style.opacity = '0';
        app.vars.el.tvKaraokeArtist.style.transform = 'translateY(6px)';
        setTimeout(() => {
          renderArtist();
          app.vars.el.tvKaraokeArtist.style.opacity = '1';
          app.vars.el.tvKaraokeArtist.style.transform = 'none';
        }, 120);
      } else {
        renderArtist();
      }
    }

    const coverEl = app.vars.el.tvCover || document.getElementById('tv-cover');
    if (coverEl) {
      if (typeof app.fn.bindCoverHoldZoom === 'function') app.fn.bindCoverHoldZoom(coverEl);
      const thumb = app.fn.getTrackThumbUrl(curTrack);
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
    app.fn.syncTvBanner();
    syncTvLayout();
    syncTvkAmbientBg();
  }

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
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/audio-output-info`);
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
        const audioEl = app.vars.el.nativeAudio || document.getElementById('native-audio');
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

    const finalName = app.fn.t(deviceName || 'Default output');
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
    if (!app.vars.el.tvKaraoke || !app.vars.el.lyricsContainer) return;
    if (app.vars.state.isTvKaraokeOpen) return;
    app.vars.state.isTvKaraokeOpen = true;
    const btnPlaybarKaraoke = app.vars.el.btnPlaybarKaraoke || document.getElementById('btn-playbar-karaoke');
    if (btnPlaybarKaraoke) btnPlaybarKaraoke.classList.toggle('active', app.vars.state.isTvKaraokeOpen);

    app.vars.lyricsContainerParent = app.vars.el.lyricsContainer.parentElement;
    app.vars.lyricsContainerSibling = app.vars.el.lyricsContainer.nextSibling;

    if (app.vars.el.tvKaraokeContent) {
      app.vars.el.tvKaraokeContent.appendChild(app.vars.el.lyricsContainer);
    }
    if (app.vars.el.lyricsContainer) {
      app.vars.el.lyricsContainer.style.paddingTop = '';
      app.vars.el.lyricsContainer.style.paddingBottom = '';
      app.vars.el.lyricsContainer.scrollTop = 0;
    }
    updateTvKaraokeMeta();
    app.fn.syncTvBanner();
    syncTvLayout();
    syncTvkAmbientBg();
    app.vars.el.tvKaraoke.classList.remove('closing');
    app.vars.el.tvKaraoke.classList.remove('hidden');
    syncTvkAmbientPlayback();
    applyTvk();
    syncTvkUI();
    app.fn.resetTvIdleTimer();
    app.fn.resizeCanvases();
    if (typeof app.fn.updateTopMomentPin === 'function') app.fn.updateTopMomentPin();
    requestAnimationFrame(() => {
      app.fn.resizeCanvases();
      if (typeof app.fn.updateTopMomentPin === 'function') app.fn.updateTopMomentPin();
    });
    if (app.vars.state.isPlaying) {
      if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) app.vars.audioEngine.setAnalyserEnabled(true);
      app.fn.startVisualizers();
    }

    cancelAnimationFrame(app.vars.lyricsScrollRaf);
    app.fn.renderLyricsView();
    const syncTvLyrics = () => {
      app.fn.updateLyricsPadding();
      app.vars.state.forceSnapLyrics = true;
      app.vars.state.forceLyricsScroll = true;
      app.vars.state.lastActiveLyricIdx = -1;
      if (app.vars.el.nativeAudio) {
        const cur = app.vars.el.nativeAudio.currentTime || 0;
        const dur = app.vars.el.nativeAudio.duration || (app.vars.state.currentTrack ? app.vars.state.currentTrack.duration : 0);
        app.fn.updateSyncedLyricsHighlight(cur);
        if (app.vars.el.tvkTimeCurrent) app.vars.el.tvkTimeCurrent.textContent = app.fn.formatDuration(cur);
        if (app.vars.el.tvkTimeDuration) app.vars.el.tvkTimeDuration.textContent = app.fn.formatDuration(dur);
        if (app.vars.el.tvkSeekSlider && dur > 0) app.vars.el.tvkSeekSlider.value = Math.round((cur / dur) * 1000);
      }
    };
    requestAnimationFrame(syncTvLyrics);
    const isTvPlaying = !!(app.vars.state.isPlaying && app.vars.el.nativeAudio && !app.vars.el.nativeAudio.paused);
    app.fn.updatePlayPauseButton(isTvPlaying, app.vars.state.isBuffering);
    app.fn.setPlayPauseState(isTvPlaying, false);
    updateTvkOutput();
    if (tvkOutputInterval) clearInterval(tvkOutputInterval);
    tvkOutputInterval = setInterval(updateTvkOutput, 30000);
  }

function closeTvKaraoke() {
    if (!app.vars.state.isTvKaraokeOpen || !app.vars.el.tvKaraoke) return;
    app.vars.state.isTvKaraokeOpen = false;
    const btnPlaybarKaraoke = app.vars.el.btnPlaybarKaraoke || document.getElementById('btn-playbar-karaoke');
    if (btnPlaybarKaraoke) btnPlaybarKaraoke.classList.toggle('active', app.vars.state.isTvKaraokeOpen);
    syncTvkAmbientPlayback();
    clearTimeout(app.vars.tvIdleTimer);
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
    app.vars.el.tvKaraoke.classList.remove('tv-idle');
    app.vars.el.tvKaraoke.classList.add('closing');
    setTimeout(() => {
      app.vars.el.tvKaraoke.classList.remove('closing');
      app.vars.el.tvKaraoke.classList.add('hidden');
      syncTvkAmbientPlayback();
    }, 320);

    const targetParent = (app.vars.lyricsContainerParent && app.vars.lyricsContainerParent.isConnected)
      ? app.vars.lyricsContainerParent
      : (document.querySelector('.lyrics-section') || (app.vars.el.rightPanel && app.vars.el.rightPanel.querySelector('.lyrics-section')));
    if (targetParent && app.vars.el.lyricsContainer) {
      if (app.vars.lyricsContainerSibling && app.vars.lyricsContainerSibling.parentNode === targetParent) {
        targetParent.insertBefore(app.vars.el.lyricsContainer, app.vars.lyricsContainerSibling);
      } else {
        targetParent.appendChild(app.vars.el.lyricsContainer);
      }
    }
    if (app.vars.el.lyricsContainer) {
      app.vars.el.lyricsContainer.style.paddingTop = '';
      app.vars.el.lyricsContainer.style.paddingBottom = '';
      app.vars.el.lyricsContainer.scrollTop = 0;
    }

    cancelAnimationFrame(app.vars.lyricsScrollRaf);
    app.fn.renderLyricsView();
    const syncSidebarLyrics = () => {
      app.fn.updateLyricsPadding();
      app.vars.state.forceSnapLyrics = true;
      app.vars.state.forceLyricsScroll = true;
      app.vars.state.lastActiveLyricIdx = -1;
      if (app.vars.el.nativeAudio) app.fn.updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
    };
    syncSidebarLyrics();
    requestAnimationFrame(syncSidebarLyrics);
    setTimeout(syncSidebarLyrics, 50);
    setTimeout(syncSidebarLyrics, 150);
    setTimeout(syncSidebarLyrics, 300);
  }

function setupSeekOrSkipButton(button, onSkip, deltaSec) {
    if (!button) return;
    let holdTimer = null;
    let seekInterval = null;
    let isHold = false;

    const doSeek = () => {
      if (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.duration) && app.vars.el.nativeAudio.duration > 0) {
        if (deltaSec > 0) {
          app.vars.el.nativeAudio.currentTime = Math.min(app.vars.el.nativeAudio.duration, app.vars.el.nativeAudio.currentTime + deltaSec);
        } else {
          app.vars.el.nativeAudio.currentTime = Math.max(0, app.vars.el.nativeAudio.currentTime + deltaSec);
        }
        if (typeof app.fn.updateMediaPositionState === 'function') app.fn.updateMediaPositionState();
      }
    };

    const stopHold = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (seekInterval) { clearInterval(seekInterval); seekInterval = null; }
    };

    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      isHold = false;
      stopHold();
      holdTimer = setTimeout(() => {
        isHold = true;
        doSeek();
        seekInterval = setInterval(doSeek, 350);
      }, 350);
    });

    const onPointerEnd = () => stopHold();
    button.addEventListener('pointerup', onPointerEnd);
    button.addEventListener('pointercancel', onPointerEnd);
    button.addEventListener('pointerleave', onPointerEnd);

    button.addEventListener('click', (e) => {
      if (isHold) {
        e.preventDefault();
        e.stopImmediatePropagation();
        isHold = false;
        return;
      }
      onSkip();
    });
  }

function getTvk() {
    try {
      const raw = localStorage.getItem('ailu_tvk');
      if (raw) {
        const parsed = JSON.parse(raw);
        let font = parsed.font || 'Google Sans';
        if (font === 'sf' || font === app.vars.SF_FONT_STACK || font === 'SF Pro') font = 'SF Pro';
        else if (font === 'system' || font === 'System') font = 'System';
        else font = 'Google Sans';

        return {
          font,
          align: ['left', 'center', 'right'].includes(parsed.align) ? parsed.align : TVK_DEFAULTS.align,
          size: Number(parsed.size) || TVK_DEFAULTS.size,
          weight: (parsed.weight !== undefined && !isNaN(Number(parsed.weight))) ? Number(parsed.weight) : TVK_DEFAULTS.weight,
          gap: (parsed.gap !== undefined && !isNaN(Number(parsed.gap))) ? Number(parsed.gap) : TVK_DEFAULTS.gap,
          anim: parsed.anim || TVK_DEFAULTS.anim,
          speed: Number(parsed.speed) || TVK_DEFAULTS.speed,
          viscosity: (parsed.viscosity !== undefined && !isNaN(Number(parsed.viscosity))) ? Number(parsed.viscosity) : TVK_DEFAULTS.viscosity
        };
      }
    } catch (_) {}
    return { ...TVK_DEFAULTS };
  }

function saveTvk(settings) {
    try {
      localStorage.setItem('ailu_tvk', JSON.stringify(settings));
    } catch (_) {}
  }

function updateTvkVisualizerSetting(enabled) {
    const on = enabled !== false && enabled !== 'false';
    localStorage.setItem('ailu_tvk_visualizer', on ? 'true' : 'false');
    const tv = document.getElementById('tv-karaoke');
    if (tv) {
      tv.classList.toggle('no-tvk-visualizer', !on);
    }
    const btnTvkVis = document.getElementById('btn-tvk-visualizer');
    if (btnTvkVis) btnTvkVis.classList.toggle('active', on);
    const btnTvkVisSetting = document.getElementById('btn-tvk-visualizer-setting');
    if (btnTvkVisSetting) btnTvkVisSetting.classList.toggle('active', on);
    if (on && app.vars.state.isPlaying) {
      if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) app.vars.audioEngine.setAnalyserEnabled(true);
      app.fn.startVisualizers();
    }
  }

function updateTvkVisualizerLyricsSetting(enabled) {
    const on = enabled !== false && enabled !== 'false';
    localStorage.setItem('ailu_tvk_visualizer_lyrics', on ? 'true' : 'false');
    const tv = document.getElementById('tv-karaoke');
    if (tv) {
      tv.classList.toggle('tvk-show-lyrics-visualizer', on);
    }
    const btnTvkVisLyrics = document.getElementById('btn-tvk-visualizer-lyrics');
    if (btnTvkVisLyrics) btnTvkVisLyrics.classList.toggle('active', on);
    const btnTvkVisLyricsSetting = document.getElementById('btn-tvk-visualizer-lyrics-setting');
    if (btnTvkVisLyricsSetting) btnTvkVisLyricsSetting.classList.toggle('active', on);
    if (on && app.vars.state.isPlaying) {
      if (app.vars.audioEngine && app.vars.audioEngine.setAnalyserEnabled) app.vars.audioEngine.setAnalyserEnabled(true);
      app.fn.startVisualizers();
    }
  }

function updateTvkVisualizerOpacity(opacityVal) {
    let val = parseInt(opacityVal, 10);
    if (isNaN(val)) val = 85;
    val = Math.max(10, Math.min(100, val));
    localStorage.setItem('ailu_tvk_visualizer_opacity', val.toString());

    const norm = (val / 100).toFixed(2);
    const tv = document.getElementById('tv-karaoke');
    if (tv) {
      tv.style.setProperty('--tvk-vis-opacity', norm);
    }

    const sliderPanel = document.getElementById('tvk-vis-opacity');
    if (sliderPanel && parseInt(sliderPanel.value, 10) !== val) sliderPanel.value = val;
    const valPanel = document.getElementById('val-tvk-vis-opacity');
    if (valPanel) valPanel.textContent = `${val}%`;

    const sliderSetting = document.getElementById('slider-tvk-vis-opacity-setting');
    if (sliderSetting && parseInt(sliderSetting.value, 10) !== val) sliderSetting.value = val;
    const valSetting = document.getElementById('val-tvk-vis-opacity-setting');
    if (valSetting) valSetting.textContent = `${val}%`;
  }

function updateRangeProg(slider) {
    if (!slider) return;
    const min = parseFloat(slider.min || 0);
    const max = parseFloat(slider.max || 100);
    const val = parseFloat(slider.value || 0);
    const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0.5;
    slider.style.setProperty('--prog', `${ratio * 100}%`);
    const sl = slider.closest('.sl');
    if (sl) sl.style.setProperty('--v', ratio);
  }

function applyTvk() {
    const tv = document.getElementById('tv-karaoke');
    if (!tv) return;
    const s = getTvk();
    const font = TVK_FONTS[s.font] || TVK_FONTS['Google Sans'];
    if (s.font === 'SF Pro' || (typeof font === 'string' && font.includes('SF Pro'))) {
      app.fn.ensureSfFontLoaded();
    }
    const align = ['left', 'center', 'right'].includes(s.align) ? s.align : 'center';
    const scale = (Number(s.size) || 100) / 100;
    const weight = Number(s.weight) || 500;
    const gap = (s.gap !== undefined && !isNaN(Number(s.gap))) ? Number(s.gap) : 16;
    const speed = Number(s.speed) || 900;
    const anim = ['smooth', 'slide', 'fade', 'pop', 'none'].includes(s.anim) ? s.anim : 'slide';

    tv.style.setProperty('--tvk-font', font);
    tv.style.setProperty('--tvk-scale', String(scale));
    tv.style.setProperty('--tvk-weight', String(weight));
    tv.style.setProperty('--tvk-gap', `${gap}px`);
    tv.style.setProperty('--tvk-speed', `${speed}ms`);
    tv.setAttribute('data-tvk-anim', anim);
    tv.setAttribute('data-tvk-align', align);

    const tvkVisOn = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
    tv.classList.toggle('no-tvk-visualizer', !tvkVisOn);
    const tvkVisLyricsOn = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
    tv.classList.toggle('tvk-show-lyrics-visualizer', tvkVisLyricsOn);
    const visOpacity = parseInt(localStorage.getItem('ailu_tvk_visualizer_opacity') || '85', 10);
    tv.style.setProperty('--tvk-vis-opacity', (Math.max(10, Math.min(100, visOpacity)) / 100).toFixed(2));
    const bgBlur = parseInt(localStorage.getItem('ailu_tvk_bg_blur') || '22', 10);
    tv.style.setProperty('--tvk-bg-blur', `${Math.max(0, Math.min(60, bgBlur))}px`);
    tv.classList.toggle('no-bg-blur', bgBlur <= 1);
    syncTvkAmbientBg();
    if (typeof app.fn.layoutLyricsCascade === 'function' && app.vars.state.isTvKaraokeOpen) {
      app.fn.layoutLyricsCascade(app.vars.state.lastActiveLyricIdx, true);
    }
  }

function syncTvkUI() {
    const s = getTvk();
    const selFont = document.getElementById('tvk-font');
    const sliderSize = document.getElementById('tvk-size');
    const sliderWeight = document.getElementById('tvk-weight');
    const sliderGap = document.getElementById('tvk-gap');
    const selAnim = document.getElementById('tvk-anim');
    const sliderSpeed = document.getElementById('tvk-speed');

    const valSize = document.getElementById('val-tvk-size');
    const valWeight = document.getElementById('val-tvk-weight');
    const valGap = document.getElementById('val-tvk-gap');
    const valSpeed = document.getElementById('val-tvk-speed');

    const fontVal = s.font || 'Google Sans';
    if (selFont) {
      selFont.value = fontVal;
    }
    const fontLabel = document.getElementById('tvk-font-label');
    const fontMenu = document.getElementById('tvk-font-menu');
    if (fontMenu) {
      const options = fontMenu.querySelectorAll('.m3-dropdown-option');
      let matched = false;
      options.forEach(opt => {
        const isMatch = opt.dataset.value === fontVal;
        opt.classList.toggle('selected', isMatch);
        if (isMatch) {
          if (fontLabel) fontLabel.textContent = opt.textContent;
          matched = true;
        }
      });
      if (!matched && fontLabel) fontLabel.textContent = fontVal;
    }

    const alignGroup = document.getElementById('tvk-align-group');
    if (alignGroup) {
      alignGroup.querySelectorAll('.tvk-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === s.align);
      });
    }

    const animGroup = document.getElementById('tvk-anim-group');
    if (animGroup) {
      animGroup.querySelectorAll('.tvk-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === s.anim);
      });
    }
    if (selAnim) selAnim.value = s.anim;

    if (sliderSize) { sliderSize.value = s.size; updateRangeProg(sliderSize); }
    if (sliderWeight) { sliderWeight.value = s.weight; updateRangeProg(sliderWeight); }
    if (sliderGap) { sliderGap.value = s.gap; updateRangeProg(sliderGap); }
    if (sliderSpeed) { sliderSpeed.value = s.speed; updateRangeProg(sliderSpeed); }

    if (valSize) valSize.textContent = `${s.size}%`;
    if (valWeight) valWeight.textContent = `${s.weight}`;
    if (valGap) valGap.textContent = `${s.gap}px`;
    if (valSpeed) valSpeed.textContent = `${s.speed}ms`;
    const sliderViscosity = document.getElementById('tvk-viscosity');
    const valViscosity = document.getElementById('val-tvk-viscosity');
    const viscVal = s.viscosity || 1450;
    if (sliderViscosity) { sliderViscosity.value = viscVal; updateRangeProg(sliderViscosity); }
    if (valViscosity) valViscosity.textContent = `${(viscVal / 1000).toFixed(2)}s`;

    const tvkVisOn = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
    const btnTvkVis = document.getElementById('btn-tvk-visualizer');
    if (btnTvkVis) btnTvkVis.classList.toggle('active', tvkVisOn);
    const btnTvkVisSetting = document.getElementById('btn-tvk-visualizer-setting');
    if (btnTvkVisSetting) btnTvkVisSetting.classList.toggle('active', tvkVisOn);

    const tvkVisLyricsOn = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
    const btnTvkVisLyrics = document.getElementById('btn-tvk-visualizer-lyrics');
    if (btnTvkVisLyrics) btnTvkVisLyrics.classList.toggle('active', tvkVisLyricsOn);
    const btnTvkVisLyricsSetting = document.getElementById('btn-tvk-visualizer-lyrics-setting');
    if (btnTvkVisLyricsSetting) btnTvkVisLyricsSetting.classList.toggle('active', tvkVisLyricsOn);

    const tvkVizStyleDropEl = document.getElementById('tvk-viz-style-dropdown');
    if (tvkVizStyleDropEl) tvkVizStyleDropEl.value = app.fn.getVizStyle();

    const visOpacity = parseInt(localStorage.getItem('ailu_tvk_visualizer_opacity') || '85', 10);
    const sliderTvkVisOpacity = document.getElementById('tvk-vis-opacity');
    if (sliderTvkVisOpacity) { sliderTvkVisOpacity.value = visOpacity; updateRangeProg(sliderTvkVisOpacity); }
    const valTvkVisOpacity = document.getElementById('val-tvk-vis-opacity');
    if (valTvkVisOpacity) valTvkVisOpacity.textContent = `${visOpacity}%`;

    const sliderTvkVisOpacitySetting = document.getElementById('slider-tvk-vis-opacity-setting');
    if (sliderTvkVisOpacitySetting) { sliderTvkVisOpacitySetting.value = visOpacity; updateRangeProg(sliderTvkVisOpacitySetting); }
    const valTvkVisOpacitySetting = document.getElementById('val-tvk-vis-opacity-setting');
    if (valTvkVisOpacitySetting) valTvkVisOpacitySetting.textContent = `${visOpacity}%`;

    const bgBlur = parseInt(localStorage.getItem('ailu_tvk_bg_blur') || '22', 10);
    const sliderTvkBgBlur = document.getElementById('tvk-bg-blur');
    if (sliderTvkBgBlur) { sliderTvkBgBlur.value = bgBlur; updateRangeProg(sliderTvkBgBlur); }
    const valTvkBgBlur = document.getElementById('val-tvk-bg-blur');
    if (valTvkBgBlur) valTvkBgBlur.textContent = `${bgBlur}px`;

    const sliderTvkBgBlurSetting = document.getElementById('slider-tvk-bg-blur-setting');
    if (sliderTvkBgBlurSetting) { sliderTvkBgBlurSetting.value = bgBlur; updateRangeProg(sliderTvkBgBlurSetting); }
    const valTvkBgBlurSetting = document.getElementById('val-tvk-bg-blur-setting');
    if (valTvkBgBlurSetting) valTvkBgBlurSetting.textContent = `${bgBlur}px`;
  }

function initTvk() {
    if (localStorage.getItem('ailu_tvk_blur_reset_v1') !== '1') {
      localStorage.setItem('ailu_tvk_blur_reset_v1', '1');
      localStorage.setItem('ailu_tvk_bg_blur', '22');
    }

    const btnSettings = document.getElementById('btn-tvk-settings');
    const panel = document.getElementById('tvk-panel');
    const btnReset = document.getElementById('btn-tvk-reset');

    const selFont = document.getElementById('tvk-font');
    const fontDropdown = document.getElementById('tvk-font-dropdown');
    const fontTrigger = document.getElementById('tvk-font-trigger');
    const fontMenu = document.getElementById('tvk-font-menu');

    const alignGroup = document.getElementById('tvk-align-group');
    const animGroup = document.getElementById('tvk-anim-group');

    const sliderSize = document.getElementById('tvk-size');
    const sliderWeight = document.getElementById('tvk-weight');
    const sliderGap = document.getElementById('tvk-gap');
    const selAnim = document.getElementById('tvk-anim');
    const sliderSpeed = document.getElementById('tvk-speed');

    const valSize = document.getElementById('val-tvk-size');
    const valWeight = document.getElementById('val-tvk-weight');
    const valGap = document.getElementById('val-tvk-gap');
    const valSpeed = document.getElementById('val-tvk-speed');

    const allowedTvkFonts = [
      { id: 'Google Sans', label: 'Google Sans' },
      { id: 'SF Pro', label: 'SF Pro' },
      { id: 'System', label: 'System' }
    ];
    if (selFont) {
      selFont.innerHTML = allowedTvkFonts.map(f => `<option value="${f.id}">${f.label}</option>`).join('');
    }
    if (fontMenu) {
      fontMenu.innerHTML = allowedTvkFonts.map(f => `<button class="m3-dropdown-option" data-value="${f.id}" type="button">${f.label}</button>`).join('');
    }

    if (selAnim) {
      const r = selAnim.closest('.tvk-row');
      if (r) r.style.display = 'none';
    }
    if (animGroup) {
      const r = animGroup.closest('.tvk-row');
      if (r) r.style.display = 'none';
    }
    if (sliderSpeed) {
      const r = sliderSpeed.closest('.tvk-row');
      if (r) r.style.display = 'none';
    }
    if (panel && !document.getElementById('tvk-viscosity')) {
      const inner = panel.querySelector('.tvk-panel-inner') || panel;
      const gapRow = sliderGap ? sliderGap.closest('.tvk-row') : null;
      const viscRow = document.createElement('div');
      viscRow.className = 'tvk-row';
      const initVisc = getTvk().viscosity || 1450;
      viscRow.innerHTML = `
        <div class="tvk-row-header">
          <span class="tvk-label" data-i18n>${app.vars.escapeHtml(app.fn.t('Viscosity time'))}</span>
          <span class="tvk-val" id="val-tvk-viscosity">${(initVisc / 1000).toFixed(2)}s</span>
        </div>
        <input type="range" class="pill-range" id="tvk-viscosity" min="600" max="2400" step="50" value="${initVisc}">
      `;
      if (gapRow && gapRow.nextSibling) inner.insertBefore(viscRow, gapRow.nextSibling);
      else inner.appendChild(viscRow);
      if (typeof app.fn.enhanceSliders === 'function') app.fn.enhanceSliders(viscRow);
      const slVisc = viscRow.querySelector('#tvk-viscosity');
      const vlVisc = viscRow.querySelector('#val-tvk-viscosity');
      if (slVisc) {
        const onViscInput = () => {
          const cur = getTvk();
          cur.viscosity = Number(slVisc.value) || 1450;
          saveTvk(cur);
          if (vlVisc) vlVisc.textContent = `${(cur.viscosity / 1000).toFixed(2)}s`;
          updateRangeProg(slVisc);
          applyTvk();
        };
        slVisc.addEventListener('input', onViscInput);
        slVisc.addEventListener('change', onViscInput);
      }
    }

    applyTvk();
    syncTvkUI();
    syncTvkAmbientBg();
    syncTvkAmbientPlayback();

    let tvkCloseTimer = null;
    const openTvkPanel = () => {
      if (tvkCloseTimer) { clearTimeout(tvkCloseTimer); tvkCloseTimer = null; }
      if (panel) panel.classList.add('open');
      if (btnSettings) btnSettings.classList.add('open');
    };
    const closeTvkPanel = () => {
      if (panel) panel.classList.remove('open');
      if (btnSettings) btnSettings.classList.remove('open');
      const fontDropdown = document.getElementById('tvk-font-dropdown');
      if (fontDropdown) fontDropdown.classList.remove('open');
      app.fn.resetTvIdleTimer();
    };
    const scheduleCloseTvkPanel = () => {
      if (tvkCloseTimer) clearTimeout(tvkCloseTimer);
      tvkCloseTimer = setTimeout(() => {
        const fontDropdown = document.getElementById('tvk-font-dropdown');
        if (fontDropdown && fontDropdown.classList.contains('open')) return;
        closeTvkPanel();
      }, 320);
    };

    const topZone = document.getElementById('tvk-top-hover-zone');
    if (topZone) {
      topZone.addEventListener('mouseenter', openTvkPanel);
      topZone.addEventListener('mouseleave', scheduleCloseTvkPanel);
    }
    if (panel) {
      panel.addEventListener('mouseenter', openTvkPanel);
      panel.addEventListener('mouseleave', scheduleCloseTvkPanel);
    }

    if (btnSettings && panel) {
      btnSettings.onclick = (e) => {
        e.stopPropagation();
        const isOpen = panel.classList.contains('open');
        if (!isOpen) {
          openTvkPanel();
        } else {
          closeTvkPanel();
        }
      };
    }

    document.addEventListener('click', (e) => {
      if (!panel || !panel.classList.contains('open')) return;
      if (!panel.contains(e.target) && (!btnSettings || !btnSettings.contains(e.target))) {
        closeTvkPanel();
      }
    });

    if (fontTrigger && fontDropdown) {
      fontTrigger.onclick = (e) => {
        e.stopPropagation();
        fontDropdown.classList.toggle('open');
      };
    }

    if (fontMenu) {
      fontMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = opt.dataset.value;
          if (selFont) selFont.value = val;
          const current = getTvk();
          current.font = val;
          saveTvk(current);
          applyTvk();
          syncTvkUI();
          if (fontDropdown) fontDropdown.classList.remove('open');
          if (panel && !panel.matches(':hover') && (!topZone || !topZone.matches(':hover'))) {
            scheduleCloseTvkPanel();
          }
        });
      });
    }

    if (alignGroup) {
      alignGroup.querySelectorAll('.tvk-pill-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const val = btn.dataset.value;
          const current = getTvk();
          current.align = val;
          saveTvk(current);
          applyTvk();
          syncTvkUI();
        });
      });
    }

    const onTvkInput = () => {
      const current = getTvk();
      const tvk = {
        font: (selFont && selFont.value) || current.font || 'Google Sans',
        align: current.align || 'center',
        size: Number(sliderSize && sliderSize.value) || 100,
        weight: Number(sliderWeight && sliderWeight.value) || 500,
        gap: (sliderGap && sliderGap.value !== undefined) ? Number(sliderGap.value) : 16,
        anim: current.anim || 'slide',
        speed: Number(sliderSpeed && sliderSpeed.value) || 900
      };
      saveTvk(tvk);
      applyTvk();
      if (valSize) valSize.textContent = `${tvk.size}%`;
      if (valWeight) valWeight.textContent = `${tvk.weight}`;
      if (valGap) valGap.textContent = `${tvk.gap}px`;
      if (sliderSize) updateRangeProg(sliderSize);
      if (sliderWeight) updateRangeProg(sliderWeight);
      if (sliderGap) updateRangeProg(sliderGap);
    };

    [sliderSize, sliderWeight, sliderGap].forEach(input => {
      if (!input) return;
      input.addEventListener('input', onTvkInput);
      input.addEventListener('change', onTvkInput);
    });

    if (btnReset) {
      btnReset.onclick = () => {
        saveTvk(TVK_DEFAULTS);
        updateTvkVisualizerSetting(true);
        updateTvkVisualizerLyricsSetting(true);
        updateTvkVisualizerOpacity(85);
        applyTvk();
        syncTvkUI();
      };
    }

    const btnTvkVis = document.getElementById('btn-tvk-visualizer');
    if (btnTvkVis) {
      btnTvkVis.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
        updateTvkVisualizerSetting(!cur);
      });
    }
    const btnTvkVisSetting = document.getElementById('btn-tvk-visualizer-setting');
    if (btnTvkVisSetting) {
      btnTvkVisSetting.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer') !== 'false';
        updateTvkVisualizerSetting(!cur);
      });
    }

    const btnTvkVisLyrics = document.getElementById('btn-tvk-visualizer-lyrics');
    if (btnTvkVisLyrics) {
      btnTvkVisLyrics.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
        updateTvkVisualizerLyricsSetting(!cur);
      });
    }
    const btnTvkVisLyricsSetting = document.getElementById('btn-tvk-visualizer-lyrics-setting');
    if (btnTvkVisLyricsSetting) {
      btnTvkVisLyricsSetting.addEventListener('click', () => {
        const cur = localStorage.getItem('ailu_tvk_visualizer_lyrics') !== 'false';
        updateTvkVisualizerLyricsSetting(!cur);
      });
    }

    const sliderTvkVisOpacity = document.getElementById('tvk-vis-opacity');
    if (sliderTvkVisOpacity) {
      const onOpInput = (e) => {
        updateTvkVisualizerOpacity(e.target.value);
        updateRangeProg(e.target);
      };
      sliderTvkVisOpacity.addEventListener('input', onOpInput);
      sliderTvkVisOpacity.addEventListener('change', onOpInput);
    }
    const sliderTvkVisOpacitySetting = document.getElementById('slider-tvk-vis-opacity-setting');
    if (sliderTvkVisOpacitySetting) {
      const onOpInput = (e) => {
        updateTvkVisualizerOpacity(e.target.value);
        updateRangeProg(e.target);
      };
      sliderTvkVisOpacitySetting.addEventListener('input', onOpInput);
      sliderTvkVisOpacitySetting.addEventListener('change', onOpInput);
    }

    const sliderTvkBgBlur = document.getElementById('tvk-bg-blur');
    const sliderTvkBgBlurSetting = document.getElementById('slider-tvk-bg-blur-setting');
    const valTvkBgBlur = document.getElementById('val-tvk-bg-blur');
    const valTvkBgBlurSetting = document.getElementById('val-tvk-bg-blur-setting');
    const syncTvkBgBlurUI = (v) => {
      if (sliderTvkBgBlur && sliderTvkBgBlur.value !== String(v)) sliderTvkBgBlur.value = v;
      if (sliderTvkBgBlurSetting && sliderTvkBgBlurSetting.value !== String(v)) sliderTvkBgBlurSetting.value = v;
      if (sliderTvkBgBlur) updateRangeProg(sliderTvkBgBlur);
      if (sliderTvkBgBlurSetting) updateRangeProg(sliderTvkBgBlurSetting);
      if (valTvkBgBlur) valTvkBgBlur.textContent = `${v}px`;
      if (valTvkBgBlurSetting) valTvkBgBlurSetting.textContent = `${v}px`;
    };
    let tvkBlurDebounceTimer = null;
    const updateTvkBgBlur = (v, immediate = false) => {
      const val = Math.max(0, Math.min(60, parseInt(v, 10) || 0));
      localStorage.setItem('ailu_tvk_bg_blur', String(val));
      syncTvkBgBlurUI(val);
      applyTvk();
      if (immediate) {
        if (tvkBlurDebounceTimer) clearTimeout(tvkBlurDebounceTimer);
        syncTvkAmbientBg(true);
      } else {
        if (tvkBlurDebounceTimer) clearTimeout(tvkBlurDebounceTimer);
        tvkBlurDebounceTimer = setTimeout(() => {
          syncTvkAmbientBg(true);
        }, 40);
      }
    };
    syncTvkBgBlurUI(parseInt(localStorage.getItem('ailu_tvk_bg_blur') || '22', 10));
    [sliderTvkBgBlur, sliderTvkBgBlurSetting].forEach(s => {
      if (!s) return;
      s.addEventListener('input', (e) => updateTvkBgBlur(e.target.value, false));
      s.addEventListener('change', (e) => updateTvkBgBlur(e.target.value, true));
    });

    const sliderVizSmooth = document.getElementById('slider-viz-smooth');
    const valVizSmooth = document.getElementById('val-viz-smooth');
    const sliderBarVizSmooth = document.getElementById('slider-bar-viz-smooth');
    const valBarVizSmooth = document.getElementById('val-bar-viz-smooth');
    const initialVizSmooth = localStorage.getItem('ailu_viz_smooth') || '55';
    function syncSmooth(v) {
      if (sliderVizSmooth) sliderVizSmooth.value = v;
      if (valVizSmooth) valVizSmooth.textContent = `${v}%`;
      if (sliderBarVizSmooth) sliderBarVizSmooth.value = v;
      if (valBarVizSmooth) valBarVizSmooth.textContent = `${v}%`;
    }
    syncSmooth(initialVizSmooth);
    const onSmoothInput = (e) => {
      const v = e.target.value;
      localStorage.setItem('ailu_viz_smooth', v);
      syncSmooth(v);
    };
    if (sliderVizSmooth) {
      sliderVizSmooth.addEventListener('input', onSmoothInput);
      sliderVizSmooth.addEventListener('change', onSmoothInput);
    }
    if (sliderBarVizSmooth) {
      sliderBarVizSmooth.addEventListener('input', onSmoothInput);
      sliderBarVizSmooth.addEventListener('change', onSmoothInput);
    }

    const sliderVizSens = document.getElementById('slider-viz-sens');
    const valVizSens = document.getElementById('val-viz-sens');
    const sliderBarVizSens = document.getElementById('slider-bar-viz-sens');
    const valBarVizSens = document.getElementById('val-bar-viz-sens');
    const initialVizSens = localStorage.getItem('ailu_viz_sens') || '100';
    function syncSens(v) {
      if (sliderVizSens) sliderVizSens.value = v;
      if (valVizSens) valVizSens.textContent = `${v}%`;
      if (sliderBarVizSens) sliderBarVizSens.value = v;
      if (valBarVizSens) valBarVizSens.textContent = `${v}%`;
    }
    syncSens(initialVizSens);
    const onSensInput = (e) => {
      const v = e.target.value;
      localStorage.setItem('ailu_viz_sens', v);
      syncSens(v);
    };
    if (sliderVizSens) {
      sliderVizSens.addEventListener('input', onSensInput);
      sliderVizSens.addEventListener('change', onSensInput);
    }
    if (sliderBarVizSens) {
      sliderBarVizSens.addEventListener('input', onSensInput);
      sliderBarVizSens.addEventListener('change', onSensInput);
    }

    if (btnReset) {
      btnReset.addEventListener('click', () => {
        saveTvk(TVK_DEFAULTS);
        updateTvkVisualizerSetting(true);
        updateTvkVisualizerLyricsSetting(true);
        updateTvkVisualizerOpacity(85);
        applyTvk();
        syncTvkUI();
      });
    }
  }

export function register() {
  app.fn.syncTvLayout = syncTvLayout;
  app.fn.getCoverBaseColor = getCoverBaseColor;
  app.fn.syncTvkAmbientBg = syncTvkAmbientBg;
  app.fn.updateTvkLyricsStatus = updateTvkLyricsStatus;
  app.fn.updateTvKaraokeMeta = updateTvKaraokeMeta;
  app.fn.openTvKaraoke = openTvKaraoke;
  app.fn.closeTvKaraoke = closeTvKaraoke;
  app.fn.setupSeekOrSkipButton = setupSeekOrSkipButton;
  app.fn.getTvk = getTvk;
  app.fn.updateTvkVisualizerSetting = updateTvkVisualizerSetting;
  app.fn.updateTvkVisualizerLyricsSetting = updateTvkVisualizerLyricsSetting;
  app.fn.updateTvkVisualizerOpacity = updateTvkVisualizerOpacity;
  app.fn.updateRangeProg = updateRangeProg;
  app.fn.initTvk = initTvk;
}

export async function init() {
activeTvkAmbientCover = '';
let activeTvkBlurVal = -1;
tvkPaletteCache = new Map();
const tvkBakedCoverCache = new Map();
[tvkPaletteCache].forEach(m => {
    const origSet = m.set.bind(m);
    m.set = function(k, v) {
      const res = origSet(k, v);
      app.fn.boundMap(m, 30);
      return res;
    };
  });
tvkBaseColorCache = new Map();
document.addEventListener('visibilitychange', syncTvkAmbientPlayback);
window.updateTvkLyricsStatus = updateTvkLyricsStatus;
window.updateTvkTitleMarquee = updateTvkTitleMarquee;
lastTvMetaTrackKey = '';
tvkOutputInterval = null;
window.openTvKaraoke = openTvKaraoke;
window.closeTvKaraoke = closeTvKaraoke;
if (app.vars.el.btnTvKaraoke) {
    app.vars.el.btnTvKaraoke.addEventListener('click', openTvKaraoke);
  }
if (app.vars.el.tvKaraokeClose) {
    app.vars.el.tvKaraokeClose.addEventListener('click', closeTvKaraoke);
  }
const btnPlaybarKaraoke = app.vars.el.btnPlaybarKaraoke || document.getElementById('btn-playbar-karaoke');
if (btnPlaybarKaraoke) {
    btnPlaybarKaraoke.addEventListener('click', () => {
      if (app.vars.state.isTvKaraokeOpen) {
        closeTvKaraoke();
      } else {
        openTvKaraoke();
      }
    });
  }
if (app.vars.el.tvKaraoke) {
    app.vars.el.tvKaraoke.addEventListener('mousemove', app.fn.resetTvIdleTimer);
  }
const btnTvkCoverMode = document.getElementById('btn-tvk-cover-mode');
if (btnTvkCoverMode && app.vars.el.tvKaraoke) {
    const applyCoverMode = () => {
      const on = localStorage.getItem('ailu_tvk_cover_mode') === '1';
      app.vars.el.tvKaraoke.classList.toggle('tv-cover-mode', on);
      btnTvkCoverMode.classList.toggle('active', on);
    };
    applyCoverMode();
    btnTvkCoverMode.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = localStorage.getItem('ailu_tvk_cover_mode') !== '1';
      localStorage.setItem('ailu_tvk_cover_mode', on ? '1' : '0');
      applyCoverMode();
      app.fn.resetTvIdleTimer();
    });
  }
const btnTvkShuffle = document.getElementById('btn-tvk-shuffle');
const btnTvkPrev = document.getElementById('btn-tvk-prev');
const btnTvkPlay = document.getElementById('btn-tvk-play');
const btnTvkNext = document.getElementById('btn-tvk-next');
const btnTvkRepeat = document.getElementById('btn-tvk-repeat');
if (btnTvkShuffle && app.vars.el.btnShuffle) {
    btnTvkShuffle.addEventListener('click', () => app.vars.el.btnShuffle.click());
    btnTvkShuffle.classList.toggle('active', app.vars.el.btnShuffle.classList.contains('active'));
    const obsShuffle = new MutationObserver(() => {
      btnTvkShuffle.classList.toggle('active', app.vars.el.btnShuffle.classList.contains('active'));
    });
    obsShuffle.observe(app.vars.el.btnShuffle, { attributes: true, attributeFilter: ['class'] });
  }
if (btnTvkPrev) setupSeekOrSkipButton(btnTvkPrev, app.fn.playPrev, -5);
if (btnTvkNext) setupSeekOrSkipButton(btnTvkNext, app.fn.playNext, 5);
if (btnTvkPlay) btnTvkPlay.addEventListener('click', () => app.fn.togglePlayPause());
if (btnTvkRepeat && app.vars.el.btnRepeat) {
    btnTvkRepeat.addEventListener('click', () => app.vars.el.btnRepeat.click());
    btnTvkRepeat.classList.toggle('active', app.vars.el.btnRepeat.classList.contains('active'));
    const obsRepeat = new MutationObserver(() => {
      btnTvkRepeat.classList.toggle('active', app.vars.el.btnRepeat.classList.contains('active'));
    });
    obsRepeat.observe(app.vars.el.btnRepeat, { attributes: true, attributeFilter: ['class'] });
  }
const tvkSeekSlider = app.vars.el.tvkSeekSlider || document.getElementById('tvk-seek-slider');
const tvkTimeCur = app.vars.el.tvkTimeCurrent || document.getElementById('tvk-time-current');
if (tvkSeekSlider) {
    const onTvkSeekInput = () => {
      const dur = app.fn.getReliableTrackDuration();
      const frac = Math.max(0, Math.min(1, Number(tvkSeekSlider.value) / 1000));
      const targetTime = frac * dur;
      if (tvkTimeCur) tvkTimeCur.textContent = app.fn.formatDuration(targetTime);
      if (app.vars.el.timeCurrent) app.vars.el.timeCurrent.textContent = app.fn.formatDuration(targetTime);
      if (app.vars.el.nativeAudio && Number.isFinite(targetTime) && dur > 0) {
        app.vars.el.nativeAudio.currentTime = targetTime;
        app.fn.updateMediaPositionState();
      }
    };
    tvkSeekSlider.addEventListener('pointerdown', () => { app.vars.isDraggingTvkSeek = true; });
    tvkSeekSlider.addEventListener('input', onTvkSeekInput);
    const stopTvkSeek = () => { app.vars.isDraggingTvkSeek = false; };
    tvkSeekSlider.addEventListener('pointerup', stopTvkSeek);
    tvkSeekSlider.addEventListener('change', stopTvkSeek);
  }
if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
    navigator.mediaDevices.addEventListener('devicechange', () => {
      updateTvkOutput();
    });
  }
TVK_DEFAULTS = {
    font: 'Google Sans',
    align: 'center',
    size: 100,
    weight: 500,
    gap: 16,
    anim: 'slide',
    speed: 900,
    viscosity: 1450
  };
TVK_FONTS = {
    'Google Sans': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    'google-sans': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif": "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    'SF Pro': app.vars.SF_FONT_STACK,
    'sf': app.vars.SF_FONT_STACK,
    [app.vars.SF_FONT_STACK]: app.vars.SF_FONT_STACK,
    'System': 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'system': 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'inherit': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif",
    'default': "'Google Sans', 'Google Sans Text', system-ui, -apple-system, sans-serif"
  };
if (app.vars.el.btnAddCustomLyrics) app.vars.el.btnAddCustomLyrics.addEventListener('click', app.fn.openCustomLyricsEditor);
if (app.vars.el.btnTvkEditLyrics) app.vars.el.btnTvkEditLyrics.addEventListener('click', app.fn.openCustomLyricsEditor);
if (app.vars.el.btnCloseCustomLyrics) app.vars.el.btnCloseCustomLyrics.addEventListener('click', app.fn.closeCustomLyricsEditor);
if (app.vars.el.btnCancelCustomLyrics) app.vars.el.btnCancelCustomLyrics.addEventListener('click', app.fn.closeCustomLyricsEditor);
if (app.vars.el.btnSaveCustomLyrics) app.vars.el.btnSaveCustomLyrics.addEventListener('click', app.fn.saveCustomLyrics);
if (app.vars.el.customLyricsModal) {
    app.vars.el.customLyricsModal.addEventListener('click', (e) => {
      if (e.target === app.vars.el.customLyricsModal) app.fn.closeCustomLyricsEditor();
    });
  }
app.vars.syncState = {
    active: false,
    canTap: false,
    track: null,
    lines: [],
    currentIndex: 0
  };
if (app.vars.el.btnSyncLyrics) app.vars.el.btnSyncLyrics.addEventListener('click', app.fn.openSyncMode);
if (app.vars.el.btnTvkSyncLyrics) app.vars.el.btnTvkSyncLyrics.addEventListener('click', app.fn.openSyncMode);
if (app.vars.el.btnRestartSync) app.vars.el.btnRestartSync.addEventListener('click', app.fn.restartSync);
if (app.vars.el.btnSaveSync) app.vars.el.btnSaveSync.addEventListener('click', app.fn.saveSyncAndExit);
if (app.vars.el.btnCancelSync) app.vars.el.btnCancelSync.addEventListener('click', app.fn.closeSyncMode);
if (app.vars.el.syncModeOverlay) {
    app.vars.el.syncModeOverlay.addEventListener('click', (e) => {
      if (e.target === app.vars.el.syncModeOverlay) app.fn.closeSyncMode();
    });
  }
app.vars.isPauseFading = false;
app.vars.frozenCurTime = 0;
app.vars.smoothFadeToken = 0;
app.vars.isAppClosing = false;
window.addEventListener('beforeunload', () => {
    app.vars.isAppClosing = true;
    app.fn.saveLastPlaybackState();
  });
window.pauseSmooth = app.fn.pauseSmooth;
window.playSmooth = app.fn.playSmooth;
setTimeout(() => {
    const prewarmAudioGraph = () => {
      if (app.vars.audioEngine && app.vars.audioEngine.graphInitialized) return;
      if (app.vars.el && app.vars.el.nativeAudio) {
        try { app.fn.initAudioContext(); } catch (_) {}
      }
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(prewarmAudioGraph, { timeout: 1500 });
    } else {
      prewarmAudioGraph();
    }
  }, 1200);
window.addEventListener('keydown', (e) => {
    if (e.code === 'MediaPlayPause' || e.key === 'MediaPlayPause') {
      e.preventDefault();
      e.stopImmediatePropagation();
      app.fn.togglePlayPause();
      return;
    }
    if (e.code === 'MediaTrackNext' || e.key === 'MediaTrackNext') {
      e.preventDefault();
      e.stopImmediatePropagation();
      app.fn.playNext();
      return;
    }
    if (e.code === 'MediaTrackPrevious' || e.key === 'MediaTrackPrevious') {
      e.preventDefault();
      e.stopImmediatePropagation();
      app.fn.playPrev();
      return;
    }
    if (e.code === 'MediaStop' || e.key === 'MediaStop') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (app.vars.state.isPlaying) app.fn.pauseSmooth();
      return;
    }

    const isMod = e.ctrlKey || e.metaKey;
    if (isMod && (e.shiftKey || e.altKey)) {
      if (e.code === 'Space') {
        e.preventDefault();
        e.stopImmediatePropagation();
        app.fn.togglePlayPause();
        return;
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopImmediatePropagation();
        app.fn.playNext();
        return;
      }
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        e.stopImmediatePropagation();
        app.fn.playPrev();
        return;
      }
      if (e.code === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
        if (audio) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
        return;
      }
      if (e.code === 'ArrowDown') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const audio = (app.vars.state.secondaryAudio && !app.vars.state.secondaryAudio.paused) ? app.vars.state.secondaryAudio : app.vars.el.nativeAudio;
        if (audio) audio.currentTime = Math.max(0, audio.currentTime - 5);
        return;
      }
    }

    if (!app.fn.runKeyboardShortcut(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const active = document.activeElement;
    if (active && (active.tagName === 'BUTTON' || active.classList.contains('track-row')) && typeof active.blur === 'function') active.blur();
  }, true);
  initTvk();
}
