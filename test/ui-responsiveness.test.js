"use strict";

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('CSS compositor & hover responsiveness invariants hold across stylesheets and defaults', () => {
  const stylesCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles.css'), 'utf8');
  const lyricsBaseIdx = stylesCss.indexOf("lyrics-and-visualizer.css");
  const masterIdx = stylesCss.indexOf("master-overrides.css");
  const overridesIdx = stylesCss.indexOf("search-v2-and-artist-overrides.css");
  assert.ok(lyricsBaseIdx !== -1 && masterIdx !== -1 && overridesIdx !== -1, 'styles.css imports lyrics-mode-and-visualizer, master-overrides, and search-v2-and-artist-overrides');
  assert.ok(masterIdx > lyricsBaseIdx && masterIdx < overridesIdx, 'master-overrides.css is imported after base layer and before search-v2-and-artist-overrides.css');

  const masterCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/overrides/master-overrides.css'), 'utf8');
  const actionsRuleMatch = masterCss.match(/\.track-row:not\(:hover\)\s+\.track-row-actions\s*\{([^}]*)\}/);
  assert.ok(actionsRuleMatch, 'master-overrides.css defines .track-row:not(:hover) .track-row-actions');
  assert.ok(!/display\s*:\s*none/i.test(actionsRuleMatch[1]), '.track-row-actions hover toggle must not use display: none (reflow)');
  assert.match(actionsRuleMatch[1], /opacity\s*:\s*0\s*!important/i);
  assert.match(actionsRuleMatch[1], /pointer-events\s*:\s*none\s*!important/i);

  const lyricsBaseCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/views/lyrics-and-visualizer.css'), 'utf8');
  assert.ok(!lyricsBaseCss.includes('.track-row:has('), 'lyrics-and-visualizer.css avoids expensive .track-row:has(...) relational selectors');
  assert.ok(lyricsBaseCss.includes('.track-row.is-fav .track-row-actions'), 'lyrics-and-visualizer.css uses .track-row.is-fav class');

  const overridesCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/overrides/search-v2-and-artist-overrides.css'), 'utf8');
  assert.match(overridesCss, /\.track-row\s*\{\s*contain:\s*layout style paint;\s*\}/);
  assert.match(overridesCss, /\.sb-lib-row\s*\{\s*contain:\s*layout style paint;\s*\}/);
  assert.match(overridesCss, /body\.perf[\s\S]*backdrop-filter\s*:\s*none\s*!important/);

  const editorSyncCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/components/audio-editor-and-sync-ui.css'), 'utf8');
  assert.match(editorSyncCss, /body:not\(\.is-playing\)\s+\.cover-bg-blob[\s\S]*animation-play-state\s*:\s*paused\s*!important/);
  assert.match(editorSyncCss, /body\.is-scrolling\s+\.cover-bg-blob[\s\S]*animation-play-state\s*:\s*paused\s*!important/);

  const defaults = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/renderer/defaults.json'), 'utf8'));
  assert.equal(defaults.ailu_panel_blur, '18');
});

