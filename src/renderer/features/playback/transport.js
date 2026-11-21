import { app } from '../../runtime/app-context.js';


function pauseSmooth() {
    app.fn.saveLastPlaybackState();
    app.fn.stopCrossfadeTail();
    app.vars.state.isLoadingTrack = false;
    const curToken = ++app.vars.smoothFadeToken;
    app.vars.isPauseFading = true;
    app.vars.frozenCurTime = (app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0;
    app.vars.state.isPlaying = false;
    document.body.classList.remove('is-playing');
    app.fn.setPlayPauseState(false, true);
    if (app.vars.el.btnPlayPause) app.vars.el.btnPlayPause.classList.remove('buffering');
    if (app.vars.el.playbarSpinner) app.vars.el.playbarSpinner.classList.add('hidden');
    if (app.vars.el.playIcon) app.vars.el.playIcon.classList.remove('hidden');
    if (app.vars.el.pauseIcon) app.vars.el.pauseIcon.classList.remove('hidden');
    app.fn.stopVisualizers();
    if (app.vars.el.coverContainer) app.vars.el.coverContainer.classList.remove('spinning');
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = app.vars.state.isPlaying ? 'playing' : 'paused';
    }
    app.fn.sendDiscordRpcUpdate(null, false);
    app.fn.sendStateToServer();
    app.fn.updateMediaSession();

    const audio = app.vars.el.nativeAudio;
    if (app.vars.isAppClosing || !audio || audio.paused) {
      app.vars.isPauseFading = false;
      if (app.vars.audioEngine && app.vars.audioEngine.fadeGain && app.vars.audioEngine.ctx) {
        try {
          app.vars.audioEngine.fadeGain.gain.cancelScheduledValues(app.vars.audioEngine.ctx.currentTime);
          app.vars.audioEngine.fadeGain.gain.setValueAtTime(0, app.vars.audioEngine.ctx.currentTime);
        } catch (e) {}
      }
      if (audio) {
        try { audio.pause(); } catch (e) {}
      }
      if (app.vars.state.secondaryAudio) {
        try { app.vars.state.secondaryAudio.pause(); } catch (e) {}
      }
      if (app.vars.audioEngine && app.vars.audioEngine.flushEffects) {
        app.vars.audioEngine.flushEffects();
      }
      return;
    }

    if (app.vars.audioEngine && app.vars.audioEngine.fadeGain && app.vars.audioEngine.ctx) {
      try {
        const ct = app.vars.audioEngine.ctx.currentTime;
        app.vars.audioEngine.fadeGain.gain.cancelScheduledValues(ct);
        app.vars.audioEngine.fadeGain.gain.setTargetAtTime(0, ct, 0.035);
      } catch (e) {}
    }

    setTimeout(() => {
      if (curToken !== app.vars.smoothFadeToken) return;
      if (audio) {
        try { audio.pause(); } catch (e) {}
      }
      if (app.vars.state.secondaryAudio) {
        try { app.vars.state.secondaryAudio.pause(); } catch (e) {}
      }
      if (app.vars.audioEngine && app.vars.audioEngine.flushEffects) {
        app.vars.audioEngine.flushEffects();
      }
    }, 170);
  }

