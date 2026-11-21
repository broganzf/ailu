# Performance & Quality Baseline (2026-11-20)

*Recorded: 2026-11-20 | Commit: `bded265ad17769f87c0c5515fdb9ccd56d5b6f01` (`bded265`) | Node: `v22.14.0` | Benchmark artifact: [`benchmarks/cos-baseline.json`](../../benchmarks/cos-baseline.json)*

## Verification Status (2026-11-20, commit `bded265`)

- **`npm run lint`**: **PASS** (exit code 0; ESLint `--max-warnings=0` + `[check-css] Verified 44 CSS files: OK`).
- **`npm test`**: **166 pass, 0 fail, 3 cancelled** (exit code 1; duration `4577.7 ms`).
  - Cancelled tests (all in `test/cold-start-pipeline.test.js` with `'Promise resolution is still pending but the event loop has already resolved'`):
    - Line 294: `cold-start: getYtVisitorData caps cold wait at ~100ms when sw.js_data stalls and SoundCloud client_id starts pre-warmed`
    - Line 320: `cold-start: handleStreamInfo enforces prefetch=1 token bucket, skips disk/yt-dlp on prefetch, and strips youtube.com/results pseudo-URLs`
    - Line 443: `cold-start: ShadowIdHydrator stamps saved resolvedYtId in 0ms and resolves uncached Deezer/Genius tracks in background`
- **`npm run bench -- --runs 3 --out benchmarks/cos-baseline.json`**: **PASS** (exit code 0; 3 Electron runs on `DISPLAY=:0` with isolated fixture profile: `985.9 KB storage.json`, 1,000 liked tracks, 20 playlists).

## Asset & Directory Sizes (2026-11-20, commit `bded265`)

| Asset / Directory | Size |
| --- | --- |
| `src/renderer/app.bundle.js` | `1328 KB` (`1.30 MB`) |
| `src/renderer/styles.bundle.css` | `552 KB` (`552.0 KB`, 43 CSS files bundled) |
| `src/renderer/index.html` | `350.4 KB` |
| `src/renderer/` (total) | `8.7 MB` |
| `assets/` (total) | `15 MB` |
| `vendor/` (total) | `5.0 MB` |

## Benchmark Metrics (`benchmarks/cos-baseline.json`, 2026-11-20, commit `bded265`)

### Backend Microbenchmarks

| Metric | Value |
| --- | --- |
| Server: cold `require()` | `69.99 ms` |
| Server: `startServer()` bind | `17.22 ms` |
| Server: 20x `saveTrackSource` | `2.53 ms` |

### Boot & Memory (3-run p50)

| Metric | Value |
| --- | --- |
| Boot: Wall to Interactive p50 | `5248.78 ms` |
| Boot: Main `readyToShow` p50 | `1712.25 ms` |
| Boot: Main `serverReady` p50 | `512.71 ms` |
| Boot: Renderer FCP p50 | `1600 ms` |
| Boot: Renderer `DOMContentLoaded` p50 | `3039.2 ms` |
| Boot: Renderer `initTotal` p50 | `1116.4 ms` |
| Boot: Skeleton Dismissed p50 | `3023.5 ms` |
| Boot: Initial DOM Elements | `6201` |
| Boot: Initial CDP Nodes | `16546` |
| Boot: CSS Rules Count | `3354` |
| Boot: JS Heap Used | `11.52 MB` |
| Boot: Total App Memory | `882.67 MB` |
| Loaded Fonts at Boot | `Material Symbols Outlined`, `SF Pro Display` |

### Interaction Suite (Run #3)

| Metric | Value |
| --- | --- |
| Switch Liked 1000 wall | `169.57 ms` |
| Liked 1000 DOM rows | `26` |
| Scroll 1000 FPS | `23.1` |
| Scroll 1000 frame p95 | `85 ms` |
| Scroll 1000 layout+style | `1028.78 ms` |
| Liked filter typing p95 | `24.2 ms` |
| Bulk SelectAll 1000 | `363.08 ms` |
| Hover+CtxMenu wall | `149.73 ms` |
| Switch Playlist 1000 wall | `223.08 ms` |
| 4-View Switch Cycle wall | `575.93 ms` |
| Global Search typing p95 | `226.4 ms` |
| Settings Modal Cycle wall | `774.21 ms` |
| Sidebar Tabs wall | `70.88 ms` |

