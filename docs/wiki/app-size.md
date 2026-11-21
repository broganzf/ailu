# App Size & Packaging Optimization

**Date:** 2026-11-20
**Baseline Commit:** `bded265`
**Scope:** Wave 1A — `electron-builder` packaging configuration and dependency cleanup in `package.json`.

## Summary of Changes

All Wave 1A changes were made in `package.json`:

1. **Strip unused Electron locale `.pak` files (`electronLanguages`)**
   - Checked `src/renderer/core/i18n-dict.js` and `src/renderer/features/i18n/i18n.js`: Ailu's built-in UI supports English (`en`, default), Russian (`ru`), and Ukrainian (`uk`).
   - Added `"electronLanguages": ["en-US", "ru", "uk"]` to `build`.
   - **Measured savings:** `node_modules/electron/dist/locales/` contains 55 `.pak` files totaling **46 MB** unpacked. Keeping only `en-US.pak` (544 KB), `ru.pak` (1.1 MB), and `uk.pak` (1.1 MB) retains ~2.7 MB and strips 52 unused locales (**~43.3 MB unpacked**).

2. **Enable maximum installer/archive compression**
   - Added `"compression": "maximum"` to `build` (previously defaulted to `"normal"`).
   - **Estimated savings:** ~10–15% smaller distributed installer/archive artifacts (NSIS, AppImage, DMG, ZIP).

3. **Exclude duplicate raw renderer sources from `app.asar`**
   - Added `"!src/renderer/styles/**/*"`, `"!src/renderer/styles.css"`, and `"!src/renderer/main.js"` to `build.files` (the renderer loads the bundled `src/renderer/styles.bundle.css` and `src/renderer/app.bundle.js` produced by `scripts/build-renderer.js`).
   - **Measured savings:** **800 KB** unpacked (`src/renderer/styles/` 784 KB + `src/renderer/styles.css` 4 KB + `src/renderer/main.js` 12 KB).

4. **Remove `cfonts` from `dependencies`**
   - Removed `"cfonts": "^3.3.1"` from `dependencies`.
   - Verified `src/main/cli.js` wraps `require('cfonts')` in a `try/catch` and cleanly falls back to ANSI-colored centered terminal output when `cfonts` is absent.
   - **Measured savings:** **508 KB** unpacked (`node_modules/cfonts`) excluded from `app.asar` on next `npm install` / clean CI build. *(Note: `package-lock.json` was not regenerated locally to avoid network/lockfile churn; run `npm install` or `npm prune` in CI/release.)*

## Verification

- `npm run build`: Passed (`app.bundle.js` 1.30 MB, `styles.bundle.css` 552.0 KB).
- `npm run lint`: Passed with 0 warnings and 0 errors (`check-css` verified 44 CSS files).

## Remaining Wave 2 Opportunities

1. **Material Symbols font subsetting (~12.5 MB -> <500 KB)**
   - `assets/fonts/` ships three full Material Symbols variable fonts: `material-symbols-outlined.woff2` (4.0 MB), `material-symbols-rounded.woff2` (5.4 MB), and `material-symbols-sharp.woff2` (3.5 MB) — **12.9 MB** total.
   - **Environment check:** `fontTools` (`pyftsubset`) is not installed in the active Python environment (`ModuleNotFoundError: No module named 'fontTools'`). Once `fonttools` + `brotli` are installed, extract all icon ligature names referenced in HTML/JS/CSS and subset the three `.woff2` files (or consolidate to a single style if unused).

2. **Monaco Editor (~5 MB)**
   - Lazy-load or strip unused language workers/themes from the bundled Monaco distribution if only CSS/JSON/JS editing is needed.

3. **Lottie / HLS.js vendor bundles**
   - Audit `vendor/` for unused player/animation features or switch to lighter builds (e.g., `lottie_light` / `hls.light.min.js`).

4. **HTML minification**
   - Minify `src/renderer/index.html` and secondary HTML entrypoints during `scripts/build-renderer.js` to trim whitespace and comments.

---

## Wave 2C — Vendor & Asset Trimming

**Date:** 2026-11-20
**Scope:** Replace bundled Monaco Editor with a native `<textarea>` CSS editor, remove `vendor/monaco/`, and delete verified-unreferenced files in `assets/`.

### Summary of Changes

