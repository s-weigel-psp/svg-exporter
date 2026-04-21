---
phase: 01-foundation-rasterize-seek-spike
reviewed: 2026-04-21T00:00:00Z
depth: standard
files_reviewed: 25
files_reviewed_list:
  - apps/web/index.html
  - apps/web/src/App.tsx
  - apps/web/src/main.tsx
  - apps/web/vite.config.ts
  - packages/core/src/duration-detector.ts
  - packages/core/src/resource-inliner.ts
  - packages/core/src/svg-parser.ts
  - packages/core/src/__tests__/duration-detector.test.ts
  - packages/core/src/__tests__/resource-inliner.test.ts
  - packages/core/src/__tests__/svg-parser.test.ts
  - packages/ui/src/components/DropZone.tsx
  - packages/ui/src/components/ErrorBoundary.tsx
  - packages/ui/src/components/PasteArea.tsx
  - packages/ui/src/components/Preview.tsx
  - packages/ui/src/components/ResourceWarningBanner.tsx
  - packages/ui/src/components/RightColumnStub.tsx
  - packages/ui/src/components/Scrubber.tsx
  - packages/ui/src/hooks/usePlayback.ts
  - packages/ui/src/hooks/useSvgLoader.ts
  - packages/ui/src/lib/rasterize.ts
  - packages/ui/src/state/project-store.ts
  - packages/core/src/index.ts
  - packages/core/src/raster-worker-message.ts
  - packages/ui/src/index.ts
  - eslint.config.ts
  - tsconfig.base.json
findings:
  critical: 0
  warning: 5
  info: 4
  total: 9
status: issues_found
---

# Phase 01: Code Review Report

**Reviewed:** 2026-04-21
**Depth:** standard
**Files Reviewed:** 25
**Status:** issues_found

## Summary

The foundation layer is architecturally sound. Security handling (DOMPurify integration, canvas-taint prevention, COOP/COEP headers) is correctly implemented. The state machine shape, platform-adapter seam, and SMIL seek pattern all follow project conventions.

Five warnings and four info items were found. No critical issues. The most impactful bugs are an unchecked HTTP response in the resource inliner (silent bad-data encoding), a missing unmount cleanup in PasteArea, and a `parseFloat` applied to `width`/`height` attributes that silently produces `NaN` for percentage values. None are blocking but all should be fixed before Phase 2 depends on these modules.

---

## Warnings

### WR-01: HTTP fetch response not checked before blob encoding

**File:** `packages/core/src/resource-inliner.ts:58-60`

**Issue:** `fetch(href)` is called but `res.ok` is never checked. A 404, 403, or 5xx response does not throw — `res.blob()` succeeds and returns an empty or error body, which is then base64-encoded and written into the `href` attribute as if it were a valid image. The broken image is silently inlined instead of producing a warning.

**Fix:**
```typescript
const res = await fetch(href);
if (!res.ok) {
  throw new Error(`HTTP ${res.status} fetching ${href}`);
}
const blob = await res.blob();
```

---

### WR-02: `intrinsicSize` silently becomes `{ width: NaN, height: NaN }` for percentage dimensions

**File:** `packages/core/src/svg-parser.ts:72-74`

**Issue:** `parseFloat('100%')` returns `100`, but `parseFloat('auto')` returns `NaN`. More commonly, SVG files that specify only `viewBox` without numeric `width`/`height` will have no attributes and `intrinsicSize` will be `null` (fine). However, SVGs with `width="100%"` produce `intrinsicSize = { width: 100, height: NaN }` or similar. This `NaN` propagates silently into the store and any downstream code that computes canvas dimensions from `intrinsicSize` will produce a zero-pixel or NaN-pixel canvas.

**Fix:**
```typescript
const w = wAttr ? parseFloat(wAttr) : NaN;
const h = hAttr ? parseFloat(hAttr) : NaN;
const intrinsicSize =
  !Number.isNaN(w) && !Number.isNaN(h) ? { width: w, height: h } : null;
```

---

### WR-03: `@font-face` regex fails on multi-line style blocks

**File:** `packages/core/src/resource-inliner.ts:93`

**Issue:** The pattern `/@font-face[^}]*src:\s*url\(([^)]+)\)/g` uses `[^}]*` which does not cross newlines by default in JavaScript regex (`.` and `[^x]` exclude `\n` unless the `s` flag is set). Real-world SVGs almost always write `@font-face` rules across multiple lines. The regex will fail to match and no font-face warning will be emitted, meaning external fonts silently slip through.

**Fix:** Add the `s` (dotAll) flag, or replace `[^}]*` with `[\s\S]*?`:
```typescript
const matches = [...text.matchAll(/@font-face[\s\S]*?src:\s*url\(([^)]+)\)/g)];
```

