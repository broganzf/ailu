# Boot Time & UI Responsiveness Optimization (Wave 1C)

- **Date:** 2026-11-20
- **Baseline Commit:** `bded265`
- **Scope:** Main-process startup deferral, global search typing debounce, icon-pack boot sweep optimization, and virtual scroll geometry caching.

## Summary of Changes

### 1. Defer Main-Process Startup Until After `ready-to-show` (`src/main/main.js`)
- Previously, `setTimeout(runDeferredMainStartup, 150)` fired unconditionally 150 ms after `createWindow()`, competing with renderer HTML/JS parsing and first paint.
- Added an idempotent `scheduleDeferredMainStartup(delayMs)` wrapper and a single-execution guard (`deferredMainStartupRan`) around `runDeferredMainStartup()`.
- Triggered `scheduleDeferredMainStartup(250)` inside `mainWindow.once('ready-to-show', ...)` so non-critical subsystems (tray, Discord RPC, cookie export, launcher refresh, updater, global shortcuts) initialize after the window is painted.
- Kept a `3000 ms` safety fallback timer after `createWindow()` in case the window starts hidden/minimized or Wayland delays `ready-to-show`.

### 2. Debounce Global Search Omnibox Typing (`src/renderer/features/search/search.js`)
- Previously, every `input` event on the global search bar scheduled an immediate `requestAnimationFrame` render, running `searchUserLibrary()` and rebuilding the omnibox DOM on every keystroke (`globalSearchTyping` p95 = `226.4 ms`).
- Added a `90 ms` debounce (`scheduleDebouncedInputRender`) for non-empty `input` events while keeping empty-input clears, `focus`, and `click` renders immediate.
- Ensured `hide()` cancels any pending debounced render or RAF callback so closing the omnibox cannot be overridden by a stale timer.

### 3. Optimize `applyIconPack()` on Initial Boot (`src/renderer/features/theme/appearance.js`)
- Previously, `theme/appearance` `init()` spent `186.2 ms` on boot due to `applyIconPack()` running full-document `querySelectorAll` sweeps (`.material-symbols-*`, `#sidebar .nav-indicator`, `#sidebar .nav-item`) and inline style mutations across 6,200+ elements.
- Tracked applied icon-pack state (`_appliedIconPackState`) to short-circuit no-op re-applications.
- On initial boot with the default `'material'` pack (`msFill === '0'`, `msWght === '400'`), skipped redundant `#sidebar` cleanup sweeps, `deduplicateSidebarNavIcons()`, and the full-document `.material-symbols-*` class/style sweep because static HTML icons already carry `.material-symbols-outlined` and inherit CSS variables.
- Preserved full icon-pack switching behavior and minimized classList mutations when switching packs.

### 4. Eliminate Virtual Scroll Layout Thrashing (`src/renderer/features/library/track-rows.js`)
- Previously, `renderTracks()` called `scrollParent.getBoundingClientRect()` and `container.getBoundingClientRect()` lazily inside `renderWindow()` right after mutating `spacer.style.height`, forcing synchronous layouts during `scrollLiked1000` (`23.1 FPS`, `1028.78 ms` layout+style time).
- Replaced `getBoundingClientRect()` in the scroll hot path with `computeOffsetTopInScroller()` (walking `offsetParent` / `offsetTop`) inside a batched `measureVirtualGeometry()` helper that performs all layout reads before any style writes.
- Pre-measured geometry on the frame following mount and invalidated cached metrics via `ResizeObserver` on `scrollParent` (plus `window` `resize`), disconnecting the observer cleanly on re-render.

## Remaining Wave 2 Items

- **`shell/navigation` Init Optimization:** Audit and defer non-critical DOM queries and listener setup during `shell/navigation` initialization on boot.
- **`index.html` Splitting / Minification:** Reduce initial HTML parse and DOM size (6,200+ elements) by lazy-mounting hidden modals/views and minifying static markup.
- **`backgroundThrottling` Audit:** Review `BrowserWindow` `backgroundThrottling` behavior across playback, minimized, and hidden states to balance idle CPU/power usage against uninterrupted audio playback.


---

# Boot Time & Renderer Responsiveness Optimization (Wave 2A)

- **Date:** 2026-11-20
- **Scope:** Aggressive feature init deferral (`main.js`), forced-layout elimination in `shell/navigation.js` and `shell/sidebar-and-offline.js`, and CSS containment / `content-visibility` for hidden views and off-screen shelves.

## Summary of Changes

