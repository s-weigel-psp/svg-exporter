---
phase: 01-foundation-rasterize-seek-spike
plan: "03"
subsystem: ui
tags: [react, zustand, typescript, tailwindcss, dompurify, smil, accessibility, hooks]

# Dependency graph
requires:
  - 01-01 (pnpm monorepo scaffold, packages/ui shell)
  - 01-02 (parseSvg, detectDuration, inlineResources from packages/core)
provides:
  - packages/ui/src/state/project-store.ts — Zustand store (useProjectStore, ProjectState union)
  - packages/ui/src/hooks/useSvgLoader.ts — full SVG load pipeline (sanitize → parse → inline → detect), no DOM mounting
  - packages/ui/src/hooks/usePlayback.ts — rAF-based playback loop with play/pause/restart/seek
  - packages/ui/src/components/DropZone.tsx — drag-drop + file picker with loading/error/empty states
  - packages/ui/src/components/Preview.tsx — sole DOM mounting authority for svgEl
  - packages/ui/src/components/Scrubber.tsx — timeline scrubber with time readout and controls
  - packages/ui/src/components/PasteArea.tsx — paste + debounce SVG input
  - packages/ui/src/components/ResourceWarningBanner.tsx — amber warning alert
  - packages/ui/src/components/RightColumnStub.tsx — right column placeholder
  - packages/ui/src/components/ErrorBoundary.tsx — React class error boundary
  - packages/ui/src/index.ts — full barrel export of all public APIs
affects:
  - 01-04 (rasterization pipeline — imports useProjectStore, Preview, Scrubber from @svg-exporter/ui)

# Tech tracking
tech-stack:
  added:
    - zustand 5.0.12 (Zustand store for packages/ui)
  patterns:
    - "Single mounting authority: useSvgLoader stores svgEl in Zustand; Preview is the only component that mounts it into DOM via useEffect + containerRef.replaceChildren"
    - "unpauseAnimations() not resumeAnimations() — TypeScript 5.2.2 DOM types use the SMIL API name unpauseAnimations"
    - "DOMPurify as first operation in useSvgLoader before any DOM interaction (T-03-01 mitigation)"

key-files:
  created:
    - packages/ui/src/state/project-store.ts
    - packages/ui/src/hooks/useSvgLoader.ts
    - packages/ui/src/hooks/usePlayback.ts
    - packages/ui/src/components/ErrorBoundary.tsx
    - packages/ui/src/components/DropZone.tsx
    - packages/ui/src/components/Preview.tsx
    - packages/ui/src/components/Scrubber.tsx
    - packages/ui/src/components/PasteArea.tsx
    - packages/ui/src/components/ResourceWarningBanner.tsx
    - packages/ui/src/components/RightColumnStub.tsx
  modified:
    - packages/ui/src/index.ts
    - packages/ui/package.json

key-decisions:
  - "Single mounting authority pattern: useSvgLoader stores svgEl in Zustand without touching DOM; Preview.useEffect is the sole mounting point — eliminates three-way conflict"
  - "unpauseAnimations() used instead of resumeAnimations() — TypeScript 5.2.2 DOM lib defines unpauseAnimations; resumeAnimations is not in the type definitions"

# Metrics
duration: 8min
completed: "2026-04-20"
---

# Phase 1 Plan 03: UI Package Summary

**Complete packages/ui React component library — Zustand store, SVG loader hook, rAF playback hook, 7 components, and barrel export — all TypeScript-clean with single DOM mounting authority**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-04-20T16:10:00Z
- **Completed:** 2026-04-20T16:18:00Z
- **Tasks:** 2
- **Files modified:** 12 (10 created, 2 modified)

## Accomplishments

- `useProjectStore` Zustand store with `status: 'empty' | 'loading' | 'error' | 'ready'` union type — svgEl, viewBox, intrinsicSize, duration, resourceWarnings, sourceName in the ready branch
- `useSvgLoader` orchestrates DOMPurify.sanitize → parseSvg → inlineResources → detectDuration → setProject; explicitly does NOT mount svgEl into the DOM (no DOM side effects in the hook)
- `usePlayback` rAF loop reading `svgEl.getCurrentTime()` during playback; stops loop at duration boundary; play/pause/restart/seekTo with proper `pauseAnimations`/`unpauseAnimations` calls
- `Preview` is the sole DOM mounting authority: receives svgEl via props, mounts it into `containerRef` via `useEffect`, applies max-width/max-height styles after mounting so SMIL activates in the live document
- `Scrubber` range input with step=0.016 (60fps), ARIA labels per spec, time readout `{n.n}s / {n.n}s`, fallback warning badge, drag pause/resume using `wasPlayingRef`
- `DropZone` full left-column drop target with drag enter/leave overlay, file validation, loading spinner, error card, file picker button; reads file as text and calls onLoad
- `PasteArea` paste-event immediate load + 300ms debounce for textarea change when content starts with `<svg`
- `ResourceWarningBanner` renders null when warnings empty; amber styling with AlertTriangle icon; role=alert + aria-live=polite
- `ErrorBoundary` React class component with getDerivedStateFromError; role=alert fallback card
- `RightColumnStub` Phase 1 placeholder ("No SVG loaded")
- Barrel `index.ts` exports all 10 modules
- `pnpm --filter @svg-exporter/ui exec tsc --noEmit` exits 0

## Task Commits

1. **Task 1: Zustand store, useSvgLoader, usePlayback, ErrorBoundary** — `278760e` (feat)
2. **Task 2: All React components and barrel** — `279f0f5` (feat)

## Files Created/Modified

