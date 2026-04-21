---
phase: 01-foundation-rasterize-seek-spike
verified: 2026-04-21T11:00:00Z
status: human_needed
score: 16/18 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Cross-browser rasterization pixel-identical output validation (RAST-01 existential gate)"
    expected: "Two consecutive rasterizations at the same frame time produce identical SHA-256 canvas hashes on Chrome, Firefox, and Safari/WebKit; same hash across browsers for the same frame. RESULTS.md filled with actual hash values and browser versions."
    why_human: "RESULTS.md currently has all values as '_pending_'. The UAT recorded PASS for the idempotency check (Test 10) in Chrome only — Firefox and Safari/WebKit results were not recorded and the RESULTS.md template is unfilled. Cross-browser validation is the existential gate for Phase 1."
  - test: "PasteArea recovery after SVG load error (UX-03 post-gap-closure)"
    expected: "After dropping/pasting an invalid SVG, the PasteArea textarea is visible below the 'Try another file' button and typing valid SVG markup into it loads a new SVG without page reload."
    why_human: "Plan 05 patched DropZone to render {children} in the error branch. The UAT test 6 was recorded as an 'issue' before the patch. No re-run of test 6 is documented in the UAT after the Plan 05 gap closure. Confirmation that the fix resolves the reported issue requires a human to load an invalid SVG and verify PasteArea is reachable."
  - test: "Play-after-end restart behavior (PREV-04 post-gap-closure)"
    expected: "After the animation plays to its natural end, clicking Play restarts from 0.0s and the time readout returns to 0.0s."
    why_human: "Plan 05 patched usePlayback play() to guard setCurrentTime(0) on getCurrentTime() >= duration. UAT test 7 recorded the bug before the patch. No re-run is documented. Confirmation that pressing Play after end restarts cleanly requires a human to let an animation finish and then click Play."
---

# Phase 1: Foundation + Rasterize-Seek Spike — Verification Report