1. **Replace bundled Monaco Editor (`vendor/monaco/`)**
   - Replaced the Monaco AMD loader, worker blob, and theme setup in `src/renderer/features/settings/css-and-audio-editor-ui.js` with a lightweight native `<textarea>` CSS editor (`createNativeCssEditor`) featuring monospace styling, theme-aware colors, `Tab` / `Shift+Tab` indentation (preserving native undo/redo), debounced live apply/save to `localStorage` (`ailu_custom_css`), and full `getValue` / `setValue` / `focus` / `layout` compatibility with `proxy-and-themes.js` reset/restore actions.
   - Deleted `vendor/monaco/` (and empty `vendor/` directory) and removed `"vendor/**/*"` from `package.json` `build.files`.
   - **Measured savings:** **5,201,878 bytes** (**4.96 MiB** / **5,080.0 KB** unpacked).

2. **Delete verified-unreferenced assets (`assets/`)**
   - Confirmed zero references across `src/`, `assets/`, `scripts/`, `package.json`, `flake.nix`, `README.md`, and `test/` before deleting:
     - `assets/icon-512x512.png` — 48,345 bytes (47.2 KB)
     - `assets/spotify-to-ailu.png` — 33,854 bytes (33.1 KB)
     - `assets/deezer-icon.png` — 23,965 bytes (23.4 KB)
     - `assets/05-hyperspace.svg` — 11,952 bytes (11.7 KB)
     - `assets/heartm.png` — 1,868 bytes (1.8 KB)
   - **Measured savings:** **119,984 bytes** (**117.2 KB** unpacked).

3. **Total Wave 2C Unpacked Savings**
   - **5,321,862 bytes** (**5.08 MiB** / **5,197.1 KB** / **5.32 MB**).

### Verification

- `npm run build`: Passed (`app.bundle.js` 1.30 MB, `styles.bundle.css` 552.0 KB).
- `eslint --max-warnings=0 src/renderer/features/settings/css-and-audio-editor-ui.js`: Passed with 0 warnings and 0 errors (`check-css` verified).
- `npm test`: 166/169 passed, 0 failed (3 unrelated cancellations in `test/cold-start-pipeline.test.js`).

---

## Wave 4B — Material Symbols Font Subsetting

**Date:** 2026-11-21
**Scope:** Subset all three bundled Material Symbols variable WOFF2 fonts in `assets/fonts/` to the exact set of ligature/icon names referenced across `src/`.

### Summary of Changes

1. **Exhaustive Icon Audit (`src/`)**
   - Scanned all HTML, JS, and CSS sources (`src/renderer/index.html`, `src/renderer/features/theme/appearance.js` `MATERIAL_SYMBOL_NAMES`, `src/renderer/features/shell/sidebar-and-offline.js`, and all stylesheets).
   - Identified **20** unique Material Symbols ligature names:
     `add`, `album`, `close`, `discover_tune`, `dock_to_left`, `dock_to_right`, `edit`, `favorite`, `folder`, `history`, `library_music`, `lyrics`, `more_horiz`, `playlist_add`, `queue_music`, `search`, `settings`, `share`, `sort`, `tune`.

2. **Variable WOFF2 Subsetting (Google Fonts CSS2 API)**
   - Fetched subsetted variable WOFF2 builds (`opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200`) for all three styles using `icon_names=<sorted_20_icons>`:
     - `assets/fonts/material-symbols-outlined.woff2`: **4,001,808 B** (3.82 MiB) -> **20,892 B** (20.40 KiB) — saved **3,980,916 B**
     - `assets/fonts/material-symbols-rounded.woff2`: **5,402,952 B** (5.15 MiB) -> **26,156 B** (25.54 KiB) — saved **5,376,796 B**
     - `assets/fonts/material-symbols-sharp.woff2`: **3,540,764 B** (3.38 MiB) -> **18,756 B** (18.32 KiB) — saved **3,522,008 B**
   - **Total Wave 4B Savings:** **12,945,524 B** (12.35 MiB) -> **65,804 B** (64.26 KiB) — saved **12,879,720 B** (**12.28 MiB** / **99.49%** reduction).

### Verification

- Verified all three `.woff2` files start with valid WOFF2 magic bytes (`wOF2`) and are non-empty.
- `git diff --stat` confirms only `assets/fonts/material-symbols-*.woff2` and `docs/wiki/app-size.md` were modified.
