"use strict";

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');

test('Electron main & preload enable GPU composited scrolling for non-opaque scrollers and configurable instant wheel response', () => {
  const mainJs = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  assert.ok(mainJs.includes("app.commandLine.appendSwitch('enable-prefer-compositing-to-lcd-text')"), 'main.js enables GPU compositing for non-opaque scroll containers');
  assert.match(mainJs, /if\s*\(startupCfg\.smoothWheelScrolling\s*!==\s*true\)\s*\{\s*app\.commandLine\.appendSwitch\('disable-smooth-scrolling'\);\s*\}/, 'main.js disables synthetic wheel ease-in delay by default unless smoothWheelScrolling is enabled');
  assert.ok(mainJs.includes("ipcMain.handle('get-smooth-wheel-scrolling'"), 'main.js registers get-smooth-wheel-scrolling IPC');
  assert.ok(mainJs.includes("ipcMain.on('set-smooth-wheel-scrolling'"), 'main.js registers set-smooth-wheel-scrolling IPC');

  const preloadJs = fs.readFileSync(path.join(ROOT, 'src/main/preload.js'), 'utf8');
  assert.ok(preloadJs.includes('getSmoothWheelScrolling:'), 'preload.js exposes getSmoothWheelScrolling');
  assert.ok(preloadJs.includes('setSmoothWheelScrolling:'), 'preload.js exposes setSmoothWheelScrolling');

  const backgroundsSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/theme/backgrounds.js'), 'utf8');
  assert.ok(backgroundsSrc.includes('setting-smooth-wheel-scrolling'), 'Settings -> Interface renders Smooth wheel scrolling switch');
});

test('Scrollable views & shelves avoid blocking { passive: false } wheel listeners and scroll-start DOM class thrash', () => {
  const searchSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/search/search.js'), 'utf8');
  assert.ok(!/row\.addEventListener\(['"]wheel['"]/.test(searchSrc), 'bindHorizontalWheel does not attach blocking wheel listeners over horizontal shelves');
  assert.match(searchSrc, /el\.mainContent\.addEventListener\('scroll',\s*\(\)\s*=>\s*\{\s*if\s*\((?:app\.vars\.)?state\.currentView\s*!==\s*'discover'\s*\|\|\s*!(?:app\.vars\.)?state\.searchHasMore/);

  const homeSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/home/discover.js'), 'utf8');
  assert.ok(homeSrc.includes('function syncDiscoverWheelListener(enableCoverflowWheel)'), 'home-and-my-wave.js dynamically binds coverflow wheel listener only when needed');
  assert.match(homeSrc, /viewDiscoverEl\.removeEventListener\('wheel',\s*(?:app\.vars\.)?handleDiscoverCoverflowWheel/, 'discover.js unbinds wheel listener in default home-spotify mode');
  assert.ok(homeSrc.includes('window.syncDiscoverWheelListener(isAilu)'), 'applyHomeLayout syncs #view-discover wheel listener state');

  const autoplaySrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/playback/autoplay.js'), 'utf8');
  assert.ok(!autoplaySrc.includes("document.addEventListener('scroll'"), 'autoplay-and-presets.js has no global capture scroll listener mutating document.body');
  assert.ok(!autoplaySrc.includes("classList.add('is-scrolling')"), 'autoplay-and-presets.js does not mutate classList on scroll start');

  const bootSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/shell/sidebar-and-offline.js'), 'utf8');
  assert.ok(!bootSrc.includes("feed.addEventListener('scroll'"), 'sidebar library feed does not toggle mask classes on scroll');

  const lyricsSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/lyrics/lyrics.js'), 'utf8');
  assert.ok(lyricsSrc.includes('lyricsWheelInstant = isPreciseTouchpad || !smoothWheelPref'), 'handleLyricsWheel updates 1:1 immediately on touchpad or instant-wheel mode');
});

test('CSS scrollports promote scroll-position layers and eliminate per-row content-visibility height jumps and scroll masks', () => {
  const trackRowsCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/components/track-rows.css'), 'utf8');
  assert.ok(!/content-visibility\s*:\s*auto/i.test(trackRowsCss), 'track-rows.css avoids per-row content-visibility: auto ScrollAnchor jumps');
  assert.match(trackRowsCss, /contain\s*:\s*layout style paint/);

  const overridesCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/overrides/search-v2-and-artist-overrides.css'), 'utf8');
  assert.match(overridesCss, /#main-content,[\s\S]*#sidebar-library-feed,[\s\S]*will-change:\s*scroll-position;/);
  assert.match(overridesCss, /scroll-behavior:\s*auto\s*!important;/);

  const bannersCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/layout/sidebar-banners.css'), 'utf8');
  assert.ok(!bannersCss.includes('.sidebar-library-feed.fade-top'), 'sidebar-banners.css removes dynamic fade-top alpha mask on sidebar-library-feed');

  const controlsCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/base/m3-controls.css'), 'utf8');
  assert.match(controlsCss, /body\.cover-bg-on\s+:is\(\.sidebar,\s*\.playbar,\s*\.top-nav\)\s*\{\s*backdrop-filter:\s*none\s*!important;/);

  const otaCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/views/ota-updater.css'), 'utf8');
  assert.ok(!otaCss.includes('body:is(.has-custom-bg, .has-video-bg, .cover-bg-on) .sidebar'), 'ota-updater.css does not re-enable blur(24px) on .sidebar when cover-bg-on is active');
});
