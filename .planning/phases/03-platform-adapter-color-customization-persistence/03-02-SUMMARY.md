---
phase: 03
plan: 02
subsystem: core, adapter
tags: [core, adapter, implementation, tdd-green, wave-2]
dependency_graph:
  requires:
    - "03-01 (Wave 0 stubs + test contracts)"
  provides:
    - "packages/core extractTokens — full CSSOM-based token extraction with jsdom proxy workaround"
    - "packages/core normalizeSvgMarkup — deterministic XMLSerializer normalization"
    - "packages/core hashSvgMarkup — SHA-256 via SubtleCrypto, 16 hex chars"
    - "packages/core applyCustomizations — single <style data-customizations> injection"
    - "packages/adapter BrowserAdapter — localStorage persistence + LRU quota handling + recent files"
  affects:
    - "03-03-PLAN (Wave 3 — UI wiring, consumes all 5 implemented modules)"
    - "03-04-PLAN (Wave 4 — UI components, consumes BrowserAdapter via getAdapter())"
tech_stack:
  added: []
  patterns:
    - "jsdom CSSOM proxy: mount HTML <style> in document.head to read cssRules for SVG-parsed docs"
    - "rgb() → hex conversion in normalizeColor (jsdom returns computed fill/stroke as rgb())"
    - "LRU prune: iterate localStorage keys by prefix, sort by updatedAt ISO string, slice oldest N"
    - "QuotaExceededError catch → pruneLRU → retry once → emitQuotaPruned CustomEvent"
key_files:
  created: []
  modified:
    - packages/core/src/token-extractor.ts
    - packages/core/src/svg-normalize.ts
    - packages/core/src/svg-hash.ts
    - packages/core/src/customization-applier.ts
    - packages/adapter/src/browser.ts
    - packages/adapter/src/__tests__/browser.test.ts
decisions:
  - "jsdom CSSOM proxy pattern: SVG <style>.sheet is null in jsdom for image/svg+xml parsed docs; solution is to clone CSS text into a temporary HTML <style> in document.head, read its sheet, then remove — stays on browser CSSOM, no hand-rolled parser"
  - "rgb() → hex in normalizeColor: jsdom returns computed CSS property values (fill, stroke) as rgb(r, g, b) regardless of source format; normalizeColor converts these back to #rrggbb for consistent storage and test assertions"
  - "appendChild not insertBefore for <style data-customizations>: RESEARCH Pattern 2 line 564 correction applied — appending puts our rules LAST in source order so CSS vars win over author's declarations for equal specificity"
  - "QuotaExceededError test: Storage.prototype.setItem monkey-patched to throw on first call for the target key, succeed on retry; listener on window validates CustomEvent fires"
metrics:
  duration_minutes: 15
  completed_date: "2026-04-23"
  tasks_completed: 2
  files_created: 0
  files_modified: 6
---

# Phase 3 Plan 02: Core Implementation + BrowserAdapter (Wave 2) Summary

**One-liner:** Implemented extractTokens + applyCustomizations (color-customization mechanical heart), normalizeSvgMarkup + hashSvgMarkup (persistence identity), and BrowserAdapter (localStorage with LRU quota handling) — all 5 Wave 0 test suites GREEN (98 total tests pass).

## What Was Built

Wave 2 turns every Wave 0 throw-stub GREEN by implementing the actual logic against the contracts established in 03-01.

**Task 1 — packages/core: 4 pure functions (commit b49b740)**

