(function () {
  'use strict';

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanTrackId(id) {
    return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  }

  function isStaticTikTokTrack(t) {
    return Boolean(t && (t.isTikTok || t.staticAudio || t.platform === 'tiktok' || String(t.id || '').startsWith('tt_') || String(t.url || '').includes('/api/local-track?id=tt_')));
  }

  function repairTikTokTrack(t) {
    if (!t) return false;
    const rawUrl = String(t.url || '');
    const rawPre = String(t._preloadedStreamUrl || '');
    const targetUrl = rawUrl.includes('id=tt_') ? rawUrl : (rawPre.includes('id=tt_') ? rawPre : '');
    if (targetUrl) {
      const m = targetUrl.match(/[?&]id=(tt_[^&]+)/);
      if (m && m[1]) {
        const restoredId = decodeURIComponent(m[1]);
        let changed = false;
        if (t.id !== restoredId) {
          t.id = restoredId;
          changed = true;
        }
        if (!t.isTikTok) { t.isTikTok = true; changed = true; }
        if (!t.staticAudio) { t.staticAudio = true; changed = true; }
        if (t.platform !== 'tiktok') { t.platform = 'tiktok'; changed = true; }
        if (!t.isCached) { t.isCached = true; changed = true; }
        const port = (window.state && window.state.serverPort) || (typeof state !== 'undefined' && state.serverPort) || '';
        const localUrl = `http://127.0.0.1:${port}/api/local-track?id=${encodeURIComponent(cleanTrackId(restoredId))}`;
        if (port && t.url !== localUrl) {
          t.url = localUrl;
          changed = true;
        }
        return changed;
      }
    } else if (isStaticTikTokTrack(t)) {
      let changed = false;
      if (!t.isTikTok) { t.isTikTok = true; changed = true; }
      if (!t.staticAudio) { t.staticAudio = true; changed = true; }
      if (t.platform !== 'tiktok') { t.platform = 'tiktok'; changed = true; }
      if (!t.isCached) { t.isCached = true; changed = true; }
      return changed;
    }
    return false;
  }

  window.escapeHtml = escapeHtml;
  window.cleanTrackId = cleanTrackId;
  window.CleanTrackId = cleanTrackId;
  window.isStaticTikTokTrack = isStaticTikTokTrack;
  window.repairTikTokTrack = repairTikTokTrack;
})();
