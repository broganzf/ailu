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

  const part32 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-32.js'), 'utf8');
  assert.ok(part32.includes('setting-smooth-wheel-scrolling'), 'Settings -> Interface renders Smooth wheel scrolling switch');
});

test('Scrollable views & shelves avoid blocking { passive: false } wheel listeners and scroll-start DOM class thrash', () => {
  const part16 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-16.js'), 'utf8');
  assert.ok(!/row\.addEventListener\(['"]wheel['"]/.test(part16), 'bindHorizontalWheel does not attach blocking wheel listeners over horizontal shelves');

  const part43 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-43.js'), 'utf8');
  assert.ok(part43.includes('function syncDiscoverWheelListener(enableCoverflowWheel)'), 'app-part-43.js dynamically binds coverflow wheel listener only when needed');
  assert.ok(part43.includes('viewDiscoverEl.removeEventListener(\'wheel\', handleDiscoverCoverflowWheel'), 'app-part-43.js unbinds wheel listener in default home-spotify mode');

  const part45 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-45.js'), 'utf8');
  assert.ok(part45.includes('window.syncDiscoverWheelListener(isAilu)'), 'applyHomeLayout syncs #view-discover wheel listener state');

  const part15 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-15.js'), 'utf8');
  assert.ok(!part15.includes("document.addEventListener('scroll'"), 'app-part-15.js has no global capture scroll listener mutating document.body');
  assert.ok(!part15.includes("classList.add('is-scrolling')"), 'app-part-15.js does not mutate classList on scroll start');

  const part17 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-17.js'), 'utf8');
  assert.match(part17, /el\.mainContent\.addEventListener\('scroll',\s*\(\)\s*=>\s*\{\s*if\s*\(state\.currentView\s*!==\s*'discover'\s*\|\|\s*!state\.searchHasMore/);

  const part48 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-48.js'), 'utf8');
  assert.ok(!part48.includes("feed.addEventListener('scroll'"), 'sidebar library feed does not toggle mask classes on scroll');

  const part10 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-10.js'), 'utf8');
  assert.ok(part10.includes('lyricsWheelInstant = isPreciseTouchpad || !smoothWheelPref'), 'handleLyricsWheel updates 1:1 immediately on touchpad or instant-wheel mode');
});

test('CSS scrollports promote scroll-position layers and eliminate per-row content-visibility height jumps and scroll masks', () => {
  const trackRowsCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/components/track-rows.css'), 'utf8');
  assert.ok(!/content-visibility\s*:\s*auto/i.test(trackRowsCss), 'track-rows.css avoids per-row content-visibility: auto ScrollAnchor jumps');
  assert.match(trackRowsCss, /contain\s*:\s*layout style paint/);

  const base17Css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/parts/base-17.css'), 'utf8');
  assert.match(base17Css, /#main-content,[\s\S]*#sidebar-library-feed,[\s\S]*will-change:\s*scroll-position;/);
  assert.match(base17Css, /scroll-behavior:\s*auto\s*!important;/);

  const base13Css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/parts/base-13.css'), 'utf8');
  assert.ok(!base13Css.includes('.sidebar-library-feed.fade-top'), 'base-13.css removes dynamic fade-top alpha mask on sidebar-library-feed');

  const base08Css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/parts/base-08.css'), 'utf8');
  assert.match(base08Css, /body\.cover-bg-on\s+:is\(\.sidebar,\s*\.playbar,\s*\.top-nav\)\s*\{\s*backdrop-filter:\s*none\s*!important;/);

  const base11Css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/parts/base-11.css'), 'utf8');
  assert.ok(!base11Css.includes('body:is(.has-custom-bg, .has-video-bg, .cover-bg-on) .sidebar'), 'base-11.css does not re-enable blur(24px) on .sidebar when cover-bg-on is active');
});
