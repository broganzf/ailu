import { app } from '../../runtime/app-context.js';

// Module-private state
let _lastLikedTintKey;
let _likedBaseCanvas;
let _likedBaseData;
let _likedBaseImg;
let _likedTintDebounceTimer;
let activeCoverBgUrl;
let coverBgBakedCache;
let coverBgIdx;
let fxItems;
let lastEffectiveMode;
let meshCoverColors;

function resolveCssColor(colorStr, fallback = '#B69DF8') {
    if (!colorStr) return fallback;
    const str = String(colorStr).trim();
    if (str.startsWith('#') || str.startsWith('rgb(') || str.startsWith('rgba(')) return str;
    try {
      if (!app.vars._tempColorCanvas) {
        app.vars._tempColorCanvas = document.createElement('canvas');
        app.vars._tempColorCanvas.width = 1;
        app.vars._tempColorCanvas.height = 1;
        app.vars._tempColorCtx = app.vars._tempColorCanvas.getContext('2d');
      }
      app.vars._tempColorCtx.fillStyle = fallback;
      app.vars._tempColorCtx.fillStyle = str;
      return app.vars._tempColorCtx.fillStyle || fallback;
    } catch (_) {
      return fallback;
    }
  }

let _refreshColorsRaf = 0;

function refreshCachedThemeColors() {
    const rootInline = document.documentElement.style;
    const rawPri = rootInline.getPropertyValue('--md-sys-color-primary').trim() || app.vars.state.themeAccent || '';
    const rawDim = rootInline.getPropertyValue('--md-sys-color-on-surface-solid').trim() || '';
    const rawSurf = rootInline.getPropertyValue('--md-sys-color-surface-container-highest-solid').trim() || '';

    if (rawPri && rawDim && rawSurf) {
      app.vars.cachedPrimaryColor = resolveCssColor(rawPri, '#B69DF8');
      app.vars.cachedDimColor = resolveCssColor(rawDim, '#E6E0E9');
      app.vars.cachedSurfaceColor = resolveCssColor(rawSurf, '#222226');
      app.vars.hasDrawnPausedFrame = false;
      return;
    }

    // Defer getComputedStyle() fallback to the next animation frame so theme updates
    // never force a synchronous full-document style recalculation during boot or track switches.
    app.vars.cachedPrimaryColor = resolveCssColor(rawPri || app.vars.state.themeAccent, '#B69DF8');
    app.vars.cachedDimColor = resolveCssColor(rawDim, '#E6E0E9');
    app.vars.cachedSurfaceColor = resolveCssColor(rawSurf, '#222226');
    app.vars.hasDrawnPausedFrame = false;
    if (_refreshColorsRaf) return;
    _refreshColorsRaf = requestAnimationFrame(() => {
      _refreshColorsRaf = 0;
      const btn = document.getElementById('btn-play-pause');
      const btnBg = btn ? getComputedStyle(btn).backgroundColor : '';
      const bodyStyle = getComputedStyle(document.body);
      const rootStyle = getComputedStyle(document.documentElement);
      const p = (btnBg && btnBg !== 'rgba(0, 0, 0, 0)' && btnBg !== 'transparent')
        ? btnBg
        : (bodyStyle.getPropertyValue('--md-sys-color-primary').trim() || rootStyle.getPropertyValue('--md-sys-color-primary').trim() || app.vars.state.themeAccent || '#B69DF8');
      const d = bodyStyle.getPropertyValue('--md-sys-color-on-surface-solid').trim() || rootStyle.getPropertyValue('--md-sys-color-on-surface-solid').trim() || '#E6E0E9';
      const s = bodyStyle.getPropertyValue('--md-sys-color-surface-container-highest-solid').trim() || rootStyle.getPropertyValue('--md-sys-color-surface-container-highest-solid').trim() || '#222226';
      app.vars.cachedPrimaryColor = resolveCssColor(p, '#B69DF8');
      app.vars.cachedDimColor = resolveCssColor(d, '#E6E0E9');
      app.vars.cachedSurfaceColor = resolveCssColor(s, '#222226');
      app.vars.hasDrawnPausedFrame = false;
    });
  }

function boundMap(map, maxSize = 30) {
    if (!map) return;
    if (map instanceof Map) {
      while (map.size > maxSize) {
        const firstKey = map.keys().next().value;
        map.delete(firstKey);
      }
    } else if (typeof map === 'object') {
      const keys = Object.keys(map);
      if (keys.length > maxSize) {
        for (let i = 0; i < keys.length - maxSize; i++) {
          delete map[keys[i]];
        }
      }
    }
  }

