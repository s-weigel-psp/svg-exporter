---
phase: 02-encoder-spike-wasm-mvp-export
reviewed: 2026-04-21T00:00:00Z
depth: standard
files_reviewed: 19
files_reviewed_list:
  - apps/web/src/App.tsx
  - apps/web/vite.config.ts
  - packages/pipeline/package.json
  - packages/pipeline/src/core-loader.ts
  - packages/pipeline/src/encoder-interface.ts
  - packages/pipeline/src/ffmpeg-flags.ts
  - packages/pipeline/src/ffmpeg-wasm-encoder.ts
  - packages/pipeline/src/index.ts
  - packages/pipeline/src/recording-controller.ts
  - packages/pipeline/src/resolution.ts
  - packages/pipeline/src/__tests__/core-loader.test.ts
  - packages/pipeline/src/__tests__/encoder-flags.test.ts
  - packages/pipeline/src/__tests__/resolution.test.ts
  - packages/pipeline/tsconfig.json
  - packages/ui/src/components/ExportPanel.tsx
  - packages/ui/src/hooks/useExport.ts
  - packages/ui/src/index.ts
  - packages/ui/src/state/export-store.ts
  - packages/ui/src/__tests__/export-store.test.ts
findings:
  critical: 3
  warning: 7
  info: 4
  total: 14
status: issues_found
---

# Phase 02: Code Review Report

**Reviewed:** 2026-04-21
**Depth:** standard
**Files Reviewed:** 19
**Status:** issues_found

## Summary

The phase 02 implementation covers ffmpeg-wasm core loading, the rasterization/recording loop, the export store and `useExport` hook, and the export panel UI. The architecture is generally sound — the SMIL seek pattern is correct, the COOP/COEP headers are present in the dev server config, and the GIF two-pass approach is properly structured.

Three critical issues require attention before shipping: (1) Blob URLs created during core loading are never revoked even after the encoder terminates, creating a persistent memory leak per-session — and on cancellation mid-load the partially-fetched blobs are orphaned entirely. (2) User-supplied SVG content is serialized via `XMLSerializer` and embedded as a `data:` URI that feeds directly into an `<img>` element and subsequently into a canvas that is transferred to ffmpeg; while canvas-taint does not expose bytes back to JS, any `<script>` elements inside the SVG will execute in the document context when decoded via `img.decode()`, which is an XSS vector. (3) The `signal.throwIfAborted()` call at the top of the frame loop does not protect the rAF await itself — an abort signal fired during the `requestAnimationFrame` yield will not be seen until the next iteration, but worse, an abort fired during `img.decode()` or `encoder.writeFrame()` can leave the encoder in a half-written state while `recordAnimation` returns to the caller rather than throwing, because neither `img.decode()` nor the `writeFile` call propagates the AbortSignal.

Seven warnings cover logic gaps including: the ETA computation dividing by `pct` when `pct` is 0 (guarded only at >= 5, but not against the case where `encodeStartTime` was already set and `pct` drops back to 0 mid-encode), the `enforceEvenDimensions` rounding divergence from the ffmpeg scale filter, a double-export-trigger race condition, missing `aria-live` on the progress region, the `loadFfmpegCore` cache not being invalidated on abort, and the memory estimate formula using uncompressed bytes but describing itself as "conservative" when PNG compression ratios vary wildly.

---

## Critical Issues

### CR-01: XSS — `<script>` in user SVG executes during `img.decode()`

**File:** `packages/pipeline/src/recording-controller.ts:41-45`

**Issue:** The serialized SVG is embedded verbatim into a `data:image/svg+xml` URI and decoded via `new Image().decode()`. Browsers execute `<script>` elements inside SVG images loaded via `<img>` when the SVG is inlined as a data URI in the same origin. An attacker who provides an SVG containing `<script>alert(1)</script>` will get code execution in the app's origin. This is distinct from the canvas-taint problem; the script runs before any pixel is drawn.

```
const serialized = new XMLSerializer().serializeToString(svgEl);
const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
const img = new Image();
img.src = dataUri;
await img.decode();   // <-- scripts inside SVG run here
```

**Fix:** Strip `<script>` elements and `on*` event-handler attributes from the serialized SVG before constructing the data URI. The inlining step that runs before rasterization (mentioned in CLAUDE.md conventions) is the right place to sanitize. A targeted strip rather than a full DOMPurify pass is sufficient because the SVG is already parsed into a live DOM element:

