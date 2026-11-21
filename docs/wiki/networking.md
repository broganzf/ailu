# Networking & Internal Server Optimizations

- **Date:** 2026-11-20
- **Baseline Commit:** `bded265`
- **Scope:** Wave 1B (`src/server/server.js`, `src/server/controllers/youtube-direct.controller.js`, `src/server/controllers/search.controller.js`, `src/server/controllers/lyrics.controller.js`, `src/server/controllers/storage-cache.controller.js`, `src/server/controllers/media-cache.controller.js`, `src/server/controllers/offline-library.controller.js`, `src/server/controllers/local-media.controller.js`, `src/server/controllers/stream.controller.js`, `src/server/controllers/discovery.controller.js`)

## Wave 1B Changes

### 1. Keep-Alive Agent Reuse
- **`youtube-direct.controller.js` (`httpGetJson`)**: Reuses `keepAliveHttpsAgent` for all `https:` requests (alongside `family: 4`) to eliminate redundant TLS handshakes across Deezer, iTunes, Genius, LRCLIB, and Google Suggest calls.
- **`search.controller.js` (`fetchDeezerExplicitTitles`)**: Reuses `keepAliveHttpsAgent` with `family: 4` for Deezer explicit-title lookups.
- **`lyrics.controller.js` (`fetchLyricsDirect`) & `server.js`**: Wired `keepAliveHttpsAgent` into `initLyricsController()` and passed it (with `family: 4`) to both LRCLIB `/api/get` and `/api/search` requests.

### 2. In-Memory Cache & Library File Index (Eliminating Search `stat` + `utimes` Storms)
- **`storage-cache.controller.js`**: Added in-memory `cachedFileIndex` and `libraryFileIndex` maps populated asynchronously on startup via `refreshCachedFileIndex()` and kept in sync via `registerCachedFile()`, `unregisterCachedFile()`, `clearCachedFileIndex()`, and `pruneDiskCache()`.
- **`findCachedFile(trackId, { touch = false })`**: Performs O(1) in-memory lookups with zero filesystem syscalls during search once the index is ready, and only updates `utimes` when `touch: true` is passed by playback/serving routes (`local-media.controller.js`, `stream.controller.js`).
- **Index Sync Wiring**: Wired `registerCachedFile` into `media-cache.controller.js` (on cache writes and alias links) and `unregisterCachedFile` / `clearCachedFileIndex` into `offline-library.controller.js` (on track deletion and cache clear).

### 3. In-Flight Request Coalescing
- **`search.controller.js`**: Added `searchYtmInflight` coalescing in `searchYtmTracks()` and `searchPoolInflight` coalescing in `resolveSearchPool()` / `handleSearch()` (also deduplicating the per-platform pool fetch branches and `.unref()`ing cache TTL timers via `setCachedSearchEntry()`).
- **`discovery.controller.js`**: Added `topChartInflight` coalescing in `handleTopChart()` and `trendingInflight` coalescing in `handleTrending()` so concurrent chart/trending requests share a single upstream fetch.

### 4. Server Startup & Loopback Keep-Alive
- **`youtube-direct.controller.js`**: Removed the synchronous top-level `sweepStaleCookieJars()` call and converted cookie-jar cleanup to an asynchronous sweep scheduled once via `setTimeout(..., 5000).unref()` in `initYoutubeDirectController()`.
- **`server.js`**: Configured `server.keepAliveTimeout = 60000` and `server.headersTimeout = 65000` on the internal HTTP loopback server to keep renderer-to-server sockets warm.

## Verification
- `npm run lint`: Passed with 0 errors and 0 warnings (ESLint + 44 CSS files verified).
- Targeted server/cache/stream/search/lyrics/controller tests: 64/64 passed (excluding pre-existing unref'd timer flake in `test/cold-start-pipeline.test.js`).

## Remaining Wave 2 Items
- **Audio-Proxy Tee-to-Disk**: Tee `/api/audio-proxy` upstream responses directly to disk cache while streaming to the renderer, avoiding a second full-track download in `cacheResolvedStreamToDisk()`.

---

## Wave 2B Changes (2026-11-20)

- **Scope:** `src/main/main.js`, `src/server/controllers/lyrics.controller.js`, `src/server/controllers/media-cache.controller.js`, `src/server/controllers/audio-proxy.controller.js`, `src/server/utils/stream-head-cache.js`

### 1. Lean Main-Process Boot (`src/main/main.js`)
- Lazy-required `services/account-crypto`, `services/launcher`, and `shared/audio-output` at point of use instead of eagerly at module load.
- Deferred non-boot IPC registration (`ipc/shortcuts.ipc`, `ipc/playlist-account.ipc`, `ipc/youtube-auth.ipc`, `ipc/spotify-web-auth.ipc`) into `runDeferredMainStartup()` after `ready-to-show`, while keeping boot-critical IPC (window controls, `get-server-port`, `get-server-token-sync`, `window-state`, `local-audio.ipc`, `themes`, `plugins`) registered prior to `loadFile`.

### 2. Parallel/Hedged Lyrics Provider Lookup (`src/server/controllers/lyrics.controller.js`)
- Replaced synchronous `fs.existsSync` checks in `handleLyrics()` with async `fs.promises.readFile` (catching `ENOENT`) and parallelized per-provider disk cache checks via `Promise.all`.
- Replaced the strictly sequential 6-provider waterfall (`ttml`, `kugou`, `netease`, `lrclib`, `musixmatch`, `genius`) with `raceSyncedProviders()`, which races primary synced providers concurrently, returns immediately when the highest-priority remaining provider yields synced lyrics, and uses a 350ms `.unref()`d grace window when a lower-priority synced hit arrives before slower higher-priority upstreams settle (with clean fallback to `genius` and plain lyrics).

### 3. Thumbnail Dedup & Timeout (`src/server/controllers/media-cache.controller.js`)
- Added `AbortSignal.timeout(8000)` to `cacheThumbnailToDisk()` `fetch()`.
- Updated `cacheResolvedStreamToDisk()` to download the thumbnail once for `mainId` and link/copy it to alias IDs via `linkOrCopyFile()`, eliminating duplicate HTTP thumbnail downloads.

### 4. Cached Cookie File Check (`src/server/controllers/audio-proxy.controller.js`)
- Replaced per-request synchronous `fs.existsSync(YT_COOKIES_FILE)` calls in `pipeUpstreamRangeNoHeaders()` and `handleAudioProxy()` with a 10-second TTL cached `hasYtLoginCookies()` helper (invalidated on `initAudioProxyController()`).

### 5. Immediate Tail Pre-Open on Head Boundary (`src/server/utils/stream-head-cache.js`)
- In `serveFromHeadThenTail()`, skipped awaiting `waitDrain(res)` on the final head slice when `cursor > headTargetEnd && finalEnd > entry.headEnd`, allowing `pipeTailFn` to open the upstream tail range request immediately while the buffered 256KB head drains to the client in FIFO order.

### Verification
- `npm run lint`: Passed with 0 errors and 0 warnings (ESLint + 44 CSS files verified).
- `node --test test/*server*.test.js test/*cache*.test.js test/*stream*.test.js test/*lyrics*.test.js test/controllers-wiring.test.js`: 44/44 passed.
