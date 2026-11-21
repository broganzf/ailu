import { app } from '../../runtime/app-context.js';


function openCustomLyricsEditor() {
    if (!app.vars.state.currentTrack) {
      app.vars.showToast('Play a track first to add lyrics', 'info');
      return;
    }
    if (app.vars.el.customLyricsTrackTitle) app.vars.el.customLyricsTrackTitle.textContent = (app.vars.state.currentTrack.title || 'untitled');
    if (app.vars.el.customLyricsTrackArtist) app.vars.el.customLyricsTrackArtist.textContent = (app.vars.state.currentTrack.artist || '');

    if (app.vars.state.syncedLyrics && app.vars.state.syncedLyrics.length > 0 && app.vars.el.customLyricsTextarea) {
      app.vars.el.customLyricsTextarea.value = app.vars.state.syncedLyrics.map(l => l.isGap ? '[Instrumental]' : l.text).join('\n');
    } else {
      if (app.vars.el.customLyricsTextarea) app.vars.el.customLyricsTextarea.value = '';
    }
    if (app.vars.el.customLyricsModal) {
      app.fn.openModal(app.vars.el.customLyricsModal);
      if (app.vars.el.customLyricsTextarea) setTimeout(() => app.vars.el.customLyricsTextarea.focus(), 100);
    }
  }

function closeCustomLyricsEditor() {
    if (app.vars.el.customLyricsModal) app.fn.closeModal(app.vars.el.customLyricsModal);
  }