### Top Slowest Feature `init()`s (Run #1, 2026-11-20, commit `bded265`)

| Feature | Duration |
| --- | --- |
| `shell/navigation` | `340.4 ms` |
| `shell/sidebar-and-offline` | `187.4 ms` |
| `theme/appearance` | `186.2 ms` |
| `lyrics/lyrics` | `82.1 ms` |
| `playback/visualizer-and-clock` | `26.7 ms` |
| `shell/state-and-dom` | `22.6 ms` |
| `[deferred] downloader/downloader-and-trimmer` | `17.7 ms` |
| `i18n/i18n` | `15.1 ms` |
| `settings/proxy-and-themes` | `13 ms` |
| `library/track-rows` | `12.7 ms` |


---

## Wave 1 Comparison (2026-11-20, base `bded265` + Wave 1A/1B/1C)

*Recorded: 2026-11-20 | Base Commit: `bded265` (working tree with Wave 1A + 1B + 1C) | Node: `v22.14.0` | Benchmark artifact: [`benchmarks/cos-wave1.json`](../../benchmarks/cos-wave1.json) vs [`benchmarks/cos-baseline.json`](../../benchmarks/cos-baseline.json)*

- **`npm run build`**: **PASS** (`src/renderer/app.bundle.js` 1.30 MB, `src/renderer/styles.bundle.css` 552.0 KB).
- **`npm run lint`**: **PASS** (exit code 0; ESLint `--max-warnings=0` + `[check-css] Verified 44 CSS files: OK`).

| Metric | Baseline (`bded265`) | Wave 1 (`cos-wave1.json`) | Delta |
| --- | ---: | ---: | ---: |
| Asset: `app.bundle.js` (KB) | `1328` | `1328.5` | `+0.5 (+0.0%)` |
| Asset: `styles.bundle.css` (KB) | `552` | `552` | `0.0 (0.0%)` |
| Asset: `index.html` (KB) | `350.4` | `350.4` | `0.0 (0.0%)` |
| Server: cold `require()` (ms) | `69.99` | `64.44` | `-5.5 (-7.9%)` |
| Server: `startServer()` bind (ms) | `17.22` | `14.09` | `-3.1 (-18.2%)` |
| Server: 20x `saveTrackSource` (ms) | `2.53` | `1.82` | `-0.7 (-28.1%)` |
| Boot: Wall to Interactive p50 (ms) | `5248.78` | `4375.62` | `-873.2 (-16.6%)` |
| Boot: Main `readyToShow` p50 (ms) | `1712.25` | `862.85` | `-849.4 (-49.6%)` |
| Boot: Main `serverReady` p50 (ms) | `512.71` | `515.81` | `+3.1 (+0.6%)` |
| Boot: Renderer FCP p50 (ms) | `1600` | `1308` | `-292.0 (-18.3%)` |
| Boot: Renderer `DOMContentLoaded` p50 (ms) | `3039.2` | `2651.8` | `-387.4 (-12.7%)` |
| Boot: Renderer `initTotal` p50 (ms) | `1116.4` | `975.5` | `-140.9 (-12.6%)` |
| Boot: Skeleton Dismissed p50 (ms) | `3023.5` | `2616.8` | `-406.7 (-13.5%)` |
| Boot: Initial DOM Elements | `6201` | `6328` | `+127.0 (+2.0%)` |
| Boot: Initial CDP Nodes | `16546` | `16321` | `-225.0 (-1.4%)` |
| Boot: CSS Rules Count | `3354` | `3354` | `0.0 (0.0%)` |
| Boot: JS Heap Used (MB) | `11.52` | `14.61` | `+3.1 (+26.8%)` |
| Boot: Total App Memory (MB) | `882.67` | `878.63` | `-4.0 (-0.5%)` |
| Interact: Switch Liked 1000 wall (ms) | `169.57` | `205.1` | `+35.5 (+21.0%)` |
| Interact: Liked 1000 DOM rows | `26` | `26` | `0.0 (0.0%)` |
| Interact: Scroll 1000 FPS | `23.1` | `21.5` | `-1.6 (-6.9%)` |
| Interact: Scroll 1000 frame p95 (ms) | `85` | `76` | `-9.0 (-10.6%)` |
| Interact: Scroll 1000 layout+style (ms) | `1028.78` | `776.35` | `-252.4 (-24.5%)` |
| Interact: Liked filter typing p95 (ms) | `24.2` | `20` | `-4.2 (-17.4%)` |
| Interact: Bulk SelectAll 1000 (ms) | `363.08` | `377.03` | `+13.9 (+3.8%)` |
| Interact: Hover+CtxMenu wall (ms) | `149.73` | `107.65` | `-42.1 (-28.1%)` |
| Interact: Switch Playlist 1000 wall (ms) | `223.08` | `184.12` | `-39.0 (-17.5%)` |
| Interact: 4-View Switch Cycle wall (ms) | `575.93` | `984.37` | `+408.4 (+70.9%)` |
| Interact: Global Search typing p95 (ms) | `226.4` | `164.6` | `-61.8 (-27.3%)` |
| Interact: Settings Modal Cycle wall (ms) | `774.21` | `729.14` | `-45.1 (-5.8%)` |
| Interact: Sidebar Tabs wall (ms) | `70.88` | `47.96` | `-22.9 (-32.3%)` |


