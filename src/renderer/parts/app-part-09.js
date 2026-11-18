// app-part-09.js - Ailu renderer application
  const LYRIC_STOP_WORDS = new Set([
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

  function computeLyricsKeywords() {
    if (!state.syncedLyrics || !state.syncedLyrics.length) return;
    const totalDuration = state.duration || (el.nativeAudio ? el.nativeAudio.duration : 0) || 180;
    let peaks = null;
    if (state.currentTrack && typeof computeFastWaveformPeaks === 'function') {
      peaks = computeFastWaveformPeaks(state.currentTrack, 120);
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

    for (let idx = 0; idx < state.syncedLyrics.length; idx++) {
      const line = state.syncedLyrics[idx];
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

  function renderLyricsView() {
    window.renderLyricsView = renderLyricsView;
    cachedActiveGapEl = null;
    cachedLyricsValidLines = null;
    cachedLyricsRef = null;
    if (!el.lyricsContainer) return;
    if (state.syncedLyrics.length === 0) return;
    if (state.isTvKaraokeOpen) {
      if (el.tvKaraokeContent && el.lyricsContainer.parentNode !== el.tvKaraokeContent) {
        el.tvKaraokeContent.appendChild(el.lyricsContainer);
      }
      if (typeof syncTvLayout === 'function') syncTvLayout(false);
      if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
    }
    if (el.lyricsContainer) el.lyricsContainer.style.opacity = '1';
    computeLyricsKeywords();
    el.lyricsContainer.innerHTML = '';

    state.syncedLyrics.forEach((line, index) => {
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
        const isRtl = (typeof window.isRtlLanguageCode === 'function' && window.isRtlLanguageCode(state?.lyricsTranslationLang)) || (typeof RTL_CHAR_RE !== 'undefined' ? RTL_CHAR_RE.test(lineText) : (typeof isRtlText === 'function' && isRtlText(lineText)));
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

        if (state.trActive && state.currentTranslations && state.currentTranslations[index]) {
          const trDiv = document.createElement('div');
          trDiv.className = 'lyric-translation';
          trDiv.dir = 'auto';
          trDiv.textContent = state.currentTranslations[index];
          div.appendChild(trDiv);
        }
      }

      if (line.time >= 0) {
        div.addEventListener('click', () => {
          const seekTime = getLineStartTime(index);
          if (el.nativeAudio && seekTime >= 0) el.nativeAudio.currentTime = seekTime;
          if (typeof updateSyncedLyricsHighlight === 'function') {
            updateSyncedLyricsHighlight(seekTime >= 0 ? seekTime : (el.nativeAudio?.currentTime || 0));
          }
        });
      }
      el.lyricsContainer.appendChild(div);
    });
    updateLyricsPadding();
    if (typeof resetManualLyricsWheel === 'function') resetManualLyricsWheel();
    state.lastActiveLyricIdx = -1;
    state.forceLyricsScroll = true;
    state.forceSnapLyrics = true;
    if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(-1, true);
    if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
    renderMiniLyrics();
    tagWrappedLyricRows(el.lyricsContainer);
    if (typeof updateTvkLyricsStatus === 'function') updateTvkLyricsStatus();
  }
  window.renderLyricsView = renderLyricsView;
  window.setSyncedLyricsForTesting = (lyrics) => {
    state.syncedLyrics = lyrics;
    renderLyricsView();
  };

  function renderMiniLyrics() {
    const container = document.getElementById('mini-lyrics-container');
    if (!container) return;
    if (!state.syncedLyrics || state.syncedLyrics.length === 0) {
      container.innerHTML = '<div class="mini-lyrics-empty">No lyrics</div>';
      return;
    }
    container.innerHTML = '';
    state.syncedLyrics.forEach((line, index) => {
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
          if (el.nativeAudio && seekTime >= 0) el.nativeAudio.currentTime = seekTime;
        });
      }
      container.appendChild(div);
    });
  }

  function getCachedValidLines() {
    if (cachedLyricsValidLines && cachedLyricsRef === state.syncedLyrics) {
      return cachedLyricsValidLines;
    }
    cachedLyricsRef = state.syncedLyrics;
    const lines = state.syncedLyrics;
    const result = [];
    if (Array.isArray(lines)) {
      for (let i = 0; i < lines.length; i++) {
        const startTime = getLineStartTime(i);
        if (startTime >= 0) result.push({ time: startTime, index: i });
      }
    }
    cachedLyricsValidLines = result;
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
    if (state.isTvKaraokeOpen) return;
    if (!document.body.classList.contains('mini') || !document.body.classList.contains('mini-lyrics-on')) return;
    if (!state.syncedLyrics || state.syncedLyrics.length === 0 || !state.isWindowVisible) return;
    const container = document.getElementById('mini-lyrics-container');
    if (!container || container.offsetParent === null) return;

    const validLines = getCachedValidLines();
    const lookAhead = state.isCustomLyrics ? 0.25 : 0.0;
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
        const line = state.syncedLyrics[activeIndex];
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
        } else if (getAdv('karaoke_words', true) && state.lyricsMode === 'word') {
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
    const c = el.lyricsContainer;
    if (!c) return;
    c.style.paddingTop = '0px';
    c.style.paddingBottom = '0px';
    tagWrappedLyricRows(c);
    if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(state.lastActiveLyricIdx, true);
  }
  window.addEventListener('resize', () => {
    state.forceLyricsScroll = true;
    state.forceSnapLyrics = true;
    updateLyricsPadding();
    if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
  });
  if (window.ResizeObserver && el.lyricsContainer) {
    let lastObservedH = 0;
    let lastObservedW = 0;
    new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const h = Math.round(rect?.height || el.lyricsContainer.clientHeight || 0);
      const w = Math.round(rect?.width || el.lyricsContainer.clientWidth || 0);
      if (h <= 0 && w <= 0) {
        lastObservedH = 0;
        lastObservedW = 0;
        return;
      }
      if (Math.abs(h - lastObservedH) > 4 || Math.abs(w - lastObservedW) > 4) {
        lastObservedH = h;
        lastObservedW = w;
        updateLyricsPadding();
        if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
      }
    }).observe(el.lyricsContainer);
  }

  const AUTO_I18N_SELECTORS = [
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

  const DYNAMIC_EXCLUDE_SEL = [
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

  const PROTECTED_BRAND_TEXTS = new Set([
    'ailu', 'youtube', 'youtube music', 'soundcloud', 'spotify', 'apple music',
    'deezer', 'yandex music', 'discord rpc', 'last.fm', 'lrclib', 'musixmatch',
    'kugou lrc', 'netease', 'genius', 'google sans', 'sf pro', 'lucide crisp',
    'solar duotone', 'yt-dlp', 'ffmpeg', 'beta', 'new', 'mp3', 'flac', 'm4a', 'opus', 'wav'
  ]);

  function isI18nFixed(element) {
    if (!element || element.hasAttribute('data-i18n-fixed')) return true;
    if (element.closest(DYNAMIC_EXCLUDE_SEL)) return true;
    const raw = (element.dataset.i18nEn || element.dataset.i18nEnPlaceholder || element.getAttribute('placeholder') || element.textContent || '').trim();
    if (!raw) return true;
    if (PROTECTED_BRAND_TEXTS.has(raw.toLowerCase())) return true;
    if (/^v?\d+\.\d+(\.\d+)?$/i.test(raw)) return true;
    return false;
  }

  const BUILTIN_UI_DICT = window.BUILTIN_UI_DICT || {};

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

  let i18nApplyVersion = 0;
  async function applyI18n(lang) {
    const applyVersion = ++i18nApplyVersion;
    lang = String(lang || localStorage.getItem('ailu_ui_lang') || 'en').trim();
    document.documentElement.lang = lang || 'en';
    document.documentElement.dir = /^(ar|he|fa|ur|yi|dv|ps|sd|ug)\b/i.test(lang || '') ? 'rtl' : 'ltr';
    syncDocumentDirection(lang);
    localStorage.setItem('ailu_ui_lang', lang);

    const found = TRANSLATION_LANGUAGES.find(l => l.code === lang);
    const uiLangLabel = document.getElementById('ui-lang-label');
    if (uiLangLabel && found) {
      uiLangLabel.textContent = `${found.flag} ${found.name} (${found.code})`;
    }

    const texts = collectI18n();

    if (!state.currentTrack) {
      const noTrackStr = lang === 'ru' ? 'Ничего не играет' : (lang === 'uk' ? 'Нічого не грає' : 'No track playing');
      const selTrackStr = lang === 'ru' ? 'Выберите трек для прослушивания' : (lang === 'uk' ? 'Оберіть трек для прослуховування' : 'Select a track to listen');
      if (el.playbarTitle) el.playbarTitle.textContent = noTrackStr;
      if (el.playbarArtist) el.playbarArtist.textContent = selTrackStr;
      if (el.rightPanelTitle) el.rightPanelTitle.textContent = noTrackStr;
      if (el.rightPanelArtist) el.rightPanelArtist.textContent = selTrackStr;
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

    if (!i18nSessionMap.has(lang)) i18nSessionMap.set(lang, new Map());
    const dict = i18nSessionMap.get(lang);
    const staticDict = BUILTIN_UI_DICT[lang] || {};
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
        const port = state.serverPort || 38472;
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
  window.collectI18n = collectI18n;
  window.applyI18n = applyI18n;
  window.BUILTIN_UI_DICT = BUILTIN_UI_DICT;
  function scheduleI18nApply() {}

  collectI18n();
  applyI18n(localStorage.getItem('ailu_ui_lang') || 'en');

  const lyricsTranslationCache = new Map();

  async function fetchAndApplyTranslation() {
    if (!state.currentTrack || !state.syncedLyrics || state.syncedLyrics.length === 0) return;
    const track = state.currentTrack;
    const lang = state.trLang || 'en';
    const cacheKey = `${track.title || ''}|${track.artist || ''}|${lang}`.toLowerCase();

    if (lyricsTranslationCache.has(cacheKey)) {
      state.currentTranslations = lyricsTranslationCache.get(cacheKey);
      renderLyricsView();
      if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
      if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(state.lastActiveLyricIdx, true);
      return;
    }

    const texts = state.syncedLyrics.map(l => l.text);
    try {
      const deeplKey = localStorage.getItem('ailu_deepl_api_key') || '';
      const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts, targetLang: lang, apiKey: deeplKey })
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.translations)) {
        lyricsTranslationCache.set(cacheKey, data.translations);
        const curKey = `${(state.currentTrack && state.currentTrack.title) || ''}|${(state.currentTrack && state.currentTrack.artist) || ''}|${state.trLang || 'en'}`.toLowerCase();
        if (curKey === cacheKey && state.trActive) {
          state.currentTranslations = data.translations;
          renderLyricsView();
          if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
          if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(state.lastActiveLyricIdx, true);
        }
      }
    } catch (e) {
      console.error('Translation error:', e);
    }
  }

  function updateLyricsTranslationUI() {
    if (el.btnTrEnabled) el.btnTrEnabled.classList.toggle('active', !!state.trEnabled);
    if (el.selectTrLang) el.selectTrLang.value = state.trLang || 'en';
    const trLangMenu = document.getElementById('tr-lang-menu');
    const trLangLabel = document.getElementById('tr-lang-label');
    const curLang = state.trLang || 'en';
    if (trLangMenu) {
      trLangMenu.querySelectorAll('.m3-dropdown-option').forEach(opt => {
        const isSel = opt.dataset.value === curLang;
        opt.classList.toggle('selected', isSel);
        if (isSel && trLangLabel) trLangLabel.textContent = opt.textContent;
      });
    }
    if (trLangLabel && (!trLangMenu || !trLangMenu.querySelector('.m3-dropdown-option.selected'))) {
      const found = TRANSLATION_LANGUAGES.find(l => l.code === curLang);
      if (found) trLangLabel.textContent = `${found.flag} ${found.name} (${found.code})`;
    }
    if (el.btnTrAuto) el.btnTrAuto.classList.toggle('active', !!state.trAuto);
    if (el.btnTranslateLyrics) {
      el.btnTranslateLyrics.classList.toggle('hidden', !state.trEnabled);
      el.btnTranslateLyrics.classList.toggle('active', !!state.trActive);
    }
  }

  const CUSTOM_SHIFT_LEAD_SECONDS = 4.0;

  function getLineStartTime(idx) {
    const lines = state.syncedLyrics;
    if (idx < 0 || idx >= lines.length) return -1;
    const raw = lines[idx].time;
    if (raw < 0) return -1;
    if (!state.isCustomLyrics) return raw;
    for (let j = idx - 1; j >= 0; j--) {