let _coverAnalyzeCanvas = null;
let _coverAnalyzeCtx = null;

function analyzeCover(imgSrc) {
    return new Promise((resolve) => {
      if (!imgSrc) {
        return resolve({ accent: '#6750A4', accent2: '#9A82DB', luminance: 0.2, saturation: 0.5 });
      }
      if (app.vars.coverAnalysisCache.has(imgSrc)) {
        const cached = app.vars.coverAnalysisCache.get(imgSrc);
        app.vars.coverAnalysisCache.delete(imgSrc);
        app.vars.coverAnalysisCache.set(imgSrc, cached);
        return resolve(cached);
      }

      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        try {
          if (!_coverAnalyzeCanvas) {
            _coverAnalyzeCanvas = document.createElement('canvas');
            _coverAnalyzeCanvas.width = 48;
            _coverAnalyzeCanvas.height = 48;
            _coverAnalyzeCtx = _coverAnalyzeCanvas.getContext('2d', { willReadFrequently: true });
          }
          const ctx = _coverAnalyzeCtx;
          ctx.clearRect(0, 0, 48, 48);
          ctx.drawImage(img, 0, 0, 48, 48);
          const data = ctx.getImageData(0, 0, 48, 48).data;

          let totalLuminance = 0;
          let nonGraySatSum = 0;
          let nonGraySatCount = 0;

          const bins = Array.from({ length: 24 }, (_, i) => ({
            idx: i,
            centerHue: (i + 0.5) * 15,
            weight: 0,
            rSum: 0,
            gSum: 0,
            bSum: 0,
            count: 0
          }));

          let fallbackR = 0, fallbackG = 0, fallbackB = 0;
          const totalPixels = data.length / 4;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            fallbackR += r;
            fallbackG += g;
            fallbackB += b;

            const rN = r / 255;
            const gN = g / 255;
            const bN = b / 255;

            const lum = 0.2126 * rN + 0.7152 * gN + 0.0722 * bN;
            totalLuminance += lum;

            const max = Math.max(rN, gN, bN);
            const min = Math.min(rN, gN, bN);
            const d = max - min;
            const l = (max + min) / 2;
            const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

            if (s >= 0.15) {
              nonGraySatSum += s;
              nonGraySatCount++;

              if (l >= 0.10 && l <= 0.90) {
                let hDeg = 0;
                if (d > 0) {
                  if (max === rN) {
                    hDeg = ((gN - bN) / d + (gN < bN ? 6 : 0)) * 60;
                  } else if (max === gN) {
                    hDeg = ((bN - rN) / d + 2) * 60;
                  } else {
                    hDeg = ((rN - gN) / d + 4) * 60;
                  }
                }
                const binIdx = Math.min(23, Math.max(0, Math.floor(hDeg / 15)));
                const bin = bins[binIdx];
                bin.weight += s;
                bin.rSum += r;
                bin.gSum += g;
                bin.bSum += b;
                bin.count++;
              }
            }
          }

          const meanLuminance = totalLuminance / totalPixels;
          const meanSaturation = nonGraySatCount > 0 ? (nonGraySatSum / nonGraySatCount) : 0;

          let bestBin = null;
          for (let i = 0; i < 24; i++) {
            if (bins[i].count > 0) {
              if (!bestBin || bins[i].weight > bestBin.weight) {
                bestBin = bins[i];
              }
            }
          }

          let accentHex = '';
          let accentR = 0, accentG = 0, accentB = 0;

          if (bestBin && bestBin.count > 0) {
            accentR = Math.round(bestBin.rSum / bestBin.count);
            accentG = Math.round(bestBin.gSum / bestBin.count);
            accentB = Math.round(bestBin.bSum / bestBin.count);
            accentHex = '#' + [accentR, accentG, accentB].map(x => x.toString(16).padStart(2, '0')).join('');
          } else {
            accentR = Math.round(fallbackR / totalPixels);
            accentG = Math.round(fallbackG / totalPixels);
            accentB = Math.round(fallbackB / totalPixels);
            accentHex = '#' + [accentR, accentG, accentB].map(x => x.toString(16).padStart(2, '0')).join('');
          }

          let bestBin2 = null;
          if (bestBin) {
            for (let i = 0; i < 24; i++) {
              if (bins[i].count > 0 && i !== bestBin.idx) {
                const diff = Math.abs(bins[i].centerHue - bestBin.centerHue);
                const dist = Math.min(diff, 360 - diff);
                if (dist >= 60) {
                  if (!bestBin2 || bins[i].weight > bestBin2.weight) {
                    bestBin2 = bins[i];
                  }
                }
              }
            }
          }

          let accent2Hex = '';
          if (bestBin2 && bestBin2.count > 0) {
            const r2 = Math.round(bestBin2.rSum / bestBin2.count);
            const g2 = Math.round(bestBin2.gSum / bestBin2.count);
            const b2 = Math.round(bestBin2.bSum / bestBin2.count);
            accent2Hex = '#' + [r2, g2, b2].map(x => x.toString(16).padStart(2, '0')).join('');
          } else {
            const hslAcc = rgbToHsl(accentR, accentG, accentB);
            const h2 = (hslAcc.h + 40) % 360;
            accent2Hex = hslToHex(h2, hslAcc.s, hslAcc.l);
          }

          const result = {
            accent: accentHex,
            accent2: accent2Hex,
            luminance: meanLuminance,
            saturation: meanSaturation
          };

          app.vars.coverAnalysisCache.set(imgSrc, result);
          boundMap(app.vars.coverAnalysisCache, 30);
          resolve(result);
        } catch (err) {
          resolve({ accent: '#6750A4', accent2: '#9A82DB', luminance: 0.2, saturation: 0.5 });
        }
      };
      img.onerror = () => {
        resolve({ accent: '#6750A4', accent2: '#9A82DB', luminance: 0.2, saturation: 0.5 });
      };
      img.src = imgSrc;
    });
  }