```typescript
// In recording-controller.ts, before serialization:
function stripScripts(svgEl: SVGSVGElement): void {
  // Remove <script> elements
  svgEl.querySelectorAll('script').forEach(s => s.remove());
  // Remove on* event handler attributes from all elements
  svgEl.querySelectorAll('*').forEach(el => {
    for (const attr of [...el.attributes]) {
      if (attr.name.startsWith('on')) el.removeAttribute(attr.name);
    }
  });
}
```

Call `stripScripts` on a _clone_ of `svgEl` (not the live element) so user edits in the preview are not mutated. The existing serialization already operates on a snapshot, so cloning before stripping maintains correctness.

---

### CR-02: Memory leak — core Blob URLs never revoked

**File:** `packages/pipeline/src/core-loader.ts:34, 37-41`

**Issue:** `fetchWithProgress` creates Blob URLs via `URL.createObjectURL` for the JS, WASM, and optionally worker files. These URLs are cached indefinitely in `cachedCoreURLs` and are never revoked. Each URL holds a reference to a `Blob` in memory — for `@ffmpeg/core` this is roughly 25 MB (JS) + 30 MB (WASM) = ~55 MB that can never be GC'd for the lifetime of the tab.

More critically: if the `AbortSignal` fires mid-fetch (e.g., user cancels while "Loading encoder" is shown), the already-completed fetches have already created Blob URLs for the JS and/or WASM files, but `cachedCoreURLs` is not set (the assignment is at line 43, after all three fetches succeed). Those partially-created URLs are orphaned with no reference and no revocation path.

```typescript
// Line 34: URL created, stored only in local variable until line 43
const coreURL = await fetchWithProgress(`${base}/ffmpeg-core.js`, 'text/javascript');
// If abort fires here, wasmURL never created, but coreURL Blob leaks
const wasmURL = await fetchWithProgress(`${base}/ffmpeg-core.wasm`, 'application/wasm');
```

**Fix:** Track created URLs so they can be revoked on abort, and revoke them in `dispose()` or when no longer needed:

```typescript
let cachedCoreURLs: { coreURL: string; wasmURL: string; workerURL?: string } | null = null;

export async function loadFfmpegCore(
  onProgress: (bytesReceived: number, total: number) => void,
  signal: AbortSignal,
): Promise<{ coreURL: string; wasmURL: string; workerURL?: string }> {
  if (cachedCoreURLs) return cachedCoreURLs;

  const created: string[] = [];  // track for cleanup on abort

  async function fetchWithProgress(path: string, mime: string): Promise<string> {
    // ... existing implementation ...
    const url = URL.createObjectURL(blob);
    created.push(url);
    return url;
  }

  try {
    const coreURL = await fetchWithProgress(`${base}/ffmpeg-core.js`, 'text/javascript');
    const wasmURL = await fetchWithProgress(`${base}/ffmpeg-core.wasm`, 'application/wasm');
    const workerURL = isMT
      ? await fetchWithProgress(`${base}/ffmpeg-core.worker.js`, 'text/javascript')
      : undefined;

    cachedCoreURLs = { coreURL, wasmURL, workerURL };
    return cachedCoreURLs;
  } catch (err) {
    // Revoke any URLs created before the failure/abort
    created.forEach(u => URL.revokeObjectURL(u));
    throw err;
  }
}
```

Additionally, expose a `releaseFfmpegCore()` export that sets `cachedCoreURLs = null` and revokes the stored URLs, to be called from `FfmpegWasmEncoder.dispose()`.

---

### CR-03: Double-start race — `startExport` can be invoked twice concurrently

**File:** `packages/ui/src/hooks/useExport.ts:18-124`

**Issue:** `startExport` checks `project.status !== 'ready'` but does not check whether an export is already in progress. The `isExporting` flag in `ExportPanel` correctly disables the Export button during an active run, but `startExport` itself has no guard. If the export button is somehow double-clicked before the first `setStatus` call advances the phase out of `idle` (which happens asynchronously after the first `await loadFfmpegCore`), two concurrent export pipelines will be created. Both will share the same `setController` slot, meaning the first controller is overwritten and becomes unabortable. Both will write to ffmpeg's MEMFS simultaneously with overlapping filenames (`frame_00000.png`…), corrupting the output of both.

**Fix:** Add a synchronous guard at the top of `startExport` against the current store status:

```typescript
const startExport = useCallback(async () => {
  if (project.status !== 'ready') return;

  // Guard: reject if already running (handles rapid double-click before first await)
  const currentPhase = useExportStore.getState().status.phase;
  if (currentPhase !== 'idle' && currentPhase !== 'done' && currentPhase !== 'error') return;

  if (!validateFps(settings.fps)) { ... }
  // ... rest of function
}, [...]);
```

