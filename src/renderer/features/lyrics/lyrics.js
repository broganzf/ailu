import { app } from '../../runtime/app-context.js';

// Module-private state
let AUTO_I18N_SELECTORS;
let CASCADE_CONFIG;
let CJK_REGEX;
let CUSTOM_SHIFT_LEAD_SECONDS;
let CYRILLIC_VOWELS;
let DYNAMIC_EXCLUDE_SEL;
let LATIN_VOWEL_EXTRA;
let LYRIC_EASINGS;
let LYRIC_STOP_WORDS;
let MARK_REGEX;
let PROTECTED_BRAND_TEXTS;
let PUNCT_OR_SPACE_REGEX;
let activeTvBannerKey;
let activeTvLayerIdx;
let gradientLineCache;
let i18nApplyVersion;
let lyricsTranslationCache;
let lyricsWheelInstant;
let tvBannerTransitionTimer;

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

    void animatingElements[0].offsetHeight;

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
    const panel = app.vars.el.rightPanel || document.getElementById('right-panel');
    if (panel) panel.classList.toggle('lyrics-empty', !!isEmpty);
    if (isEmpty || app.fn.isLyricsFullscreenOnly()) {
      if (app.vars.state.currentTrack) app.fn.updateRightPanelCredits(app.vars.state.currentTrack);
    }
    if (typeof renderMiniLyrics === 'function') renderMiniLyrics();
    if (!panel) return;
    const currentlyEmpty = panel.classList.contains('lyrics-empty');
    if (currentlyEmpty === !!isEmpty) {
      if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(!!isEmpty);
      return;
    }

    const artworkBox = app.vars.el.rightPanelArtworkBox || document.getElementById('right-panel-artwork-box');
    const headerActions = panel.querySelector('.lyrics-header-actions') || document.querySelector('.lyrics-header-actions');

    const elementsToAnimate = [artworkBox, headerActions].filter(Boolean);
    const firstTops = new Map();
    elementsToAnimate.forEach(elem => {
      firstTops.set(elem, elem.getBoundingClientRect().top);
    });

    panel.classList.toggle('lyrics-empty', !!isEmpty);
    if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(!!isEmpty);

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

    void animatedItems[0].offsetHeight;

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

    const cachedWords = app.vars.wordsSessionCache.get(trackId);
    if (cachedWords) {
      if (cachedWords.negative) {
        if (Date.now() - cachedWords.time < 600000) return;
      } else if (cachedWords.wordsByLine) {
        if (token !== app.vars.state.loadToken || !app.vars.state.currentTrack || (((app.vars.state.currentTrack.id) || `${artist}:${title}`) !== trackId)) return;
        app.vars.state.syncedLyrics.forEach((line, index) => {
          if (cachedWords.wordsByLine[index]) line.words = cachedWords.wordsByLine[index];
        });
        upgradeLyricsWordsInPlace();
        return;
      }
    }

    try {
      const duration = (app.vars.state.currentTrack && app.vars.state.currentTrack.duration) || (app.vars.el.nativeAudio && app.vars.el.nativeAudio.duration) || 0;
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/lyrics-words?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&duration=${encodeURIComponent(duration || '')}`);
      const data = await res.json();

      if (token !== app.vars.state.loadToken || !app.vars.state.currentTrack || (((app.vars.state.currentTrack.id) || `${artist}:${title}`) !== trackId)) return;
      if (!data || !data.success || !data.lines || data.lines.length === 0) {
        app.vars.wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
        return;
      }

      const hasSync = app.vars.state.syncedLyrics && app.vars.state.syncedLyrics.some(p => p.time >= 0);
      if (app.vars.state.isCustomLyrics && !hasSync) return;
      if (hasSync) {
        const countDiff = Math.abs(app.vars.state.syncedLyrics.length - data.lines.length) / Math.max(app.vars.state.syncedLyrics.length, data.lines.length);
        if (countDiff > 0.15) {
          app.vars.wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
          return;
        }

        let matched = 0;
        const neLines = data.lines;
        let neIdx = 0;
        const lineWordsMap = [];
        for (let i = 0; i < app.vars.state.syncedLyrics.length; i++) {
          const pText = app.vars.state.syncedLyrics[i].text;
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

        if (matched / app.vars.state.syncedLyrics.length < 0.70) {
          app.vars.wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
          return;
        }

        for (let i = 0; i < app.vars.state.syncedLyrics.length; i++) {
          if (lineWordsMap[i]) {
            app.vars.state.syncedLyrics[i].words = lineWordsMap[i];
          }
        }
      } else {
        app.vars.state.syncedLyrics = data.lines.map(l => ({ time: l.start, text: l.text, words: l.words }));
        renderLyricsView();
        setLyricsEmpty(false);
        if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(false);
        if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
        app.vars.wordsSessionCache.set(trackId, { wordsByLine: app.vars.state.syncedLyrics.map(l => l.words), time: Date.now() });
        return;
      }

      upgradeLyricsWordsInPlace();
      app.vars.wordsSessionCache.set(trackId, { wordsByLine: app.vars.state.syncedLyrics.map(l => l.words), time: Date.now() });
    } catch (_) {
      app.vars.wordsSessionCache.set(trackId, { negative: true, time: Date.now() });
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
    app.vars.state.syncedLyrics.forEach((line, index) => {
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
        if (mainDiv && !isGradientMode() && getAdv('karaoke_words', true) && app.vars.state.lyricsMode === 'word') {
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
    if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
    tagWrappedLyricRows(app.vars.el.lyricsContainer);
  }

function showLyricsWarnToast(msg) {
    const warnEl = document.getElementById('lyrics-warn-badge');
    const panel = document.getElementById('right-panel') || (app.vars.el && app.vars.el.rightPanel);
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
    app.vars.state.isLoadingLyrics = true;
    app.vars.state.lyricsLoaded = false;
    if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
    if (app.vars.el.lyricsContainer) {
      app.vars.el.lyricsContainer.scrollTop = 0;
      app.vars.el.lyricsContainer.style.transition = 'opacity 200ms cubic-bezier(0.2, 0, 0, 1)';
      app.vars.el.lyricsContainer.style.opacity = '0';
    }
    if (typeof app.vars.lyricsScrollRaf !== 'undefined' && app.vars.lyricsScrollRaf) {
      cancelAnimationFrame(app.vars.lyricsScrollRaf);
      app.vars.lyricsScrollRaf = 0;
    }
    if (typeof resetManualLyricsWheel === 'function') resetManualLyricsWheel();
    app.vars.state.lastActiveLyricIdx = -1;
    app.vars.state.forceLyricsScroll = true;
    app.vars.state.forceSnapLyrics = true;
    app.vars.state.syncedLyrics = [];
    app.vars.state.isCustomLyrics = false;
    if (typeof renderMiniLyrics === 'function') renderMiniLyrics();

    try {
      const source = localStorage.getItem('ailu_lyrics_source') || 'auto';
      const trackId = (app.vars.state.currentTrack && app.vars.state.currentTrack.id) || `${artist}:${title}`;
      const lyricsCacheKey = `${trackId}:${source}`;
      const metaCacheKey = `${String(artist || '').trim().toLowerCase()}::${String(title || '').trim().toLowerCase()}:${source}`;

      let data = app.vars.lyricsSessionCache.get(lyricsCacheKey) || app.vars.lyricsSessionCache.get(metaCacheKey);
      if (!data) {
        setRightPanelLyricsEmptySmooth(true);
      }
      if (!data) {
        const port = app.vars.state.serverPort || 38472;
        const onlineParam = !getAdv('online_lyrics', true) ? '0' : '1';
        const durationParam = (app.vars.state.currentTrack && app.vars.state.currentTrack.duration) ? `&duration=${encodeURIComponent(app.vars.state.currentTrack.duration)}` : '';
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetch(`http://127.0.0.1:${port}/api/lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&online=${onlineParam}&source=${encodeURIComponent(source)}${durationParam}`, { signal: controller.signal });
          data = await res.json();
          if (data && data.success && data.lyrics) {
            app.vars.lyricsSessionCache.set(lyricsCacheKey, data);
          } else if (data && data.isCustom) {
            app.vars.lyricsSessionCache.set(lyricsCacheKey, data);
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
            app.vars.lyricsSessionCache.set(lyricsCacheKey, data);
          }
        }
      }

      if (token !== app.vars.state.loadToken || (app.vars.state.currentTrack && (app.vars.state.currentTrack.title || '') !== title)) return;

      if (data && data.isCustom && (!data.lyrics || !data.lyrics.trim())) {
        app.vars.state.syncedLyrics = [];
        app.vars.state.isLoadingLyrics = false;
        app.vars.state.lyricsLoaded = true;
        if (app.vars.el.lyricsStatus) app.vars.el.lyricsStatus.textContent = 'Custom';
        if (app.vars.el.lyricsContainer) {
          app.vars.el.lyricsContainer.innerHTML = '';
          app.vars.el.lyricsContainer.scrollTop = 0;
          app.vars.el.lyricsContainer.style.opacity = '1';
        }
        setRightPanelLyricsEmptySmooth(true);
        if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(true);
        app.fn.updateTvKaraokeMeta();
        if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
        return;
      }

      if (data && (data.isExplicit || (typeof app.fn.isLyricsExplicit === 'function' && app.fn.isLyricsExplicit(data.lyrics))) && app.vars.state.currentTrack) {
        app.vars.state.currentTrack.isExplicit = true;
        const canId = (typeof app.fn.getTrackCanonicalId === 'function' ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '') || app.vars.state.currentTrack.id;
        if (canId && app.vars.explicitTrackCache) app.vars.explicitTrackCache.add(canId);
        app.fn.updateNowPlayingUI(app.vars.state.currentTrack);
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
        app.vars.state.syncedLyrics = [];
        app.vars.state.isLoadingLyrics = false;
        app.vars.state.lyricsLoaded = true;
        if (app.vars.el.lyricsStatus) app.vars.el.lyricsStatus.textContent = '';
        if (app.vars.el.lyricsContainer) {
          app.vars.el.lyricsContainer.innerHTML = '';
          app.vars.el.lyricsContainer.scrollTop = 0;
          app.vars.el.lyricsContainer.style.opacity = '1';
        }
        showLyricsWarnToast(typeof app.fn.t === 'function' ? app.fn.t('No lyrics found') : 'No lyrics found');
        setRightPanelLyricsEmptySmooth(true);
        if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(true);
        if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
        return;
      }

      app.vars.state.isCustomLyrics = !!data.isCustom;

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
        app.vars.state.syncedLyrics = [];
        app.vars.state.isLoadingLyrics = false;
        app.vars.state.lyricsLoaded = true;
        if (app.vars.el.lyricsStatus) app.vars.el.lyricsStatus.textContent = '';
        if (app.vars.el.lyricsContainer) {
          app.vars.el.lyricsContainer.innerHTML = '';
          app.vars.el.lyricsContainer.scrollTop = 0;
          app.vars.el.lyricsContainer.style.opacity = '1';
        }
        showLyricsWarnToast(typeof app.fn.t === 'function' ? app.fn.t('No lyrics found') : 'No lyrics found');
        setRightPanelLyricsEmptySmooth(true);
        if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(true);
        if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
        return;
      }

      const hasSyncTimes = parsed.some(p => p.time >= 0);
      if (hasSyncTimes) {
        showLyricsWarnToast(null);
      } else {
        showLyricsWarnToast(typeof app.fn.t === 'function' ? app.fn.t('No sync found') : 'No sync found');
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

      app.vars.state.syncedLyrics = parsed;
      app.vars.state.isLoadingLyrics = false;
      app.vars.state.lyricsLoaded = true;
      if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
      if (app.vars.el.lyricsStatus) app.vars.el.lyricsStatus.textContent = data.isCustom ? (hasSyncTimes ? 'Custom synced' : 'Custom') : (hasSyncTimes ? 'Synced' : 'Plain');
      if (app.vars.state.trEnabled && app.vars.state.trAuto) {
        app.vars.state.trActive = true;
        fetchAndApplyTranslation();
      } else {
        app.vars.state.trActive = false;
        app.vars.state.currentTranslations = null;
      }
      updateLyricsTranslationUI();
      renderLyricsView();
      if (!app.fn.isLyricsFullscreenOnly()) {
        setRightPanelLyricsEmptySmooth(false);
      } else {
        if (app.vars.state.currentTrack) app.fn.updateRightPanelCredits(app.vars.state.currentTrack);
      }
      if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(false);
      if (app.vars.state.isTvKaraokeOpen) {
        if (app.vars.el.tvKaraokeContent && app.vars.el.lyricsContainer && app.vars.el.lyricsContainer.parentNode !== app.vars.el.tvKaraokeContent) {
          app.vars.el.tvKaraokeContent.appendChild(app.vars.el.lyricsContainer);
        }
        updateLyricsPadding();
        app.vars.state.forceSnapLyrics = true;
        app.vars.state.forceLyricsScroll = true;
        app.vars.state.lastActiveLyricIdx = -1;
        if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      }
      if (app.vars.el.lyricsContainer) {
        app.vars.el.lyricsContainer.scrollTop = 0;
        app.vars.el.lyricsContainer.style.opacity = '1';
      }
      app.vars.state.lastActiveLyricIdx = -1;
      app.vars.state.forceLyricsScroll = true;
      app.vars.state.forceSnapLyrics = true;
      if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);

      const isLocalTrack = Boolean(app.vars.state.currentTrack && (app.vars.state.currentTrack.platform === 'local' || app.vars.state.currentTrack.source === 'local' || String(app.vars.state.currentTrack.id || '').startsWith('local_')));
      if (!isLocalTrack) {
        fetchAndUpgradeWords(title, artist, trackId, token);
      }
    } catch (e) {
      if (token === app.vars.state.loadToken) {
        app.vars.state.syncedLyrics = [];
        app.vars.state.isLoadingLyrics = false;
        app.vars.state.lyricsLoaded = true;
        if (app.vars.el.lyricsStatus) app.vars.el.lyricsStatus.textContent = '';
        if (app.vars.el.lyricsContainer) {
          app.vars.el.lyricsContainer.innerHTML = '';
          app.vars.el.lyricsContainer.style.opacity = '1';
        }
        if (typeof window.updateLyricsBadge === 'function') window.updateLyricsBadge('no-lyrics');
        setRightPanelLyricsEmptySmooth(true);
        if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(true);
        if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
      }
    }
  }

