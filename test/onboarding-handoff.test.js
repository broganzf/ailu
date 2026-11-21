'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');

test('onboarding: welcome.html is a 3-step switcher wizard and keeps Skip visible on macOS', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/welcome.html'), 'utf8');

  assert.ok(html.includes('id="step1"'), 'step1 must exist');
  assert.ok(html.includes('id="step2"'), 'step2 must exist');
  assert.ok(html.includes('id="step3"'), 'step3 must exist');
  assert.equal(html.includes('id="step4"'), false, 'dead step4 should be removed');
  assert.equal(html.includes('id="step5"'), false, 'dead step5 should be removed');

  // macOS must hide only .win-icon buttons, not #winControls (which contains #skipBtn)
  assert.equal(
    html.includes("getElementById('winControls').style.display = 'none'"),
    false,
    'must not hide entire #winControls container on macOS'
  );
  assert.ok(html.includes('.top-chrome.is-darwin .win-icon'), 'darwin should hide only .win-icon');
  assert.ok(html.includes("winControls.classList.add('is-darwin')"), 'darwin should add is-darwin class');

  // Native solid canvas: no radial-gradient blobs, fixed-height zero-shift stage
  assert.equal(html.includes('radial-gradient('), false, 'welcome.html must not use radial-gradient background blobs');
  assert.ok(html.includes('height: 430px;'), 'welcome.html must use fixed height to prevent layout shift');

  // Action-first intent rows replace legacy buzzword pills
  assert.equal(html.includes('class="features"'), false, 'legacy 6-pill .features grid must be removed');
  for (const intent of ['import', 'local', 'fresh']) {
    assert.ok(html.includes(`data-intent="${intent}"`), `missing step 1 intent row: ${intent}`);
  }

  // Tab-free auto-detect import + uniform rows + in-place artist search + live theme + pre-warming
  assert.equal(html.includes('class="segmented"'), false, 'step 2 should not have segmented tabs');
  assert.equal(html.includes('id="smartImportBtn"'), false, 'redundant download button must be removed');
  assert.equal(html.includes('id="artistAcMenu"'), false, 'clipped floating artist dropdown must be replaced by in-place search');
  assert.ok(html.includes('id="smartImportInput"'), 'missing universal auto-detect import input');
  assert.ok(html.includes('id="importedChips"'), 'missing removable imported chips container');
  assert.ok(html.includes('id="artistSearchInput"'), 'missing top in-place artist search input');
  assert.ok(html.includes('function applyLiveWelcomeTheme'), 'missing live theme preview on welcome.html');
  assert.ok(html.includes('ailu_trending_cache'), 'welcome.html should pre-warm trending cache');
  assert.ok(html.includes('ailu_my_wave_cache'), 'welcome.html should pre-warm My Wave cache');
  assert.ok(html.includes('spotifyWebRefresh'), 'missing silent Spotify session auto-reconnect');
  assert.ok(html.includes('id="btnSpConnect"'), 'missing Spotify connect button');
  assert.ok(html.includes('id="btnYtConnect"'), 'missing YouTube Music sign-in button');
  assert.ok(html.includes('id="btnLocalQuickAdd"'), 'missing ~/Music auto-detect quick-add button');
  assert.ok(html.includes('data-panel="fresh"'), 'missing fresh artist picker panel');

  // Direct theme persistence keys before finish
  for (const key of ['ailu_theme_mode', 'ailu_theme_accent', 'ailu_theme_brightness', 'ailu_theme_intensity']) {
    assert.ok(html.includes(key), `welcome.html must persist ${key}`);
  }
});

test('onboarding: main.js and preload.js use race-free consume-welcome-result handoff and #121214 first-run bg', () => {
  const mainJs = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  const preloadJs = fs.readFileSync(path.join(ROOT, 'src/main/preload.js'), 'utf8');
  const rendererMain = fs.readFileSync(path.join(ROOT, 'src/renderer/main.js'), 'utf8');

  assert.equal(mainJs.includes("'#8d5ef2'"), false, 'first-run purple startup flash must be removed');
  assert.ok(mainJs.includes("firstRun ? '#121214' : '#000000'"), 'first-run backgroundColor should be #121214');
  assert.ok(mainJs.includes("ipcMain.handle('consume-welcome-result'"), 'main.js must expose consume-welcome-result');
  assert.ok(mainJs.includes("ipcMain.on('reopen-welcome'"), 'main.js must expose reopen-welcome');
  assert.ok(preloadJs.includes('consumeWelcomeResult:'), 'preload.js must expose consumeWelcomeResult');
  assert.ok(preloadJs.includes('reopenWelcome:'), 'preload.js must expose reopenWelcome');
  assert.ok(rendererMain.includes('window.electronAPI.consumeWelcomeResult()'), 'renderer main.js must consume welcome result after deferred inits');
});

test('onboarding: applyWelcomeResult commits all 3 theme sliders with change events and calls importers directly', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/renderer/features/settings/output-and-language.js'), 'utf8');

  assert.ok(src.includes("slider-theme-hue"), 'must update slider-theme-hue');
  assert.ok(src.includes("slider-theme-brightness"), 'must update slider-theme-brightness');
  assert.ok(src.includes("slider-theme-intensity"), 'must update slider-theme-intensity');
  assert.ok(src.includes("new Event('change', { bubbles: true })"), 'must dispatch change event so theme commits');

  // Must not rely on broken modal button clicking for Spotify
  assert.equal(src.includes("getElementById('btn-confirm-spotify-import')"), false, 'must not fake-click btn-confirm-spotify-import');
  assert.ok(src.includes('app.fn.syncSpotifyAccountLibrary'), 'must support direct Spotify one-click sync');
  assert.ok(src.includes('app.fn.importSpotifyTracksDirect'), 'must support direct Spotify playlist import');
  assert.ok(src.includes('app.fn.importAppleTracksDirect'), 'must support direct Apple Music playlist import');
  assert.ok(src.includes('app.fn.mergeLocalFiles'), 'must support direct local folder import');
  assert.ok(src.includes('app.fn.handleGoogleLoginImport'), 'must support direct YouTube/Google library import');
});

test('onboarding: index.html has no clutter checklist, includes Run setup wizard button, and Daily Mixes seed from topArtists', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8');
  assert.equal(html.includes('id="home-getting-started"'), false, 'Getting Started checklist clutter must be removed');
  assert.ok(html.includes('id="btn-reopen-welcome"'), 'Settings Run setup wizard button must exist');

  const discoverJs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/home/discover.js'), 'utf8');
  assert.ok(discoverJs.includes('profile?.topArtists'), 'planMixes must seed Daily Mixes from picked topArtists');
});
