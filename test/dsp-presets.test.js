'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  EQ_BAND_FREQS,
  REVERB_PRESETS,
  EQ_PRESETS,
  getReverbPreset,
  getEqPreset,
  matchEqPresetId,
  computeCompositeEqResponse
} = require('../src/renderer/modules/dsp-presets');

test('REVERB_PRESETS exposes 5 distinct room profiles with valid acoustic parameters', () => {
  const keys = Object.keys(REVERB_PRESETS);
  assert.deepEqual(keys, ['studio', 'hall', 'club', 'plate', 'cathedral']);
  for (const key of keys) {
    const p = getReverbPreset(key);
    assert.equal(p.id, key);
    assert.ok(p.durationSec > 0 && p.decaySec > 0);
    assert.ok(Array.isArray(p.earlyTaps) && p.earlyTaps.length >= 4);
  }
  assert.equal(getReverbPreset('nonexistent').id, 'studio');
});

test('EQ_PRESETS and matchEqPresetId round-trip cleanly', () => {
  assert.ok(EQ_PRESETS.length >= 7);
  for (const preset of EQ_PRESETS) {
    assert.equal(preset.bands.length, 10);
    assert.equal(getEqPreset(preset.id).label, preset.label);
    assert.equal(matchEqPresetId(preset.bands), preset.id);
  }
  assert.equal(matchEqPresetId([7, -7, 3, 0, 0, 0, 0, 0, 0, 0]), null);
});

test('computeCompositeEqResponse returns 0 dB for flat EQ and tracks peaking + shelf boosts', () => {
  const flat = computeCompositeEqResponse({ low: 0, mid: 0, high: 0 }, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 48000, EQ_BAND_FREQS);
  assert.equal(flat.length, 10);
  for (const v of flat) {
    assert.ok(Math.abs(v) < 1e-6, `Expected 0 dB, got ${v}`);
  }

  // +6 dB peaking at 1000 Hz (index 5)
  const midBoost = computeCompositeEqResponse({ low: 0, mid: 0, high: 0 }, [0, 0, 0, 0, 0, 6, 0, 0, 0, 0], 48000, EQ_BAND_FREQS);
  assert.ok(midBoost[5] > 5.5 && midBoost[5] < 6.5, `Expected ~+6 dB at 1kHz, got ${midBoost[5]}`);
  assert.ok(Math.abs(midBoost[0]) < 0.5, `Expected near 0 dB at 32Hz, got ${midBoost[0]}`);

  // +6 dB low shelf + +6 dB 64Hz band should stack positively in bass region
  const bassStack = computeCompositeEqResponse({ low: 6, mid: 0, high: 0 }, [0, 6, 0, 0, 0, 0, 0, 0, 0, 0], 48000, [64, 1000, 12000]);
  assert.ok(bassStack[0] > 9.0, `Expected stacked bass > 9 dB at 64Hz, got ${bassStack[0]}`);
  assert.ok(Math.abs(bassStack[2]) < 0.5, `Expected minimal impact at 12kHz, got ${bassStack[2]}`);
});
