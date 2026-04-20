---
phase: 01-foundation-rasterize-seek-spike
plan: "04"
subsystem: web-app
tags: [react, vite, tailwindcss, typescript, smil, integration]

# Dependency graph
requires:
  - 01-01 (pnpm monorepo scaffold, apps/web shell)
  - 01-02 (packages/core logic)
  - 01-03 (packages/ui components)
provides:
  - apps/web/vite.config.ts — Vite dev server with COOP/COEP headers, workspace aliases, Tailwind plugin
  - apps/web/index.html — HTML entry point with #root (no #svg-host)
  - apps/web/src/main.tsx — React StrictMode entry
  - apps/web/src/App.tsx — Two-column layout shell importing @svg-exporter/ui
  - apps/web/src/index.css — Tailwind v4 entry with @source workspace directives
  - apps/web/public/favicon.svg — minimal SVG favicon
affects:
  - Phase 2+ (apps/web is the integration target)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Vite resolve.alias maps @svg-exporter/core and @svg-exporter/ui directly to package src/index.ts — avoids needing TS project references at dev time"
    - "Tailwind @source directives point at packages/ui/src and packages/core/src to ensure cross-workspace class scanning"
    - "No #svg-host div in index.html — Option B mounting: Preview.useEffect is the sole DOM mounting point for svgEl"

key-files:
  created:
    - apps/web/vite.config.ts
    - apps/web/index.html
    - apps/web/src/main.tsx
    - apps/web/src/App.tsx
    - apps/web/src/index.css
    - apps/web/public/favicon.svg
  modified: []

key-decisions:
  - "Vite resolve.alias used instead of pnpm workspace symlinks for TypeScript source resolution — tsc --noEmit uses the tsconfig, Vite uses the alias; both pass without TS project references"
  - "App.tsx import extension uses .js (not .tsx) per TypeScript moduleResolution:bundler convention — allowImportingTsExtensions not enabled"

# Metrics
duration: partial (checkpoint at Task 2)
completed: "2026-04-20"
---

# Phase 1 Plan 04: apps/web Integration and Manual Validation Summary

**Task 1 complete: apps/web wired as working Vite + React app importing @svg-exporter/ui — awaiting human validation checkpoint (Task 2)**

## Status: CHECKPOINT REACHED

Task 1 (automated) is complete and committed. Task 2 is a `checkpoint:human-verify` gate requiring manual browser validation of the full Phase 1 deliverable.

## Performance

- **Started:** 2026-04-20T18:12:00Z
- **Task 1 duration:** ~3 min
- **Tasks:** 1/2 complete (Task 2 is human verification)
- **Files created:** 6

## Accomplishments

### Task 1 — apps/web wiring (complete)

- `apps/web/vite.config.ts` — Vite 8.0.9 config with:
  - `@vitejs/plugin-react` and `@tailwindcss/vite` plugins
  - `VITE_PLATFORM=browser` define
  - COOP/COEP headers on dev server (`same-origin` / `require-corp`)
  - Workspace aliases: `@svg-exporter/core` and `@svg-exporter/ui` → package `src/index.ts`
- `apps/web/index.html` — standard HTML5 entry; `#root` div only; no `#svg-host` (Option B)
- `apps/web/src/main.tsx` — `createRoot` with `StrictMode`; null-guard on `#root`
- `apps/web/src/App.tsx` — full two-column shell:
  - Imports all 8 components + 2 hooks from `@svg-exporter/ui`
  - `min-w-[1024px]` viewport minimum (UX-07)
  - Left column: `ErrorBoundary` → `ResourceWarningBanner` (conditional) → `Preview + Scrubber` (when ready) or `DropZone + PasteArea` (when not ready)
  - Right column: `RightColumnStub` placeholder
- `apps/web/src/index.css` — Tailwind v4 entry: `@import "tailwindcss"` + `@source` directives for packages/ui and packages/core
- `apps/web/public/favicon.svg` — minimal play-button favicon

**Verification passed:**
- `pnpm --filter @svg-exporter/web exec tsc --noEmit` → exit 0
- `pnpm dev` → Vite starts at http://localhost:5173/ (exit 0 on SIGTERM)
- `pnpm -r test --run` → 24/24 tests pass

## Task Commits

