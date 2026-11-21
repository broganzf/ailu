'use strict';

const EQ_BAND_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

const REVERB_PRESETS = {
  studio: {
    id: 'studio',
    label: 'Studio',
    durationSec: 1.4,
    preDelaySec: 0.012,
    decaySec: 0.38,
    dampStart: 0.15,
    dampMax: 0.85,
    wetScale: 1.0,
    earlyTaps: [
      [0.008, 0.45, 0.15],
      [0.015, 0.22, 0.38],
      [0.023, 0.31, 0.18],
      [0.031, 0.14, 0.29],
      [0.042, 0.20, 0.12]
    ]
  },
  hall: {
    id: 'hall',
    label: 'Hall',
    durationSec: 2.6,
    preDelaySec: 0.028,
    decaySec: 0.78,
    dampStart: 0.12,
    dampMax: 0.78,
    wetScale: 1.05,
    earlyTaps: [
      [0.018, 0.42, 0.20],
      [0.033, 0.24, 0.40],
      [0.049, 0.35, 0.25],
      [0.068, 0.22, 0.32],
      [0.089, 0.26, 0.19],
      [0.112, 0.16, 0.22]
    ]
  },
  club: {
    id: 'club',
    label: 'Club',
    durationSec: 1.0,
    preDelaySec: 0.008,
    decaySec: 0.28,
    dampStart: 0.25,
    dampMax: 0.90,
    wetScale: 0.95,
    earlyTaps: [
      [0.005, 0.52, 0.28],
      [0.011, 0.30, 0.48],
      [0.017, 0.36, 0.24],
      [0.024, 0.19, 0.31]
    ]
  },
  plate: {
    id: 'plate',
    label: 'Plate',
    durationSec: 1.9,
    preDelaySec: 0.004,
    decaySec: 0.56,
    dampStart: 0.05,
    dampMax: 0.55,
    wetScale: 1.0,
    earlyTaps: [
      [0.004, 0.50, 0.46],
      [0.009, 0.40, 0.44],
      [0.014, 0.34, 0.32],
      [0.021, 0.28, 0.30],
      [0.029, 0.22, 0.24]
    ]
  },
  cathedral: {
    id: 'cathedral',
    label: 'Cathedral',
    durationSec: 3.6,
    preDelaySec: 0.045,
    decaySec: 1.15,
    dampStart: 0.18,
    dampMax: 0.88,
    wetScale: 1.1,
    earlyTaps: [
      [0.025, 0.38, 0.18],
      [0.048, 0.20, 0.36],
      [0.074, 0.32, 0.22],
      [0.105, 0.18, 0.30],
      [0.138, 0.25, 0.17],
      [0.172, 0.14, 0.21]
    ]
  }
};

const REVERB_PRESET_LIST = Object.values(REVERB_PRESETS);

