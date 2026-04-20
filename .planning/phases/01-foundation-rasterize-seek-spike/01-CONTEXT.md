# Phase 1: Foundation + Rasterize-Seek Spike - Context

**Gathered:** 2026-04-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Scaffold the pnpm monorepo, build the SVG parsing + duration detection + SMIL rasterization pipeline, and ship a working preview with scrubber. This phase's single most important job is validating that `svg.setCurrentTime(t)` → rasterize-to-canvas produces frame-accurate, pixel-identical output across Chrome, Firefox, and Safari. If it doesn't, the project pivots before anything else is built.

**In scope:** Monorepo scaffold, SVG loading (drag-drop / picker / paste), SVG parsing, duration detection (LCM + fallback), SMIL rasterization pipeline, preview with aspect-preserving rendering and timeline scrubber, empty + error states, unit tests for core packages.

**Out of scope:** Encoding (Phase 2), color customization (Phase 3), export UX (Phase 4), Tauri shell (Phase 5), deployment (Phase 6), recent-files list (Phase 3), user-override of duration (Phase 3).

</domain>

<decisions>
## Implementation Decisions

### Monorepo package scope

- **D-01:** Initialize only the packages needed for Phase 1: `apps/web`, `packages/core`, `packages/ui`. Create `packages/adapter` and `packages/pipeline` as empty reserved stubs (README only, no code) so the import paths are claimed and Phase 3/5 can populate them.
  `[auto] Selected: minimal scaffold — Tauri and pipeline deferred`

- **D-02:** `apps/desktop` (Tauri) is NOT initialized in Phase 1. It is scaffolded in Phase 5. The monorepo layout is ready for it, but no `src-tauri/` directory exists until then.

- **D-03:** pnpm workspaces, Vite 8 + `@vitejs/plugin-react`, TypeScript 5.2 project references across packages. Root `turbo.json` or `pnpm -r` scripts for build/test.

### Preview UI shell

- **D-04:** Phase 1 starts the **real two-column layout** — left column for the SVG preview, right column stub — using the full React component tree and Tailwind CSS class structure. No visual polish, but the component hierarchy is production-shaped so Phases 3 and 4 can populate without restructuring.
  `[auto] Selected: real layout shell, no polish`

- **D-05:** Duration value is displayed inside the scrubber component alongside the timeline bar: `{currentTime} / {totalDuration}` formatted as `0.0s / 12.0s`. This is part of PREV-03 and DUR-05.

- **D-06:** The right column shows "No SVG loaded" placeholder text in Phase 1. Color customization UI arrives in Phase 3.

### Cross-browser testing strategy

- **D-07:** Unit tests for `packages/core` run in Node via **Vitest** — duration detection (LCM, fallback), SVG parsing, resource-inliner module. These are deterministic and don't need a browser.
  `[auto] Selected: Vitest for core units`

- **D-08:** Cross-browser rasterization accuracy is validated **manually** in Phase 1 using a documented fixture set (3-5 SVG files with known SMIL timelines + expected pixel output). Fixtures live in `packages/core/fixtures/`. Document exact Chrome/Firefox/Safari versions tested and results.

- **D-09:** Playwright cross-browser automation is **deferred** — too much overhead for a spike. It's a natural addition in Phase 4 or 5 when the app is feature-complete.

### RAST-02 external resource scope

- **D-10:** The `core/resource-inliner` module is built in Phase 1 with a **warn-first, inline-where-easy** approach:
  - Inline: `data:` URIs embedded directly in `<image>` or `<use>` (already inline, trivial)
  - Inline: same-origin `<image href>` references fetchable via `fetch()` + base64
  - Warn only: cross-origin `<image>`, external `<use xlink:href>`, `@font-face` with external URL, fetched CSS
  - The warning is surfaced in the UX as an amber notice above the preview; export still proceeds but a caveat is shown.
  `[auto] Selected: warn-first with easy inline; full inliner deferred`

- **D-11:** Full resource inlining (embedded fonts, cross-origin images, `<use>` dereferencing) is a Phase 3+ enhancement, not a Phase 1 requirement.

### Worker boundary scope

