# Environment & Execution Guide

*Recorded: 2026-11-20 | Commit: `bded265ad17769f87c0c5515fdb9ccd56d5b6f01` (`bded265`)*

## Node.js Environment Issue & Resolution

As of 2026-11-20 on this Linux host, invoking `/usr/bin/node` directly fails with:

```text
node: error while loading shared libraries: libsimdjson.so.36: cannot open shared object file: No such file or directory
```

A working standalone Node.js `v22.14.0` (with npm `10.9.2`) binary exists at:

```bash
/home/bf/.local/share/antigravity/profiles/broganzf6@gmail.com/.local/share/node/bin
```

### Standard Command Prefix

Prepend that directory to `PATH` before running `node`, `npm`, or `npx`:

```bash
export PATH="/home/bf/.local/share/antigravity/profiles/broganzf6@gmail.com/.local/share/node/bin:$PATH"
```

Or inline per command:

```bash
PATH="/home/bf/.local/share/antigravity/profiles/broganzf6@gmail.com/.local/share/node/bin:$PATH" npm run lint
```

## Standard Commands (Verified 2026-11-20, commit `bded265`)

| Task | Command (with `PATH` prefix above) | Notes (2026-11-20) |
| --- | --- | --- |
| Build renderer | `npm run build` | Runs `node scripts/build-renderer.js` (esbuild JS + CSS bundle). |
| Lint | `npm run lint` | Runs ESLint (`--max-warnings=0`) and `node scripts/check-css.js` (44 CSS files). |
| Unit tests | `npm test` | Runs `pretest` (`build-renderer.js`) then `node --test`. |
| Benchmark | `npm run bench -- --runs 3 --out benchmarks/cos-baseline.json` | Runs Electron against `DISPLAY=:0` (also `/usr/bin/xvfb-run` exists if a headless display is needed). |

## Gotchas Observed on 2026-11-20

1. **System `/usr/bin/node` broken**: Always use the `PATH` prefix above; shell sessions do not persist `export PATH` across separate command invocations.
2. **Display for Electron benchmarks**: `DISPLAY=:0` was active on 2026-11-20 and `npm run bench` ran cleanly without `xvfb-run`. If running in a headless session without `DISPLAY`, wrap with `xvfb-run -a`.
3. **Node 22.14.0 test cancellation**: On 2026-11-20 at commit `bded265`, 3 tests in `test/cold-start-pipeline.test.js` (lines 294, 320, 443) were cancelled by `node --test` with `'Promise resolution is still pending but the event loop has already resolved'`.
