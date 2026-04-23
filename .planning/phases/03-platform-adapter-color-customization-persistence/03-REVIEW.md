---
phase: 03-platform-adapter-color-customization-persistence
reviewed: 2026-04-23T00:00:00Z
depth: standard
files_reviewed: 38
files_reviewed_list:
  - apps/web/src/index.css
  - packages/adapter/src/browser.ts
  - packages/adapter/src/index.ts
  - packages/adapter/src/select.ts
  - packages/adapter/src/__tests__/browser.test.ts
  - packages/adapter/src/types.ts
  - packages/core/src/customization-applier.ts
  - packages/core/src/index.ts
  - packages/core/src/svg-hash.ts
  - packages/core/src/svg-normalize.ts
  - packages/core/src/svg-parser.ts
  - packages/core/src/__tests__/customization-applier.test.ts
  - packages/core/src/__tests__/svg-hash.test.ts
  - packages/core/src/__tests__/svg-normalize.test.ts
  - packages/core/src/__tests__/svg-parser.test.ts
  - packages/core/src/__tests__/token-extractor.test.ts
  - packages/core/src/token-extractor.ts
  - packages/core/src/types.ts
  - packages/pipeline/src/recording-controller.ts
  - packages/pipeline/src/__tests__/recording-snapshot.test.ts
  - packages/ui/src/components/AdvancedToggle.tsx
  - packages/ui/src/components/ColorPickerPopover.tsx
  - packages/ui/src/components/ColorTokenRow.tsx
  - packages/ui/src/components/CustomizationPanel.tsx
  - packages/ui/src/components/DurationOverrideRow.tsx
  - packages/ui/src/components/QuotaToast.tsx
  - packages/ui/src/components/RecentFilesList.tsx
  - packages/ui/src/hooks/useAdapter.ts
  - packages/ui/src/hooks/useCustomizationsPersistence.ts
  - packages/ui/src/hooks/useExport.ts
  - packages/ui/src/hooks/useRecentFiles.ts
  - packages/ui/src/hooks/useSvgLoader.ts
  - packages/ui/src/index.ts
  - packages/ui/src/state/customization-store.ts
  - packages/ui/src/state/export-store.ts
  - packages/ui/src/state/project-store.ts
  - packages/ui/src/__tests__/customization-store.test.ts
  - packages/ui/src/__tests__/no-direct-localstorage.test.ts
findings:
  critical: 0
  warning: 5
  info: 3
  total: 8
status: issues_found
---

# Phase 03: Code Review Report

**Reviewed:** 2026-04-23T00:00:00Z
**Depth:** standard
**Files Reviewed:** 38
**Status:** issues_found

## Summary

The phase 03 implementation is solid overall: the PlatformAdapter seam is correctly enforced (no direct localStorage usage outside `BrowserAdapter`), the LRU quota-prune strategy is well-structured, token extraction and customization application cover the main CSS patterns, and test coverage is meaningful. Five warnings and three info items were found — no critical security vulnerabilities.

The most actionable bugs are: (1) a loop-index mutation hazard in `pruneLRU` that can silently skip corrupted localStorage entries, (2) a dead code path in `useExport` where the memory-limit user-friendly message will never be displayed due to a string mismatch, (3) an unhandled promise rejection in the debounced persistence write, and (4) a Firefox-incompatible QuotaExceededError name check. One structural selector issue in `buildPositionalSelector` can produce incorrect CSS specificity matches.

---

## Warnings

### WR-01: `pruneLRU` mutates localStorage while iterating by index — may skip keys

**File:** `packages/adapter/src/browser.ts:116-130`

**Issue:** The loop `for (let i = 0; i < localStorage.length; i++)` calls `localStorage.removeItem(key)` on line 124 for corrupted entries _while the loop is still running_. Removing an item during index-based iteration shrinks `localStorage.length` and shifts all subsequent numeric indices. The next `localStorage.key(i)` after a removal returns what was previously at `i+1`, meaning the entry at the new `i` position is silently skipped. In a storage full of corrupted entries this can leave them in place and cause the subsequent sort-and-prune step to see fewer candidates than expected.