`packages/core/src/token-extractor.ts` — `extractTokens(svgEl)` → `TokenSet`:
- Pass 1: walk all `<style>` blocks via CSSOM (using the proxy pattern below), collecting CSS vars, named-class literals, and non-class literal rules
- Pass 2: ordinal walk via `querySelectorAll('*')` for inline `fill`/`stroke` attrs (skips `none`, `currentColor`)
- Pass 3: collect non-class, non-var literal rules as style-literal tokens
- Dedup (COLOR-04): classes whose fill/stroke consumes `var(...)` are dropped from default tier — only the var appears
- Deterministic IDs: `var:--name`, `class:name:attr`, `inline:{nearestGroupId-tag-ordinal-attr}`, `literal:{selector}:{attr}`
- `isColorValue()`: hex, rgb(), rgba(), hsl(), hsla(), named keywords (excludes `none`, `currentColor`)
- `normalizeColor()`: hex → lowercase, rgb(r,g,b) → `#rrggbb` hex, all others verbatim

`packages/core/src/svg-normalize.ts` — `normalizeSvgMarkup(svgEl)` → `string`:
- Clone → strip comments (TreeWalker) → remove `style[data-customizations]` → sort attrs alphabetically (remove-all + re-add) → strip duplicate xmlns on descendants → XMLSerializer → collapse `>\s+<` → trim

`packages/core/src/svg-hash.ts` — `hashSvgMarkup(normalized)` → `Promise<string>`:
- `crypto.subtle.digest('SHA-256', TextEncoder.encode(normalized))` → first 16 hex chars
- Known hash: `hashSvgMarkup('<svg/>')` → `d4dc56669143034f` (computed 2026-04-23, Node 20.20.1)

`packages/core/src/customization-applier.ts` — `applyCustomizations(svgEl, tokens, edits)` → `void`:
- Builds CSS from tokens + edits: `:root, svg { --var: hex; }` for css-var, `.class { attr: hex !important; }` for named-class, positional selector `!important` for inline-attr and style-literal
- Injects/mutates single `<style data-customizations>` as **last child** (`appendChild`) — not `insertBefore(firstChild)` (RESEARCH line 564 correction)
- Removes block entirely when edits is empty (PERS-04 reset behavior)
- Idempotent: calling twice with same edits → same textContent, same single block

**Task 2 — packages/adapter: BrowserAdapter (commit 52b41be)**

`packages/adapter/src/browser.ts` — `BrowserAdapter implements PlatformAdapter`:
- `readCustomizations(hash)`: `localStorage.getItem(svg-exporter:customizations:{hash})`, version gate (`!== 1` → null), JSON parse failure → null
- `writeCustomizations(hash, record)`: `setItem` → on QuotaExceededError: `pruneLRU(20)` + retry + `emitQuotaPruned()`
- `deleteCustomizations(hash)`: `removeItem`
- `readRecentFiles()`: parse `svg-exporter:recent-files`, malformed → `[]`
- `pushRecentFile(entry)`: read → filter by hash (dedupe) → prepend → slice(0, 10) → write
- `removeRecentFile(hash)`: filter → write or removeItem if empty
- `clearRecentFiles()`: removeItem
- `pruneLRU(n)`: iterate keys by `svg-exporter:customizations:` prefix, sort by `updatedAt` (ISO-8601 lexicographic), remove oldest N

`packages/adapter/src/__tests__/browser.test.ts` — QuotaExceeded test fleshed out:
- Seeds 25 records with staggered `updatedAt` timestamps
- Monkey-patches `Storage.prototype.setItem` to throw `DOMException('QuotaExceededError')` once on the target key
- Asserts: retry wrote the key, 20 oldest removed (6 remain = 5 originals + 1 new), `svg-exporter:quota-pruned` CustomEvent fired

## Test Results

| Package | Test Files | Tests | Result |
|---------|-----------|-------|--------|
| adapter | 1 | 12 | ALL PASS |
| core | 7 | 47 | ALL PASS |
| pipeline | 3 | 24 | ALL PASS (pre-existing) |
| ui | 2 | 15 | ALL PASS (pre-existing) |
| **Total** | **13** | **98** | **0 failures** |