---

## Wave 2 Comparison (2026-11-20, base `bded265` + Wave 1 + Wave 2)

*Recorded: 2026-11-20 | Base Commit: `bded265` (working tree with Wave 1 + Wave 2) | Node: `v22.14.0` | Benchmark artifact: [`benchmarks/cos-wave2.json`](../../benchmarks/cos-wave2.json) vs [`benchmarks/cos-baseline.json`](../../benchmarks/cos-baseline.json)*

- **`npm run build`**: **PASS** (`src/renderer/app.bundle.js` 1.30 MB, `src/renderer/styles.bundle.css` 552.2 KB).
- **`npm run lint`**: **PASS** (exit code 0; ESLint `--max-warnings=0` + `[check-css] Verified 44 CSS files: OK`).

| Metric | Baseline (`bded265`) | Wave 1 (`cos-wave1.json`) | Wave 2 (`cos-wave2.json`) | Wave 2 vs Baseline |
| --- | ---: | ---: | ---: | ---: |
| Asset: `app.bundle.js` (KB) | `1328` | `1328.5` | `1330.5` | `+2.5 (+0.2%)` |
| Asset: `styles.bundle.css` (KB) | `552` | `552` | `552.2` | `+0.2 (+0.0%)` |
| Asset: `index.html` (KB) | `350.4` | `350.4` | `350.4` | `0.0 (0.0%)` |
| Server: cold `require()` (ms) | `69.99` | `64.44` | `73.16` | `+3.2 (+4.5%)` |
| Server: `startServer()` bind (ms) | `17.22` | `14.09` | `16.02` | `-1.2 (-7.0%)` |
| Server: 20x `saveTrackSource` (ms) | `2.53` | `1.82` | `1.63` | `-0.9 (-35.6%)` |
| Boot: Wall to Interactive p50 (ms) | `5248.78` | `4375.62` | `3162.52` | `-2086.3 (-39.7%)` |
| Boot: Main `readyToShow` p50 (ms) | `1712.25` | `862.85` | `1123.63` | `-588.6 (-34.4%)` |
| Boot: Main `serverReady` p50 (ms) | `512.71` | `515.81` | `422.12` | `-90.6 (-17.7%)` |
| Boot: Renderer FCP p50 (ms) | `1600` | `1308` | `1156` | `-444.0 (-27.8%)` |
| Boot: Renderer `DOMContentLoaded` p50 (ms) | `3039.2` | `2651.8` | `2250.5` | `-788.7 (-26.0%)` |
| Boot: Renderer `initTotal` p50 (ms) | `1116.4` | `975.5` | `470.6` | `-645.8 (-57.8%)` |
| Boot: Skeleton Dismissed p50 (ms) | `3023.5` | `2616.8` | `2236` | `-787.5 (-26.0%)` |
| Boot: Initial DOM Elements | `6201` | `6328` | `5960` | `-241.0 (-3.9%)` |
| Boot: Initial CDP Nodes | `16546` | `16321` | `16471` | `-75.0 (-0.5%)` |
| Boot: CSS Rules Count | `3354` | `3354` | `3357` | `+3.0 (+0.1%)` |
| Boot: JS Heap Used (MB) | `11.52` | `14.61` | `9.43` | `-2.1 (-18.1%)` |
| Boot: Total App Memory (MB) | `882.67` | `878.63` | `858.82` | `-23.8 (-2.7%)` |
| Interact: Switch Liked 1000 wall (ms) | `169.57` | `205.1` | `188.45` | `+18.9 (+11.1%)` |
| Interact: Liked 1000 DOM rows | `26` | `26` | `26` | `0.0 (0.0%)` |
| Interact: Scroll 1000 FPS | `23.1` | `21.5` | `15.5` | `-7.6 (-32.9%)` |
| Interact: Scroll 1000 frame p95 (ms) | `85` | `76` | `148.7` | `+63.7 (+74.9%)` |
| Interact: Scroll 1000 layout+style (ms) | `1028.78` | `776.35` | `1073.7` | `+44.9 (+4.4%)` |
| Interact: Liked filter typing p95 (ms) | `24.2` | `20` | `40.4` | `+16.2 (+66.9%)` |
| Interact: Bulk SelectAll 1000 (ms) | `363.08` | `377.03` | `348.91` | `-14.2 (-3.9%)` |
| Interact: Hover+CtxMenu wall (ms) | `149.73` | `107.65` | `101.36` | `-48.4 (-32.3%)` |
| Interact: Switch Playlist 1000 wall (ms) | `223.08` | `184.12` | `121.82` | `-101.3 (-45.4%)` |
| Interact: 4-View Switch Cycle wall (ms) | `575.93` | `984.37` | `1032.91` | `+457.0 (+79.3%)` |
| Interact: Global Search typing p95 (ms) | `226.4` | `164.6` | `186.8` | `-39.6 (-17.5%)` |
| Interact: Settings Modal Cycle wall (ms) | `774.21` | `729.14` | `1174.78` | `+400.6 (+51.7%)` |
| Interact: Sidebar Tabs wall (ms) | `70.88` | `47.96` | `14.36` | `-56.5 (-79.7%)` |

