import { app } from '../../runtime/app-context.js';


function getTrackCanonicalId(track) {
    if (!track) return '';
    if (app.vars.isStaticTikTokTrack(track)) {
      let tid = track.id;
      if (!tid || !String(tid).startsWith('tt_')) {
        const m = String(track.url || '').match(/[?&]id=(tt_[^&]+)/) || String(track._preloadedStreamUrl || '').match(/[?&]id=(tt_[^&]+)/);
        if (m && m[1]) tid = decodeURIComponent(m[1]);
      }
      return `tiktok:${tid || 'unknown'}`;
    }
    const platform = track.platform || app.vars.state.platform || 'yt';
    if (track.id) return `${platform}:${track.id}`;
    if (track.url || track.videoId) return `${platform}:${track.url || track.videoId}`;
    const t = (track.title || '').trim().toLowerCase();
    const a = (track.artist || '').trim().toLowerCase();
    const d = Math.round(Number(track.duration) || 0);
    return `${platform}:${t}|${a}|${d}`;
  }

function getMemoizedJsonObj(key) {
    if (app.vars._memoJsonStore[key] !== null && app.vars._memoJsonStore[key] !== undefined) {
      return app.vars._memoJsonStore[key];
    }
    const parsed = app.fn.safeJson(key, {});
    const obj = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    app.vars._memoJsonStore[key] = obj;
    return obj;
  }

function getFavoriteCanonicalSet() {
    const favs = app.vars.state.favorites || [];
    if (app.vars._cachedFavCanonicalSet && app.vars._cachedFavRef === favs && app.vars._cachedFavLen === favs.length) {
      return app.vars._cachedFavCanonicalSet;
    }
    const set = new Set();
    for (let i = 0; i < favs.length; i++) {
      const cid = getTrackCanonicalId(favs[i]);
      if (cid) set.add(cid);
    }
    app.vars._cachedFavRef = favs;
    app.vars._cachedFavLen = favs.length;
    app.vars._cachedFavCanonicalSet = set;
    return set;
  }

function isSameTrack(a, b) {
    if (!a || !b) return false;
    return getTrackCanonicalId(a) === getTrackCanonicalId(b);
  }

function getTrackTrims() { return getMemoizedJsonObj('ailu_track_trims'); }

function getTrackTrim(track) {
    if (!track) return null;
    const cid = getTrackCanonicalId(track);
    return cid ? (getTrackTrims()[cid] || null) : null;
  }

function saveTrackTrim(track, startSec, endSec, totalDur) {
    if (!track) return;
    const cid = getTrackCanonicalId(track);
    if (!cid) return;
    const all = { ...getTrackTrims() };
    if (startSec <= 0.15 && (!endSec || endSec >= totalDur - 0.25)) {
      delete all[cid];
    } else {
      all[cid] = { start: Math.round(startSec * 10) / 10, end: Math.round(endSec * 10) / 10, updatedAt: Date.now() };
    }
    app.vars._memoJsonStore.ailu_track_trims = all;
    try { localStorage.setItem('ailu_track_trims', JSON.stringify(all)); } catch (_) {}
  }

function getTrackArt(t) {
    if (!t) return {};
    const cid = getTrackCanonicalId(t);
    return cid ? (getMemoizedJsonObj('ailu_track_art')[cid] || {}) : {};
  }

function setTrackArt(t, patch) {
    const all = { ...getMemoizedJsonObj('ailu_track_art') };
    const id = getTrackCanonicalId(t);
    if (!id) return;
    const cur = { ...(all[id] || {}), ...patch };
    for (const k in cur) if (cur[k] === undefined || cur[k] === null || cur[k] === '') delete cur[k];
    if (Object.keys(cur).length) all[id] = cur; else delete all[id];
    app.vars._memoJsonStore.ailu_track_art = all;
    localStorage.setItem('ailu_track_art', JSON.stringify(all));
  }

function getTrackRenames() { return getMemoizedJsonObj('ailu_track_renames'); }