async function saveCustomLyrics() {
    if (!app.vars.state.currentTrack || !app.vars.el.customLyricsTextarea) return;
    const rawText = app.vars.el.customLyricsTextarea.value;
    const text = rawText.trim();

    const title = app.vars.state.currentTrack.title || '';
    const artist = app.vars.state.currentTrack.artist || '';

    const oldLines = (app.vars.state.syncedLyrics || []).filter(l => !l.isGap);
    const newTextLines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
    const hasSync = oldLines.some(l => typeof l.time === 'number' && l.time >= 0);
    const sameLineCount = hasSync && oldLines.length > 0 && oldLines.length === newTextLines.length;

    let textToSave = text;
    if (sameLineCount) {
      const lrcLines = newTextLines.map((lineText, idx) => {
        const oldLine = oldLines[idx];
        if (oldLine && typeof oldLine.time === 'number' && oldLine.time >= 0) {
          const m = Math.floor(oldLine.time / 60);
          const s = Math.floor(oldLine.time % 60);
          const ms = Math.floor((oldLine.time % 1) * 100);
          const timeTag = `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}]`;
          return `${timeTag}${lineText}`;
        }
        return lineText;
      });
      textToSave = lrcLines.join('\n');
    }

    try {
      const res = await fetch(
        `http://127.0.0.1:${app.vars.state.serverPort}/api/save-custom-lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lyrics: textToSave })
        }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed');

      app.vars.showToast(text ? 'Lyrics saved successfully' : 'Lyrics removed', 'info');
      closeCustomLyricsEditor();
      app.vars.lyricsSessionCache.clear();
      app.vars.wordsSessionCache.clear();
      app.vars.state.lastActiveLyricIdx = -1;
      app.vars.state.forceLyricsScroll = true;
      app.vars.state.forceSnapLyrics = true;
      app.vars.state.isCustomLyrics = true;
      if (!text) {
        app.vars.state.syncedLyrics = [];
        if (app.vars.el.lyricsStatus) app.vars.el.lyricsStatus.textContent = 'Custom';
        if (app.vars.el.lyricsContainer) {
          app.vars.el.lyricsContainer.innerHTML = '';
          app.vars.el.lyricsContainer.scrollTop = 0;
          app.vars.el.lyricsContainer.style.opacity = '1';
        }
        app.fn.setRightPanelLyricsEmptySmooth(true);

        app.fn.updateTvKaraokeMeta();
      } else {
        if (sameLineCount) {
          app.vars.state.syncedLyrics = newTextLines.map((lineText, idx) => {
            const oldLine = oldLines[idx];
            return {
              time: (oldLine && typeof oldLine.time === 'number') ? oldLine.time : -1,
              text: lineText,
              words: (oldLine && oldLine.text === lineText) ? oldLine.words : null
            };
          });
        } else {
          app.vars.state.syncedLyrics = newTextLines.map(lineText => ({ time: -1, text: lineText }));
        }
        app.fn.renderLyricsView();
        await app.fn.loadSyncedLyrics(title, artist, app.vars.state.loadToken);
      }
    } catch (e) {
      app.vars.showToast('Failed to save lyrics: ' + e.message, 'error');
    }
  }

async function openSyncMode() {
    if (!app.vars.state.currentTrack) {
      app.vars.showToast('Play a track first to sync lyrics', 'info');
      return;
    }

    if (app.vars.state.syncedLyrics.length === 0) {
      app.vars.showToast('Add lyrics first using the edit button, then sync them', 'info');
      return;
    }

    const defaultPreset = (Array.isArray(app.vars.defaultPresets) && app.vars.defaultPresets.find(p => p.id === 'p_default')) || app.vars.defaultPresets[0];
    if (defaultPreset && typeof app.fn.applyPreset === 'function') {
      app.fn.applyPreset(defaultPreset);
    }
    if (app.vars.el.nativeAudio) {
      app.vars.el.nativeAudio.playbackRate = 1.0;
      app.vars.el.nativeAudio.currentTime = 0;
    }

    app.vars.syncState.active = true;
    app.vars.syncState.canTap = false;
    app.vars.syncState.track = { ...app.vars.state.currentTrack };
    app.vars.syncState.lines = app.vars.state.syncedLyrics.map(l => {
      const isGap = !!l.isGap || /^\[?\s*(?:instrumental|music|intro|outro|solo)\s*\]?$/i.test(l.text || '');
      const text = isGap ? '[Instrumental]' : (l.text || '').trim();
      return { text, isGap, time: null };
    }).filter(l => l.text);
    app.vars.syncState.currentIndex = 0;

    const titleGroup = document.querySelector('#sync-mode-overlay .settings-title-group');
    if (titleGroup && !document.getElementById('sync-slot-counter')) {
      const counter = document.createElement('div');
      counter.id = 'sync-slot-counter';
      counter.className = 'sync-slot-counter';
      counter.innerHTML = `<span id="sync-slot-cur">0</span><span class="sync-slot-sep">/</span><span id="sync-slot-tot">0</span><span class="sync-slot-lbl">lines synced</span>`;
      titleGroup.appendChild(counter);
    }

    renderSyncLines();
    if (app.vars.el.syncModeOverlay) app.fn.openModal(app.vars.el.syncModeOverlay);

    app.fn.playSmooth();

    const audio = app.vars.el.nativeAudio;
    if (audio && audio.readyState < 3) {
      app.vars.showToast('Loading audio...', 'info');
      await new Promise((resolve) => {
        let done = false;
        const cleanup = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          audio.removeEventListener('canplay', onReady);
          audio.removeEventListener('playing', onReady);
          if (app.vars.syncState._canPlayCleanup === cleanup) app.vars.syncState._canPlayCleanup = null;
          resolve();
        };
        const onReady = () => cleanup();
        const timer = setTimeout(cleanup, 5000);
        app.vars.syncState._canPlayCleanup = cleanup;
        audio.addEventListener('canplay', onReady, { once: true });
        audio.addEventListener('playing', onReady, { once: true });
      });
    }

    if (!app.vars.syncState.active) return;
    app.vars.syncState.canTap = true;
    app.vars.showToast('Click or tap each line when you hear it', 'info');
  }

function updateSyncProgress() {
    const synced = app.vars.syncState.lines.filter(l => l.time !== null).length;
    const total = app.vars.syncState.lines.length;
    const curEl = document.getElementById('sync-slot-cur');
    const totEl = document.getElementById('sync-slot-tot');
    if (curEl) curEl.textContent = synced;
    if (totEl) totEl.textContent = total;
    if (app.vars.el.syncProgressText) app.vars.el.syncProgressText.textContent = `${synced} / ${total} lines synced`;
  }

function renderSyncLines() {
    if (!app.vars.el.syncModeLyrics) return;
    const prevTop = app.vars.el.syncModeLyrics.scrollTop;
    app.vars.el.syncModeLyrics.innerHTML = '';
    app.vars.syncState.lines.forEach((line, idx) => {
      const div = document.createElement('div');
      div.className = 'sync-line';
      div.textContent = line.text;

      if (line.isGap || line.text === '[Instrumental]') {
        div.classList.add('sync-line-gap');
        div.innerHTML = `<span class="sync-gap-tag"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style="vertical-align:middle;margin-right:4px;"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>[Instrumental]</span>`;
      }

      if (line.time !== null) {
        div.classList.add('synced');
        const min = Math.floor(line.time / 60);
        const sec = (line.time % 60).toFixed(2);
        div.setAttribute('data-time', `[${min}:${sec.padStart(5, '0')}]`);
      }

      if (idx === app.vars.syncState.currentIndex && line.time === null) {
        div.classList.add('next-line');
      }

      div.addEventListener('click', () => handleSyncLineClick(idx));
      app.vars.el.syncModeLyrics.appendChild(div);
    });

    app.vars.el.syncModeLyrics.scrollTop = prevTop;
    updateSyncProgress();

    const nextEl = app.vars.el.syncModeLyrics.querySelector('.next-line');
    if (nextEl) {
      const c = app.vars.el.syncModeLyrics;
      const cr = c.getBoundingClientRect(), nr = nextEl.getBoundingClientRect();
      app.fn.animateLyricsScroll(c, c.scrollTop + (nr.top - cr.top) - c.clientHeight / 2 + nr.height / 2);
    }
  }

function handleSyncLineClick(idx) {
    if (!app.vars.syncState.active || !app.vars.el.nativeAudio) return;
    if (!app.vars.syncState.canTap) {
      app.vars.showToast('Loading audio...', 'info');
      return;
    }
    if (idx < 0 || idx >= app.vars.syncState.lines.length) return;

    const currentTime = app.vars.el.nativeAudio.currentTime || 0;
    app.vars.syncState.lines[idx].time = currentTime;

    let next = -1;
    for (let i = idx + 1; i < app.vars.syncState.lines.length; i++) {
      if (app.vars.syncState.lines[i].time === null) {
        next = i;
        break;
      }
    }
    app.vars.syncState.currentIndex = next >= 0 ? next : app.vars.syncState.lines.length;

    renderSyncLines();
  }

function restartSync() {
    app.vars.syncState.lines.forEach(l => l.time = null);
    app.vars.syncState.currentIndex = 0;
    if (app.vars.el.nativeAudio) app.vars.el.nativeAudio.currentTime = 0;
    renderSyncLines();
    app.vars.showToast('Sync restarted', 'info');
  }

async function saveSyncAndExit() {
    const targetTrack = app.vars.syncState.track || app.vars.state.currentTrack;
    if (!targetTrack) return;

    const lrcLines = app.vars.syncState.lines.map(line => {
      if (line.time !== null) {
        const min = Math.floor(line.time / 60);
        const sec = (line.time % 60).toFixed(2);
        return `[${min}:${sec.padStart(5, '0')}]${line.text}`;
      }
      return line.text;
    });
    const lrcContent = lrcLines.join('\n');

    const title = targetTrack.title || '';
    const artist = targetTrack.artist || '';

    try {
      const res = await fetch(
        `http://127.0.0.1:${app.vars.state.serverPort}/api/save-custom-lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lyrics: lrcContent })
        }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed');

      app.vars.showToast('Synced lyrics saved', 'info');
      closeSyncMode();
      app.vars.lyricsSessionCache.clear();
      app.vars.wordsSessionCache.clear();
      app.vars.state.lastActiveLyricIdx = -1;
      app.vars.state.forceLyricsScroll = true;
      app.vars.state.forceSnapLyrics = true;
      await app.fn.loadSyncedLyrics(title, artist, app.vars.state.loadToken);
    } catch (e) {
      app.vars.showToast('Failed to save synced lyrics: ' + e.message, 'error');
    }
  }

function closeSyncMode() {
    if (app.vars.syncState._canPlayCleanup) {
      app.vars.syncState._canPlayCleanup();
      app.vars.syncState._canPlayCleanup = null;
    }
    app.vars.syncState.active = false;
    app.vars.syncState.canTap = false;
    app.vars.syncState.track = null;
    app.vars.syncState.lines = [];
    app.vars.syncState.currentIndex = 0;
    if (app.vars.el.syncModeOverlay) {
      app.fn.closeModal(app.vars.el.syncModeOverlay);
      app.vars.el.syncModeOverlay.classList.remove('visible');
      app.vars.el.syncModeOverlay.classList.add('hidden');
    }
  }

export function register() {
  app.fn.openCustomLyricsEditor = openCustomLyricsEditor;
  app.fn.closeCustomLyricsEditor = closeCustomLyricsEditor;
  app.fn.saveCustomLyrics = saveCustomLyrics;
  app.fn.openSyncMode = openSyncMode;
  app.fn.handleSyncLineClick = handleSyncLineClick;
  app.fn.restartSync = restartSync;
  app.fn.saveSyncAndExit = saveSyncAndExit;
  app.fn.closeSyncMode = closeSyncMode;
}

export async function init() {

}