### Top Slowest Feature `init()`s (Wave 2, Run #1)

| Feature | Duration |
| --- | ---: |
| `shell/navigation` | `147.1 ms` |
| `[deferred] downloader/downloader-and-trimmer` | `80.2 ms` |
| `lyrics/lyrics` | `74.3 ms` |
| `theme/appearance` | `71.6 ms` |
| `shell/sidebar-and-offline` | `71.1 ms` |
| `[deferred] playback/visualizer-and-clock` | `34.4 ms` |
| `i18n/i18n` | `17.7 ms` |
| `[deferred] settings/proxy-and-themes` | `16.7 ms` |
| `library/track-rows` | `14.7 ms` |
| `[deferred] audio-fx/equalizer` | `10.2 ms` |



---

## Wave 3 Comparison (2026-11-20, base `bded265` + Wave 1 + Wave 2 + Wave 3)

*Recorded: 2026-11-20 | Base Commit: `bded265` (working tree with Wave 1 + Wave 2 + Wave 3) | Node: `v22.14.0` | Benchmark artifact: [`benchmarks/cos-wave3.json`](../../benchmarks/cos-wave3.json) vs [`benchmarks/cos-baseline.json`](../../benchmarks/cos-baseline.json)*

- **`npm run build`**: **PASS** (`src/renderer/app.bundle.js` 1.30 MB, `src/renderer/styles.bundle.css` 552.0 KB, `src/renderer/index.bundle.html` 298.4 KB).
- **`npm run lint`**: **PASS** (exit code 0; ESLint `--max-warnings=0` + `[check-css] Verified 44 CSS files: OK`).
- **Page exceptions**: `0` across all 3 runs.

