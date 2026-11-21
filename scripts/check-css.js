#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const stylesRoot = path.join(rootDir, 'src/renderer');

function collectCssFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectCssFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.css')) out.push(full);
  }
  return out;
}

function checkCssBraces(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  let depth = 0;
  let inComment = false;
  let quote = null;
  let line = 1;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === '\n') line++;

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }

    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth < 0) {
        return `Unexpected closing '}' at line ${line}`;
      }
    }
  }

  if (inComment) return 'Unclosed CSS comment /* ... */';
  if (depth !== 0) return `Unclosed CSS block (${depth} unclosed '{')`;
  return null;
}

const files = [
  path.join(stylesRoot, 'styles.css'),
  ...collectCssFiles(path.join(stylesRoot, 'styles'))
].filter(f => fs.existsSync(f));

let failures = 0;
for (const file of files) {
  const err = checkCssBraces(file);
  if (err) {
    console.error(`[check-css] ${path.relative(rootDir, file)}: ${err}`);
    failures++;
  }
}

if (failures > 0) {
  process.exit(1);
}

const bundlePath = path.join(stylesRoot, 'app.bundle.js');
if (fs.existsSync(bundlePath)) {
  const bundleSrc = fs.readFileSync(bundlePath, 'utf8');
  if (/\/\/\s*(?:---\s*)?(?:app-part-\d+\.js|feature:\s*)/.test(bundleSrc)) {
    console.error('[check-css] Found leaked feature/part banner comment inside app.bundle.js');
    process.exit(1);
  }
}

console.log(`[check-css] Verified ${files.length} CSS files: OK`);
