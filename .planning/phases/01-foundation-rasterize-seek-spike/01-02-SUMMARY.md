---
phase: 01-foundation-rasterize-seek-spike
plan: "02"
subsystem: core-logic
tags: [typescript, vitest, smil, dompurify, svg, duration-detection, resource-inliner, rasterization]

# Dependency graph
requires:
  - 01-01 (pnpm monorepo scaffold, packages/core Vitest config, test stubs)
provides:
  - packages/core/src/duration-detector.ts — DUR-01/02/03 implementation
  - packages/core/src/svg-parser.ts — LOAD-05 + DOMPurify sanitization
  - packages/core/src/resource-inliner.ts — RAST-02 warn-first resource inlining
  - packages/core/src/raster-worker-message.ts — D-13 RAST-03 worker boundary types
  - packages/ui/src/lib/rasterize.ts — RAST-01 browser-tier rasterization contract
  - packages/core/src/index.ts — full barrel export of all public APIs
  - All packages/core unit tests green (24 tests across 3 files)
affects:
  - 01-03 (React UI shell — imports parseSvg, detectDuration, inlineResources from packages/core)
  - 01-04 (rasterization pipeline — uses rasterizeFrame from packages/ui/src/lib/rasterize.ts)

# Tech tracking
tech-stack:
  added:
    - dompurify 3.4.0 (added to packages/core dependencies — was only in packages/ui before)
    - "@types/dompurify 3.2.0 (added to packages/core devDependencies)"
  patterns:
    - "TDD RED/GREEN per task: stubs → failing tests → implementation → green"
    - "Pre-validate raw XML with DOMParser before DOMPurify sanitization (DOMPurify heals malformed markup)"
    - "xlink:href namespace-aware reads via getAttributeNS('http://www.w3.org/1999/xlink', 'href')"
    - "Browser-only APIs (requestAnimationFrame, XMLSerializer, Image, document.createElement) confined to packages/ui"
    - "packages/core stays Node-compatible — no browser globals anywhere in core"

key-files:
  created:
    - packages/core/src/duration-detector.ts
    - packages/core/src/svg-parser.ts
    - packages/core/src/resource-inliner.ts
    - packages/core/src/raster-worker-message.ts
    - packages/ui/src/lib/rasterize.ts
  modified:
    - packages/core/src/index.ts
    - packages/core/src/__tests__/duration-detector.test.ts
    - packages/core/src/__tests__/svg-parser.test.ts
    - packages/core/src/__tests__/resource-inliner.test.ts
    - packages/core/package.json

key-decisions:
  - "parseSvg validates raw XML with DOMParser before DOMPurify (DOMPurify heals malformed markup, masking parse errors)"
  - "xlink:href read via getAttributeNS not getAttribute — SVG 1.1 namespaced attributes require NS-aware API in jsdom"
  - "rasterize.ts placed in packages/ui (not packages/core) — browser-only APIs would break Node-based Vitest"
  - "makeSvg test helper includes xmlns:xlink declaration — required for xlink:href to survive jsdom's XML parser"

# Metrics
duration: 6min
completed: "2026-04-20"
---

# Phase 1 Plan 02: Core Logic Implementation Summary

**Four production modules in packages/core (svg-parser, duration-detector, resource-inliner, raster-worker-message) plus browser-tier rasterize.ts in packages/ui — all 24 unit tests green**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-04-20T15:58:50Z
- **Completed:** 2026-04-20T16:05:22Z
- **Tasks:** 2
- **Files modified:** 10 (5 created, 5 modified)

## Accomplishments

