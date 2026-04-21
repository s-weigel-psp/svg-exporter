---
phase: 02-encoder-spike-wasm-mvp-export
plan: "03"
subsystem: ui-state
tags: [zustand, export-store, useExport, tdd, lifecycle, abort, blob-url]
dependency_graph:
  requires:
    - packages/pipeline workspace package with all exports (02-02)
    - Wave 0 export-store failing test stub (02-01)
  provides:
    - export-store.ts — ExportStatus union, ExportSettings interface, useExportStore (Zustand)
    - useExport.ts — startExport() + cancel() with full lifecycle orchestration
    - FfmpegWasmEncoder re-exported from packages/pipeline/src/index.ts
  affects:
    - packages/ui (new files)
    - packages/pipeline/src/index.ts (added FfmpegWasmEncoder export)
    - Plan 04 (ExportPanel consumes useExport + useExportStore)
tech_stack:
  added: [vitest@4.1.4 (devDep in @svg-exporter/ui)]
  patterns:
    - TDD GREEN phase: Wave 0 export-store test turned GREEN by implementing export-store.ts
    - Zustand store pattern mirroring project-store.ts (create<Store>(set => ...))
    - useSvgLoader async dispatch pattern replicated in useExport for error handling
    - AbortController threaded through loadFfmpegCore + recordAnimation + encoder.init signal
    - ETA calculation via closure-captured encodeStartTime mutated by onProgress callback
    - Blob URL revocation via setTimeout 60s after download trigger (T-02-03-02)
key_files:
  created:
    - packages/ui/src/state/export-store.ts
    - packages/ui/src/hooks/useExport.ts
  modified:
    - packages/ui/package.json (added vitest devDep, test scripts, @svg-exporter/pipeline dep)
    - packages/pipeline/src/index.ts (added FfmpegWasmEncoder export)
    - pnpm-lock.yaml
decisions:
  - "DurationResult.duration (not .seconds) — fixed field name mismatch from plan interface sketch"
  - "Single encoder.init() call with ETA-aware onProgress closed over encodeStartTime — avoids double-init complexity noted in plan"
  - "FfmpegWasmEncoder exported from pipeline index — required by useExport; plan omitted this from pipeline exports"
  - "onProgress typed as (_phase: string, pct: number) — ExportPhase union satisfies string; avoids implicit any under strict mode"
metrics:
  duration: "5m"
  completed_date: "2026-04-21"
  tasks_completed: 2
  tasks_total: 2
requirements_satisfied:
  - EXPO-09
  - EXPO-10
  - EXPO-11
  - UX-02
---

# Phase 02 Plan 03: Export Store + useExport Hook Summary

**One-liner:** Implemented Zustand export-store (ExportStatus union, ExportSettings, useExportStore) and useExport hook orchestrating the full wasm export lifecycle — core loading with byte progress, SMIL frame rendering, encoding with ETA, download trigger, cancellation via AbortController, and blob URL cleanup — with all 8 export-store tests GREEN.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Implement export-store.ts and make export-store tests GREEN | 839c71a | export-store.ts, package.json, pnpm-lock.yaml |
| 2 | Implement useExport.ts — full export lifecycle orchestration | 156ef51 | useExport.ts, pipeline/index.ts |

## What Was Built

### export-store.ts

Zustand store following the exact pattern from `project-store.ts`:

- `ExportStatus` union: `idle | loading-core | rendering | encoding | done | error`
- `ExportSettings` interface: `format`, `resolution`, `fps`, `filename`
- `useExportStore` with `setStatus`, `updateSettings`, `setController` actions
- Default settings: `{ format: 'mp4', resolution: 'native', fps: 30, filename: 'export' }`

### useExport.ts

Full lifecycle hook with `startExport()` and `cancel()`:

1. **validateFps guard** — rejects invalid fps before any work starts (T-02-03-01)
2. **loading-core phase** — `loadFfmpegCore` with streaming byte progress dispatched to store
3. **rendering phase** — initial `{ framesDone: 0, framesTotal }` dispatched before loop; `onRenderProgress` updates per frame
4. **encoding phase** — `onProgress` callback dispatches `{ phase: 'encoding', pct, eta }` with ETA computed from elapsed time
5. **done phase** — `Blob` created, `<a download>` triggered, `URL.revokeObjectURL` scheduled after 60s (T-02-03-02)
6. **AbortError handling** — resets to `{ phase: 'idle' }` (clean cancel, not error)
7. **encoder.dispose() in finally** — always terminates FFmpeg worker (T-02-03-03)
8. **cancel()** — calls `controller?.abort()` from store, propagates into `signal.throwIfAborted()` in `recordAnimation`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] DurationResult field name mismatch**
- **Found during:** Task 2 TypeScript build
- **Issue:** Plan interface sketch used `duration.seconds` but `DurationResult` from `@svg-exporter/core` uses `duration.duration`
- **Fix:** Updated both occurrences in useExport.ts to `duration.duration`
- **Files modified:** packages/ui/src/hooks/useExport.ts
- **Commit:** 156ef51

**2. [Rule 2 - Missing Export] FfmpegWasmEncoder not exported from pipeline index**
- **Found during:** Task 2 TypeScript build (`Module '@svg-exporter/pipeline' has no exported member 'FfmpegWasmEncoder'`)
- **Issue:** Plan 02-02 created `ffmpeg-wasm-encoder.ts` but did not add it to `packages/pipeline/src/index.ts`
- **Fix:** Added `export * from './ffmpeg-wasm-encoder.js'` to pipeline index
- **Files modified:** packages/pipeline/src/index.ts
- **Commit:** 156ef51

**3. [Rule 2 - Type Safety] Implicit any on onProgress callback parameters**
- **Found during:** Task 2 TypeScript build (strict mode)
- **Issue:** `onProgress: (_phase, pct) => {` — both params implicitly `any` under `strict: true`
- **Fix:** Typed as `(_phase: string, pct: number)` — `ExportPhase` assignable to `string`
- **Files modified:** packages/ui/src/hooks/useExport.ts
- **Commit:** 156ef51

## Verification Results

| Check | Result |
|-------|--------|
| pnpm --filter @svg-exporter/ui test (all 8) | PASS GREEN |
| pnpm --filter @svg-exporter/ui build (tsc --noEmit) | PASS — no errors |
| grep AbortError useExport.ts | PASS (line 104) |
| grep dispose useExport.ts | PASS (line 121 — finally block) |
| grep revokeObjectURL useExport.ts | PASS (line 98 — setTimeout 60s) |
| grep validateFps useExport.ts | PASS (line 22 — top of startExport) |

## TDD Gate Compliance

- RED gate: `a64a8df` (from Plan 01 — test(02-01): write Wave 0 failing test stubs)
- GREEN gate: `839c71a` (feat(02-03): implement export-store with Zustand and add vitest — all 8 tests GREEN)

## Known Stubs

None. export-store.ts has full runtime logic. useExport.ts wires all phases to real pipeline calls — no placeholder values.

## Threat Flags

No new threat surface beyond the plan's threat model. All three mitigations implemented:
- T-02-03-01: validateFps called at line 22 before any encoder work
- T-02-03-02: URL.revokeObjectURL in setTimeout 60s at line 98
- T-02-03-03: encoder.dispose() in finally block at line 121

## Self-Check: PASSED

Files confirmed present:
- packages/ui/src/state/export-store.ts: FOUND
- packages/ui/src/hooks/useExport.ts: FOUND
- packages/pipeline/src/index.ts: FOUND (updated)

Commits confirmed:
- 839c71a: FOUND
- 156ef51: FOUND