async function playSmooth() {
    const curToken = ++app.vars.smoothFadeToken;
    app.vars.isPauseFading = false;
    app.vars.state.isPlaying = true;
    document.body.classList.add('is-playing');
    document.body.classList.remove('playback-paused');
    app.fn.setPlayPauseState(true, true);
    if (app.vars.el.nativeAudio && app.vars.el.nativeAudio.readyState >= 3) {
      if (app.vars.el.btnPlayPause) app.vars.el.btnPlayPause.classList.remove('buffering');
      if (app.vars.el.playbarSpinner) app.vars.el.playbarSpinner.classList.add('hidden');
    } else {
      app.fn.setPlayPauseState(true, true);
    }
    if (app.vars.el.playIcon) app.vars.el.playIcon.classList.remove('hidden');
    if (app.vars.el.pauseIcon) app.vars.el.pauseIcon.classList.remove('hidden');

    app.fn.initAudioContext();
    if (app.vars.audioEngine && app.vars.audioEngine.ctx && (app.vars.audioEngine.ctx.state === 'suspended' || app.vars.audioEngine.ctx.state === 'interrupted')) {
      app.vars.audioEngine.ctx.resume().catch(() => {});
    }

    if (app.vars.audioEngine && app.vars.audioEngine.fadeGain && app.vars.audioEngine.ctx) {
      try {
        const ct = app.vars.audioEngine.ctx.currentTime;
        app.vars.audioEngine.fadeGain.gain.cancelScheduledValues(ct);
        app.vars.audioEngine.fadeGain.gain.setValueAtTime(1, ct);
      } catch (_) {}
    }

    app.fn.applyAudioSettings();

    if (app.vars.el.nativeAudio) {
      try {
        const playPromise = app.vars.el.nativeAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(e => {
            if (!app.vars.el.nativeAudio.getAttribute('src') || !app.vars.state.currentTrack || app.vars.state.currentTrack._gaveUp) return;
            if (curToken !== app.vars.smoothFadeToken || !app.vars.el.nativeAudio?.paused) return;
            const errName = (e && e.name) ? e.name : '';
            const errMsg = (e && e.message) ? e.message : '';
            if (errName === 'AbortError') return;
            if (errName === 'NotSupportedError' || /no supported source|failed to load/i.test(errMsg)) {
              if (!app.vars.activeStreamRecovery) {
                app.fn.recoverCurrentStream((app.vars.el.nativeAudio && Number.isFinite(app.vars.el.nativeAudio.currentTime)) ? app.vars.el.nativeAudio.currentTime : 0);
              }
              return;
            }
            console.warn('Play error:', e);
            app.vars.state.isPlaying = false;
            app.fn.updatePlayPauseButton(false, false);
            if (app.vars.el.trackLoadingOverlay) app.vars.el.trackLoadingOverlay.classList.add('hidden');
          });
        }
      } catch (e) {
        console.warn('Play error:', e);
      }
    }

    app.vars.hasDrawnPausedFrame = false;
    app.fn.startVisualizers();
    if (app.vars.el.coverContainer && app.vars.state.vfx.vinylSpin) app.vars.el.coverContainer.classList.add('spinning');
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = app.vars.state.isPlaying ? 'playing' : 'paused';
    }
    app.fn.sendDiscordRpcUpdate(app.vars.state.currentTrack, true);
    app.fn.sendStateToServer();
    app.fn.updateMediaSession();
    if (app.vars.el.nativeAudio && app.vars.el.nativeAudio.readyState < 3) {
      app.fn.watchPlaybackStall();
    }
  }

async function startWaveIfIdle() {
    if (app.vars.state.currentTrack) return false;
    if (!Array.isArray(app.vars.state.vibeTracks) || app.vars.state.vibeTracks.length === 0) {
      if (typeof app.fn.fetchPersonalVibe === 'function') {
        await app.fn.fetchPersonalVibe();
      }
    }
    if (Array.isArray(app.vars.state.vibeTracks) && app.vars.state.vibeTracks.length > 0) {
      app.vars.state.queue = [...app.vars.state.vibeTracks];
      app.vars.state.queueIndex = 0;
      app.vars.state.isRadioQueue = true;
      app.fn.playTrack(app.vars.state.queue[0], app.vars.state.queue, 0);
      return true;
    }
    return false;
  }

function togglePlayPause() {
    if (!app.vars.state.currentTrack) {
      startWaveIfIdle();
      return;
    }
    if (app.vars.state.currentTrack && (!app.vars.el.nativeAudio || !app.vars.el.nativeAudio.getAttribute('src'))) {
      const resumeSec = app.vars.state._pendingResumeTime || 0;
      app.vars.state._pendingResumeTime = 0;
      app.fn.playTrack(app.vars.state.currentTrack, app.vars.state.queue, app.vars.state.queueIndex).then(() => {
        if (resumeSec > 0 && app.vars.el.nativeAudio) {
          const applyResume = () => { try { app.vars.el.nativeAudio.currentTime = resumeSec; } catch (_) {} };
          if (app.vars.el.nativeAudio.readyState >= 1) applyResume();
          else app.vars.el.nativeAudio.addEventListener('loadedmetadata', applyResume, { once: true });
        }
      });
      return;
    }
    if (app.vars.state.isLoadingTrack) {
      if (app.vars.state.currentAbortController) {
        try { app.vars.state.currentAbortController.abort(); } catch (_) {}
      }
      app.vars.state.isLoadingTrack = false;
      pauseSmooth();
      app.fn.updatePlayPauseButton(false, false);
      return;
    }
    if (app.vars.state.isPlaying) {
      pauseSmooth();
    } else {
      playSmooth();
    }
  }

