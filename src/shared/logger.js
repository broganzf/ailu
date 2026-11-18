const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./platform');

const LOG_DIR = path.join(DATA_DIR, 'logs');
const LOG_PATH = path.join(LOG_DIR, 'ailu.log');
const MAX_BYTES = 1024 * 1024;

try {
  fs.mkdirSync(LOG_DIR, { recursive: true });
} catch (_) {}

function redact(text) {
  return String(text || '')
    .replace(/([a-z0-9+.-]+:\/\/)([^/@\s]+@)/gi, '$1[REDACTED]@')
    .replace(/(--ailu-token=|x-ailu-token["':\s]+)[^\s"',}]+/gi, '$1[REDACTED]');
}

function serializeMeta(meta) {
  if (meta === undefined || meta === null) return '';
  if (meta instanceof Error) return meta.stack || meta.message || String(meta);
  if (typeof meta === 'string') return meta;
  try {
    return JSON.stringify(meta);
  } catch (_) {
    return String(meta);
  }
}

function rotate() {
  try {
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > MAX_BYTES) {
      fs.renameSync(LOG_PATH, `${LOG_PATH}.1`);
    }
  } catch (_) {}
}

function log(level, message, meta) {
  try {
    rotate();
    const metaStr = serializeMeta(meta);
    const combined = metaStr ? `${String(message)} ${metaStr}` : String(message);
    const clean = redact(combined).replace(/[\r\n]+/g, ' ').slice(0, 800);
    const lvl = String(level || 'INFO').toUpperCase();
    fs.appendFileSync(LOG_PATH, `${new Date().toISOString()} [${lvl}] ${clean}\n`, { mode: 0o600 });
  } catch (_) {
    try {
      fs.mkdirSync(LOG_DIR, { recursive: true });
    } catch (__) {}
  }
}

const info = (msg, meta) => log('INFO', msg, meta);
const warn = (msg, meta) => log('WARN', msg, meta);
const error = (msg, meta) => log('ERROR', msg, meta);

function tail(lines) {
  try {
    return fs.readFileSync(LOG_PATH, 'utf8').split('\n').filter(Boolean).slice(-lines);
  } catch (_) {
    return [];
  }
}

module.exports = { log, info, warn, error, tail, redact, LOG_DIR };