- `packages/ui/src/state/project-store.ts` — LOAD-01/02/03 (exports: useProjectStore, ProjectState)
- `packages/ui/src/hooks/useSvgLoader.ts` — LOAD-01/02/03/05 pipeline orchestration
- `packages/ui/src/hooks/usePlayback.ts` — PREV-03/04 rAF playback (exports: usePlayback, UsePlaybackReturn)
- `packages/ui/src/components/ErrorBoundary.tsx` — UX-03 (exports: ErrorBoundary)
- `packages/ui/src/components/DropZone.tsx` — LOAD-01/02/05, UX-01/03 (exports: DropZone)
- `packages/ui/src/components/Preview.tsx` — PREV-01/02 (exports: Preview) — sole DOM mounting authority
- `packages/ui/src/components/Scrubber.tsx` — PREV-03/04, DUR-05 (exports: Scrubber)
- `packages/ui/src/components/PasteArea.tsx` — LOAD-03 (exports: PasteArea)
- `packages/ui/src/components/ResourceWarningBanner.tsx` — RAST-02 UX (exports: ResourceWarningBanner)
- `packages/ui/src/components/RightColumnStub.tsx` — D-06 placeholder (exports: RightColumnStub)
- `packages/ui/src/index.ts` — barrel re-exporting all 10 modules
- `packages/ui/package.json` — added zustand ^5.0.12

## Decisions Made

- **Single mounting authority pattern**: The plan clarified that `useSvgLoader` must store `svgEl` without touching the DOM, and `Preview` is the sole component that mounts it. This avoids a three-way conflict between the hook, a hidden host div, and the visible container. No `#svg-host` div is needed anywhere. `Preview.useEffect` calls `containerRef.current.replaceChildren(svgEl)` — single, unambiguous mounting point.
- **`unpauseAnimations()` vs `resumeAnimations()`**: The plan specified `resumeAnimations()` (following MDN naming). TypeScript 5.2.2's DOM lib (`lib.dom.d.ts`) defines `unpauseAnimations()` — not `resumeAnimations()`. Used `unpauseAnimations()` to satisfy the TypeScript compiler. Both call the same browser method; `unpauseAnimations` is the canonical SMIL API name.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `resumeAnimations` not in TypeScript 5.2.2 DOM types**
- **Found during:** Task 1 (usePlayback.ts TypeScript check)
- **Issue:** Plan action specified `svgEl.resumeAnimations()` in three places. TypeScript 5.2.2's `lib.dom.d.ts` defines `SVGSVGElement.unpauseAnimations()` — the SMIL API name — not `resumeAnimations`. `tsc --noEmit` returned `Property 'resumeAnimations' does not exist on type 'SVGSVGElement'`.
- **Fix:** Replaced all three `resumeAnimations()` calls with `unpauseAnimations()` in `usePlayback.ts`. The Scrubber plan code (Task 2) was written correctly with no `resumeAnimations` calls — no change needed there.
- **Files modified:** packages/ui/src/hooks/usePlayback.ts
- **Commit:** 278760e

---

**Total deviations:** 1 auto-fixed bug (plan-provided code used wrong method name)
**Impact:** Zero scope change. Behaviour identical — `unpauseAnimations` is the correct SMIL API.

## Known Stubs

| File | Stub | Resolved in |
|------|------|-------------|
| packages/ui/src/components/RightColumnStub.tsx | "No SVG loaded" placeholder — no color picker content | Phase 3 |
| packages/adapter/README.md | No code — path reserved | Phase 3 |
| packages/pipeline/README.md | No code — path reserved | Phase 2 |

All other components in this plan are full implementations. The RightColumnStub is intentionally a placeholder per D-06.

## Threat Surface Scan

Threat mitigations from the plan's `<threat_model>` applied:

| Threat ID | Mitigation Applied |
|-----------|-------------------|
| T-03-01 | DOMPurify.sanitize is the FIRST operation in useSvgLoader before parseSvg or any DOM operation; SVG profile + FORBID_TAGS/FORBID_ATTR |
| T-03-02 | Drop error "Please drop an SVG file (.svg)" discloses nothing sensitive — accepted |
| T-03-03 | No file size limit in Phase 1 — accepted; browser memory is the natural limit |
| T-03-04 | ErrorBoundary renders error.message for developer debugging; accepted in Phase 1 |

No new threat surface introduced beyond what the plan's threat model covers.

## Self-Check: PASSED

Files verified present:

- [x] packages/ui/src/state/project-store.ts — FOUND
- [x] packages/ui/src/hooks/useSvgLoader.ts — FOUND
- [x] packages/ui/src/hooks/usePlayback.ts — FOUND
- [x] packages/ui/src/components/ErrorBoundary.tsx — FOUND
- [x] packages/ui/src/components/DropZone.tsx — FOUND
- [x] packages/ui/src/components/Preview.tsx — FOUND
- [x] packages/ui/src/components/Scrubber.tsx — FOUND
- [x] packages/ui/src/components/PasteArea.tsx — FOUND
- [x] packages/ui/src/components/ResourceWarningBanner.tsx — FOUND
- [x] packages/ui/src/components/RightColumnStub.tsx — FOUND
- [x] packages/ui/src/index.ts — updated with 10 re-exports

Commits verified in git log:
- 278760e: Task 1 (Zustand store, useSvgLoader, usePlayback, ErrorBoundary)
- 279f0f5: Task 2 (all React components and barrel)

TypeScript: `pnpm --filter @svg-exporter/ui exec tsc --noEmit` → exit 0

---

*Phase: 01-foundation-rasterize-seek-spike*
*Completed: 2026-04-20*