function saveTrackRename(canonicalId, title, artist, album, url) {
    if (!canonicalId) return;
    const all = getTrackRenames();
    const prev = all[canonicalId] || {};
    const entry = { ...prev, updatedAt: Date.now() };
    if (title !== undefined) entry.title = title;
    if (artist !== undefined) entry.artist = artist;
    if (album !== undefined) entry.album = album;
    if (url !== undefined) entry.url = url;
    all[canonicalId] = entry;
    try { localStorage.setItem('ailu_track_renames', JSON.stringify(all)); } catch (_) {}
  }

function applyTrackRenames(t) {
    if (!t) return t;
    const cid = getTrackCanonicalId(t);
    const r = getTrackRenames()[cid];
    if (r) {
      if (r.title) t.title = r.title;
      if (r.artist) t.artist = r.artist;
      if (r.album !== undefined && r.album !== null && r.album !== '') t.album = r.album;
      if (r.url !== undefined && r.url !== null && r.url !== '') t.url = r.url;
    }
    return t;
  }

function buildAiluDeepLink(track) {
    if (!track) return 'ailu://';
    const params = new URLSearchParams();
    if (track.id) params.set('id', String(track.id));
    if (track.title) params.set('title', String(track.title));
    if (track.artist) params.set('artist', String(track.artist));
    if (track.platform) params.set('platform', String(track.platform));
    return 'ailu://play?' + params.toString();
  }

function buildAiluShareUrl(track, directStream = '', resolvedUrl = '', maxLen = 0) {
    if (!track) return 'https://t.me/getailu';
    applyTrackRenames(track);
    const isHttpUrl = (u) => typeof u === 'string' && (u.startsWith('http://') || u.startsWith('https://')) && !u.includes('127.0.0.1');
    const fallbackYt = (track.id && track.platform !== 'soundcloud' && track.platform !== 'local') ? ('https://www.youtube.com/watch?v=' + track.id) : '';
    const trackUrl = resolvedUrl || (isHttpUrl(track.url) ? track.url : fallbackYt);
    if (isHttpUrl(trackUrl)) {
      if (maxLen > 0 && trackUrl.length > maxLen) return trackUrl.slice(0, maxLen);
      return trackUrl;
    }
    return buildAiluDeepLink(track);
  }

function pushPlayHistory(track) {
    if (!track) return;
    const h = app.vars.state.playHistory || (app.vars.state.playHistory = []);
    if (h.length && h[h.length - 1].id === track.id) return;
    h.push(track);
    if (h.length > 100) h.shift();
  }

function cleanLastFmMeta(track) {
    if (!track) return { artist: '', title: '', album: '' };
    if (typeof applyTrackRenames === 'function') applyTrackRenames(track);
    let title = String(track.title || '').trim();
    let artist = String(track.artist || '').replace(/VEVO$/i, '').trim();
    artist = stripYoutubeTopic(artist);
    const noiseRe = new RegExp('\\s*[\\(\\[]\\s*(?:official\\s*(?:music\\s*)?(?:video|audio|lyric\\s*video|visualizer)|lyrics?|audio|hd|hq|4k|remastered|explicit|clean|visualizer|mv|clip\\s*officiel|slowed(?:\\s*\\+\\s*reverb)?|sped\\s*up|nightcore)\\s*[\\)\\]]', 'gi');
    title = title.replace(noiseRe, '').trim();
    if (title.includes(' - ')) {
      const parts = title.split(' - ');
      const left = parts[0].trim();
      const right = parts.slice(1).join(' - ').trim();
      if (left && right && (!artist || artist.toLowerCase() === 'unknown artist' || !artist.toLowerCase().includes(left.toLowerCase()))) {
        artist = left;
        title = right;
      }
    }
    artist = stripYoutubeTopic(artist);
    if (typeof app.fn.splitArtistTokens === 'function') {
      const toks = app.fn.splitArtistTokens(artist).filter(t => t.type === 'artist');
      if (toks.length > 0 && toks[0].value) artist = toks[0].value;
    }
    return { artist: artist || 'Unknown Artist', title: title || 'Untitled', album: String(track.album || '').trim() };
  }