**Fix:** Collect all keys first, then process removals outside the collection loop:

```typescript
private pruneLRU(n: number): void {
  // Snapshot all keys first — avoids index-shift hazard during removal
  const allKeys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k) allKeys.push(k);
  }

  const entries: Array<{ key: string; updatedAt: string }> = [];
  for (const key of allKeys) {
    if (!key.startsWith(CUSTOM_KEY_PREFIX)) continue;
    try {
      const rec = JSON.parse(localStorage.getItem(key)!) as CustomizationRecord;
      entries.push({ key, updatedAt: rec.updatedAt ?? '' });
    } catch {
      localStorage.removeItem(key); // safe — outside the snapshot loop
    }
  }
  entries.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  for (const e of entries.slice(0, n)) {
    localStorage.removeItem(e.key);
  }
}
```

---

### WR-02: QuotaExceededError detection misses Firefox's error name

**File:** `packages/adapter/src/browser.ts:57`

**Issue:** Firefox throws a `DOMException` with `name === 'NS_ERROR_DOM_QUOTA_REACHED'` rather than `'QuotaExceededError'`. The current check `err.name === 'QuotaExceededError'` will not match on Firefox, so the quota-prune-and-retry path is never taken there. The error propagates uncaught, in-memory edits are lost from storage silently, and the quota-pruned toast is never shown.

**Fix:** Check both names, or check the numeric code (22):

```typescript
const isQuota =
  err instanceof DOMException &&
  (err.name === 'QuotaExceededError' ||
   err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
   err.code === 22);
if (isQuota) {
  this.pruneLRU(LRU_PRUNE_COUNT);
  localStorage.setItem(key, body);
  this.emitQuotaPruned();
} else {
  throw err;
}
```

---

### WR-03: Memory-limit error message will never match — user sees generic error

**File:** `packages/ui/src/hooks/useExport.ts:140`

**Issue:** The error guard `err.message.includes('memory limit')` looks for the substring `"memory limit"`. The actual error thrown in `recording-controller.ts` line 74 is:

```
"Export would require ~N MB (estimated) of encoder memory (limit: 800 MB). Try a lower resolution..."
```

This string contains `"limit"` but not `"memory limit"` as a contiguous sequence. The condition is always false; the export-too-large case falls through to the generic error branch, which shows the raw error message string to the user instead of the friendly `"Try a lower resolution or shorter duration"` message.

**Fix:** Match a substring that actually appears in the thrown message:

```typescript
} else if (err instanceof Error && err.message.includes('encoder memory')) {
  setStatus({
    phase: 'error',
    message: 'Export failed — file too large. Try a lower resolution or shorter duration.',
  });
}
```

---

### WR-04: Unhandled promise rejection in debounced persistence write

**File:** `packages/ui/src/hooks/useCustomizationsPersistence.ts:33-44`

