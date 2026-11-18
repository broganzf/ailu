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
  const base16Idx = stylesCss.indexOf("base-16.css");
  const masterIdx = stylesCss.indexOf("master-overrides.css");
  const base17Idx = stylesCss.indexOf("base-17.css");
  assert.ok(base16Idx !== -1 && masterIdx !== -1 && base17Idx !== -1, 'styles.css imports base-16, master-overrides, and base-17');
  assert.ok(masterIdx > base16Idx && masterIdx < base17Idx, 'master-overrides.css is imported after base-16.css and before base-17.css');

  const masterCss = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/components/master-overrides.css'), 'utf8');
  const actionsRuleMatch = masterCss.match(/\.track-row:not\(:hover\)\s+\.track-row-actions\s*\{([^}]*)\}/);
  assert.ok(actionsRuleMatch, 'master-overrides.css defines .track-row:not(:hover) .track-row-actions');
  assert.ok(!/display\s*:\s*none/i.test(actionsRuleMatch[1]), '.track-row-actions hover toggle must not use display: none (reflow)');
  assert.match(actionsRuleMatch[1], /opacity\s*:\s*0\s*!important/i);
  assert.match(actionsRuleMatch[1], /pointer-events\s*:\s*none\s*!important/i);

  const base16Css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/parts/base-16.css'), 'utf8');
  assert.ok(!base16Css.includes('.track-row:has('), 'base-16.css avoids expensive .track-row:has(...) relational selectors');
  assert.ok(base16Css.includes('.track-row.is-fav .track-row-actions'), 'base-16.css uses .track-row.is-fav class');

  const base17Css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/parts/base-17.css'), 'utf8');
  assert.match(base17Css, /\.track-row\s*\{\s*contain:\s*layout style paint;\s*\}/);
  assert.match(base17Css, /\.sb-lib-row\s*\{\s*contain:\s*layout style paint;\s*\}/);
  assert.match(base17Css, /body\.perf[\s\S]*backdrop-filter\s*:\s*none\s*!important/);

  const pack22Css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/components/pack2-2.css'), 'utf8');
  assert.match(pack22Css, /body:not\(\.is-playing\)\s+\.cover-bg-blob[\s\S]*animation-play-state\s*:\s*paused\s*!important/);
  assert.match(pack22Css, /body\.is-scrolling\s+\.cover-bg-blob[\s\S]*animation-play-state\s*:\s*paused\s*!important/);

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

    const { setupStorageAndWindow } = require('../src/main/window-state');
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
    const bootstrapSrc = fs.readFileSync(path.join(ROOT, 'src/renderer/bootstrap-storage.js'), 'utf8');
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

test('Renderer & Electron main-thread responsiveness invariants hold across part files', () => {
  const part49 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-49.js'), 'utf8');
  assert.ok(!part49.includes('ailu-pack3-master-overrides'), 'app-part-49.js no longer injects duplicate 31KB runtime master-overrides <style>');
  assert.ok(part49.includes('requestAnimationFrame'), 'app-part-49.js coalesces hero pointermove inside requestAnimationFrame');

  const part50 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-50.js'), 'utf8');
  assert.ok(!part50.includes("attributeFilter: ['style']"), 'app-part-50.js does not observe documentElement style mutations');
  assert.ok(part50.includes('INDICATOR_SCOPE_SEL'), 'app-part-50.js scopes indicator click/input handlers to pill containers');
  assert.ok(part50.includes('spHomeObs.takeRecords()'), 'app-part-50.js drains self-inflicted mutations in #sp-home observer');

  const part19 = fs.readFileSync(path.join(ROOT, 'src/renderer/parts/app-part-19.js'), 'utf8');
  assert.ok(part19.includes('getFavoriteCanonicalSet()'), 'renderTracks uses O(1) memoized favorite Set lookup');
  assert.ok(part19.includes('loading="lazy"'), 'renderTracks lazy-loads offscreen track artwork');
  assert.ok(part19.includes('CHUNK_SIZE = 90'), 'renderTracks progressively chunks large track lists across animation frames');

  const mainJs = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  assert.ok(!mainJs.includes('AudioServiceOutOfProcess'), 'main.js keeps Chromium AudioServiceOutOfProcess isolated out of main process');
  assert.ok(mainJs.includes('*://*.googlevideo.com/*'), 'main.js scopes CORS header rewriting strictly to googlevideo.com');
});
