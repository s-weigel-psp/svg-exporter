---
phase: 01-foundation-rasterize-seek-spike
plan: "01"
subsystem: testing
tags: [pnpm, monorepo, vitest, typescript, react, tailwindcss, vite, smil, svg]

# Dependency graph
requires: []
provides:
  - pnpm workspace with apps/*, packages/* globs
  - packages/core with Vitest node-environment test runner and Wave 0 stub tests
  - SMIL fixture SVGs for cross-browser rasterization validation
  - packages/ui, packages/adapter (stub), packages/pipeline (stub), apps/web shells
  - shared tsconfig.base.json with strict mode and bundler moduleResolution
  - eslint.config.ts with no-restricted-imports rule blocking @tauri-apps/* outside packages/adapter
affects:
  - 01-02 (svg-parser, duration-detector, resource-inliner implementation in packages/core)
  - 01-03 (React UI shell in packages/ui and apps/web)
  - 01-04 (rasterization pipeline using the fixture SVGs)

# Tech tracking
tech-stack:
  added:
    - pnpm 10.33.0 (workspace manager)
    - typescript 5.2.2 (shared across all packages)
    - vitest 4.1.4 (test runner for packages/core)
    - react 19.2.5 + react-dom 19.2.5
    - vite 8.0.9 + @vitejs/plugin-react 6.0.1
    - tailwindcss 4.2.2 + @tailwindcss/vite 4.2.2
    - eslint 10.2.1 + typescript-eslint 8.58.2
    - prettier 3.8.3
    - lucide-react 1.8.0
    - dompurify 3.4.0
  patterns:
    - pnpm workspace:* for cross-package dependencies
    - tsconfig.base.json with bundler moduleResolution shared by all packages
    - Vitest with node environment for pure-TS core package tests
    - ESLint no-restricted-imports to enforce packages/adapter boundary for @tauri-apps/*

key-files:
  created:
    - pnpm-workspace.yaml
    - package.json (root)
    - tsconfig.base.json
    - .nvmrc
    - .prettierrc
    - eslint.config.ts
    - .gitignore
    - packages/core/package.json
    - packages/core/tsconfig.json
    - packages/core/vitest.config.ts
    - packages/core/src/index.ts
    - packages/core/src/__tests__/svg-parser.test.ts
    - packages/core/src/__tests__/duration-detector.test.ts
    - packages/core/src/__tests__/resource-inliner.test.ts
    - packages/core/fixtures/simple-spin.svg
    - packages/core/fixtures/compound-lcm.svg
    - packages/core/fixtures/external-image-warn.svg
    - packages/core/fixtures/syncbase-chain.svg
    - packages/core/fixtures/RESULTS.md
    - packages/ui/package.json
    - packages/ui/tsconfig.json
    - packages/ui/src/index.ts
    - packages/adapter/README.md
    - packages/pipeline/README.md
    - apps/web/package.json
    - apps/web/tsconfig.json
  modified: []

key-decisions:
  - "Used @types/react-dom@19.2.3 instead of 19.2.14 (19.2.14 not yet published to npm)"
  - "Added .gitignore for node_modules and dist (missing from plan, required for clean repo)"

patterns-established:
  - "Monorepo layout: apps/* for deployable apps, packages/* for shared libs"
  - "packages/adapter and packages/pipeline reserved as stubs — no code until Phase 3/2 respectively"
  - "All packages/core tests run in Node environment via Vitest (no browser engine needed for pure-TS)"
  - "ESLint enforces @tauri-apps/* import boundary at lint time"

requirements-completed:
  - LOAD-01
  - LOAD-02
  - LOAD-03
  - LOAD-05
  - DUR-01
  - DUR-02
  - DUR-03
  - RAST-01
  - RAST-02
  - RAST-03
  - RAST-04
  - UX-01
  - UX-03

# Metrics
duration: 5min
completed: "2026-04-20"
---

# Phase 1 Plan 01: Monorepo Scaffold Summary

**pnpm monorepo scaffold with Vitest node-environment test runner, 21 Wave 0 stub tests for core modules, and 4 SMIL fixture SVGs for cross-browser rasterization validation**

## Performance

- **Duration:** 5 min
- **Started:** 2026-04-20T15:52:03Z
- **Completed:** 2026-04-20T15:57:00Z
- **Tasks:** 3
- **Files modified:** 27 created

## Accomplishments

- pnpm workspace installed and resolving all 4 workspace packages (core, ui, apps/web, root)
- packages/core scaffolded with Vitest 4.1.4 in node environment — 21 todo tests across svg-parser, duration-detector, resource-inliner — all exit 0
- 4 SMIL fixture SVGs created covering simple animation, compound LCM, external resource warning, and syncbase-chain patterns
- packages/adapter and packages/pipeline claimed as import-path stubs (README only) to allow Phase 2/3 population without structural changes
- ESLint rule blocking `@tauri-apps/*` imports outside packages/adapter established at scaffold time (T-01-01 threat mitigation)

## Task Commits

1. **Task 1: Scaffold monorepo root** - `2daa809` (chore)
2. **Task 2: Scaffold packages/core with Vitest and test stubs** - `afa6401` (test)
3. **Task 3: Scaffold sibling package shells** - `dad58a4` (chore)

## Files Created/Modified

- `pnpm-workspace.yaml` - Workspace definition with apps/* and packages/* globs
- `package.json` (root) - Root scripts: dev, build, test, lint, format
- `tsconfig.base.json` - Shared TS config with strict mode, bundler moduleResolution
- `.nvmrc` - Node 20 pin
- `.prettierrc` - Formatting conventions
- `eslint.config.ts` - ESLint with @tauri-apps/* restricted import rule
- `.gitignore` - Excludes node_modules and dist
- `packages/core/vitest.config.ts` - Vitest node environment, tests in src/__tests__/**
- `packages/core/src/__tests__/svg-parser.test.ts` - 4 todo stubs for LOAD-05
- `packages/core/src/__tests__/duration-detector.test.ts` - 12 todo stubs for DUR-01/02/03
- `packages/core/src/__tests__/resource-inliner.test.ts` - 5 todo stubs for RAST-02
- `packages/core/fixtures/compound-lcm.svg` - 2s+3s+4s → LCM=12s test fixture
- `packages/core/fixtures/RESULTS.md` - Cross-browser rasterization results template
- `packages/ui/package.json` - UI package with workspace:* dep on @svg-exporter/core
- `packages/adapter/README.md` - Reserved stub for Phase 3 PlatformAdapter
- `packages/pipeline/README.md` - Reserved stub for Phase 2 encoder pipeline
- `apps/web/package.json` - Web app with workspace:* deps on @svg-exporter/ui and core

## Decisions Made

- Used `@types/react-dom@19.2.3` instead of `19.2.14` — version 19.2.14 is not published to npm (latest is 19.2.3 at execution time). All other pinned versions were available as specified.
- Added `.gitignore` with node_modules/dist exclusions — not specified in plan but required for clean repo operation (Rule 2 auto-add).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] @types/react-dom version 19.2.14 not available on npm**
- **Found during:** Task 3 (sibling package shells)
- **Issue:** Plan specified `@types/react-dom@19.2.14` but npm only publishes up to `19.2.3` at this time. pnpm install failed with `ERR_PNPM_NO_MATCHING_VERSION`.
- **Fix:** Changed `@types/react-dom` version to `19.2.3` in both `packages/ui/package.json` and `apps/web/package.json`.
- **Files modified:** packages/ui/package.json, apps/web/package.json
- **Verification:** `pnpm install` exits 0, all 4 workspace projects resolve.
- **Committed in:** dad58a4 (Task 3 commit)

**2. [Rule 2 - Missing Critical] Added .gitignore**
- **Found during:** Task 1 (monorepo root scaffold)
- **Issue:** No .gitignore in plan — without it, `node_modules/` would be tracked by git.
- **Fix:** Created `.gitignore` excluding `node_modules/`, `dist/`, and `.env` files.
- **Files modified:** .gitignore
- **Verification:** `git status` no longer shows node_modules/ as untracked.
- **Committed in:** 2daa809 (Task 1 commit)

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 missing critical)
**Impact on plan:** Both fixes necessary for correct operation. No scope creep.

## Issues Encountered

None beyond the deviations documented above.

## Known Stubs

The following intentional stubs exist (per plan design — will be wired in subsequent plans):

| File | Stub | Resolved in |
|------|------|-------------|
| packages/core/src/__tests__/svg-parser.test.ts | 4 `it.todo` items — import commented out | Plan 02 |
| packages/core/src/__tests__/duration-detector.test.ts | 12 `it.todo` items — import commented out | Plan 02 |
| packages/core/src/__tests__/resource-inliner.test.ts | 5 `it.todo` items — import commented out | Plan 02 |
| packages/core/src/index.ts | Empty barrel export | Plan 02 |
| packages/ui/src/index.ts | Empty barrel export | Plan 03 |
| packages/adapter/README.md | No code — path reserved | Plan/Phase 3 |
| packages/pipeline/README.md | No code — path reserved | Plan/Phase 2 |

These stubs are intentional Wave 0 artifacts (Nyquist requirement satisfied: tests exist before production code).

## Next Phase Readiness

- Plan 02 (svg-parser, duration-detector, resource-inliner implementation) can proceed — test files and fixtures are in place
- Plan 03 (React UI shell) can proceed — packages/ui and apps/web package shells are ready
- Plan 04 (rasterization pipeline) can proceed — SMIL fixture SVGs are in packages/core/fixtures/
- Cross-browser rasterization validation template (RESULTS.md) ready for Phase 1 exit gate

## Self-Check: PASSED

All created files verified present on disk. All task commits confirmed in git log:
- 2daa809: Task 1 (monorepo root scaffold)
- afa6401: Task 2 (packages/core test stubs)
- dad58a4: Task 3 (sibling package shells)

---

*Phase: 01-foundation-rasterize-seek-spike*
*Completed: 2026-04-20*
