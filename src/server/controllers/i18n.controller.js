'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { DATA_DIR } = require('../../shared/platform');
const { safeJsonParse } = require('../utils/sanitizers');

const I18N_DIR = path.join(DATA_DIR, 'i18n');
try { fs.mkdirSync(I18N_DIR, { recursive: true }); } catch (_) {}

const I18N_FIX = {
  ru: {
    'Home': 'Главная',
    'Library': 'Медиатека',
    'Liked Songs': 'Любимые треки',
    'Playlists': 'Плейлисты',
    'Tracks': 'Треки',
    'Search': 'Поиск',
    'Settings': 'Настройки'
  }
};

function i18nValueBroken(key, value) {
  if (!value || typeof value !== 'string') return true;
  const v = value.trim();
  if (!v) return true;
  if (/https?:\/\//i.test(v) || v.includes('linux.do')) return true;
  if (v.length > 200 && key.length < 50) return true;
  return false;
}

let MAX_BODY_BYTES = 10 * 1024 * 1024;
let keepAliveHttpsAgent = undefined;

function initI18nController(opts = {}) {
  if (opts.MAX_BODY_BYTES) MAX_BODY_BYTES = opts.MAX_BODY_BYTES;
  if (opts.keepAliveHttpsAgent) keepAliveHttpsAgent = opts.keepAliveHttpsAgent;
}

const DEEPL_LANG_MAP = {
  'en': 'EN', 'ru': 'RU', 'uk': 'UK', 'de': 'DE', 'fr': 'FR',
  'es': 'ES', 'it': 'IT', 'pt': 'PT', 'pl': 'PL', 'nl': 'NL',
  'ja': 'JA', 'zh-CN': 'ZH', 'zh-TW': 'ZH', 'ko': 'KO', 'tr': 'TR',
  'sv': 'SV', 'da': 'DA', 'fi': 'FI', 'cs': 'CS', 'ro': 'RO',
  'hu': 'HU', 'el': 'EL', 'bg': 'BG', 'id': 'ID'
};

async function queryOfficialDeepLApi(text, targetLang, key) {
  const isFree = key.endsWith(':fx');
  const host = isFree ? 'api-free.deepl.com' : 'api.deepl.com';
  const postData = JSON.stringify({
    text: text.split('\n'),
    target_lang: targetLang,
    preserve_formatting: true
  });
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host,
      path: '/v2/translate',
      method: 'POST',
      headers: {
        'Authorization': `DeepL-Auth-Key ${key}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 9000
    }, (res) => {
      let b = '';
      res.on('data', chunk => b += chunk);
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`DeepL API HTTP ${res.statusCode}`));
        try {
          const json = JSON.parse(b);
          if (Array.isArray(json?.translations)) {
            resolve(json.translations.map(t => t.text));
          } else reject(new Error('Invalid DeepL response'));
        } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('DeepL timeout')); });
    req.write(postData);
    req.end();
  });
}

async function queryDeepLXInstance(text, targetLang) {
  const instances = [
    'https://deeplx.mingming.dev/translate',
    'https://api.deeplx.org/translate',
    'https://deepl.tr1ck.top/translate'
  ];
  for (const endpoint of instances) {
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, source_lang: 'auto', target_lang: targetLang }),
        signal: AbortSignal.timeout(5000)
      });
      if (resp.ok) {
        const json = await resp.json();
        const resText = json?.data || json?.text || (json?.translations && json.translations[0]?.text);
        if (typeof resText === 'string' && resText.trim()) {
          return resText.split('\n');
        }
      }
    } catch (_) {}
  }
  return null;
}

function queryGoogleTranslateFallback(text, to) {
  return new Promise((resolve) => {
    if (!text || !to) return resolve(null);
    const rawTo = String(to).trim();
    const cleanTo = /^(zh-(?:CN|TW)|mni-Mtei)$/i.test(rawTo) ? rawTo : rawTo.split(/[-_]/)[0];
    const postData = 'q=' + encodeURIComponent(text);
    const req = https.request({
      hostname: 'translate.googleapis.com',
      path: `/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(cleanTo)}&dt=t`,
      method: 'POST',
      family: 4,
      agent: keepAliveHttpsAgent,
      timeout: 6000,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'Content-Length': Buffer.byteLength(postData),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36'
      }
    }, (res) => {
      let b = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { b += chunk; });
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve(null);
        try {
          const data = JSON.parse(b);
          if (data && Array.isArray(data[0])) {
            const out = data[0].map(s => s[0] || '').join('');
            return resolve(out.split('\n').map(s => s.trim()));
          }
        } catch (_) {}
        resolve(null);
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.write(postData);
    req.end();
  });
}

async function callDeepLTranslate(text, toLang, apiKey = '') {
  if (!text || typeof text !== 'string') return null;
  const safeText = text.replace(/\bAilu\b/g, '__AILU_BRAND__');
  if (!DEEPL_LANG_MAP[toLang]) {
    const googleResult = await queryGoogleTranslateFallback(safeText, toLang);
    const gArr = Array.isArray(googleResult) ? googleResult : (typeof googleResult === 'string' ? googleResult.split('\n') : null);
    if (gArr) {
      return gArr.map(str => { const s = String(str || '').replace(/__AILU_BRAND__/g, 'Ailu').replace(/__AILU_APP__/g, 'Ailu').trim(); return (!s || s.includes('linux.do') || /https?:\/\//i.test(s)) ? '' : s; });
    }
    return null;
  }
  const targetCode = DEEPL_LANG_MAP[toLang];

  let results = null;
  if (apiKey && apiKey.trim()) {
    try {
      results = await queryOfficialDeepLApi(safeText, targetCode, apiKey.trim());
    } catch (err) {
      console.warn('[DeepL] Official API failed, falling back to Google Translate:', err.message);
      results = await queryGoogleTranslateFallback(safeText, toLang);
    }
  } else {
    results = await queryGoogleTranslateFallback(safeText, toLang);
  }

  const resArr = Array.isArray(results) ? results : (typeof results === 'string' ? results.split('\n') : null);
  if (resArr) {
    return resArr.map(str => { const s = String(str || '').replace(/__AILU_BRAND__/g, 'Ailu').replace(/__AILU_APP__/g, 'Ailu').trim(); return (!s || s.includes('linux.do') || /https?:\/\//i.test(s)) ? '' : s; });
  }
  return null;
}

async function handleTranslate(req, res, lines, to = 'en', apiKey = '') {
  if (!Array.isArray(lines) || lines.length === 0) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: true, translations: [] }));
  }

  const chunks = [];
  let curChunk = [];
  let curLen = 0;
  for (const line of lines) {
    if (curChunk.length > 0 && curLen + line.length + 1 > 1800) {
      chunks.push(curChunk);
      curChunk = [];
      curLen = 0;
    }
    curChunk.push(line);
    curLen += line.length + 1;
  }
  if (curChunk.length > 0) chunks.push(curChunk);

  const allTranslations = [];
  for (const chunk of chunks) {
    const joined = chunk.join('\n');
    let chunkTrans = await callDeepLTranslate(joined, to, apiKey);
    if (!chunkTrans || chunkTrans.length !== chunk.length) {
      chunkTrans = [];
      for (const line of chunk) {
        if (!line.trim()) {
          chunkTrans.push('');
          continue;
        }
        const single = await callDeepLTranslate(line, to, apiKey);
        chunkTrans.push((single && single[0]) ? single[0] : line);
      }
    }
    allTranslations.push(...chunkTrans);
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ success: true, translations: allTranslations }));
}





function handleTranslateRequest(req, res, maxBodyBytes = MAX_BODY_BYTES) {
    let body = '';
    req.on('data', chunk => { if (res.writableEnded) return; body += chunk; if (body.length > MAX_BODY_BYTES) { body = ''; req.removeAllListeners('data'); req.removeAllListeners('end'); res.writeHead(413, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: false, error: 'payload too large' })); req.resume(); } });
    req.on('end', () => {
      const payload = safeJsonParse(body, {});
      const texts = payload.texts || payload.lines || [];
      const targetLang = payload.targetLang || payload.to || 'en';
      const apiKey = String(payload.apiKey || payload.deeplKey || '').trim();
      handleTranslate(req, res, texts, targetLang, apiKey);
    });
    return;

}

function handleI18nBatch(req, res, maxBodyBytes = MAX_BODY_BYTES) {
    let body = '';
    req.on('data', chunk => {
      if (res.writableEnded) return;
      body += chunk;
      if (body.length > MAX_BODY_BYTES) {
        body = '';
        req.removeAllListeners('data');
        req.removeAllListeners('end');
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'payload too large' }));
        req.resume();
      }
    });
    req.on('end', async () => {
      const payload = safeJsonParse(body, {});
      const apiKey = String(payload.apiKey || payload.deeplKey || '').trim();
      const target = payload.target || payload.targetLang || payload.to || 'en';
      const texts = Array.isArray(payload.texts) ? payload.texts : [];
      const safeLang = String(target || 'en').replace(/[^a-zA-Z0-9_-]/g, '');
      const langFile = path.join(I18N_DIR, safeLang + '.json');
      let dict = {};
      try { dict = JSON.parse(fs.readFileSync(langFile, 'utf8')); } catch (_) {}
      let dictDirty = false;
      if (safeLang !== 'en') {
        for (const k of Object.keys(dict)) {
          if (dict[k] === k || i18nValueBroken(k, dict[k])) {
            delete dict[k];
            dictDirty = true;
          }
        }
      }
      Object.assign(dict, I18N_FIX[safeLang] || {});

      const missing = [];
      for (const str of texts) {
        if (typeof str === 'string' && str.trim() && !dict[str] && !missing.includes(str)) {
          missing.push(str);
        }
      }

      if (missing.length > 0) {
        let changed = false;
        if (safeLang === 'en') {
          for (const str of missing) { dict[str] = str; changed = true; }
        } else {
          const batches = [];
          for (let i = 0; i < missing.length; i += 25) {
            batches.push(missing.slice(i, i + 25));
          }
          for (let i = 0; i < batches.length; i += 3) {
            const batchChunk = batches.slice(i, i + 3);
            await Promise.all(batchChunk.map(async (batch) => {
              const joined = batch.map(s => s.replace(/\r?\n+/g, ' ')).join('\n');
              const resLines = await callDeepLTranslate(joined, safeLang, apiKey);
              if (resLines && resLines.length === batch.length) {
                for (let j = 0; j < batch.length; j++) {
                  const tr = (resLines[j] || '').trim();
                  if (tr && tr !== batch[j] && !i18nValueBroken(batch[j], tr)) {
                    dict[batch[j]] = tr;
                    changed = true;
                  }
                }
              } else if (resLines && resLines.length !== batch.length) {
                for (const s of batch) {
                  const single = await callDeepLTranslate(s.replace(/\r?\n+/g, ' '), safeLang, apiKey);
                  const tr = (single && (Array.isArray(single) ? single[0] : single) || '').trim();
                  if (tr && tr !== s && !i18nValueBroken(s, tr)) {
                    dict[s] = tr;
                    changed = true;
                  }
                }
              }
            }));
          }
          Object.assign(dict, I18N_FIX[safeLang] || {});
        }
        if (changed || dictDirty) {
          try { fs.writeFileSync(langFile, JSON.stringify(dict, null, 2), 'utf8'); } catch (_) {}
        }
      } else if (dictDirty) {
        try { fs.writeFileSync(langFile, JSON.stringify(dict, null, 2), 'utf8'); } catch (_) {}
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (safeLang !== 'en' && missing.length > 0 && !texts.some(s => dict[s] && !i18nValueBroken(s, dict[s]))) {
        return res.end(JSON.stringify({ success: false, error: 'Translation failed', translations: [] }));
      }
      res.end(JSON.stringify({ success: true, translations: texts.map(s => (dict[s] && !i18nValueBroken(s, dict[s]) ? dict[s] : '')) }));
    });
    return;

}

module.exports = {
  initI18nController,
  callDeepLTranslate,
  handleTranslate,
  handleTranslateRequest,
  handleI18nBatch,
  I18N_DIR,
  I18N_FIX,
  i18nValueBroken
};
