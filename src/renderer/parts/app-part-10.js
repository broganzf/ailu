// app-part-10.js - Ailu renderer application
      if (lines[j].time >= 0) return lines[j].time;
    }
    return Math.max(0, raw - CUSTOM_SHIFT_LEAD_SECONDS);
  }

  function getLineEndTime(idx) {
    const start = getLineStartTime(idx);
    const lines = state.syncedLyrics;
    for (let j = idx + 1; j < lines.length; j++) {
      const t = getLineStartTime(j);
      if (t >= 0) return t;
    }
    const audioDur = (el.nativeAudio && el.nativeAudio.duration) || (audioEngine && audioEngine.getDuration && audioEngine.getDuration()) || 0;
    if (audioDur > start) return audioDur;
    return start + 4.0;
  }

  function updateActiveGapProgress(gapEl, time) {
    if (!gapEl || !state.syncedLyrics) return;
    const lineIdx = gapEl.id ? parseInt(gapEl.id.replace('lyric-line-', ''), 10) : -1;
    if (lineIdx < 0 || !state.syncedLyrics[lineIdx]?.isGap) return;
    const start = getLineStartTime(lineIdx);
    const end = getLineEndTime(lineIdx);
    const dur = Math.max(0.1, end - start);
    const lookAhead = state.isCustomLyrics ? 0.25 : 0.0;
    const effectiveTime = (state.isPlaying && typeof getSmoothAudioTime === 'function')
      ? (getSmoothAudioTime() + lookAhead)
      : ((time !== undefined && time !== null) ? time : ((el.nativeAudio ? el.nativeAudio.currentTime : 0) + lookAhead));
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

  const LYRIC_EASINGS = {
    inout: { css: 'cubic-bezier(0.786, 0.648, 0, 0.935)', fn: customBezierEase },
    quad: { css: 'cubic-bezier(0.45, 0, 0.55, 1)', fn: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) },
    sine: { css: 'cubic-bezier(0.37, 0, 0.63, 1)', fn: (t) => -(Math.cos(Math.PI * t) - 1) / 2 },
    out: { css: 'cubic-bezier(0.22, 1, 0.36, 1)', fn: (t) => 1 - Math.pow(1 - t, 4) },
    outsine: { css: 'cubic-bezier(0.39, 0.575, 0.565, 1)', fn: (t) => Math.sin((t * Math.PI) / 2) },
    expo: { css: 'cubic-bezier(0.16, 1, 0.3, 1)', fn: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)) },
    linear: { css: 'linear', fn: (t) => t }
  };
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
  lyricsScrollRaf = 0;
  function animateLyricsScroll(container, target) {
    cancelAnimationFrame(lyricsScrollRaf);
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
      if (t < 1) lyricsScrollRaf = requestAnimationFrame(step);
    };
    lyricsScrollRaf = requestAnimationFrame(step);
  }
  if (el.lyricsContainer) {
    el.lyricsContainer.addEventListener('wheel', handleLyricsWheel, { passive: false });
    ['touchstart', 'pointerdown'].forEach((ev) => el.lyricsContainer.addEventListener(ev, () => cancelAnimationFrame(lyricsScrollRaf), { passive: true }));
  }
  if (el.tvKaraokeContent) {
    el.tvKaraokeContent.addEventListener('wheel', handleLyricsWheel, { passive: false });
  }
  applyLyricsEase();
  applyLyricsGradientTightness();

  const PUNCT_OR_SPACE_REGEX = /^[\s\p{P}]$/u;
  const CJK_REGEX = /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]$/u;
  const MARK_REGEX = /^\p{M}$/u;
  const CYRILLIC_VOWELS = new Set('аеёиоуыэюяєіїўѣѵѫѧѩѭ');
  const LATIN_VOWEL_EXTRA = new Set(['æ', 'ø', 'œ', 'ı']);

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

  let gradientLineCache = {
    lineEl: null,
    lineIdx: -1,
    text: '',
    N: 0,
    cumWeights: null,
    totalWeight: 0
  };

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

  gradientRaf = 0;
  function updateActiveGradient(targetLineEl) {
    const lineEl = targetLineEl || document.querySelector('.lyric-line.active.gradient-line');
    if (!lineEl || !el.nativeAudio) return;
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
    const t = el.nativeAudio.currentTime + (state.isCustomLyrics ? 0.25 : 0);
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

  const CASCADE_CONFIG = {
    anchorY: 35,
    delayStep: 35,
    maxDelay: 180,
    duration: 1.15,
    bezier: 'cubic-bezier(0.22, 1, 0.36, 1)',
    blurStep: 1.3,
    maxBlur: 6,
    pastOpacity: 0.12
  };

  var manualLyricsOffset = 0;
  var manualLyricsTargetOffset = 0;
  var wheelRafId = 0;
  var wheelReturnTimer = null;

  function resetManualLyricsWheel() {
    manualLyricsTargetOffset = 0;
    manualLyricsOffset = 0;
    if (wheelRafId) {
      cancelAnimationFrame(wheelRafId);
      wheelRafId = 0;
    }
    if (wheelReturnTimer) {
      clearTimeout(wheelReturnTimer);
      wheelReturnTimer = null;
    }
    if (el.lyricsContainer) {
      el.lyricsContainer.classList.remove('lyrics-wheeling');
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
    const container = el.lyricsContainer;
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
        const curY = line._baseY + manualLyricsOffset;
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

  let lyricsWheelInstant = false;
  function stepLyricsWheel() {
    const container = el.lyricsContainer;
    const diff = manualLyricsTargetOffset - manualLyricsOffset;
    if (!lyricsWheelInstant && Math.abs(diff) > 0.5) {
      manualLyricsOffset += diff * 0.48;
      applyManualWheelOffset();
      wheelRafId = requestAnimationFrame(stepLyricsWheel);
    } else {
      manualLyricsOffset = manualLyricsTargetOffset;
      lyricsWheelInstant = false;
      applyManualWheelOffset();
      wheelRafId = 0;
      if (container && manualLyricsOffset === 0) {
        container.classList.remove('lyrics-wheeling');
        if (typeof layoutLyricsCascade === 'function') {
          layoutLyricsCascade(state.lastActiveLyricIdx, false);
        }
      }
    }
  }

  function handleLyricsWheel(e) {
    const container = el.lyricsContainer;
    if (!container) return;
    e.preventDefault();
    const lines = getCachedContainerLyricLines(container);
    const bounds = getLyricsOffsetBounds(container, lines);
    if (bounds.min === 0 && bounds.max === 0) return;
    const rawDelta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    manualLyricsTargetOffset = Math.max(bounds.min, Math.min(bounds.max, manualLyricsTargetOffset - rawDelta * 0.95));
    const isPreciseTouchpad = e.deltaMode === 0 && Math.abs(e.deltaY) < 48;
    const smoothWheelPref = localStorage.getItem('ailu_smooth_wheel_scrolling') === '1';
    lyricsWheelInstant = isPreciseTouchpad || !smoothWheelPref;
    if (lyricsWheelInstant) {
      manualLyricsOffset = manualLyricsTargetOffset;
    }
    container.classList.add('lyrics-wheeling');
    if (!wheelRafId) {
      wheelRafId = requestAnimationFrame(stepLyricsWheel);
    }
    if (wheelReturnTimer) clearTimeout(wheelReturnTimer);
    wheelReturnTimer = setTimeout(() => {
      wheelReturnTimer = null;
      if (state.isPlaying) {
        manualLyricsTargetOffset = 0;
        lyricsWheelInstant = false;
        container.classList.add('lyrics-wheeling');
        if (!wheelRafId) {
          wheelRafId = requestAnimationFrame(stepLyricsWheel);
        }
      } else if (container) {
        container.classList.remove('lyrics-wheeling');
      }
    }, 3200);
  }

  function layoutLyricsCascade(activeIndex, snap = false) {
    const container = el.lyricsContainer;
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
    const tvElement = el.tvKaraoke || document.getElementById('tv-karaoke');
    const isTvk = !!(state.isTvKaraokeOpen || (tvElement && tvElement.contains(container)));
    let baseGap = 16;
    if (isTvk) {
      const tvkS = typeof getTvk === 'function' ? getTvk() : null;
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
      const finalY = Math.round(t.y + manualLyricsOffset);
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
    if (!state.syncedLyrics || state.syncedLyrics.length === 0 || !state.isWindowVisible) return;

    const validLines = getCachedValidLines();
    const lookAhead = state.isCustomLyrics ? 0.25 : 0.0;
    const matchTime = currentTime + lookAhead;
    const activeIndex = findActiveLineIndex(validLines, matchTime);
    const activeIdx = activeIndex;

    if (activeIndex >= 0 && state.isPlaying) {
      const line = state.syncedLyrics[activeIndex];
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
        if (state.lastBroadcastStateKey !== stateKey) {
          state.lastBroadcastStateKey = stateKey;
          throttledSendStateToServer(activeWordText, currentWordIndex, activeIndex);
        }
      }
    }

    const parent = el.lyricsContainer;
    const hasLayout = !!(parent && parent.clientHeight >= 40);
    const lineChanged = state.lastActiveLyricIdx !== activeIndex || state.forceLyricsScroll;
    const shouldSnap = state.forceSnapLyrics;

    if (lineChanged && state.lastActiveLyricIdx !== activeIndex) {
      resetManualLyricsWheel();
    }

    if (hasLayout && (lineChanged || shouldSnap)) {
      if (getAdv('lyrics_autoscroll', true)) {
        layoutLyricsCascade(activeIndex, shouldSnap);
      } else if (shouldSnap) {
        layoutLyricsCascade(activeIndex, true);
      }
      state.forceLyricsScroll = false;
      state.forceSnapLyrics = false;
      state.lastActiveLyricIdx = activeIndex;
    } else if (hasLayout && !state.forceLyricsScroll) {
      state.lastActiveLyricIdx = activeIndex;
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
      if (getAdv('karaoke_words', true) && state.lyricsMode === 'word') {
        const line = state.syncedLyrics[idx];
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
      const prevActiveIdx = state.lastActiveLyricIdx;
      const isSequential = (prevActiveIdx >= 0 && activeIndex === prevActiveIdx + 1 && !shouldSnap && !state.forceLyricsScroll);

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
          if (state.syncedLyrics[prevActiveIdx]?.isGap) {
            prevEl.classList.add('past-gap');
          }
          if (!isGradientMode() && getAdv('karaoke_words', true) && state.lyricsMode === 'word') {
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
          cachedActiveGapEl = (state.syncedLyrics[activeIndex]?.isGap) ? activeLineEl : null;
        } else {
          cachedActiveGapEl = null;
        }
      } else {
        document.querySelectorAll('.lyric-line').forEach((lineEl, idx) => {
          const line = state.syncedLyrics[idx];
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
            if (!isGradientMode() && getAdv('karaoke_words', true) && state.lyricsMode === 'word') {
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
        cachedActiveGapEl = (activeIndex >= 0 && state.syncedLyrics[activeIndex]?.isGap)
          ? document.getElementById(`lyric-line-${activeIndex}`) : null;
      }
    }

    if (cachedActiveGapEl && state.syncedLyrics && activeIndex >= 0) {
      updateActiveGapProgress(cachedActiveGapEl, matchTime);
    }
  }

  function updateLyricsModeButton() {
    if (!el.btnLyricsMode) return;
    const isWordEnabled = getAdv('karaoke_words', true);
    if (!isWordEnabled && state.lyricsMode === 'word') {
      state.lyricsMode = 'line';
    }
    const lblEl = el.btnLyricsMode.querySelector('span');
    tSet(lblEl, state.lyricsMode === 'word' ? 'Word' : 'Line');
  }

  if (el.btnLyricsMode) {
    updateLyricsModeButton();
    el.btnLyricsMode.addEventListener('click', () => {
      if (!getAdv('karaoke_words', true)) {
        state.lyricsMode = 'line';
        updateLyricsModeButton();
        return;
      }
      state.lyricsMode = state.lyricsMode === 'line' ? 'word' : 'line';
      updateLyricsModeButton();
      renderLyricsView();
      if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
    });
  }

  if (el.btnTranslateLyrics) {
    el.btnTranslateLyrics.addEventListener('click', () => {
      state.trActive = !state.trActive;
      updateLyricsTranslationUI();
      if (state.trActive) {
        fetchAndApplyTranslation();
      } else {
        state.currentTranslations = null;
        renderLyricsView();
        if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
      }
      if (typeof layoutLyricsCascade === 'function') layoutLyricsCascade(state.lastActiveLyricIdx, true);
    });
  }

  let lyricsContainerParent = null;
  let lyricsContainerSibling = null;
  let tvIdleTimer = null;

  function resetTvIdleTimer() {
    if (!state.isTvKaraokeOpen || !el.tvKaraoke) return;
    el.tvKaraoke.classList.remove('tv-idle');
    clearTimeout(tvIdleTimer);
    tvIdleTimer = setTimeout(() => {
      const tvkPanel = document.getElementById('tvk-panel');
      if (tvkPanel && tvkPanel.classList.contains('open')) return;
      if (state.isTvKaraokeOpen && el.tvKaraoke) {
        el.tvKaraoke.classList.add('tv-idle');
      }
    }, 1200);
  }

  let activeTvBannerKey = '';
  let activeTvLayerIdx = 0;
  let tvBannerTransitionTimer = null;

  function syncTvBanner() {
    const tvBg = el.tvBg || document.getElementById('tv-bg');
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
      const thumb = getTrackThumbUrl(state.currentTrack);
      if (thumb) {