The synchronous read of `getState()` before any `await` makes this race-free.

---

## Warnings

### WR-01: Abort during `img.decode()` or `writeFile` not checked — partial frames may be written

**File:** `packages/pipeline/src/recording-controller.ts:29-54`

**Issue:** `signal.throwIfAborted()` is called at the top of the loop (line 31), but the loop body contains three unawaited async points — the `rAF` yield, `img.decode()`, and `encoder.writeFrame()` — none of which observe the abort signal. If the signal fires during `img.decode()` (which can take 50-200 ms for large SVGs), the frame loop will continue to completion for that iteration, write the frame, then only check abort on the next iteration's head. For a 120-frame render at 24 fps this means up to one extra frame is written and the encoder is not terminated promptly. More importantly, if abort fires during `encoder.writeFrame` (inside `ffmpeg.writeFile`), the frame may be partially written to MEMFS and finalize will either produce a corrupt file or throw — a scenario currently uncovered by tests.

**Fix:** Add signal checks after the rAF yield and after decode:

```typescript
await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
signal.throwIfAborted(); // check after rAF yield

// ...

await img.decode();
signal.throwIfAborted(); // check before writing to encoder MEMFS

const canvas = new OffscreenCanvas(outputDims.width, outputDims.height);
```

---

### WR-02: ETA divides by `pct` before the `>= 5` guard is meaningful

**File:** `packages/ui/src/hooks/useExport.ts:63-68`

**Issue:** The ETA formula is:

```typescript
const eta = pct >= 5 ? Math.round((elapsed / pct) * (100 - pct)) : 0;
```

If `encodeStartTime` was already set (i.e., a previous progress event had `pct >= 1` which set the start time), then on a subsequent event where `pct === 0` (e.g. ffmpeg resets progress for two-pass GIF between passes), `elapsed / pct` produces `Infinity`. The `pct >= 5` guard prevents this specific division for the value returned to the UI, but `encodeStartTime` is never reset between GIF passes, so the elapsed time accumulated in pass 1 inflates the ETA shown during pass 2.

**Fix:** Reset `encodeStartTime` to `0` when the encoding phase is entered for the first time (i.e., only set it once), and consider resetting it between GIF passes. Since the encoder's `onProgress` callback does not distinguish pass 1 from pass 2, the safest fix is to treat `pct < encodeStartPct` as a pass reset signal:

```typescript
let encodeStartTime = 0;
let lastPct = -1;
// ...
onProgress: (_phase: string, pct: number) => {
  if (encodeStartTime === 0 || pct < lastPct) {
    encodeStartTime = Date.now(); // reset on first call or pass boundary
  }
  lastPct = pct;
  const elapsed = (Date.now() - encodeStartTime) / 1000;
  const eta = pct >= 5 ? Math.round((elapsed / pct) * (100 - pct)) : 0;
  setStatus({ phase: 'encoding', pct, eta });
},
```

---

### WR-03: `enforceEvenDimensions` uses `Math.ceil` — diverges from ffmpeg `trunc` filter

**File:** `packages/pipeline/src/resolution.ts:3-5` and `packages/pipeline/src/ffmpeg-flags.ts:10`

**Issue:** `enforceEvenDimensions` rounds odd dimensions _up_ using `Math.ceil(w / 2) * 2`, while the ffmpeg scale filter uses `trunc(iw/2)*2`, which rounds _down_. For example, an input dimension of 101px: `Math.ceil(101/2)*2 = 102`, but `trunc(101/2)*2 = 100`. The `init()` return value used to size the `OffscreenCanvas` in `recordAnimation` will be 102 px wide, but ffmpeg will output a 100 px wide video. The result is a black 2-pixel right-column artifact on odd-dimension inputs at native resolution.

The issue is dormant when `viewBox` dimensions are even (common for designed assets) but will surface for screenshots-to-SVG or SVGs without explicit viewBox where the fallback 800×600 happens to be even. For `'native'` preset with odd source dimensions it is a real visual defect.

**Fix:** Choose one rounding direction and apply it consistently. The ffmpeg `scale` filter behavior (round down) is the authoritative output. Change `enforceEvenDimensions` to match:

```typescript
export function enforceEvenDimensions(w: number, h: number): { width: number; height: number } {
  return { width: Math.floor(w / 2) * 2, height: Math.floor(h / 2) * 2 };
}
```