**Issue:** The async function passed to `setTimeout` (`async () => { ... adapter.writeCustomizations(...) ... }`) has no try/catch. If `writeCustomizations` throws (e.g., a second QuotaExceededError when the retry-after-prune also fails, per `browser.ts` line 60's "if retry also fails, let it propagate"), the rejection is unhandled. In browsers an unhandled promise rejection from a `setTimeout` callback fires `window.onunhandledrejection` but is otherwise swallowed with no user feedback.

**Fix:**

```typescript
writeTimer.current = setTimeout(async () => {
  try {
    const adapter = getAdapter();
    if (Object.keys(edits).length === 0) {
      await adapter.deleteCustomizations(project.hash);
    } else {
      await adapter.writeCustomizations(project.hash, {
        version: 1,
        tokens: edits,
        updatedAt: new Date().toISOString(),
      });
    }
  } catch {
    // Persistence failure is non-fatal: in-memory edits remain visible.
    // A future improvement could surface this via an error toast.
  }
}, DEBOUNCE_MS);
```

---

### WR-05: `buildPositionalSelector` omits combinator between `svg` and first part — can produce over-broad selector matches

**File:** `packages/core/src/token-extractor.ts:279-300`

**Issue:** `buildPositionalSelector` constructs `svg ${parts.join(' > ')}`. When `parts` has multiple entries they are joined with ` > ` (child combinator), but there is a _descendant_ space between `svg` and the first part. So a path like `[g:nth-of-type(1), path:nth-of-type(2)]` produces `svg g:nth-of-type(1) > path:nth-of-type(2)`. The `svg g:nth-of-type(1)` segment matches _any_ `g` that is the first `g` anywhere inside the SVG, not necessarily a direct child of the root `<svg>`. For deeply nested SVGs this can match the wrong element and apply `!important` overrides to the incorrect target.

**Fix:** Use a child combinator after `svg` as well:

```typescript
return `svg > ${parts.join(' > ')}`;
```

Note: this changes selector semantics, so the behaviour must be verified against test cases for direct vs. deeply-nested paths.

---

## Info

### IN-01: `svg-hash.test.ts` contract test is a placeholder — does not pin a known value

**File:** `packages/core/src/__tests__/svg-hash.test.ts:23-30`

**Issue:** The fourth test case is labeled "contract check" but asserts only `expect(h).toMatch(/^[0-9a-f]{16}$/)` — identical to the first test. The comment acknowledges it is a placeholder to be filled in. The test provides no additional coverage over the first case and the pinned constant was never added.

**Fix:** Compute the actual SHA-256 prefix for `"<svg/>"` and pin it as a literal:

```typescript
// SHA-256 of "<svg/>" first 16 hex chars
// node -e "crypto.subtle.digest('SHA-256', new TextEncoder().encode('<svg/>')).then(d => console.log(Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,16)))"
expect(h).toBe('<actual-16-char-value-here>');
```

---

### IN-02: `svg-parser.ts` — `parseFloat` on width/height accepts unit-suffixed values silently

**File:** `packages/core/src/svg-parser.ts:74-76`

**Issue:** `parseFloat(wAttr)` / `parseFloat(hAttr)` returns the leading numeric portion for values like `"100px"` (returns 100) or `"1em"` (returns 1). The function returns the width/height as a pixel number without any indication that the unit was stripped. A value of `"100%"` returns 100, which would be an incorrect pixel intrinsic size. The `intrinsicSize` is passed downstream to `computeOutputDimensions`; a percentage-width SVG would produce misleading output dimensions.

**Fix:** Reject non-pixel / non-unitless values or at minimum validate that the parsed number equals `Number(wAttr)`:

```typescript
function parsePixelDim(attr: string | null): number | null {
  if (!attr) return null;
  const n = parseFloat(attr);
  if (isNaN(n) || n <= 0) return null;
  // Reject percentage or other relative units
  const trimmed = attr.trim();
  if (trimmed.endsWith('%')) return null;
  return n;
}
// Usage:
const intrinsicSize =
  wAttr && hAttr
    ? (() => {
        const w = parsePixelDim(wAttr);
        const h = parsePixelDim(hAttr);
        return w != null && h != null ? { width: w, height: h } : null;
      })()
    : null;
```

---

### IN-03: `useCustomizationsPersistence` runs both effects on every project object change, not just on hash change

**File:** `packages/ui/src/hooks/useCustomizationsPersistence.ts:50`

**Issue:** The effect dependency array is `[edits, project]`. `project` is a store value of type `ProjectState` — a new object reference is created by Zustand on every `setProject` call, including transitions to `loading` and `error`. When the project changes from `ready` to `loading` (e.g., user drops a new file), the effect re-runs with `project.status !== 'ready'`, returns early, but also cancels any pending write timer via the cleanup function. This is harmless in practice since the guard at line 29 prevents the apply+write body from executing, but the dependency on the full `project` object means the effect fires more often than necessary and the comment "re-run on edits change and on project-ready hash change" doesn't match the actual behavior.

**Fix (optional):** Narrow the dependency to the fields actually used, or extract `project.hash` and `project.status` as separate selectors and depend on those. The current behavior is not a bug — just an imprecise dependency.

---

_Reviewed: 2026-04-23T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
