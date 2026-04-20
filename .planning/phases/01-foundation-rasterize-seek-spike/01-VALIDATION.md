---
phase: 1
slug: foundation-rasterize-seek-spike
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-04-20
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 4.1.4 |
| **Config file** | `vitest.config.ts` (Wave 0 installs) |
| **Quick run command** | `pnpm -r test --run` |
| **Full suite command** | `pnpm -r test --run --coverage` |
| **Estimated runtime** | ~15 seconds |

---

## Sampling Rate

- **After every task commit:** Run `pnpm -r test --run`
- **After every plan wave:** Run `pnpm -r test --run --coverage`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 1-xx-01 | 01 | 1 | LOAD-01,02,03 | — | SVG bytes never leave client | unit | `pnpm -r test --run` | ✅ W0 | ⬜ pending |
| 1-xx-02 | 01 | 1 | RAST-01,02,03,04 | — | No external resource fetch at rasterize | unit | `pnpm -r test --run` | ✅ W0 | ⬜ pending |
| 1-xx-03 | 01 | 1 | DUR-01,02,03,05 | — | Duration fallback within time budget | unit | `pnpm -r test --run` | ✅ W0 | ⬜ pending |
| 1-xx-04 | 01 | 1 | PREV-01,02,03,04 | — | N/A (UI rendering) | manual | — | ✅ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `packages/core/src/__tests__/svg-parser.test.ts` — stubs for LOAD-01, LOAD-02, LOAD-03 (Plan 01-01 Task 2)
- [x] `packages/core/src/__tests__/duration-detector.test.ts` — stubs for DUR-01, DUR-02, DUR-03, DUR-05 (Plan 01-01 Task 2)
- [x] `packages/core/src/__tests__/resource-inliner.test.ts` — stubs for RAST-01, RAST-04 (Plan 01-01 Task 2)
- [x] `vitest` install in packages/core — `packages/core/vitest.config.ts` created in Plan 01-01 Task 2

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| SMIL rasterize frame-identical output across Chrome/Firefox/Safari | RAST-02, RAST-03 | Requires browser canvas comparison — no headless SMIL in jsdom | Load compound SVG, seek to same frame, compare canvas PNG in devtools across 3 browsers |
| Preview scrubber drag behavior | UX-01, UX-03 | DOM interaction, visual timing | Load animated SVG, drag scrubber thumb, verify SVG frame matches timeline position |
| Drag-and-drop SVG file load | LOAD-01 | File drag APIs not in Node | Drag a valid SVG file, verify preview renders |
| Invalid SVG error state | LOAD-05 | Requires live browser rendering | Drop malformed XML, verify error message is displayed |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 15s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