function getLyricsWordStyle() { return localStorage.getItem('ailu_lyrics_word_style') === 'words' ? 'words' : 'gradient'; }

function isGradientMode() { return app.vars.state.lyricsMode === 'word' && getAdv('karaoke_words', true) && getLyricsWordStyle() === 'gradient'; }

function computeLyricsKeywords() {
    if (!app.vars.state.syncedLyrics || !app.vars.state.syncedLyrics.length) return;
    const totalDuration = app.vars.state.duration || (app.vars.el.nativeAudio ? app.vars.el.nativeAudio.duration : 0) || 180;
    let peaks = null;
    if (app.vars.state.currentTrack && typeof app.fn.computeFastWaveformPeaks === 'function') {
      peaks = app.fn.computeFastWaveformPeaks(app.vars.state.currentTrack, 120);
    }

    function getLoudnessAt(t) {
      if (peaks && peaks.length > 0 && totalDuration > 0) {
        const norm = Math.max(0, Math.min(0.999, t / totalDuration));
        const pIdx = Math.floor(norm * peaks.length);
        return peaks[pIdx] || 0.5;
      }
      return 0.5;
    }

    let lastKwLine = -999;

    for (let idx = 0; idx < app.vars.state.syncedLyrics.length; idx++) {
      const line = app.vars.state.syncedLyrics[idx];
      if (!line) continue;
      line.keyword = null;
      if (line.isGap || line.time < 0) continue;

      if (idx - lastKwLine < 3) continue;

      const lineStart = getLineStartTime(idx);
      const lineDur = getEffectiveLineDuration(idx);

      let wordsData = [];
      if (line.words && Array.isArray(line.words) && line.words.length > 0) {
        line.words.forEach((w, wIdx) => {
          const text = typeof w === 'string' ? w : (w ? (w.word || w.text || '') : '');
          const wStart = (w && (w.start !== undefined ? w.start : w.time)) ?? (lineStart + (wIdx / line.words.length) * lineDur);
          const wEnd = (w && (w.end !== undefined ? w.end : w.endTime)) ?? (wStart + lineDur / line.words.length);
          const dur = Math.max(0.05, wEnd - wStart);
          wordsData.push({ text, start: wStart, end: wEnd, dur, wordIdx: wIdx });
        });
      } else {
        const tokens = String(line.text || '').trim().split(/\s+/).filter(Boolean);
        if (tokens.length > 0) {
          let sumW = 0;
          const weights = tokens.map(tok => {
            const clean = tok.replace(/[\s\p{P}]/gu, '');
            let w = Math.max(1.4, clean.length * 0.55);
            if (/[.!?。！？…]+|\.{2,}/.test(tok)) w += 3.0;
            else if (/[,;:、，；]/.test(tok)) w += 1.8;
            sumW += w;
            return w;
          });
          let curT = lineStart;
          tokens.forEach((tok, wIdx) => {
            const dur = Math.max(0.1, (weights[wIdx] / sumW) * lineDur);
            const wStart = curT;
            const wEnd = curT + dur;
            curT = wEnd;
            wordsData.push({ text: tok, start: wStart, end: wEnd, dur, wordIdx: wIdx });
          });
        }
      }

      if (wordsData.length < 2) continue;

      const validWords = wordsData.filter(w => {
        const clean = w.text.replace(/[\s\p{P}]/gu, '');
        return clean.length >= 2;
      });
      if (!validWords.length) continue;

      const mu = validWords.reduce((acc, w) => acc + w.dur, 0) / validWords.length;

      let bestCandidate = null;
      let maxScore = -999;
      let bestFallback = null;
      let maxFallbackScore = -999;

      for (const w of validWords) {
        const clean = w.text.replace(/[\s\p{P}]/gu, '').toLowerCase();
        const isStop = LYRIC_STOP_WORDS.has(clean);
        const midT = (w.start + w.end) / 2;
        const loudness = getLoudnessAt(midT);
        const durRatio = mu > 0 ? (w.dur / mu) : 1;
        const lenScore = Math.min(1.2, clean.length / 6);
        const isEmphasis = /[!?.,;:…]+$/.test(w.text) ? 0.35 : 0;

        const fallbackScore = (durRatio * 0.4) + (lenScore * 0.35) + (loudness * 0.25) + isEmphasis - (isStop ? 0.6 : 0);
        if (fallbackScore > maxFallbackScore) {
          maxFallbackScore = fallbackScore;
          bestFallback = { ...w, score: fallbackScore };
        }

        if (!isStop && clean.length >= 3) {
          const score = (durRatio * 0.5) + (lenScore * 0.4) + (loudness * 0.25) + isEmphasis;
          if (score > maxScore) {
            maxScore = score;
            bestCandidate = { ...w, score };
          }
        }
      }

      const dist = idx - lastKwLine;
      let chosen = null;
      if (dist >= 3) {
        if (bestCandidate && maxScore >= 0.65) {
          chosen = bestCandidate;
        } else if (dist >= 5 && (bestCandidate || (bestFallback && maxFallbackScore >= 0.75))) {
          chosen = bestCandidate || bestFallback;
        }
      }

      if (chosen) {
        line.keyword = chosen;
        lastKwLine = idx;
      }
    }
  }

const CLIENT_LYRIC_CREDIT_RE = /^(?:(?:作词|作曲|编曲|制作人|混音|母带|录音|监制|出品|发行|和声|吉他|贝斯|鼓|统筹|企划|词|曲|演唱|歌手|翻唱|原唱|文案|策划|采样|鸣谢|OP|SP)\s*[:：]|(?:(?:executive|co-?|assistant|associate|vocal|recording|mixing|mastering|sound|audio|background|additional)\s+)*(?:lyrics?|lyricists?|songwriters?|writers?|written|composers?|composed|producers?|produced|arrangers?|arranged|mixers?|mixed|mixing|mastered|mastering|engineers?|engineered|music|synced|vocals?|vocalists?|performers?|performed|featured|samples?|interpolates?|recording|recorded|published|publisher|copyright|label|credits?|studio|guitar|bass|drums?|piano|keyboards?|synth(?:esizer)?|strings?|horns?|programming|lrc)\s*(?:by|at)?\s*[:：]|[A-Za-z][A-Za-z0-9\s&/\-]{1,36}\s*：|provided\s+to\s+youtube|未经著作权人许可|腾讯音乐|网易云音乐|纯音乐[，,\s]*请(?:您)?欣赏|此歌曲为没有填词的纯音乐|暂无(?:同步)?歌词)/i;
const CLIENT_LYRIC_SAMPLE_RE = /^.{1,80}[—–]\s*.{1,80}\b(?:19\d{2}|20\d{2})\b[\s)\]]*$/;
const CLIENT_LYRIC_INLINE_INTRO_RE = /^.{1,80}?\s+by\s+.{1,80}?\s+from\s+the\s+album\s+.{1,80}?[.。!?:]\s*/i;

function _normClientMetaToken(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\bexplicit\b/gi, '')
      .replace(/[(\[{](?:explicit|clean|official|audio|video|lyric|feat\.?[^)\]}]*|ft\.?[^)\]}]*)[)\]}]/gi, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

function isClientCreditLine(text, realLinesSeen = 99) {
    if (!text || typeof text !== 'string') return false;
    const trimmed = text.trim();
    if (CLIENT_LYRIC_CREDIT_RE.test(trimmed) || CLIENT_LYRIC_SAMPLE_RE.test(trimmed)) return true;
    if (realLinesSeen < 3) {
      if (/\s+[-–—]\s+.+\bexplicit\b\s*$/i.test(trimmed)) return true;
      if (/^\s*[\[(]?\s*explicit\s*[\])]?\s*$/i.test(trimmed)) return true;
      const parts = trimmed.split(/\s+[-–—]\s+/);
      const curTrack = app.vars.state && app.vars.state.currentTrack;
      if (parts.length >= 2 && curTrack) {
        const nTitle = _normClientMetaToken(curTrack.title);
        const nArtist = _normClientMetaToken(curTrack.artist);
        const nLine = _normClientMetaToken(trimmed);
        if (nTitle && nArtist && nLine) {
          if (nLine === `${nTitle} ${nArtist}` || nLine === `${nArtist} ${nTitle}`) return true;
          const p0 = _normClientMetaToken(parts[0]);
          const p1 = _normClientMetaToken(parts.slice(1).join(' '));
          if ((p0 === nTitle && p1.includes(nArtist)) || (p0 === nArtist && p1.includes(nTitle)) || (p1 === nTitle && p0.includes(nArtist))) {
            return true;
          }
        }
      }
    }
    return false;
  }

const _prefetchedLyricKeys = new Set();
const _prefetchedCreditKeys = new Set();
const _metaPrefetchQueue = [];
let _metaPrefetchInFlight = 0;
const META_PREFETCH_CONCURRENCY = 3;

function _pumpMetaPrefetchQueue() {
    while (_metaPrefetchInFlight < META_PREFETCH_CONCURRENCY && _metaPrefetchQueue.length > 0) {
      const task = _metaPrefetchQueue.shift();
      if (!task) continue;
      _metaPrefetchInFlight++;
      Promise.resolve()
        .then(task)
        .catch(() => {})
        .finally(() => {
          _metaPrefetchInFlight = Math.max(0, _metaPrefetchInFlight - 1);
          _pumpMetaPrefetchQueue();
        });
    }
  }

function _enqueueMetaPrefetchTask(task, priority) {
    if (priority) {
      _metaPrefetchQueue.unshift(task);
      if (_metaPrefetchQueue.length > 24) _metaPrefetchQueue.pop();
    } else {
      if (_metaPrefetchQueue.length >= 24) return;
      _metaPrefetchQueue.push(task);
    }
    _pumpMetaPrefetchQueue();
  }

function prefetchLyricsForTrack(track, opts = {}) {
    if (!track || !track.title) return;
    const port = app.vars.state.serverPort;
    if (!port) return;
    const title = String(track.title || '').trim();
    const artist = String(track.artist || track.uploader || '').trim();
    if (!title) return;
    const key = `${artist.toLowerCase()}::${title.toLowerCase()}`;
    const priority = Boolean(opts && opts.priority);
    const isLocal = track.platform === 'local';
    const isTikTok = typeof app.vars.isStaticTikTokTrack === 'function' && app.vars.isStaticTikTokTrack(track);

    const shouldPrefetchLyrics = localStorage.getItem('ailu_online_lyrics') !== '0' && !_prefetchedLyricKeys.has(key);
    const shouldPrefetchCredits = !isLocal && !isTikTok && !_prefetchedCreditKeys.has(key);
    if (!shouldPrefetchLyrics && !shouldPrefetchCredits) return;

    if (shouldPrefetchLyrics) {
      _prefetchedLyricKeys.add(key);
      if (_prefetchedLyricKeys.size > 160) {
        const first = _prefetchedLyricKeys.values().next().value;
        _prefetchedLyricKeys.delete(first);
      }
    }
    if (shouldPrefetchCredits) {
      _prefetchedCreditKeys.add(key);
      if (_prefetchedCreditKeys.size > 160) {
        const first = _prefetchedCreditKeys.values().next().value;
        _prefetchedCreditKeys.delete(first);
      }
    }

    const source = localStorage.getItem('ailu_lyrics_source') || 'auto';
    const durParam = (track.duration && Number.isFinite(track.duration) && track.duration > 0)
      ? `&duration=${Math.round(track.duration)}`
      : '';

    const metaCacheKey = `${artist.toLowerCase()}::${title.toLowerCase()}:${source}`;
    const trackCacheKey = track.id ? `${track.id}:${source}` : '';

    _enqueueMetaPrefetchTask(() => {
      const jobs = [];
      if (shouldPrefetchLyrics) {
        jobs.push(
          fetch(`http://127.0.0.1:${port}/api/lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&online=1&source=${encodeURIComponent(source)}${durParam}`)
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
              if (data && data.success && (data.lyrics || data.isCustom)) {
                if (app.vars.lyricsSessionCache) {
                  app.vars.lyricsSessionCache.set(metaCacheKey, data);
                  if (trackCacheKey) app.vars.lyricsSessionCache.set(trackCacheKey, data);
                }
              }
            })
            .catch(() => {})
        );
        jobs.push(
          fetch(`http://127.0.0.1:${port}/api/lyrics-words?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}${durParam}`).catch(() => {})
        );
      }
      if (shouldPrefetchCredits) {
        jobs.push(
          fetch(`http://127.0.0.1:${port}/api/track-credits?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`)
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
              if (data && data.success) {
                if (!app.vars.creditsSessionCache) app.vars.creditsSessionCache = new Map();
                app.vars.creditsSessionCache.set(key, data);
                if (app.vars.creditsSessionCache.size > 160) {
                  const first = app.vars.creditsSessionCache.keys().next().value;
                  app.vars.creditsSessionCache.delete(first);
                }
              }
            })
            .catch(() => {})
        );
      }
      return Promise.all(jobs);
    }, priority);
  }