Update `resolution.test.ts` to assert the corrected values (101→100, 201→200). Also update the `buildMp4Args` scale filter comment so both are documented as floor-to-even.

---

### WR-04: Cached core URLs reused after mid-fetch abort — stale partial state

**File:** `packages/pipeline/src/core-loader.ts:14`

**Issue:** The module-level `cachedCoreURLs` is only populated on full success (line 43). However, because of CR-02's lack of cleanup on abort, if a user cancels mid-load (getting a partial fetch of the WASM file), the next call to `loadFfmpegCore` will see `cachedCoreURLs === null` and start a fresh load — which is correct. But if `cachedCoreURLs` is populated (a full prior load succeeded) and then `FfmpegWasmEncoder.dispose()` is called (which calls `ffmpeg.terminate()`), the Blob URLs are still valid but the FFmpeg instance is gone. The next `encoder.init()` creates a new `FFmpeg()` and calls `load()` with the cached URLs — this is the intended behavior and works correctly per the `@ffmpeg/ffmpeg` docs. This is a latent concern rather than a current bug, but worth noting that `dispose()` and the cache are structurally decoupled: nothing prevents `cachedCoreURLs` from pointing to revoked URLs if the cleanup suggested in CR-02 is implemented carelessly. Ensure that `releaseFfmpegCore()` is only called when the app unmounts or the user explicitly requests it, not on every encoder dispose.

**Fix:** No immediate code change required if CR-02 fix is implemented with the scoped cleanup (only revoke on abort/error, leave cache intact on success). Add a comment to this effect.

---

### WR-05: `progressbar` role missing `aria-live` — screen readers won't announce updates

**File:** `packages/ui/src/components/ExportPanel.tsx:228-231, 239-248`

**Issue:** The `role="progressbar"` elements have `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-label`, which is correct. However, the progress container div does not have `aria-live="polite"` or `aria-atomic="true"`. Screen readers using browse mode will not announce progress changes unless the live region is declared on the container. NVDA and JAWS both require a live region ancestor to announce dynamic `aria-valuenow` changes.

**Fix:** Wrap the progress area in a live region:

```tsx
<div aria-live="polite" aria-atomic="false" className="flex flex-col gap-2">
  <div
    role="progressbar"
    aria-valuenow={...}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-label="Export progress"
    ...
  />
</div>
```

Alternatively, add `aria-live="polite"` to the outermost progress container div directly.

---

### WR-06: Memory estimate uses uncompressed bytes but PNG compression is significant

**File:** `packages/pipeline/src/recording-controller.ts:21-27` and `packages/pipeline/src/resolution.ts:24-28`

**Issue:** `estimatePeakMemoryMb` computes `width * height * 4 * totalFrames / 1_000_000` — pure uncompressed RGBA. The comment says "use uncompressed as conservative upper bound." For synthetic SVG animations with large flat color regions, PNG compression ratios of 10:1 to 20:1 are common, meaning the actual MEMFS usage may be 10-20x lower than the estimate. The 800 MB hard limit will incorrectly reject valid exports.

Concretely: a 1080p/30fps/10s export (1920×1080×4×300) = ~2.5 GB estimated → rejected. The actual PNG-compressed MEMFS usage for a typical animated SVG at this resolution would be ~200-500 MB — within limits.

**Fix:** Adjust the formula to use a more realistic compression factor, or widen the threshold documentation to acknowledge it is conservative by design and may block valid exports. A factor of 0.3 (assumes ~3:1 compression, the minimum for PNGs) would be more defensible than uncompressed:

```typescript
export function estimatePeakMemoryMb(width: number, height: number, fps: number, durationSeconds: number): number {
  const totalFrames = Math.ceil(fps * durationSeconds);
  const bytesPerFrameUncompressed = width * height * 4;
  // Assume minimum ~3:1 PNG compression as conservative floor
  const bytesPerFrameEstimate = bytesPerFrameUncompressed / 3;
  return Math.round((bytesPerFrameEstimate * totalFrames) / 1_000_000);
}
```

Also update the error message in `recording-controller.ts` (line 24) to say "~${estimatedMb} MB (estimated)" so users understand it is approximate.

---

### WR-07: `useExport` exports `controller` in store but never clears it on `done` path

**File:** `packages/ui/src/hooks/useExport.ts:122` and `packages/ui/src/state/export-store.ts:23`