- **D-12:** Phase 1 establishes the **main-thread rasterize contract**: `pauseAnimations → setCurrentTime → rAF → XMLSerializer → data URI → Image.decode → drawImage`. The output is a `canvas` element with the frame drawn. Tested via pixel hash comparison.
  `[auto] Selected: prove main-thread contract; stub worker boundary`

- **D-13:** A `RasterWorkerMessage` TypeScript interface is defined in `packages/core` to document the future worker boundary (frame time → ImageBitmap). The actual Web Worker and zero-copy `ImageBitmap` transfer are wired in Phase 2 when the encoder worker exists. RAST-03 and RAST-04 requirements are met architecturally by Phase 1 defining the contract; the wire-up lands in Phase 2.

- **D-14:** Rasterization in Phase 1 runs synchronously on the main thread for simplicity of testing. No OffscreenCanvas, no workers yet.

### Claude's Discretion

- Vitest vs Jest: Vitest is preferred (ESM-native, faster, matches Vite ecosystem). Claude decides.
- Tailwind version (v3 vs v4): Use whatever the current stable version is at scaffold time; Claude decides.
- Specific Zustand setup: Not needed in Phase 1 (no color customization yet). Defer to Phase 3.
- Error boundary strategy: Claude decides the React error boundary topology.
- Node version: >=20 LTS; Claude decides the exact `.nvmrc` / `engines` pin.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project context
- `.planning/PROJECT.md` — Core value, constraints, all key decisions (privacy-by-construction, PlatformAdapter, SMIL-only v1)
- `.planning/REQUIREMENTS.md` — Phase 1 requirements: LOAD-01/02/03/05, PREV-01..04, DUR-01/02/03/05, RAST-01..04, UX-01/03

### Research (start with SUMMARY.md)
- `.planning/research/SUMMARY.md` — Executive synthesis; recommended phase ordering rationale; top-5 risks
- `.planning/research/STACK.md` — Exact library versions (React 19.2.5, Vite 8.0.9, TypeScript 5.2.2, Zustand 5, react-colorful 5.6); monorepo layout; ffmpeg.wasm SAB strategy
- `.planning/research/ARCHITECTURE.md` — Monorepo structure, PlatformAdapter interface sketch, worker boundary, build order, CSP config
- `.planning/research/PITFALLS.md` — **Critical for Phase 1:** setCurrentTime timing model (pauseAnimations + rAF required), canvas tainting rules, SMIL deprecation status

### Roadmap
- `.planning/ROADMAP.md` — Phase 1 success criteria (5 items) and requirements list

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- None yet — greenfield. Phase 1 creates all foundational code.

### Established Patterns
- None established. Phase 1 sets the patterns: Vite + React + TypeScript, pnpm workspaces, packages/core as pure TS tested in Node.

### Integration Points
- `packages/core` → consumed by `apps/web` via workspace alias
- `packages/ui` → React components consumed by `apps/web`
- Future: `packages/adapter` (Phase 3), `packages/pipeline` (Phase 2), `apps/desktop` (Phase 5)

</code_context>

<specifics>
## Specific Ideas

- The LCM duration-detector should be implemented as a standalone pure function with a timeout: `detectDuration(svgElement, timeoutMs = 100): { duration: number, method: 'lcm' | 'fallback' }`. Unit-testable in Node by passing a parsed SMIL structure.
- For the cross-browser fixture set, include at minimum: (1) a simple single-animation SVG, (2) a compound LCM SVG (2s+3s+4s = 12s), (3) an SVG with an embedded external `<image>` to trigger the resource-inliner warn path.
- The empty state ("Drop an SVG here") should be a full-viewport drop target in the left column so the entire preview area is droppable, not just a small zone.

</specifics>

<deferred>
## Deferred Ideas

- Full resource inlining (cross-origin images, external `<use>`, `@font-face`) — Phase 3+
- Recent files list (LOAD-04) — Phase 3
- Duration user override (DUR-04) — Phase 3
- Color customization panel — Phase 3
- Export controls — Phase 2+
- Playwright cross-browser automation — Phase 4+
- Tauri desktop scaffold — Phase 5
- Zero-copy ImageBitmap worker transfer — Phase 2 (when encoder worker exists)

</deferred>

---

*Phase: 01-foundation-rasterize-seek-spike*
*Context gathered: 2026-04-20*