function prefetchTrackMetaList(tracks, limit = 5) {
    if (!Array.isArray(tracks) || tracks.length === 0) return;
    tracks
      .filter(t => t && t.title)
      .slice(0, limit)
      .forEach(t => prefetchLyricsForTrack(t));
  }

function prefetchUpcomingQueueLyrics() {
    const queue = Array.isArray(app.vars.state.queue) ? app.vars.state.queue : [];
    const idx = typeof app.vars.state.queueIndex === 'number' ? app.vars.state.queueIndex : -1;
    if (idx < 0 || queue.length === 0) return;
    for (let offset = 1; offset <= 2; offset++) {
      const nextTrack = queue[idx + offset];
      if (nextTrack) prefetchLyricsForTrack(nextTrack, { priority: offset === 1 });
    }
  }

function renderLyricsView() {
    window.renderLyricsView = renderLyricsView;
    app.vars.cachedActiveGapEl = null;
    app.vars.cachedLyricsValidLines = null;
    app.vars.cachedLyricsRef = null;
    if (!app.vars.el.lyricsContainer) return;
    if (Array.isArray(app.vars.state.syncedLyrics) && app.vars.state.syncedLyrics.length > 0) {
      let realLinesSeen = 0;
      app.vars.state.syncedLyrics = app.vars.state.syncedLyrics.filter((l) => {
        if (!l || l.isGap) return true;
        if (realLinesSeen < 3 && typeof l.text === 'string' && CLIENT_LYRIC_INLINE_INTRO_RE.test(l.text)) {
          l.text = l.text.replace(CLIENT_LYRIC_INLINE_INTRO_RE, '').trim();
          if (!l.text) return false;
        }
        if (isClientCreditLine(l.text, realLinesSeen)) return false;
        realLinesSeen++;
        return true;
      });
    }
    if (app.vars.state.syncedLyrics.length === 0) return;
    if (app.vars.state.isTvKaraokeOpen) {
      if (app.vars.el.tvKaraokeContent && app.vars.el.lyricsContainer.parentNode !== app.vars.el.tvKaraokeContent) {
        app.vars.el.tvKaraokeContent.appendChild(app.vars.el.lyricsContainer);
      }
      if (typeof app.fn.syncTvLayout === 'function') app.fn.syncTvLayout(false);
      if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
    }
    if (app.vars.el.lyricsContainer) {
      app.vars.el.lyricsContainer.style.opacity = '1';
      app.vars.el.lyricsContainer.classList.remove('lyrics-reveal');
      void app.vars.el.lyricsContainer.offsetWidth;
      app.vars.el.lyricsContainer.classList.add('lyrics-reveal');
    }
    computeLyricsKeywords();
    app.vars.el.lyricsContainer.innerHTML = '';

    app.vars.state.syncedLyrics.forEach((line, index) => {
      const div = document.createElement('div');
      div.className = 'lyric-line';
      div.id = `lyric-line-${index}`;

      if (line.isGap) {
        div.classList.add('lyric-gap');
        div.innerHTML = `
          <div class="lyric-gap-wrap">
            <div class="lyric-gap-note-wrap">
              <svg class="lyric-gap-note-bg" width="28" height="28" viewBox="0 0 24 24">
                <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
              </svg>
              <div class="lyric-gap-note-fill">
                <svg width="28" height="28" viewBox="0 0 24 24">
                  <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
                </svg>
              </div>
            </div>
          </div>
        `;
      } else {
        const lineText = line.text || '';
        const isRtl = (typeof window.isRtlLanguageCode === 'function' && window.isRtlLanguageCode(app.vars.state?.lyricsTranslationLang)) || (typeof RTL_CHAR_RE !== 'undefined' ? RTL_CHAR_RE.test(lineText) : (typeof isRtlText === 'function' && isRtlText(lineText)));
        if (isRtl) {
          div.setAttribute('dir', 'rtl');
          div.classList.add('rtl-line', 'rtl');
        }

        if (isGradientMode()) {
          const { mainText, parenText, startRatio, endRatio } = splitLyricParensToEnd(lineText);
          div.classList.add('gradient-line');
          const fillMain = document.createElement('span');
          fillMain.className = 'lyric-fill lyric-fill-main';

          if (line.keyword && line.keyword.text) {
            const kw = line.keyword;
            const cleanWord = kw.text.replace(/^[(\[]+|[)\].,!?]+$/g, '');
            const targetWord = cleanWord || kw.text;
            const escapedWord = targetWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(`(^|\\s|[\\p{P}])(${escapedWord})($|\\s|[\\p{P}])`, 'ui');
            const match = mainText.match(re);
            if (match) {
              const prefixLen = match.index + match[1].length;
              const matchedWord = match[2];
              const prefix = mainText.slice(0, prefixLen);
              const suffix = mainText.slice(prefixLen + matchedWord.length);
              const fullLen = (mainText + (parenText ? (' ' + parenText) : '')).length || 1;
              const rStart = prefixLen / fullLen;
              const rEnd = (prefixLen + matchedWord.length) / fullLen;

              fillMain.appendChild(document.createTextNode(prefix));
              const kwSpan = document.createElement('span');
              kwSpan.className = 'lyric-keyword';
              kwSpan.dataset.kwStart = String(kw.start.toFixed(3));
              kwSpan.dataset.kwEnd = String(kw.end.toFixed(3));
              kwSpan.dataset.kwStartRatio = String(rStart.toFixed(4));
              kwSpan.dataset.kwEndRatio = String(rEnd.toFixed(4));
              kwSpan.textContent = matchedWord;
              fillMain.appendChild(kwSpan);
              fillMain.appendChild(document.createTextNode(suffix));
            } else {
              fillMain.textContent = mainText;
            }
          } else {
            fillMain.textContent = mainText;
          }

          div.appendChild(fillMain);
          if (parenText) {
            const fillParen = document.createElement('span');
            fillParen.className = 'lyric-fill lyric-paren';
            fillParen.dataset.startRatio = String(startRatio.toFixed(3));
            fillParen.dataset.endRatio = String(endRatio.toFixed(3));
            fillParen.textContent = ' ' + parenText;
            div.appendChild(fillParen);
          }
        } else if (line.words && Array.isArray(line.words) && line.words.length > 0) {
          div.innerHTML = '';
          let inParen = false;
          line.words.forEach((wObj, wIdx) => {
            const wText = typeof wObj === 'string' ? wObj : (wObj ? (wObj.word || wObj.text || '') : '');
            if (!wText) return;
            if (/[(\[]/.test(wText)) inParen = true;
            const isP = inParen;
            const wSpan = document.createElement('span');
            const isKw = line.keyword && line.keyword.wordIdx === wIdx;
            wSpan.className = 'lyric-word' + (isP ? ' lyric-paren' : '') + (isKw ? ' lyric-keyword' : '');
            if (isKw) {
              wSpan.dataset.kwStart = String(line.keyword.start.toFixed(3));
              wSpan.dataset.kwEnd = String(line.keyword.end.toFixed(3));
            }
            wSpan.dataset.wordIdx = String(wIdx);
            wSpan.textContent = isP ? cleanLyricParenWord(wText) : wText;
            div.appendChild(wSpan);
            if (wIdx < line.words.length - 1) {
              div.appendChild(document.createTextNode(' '));
            }
            if (/[)\]]/.test(wText)) inParen = false;
          });
        } else {
          div.innerHTML = '';
          let inParen = false;
          const tokens = String(lineText).trim().split(/\s+/).filter(Boolean);
          tokens.forEach((tok, wIdx) => {
            if (/[(\[]/.test(tok)) inParen = true;
            const isP = inParen;
            const wSpan = document.createElement('span');
            const isKw = line.keyword && line.keyword.wordIdx === wIdx;
            wSpan.className = 'lyric-word' + (isP ? ' lyric-paren' : '') + (isKw ? ' lyric-keyword' : '');
            if (isKw) {
              wSpan.dataset.kwStart = String(line.keyword.start.toFixed(3));
              wSpan.dataset.kwEnd = String(line.keyword.end.toFixed(3));
            }
            wSpan.dataset.wordIdx = String(wIdx);
            wSpan.textContent = isP ? cleanLyricParenWord(tok) : tok;
            div.appendChild(wSpan);
            if (wIdx < tokens.length - 1) {
              div.appendChild(document.createTextNode(' '));
            }
            if (/[)\]]/.test(tok)) inParen = false;
          });
        }

        if (app.vars.state.trActive && app.vars.state.currentTranslations && app.vars.state.currentTranslations[index]) {
          const trDiv = document.createElement('div');
          trDiv.className = 'lyric-translation';
          trDiv.dir = 'auto';
          trDiv.textContent = app.vars.state.currentTranslations[index];
          div.appendChild(trDiv);
        }
      }

      if (line.time >= 0) {
        div.addEventListener('click', () => {
          const seekTime = getLineStartTime(index);
          if (app.vars.el.nativeAudio && seekTime >= 0) app.vars.el.nativeAudio.currentTime = seekTime;
          if (typeof updateSyncedLyricsHighlight === 'function') {
            updateSyncedLyricsHighlight(seekTime >= 0 ? seekTime : (app.vars.el.nativeAudio?.currentTime || 0));
          }
        });
      }
      app.vars.el.lyricsContainer.appendChild(div);
    });
    updateLyricsPadding();
    if (typeof resetManualLyricsWheel === 'function') resetManualLyricsWheel();
    app.vars.state.lastActiveLyricIdx = -1;
    app.vars.state.forceLyricsScroll = true;
    app.vars.state.forceSnapLyrics = true;
    if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(-1, true);
    if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
    renderMiniLyrics();
    tagWrappedLyricRows(app.vars.el.lyricsContainer);
    if (typeof app.fn.updateTvkLyricsStatus === 'function') app.fn.updateTvkLyricsStatus();
  }

function renderMiniLyrics() {
    const container = document.getElementById('mini-lyrics-container');
    if (!container) return;
    if (!app.vars.state.syncedLyrics || app.vars.state.syncedLyrics.length === 0) {
      container.innerHTML = '<div class="mini-lyrics-empty">No lyrics</div>';
      return;
    }
    container.innerHTML = '';
    app.vars.state.syncedLyrics.forEach((line, index) => {
      const div = document.createElement('div');
      div.className = 'mini-lyric-line';
      div.id = `mini-lyric-line-${index}`;
      div.setAttribute('dir', 'auto');
      if (line.isGap) {
        div.classList.add('lyric-gap');
        div.innerHTML = '<span class="lyric-gap-box"><i></i><i></i><i></i></span>';
      } else if (line.words && Array.isArray(line.words) && line.words.length > 0) {
        div.innerHTML = '';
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
          div.appendChild(wSpan);
          if (wIdx < line.words.length - 1) {
            div.appendChild(document.createTextNode(' '));
          }
          if (/[)\]]/.test(wText)) inParen = false;
        });
      } else {
        div.innerHTML = '';
        let inParen = false;
        const tokens = String(line.text || '').trim().split(/\s+/).filter(Boolean);
        tokens.forEach((tok, wIdx) => {
          if (/[(\[]/.test(tok)) inParen = true;
          const isP = inParen;
          const wSpan = document.createElement('span');
          wSpan.className = 'lyric-word' + (isP ? ' lyric-paren' : '');
          wSpan.dataset.wordIdx = String(wIdx);
          wSpan.textContent = isP ? cleanLyricParenWord(tok) : tok;
          div.appendChild(wSpan);
          if (wIdx < tokens.length - 1) {
            div.appendChild(document.createTextNode(' '));
          }
          if (/[)\]]/.test(tok)) inParen = false;
        });
      }
      if (line.time >= 0) {
        div.addEventListener('click', () => {
          const seekTime = getLineStartTime(index);
          if (app.vars.el.nativeAudio && seekTime >= 0) app.vars.el.nativeAudio.currentTime = seekTime;
        });
      }
      container.appendChild(div);
    });
  }

