---
phase: 02-encoder-spike-wasm-mvp-export
plan: "01"
subsystem: pipeline
tags: [ffmpeg-wasm, pipeline, tdd, wave-0, setup]
dependency_graph:
  requires: []
  provides:
    - packages/pipeline workspace package with @ffmpeg/ffmpeg@0.12.15
    - self-hosted ffmpeg core assets in apps/web/public/
    - Wave 0 failing tests defining pipeline contracts
    - @svg-exporter/pipeline vite alias
  affects:
    - packages/pipeline
    - apps/web
    - packages/ui
tech_stack:
  added:
    - "@ffmpeg/ffmpeg@0.12.15"
    - "@ffmpeg/util@0.12.2"
    - "@ffmpeg/core@0.12.10 (devDep for asset copy)"
    - "@ffmpeg/core-mt@0.12.10 (devDep for asset copy)"
  patterns:
    - Wave 0 TDD (RED phase): write failing tests before implementation
    - Self-hosted wasm assets copied from node_modules to public/ at setup time
key_files:
  created:
    - packages/pipeline/package.json
    - packages/pipeline/tsconfig.json
    - packages/pipeline/src/index.ts
    - packages/pipeline/src/__tests__/resolution.test.ts
    - packages/pipeline/src/__tests__/encoder-flags.test.ts
    - packages/pipeline/src/__tests__/core-loader.test.ts
    - packages/ui/src/__tests__/export-store.test.ts
    - apps/web/public/ffmpeg/ffmpeg-core.js
    - apps/web/public/ffmpeg/ffmpeg-core.wasm
    - apps/web/public/ffmpeg-mt/ffmpeg-core.js
    - apps/web/public/ffmpeg-mt/ffmpeg-core.wasm
    - apps/web/public/ffmpeg-mt/ffmpeg-core.worker.js
  modified:
    - apps/web/vite.config.ts
    - pnpm-lock.yaml
decisions:
  - "pnpm virtual store layout (node_modules/.pnpm/) requires explicit path for wasm copy, not symlink resolution"
metrics:
  duration: "2m"
  completed_date: "2026-04-21"
  tasks_completed: 3
  tasks_total: 3
requirements_satisfied:
  - TIER-02
  - TIER-03
---

# Phase 02 Plan 01: Pipeline Package Init + Wave 0 TDD Setup Summary

**One-liner:** Initialized @svg-exporter/pipeline workspace package with ffmpeg.wasm 0.12.x deps, self-hosted ST/MT wasm core assets in public/, and four Wave 0 failing tests defining the encoding pipeline contracts.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Initialize packages/pipeline and install ffmpeg.wasm deps | 63b8ac0 | package.json, tsconfig.json, src/index.ts, pnpm-lock.yaml |
| 2 | Copy self-hosted ffmpeg core files and wire vite alias | 04c99e5 | 5 public/ assets, vite.config.ts |
| 3 | Write Wave 0 failing test stubs for pipeline and export-store | a64a8df | 4 test files |

## What Was Built

### packages/pipeline package
A new pnpm workspace package `@svg-exporter/pipeline` with:
- `@ffmpeg/ffmpeg@0.12.15` and `@ffmpeg/util@0.12.2` as runtime dependencies
- `@ffmpeg/core@0.12.10` and `@ffmpeg/core-mt@0.12.10` as devDependencies (used at setup time for asset copy)
- Empty barrel `src/index.ts` (exports populated in Plan 02)
- TypeScript config extending workspace `tsconfig.base.json`

### Self-hosted wasm assets
Five static files copied from pnpm virtual store to `apps/web/public/`:
- `ffmpeg/ffmpeg-core.js` + `ffmpeg-core.wasm` — ST (single-threaded) core
- `ffmpeg-mt/ffmpeg-core.js` + `ffmpeg-core.wasm` + `ffmpeg-core.worker.js` — MT core for `crossOriginIsolated` contexts

These are served as static assets (not bundled) per the self-host privacy constraint.

### Vite alias
`@svg-exporter/pipeline` added to `apps/web/vite.config.ts` resolve.alias, matching the existing pattern for `@svg-exporter/core` and `@svg-exporter/ui`.

### Wave 0 test stubs (failing RED — correct state)
Four test files defining contracts for Plans 02-04:
1. `resolution.test.ts` — `computeOutputDimensions` and `enforceEvenDimensions` (EXPO-01, EXPO-03)
2. `encoder-flags.test.ts` — `buildMp4Args`, `buildGifPass*Args`, `validateFps` (EXPO-01, EXPO-02, EXPO-04)
3. `core-loader.test.ts` — `getCoreBasePath` ST/MT URL selection (TIER-02, TIER-03)
4. `export-store.test.ts` — export status phase transitions, cancel, error (EXPO-09, EXPO-10, EXPO-11)

All three pipeline tests fail with `Cannot find module` (correct Wave 0 RED state).

## Deviations from Plan

### Auto-fixed Issues

None — plan executed exactly as written.

**pnpm path note (not a deviation):** The plan's `node_modules/@ffmpeg/core` path hint didn't apply because pnpm uses a virtual store layout at `node_modules/.pnpm/@ffmpeg+core@0.12.10/node_modules/@ffmpeg/core/`. The correct path was found automatically using `find`. This is expected pnpm behavior.

## Verification Results

| Check | Result |
|-------|--------|
| packages/pipeline/package.json valid JSON | PASS |
| @ffmpeg/ffmpeg present in node_modules | PASS |
| apps/web/public/ffmpeg/ffmpeg-core.wasm present | PASS |
| apps/web/public/ffmpeg-mt/ffmpeg-core.worker.js present | PASS |
| vite.config.ts has @svg-exporter/pipeline alias | PASS |
| pnpm --filter @svg-exporter/pipeline test fails RED | PASS (3 files failed with "Cannot find module") |

## TDD Gate Compliance

This plan is Wave 0 setup (RED phase only). Tests intentionally fail — no implementation exists yet. Plans 02-04 will implement the modules that make these tests pass (GREEN phase).

RED gate commits: `a64a8df` (test(02-01): write Wave 0 failing test stubs...)
GREEN gate: Plans 02-04 (not this plan)

## Known Stubs

None. The index.ts barrel is intentionally empty with a comment `// Exports populated in Plan 02` — this is by design, not a stub.

## Threat Flags

No new threat surface introduced beyond what is documented in the plan's threat model. The wasm files in `apps/web/public/` are static assets served from same origin; no new network endpoints or auth paths created.

## Self-Check: PASSED

Files confirmed present:
- packages/pipeline/package.json: FOUND
- packages/pipeline/src/index.ts: FOUND
- packages/pipeline/src/__tests__/resolution.test.ts: FOUND
- packages/pipeline/src/__tests__/encoder-flags.test.ts: FOUND
- packages/pipeline/src/__tests__/core-loader.test.ts: FOUND
- packages/ui/src/__tests__/export-store.test.ts: FOUND
- apps/web/public/ffmpeg/ffmpeg-core.wasm: FOUND
- apps/web/public/ffmpeg-mt/ffmpeg-core.worker.js: FOUND

Commits confirmed:
- 63b8ac0: FOUND
- 04c99e5: FOUND
- a64a8df: FOUND