function syncLastFmUI() {
    const statusEl = document.getElementById('lastfm-status-label');
    const toggleBtn = document.getElementById('btn-lastfm-toggle');
    const openBtn = document.getElementById('btn-lastfm-open-modal');
    const connBox = document.getElementById('lastfm-modal-connected-box');
    const authBox = document.getElementById('lastfm-modal-auth-box');
    const userEl = document.getElementById('lastfm-modal-user');
    const connected = !!(app.vars.lastfmState.sessionKey && app.vars.lastfmState.username);
    if (statusEl) {
      statusEl.textContent = connected
        ? (app.vars.lastfmState.enabled ? ('Scrobbling as @' + app.vars.lastfmState.username) : ('Paused (@' + app.vars.lastfmState.username + ')'))
        : 'Not connected';
    }
    if (toggleBtn) toggleBtn.classList.toggle('active', connected && app.vars.lastfmState.enabled);
    if (openBtn) openBtn.textContent = connected ? 'Account' : 'Connect';
    if (connBox) connBox.classList.toggle('hidden', !connected);
    if (authBox) authBox.style.display = connected ? 'none' : 'flex';
    if (userEl && connected) userEl.textContent = '@' + app.vars.lastfmState.username;
  }

async function sendLastFmNowPlaying(track) {
    if (!app.vars.lastfmState.enabled || !app.vars.lastfmState.sessionKey || !track) return;
    const meta = cleanLastFmMeta(track);
    if (!meta.title || !meta.artist) return;
    const dur = typeof app.fn.getReliableTrackDuration === 'function' ? app.fn.getReliableTrackDuration() : (track.duration || 0);
    try {
      const r = await fetch('http://127.0.0.1:' + (app.vars.state.serverPort || 38472) + '/api/lastfm/now-playing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sk: app.vars.lastfmState.sessionKey,
          apiKey: app.vars.lastfmState.apiKey,
          apiSecret: app.vars.lastfmState.apiSecret,
          artist: meta.artist,
          track: meta.title,
          album: meta.album,
          duration: dur
        })
      });
      const d = await r.json();
      if (d && d.success) {
        const statusEl = document.getElementById('lastfm-status-label');
        if (statusEl) statusEl.textContent = `Now playing: ${meta.artist} — ${meta.title} (@${app.vars.lastfmState.username})`;
      }
    } catch (_) {}
  }

async function sendLastFmScrobble(track, timestamp) {
    if (!app.vars.lastfmState.enabled || !app.vars.lastfmState.sessionKey || !track) return;
    const meta = cleanLastFmMeta(track);
    if (!meta.title || !meta.artist) return;
    const dur = typeof app.fn.getReliableTrackDuration === 'function' ? app.fn.getReliableTrackDuration() : (track.duration || 0);
    try {
      const r = await fetch('http://127.0.0.1:' + (app.vars.state.serverPort || 38472) + '/api/lastfm/scrobble', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sk: app.vars.lastfmState.sessionKey,
          apiKey: app.vars.lastfmState.apiKey,
          apiSecret: app.vars.lastfmState.apiSecret,
          artist: meta.artist,
          track: meta.title,
          album: meta.album,
          duration: dur,
          timestamp: timestamp || Math.floor(Date.now() / 1000)
        })
      });
      const d = await r.json();
      if (d && d.success) {
        const statusEl = document.getElementById('lastfm-status-label');
        if (statusEl) statusEl.textContent = `Scrobbled: ${meta.artist} — ${meta.title} (@${app.vars.lastfmState.username})`;
      }
    } catch (_) {}
  }

function onLastFmTrackStart(track) {
    if (!track) return;
    const key = (track.id || '') + '::' + (track.title || '') + '::' + (track.artist || '');
    if (app.vars.lastfmState.currentTrackKey !== key) {
      app.vars.lastfmState.currentTrackKey = key;
      app.vars.lastfmState.startedAtUnix = Math.floor(Date.now() / 1000);
      app.vars.lastfmState.playedSeconds = 0;
      app.vars.lastfmState.scrobbled = false;
      app.vars.lastfmState.nowPlayingSent = false;
    }
    app.vars.lastfmState.lastTickTime = performance.now();
    if (app.vars.lastfmState.npTimer) clearTimeout(app.vars.lastfmState.npTimer);
    app.vars.lastfmState.npTimer = setTimeout(() => {
      if (app.vars.state.currentTrack && !app.vars.el.nativeAudio?.paused && !app.vars.lastfmState.nowPlayingSent) {
        app.vars.lastfmState.nowPlayingSent = true;
        sendLastFmNowPlaying(app.vars.state.currentTrack);
      }
    }, 1500);
  }

