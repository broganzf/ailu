'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');

test('offline-assets: bundled Material Symbols and Inter .woff2 font files exist', () => {
  const fontsDir = path.join(ROOT, 'assets', 'fonts');
  const expected = [
    'inter-variable.woff2',
    'material-symbols-outlined.woff2',
    'material-symbols-rounded.woff2',
    'material-symbols-sharp.woff2'
  ];
  for (const file of expected) {
    const full = path.join(fontsDir, file);
    assert.equal(fs.existsSync(full), true, `Missing bundled offline font: ${file}`);
    assert.ok(fs.statSync(full).size > 50_000, `Bundled font looks truncated: ${file}`);
  }
});

test('offline-assets: index.html, welcome.html, and tokens.css do not depend on fonts.googleapis.com', () => {
  const files = [
    path.join(ROOT, 'src/renderer/index.html'),
    path.join(ROOT, 'src/renderer/welcome.html'),
    path.join(ROOT, 'src/renderer/styles/variables/tokens.css')
  ];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(
      /(?:href|url)\s*[=(]\s*['"]?https?:\/\/fonts\.googleapis\.com/i.test(text),
      false,
      `${path.relative(ROOT, file)} should not load remote stylesheets from fonts.googleapis.com`
    );
  }
});

test('offline-assets: styles.css imports local fonts.css before tokens.css', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles.css'), 'utf8');
  const fontsIdx = css.indexOf('./styles/variables/fonts.css');
  const tokensIdx = css.indexOf('./styles/variables/tokens.css');
  assert.ok(fontsIdx >= 0, 'styles.css must import ./styles/variables/fonts.css');
  assert.ok(tokensIdx > fontsIdx, 'fonts.css should be imported before tokens.css');
});
