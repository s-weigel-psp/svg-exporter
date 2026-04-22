---
phase: 02-encoder-spike-wasm-mvp-export
fixed_at: 2026-04-22T00:00:00Z
review_path: .planning/phases/02-encoder-spike-wasm-mvp-export/02-REVIEW.md
iteration: 1
findings_in_scope: 10
fixed: 10
skipped: 0
status: all_fixed
---

# Phase 02: Code Review Fix Report

**Fixed at:** 2026-04-22
**Source review:** `.planning/phases/02-encoder-spike-wasm-mvp-export/02-REVIEW.md`
**Iteration:** 1

**Summary:**
- Findings in scope: 10 (3 Critical + 7 Warning)
- Fixed: 10
- Skipped: 0

All Critical and Warning findings from the phase 02 code review have been
addressed. Two of them (CR-01, WR-01) were already committed in `22dac43`
before this fix session began; one (CR-02, co-listed with WR-04) was already
applied to the working tree as uncommitted changes and was committed as the
first action of this session. The remaining seven were implemented and
committed atomically, each with its own commit.

Test suites run after all fixes:
- `pnpm --filter @svg-exporter/pipeline test` → 24/24 passing
- `pnpm --filter @svg-exporter/ui test` → 8/8 passing

## Fixed Issues

### CR-01: XSS — `<script>` in user SVG executes during `img.decode()`

**Files modified:** `packages/pipeline/src/recording-controller.ts`
**Commit:** `22dac43` (committed prior to this session)
**Applied fix:** Added a local `stripScripts` helper that clones the live SVG,
removes `<script>` elements, and strips all `on*` event-handler attributes
before the serialized data URI is fed to `img.decode()`. No new dependency
added (avoided pulling DOMPurify into the pipeline package).

### CR-02: Memory leak — core Blob URLs never revoked

**Files modified:** `packages/pipeline/src/core-loader.ts`
**Commit:** `6df8966`
**Applied fix:** Track every Blob URL returned by `fetchWithProgress` in a
`created: string[]` array inside `loadFfmpegCore`. Wrap the three fetches in
`try { … } catch (err) { created.forEach(URL.revokeObjectURL); throw err; }`
so an abort or fetch failure revokes any URLs that were already created before
the cache is populated. Added `releaseFfmpegCore()` export that revokes the
cached URLs and clears the cache, to be called on app unmount or explicit
user request — **not** on every encoder dispose (see WR-04).

### CR-03: Double-start race — `startExport` can be invoked twice concurrently

**Files modified:** `packages/ui/src/hooks/useExport.ts`
**Commit:** `b6f2401`
**Applied fix:** Read `useExportStore.getState().status.phase` synchronously at
the top of `startExport`, before any await. If the phase is not `idle`,
`done`, or `error`, return early. The synchronous store read closes the
previously-observable window between the project status check and the first
`setStatus` call.

### WR-01: Abort during `img.decode()` or `writeFile` not checked

**Files modified:** `packages/pipeline/src/recording-controller.ts`
**Commit:** `22dac43` (committed prior to this session)
**Applied fix:** Added `signal.throwIfAborted()` after the `requestAnimationFrame`
yield and again after `img.decode()`, so an abort fired during either of
those async points is observed before the frame is written to the encoder's
MEMFS.

### WR-02: ETA divides by `pct` before the `>= 5` guard

**Files modified:** `packages/ui/src/hooks/useExport.ts`
**Commit:** `fbd2bcc`
**Applied fix:** Track `lastPct` alongside `encodeStartTime`; reset
`encodeStartTime` whenever `pct < lastPct` (signals a new ffmpeg `exec()`
pass — GIF's palettegen → paletteuse boundary). Without this, pass-2 ETA
accumulated pass-1 elapsed time and reported ~2x the true remaining value.

### WR-03: `enforceEvenDimensions` uses `Math.ceil` — diverges from ffmpeg `trunc`

**Files modified:** `packages/pipeline/src/resolution.ts`,
`packages/pipeline/src/__tests__/resolution.test.ts`
**Commit:** `c94c575`
**Applied fix:** Switched `Math.ceil(x/2)*2` → `Math.max(2, Math.floor(x/2)*2)`
so the OffscreenCanvas sized by `enforceEvenDimensions` matches ffmpeg's
`scale=trunc(iw/2)*2` output. The `Math.max(2, …)` floor guards against a
1px input degenerating to zero. Updated the four affected tests in
`resolution.test.ts` (101→100, 201→200, 501→500, plus a new `(1,1)→(2,2)`
clamp test).

### WR-04: Cached core URLs reused after mid-fetch abort

**Files modified:** `packages/pipeline/src/core-loader.ts`
**Commit:** `6df8966` (co-committed with CR-02)
**Applied fix:** No standalone code change — the CR-02 fix resolves this
structurally: `cachedCoreURLs` is only populated on full success, and any
URLs created before a failure are revoked in the catch block. Added a
documentation comment at the top of the file explaining that
`releaseFfmpegCore()` must not be called on every encoder `dispose()`,
only on app unmount or explicit user request.

### WR-05: `progressbar` role missing `aria-live`

**Files modified:** `packages/ui/src/components/ExportPanel.tsx`
**Commit:** `7120b92`
**Applied fix:** Wrapped the `loading-core` and `rendering | encoding` CTA
bodies in `<div aria-live="polite" aria-atomic="false">` so screen readers
(NVDA, JAWS) announce dynamic `aria-valuenow` changes on the nested
`role="progressbar"` elements.

### WR-06: Memory estimate uses uncompressed bytes

**Files modified:** `packages/pipeline/src/resolution.ts`
**Commit:** `d54127a`
**Applied fix:** Divided the uncompressed per-frame byte count by 8 (typical
PNG compression ratio for SVG-rasterized frames with large flat regions)
before multiplying by `totalFrames`. Kept the 800 MB MEMFS ceiling but it now
reflects approximate on-disk footprint rather than a theoretical upper bound
that would reject many valid exports (e.g., 1080p/30fps/10s). The estimate is
still conservative vs 10:1+ ratios observed in practice but above the 3:1
worst-case floor for photographic content.

### WR-07: `useExport` never clears `controller` on `done` path before button re-enables

**Files modified:** `packages/ui/src/hooks/useExport.ts`
**Commit:** `9de68d0`
**Applied fix:** Call `setController(null)` immediately before
`setStatus({ phase: 'done', … })` in the success path. This closes the
window between status transition and the `finally` block where the Export
button was re-enabled but the completed controller was still parked in the
store slot, which could have caused a fast re-click's fresh controller to be
overwritten by `finally`'s idempotent `setController(null)`. The `finally`
call is retained for idempotency across error/abort paths.

---

_Fixed: 2026-04-22_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
