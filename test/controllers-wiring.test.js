'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('controllers-wiring: all server controllers load without syntax or top-level reference errors', () => {
  const controllersDir = path.join(__dirname, '../src/server/controllers');
  const files = fs.readdirSync(controllersDir).filter((f) => f.endsWith('.js')).sort();
  assert.ok(files.length > 0, 'Expected controller files');

  for (const file of files) {
    const mod = require(path.join(controllersDir, file));
    assert.ok(mod && typeof mod === 'object', `Expected ${file} to export an object`);
  }
});
