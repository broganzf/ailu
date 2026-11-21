'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');

test('settings: index.html consolidates Settings into 7 categories + Account with zero duplicate IDs', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8');
  const navStart = html.indexOf('id="settings-nav"');
  const paneStart = html.indexOf('<div class="settings-pane">', navStart);
  const viewEnd = html.indexOf('</section>', paneStart);
  const settingsChunk = html.slice(navStart, viewEnd);

  const expectedCats = ['general', 'playback', 'appearance', 'lyrics', 'library', 'integrations', 'about', 'account'];
  for (const cat of expectedCats) {
    assert.ok(settingsChunk.includes(`data-cat="${cat}"`), `missing settings category: ${cat}`);
  }

  // Duplicate .ailuacc export/import rows in Storage must be removed (canonical ones live in Account)
  assert.equal(settingsChunk.includes('id="export-account-item"'), false, 'duplicate Storage export-account-item should be removed');
  assert.equal(settingsChunk.includes('id="import-account-item"'), false, 'duplicate Storage import-account-item should be removed');
  assert.ok(settingsChunk.includes('id="btn-acc-export-ailuacc"'), 'canonical Account export button must exist');
  assert.ok(settingsChunk.includes('id="btn-acc-import-ailuacc"'), 'canonical Account import button must exist');

  // New search empty state & appearance reset button
  assert.ok(settingsChunk.includes('id="settings-search-empty"'), 'missing settings search empty state');
  assert.ok(settingsChunk.includes('id="btn-reset-appearance"'), 'missing appearance reset button');

  // Zero duplicate IDs across entire #view-settings
  const ids = [...settingsChunk.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const dups = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual([...new Set(dups)], [], 'duplicate IDs found inside #view-settings');
});

test('settings: #slider-stream-timeout is wired end-to-end in preferences.js and player.js', () => {
  const prefs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/settings/preferences.js'), 'utf8');
  const player = fs.readFileSync(path.join(ROOT, 'src/renderer/features/playback/player.js'), 'utf8');

  assert.ok(prefs.includes('slider-stream-timeout'), 'preferences.js must wire slider-stream-timeout');
  assert.ok(prefs.includes('ailu_stream_timeout'), 'preferences.js must persist ailu_stream_timeout');
  assert.ok(player.includes('ailu_stream_timeout'), 'player.js must read ailu_stream_timeout');
  assert.ok(player.includes('&timeout='), 'player.js must pass timeout query param to /api/stream-info');
});

test('settings: proxy-and-themes.js supports legacy category aliases, search empty state, and appearance reset', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/renderer/features/settings/proxy-and-themes.js'), 'utf8');

  assert.ok(src.includes('LEGACY_CAT_MAP'), 'proxy-and-themes.js must define LEGACY_CAT_MAP');
  assert.ok(src.includes('settings-search-empty'), 'settings search must toggle settings-search-empty');
  assert.ok(src.includes('btn-reset-appearance'), 'proxy-and-themes.js must wire btn-reset-appearance');
});

test('settings: lyrics work in both sidebar and fullscreen by default with accurate callout & shortcut', () => {
  const defaults = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/renderer/defaults.json'), 'utf8'));
  assert.equal(defaults.ailu_lyrics_fullscreen_only, '0', 'lyrics must show in both sidebar and fullscreen by default');

  const stateDom = fs.readFileSync(path.join(ROOT, 'src/renderer/features/shell/state-and-dom.js'), 'utf8');
  assert.ok(stateDom.includes("localStorage.getItem('ailu_lyrics_fullscreen_only') === '1'"), 'isLyricsFullscreenOnly must default to false');

  const shortcuts = fs.readFileSync(path.join(ROOT, 'src/renderer/features/settings/keyboard-shortcuts.js'), 'utf8');
  assert.ok(shortcuts.includes('app.fn.isLyricsFullscreenOnly()'), 'lyrics shortcut must respect fullscreen-only mode');
});
