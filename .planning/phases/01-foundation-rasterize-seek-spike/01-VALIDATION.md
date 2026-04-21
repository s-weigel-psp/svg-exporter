---
phase: 1
slug: foundation-rasterize-seek-spike
status: audited
nyquist_compliant: partial
wave_0_complete: true
created: 2026-04-20
audited: 2026-04-21
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 4.1.4 |
| **Config file** | `packages/core/vitest.config.ts` |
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
| 1-01-01 | 01 | 1 | LOAD-05 | T-02-01, T-02-02 | DOMPurify strips `<script>` + `on*` attrs | unit | `pnpm -r test --run` | ✅ | ✅ green |
| 1-01-02 | 01 | 1 | RAST-01 (sanitize path) | T-02-01 | SMIL `<animate>`/`<set>` survive DOMPurify | unit | `pnpm -r test --run` | ✅ | ✅ green |
| 1-01-03 | 01 | 1 | RAST-02 | T-02-03 | Cross-origin `<image>` removed with warning | unit | `pnpm -r test --run` | ✅ | ✅ green |
| 1-01-04 | 01 | 1 | DUR-01 | — | LCM=12s for 2s+3s+4s indefinite animations | unit | `pnpm -r test --run` | ✅ | ✅ green |
| 1-01-05 | 01 | 1 | DUR-02 | — | Fallback to longest dur+begin for finite | unit | `pnpm -r test --run` | ✅ | ✅ green |
| 1-01-06 | 01 | 1 | DUR-03 | — | LCM cap → fallback when LCM exceeds maxSeconds | unit | `pnpm -r test --run` | ✅ | ✅ green |
| 1-xx-04 | 03–04 | — | PREV-01,02,03,04 | — | N/A (UI rendering, browser DOM) | manual | — | — | see manual-only |
| 1-xx-05 | 04 | — | LOAD-01,02,03 | — | N/A (file/DnD browser APIs) | manual | — | — | see manual-only |
| 1-xx-06 | 04 | — | RAST-01,04 | — | N/A (browser canvas rasterization) | manual | — | — | see manual-only |
| 1-xx-07 | 04 | — | UX-01,03 | — | N/A (visual/drag-drop in browser) | manual | — | — | see manual-only |

**Test counts:** 26 automated (svg-parser: 6, duration-detector: 11, resource-inliner: 8, parseDuration: 6) — `pnpm -r test --run` → 26 passed ✅

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `packages/core/src/__tests__/svg-parser.test.ts` — covers LOAD-05, RAST-01 (sanitize path)
- [x] `packages/core/src/__tests__/duration-detector.test.ts` — covers DUR-01, DUR-02, DUR-03
- [x] `packages/core/src/__tests__/resource-inliner.test.ts` — covers RAST-02
- [x] `packages/core/vitest.config.ts` — test runner in node environment

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Drag-and-drop SVG file load | LOAD-01 | File drag APIs not in Node | Drag a valid .svg file onto the drop zone, verify preview renders |
| File picker load | LOAD-02 | Native file picker — browser-only | Click "Open SVG", pick a file, verify preview renders |
| Paste SVG markup | LOAD-03 | Paste event APIs — browser-only | Paste raw `<svg ...>` markup, verify it loads |
| Preview renders in left column | PREV-01, PREV-02 | DOM mounting + SMIL require live browser | Load animated SVG, verify aspect-preserving preview appears |
| Play/Pause/Restart controls | PREV-03, PREV-04 | rAF playback loop — browser-only | Click Play, Pause, Restart; verify animation state responds |
| Scrubber drag updates frame | PREV-03 | DnD events in browser | Drag scrubber thumb; verify SVG frame matches timeline position |
| Compound LCM duration in UI | DUR-05 | Scrubber display — browser-only | Load `compound-lcm.svg`; verify total duration reads 12.0s |
| SMIL rasterization idempotency | RAST-01, RAST-04 | Browser canvas — no headless SMIL in jsdom | Run devtools script (UAT Test 10); verify "PASS: frames identical" |
| Invalid SVG error state | UX-03 | Error display UI — browser-only | Drop malformed XML; verify error message shown (no crash) |
| Empty state on first load | UX-01 | Visual state — browser-only | On first visit, verify drop zone with Upload icon shown |

---

## Requirement Coverage Summary

| Requirement | Coverage | Method |
|-------------|----------|--------|
| LOAD-01 | PARTIAL | parseSvg pipeline tested; DropZone/hook layer manual |
| LOAD-02 | MANUAL | File picker: browser-only |
| LOAD-03 | MANUAL | PasteArea: browser-only |
| LOAD-05 | ✅ COVERED | 6 tests: valid, malformed, non-svg, script strip, SMIL animate, set |
| PREV-01 | MANUAL | DOM mount + SMIL: browser-only |
| PREV-02 | MANUAL | Layout: browser-only |
| PREV-03 | MANUAL | Scrubber drag + rAF: browser-only |
| PREV-04 | MANUAL | rAF loop: browser-only |
| DUR-01 | ✅ COVERED | LCM=12s for 2s+3s+4s compound |
| DUR-02 | ✅ COVERED | Fallback to longest dur+begin |
| DUR-03 | ✅ COVERED | LCM cap/time-box fallback |
| DUR-05 | PARTIAL | Logic covered; Scrubber display manual |
| RAST-01 | PARTIAL | DOMPurify SMIL preservation tested; rasterizeFrame browser canvas manual |
| RAST-02 | ✅ COVERED | 8 tests: data URIs, cross-origin, xlink use, font-face |
| RAST-03 | PARTIAL | Type-only; tsc --noEmit validates |
| RAST-04 | MANUAL | Pixel-identical cross-browser: browser canvas |
| UX-01 | MANUAL | DnD UX: browser-only |
| UX-03 | PARTIAL | Error detection tested; error display manual |

---

## Validation Sign-Off

- [x] All automatable requirements have unit tests
- [x] Browser-only requirements documented in Manual-Only table with test instructions
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all unit-testable requirements
- [x] No watch-mode flags
- [x] Feedback latency < 15s
- [ ] `nyquist_compliant: true` — partial (browser-only requirements remain manual per architecture)

**Approval:** audited 2026-04-21

---

## Validation Audit 2026-04-21

| Metric | Count |
|--------|-------|
| Requirements audited | 18 |
| COVERED (automated) | 5 (LOAD-05, DUR-01, DUR-02, DUR-03, RAST-02) |
| PARTIAL (logic covered, display/layer manual) | 4 (LOAD-01, DUR-05, RAST-01, RAST-03, UX-03) |
| MANUAL (genuinely cannot automate in Node) | 9 (LOAD-02, LOAD-03, PREV-01–04, RAST-04, UX-01) |
| Gaps found | 1 (SMIL tag preservation in parseSvg) |
| Resolved | 1 (2 tests added to svg-parser.test.ts) |
| Escalated | 0 |
| Total tests after audit | 26 (all green) |