| Metric | Baseline (`bded265`) | Wave 1 (`cos-wave1.json`) | Wave 2 (`cos-wave2.json`) | Wave 3 (`cos-wave3.json`) | Wave 3 vs Baseline |
| --- | ---: | ---: | ---: | ---: | ---: |
| Asset: `app.bundle.js` (KB) | `1328` | `1328.5` | `1330.5` | `1330.5` | `+2.5 (+0.2%)` |
| Asset: `styles.bundle.css` (KB) | `552` | `552` | `552.2` | `552` | `0.0 (0.0%)` |
| Asset: `index.html` (KB) | `350.4` | `350.4` | `350.4` | `350.4` | `0.0 (0.0%)` |
| Server: cold `require()` (ms) | `69.99` | `64.44` | `73.16` | `57.73` | `-12.3 (-17.5%)` |
| Server: `startServer()` bind (ms) | `17.22` | `14.09` | `16.02` | `13.52` | `-3.7 (-21.5%)` |
| Server: 20x `saveTrackSource` (ms) | `2.53` | `1.82` | `1.63` | `1.79` | `-0.7 (-29.2%)` |
| Boot: Wall to Interactive p50 (ms) | `5248.78` | `4375.62` | `3162.52` | `4251.24` | `-997.5 (-19.0%)` |
| Boot: Main `readyToShow` p50 (ms) | `1712.25` | `862.85` | `1123.63` | `778.72` | `-933.5 (-54.5%)` |
| Boot: Main `serverReady` p50 (ms) | `512.71` | `515.81` | `422.12` | `484.91` | `-27.8 (-5.4%)` |
| Boot: Renderer FCP p50 (ms) | `1600` | `1308` | `1156` | `1012` | `-588.0 (-36.8%)` |
| Boot: Renderer `DOMContentLoaded` p50 (ms) | `3039.2` | `2651.8` | `2250.5` | `2213.2` | `-826.0 (-27.2%)` |
| Boot: Renderer `initTotal` p50 (ms) | `1116.4` | `975.5` | `470.6` | `712.6` | `-403.8 (-36.2%)` |
| Boot: Skeleton Dismissed p50 (ms) | `3023.5` | `2616.8` | `2236` | `2177.9` | `-845.6 (-28.0%)` |
| Boot: Initial DOM Elements | `6201` | `6328` | `5960` | `6099` | `-102.0 (-1.6%)` |
| Boot: Initial CDP Nodes | `16546` | `16321` | `16471` | `16354` | `-192.0 (-1.2%)` |
| Boot: CSS Rules Count | `3354` | `3354` | `3357` | `3354` | `0.0 (0.0%)` |
| Boot: JS Heap Used (MB) | `11.52` | `14.61` | `9.43` | `6.08` | `-5.4 (-47.2%)` |
| Boot: Total App Memory (MB) | `882.67` | `878.63` | `858.82` | `887.15` | `+4.5 (+0.5%)` |
| Interact: Switch Liked 1000 wall (ms) | `169.57` | `205.1` | `188.45` | `347.37` | `+177.8 (+104.9%)` |
| Interact: Liked 1000 DOM rows | `26` | `26` | `26` | `26` | `0.0 (0.0%)` |
| Interact: Scroll 1000 FPS | `23.1` | `21.5` | `15.5` | `18.2` | `-4.9 (-21.2%)` |
| Interact: Scroll 1000 frame p95 (ms) | `85` | `76` | `148.7` | `107.6` | `+22.6 (+26.6%)` |
| Interact: Scroll 1000 layout+style (ms) | `1028.78` | `776.35` | `1073.7` | `1218.94` | `+190.2 (+18.5%)` |
| Interact: Liked filter typing p95 (ms) | `24.2` | `20` | `40.4` | `22.9` | `-1.3 (-5.4%)` |
| Interact: Bulk SelectAll 1000 (ms) | `363.08` | `377.03` | `348.91` | `112.95` | `-250.1 (-68.9%)` |
| Interact: Hover+CtxMenu wall (ms) | `149.73` | `107.65` | `101.36` | `140.78` | `-8.9 (-6.0%)` |
| Interact: Switch Playlist 1000 wall (ms) | `223.08` | `184.12` | `121.82` | `159.58` | `-63.5 (-28.5%)` |
| Interact: 4-View Switch Cycle wall (ms) | `575.93` | `984.37` | `1032.91` | `880.93` | `+305.0 (+53.0%)` |
| Interact: Global Search typing p95 (ms) | `226.4` | `164.6` | `186.8` | `131.5` | `-94.9 (-41.9%)` |
| Interact: Settings Modal Cycle wall (ms) | `774.21` | `729.14` | `1174.78` | `891.25` | `+117.0 (+15.1%)` |
| Interact: Sidebar Tabs wall (ms) | `70.88` | `47.96` | `14.36` | `106.41` | `+35.5 (+50.1%)` |