function getCachedValidLines() {
    if (app.vars.cachedLyricsValidLines && app.vars.cachedLyricsRef === app.vars.state.syncedLyrics) {
      return app.vars.cachedLyricsValidLines;
    }
    app.vars.cachedLyricsRef = app.vars.state.syncedLyrics;
    const lines = app.vars.state.syncedLyrics;
    const result = [];
    if (Array.isArray(lines)) {
      for (let i = 0; i < lines.length; i++) {
        const startTime = getLineStartTime(i);
        if (startTime >= 0) result.push({ time: startTime, index: i });
      }
    }
    app.vars.cachedLyricsValidLines = result;
    return result;
  }

function findActiveLineIndex(validLines, matchTime) {
    const len = validLines ? validLines.length : 0;
    if (len === 0) return -1;
    if (matchTime < validLines[0].time) return -1;
    if (matchTime >= validLines[len - 1].time) return validLines[len - 1].index;
    let low = 0, high = len - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const cur = validLines[mid];
      const nextTime = mid + 1 < len ? validLines[mid + 1].time : Infinity;
      if (matchTime < cur.time) {
        high = mid - 1;
      } else if (matchTime >= nextTime) {
        low = mid + 1;
      } else {
        return cur.index;
      }
    }
    return -1;
  }

function updateMiniLyricsHighlight(currentTime) {
    if (app.vars.state.isTvKaraokeOpen) return;
    if (!document.body.classList.contains('mini') || !document.body.classList.contains('mini-lyrics-on')) return;
    if (!app.vars.state.syncedLyrics || app.vars.state.syncedLyrics.length === 0 || !app.vars.state.isWindowVisible) return;
    const container = document.getElementById('mini-lyrics-container');
    if (!container || container.offsetParent === null) return;

    const validLines = getCachedValidLines();
    const lookAhead = app.vars.state.isCustomLyrics ? 0.25 : 0.0;
    const matchTime = currentTime + lookAhead;
    const activeIndex = findActiveLineIndex(validLines, matchTime);

    const prevActive = container.querySelector('.mini-lyric-line.active');
    const prevIndex = prevActive ? parseInt(prevActive.id.replace('mini-lyric-line-', ''), 10) : -1;
    if (activeIndex !== prevIndex) {
      if (prevActive) {
        prevActive.classList.remove('active');
        prevActive.querySelectorAll('.lyric-word').forEach((w) => {
          const isP = w.classList.contains('lyric-paren') ? ' lyric-paren' : '';
          w.className = (prevIndex < activeIndex ? 'lyric-word past-word' : 'lyric-word') + isP;
        });
      }
      if (activeIndex >= 0) {
        const activeEl = document.getElementById(`mini-lyric-line-${activeIndex}`);
        if (activeEl) {
          activeEl.classList.add('active');
          const targetY = activeEl.offsetTop - (container.clientHeight / 2) + (activeEl.clientHeight / 2);
          container.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
        }
      }
    }

    if (activeIndex >= 0) {
      const activeEl = document.getElementById(`mini-lyric-line-${activeIndex}`);
      if (activeEl) {
        const line = app.vars.state.syncedLyrics[activeIndex];
        if (line && line.words && Array.isArray(line.words) && line.words.length > 0) {
          const wordSpans = activeEl.querySelectorAll('.lyric-word');
          wordSpans.forEach((wSpan, wIdx) => {
            const w = line.words[wIdx];
            const wStart = w ? (w.time !== undefined ? w.time : (w.start || 0)) : (line.words[line.words.length - 1] ? (line.words[line.words.length - 1].endTime || line.words[line.words.length - 1].end || getLineEndTime(activeIndex)) : 0);
            const wEnd = w ? (w.endTime !== undefined ? w.endTime : (w.end || (line.words[wIdx + 1] ? (line.words[wIdx + 1].time || line.words[wIdx + 1].start) : getLineEndTime(activeIndex)))) : getLineEndTime(activeIndex);
            const isP = wSpan.classList.contains('lyric-paren') ? ' lyric-paren' : '';
            if (currentTime >= wEnd) {
              wSpan.className = 'lyric-word past-word' + isP;
            } else if (currentTime >= wStart) {
              wSpan.className = 'lyric-word active-word' + isP;
            } else {
              wSpan.className = 'lyric-word' + isP;
            }
          });
        } else if (getAdv('karaoke_words', true) && app.vars.state.lyricsMode === 'word') {
          const currentLineTime = getLineStartTime(activeIndex);
          const nextLineTime = getLineEndTime(activeIndex);
          const lineDur = Math.max(0.5, nextLineTime - currentLineTime);
          const progress = Math.min(Math.max((matchTime - currentLineTime) / lineDur, 0), 0.999);
          const wordSpans = activeEl.querySelectorAll('.lyric-word');
          const currentWordIndex = computeEstimatedWordIndex(wordSpans, matchTime, activeIndex);
          wordSpans.forEach((wSpan, wIdx) => {
            const isP = wSpan.classList.contains('lyric-paren') ? ' lyric-paren' : '';
            if (wIdx < currentWordIndex) {
              wSpan.className = 'lyric-word past-word' + isP;
            } else if (wIdx === currentWordIndex) {
              wSpan.className = 'lyric-word active-word' + isP;
            } else {
              wSpan.className = 'lyric-word' + isP;
            }
          });
        }
      }
    }
  }

function updateLyricsPadding() {
    const c = app.vars.el.lyricsContainer;
    if (!c) return;
    c.style.paddingTop = '0px';
    c.style.paddingBottom = '0px';
    tagWrappedLyricRows(c);
    if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(app.vars.state.lastActiveLyricIdx, true);
  }

function isI18nFixed(element) {
    if (!element || element.hasAttribute('data-i18n-fixed')) return true;
    if (element.closest(DYNAMIC_EXCLUDE_SEL)) return true;
    const raw = (element.dataset.i18nEn || element.dataset.i18nEnPlaceholder || element.getAttribute('placeholder') || element.textContent || '').trim();
    if (!raw) return true;
    if (PROTECTED_BRAND_TEXTS.has(raw.toLowerCase())) return true;
    if (/^v?\d+\.\d+(\.\d+)?$/i.test(raw)) return true;
    return false;
  }

function collectI18n() {
    const list = new Set();
    document.querySelectorAll(AUTO_I18N_SELECTORS).forEach(elNode => {
      if (isI18nFixed(elNode)) return;
      if (!elNode.dataset.i18nEn) {
        const raw = elNode.textContent.trim();
        elNode.dataset.i18nEn = REVERSE_TO_EN[raw] || raw;
      }
      elNode.dataset.i18nOrig = elNode.dataset.i18nEn;
      if (elNode.dataset.i18nEn) list.add(elNode.dataset.i18nEn);
    });
    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(input => {
      if (isI18nFixed(input)) return;
      if (!input.dataset.i18nEnPlaceholder) {
        const raw = input.placeholder.trim();
        input.dataset.i18nEnPlaceholder = REVERSE_TO_EN[raw] || raw;
      }
      input.dataset.origPlaceholder = input.dataset.i18nEnPlaceholder;
    });
    return Array.from(list);
  }

