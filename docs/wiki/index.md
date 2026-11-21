# Ailu Optimization Wiki — Index

> Historical-record convention (established 2026-11-20 at commit `bded265`): every factual claim about code, environment, or measurements is dated and tied to a commit hash.

## Environment & Tooling

- [`environment.md`](./environment.md) — Working Node.js (`v22.14.0`) / npm (`10.9.2`) command prefix, system `/usr/bin/node` `libsimdjson.so.36` gotcha, and how to run `lint`, `test`, and `bench` on Linux (`DISPLAY=:0`) as of 2026-11-20 (commit `bded265`).

## Performance & Baselines

- [`baseline.md`](./baseline.md) — Dated 2026-11-20 (commit `bded265`) baseline measurements from `benchmarks/cos-baseline.json` (3 runs), asset/bundle sizes, `npm run lint` / `npm test` status, and Wave 1 comparison results.

## Optimization Waves

- [`app-size.md`](./app-size.md) — Wave 1A (2026-11-20, base `bded265`): `electron-builder` packaging optimization (`electronLanguages`, `asarUnpack` exclusions) and dependency cleanup in `package.json`.
- [`networking.md`](./networking.md) — Wave 1B (2026-11-20, base `bded265`): HTTPS keep-alive agent reuse, in-memory cache/library file indexing, and internal server networking optimizations.
- [`boot-and-ui.md`](./boot-and-ui.md) — Wave 1C (2026-11-20, base `bded265`): main-process startup deferral past `ready-to-show`, global search debounce, icon-pack boot sweep optimization, and virtual scroll geometry caching.