function mixHex(a, b, t) {
    const c1 = hexToRgb(a);
    const c2 = hexToRgb(b);
    const r = Math.round(c1.r + (c2.r - c1.r) * t);
    const g = Math.round(c1.g + (c2.g - c1.g) * t);
    const bl = Math.round(c1.b + (c2.b - c1.b) * t);
    return '#' + [r, g, bl].map(x => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('');
  }

function colorToHex(c) {
    if (!c) return '#9E9E9E';
    if (typeof c === 'string' && c.startsWith('#')) return c;
    const match = typeof c === 'string' && c.match(/rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
    if (match) {
      const r = parseInt(match[1], 10);
      const g = parseInt(match[2], 10);
      const b = parseInt(match[3], 10);
      return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('');
    }
    return c;
  }

async function refreshMeshCover() {
    if (!getAdv('mesh_cover_color', false) || !app.vars.state.currentTrack) {
      meshCoverColors = null;
      return;
    }
    const trackBefore = app.vars.state.currentTrack;
    const thumbUrl = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(app.vars.state.currentTrack) : app.vars.state.currentTrack.thumbnail) || '';
    if (!thumbUrl) {
      meshCoverColors = null;
      app.vars.lastMeshKey = '';
      if (app.vars.lastMeshArgs) updateMeshGradient(...app.vars.lastMeshArgs);
      return;
    }
    try {
      const [a, b] = await app.fn.getCoverDominantColors(thumbUrl);
      const currentUrl = (app.vars.state.currentTrack && (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(app.vars.state.currentTrack) : app.vars.state.currentTrack.thumbnail)) || '';
      if (!app.vars.state.currentTrack || (app.vars.state.currentTrack !== trackBefore && app.vars.state.currentTrack.id !== trackBefore?.id) || currentUrl !== thumbUrl) return;
      meshCoverColors = [colorToHex(a), colorToHex(b || a)];
      app.vars.lastMeshKey = '';
      if (app.vars.lastMeshArgs) updateMeshGradient(...app.vars.lastMeshArgs);
    } catch (_) {}
  }

function setCoverBg(url) {
    const enabled = getAdv('cover_bg', false);
    const layers = document.querySelectorAll('#cover-bg .cover-bg-layer');
    if (!enabled || !url) {
      activeCoverBgUrl = '';
      document.body.classList.remove('cover-bg-on');
      layers.forEach(l => l.classList.remove('on'));
      return;
    }

    if (activeCoverBgUrl === url && document.body.classList.contains('cover-bg-on')) return;
    activeCoverBgUrl = url;
    document.body.classList.add('cover-bg-on');

    const applyBakedUrl = (texUrl) => {
      if (activeCoverBgUrl !== url || layers.length < 2) return;
      const nextIdx = 1 - coverBgIdx;
      const nextLayer = layers[nextIdx];
      const prevLayer = layers[coverBgIdx];
      if (!nextLayer.querySelector('.cover-bg-blob')) {
        nextLayer.innerHTML = '<div class="cover-bg-blob b1"></div><div class="cover-bg-blob b2"></div><div class="cover-bg-blob b3"></div><div class="cover-bg-blob b4"></div>';
      }
      const cssUrl = `url(${JSON.stringify(texUrl)})`;
      nextLayer.style.backgroundImage = 'none';
      nextLayer.querySelectorAll('.cover-bg-blob').forEach(b => { b.style.backgroundImage = cssUrl; });
      nextLayer.classList.add('on');
      prevLayer.classList.remove('on');
      coverBgIdx = nextIdx;
    };

    if (coverBgBakedCache.has(url)) {
      applyBakedUrl(coverBgBakedCache.get(url));
      return;
    }

    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      if (activeCoverBgUrl !== url) return;
      let baked = url;
      try {
        const c = document.createElement('canvas');
        c.width = 96;
        c.height = 96;
        const ctx = c.getContext('2d');
        ctx.filter = 'blur(4px) saturate(1.25)';
        ctx.drawImage(img, -6, -6, 108, 108);
        baked = c.toDataURL('image/jpeg', 0.82);
        coverBgBakedCache.set(url, baked);
        if (coverBgBakedCache.size > 30) coverBgBakedCache.delete(coverBgBakedCache.keys().next().value);
      } catch (_) {}
      applyBakedUrl(baked);
    };
    img.onerror = () => {
      if (img.crossOrigin) { img.crossOrigin = null; img.src = url; }
    };
    img.src = url;
  }