### Top Slowest Feature `init()`s (Wave 3, Run #1)

| Feature | Duration |
| --- | ---: |
| `shell/navigation` | `237.4 ms` |
| `theme/appearance` | `184.9 ms` |
| `[deferred] downloader/downloader-and-trimmer` | `129.8 ms` |
| `shell/sidebar-and-offline` | `56.8 ms` |
| `lyrics/lyrics` | `53.6 ms` |
| `[deferred] audio-fx/equalizer` | `20.3 ms` |
| `[deferred] playback/visualizer-and-clock` | `16.8 ms` |
| `i18n/i18n` | `14.8 ms` |
| `shell/state-and-dom` | `13.2 ms` |
| `[deferred] settings/proxy-and-themes` | `13.1 ms` |



---

## Wave 4 Comparison (2026-11-21, base `bded265` + Wave 1 + Wave 2 + Wave 3 + Wave 4)

*Recorded: 2026-11-21 | Base Commit: `bded265` (working tree with Wave 1 + Wave 2 + Wave 3 + Wave 4) | Node: `v22.14.0` | Benchmark artifact: [`benchmarks/cos-wave4.json`](../../benchmarks/cos-wave4.json) vs [`benchmarks/cos-baseline.json`](../../benchmarks/cos-baseline.json)*

- **`npm run build`**: **PASS** (`src/renderer/app.bundle.js` 1.30 MB, `src/renderer/styles.bundle.css` 552.0 KB, `src/renderer/index.bundle.html` 289.4 KB; SVG sprite: 47 symbols, 174 instances, -86 child nodes).
- **`npm run lint`**: **PASS** (exit code 0; ESLint `--max-warnings=0` + `[check-css] Verified 44 CSS files: OK`).
- **`npm run check:budget`**: **PASS** (all 8 size & packaging budget checks within budget).
- **Page exceptions**: `0` across all 3 runs.