function onLastFmTimeUpdate() {
    if (!app.vars.lastfmState.enabled || !app.vars.lastfmState.sessionKey || !app.vars.state.currentTrack || !app.vars.el.nativeAudio || app.vars.el.nativeAudio.paused) {
      app.vars.lastfmState.lastTickTime = performance.now();
      return;
    }
    if (!app.vars.lastfmState.nowPlayingSent && app.vars.el.nativeAudio.currentTime > 1.0) {
      app.vars.lastfmState.nowPlayingSent = true;
      sendLastFmNowPlaying(app.vars.state.currentTrack);
    }
    const now = performance.now();
    const dt = (now - (app.vars.lastfmState.lastTickTime || now)) / 1000;
    app.vars.lastfmState.lastTickTime = now;
    if (dt > 0 && dt < 2.5) {
      app.vars.lastfmState.playedSeconds += dt;
    }
    if (app.vars.lastfmState.scrobbled) {
      if (app.vars.el.nativeAudio.currentTime < 3 && app.vars.lastfmState.playedSeconds > 25) {
        app.vars.lastfmState.currentTrackKey = '';
        onLastFmTrackStart(app.vars.state.currentTrack);
      }
      return;
    }
    const dur = typeof app.fn.getReliableTrackDuration === 'function' ? app.fn.getReliableTrackDuration() : (app.vars.state.currentTrack.duration || 0);
    const effDur = dur > 0 ? dur : 180;
    if (effDur < 25) return;
    const targetSeconds = Math.min(240, Math.max(25, effDur * 0.5));
    if (app.vars.lastfmState.playedSeconds >= targetSeconds) {
      app.vars.lastfmState.scrobbled = true;
      sendLastFmScrobble(app.vars.state.currentTrack, app.vars.lastfmState.startedAtUnix);
    }
  }

export function register() {
  app.vars._memoJsonStore = app.vars._memoJsonStore || {
    ailu_track_trims: null,
    ailu_track_art: null,
    ailu_track_renames: null,
    ailu_top_moments: null,
    ailu_pinned_tracks: null
  };
  if (app.vars._cachedFavRef === undefined) app.vars._cachedFavRef = null;
  if (app.vars._cachedFavLen === undefined) app.vars._cachedFavLen = -1;
  if (app.vars._cachedFavCanonicalSet === undefined) app.vars._cachedFavCanonicalSet = null;
  app.fn.getTrackCanonicalId = getTrackCanonicalId;
  app.fn.getMemoizedJsonObj = getMemoizedJsonObj;
  app.fn.getFavoriteCanonicalSet = getFavoriteCanonicalSet;
  app.fn.isSameTrack = isSameTrack;
  app.fn.getTrackTrims = getTrackTrims;
  app.fn.getTrackTrim = getTrackTrim;
  app.fn.saveTrackTrim = saveTrackTrim;
  app.fn.getTrackArt = getTrackArt;
  app.fn.setTrackArt = setTrackArt;
  app.fn.saveTrackRename = saveTrackRename;
  app.fn.applyTrackRenames = applyTrackRenames;
  app.fn.buildAiluDeepLink = buildAiluDeepLink;
  app.fn.buildAiluShareUrl = buildAiluShareUrl;
  app.fn.pushPlayHistory = pushPlayHistory;
  app.fn.syncLastFmUI = syncLastFmUI;
  app.fn.onLastFmTrackStart = onLastFmTrackStart;
  app.fn.onLastFmTimeUpdate = onLastFmTimeUpdate;
}

export async function init() {

}