function updateActiveCoverBg() {
    const enabled = getAdv('cover_bg', false);
    if (!enabled) {
      setCoverBg('');
      return;
    }
    const view = (typeof app.vars.state !== 'undefined' && app.vars.state.currentView) ? app.vars.state.currentView : '';
    let coverUrl = '';

    if (view === 'playlist-detail') {
      const pl = app.vars.state.currentPlaylist || (app.vars.state.playlists && app.vars.state.playlists.find(p => p.id === app.vars.state.currentPlaylistId));
      if (pl) {
        coverUrl = pl.cover || (pl.tracks && pl.tracks[0] && (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(pl.tracks[0]) : (pl.tracks[0].thumbnail || pl.tracks[0].cover))) || '';
      }
    } else if (view === 'album') {
      const album = app.vars.state.currentAlbum;
      if (album) {
        coverUrl = album.cover || album.thumbnail || (album.gridCovers && album.gridCovers[0]) || '';
      }
    } else if (view === 'artist') {
      const heroImg = app.vars.el.artistHeroImg || document.getElementById('artist-hero-img');
      const heroSrc = heroImg && heroImg.src ? heroImg.src : '';
      const artistData = app.vars.state.currentArtistData;
      coverUrl = (artistData && (artistData.banner || artistData.avatar)) || heroSrc || '';
    }

    if (!coverUrl && app.vars.state.currentTrack) {
      coverUrl = (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(app.vars.state.currentTrack) : '') || app.vars.state.currentTrack.thumbnail || app.vars.state.currentTrack.cover || '';
    }

    setCoverBg(coverUrl);
  }

function registerFx(el, kind, viewEl) {
    if (!el || fxItems.some(i => i.el === el)) return;
    fxItems.push({ el, kind, view: viewEl || null, home: { parent: el.parentNode, next: el.nextSibling } });
    el.dataset.fx = kind;
  }

function applyFxClip() {
    const free = document.body.classList.contains('no-clip-fx');
    const root = document.getElementById('fx-root');
    fxItems.forEach(i => {
      if (free) {
        if (root) root.appendChild(i.el);
        i.el.classList.add('fx-free');
      } else {
        if (i.home && i.home.parent) {
          i.home.parent.insertBefore(i.el, i.home.next && i.home.next.parentNode === i.home.parent ? i.home.next : null);
        }
        i.el.classList.remove('fx-free');
      }
    });
    updateFxVisibility();
  }

function updateFxVisibility() {
    const free = document.body.classList.contains('no-clip-fx');
    fxItems.forEach(i => {
      const isHidden = (free && i.view && !i.view.classList.contains('active'));
      i.el.classList.toggle('fx-hidden', !!isHidden);
      i.el.style.display = '';
    });
  }

