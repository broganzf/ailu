// app-part-08.js - Ailu renderer application
            schedulePostAudioTasks();
          }
        });
      } else {
        if (preloadAudioEl && track._preloadedStreamUrl && preloadAudioEl.src !== track._preloadedStreamUrl) { try { preloadAudioEl.removeAttribute('src'); preloadAudioEl.load(); } catch (_) {} }
        el.nativeAudio.src = data.streamUrl;
        playSmooth();
        schedulePostAudioTasks();
      }

      applyAudioSettings();
    } catch (err) {
      state.isLoadingTrack = false;
      if (err.name === 'AbortError' && !didTimeoutAbort) return;
      if (currentToken === state.loadToken) {
        console.warn('Track playback notice:', err);
        state.isPlaying = false;
        updatePlayPauseButton(false, false);
        if (el.trackLoadingOverlay) el.trackLoadingOverlay.classList.add('hidden');
        showToast(didTimeoutAbort ? 'Stream request timed out' : (err.message || 'Could not load audio stream'), 'error');
      }
    } finally {
      clearTimeout(fetchAbortTimeout);
    }
  }

  function flipAnimate(elements, mutateFn, duration = 380) {
    const validElements = (elements || []).filter(item => item && item.getBoundingClientRect);
    const firstRects = new Map();
    validElements.forEach(item => {
      firstRects.set(item, item.getBoundingClientRect());
    });

    validElements.forEach(item => {
      item.style.transition = 'none';
      item.style.transform = 'none';
    });

    if (typeof mutateFn === 'function') {
      mutateFn();
    }

    const animatingElements = [];
    validElements.forEach(item => {
      const first = firstRects.get(item);
      const last = item.getBoundingClientRect();
      if (!first || !last) return;
      if ((first.width === 0 && first.height === 0) || (last.width === 0 && last.height === 0)) return;

      const dx = first.left - last.left;
      const dy = first.top - last.top;

      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        item.style.transform = `translate(${dx}px, ${dy}px)`;
        animatingElements.push(item);
      } else {
        item.style.transform = '';
        item.style.transition = '';
      }
    });

    if (animatingElements.length === 0) return;

    animatingElements.forEach(item => item.offsetHeight);

    requestAnimationFrame(() => {
      animatingElements.forEach(item => {
        item.style.transition = `transform ${duration}ms cubic-bezier(0.2, 0, 0, 1)`;
        item.style.transform = '';

        let cleaned = false;
        const cleanUp = () => {
          if (cleaned) return;
          cleaned = true;
          item.removeEventListener('transitionend', onEnd);
          item.style.transition = '';
          item.style.transform = '';
        };
        const onEnd = (e) => {
          if (e.target !== item || e.propertyName !== 'transform') return;
          cleanUp();
        };
        item.addEventListener('transitionend', onEnd);
        setTimeout(cleanUp, duration + 50);
      });
    });
  }

  function setRightPanelLyricsEmptySmooth(isEmpty) {
    const panel = el.rightPanel || document.getElementById('right-panel');
    const card = document.getElementById('rp-credits-card');
    if (panel) panel.classList.toggle('lyrics-empty', !!isEmpty);
    if (!isEmpty) {
      if (!isLyricsFullscreenOnly()) {
        if (card) {
          card.classList.add('hidden');
          card.innerHTML = '';
        }
        if (panel) panel.classList.remove('has-credits');
        if (el.rightPanel) el.rightPanel.classList.remove('has-credits');
      } else {
        if (state.currentTrack) updateRightPanelCredits(state.currentTrack);
      }
    } else {
      if (state.currentTrack) updateRightPanelCredits(state.currentTrack);
    }
    if (typeof renderMiniLyrics === 'function') renderMiniLyrics();
    if (!panel) return;
    const currentlyEmpty = panel.classList.contains('lyrics-empty');
    if (currentlyEmpty === !!isEmpty) {
      if (typeof syncTvLayout === 'function') syncTvLayout(!!isEmpty);
      return;
    }

    const artworkBox = el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
    const headerActions = panel.querySelector('.lyrics-header-actions') || document.querySelector('.lyrics-header-actions');

    const elementsToAnimate = [artworkBox, headerActions].filter(Boolean);
    const firstTops = new Map();
    elementsToAnimate.forEach(elem => {
      firstTops.set(elem, elem.getBoundingClientRect().top);
    });

    panel.classList.toggle('lyrics-empty', !!isEmpty);
    if (typeof syncTvLayout === 'function') syncTvLayout(!!isEmpty);

    if (document.body.classList.contains('perf')) return;

    const animatedItems = [];
    elementsToAnimate.forEach(elem => {
      const firstTop = firstTops.get(elem);
      const lastTop = elem.getBoundingClientRect().top;
      const deltaY = firstTop - lastTop;
      if (Math.abs(deltaY) > 0.5) {
        elem.style.transition = 'none';
        elem.style.transform = `translateY(${deltaY}px)`;
        animatedItems.push(elem);
      }
    });

    if (animatedItems.length === 0) return;

    animatedItems.forEach(elem => elem.offsetHeight);

    requestAnimationFrame(() => {
      animatedItems.forEach(elem => {
        elem.style.transition = 'transform 320ms cubic-bezier(0.2, 0, 0, 1)';
        elem.style.transform = 'translateY(0)';

        let cleaned = false;
        const cleanUp = () => {
          if (cleaned) return;
          cleaned = true;
          elem.removeEventListener('transitionend', onEnd);
          elem.style.transition = '';
          elem.style.transform = '';
        };
        const onEnd = (e) => {
          if (e.target !== elem || e.propertyName !== 'transform') return;
          cleanUp();
        };
        elem.addEventListener('transitionend', onEnd);
        setTimeout(cleanUp, 380);
      });
    });
  }

  function setLyricsEmpty(isEmpty) {
    setRightPanelLyricsEmptySmooth(isEmpty);
  }

  const lyricsSessionCache = new Map();
  const wordsSessionCache = new Map();

  [lyricsSessionCache, wordsSessionCache].forEach(m => {
    const origSet = m.set.bind(m);
    m.set = function(k, v) {
      const res = origSet(k, v);
      boundMap(m, 30);
      return res;
    };
  });

  function parseEnhancedLrcWords(lineStr, lineStart, lineEnd) {
    const tagRegex = /<(\d+):(\d+(?:\.\d+)?)>/g;
    let m;
    const tags = [];
    while ((m = tagRegex.exec(lineStr)) !== null) {
      const min = parseInt(m[1], 10);
      const sec = parseFloat(m[2]);
      tags.push({ time: min * 60 + sec, startIdx: m.index, endIdx: m.index + m[0].length });
    }
    if (tags.length === 0) return null;
    const words = [];
    for (let i = 0; i < tags.length; i++) {
      const cur = tags[i];
      const nxt = tags[i + 1];
      const wText = lineStr.substring(cur.endIdx, nxt ? nxt.startIdx : lineStr.length).trim();
      if (wText) {
        const wStart = cur.time;
        const wEnd = nxt ? nxt.time : (lineEnd > wStart ? lineEnd : wStart + 0.5);
        words.push({ text: wText, start: wStart, end: wEnd });
      }
    }
    return words.length > 0 ? words : null;
  }

  function stringNormalizedSimilarity(a, b) {
    const normA = (a || '').toLowerCase().replace(/[^a-z0-9\u0400-\u04ff\u4e00-\u9fa5]/gi, '');
    const normB = (b || '').toLowerCase().replace(/[^a-z0-9\u0400-\u04ff\u4e00-\u9fa5]/gi, '');
    if (!normA && !normB) return 1;
    if (!normA || !normB) return 0;
    if (normA === normB) return 1;
    if (normA.includes(normB) || normB.includes(normA)) {
      return Math.min(normA.length, normB.length) / Math.max(normA.length, normB.length);
    }
    let common = 0;
    const minLen = Math.min(normA.length, normB.length);
    for (let i = 0; i < minLen; i++) {
      if (normA[i] === normB[i]) common++;
    }
    return common / Math.max(normA.length, normB.length);
  }

  async function fetchAndUpgradeWords(title, artist, trackId, token) {
    const wordSource = localStorage.getItem('ailu_word_source') || 'auto';
    if (wordSource === 'estimate') return;

    const cachedWords = wordsSessionCache.get(trackId);
    if (cachedWords) {
      if (cachedWords.negative) {
        if (Date.now() - cachedWords.time < 600000) return;
      } else if (cachedWords.wordsByLine) {
        if (token !== state.loadToken || !state.currentTrack || (((state.currentTrack.id) || `${artist}:${title}`) !== trackId)) return;
        state.syncedLyrics.forEach((line, index) => {
          if (cachedWords.wordsByLine[index]) line.words = cachedWords.wordsByLine[index];
        });
        upgradeLyricsWordsInPlace();
        return;
      }
    }

    try {
      const duration = (state.currentTrack && state.currentTrack.duration) || (el.nativeAudio && el.nativeAudio.duration) || 0;
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/lyrics-words?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&duration=${encodeURIComponent(duration || '')}`);
      const data = await res.json();

      if (token !== state.loadToken || !state.currentTrack || (((state.currentTrack.id) || `${artist}:${title}`) !== trackId)) return;
      if (!data || !data.success || !data.lines || data.lines.length === 0) {
        wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
        return;
      }

      const hasSync = state.syncedLyrics && state.syncedLyrics.some(p => p.time >= 0);
      if (state.isCustomLyrics && !hasSync) return;
      if (hasSync) {
        const countDiff = Math.abs(state.syncedLyrics.length - data.lines.length) / Math.max(state.syncedLyrics.length, data.lines.length);
        if (countDiff > 0.15) {
          wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
          return;
        }

        let matched = 0;
        const neLines = data.lines;
        let neIdx = 0;
        const lineWordsMap = [];
        for (let i = 0; i < state.syncedLyrics.length; i++) {
          const pText = state.syncedLyrics[i].text;
          let bestSim = 0;
          let bestNe = -1;
          const startJ = Math.max(0, neIdx - 3);
          const endJ = Math.min(neLines.length, neIdx + 4);
          for (let j = startJ; j < endJ; j++) {
            const sim = stringNormalizedSimilarity(pText, neLines[j].text);
            if (sim > bestSim) {
              bestSim = sim;
              bestNe = j;
            }
          }
          if (bestNe !== -1 && bestSim >= 0.6) {
            matched++;
            neIdx = bestNe + 1;
            lineWordsMap[i] = neLines[bestNe].words;
          }
        }

        if (matched / state.syncedLyrics.length < 0.70) {
          wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
          return;
        }

        for (let i = 0; i < state.syncedLyrics.length; i++) {
          if (lineWordsMap[i]) {
            state.syncedLyrics[i].words = lineWordsMap[i];
          }
        }
      } else {
        state.syncedLyrics = data.lines.map(l => ({ time: l.start, text: l.text, words: l.words }));
        renderLyricsView();
        setLyricsEmpty(false);
        if (typeof syncTvLayout === 'function') syncTvLayout(false);
        if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
        wordsSessionCache.set(trackId, { wordsByLine: state.syncedLyrics.map(l => l.words), time: Date.now() });
        return;
      }

      upgradeLyricsWordsInPlace();
      wordsSessionCache.set(trackId, { wordsByLine: state.syncedLyrics.map(l => l.words), time: Date.now() });
    } catch (_) {
      wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
    }
  }

  function tagWrappedLyricRows(container) {
    if (!container || !container.clientHeight) return;
    const lines = container.querySelectorAll('.lyric-line');
    const updates = [];
    for (let i = 0; i < lines.length; i++) {
      const words = lines[i].querySelectorAll('.lyric-word');
      if (words.length > 1) {
        let rowIdx = 0;
        let lastTop = words[0].offsetTop;
        for (let j = 0; j < words.length; j++) {
          const w = words[j];
          const top = w.offsetTop;
          if (top > lastTop + 4) {
            rowIdx++;
            lastTop = top;
          }
          const subline = String(Math.min(rowIdx, 3));
          if (w._lastSubline !== subline) {
            updates.push({ el: w, subline });
          }
        }
      }
    }
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i];
      u.el._lastSubline = u.subline;
      u.el.style.setProperty('--subline', u.subline);
    }
  }

  function cleanLyricParenWord(text) {
    if (!text) return '';
    return String(text).replace(/[()[\]]/g, '');
  }

  function splitLyricParensToEnd(rawText) {
    const str = String(rawText || '').replace(/<[^>]+>/g, '').trim();
    if (!str) return { mainText: '', parenText: '', startRatio: 0.7, endRatio: 1.0 };
    const totalLen = Math.max(1, str.length);
    const parens = [];
    let firstStart = -1;
    let lastEnd = -1;
    const mainText = str.replace(/(?:\(([^)]+)\)|\[([^\]]+)\])/g, (match, p1, p2, offset) => {
      const cleanInner = (p1 || p2 || '').trim();
      if (cleanInner) {
        parens.push(cleanLyricParenWord(cleanInner));
        if (firstStart === -1) firstStart = offset;
        lastEnd = offset + match.length;
      }
      return ' ';
    }).replace(/\s{2,}/g, ' ').trim();
    if (!mainText) {
      return { mainText: cleanLyricParenWord(str), parenText: '', startRatio: 0.7, endRatio: 1.0 };
    }
    const startRatio = firstStart >= 0 ? Math.max(0.05, Math.min(0.85, firstStart / totalLen)) : 0.7;
    const endRatio = lastEnd > firstStart ? Math.max(startRatio + 0.12, Math.min(1.0, lastEnd / totalLen)) : 1.0;
    return {
      mainText,
      parenText: parens.length > 0 ? parens.join(' ') : '',
      startRatio,
      endRatio
    };
  }

  function upgradeLyricsWordsInPlace() {
    state.syncedLyrics.forEach((line, index) => {
      if (line.words && Array.isArray(line.words) && line.words.length > 0 && !line.isGap) {
        const buildWordNodes = () => {
          const fragment = document.createDocumentFragment();
          let inParen = false;
          line.words.forEach((wObj, wIdx) => {
            const wText = typeof wObj === 'string' ? wObj : (wObj ? (wObj.word || wObj.text || '') : '');
            if (!wText) return;
            if (/[(\[]/.test(wText)) inParen = true;
            const isP = inParen;
            const wSpan = document.createElement('span');
            wSpan.className = 'lyric-word' + (isP ? ' lyric-paren' : '');
            wSpan.dataset.wordIdx = String(wIdx);
            wSpan.textContent = isP ? cleanLyricParenWord(wText) : wText;
            fragment.appendChild(wSpan);
            if (wIdx < line.words.length - 1) {
              fragment.appendChild(document.createTextNode(' '));
            }
            if (/[)\]]/.test(wText)) inParen = false;
          });
          return fragment;
        };

        const mainDiv = document.getElementById(`lyric-line-${index}`);
        if (mainDiv && !isGradientMode() && getAdv('karaoke_words', true) && state.lyricsMode === 'word') {
          const trEl = mainDiv.querySelector('.lyric-translation');
          mainDiv.innerHTML = '';
          mainDiv.appendChild(buildWordNodes());
          if (trEl) {
            mainDiv.appendChild(trEl);
          }
        }
        const miniDiv = document.getElementById(`mini-lyric-line-${index}`);
        if (miniDiv) {
          miniDiv.innerHTML = '';
          miniDiv.appendChild(buildWordNodes());
        }
      }
    });
    if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
    tagWrappedLyricRows(el.lyricsContainer);
  }

  function showLyricsWarnToast(msg) {
    const warnEl = document.getElementById('lyrics-warn-badge');
    const panel = document.getElementById('right-panel') || (el && el.rightPanel);
    if (!warnEl) return;
    if (panel && warnEl.parentElement !== panel) {
      panel.appendChild(warnEl);
    }
    if (localStorage.getItem('ailu_show_lyrics_warnings') === '0' || !warnEl || !msg) {
      warnEl.classList.add('hidden');
      warnEl.classList.remove('warn-animate');
      return;
    }
    warnEl.textContent = msg;
    warnEl.classList.remove('hidden', 'warn-animate');
    void warnEl.offsetWidth;
    warnEl.classList.add('warn-animate');
  }
  function normalizeLyricMetaClient(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\s*-\s*topic$/i, '')
      .replace(/\s*[\(\[][^)\]]*(?:official\s*(?:music\s*)?(?:audio|video)|lyric\s*video|lyrics?|visualizer|hd|hq|4k)[^)\]]*[\)\]]/gi, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isStrictLyricMatchClient(reqTitle, reqArtist, candTitle, candArtist) {
    const t1 = normalizeLyricMetaClient(reqTitle);
    const t2 = normalizeLyricMetaClient(candTitle);
    if (!t1 || !t2 || t1 !== t2) return false;
    const a1 = normalizeLyricMetaClient(reqArtist);
    const a2 = normalizeLyricMetaClient(candArtist);
    if (!a1 || !a2) return false;
    return a1 === a2;
  }

  function isInstrumentalOrBreakcoreTrack(title, artist) {
    return /\b(?:instrumental|breakcore|type\s+beat|backing\s+track|minus\s+one|minusovka|минусовка|karaoke\s+version|karaoke\s+mix)\b/i.test(`${title || ''} ${artist || ''}`);
  }

  async function fallbackDirectLyricsSearch(title, artist) {
    if (!title || !artist || isInstrumentalOrBreakcoreTrack(title, artist)) return null;
    const qTitle = normalizeLyricMetaClient(title);
    const qArtist = normalizeLyricMetaClient(artist);
    if (!qTitle || !qArtist) return null;

    try {
      const lrcUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(title.trim())}&artist_name=${encodeURIComponent(artist.trim())}`;
      const lrcRes = await fetch(lrcUrl, { signal: AbortSignal.timeout(4000) });
      if (lrcRes.ok) {
        const lrcJson = await lrcRes.json();
        if (lrcJson?.instrumental) return null;
        if (isStrictLyricMatchClient(title, artist, lrcJson?.trackName || lrcJson?.title || lrcJson?.name, lrcJson?.artistName || lrcJson?.artist)) {
          const txt = lrcJson?.syncedLyrics || lrcJson?.plainLyrics;
          if (txt && txt.trim()) return { success: true, lyrics: txt };
        }
      }
    } catch (_) {}

    try {
      const sUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(artist.trim() + ' ' + title.trim())}`;
      const sRes = await fetch(sUrl, { signal: AbortSignal.timeout(4000) });
      if (sRes.ok) {
        const sJson = await sRes.json();
        if (Array.isArray(sJson) && sJson.length) {
          const matched = sJson.filter(i =>
            i && !i.instrumental &&
            isStrictLyricMatchClient(title, artist, i.trackName || i.title || i.name, i.artistName || i.artist)
          );
          const best = matched.find(i => i.syncedLyrics) || matched[0];
          const txt = best?.syncedLyrics || best?.plainLyrics;
          if (txt && txt.trim()) return { success: true, lyrics: txt };
        }
      }
    } catch (_) {}

    return null;
  }

  async function loadSyncedLyrics(title, artist, token) {
    showLyricsWarnToast(null);
    state.isLoadingLyrics = true;
    state.lyricsLoaded = false;
    if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
    if (el.lyricsContainer) {
      el.lyricsContainer.scrollTop = 0;
      el.lyricsContainer.style.transition = 'opacity 200ms cubic-bezier(0.2, 0, 0, 1)';
      el.lyricsContainer.style.opacity = '0';
    }
    if (typeof lyricsScrollRaf !== 'undefined' && lyricsScrollRaf) {
      cancelAnimationFrame(lyricsScrollRaf);
      lyricsScrollRaf = 0;
    }
    if (typeof resetManualLyricsWheel === 'function') resetManualLyricsWheel();
    state.lastActiveLyricIdx = -1;
    state.forceLyricsScroll = true;
    state.forceSnapLyrics = true;
    state.syncedLyrics = [];
    state.isCustomLyrics = false;
    if (typeof renderMiniLyrics === 'function') renderMiniLyrics();

    try {
      const source = localStorage.getItem('ailu_lyrics_source') || 'auto';
      const trackId = (state.currentTrack && state.currentTrack.id) || `${artist}:${title}`;
      const lyricsCacheKey = `${trackId}:${source}`;

      if (!lyricsSessionCache.has(lyricsCacheKey)) {
        setRightPanelLyricsEmptySmooth(true);
      }

      let data = lyricsSessionCache.get(lyricsCacheKey);
      if (!data) {
        const port = state.serverPort || 38472;
        const onlineParam = !getAdv('online_lyrics', true) ? '0' : '1';
        const durationParam = (state.currentTrack && state.currentTrack.duration) ? `&duration=${encodeURIComponent(state.currentTrack.duration)}` : '';
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetch(`http://127.0.0.1:${port}/api/lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&online=${onlineParam}&source=${encodeURIComponent(source)}${durationParam}`, { signal: controller.signal });
          data = await res.json();
          if (data && data.success && data.lyrics) {
            lyricsSessionCache.set(lyricsCacheKey, data);
          } else if (data && data.isCustom) {
            lyricsSessionCache.set(lyricsCacheKey, data);
          }
        } catch (fetchErr) {
          data = null;
        } finally {
          clearTimeout(timeoutId);
        }


        
        if ((!data || !data.success || !data.lyrics) && (!data || !data.isCustom) && onlineParam === '1') {
          const fb = await fallbackDirectLyricsSearch(title, artist);
          if (fb && fb.success && fb.lyrics) {
            data = fb;
            lyricsSessionCache.set(lyricsCacheKey, data);
          }
        }
      }

      if (token !== state.loadToken || (state.currentTrack && (state.currentTrack.title || '') !== title)) return;

      if (data && data.isCustom && (!data.lyrics || !data.lyrics.trim())) {
        state.syncedLyrics = [];
        state.isLoadingLyrics = false;
        state.lyricsLoaded = true;
        if (el.lyricsStatus) el.lyricsStatus.textContent = 'Custom';
        if (el.lyricsContainer) {
          el.lyricsContainer.innerHTML = '';
          el.lyricsContainer.scrollTop = 0;
          el.lyricsContainer.style.opacity = '1';
        }
        setRightPanelLyricsEmptySmooth(true);
        if (typeof syncTvLayout === 'function') syncTvLayout(true);
        updateTvKaraokeMeta();
        if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
        return;
      }

      if (data && (data.isExplicit || (typeof isLyricsExplicit === 'function' && isLyricsExplicit(data.lyrics))) && state.currentTrack) {
        state.currentTrack.isExplicit = true;
        const canId = (typeof getTrackCanonicalId === 'function' ? getTrackCanonicalId(state.currentTrack) : '') || state.currentTrack.id;
        if (canId && explicitTrackCache) explicitTrackCache.add(canId);
        updateNowPlayingUI(state.currentTrack);
        const activeRowArtistWrap = document.querySelector('.track-row.playing .track-row-artist-wrap');
        if (activeRowArtistWrap && !activeRowArtistWrap.querySelector('.explicit-badge')) {
          const b = document.createElement('span');
          b.className = 'explicit-badge';
          b.title = 'Explicit';
          b.textContent = 'E';
          activeRowArtistWrap.prepend(b);
        }
      }

      if (!data || !data.success || !data.lyrics) {
        state.syncedLyrics = [];
        state.isLoadingLyrics = false;
        state.lyricsLoaded = true;
        if (el.lyricsStatus) el.lyricsStatus.textContent = '';
        if (el.lyricsContainer) {
          el.lyricsContainer.innerHTML = '';
          el.lyricsContainer.scrollTop = 0;
          el.lyricsContainer.style.opacity = '1';
        }
        showLyricsWarnToast(typeof t === 'function' ? t('No lyrics found') : 'No lyrics found');
        setRightPanelLyricsEmptySmooth(true);
        if (typeof syncTvLayout === 'function') syncTvLayout(true);
        if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
        return;
      }

      state.isCustomLyrics = !!data.isCustom;

      const raw = data.lyrics;
      const lines = raw.split('\n');
      let parsed = [];
      const lrcRegex = /\[(\d+):(\d+(\.\d+)?)\](.*)/;
      const headerRegex = /\[(?!(?:\d+:\d+|instrumental|music|intro|outro|solo)\b)[^\]]*\]/gi;

      const gapPattern1 = /^[\s♪♫\-–—.]*$/;
      const gapPattern2 = /^[\(\[]?\s*(?:instrumental|music|intro|outro|solo|interlude|break)\s*[\)\]]?$/i;

      const isGarbageHeaderLine = (txt) => {
        const s = String(txt || '').trim();
        if (/^\d*\s*Contributors/i.test(s)) return true;
        if (/^(?:\[[^\]]*\]\s*)?.*?(?:Lyrics|Текст песни)\s*$/i.test(s)) return true;
        if (/^You might also like$/i.test(s)) return true;
        if (/^\d*\s*Embed$/i.test(s)) return true;
        return false;
      };

      for (const line of lines) {
        const match = lrcRegex.exec(line);
        if (match) {
          const min = parseInt(match[1], 10);
          const sec = parseFloat(match[2]);
          const rawText = match[4].replace(headerRegex, '').trim();
          const lineTime = min * 60 + sec;
          if (!rawText || gapPattern1.test(rawText) || gapPattern2.test(rawText)) {
            parsed.push({ time: lineTime, text: '', isGap: true });
            continue;
          }
          const cleanText = rawText.replace(/<[^>]+>/g, '').trim();
          if (isGarbageHeaderLine(cleanText)) continue;
          const enhWords = parseEnhancedLrcWords(rawText, lineTime, lineTime + 4.0);
          parsed.push({ time: lineTime, text: cleanText, words: enhWords || undefined });
        } else {
          const cleanPlain = line.replace(headerRegex, '').trim();
          if (cleanPlain) {
            if (gapPattern1.test(cleanPlain) || gapPattern2.test(cleanPlain)) {
              parsed.push({ time: -1, text: '', isGap: true });
            } else if (!isGarbageHeaderLine(cleanPlain)) {
              parsed.push({ time: -1, text: cleanPlain });
            }
          }
        }
      }

      while (parsed.length > 0 && isGarbageHeaderLine(parsed[0].text)) {
        parsed.shift();
      }
      while (parsed.length > 0 && /^\d*\s*Embed$/i.test(String(parsed[parsed.length - 1].text || '').trim())) {
        parsed.pop();
      }

      if (parsed.length >= 8) {
        const half = Math.floor(parsed.length / 2);
        const fText = parsed.slice(0, half).map(p => p.text).join('\n').trim();
        const sText = parsed.slice(half).map(p => p.text).join('\n').trim();
        if (fText && fText === sText) {
          parsed = parsed.slice(0, half);
        }
      }

      if (parsed.length === 0) {
        state.syncedLyrics = [];
        state.isLoadingLyrics = false;
        state.lyricsLoaded = true;
        if (el.lyricsStatus) el.lyricsStatus.textContent = '';
        if (el.lyricsContainer) {
          el.lyricsContainer.innerHTML = '';
          el.lyricsContainer.scrollTop = 0;
          el.lyricsContainer.style.opacity = '1';
        }
        showLyricsWarnToast(typeof t === 'function' ? t('No lyrics found') : 'No lyrics found');
        setRightPanelLyricsEmptySmooth(true);
        if (typeof syncTvLayout === 'function') syncTvLayout(true);
        if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
        return;
      }

      const hasSyncTimes = parsed.some(p => p.time >= 0);
      if (hasSyncTimes) {
        showLyricsWarnToast(null);
      } else {
        showLyricsWarnToast(typeof t === 'function' ? t('No sync found') : 'No sync found');
      }
      if (hasSyncTimes) {
        for (let i = 0; i < parsed.length; i++) {
          const t = String(parsed[i].text || '').trim();
          if (!t || gapPattern1.test(t) || gapPattern2.test(t)) {
            parsed[i] = { ...parsed[i], text: '', isGap: true };
          }
        }
        if (parsed.length > 0 && parsed[0].time >= 6) {
          parsed.unshift({ time: 0, text: '', isGap: true });
        }
        const withGaps = [];
        for (let i = 0; i < parsed.length; i++) {
          withGaps.push(parsed[i]);
          if (i < parsed.length - 1 && parsed[i].time >= 0 && parsed[i + 1].time >= 0 && !parsed[i].isGap && !parsed[i + 1].isGap) {
            const line = parsed[i];
            const estEnd = (line.words && line.words.length && (line.words[line.words.length - 1].end || line.words[line.words.length - 1].endTime))
              ? (line.words[line.words.length - 1].end || line.words[line.words.length - 1].endTime)
              : (line.time + 4.0);
            if (parsed[i + 1].time - estEnd >= 6) {
              withGaps.push({ time: estEnd, text: '', isGap: true });
            }
          }
        }
        parsed = withGaps;
      }

      state.syncedLyrics = parsed;
      state.isLoadingLyrics = false;
      state.lyricsLoaded = true;
      if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
      if (el.lyricsStatus) el.lyricsStatus.textContent = data.isCustom ? (hasSyncTimes ? 'Custom synced' : 'Custom') : (hasSyncTimes ? 'Synced' : 'Plain');
      if (state.trEnabled && state.trAuto) {
        state.trActive = true;
        fetchAndApplyTranslation();
      } else {
        state.trActive = false;
        state.currentTranslations = null;
      }
      updateLyricsTranslationUI();
      renderLyricsView();
      if (!isLyricsFullscreenOnly()) {
        setRightPanelLyricsEmptySmooth(false);
        const rpCreditsCard = document.getElementById('rp-credits-card');
        if (rpCreditsCard) {
          rpCreditsCard.classList.add('hidden');
          rpCreditsCard.innerHTML = '';
        }
        if (el.rightPanel) el.rightPanel.classList.remove('has-credits');
        const rpPanel = el.rightPanel || document.getElementById('right-panel');
        if (rpPanel) rpPanel.classList.remove('has-credits');
      } else {
        if (state.currentTrack) updateRightPanelCredits(state.currentTrack);
      }
      if (typeof syncTvLayout === 'function') syncTvLayout(false);
      if (state.isTvKaraokeOpen) {
        if (el.tvKaraokeContent && el.lyricsContainer && el.lyricsContainer.parentNode !== el.tvKaraokeContent) {
          el.tvKaraokeContent.appendChild(el.lyricsContainer);
        }
        updateLyricsPadding();
        state.forceSnapLyrics = true;
        state.forceLyricsScroll = true;
        state.lastActiveLyricIdx = -1;
        if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
      }
      if (el.lyricsContainer) {
        el.lyricsContainer.scrollTop = 0;
        el.lyricsContainer.style.opacity = '1';
      }
      state.lastActiveLyricIdx = -1;
      state.forceLyricsScroll = true;
      state.forceSnapLyrics = true;
      if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);

      const isLocalTrack = Boolean(state.currentTrack && (state.currentTrack.platform === 'local' || state.currentTrack.source === 'local' || String(state.currentTrack.id || '').startsWith('local_')));
      if (!isLocalTrack) {
        fetchAndUpgradeWords(title, artist, trackId, token);
      }
    } catch (e) {
      if (token === state.loadToken) {
        state.syncedLyrics = [];
        state.isLoadingLyrics = false;
        state.lyricsLoaded = true;
        if (el.lyricsStatus) el.lyricsStatus.textContent = '';
        if (el.lyricsContainer) {
          el.lyricsContainer.innerHTML = '';
          el.lyricsContainer.style.opacity = '1';
        }
        updateLyricsBadge('no-lyrics');
        setRightPanelLyricsEmptySmooth(true);
        if (typeof syncTvLayout === 'function') syncTvLayout(true);
        if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
      }
    }
  }

  function getLyricsWordStyle() { return localStorage.getItem('ailu_lyrics_word_style') === 'words' ? 'words' : 'gradient'; }
  function isGradientMode() { return state.lyricsMode === 'word' && getAdv('karaoke_words', true) && getLyricsWordStyle() === 'gradient'; }

