import { app } from '../../runtime/app-context.js';


function normalizeMatchText(str) {
    if (!str) return '';
    return str
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

async function resolveAlbumTrack(album, t) {
    if (!album || !t) return null;
    if (t.url || t.platform === 'local') return t;
    const albumId = album.id || '';
    const trackNo = t.no != null ? t.no : 1;
    const cacheKey = `${albumId}:${trackNo}`;
    if (app.vars.albumResolved.has(cacheKey)) {
      return app.vars.albumResolved.get(cacheKey);
    }

    const query = `${t.artist || album.artist || ''} ${t.title || ''}`.trim();
    const platform = app.vars.state.platform || 'youtube';
    let picked = null;
    try {
      const url = `http://127.0.0.1:${app.vars.state.serverPort}/api/search?q=${encodeURIComponent(query)}&platform=${platform}&limit=5`;
      const res = await fetch(url);
      const data = await res.json();
      const results = (data && Array.isArray(data.tracks)) ? data.tracks.slice(0, 5) : [];
      if (results.length > 0) {
        const normAlbumTitle = normalizeMatchText(t.title);
        const matching = normAlbumTitle
          ? results.filter(cand => normalizeMatchText(cand.title).includes(normAlbumTitle))
          : results;
        const targetSec = t.durationMs ? t.durationMs / 1000 : null;

        if (matching.length > 0) {
          if (targetSec != null) {
            picked = matching.find(c => {
              const cSec = app.fn.toSeconds(c.duration);
              return cSec > 0 && Math.abs(cSec - targetSec) <= 6;
            }) || matching[0];
          } else {
            picked = matching[0];
          }
        } else {
          picked = results[0];
        }
      }
    } catch (err) {
      console.warn('[albums] resolve error:', err);
    }

    if (picked) {
      app.vars.albumResolved.set(cacheKey, picked);
    }
    return picked;
  }

async function playAlbumFrom(album, tracks, startIndex = 0) {
    if (!album || !tracks || !tracks.length) return;
    const runId = ++app.vars.currentAlbumPlayRunId;

    const startIdx = Math.max(0, Math.min(startIndex, tracks.length - 1));
    const firstResolved = await resolveAlbumTrack(album, tracks[startIdx]);

    if (app.vars.currentAlbumPlayRunId !== runId) return;

    if (!firstResolved) {
      app.vars.showToast('Track not found', 'warning');
      return;
    }

    app.fn.playTrack(firstResolved, [firstResolved], 0, 'album');

    const hasBusy = typeof window.beginBusy === 'function';
    if (hasBusy) window.beginBusy('import');

    try {
      const remaining = tracks.map((t, idx) => ({ t, idx })).filter(item => item.idx !== startIdx);
      const resolvedMap = new Map();
      let skippedCount = 0;

      await app.fn.pool(remaining, 4, async (item) => {
        if (app.vars.currentAlbumPlayRunId !== runId) return;
        const resTrack = await resolveAlbumTrack(album, item.t);
        if (app.vars.currentAlbumPlayRunId !== runId) return;
        if (resTrack) {
          resolvedMap.set(item.idx, resTrack);
        } else {
          skippedCount++;
        }
      });

      if (app.vars.currentAlbumPlayRunId !== runId) return;

      for (let i = 0; i < tracks.length; i++) {
        if (i === startIdx) continue;
        const cand = resolvedMap.get(i);
        if (!cand) continue;
        const alreadyInQueue = app.vars.state.queue.some(q => app.fn.isSameTrack(q, cand));
        if (!alreadyInQueue) {
          app.vars.state.queue.push(cand);
        }
      }
      app.fn.updateQueueBadge();
      if (app.vars.state.currentView === 'queue') app.fn.renderQueueView();

      if (skippedCount > 0) {
        app.vars.showToast(`${skippedCount} tracks not found`, 'warning');
      }
    } finally {
      if (hasBusy) window.endBusy('import');
    }
  }

function getMixFeedback() {
    const defaultVal = { likedArtists: [], dislikedArtists: [], likedTracks: [], dislikedTracks: [], ratingsByMix: {} };
    try {
      const raw = localStorage.getItem('ailu_mix_feedback');
      const val = raw ? JSON.parse(raw) : defaultVal;
      if (!val || typeof val !== 'object') return defaultVal;
      if (!Array.isArray(val.likedArtists)) val.likedArtists = [];
      if (!Array.isArray(val.dislikedArtists)) val.dislikedArtists = [];
      if (!Array.isArray(val.likedTracks)) val.likedTracks = [];
      if (!Array.isArray(val.dislikedTracks)) val.dislikedTracks = [];
      if (!val.ratingsByMix || typeof val.ratingsByMix !== 'object') val.ratingsByMix = {};
      return val;
    } catch (_) {
      return defaultVal;
    }
  }

function saveMixFeedback(data) {
    try {
      localStorage.setItem('ailu_mix_feedback', JSON.stringify(data || {}));
    } catch (_) {}
  }

function syncDailyMixRatingButtons(rating) {
    const bLike = document.getElementById('btn-dm-like');
    const bDislike = document.getElementById('btn-dm-dislike');
    if (bLike) {
      bLike.classList.toggle('active', rating === 'like');
      const svg = bLike.querySelector('svg');
      if (svg) svg.setAttribute('fill', rating === 'like' ? 'currentColor' : 'none');
    }
    if (bDislike) {
      bDislike.classList.toggle('active', rating === 'dislike');
      const svg = bDislike.querySelector('svg');
      if (svg) svg.setAttribute('fill', rating === 'dislike' ? 'currentColor' : 'none');
    }
  }

async function handleDailyMixRating(isLike) {
    if (app.vars.mixFeedbackBusy) return;
    const album = app.vars.currentAlbumForFeedback || app.vars.state.currentAlbum;
    if (!album || !album.id) return;
    app.vars.mixFeedbackBusy = true;

    try {
      const bLike = document.getElementById('btn-dm-like');
      const bDislike = document.getElementById('btn-dm-dislike');
      const mixFeedbackEl = document.getElementById('daily-mix-feedback');

      const feedback = getMixFeedback();
      if (!feedback.ratingsByMix) feedback.ratingsByMix = {};
      const currentRating = (feedback.ratingsByMix && album.id) ? feedback.ratingsByMix[album.id] : null;

      const tracks = album.tracks || album._tracks || [];
      const artists = new Set();
      if (album.artist && album.artist !== 'Daily Mix') {
        album.artist.split(',').forEach(a => { const tr = a.trim(); if (tr) artists.add(tr); });
      }
      const keyFn = typeof app.fn.getTrackNormalizedKey === 'function'
        ? app.fn.getTrackNormalizedKey
        : (art, tit) => String(art || '').toLowerCase().trim() + '::' + String(tit || '').toLowerCase().trim();

      const trackObjs = [];
      tracks.forEach(t => {
        if (!t) return;
        if (t.artist) { const tr = t.artist.trim(); if (tr) artists.add(tr); }
        trackObjs.push({
          id: t.id || '',
          title: t.title || '',
          artist: t.artist || '',
          key: (t.artist && t.title) ? keyFn(t.artist, t.title) : (t.id || '')
        });
      });

      if ((isLike && currentRating === 'like') || (!isLike && currentRating === 'dislike')) {
        delete feedback.ratingsByMix[album.id];
        feedback.likedTracks = feedback.likedTracks.filter(lt => !trackObjs.some(to => (to.id && lt.id === to.id) || (to.key && lt.key === to.key)));
        feedback.dislikedTracks = feedback.dislikedTracks.filter(dt => !trackObjs.some(to => (to.id && dt.id === to.id) || (to.key && dt.key === to.key)));
        feedback.likedArtists = feedback.likedArtists.filter(a => !artists.has(a));
        feedback.dislikedArtists = feedback.dislikedArtists.filter(a => !artists.has(a));
        saveMixFeedback(feedback);
        syncDailyMixRatingButtons(null);
        app.vars.showToast(app.fn.t('Rating removed'), 'info');
        return;
      }

      if (currentRating) {
        if (isLike) {
          feedback.dislikedTracks = feedback.dislikedTracks.filter(dt => !trackObjs.some(to => (to.id && dt.id === to.id) || (to.key && dt.key === to.key)));
          feedback.dislikedArtists = feedback.dislikedArtists.filter(a => !artists.has(a));
        } else {
          feedback.likedTracks = feedback.likedTracks.filter(lt => !trackObjs.some(to => (to.id && lt.id === to.id) || (to.key && lt.key === to.key)));
          feedback.likedArtists = feedback.likedArtists.filter(a => !artists.has(a));
        }
      }

      feedback.ratingsByMix[album.id] = isLike ? 'like' : 'dislike';

      trackObjs.forEach(trackObj => {
        if (isLike) {
          if (!feedback.likedTracks.some(lt => (lt.id && lt.id === trackObj.id) || (lt.key && lt.key === trackObj.key))) {
            feedback.likedTracks.push(trackObj);
          }
          feedback.dislikedTracks = feedback.dislikedTracks.filter(dt => (dt.id && dt.id !== trackObj.id) && (!dt.key || dt.key !== trackObj.key));
        } else {
          if (!feedback.dislikedTracks.some(dt => (dt.id && dt.id === trackObj.id) || (dt.key && dt.key === trackObj.key))) {
            feedback.dislikedTracks.push(trackObj);
          }
          feedback.likedTracks = feedback.likedTracks.filter(lt => (lt.id && lt.id !== trackObj.id) && (!lt.key || lt.key !== trackObj.key));
        }
      });

      artists.forEach(a => {
        if (isLike) {
          if (!feedback.likedArtists.includes(a)) feedback.likedArtists.push(a);
          feedback.dislikedArtists = feedback.dislikedArtists.filter(x => x !== a);
        } else {
          if (!feedback.dislikedArtists.includes(a)) feedback.dislikedArtists.push(a);
          feedback.likedArtists = feedback.likedArtists.filter(x => x !== a);
        }
      });

      saveMixFeedback(feedback);
      syncDailyMixRatingButtons(isLike ? 'like' : 'dislike');

      if (mixFeedbackEl) {
        mixFeedbackEl.classList.add('hidden');
      }

      app.vars.showToast(isLike ? app.fn.t('Glad you like this mix!') : app.fn.t('Thanks, we will play this less'), 'info');
    } finally {
      setTimeout(() => { app.vars.mixFeedbackBusy = false; }, 450);
    }
  }

function getSavedAlbums() {
    try {
      const raw = localStorage.getItem('ailu_saved_albums');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

function setSavedAlbums(list) {
    try {
      localStorage.setItem('ailu_saved_albums', JSON.stringify(list));
    } catch (_) {}
    updateAlbumsCount();
    if (typeof app.fn.renderSidebarLibraryFeed === 'function') app.fn.renderSidebarLibraryFeed();
  }

function updateAlbumsCount() {
    app.fn.setNavCount(document.getElementById('albums-count'), getSavedAlbums().length);
  }

function renderSavedAlbums() {
    const container = document.getElementById('saved-albums-grid');
    if (!container) return;
    const saved = typeof getSavedAlbums === 'function' ? [...getSavedAlbums()] : [];
    const showLocal = localStorage.getItem('ailu_show_local') !== 'false';
    const localCnt = (app.vars.state.localTracks && app.vars.state.localTracks.length) || 0;

    if (!showLocal && saved.length === 0) {
      container.innerHTML = '<div class="empty-hint" style="padding: 48px 0; text-align: center; width: 100%;">No saved albums yet. Save albums from the album view.</div>';
      return;
    }

    let html = '';
    if (showLocal) {
      html += `
        <div class="search-album-card local-album-card" id="card-saved-local" role="button" tabindex="0">
          <div class="search-album-cover local-grad" style="display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg, #1e293b, #0f172a);">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </div>
          <div class="search-album-info">
            <span class="search-album-title">${app.vars.escapeHtml(app.fn.t('My files'))}</span>
            <span class="search-album-sub">${localCnt} ${localCnt === 1 ? 'file' : 'files'}</span>
          </div>
        </div>
      `;
    }

    html += saved.map((album, idx) => {
      const sub = [album.type || 'Album', album.artist || ''].filter(Boolean).join(' · ');
      return `
        <div class="search-album-card" data-album-idx="${idx}" role="button" tabindex="0">
          ${album.cover ? `<img class="search-album-cover" src="${app.vars.escapeHtml(album.cover)}" alt="${app.vars.escapeHtml(album.title || '')}" loading="lazy" onerror="this.style.display='none'" />` : '<div class="search-album-cover" style="display:flex;align-items:center;justify-content:center;background:var(--md-sys-color-surface-container-high);"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--md-sys-color-outline);"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></div>'}
          <div class="search-album-info">
            <span class="search-album-title" title="${app.vars.escapeHtml(album.title || '')}">${app.vars.escapeHtml(album.title || '')}</span>
            <span class="search-album-sub" title="${app.vars.escapeHtml(sub)}">${app.vars.escapeHtml(sub)}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;

    const localCard = container.querySelector('#card-saved-local');
    if (localCard) {
      localCard.addEventListener('click', () => app.fn.switchView('local'));
      localCard.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          app.fn.switchView('local');
        }
      });
    }

    const cards = container.querySelectorAll('.search-album-card[data-album-idx]');
    cards.forEach(card => {
      const idx = parseInt(card.dataset.albumIdx, 10);
      const alb = saved[idx];
      if (!alb) return;
      card.addEventListener('click', () => openAlbum(alb));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          openAlbum(alb);
        }
      });
    });
  }

async function openAlbum(album) {
    if (!album) return;
    if (!album.id && album.title) {
      album.id = 'alb_' + encodeURIComponent((album.title + '_' + (album.artist || '')).trim());
    }
    if (!album.id) return;
    if (app.vars.state.currentView === 'album' && app.vars.state.currentAlbum && app.vars.state.currentAlbum.id === album.id && app.vars.state.currentAlbum._tracks && app.vars.state.currentAlbum._tracks.length > 0) {
      return;
    }
    const runId = ++app.vars.currentAlbumRunId;

    app.vars.state.currentAlbum = album;
    app.vars.currentAlbumForFeedback = album;
    app.vars.state.previousView = app.vars.state.currentView;
    app.fn.switchView('album');

    const albumView = document.getElementById('view-album');
    const isDailyMix = album.type === 'Daily Mix' || !!album.isDailyMix || String(album.id || '').startsWith('daily-mix') || String(album.id || '').startsWith('dm_');
    if (albumView) {
      albumView.classList.toggle('is-daily-mix', isDailyMix);
    }
    const feedbackData = getMixFeedback();
    const existingRating = (feedbackData.ratingsByMix && album.id) ? feedbackData.ratingsByMix[album.id] : null;

    const bLike = document.getElementById('btn-dm-like');
    const bDislike = document.getElementById('btn-dm-dislike');
    if (bLike && bDislike) {
      if (isDailyMix) {
        bLike.style.display = 'inline-flex';
        bDislike.style.display = 'inline-flex';
        syncDailyMixRatingButtons(existingRating);
        bLike.onclick = (e) => { e.preventDefault(); e.stopPropagation(); handleDailyMixRating(true); };
        bDislike.onclick = (e) => { e.preventDefault(); e.stopPropagation(); handleDailyMixRating(false); };
      } else {
        bLike.style.display = 'none';
        bDislike.style.display = 'none';
      }
    }

    const mixFeedbackEl = document.getElementById('daily-mix-feedback');
    const btnSaveAlbum = document.getElementById('btn-save-album');
    if (!isDailyMix) {
      if (mixFeedbackEl) {
        mixFeedbackEl.classList.add('hidden');
        mixFeedbackEl.style.display = 'none';
      }
      if (btnSaveAlbum) {
        btnSaveAlbum.style.display = 'inline-flex';
        const updateBtnState = () => {
          const list = getSavedAlbums();
          const isSaved = list.some(a => (album.id && a.id === album.id) || (album.title && a.title === album.title && a.artist === album.artist));
          const svg = btnSaveAlbum.querySelector('svg');
          if (svg) svg.setAttribute('fill', isSaved ? 'currentColor' : 'none');
          btnSaveAlbum.classList.toggle('active', isSaved);
          btnSaveAlbum.title = isSaved ? 'Remove from saved albums' : 'Save album';
        };
        updateBtnState();
        btnSaveAlbum.onclick = (e) => {
          e.stopPropagation();
          let list = getSavedAlbums();
          const idx = list.findIndex(a => (album.id && a.id === album.id) || (album.title && a.title === album.title && a.artist === album.artist));
          if (idx >= 0) {
            list.splice(idx, 1);
          } else {
            list.unshift({
              id: album.id,
              title: album.title || '',
              artist: album.artist || '',
              cover: album.cover || '',
              type: album.type || 'Album',
              year: album.year || '',
              trackCount: album.trackCount || (album._tracks ? album._tracks.length : 0)
            });

            if (localStorage.getItem('ailu_like_album_tracks') === 'true' && album._tracks && Array.isArray(album._tracks)) {
              let favAdded = false;
              album._tracks.forEach(tr => {
                if (tr && !app.vars.state.favorites.some(f => app.fn.isSameTrack(f, tr))) {
                  app.vars.state.favorites.unshift(typeof app.fn.stampAddedAt === 'function' ? app.fn.stampAddedAt(tr) : tr);
                  favAdded = true;
                }
              });
              if (favAdded) {
                localStorage.setItem('devsize_favorites', JSON.stringify(app.vars.state.favorites));
                if (typeof app.fn.updateFavoritesBadge === 'function') app.fn.updateFavoritesBadge();
                if (typeof app.fn.updateFavoriteIcon === 'function') app.fn.updateFavoriteIcon();
                if (app.vars.state.currentView === 'favorites' && typeof app.fn.renderFavoritesView === 'function') app.fn.renderFavoritesView();
              }
            }
          }
          setSavedAlbums(list);
          updateBtnState();
          if (app.vars.state.currentView === 'albums') {
            renderSavedAlbums();
          }
        };
      }
    } else {
      if (btnSaveAlbum) {
        btnSaveAlbum.style.display = 'none';
      }
      if (mixFeedbackEl) {
        if (!existingRating) {
          mixFeedbackEl.classList.remove('hidden');
          mixFeedbackEl.style.display = 'inline-flex';
        } else {
          mixFeedbackEl.classList.add('hidden');
          mixFeedbackEl.style.display = 'none';
        }
      }
    }

    const btnPlayAlbum = document.getElementById('btn-play-album');
    if (btnPlayAlbum) {
      btnPlayAlbum.onclick = (e) => {
        if (e) e.stopPropagation();
        const list = album._tracks || [];
        if (!list.length) return;
        app.vars.state.isRadioQueue = false;
        app.vars.state.queueHistory = [];
        if (app.vars.state.isShuffle) {
          app.vars.state.isShuffle = false;
          localStorage.setItem('ailu_shuffle', '0');
          if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.remove('active');
        }
        app.fn.playTrack(list[0], list, 0, 'album');
      };
    }

    const btnShuffleAlbum = document.getElementById('btn-shuffle-album');
    if (btnShuffleAlbum) {
      btnShuffleAlbum.onclick = (e) => {
        if (e) e.stopPropagation();
        const list = album._tracks || [];
        if (!list.length) return;
        const shuffled = [...list];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        app.vars.state.isRadioQueue = false;
        app.vars.state.queueHistory = [];
        if (!app.vars.state.isShuffle) {
          app.vars.state.isShuffle = true;
          localStorage.setItem('ailu_shuffle', '1');
          if (app.vars.el.btnShuffle) app.vars.el.btnShuffle.classList.add('active');
        }
        app.fn.playTrack(shuffled[0], shuffled, 0, 'album');
      };
    }

    const handleAlbumMore = (e) => {
      app.fn.openAlbumInAppMenu(e, album);
    };
    const btnAlbumMore = document.getElementById('btn-album-more');
    if (btnAlbumMore) {
      btnAlbumMore.onclick = handleAlbumMore;
    }
    const albumSide = document.querySelector('.album-side');
    if (albumSide) {
      albumSide.oncontextmenu = handleAlbumMore;
    }

    const coverEl = document.getElementById('album-detail-cover');
    if (coverEl) {
      if (album.gridCovers && Array.isArray(album.gridCovers) && album.gridCovers.length >= 4) {
        coverEl.innerHTML = `
          <div class="sp-grid-cover" style="width:100%;height:100%;aspect-ratio:1;border-radius:20px;overflow:hidden;gap:3px;padding:3px;background:var(--md-sys-color-surface-container);">
            ${album.gridCovers.slice(0, 4).map(c => `<img src="${app.vars.escapeHtml(c)}" style="border-radius:8px;" />`).join('')}
          </div>
        `;
      } else {
        coverEl.innerHTML = album.cover
          ? `<img src="${app.vars.escapeHtml(album.cover)}" alt="${app.vars.escapeHtml(album.title)}" style="width:100%;height:100%;aspect-ratio:1;border-radius:20px;object-fit:cover;box-shadow:none;" />`
          : '<div style="width:100%;height:100%;aspect-ratio:1;border-radius:20px;background:var(--md-sys-color-surface-container);"></div>';
      }
      if (typeof app.fn.bindCoverHoldZoom === 'function') app.fn.bindCoverHoldZoom(coverEl);
    }

    const titleEl = document.getElementById('album-detail-title');
    if (titleEl) titleEl.textContent = album.title || 'Untitled album';

    const artistBtn = document.getElementById('album-detail-artist');
    if (artistBtn) {
      if (isDailyMix) {
        artistBtn.textContent = '';
        artistBtn.style.display = 'none';
      } else {
        artistBtn.style.display = '';
        const artistName = album.artist || '';
        app.fn.renderClickableArtists(artistBtn, artistName);
        artistBtn.title = `View ${artistName}`;
      }
      artistBtn.onclick = null;
    }

    const countEl = document.getElementById('album-detail-count');
    const baseCount = album.trackCount ? `${album.trackCount} track${album.trackCount === 1 ? '' : 's'}` : '';
    const initialMeta = [album.type || 'Album', album.year, baseCount].filter(Boolean).join(' · ');
    if (countEl) countEl.textContent = initialMeta || 'Album';

    const albumHeroFx = document.getElementById('album-hero-fx');
    const colorCover = album.cover || (album.gridCovers && album.gridCovers[0]) || '';
    if (colorCover) {
      app.fn.getCoverDominantColors(colorCover).then(([domColor]) => {
        if (app.vars.state.currentView === 'album' && app.vars.currentAlbumRunId === runId) {
          if (albumView) albumView.style.setProperty('--playlist-accent-color', domColor);
          if (albumHeroFx) albumHeroFx.style.setProperty('--playlist-accent-color', domColor);
          document.documentElement.style.setProperty('--playlist-accent-color', domColor);
        }
      });
    } else {
      if (albumView) albumView.style.removeProperty('--playlist-accent-color');
      if (albumHeroFx) albumHeroFx.style.removeProperty('--playlist-accent-color');
      document.documentElement.style.removeProperty('--playlist-accent-color');
    }

    const listEl = document.getElementById('album-tracks-list');

    const renderAlbumTracks = (tracksToRender, albumArtistToUse, albumYearToUse, resetScroll = true) => {
      if (artistBtn) {
        if (album.type === 'Daily Mix') {
          artistBtn.textContent = '';
          artistBtn.style.display = 'none';
        } else if (albumArtistToUse) {
          artistBtn.style.display = '';
          app.fn.renderClickableArtists(artistBtn, albumArtistToUse);
          artistBtn.title = `View ${albumArtistToUse}`;
          artistBtn.onclick = null;
        }
      }

      if (countEl) {
        const cnt = `${tracksToRender.length} track${tracksToRender.length === 1 ? '' : 's'}`;
        countEl.textContent = [album.type || 'Album', albumYearToUse, cnt].filter(Boolean).join(' · ');
      }

      const currentCanonicalId = app.vars.state.currentTrack ? app.fn.getTrackCanonicalId(app.vars.state.currentTrack) : '';
      const albumTrackItems = tracksToRender.map((t, idx) => {
        const cleanTitleNoFeat = String(t.title || '').replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|prod\.?|featuring)[^)]*[\)\]]/gi, '').trim();
        const cleanArtistMain = String(t.artist || albumArtistToUse || album.artist || '').split(/[,;&\/]|feat\.?|ft\.?/i)[0].trim();
        return {
          id: (t.url || t.platform === 'local') ? t.id : ('alb_' + album.id + '_' + idx),
          title: t.title,
          artist: t.artist || albumArtistToUse || album.artist || 'Unknown artist',
          albumArtist: albumArtistToUse || album.artist || '',
          album: album.title || '',
          duration: t.duration || Math.round((t.durationMs || 0) / 1000),
          durationMs: t.durationMs || (t.duration ? t.duration * 1000 : 0),
          cover: t.cover || t.thumbnail || album.cover || '',
          thumbnail: t.thumbnail || t.cover || album.cover || '',
          url: t.url || '',
          searchQuery: `${cleanArtistMain} ${cleanTitleNoFeat}`.trim(),
          platform: t.platform || 'ytmusic',
          no: t.no || (idx + 1),
          disc: t.disc || 1,
          isExplicit: t.isExplicit
        };
      });
      album._tracks = albumTrackItems;

      if (listEl) {
        const frag = document.createDocumentFragment();
        albumTrackItems.forEach((trackItem, idx) => {
          const row = app.fn.createTrackRow(trackItem, idx, currentCanonicalId, 'album', albumTrackItems, listEl);
          row.addEventListener('click', (e) => {
            if (e.target.closest('.track-row-actions')) return;
            if (e.target.classList.contains('track-row-artist')) {
              e.stopPropagation();
              app.fn.openArtistProfile(trackItem.artist, trackItem);
              return;
            }
            e.stopImmediatePropagation();
            app.fn.playTrack(trackItem, albumTrackItems, idx, 'album');
          }, true);
          frag.appendChild(row);
        });
        listEl.innerHTML = '';
        listEl.appendChild(frag);
        app.fn.highlightPlayingRow();
        const albumTracksCol = document.querySelector('#view-album .album-tracks-col');
        if (albumTracksCol) {
          if (resetScroll) albumTracksCol.scrollTop = 0;
          app.fn.invalidateFadeCache(albumTracksCol);
          app.fn.updateFade(albumTracksCol);
          if (!albumTracksCol._fadeBound) {
            albumTracksCol._fadeBound = true;
            albumTracksCol.addEventListener('scroll', () => app.fn.updateFade(albumTracksCol), { passive: true });
          }
        }
      }
    };

    const albumCacheKey = 'album_tracks_' + album.id;
    const cachedAlbum = window.HomeCache && window.HomeCache.get(albumCacheKey, 24 * 3600 * 1000);

    let initialTracks = (album.tracks && Array.isArray(album.tracks) && album.tracks.length > 0)
      ? album.tracks
      : ((album._tracks && Array.isArray(album._tracks) && album._tracks.length > 0)
        ? album._tracks
        : (cachedAlbum && Array.isArray(cachedAlbum.tracks) && cachedAlbum.tracks.length > 0 ? cachedAlbum.tracks : null));

    let hasRenderedFromCache = false;
    let albumArtist = album.artist || (cachedAlbum && cachedAlbum.album && cachedAlbum.album.artist) || '';
    let albumYear = album.year || (cachedAlbum && cachedAlbum.album && cachedAlbum.album.year) || '';

    if (initialTracks) {
      if (cachedAlbum && (!album.tracks || !album.tracks.length) && (!album._tracks || !album._tracks.length)) {
        hasRenderedFromCache = true;
      }
      renderAlbumTracks(initialTracks, albumArtist, albumYear, true);
    } else if (listEl) {
      listEl.innerHTML = `<div class="m3-loader-container" style="display: flex; justify-content: center; align-items: center; padding: 64px 0; width: 100%;">
        <svg class="g-spinner" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg>
      </div>`;
    }

    if (!album.tracks || !album.tracks.length || hasRenderedFromCache) {
      try {
        const res = await fetch(`http://127.0.0.1:${app.vars.state.serverPort}/api/albums/tracks?id=${encodeURIComponent(album.id)}&title=${encodeURIComponent(album.title || '')}&artist=${encodeURIComponent(album.artist || '')}`);
        const data = await res.json();
        if (app.vars.currentAlbumRunId !== runId) return;

        if (!data || !data.success || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          if (!hasRenderedFromCache) {
            throw new Error(data && data.error ? data.error : 'Failed to load album tracks');
          }
          return;
        }

        if (window.HomeCache) {
          window.HomeCache.set(albumCacheKey, { tracks: data.tracks, album: data.album });
        }

        if (data.album && data.album.artist) albumArtist = data.album.artist;
        if (data.album && data.album.year) albumYear = data.album.year;

        if (hasRenderedFromCache && initialTracks) {
          const sameTracks = initialTracks.length === data.tracks.length &&
            (initialTracks.length === 0 || initialTracks[0]?.id === data.tracks[0]?.id || initialTracks[0]?.title === data.tracks[0]?.title);
          if (sameTracks) {
            return;
          }
        }

        renderAlbumTracks(data.tracks, albumArtist, albumYear, !hasRenderedFromCache);
      } catch (err) {
        if (app.vars.currentAlbumRunId !== runId) return;
        if (!hasRenderedFromCache && listEl) {
          listEl.innerHTML = `<div class="empty-hint" style="color: var(--md-sys-color-error, #ba1a1a);">Failed to load album: ${app.vars.escapeHtml(err.message)}</div>`;
        }
      }
    }
  }

export function register() {
  app.fn.normalizeMatchText = normalizeMatchText;
  app.fn.getMixFeedback = getMixFeedback;
  app.fn.saveMixFeedback = saveMixFeedback;
  app.fn.syncDailyMixRatingButtons = syncDailyMixRatingButtons;
  app.fn.handleDailyMixRating = handleDailyMixRating;
  app.fn.getSavedAlbums = getSavedAlbums;
  app.fn.updateAlbumsCount = updateAlbumsCount;
  app.fn.renderSavedAlbums = renderSavedAlbums;
  app.fn.openAlbum = openAlbum;
}

export async function init() {

}
