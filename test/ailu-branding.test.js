"use strict";

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'vendor']);
const SKIP_FILES = new Set(['hls.min.js', 'lottie.min.js', 'app.bundle.js', 'app.bundle.js.map', 'styles.bundle.css', 'package-lock.json']);
const BINARY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.icns', '.woff', '.woff2', '.ttf', '.otf', '.mp3', '.wav', '.ogg']);

function collectTextFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('dist-')) {
        collectTextFiles(path.join(dir, entry.name), out);
      }
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(entry.name)) continue;
      if (BINARY_EXTS.has(path.extname(entry.name).toLowerCase())) continue;
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

const ALLOWED_RIFF_MAGIC_PATTERNS = [
  /writeString\(0,\s*['"]RIFF['"]\)/,
  /writeStr\(0,\s*['"]RIFF['"]\)/,
  /toString\(['"]ascii['"],\s*0,\s*4\)\s*===\s*['"]RIFF['"]/
];

test('Repository contains zero legacy Riff / rfacc / RFAC / rootscripts branding references (preserving only WAV/WebP RIFF magic bytes)', () => {
  const files = collectTextFiles(ROOT).filter(f => path.resolve(f) !== path.resolve(__filename));
  const violations = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!/riff|рифф|rfacc|\bRFAC\b|rootscripts/i.test(line)) continue;
      const isBinaryMagic = ALLOWED_RIFF_MAGIC_PATTERNS.some(re => re.test(line));
      if (!isBinaryMagic) {
        violations.push(`${rel}:${i + 1}: ${line.trim().slice(0, 140)}`);
      }
    }
  }

  assert.deepEqual(violations, [], `Unexpected legacy branding references found:\n${violations.join('\n')}`);
});
