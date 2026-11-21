#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const pkgPath = path.join(rootDir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

const BUNDLE_BUDGETS = [
  { relPath: 'src/renderer/app.bundle.js', maxKb: 1450 },
  { relPath: 'src/renderer/styles.bundle.css', maxKb: 600 },
  { relPath: 'src/renderer/index.bundle.html', maxKb: 315 },
];

const MAX_ELECTRON_LANGUAGES = 10;
const REQUIRED_BUILD_EXCLUSIONS = [
  '!src/renderer/styles/**/*',
  '!src/renderer/index.html',
];

const results = [];

function record(check, current, budget, passed, detail = '') {
  results.push({ check, current, budget, passed, detail });
}

// 1. Bundle size checks
for (const { relPath, maxKb } of BUNDLE_BUDGETS) {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) {
    record(relPath, 'MISSING', `<= ${maxKb} KB`, false, 'File does not exist (run npm run build)');
    continue;
  }
  const bytes = fs.statSync(fullPath).size;
  const kb = bytes / 1024;
  const passed = kb <= maxKb;
  record(relPath, `${kb.toFixed(1)} KB`, `<= ${maxKb} KB`, passed);
}

// 2. build.electronLanguages check
const langs = pkg.build && pkg.build.electronLanguages;
const langsValid = Array.isArray(langs) && langs.length > 0 && langs.length <= MAX_ELECTRON_LANGUAGES;
record(
  'build.electronLanguages',
  Array.isArray(langs) ? `${langs.length} (${langs.join(', ')})` : String(langs),
  `1..${MAX_ELECTRON_LANGUAGES} locales`,
  langsValid
);

// 3. build.files exclusions check
const buildFiles = (pkg.build && Array.isArray(pkg.build.files)) ? pkg.build.files : [];
for (const exclusion of REQUIRED_BUILD_EXCLUSIONS) {
  const present = buildFiles.includes(exclusion);
  record(
    `build.files excludes ${exclusion}`,
    present ? 'present' : 'missing',
    'present',
    present
  );
}

// 4. vendor/monaco absence check
const monacoPath = path.join(rootDir, 'vendor/monaco');
const monacoExists = fs.existsSync(monacoPath);
record(
  'vendor/monaco',
  monacoExists ? 'exists' : 'absent',
  'absent',
  !monacoExists
);

// 5. cfonts dependency absence check
const deps = pkg.dependencies || {};
const hasCfonts = Object.prototype.hasOwnProperty.call(deps, 'cfonts');
record(
  'dependencies.cfonts',
  hasCfonts ? deps.cfonts : 'absent',
  'absent',
  !hasCfonts
);

// Print summary table
const col1 = Math.max('Check'.length, ...results.map(r => r.check.length));
const col2 = Math.max('Current'.length, ...results.map(r => r.current.length));
const col3 = Math.max('Budget'.length, ...results.map(r => r.budget.length));
const col4 = 'Status'.length;

const pad = (str, len) => str.padEnd(len, ' ');
const sep = `${'-'.repeat(col1)}  ${'-'.repeat(col2)}  ${'-'.repeat(col3)}  ${'-'.repeat(col4)}`;

console.log('[check-size-budget] Size & Packaging Budget Summary:');
console.log(`${pad('Check', col1)}  ${pad('Current', col2)}  ${pad('Budget', col3)}  ${pad('Status', col4)}`);
console.log(sep);

let failures = 0;
for (const r of results) {
  const status = r.passed ? 'PASS' : 'FAIL';
  if (!r.passed) failures++;
  const line = `${pad(r.check, col1)}  ${pad(r.current, col2)}  ${pad(r.budget, col3)}  ${pad(status, col4)}`;
  console.log(r.detail ? `${line}  (${r.detail})` : line);
}

console.log(sep);
if (failures > 0) {
  console.error(`[check-size-budget] FAILED: ${failures} budget violation(s) detected.`);
  process.exit(1);
}

console.log(`[check-size-budget] PASSED: all ${results.length} checks within budget.`);
