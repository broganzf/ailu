'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  computeMenuPosition,
  normalizeMenuItems
} = require('../src/renderer/modules/context-menu');

test('normalizeMenuItems strips empty sections, empty submenus, and redundant dividers', () => {
  const cleaned = normalizeMenuItems([
    { divider: true },
    { section: 'Empty Section' },
    { section: 'Library' },
    { id: 'playlist', label: 'Add to playlist' },
    { id: 'empty-sub', label: 'No children', submenu: [] },
    { divider: true },
    { divider: true },
    { section: 'Another Empty' },
    { divider: true },
    { id: 'block', label: 'Block', submenu: [{ divider: true }, { id: 'b1', label: 'Block track' }, { divider: true }] },
    { divider: true }
  ]);

  assert.equal(cleaned.length, 4);
  assert.deepEqual(cleaned.map(i => i.section || i.id || 'divider'), ['Library', 'playlist', 'divider', 'block']);
  assert.equal(cleaned[3].submenu.length, 1);
  assert.equal(cleaned[3].submenu[0].id, 'b1');
});

test('computeMenuPosition clamps main menu within viewport bounds', () => {
  const pos = computeMenuPosition(
    { x: 1200, y: 760 },
    { width: 240, height: 300 },
    { width: 1280, height: 800 },
    8
  );
  assert.equal(pos.x, 960);
  assert.equal(pos.y, 460);

  const clampedTopLeft = computeMenuPosition(
    { x: -50, y: -20 },
    { width: 240, height: 300 },
    { width: 1280, height: 800 },
    8
  );
  assert.equal(clampedTopLeft.x, 8);
  assert.equal(clampedTopLeft.y, 8);
});

test('computeMenuPosition opens submenus to the right by default and flips left near right edge', () => {
  const openRight = computeMenuPosition(
    { isSubmenu: true, left: 200, right: 440, top: 150 },
    { width: 220, height: 160 },
    { width: 1280, height: 800 },
    8
  );
  assert.equal(openRight.x, 444);
  assert.equal(openRight.y, 144);

  const flipLeft = computeMenuPosition(
    { isSubmenu: true, left: 1020, right: 1260, top: 700 },
    { width: 220, height: 160 },
    { width: 1280, height: 800 },
    8
  );
  assert.equal(flipLeft.x, 796);
  assert.equal(flipLeft.y, 632);
});
