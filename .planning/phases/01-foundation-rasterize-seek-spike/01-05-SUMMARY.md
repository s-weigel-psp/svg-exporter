---
phase: 01-foundation-rasterize-seek-spike
plan: "05"
subsystem: ui
tags: [react, typescript, smil, ux, bug-fix, gap-closure]

# Dependency graph
requires:
  - 01-04 (apps/web integration shell, DropZone + usePlayback wired together)
provides:
  - packages/ui/src/components/DropZone.tsx — error branch now renders children (PasteArea reachable after load error)
  - packages/ui/src/hooks/usePlayback.ts — play() resets SMIL clock when at or past duration
affects:
  - Phase 1 UAT sign-off (both gaps now closed)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "SMIL overflow guard: gate setCurrentTime(0) on getCurrentTime() >= duration so mid-playback pause+play is unaffected"
    - "DropZone children pattern: render {children} in both idle and error branches so PasteArea is always mounted"

key-files:
  created: []
  modified:
    - packages/ui/src/components/DropZone.tsx
    - packages/ui/src/hooks/usePlayback.ts

# Decisions
decisions:
  - "Reset SMIL clock in play() only when at/past duration — not unconditionally — to preserve mid-playback pause+resume behavior"
  - "Mirror {children} to error branch rather than hoisting it outside the conditional — keeps error layout self-contained"

# Metrics
metrics:
  duration: "8 minutes"
  completed: "2026-04-21T08:36:08Z"
  tasks_completed: 3
  tasks_total: 3
---

# Phase 01 Plan 05: UAT Gap Closure (DropZone children + play() overflow guard) Summary

**One-liner:** Two targeted one-line patches restore PasteArea reachability after SVG load errors and fix Play-after-end being a no-op due to SMIL clock overflow.

## What Was Built

Two minimal bug fixes closing UAT-discovered regressions from Plan 04 human verification:

1. **DropZone error branch renders children** (`packages/ui/src/components/DropZone.tsx`) — the `isError` branch was missing `{children}`, which caused the PasteArea component to be unmounted after a failed SVG load. Users had no way to paste markup and recover without reloading the page. One-line insertion after the "Try another file" button.

2. **play() SMIL clock overflow guard** (`packages/ui/src/hooks/usePlayback.ts`) — after the animation reaches its end, the SMIL clock sits at `duration` (or slightly past it). Calling `unpauseAnimations()` at that point is a no-op in all browsers. The fix gates a `setCurrentTime(0)` + `setCurrentTime(0)` state reset on `getCurrentTime() >= duration` before unpausing. The `duration` dependency was also added to the `useCallback` dep array. Mid-playback pause+resume is unaffected.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Render children in DropZone error branch | d74abc9 | packages/ui/src/components/DropZone.tsx |
| 2 | Guard play() against SMIL clock overflow | 39fc794 | packages/ui/src/hooks/usePlayback.ts |
| 3 | Verify tests still pass | — (no files) | — |

## Verification Results

- `grep -c "{children}" packages/ui/src/components/DropZone.tsx` returns `2` — PASS
- `play()` body contains `getCurrentTime() >= duration` guard — PASS
- `duration` in useCallback dep array — PASS
- `pnpm -r test --run` — 26/26 tests passed, 0 failures — PASS

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

No new security-relevant surface introduced. Changes are purely additive JSX and a conditional clock reset. DOMPurify sanitization path in useSvgLoader is unchanged.

## Self-Check: PASSED

- `packages/ui/src/components/DropZone.tsx` — FOUND
- `packages/ui/src/hooks/usePlayback.ts` — FOUND
- Commit d74abc9 — FOUND
- Commit 39fc794 — FOUND
