"use strict";

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { cookieJarHasYtLogin } = require('../../shared/platform');

let DATA_DIR = '';
let YT_COOKIES_FILE = '';

function initYtServerAuthController(deps) {
  if (deps.DATA_DIR) DATA_DIR = deps.DATA_DIR;
  if (deps.YT_COOKIES_FILE) YT_COOKIES_FILE = deps.YT_COOKIES_FILE;
  else if (DATA_DIR) YT_COOKIES_FILE = path.join(DATA_DIR, 'yt-cookies.txt');
}

let ytCookieCache = { mtime: -1, valid: false };
function hasYtLoginCookies() {
  try {
    if (!fs.existsSync(YT_COOKIES_FILE)) {
      ytCookieCache = { mtime: -1, valid: false };
      return false;
    }
    const stat = fs.statSync(YT_COOKIES_FILE);
    if (stat.mtimeMs === ytCookieCache.mtime) return ytCookieCache.valid;
    const txt = fs.readFileSync(YT_COOKIES_FILE, 'utf8');
    const valid = cookieJarHasYtLogin(txt);
    ytCookieCache = { mtime: stat.mtimeMs, valid };
    return valid;
  } catch (_) {
    return false;
  }
}

function getYtAuthHeaders(origin = 'https://www.youtube.com') {
  try {
    if (!fs.existsSync(YT_COOKIES_FILE)) return null;
    const raw = fs.readFileSync(YT_COOKIES_FILE, 'utf8');
    const cookiePairs = [];
    let sapisid = '';
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const parts = trimmed.split('\t');
      if (parts.length >= 7) {
        const domain = parts[0];
        const name = parts[5];
        const val = parts[6];
        if (domain.includes('youtube.com')) {
          cookiePairs.push(`${name}=${val}`);
          if (name === 'SAPISID' || (!sapisid && name === '__Secure-3PAPISID')) {
            sapisid = val;
          }
        }
      }
    }
    if (!sapisid || !cookiePairs.length) return null;
    const ts = Math.floor(Date.now() / 1000);
    const hash = crypto.createHash('sha1').update(`${ts} ${sapisid} ${origin}`).digest('hex');
    return {
      'Cookie': cookiePairs.join('; '),
      'Authorization': `SAPISIDHASH ${ts}_${hash}`,
      'Origin': origin,
      'X-Origin': origin,
      'X-Goog-AuthUser': '0'
    };
  } catch (_) {
    return null;
  }
}


module.exports = {
  initYtServerAuthController,
  hasYtLoginCookies,
  getYtAuthHeaders
};