function updateMeshGradient(accentHex, accent2Hex, mode) {
    app.vars.lastMeshArgs = [accentHex, accent2Hex, mode];
    const meshA = document.getElementById('bg-mesh-a');
    const meshB = document.getElementById('bg-mesh-b');
    if (!meshA || !meshB) return;

    const isEnabled = getAdv('mesh_gradient', false) && (app.vars.state.meshBrightness > 0);
    if (!isEnabled) {
      meshA.style.opacity = '0';
      meshB.style.opacity = '0';
      app.vars.lastMeshKey = '';
      return;
    }

    let c1 = accentHex;
    let c2 = accent2Hex;
    const useCover = getAdv('mesh_cover_color', false);
    if (useCover && meshCoverColors) {
      c1 = meshCoverColors[0];
      c2 = meshCoverColors[1];
    }
    const followIntensity = getAdv('mesh_follow_intensity', true);
    if (followIntensity) {
      const k = Math.max(0, Math.min(1, (Number.isFinite(app.vars.state.themeIntensity) ? app.vars.state.themeIntensity : 100) / 100));
      c1 = mixHex(c1, '#9E9E9E', 1 - k);
      c2 = mixHex(c2, '#9E9E9E', 1 - k);
    }

    const meshKey = `${c1}_${c2}_${mode}_${app.vars.state.meshBrightness}_${followIntensity}_${useCover}`;
    if (meshKey === app.vars.lastMeshKey) return;
    app.vars.lastMeshKey = meshKey;

    const rgb1 = hexToRgb(c1);
    const rgb2 = hexToRgb(c2);

    const brightnessScale = Math.max(0, Math.min(100, app.vars.state.meshBrightness)) / 100;
    const a1 = (mode === 'light' ? 0.22 : 0.55) * brightnessScale;
    const a2 = (mode === 'light' ? 0.18 : 0.45) * brightnessScale;

    const accentRgba = `rgba(${rgb1.r}, ${rgb1.g}, ${rgb1.b}, ${a1})`;
    const accent2Rgba = `rgba(${rgb2.r}, ${rgb2.g}, ${rgb2.b}, ${a2})`;

    const gradient = `linear-gradient(to bottom, transparent 35%, var(--md-sys-color-background) 85%), ` +
      `radial-gradient(ellipse at var(--mesh-p1x, 20%) var(--mesh-p1y, 0%), ${accentRgba} 0%, transparent 70%), ` +
      `radial-gradient(ellipse at var(--mesh-p2x, 85%) var(--mesh-p2y, 5%), ${accent2Rgba} 0%, transparent 65%), ` +
      `var(--md-sys-color-background)`;

    const target = app.vars.activeMeshLayer === 'a' ? meshB : meshA;
    const current = app.vars.activeMeshLayer === 'a' ? meshA : meshB;

    target.style.background = gradient;
    target.style.opacity = '1';
    current.style.opacity = '0';

    const previewBg = document.getElementById('mesh-preview-bg');
    if (previewBg) {
      previewBg.style.background = gradient;
    }

    app.vars.activeMeshLayer = app.vars.activeMeshLayer === 'a' ? 'b' : 'a';
  }

function onEffectiveModeChanged(mode) {
    if (lastEffectiveMode === null) {
      lastEffectiveMode = mode;
      return;
    }
    if (lastEffectiveMode !== mode) {
      if (mode === 'light') {
        const now = app.fn.currentUiAlpha();
        if (now < 100) {
          localStorage.setItem('ailu_ui_alpha_light_prev', String(now));
          localStorage.setItem('ailu_ui_alpha_light_auto', '100');
          app.fn.setUiAlphaViaSlider(100);
        }
      } else if (lastEffectiveMode === 'light') {
        const auto = localStorage.getItem('ailu_ui_alpha_light_auto'), prev = localStorage.getItem('ailu_ui_alpha_light_prev');
        if (auto !== null && prev !== null && app.fn.currentUiAlpha() === Number(auto)) app.fn.setUiAlphaViaSlider(Number(prev));
        localStorage.removeItem('ailu_ui_alpha_light_auto');
        localStorage.removeItem('ailu_ui_alpha_light_prev');
      }
      lastEffectiveMode = mode;
    }
  }

function relLuminance(hex) {
    const c = hexToRgb(hex);
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }

function contrastRatio(a, b) {
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    return (hi + 0.05) / (lo + 0.05);
  }

