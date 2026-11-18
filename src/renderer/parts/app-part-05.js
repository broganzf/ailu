// app-part-05.js - Ailu renderer application
              tvkCtx.clearRect(0, 0, w, h);

              const vizStyle = getVizStyle();
              const isTvkNoLyrics = Boolean(el.tvKaraoke && el.tvKaraoke.classList.contains('tv-nolyrics'));
              if (isTvkNoLyrics || vizStyle === 'swift') {
                drawSwiftVisualizer(tvkCtx, w, h, (state.isPlaying ? freqData : null), tvkVisColor);
              } else if (state.isPlaying && freqData) {
                const data = freqData;
                const { smooth, sens } = vizSettings();
                if (!vizPrev || vizPrev.length !== data.length) vizPrev = new Float32Array(data.length);
                for (let i = 0; i < data.length; i++) {
                  const v = Math.min(255, data[i] * sens);
                  vizPrev[i] = vizPrev[i] * smooth + v * (1 - smooth);
                }

                const barCount = 28;
                if (!tvkSmoothedHeights || tvkSmoothedHeights.length !== barCount) {
                  tvkSmoothedHeights = new Float32Array(barCount);
                }

                const gap = Math.max(3, Math.min(6, Math.round(w / 115)));
                const totalGap = gap * (barCount - 1);
                const barWidth = Math.max(4, Math.floor((w - totalGap) / barCount));
                const usedWidth = barCount * barWidth + totalGap;
                const startX = Math.max(0, (w - usedWidth) / 2);
                const minHeight = 4;
                const usableHeight = Math.max(10, h - minHeight - 2);

                const isConn = isVizConnectedMode();
                for (let i = 0; i < barCount; i++) {
                  const b0 = i * 2;
                  const b1 = Math.min(63, b0 + 1);
                  const raw = ((vizPrev[b0] || 0) + (vizPrev[b1] || 0)) * 0.5;

                  const norm = raw / 255;
                  const compressed = Math.pow(norm, 1.3) * 0.78;
                  const targetHeight = minHeight + compressed * usableHeight;

                  const barH = targetHeight;
                  tvkSmoothedHeights[i] = barH;

                  if (!isConn) {
                    const x = startX + i * (barWidth + gap);
                    const y = h - barH;

                    tvkCtx.fillStyle = tvkVisColor;
                    tvkCtx.beginPath();
                    tvkCtx.roundRect(x, y, Math.max(0, barWidth), Math.max(0, barH), Math.max(0, Math.min(barWidth / 2, 3)));
                    tvkCtx.fill();
                  }
                }
                if (isConn) {
                  tvkCtx.save();
                  tvkCtx.translate(startX, 0);
                  drawConnectedLiquidWave(tvkCtx, usedWidth, h, tvkSmoothedHeights, tvkVisColor);
                  tvkCtx.restore();
                }
              } else if (tvkSmoothedHeights) {
                let anyActive = false;
                const barCount = tvkSmoothedHeights.length;
                const gap = Math.max(3, Math.min(6, Math.round(w / 115)));
                const totalGap = gap * (barCount - 1);
                const barWidth = Math.max(4, Math.floor((w - totalGap) / barCount));
                const usedWidth = barCount * barWidth + totalGap;
                const startX = Math.max(0, (w - usedWidth) / 2);
                const minHeight = 4;

                const isConn = isVizConnectedMode();
                for (let i = 0; i < barCount; i++) {
                  tvkSmoothedHeights[i] += (minHeight - tvkSmoothedHeights[i]) * 0.15;
                  if (tvkSmoothedHeights[i] > minHeight + 0.5) anyActive = true;

                  if (!isConn) {
                    const barH = tvkSmoothedHeights[i];
                    const x = startX + i * (barWidth + gap);
                    const y = h - barH;

                    tvkCtx.fillStyle = tvkVisColor;
                    tvkCtx.beginPath();
                    tvkCtx.roundRect(x, y, Math.max(0, barWidth), Math.max(0, barH), Math.max(0, Math.min(barWidth / 2, 3)));
                    tvkCtx.fill();
                  }
                }
                if (isConn) {
                  tvkCtx.save();
                  tvkCtx.translate(startX, 0);
                  drawConnectedLiquidWave(tvkCtx, usedWidth, h, tvkSmoothedHeights, tvkVisColor);
                  tvkCtx.restore();
                }
                if (!anyActive) {
                  tvkSmoothedHeights = null;
                }
              }
            }
          } catch (_) {}

          try {
            if (barBgCtx && barBgCanvas && isBehindVizVisible && !state.isTvKaraokeOpen) {
              barBgCanvasHasDrawn = true;
              const bw = (barBgCanvas.width / (window.devicePixelRatio || 1)) || 200;
              const bh = (barBgCanvas.height / (window.devicePixelRatio || 1)) || 88;
              barBgCtx.clearRect(0, 0, bw, bh);

              const vizStyle = getVizStyle();
              const color = cachedPrimaryColor || '#ffffff';
              if (vizStyle === 'swift') {
                drawSwiftVisualizer(barBgCtx, bw, bh, (state.isPlaying ? freqData : null), color);
              } else if (state.isPlaying && freqData) {
                const { smooth, sens } = vizSettings();
                const halfCount = 26;
                if (!barBgSmoothedHeights || barBgSmoothedHeights.length !== halfCount) {
                  barBgSmoothedHeights = new Float32Array(halfCount);
                }
                const usableHeight = bh - 6;
                const minHeight = 3;
                for (let i = 0; i < halfCount; i++) {
                  const b0 = i * 2;
                  const b1 = Math.min(freqData.length - 1, b0 + 1);
                  const raw = (((freqData[b0] || 0) + (freqData[b1] || 0)) * 0.5) * sens;
                  const norm = Math.min(1, Math.max(0, raw / 255));
                  const targetH = minHeight + Math.pow(norm, 1.25) * usableHeight;
                  barBgSmoothedHeights[i] = barBgSmoothedHeights[i] * smooth + targetH * (1 - smooth);
                }

                const symCount = halfCount * 2;
                const symHeights = new Float32Array(symCount);
                for (let i = 0; i < halfCount; i++) {
                  const hVal = barBgSmoothedHeights[i];
                  symHeights[halfCount - 1 - i] = hVal;
                  symHeights[halfCount + i] = hVal;
                }

                const isConn = isVizConnectedMode();
                barBgCtx.fillStyle = color;
                if (isConn) {
                  drawConnectedLiquidWave(barBgCtx, bw, bh, symHeights, color);
                } else {
                  const gap = 2;
                  const totalGap = gap * (symCount - 1);
                  const barW = Math.max(2, (bw - totalGap) / symCount);
                  const actualTotal = symCount * barW + totalGap;
                  const startX = Math.max(0, (bw - actualTotal) / 2);
                  for (let i = 0; i < symCount; i++) {
                    const barH = Math.max(2, Math.min(bh - 2, symHeights[i]));
                    const x = startX + i * (barW + gap);
                    barBgCtx.beginPath();
                    barBgCtx.roundRect(x, bh - barH, Math.max(0, barW), Math.max(0, barH), 3);
                    barBgCtx.fill();
                  }
                }
              } else if (barBgSmoothedHeights) {
                let anyActive = false;
                const halfCount = 26;
                const minHeight = 3;
                for (let i = 0; i < halfCount; i++) {
                  barBgSmoothedHeights[i] += (minHeight - barBgSmoothedHeights[i]) * 0.15;
                  if (barBgSmoothedHeights[i] > minHeight + 0.5) anyActive = true;
                }
                const symCount = halfCount * 2;
                const symHeights = new Float32Array(symCount);
                for (let i = 0; i < halfCount; i++) {
                  const hVal = barBgSmoothedHeights[i];
                  symHeights[halfCount - 1 - i] = hVal;
                  symHeights[halfCount + i] = hVal;
                }
                const isConn = isVizConnectedMode();
                barBgCtx.fillStyle = color;
                if (isConn) {
                  drawConnectedLiquidWave(barBgCtx, bw, bh, symHeights, color);
                } else {
                  const gap = 2;
                  const totalGap = gap * (symCount - 1);
                  const barW = Math.max(2, (bw - totalGap) / symCount);
                  const actualTotal = symCount * barW + totalGap;
                  const startX = Math.max(0, (bw - actualTotal) / 2);
                  for (let i = 0; i < symCount; i++) {
                    const barH = Math.max(2, Math.min(bh - 2, symHeights[i]));
                    const x = startX + i * (barW + gap);
                    barBgCtx.beginPath();
                    barBgCtx.roundRect(x, bh - barH, Math.max(0, barW), Math.max(0, barH), 3);
                    barBgCtx.fill();
                  }
                }
                if (!anyActive) {
                  barBgSmoothedHeights = null;
                }
              }
            }
          } catch (_) {}

          try {
            if (npCtx && npCanvas && isNpVizVisible && !state.isTvKaraokeOpen) {
              npCanvasHasDrawn = true;
              const dpr = window.devicePixelRatio || 1;
              const nw = (npCanvas.width / dpr) || 320;
              const nh = (npCanvas.height / dpr) || 480;
              npCtx.clearRect(0, 0, nw, nh);

              const vizH = Math.min(115, Math.round(nh * 0.22));
              npCtx.save();
              npCtx.translate(0, nh - vizH);

              const vizStyle = getVizStyle();
              const color = cachedPrimaryColor || '#ffffff';
              if (vizStyle === 'swift') {
                drawSwiftVisualizer(npCtx, nw, vizH, (state.isPlaying ? freqData : null), color, true);
              } else {
                const targetArea = vizH;
                const halfCount = 26;
                const symCount = halfCount * 2;
                const symHeights = new Float32Array(symCount);
                const minH = 3;
                const usableH = targetArea - 6;

                let npSmoothed = window._npSmoothedHeights;
                if (!npSmoothed || npSmoothed.length !== halfCount) {
                  npSmoothed = window._npSmoothedHeights = new Float32Array(halfCount);
                }

                if (state.isPlaying && freqData) {
                  const { smooth, sens } = vizSettings();
                  const smoothFactor = Math.min(0.95, Math.max(0.05, 1 - (smooth || 0.6) * 0.85));
                  for (let i = 0; i < halfCount; i++) {
                    const b0 = i * 2;
                    const b1 = Math.min(freqData.length - 1, b0 + 1);
                    const raw = (((freqData[b0] || 0) + (freqData[b1] || 0)) * 0.5) * sens;
                    const norm = Math.min(1, Math.max(0, raw / 255));
                    const targetH = minH + Math.pow(norm, 1.25) * usableH;
                    npSmoothed[i] += (targetH - npSmoothed[i]) * smoothFactor;
                    symHeights[halfCount - 1 - i] = npSmoothed[i];
                    symHeights[halfCount + i] = npSmoothed[i];
                  }
                } else {
                  for (let i = 0; i < halfCount; i++) {
                    npSmoothed[i] += (minH - npSmoothed[i]) * 0.2;
                    symHeights[halfCount - 1 - i] = npSmoothed[i];
                    symHeights[halfCount + i] = npSmoothed[i];
                  }
                }

                const isConn = isVizConnectedMode();
                npCtx.fillStyle = color;
                if (isConn) {
                  drawConnectedLiquidWave(npCtx, nw, vizH, symHeights, color);
                } else {
                  const gap = 2;
                  const totalGap = gap * (symCount - 1);
                  const barW = Math.max(2, (nw - totalGap) / symCount);
                  const actualTotal = symCount * barW + totalGap;
                  const startX = Math.max(0, (nw - actualTotal) / 2);
                  for (let i = 0; i < symCount; i++) {
                    const barH = Math.max(2, Math.min(vizH - 2, symHeights[i]));
                    const x = startX + i * (barW + gap);
                    npCtx.beginPath();
                    npCtx.roundRect(x, vizH - barH, Math.max(0, barW), Math.max(0, barH), 3);
                    npCtx.fill();
                  }
                }
              }
              npCtx.restore();
            }
          } catch (_) {}
        }
      } else {
        if (audioEngine && audioEngine.setAnalyserEnabled && !isAnyVisualizerNeeded() && !activeGap) audioEngine.setAnalyserEnabled(false);
        if (el.coverContainer && el.coverContainer.style.transform) el.coverContainer.style.transform = '';
        try { if (miniCtx && miniCanvas && miniCanvasHasDrawn) { miniCtx.clearRect(0, 0, 60, 24); miniCanvasHasDrawn = false; } } catch (_) {}
        try {
          if (tvkCtx && tvkCanvas && tvkCanvasHasDrawn) {
            const w = cachedTvkWidth || (tvkCanvas.width / (window.devicePixelRatio || 1)) || 500;
            const h = cachedTvkHeight || (tvkCanvas.height / (window.devicePixelRatio || 1)) || 64;
            tvkCtx.clearRect(0, 0, w, h);
            tvkCanvasHasDrawn = false;
          }
        } catch (_) {}
        try {
          if (barBgCtx && barBgCanvas && barBgCanvasHasDrawn) {
            const bw = (barBgCanvas.width / (window.devicePixelRatio || 1)) || 200;
            const bh = (barBgCanvas.height / (window.devicePixelRatio || 1)) || 88;
            barBgCtx.clearRect(0, 0, bw, bh);
            barBgCanvasHasDrawn = false;
          }
        } catch (_) {}
        try {
          if (npCtx && npCanvas && npCanvasHasDrawn) {
            const nw = (npCanvas.width / (window.devicePixelRatio || 1)) || 320;
            const nh = (npCanvas.height / (window.devicePixelRatio || 1)) || 480;
            npCtx.clearRect(0, 0, nw, nh);
            npCanvasHasDrawn = false;
          }
        } catch (_) {}
      }

      let scrubberCanvas = el.scrubberCanvas || (el.scrubberCanvas = document.getElementById('squiggly-canvas'));
      if (scrubberCanvas && el.scrubberTrack) {
        if (!cachedTrackWidth) {
          resizeCanvases();
        }
        const sCtx = scrubberCanvas.getContext('2d');
        const sw = cachedTrackWidth || 300;
        const sh = cachedTrackHeight || 40;
        if (!state.isTvKaraokeOpen) sCtx.clearRect(0, 0, sw, sh);

        const nowMs = performance.now();
        const dt = (scrubLastTime <= 0 || nowMs <= scrubLastTime) ? 0.016 : Math.min((nowMs - scrubLastTime) / 1000, 0.05);
        scrubLastTime = nowMs;

        const dur = getReliableTrackDuration();
        let cur = (el.nativeAudio && Number.isFinite(el.nativeAudio.currentTime)) ? el.nativeAudio.currentTime : 0;
        if (isPauseFading) {
          cur = frozenCurTime;
        }

        if (isDraggingScrubber && state.scrubberDragTargetTime !== undefined) {
          cur = state.scrubberDragTargetTime;
          const t = formatDuration(cur);
          if (el.timeCurrent && el.timeCurrent.textContent !== t) el.timeCurrent.textContent = t;
          if (el.tvkTimeCurrent && el.tvkTimeCurrent.textContent !== t) el.tvkTimeCurrent.textContent = t;
          if (el.tvkSeekSlider && !isDraggingTvkSeek && dur > 0) {
            const val = Math.round((cur / dur) * 1000);
            if (el.tvkSeekSlider.value != val) el.tvkSeekSlider.value = val;
          }
        } else if (state.isPlaying) {
          const roundedSec = Math.floor(cur);
          if (lastDisplayedSec !== roundedSec) {
            lastDisplayedSec = roundedSec;
            const t = formatDuration(cur);
            if (el.timeCurrent && el.timeCurrent.textContent !== t) el.timeCurrent.textContent = t;
            if (el.tvkTimeCurrent && el.tvkTimeCurrent.textContent !== t) el.tvkTimeCurrent.textContent = t;
          }
          const roundedDur = Math.floor(dur);
          if (dur > 0 && lastDisplayedDur !== roundedDur) {
            lastDisplayedDur = roundedDur;
            const d = formatDuration(dur);
            if (el.timeDuration && el.timeDuration.textContent !== d) el.timeDuration.textContent = d;
            if (el.tvkTimeDuration && el.tvkTimeDuration.textContent !== d) el.tvkTimeDuration.textContent = d;
          }
          if (el.tvkSeekSlider && !isDraggingTvkSeek && dur > 0) {
            const val = Math.round((cur / dur) * 1000);
            if (el.tvkSeekSlider.value != val) el.tvkSeekSlider.value = val;
          }
          if (cur > 5 && !state.nextTrackPrefetched) {
            state.nextTrackPrefetched = true;
            prefetchNextQueueTrack();
          }
          if ((state.isTvKaraokeOpen || (state.isRightPanelOpen && el.rightPanel && !el.rightPanel.classList.contains('hidden'))) && state.syncedLyrics && state.syncedLyrics.length > 0) {
            const smoothCur = state.isPlaying ? getSmoothAudioTime() : cur;
            updateSyncedLyricsHighlight(smoothCur);
          }
        }

        if (state.currentTrack) {
          const momentTime = typeof getTopMoment === 'function' ? getTopMoment(state.currentTrack) : null;
          if (momentTime !== null && dur > 0) {
            const pin1 = document.getElementById('top-moment-pin');
            if (pin1 && pin1.classList.contains('visible')) {
              const trackW = sw || (el.scrubberTrack ? el.scrubberTrack.clientWidth : 0);
              if (trackW > 0) {
                const padLeft = 5.5;
                const padRight = 5.5;
                const trackWidth = Math.max(0, trackW - padLeft - padRight);
                const curPx = padLeft + Math.max(0, Math.min(1, cur / dur)) * trackWidth;
                const momentPx = padLeft + Math.max(0, Math.min(1, momentTime / dur)) * trackWidth;
                const fillPct = Math.max(0, Math.min(100, ((curPx - (momentPx - 9)) / 18) * 100));
                const fillStr = `${fillPct.toFixed(1)}%`;
                if (pin1._lastFill !== fillStr) {
                  pin1._lastFill = fillStr;
                  pin1.style.setProperty('--fill-pct', fillStr);
                }
              }
            }
            const pin2 = document.getElementById('tvk-top-moment-pin');
            if (pin2 && pin2.classList.contains('visible')) {
              const tvkW = cachedTvkProgWidth || 0;
              if (tvkW > 0) {
                const padLeft = 10;
                const padRight = 10;
                const trackWidth = Math.max(0, tvkW - padLeft - padRight);
                const tvkCurPx = padLeft + Math.max(0, Math.min(1, cur / dur)) * trackWidth;
                const tvkMomentPx = padLeft + Math.max(0, Math.min(1, momentTime / dur)) * trackWidth;
                const tvkFillPct = Math.max(0, Math.min(100, ((tvkCurPx - (tvkMomentPx - 9)) / 18) * 100));
                const fillStr = `${tvkFillPct.toFixed(1)}%`;
                if (pin2._lastFill !== fillStr) {
                  pin2._lastFill = fillStr;
                  pin2.style.setProperty('--fill-pct', fillStr);
                }
                const leftStr = `${tvkMomentPx}px`;
                if (pin2._lastLeft !== leftStr) {
                  pin2._lastLeft = leftStr;
                  pin2.style.left = leftStr;
                  pin2.style.top = '50%';
                }
              }
            }
          }
        }

        if (!state.isTvKaraokeOpen) {
          const targetProgress = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
          if (isDraggingScrubber) {
            scrubProgress = targetProgress;
          } else {
            scrubProgress += (targetProgress - scrubProgress) * Math.min(1, dt * 45);
          }
          scrubProgress = Math.max(0, Math.min(1, Number.isFinite(scrubProgress) ? scrubProgress : 0));

          const targetAnim = isDraggingScrubber ? 1 : 0;
          scrubKnobAnim += (targetAnim - scrubKnobAnim) * Math.min(1, Math.max(0, dt * 16));
          scrubKnobAnim = Math.max(0, Math.min(1, Number.isFinite(scrubKnobAnim) ? scrubKnobAnim : 0));
          const curKnobW = 7.5 + (9.0 - 7.5) * scrubKnobAnim;
          const curKnobH = 24 + (32 - 24) * scrubKnobAnim;
          const curKnobR = Math.max(0, 3.75 + (4.5 - 3.75) * scrubKnobAnim);

          const targetThick = (isDraggingScrubber || isHoveringScrubber) ? 1 : 0;
          scrubThicknessAnim += (targetThick - scrubThicknessAnim) * Math.min(1, Math.max(0, dt * 14));
          scrubThicknessAnim = Math.max(0, Math.min(1, Number.isFinite(scrubThicknessAnim) ? scrubThicknessAnim : 0));
          const currentLineWidth = 5.5 + (8.5 - 5.5) * scrubThicknessAnim;

          const padLeft = 5.5;
          const padRight = 5.5;
          const trackWidth = Math.max(0, sw - padLeft - padRight);
          const knobCenterX = Math.max(padLeft, Math.min(sw - padRight, padLeft + scrubProgress * trackWidth));

          if (scrubPrevKnobX === null) scrubPrevKnobX = knobCenterX;
          const deltaX = knobCenterX - scrubPrevKnobX;
          scrubPrevKnobX = knobCenterX;

          const k = (2 * Math.PI) / 42;

          if (state.isPlaying) {
            scrubPhase = (scrubPhase + 3.5 * dt) % (Math.PI * 200);
          }

          const noKnob = document.body.classList.contains('no-knob');
          const waveStart = padLeft;
          const waveEnd = knobCenterX;
          const bgEndX = sw - padRight;

          if (!cachedPrimaryColor) refreshCachedThemeColors();
          const primaryColor = cachedPrimaryColor;
          const dimColor = cachedDimColor;

          const centerY = sh / 2;

          const showProgressBg = cachedProgressBgEnabled;
          if (showProgressBg && padLeft < bgEndX - 1) {
            sCtx.save();
            sCtx.globalAlpha = 0.22;
            sCtx.beginPath();
            sCtx.lineWidth = currentLineWidth;
            sCtx.lineCap = 'round';
            sCtx.strokeStyle = dimColor || '#ffffff';
            sCtx.moveTo(padLeft, centerY);
            sCtx.lineTo(bgEndX, centerY);
            sCtx.stroke();
            sCtx.restore();
          }

          if (waveEnd > waveStart) {
            sCtx.beginPath();
            sCtx.lineWidth = currentLineWidth;
            sCtx.lineCap = 'round';
            sCtx.lineJoin = 'round';
            sCtx.strokeStyle = primaryColor;

            if (document.body.classList.contains('no-wavy')) {
              sCtx.moveTo(waveStart, centerY);
              sCtx.lineTo(waveEnd, centerY);
              sCtx.stroke();
            } else {
              const step = 2;
              for (let x = waveStart; x <= waveEnd; x += step) {
                const angle = (x - waveStart) * k + scrubPhase;
                const y = centerY + Math.sin(angle) * 3;
                if (x === waveStart) {
                  sCtx.moveTo(x, y);
                } else {
                  sCtx.lineTo(x, y);
                }
              }
              const finalY = centerY + Math.sin((waveEnd - waveStart) * k + scrubPhase) * 3;
              sCtx.lineTo(waveEnd, finalY);
              sCtx.stroke();
            }
          }

          if (state.currentTrack) {
            const momentTime = typeof getTopMoment === 'function' ? getTopMoment(state.currentTrack) : null;
            if (momentTime !== null && dur > 0) {
              const pin1 = document.getElementById('top-moment-pin');
              if (pin1 && pin1.classList.contains('visible')) {
                const trackW = sw || (el.scrubberTrack ? el.scrubberTrack.clientWidth : 0);
                if (trackW > 0) {
                  const padLeft = 5.5;
                  const padRight = 5.5;
                  const trackWidth = Math.max(0, trackW - padLeft - padRight);
                  const momentPx = padLeft + Math.max(0, Math.min(1, momentTime / dur)) * trackWidth;
                  sCtx.save();
                  sCtx.globalCompositeOperation = 'destination-out';
                  sCtx.beginPath();
                  sCtx.arc(momentPx, centerY, 9.5, 0, Math.PI * 2);
                  sCtx.fill();
                  sCtx.restore();
                }
              }
            }
          }

          const showKnob = !noKnob && (isDraggingScrubber || isHoveringScrubber);
          if (showKnob) {
            sCtx.beginPath();
            sCtx.arc(knobCenterX, centerY, 6.5, 0, Math.PI * 2);
            sCtx.fillStyle = primaryColor;
            sCtx.fill();
          }
        } else {
          const tvkScrubber = cachedTvkScrubber || (cachedTvkScrubber = document.getElementById('tvk-squiggly-canvas'));
          if (tvkScrubber && (!el.tvKaraoke || !el.tvKaraoke.classList.contains('tv-idle') || isDraggingScrubber || isHoveringTvkScrubber)) {
            const tCtx = tvkScrubber.getContext('2d');
            const tvkRow = document.getElementById('tvk-progress-row');
            const actualTvkW = (tvkRow && tvkRow.clientWidth > 0) ? Math.round(tvkRow.clientWidth) : (cachedTvkProgWidth || 320);
            const curDpr = (typeof window.__getDpr === 'function') ? window.__getDpr() : (window.devicePixelRatio || 1);
            const targetCanvasW = Math.round(actualTvkW * curDpr);
            const targetCanvasH = Math.round(36 * curDpr);
            if (actualTvkW > 0 && (tvkScrubber.width !== targetCanvasW || tvkScrubber.height !== targetCanvasH)) {
              cachedTvkProgWidth = actualTvkW;
              tvkScrubber.width = targetCanvasW;
              tvkScrubber.height = targetCanvasH;
            }
            tCtx.setTransform(curDpr, 0, 0, curDpr, 0, 0);
            const tw = actualTvkW;
            const th = 36;
            tCtx.clearRect(0, 0, tw, th);

            const targetProgress = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
            const followSpeed = isDraggingScrubber ? 32 : 45;
            scrubProgress += (targetProgress - scrubProgress) * Math.min(1, dt * followSpeed);
            scrubProgress = Math.max(0, Math.min(1, Number.isFinite(scrubProgress) ? scrubProgress : 0));

            const targetAnim = isDraggingScrubber ? 1 : 0;
            scrubKnobAnim += (targetAnim - scrubKnobAnim) * Math.min(1, Math.max(0, dt * 16));
            scrubKnobAnim = Math.max(0, Math.min(1, Number.isFinite(scrubKnobAnim) ? scrubKnobAnim : 0));
            const curKnobW = 7.5 + (9.0 - 7.5) * scrubKnobAnim;
            const curKnobH = 24 + (32 - 24) * scrubKnobAnim;
            const curKnobR = Math.max(0, 3.75 + (4.5 - 3.75) * scrubKnobAnim);

            const targetTvkThick = (isDraggingScrubber || isHoveringTvkScrubber) ? 1 : 0;
            tvkThicknessAnim += (targetTvkThick - tvkThicknessAnim) * Math.min(1, Math.max(0, dt * 14));
            tvkThicknessAnim = Math.max(0, Math.min(1, Number.isFinite(tvkThicknessAnim) ? tvkThicknessAnim : 0));
            const currentTvkLineWidth = 5.5 + (8.5 - 5.5) * tvkThicknessAnim;

            const padLeft = 10;
            const padRight = 10;
            const trackWidth = Math.max(0, tw - padLeft - padRight);
            const knobCenterX = Math.max(padLeft, Math.min(tw - padRight, padLeft + scrubProgress * trackWidth));

            if (scrubPrevKnobX === null) scrubPrevKnobX = knobCenterX;
            const deltaX = knobCenterX - scrubPrevKnobX;
            scrubPrevKnobX = knobCenterX;

            const k = (2 * Math.PI) / 42;

            if (state.isPlaying) {
              scrubPhase = (scrubPhase + 3.5 * dt) % (Math.PI * 200);
            }

            const noKnob = document.body.classList.contains('no-knob');
            const waveStart = padLeft;
            const waveEnd = knobCenterX;
            const bgEndX = tw - padRight;

            const centerY = th / 2;
            const tvkFgColor = (state && state.tvkFg) || '#ffffff';

            tCtx.save();
            tCtx.globalAlpha = 0.22;
            tCtx.beginPath();
            tCtx.lineWidth = currentTvkLineWidth;
            tCtx.lineCap = 'round';
            tCtx.strokeStyle = tvkFgColor;
            tCtx.moveTo(padLeft, centerY);
            tCtx.lineTo(bgEndX, centerY);
            tCtx.stroke();
            tCtx.restore();

            if (waveEnd > waveStart) {
              tCtx.beginPath();
              tCtx.lineWidth = currentTvkLineWidth;
              tCtx.lineCap = 'round';
              tCtx.lineJoin = 'round';
              tCtx.strokeStyle = tvkFgColor;

              if (document.body.classList.contains('no-wavy')) {
                tCtx.moveTo(waveStart, centerY);
                tCtx.lineTo(waveEnd, centerY);
                tCtx.stroke();
              } else {
                const step = 2;
                for (let x = waveStart; x <= waveEnd; x += step) {
                  const angle = (x - waveStart) * k + scrubPhase;
                  const y = centerY + Math.sin(angle) * 3;
                  if (x === waveStart) {
                    tCtx.moveTo(x, y);
                  } else {
                    tCtx.lineTo(x, y);
                  }
                }
                const finalY = centerY + Math.sin((waveEnd - waveStart) * k + scrubPhase) * 3;
                tCtx.lineTo(waveEnd, finalY);
                tCtx.stroke();
              }
            }

            if (state.currentTrack) {
              const tvkMomentTime = typeof getTopMoment === 'function' ? getTopMoment(state.currentTrack) : null;
              if (tvkMomentTime !== null && dur > 0) {
                const pin2 = document.getElementById('tvk-top-moment-pin');
                if (pin2 && pin2.classList.contains('visible')) {
                  const padLeft = 10;
                  const padRight = 10;
                  const trackWidth = Math.max(0, tw - padLeft - padRight);
                  const tvkCurPx = padLeft + Math.max(0, Math.min(1, cur / dur)) * trackWidth;
                  const tvkMomentPx = padLeft + Math.max(0, Math.min(1, tvkMomentTime / dur)) * trackWidth;
                  tCtx.save();
                  tCtx.globalCompositeOperation = 'destination-out';
                  tCtx.beginPath();
                  tCtx.arc(tvkMomentPx, centerY, 9.5, 0, Math.PI * 2);
                  tCtx.fill();
                  tCtx.restore();

                  pin2.style.left = tvkMomentPx + 'px';
                  pin2.style.top = centerY + 'px';
                  const tvkFillPct = Math.max(0, Math.min(100, ((tvkCurPx - (tvkMomentPx - 9)) / 18) * 100));
                  const fillStr = `${tvkFillPct.toFixed(1)}%`;
                  if (pin2._lastFill !== fillStr) {
                    pin2._lastFill = fillStr;
                    pin2.style.setProperty('--fill-pct', fillStr);
                  }
                }
              }
            }

            const showTvkKnob = !noKnob && (isDraggingScrubber || isHoveringTvkScrubber);
            if (showTvkKnob) {
              tCtx.beginPath();
              tCtx.arc(knobCenterX, centerY, 6.5, 0, Math.PI * 2);
              tCtx.fillStyle = tvkFgColor;
              tCtx.fill();
            }
          }
        }
      }
    }
    animationFrameId = requestAnimationFrame(renderLoop);
  }

  function handleVisibilityChange(visible) {
    state.isWindowVisible = visible;
    syncBgVideoPlayback();
    if (audioEngine && audioEngine.setHidden) audioEngine.setHidden(!visible);
    if (!visible) {
      if (typeof lyricsScrollRaf !== 'undefined' && lyricsScrollRaf) {
        cancelAnimationFrame(lyricsScrollRaf);
        lyricsScrollRaf = 0;
      }
      if (typeof gradientRaf !== 'undefined' && gradientRaf) {
        cancelAnimationFrame(gradientRaf);
        gradientRaf = 0;
      }
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
      if (typeof cacheRafId !== 'undefined' && cacheRafId) {
        cancelAnimationFrame(cacheRafId);
        cacheRafId = 0;
      }
      document.body.classList.add('app-paused');
      document.body.classList.add('hidden-window');
      if (typeof updateCoverAnimVisibility === 'function') updateCoverAnimVisibility();
    } else {
      document.body.classList.remove('app-paused');
      document.body.classList.remove('hidden-window');
      if (typeof updateCoverAnimVisibility === 'function') updateCoverAnimVisibility();
      resizeCanvases();
      hasDrawnPausedFrame = false;
      if (state.isPlaying || isDraggingScrubber) startVisualizers();
      if (typeof cacheModal !== 'undefined' && cacheModal && cacheModal.classList.contains('visible') && typeof cacheRafId !== 'undefined' && !cacheRafId) {
        cacheRafId = requestAnimationFrame(cacheFrame);
      }
      if (typeof updateLyricsPadding === 'function') {
        const syncOnRestore = () => {
          updateLyricsPadding();
          state.forceSnapLyrics = true;
          state.forceLyricsScroll = true;
          state.lastActiveLyricIdx = -1;
          if (el.nativeAudio) updateSyncedLyricsHighlight(el.nativeAudio.currentTime || 0);
        };
        syncOnRestore();
        requestAnimationFrame(syncOnRestore);
        setTimeout(syncOnRestore, 80);
        setTimeout(syncOnRestore, 220);
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    handleVisibilityChange(!document.hidden);
  });

  if (window.electronAPI && window.electronAPI.onWindowVisibility) {
    window.electronAPI.onWindowVisibility(visible => handleVisibilityChange(visible));
  }

  const setUnfocused = (unfocused) => {
    if (unfocused === document.body.classList.contains('unfocused')) return;
    document.body.classList.toggle('unfocused', unfocused);
  };

  window.addEventListener('blur', () => {
    setUnfocused(true);
  });
  window.addEventListener('focus', () => setUnfocused(false));

  function applyVisualEffects() {
    const v = state.vfx;

    if (el.coverContainer) {
      el.coverContainer.classList.toggle('vinyl-mode', !!v.vinylSpin);
      el.coverContainer.classList.toggle('spinning', !!v.vinylSpin && state.isPlaying);
    }
    document.body.classList.toggle('vfx-spotlight-on', !!v.lyricsSpotlight);
    syncVisualSettingsUI();
  }

  function syncVisualSettingsUI() {
    const v = state.vfx;
    const vfxList = [
      { id: 'vfx-pulse', key: 'bassPulse' },
      { id: 'vfx-vinyl', key: 'vinylSpin' },
      { id: 'vfx-spotlight', key: 'lyricsSpotlight' }
    ];

    vfxList.forEach(item => {
      const card = document.getElementById(`card-${item.id}`);
      const badge = document.getElementById(`badge-${item.id}`);
      const btn = document.getElementById(`toggle-${item.id}`);
      const isEnabled = v[item.key];

      if (card) card.classList.toggle('enabled', !!isEnabled);
      if (badge) badge.textContent = isEnabled ? 'on' : 'off';
      if (btn) {
        btn.classList.toggle('active', !!isEnabled);
        
      }
    });
  }

  const EQ_BAND_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];

  function updateRulerTicks(wrap, rawRatio) {
    const ticks = wrap ? wrap.querySelectorAll('.sl-ruler i') : null;
    if (ticks && ticks.length) {
      const len = ticks.length;
      ticks.forEach((tick, idx) => {
        const tickRatio = len > 1 ? idx / (len - 1) : 0;
        const dist = Math.abs(tickRatio - rawRatio);
        const proximity = Math.max(0, 1 - dist / 0.28);
        const opacity = 0.22 + 0.78 * Math.pow(proximity, 1.6);
        tick.style.setProperty('--th', '10px');
        tick.style.setProperty('--to', opacity.toFixed(2));
        tick.style.setProperty('--tc', '#ffffff');
      });
    }
  }

  function syncRulerTicks(wrap, rawRatio) {
    updateRulerTicks(wrap, rawRatio);
  }

  function isSpeedLinkedToPitch() {
    return localStorage.getItem('ailu_link_speed_pitch') !== '0';
  }

  function getEffectiveSpeed(s = state.audioSettings) {
    if (!s) return 1.0;
    if (Math.abs((s.speedPitch ?? 1.0) - 1.0) > 0.001) return s.speedPitch;
    if (Math.abs((s.speed ?? 1.0) - 1.0) > 0.001) return s.speed;
