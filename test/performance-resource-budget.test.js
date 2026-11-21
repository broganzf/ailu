'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { streamHeadCache, trimStreamHeadCache } = require('../src/server/utils/stream-head-cache');
const { trimServerMemory } = require('../src/server/server');

const ROOT = path.resolve(__dirname, '..');

test('performance: main.js caps V8 heap, implements memory trimming, and toggles backgroundThrottling dynamically', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  assert.match(mainSrc, /--max-old-space-size=512/);
  assert.equal(mainSrc.includes('CalculateNativeWinOcclusion'), false, 'Windows occlusion detection should stay enabled');
  assert.equal(/function performAppMemoryTrim\(\)\s*\{\s*\}/.test(mainSrc), false, 'performAppMemoryTrim must not be a no-op');
  assert.ok(mainSrc.includes('setBackgroundThrottling(true)'), 'minimize/hide must enable backgroundThrottling');
  assert.ok(mainSrc.includes('setBackgroundThrottling(false)'), 'restore/show must disable backgroundThrottling');
  assert.ok(mainSrc.includes('trimServerMemory'), 'main.js must invoke trimServerMemory during memory trims');
});

test('performance: audio.js lazily allocates ConvolverNode, disconnects levelAnalyser when off, and suspends within 5s', () => {
  const audioSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/core/audio.js'), 'utf8');
  assert.ok(audioSrc.includes('this.convolverNode = null;'), 'ConvolverNode should be lazily allocated');
  assert.ok(audioSrc.includes('setNormalizeEnabled(enabled)'), 'AudioEngine must expose on-demand setNormalizeEnabled');
  assert.match(audioSrc, /suspendAudioContextDebounced\(delayMs = 5000\)/);
});

test('performance: renderer replaces always-on 100ms normalization interval and wires clearWebFrameCache on hide', () => {
  const playbackSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/playback/visualizer-and-clock.js'), 'utf8');
  assert.equal(playbackSrc.includes('}, 100);'), false, 'Must not run permanent 100ms normalization interval');
  assert.ok(playbackSrc.includes('syncLevelWatcher'), 'Normalization watcher must be event-driven');
  assert.ok(playbackSrc.includes('clearWebFrameCache'), 'Renderer must clear WebFrame cache on hide/memory-trim');
  assert.ok(playbackSrc.includes('onMemoryTrim'), 'Renderer must subscribe to main-process memory-trim IPC');

  const miniPlayerCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/layout/mini-player.css'), 'utf8');
  assert.match(miniPlayerCss, /body\.hidden-window \*[\s\S]*will-change:\s*auto\s*!important/);
  assert.match(miniPlayerCss, /body\.hidden-window \*[\s\S]*backdrop-filter:\s*none\s*!important/);
});

test('performance: server trimStreamHeadCache and trimServerMemory shrink idle buffers without dropping active readers', () => {
  streamHeadCache.clear();
  try {
    const now = Date.now();
    streamHeadCache.set('idle-1', { readers: 0, createdAt: now, chunks: [Buffer.alloc(1024)] });
    streamHeadCache.set('idle-2', { readers: 0, createdAt: now, chunks: [Buffer.alloc(1024)] });
    streamHeadCache.set('idle-3', { readers: 0, createdAt: now, chunks: [Buffer.alloc(1024)] });
    streamHeadCache.set('active-1', { readers: 1, createdAt: now, chunks: [Buffer.alloc(1024)] });

    trimStreamHeadCache(2);
    assert.equal(streamHeadCache.size, 2);
    assert.equal(streamHeadCache.has('active-1'), true, 'Active reader entry must never be evicted');

    assert.doesNotThrow(() => trimServerMemory());
  } finally {
    streamHeadCache.clear();
  }
});

test('startup: main.js boots BrowserWindow in parallel with lazy server start and defers non-critical subsystems', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  assert.equal(mainSrc.includes('serverPort = await startServer('), false, 'createWindow must not block BrowserWindow on await startServer');
  assert.ok(mainSrc.includes('ensureServerStarted'), 'main.js must start internal server asynchronously');
  assert.ok(mainSrc.includes('runDeferredMainStartup'), 'main.js must defer tray/Discord/updater startup');
});

test('startup: renderer ships minified app.bundle.js, single styles.bundle.css, and lazy-loads hls.min.js', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8');
  assert.ok(html.includes('href="styles.bundle.css"'), 'index.html must load single bundled styles.bundle.css');
  assert.equal(html.includes('hls.min.js'), false, 'index.html must not synchronously load 618KB hls.min.js');

  const bundleStat = fs.statSync(path.join(ROOT, 'src/renderer/app.bundle.js'));
  assert.ok(bundleStat.size < 1.65 * 1024 * 1024, `Minified app.bundle.js (including bundled core libs) should be < 1.65 MB (got ${(bundleStat.size / 1024 / 1024).toFixed(2)} MB)`);

  const cssBundlePath = path.join(ROOT, 'src/renderer/styles.bundle.css');
  assert.equal(fs.existsSync(cssBundlePath), true, 'styles.bundle.css must be generated by build-renderer.js');
  const cssBundle = fs.readFileSync(cssBundlePath, 'utf8');
  assert.equal(/@import\s+url\(/i.test(cssBundle), false, 'styles.bundle.css must have zero @import directives');
  assert.equal(cssBundle.includes('../../../../assets/'), false, 'styles.bundle.css must normalize deep relative asset URLs');
  assert.ok(cssBundle.includes('../../assets/fonts/material-symbols-outlined.woff2'), 'styles.bundle.css must reference bundled offline fonts');
});