- `parseDuration` handles all SMIL time formats: metric suffixes (s, ms, min), clock values (HH:MM:SS), plain numbers; returns 0 for unrecognized
- `detectDuration` implements LCM path for indefinite-repeat animations with 100ms compute budget and 60s value cap; falls back to longest `dur + begin`; minimum 5s default (DUR-01/02/03)
- `parseSvg` validates raw XML before DOMPurify sanitization (pre-check catches malformed markup that DOMPurify would otherwise heal silently); strips `<script>` and `on*` attributes (T-02-01, T-02-02)
- `inlineResources` uses warn-first approach: data: URIs pass through, same-origin images are fetched+base64, cross-origin images removed with warning, external `<use>` and `@font-face` emit warnings (RAST-02, D-10, T-02-03)
- `RasterWorkerMessage` types only — Phase 2 worker boundary contract established (D-13, RAST-03)
- `rasterizeFrame` implements exact RAST-01 contract: `pauseAnimations → setCurrentTime → getBoundingClientRect → rAF → XMLSerializer → data URI → Image.decode → drawImage` — placed in `packages/ui` to preserve `packages/core` as Node-compatible
- `hashCanvas` wraps `getImageData` in try/catch — generic error returned for tainted canvas, SecurityError detail never exposed (T-02-05)
- `packages/core/src/index.ts` updated to full barrel exporting all 4 public modules

## Task Commits

1. **Task 1: duration-detector + svg-parser** — `120d857` (feat)
2. **Task 2: resource-inliner + raster-worker-message + rasterize.ts + barrels** — `02b53f4` (feat)

## Files Created/Modified

- `packages/core/src/duration-detector.ts` — DUR-01/02/03 (exports: detectDuration, parseDuration, DurationResult)
- `packages/core/src/svg-parser.ts` — LOAD-05 (exports: parseSvg, ParsedSvg); uses DOMPurify
- `packages/core/src/resource-inliner.ts` — RAST-02 (exports: inlineResources, InlineResult, ResourceWarning)
- `packages/core/src/raster-worker-message.ts` — D-13/RAST-03 (exports: RasterWorkerRequest, RasterWorkerResponse)
- `packages/ui/src/lib/rasterize.ts` — RAST-01 browser tier (exports: rasterizeFrame, hashCanvas)
- `packages/core/src/index.ts` — barrel: re-exports all 4 core modules (no rasterize — browser-only)
- `packages/core/src/__tests__/duration-detector.test.ts` — 11 tests (was 12 todos)
- `packages/core/src/__tests__/svg-parser.test.ts` — 4 tests (was 4 todos)
- `packages/core/src/__tests__/resource-inliner.test.ts` — 8 tests (was 5 todos)
- `packages/core/package.json` — added dompurify + @types/dompurify dependencies

## Decisions Made

- **Pre-validate before DOMPurify**: `parseSvg` calls `DOMParser.parseFromString(markup, 'image/svg+xml')` on the raw input first to detect XML parse errors. DOMPurify heals malformed markup (e.g., `<svg><unclosed` becomes `<svg></svg>`), which would silently pass through an error that the user needs to see. Raw validation catches it before healing occurs.
- **xlink namespace-aware reads**: `getAttribute('xlink:href')` does not work in jsdom for SVG elements parsed as `image/svg+xml` — the attribute is stored with its namespace URI. Must use `getAttributeNS('http://www.w3.org/1999/xlink', 'href')`. Both methods tried for maximum compatibility.
- **rasterize.ts in packages/ui**: `requestAnimationFrame`, `XMLSerializer`, `Image`, `document.createElement` are browser-only globals unavailable in Node. Keeping rasterize.ts in packages/ui preserves packages/core as fully Node-compatible for Vitest (D-07 decision).
- **xmlns:xlink in test makeSvg helper**: The xlink namespace must be declared in the SVG root for `xlink:href` attributes to survive jsdom's strict XML parser. Without `xmlns:xlink="http://www.w3.org/1999/xlink"`, jsdom rejects the namespace prefix and the attribute is lost.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] DOMPurify heals malformed markup before DOMParser error detection**
- **Found during:** Task 1 (svg-parser implementation)
- **Issue:** The plan's `parseSvg` implementation (in `<action>`) ran DOMPurify first, then DOMParser. DOMPurify heals `<svg><unclosed` to `<svg></svg>` — so DOMParser never sees a parseerror. The test `'returns error for markup containing <parsererror>'` failed.
- **Fix:** Added a pre-check step: call `DOMParser.parseFromString(markup, 'image/svg+xml')` on the raw input first to detect XML errors, THEN run DOMPurify sanitization + re-parse.
- **Files modified:** packages/core/src/svg-parser.ts
- **Commit:** 120d857

