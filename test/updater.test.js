'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { isNewer, selectReleaseAsset } = require('../src/main/services/updater');

test('updater: isNewer compares semver strings accurately', () => {
  assert.equal(isNewer('0.7.6', '0.7.5'), true);
  assert.equal(isNewer('0.8.0', '0.7.99'), true);
  assert.equal(isNewer('1.0.0', '0.9.9'), true);
  assert.equal(isNewer('0.7.5', '0.7.5'), false);
  assert.equal(isNewer('0.7.4', '0.7.5'), false);
});

test('updater: selectReleaseAsset matches Windows installer, Linux AppImage, and falls back on macOS/deb', () => {
  const assets = [
    { name: 'ailu-0.8.0-win-x64.exe', browser_download_url: 'https://example.com/win.exe' },
    { name: 'ailu-0.8.0-win-x64.exe.blockmap', browser_download_url: 'https://example.com/win.blockmap' },
    { name: 'ailu-0.8.0-linux-x86_64.AppImage', browser_download_url: 'https://example.com/linux.AppImage' },
    { name: 'Ailu-0.8.0-mac-arm64.dmg', browser_download_url: 'https://example.com/mac.dmg' }
  ];

  const win = selectReleaseAsset(assets, 'win32', {});
  assert.equal(win.canInstall, true);
  assert.equal(win.asset.name, 'ailu-0.8.0-win-x64.exe');

  const linuxAppImage = selectReleaseAsset(assets, 'linux', { APPIMAGE: '/opt/ailu.AppImage' });
  assert.equal(linuxAppImage.canInstall, true);
  assert.equal(linuxAppImage.asset.name, 'ailu-0.8.0-linux-x86_64.AppImage');

  const linuxDeb = selectReleaseAsset(assets, 'linux', {});
  assert.equal(linuxDeb.canInstall, false);
  assert.equal(linuxDeb.asset, null);

  const mac = selectReleaseAsset(assets, 'darwin', {});
  assert.equal(mac.canInstall, false);
  assert.equal(mac.asset, null);
});

test('updater: initUpdater is active and not short-circuited with disabled: true', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/main/services/updater.js'), 'utf8');
  assert.equal(src.includes('disabled: true'), false);
  assert.equal(src.includes('no-unreachable'), false);
});
