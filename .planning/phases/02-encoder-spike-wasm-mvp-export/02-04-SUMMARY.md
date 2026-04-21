---
phase: 02-encoder-spike-wasm-mvp-export
plan: "04"
subsystem: ui-export-panel
tags: [react, tailwind, export-panel, zustand, lucide-react, accessibility]
dependency_graph:
  requires:
    - packages/ui/src/state/export-store.ts (02-03)
    - packages/ui/src/hooks/useExport.ts (02-03)
    - packages/pipeline computeOutputDimensions (02-02)
  provides:
    - packages/ui/src/components/ExportPanel.tsx — full export panel with all Phase 2 controls and status states
    - apps/web/src/App.tsx — right column wired to ExportPanel
  affects:
    - packages/ui/src/index.ts (added ExportPanel export)
    - apps/web/src/App.tsx (replaced RightColumnStub with ExportPanel)
tech_stack:
  added: []
  patterns:
    - Inline sub-components (Row layout helper) kept private to ExportPanel — no separate files
    - Discriminated union narrowing via status.phase for CTA area switching
    - useEffect watching status.phase resets cancellingText on idle transition
    - computeOutputDimensions for odd-dimension warning (native resolution only)
    - Direct store access via useExportStore.getState() for Try again reset
key_files:
  created:
    - packages/ui/src/components/ExportPanel.tsx
  modified:
    - packages/ui/src/index.ts (added ExportPanel export)
    - apps/web/src/App.tsx (replaced RightColumnStub with ExportPanel; removed p-6 from aside)
decisions:
  - "Removed p-6 from aside container in App.tsx — ExportPanel owns its own p-6 padding to keep layout self-contained"
  - "isCustomFps derived variable (not state) replaces brittle customFps string comparison in dropdown value binding"
metrics:
  duration: "8m"
  completed_date: "2026-04-21"
  tasks_completed: 2
  tasks_total: 2
requirements_satisfied:
  - EXPO-01
  - EXPO-02
  - EXPO-03
  - EXPO-04
  - EXPO-09
  - EXPO-10
  - EXPO-11
  - UX-02
---

# Phase 02 Plan 04: ExportPanel UI Summary

**One-liner:** Built ExportPanel React component with FormatToggle, ResolutionSelect (odd-dim warning), FrameRateControl (preset + custom input), FilenameInput with extension suffix, two Phase 4 stub rows, and full CTA area switching across idle/wasm-loading/rendering/encoding/error states — wired into App.tsx replacing RightColumnStub.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Build ExportPanel.tsx with all controls and status states | 34b3f2d | ExportPanel.tsx, index.ts |
| 2 | Wire ExportPanel into apps/web/src/App.tsx | 6cb99b7 | App.tsx |

## What Was Built

### ExportPanel.tsx

Full Phase 2 export panel (308 lines) with all sections from the UI-SPEC contract:

- **FormatToggle** — two adjacent `<button>` elements with `aria-pressed`, sky-500 active accent, min-h-[44px]
- **ResolutionSelect** — native `<select>` with four presets; amber-400 odd-dimension warning computed via `computeOutputDimensions` (shown only when native resolution source dims are odd)
- **FrameRateControl** — preset `<select>` (24/30/60/Custom) + conditional numeric `<input>` synced bidirectionally; `isCustomFps` derived from store value
- **FilenameInput** — plain text input (basename only) with read-only extension suffix matching active format
- **StubRows** — two `opacity-40 cursor-not-allowed aria-hidden="true"` placeholder rows for Phase 4 features
- **WasmLoadingState** — `Loader2` spinner + "Loading encoder — first time only" + byte-progress `role="progressbar"` bar
- **ExportProgressState** — progress bar + percent / frame counter / ETA stats row + Cancel button with Cancelling… transition
- **ExportErrorState** — `role="alert"` container with red heading, gray message body, "Try again" link via direct store reset
- **cancellingText** reset via `useEffect` watching `status.phase` → resets to `false` on idle

### App.tsx changes

- Replaced `RightColumnStub` import with `ExportPanel`
- Removed `p-6` from aside container (ExportPanel manages its own padding)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed duplicate p-6 padding from aside container**
- **Found during:** Task 2 code review
- **Issue:** Original App.tsx aside had `p-6` on the container AND ExportPanel adds its own `p-6`. This would have doubled the padding to 48px on all sides.
- **Fix:** Removed `p-6` from the aside element; ExportPanel owns its internal layout
- **Files modified:** apps/web/src/App.tsx
- **Commit:** 6cb99b7

**2. [Rule 1 - Bug] isCustomFps derived variable replaces brittle string comparison**
- **Found during:** Task 1 implementation review
- **Issue:** Plan's inline `settings.fps !== 24 && settings.fps !== 30 && settings.fps !== 60` was duplicated twice (dropdown value and input visibility) — extracted to a single `isCustomFps` const for correctness
- **Fix:** Single `const isCustomFps = settings.fps !== 24 && settings.fps !== 30 && settings.fps !== 60` computed once
- **Files modified:** packages/ui/src/components/ExportPanel.tsx
- **Commit:** 34b3f2d

## Verification Results

| Check | Result |
|-------|--------|
| grep ExportPanel apps/web/src/App.tsx | PASS |
| grep -v RightColumnStub apps/web/src/App.tsx | PASS (not present) |
| pnpm --filter @svg-exporter/ui exec tsc --noEmit | PASS — no errors |
| pnpm --filter @svg-exporter/web exec tsc --noEmit | PASS — no errors |
| pnpm -r test (57 tests: 23+26+8) | PASS — all GREEN |
| Dev server starts at http://localhost:5173/ | PASS — HTML served |
| role="progressbar" present | PASS (2 instances: wasm-loading + rendering/encoding) |
| role="alert" present | PASS (ExportErrorState) |
| aria-pressed on format buttons | PASS |
| Stub rows with Phase 4 copy | PASS (2 rows) |
| Loader2 spinner in wasm-loading state | PASS |

## Checkpoint

Task 3 was `checkpoint:human-verify` — auto-approved per `workflow.auto_advance: true`.

## Known Stubs

Two intentional Phase 4 stub rows are present in the UI:
- `Background — available in Phase 4` (line 188 ExportPanel.tsx) — intentional; will be wired in Phase 4 per plan
- `Encoder tier — available in Phase 4` (line 195 ExportPanel.tsx) — intentional; will be wired in Phase 4 per plan

These stubs do not prevent the plan's goal — they are decorative placeholders as specified in the UI-SPEC and must_haves.

## Threat Surface Scan

No new threat surface beyond the plan's threat model.

- T-02-04-01 (filename input → download): `<a download>` browser-controlled; no server path
- T-02-04-02 (repeated Export clicks): `isExporting` disables all settings controls during export; `startExport` in useExport returns early if `project.status !== 'ready'`
- T-02-04-03 (SVG content in error messages): ExportPanel renders `status.message` from useExport which only produces pipeline Error messages, never SVG markup

## Self-Check: PASSED

Files confirmed present:
- packages/ui/src/components/ExportPanel.tsx: FOUND
- packages/ui/src/index.ts (ExportPanel export): FOUND
- apps/web/src/App.tsx (ExportPanel wired): FOUND

Commits confirmed:
- 34b3f2d: FOUND
- 6cb99b7: FOUND