1. **Task 1: Create apps/web — Vite entry, App shell, and CSS** — `34c5867` (feat)

## Files Created/Modified

- `apps/web/vite.config.ts` — Vite config with COOP/COEP, workspace aliases, Tailwind plugin
- `apps/web/index.html` — HTML entry (no #svg-host)
- `apps/web/src/main.tsx` — React StrictMode entry point
- `apps/web/src/App.tsx` — two-column layout importing @svg-exporter/ui
- `apps/web/src/index.css` — Tailwind v4 entry with @source directives
- `apps/web/public/favicon.svg` — SVG favicon

## Awaiting Checkpoint: Human Validation

Task 2 is a `checkpoint:human-verify` gate. The developer must:

1. Run `pnpm --filter @svg-exporter/web dev` and visit http://localhost:5173
2. Verify all 9 manual tests (empty state, file picker, drag-drop, paste, error state, scrubber interaction, resource warning banner, SMIL rasterization idempotency)
3. Fill in `packages/core/fixtures/RESULTS.md` with at minimum Chrome idempotency hashes
4. Type "approved" (all tests pass) or "RASTERIZATION GATE FAILED: [description]" if Test 8 fails

See 01-04-PLAN.md Task 2 for full test instructions and the browser console script for the idempotency check.

## Decisions Made

- **Vite alias over TS project references**: `resolve.alias` in `vite.config.ts` maps workspace package imports directly to TypeScript source files. `tsc --noEmit` checks each package independently; Vite handles module resolution at build time. No `tsconfig.json` `references` entries needed.
- **Import extension `.js` not `.tsx`**: TypeScript with `"moduleResolution": "bundler"` expects extensionless or `.js` imports in source files when `allowImportingTsExtensions` is off. Changed `App.tsx` → `App.js` in main.tsx (auto-fix Rule 1).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `.tsx` extension in import path not allowed without `allowImportingTsExtensions`**
- **Found during:** Task 1 (tsc --noEmit check)
- **Issue:** Plan action code had `import App from './App.tsx'`. TypeScript 5.2.2 with `moduleResolution: bundler` and no `allowImportingTsExtensions` flag rejects `.tsx` extensions in import paths.
- **Fix:** Changed to `import App from './App.js'` — Vite resolves `.js` to `.tsx` at build time.
- **Files modified:** apps/web/src/main.tsx
- **Commit:** 34c5867

## Known Stubs

| File | Stub | Resolved in |
|------|------|-------------|
| apps/web/src/App.tsx → RightColumnStub | "No SVG loaded" placeholder | Phase 3 |
| packages/core/fixtures/RESULTS.md | All results pending manual testing | Manual fill at checkpoint |

## Threat Surface Scan

Threat mitigations from the plan's `<threat_model>` applied:

| Threat ID | Mitigation Applied |
|-----------|-------------------|
| T-04-01 | VITE_PLATFORM=browser is a build-time constant; not sensitive |
| T-04-02 | App.tsx passes svgEl from Zustand store to Preview — svgEl is already DOMPurify-sanitized by useSvgLoader before reaching the store |
| T-04-03 | COOP/COEP set in dev server headers — accepted for dev |
| T-04-04 | No raw SVG markup reaches App.tsx — only the sanitized SVGSVGElement from useSvgLoader via store |

No new threat surface beyond the plan's threat model.

## Self-Check: PASSED

Files verified present:
- [x] apps/web/vite.config.ts — FOUND, contains COOP/COEP
- [x] apps/web/index.html — FOUND, contains #root, no #svg-host
- [x] apps/web/src/main.tsx — FOUND, contains StrictMode
- [x] apps/web/src/App.tsx — FOUND, contains @svg-exporter/ui imports, min-w-[1024px]
- [x] apps/web/src/index.css — FOUND, contains @import tailwindcss, @source
- [x] apps/web/public/favicon.svg — FOUND

Commit verified in git log:
- 34c5867: feat(01-04): wire apps/web — Vite entry, App shell, CSS, favicon

TypeScript: `pnpm --filter @svg-exporter/web exec tsc --noEmit` → exit 0
Tests: `pnpm -r test --run` → 24/24 pass

---

*Phase: 01-foundation-rasterize-seek-spike*
*Status: Partial — checkpoint at Task 2 (human verification)*
*Task 1 completed: 2026-04-20*
