// Lottie Engine Loader & About Support Duck Animation
(() => {
  let aboutSupportLottieAnim = null;
  let aboutSupportObserver = null;
  let aboutSupportPollInterval = null;

  function ensureAboutSupportStyles() {}
  

  function getLottieLibrary() {
    if (window.lottie) return Promise.resolve(window.lottie);
    if (window.bodymovin) return Promise.resolve(window.bodymovin);
    if (lottieLibPromise) return lottieLibPromise;

    lottieLibPromise = new Promise(async (resolve) => {
      try {
        const cached = localStorage.getItem('ailu_lottie_lib_cache');
        if (cached && cached.length > 1000) {
          const s = document.createElement('script');
          s.textContent = cached;
          document.head.appendChild(s);
          if (window.lottie || window.bodymovin) {
            resolve(window.lottie || window.bodymovin);
            return;
          }
        }
      } catch (_) {}

      const localSources = ['../../assets/lottie.min.js', 'assets/lottie.min.js'];
      for (const src of localSources) {
        try {
          const ok = await new Promise((resOk) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = () => resOk(true);
            s.onerror = () => { s.remove(); resOk(false); };
            document.head.appendChild(s);
          });
          if (ok && (window.lottie || window.bodymovin)) {
            resolve(window.lottie || window.bodymovin);
            return;
          }
        } catch (_) {}
      }

      const cdnSources = [
        'https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie.min.js',
        'https://cdn.jsdelivr.net/npm/lottie-web@5.12.2/build/player/lottie.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie_light.min.js'
      ];
      for (const cdnUrl of cdnSources) {
        try {
          const res = await fetch(cdnUrl, { cache: 'force-cache' });
          if (res.ok) {
            const code = await res.text();
            if (code && code.length > 1000) {
              const s = document.createElement('script');
              s.textContent = code;
              document.head.appendChild(s);
              try { localStorage.setItem('ailu_lottie_lib_cache', code); } catch (_) {}
              if (window.lottie || window.bodymovin) {
                resolve(window.lottie || window.bodymovin);
                return;
              }
            }
          }
        } catch (_) {}
      }

      for (const cdnUrl of cdnSources) {
        try {
          const ok = await new Promise((resOk) => {
            const s = document.createElement('script');
            s.src = cdnUrl;
            s.onload = () => resOk(true);
            s.onerror = () => { s.remove(); resOk(false); };
            document.head.appendChild(s);
          });
          if (ok && (window.lottie || window.bodymovin)) {
            resolve(window.lottie || window.bodymovin);
            return;
          }
        } catch (_) {}
      }

      resolve(window.lottie || window.bodymovin || null);
    });

    return lottieLibPromise;
  }

  try { setTimeout(() => getLottieLibrary().catch(() => {}), 100); } catch (_) {}

  async function loadDuckData() {
    if (cachedDuckData) return cachedDuckData;
    if (duckFetchPromise) return duckFetchPromise;

    duckFetchPromise = (async () => {
      const candidatePaths = [
        new URL('../../assets/duck.json', window.location.href).href,
        '../../assets/duck.json',
        '../assets/duck.json',
        './assets/duck.json',
        'assets/duck.json',
        '/assets/duck.json'
      ];

      for (const p of candidatePaths) {
        try {
          const resp = await fetch(p);
          if (resp.ok || (resp.status === 0 && resp.type !== 'error')) {
            const txt = await resp.text();
            if (txt && txt.trim().startsWith('{')) {
              const parsed = JSON.parse(txt);
              if (parsed && (parsed.v || parsed.layers || parsed.op)) {
                cachedDuckData = parsed;
                return cachedDuckData;
              }
            }
          }
        } catch (_) {}

        try {
          const xhrResult = await new Promise((resXhr) => {
            const xhr = new XMLHttpRequest();
            xhr.open('GET', p, true);
            xhr.onload = () => {
              if ((xhr.status === 200 || xhr.status === 0) && xhr.responseText && xhr.responseText.trim().startsWith('{')) {
                try {
                  const parsed = JSON.parse(xhr.responseText);
                  if (parsed && (parsed.v || parsed.layers || parsed.op)) {
                    resXhr(parsed);
                    return;
                  }
                } catch (_) {}
              }
              resXhr(null);
            };
            xhr.onerror = () => resXhr(null);
            xhr.send();
          });
          if (xhrResult) {
            cachedDuckData = xhrResult;
            return cachedDuckData;
          }
        } catch (_) {}
      }
      return null;
    })();

    const res = await duckFetchPromise;
    duckFetchPromise = null;
    return res;
  }

  function isAboutTabActive() {
    const sec = document.getElementById('settings-section-about');
    if (!sec) return false;
    if (sec.classList.contains('cat-hidden') || sec.style.display === 'none') return false;
    const viewSettings = document.getElementById('view-settings');
    if (viewSettings && !viewSettings.classList.contains('active')) return false;
    return true;
  }

  function updateAboutSupportLottieState(isAboutActive) {
    if (!aboutSupportLottieAnim) return;
    const active = typeof isAboutActive === 'boolean' ? isAboutActive : isAboutTabActive();
    if (active && !document.hidden) {
      aboutSupportLottieAnim.play();
    } else {
      aboutSupportLottieAnim.pause();
    }
  }

  async function initAboutSupportLottie() {
    const wrap = document.getElementById('support-me-lottie-wrap');
    if (!wrap) return;
    if (aboutSupportLottieAnim) {
      updateAboutSupportLottieState(isAboutTabActive());
      return;
    }

    const [lottie, duckData] = await Promise.all([
      getLottieLibrary(),
      loadDuckData()
    ]);

    if (!lottie || !duckData) {
      if (!duckData && !aboutSupportPollInterval) {
        aboutSupportPollInterval = setInterval(async () => {
          if (!isAboutTabActive()) return;
          const data = await loadDuckData();
          if (data) {
            clearInterval(aboutSupportPollInterval);
            aboutSupportPollInterval = null;
            initAboutSupportLottie();
          }
        }, 2500);
      }
      return;
    }

    if (aboutSupportPollInterval) {
      clearInterval(aboutSupportPollInterval);
      aboutSupportPollInterval = null;
    }

    wrap.innerHTML = '';

    try {
      if (typeof lottie.setSubframe === 'function') {
        lottie.setSubframe(true);
      }
      aboutSupportLottieAnim = lottie.loadAnimation({
        container: wrap,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData: duckData,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
          progressiveLoad: false,
          hideOnTransparent: true,
          className: 'support-duck-lottie-svg'
        }
      });

      aboutSupportLottieAnim.setSpeed(1.0);

      if (!aboutSupportObserver) {
        aboutSupportObserver = new IntersectionObserver((entries) => {
          entries.forEach(entry => {
            if (!aboutSupportLottieAnim) return;
            if (entry.isIntersecting && !document.hidden && isAboutTabActive()) {
              aboutSupportLottieAnim.play();
            } else {
              aboutSupportLottieAnim.pause();
            }
          });
        }, { threshold: 0.05 });
        aboutSupportObserver.observe(wrap);
      }

      updateAboutSupportLottieState(isAboutTabActive());
    } catch (err) {
      console.warn('[Ailu] Failed to load duck lottie animation:', err);
    }
  }


  window.getLottieLibrary = getLottieLibrary;
  window.updateAboutSupportLottieState = updateAboutSupportLottieState;
  window.initAboutSupportLottie = initAboutSupportLottie;
})();
