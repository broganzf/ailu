// app-part-50.js - Ailu renderer application
    if (typeof updateThemeFromState === 'function') {
      setTimeout(() => { try { updateThemeFromState(); } catch (_) {} }, 80);
    }

     
    const positionPillIndicator = (container, ind, activeBtn) => {
      if (!container || container.offsetParent === null) {
        return;
      }
      if (!activeBtn || activeBtn.offsetWidth === 0 || activeBtn.offsetHeight === 0) {
        ind.style.opacity = '0';
        ind.classList.remove('ready');
        ind._wasVisible = false;
        return;
      }
      const x = activeBtn.offsetLeft;
      const y = activeBtn.offsetTop;
      const w = activeBtn.offsetWidth;
      const h = activeBtn.offsetHeight;
      if (!ind._wasVisible) {
        ind.classList.add('no-anim');
        ind.style.width = `${w}px`;
        ind.style.height = `${h}px`;
        ind.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        ind.style.opacity = '1';
        ind.classList.add('ready');
        void ind.offsetWidth;
        ind.classList.remove('no-anim');
        ind._wasVisible = true;
      } else {
        ind.style.width = `${w}px`;
        ind.style.height = `${h}px`;
        ind.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        ind.style.opacity = '1';
        ind.classList.add('ready');
      }
    };

    const syncSlidingIndicators = () => {
      const viewSettings = document.getElementById('view-settings');
      const settingsOpen = viewSettings && viewSettings.classList.contains('active') && viewSettings.classList.contains('modal-open');
      const nav = document.getElementById('settings-nav');
      if (nav) {
        let ind = nav.querySelector('#settings-nav-active-pill');
        if (!ind) {
          ind = document.createElement('div');
          ind.id = 'settings-nav-active-pill';
          ind.className = 'settings-nav-active-pill';
          nav.prepend(ind);
        }
        if (!settingsOpen) {
          ind._wasVisible = false;
          ind.style.opacity = '0';
          ind.classList.remove('ready');
        } else {
          const activeBtn = nav.querySelector('.settings-nav-btn.active');
          positionPillIndicator(nav, ind, activeBtn);
        }
      }

      document.querySelectorAll('#speed-preset-pills, .speed-preset-pills, .hq-presets-chips').forEach(group => {
        let ind = group.querySelector('.speed-pill-sliding-indicator');
        if (!ind) {
          ind = document.createElement('div');
          ind.className = 'speed-pill-sliding-indicator';
          group.prepend(ind);
        }
        const activeBtn = group.querySelector('.speed-pill-btn.active, .hq-preset-chip.active');
        positionPillIndicator(group, ind, activeBtn);
      });

      document.querySelectorAll('.audio-tab-sliding-indicator').forEach(n => n.remove());
    };

     
    document.getElementById('setting-art-font-row')?.remove();
    document.getElementById('btn-art-font')?.closest('.setting-item')?.remove();
    document.body.classList.remove('art-font-on');

    const ensureCompactFavIcon = () => {
      const favBtn = document.getElementById('nav-favorites');
      if (!favBtn) return;
      favBtn.classList.remove('nav-collapsed');
      ['display', 'opacity', 'visibility', 'transform'].forEach(p => favBtn.style.removeProperty(p));
      let ind = favBtn.querySelector('.nav-indicator');
      if (!ind) {
        ind = document.createElement('div');
        ind.className = 'nav-indicator';
        favBtn.prepend(ind);
      }
      ['display', 'opacity', 'visibility', 'transform', 'color'].forEach(p => ind.style.removeProperty(p));
      let svg = ind.querySelector('svg');
      if (!svg) {
        svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '24');
        svg.setAttribute('height', '24');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.innerHTML = '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>';
        ind.prepend(svg);
      } else {
        ['opacity', 'visibility', 'transform', 'color'].forEach(p => svg.style.removeProperty(p));
      }
      const pack = document.body.getAttribute('data-icon-pack') || localStorage.getItem('ailu_icon_pack') || 'material';
      if (pack.startsWith('material')) {
        let ms = ind.querySelector('.ms-injected-icon');
        if (!ms) {
          ms = document.createElement('span');
          ind.appendChild(ms);
        }
        const msClass = pack === 'material-sharp' ? 'material-symbols-sharp' : (pack === 'material' ? 'material-symbols-outlined' : 'material-symbols-rounded');
        ms.className = `ms-injected-icon ${msClass}`;
        ms.textContent = 'favorite';
        ['display', 'opacity', 'visibility', 'transform', 'color', 'font-size', 'font-variation-settings'].forEach(p => ms.style.removeProperty(p));
      }
    };
    ensureCompactFavIcon();
    setTimeout(ensureCompactFavIcon, 250);

    window.syncSpeedPillsIndicator = syncSlidingIndicators;
    window.syncSettingsNavIndicator = syncSlidingIndicators;

    const INDICATOR_SCOPE_SEL = '#settings-nav, #speed-preset-pills, .speed-preset-pills, .hq-presets-chips, .audio-menu-card';
    let indicatorSyncRaf = 0;
    const scheduleSyncSlidingIndicators = () => {
      if (indicatorSyncRaf) return;
      indicatorSyncRaf = requestAnimationFrame(() => {
        indicatorSyncRaf = 0;
        syncSlidingIndicators();
      });
    };

    const handleIndicatorClick = (e) => {
      if (!e.target || typeof e.target.closest !== 'function') return;
      if (!e.target.closest(INDICATOR_SCOPE_SEL)) return;
      const spBtn = e.target.closest('#speed-preset-pills .speed-pill-btn, .speed-pill-btn');
      if (spBtn && spBtn.dataset.speedVal) {
        const targetVal = parseFloat(spBtn.dataset.speedVal);
        if (Math.abs(getEffectiveSpeed() - targetVal) >= 0.005) {
          setUnifiedSpeed(targetVal);
        }
      }
      scheduleSyncSlidingIndicators();
    };
    document.addEventListener('click', handleIndicatorClick, false);
    const audioCardForInd = document.querySelector('.audio-menu-card');
    if (audioCardForInd) {
      audioCardForInd.addEventListener('input', scheduleSyncSlidingIndicators, false);
    }
    window.addEventListener('resize', scheduleSyncSlidingIndicators, { passive: true });

    const viewSettingsEl = document.getElementById('view-settings');
    if (viewSettingsEl) {
      new MutationObserver(() => {
        requestAnimationFrame(syncSlidingIndicators);
      }).observe(viewSettingsEl, { attributes: true, attributeFilter: ['class'] });
    }
    const audioMenuCardEl = document.querySelector('.audio-menu-card');
    if (audioMenuCardEl) {
      new MutationObserver(() => {
        if (!audioMenuCardEl.classList.contains('connected-editor') && (!el.audioSettingsModal || el.audioSettingsModal.classList.contains('hidden'))) {
          audioMenuCardEl.querySelectorAll('.speed-pill-sliding-indicator, .audio-tab-sliding-indicator').forEach(i => { i._wasVisible = false; });
        } else {
          requestAnimationFrame(syncSlidingIndicators);
        }
      }).observe(audioMenuCardEl, { attributes: true, attributeFilter: ['class'] });
    }

     
    let autoCollapsed = false;
    const checkAutoCompactSidebar = () => {
      if (typeof window.applySidebarWidth !== 'function') return;
      if (window.innerWidth <= 980) {
        if (document.body.classList.contains('sidebar-expanded')) {
          autoCollapsed = true;
          window.applySidebarWidth(84, false);
        }
      } else if (autoCollapsed) {
        autoCollapsed = false;
        const w = parseInt(localStorage.getItem('ailu_sidebar_width') || '288', 10);
        if (w >= 180) window.applySidebarWidth(w, false);
      }
    };
    window.addEventListener('resize', checkAutoCompactSidebar);
    checkAutoCompactSidebar();

     
    localStorage.removeItem('ailu_tvk_viscosity');
    const oldViscSlider = document.getElementById('tvk-viscosity');
    if (oldViscSlider) {
      const row = oldViscSlider.closest('.tvk-row');
      if (row) row.remove();
    }

     
    const syncYtAccountBadge = async () => {
      if (!state.serverPort) return;
      try {
        const res = await fetch(`http://127.0.0.1:${state.serverPort}/api/youtube-account-info`).then(r => r.json()).catch(() => null);
        if (res && res.loggedIn && res.user && (res.user.name || res.user.avatar)) {
          const u = res.user;
          const badgeHtml = `
            <span class="yt-auth-user-badge">
              ${u.avatar ? `<img class="yt-auth-avatar" src="${escapeHtml(u.avatar)}" alt="" onerror="this.style.display='none'">` : ''}
              <span class="yt-auth-user-text">
                <span class="yt-auth-user-name">${escapeHtml(u.name || 'YouTube')}</span>
                ${u.handle ? `<span class="yt-auth-user-handle">${escapeHtml(u.handle)}</span>` : ''}
              </span>
            </span>
          `;
          ['yt-playback-auth-status', 'adv-yt-auth-status', 'google-login-status'].forEach(id => {
            const node = document.getElementById(id);
            if (node) {
              node.innerHTML = badgeHtml;
              node.style.color = 'var(--md-sys-color-primary)';
            }
          });
        }
      } catch (_) {}
    };
    setTimeout(syncYtAccountBadge, 600);

     
    const CHART_COUNTRIES = [
      { code: 'ua', name: 'Ukraine', ru: 'Украина', uk: 'Україна' },
      { code: 'ru', name: 'Russia', ru: 'Россия', uk: 'Росія' },
      { code: 'us', name: 'United States', ru: 'США', uk: 'США' },
      { code: 'gb', name: 'United Kingdom', ru: 'Великобритания', uk: 'Велика Британія' },
      { code: 'de', name: 'Germany', ru: 'Германия', uk: 'Німеччина' },
      { code: 'fr', name: 'France', ru: 'Франция', uk: 'Франція' },
      { code: 'pl', name: 'Poland', ru: 'Польша', uk: 'Польща' },
      { code: 'kz', name: 'Kazakhstan', ru: 'Казахстан', uk: 'Казахстан' },
      { code: 'jp', name: 'Japan', ru: 'Япония', uk: 'Японія' },
      { code: 'kr', name: 'South Korea', ru: 'Южная Корея', uk: 'Південна Корея' },
      { code: 'br', name: 'Brazil', ru: 'Бразилия', uk: 'Бразилія' },
      { code: 'es', name: 'Spain', ru: 'Испания', uk: 'Іспанія' },
      { code: 'it', name: 'Italy', ru: 'Италия', uk: 'Італія' },
      { code: 'tr', name: 'Turkey', ru: 'Турция', uk: 'Туреччина' },
      { code: 'global', name: 'Global', ru: 'Мир', uk: 'Світ' }
    ];
    const getCountryLabel = (code) => {
      const lang = (localStorage.getItem('ailu_ui_lang') || 'en').toLowerCase();
      const c = CHART_COUNTRIES.find(x => x.code === code) || CHART_COUNTRIES[0];
      return (lang === 'ru' && c.ru) ? c.ru : ((lang === 'uk' && c.uk) ? c.uk : c.name);
    };

    let currentTopChartTracks = [];
    let currentHomeCategoryType = null;

    const closeSpHomeCategory = () => {
      currentHomeCategoryType = null;
      const catEl = document.getElementById('sp-category-detail');
      const spHome = document.getElementById('sp-home');
      if (catEl) catEl.classList.add('hidden');
      if (spHome) spHome.classList.remove('hidden');
    };
    window.closeSpHomeCategory = closeSpHomeCategory;

    const openSpHomeCategory = (secId) => {
      const spHome = document.getElementById('sp-home');
      const discoverHome = document.getElementById('discover-home') || spHome?.parentElement;
      if (!spHome || !discoverHome) return;

      let catEl = document.getElementById('sp-category-detail');
      if (!catEl) {
        catEl = document.createElement('div');
        catEl.id = 'sp-category-detail';
        catEl.className = 'sp-category-detail hidden';
        catEl.innerHTML = `
          <div class="artist-category-header">
            <button type="button" class="btn-icon-pill btn-back-artist-cat" id="btn-back-sp-cat" aria-label="Back">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <div class="artist-category-info">
              <h2 class="artist-category-title" id="sp-category-title"></h2>
              <span class="artist-category-sub" id="sp-category-sub"></span>
            </div>
          </div>
          <div class="artist-category-body">
            <div class="tracks-list" id="sp-cat-tracks-list"></div>
            <div class="sp-cat-cards-grid hidden" id="sp-cat-cards-grid"></div>
          </div>
        `;
        discoverHome.appendChild(catEl);
        catEl.querySelector('#btn-back-sp-cat')?.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          closeSpHomeCategory();
        });
      }

      currentHomeCategoryType = secId;
      spHome.classList.add('hidden');
      catEl.classList.remove('hidden');

      const titleEl = catEl.querySelector('#sp-category-title');
      const subEl = catEl.querySelector('#sp-category-sub');
      const tracksEl = catEl.querySelector('#sp-cat-tracks-list');
      const gridEl = catEl.querySelector('#sp-cat-cards-grid');

      if (secId === 'sp-quick-sec') {
        if (titleEl) titleEl.textContent = t('Jump back in') || 'Recently played';
        const recent = (state.history || []).filter(Boolean).slice(0, 50);
        if (subEl) subEl.textContent = `${recent.length} tracks`;
        if (gridEl) gridEl.classList.add('hidden');
        if (tracksEl) {
          tracksEl.classList.remove('hidden');
          renderTracks(tracksEl, recent, 'history');
        }
      } else if (secId === 'sp-trend-sec') {
        if (titleEl) titleEl.textContent = t('Trending now') || 'Trending now';
        const region = detectUserMusicRegion();
        const cached = (window.HomeCache && window.HomeCache.get('home_trending')) || safeJson('ailu_trending_cache', null)?.tracks || [];
        if (subEl) subEl.textContent = `${cached.length} tracks`;
        if (gridEl) gridEl.classList.add('hidden');
        if (tracksEl) {
          tracksEl.classList.remove('hidden');
          renderTracks(tracksEl, cached, 'search');
        }
      } else if (secId === 'sp-chart-sec') {
        const country = localStorage.getItem('ailu_chart_country') || 'ua';
        if (titleEl) titleEl.textContent = `${t('Top chart') || 'Top chart'} — ${getCountryLabel(country)}`;
        if (subEl) subEl.textContent = `${currentTopChartTracks.length} tracks`;
        if (gridEl) gridEl.classList.add('hidden');
        if (tracksEl) {
          tracksEl.classList.remove('hidden');
          renderTracks(tracksEl, currentTopChartTracks, 'search');
        }
      } else if (secId === 'sp-made-sec') {
        if (titleEl) titleEl.textContent = t('For you') || 'For you';
        if (subEl) subEl.textContent = 'For you & Daily Mixes';
        if (tracksEl) tracksEl.classList.add('hidden');
        if (gridEl) {
          gridEl.classList.remove('hidden');
          gridEl.innerHTML = '';
          const srcRow = document.getElementById('sp-made');
          if (srcRow) {
            Array.from(srcRow.children).forEach(card => {
              const clone = card.cloneNode(true);
              clone.addEventListener('click', () => card.click());
              gridEl.appendChild(clone);
            });
          }
        }
      } else if (secId === 'sp-artists-sec') {
        if (titleEl) titleEl.textContent = t('Favorite artists') || 'Favorite artists';
        const artists = getFavoriteArtistsList();
        if (subEl) subEl.textContent = `${artists.length} artists`;
        if (tracksEl) tracksEl.classList.add('hidden');
        if (gridEl) {
          gridEl.classList.remove('hidden');
          gridEl.innerHTML = '';
          artists.forEach(a => gridEl.appendChild(buildFavArtistCircleCard(a, false, 0, true)));
        }
      }

      const scrollParent = document.querySelector('.main-content');
      if (scrollParent) scrollParent.scrollTop = 0;
    };

    const upgradeSpRowCards = (row) => {
      if (!row) return;
      row.querySelectorAll('.sp-card').forEach((card, idx) => {
        card.style.setProperty('--elem-idx', String(idx));
        const badge = card.querySelector('.sp-trend-listeners');
        const subEl = card.querySelector('.sp-card-sub');
        if (badge && subEl && !subEl.classList.contains('sp-card-sub-split')) {
          const viewsTxt = badge.textContent.trim();
          const artistTxt = subEl.textContent.trim();
          subEl.classList.add('sp-card-sub-split');
          subEl.classList.remove('sp-fade');
          subEl.innerHTML = `
            <span class="sp-card-sub-artist">${escapeHtml(artistTxt)}</span>
            <span class="sp-card-sub-views"><svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>${escapeHtml(viewsTxt)}</span></span>
          `;
          badge.remove();
        }
      });
    };

    let chartLoadToken = 0;
    const loadCountryChart = async (force = false) => {
      const row = document.getElementById('sp-chart');
      if (!row) return;
      const port = state.serverPort || 38472;
      const country = localStorage.getItem('ailu_chart_country') || 'ua';
      const lbl = document.getElementById('sp-chart-country-label');
      if (lbl) lbl.textContent = getCountryLabel(country);
      const cacheKey = 'home_chart_v3_' + country;
      const cached = !force && window.HomeCache && window.HomeCache.get(cacheKey, 6 * 3600 * 1000);
      if (cached && Array.isArray(cached) && cached.length > 0) {
        currentTopChartTracks = cached;
        row._lastHomeSig = '';
        renderTrendingCards(row, cached);
        upgradeSpRowCards(row);
        return;
      }
      const myToken = ++chartLoadToken;
      row._lastHomeSig = '';
      row.innerHTML = '<div class="m3-spinner-container" style="margin: 24px auto; grid-column: 1 / -1;"><svg class="m3-circular-progress" viewBox="0 0 48 48"><circle class="m3-spinner-track" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle><circle class="m3-spinner-head" cx="24" cy="24" r="18" fill="none" stroke-width="4"></circle></svg></div>';
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/top-chart?country=${encodeURIComponent(country)}`, {
          signal: AbortSignal.timeout(12000)
        }).then(r => r.json());
        if (myToken !== chartLoadToken) return;
        if (res && res.success && Array.isArray(res.tracks) && res.tracks.length > 0) {
          currentTopChartTracks = res.tracks;
          if (window.HomeCache) window.HomeCache.set(cacheKey, res.tracks);
          row._lastHomeSig = '';
          renderTrendingCards(row, res.tracks);
          upgradeSpRowCards(row);
          if (currentHomeCategoryType === 'sp-chart-sec') {
            openSpHomeCategory('sp-chart-sec');
          }
          return;
        }
        throw new Error('Empty chart');
      } catch (_) {
        if (myToken !== chartLoadToken) return;
        row.innerHTML = '<div class="my-wave-retry-container" style="display:flex;align-items:center;gap:10px;padding:16px 4px;color:var(--md-sys-color-on-surface-variant);font-size:13px;"><span>Could not load chart</span><button type="button" class="btn-outline-pill" id="btn-retry-top-chart" style="height:30px;padding:0 12px;font-size:12px;">Retry</button></div>';
        row.querySelector('#btn-retry-top-chart')?.addEventListener('click', () => loadCountryChart(true));
      }
    };

    const setupSpHomeEnhancements = () => {
      const spHome = document.getElementById('sp-home');
      if (!spHome) return;
      let chartSec = document.getElementById('sp-chart-sec');
      if (!chartSec) {
        const trendSec = document.getElementById('sp-trend-sec');
        chartSec = document.createElement('section');
        chartSec.className = 'sp-section';
        chartSec.id = 'sp-chart-sec';
        const curCode = localStorage.getItem('ailu_chart_country') || 'ua';
        chartSec.innerHTML = `
          <div class="sp-sec-head sp-sec-clickable">
            <h2>
              <svg class="sp-ico" viewBox="0 0 24 24"><path d="M3 17h3v4H3v-4zm6-7h3v11H9V10zm6-6h3v17h-3V4zm6 9h3v8h-3v-8z"/></svg>
              <span data-i18n>${escapeHtml(t('Top chart'))}</span>
              <span>—</span>
              <span class="sp-chart-country-wrap" id="sp-chart-country-dropdown">
                <button type="button" class="sp-chart-country-btn" id="btn-sp-chart-country">
                  <span id="sp-chart-country-label" data-i18n-fixed="true">${escapeHtml(getCountryLabel(curCode))}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                <div class="m3-dropdown-menu sp-chart-country-menu" id="sp-chart-country-menu"></div>
              </span>
            </h2>
            <button type="button" class="artist-section-arrow-btn sp-sec-open-btn" aria-label="Show all">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
          <div class="sp-row" id="sp-chart"></div>
        `;
        if (trendSec && trendSec.nextSibling) spHome.insertBefore(chartSec, trendSec.nextSibling);
        else spHome.appendChild(chartSec);

        const wrap = chartSec.querySelector('#sp-chart-country-dropdown');
        const btn = chartSec.querySelector('#btn-sp-chart-country');
        const menu = chartSec.querySelector('#sp-chart-country-menu');
        const rebuild = () => {
          const activeCode = localStorage.getItem('ailu_chart_country') || 'ua';
          menu.innerHTML = '';
          CHART_COUNTRIES.forEach(c => {
            const opt = document.createElement('button');
            opt.type = 'button';
            opt.className = 'm3-dropdown-option' + (c.code === activeCode ? ' selected' : '');
            opt.setAttribute('data-i18n-fixed', 'true');
            opt.textContent = getCountryLabel(c.code);
            opt.addEventListener('click', (ev) => {
              ev.stopPropagation();
              localStorage.setItem('ailu_chart_country', c.code);
              wrap.classList.remove('open');
              loadCountryChart(true);
            });
            menu.appendChild(opt);
          });
        };
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          rebuild();
          wrap.classList.toggle('open');
        });
        document.addEventListener('click', (ev) => {
          if (!wrap.contains(ev.target)) wrap.classList.remove('open');
        });
        setTimeout(() => loadCountryChart(false), 300);
      }

      spHome.querySelectorAll('.sp-section').forEach(sec => {
        const oldArrows = sec.querySelector('.sp-sec-nav-arrows');
        if (oldArrows) oldArrows.remove();

        let head = sec.querySelector('.sp-sec-head');
        const h2 = sec.querySelector(':scope > h2');
        if (!head && h2) {
          head = document.createElement('div');
          head.className = 'sp-sec-head';
          sec.insertBefore(head, h2);
          head.appendChild(h2);
        }
        if (head && !head.querySelector('.sp-sec-open-btn')) {
          head.classList.add('sp-sec-clickable');
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'artist-section-arrow-btn sp-sec-open-btn';
          openBtn.setAttribute('aria-label', 'Show all');
          openBtn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';
          head.appendChild(openBtn);
        }
        if (head && !head._boundOpenCat) {
          head._boundOpenCat = true;
          head.addEventListener('click', (e) => {
            if (e.target.closest('#sp-chart-country-dropdown') || e.target.closest('#btn-regen-mixes')) return;
            openSpHomeCategory(sec.id);
          });
        }
      });

      upgradeSpRowCards(document.getElementById('sp-trend'));
      upgradeSpRowCards(document.getElementById('sp-chart'));

      const spArtists = document.getElementById('sp-artists');
      if (spArtists) {
        if (typeof bindHorizontalWheel === 'function') bindHorizontalWheel(spArtists);
        spArtists.querySelectorAll('.fav-artist-card').forEach(card => {
          const img = card.querySelector('.fav-artist-img');
          const nameEl = card.querySelector('.fav-artist-name');
          const artistName = nameEl ? nameEl.textContent.trim() : '';
          if (img && artistName && (!img.src || /i\.ytimg\.com\/vi\/|data:image\/svg/i.test(img.src))) {
            if (!card._fetchingRealAvatar) {
              card._fetchingRealAvatar = true;
              fetchFavArtistMeta({ name: artistName }, card);
            }
          }
        });
      }
    };

    const spHomeEl = document.getElementById('sp-home');
    let spHomeObs = null;
    let spHomeRaf = 0;
    const runGuardedSpHomeEnhancements = () => {
      if (spHomeObs) spHomeObs.disconnect();
      try {
        setupSpHomeEnhancements();
        if (spHomeObs) spHomeObs.takeRecords();
      } finally {
        if (spHomeObs && spHomeEl) {
          spHomeObs.observe(spHomeEl, { childList: true, subtree: true });
        }
      }
    };
    setupSpHomeEnhancements();
    if (spHomeEl) {
      spHomeObs = new MutationObserver(() => {
        if (spHomeRaf) return;
        spHomeRaf = requestAnimationFrame(() => {
          spHomeRaf = 0;
          runGuardedSpHomeEnhancements();
        });
      });
      spHomeObs.observe(spHomeEl, { childList: true, subtree: true });
    }
  })();

  emitPluginEvent('ready');

  const runDeferredStartup = () => {
    if (runDeferredStartup._ran) return;
    runDeferredStartup._ran = true;
    loadPlugins();
    fetchPersonalVibe();
    loadCustomThemes();
    checkToolsStatus(false);
  };
  if (window.__ailuSplashDone) setTimeout(runDeferredStartup, 50);
  else {
    window.addEventListener('ailu-splash-done', () => setTimeout(runDeferredStartup, 40), { once: true });
    setTimeout(runDeferredStartup, 1000);
  }

  requestAnimationFrame(() => {
    document.body.classList.remove('app-skeleton-boot');
    dismissBootSkeleton();
    window.__ailuSplashDone = true;
    window.dispatchEvent(new CustomEvent('ailu-splash-done'));
  });