test('Delta-only storage-save-patch IPC merges mutated keys onto disk without full-library re-serialization', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-storage-patch-'));
  const storageFile = path.join(tmpDir, 'storage.json');
  const cacheFile = path.join(tmpDir, 'cache.json');
  const windowStateFile = path.join(tmpDir, 'window-state.json');

  try {
    fs.writeFileSync(storageFile, JSON.stringify({
      ailu_user_initialized_v1: '1',
      ailu_flat_prog_default_v1: '1',
      ailu_playlists: JSON.stringify([{ id: 'pl-1', name: 'Big Library' }]),
      ailu_volume: '0.75',
      obsolete_key: 'remove-me'
    }), 'utf8');

    const ipcMock = new EventEmitter();
    ipcMock.handle = () => {};

    const { setupStorageAndWindow } = require('../src/main/services/window-state');
    setupStorageAndWindow({
      getMainWindow: () => null,
      app: { on: () => {}, getPath: () => tmpDir },
      screen: { getAllDisplays: () => [] },
      ipcMain: ipcMock,
      windowStatePath: windowStateFile,
      CACHE_FILE: cacheFile,
      FALLBACK_STORAGE_FILE: storageFile
    });

    // Verify bootstrap-storage.js emits delta-only storageSavePatch calls and fires __ailuOnStorageKeyWrite
    const bootstrapSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/core/bootstrap-storage.js'), 'utf8');
    const patchesSent = [];
    const changedKeys = [];
    function FakeStorage() {}
    FakeStorage.prototype.getItem = () => null;
    FakeStorage.prototype.setItem = () => {};
    FakeStorage.prototype.removeItem = () => {};
    FakeStorage.prototype.clear = () => {};
    FakeStorage.prototype.key = () => null;
    const fakeLocalStorage = new FakeStorage();

    let scheduledFn = null;
    const sandboxWindow = {
      localStorage: fakeLocalStorage,
      addEventListener: () => {},
      __ailuOnStorageKeyWrite: (k) => changedKeys.push(k),
      electronAPI: {
        storageInitSync: () => {
          const ev = {};
          ipcMock.emit('storage-get-all-sync', ev);
          return ev.returnValue;
        },
        storageSaveBatch: () => { throw new Error('Should use storageSavePatch instead of full storageSaveBatch'); },
        storageSavePatch: (patch) => {
          patchesSent.push(patch);
          ipcMock.emit('storage-save-patch', {}, patch);
        },
        storageSaveSync: (data) => {
          const ev = {};
          ipcMock.emit('storage-save-sync', ev, data);
        }
      }
    };

    vm.runInNewContext(bootstrapSrc, {
      window: sandboxWindow,
      localStorage: fakeLocalStorage,
      Storage: FakeStorage,
      Object,
      Array,
      Set,
      String,
      JSON,
      Date,
      setTimeout: (fn) => { scheduledFn = fn; return 1; },
      clearTimeout: () => { scheduledFn = null; }
    });

    assert.equal(FakeStorage.prototype.getItem.call(fakeLocalStorage, 'ailu_volume'), '0.75');
    FakeStorage.prototype.setItem.call(fakeLocalStorage, 'ailu_volume', '0.42');
    FakeStorage.prototype.removeItem.call(fakeLocalStorage, 'obsolete_key');
    assert.ok(scheduledFn, 'flushAsync scheduled a debounced patch');
    scheduledFn();

    assert.equal(patchesSent.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(patchesSent[0])), {
      set: { ailu_volume: '0.42' },
      del: ['obsolete_key'],
      clear: false
    });
    assert.deepEqual(changedKeys, ['ailu_volume', 'obsolete_key']);

    // Wait for window-state.js 250ms debounce + async atomic disk write
    await new Promise((r) => setTimeout(r, 340));

    const persisted = JSON.parse(fs.readFileSync(storageFile, 'utf8'));
    assert.equal(persisted.ailu_volume, '0.42');
    assert.equal(persisted.ailu_playlists, JSON.stringify([{ id: 'pl-1', name: 'Big Library' }]), 'Unmodified large keys remain intact on disk');
    assert.equal(persisted.obsolete_key, undefined, 'Deleted keys are removed from disk');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Renderer & Electron main-thread responsiveness invariants hold across feature files', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/shell/sidebar-and-offline.js'), 'utf8');
  assert.ok(!bootSrc.includes('ailu-pack3-master-overrides'), 'sidebar-offline-boot.js no longer injects duplicate 31KB runtime master-overrides <style>');
  assert.ok(bootSrc.includes('requestAnimationFrame'), 'sidebar-offline-boot.js coalesces hero pointermove inside requestAnimationFrame');
  assert.ok(!bootSrc.includes("attributeFilter: ['style']"), 'sidebar-offline-boot.js does not observe documentElement style mutations');
  assert.ok(bootSrc.includes('INDICATOR_SCOPE_SEL'), 'sidebar-offline-boot.js scopes indicator click/input handlers to pill containers');
  assert.ok(bootSrc.includes('spHomeObs.takeRecords()'), 'sidebar-offline-boot.js drains self-inflicted mutations in #sp-home observer');

  const trackRowsSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/features/library/track-rows.js'), 'utf8');
  assert.ok(trackRowsSrc.includes('getFavoriteCanonicalSet()'), 'renderTracks uses O(1) memoized favorite Set lookup');
  assert.ok(trackRowsSrc.includes('loading="lazy"'), 'renderTracks lazy-loads offscreen track artwork');
  assert.ok(trackRowsSrc.includes('VIRTUAL_THRESHOLD'), 'renderTracks uses windowed virtualization for large track lists');
  assert.ok(trackRowsSrc.includes('ensureTrackContainerDelegated'), 'track-rows.js delegates row events at the container level');

  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8');
  assert.equal(html.includes('lottie.min.js'), false, 'index.html must not eagerly load 299KB lottie.min.js before DOMContentLoaded');

  const cssBundle = fs.readFileSync(path.join(ROOT, 'src/renderer/styles.bundle.css'), 'utf8');
  assert.equal(cssBundle.includes('.main-content:has('), false, 'styles.bundle.css must not use expensive scrollport-level .main-content:has(...) selectors');
  assert.equal(cssBundle.includes('body:has(.rail-drawer.open)'), false, 'styles.bundle.css must not use body:has(...)');
  assert.equal(cssBundle.includes('.track-row-title:has('), false, 'styles.bundle.css must not use per-row .track-row-title:has(...)');

  const mainJs = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  assert.ok(!mainJs.includes('AudioServiceOutOfProcess'), 'main.js keeps Chromium AudioServiceOutOfProcess isolated out of main process');
  assert.ok(mainJs.includes('*://*.googlevideo.com/*'), 'main.js scopes CORS header rewriting strictly to googlevideo.com');
});