function computeButtonColors(accentHex, mode) {
    const rgb = hexToRgb(accentHex);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const s = hsl.s;
    const dark = mode === 'dark';
    let l = dark ? Math.min(74, Math.max(52, hsl.l)) : Math.min(46, Math.max(32, hsl.l));
    const lumAt = (L) => relLuminance(hslToHex(hsl.h, s, L));
    while (lumAt(l) > 0.42 && l > 26) l -= 1;
    const mid = lumAt(l);
    if (mid > 0.18 && mid < 0.23) {
      while (lumAt(l) > 0.18 && l > 22) l -= 1;
    }
    const bg = hslToHex(hsl.h, s, l);
    const bgLum = relLuminance(bg);
    const darkText = '#1B1B1F';
    const fg = contrastRatio(bgLum, 1) >= contrastRatio(bgLum, relLuminance(darkText)) ? '#FFFFFF' : darkText;
    const hover = hslToHex(hsl.h, s, Math.max(0, Math.min(100, l + (dark ? 5 : -5))));
    return { bg, fg, hover, bgLum };
  }

function applyButtonAccent(hexColor, mode, mono) {
    const root = document.documentElement.style;
    root.setProperty('--btn-primary-bg', 'var(--md-sys-color-primary)');
    root.setProperty('--btn-primary-fg', 'var(--md-sys-color-on-primary)');
    root.setProperty('--btn-primary-hover', 'color-mix(in srgb, var(--md-sys-color-on-primary) 8%, var(--md-sys-color-primary))');
  }

function applyTheme(hexColor, mode, intensity = app.vars.state.themeIntensity, brightness = app.vars.state.themeBrightness, accent2 = null, isAuto = false) {
    app.vars.currentEffectiveMode = mode;
    generateM3Palette(hexColor, mode, intensity, brightness);
    const themeAccent = document.documentElement.style.getPropertyValue('--md-sys-color-primary')?.trim() || hexColor;
    applyButtonAccent(themeAccent, mode, intensity < 8);
    document.body.classList.toggle('theme-light', mode === 'light');
    document.body.classList.toggle('light', mode === 'light');
    document.body.setAttribute('data-theme', mode);
    document.body.classList.toggle('theme-dark', mode === 'dark');
    document.body.classList.toggle('intensity-zero', app.vars.state.themeIntensity < 8);
    onEffectiveModeChanged(mode);
    if (app.vars.el.themeSwatches) {
      app.vars.el.themeSwatches.forEach(sw => sw.classList.toggle('active', !!(app.vars.state.themeAccent && sw.dataset.color && sw.dataset.color.toLowerCase() === app.vars.state.themeAccent.toLowerCase())));
    }
    if (app.vars.el.customColorInput && document.activeElement !== app.vars.el.customColorInput) app.vars.el.customColorInput.value = hexColor;

    const rgb = hexToRgb(hexColor);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    if (app.vars.el.sliderHue) app.vars.el.sliderHue.value = hsl.h;
    if (app.vars.el.valHue) app.vars.el.valHue.textContent = hsl.h + '°';

    if (app.vars.el.sliderIntensity) {
      app.vars.el.sliderIntensity.disabled = isAuto;
      app.vars.el.sliderIntensity.value = intensity;
      const parent = app.vars.el.sliderIntensity.closest('.setting-item');
      if (parent) parent.classList.toggle('is-disabled', isAuto);
    }
    if (app.vars.el.valIntensity) app.vars.el.valIntensity.textContent = intensity + '%';

    if (app.vars.el.sliderBrightness) {
      app.vars.el.sliderBrightness.disabled = isAuto;
      app.vars.el.sliderBrightness.value = brightness;
      const parent = app.vars.el.sliderBrightness.closest('.setting-item');
      if (parent) parent.classList.toggle('is-disabled', isAuto);
    }
    if (app.vars.el.valBrightness) app.vars.el.valBrightness.textContent = brightness + '%';

    let resolvedAccent2 = accent2;
    if (!resolvedAccent2) {
      const h2 = (hsl.h + 40) % 360;
      resolvedAccent2 = hslToHex(h2, hsl.s, hsl.l);
    }

    const mono = intensity < 8;
    updateMeshGradient(mono ? '#9E9E9E' : hexColor, mono ? '#757575' : resolvedAccent2, mode);
    refreshCachedThemeColors();
    updateLikedCoverTint(hexColor, mode, intensity, brightness);
  }

function hslToRgbTuple(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = ((h % 360) + 360) % 360 / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r1 = 0, g1 = 0, b1 = 0;
    if (hp < 1) { r1 = c; g1 = x; }
    else if (hp < 2) { r1 = x; g1 = c; }
    else if (hp < 3) { g1 = c; b1 = x; }
    else if (hp < 4) { g1 = x; b1 = c; }
    else if (hp < 5) { r1 = x; b1 = c; }
    else { r1 = c; b1 = x; }
    const m = l - c / 2;
    return [
      Math.round(Math.max(0, Math.min(1, r1 + m)) * 255),
      Math.round(Math.max(0, Math.min(1, g1 + m)) * 255),
      Math.round(Math.max(0, Math.min(1, b1 + m)) * 255)
    ];
  }