const EQ_PRESETS = [
  { id: 'flat', label: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass_boost', label: 'Bass Boost', bands: [5, 4, 3, 1, 0, 0, 0, 0, 1, 1] },
  { id: 'vocal', label: 'Vocal', bands: [-2, -1, 0, 1, 3, 4, 3, 2, 0, -1] },
  { id: 'acoustic', label: 'Acoustic', bands: [2, 2, 1, 0, 1, 1, 2, 3, 2, 1] },
  { id: 'electronic', label: 'Electronic', bands: [4, 3, 1, 0, -1, 1, 2, 3, 4, 3] },
  { id: 'rock', label: 'Rock', bands: [4, 3, 1, -1, -2, 0, 2, 3, 4, 3] },
  { id: 'late_night', label: 'Late Night', bands: [-3, -2, 0, 2, 3, 2, 1, 0, -2, -3] }
];

function getReverbPreset(presetId) {
  const key = String(presetId || 'studio').toLowerCase().trim();
  return REVERB_PRESETS[key] || REVERB_PRESETS.studio;
}

function getEqPreset(presetId) {
  const key = String(presetId || '').toLowerCase().trim();
  return EQ_PRESETS.find(p => p.id === key) || null;
}

function matchEqPresetId(bands) {
  if (!Array.isArray(bands) || bands.length < 10) return null;
  for (const preset of EQ_PRESETS) {
    let matches = true;
    for (let i = 0; i < 10; i++) {
      if (Math.round(Number(bands[i]) || 0) !== preset.bands[i]) {
        matches = false;
        break;
      }
    }
    if (matches) return preset.id;
  }
  return null;
}

/**
 * Computes RBJ biquad filter coefficients for peaking, lowshelf, and highshelf filters,
 * matching the Web Audio API BiquadFilterNode specification.
 */
function computeBiquadCoeffs(type, freq, sampleRate, Q, gainDb) {
  const db = Number.isFinite(gainDb) ? gainDb : 0;
  if (Math.abs(db) < 1e-4) {
    return { b0: 1, b1: 0, b2: 0, a0: 1, a1: 0, a2: 0 };
  }
  const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000;
  const f0 = Math.max(10, Math.min(sr * 0.49, freq));
  const w0 = (2 * Math.PI * f0) / sr;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const A = Math.pow(10, db / 40);

  if (type === 'peaking') {
    const alpha = sinW0 / (2 * Math.max(0.05, Q || 1));
    return {
      b0: 1 + alpha * A,
      b1: -2 * cosW0,
      b2: 1 - alpha * A,
      a0: 1 + alpha / A,
      a1: -2 * cosW0,
      a2: 1 - alpha / A
    };
  }

  // Shelving slope S = 1 (Web Audio BiquadFilterNode default)
  const alpha = (sinW0 / 2) * Math.sqrt((A + 1 / A) * (1 / 1 - 1) + 2);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;

  if (type === 'lowshelf') {
    return {
      b0: A * ((A + 1) - (A - 1) * cosW0 + twoSqrtAAlpha),
      b1: 2 * A * ((A - 1) - (A + 1) * cosW0),
      b2: A * ((A + 1) - (A - 1) * cosW0 - twoSqrtAAlpha),
      a0: (A + 1) + (A - 1) * cosW0 + twoSqrtAAlpha,
      a1: -2 * ((A - 1) + (A + 1) * cosW0),
      a2: (A + 1) + (A - 1) * cosW0 - twoSqrtAAlpha
    };
  }

  if (type === 'highshelf') {
    return {
      b0: A * ((A + 1) + (A - 1) * cosW0 + twoSqrtAAlpha),
      b1: -2 * A * ((A - 1) + (A + 1) * cosW0),
      b2: A * ((A + 1) + (A - 1) * cosW0 - twoSqrtAAlpha),
      a0: (A + 1) - (A - 1) * cosW0 + twoSqrtAAlpha,
      a1: 2 * ((A - 1) - (A + 1) * cosW0),
      a2: (A + 1) - (A - 1) * cosW0 - twoSqrtAAlpha
    };
  }

  return { b0: 1, b1: 0, b2: 0, a0: 1, a1: 0, a2: 0 };
}

function evalBiquadMagDb(coeffs, freq, sampleRate) {
  const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000;
  const w = (2 * Math.PI * freq) / sr;
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cos2W = Math.cos(2 * w);
  const sin2W = Math.sin(2 * w);

  const numRe = coeffs.b0 + coeffs.b1 * cosW + coeffs.b2 * cos2W;
  const numIm = -(coeffs.b1 * sinW + coeffs.b2 * sin2W);
  const denRe = coeffs.a0 + coeffs.a1 * cosW + coeffs.a2 * cos2W;
  const denIm = -(coeffs.a1 * sinW + coeffs.a2 * sin2W);

  const numMagSq = numRe * numRe + numIm * numIm;
  const denMagSq = denRe * denRe + denIm * denIm;
  if (denMagSq <= 1e-20 || numMagSq <= 1e-20) return 0;
  return 10 * Math.log10(numMagSq / denMagSq);
}

/**
 * Computes the combined frequency response (in dB) of Ailu's 3-band shelf/peaking EQ
 * cascaded with the 10-band peaking equalizer at each requested frequency.
 */
function computeCompositeEqResponse(eq, eqBands, sampleRate = 48000, freqs = EQ_BAND_FREQS) {
  const safeEq = eq && typeof eq === 'object' ? eq : { low: 0, mid: 0, high: 0 };
  const safeBands = Array.isArray(eqBands) ? eqBands : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const filters = [
    computeBiquadCoeffs('lowshelf', 200, sampleRate, 1, Number(safeEq.low) || 0),
    computeBiquadCoeffs('peaking', 1000, sampleRate, 0.9, Number(safeEq.mid) || 0),
    computeBiquadCoeffs('highshelf', 4000, sampleRate, 1, Number(safeEq.high) || 0)
  ];

  for (let i = 0; i < EQ_BAND_FREQS.length; i++) {
    filters.push(
      computeBiquadCoeffs('peaking', EQ_BAND_FREQS[i], sampleRate, 1.1, Number(safeBands[i]) || 0)
    );
  }

  return freqs.map((f) => {
    let totalDb = 0;
    for (let j = 0; j < filters.length; j++) {
      totalDb += evalBiquadMagDb(filters[j], f, sampleRate);
    }
    return Math.max(-18, Math.min(18, totalDb));
  });
}

module.exports = {
  EQ_BAND_FREQS,
  REVERB_PRESETS,
  REVERB_PRESET_LIST,
  EQ_PRESETS,
  getReverbPreset,
  getEqPreset,
  matchEqPresetId,
  computeCompositeEqResponse
};
