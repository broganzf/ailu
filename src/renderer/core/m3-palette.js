// Material 3 Dynamic Palette & Color Math
(() => {
function hexToRgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const num = parseInt(hex, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) { h = s = 0; }
    else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }
    return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1); };
    return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }

  function getAdv(name, defaultVal = true) {
    const val = localStorage.getItem(`ailu_adv_${name}`);
    if (val === null) return defaultVal;
    return val === 'true';
  }

  function setAdv(name, boolVal) {
    localStorage.setItem(`ailu_adv_${name}`, boolVal ? 'true' : 'false');
  }

  function systemPrefersReducedMotion() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  function applyReducedMotionSetting() {
    const reduced = getAdv('reduce_motion', systemPrefersReducedMotion());
    document.documentElement.classList.toggle('force-reduced-motion', reduced);
  }

  const PALETTE_STYLES = {
    classic: {
      label: 'Classic',
      secHueShift: 0,
      tertHueShift: 0,
      priSatScale: 1.0,
      surfSatScale: 1.0,
      contSatScale: 1.0
    },
    'tonal-spot': {
      label: 'Tonal spot',
      secHueShift: 0,
      tertHueShift: 60,
      priSatScale: 1.0,
      surfSatScale: 0.8,
      contSatScale: 0.9
    },
    expressive: {
      label: 'Expressive',
      secHueShift: 60,
      tertHueShift: 120,
      priSatScale: 1.25,
      surfSatScale: 1.5,
      contSatScale: 1.3
    },
    vibrant: {
      label: 'Vibrant',
      secHueShift: 0,
      tertHueShift: 60,
      priSatScale: 1.4,
      surfSatScale: 1.2,
      contSatScale: 1.4
    },
    neutral: {
      label: 'Neutral',
      secHueShift: 0,
      tertHueShift: 0,
      priSatScale: 0.35,
      surfSatScale: 0.2,
      contSatScale: 0.25
    }
  };

  const tint = (hex, v) => `color-mix(in srgb, ${hex} var(${v}), transparent)`;
  const SURFACE_TOKENS = new Set([
    '--md-sys-color-background',
    '--md-sys-color-surface',
    '--md-sys-color-surface-dim',
    '--md-sys-color-surface-bright',
    '--md-sys-color-surface-container-lowest',
    '--md-sys-color-surface-container-low',
    '--md-sys-color-surface-container',
    '--md-sys-color-surface-container-high',
    '--md-sys-color-surface-container-highest'
  ]);
  const TEXT_TOKENS = new Set([
    '--md-sys-color-on-surface',
    '--md-sys-color-on-surface-variant'
  ]);

  function generateM3Palette(hexColor, mode, intensity, brightness) {
    if (!hexColor) hexColor = '#5247d1';
    const rgb = hexToRgb(hexColor);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const h = hsl.h;
    const s = hsl.s || 60;
    const intensityFactor = (typeof intensity === 'number' ? intensity : 100) / 100;
    const root = document.documentElement;
    const applyBgIntensity = getAdv('intensity_bg', false);

    const setToken = (prop, val) => {
      if (SURFACE_TOKENS.has(prop)) {
        root.style.setProperty(prop, tint(val, '--ui-alpha'));
        root.style.setProperty(`${prop}-solid`, val);
      } else if (TEXT_TOKENS.has(prop)) {
        root.style.setProperty(prop, tint(val, '--text-alpha'));
        root.style.setProperty(`${prop}-solid`, val);
      } else {
        root.style.setProperty(prop, val);
      }
    };

    const setSurfaceToken = (prop, val) => {
      root.style.setProperty(prop, tint(val, '--ui-alpha'));
      root.style.setProperty(`${prop}-solid`, val);
    };

    const styleKey = (window.state?.paletteStyle || (typeof state !== "undefined" && state?.paletteStyle) || "classic") || 'classic';
    const style = PALETTE_STYLES[styleKey] || PALETTE_STYLES.classic;
    

    const surfSat = applyBgIntensity ? Math.min(28, Math.round(s * intensityFactor * (style.surfSatScale * 0.65))) : 0;

    const hSec = (h + style.secHueShift) % 360;
    const hTert = (h + style.tertHueShift) % 360;

    const isMonochrome = intensityFactor < 0.08 || (styleKey === 'neutral' && intensityFactor < 0.05);
    const br = (typeof brightness === 'number' ? brightness : 20) / 100;

    if (mode === 'light') {
      const monoBr = (typeof (window.state?.monoBrightness ?? (typeof state !== "undefined" && state?.monoBrightness) ?? 100) === 'number' ? (window.state?.monoBrightness ?? (typeof state !== "undefined" && state?.monoBrightness) ?? 100) : 100) / 100;
      const LB = (v) => Math.max(0, Math.min(100, Math.round(v + (br - 0.5) * 18 + (monoBr - 0.5) * 14)));
      if (isMonochrome) {
        const ML = (v) => Math.max(68, Math.min(100, Math.round(v - 18 + monoBr * 20 + (br - 0.2) * 10)));
        const monoPriL = Math.max(0, Math.min(68, Math.round(56 - monoBr * 46)));
        const monoPriHex = hslToHex(0, 0, monoPriL);
        setToken('--md-sys-color-primary', monoPriHex);
        setToken('--md-sys-color-on-primary', '#FFFFFF');
        setSurfaceToken('--md-sys-color-primary-container', hslToHex(0, 0, ML(90)));
        setToken('--md-sys-color-on-primary-container', '#111111');
        setToken('--md-sys-color-secondary', hslToHex(0, 0, Math.min(72, monoPriL + 16)));
        setSurfaceToken('--md-sys-color-secondary-container', hslToHex(0, 0, ML(90)));
        setToken('--md-sys-color-on-secondary-container', '#111111');
        setToken('--md-sys-color-tertiary', hslToHex(0, 0, Math.min(72, monoPriL + 16)));
        setSurfaceToken('--md-sys-color-tertiary-container', hslToHex(0, 0, ML(90)));
        setToken('--md-sys-color-background', hslToHex(0, 0, ML(100)));
        setToken('--md-sys-color-surface', hslToHex(0, 0, ML(99)));
        setToken('--md-sys-color-surface-dim', hslToHex(0, 0, ML(89)));
        setToken('--md-sys-color-surface-bright', hslToHex(0, 0, ML(100)));
        setToken('--md-sys-color-surface-container-lowest', hslToHex(0, 0, Math.min(100, ML(100) + 1)));
        setToken('--md-sys-color-surface-container-low', hslToHex(0, 0, ML(97)));
        setToken('--md-sys-color-surface-container', hslToHex(0, 0, ML(95)));
        setToken('--md-sys-color-surface-container-high', hslToHex(0, 0, ML(92)));
        setToken('--md-sys-color-surface-container-highest', hslToHex(0, 0, ML(89)));
        setToken('--md-sys-color-on-surface', '#111111');
        setToken('--md-sys-color-on-surface-variant', '#444444');
        setToken('--md-sys-color-outline', '#777777');
        setSurfaceToken('--md-sys-color-outline-variant', hslToHex(0, 0, ML(84)));
        setToken('--md-sys-color-error', '#777777');
        setToken('--md-sys-color-on-error', '#FFFFFF');
      } else {
        const sat = Math.min(100, Math.round(48 * intensityFactor * style.priSatScale));
        const satHi = Math.min(100, Math.round(80 * intensityFactor * style.contSatScale));
        const satMed = Math.min(100, Math.round(55 * intensityFactor * style.priSatScale));
        const satLow = Math.min(100, Math.round(30 * intensityFactor * style.contSatScale));
        const satLow2 = Math.min(100, Math.round(20 * intensityFactor * style.contSatScale));

        setToken('--md-sys-color-primary', hslToHex(h, sat, 40));
        setToken('--md-sys-color-on-primary', '#FEFBFF');
        setToken('--md-sys-color-primary-container', hslToHex(h, satHi, LB(90)));
        setToken('--md-sys-color-on-primary-container', hslToHex(h, satMed, 18));
        setToken('--md-sys-color-secondary', hslToHex(hSec, satLow, 45));
        setToken('--md-sys-color-secondary-container', hslToHex(hSec, satLow, LB(90)));
        setToken('--md-sys-color-on-secondary-container', hslToHex(hSec, satLow2, 15));
        setToken('--md-sys-color-tertiary', hslToHex(hTert, satLow, 45));
        setToken('--md-sys-color-tertiary-container', hslToHex(hTert, satLow, LB(90)));
        setToken('--md-sys-color-background', hslToHex(h, surfSat, LB(99)));
        setToken('--md-sys-color-surface', hslToHex(h, surfSat, LB(98)));
        setToken('--md-sys-color-surface-dim', hslToHex(h, surfSat, LB(87)));
        setToken('--md-sys-color-surface-bright', hslToHex(h, surfSat, LB(98)));
        setToken('--md-sys-color-surface-container-lowest', hslToHex(h, surfSat, LB(100)));
        setToken('--md-sys-color-surface-container-low', hslToHex(h, surfSat, LB(96)));
        setToken('--md-sys-color-surface-container', hslToHex(h, surfSat, LB(94)));
        setToken('--md-sys-color-surface-container-high', hslToHex(h, surfSat, LB(92)));
        setToken('--md-sys-color-surface-container-highest', hslToHex(h, surfSat, LB(90)));
        setToken('--md-sys-color-on-surface', '#1C1B1F');
        setToken('--md-sys-color-on-surface-variant', '#49454F');
        setToken('--md-sys-color-outline', '#79747E');
        setToken('--md-sys-color-outline-variant', '#CAC4D0');
      }
    } else {
      const B = (v) => Math.max(0, Math.min(24, Math.round(v * (0.35 + br * 0.95))));
      if (isMonochrome) {
        

        const monoBr = (typeof (window.state?.monoBrightness ?? (typeof state !== "undefined" && state?.monoBrightness) ?? 100) === 'number' ? (window.state?.monoBrightness ?? (typeof state !== "undefined" && state?.monoBrightness) ?? 100) : 100) / 100;
        const monoPriL = Math.min(100, Math.round(50 + monoBr * 50));
        const monoPriHex = hslToHex(0, 0, monoPriL);
        setToken('--md-sys-color-primary', monoPriHex);
        setToken('--md-sys-color-on-primary', '#121212');
        setSurfaceToken('--md-sys-color-primary-container', hslToHex(0, 0, B(24)));
        setToken('--md-sys-color-on-primary-container', monoPriHex);
        setToken('--md-sys-color-secondary', hslToHex(0, 0, Math.max(40, monoPriL - 12)));
        setSurfaceToken('--md-sys-color-secondary-container', hslToHex(0, 0, B(24)));
        setToken('--md-sys-color-on-secondary-container', monoPriHex);
        setToken('--md-sys-color-tertiary', hslToHex(0, 0, Math.max(40, monoPriL - 12)));
        setSurfaceToken('--md-sys-color-tertiary-container', hslToHex(0, 0, B(24)));
        setToken('--md-sys-color-background', hslToHex(0, 0, B(7)));
        setToken('--md-sys-color-surface', hslToHex(0, 0, B(7)));
        setToken('--md-sys-color-surface-dim', hslToHex(0, 0, B(7)));
        setToken('--md-sys-color-surface-bright', hslToHex(0, 0, B(19)));
        setToken('--md-sys-color-surface-container-lowest', hslToHex(0, 0, B(5)));
        setToken('--md-sys-color-surface-container-low', hslToHex(0, 0, B(10)));
        setToken('--md-sys-color-surface-container', hslToHex(0, 0, B(13)));
        setToken('--md-sys-color-surface-container-high', hslToHex(0, 0, B(16)));
        setToken('--md-sys-color-surface-container-highest', hslToHex(0, 0, B(20)));
        setToken('--md-sys-color-on-surface', '#FFFFFF');
        setToken('--md-sys-color-on-surface-variant', '#CFCFCF');
        setToken('--md-sys-color-outline', '#8A8A8A');
        setSurfaceToken('--md-sys-color-outline-variant', '#3A3A3A');
        setToken('--md-sys-color-error', '#8A8A8A');
        setToken('--md-sys-color-on-error', '#121212');
      } else {
        

        const sat = Math.min(100, Math.round(60 * intensityFactor * style.priSatScale));
        const satMed = Math.min(100, Math.round(50 * intensityFactor * style.priSatScale));
        const satLow = Math.min(100, Math.round(15 * intensityFactor * style.contSatScale));
        const satLow2 = Math.min(100, Math.round(30 * intensityFactor * style.contSatScale));
        const priHex = hslToHex(h, sat, 75);
        const priRgb = hexToRgb(priHex);
        

        const SB = (v) => applyBgIntensity ? Math.max(Math.round(intensityFactor * 4), B(v)) : B(v);

        setToken('--md-sys-color-primary', priHex);
        setToken('--md-sys-color-on-primary', hslToHex(h, satMed, 20));
        setToken('--md-sys-color-primary-container', `rgba(${priRgb.r}, ${priRgb.g}, ${priRgb.b}, 0.18)`);
        setToken('--md-sys-color-on-primary-container', priHex);
        setToken('--md-sys-color-secondary', hslToHex(hSec, satLow2, 75));
        setToken('--md-sys-color-secondary-container', hslToHex(hSec, satLow, 22));
        setToken('--md-sys-color-on-secondary-container', hslToHex(hSec, satLow2, 85));
        setToken('--md-sys-color-tertiary', hslToHex(hTert, satLow2, 75));
        setToken('--md-sys-color-tertiary-container', hslToHex(hTert, satLow, 22));
        setToken('--md-sys-color-background', hslToHex(h, surfSat, SB(7)));
        setToken('--md-sys-color-surface', hslToHex(h, surfSat, SB(8)));
        setToken('--md-sys-color-surface-dim', hslToHex(h, surfSat, SB(7)));
        setToken('--md-sys-color-surface-bright', hslToHex(h, surfSat, SB(24)));
        setToken('--md-sys-color-surface-container-lowest', hslToHex(h, surfSat, SB(5)));
        setToken('--md-sys-color-surface-container-low', hslToHex(h, surfSat, SB(10)));
        setToken('--md-sys-color-surface-container', hslToHex(h, surfSat, SB(13)));
        setToken('--md-sys-color-surface-container-high', hslToHex(h, surfSat, SB(16)));
        setToken('--md-sys-color-surface-container-highest', hslToHex(h, surfSat, SB(20)));
        setToken('--md-sys-color-on-surface', '#e2e2e9');
        setToken('--md-sys-color-on-surface-variant', '#c4c6d0');
        setToken('--md-sys-color-outline', '#8e9099');
        setToken('--md-sys-color-outline-variant', '#282a33');
      }
    }
  }

  
  window.hexToRgb = hexToRgb;
  window.rgbToHsl = rgbToHsl;
  window.hslToHex = hslToHex;
  window.getAdv = getAdv;
  window.setAdv = setAdv;
  window.systemPrefersReducedMotion = systemPrefersReducedMotion;
  window.applyReducedMotionSetting = applyReducedMotionSetting;
  window.PALETTE_STYLES = PALETTE_STYLES;
  window.generateM3Palette = generateM3Palette;
})();
