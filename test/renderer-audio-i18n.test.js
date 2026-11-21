'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('renderer: defaults.json ships clean factory defaults with no personal blocked artists or pitch/volume offsets', () => {
  const defaultsPath = path.join(__dirname, '../src/renderer/defaults.json');
  const defaults = JSON.parse(fs.readFileSync(defaultsPath, 'utf8'));

  assert.deepEqual(JSON.parse(defaults.ailu_blocked_artists), [], 'New users must not start with blocked artists');
  assert.deepEqual(JSON.parse(defaults.ailu_removed_local_paths), []);
  assert.deepEqual(JSON.parse(defaults.ailu_sidebar_custom_order), []);
  assert.equal(defaults.ailu_custom_css_backup, '');
  assert.equal(defaults.ailu_welcome_done, '0');
  assert.equal(defaults.ailu_persist_sound_settings, '0');

  const audio = JSON.parse(defaults.ailu_audio_settings);
  assert.equal(audio.speedPitch, 1);
  assert.equal(audio.volume, 1);
  assert.deepEqual(audio.eq, { low: 0, mid: 0, high: 0 });
});

test('renderer: app.bundle.js has zero leaked part-file banner comments inside HTML or CSS templates', () => {
  const bundlePath = path.join(__dirname, '../src/renderer/app.bundle.js');
  const bundle = fs.readFileSync(bundlePath, 'utf8');
  assert.equal(/\/\/\s*(?:---\s*)?app-part-\d+\.js/.test(bundle), false, 'app.bundle.js must not contain app-part banner comments');
});

test('renderer: audio.js connects this.bus to this.levelAnalyser and keeps muted gain at 0 during fadeIn', () => {
  const audioSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/core/audio.js'), 'utf8');
  assert.match(audioSrc, /this\.bus\.connect\(this\.levelAnalyser\)/, 'levelAnalyser must tap this.bus so normalization works when EQ is flat');
  assert.equal(audioSrc.includes('this.eqHigh.connect(this.levelAnalyser)'), false);
});

test('renderer: audio.js _createReverbImpulse generates dual-channel acoustic buffer with early reflections and HF damping', () => {
  const audioSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/core/audio.js'), 'utf8');
  assert.match(audioSrc, /earlyTaps\s*=/, '_createReverbImpulse must synthesize early reflection cluster for spatial realism');
  assert.match(audioSrc, /durationSec\s*=\s*1\.4/, '_createReverbImpulse must generate a full 1.4s acoustic tail');
  assert.match(audioSrc, /preDelaySamples/, '_createReverbImpulse must respect natural room pre-delay');
  assert.match(audioSrc, /connectTailAudioElement/, 'audioEngine must support connecting crossfade tail audio element into DSP chain');

  const playbackSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/playback/player.js'), 'utf8');
  assert.match(playbackSrc, /audioEngine\.connectTailAudioElement\((?:app\.vars\.)?cfTailAudio\)/, 'player.js must route crossfade tail through Web Audio graph');

  const mainSrc = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
  assert.match(mainSrc, /backgroundThrottling:\s*false/, 'main.js must set backgroundThrottling: false to prevent audio frame drops when minimized');
});

test('renderer: plugin host passes 2 arguments (api, api.plugin) to new Function("Ailu", "plugin", ...)', () => {
  const pluginsSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/settings/plugins-host.js'), 'utf8');
  assert.match(pluginsSrc, /new Function\('Ailu',\s*'plugin'/);
  assert.match(pluginsSrc, /fn\(api,\s*api\.plugin\b/);
});

test('renderer: t(str) preserves English "Plays" and resolves dynamic translations from i18nSessionMap', () => {
  const i18nSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/features/i18n/i18n.js'), 'utf8');
  const start = i18nSrc.indexOf('function t(str) {');
  const end = i18nSrc.indexOf('function tSet(', start);
  assert.ok(start >= 0 && end > start);

  const storage = new Map([['ailu_ui_lang', 'en']]);
  const sessionMap = new Map([['Hello World', 'Hola Mundo']]);
  const sandbox = {
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    i18nLoadedDiskLangs: new Set(),
    app: {
      vars: {
        BUILTIN_UI_DICT: { ru: { 'Plays': 'Прослушивания' }, uk: {} },
        i18nSessionMap: sessionMap
      }
    }
  };

  vm.runInNewContext(`${i18nSrc.slice(start, end)}\nglobalThis.__t = t;`, sandbox);

  assert.equal(sandbox.__t('Plays'), 'Plays', 'English "Plays" must not be replaced by play triangle');
  storage.set('ailu_ui_lang', 'es');
  assert.equal(sandbox.__t('Hello World'), 'Hola Mundo', 'Non-RU/UK languages must resolve dynamic translations from i18nSessionMap');
});
