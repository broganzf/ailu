'use strict';

const fs = require('fs');
const { safeJsonParse } = require('../utils/sanitizers');

function handleGetDefaultSettings(req, res, defaultsFile) {
  let defaults = {};
  try {
    if (fs.existsSync(defaultsFile)) {
      defaults = JSON.parse(fs.readFileSync(defaultsFile, 'utf8'));
    }
  } catch (_) {}
  res.writeHead(200, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify({ success: true, defaults, isOwnerEnv: fs.existsSync('/home/rootless') }));
}

function handleSaveDefaultSettings(req, res, defaultsFile, maxBodyBytes) {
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
      fs.writeFileSync(defaultsFile, JSON.stringify(defaults, null, 2), 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: true }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: err.message }));
    }
  });
}

module.exports = {
  handleGetDefaultSettings,
  handleSaveDefaultSettings
};