async function applyI18n(lang) {
    const applyVersion = ++i18nApplyVersion;
    lang = String(lang || localStorage.getItem('ailu_ui_lang') || 'en').trim();
    document.documentElement.lang = lang || 'en';
    document.documentElement.dir = /^(ar|he|fa|ur|yi|dv|ps|sd|ug)\b/i.test(lang || '') ? 'rtl' : 'ltr';
    app.fn.syncDocumentDirection(lang);
    localStorage.setItem('ailu_ui_lang', lang);

    const found = app.vars.TRANSLATION_LANGUAGES.find(l => l.code === lang);
    const uiLangLabel = document.getElementById('ui-lang-label');
    if (uiLangLabel && found) {
      uiLangLabel.textContent = `${found.flag} ${found.name} (${found.code})`;
    }

    const texts = collectI18n();

    if (!app.vars.state.currentTrack) {
      const noTrackStr = lang === 'ru' ? 'Ничего не играет' : (lang === 'uk' ? 'Нічого не грає' : 'No track playing');
      const selTrackStr = lang === 'ru' ? 'Выберите трек для прослушивания' : (lang === 'uk' ? 'Оберіть трек для прослуховування' : 'Select a track to listen');
      if (app.vars.el.playbarTitle) app.vars.el.playbarTitle.textContent = noTrackStr;
      if (app.vars.el.playbarArtist) app.vars.el.playbarArtist.textContent = selTrackStr;
      if (app.vars.el.rightPanelTitle) app.vars.el.rightPanelTitle.textContent = noTrackStr;
      if (app.vars.el.rightPanelArtist) app.vars.el.rightPanelArtist.textContent = selTrackStr;
    }

    if (lang === 'en') {
      document.querySelectorAll(AUTO_I18N_SELECTORS).forEach(elNode => {
        if (isI18nFixed(elNode)) return;
        const enKey = elNode.dataset.i18nEn;
        if (enKey && elNode.textContent !== enKey) elNode.textContent = enKey;
      });
      document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(input => {
        if (isI18nFixed(input)) return;
        const enPh = input.dataset.i18nEnPlaceholder;
        if (enPh && input.placeholder !== enPh) input.placeholder = enPh;
      });
      return;
    }

    if (!app.vars.i18nSessionMap.has(lang)) app.vars.i18nSessionMap.set(lang, new Map());
    const dict = app.vars.i18nSessionMap.get(lang);
    const staticDict = app.vars.BUILTIN_UI_DICT[lang] || {};
    for (const [k, v] of Object.entries(staticDict)) {
      dict.set(k, v);
    }

    try {
      const stored = JSON.parse(localStorage.getItem('ailu_i18n_' + lang) || '{}');
      for (const [k, v] of Object.entries(stored)) {
        if (v && typeof v === 'string' && !/https?:\/\/|linux\.do/i.test(v) && !dict.has(k)) {
          dict.set(k, v);
        }
      }
    } catch (_) {}

    const renderDictToDom = () => {
      document.querySelectorAll(AUTO_I18N_SELECTORS).forEach(elNode => {
        if (isI18nFixed(elNode)) return;
        const enKey = elNode.dataset.i18nEn;
        if (!enKey) return;
        const next = dict.get(enKey) || enKey;
        if (elNode.textContent !== next) elNode.textContent = next;
      });
      document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(input => {
        if (isI18nFixed(input)) return;
        const enPh = input.dataset.i18nEnPlaceholder;
        if (!enPh) return;
        const next = dict.get(enPh) || enPh;
        if (input.placeholder !== next) input.placeholder = next;
      });
    };

    renderDictToDom();

    const missing = texts.filter(s => !dict.has(s));
    if (missing.length > 0) {
      try {
        const port = app.vars.state.serverPort || 38472;
        const deeplKey = localStorage.getItem('ailu_deepl_api_key') || '';
        const res = await fetch(`http://127.0.0.1:${port}/api/i18n-batch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: lang, texts: missing, apiKey: deeplKey })
        });
        const data = await res.json();
        if (applyVersion !== i18nApplyVersion) return;
        if (data && data.success && Array.isArray(data.translations)) {
          missing.forEach((str, i) => {
            const tr = (data.translations[i] || '').trim();
            if (tr && !/https?:\/\/|linux\.do/i.test(tr)) {
              dict.set(str, tr);
            }
          });
          Object.entries(staticDict).forEach(([k, v]) => dict.set(k, v));
          const toPersist = {};
          for (const [k, v] of dict.entries()) toPersist[k] = v;
          try { localStorage.setItem('ailu_i18n_' + lang, JSON.stringify(toPersist)); } catch (_) {}
          renderDictToDom();
        }
      } catch (_) {}
    }
  }

function scheduleI18nApply() {}

async function fetchAndApplyTranslation() {
    if (!app.vars.state.currentTrack || !app.vars.state.syncedLyrics || app.vars.state.syncedLyrics.length === 0) return;
    const track = app.vars.state.currentTrack;
    const lang = app.vars.state.trLang || 'en';
    const cacheKey = `${track.title || ''}|${track.artist || ''}|${lang}`.toLowerCase();

    if (lyricsTranslationCache.has(cacheKey)) {
      app.vars.state.currentTranslations = lyricsTranslationCache.get(cacheKey);
      renderLyricsView();
      if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(app.vars.state.lastActiveLyricIdx, true);
      return;
    }

    const texts = app.vars.state.syncedLyrics.map(l => l.text);
    try {
      const deeplKey = localStorage.getItem('ailu_deepl_api_key') || '';
      const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts, targetLang: lang, apiKey: deeplKey })
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.translations)) {
        lyricsTranslationCache.set(cacheKey, data.translations);
        const curKey = `${(app.vars.state.currentTrack && app.vars.state.currentTrack.title) || ''}|${(app.vars.state.currentTrack && app.vars.state.currentTrack.artist) || ''}|${app.vars.state.trLang || 'en'}`.toLowerCase();
        if (curKey === cacheKey && app.vars.state.trActive) {
          app.vars.state.currentTranslations = data.translations;
          renderLyricsView();
          if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
          if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(app.vars.state.lastActiveLyricIdx, true);
        }
      }
    } catch (e) {
      console.error('Translation error:', e);
    }
  }

function updateLyricsTranslationUI() {
    if (app.vars.el.btnTrEnabled) app.vars.el.btnTrEnabled.classList.toggle('active', !!app.vars.state.trEnabled);
    if (app.vars.el.selectTrLang) app.vars.el.selectTrLang.value = app.vars.state.trLang || 'en';
    const trLangMenu = document.getElementById('tr-lang-menu');
    const trLangLabel = document.getElementById('tr-lang-label');
    const curLang = app.vars.state.trLang || 'en';
    if (trLangMenu) {
      trLangMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        const isSel = opt.dataset.value === curLang;
        opt.classList.toggle('selected', isSel);
        if (isSel && trLangLabel) trLangLabel.textContent = opt.textContent;
      });
    }
    if (trLangLabel && (!trLangMenu || !trLangMenu.querySelector('.m3-dropdown-option.selected'))) {
      const found = app.vars.TRANSLATION_LANGUAGES.find(l => l.code === curLang);
      if (found) trLangLabel.textContent = `${found.flag} ${found.name} (${found.code})`;
    }
    if (app.vars.el.btnTrAuto) app.vars.el.btnTrAuto.classList.toggle('active', !!app.vars.state.trAuto);
    if (app.vars.el.btnTranslateLyrics) {
      app.vars.el.btnTranslateLyrics.classList.toggle('hidden', !app.vars.state.trEnabled);
      app.vars.el.btnTranslateLyrics.classList.toggle('active', !!app.vars.state.trActive);
    }
  }

function getLineStartTime(idx) {
    const lines = app.vars.state.syncedLyrics;
    if (idx < 0 || idx >= lines.length) return -1;
    const raw = lines[idx].time;
    if (raw < 0) return -1;
    if (!app.vars.state.isCustomLyrics) return raw;
    for (let j = idx - 1; j >= 0; j--) {

      if (lines[j].time >= 0) return lines[j].time;
    }
    return Math.max(0, raw - CUSTOM_SHIFT_LEAD_SECONDS);
  }

function getLineEndTime(idx) {
    const start = getLineStartTime(idx);
    const lines = app.vars.state.syncedLyrics;
    for (let j = idx + 1; j < lines.length; j++) {
      const t = getLineStartTime(j);
      if (t >= 0) return t;
    }
    const audioDur = (app.vars.el.nativeAudio && app.vars.el.nativeAudio.duration) || (app.vars.audioEngine && app.vars.audioEngine.getDuration && app.vars.audioEngine.getDuration()) || 0;
    if (audioDur > start) return audioDur;
    return start + 4.0;
  }

function updateActiveGapProgress(gapEl, time) {
    if (!gapEl || !app.vars.state.syncedLyrics) return;
    const lineIdx = gapEl.id ? parseInt(gapEl.id.replace('lyric-line-', ''), 10) : -1;
    if (lineIdx < 0 || !app.vars.state.syncedLyrics[lineIdx]?.isGap) return;
    const start = getLineStartTime(lineIdx);
    const end = getLineEndTime(lineIdx);
    const dur = Math.max(0.1, end - start);
    const lookAhead = app.vars.state.isCustomLyrics ? 0.25 : 0.0;
    const effectiveTime = (app.vars.state.isPlaying && typeof app.fn.getSmoothAudioTime === 'function')
      ? (app.fn.getSmoothAudioTime() + lookAhead)
      : ((time !== undefined && time !== null) ? time : ((app.vars.el.nativeAudio ? app.vars.el.nativeAudio.currentTime : 0) + lookAhead));
    const progress = Math.min(1, Math.max(0, (effectiveTime - start) / dur));
    const pct = progress >= 0.999 ? 'calc(100% + 24px)' : (progress * 100).toFixed(2) + '%';
    if (gapEl.style.getPropertyValue('--gap-pct') !== pct) {
      gapEl.style.setProperty('--gap-pct', pct);
    }
  }

function customBezierEase(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0, hi = 1, s = t;
    for (let i = 0; i < 14; i++) {
      s = (lo + hi) / 2;
      const inv = 1 - s;
      const x = (3 * inv * inv * s * 0.786) + (s * s * s);
      if (x < t) lo = s; else hi = s;
    }
    const inv = 1 - s;
    return (3 * inv * inv * s * 0.648) + (3 * inv * s * s * 0.935) + (s * s * s);
  }

function getLyricsEase() {
    const v = localStorage.getItem('ailu_lyrics_ease');
    return LYRIC_EASINGS[v] ? v : 'inout';
  }

function getLyricsSpeed() {
    const v = parseFloat(localStorage.getItem('ailu_lyrics_speed'));
    return (v >= 0.5 && v <= 2.5) ? v : 1.0;
  }

function applyLyricsEase() {
    const ease = LYRIC_EASINGS[getLyricsEase()] || LYRIC_EASINGS.inout;
    document.documentElement.style.setProperty('--lyric-ease', ease.css);
    const speed = getLyricsSpeed();
    const baseDuration = getLyricsEase() === 'inout' ? 0.48 : 0.45;
    document.documentElement.style.setProperty('--lyric-duration', `${(baseDuration / speed).toFixed(2)}s`);
  }

function getLyricsGradientTightness() {
    const v = parseInt(localStorage.getItem('ailu_lyrics_gradient_tightness') || localStorage.getItem('ailu_gradient_tight'), 10);
    return (v >= 0 && v <= 40) ? v : 2;
  }

function applyLyricsGradientTightness() {
    const span = getLyricsGradientTightness();
    document.documentElement.style.setProperty('--lyric-gradient-span', `${span}%`);
    document.documentElement.style.setProperty('--lyric-gradient-full', `${100 + span}%`);
    document.documentElement.style.setProperty('--lyric-fw', `${span}%`);
  }

function animateLyricsScroll(container, target) {
    cancelAnimationFrame(app.vars.lyricsScrollRaf);
    const from = container.scrollTop;
    const delta = target - from;
    if (Math.abs(delta) < 1) return;
    const ease = (LYRIC_EASINGS[getLyricsEase()] || LYRIC_EASINGS.inout).fn;
    const speed = getLyricsSpeed();
    const duration = Math.max(160, Math.min(480, 320 + Math.abs(delta) * 0.28)) / speed;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      container.scrollTop = from + delta * ease(t);
      if (t < 1) app.vars.lyricsScrollRaf = requestAnimationFrame(step);
    };
    app.vars.lyricsScrollRaf = requestAnimationFrame(step);
  }

function getEffectiveLineDuration(idx) {
    const start = getLineStartTime(idx);
    const rawDur = Math.max(0.45, getLineEndTime(idx) - start);
    const breathTail = rawDur > 2.2 ? Math.min(0.12, rawDur * 0.03) : 0;
    return Math.max(0.40, rawDur - breathTail);
  }

function computeEstimatedWordIndex(wordSpans, matchTime, lineIdx) {
    const totalWords = wordSpans.length;
    if (totalWords === 0) return -1;
    const start = getLineStartTime(lineIdx);
    const effDur = getEffectiveLineDuration(lineIdx);
    const elapsed = matchTime - start;
    if (elapsed <= 0) return 0;
    if (elapsed >= effDur) return totalWords - 1;
    const tau = elapsed / effDur;
    const weights = new Float32Array(totalWords);
    let sumW = 0;
    for (let i = 0; i < totalWords; i++) {
      const txt = (wordSpans[i].textContent || '').trim();
      const cleanChars = txt.replace(/[\s\p{P}]/gu, '');
      let w = Math.max(1.4, cleanChars.length * 0.55);

      const isStandaloneDash = /^[\u2012\u2013\u2014\u2015\-]/.test(txt) && cleanChars.length === 0;
      const hasDash = /[\u2012\u2013\u2014\u2015\-]/.test(txt);
      const hasStrongPunct = /[.!?。！？…]+|\.{2,}/.test(txt);
      const hasMediumPunct = /[,;:、，；]/.test(txt);

      if (isStandaloneDash) {
        w = 2.6;
      } else {
        if (hasStrongPunct) {
          w += 3.2;
        } else if (hasDash) {
          w += 2.8;
        } else if (hasMediumPunct) {
          w += 2.0;
        }
      }

      if (i === totalWords - 1) {
        w += 1.2;
      }

      weights[i] = w;
      sumW += w;
    }
    const target = tau * sumW;
    let acc = 0;
    for (let i = 0; i < totalWords; i++) {
      acc += weights[i];
      if (target <= acc) return i;
    }
    return totalWords - 1;
  }

function getCharBaseWeight(c, nextChar = '') {
    if (c === ',' || c === ';' || c === ':' || c === '、' || c === '，' || c === '；') return 4.6;
    if (c === '.' || c === '!' || c === '?' || c === '—' || c === '–' || c === '-' || c === '―' || c === '‒' || c === '。' || c === '！' || c === '？' || c === '…') return 5.8;
    if (c === '.' && nextChar === '.') return 6.0;
    if (PUNCT_OR_SPACE_REGEX.test(c)) return 0.55;
    if (CJK_REGEX.test(c)) return 2.8;
    if (MARK_REGEX.test(c)) return 2.6;
    const lower = c.toLowerCase();
    if (CYRILLIC_VOWELS.has(lower)) return 2.5;
    const base = c.normalize('NFD')[0].toLowerCase();
    if ('aeiouy'.includes(base) || LATIN_VOWEL_EXTRA.has(lower)) return 2.5;
    return 1.0;
  }

function getLineGradientWeights(lineEl, idx, text) {
    if (gradientLineCache.lineEl === lineEl && gradientLineCache.lineIdx === idx && gradientLineCache.text === text) {
      return gradientLineCache;
    }
    const chars = Array.from(text);
    const N = chars.length;
    if (N === 0) {
      gradientLineCache = { lineEl, lineIdx: idx, text, N: 0, cumWeights: null, totalWeight: 0 };
      return gradientLineCache;
    }
    const cumWeights = new Float64Array(N + 1);
    cumWeights[0] = 0;
    let total = 0;
    for (let i = 0; i < N; i++) {
      let w = getCharBaseWeight(chars[i], chars[i + 1] || '');
      if (i >= N - 2) w *= 1.18;
      total += w;
      cumWeights[i + 1] = total;
    }
    gradientLineCache = { lineEl, lineIdx: idx, text, N, cumWeights, totalWeight: total };
    return gradientLineCache;
  }

function updateActiveGradient(targetLineEl) {
    const lineEl = targetLineEl || document.querySelector('.lyric-line.active.gradient-line');
    if (!lineEl || !app.vars.el.nativeAudio) return;
    if (!lineEl._fillMain) {
      lineEl._fillMain = lineEl.querySelector('.lyric-fill-main') || lineEl.firstElementChild;
    }
    const fillMain = lineEl._fillMain;
    if (!fillMain) return;
    if (lineEl._fillParen === undefined) {
      lineEl._fillParen = lineEl.querySelector('.lyric-fill.lyric-paren');
    }
    const fillParen = lineEl._fillParen;

    const idx = parseInt(lineEl.id.replace('lyric-line-', ''), 10);
    const start = getLineStartTime(idx);
    const dur = getEffectiveLineDuration(idx);
    const t = app.vars.el.nativeAudio.currentTime + (app.vars.state.isCustomLyrics ? 0.25 : 0);
    const tau = Math.min(1, Math.max(0, (t - start) / dur));

    const mainStr = fillMain.textContent || '';
    const parenStr = fillParen ? (fillParen.textContent || '') : '';
    const fullText = mainStr + parenStr;
    const cache = getLineGradientWeights(lineEl, idx, fullText);

    let k = tau;
    if (cache.N > 0 && cache.totalWeight > 0) {
      if (tau <= 0) k = 0;
      else if (tau >= 1) k = 1;
      else {
        const tw = tau * cache.totalWeight;
        const cw = cache.cumWeights;
        const N = cache.N;
        let low = 0, high = N - 1, i = 0;
        while (low <= high) {
          const mid = (low + high) >> 1;
          if (cw[mid + 1] <= tw) low = mid + 1;
          else if (cw[mid] > tw) high = mid - 1;
          else { i = mid; break; }
        }
        const charWeight = cw[i + 1] - cw[i];
        const pi = charWeight > 0 ? (tw - cw[i]) / charWeight : 0;
        k = Math.min(1, Math.max(0, (i + pi) / N));
      }
    }

    if (lineEl._kwEl === undefined) {
      lineEl._kwEl = lineEl.querySelector('.lyric-keyword') || null;
    }
    if (lineEl._kwEl) {
      const rStart = parseFloat(lineEl._kwEl.dataset.kwStartRatio ?? '-1');
      const rEnd = parseFloat(lineEl._kwEl.dataset.kwEndRatio ?? '-1');
      let isKwActive = false;
      if (rStart >= 0 && rEnd >= 0) {
        isKwActive = (k >= rStart - 0.02 && k <= rEnd + 0.05);
      } else {
        const kwStart = parseFloat(lineEl._kwEl.dataset.kwStart || '0');
        const kwEnd = parseFloat(lineEl._kwEl.dataset.kwEnd || '0');
        isKwActive = (t >= kwStart - 0.02 && t <= kwEnd + 0.08);
      }
      lineEl._kwEl.classList.toggle('keyword-active', isKwActive);
    }

    if (Math.abs(k - (lineEl._lastK ?? -1)) < 0.0015) return;
    lineEl._lastK = k;

    if (fillParen && parenStr.length > 0) {
      const pStart = parseFloat(fillParen.dataset.startRatio || '0.7');
      const pEnd = Math.max(pStart + 0.1, parseFloat(fillParen.dataset.endRatio || '1.0'));
      const kMain = Math.min(1, Math.max(0, k));
      const kParen = Math.min(1, Math.max(0, (k - pStart) / (pEnd - pStart)));
      fillMain.style.setProperty('--k', kMain.toFixed(4));
      fillParen.style.setProperty('--k', kParen.toFixed(4));
    } else {
      fillMain.style.setProperty('--k', k.toFixed(4));
    }
  }

function startGradientLoop() {}

function resetManualLyricsWheel() {
    app.vars.manualLyricsTargetOffset = 0;
    app.vars.manualLyricsOffset = 0;
    if (app.vars.wheelRafId) {
      cancelAnimationFrame(app.vars.wheelRafId);
      app.vars.wheelRafId = 0;
    }
    if (app.vars.wheelReturnTimer) {
      clearTimeout(app.vars.wheelReturnTimer);
      app.vars.wheelReturnTimer = null;
    }
    if (app.vars.el.lyricsContainer) {
      app.vars.el.lyricsContainer.classList.remove('lyrics-wheeling');
    }
  }

function getLyricsOffsetBounds(container, lines) {
    if (!container || !lines || lines.length <= 1) return { min: 0, max: 0 };
    const containerH = container.clientHeight || 400;
    const anchor = containerH * (CASCADE_CONFIG.anchorY / 100);
    const firstY = lines[0]._baseY !== undefined ? lines[0]._baseY : anchor;
    const lastLine = lines[lines.length - 1];
    const lastY = (lastLine._baseY !== undefined ? lastLine._baseY : anchor) + (lastLine.offsetHeight || 32);
    const totalSpan = lastY - firstY;
    if (totalSpan <= containerH * 0.45) return { min: 0, max: 0 };
    return { min: Math.min(0, anchor - lastY + 24), max: Math.max(0, anchor - firstY) };
  }

function getCachedContainerLyricLines(container) {
    if (!container) return [];
    const childrenLen = container.childElementCount;
    if (!container._cachedLyricLines || container._cachedLyricLinesCount !== childrenLen) {
      container._cachedLyricLines = Array.from(container.querySelectorAll('.lyric-line'));
      container._cachedLyricLinesCount = childrenLen;
    }
    return container._cachedLyricLines;
  }

function applyManualWheelOffset() {
    const container = app.vars.el.lyricsContainer;
    if (!container) return;
    const lines = getCachedContainerLyricLines(container);
    const containerH = container.clientHeight || 400;
    const anchor = containerH * (CASCADE_CONFIG.anchorY / 100);
    const isPerf = document.body.classList.contains('perf') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const cullMin = -140;
    const cullMax = containerH + 140;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line._baseY !== undefined) {
        const curY = line._baseY + app.vars.manualLyricsOffset;
        line.style.setProperty('--y', `${curY.toFixed(1)}px`);
        if (curY < cullMin || curY > cullMax) {
          if (!line._wheelCulled) {
            line._wheelCulled = true;
            line.style.setProperty('--opacity', '0.18');
            if (!isPerf) line.style.setProperty('--blur', '4px');
          }
          continue;
        }
        line._wheelCulled = false;
        const dist = Math.abs(curY - anchor);
        const blur = isPerf ? 0 : Math.min(dist * 0.02, 4);
        const opacity = Math.max(0.18, 0.95 - Math.min(0.77, dist * 0.0025));
        line.style.setProperty('--blur', `${blur.toFixed(2)}px`);
        line.style.setProperty('--opacity', opacity.toFixed(3));
      }
    }
  }

function stepLyricsWheel() {
    const container = app.vars.el.lyricsContainer;
    const diff = app.vars.manualLyricsTargetOffset - app.vars.manualLyricsOffset;
    if (!lyricsWheelInstant && Math.abs(diff) > 0.5) {
      app.vars.manualLyricsOffset += diff * 0.48;
      applyManualWheelOffset();
      app.vars.wheelRafId = requestAnimationFrame(stepLyricsWheel);
    } else {
      app.vars.manualLyricsOffset = app.vars.manualLyricsTargetOffset;
      lyricsWheelInstant = false;
      applyManualWheelOffset();
      app.vars.wheelRafId = 0;
      if (container && app.vars.manualLyricsOffset === 0) {
        container.classList.remove('lyrics-wheeling');
        if (typeof layoutLyricsCascade === 'function') {
          layoutLyricsCascade(app.vars.state.lastActiveLyricIdx, false);
        }
      }
    }
  }

function handleLyricsWheel(e) {
    const container = app.vars.el.lyricsContainer;
    if (!container) return;
    e.preventDefault();
    const lines = getCachedContainerLyricLines(container);
    const bounds = getLyricsOffsetBounds(container, lines);
    if (bounds.min === 0 && bounds.max === 0) return;
    const rawDelta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    app.vars.manualLyricsTargetOffset = Math.max(bounds.min, Math.min(bounds.max, app.vars.manualLyricsTargetOffset - rawDelta * 0.95));
    const isPreciseTouchpad = e.deltaMode === 0 && Math.abs(e.deltaY) < 48;
    const smoothWheelPref = localStorage.getItem('ailu_smooth_wheel_scrolling') === '1';
    lyricsWheelInstant = isPreciseTouchpad || !smoothWheelPref;
    if (lyricsWheelInstant) {
      app.vars.manualLyricsOffset = app.vars.manualLyricsTargetOffset;
    }
    container.classList.add('lyrics-wheeling');
    if (!app.vars.wheelRafId) {
      app.vars.wheelRafId = requestAnimationFrame(stepLyricsWheel);
    }
    if (app.vars.wheelReturnTimer) clearTimeout(app.vars.wheelReturnTimer);
    app.vars.wheelReturnTimer = setTimeout(() => {
      app.vars.wheelReturnTimer = null;
      if (app.vars.state.isPlaying) {
        app.vars.manualLyricsTargetOffset = 0;
        lyricsWheelInstant = false;
        container.classList.add('lyrics-wheeling');
        if (!app.vars.wheelRafId) {
          app.vars.wheelRafId = requestAnimationFrame(stepLyricsWheel);
        }
      } else if (container) {
        container.classList.remove('lyrics-wheeling');
      }
    }, 3200);
  }

function layoutLyricsCascade(activeIndex, snap = false) {
    const container = app.vars.el.lyricsContainer;
    if (!container) return;
    const lines = container.querySelectorAll('.lyric-line');
    const n = lines.length;
    if (n === 0) return;

    container.style.position = 'relative';

    const containerW = container.clientWidth;
    const heights = new Array(n);
    for (let i = 0; i < n; i++) {
      const line = lines[i];
      if (!line._cachedH || container._lastCascadeW !== containerW) {
        line._cachedH = line.offsetHeight;
      }
      heights[i] = line._cachedH;
    }
    container._lastCascadeW = containerW;

    const containerH = container.clientHeight || container.parentElement?.clientHeight || 400;
    const a = activeIndex >= 0 ? Math.min(activeIndex, n - 1) : 0;
    const anchor = containerH * (CASCADE_CONFIG.anchorY / 100);
    const tvElement = app.vars.el.tvKaraoke || document.getElementById('tv-karaoke');
    const isTvk = !!(app.vars.state.isTvKaraokeOpen || (tvElement && tvElement.contains(container)));
    let baseGap = 16;
    if (isTvk) {
      const tvkS = typeof app.fn.getTvk === 'function' ? app.fn.getTvk() : null;
      const rawG = tvkS && tvkS.gap !== undefined ? Number(tvkS.gap) : 16;
      baseGap = (!isNaN(rawG) ? rawG : 16) * 2;
    }
    const extraMargin = baseGap * 1.0;

                         
    const targets = new Array(n);

    let y = anchor;
    for (let i = a; i < n; i++) {
      const dist = activeIndex >= 0 ? (i - a) : i;
      targets[i] = { y, dist, past: false };
      y += heights[i] + baseGap + (i === a ? extraMargin : 0);
    }

    y = anchor;
    for (let i = a - 1; i >= 0; i--) {
      y -= heights[i] + baseGap;
      const dist = activeIndex >= 0 ? (a - i) : (i + 1);
      targets[i] = { y, dist, past: true };
    }

                      
    const isPerf = document.body.classList.contains('perf') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (snap) {
      container.classList.add('no-transition');
    }

    for (let i = 0; i < n; i++) {
      const line = lines[i];
      const t = targets[i];
      line._baseY = t.y;
      const finalY = Math.round(t.y + app.vars.manualLyricsOffset);
      const delay = isPerf ? 0 : Math.min(t.dist * CASCADE_CONFIG.delayStep, CASCADE_CONFIG.maxDelay);
      const blur = (isPerf || t.dist === 0) ? 0 : Math.min(t.dist * CASCADE_CONFIG.blurStep, CASCADE_CONFIG.maxBlur);
      const opacity = t.dist === 0 ? 1 : (t.past ? CASCADE_CONFIG.pastOpacity : Math.max(0.45 - t.dist * 0.1, 0.08));

      if (line._lastFinalY !== finalY) {
        line._lastFinalY = finalY;
        line.style.setProperty('--y', `${finalY}px`);
      }
      if (line._lastBlur !== blur) {
        line._lastBlur = blur;
        line.style.setProperty('--blur', `${blur.toFixed(2)}px`);
      }
      const opStr = opacity.toFixed(3);
      if (line._lastOpacity !== opStr) {
        line._lastOpacity = opStr;
        line.style.setProperty('--opacity', opStr);
      }
      if (line._lastDelay !== delay) {
        line._lastDelay = delay;
        line.style.setProperty('--delay', `${delay}ms`);
      }
      if (!line._hasDur) {
        line.style.setProperty('--duration', `${CASCADE_CONFIG.duration}s`);
        line.style.setProperty('--bezier', CASCADE_CONFIG.bezier);
        line._hasDur = true;
      }
    }

    if (snap) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          container.classList.remove('no-transition');
        });
      });
    }
  }

function updateSyncedLyricsHighlight(currentTime) {
    if (typeof updateMiniLyricsHighlight === 'function') updateMiniLyricsHighlight(currentTime);
    if (!app.vars.state.syncedLyrics || app.vars.state.syncedLyrics.length === 0 || !app.vars.state.isWindowVisible) return;

    const validLines = getCachedValidLines();
    const lookAhead = app.vars.state.isCustomLyrics ? 0.25 : 0.0;
    const matchTime = currentTime + lookAhead;
    const activeIndex = findActiveLineIndex(validLines, matchTime);
    const activeIdx = activeIndex;

    if (activeIndex >= 0 && app.vars.state.isPlaying) {
      const line = app.vars.state.syncedLyrics[activeIndex];
      const currentLineTime = getLineStartTime(activeIndex);
      const nextLineTime = getLineEndTime(activeIndex);
      const lineDur = Math.max(0.5, nextLineTime - currentLineTime);
      const progress = Math.min(Math.max((matchTime - currentLineTime) / lineDur, 0), 0.999);

      if (line) {
        if (!line._wordsList) {
          line._wordsList = (line.text || '').replace(/<[^>]+>/g, '').trim().split(/\s+/).filter(Boolean);
        }
        const words = line._wordsList;
        const totalWords = words.length;
        const currentWordIndex = totalWords > 0 ? Math.floor(progress * totalWords) : 0;
        const activeWordText = totalWords > 0 ? words[currentWordIndex] : '';

        const stateKey = `${activeIndex}-${currentWordIndex}`;
        if (app.vars.state.lastBroadcastStateKey !== stateKey) {
          app.vars.state.lastBroadcastStateKey = stateKey;
          app.fn.throttledSendStateToServer(activeWordText, currentWordIndex, activeIndex);
        }
      }
    }

    const parent = app.vars.el.lyricsContainer;
    const hasLayout = !!(parent && parent.clientHeight >= 40);
    const lineChanged = app.vars.state.lastActiveLyricIdx !== activeIndex || app.vars.state.forceLyricsScroll;
    const shouldSnap = app.vars.state.forceSnapLyrics;

    if (lineChanged && app.vars.state.lastActiveLyricIdx !== activeIndex) {
      resetManualLyricsWheel();
    }

    if (hasLayout && (lineChanged || shouldSnap)) {
      if (getAdv('lyrics_autoscroll', true)) {
        layoutLyricsCascade(activeIndex, shouldSnap);
      } else if (shouldSnap) {
        layoutLyricsCascade(activeIndex, true);
      }
      app.vars.state.forceLyricsScroll = false;
      app.vars.state.forceSnapLyrics = false;
      app.vars.state.lastActiveLyricIdx = activeIndex;
    } else if (hasLayout && !app.vars.state.forceLyricsScroll) {
      app.vars.state.lastActiveLyricIdx = activeIndex;
    }

    const updateActiveLineWords = (lineEl, idx) => {
      if (!lineEl) return;
      if (isGradientMode()) {
        updateActiveGradient(lineEl);
        return;
      }
      if (lineEl._kwEl === undefined) {
        lineEl._kwEl = lineEl.querySelector('.lyric-keyword') || null;
      }
      if (lineEl._kwEl) {
        const kwStart = parseFloat(lineEl._kwEl.dataset.kwStart || '0');
        const kwEnd = parseFloat(lineEl._kwEl.dataset.kwEnd || '0');
        const isKwActive = (currentTime >= kwStart - 0.02 && currentTime <= kwEnd + 0.08);
        lineEl._kwEl.classList.toggle('keyword-active', isKwActive);
      }
      if (getAdv('karaoke_words', true) && app.vars.state.lyricsMode === 'word') {
        const line = app.vars.state.syncedLyrics[idx];
        if (line && line.words && Array.isArray(line.words) && line.words.length > 0) {
          if (!lineEl._wordSpans) lineEl._wordSpans = lineEl.querySelectorAll('.lyric-word');
          const wordSpans = lineEl._wordSpans;
          for (let wIdx = 0; wIdx < wordSpans.length; wIdx++) {
            const wSpan = wordSpans[wIdx];
            const w = line.words[wIdx];
            const wStart = w ? (w.start !== undefined ? w.start : (w.time || 0)) : 0;
            const wEnd = w ? (w.end !== undefined ? w.end : (w.endTime || getLineEndTime(idx))) : getLineEndTime(idx);
            const isP = wSpan.classList.contains('lyric-paren') ? ' lyric-paren' : '';
            const isKw = wSpan.classList.contains('lyric-keyword');
            const isWordActive = (currentTime >= wStart && currentTime < wEnd);
            const isKwActive = (isKw && isWordActive) ? ' keyword-active' : '';
            const kwCls = isKw ? ' lyric-keyword' : '';
            const nextCls = (currentTime >= wEnd ? 'lyric-word past-word' : (isWordActive ? 'lyric-word active-word' : 'lyric-word')) + isP + kwCls + isKwActive;
            if (wSpan.className !== nextCls) wSpan.className = nextCls;
          }
        } else {
          if (!lineEl._wordSpans) lineEl._wordSpans = lineEl.querySelectorAll('.lyric-word');
          const wordSpans = lineEl._wordSpans;
          const currentWordIndex = computeEstimatedWordIndex(wordSpans, matchTime, idx);
          if (lineEl._lastWordIdx !== currentWordIndex) {
            lineEl._lastWordIdx = currentWordIndex;
            for (let wIdx = 0; wIdx < wordSpans.length; wIdx++) {
              const wSpan = wordSpans[wIdx];
              const isP = wSpan.classList.contains('lyric-paren') ? ' lyric-paren' : '';
              const isKw = wSpan.classList.contains('lyric-keyword');
              const isWordActive = (wIdx === currentWordIndex);
              const isKwActive = (isKw && isWordActive) ? ' keyword-active' : '';
              const kwCls = isKw ? ' lyric-keyword' : '';
              const nextCls = (wIdx < currentWordIndex ? 'lyric-word past-word' : (isWordActive ? 'lyric-word active-word' : 'lyric-word')) + isP + kwCls + isKwActive;
              if (wSpan.className !== nextCls) wSpan.className = nextCls;
            }
          }
        }
      }
    };

    if (!lineChanged) {
      if (activeIndex >= 0) {
        updateActiveLineWords(document.getElementById(`lyric-line-${activeIndex}`), activeIndex);
      }
    } else {
      const prevActiveIdx = app.vars.state.lastActiveLyricIdx;
      const isSequential = (prevActiveIdx >= 0 && activeIndex === prevActiveIdx + 1 && !shouldSnap && !app.vars.state.forceLyricsScroll);

      if (isSequential) {
        const prevEl = document.getElementById(`lyric-line-${prevActiveIdx}`);
        if (prevEl) {
          prevEl.classList.remove('active');
          if (prevEl._kwEl) {
            prevEl._kwEl.classList.remove('keyword-active');
          } else {
            const prevKw = prevEl.querySelector('.lyric-keyword.keyword-active');
            if (prevKw) prevKw.classList.remove('keyword-active');
          }
          if (prevEl.classList.contains('gradient-line')) {
            prevEl.querySelectorAll('.lyric-fill').forEach(f => f.style.setProperty('--k', '0'));
          }
          if (app.vars.state.syncedLyrics[prevActiveIdx]?.isGap) {
            prevEl.classList.add('past-gap');
          }
          if (!isGradientMode() && getAdv('karaoke_words', true) && app.vars.state.lyricsMode === 'word') {
            (prevEl._wordSpans || prevEl.querySelectorAll('.lyric-word')).forEach(wSpan => {
              const isP = wSpan.classList.contains('lyric-paren') ? ' lyric-paren' : '';
              const isKw = wSpan.classList.contains('lyric-keyword') ? ' lyric-keyword' : '';
              wSpan.className = 'lyric-word past-word' + isP + isKw;
            });
          }
        }
        if (activeIndex >= 0) {
          const activeLineEl = document.getElementById(`lyric-line-${activeIndex}`);
          if (activeLineEl) {
            if (!activeLineEl.classList.contains('active')) activeLineEl.classList.add('active');
            updateActiveLineWords(activeLineEl, activeIndex);
          }
          app.vars.cachedActiveGapEl = (app.vars.state.syncedLyrics[activeIndex]?.isGap) ? activeLineEl : null;
        } else {
          app.vars.cachedActiveGapEl = null;
        }
      } else {
        document.querySelectorAll('.lyric-line').forEach((lineEl, idx) => {
          const line = app.vars.state.syncedLyrics[idx];
          if (line && line.isGap) {
            lineEl.classList.toggle('past-gap', idx < activeIndex);
          }
          if (idx === activeIndex) {
            if (!lineEl.classList.contains('active')) lineEl.classList.add('active');
            updateActiveLineWords(lineEl, idx);
          } else {
            if (lineEl.classList.contains('active')) lineEl.classList.remove('active');
            if (lineEl._kwEl) {
              lineEl._kwEl.classList.remove('keyword-active');
            } else {
              const kw = lineEl.querySelector('.lyric-keyword.keyword-active');
              if (kw) kw.classList.remove('keyword-active');
            }
            if (lineEl.classList.contains('gradient-line')) {
              lineEl.querySelectorAll('.lyric-fill').forEach(f => f.style.setProperty('--k', '0'));
            }
            if (!isGradientMode() && getAdv('karaoke_words', true) && app.vars.state.lyricsMode === 'word') {
              const targetClsBase = idx < activeIndex ? 'lyric-word past-word' : 'lyric-word';
              (lineEl._wordSpans || lineEl.querySelectorAll('.lyric-word')).forEach(wSpan => {
                const isP = wSpan.classList.contains('lyric-paren') ? ' lyric-paren' : '';
                const isKw = wSpan.classList.contains('lyric-keyword') ? ' lyric-keyword' : '';
                const nextCls = targetClsBase + isP + isKw;
                if (wSpan.className !== nextCls) wSpan.className = nextCls;
              });
            }
          }
        });
        app.vars.cachedActiveGapEl = (activeIndex >= 0 && app.vars.state.syncedLyrics[activeIndex]?.isGap)
          ? document.getElementById(`lyric-line-${activeIndex}`) : null;
      }
    }

    if (app.vars.cachedActiveGapEl && app.vars.state.syncedLyrics && activeIndex >= 0) {
      updateActiveGapProgress(app.vars.cachedActiveGapEl, matchTime);
    }
  }

function updateLyricsModeButton() {
    if (!app.vars.el.btnLyricsMode) return;
    const isWordEnabled = getAdv('karaoke_words', true);
    if (!isWordEnabled && app.vars.state.lyricsMode === 'word') {
      app.vars.state.lyricsMode = 'line';
    }
    const lblEl = app.vars.el.btnLyricsMode.querySelector('span');
    app.fn.tSet(lblEl, app.vars.state.lyricsMode === 'word' ? 'Word' : 'Line');
  }

function resetTvIdleTimer() {
    if (!app.vars.state.isTvKaraokeOpen || !app.vars.el.tvKaraoke) return;
    app.vars.el.tvKaraoke.classList.remove('tv-idle');
    clearTimeout(app.vars.tvIdleTimer);
    app.vars.tvIdleTimer = setTimeout(() => {
      const tvkPanel = document.getElementById('tvk-panel');
      if (tvkPanel && tvkPanel.classList.contains('open')) return;
      if (app.vars.state.isTvKaraokeOpen && app.vars.el.tvKaraoke) {
        app.vars.el.tvKaraoke.classList.add('tv-idle');
      }
    }, 1200);
  }

function syncTvBanner() {
    const tvBg = app.vars.el.tvBg || document.getElementById('tv-bg');
    if (!tvBg) return;

    let layerA = document.getElementById('tv-bg-layer-a');
    let layerB = document.getElementById('tv-bg-layer-b');
    if (!layerA || !layerB) {
      tvBg.innerHTML = '<div class="tv-bg-layer active" id="tv-bg-layer-a"></div><div class="tv-bg-layer" id="tv-bg-layer-b"></div>';
      layerA = document.getElementById('tv-bg-layer-a');
      layerB = document.getElementById('tv-bg-layer-b');
      activeTvLayerIdx = 0;
      activeTvBannerKey = '';
    }

    const banner = document.getElementById('right-panel-banner');
    let bannerType = 'none';
    let bannerSrc = '';

    if (banner && banner.style.display !== 'none' && banner.style.opacity !== '0') {
      const bannerImg = banner.querySelector('.banner-image');
      const video = banner.querySelector('video');
      const img = banner.querySelector('img');
      if (video && video.src) {
        bannerType = 'video';
        bannerSrc = video.src;
      } else if (img && img.src) {
        bannerType = 'img';
        bannerSrc = img.src;
      } else if (bannerImg && bannerImg.style.backgroundImage && bannerImg.style.backgroundImage !== 'none') {
        bannerType = 'bg';
        bannerSrc = bannerImg.style.backgroundImage;
      } else if (banner.style.backgroundImage && banner.style.backgroundImage !== 'none') {
        bannerType = 'bg';
        bannerSrc = banner.style.backgroundImage;
      }
    }

    if (bannerType === 'none') {
      const thumb = app.fn.getTrackThumbUrl(app.vars.state.currentTrack);
      if (thumb) {

        bannerType = 'fallback';
        bannerSrc = thumb;
      }
    }

    const newKey = `${bannerType}:${bannerSrc}`;
    if (newKey === activeTvBannerKey) return;

    const layers = [layerA, layerB];
    const prevLayer = layers[activeTvLayerIdx];
    const nextIdx = 1 - activeTvLayerIdx;
    const nextLayer = layers[nextIdx];

    if (tvBannerTransitionTimer) {
      clearTimeout(tvBannerTransitionTimer);
      tvBannerTransitionTimer = null;
    }

    nextLayer.innerHTML = '';
    nextLayer.style.backgroundImage = '';
    nextLayer.classList.remove('fallback');

    let transitionDone = false;
    const activateNext = () => {
      if (transitionDone) return;
      transitionDone = true;
      nextLayer.classList.add('active');
      prevLayer.classList.remove('active');
      activeTvLayerIdx = nextIdx;
      activeTvBannerKey = newKey;

      tvBannerTransitionTimer = setTimeout(() => {
        prevLayer.innerHTML = '';
        prevLayer.style.backgroundImage = '';
        prevLayer.classList.remove('fallback');
        tvBannerTransitionTimer = null;
      }, 550);
    };

    if (bannerType === 'video') {
      const vid = document.createElement('video');
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.src = bannerSrc;
      vid.onloadeddata = () => {
        vid.play().catch(() => {});
        activateNext();
      };
      vid.onerror = () => activateNext();
      nextLayer.appendChild(vid);
    } else if (bannerType === 'img') {
      const img = document.createElement('img');
      img.onload = () => activateNext();
      img.onerror = () => activateNext();
      img.src = bannerSrc;
      nextLayer.appendChild(img);
    } else if (bannerType === 'bg') {
      nextLayer.style.backgroundImage = bannerSrc;
      activateNext();
    } else if (bannerType === 'fallback') {
      nextLayer.classList.add('fallback');
      const img = new Image();
      img.onload = () => {
        nextLayer.style.backgroundImage = `url(${JSON.stringify(bannerSrc)})`;
        activateNext();
      };
      img.onerror = () => {
        nextLayer.style.backgroundImage = `url(${JSON.stringify(bannerSrc)})`;
        activateNext();
      };
      img.src = bannerSrc;
    } else {
      activateNext();
    }
  }

export function register() {
  app.fn.prefetchLyricsForTrack = prefetchLyricsForTrack;
  app.fn.prefetchTrackMetaList = prefetchTrackMetaList;
  app.fn.prefetchUpcomingQueueLyrics = prefetchUpcomingQueueLyrics;
  app.fn.flipAnimate = flipAnimate;
  app.fn.setRightPanelLyricsEmptySmooth = setRightPanelLyricsEmptySmooth;
  app.fn.setLyricsEmpty = setLyricsEmpty;
  app.fn.loadSyncedLyrics = loadSyncedLyrics;
  app.fn.getLyricsWordStyle = getLyricsWordStyle;
  app.fn.renderLyricsView = renderLyricsView;
  app.fn.renderMiniLyrics = renderMiniLyrics;
  app.fn.updateMiniLyricsHighlight = updateMiniLyricsHighlight;
  app.fn.updateLyricsPadding = updateLyricsPadding;
  app.fn.applyI18n = applyI18n;
  app.fn.scheduleI18nApply = scheduleI18nApply;
  app.fn.fetchAndApplyTranslation = fetchAndApplyTranslation;
  app.fn.updateLyricsTranslationUI = updateLyricsTranslationUI;
  app.fn.updateActiveGapProgress = updateActiveGapProgress;
  app.fn.getLyricsEase = getLyricsEase;
  app.fn.getLyricsSpeed = getLyricsSpeed;
  app.fn.applyLyricsEase = applyLyricsEase;
  app.fn.getLyricsGradientTightness = getLyricsGradientTightness;
  app.fn.applyLyricsGradientTightness = applyLyricsGradientTightness;
  app.fn.animateLyricsScroll = animateLyricsScroll;
  app.fn.updateActiveGradient = updateActiveGradient;
  app.fn.layoutLyricsCascade = layoutLyricsCascade;
  app.fn.updateSyncedLyricsHighlight = updateSyncedLyricsHighlight;
  app.fn.resetTvIdleTimer = resetTvIdleTimer;
  app.fn.syncTvBanner = syncTvBanner;
}

export async function init() {
  app.vars.lyricsSessionCache = new Map();
  app.vars.wordsSessionCache = new Map();
[app.vars.lyricsSessionCache, app.vars.wordsSessionCache].forEach(m => {
    const origSet = m.set.bind(m);
    m.set = function(k, v) {
      const res = origSet(k, v);
      app.fn.boundMap(m, 30);
      return res;
    };
  });
  LYRIC_STOP_WORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'if', 'then', 'else', 'when', 'at', 'by', 'for', 'with', 'about', 'against',
    'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out',
    'on', 'off', 'over', 'under', 'again', 'further', 'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few', 'more',
    'most', 'other', 'some', 'such', 'no', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'can', 'will', 'just',
    'should', 'now', 'i', 'me', 'my', 'myself', 'we', 'our', 'ours', 'ourselves', 'you', 'your', 'yours', 'yourself', 'yourselves',
    'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself', 'it', 'its', 'itself', 'they', 'them', 'their', 'theirs',
    'themselves', 'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'am', 'is', 'are', 'was', 'were', 'be',
    'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did', 'doing', 'would', 'could', 'im', 'ive', 'dont',
    'cant', 'wont', 'youre', 'theyre', 'weve', 'hes', 'shes', 'yeah', 'oh', 'ooh', 'ah', 'la', 'na', 'uh', 'baby',
    'и', 'в', 'во', 'не', 'что', 'он', 'на', 'я', 'с', 'со', 'как', 'а', 'то', 'все', 'она', 'так', 'его', 'но', 'да', 'ты',
    'к', 'ко', 'у', 'же', 'вы', 'за', 'бы', 'по', 'только', 'ее', 'мне', 'было', 'вот', 'от', 'меня', 'еще', 'нет', 'о',
    'об', 'про', 'из', 'ему', 'теперь', 'когда', 'даже', 'ну', 'вдруг', 'ли', 'если', 'уже', 'или', 'ни', 'быть', 'был',
    'него', 'до', 'вас', 'нибудь', 'опять', 'уж', 'вам', 'ведь', 'там', 'потом', 'себя', 'ничего', 'ей', 'может', 'они',
    'тут', 'где', 'есть', 'надо', 'ней', 'для', 'мы', 'тебя', 'их', 'чем', 'была', 'сам', 'чтоб', 'без', 'будто', 'чего',
    'раз', 'тоже', 'себе', 'под', 'будет', 'ж', 'тогда', 'кто', 'этот', 'того', 'потому', 'этого', 'какой', 'совсем', 'ним',
    'здесь', 'этом', 'один', 'почти', 'мой', 'тем', 'чтобы', 'нее', 'сейчас', 'были', 'куда', 'зачем', 'всех', 'никогда',
    'можно', 'при', 'наконец', 'два', 'другой', 'хоть', 'после', 'над', 'больше', 'тот', 'через', 'эти', 'нас', 'всего',
    'них', 'какая', 'много', 'разве', 'три', 'эту', 'моя', 'впрочем', 'хорошо', 'свою', 'этой', 'перед', 'иногда', 'лучше',
    'чуть', 'том', 'нельзя', 'такой', 'им', 'более', 'всегда', 'конечно', 'всю', 'между', 'ага', 'угу', 'эх', 'ай', 'ой'
  ]);
window.renderLyricsView = renderLyricsView;
window.setSyncedLyricsForTesting = (lyrics) => {
    app.vars.state.syncedLyrics = lyrics;
    renderLyricsView();
  };
window.addEventListener('resize', () => {
    app.vars.state.forceLyricsScroll = true;
    app.vars.state.forceSnapLyrics = true;
    updateLyricsPadding();
    if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
  });
if (window.ResizeObserver && app.vars.el.lyricsContainer) {
    let lastObservedH = 0;
    let lastObservedW = 0;
    new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const h = Math.round(rect?.height || app.vars.el.lyricsContainer.clientHeight || 0);
      const w = Math.round(rect?.width || app.vars.el.lyricsContainer.clientWidth || 0);
      if (h <= 0 && w <= 0) {
        lastObservedH = 0;
        lastObservedW = 0;
        return;
      }
      if (Math.abs(h - lastObservedH) > 4 || Math.abs(w - lastObservedW) > 4) {
        lastObservedH = h;
        lastObservedW = w;
        updateLyricsPadding();
        if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      }
    }).observe(app.vars.el.lyricsContainer);
  }
  AUTO_I18N_SELECTORS = [
    '[data-i18n]',
    '.setting-name',
    '.setting-hint',
    '.setting-item-top div > span:not(.setting-name):not(.ailu-beta-badge)',
    '.setting-item > div:not([class]):not(:has(*))',
    '.setting-hints > span',
    '.customizer-box > div:first-child',
    '.settings-section-title',
    '.rail-drawer-title',
    '.home-pane-label',
    '.dialog-header h3',
    '.modal-title',
    '.btn-pill-primary > span',
    '.btn-outline-pill > span',
    '.custom-lyrics-tip > span',
    '.empty-hint',
    'button.btn-pill-primary:not(:has(*))',
    'button.btn-outline-pill:not(:has(*))',
    'button.btn-text:not(:has(*))',
    'button.btn-text-error:not(:has(*))',
    'button.theme-mode-btn:not(:has(*))',
    '.settings-nav-btn > span',
    '.sb-horiz-tab',
    '.np-queue-tab',
    '.search-chip',
    '.audio-tab > span:not([class])',
    '.artist-horiz-tab > span:not([class])',
    '.sleep-timer-hint',
    '.hq-label',
    '.cpm-import-label',
    '.download-section-label',
    '.tvk-label',
    '.tvk-pill-btn'
  ].join(', ');
  DYNAMIC_EXCLUDE_SEL = [
    '#ui-lang-dropdown', '#tr-lang-dropdown', '#langMenu',
    '#right-panel-title', '#right-panel-artist', '.right-panel-meta',
    '#playbar-title', '#playbar-artist', '.playbar-left .track-meta',
    '#tv-karaoke-title', '#tv-karaoke-artist', '.tv-karaoke-meta',
    '#playlist-detail-title', '#playlist-detail-desc', '#playlist-detail-count',
    '#album-detail-title', '#album-detail-artist', '#album-detail-count',
    '#artist-profile-name', '#artist-profile-bio', '#artist-fans-line', '#artist-tracks-count',
    '#my-wave-focused-title', '#my-wave-focused-artist', '#jump-focused-title', '#jump-focused-artist',
    '#favorites-subtitle', '#local-subtitle', '.setting-value', '.time-label',
    '.track-row', '.sp-card', '.sb-lib-row', '.np-queue-row', '#lyrics-container',
    '.ailu-hero-title', '.settings-version-tag', '#about-version'
  ].join(', ');
  PROTECTED_BRAND_TEXTS = new Set([
    'ailu', 'youtube', 'youtube music', 'soundcloud', 'spotify', 'apple music',
    'deezer', 'yandex music', 'discord rpc', 'last.fm', 'lrclib', 'musixmatch',
    'kugou lrc', 'netease', 'genius', 'google sans', 'sf pro', 'lucide crisp',
    'solar duotone', 'yt-dlp', 'ffmpeg', 'beta', 'new', 'mp3', 'flac', 'm4a', 'opus', 'wav'
  ]);
  app.vars.BUILTIN_UI_DICT = window.BUILTIN_UI_DICT || {};
  i18nApplyVersion = 0;
window.collectI18n = collectI18n;
window.applyI18n = applyI18n;
window.BUILTIN_UI_DICT = app.vars.BUILTIN_UI_DICT;
collectI18n();
applyI18n(localStorage.getItem('ailu_ui_lang') || 'en');
  lyricsTranslationCache = new Map();
  CUSTOM_SHIFT_LEAD_SECONDS = 4.0;
  LYRIC_EASINGS = {
    inout: { css: 'cubic-bezier(0.786, 0.648, 0, 0.935)', fn: customBezierEase },
    quad: { css: 'cubic-bezier(0.45, 0, 0.55, 1)', fn: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) },
    sine: { css: 'cubic-bezier(0.37, 0, 0.63, 1)', fn: (t) => -(Math.cos(Math.PI * t) - 1) / 2 },
    out: { css: 'cubic-bezier(0.22, 1, 0.36, 1)', fn: (t) => 1 - Math.pow(1 - t, 4) },
    outsine: { css: 'cubic-bezier(0.39, 0.575, 0.565, 1)', fn: (t) => Math.sin((t * Math.PI) / 2) },
    expo: { css: 'cubic-bezier(0.16, 1, 0.3, 1)', fn: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)) },
    linear: { css: 'linear', fn: (t) => t }
  };
app.vars.lyricsScrollRaf = 0;
if (app.vars.el.lyricsContainer) {
    app.vars.el.lyricsContainer.addEventListener('wheel', handleLyricsWheel, { passive: false });
    ['touchstart', 'pointerdown'].forEach((ev) => app.vars.el.lyricsContainer.addEventListener(ev, () => cancelAnimationFrame(app.vars.lyricsScrollRaf), { passive: true }));
  }
if (app.vars.el.tvKaraokeContent) {
    app.vars.el.tvKaraokeContent.addEventListener('wheel', handleLyricsWheel, { passive: false });
  }
applyLyricsEase();
applyLyricsGradientTightness();
  PUNCT_OR_SPACE_REGEX = /^[\s\p{P}]$/u;
  CJK_REGEX = /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]$/u;
  MARK_REGEX = /^\p{M}$/u;
  CYRILLIC_VOWELS = new Set('аеёиоуыэюяєіїўѣѵѫѧѩѭ');
  LATIN_VOWEL_EXTRA = new Set(['æ', 'ø', 'œ', 'ı']);
  gradientLineCache = {
    lineEl: null,
    lineIdx: -1,
    text: '',
    N: 0,
    cumWeights: null,
    totalWeight: 0
  };
app.vars.gradientRaf = 0;
  CASCADE_CONFIG = {
    anchorY: 35,
    delayStep: 35,
    maxDelay: 180,
    duration: 1.15,
    bezier: 'cubic-bezier(0.22, 1, 0.36, 1)',
    blurStep: 1.3,
    maxBlur: 6,
    pastOpacity: 0.12
  };
  app.vars.manualLyricsOffset = 0;
  app.vars.manualLyricsTargetOffset = 0;
  app.vars.wheelRafId = 0;
  app.vars.wheelReturnTimer = null;
  lyricsWheelInstant = false;
if (app.vars.el.btnLyricsMode) {
    updateLyricsModeButton();
    app.vars.el.btnLyricsMode.addEventListener('click', () => {
      if (!getAdv('karaoke_words', true)) {
        app.vars.state.lyricsMode = 'line';
        updateLyricsModeButton();
        return;
      }
      app.vars.state.lyricsMode = app.vars.state.lyricsMode === 'line' ? 'word' : 'line';
      updateLyricsModeButton();
      renderLyricsView();
      if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
    });
  }
if (app.vars.el.btnTranslateLyrics) {
    app.vars.el.btnTranslateLyrics.addEventListener('click', () => {
      app.vars.state.trActive = !app.vars.state.trActive;
      updateLyricsTranslationUI();
      if (app.vars.state.trActive) {
        fetchAndApplyTranslation();
      } else {
        app.vars.state.currentTranslations = null;
        renderLyricsView();
        if (app.vars.el.nativeAudio) updateSyncedLyricsHighlight(app.vars.el.nativeAudio.currentTime || 0);
      }
      if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(app.vars.state.lastActiveLyricIdx, true);
    });
  }
  app.vars.lyricsContainerParent = null;
  app.vars.lyricsContainerSibling = null;
  app.vars.tvIdleTimer = null;
  activeTvBannerKey = '';
  activeTvLayerIdx = 0;
  tvBannerTransitionTimer = null;
}