**Issue:** In the success path, `setController(null)` is called from the `finally` block (line 122), which is correct. However, the `done` status is set at line 100 _before_ the `finally` block runs (`setStatus({ phase: 'done', ... })`). Between line 100 and line 122, the `controller` field in the store is still set to the now-completed (but not yet nulled) `AbortController`. If any subscriber reads `controller` during this window (e.g., `cancel()` is called immediately after the download triggers), `controller.abort()` will be called on an already-completed operation — harmless but logically incorrect. More concretely, after `setStatus({ phase: 'done' })`, the `isExporting` flag in `ExportPanel` becomes `false` and the Export button re-enables, but `controller` is still set. A fast second click before `finally` resolves will create a new controller and overwrite the old one before `setController(null)` runs, losing the new controller reference.

**Fix:** Call `setController(null)` immediately before `setStatus({ phase: 'done', ... })` in the success path, not only in `finally`:

```typescript
// Success path — clear controller before enabling the button
setController(null);
setStatus({ phase: 'done', blob, filename });
```

Keep `setController(null)` in `finally` as well (it is idempotent).

---

## Info

### IN-01: `outputDims` computed twice — once in `useExport`, once in `encoder.init`

**File:** `packages/ui/src/hooks/useExport.ts:49` and `packages/pipeline/src/ffmpeg-wasm-encoder.ts:21`

**Issue:** `computeOutputDimensions` is called in `useExport.ts` line 49 to compute `totalFrames` for the initial progress display, and again inside `FfmpegWasmEncoder.init()` line 21 for the actual rasterization dimensions. If the two calls ever diverge (different args), the progress display and the actual canvas size will be inconsistent. Currently they use the same inputs so this is not a bug, but it is fragile duplication.

**Suggestion:** Remove the redundant call in `useExport` and derive `totalFrames` from `verifiedDims` returned by `encoder.init()`:

```typescript
const verifiedDims = await encoder.init({ ... });
const totalFrames = Math.ceil(duration.duration * settings.fps);
setStatus({ phase: 'rendering', framesDone: 0, framesTotal: totalFrames });
```

The `outputDims` local variable in `useExport` is already unused after `verifiedDims` is set (line 79 passes `verifiedDims`, not `outputDims`). Delete it.

---

### IN-02: `buildMp4Args` missing `-preset` flag — encoding speed is ffmpeg default

**File:** `packages/pipeline/src/ffmpeg-flags.ts:4-15`

**Issue:** The `libx264` invocation omits `-preset`. The ffmpeg default is `medium`, which is fine for quality but slow in the browser. For a 30fps/10s export at 1080p, `medium` preset can take 3-5x longer than `fast` or `veryfast` with negligible quality difference for animation export use cases. This is not a correctness bug but will degrade perceived performance in the spike demo.

**Suggestion:** Add `-preset veryfast` for the wasm encoder path. This can be made configurable via `EncoderConfig` in a later phase:

```typescript
'-preset', 'veryfast',
```

---

### IN-03: `loadFfmpegCore` test suite does not test abort behavior

**File:** `packages/pipeline/src/__tests__/core-loader.test.ts`

**Issue:** The test file only tests `getCoreBasePath`. It does not test `loadFfmpegCore` at all — not the caching behavior, not abort handling, and not the progress callback. Given CR-02 (blob URL leak on abort), the lack of abort tests means the regression surface is entirely unguarded.

**Suggestion:** Add tests using `vi.fn()` for `fetch` and `URL.createObjectURL`/`revokeObjectURL` to verify: (a) cache is returned on second call without re-fetching, (b) blob URLs are revoked when the signal is aborted mid-fetch, (c) `onProgress` is called with increasing values.

---

### IN-04: `ExportPanel` `Row` component defined inline every render — stable reference lost

**File:** `packages/ui/src/components/ExportPanel.tsx:53-58`

**Issue:** The `Row` component is defined as a function expression inside `ExportPanel`'s render body. React will see a new component type on every render and will unmount/remount the `Row` subtree on each state update (e.g., every progress tick). This causes unnecessary DOM churn and will disrupt any focus management within `Row`'s children.

**Suggestion:** Extract `Row` to module scope (outside `ExportPanel`) or define it with `useMemo`/`useCallback`. Since it has no closure dependencies on component state, moving it outside the function is the zero-cost fix:

```typescript
// Outside ExportPanel:
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <label className="text-sm text-gray-400 shrink-0 w-28">{label}</label>
      <div className="flex-1">{children}</div>
    </div>
  );
}
```

---

_Reviewed: 2026-04-21_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