function updateLikedCoverTint(hexColor, mode, intensity, brightness) {
    const styleKey = app.vars.state.paletteStyle || 'classic';
    const monoBr = typeof app.vars.state.monoBrightness === 'number' ? app.vars.state.monoBrightness : 100;
    const key = `${hexColor}_${mode}_${intensity}_${brightness}_${styleKey}_${monoBr}`;
    if (key === _lastLikedTintKey) return;
    if (_likedTintDebounceTimer) clearTimeout(_likedTintDebounceTimer);
    _likedTintDebounceTimer = setTimeout(() => {
      _likedTintDebounceTimer = null;
      _runLikedCoverTintNow(hexColor, mode, intensity, brightness, styleKey, monoBr, key);
    }, 60);
  }

function _runLikedCoverTintNow(hexColor, mode, intensity, brightness, styleKey, monoBr, key) {
    if (key === _lastLikedTintKey) return;

    const runTransform = () => {
      if (!_likedBaseData || !_likedBaseCanvas) return;
      _lastLikedTintKey = key;
      const rgb = hexToRgb(hexColor || '#5247d1');
      const targetHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
      const style = PALETTE_STYLES[styleKey] || PALETTE_STYLES.classic;
      const intensityFactor = Math.max(0, Math.min(1, (typeof intensity === 'number' ? intensity : 85) / 100));
      const isMono = intensityFactor < 0.08 || (styleKey === 'neutral' && intensityFactor < 0.05);
      const brFactor = (typeof brightness === 'number' ? brightness : 20) / 100;
      const monoFactor = monoBr / 100;

      const w = _likedBaseCanvas.width;
      const h = _likedBaseCanvas.height;
      const ctx = _likedBaseCanvas.getContext('2d');
      const outImg = ctx.createImageData(w, h);
      const src = _likedBaseData;
      const dst = outImg.data;
      const baseRefHue = 252;
      const hueSpread = style.secHueShift ? 0.55 : 0.35;
      const satBoost = (style.priSatScale || 1.0) * intensityFactor * (0.65 + (targetHsl.s / 100) * 0.65);

      for (let i = 0; i < src.length; i += 4) {
        const r = src[i] / 255;
        const g = src[i + 1] / 255;
        const b = src[i + 2] / 255;
        const a = src[i + 3];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const d = max - min;
        const l = (max + min) / 2;
        const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
        let hDeg = 0;
        if (d > 0) {
          if (max === r) hDeg = ((g - b) / d + (g < b ? 6 : 0)) * 60;
          else if (max === g) hDeg = ((b - r) / d + 2) * 60;
          else hDeg = ((r - g) / d + 4) * 60;
        }

        const heartPreserve = Math.max(0, Math.min(1, Math.pow(Math.max(0, (l - 0.58) / 0.42), 1.35) * Math.pow(Math.max(0, 1 - s * 1.35), 1.2)));

        let newH, newS, newL;
        if (isMono) {
          newH = 0;
          newS = 0;
          const mScale = mode === 'light' ? (0.45 + monoFactor * 0.45) : (0.35 + monoFactor * 0.55);
          newL = Math.max(0.05, Math.min(0.96, l * mScale));
        } else {
          let deltaH = ((hDeg - baseRefHue + 540) % 360) - 180;
          newH = (targetHsl.h + deltaH * hueSpread + (style.secHueShift || 0) * (l * 0.25) + 360) % 360;
          newS = Math.max(0, Math.min(1, s * satBoost * 1.15));
          const lOffset = (brFactor - 0.3) * 0.14;
          newL = Math.max(0.04, Math.min(0.95, l + lOffset * (1 - Math.abs(2 * l - 1))));
        }

        const [tr, tg, tb] = hslToRgbTuple(newH, newS, newL);
        dst[i]     = Math.round(tr * (1 - heartPreserve) + src[i] * heartPreserve);
        dst[i + 1] = Math.round(tg * (1 - heartPreserve) + src[i + 1] * heartPreserve);
        dst[i + 2] = Math.round(tb * (1 - heartPreserve) + src[i + 2] * heartPreserve);
        dst[i + 3] = a;
      }

      ctx.putImageData(outImg, 0, 0);
      const dataUrl = _likedBaseCanvas.toDataURL('image/png');
      document.documentElement.style.setProperty('--liked-cover-img', `url("${dataUrl}")`);
      const heroHex = isMono
        ? hslToHex(0, 0, Math.round(25 + monoFactor * 35))
        : hslToHex(targetHsl.h, Math.min(100, Math.round(65 * intensityFactor * (style.priSatScale || 1))), mode === 'light' ? 52 : 42);
      document.documentElement.style.setProperty('--liked-hero-accent', heroHex);
    };

    if (_likedBaseData) {
      runTransform();
    } else if (!_likedBaseImg) {
      _likedBaseImg = new Image();
      _likedBaseImg.crossOrigin = 'Anonymous';
      _likedBaseImg.onload = () => {
        try {
          const size = 200;
          _likedBaseCanvas = document.createElement('canvas');
          _likedBaseCanvas.width = size;
          _likedBaseCanvas.height = size;
          const ctx = _likedBaseCanvas.getContext('2d');
          ctx.drawImage(_likedBaseImg, 0, 0, size, size);
          _likedBaseData = new Uint8ClampedArray(ctx.getImageData(0, 0, size, size).data);
          runTransform();
        } catch (_) {}
      };
      _likedBaseImg.src = '../../assets/liked.png';
    }
  }