### 1. Slashed `CRITICAL_FEATURE_ENTRIES` (`src/renderer/main.js`)
- Reduced `CRITICAL_FEATURE_ENTRIES` from 35 to 19 features by moving 16 non-boot-critical features (`playback/visualizer-and-clock`, `playback/now-playing-panel`, `playback/track-metadata-and-lastfm`, `playback/autoplay`, `audio-fx/presets`, `audio-fx/equalizer`, `library/albums`, `library/artists`, `library/history`, `library/queue`, `library/context-menu`, `settings/proxy-and-themes`, `settings/keyboard-shortcuts`, `settings/preferences`, `shell/account-and-menu`, `shell/modals`) into `DEFERRED_FEATURE_ENTRIES`.
- All features still execute `register()` synchronously to preserve `app.fn.*` / event-bus contracts, while deferred `init()` calls run right after `dismissBootSkeleton()` via `requestAnimationFrame` + `requestIdleCallback`.

### 2. Eliminated Boot Forced Layouts in Shell Init (`src/renderer/features/shell/navigation.js`, `src/renderer/features/shell/sidebar-and-offline.js`)
- **`navigation.js`:** Coalesced non-animated `updateNavIndicator(false)` calls (boot, `resize`, `document.fonts.ready`, `ResizeObserver`) into a single `requestAnimationFrame` (`_navIndicatorRafId`) so `offsetTop`/`offsetHeight` reads never trigger synchronous layout right after DOM mutations. Skipped `Element.getAnimations()` style-recalc sweeps in `setPlayPauseState()` when `animate === false` (initial boot).
- **`sidebar-and-offline.js`:** Deferred non-first-paint initializers (`initSidebarOrderCustomizer`, `initLyricsCallout`, `syncOnboardingCallouts`, `initLyricsWarningsSetting`, `initSearchFilterChips`, `initSearchHistory`, `initQueuePanel`, `initMouseNavInterceptor`, and restored-track `loadSyncedLyrics`) into `runPostPaintShellInit` (`requestIdleCallback`).

### 3. CSS Containment & `content-visibility` (`src/renderer/styles/overrides/search-v2-and-artist-overrides.css`)
- Applied `content-visibility: hidden; contain: layout style paint;` to `.view-section:not(.active)`, `.modal-overlay.hidden`, and `.modal-backdrop.hidden` so Chromium skips layout/style/paint on inactive views and hidden modals.
- Added `contain: layout style;` to `.view-section.active` and `content-visibility: auto; contain-intrinsic-size: auto 320px;` to `.sp-section` Home shelves while preserving `contain: layout style paint` (without `content-visibility: auto`) on `.track-row` to avoid ScrollAnchor jumps.


---

# DOM & SVG Node Reduction Optimization (Wave 4A)

- **Date:** 2026-11-21
- **Scope:** Build-time inline `<svg>` deduplication in `scripts/build-renderer.js` (`buildHtmlBundle()`).

## Summary of Changes

### 1. Build-Time Inline SVG Sprite Deduplicator (`scripts/build-renderer.js`)
- Analyzed all 269 inline `<svg>` tags in `src/renderer/index.html` and added `deduplicateInlineSvgs(html)` inside `buildHtmlBundle()` (without mutating `src/renderer/index.html`).
- Safely filters out any `<svg>` containing inner `id=` attributes, `<linearGradient>`, `<radialGradient>`, `<clipPath>`, `<mask>`, `<filter>`, `<defs>`, nested `<svg>`, or inline `on*` event handlers to prevent SVG ID collisions or behavioral regressions.
- Groups remaining `<svg>` blocks by normalized inner markup + `viewBox`. Any group appearing `>= 2` times is hoisted once into a hidden `<svg id="ailu-svg-sprite" style="display:none" aria-hidden="true"><defs><symbol id="ailu-sym-N" viewBox="...">...</symbol></defs></svg>` at the top of `<body>`, and each duplicate `<svg>` body is replaced with `<use href="#ailu-sym-N"></use>` while preserving all outer `<svg>` attributes.

## Measured Results

- **`src/renderer/index.bundle.html` size:** `298.4 KB` (`305,562` bytes) -> `289.4 KB` (`-9.0 KB` from SVG deduplication; `350.4 KB -> 289.4 KB`, `-17.4%` vs raw `src/renderer/index.html`).
- **SVG Deduplication:** `47` `<symbol>` definitions hoisted, `174` duplicate `<svg>` instances replaced with `<use>`, **`-86` net SVG child nodes** eliminated at parse time.
- **Verification:** `npm run build` and `npm run lint` (`--max-warnings=0`) both passed with 0 errors and 0 warnings.
