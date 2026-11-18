'use strict';

const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('../../shared/platform');
const { safeJsonParse } = require('../utils/sanitizers');

function getUserDefaultsPath() {
  return path.join(process.env.AILU_DATA_DIR || DATA_DIR, 'user-defaults.json');
}

function handleGetDefaultSettings(req, res, defaultsFile, userDefaultsFile) {
  let defaults = {};
  try {
    if (defaultsFile && fs.existsSync(defaultsFile)) {
      const bundled = JSON.parse(fs.readFileSync(defaultsFile, 'utf8'));
      if (bundled && typeof bundled === 'object') Object.assign(defaults, bundled);
    }
  } catch (_) {}
  const overridesPath = userDefaultsFile || getUserDefaultsPath();
  try {
    if (overridesPath && fs.existsSync(overridesPath)) {
      const overrides = JSON.parse(fs.readFileSync(overridesPath, 'utf8'));
      if (overrides && typeof overrides === 'object') Object.assign(defaults, overrides);
    }
  } catch (_) {}
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ success: true, defaults, isOwnerEnv: false }));
  return true;
}

function handleSaveDefaultSettings(req, res, defaultsFile, maxBodyBytes = 2 * 1024 * 1024, userDefaultsFile) {
  let body = '';
  req.on('data', chunk => {
    if (res.writableEnded) return;
    body += chunk;
    if (body.length > maxBodyBytes) {
      body = '';
      req.removeAllListeners('data');
      req.removeAllListeners('end');
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'payload too large' }));
      req.resume();
    }
  });
  req.on('end', () => {
    try {
      const payload = safeJsonParse(body, {});
      const defaults = payload && typeof payload.defaults === 'object' && payload.defaults !== null ? payload.defaults : {};
      const overridesPath = userDefaultsFile || getUserDefaultsPath();
      const targetPath = (!defaultsFile || defaultsFile.includes('app.asar')) ? overridesPath : defaultsFile;
      const writeAtomically = (destPath) => {
        const dir = path.dirname(destPath);
        if (dir && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const tmp = `${destPath}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(defaults, null, 2), { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tmp, destPath);
      };
      try {
        writeAtomically(targetPath);
        if (targetPath !== overridesPath && overridesPath) {
          try { writeAtomically(overridesPath); } catch (_) {}
        }
      } catch (_) {
        writeAtomically(overridesPath);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
  });
  return true;
}

module.exports = {
  handleGetDefaultSettings,
  handleSaveDefaultSettings
};