function updateThemeFromState() {
    if (app.vars.state.themeMode === 'auto') {
      const coverThumb = (app.vars.state.currentTrack && (typeof app.fn.getTrackThumbUrl === 'function' ? app.fn.getTrackThumbUrl(app.vars.state.currentTrack) : app.vars.state.currentTrack.thumbnail)) || '';
      if (coverThumb) {
        analyzeCover(coverThumb).then(analysis => {
          if (app.vars.state.themeMode !== 'auto') return;

          const derivedMode = analysis.luminance > 0.58 ? 'light' : 'dark';
          const derivedIntensity = Math.min(85, Math.max(20, Math.round(analysis.saturation * 100 * 0.9)));
          let derivedBrightness;
          if (derivedMode === 'dark') {
            derivedBrightness = Math.min(60, Math.max(40, Math.round(40 + (Math.min(0.58, analysis.luminance) / 0.58) * 20)));
          } else {
            const normLum = Math.max(0, Math.min(1, (analysis.luminance - 0.58) / (1 - 0.58)));
            derivedBrightness = Math.min(75, Math.max(55, Math.round(55 + normLum * 20)));
          }

          applyTheme(analysis.accent, derivedMode, derivedIntensity, derivedBrightness, analysis.accent2, true);
        });
      } else {
        applyTheme(app.vars.state.themeAccent, 'dark', app.vars.state.themeIntensity, app.vars.state.themeBrightness, null, true);
      }
    } else {
      applyTheme(app.vars.state.themeAccent, app.vars.state.themeMode, app.vars.state.themeIntensity, app.vars.state.themeBrightness, null, false);
    }

    if (app.vars.el.themeModeBtns) {
      app.vars.el.themeModeBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.themeMode === app.vars.state.themeMode));
    }
  }

export function register() {
  app.fn.refreshCachedThemeColors = refreshCachedThemeColors;
  app.fn.boundMap = boundMap;
  app.fn.analyzeCover = analyzeCover;
  app.fn.refreshMeshCover = refreshMeshCover;
  app.fn.updateActiveCoverBg = updateActiveCoverBg;
  app.fn.registerFx = registerFx;
  app.fn.applyFxClip = applyFxClip;
  app.fn.updateFxVisibility = updateFxVisibility;
  app.fn.updateMeshGradient = updateMeshGradient;
  app.fn.updateThemeFromState = updateThemeFromState;
}

export async function init() {
  app.vars.coverAnalysisCache = new Map();
  app.vars.activeMeshLayer = 'a';
  app.vars.lastMeshKey = '';
  app.vars.lastMeshArgs = null;
  meshCoverColors = null;
  coverBgIdx = 0;
  activeCoverBgUrl = '';
  coverBgBakedCache = new Map();
window.updateActiveCoverBg = updateActiveCoverBg;
  fxItems = [];
  app.vars.currentEffectiveMode = app.vars.state.themeMode === 'auto' ? 'dark' : app.vars.state.themeMode;
  lastEffectiveMode = null;
  _likedBaseImg = null;
  _likedBaseCanvas = null;
  _likedBaseData = null;
  _lastLikedTintKey = '';
  _likedTintDebounceTimer = null;
}