**2. [Rule 1 - Bug] getAttribute('xlink:href') returns null in jsdom for namespace-qualified attributes**
- **Found during:** Task 2 (resource-inliner tests for `<use xlink:href>`)
- **Issue:** In jsdom, SVG `xlink:href` attributes parsed from `image/svg+xml` are stored under the xlink namespace. `getAttribute('xlink:href')` returns null; only `getAttributeNS('http://www.w3.org/1999/xlink', 'href')` returns the value.
- **Fix:** Added namespace-aware `getHref()` and `removeHref()` helpers in resource-inliner.ts that try `href`, then `getAttributeNS(XLINK_NS, 'href')`, then `getAttribute('xlink:href')` as fallback.
- **Files modified:** packages/core/src/resource-inliner.ts
- **Commit:** 02b53f4

**3. [Rule 1 - Bug] makeSvg helper in resource-inliner tests missing xmlns:xlink declaration**
- **Found during:** Task 2 (debugging xlink test failure)
- **Issue:** Without `xmlns:xlink="http://www.w3.org/1999/xlink"` on the SVG root, jsdom's XML parser treats `xlink:` as an undeclared namespace prefix and drops the attribute. The test helper needed to declare the namespace.
- **Fix:** Updated `makeSvg` in resource-inliner.test.ts to include `xmlns:xlink="http://www.w3.org/1999/xlink"` in the SVG root.
- **Files modified:** packages/core/src/__tests__/resource-inliner.test.ts
- **Commit:** 02b53f4

---

**Total deviations:** 3 auto-fixed bugs (all Rule 1 — implementation bugs in plan-provided code)
**Impact on plan:** All three fixes were necessary for correct operation. No scope creep.

## Known Stubs

| File | Stub | Resolved in |
|------|------|-------------|
| packages/ui/src/index.ts | Empty barrel — rasterize.ts not yet re-exported | Plan 03 |
| packages/adapter/README.md | No code — path reserved | Phase 3 |
| packages/pipeline/README.md | No code — path reserved | Phase 2 |

Note: `rasterize.ts` is intentionally NOT exported from `packages/ui/src/index.ts` yet — that barrel is populated in Plan 03 when the full UI component tree is assembled.

## Threat Surface Scan

All mitigations from the plan's `<threat_model>` were implemented:

| Threat ID | Mitigation Applied |
|-----------|-------------------|
| T-02-01 | DOMPurify `FORBID_TAGS: ['script']` + SVG profile in parseSvg |
| T-02-02 | DOMPurify `FORBID_ATTR: ['onload', 'onerror', 'onclick']` in parseSvg |
| T-02-03 | Cross-origin `<image href>` removed by inlineResources; warning emitted |
| T-02-04 | DOMPurify SVG profile handles `<foreignObject>` before inlineResources sees SVG |
| T-02-05 | hashCanvas wraps getImageData in try/catch; returns 'canvas-read-failed' string |
| T-02-06 | parseDuration returns 0 for invalid values; LCM time-boxed at 100ms |

No new threat surface introduced beyond what the plan's threat model covers.

## Self-Check: PASSED

All files verified present:

- [x] packages/core/src/duration-detector.ts — FOUND
- [x] packages/core/src/svg-parser.ts — FOUND
- [x] packages/core/src/resource-inliner.ts — FOUND
- [x] packages/core/src/raster-worker-message.ts — FOUND
- [x] packages/ui/src/lib/rasterize.ts — FOUND
- [x] packages/core/src/index.ts — updated with 4 re-exports

Commits verified in git log:
- 120d857: Task 1 (duration-detector + svg-parser)
- 02b53f4: Task 2 (resource-inliner + raster-worker-message + rasterize.ts + barrels)

Test results: `pnpm --filter @svg-exporter/core test --run` → 24 passed, 0 failed
Full suite: `pnpm -r test --run` → 24 passed, 0 failed

---

*Phase: 01-foundation-rasterize-seek-spike*
*Completed: 2026-04-20*