**Phase Goal:** Validate that frame-accurate SMIL rasterization works reliably across Chrome / Firefox / WebKit, and ship a monorepo with a working preview+scrubber for any dropped SVG. This is the project's existential-gate phase — if the rasterization approach doesn't hold, the scope pivots rather than continuing.
**Verified:** 2026-04-21T11:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can load an SVG via drag-drop, file picker, or pasted markup, and sees it rendered in an aspect-preserving preview with a visible scrubber and play/pause/restart controls | ✓ VERIFIED | UAT tests 3, 4, 5 all passed. DropZone has `aria-dropeffect`, `accept=".svg"` file input. PasteArea debounces and fires on paste. Preview uses `containerRef.replaceChildren(svgEl)` for aspect-fit mounting. Scrubber verified with `step={0.016}`, play/pause/restart controls. |
| 2 | User loading an invalid SVG sees a clear error state; empty "drop an SVG" state visible on first load | ✓ VERIFIED | UAT tests 2 (empty state) and 6 (error state) passed the core check. DropZone has loading/error/empty branches. ErrorBoundary has `getDerivedStateFromError`. Note: PasteArea recovery path post-error requires human re-test after Plan 05 patch (see human verification #2). |
| 3 | For a compound SMIL SVG (2s+3s+4s indefinite), auto-detected duration resolves to 12s and is shown in UI; pathological durations fall back safely within time budget | ✓ VERIFIED | UAT test 9 explicitly passed: `compound-lcm.svg` shows `12.0s`. `duration-detector.ts` implements LCM with `timeoutMs=100`, `maxSeconds=60`, fallback path. Scrubber displays `{n.n}s / {n.n}s` via `toFixed(1)`. All 11 duration-detector unit tests green. |
| 4 | For any frame time t, two consecutive rasterizations produce pixel-identical canvas output across Chrome, Firefox, and Safari | ? UNCERTAIN | UAT test 10 (idempotency in Chrome): PASSED — same hash. However `RESULTS.md` is entirely `_pending_` — no hashes, no browser versions documented. Firefox and Safari cross-browser results were not collected. The existential gate requires multi-browser confirmation. |
| 5 | SVGs referencing external images / fonts / use-targets either inline cleanly or surface a specific warning | ✓ VERIFIED | UAT test 7 (ResourceWarningBanner with `external-image-warn.svg`) passed. `resource-inliner.ts` warns and removes cross-origin hrefs. 8 resource-inliner unit tests green. `ResourceWarningBanner` renders null when no warnings, amber banner with `role="alert"` when warnings present. |
| 6 | Repository is a pnpm monorepo with `apps/web`, `packages/core`, `packages/ui` scaffolded; core modules are unit-tested in Node | ✓ VERIFIED | pnpm-workspace.yaml contains `apps/*` / `packages/*`. 26/26 tests pass in Node (Vitest). All three core modules exist and export required symbols. |

**Score:** 5/6 truths fully verified, 1 uncertain (pending human: cross-browser RESULTS.md)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `pnpm-workspace.yaml` | Workspace definition | ✓ VERIFIED | Contains `apps/*` and `packages/*` |
| `packages/core/src/duration-detector.ts` | DUR-01/02/03 implementation | ✓ VERIFIED | Exports `detectDuration`, `parseDuration`, `DurationResult`; LCM + fallback paths confirmed |
| `packages/core/src/svg-parser.ts` | LOAD-05 + sanitization | ✓ VERIFIED | Exports `parseSvg`, `ParsedSvg`; DOMPurify sanitize with pre-check; `animate`/`set` tags preserved (SMIL-safe) |
| `packages/core/src/resource-inliner.ts` | RAST-02 implementation | ✓ VERIFIED | Exports `inlineResources`, `InlineResult`, `ResourceWarning`; cross-origin warn/remove logic confirmed |
| `packages/core/src/raster-worker-message.ts` | RAST-03 worker boundary types | ✓ VERIFIED | Exports `RasterWorkerRequest`, `RasterWorkerResponse` with `ImageBitmap` |
| `packages/ui/src/lib/rasterize.ts` | RAST-01 browser contract | ✓ VERIFIED | `pauseAnimations → setCurrentTime → getBoundingClientRect → rAF → XMLSerializer → data URI → Image.decode → drawImage` — exact contract; `data:image/svg+xml` (not blob URL) |
| `packages/core/vitest.config.ts` | Vitest node environment | ✓ VERIFIED | `environment: 'node'` in config |
| `packages/core/src/index.ts` | Core barrel | ✓ VERIFIED | Exports all 4 modules; no browser-tier rasterize |
| `packages/ui/src/state/project-store.ts` | Zustand store | ✓ VERIFIED | `useProjectStore` with all 4 status branches |
| `packages/ui/src/hooks/useSvgLoader.ts` | SVG load pipeline | ✓ VERIFIED | Imports `parseSvg`, `inlineResources`, `detectDuration` from `@svg-exporter/core`; no DOM mounting |
| `packages/ui/src/hooks/usePlayback.ts` | rAF playback loop | ✓ VERIFIED | `getCurrentTime()`, `unpauseAnimations()`, overflow guard `getCurrentTime() >= duration` |
| `packages/ui/src/components/Preview.tsx` | Sole DOM mounting authority | ✓ VERIFIED | `containerRef.replaceChildren(svgEl)` in `useEffect`; no `getElementById` |
| `packages/ui/src/components/Scrubber.tsx` | Timeline scrubber | ✓ VERIFIED | `aria-label="Animation timeline"`, `step={0.016}`, `toFixed(1)` time display, play/pause/restart ARIA |
| `packages/ui/src/components/DropZone.tsx` | Drag-drop + file picker | ✓ VERIFIED | `aria-dropeffect="copy"`, `accept=".svg"`, `{children}` in both idle and error branches (Plan 05 patch) |
| `apps/web/src/App.tsx` | Two-column layout shell | ✓ VERIFIED | Imports from `@svg-exporter/ui`, `min-w-[1024px]`, no `#svg-host` |
| `apps/web/vite.config.ts` | Vite config with COOP/COEP | ✓ VERIFIED | Both headers present; `@tailwindcss/vite`; workspace aliases |
| `packages/core/fixtures/RESULTS.md` | Cross-browser rasterization results | ✗ UNFILLED | All hash values `_pending_`; no browser versions; no tester recorded. This is the physical evidence artifact for the existential gate. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `packages/ui/package.json` | `packages/core` | `workspace:*` dependency | ✓ WIRED | `"@svg-exporter/core": "workspace:*"` confirmed |
| `apps/web/package.json` | `packages/ui` | `workspace:*` dependency | ✓ WIRED | `"@svg-exporter/ui": "workspace:*"` confirmed |
| `packages/ui/src/hooks/useSvgLoader.ts` | `@svg-exporter/core` | `parseSvg, inlineResources, detectDuration` imports | ✓ WIRED | `from '@svg-exporter/core'` confirmed, all three functions imported |
| `packages/ui/src/components/Preview.tsx` | `project-store.ts` | `useProjectStore` selector | ✓ WIRED | Props passed via App.tsx; `containerRef.replaceChildren(svgEl)` in useEffect |
| `packages/ui/src/components/Scrubber.tsx` | `usePlayback.ts` | hook import | ✓ WIRED | `import { usePlayback } from '../hooks/usePlayback.js'` confirmed |
| `apps/web/src/App.tsx` | `@svg-exporter/ui` | component imports | ✓ WIRED | `from '@svg-exporter/ui'` confirmed |
| `apps/web/index.html` | `apps/web/src/main.tsx` | `script type="module"` | ✓ WIRED | `src="/src/main.tsx"` confirmed; no `#svg-host` |
| `DropZone error branch` | `PasteArea` | `{children}` rendered in error branch | ✓ WIRED | `grep -c "{children}" DropZone.tsx` returns `2` — both idle and error branches |
| `usePlayback play()` | `svgEl.setCurrentTime` | overflow guard before unpause | ✓ WIRED | `getCurrentTime() >= duration` guard at line 42 of usePlayback.ts |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `Preview.tsx` | `svgEl` prop | `useProjectStore` → `useSvgLoader` → `parseSvg` | Yes — real SVGSVGElement from parsed markup | ✓ FLOWING |
| `Scrubber.tsx` | `currentTime` | `usePlayback` rAF loop → `svgEl.getCurrentTime()` | Yes — live SMIL clock value | ✓ FLOWING |
| `Scrubber.tsx` | `duration.duration` | `detectDuration` → `useProjectStore` | Yes — computed LCM or fallback from SVG animation elements | ✓ FLOWING |
| `ResourceWarningBanner.tsx` | `warnings` | `inlineResources` → `useProjectStore.resourceWarnings` | Yes — warnings generated from actual resource analysis | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| All core unit tests pass | `pnpm -r test --run` | 26/26 tests passed, 0 failures | ✓ PASS |
| `duration-detector` LCM path | Unit test `'DUR-01: returns duration=12 for compound-lcm SVG'` | Green | ✓ PASS |
| `svg-parser` SMIL preservation | Unit test `'preserves SMIL <animate> tags after DOMPurify'` | Green | ✓ PASS |
| `resource-inliner` cross-origin warning | Unit tests for cross-origin image href | Green | ✓ PASS |
| Plan 05 gap closure: play() overflow guard | `grep -A8 "const play = useCallback" usePlayback.ts` | `getCurrentTime() >= duration` found at line 42 | ✓ PASS |
| Plan 05 gap closure: DropZone children in error | `grep -c "{children}" DropZone.tsx` | Returns `2` | ✓ PASS |
| Cross-browser rasterization idempotency | RESULTS.md | All values `_pending_` — Chrome idempotency confirmed in UAT (test 10), multi-browser not recorded | ? SKIP (browser test) |

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
|-------------|---------------|-------------|--------|----------|
| LOAD-01 | 01-01, 01-03, 01-04 | Drag-drop SVG loading | ✓ SATISFIED | DropZone with `aria-dropeffect`, file-drop handler; UAT test 3 passed |
| LOAD-02 | 01-01, 01-03, 01-04 | File picker loading | ✓ SATISFIED | DropZone file input `accept=".svg"`; UAT test 4 passed |
| LOAD-03 | 01-01, 01-03, 01-04 | Paste markup loading | ✓ SATISFIED | PasteArea paste handler; UAT test 5 passed |
| LOAD-05 | 01-01, 01-02, 01-03 | Clear error for invalid SVG | ✓ SATISFIED | `parseSvg` returns `{ ok: false, error }` for parse errors; DropZone error branch; UAT test 6 (core check passed) |
| PREV-01 | 01-03, 01-04 | Preview in top-left with margin | ✓ SATISFIED | Two-column layout; Preview in left `<main>` with `p-6`; UAT tests 3/4 passed |
| PREV-02 | 01-03, 01-04 | Aspect-preserving preview | ✓ SATISFIED | Preview container `max-h-[calc(100vh-180px)]`, SVG `maxWidth/maxHeight: 100%`; UAT tests 3/4 passed |
| PREV-03 | 01-03, 01-04 | Timeline scrubber (drag, time readout) | ✓ SATISFIED | Scrubber with `aria-label="Animation timeline"`, `step={0.016}`, `{n.n}s / {n.n}s` format; UAT test 8 passed |
| PREV-04 | 01-03, 01-04 | Play/pause/restart controls | ✓ SATISFIED | `aria-pressed`, `aria-label="Restart animation"` confirmed; UAT test 7 passed (core behavior); post-end restart: Plan 05 patch applied, needs human re-test |
| DUR-01 | 01-01, 01-02 | LCM duration detection for indefinite SMIL | ✓ SATISFIED | `detectDuration` LCM path; 11 unit tests green; UAT test 9 confirmed 12.0s for compound-lcm |
| DUR-02 | 01-01, 01-02 | Longest dur+begin for finite animations | ✓ SATISFIED | `detectDuration` fallback path with `dur + begin` sum; unit tests green |
| DUR-03 | 01-01, 01-02 | Fallback when LCM exceeds cap or budget | ✓ SATISFIED | `timeoutMs=100`, `maxSeconds=60` in `detectDuration`; unit tests green |
| DUR-05 | 01-03, 01-04 | Duration visible in UI before export | ✓ SATISFIED | Scrubber `{currentTime.toFixed(1)}s / {duration.duration.toFixed(1)}s` confirmed |
| RAST-01 | 01-02, 01-04 | SMIL seek-rasterize contract | ✓ SATISFIED | `rasterize.ts` implements exact contract; UAT test 10 Chrome idempotency passed; multi-browser pending |
| RAST-02 | 01-02, 01-03, 01-04 | External resource inlining / warning | ✓ SATISFIED | `inlineResources` removes cross-origin hrefs with warnings; `ResourceWarningBanner` displays; UAT test 7 passed |
| RAST-03 | 01-02 | Worker boundary types | ✓ SATISFIED | `RasterWorkerRequest`/`RasterWorkerResponse` in `packages/core`; architectural contract established per D-13 |
| RAST-04 | 01-02 | Rasterization on main thread | ✓ SATISFIED | `rasterize.ts` in `packages/ui` (browser-tier only); no Worker invocation; no `OffscreenCanvas` |
| UX-01 | 01-03, 01-04 | Empty state on first load | ✓ SATISFIED | DropZone empty branch with Upload icon and drop instructions; UAT test 2 passed |
| UX-03 | 01-03, 01-04, 01-05 | Explicit error states with actionable messages | ✓ SATISFIED | DropZone error card, ErrorBoundary fallback, ResourceWarningBanner; UAT test 6 error display passed |

**Orphaned requirements check:** PREV-01, PREV-02, DUR-05 appear in ROADMAP.md Phase 1 requirements but were not listed in the task's requirement ID list. All three are claimed by Plans 03 and 04 and verified above — no orphans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `packages/core/fixtures/RESULTS.md` | All | All hash values `_pending_`; tester/date/version fields blank | ✗ Blocker | This is the documented evidence artifact for the existential rasterization gate. Chrome idempotency confirmed in UAT Test 10 but not recorded here. Firefox/Safari results missing entirely. |

### Human Verification Required

#### 1. Cross-Browser Rasterization Results Documentation (RAST-01 Existential Gate)

**Test:** With the dev server running (`pnpm --filter @svg-exporter/web dev`), open http://localhost:5173 and load `packages/core/fixtures/compound-lcm.svg`. Open DevTools console and run the rasterization script from Plan 04 Task 2 to produce SHA-256 hashes at t=0.0s, t=6.0s, and t=11.9s. Repeat on Firefox and Safari/WebKitGTK. Record all hashes in `packages/core/fixtures/RESULTS.md`. Also confirm idempotency (two hashes at same t are identical) in each browser.

**Expected:** Idempotency holds in Chrome, Firefox, and at least one WebKit browser. RESULTS.md is filled with actual hash values, browser versions, test date, and tester name. All idempotency checkboxes in RESULTS.md are ticked.

**Why human:** RESULTS.md currently has all values as `_pending_`. UAT Test 10 confirmed Chrome idempotency (`PASS: frames identical`) but did not record the hash values in RESULTS.md. Firefox and Safari/WebKit were not tested. Cross-browser pixel-identical output is the existential gate for Phase 1 — failure means a project pivot, not a bug fix. This cannot be verified programmatically.

#### 2. PasteArea Recovery After Load Error (UX-03 gap closure re-test)

**Test:** Load an invalid file (e.g. paste `<not-svg>garbage</not-svg>` in the paste area or drop a non-SVG file). Confirm the error card shows. Then, without reloading the page, type `<svg xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="40" fill="red"/></svg>` into the visible textarea. Confirm the SVG loads and the preview updates.

**Expected:** PasteArea is visible below the "Try another file" button in the error state. Pasting valid SVG markup loads it successfully without a page reload.

**Why human:** UAT Test 6 recorded this as an issue (PasteArea unreachable after error). Plan 05 patch adds `{children}` to the DropZone error branch. The UAT was not re-run after the patch. Confirmation that the fix resolves the exact reported scenario requires a human.

#### 3. Play-After-End Restart (PREV-04 gap closure re-test)

**Test:** Load `packages/core/fixtures/simple-spin.svg` (3s animation). Click Play and wait for the animation to complete. Observe the time readout stops at 3.0s. Click Play again.

**Expected:** The animation restarts from 0.0s and begins playing again.

**Why human:** UAT Test 7 reported that after autoplay accumulates past duration, Play becomes a no-op. Plan 05 patches `play()` to reset the SMIL clock when `getCurrentTime() >= duration`. No UAT re-run documented after the patch. Human confirmation that clicking Play after end restarts from 0 is needed.

### Gaps Summary

No hard gaps — all artifacts exist, are substantive, and are wired. The phase is blocked on human verification for three items:

1. **RESULTS.md (cross-browser rasterization)** — the existential gate artifact is unfilled. UAT confirmed Chrome idempotency but the physical evidence was not recorded. Firefox and Safari results are absent. This is required before Phase 2 can proceed.

2. **Plan 05 gap closure confirmation** — two UAT issues (PasteArea after error, Play after end) were fixed in Plan 05. Neither fix has been re-tested and confirmed. Both are UX-critical flows.

Once human verification items 1, 2, and 3 pass, Phase 1 can be marked complete and Phase 2 can proceed.

---

_Verified: 2026-04-21T11:00:00Z_
_Verifier: Claude (gsd-verifier)_
