const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { setupStorageAndWindow } = require('../src/main/services/window-state');

test('window-state: getResponsiveWindowBounds returns full workArea when isMaximized is true', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-win-test-'));
  const statePath = path.join(tmpDir, 'window-state.json');
  fs.writeFileSync(statePath, JSON.stringify({
    bounds: { x: 500, y: 300, width: 800, height: 540 },
    isMaximized: true
  }));

  const mockScreen = {
    getPrimaryDisplay: () => ({
      workArea: { x: 0, y: 46, width: 1920, height: 1034 }
    }),
    getDisplayMatching: (b) => ({
      workArea: { x: 0, y: 46, width: 1920, height: 1034 }
    })
  };

  const { getResponsiveWindowBounds } = setupStorageAndWindow({
    windowStatePath: statePath,
    screen: mockScreen,
    ipcMain: { on: () => {}, handle: () => {} },
    app: { getPath: () => tmpDir, on: () => {} }
  });

  const bounds = getResponsiveWindowBounds();
  assert.equal(bounds.x, 0);
  assert.equal(bounds.y, 46);
  assert.equal(bounds.width, 1920);
  assert.equal(bounds.height, 1034);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('window-state: getResponsiveWindowBounds ignores cramped bounds (<960x600) and defaults to comfortable size', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-win-test-'));
  const statePath = path.join(tmpDir, 'window-state.json');
  fs.writeFileSync(statePath, JSON.stringify({
    bounds: { x: 559, y: 290, width: 800, height: 540 },
    isMaximized: false
  }));

  const mockScreen = {
    getPrimaryDisplay: () => ({
      workArea: { x: 0, y: 46, width: 1920, height: 1034 }
    }),
    getDisplayMatching: (b) => ({
      workArea: { x: 0, y: 46, width: 1920, height: 1034 }
    })
  };

  const { getResponsiveWindowBounds } = setupStorageAndWindow({
    windowStatePath: statePath,
    screen: mockScreen,
    ipcMain: { on: () => {}, handle: () => {} },
    app: { getPath: () => tmpDir, on: () => {} }
  });

  const bounds = getResponsiveWindowBounds();
  assert.ok(bounds.width >= 1024, `Width ${bounds.width} should be >= 1024`);
  assert.ok(bounds.height >= 680, `Height ${bounds.height} should be >= 680`);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('window-state: getResponsiveWindowBounds preserves user chosen comfortable bounds', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ailu-win-test-'));
  const statePath = path.join(tmpDir, 'window-state.json');
  fs.writeFileSync(statePath, JSON.stringify({
    bounds: { x: 150, y: 120, width: 1300, height: 850 },
    isMaximized: false
  }));

  const mockScreen = {
    getPrimaryDisplay: () => ({
      workArea: { x: 0, y: 46, width: 1920, height: 1034 }
    }),
    getDisplayMatching: (b) => ({
      workArea: { x: 0, y: 46, width: 1920, height: 1034 }
    })
  };

  const { getResponsiveWindowBounds } = setupStorageAndWindow({
    windowStatePath: statePath,
    screen: mockScreen,
    ipcMain: { on: () => {}, handle: () => {} },
    app: { getPath: () => tmpDir, on: () => {} }
  });

  const bounds = getResponsiveWindowBounds();
  assert.equal(bounds.width, 1300);
  assert.equal(bounds.height, 850);
  assert.equal(bounds.x, 150);
  assert.equal(bounds.y, 120);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
