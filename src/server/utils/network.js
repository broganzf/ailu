'use strict';

const net = require('net');
const dns = require('dns');

const SAFE_MEDIA_URL = /^https?:\/\//i;

function isSafeMediaUrl(value) {
  return typeof value === 'string' && SAFE_MEDIA_URL.test(value);
}

function ipv4IsPrivate(a, b) {
  if (typeof a === 'string') {
    const parts = a.split('.').map(Number);
    a = parts[0];
    b = parts[1];
  }
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIp(address) {
  const kind = net.isIP(address);
  if (kind === 4) {
    const p = address.split('.').map(Number);
    return ipv4IsPrivate(p[0], p[1]);
  }
  if (kind === 6) {
    const h = address.toLowerCase();
    if (h === '::' || h === '::1') return true;
    if (h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb')) return true;
    if (h.startsWith('fc') || h.startsWith('fd')) return true;
    const mapped = h.match(/^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (mapped) return ipv4IsPrivate(Number(mapped[1]), Number(mapped[2]));
    const mappedHex = h.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      return ipv4IsPrivate((hi >>> 8) & 255, hi & 255);
    }
    return false;
  }
  return true;
}

function normalizeNumericHost(h) {
  if (!h || typeof h !== 'string') return null;
  if (h.includes('.')) {
    const parts = h.split('.');
    if (parts.length === 4 && parts.some(p => /^0[0-7]+$/.test(p) || /^0x[0-9a-f]+$/i.test(p))) {
      const nums = parts.map(p => {
        if (/^0x[0-9a-f]+$/i.test(p)) return parseInt(p, 16);
        if (/^0[0-7]+$/.test(p)) return parseInt(p, 8);
        if (/^\d+$/.test(p)) return parseInt(p, 10);
        return NaN;
      });
      if (nums.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
        return nums.join('.');
      }
    }
  }
  if (/^0[0-7]+$/.test(h) && h.length < 13) {
    const n = parseInt(h, 8);
    if (n >= 0 && n <= 0xffffffff) {
      return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
    }
  }
  if (/^\d+$/.test(h) && h.length < 11) {
    const n = Number(h);
    if (n >= 0 && n <= 0xffffffff) {
      return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
    }
  }
  const hex = h.match(/^0x([0-9a-f]+)$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    if (n >= 0 && n <= 0xffffffff) {
      return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
    }
  }
  return null;
}

const dnsSafeCache = new Map();
const DNS_CACHE_TTL_MS = 5 * 60 * 1000;
const DNS_CACHE_MAX = 300;

function clearDnsSafeCache() {
  dnsSafeCache.clear();
}

async function isPrivateHost(hostname) {
  let host = (hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  const numeric = normalizeNumericHost(host);
  if (numeric) host = numeric;
  if (net.isIP(host)) return isPrivateIp(host);
  const now = Date.now();
  const cached = dnsSafeCache.get(host);
  if (cached && (now - cached.ts) < DNS_CACHE_TTL_MS) {
    return cached.isPrivate;
  }
  try {
    const addrs = await dns.promises.lookup(host, { all: true });
    if (!addrs.length) return true;
    const priv = addrs.some((a) => isPrivateIp(a.address));
    dnsSafeCache.set(host, { isPrivate: priv, ts: Date.now() });
    if (dnsSafeCache.size > DNS_CACHE_MAX) {
      dnsSafeCache.delete(dnsSafeCache.keys().next().value);
    }
    return priv;
  } catch (e) {
    return true;
  }
}

function parseByteRange(rangeHeader, fileSize) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
  if (!match) return null;
  const startRaw = match[1];
  const endRaw = match[2];
  if (startRaw === '' && endRaw === '') return null;
  let start;
  let end;
  if (startRaw === '') {
    const suffix = parseInt(endRaw, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, fileSize - suffix);
    end = fileSize - 1;
  } else {
    start = parseInt(startRaw, 10);
    end = endRaw === '' ? fileSize - 1 : parseInt(endRaw, 10);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= fileSize) return null;
  if (end >= fileSize) end = fileSize - 1;
  return { start, end };
}

function parseRequestUrl(rawUrl) {
  try {
    const u = new URL(rawUrl || '/', 'http://127.0.0.1');
    const query = {};
    for (const key of u.searchParams.keys()) {
      const vals = u.searchParams.getAll(key);
      query[key] = vals.length > 0 ? vals[vals.length - 1] : '';
    }
    return {
      pathname: u.pathname,
      query,
      search: u.search,
      href: u.href
    };
  } catch (_) {
    return { pathname: '/', query: {}, search: '', href: '/' };
  }
}

module.exports = {
  SAFE_MEDIA_URL,
  isSafeMediaUrl,
  ipv4IsPrivate,
  isPrivateIp,
  normalizeNumericHost,
  isPrivateHost,
  clearDnsSafeCache,
  parseByteRange,
  parseRequestUrl
};