function recordPlayedIndex(idx) {
    if (typeof idx !== 'number' || idx < 0) return;
    const h = app.vars.state.queueHistory;
    if (h[h.length - 1] !== idx) h.push(idx);
    if (h.length > 200) h.shift();
  }

function autoplayEnabled() {
    return getAdv('autoplay', true);
  }

function autoplayArtistList(track) {
    return String((track && track.artist) || '')
      .split(/,|&| feat\.? | ft\.? | x /i)
      .map(a => a.trim())
      .filter(Boolean);
  }

async function buildAutoplayCandidates() {
    const port = app.vars.state.serverPort || 38472;
    const queue = (app.vars.state.queue || []).filter(Boolean);
    const seenIds = new Set();
    const seenKeys = new Set();
    const remember = (t) => {
      const id = app.fn.getTrackCanonicalId(t);
      if (id) seenIds.add(id);
      const k = app.fn.getTrackNormalizedKey(t.artist, t.title);
      if (k) seenKeys.add(k);
    };
    queue.forEach(remember);
    (app.vars.state.history || []).slice(0, 60).forEach(t => { if (t) remember(t); });

    const usable = (t) => {
      if (!t || !t.title) return false;
      if (app.fn.isTrackBlocked(t) || app.fn.isArtistBlocked(t.artist)) return false;
      const id = app.fn.getTrackCanonicalId(t);
      const k = app.fn.getTrackNormalizedKey(t.artist, t.title);
      if ((id && seenIds.has(id)) || (k && seenKeys.has(k))) return false;
      return true;
    };

    const current = app.vars.state.currentTrack || queue[queue.length - 1];
    const ordered = [];
    const counts = new Map();
    autoplayArtistList(current).forEach(a => ordered.push(a));
    queue.forEach(t => autoplayArtistList(t).forEach(a => counts.set(a, (counts.get(a) || 0) + 1)));
    Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).forEach(([a]) => {
      if (!ordered.some(x => x.toLowerCase() === a.toLowerCase())) ordered.push(a);
    });
    const queueArtists = new Set(ordered.map(a => app.fn.normalizeArtistName(a)));

    const fetchJson = async (url, options, ms) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      try {
        const res = await fetch(url, Object.assign({ signal: ctrl.signal }, options || {}));
        return await res.json();
      } finally {
        clearTimeout(timer);
      }
    };

    const sameArtist = [];
    const artistJobs = ordered.slice(0, 4).map(name =>
      fetchJson(`http://127.0.0.1:${port}/api/artist?name=${encodeURIComponent(name)}`, null, 8000)
        .then(data => (data && data.success && data.artist && Array.isArray(data.artist.tracks)) ? data.artist.tracks : [])
        .catch(() => [])
    );
    const artistResults = await Promise.all(artistJobs);
    artistResults.forEach(list => {
      const fresh = list.filter(t => usable(t) && !app.fn.isTrackFavorited(t));
      fresh.slice(0, 3).forEach(t => {
        if (usable(t)) {
          sameArtist.push(t);
          remember(t);
        }
      });
    });

    let wave = [];
    try {
      const taste = await app.fn.computeTasteProfile();
      const data = await fetchJson(`http://127.0.0.1:${port}/api/vibe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'youtube',
          limit: 12,
          clientProfile: taste,
          seeds: taste.seeds || [],
          avoid: app.fn.getWaveAvoid()
        })
      }, 9000);
      if (data && data.success && Array.isArray(data.tracks)) {
        wave = data.tracks.filter(t => usable(t) && !autoplayArtistList(t).some(a => queueArtists.has(app.fn.normalizeArtistName(a))));
        wave.forEach(remember);
      }
    } catch (_) {}

    return sameArtist.slice(0, 2).concat(wave, sameArtist.slice(2));
  }

async function ensureAutoplayBuffer() {
    if (!autoplayEnabled() || !app.vars.state.currentTrack) return;
    if (!Array.isArray(app.vars.state.queue)) app.vars.state.queue = [];
    if (!Array.isArray(app.vars.state._autoplayPool)) app.vars.state._autoplayPool = [];

    const popFromPoolToQueue = () => {
      let popped = false;
      while ((app.vars.state.queue.length - 1 - app.vars.state.queueIndex) < 5 && app.vars.state._autoplayPool.length > 0) {
        const cand = app.vars.state._autoplayPool.shift();
        if (!cand || !cand.title) continue;
        if (typeof app.fn.isTrackBlocked === 'function' && app.fn.isTrackBlocked(cand)) continue;
        if (typeof app.fn.isArtistBlocked === 'function' && app.fn.isArtistBlocked(cand.artist)) continue;
        if (typeof app.fn.isTrackFailedOrUnavailable === 'function' && app.fn.isTrackFailedOrUnavailable(cand)) continue;

        const candKey = (cand.artist && cand.title && typeof app.fn.getTrackNormalizedKey === 'function')
          ? app.fn.getTrackNormalizedKey(cand.artist, cand.title)
          : '';
        const candId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(cand) : '') || cand.id;

        const alreadyInQueue = app.vars.state.queue.some(existing => {
          if (!existing) return false;
          const eId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(existing) : '') || existing.id;
          if (candId && eId && candId === eId) return true;
          if (candKey && existing.artist && existing.title && typeof app.fn.getTrackNormalizedKey === 'function') {
            if (app.fn.getTrackNormalizedKey(existing.artist, existing.title) === candKey) return true;
          }
          if (typeof app.fn.isDuplicateOrVariantTrack === 'function' && app.fn.isDuplicateOrVariantTrack(cand, existing)) return true;
          return false;
        });

        if (alreadyInQueue) continue;

        cand._isAutoplay = true;
        app.vars.state.queue.push(cand);
        popped = true;
      }
      return popped;
    };

    const didPop = popFromPoolToQueue();
    if (didPop) {
      if (typeof app.fn.updateQueueBadge === 'function') app.fn.updateQueueBadge();
      if (app.vars.state.currentView === 'queue' && typeof app.fn.renderQueueView === 'function') {
        app.fn.renderQueueView();
      }
      if (typeof window.refreshQueuePanel === 'function') {
        window.refreshQueuePanel();
      }
      if (typeof app.vars.currentSidebarLibFilter !== 'undefined' && app.vars.currentSidebarLibFilter === 'queue' && typeof app.fn.renderSidebarLibraryFeed === 'function') {
        app.fn.renderSidebarLibraryFeed(false);
      }
    }

    if ((app.vars.state.queue.length - 1 - app.vars.state.queueIndex) >= 5 && app.vars.state._autoplayPool.length >= 3) {
      app.fn.prefetchUpcomingQueueStreams();
      return;
    }

    if (((app.vars.state.queue.length - 1 - app.vars.state.queueIndex) < 5 || app.vars.state._autoplayPool.length < 3) && !app.vars.state._autoplayBuffering) {
      app.vars.state._autoplayBuffering = true;
      try {
        const port = app.vars.state.serverPort || 38472;
        const seeds = (app.vars.state._autoplayAnchorSeeds && app.vars.state._autoplayAnchorSeeds.length)
          ? app.vars.state._autoplayAnchorSeeds
          : [{
              artist: app.vars.state.currentTrack.artist || '',
              title: app.vars.state.currentTrack.title || '',
              id: app.vars.state.currentTrack.id || '',
              weight: 3
            }];
        if (!app.vars.state._autoplayAnchorSeeds || !app.vars.state._autoplayAnchorSeeds.length) {
          app.vars.state._autoplayAnchorSeeds = seeds;
        }

        const avoidIds = new Set();
        const avoidKeys = new Set();
        const blockedArtists = typeof app.fn.getBlockedArtists === 'function' ? app.fn.getBlockedArtists() : [];

        const addAvoid = (t) => {
          if (!t) return;
          const id = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(t) : '') || t.id;
          if (id) avoidIds.add(id);
          const key = (t.artist && t.title && typeof app.fn.getTrackNormalizedKey === 'function')
            ? app.fn.getTrackNormalizedKey(t.artist, t.title)
            : '';
          if (key) avoidKeys.add(key);
        };

        (app.vars.state.queue || []).forEach(addAvoid);
        (app.vars.state._autoplayPool || []).forEach(addAvoid);
        (Array.isArray(app.vars.state.history) ? app.vars.state.history.slice(0, 40) : []).forEach(addAvoid);

        const payload = {
          platform: 'youtube',
          limit: 15,
          refresh: true,
          history: [],
          favorites: [],
          seeds,
          avoid: {
            ids: Array.from(avoidIds),
            keys: Array.from(avoidKeys),
            artists: blockedArtists
          }
        };

        const res = await fetch(`http://127.0.0.1:${port}/api/vibe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!autoplayEnabled() || !app.vars.state.currentTrack) return;

        if (data && data.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
          for (const tr of data.tracks) {
            if (!tr || !tr.title) continue;
            if (typeof app.fn.isTrackBlocked === 'function' && app.fn.isTrackBlocked(tr)) continue;
            if (typeof app.fn.isArtistBlocked === 'function' && app.fn.isArtistBlocked(tr.artist)) continue;
            if (typeof app.fn.isTrackFailedOrUnavailable === 'function' && app.fn.isTrackFailedOrUnavailable(tr)) continue;

            const trKey = (tr.artist && tr.title && typeof app.fn.getTrackNormalizedKey === 'function')
              ? app.fn.getTrackNormalizedKey(tr.artist, tr.title)
              : '';
            const trId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(tr) : '') || tr.id;

            const matchesTrack = (existing) => {
              if (!existing) return false;
              const eId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(existing) : '') || existing.id;
              if (trId && eId && trId === eId) return true;
              if (trKey && existing.artist && existing.title && typeof app.fn.getTrackNormalizedKey === 'function') {
                if (app.fn.getTrackNormalizedKey(existing.artist, existing.title) === trKey) return true;
              }
              if (typeof app.fn.isDuplicateOrVariantTrack === 'function' && app.fn.isDuplicateOrVariantTrack(tr, existing)) return true;
              return false;
            };

            if (app.vars.state.queue.some(matchesTrack)) continue;
            if (app.vars.state._autoplayPool.some(matchesTrack)) continue;

            app.vars.state._autoplayPool.push(tr);
          }

          const addedMore = popFromPoolToQueue();
          if (addedMore || didPop) {
            if (typeof app.fn.updateQueueBadge === 'function') app.fn.updateQueueBadge();
            if (app.vars.state.currentView === 'queue' && typeof app.fn.renderQueueView === 'function') {
              app.fn.renderQueueView();
            }
            if (typeof window.refreshQueuePanel === 'function') {
              window.refreshQueuePanel();
            }
            if (typeof app.vars.currentSidebarLibFilter !== 'undefined' && app.vars.currentSidebarLibFilter === 'queue' && typeof app.fn.renderSidebarLibraryFeed === 'function') {
              app.fn.renderSidebarLibraryFeed(false);
            }
          }
        }
      } catch (err) {
        console.warn('Autoplay buffer error:', err);
      } finally {
        app.vars.state._autoplayBuffering = false;
        if (app.vars.state.queue && app.vars.state.queueIndex < app.vars.state.queue.length - 1) {
          app.fn.prefetchUpcomingQueueStreams();
        }

      }
    } else {
      if (app.vars.state.queue && app.vars.state.queueIndex < app.vars.state.queue.length - 1) {
        app.fn.prefetchUpcomingQueueStreams();
      }
    }
  }

export function register() {
  app.fn.pauseSmooth = pauseSmooth;
  app.fn.playSmooth = playSmooth;
  app.fn.startWaveIfIdle = startWaveIfIdle;
  app.fn.togglePlayPause = togglePlayPause;
  app.fn.recordPlayedIndex = recordPlayedIndex;
  app.fn.autoplayEnabled = autoplayEnabled;
  app.fn.buildAutoplayCandidates = buildAutoplayCandidates;
  app.fn.ensureAutoplayBuffer = ensureAutoplayBuffer;
}

export async function init() {

}