| Metric | Baseline (`bded265`) | Wave 1 (`cos-wave1.json`) | Wave 2 (`cos-wave2.json`) | Wave 3 (`cos-wave3.json`) | Wave 4 (`cos-wave4.json`) | Wave 4 vs Baseline |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Asset: `app.bundle.js` (KB) | `1328` | `1328.5` | `1330.5` | `1330.5` | `1330.5` | `+2.5 (+0.2%)` |
| Asset: `styles.bundle.css` (KB) | `552` | `552` | `552.2` | `552` | `552` | `0.0 (0.0%)` |
| Asset: `index.html` (KB) | `350.4` | `350.4` | `350.4` | `350.4` | `350.4` | `0.0 (0.0%)` |
| Server: cold `require()` (ms) | `69.99` | `64.44` | `73.16` | `57.73` | `183.61` | `+113.6 (+162.3%)` |
| Server: `startServer()` bind (ms) | `17.22` | `14.09` | `16.02` | `13.52` | `22.06` | `+4.8 (+28.1%)` |
| Server: 20x `saveTrackSource` (ms) | `2.53` | `1.82` | `1.63` | `1.79` | `1.74` | `-0.8 (-31.2%)` |
| Boot: Wall to Interactive p50 (ms) | `5248.78` | `4375.62` | `3162.52` | `4251.24` | `6398.67` | `+1149.9 (+21.9%)` |
| Boot: Main `readyToShow` p50 (ms) | `1712.25` | `862.85` | `1123.63` | `778.72` | `1542.1` | `-170.2 (-9.9%)` |
| Boot: Main `serverReady` p50 (ms) | `512.71` | `515.81` | `422.12` | `484.91` | `658.84` | `+146.1 (+28.5%)` |
| Boot: Renderer FCP p50 (ms) | `1600` | `1308` | `1156` | `1012` | `792` | `-808.0 (-50.5%)` |
| Boot: Renderer `DOMContentLoaded` p50 (ms) | `3039.2` | `2651.8` | `2250.5` | `2213.2` | `2925.2` | `-114.0 (-3.8%)` |
| Boot: Renderer `initTotal` p50 (ms) | `1116.4` | `975.5` | `470.6` | `712.6` | `943.8` | `-172.6 (-15.5%)` |
| Boot: Skeleton Dismissed p50 (ms) | `3023.5` | `2616.8` | `2236` | `2177.9` | `2899` | `-124.5 (-4.1%)` |
| Boot: Initial DOM Elements | `6201` | `6328` | `5960` | `6099` | `6132` | `-69.0 (-1.1%)` |
| Boot: Initial CDP Nodes | `16546` | `16321` | `16471` | `16354` | `18345` | `+1799.0 (+10.9%)` |
| Boot: CSS Rules Count | `3354` | `3354` | `3357` | `3354` | `3354` | `0.0 (0.0%)` |
| Boot: JS Heap Used (MB) | `11.52` | `14.61` | `9.43` | `6.08` | `9.48` | `-2.0 (-17.7%)` |
| Boot: Total App Memory (MB) | `882.67` | `878.63` | `858.82` | `887.15` | `793.16` | `-89.5 (-10.1%)` |
| Interact: Switch Liked 1000 wall (ms) | `169.57` | `205.1` | `188.45` | `347.37` | `240.15` | `+70.6 (+41.6%)` |
| Interact: Liked 1000 DOM rows | `26` | `26` | `26` | `26` | `26` | `0.0 (0.0%)` |
| Interact: Scroll 1000 FPS | `23.1` | `21.5` | `15.5` | `18.2` | `22.9` | `-0.2 (-0.9%)` |
| Interact: Scroll 1000 frame p95 (ms) | `85` | `76` | `148.7` | `107.6` | `85.6` | `+0.6 (+0.7%)` |
| Interact: Scroll 1000 layout+style (ms) | `1028.78` | `776.35` | `1073.7` | `1218.94` | `925.52` | `-103.3 (-10.0%)` |
| Interact: Liked filter typing p95 (ms) | `24.2` | `20` | `40.4` | `22.9` | `21.2` | `-3.0 (-12.4%)` |
| Interact: Bulk SelectAll 1000 (ms) | `363.08` | `377.03` | `348.91` | `112.95` | `492.71` | `+129.6 (+35.7%)` |
| Interact: Hover+CtxMenu wall (ms) | `149.73` | `107.65` | `101.36` | `140.78` | `94.75` | `-55.0 (-36.7%)` |
| Interact: Switch Playlist 1000 wall (ms) | `223.08` | `184.12` | `121.82` | `159.58` | `149.03` | `-74.1 (-33.2%)` |
| Interact: 4-View Switch Cycle wall (ms) | `575.93` | `984.37` | `1032.91` | `880.93` | `635.14` | `+59.2 (+10.3%)` |
| Interact: Global Search typing p95 (ms) | `226.4` | `164.6` | `186.8` | `131.5` | `21.9` | `-204.5 (-90.3%)` |
| Interact: Settings Modal Cycle wall (ms) | `774.21` | `729.14` | `1174.78` | `891.25` | `448.88` | `-325.3 (-42.0%)` |
| Interact: Sidebar Tabs wall (ms) | `70.88` | `47.96` | `14.36` | `106.41` | `4.6` | `-66.3 (-93.5%)` |

### Top Slowest Feature `init()`s (Wave 4, Run #1)

| Feature | Duration |
| --- | ---: |
| `theme/appearance` | `1753.6 ms` |
| `lyrics/lyrics` | `329 ms` |
| `shell/sidebar-and-offline` | `290.6 ms` |
| `[deferred] downloader/downloader-and-trimmer` | `207 ms` |
| `i18n/i18n` | `111.6 ms` |
| `library/track-rows` | `59.4 ms` |
| `shell/state-and-dom` | `25 ms` |
| `[deferred] settings/proxy-and-themes` | `17.9 ms` |
| `[deferred] importers/apple-music` | `12.8 ms` |
| `[deferred] audio-fx/equalizer` | `6.6 ms` |