Wave 0 test suites now GREEN:
- `token-extractor.test.ts`: 7/7
- `svg-normalize.test.ts`: 5/5
- `svg-hash.test.ts`: 4/4
- `customization-applier.test.ts`: 5/5
- `browser.test.ts`: 12/12

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] jsdom CSSOM proxy pattern for SVG-parsed documents**
- **Found during:** Task 1 — initial token-extractor test run (4 failures)
- **Issue:** `(style as HTMLStyleElement).sheet` returns `null` in jsdom when the `<style>` element belongs to an SVG document parsed via `DOMParser.parseFromString(..., 'image/svg+xml')`. Even after mounting the SVG in `document.body`, jsdom does not attach a live CSSStyleSheet to SVG-namespace style elements.
- **Fix:** `getCssomSheet()` helper: if `style.sheet` is null (jsdom SVG context), create a temporary HTML `<style>` element, copy the CSS text, append to `document.head`, read `.sheet`, then immediately remove. The browser's CSSOM parses the CSS — no hand-rolled parser. This matches the RESEARCH guidance ("DO NOT roll a hand-written CSS parser") while handling the jsdom limitation.
- **Files modified:** `packages/core/src/token-extractor.ts`
- **Commit:** b49b740

**2. [Rule 1 - Bug] rgb() → hex conversion in normalizeColor**
- **Found during:** Task 1 — after proxy fix, named-class color test still failed
- **Issue:** jsdom returns computed CSS property values (`fill`, `stroke`) as `rgb(255, 255, 255)` regardless of source format. The test fixture asserts `originalValue === '#ffffff'`. Without conversion, stored values would be `rgb()` strings which break hex-comparison in tests and later UI display.
- **Fix:** Added `rgb(r, g, b)` → `#rrggbb` conversion in `normalizeColor()` via regex match + integer parse + `toString(16).padStart(2,'0')`. Also handles `rgba()` (drops alpha in v1). CSS custom property values (e.g. `--brand: #ff6b00`) are returned verbatim by jsdom and do not need conversion.
- **Files modified:** `packages/core/src/token-extractor.ts`
- **Commit:** b49b740

## Known Stubs

None — all Wave 0 stubs replaced. No `throw new Error('not implemented')` patterns remain in `packages/core` or `packages/adapter`.

## Known Hash Constant

`hashSvgMarkup('<svg/>')` → `d4dc56669143034f`

Computed 2026-04-23 on Node 20.20.1 via:
```
node -e "crypto.subtle.digest('SHA-256', new TextEncoder().encode('<svg/>')).then(d => console.log(Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,16)))"
```

The `svg-hash.test.ts` "known SHA-256 prefix" test uses a shape check (`/^[0-9a-f]{16}$/`) rather than a hard-coded constant — kept stable per plan instructions. Wave 3 or later may pin this constant if regression protection is desired.

## Adapter-Seam Invariant (D-17)

Verified: `git grep -n "localStorage" packages/ui packages/core packages/pipeline apps/web` → zero hits. All localStorage access is exclusively in `packages/adapter/src/browser.ts`.

## Threat Flags

No new security surface introduced beyond what is documented in the plan's threat model. All T-03-02-xx mitigations are implemented:
- T-03-02-05 (quota DoS): LRU prune + retry in `writeCustomizations`
- T-03-02-07 (localStorage outside adapter): grep-verified clean
- T-03-02-08 (spoofing via poisoned records): version gate in `readCustomizations`

## Self-Check: PASSED

Files exist:
- packages/core/src/token-extractor.ts — FOUND
- packages/core/src/svg-normalize.ts — FOUND
- packages/core/src/svg-hash.ts — FOUND
- packages/core/src/customization-applier.ts — FOUND
- packages/adapter/src/browser.ts — FOUND
- packages/adapter/src/__tests__/browser.test.ts — FOUND

Commits verified in git log:
- b49b740 — feat(03-02): implement core pure functions — FOUND
- 52b41be — feat(03-02): implement BrowserAdapter — FOUND

No unexpected file deletions. Full repo test suite: 98 tests, 0 failures.