---

### WR-04: PasteArea debounce timer not cancelled on unmount

**File:** `packages/ui/src/components/PasteArea.tsx:9,31`

**Issue:** `debounceRef.current` is a live `setTimeout` handle that is never cancelled when the component unmounts. If the user types text quickly and the component is immediately unmounted (e.g., a valid SVG is loaded via drag-and-drop simultaneously), the 300 ms callback fires after unmount and calls `onLoad` on a stale closure. This causes a state update on an unmounted component path, and in strict mode produces a double-invoke.

**Fix:** Add a cleanup effect:
```typescript
useEffect(() => {
  return () => {
    if (debounceRef.current !== null) clearTimeout(debounceRef.current);
  };
}, []);
```

---

### WR-05: `usePlayback` rAF loop self-schedules from a stale closure after SVG swap

**File:** `packages/ui/src/hooks/usePlayback.ts:18-29`

**Issue:** `tick` is a `useCallback` that captures `svgEl` and `duration`. When `svgEl` changes (new file loaded while playing), the `useEffect` at line 31 runs cleanup (cancels the old rAF) and re-schedules. However, `tick` itself re-schedules via `rafRef.current = requestAnimationFrame(tick)` on line 28 — when `isPlaying` remains `true` during the re-render cycle there is a window where the old `tick` fires once more with the old `svgEl` reference before the effect cleanup runs. The old `svgEl` may be detached from the document, and calling `getCurrentTime()` on a detached SVG is defined but calling `pauseAnimations()` on it has no visible effect, so the old loop can fire one spurious frame. This is low-severity but can cause a one-frame flicker on SVG swap.

**Fix:** Track a `cancelledRef` inside `tick` or compare `svgEl` identity before scheduling:
```typescript
const tick = useCallback(() => {
  if (!svgEl) return;
  // Guard: abort if this closure is for an old svgEl
  const t = svgEl.getCurrentTime();
  setCurrentTime(t);
  if (t >= duration) {
    svgEl.pauseAnimations();
    setIsPlaying(false);
    return;
  }
  rafRef.current = requestAnimationFrame(tick);
}, [svgEl, duration]);
```
Alternatively, store an `isCancelled` ref that is set to `true` in the cleanup function and checked at the top of `tick`.

---

## Info

### IN-01: `Preview` component accepts `duration` and `resourceWarnings` props but does not use them

**File:** `packages/ui/src/components/Preview.tsx:4-10`

**Issue:** `PreviewProps` declares `duration: DurationResult` and `resourceWarnings: ResourceWarning[]`, but the component body destructures only `svgEl`. The unused props widen the public API surface without purpose — callers must supply them despite them having no effect.

**Fix:** Remove the unused props from `PreviewProps` and the component signature, or add `_duration` / `_resourceWarnings` if they are intentional placeholders for Phase 2.

---

### IN-02: `FORBID_ATTR` deny-list in `parseSvg` is incomplete

**File:** `packages/core/src/svg-parser.ts:41`

**Issue:** `FORBID_ATTR: ['onload', 'onerror', 'onclick']` only blocks three specific event handlers. This creates a misleading false sense of security. DOMPurify with `USE_PROFILES: { svg: true }` already strips all `on*` event attributes — the explicit `FORBID_ATTR` list adds no real protection and may confuse future maintainers into thinking only these three are dangerous.

**Fix:** Remove `FORBID_ATTR` entirely (trust DOMPurify's profile) or keep it as `['script']` for belt-and-suspenders clarity, and add a comment explaining that `on*` handlers are already stripped by the SVG profile.

---

### IN-03: `console.error` in `ErrorBoundary.componentDidCatch` is intentional but undocumented

**File:** `packages/ui/src/components/ErrorBoundary.tsx:17`

**Issue:** `console.error('[ErrorBoundary]', error, info)` will be flagged by ESLint `no-console` rules if that rule is ever enabled. The call is intentional (debugging aid) but has no suppression comment. Not a bug — worth annotating.

**Fix:**
```typescript
// eslint-disable-next-line no-console -- intentional error boundary logging
console.error('[ErrorBoundary]', error, info);
```

---

### IN-04: `rasterize.ts` non-null asserts `getContext('2d')` in two places without fallback

**File:** `packages/ui/src/lib/rasterize.ts:59,75`

**Issue:** `canvas.getContext('2d')!` — the `!` assertion suppresses the null case. Browsers can return `null` when the context limit is exceeded (typically ~16 canvases). Both call sites (`rasterizeFrame` and `hashCanvas`) would throw a `TypeError: Cannot read properties of null` instead of a clear error message.

**Fix:**
```typescript
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('Could not acquire 2d context — canvas limit may be exceeded');
```

---

_Reviewed: 2026-04-21_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
