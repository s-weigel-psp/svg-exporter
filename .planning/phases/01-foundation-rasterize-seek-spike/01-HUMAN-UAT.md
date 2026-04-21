---
status: partial
phase: 01-foundation-rasterize-seek-spike
source: [01-VERIFICATION.md]
started: 2026-04-21T00:00:00.000Z
updated: 2026-04-21T00:00:00.000Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Cross-browser rasterization validation (RAST-01 Existential Gate)
expected: Run the rasterization hash script from Plan 04 against `compound-lcm.svg` in Chrome, Firefox, and Safari/WebKit. All idempotency checks pass; hashes match across browsers; `packages/core/fixtures/RESULTS.md` filled with actual hash values and browser versions (currently `_pending_`). UAT Test 10 confirmed Chrome idempotency but hashes were never recorded; Firefox/Safari are entirely absent.
result: [pending]

### 2. PasteArea recovery after SVG load error (UX-03)
expected: Trigger an error state (paste invalid markup), then paste valid SVG into the textarea without reloading. PasteArea is visible and functional in the error branch — Plan 05 patch (`{children}` in DropZone error branch, commit d74abc9) should fix UAT Test 6 regression.
result: [pending]

### 3. Play-after-end restart (PREV-04)
expected: Load a short animated SVG, let it play to completion, click Play again. Animation restarts from 0.0s — Plan 05 patch (`getCurrentTime() >= duration` guard in usePlayback.ts, commit 39fc794) should fix UAT Test 7 regression.
result: [pending]

## Summary

total: 3
passed: 0
issues: 0
pending: 3
skipped: 0
blocked: 0

## Gaps
