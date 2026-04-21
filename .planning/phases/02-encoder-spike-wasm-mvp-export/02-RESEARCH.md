# Phase 2: Encoder Spike + Wasm MVP Export - Research

**Researched:** 2026-04-21
**Domain:** ffmpeg.wasm 0.12 browser encoding, Web Worker lifecycle, frame pipeline wiring, packages/pipeline structure
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Build the real export panel (same component tree Phase 4 completes), not a throwaway MVP.
- **D-02:** Functional in Phase 2: format toggle (MP4/GIF), resolution preset selector (native/720p/1080p/4K), framerate control (30fps default, 24/30/60 preset + free numeric), progress display (percent, current frame, ETA), cancel button, plain-text filename input (basename only).
- **D-03:** Stubbed for Phase 4: background picker and tier hint appear as greyed-out visible placeholder rows in the panel.
- **D-04:** Right column transitions from Phase 1's RightColumnStub to the export panel when an SVG is loaded.
- **D-05:** Load `@ffmpeg/core` lazily — only on first Export click.
- **D-06:** First Export click shows a byte-progress bar for the ~30MB core download via `ReadableStream` fetch streaming; wrap `toBlobURL` fetch to track bytes/total.
- **D-07:** After core load, seamlessly transition to real export progress display in the same progress bar area.
- **D-08 (Claude's discretion):** Create a new `FFmpeg` instance and Web Worker per export, terminate after output is read.
- **D-09 (Claude's discretion):** `packages/pipeline` is the home for `Encoder` interface + wasm implementation. `packages/ui` consumes `packages/pipeline`. `packages/core` stays focused on SVG/rasterization primitives.
- **D-10:** Codec constraints are hard requirements: `yuv420p`, even dimensions via `scale=trunc(iw/2)*2:trunc(ih/2)*2`, `-movflags +faststart` for all MP4. GIF uses two-pass `palettegen`/`paletteuse` with explicit Bayer dither. Validate dimensions before rendering any frame (fail fast).
- **D-11 (Claude's discretion):** Check `self.crossOriginIsolated` at export time. If true, attempt `@ffmpeg/core-mt` first; fall back silently to ST core on failure. Log which path was taken.

### Claude's Discretion

- Worker lifecycle: create/destroy per export (see D-08)
- `packages/pipeline` Encoder interface design (see D-09)
- MT upgrade path detection implementation (see D-11)
- Error boundary / error state design for export failures (EXPO-11)
- Exact approach for reading ffmpeg stderr progress into percent/frame/ETA

### Deferred Ideas (OUT OF SCOPE)

- Background picker (EXPO-05) — Phase 4
- Inline-editable filename segments (EXPO-07/EXPO-08) — Phase 4
- Filename sanitization (EXPO-12) — Phase 4
- Tier hint UI (TIER-05) — Phase 4
- Tier-3 SVG-with-baked-colors fallback (TIER-04) — Phase 4
- System ffmpeg detection and invocation (TIER-01) — Phase 5
- WebCodecs MP4 path via Mediabunny — future optimization, not v1
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EXPO-01 | MP4 (H.264) export with `yuv420p`, even dims, `+faststart` | ffmpeg.wasm exec() flags verified; scale filter documented |
| EXPO-02 | GIF export via `palettegen`/`paletteuse` two-pass pipeline | Exact flag set researched including `stats_mode=diff`, Bayer dither, `alpha_threshold` |
| EXPO-03 | Resolution presets: native / 720p / 1080p / 4K, preserving viewBox aspect ratio | Aspect-preserving scale math documented |
| EXPO-04 | Framerate control: 30fps default, 24/30/60 preset + free numeric | Simple state + ffmpeg `-framerate` flag |
| EXPO-09 | Export progress: percent, current frame, ETA | ffmpeg.wasm `on('progress')` callback pattern documented |
| EXPO-10 | Cancel mid-export cleanly | AbortSignal + FFmpeg.terminate() pattern documented |
| EXPO-11 | On failure: clear message, app returns to usable state | Error state design in Encoder interface |
| TIER-02 | Tier 2: use bundled `@ffmpeg/core` (single-threaded, self-hosted) | Full load() API documented; self-hosting pattern confirmed |
| TIER-03 | Tier 2.5: load `@ffmpeg/core-mt` when `crossOriginIsolated === true` | Detection + opportunistic load pattern documented |
| UX-02 | Loading state during rasterization and encoding | Progress phases: 'loading-core' → 'rendering' → 'encoding' → 'done' |
</phase_requirements>

---

## Summary

Phase 2 wires the encoder half of the pipeline that Phase 1 proved the rasterizer half of. The core technical work is: (1) integrate `@ffmpeg/ffmpeg` 0.12.15 with a self-hosted `@ffmpeg/core` 0.12.10, (2) implement the frame-loop that calls the Phase 1 rasterizer and feeds frames to ffmpeg's MEMFS, (3) build the `Encoder` interface in `packages/pipeline`, and (4) ship the real export panel replacing `RightColumnStub`.

The ffmpeg.wasm 0.12 API is well-documented and stable. The key patterns are all verified: `new FFmpeg()` → `ffmpeg.load({coreURL, wasmURL})` → `ffmpeg.writeFile(name, data)` → `ffmpeg.exec(args)` → `ffmpeg.readFile(name)` → `ffmpeg.terminate()`. Progress reporting uses `ffmpeg.on('progress', cb)` which delivers `{ progress: 0..1, time: number }`. The critical constraint is that ffmpeg.wasm instances must be terminated between exports to prevent MEMFS memory accumulation — a per-export instance lifecycle is the safest approach and matches D-08.

The most structurally new work is populating `packages/pipeline` from an empty stub. The package needs: an `Encoder` interface, a `FfmpegWasmEncoder` implementation, a `RecordingController` that orchestrates the rasterize→encode loop, and resolution/fps math utilities. The existing `ProjectState` ready shape (svgEl, viewBox, intrinsicSize, duration) provides exactly the inputs needed. The existing `usePlayback.ts` SMIL seek pattern (`pauseAnimations → setCurrentTime`) is the template for the frame-capture loop.

**Primary recommendation:** Build `packages/pipeline` with three layers: (1) pure math utilities (resolution scaling, even-dimension enforcement), (2) the `FfmpegWasmEncoder` class with explicit per-export lifecycle, (3) a `RecordingController` async function that drives the rasterize→encode loop. The export panel `useExport` hook in `packages/ui` orchestrates all three via a single `exportAnimation()` call.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Frame rasterization | Main thread (browser) | — | SVG setCurrentTime + drawImage requires mounted DOM; Chrome blocks OffscreenCanvas+SVG in workers |
| ffmpeg.wasm encoding | Web Worker (via FFmpeg class) | — | FFmpeg class internally spawns a worker; caller stays on main thread but encoding is off-thread |
| Encoder interface + orchestration | packages/pipeline | — | Isolates long-running stateful process from React lifecycle |
| Export panel UI + state | packages/ui | — | React components + Zustand export-store; consumes pipeline |
| Resolution/fps math | packages/pipeline | — | Pure, testable, no DOM |
| Progress state | Zustand export-store (packages/ui) | — | Progress flows from pipeline callbacks into store for React to render |
| ffmpeg.wasm core file hosting | apps/web/public/ffmpeg/ | — | Self-hosted per privacy constraint; never loaded from CDN at runtime |
| crossOriginIsolated detection | packages/pipeline (at load time) | — | Determines ST vs MT core before load(); not a UI concern |

---

## Standard Stack

### Core (Phase 2 additions to what Phase 1 installed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@ffmpeg/ffmpeg` | 0.12.15 | FFmpeg JS API — load, exec, writeFile, readFile | Stable 0.12 API; only maintained pure-wasm ffmpeg port [VERIFIED: npm registry] |
| `@ffmpeg/util` | 0.12.2 | `toBlobURL`, `fetchFile` helpers | Required for same-origin blob URL creation for core files [VERIFIED: npm registry] |
| `@ffmpeg/core` | 0.12.10 | Single-threaded wasm core | No SAB/COOP/COEP requirement; default tier [VERIFIED: npm registry] |
| `@ffmpeg/core-mt` | 0.12.10 | Multi-threaded wasm core | Opportunistic when `crossOriginIsolated`; 2-4x faster [VERIFIED: npm registry] |

The 0.12 line is a matched set. Do not mix with 0.11.x — the API changed from function-based to class-based. [VERIFIED: STACK.md]

**Note:** `@ffmpeg/core` and `@ffmpeg/core-mt` are NOT regular npm dependencies. Their `.wasm`, `.js`, and (for MT) `.worker.js` files are copied to `apps/web/public/ffmpeg/` at build time and referenced via `toBlobURL('/ffmpeg/ffmpeg-core.js', ...)`. They are fetched at runtime via self-hosted URLs, not bundled by Vite.

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| (none new) | — | Phase 2 has no additional UI library dependencies | — |

**Installation:**
```bash
cd /path/to/project
pnpm add --filter @svg-exporter/pipeline @ffmpeg/ffmpeg@0.12.15 @ffmpeg/util@0.12.2
# Core files are NOT npm deps — copy to public/ at build time:
# node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.{js,wasm} → apps/web/public/ffmpeg/
# node_modules/@ffmpeg/core-mt/dist/esm/ffmpeg-core.{js,wasm,worker.js} → apps/web/public/ffmpeg-mt/
```

**Version verification:** Confirmed against npm registry 2026-04-21:
- `@ffmpeg/ffmpeg`: 0.12.15 [VERIFIED: npm view]
- `@ffmpeg/core`: 0.12.10 [VERIFIED: npm view]
- `@ffmpeg/core-mt`: 0.12.10 [VERIFIED: npm view]
- `@ffmpeg/util`: 0.12.2 [VERIFIED: npm view]

---

## Architecture Patterns

### System Architecture Diagram

```
User clicks "Export"
        │
        ▼
ExportPanel (packages/ui)
  → useExport hook
        │
        ├─── Phase: 'loading-core' (if first export)
        │    └─→ loadFfmpegCore()  [fetch ST or MT .js/.wasm from /public/ffmpeg/]
        │         ReadableStream byte counter → coreLoadProgress (0→100%)
        │         toBlobURL() → coreURL, wasmURL, [workerURL for MT]
        │
        ├─── Phase: 'rendering' + 'encoding' (interleaved per frame)
        │    └─→ RecordingController.recordAnimation()
        │         │
        │         │  for each frame t = 0, 1/fps, 2/fps, ... duration
        │         │    ┌─────────────────────────────────────────────┐
        │         │    │  MAIN THREAD                                 │
        │         │    │  svgEl.pauseAnimations()                     │
        │         │    │  svgEl.setCurrentTime(t)                     │
        │         │    │  await rAF                                   │
        │         │    │  XMLSerializer → data URI → Image.decode()   │
        │         │    │  OffscreenCanvas.drawImage() → ImageBitmap   │
        │         │    │  bitmap → PNG Uint8Array                     │
        │         │    └─────────────────────────────────────────────┘
        │         │          │
        │         │    ffmpeg.writeFile('frame_NNNNN.png', pngBytes)
        │         │          │ (frames accumulate in MEMFS)
        │         │
        │         └─→ FfmpegWasmEncoder.finalize()
        │              │
        │              │  MP4: ffmpeg.exec(['-framerate', fps, '-i', 'frame_%05d.png',
        │              │         '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
        │              │         '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        │              │         '-crf', '18', '-movflags', '+faststart', 'out.mp4'])
        │              │
        │              │  GIF: two-pass:
        │              │    pass1: ffmpeg.exec(['-i', 'frame_%05d.png',
        │              │             '-vf', 'palettegen=stats_mode=diff', 'palette.png'])
        │              │    pass2: ffmpeg.exec(['-i', 'frame_%05d.png', '-i', 'palette.png',
        │              │             '-lavfi', 'paletteuse=dither=bayer:bayer_scale=5:alpha_threshold=128',
        │              │             'out.gif'])
        │              │
        │              └─→ ffmpeg.readFile('out.mp4'|'out.gif') → Uint8Array → Blob
        │
        ├─── Phase: 'done'
        │    └─→ <a download> trigger via URL.createObjectURL(blob)
        │
        └─── On cancel (AbortSignal)
             └─→ ffmpeg.terminate() → cleanup MEMFS → reset to idle state
```

### Recommended Project Structure (packages/pipeline)

```
packages/pipeline/
├── src/
│   ├── encoder-interface.ts        # Encoder interface + EncoderInit type
│   ├── ffmpeg-wasm-encoder.ts      # FfmpegWasmEncoder class
│   ├── recording-controller.ts     # recordAnimation() async orchestrator
│   ├── resolution.ts               # computeOutputDimensions(), enforceEvenDims()
│   ├── core-loader.ts              # loadFfmpegCore() with ReadableStream progress
│   └── index.ts                    # public exports
├── package.json
└── README.md
```

```
packages/ui/src/
├── components/
│   ├── ExportPanel.tsx             # replaces RightColumnStub.tsx
│   └── RightColumnStub.tsx         # DELETED in Phase 2
├── hooks/
│   ├── usePlayback.ts              # existing — unchanged
│   ├── useSvgLoader.ts             # existing — unchanged
│   └── useExport.ts                # NEW — orchestrates export lifecycle
└── state/
    ├── project-store.ts            # existing — unchanged
    └── export-store.ts             # NEW — export progress/settings state
```

### Pattern 1: ffmpeg.wasm 0.12 Load and Exec

**What:** Class-based API. `new FFmpeg()` → `.load()` → `.writeFile()` → `.exec()` → `.readFile()` → `.terminate()`.

**When to use:** For every browser-tier export in Phase 2.

**Core load with self-hosted files:**
```typescript
// Source: ffmpegwasm.netlify.app docs (verified via STACK.md)
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';

async function loadCore(
  onProgress: (bytes: number, total: number) => void,
  signal: AbortSignal
): Promise<{ coreURL: string; wasmURL: string; workerURL?: string }> {
  const isMT = self.crossOriginIsolated;
  const base = isMT ? '/ffmpeg-mt' : '/ffmpeg';

  // Streaming fetch for byte-level progress
  async function fetchWithProgress(path: string, mime: string): Promise<string> {
    const res = await fetch(path, { signal });
    const total = Number(res.headers.get('content-length') ?? 0);
    const reader = res.body!.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onProgress(received, total);
    }
    const blob = new Blob(chunks, { type: mime });
    return URL.createObjectURL(blob);
  }

  const coreURL = await fetchWithProgress(`${base}/ffmpeg-core.js`, 'text/javascript');
  const wasmURL = await fetchWithProgress(`${base}/ffmpeg-core.wasm`, 'application/wasm');
  const workerURL = isMT
    ? await fetchWithProgress(`${base}/ffmpeg-core.worker.js`, 'text/javascript')
    : undefined;

  return { coreURL, wasmURL, workerURL };
}
```

**Note on toBlobURL vs manual fetch:** The D-06 requirement to track download bytes forces a manual streaming fetch rather than using `toBlobURL` directly (which does not expose progress). The pattern above streams the response, tracks bytes, then creates a blob URL manually — equivalent to what `toBlobURL` does internally. [ASSUMED — toBlobURL internals not verified, but the streaming approach is standard Web API]

**Per-export lifecycle:**
```typescript
// Source: ffmpegwasm.netlify.app/docs/api
const ffmpeg = new FFmpeg();
ffmpeg.on('progress', ({ progress, time }) => {
  // progress: 0.0 → 1.0
  // time: current encode position in microseconds
  onProgress(Math.round(progress * 100));
});
await ffmpeg.load({ coreURL, wasmURL, workerURL });
// ... writeFile, exec, readFile ...
await ffmpeg.terminate(); // CRITICAL: releases MEMFS memory
```

### Pattern 2: Frame Writing Strategy

All frames are written to MEMFS before the encode `exec()` call. The ffmpeg.wasm 0.12 API does not support stdin piping for image sequences in the same way the native CLI does. This means frames accumulate in MEMFS before encode begins.

**Frame naming convention:** `frame_%05d.png` (zero-padded 5 digits, e.g. `frame_00001.png`).

```typescript
// Convert ImageBitmap to PNG Uint8Array via OffscreenCanvas
async function bitmapToPng(bitmap: ImageBitmap): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

// Write frame to MEMFS
const idx = String(frameIndex).padStart(5, '0');
await ffmpeg.writeFile(`frame_${idx}.png`, await bitmapToPng(bitmap));
bitmap.close(); // release ImageBitmap immediately
```

**Memory note:** At 1080p, each PNG frame is ~2-4MB compressed. 300 frames (30fps × 10s) = 600MB-1.2GB in MEMFS. For Phase 2, document the practical cap and surface a warning at export time. Per D-08, `terminate()` after each export clears MEMFS. [VERIFIED: PITFALLS.md Pitfall 6]

### Pattern 3: MP4 ffmpeg Flags

```typescript
// All flags are non-negotiable defaults per D-10
await ffmpeg.exec([
  '-framerate', String(fps),
  '-i', 'frame_%05d.png',
  '-c:v', 'libx264',
  '-pix_fmt', 'yuv420p',           // required for iOS + broad player compat
  '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',  // force even dimensions
  '-crf', '18',                    // visually lossless quality
  '-movflags', '+faststart',       // moov atom before mdat
  'out.mp4',
]);
```

**Even dimension enforcement:** Validate before the frame loop, not after. Compute output dimensions from the resolution preset + viewBox aspect ratio, round up to even. Show inline UI warning if native resolution adjusted. [VERIFIED: PITFALLS.md Pitfall 2]

### Pattern 4: GIF Two-Pass Encoding

```typescript
// Pass 1: palette generation
await ffmpeg.exec([
  '-framerate', String(fps),
  '-i', 'frame_%05d.png',
  '-vf', 'palettegen=stats_mode=diff',  // stats_mode=diff weights moving regions
  'palette.png',
]);

// Pass 2: palette use with Bayer dither
await ffmpeg.exec([
  '-framerate', String(fps),
  '-i', 'frame_%05d.png',
  '-i', 'palette.png',
  '-lavfi', 'paletteuse=dither=bayer:bayer_scale=5:alpha_threshold=128',
  'out.gif',
]);
```

**Why Bayer dither:** Error-diffusion dithers (`sierra2_4a` default) do not respect alpha boundaries and produce color bleed into transparent regions. Bayer dither is spatially predictable and does not diffuse across alpha. [VERIFIED: PITFALLS.md Pitfall 7]

**`alpha_threshold=128`:** Controls the binary-alpha cutoff for 1-bit GIF transparency. Required to prevent semi-transparent SVG antialiasing edges from producing halos.

**`stats_mode=diff`:** Weights the palette generation toward pixels that change between frames (animated elements), rather than global-across-all-frames. Produces better palette quality for SMIL animations where the background is static. [CITED: blog.pkh.me/p/21-high-quality-gif-with-ffmpeg.html via PITFALLS.md sources]

### Pattern 5: Resolution Scaling Math

```typescript
// Source: pure math, no external library needed
function computeOutputDimensions(
  viewBox: { width: number; height: number } | null,
  intrinsicSize: { width: number; height: number } | null,
  preset: 'native' | '720p' | '1080p' | '4k'
): { width: number; height: number } {
  const srcW = viewBox?.width ?? intrinsicSize?.width ?? 800;
  const srcH = viewBox?.height ?? intrinsicSize?.height ?? 600;
  const aspectRatio = srcW / srcH;

  let targetH: number;
  switch (preset) {
    case '720p':  targetH = 720;  break;
    case '1080p': targetH = 1080; break;
    case '4k':    targetH = 2160; break;
    case 'native': return enforceEvenDimensions(srcW, srcH);
  }
  const targetW = targetH * aspectRatio;
  return enforceEvenDimensions(targetW, targetH);
}

function enforceEvenDimensions(w: number, h: number): { width: number; height: number } {
  return {
    width: Math.ceil(w / 2) * 2,
    height: Math.ceil(h / 2) * 2,
  };
}
```

**Validate before rendering:** Call `computeOutputDimensions()` before the frame loop starts. If `preset === 'native'` and dimensions were adjusted, show inline UI message: `"Adjusting to {w}×{h} for H.264 compatibility"`.

### Pattern 6: Progress Reporting

ffmpeg.wasm 0.12 `on('progress')` callback:
```typescript
ffmpeg.on('progress', ({ progress }) => {
  // progress is 0.0 → 1.0 during exec()
  // Use for encode phase only; render phase has its own per-frame counter
});
```

**ETA computation:** Track `startTime` when encode begins. `eta = (elapsed / progress) * (1 - progress)`. Display as seconds rounded to nearest integer.

**Three distinct progress phases for UX-02:**
1. `'loading-core'`: byte progress (bytes received / content-length) × 100
2. `'rendering'`: framesDone / framesTotal × 100
3. `'encoding'`: ffmpeg.on('progress') value × 100

The Zustand export-store tracks the active phase so ExportPanel renders the correct label and value.

### Pattern 7: Cancellation

```typescript
// AbortSignal gates the frame loop; ffmpeg.terminate() stops the encoder
async function recordAnimation(params: { signal: AbortSignal; ... }) {
  for (let i = 0; i < totalFrames; i++) {
    params.signal.throwIfAborted(); // throws DOMException AbortError
    // ... rasterize + writeFile ...
  }
  // If signal fires during exec(), terminate() is the only clean exit
  params.signal.addEventListener('abort', () => { ffmpeg.terminate(); });
  await ffmpeg.exec([...]);
}
```

On cancel: call `controller.abort()` → frame loop stops (or encoder terminates mid-exec) → catch `AbortError` → export-store resets to `{ status: 'idle' }`. No orphaned state. [VERIFIED: CONTEXT.md D-08, EXPO-10]

### Pattern 8: packages/pipeline Encoder Interface

```typescript
// packages/pipeline/src/encoder-interface.ts
export type ExportFormat = 'mp4' | 'gif';

export type ResolutionPreset = 'native' | '720p' | '1080p' | '4k';

export interface EncoderConfig {
  format: ExportFormat;
  fps: number;
  resolution: ResolutionPreset;
  viewBox: { width: number; height: number } | null;
  intrinsicSize: { width: number; height: number } | null;
  coreURLs: { coreURL: string; wasmURL: string; workerURL?: string };
  onProgress: (phase: 'rendering' | 'encoding', pct: number) => void;
  signal: AbortSignal;
}

export interface Encoder {
  /** Initialize ffmpeg and compute output dimensions. */
  init(config: EncoderConfig): Promise<{ width: number; height: number }>;
  /** Called once per frame, in order. bitmap is closed after this returns. */
  writeFrame(bitmap: ImageBitmap, frameIndex: number): Promise<void>;
  /** Runs ffmpeg exec + returns output as Uint8Array. */
  finalize(): Promise<Uint8Array>;
  /** Terminates the FFmpeg worker and clears MEMFS. */
  dispose(): Promise<void>;
}
```

**Interface is finalized at phase end** per D-09. The interface above represents the recommended shape — Claude's discretion per D-09. The planner should preserve this shape unless implementation reveals a necessary change.

### Pattern 9: useExport Hook Structure

```typescript
// packages/ui/src/hooks/useExport.ts — orchestration hook
export interface ExportSettings {
  format: ExportFormat;
  resolution: ResolutionPreset;
  fps: number;
  filename: string;       // plain basename, no extension
}

export function useExport(svgEl: SVGSVGElement | null) {
  // Uses export-store for status/progress
  // Calls loadFfmpegCore() on first export (caches URLs in module-level var)
  // Calls recordAnimation() from packages/pipeline
  // Triggers download via <a download> on success
}
```

### Anti-Patterns to Avoid

- **Buffering ImageBitmaps in an array:** Creates array of hundreds of bitmaps. Instead: rasterize, convert to PNG Uint8Array, write to MEMFS, close bitmap, advance loop.
- **Reusing the same FFmpeg instance across exports:** MEMFS accumulates. Terminate and recreate per D-08.
- **Loading core-mt without checking crossOriginIsolated first:** Will throw if SAB is unavailable. Always check at runtime before attempting MT load.
- **Using blob URLs for SVG rasterization:** Taints canvas in Safari. Continue using data URIs as established in Phase 1.
- **Putting Encoder logic inside packages/ui:** Violates D-09 and the architecture principle. Pipeline orchestration is separate from React lifecycle.
- **Skipping `signal.throwIfAborted()` at the start of each frame iteration:** If export is cancelled during a rAF await, the loop will complete the current frame before checking. Add the check at the loop head, not just around rAF.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| GIF palette quantization | Custom color quantizer | ffmpeg `palettegen`/`paletteuse` | ffmpeg's palette pipeline produces far better GIFs than JS dithering libraries (gif.js, gifenc) |
| MP4 container muxing | Custom MP4 muxer | ffmpeg.wasm libx264 | Handles moov atom ordering, faststart rewrite, yuv420p conversion — all platform-specific concerns |
| Streaming fetch with progress | Custom fetch wrapper | Standard `ReadableStream` + `getReader()` | Native API, no dependency needed |
| ETA calculation | Third-party progress lib | Simple `(elapsed / progress) * (1 - progress)` | Trivial, no library needed |
| Blob URL cleanup | Manual URL.revokeObjectURL tracking | Pattern: revoke after download link click + 60s setTimeout | Standard browser pattern |

**Key insight:** In the encoding domain, ffmpeg handles virtually every hard problem (codec compliance, container format, palette optimization). Phase 2's value is in correctly wiring ffmpeg — not in building alternatives to it.

---

## Common Pitfalls

### Pitfall 1: H.264 odd dimension failure after long rasterization

**What goes wrong:** User exports a native-resolution SVG with odd viewBox dims (e.g. 501×333). App rasterizes all 300 frames successfully, then ffmpeg fails with `width or height not divisible by 2`. User sees error after ~30s of work.

**Why it happens:** `scale=trunc(iw/2)*2:trunc(ih/2)*2` prevents it in ffmpeg, but only if the rasterization dimensions also match. If frames were written at 501×333 and the scale filter is applied, ffmpeg still needs the output pixel count to work out to even, which it will — but validate before to give the user a clear warning.

**How to avoid:** Call `computeOutputDimensions()` before the frame loop. If native dims were adjusted, show inline warning. Pass the validated (even) dimensions to both the rasterizer canvas AND ffmpeg.

### Pitfall 2: FFmpeg progress callback fires with 0% until near end

**What goes wrong:** For short exports (< 2s of output), ffmpeg may emit only one or two progress events, jumping from 0% to 100% with nothing in between. The UI appears frozen.

**Why it happens:** ffmpeg emits progress proportional to output time processed. Short outputs have few demuxer-level time segments to report on.

**How to avoid:** Show frame-write progress (render phase) as the primary progress indicator. The encoding phase progress is a secondary indicator. For Phase 2, the render phase is usually the longer operation (SMIL seeking is sequential), so users see meaningful progress throughout.

### Pitfall 3: toBlobURL vs manual streaming fetch

**What goes wrong:** Using `toBlobURL` directly from `@ffmpeg/util` does not expose byte-level progress. D-06 requires a real byte-progress bar for the ~30MB core download.

**How to avoid:** Implement `fetchWithProgress()` as shown in Pattern 1. Track bytes from `ReadableStream.getReader()` reads against `Content-Length` header. The server at `/ffmpeg/ffmpeg-core.wasm` must be Vite's dev server (which sets `Content-Length`). Verify in production (Cloudflare Pages, etc.) also serves `Content-Length` for static assets — it does by default.

### Pitfall 4: Core asset self-hosting setup

**What goes wrong:** Developer adds `@ffmpeg/core` as a regular npm dep and tries to import `@ffmpeg/core/ffmpeg-core.js`. Vite tries to bundle it (wrong). Or the core files aren't copied to `public/`, so the fetch 404s.

**How to avoid:** The core wasm/js files must be served as static assets from `apps/web/public/ffmpeg/`. The build setup needs a copy step (postinstall script or Vite plugin) to copy `node_modules/@ffmpeg/core/dist/esm/{ffmpeg-core.js,ffmpeg-core.wasm}` to `apps/web/public/ffmpeg/`. Same for MT variant to `public/ffmpeg-mt/`. Document this in the plan as a Wave 0 setup task.

**Vite public directory approach:**
```
apps/web/public/
├── ffmpeg/
│   ├── ffmpeg-core.js        (from @ffmpeg/core/dist/esm/)
│   └── ffmpeg-core.wasm      (from @ffmpeg/core/dist/esm/)
└── ffmpeg-mt/
    ├── ffmpeg-core.js        (from @ffmpeg/core-mt/dist/esm/)
    ├── ffmpeg-core.wasm      (from @ffmpeg/core-mt/dist/esm/)
    └── ffmpeg-core.worker.js (from @ffmpeg/core-mt/dist/esm/)
```

### Pitfall 5: COOP/COEP already set in vite.config — do not remove

**What's already true:** `apps/web/vite.config.ts` already sets `COOP: same-origin` and `COEP: require-corp` in dev server headers. [VERIFIED: read vite.config.ts]. This means `crossOriginIsolated` will be `true` in local dev, so the MT core path will be attempted even during development. Keep this — it's the correct setup that matches production (Cloudflare Pages with COOP/COEP headers).

**Implication:** In dev, MT core will be loaded if `@ffmpeg/core-mt` is self-hosted in `public/ffmpeg-mt/`. Developers will see the MT path in development. This is correct behavior.

### Pitfall 6: GIF two-pass requires separate exec() calls

**What goes wrong:** Attempt to combine palettegen + paletteuse into a single `ffmpeg.exec()` call using `-filter_complex`. While possible with pipes in native ffmpeg, the MEMFS-based workflow makes two separate exec() calls safer — first to produce `palette.png`, then to produce `out.gif` using the palette.

**How to avoid:** Use two explicit exec() calls as shown in Pattern 4. The palette.png is a small file (~1KB) and persists in MEMFS between exec() calls within the same FFmpeg instance lifetime.

---

## Code Examples

### Frame rasterization loop (adapted from Phase 1 pattern)

```typescript
// Source: Phase 1 SMIL seek pattern (usePlayback.ts) + ARCHITECTURE.md
// Runs on main thread only
async function rasterizeFrame(
  svgEl: SVGSVGElement,
  t: number,
  width: number,
  height: number,
): Promise<ImageBitmap> {
  svgEl.pauseAnimations();
  svgEl.setCurrentTime(t);
  // Force animation queue flush before serialization
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

  const serialized = new XMLSerializer().serializeToString(svgEl);
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

  const img = new Image();
  img.src = dataUri;
  await img.decode();

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.transferToImageBitmap();
}
```

### Export store shape (Zustand)

```typescript
// packages/ui/src/state/export-store.ts
export type ExportStatus =
  | { phase: 'idle' }
  | { phase: 'loading-core'; bytesPct: number }
  | { phase: 'rendering'; framesDone: number; framesTotal: number }
  | { phase: 'encoding'; pct: number; eta: number }
  | { phase: 'done'; blob: Blob; filename: string }
  | { phase: 'error'; message: string };

interface ExportStore {
  status: ExportStatus;
  settings: { format: ExportFormat; resolution: ResolutionPreset; fps: number; filename: string };
  controller: AbortController | null;
  setStatus: (s: ExportStatus) => void;
  updateSettings: (partial: Partial<ExportStore['settings']>) => void;
  setController: (c: AbortController | null) => void;
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| ffmpeg.wasm function-based API (0.11.x) | Class-based API `new FFmpeg()` (0.12.x) | 0.12.0 release 2023 | Cannot mix 0.11 and 0.12 patterns — all examples online may be stale |
| `ffmpeg.run()` / `ffmpeg.FS()` (0.11.x API) | `ffmpeg.exec()` / `ffmpeg.writeFile()` / `ffmpeg.readFile()` | 0.12.0 | Old tutorials using `ffmpeg.run` are 0.11.x and will not work |
| `mp4-muxer` for WebCodecs | Mediabunny (same author) | 2024 | mp4-muxer deprecated; not relevant to Phase 2 (using ffmpeg.wasm, not WebCodecs) |
| `gif.js` / `gifenc` for GIF | ffmpeg `palettegen`/`paletteuse` | Project decision (Phase 1 research) | Better quality, no extra dependency |

**Deprecated/outdated:**
- `ffmpeg.run()`, `ffmpeg.FS()`: These are the 0.11.x API. Do NOT use. [CITED: STACK.md]
- CDN-loaded core (unpkg.com): Privacy + CSP constraint. Self-host in `public/`. [CITED: CLAUDE.md]

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `toBlobURL` internally fetches then creates a Blob URL (manual stream equivalent) | Pattern 1 | Low — the streaming approach works regardless of toBlobURL internals |
| A2 | Cloudflare Pages / Vite dev server both serve `Content-Length` for static WASM assets | Pitfall 3 | Low — if missing, progress bar shows 0% until complete; functional but less polished |
| A3 | ffmpeg.wasm `on('progress')` fires with `progress: 0..1` semantics for the `exec()` phase only (not during `load()`) | Pattern 6 | Medium — if `load()` also fires progress events, the loading-core byte tracking could conflict; handle by only registering the exec progress listener after `load()` resolves |
| A4 | Two separate `exec()` calls within the same FFmpeg instance share MEMFS state (palette.png persists between passes) | Pattern 4 (GIF) | Medium — if MEMFS is cleared between exec() calls, pass 2 won't find palette.png. Mitigation: verify in implementation; if it doesn't persist, write palette to a temp path and re-read it |

---

## Open Questions

1. **ffmpeg.wasm MEMFS frame accumulation limit for Phase 2**
   - What we know: 1080p × 30fps × 10s = ~300 frames × ~3MB each = ~900MB MEMFS usage
   - What's unclear: Whether the wasm memory ceiling is a practical problem for the Phase 2 demo scenarios (likely short test SVGs <5s)
   - Recommendation: Document a cap in the UI — refuse to export if `resolution × fps × duration > threshold` (e.g. 800MB). Emit a console warning. Implement the cap check before the frame loop in Phase 2.

2. **ImageBitmap → PNG conversion performance**
   - What we know: `OffscreenCanvas.convertToBlob()` is the browser-native path
   - What's unclear: Whether there is a faster path using `canvas.toBlob()` vs `OffscreenCanvas.convertToBlob()` on all three browsers
   - Recommendation: Use `OffscreenCanvas.convertToBlob()` as the standard path. If performance is unacceptable in testing, the plan can add a fallback.

3. **ffmpeg.wasm `on('progress')` granularity for short exports**
   - What we know: For short animations, progress events may be sparse (Pitfall 2 above)
   - What's unclear: Exact minimum output duration before meaningful progress events appear
   - Recommendation: Rely on render-phase frame counter as the primary UX progress signal; treat encode-phase ffmpeg progress as a supplement.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | pnpm, Vite, Vitest | ✓ | (system) | — |
| pnpm | Workspace management | ✓ | (system) | — |
| `@ffmpeg/ffmpeg` | Encoder | ✗ (not yet installed) | 0.12.15 | Install: `pnpm add --filter @svg-exporter/pipeline @ffmpeg/ffmpeg@0.12.15` |
| `@ffmpeg/util` | Core loading | ✗ (not yet installed) | 0.12.2 | Install: `pnpm add --filter @svg-exporter/pipeline @ffmpeg/util@0.12.2` |
| `@ffmpeg/core` | ST wasm core files | ✗ (not yet installed) | 0.12.10 | Install + copy to public/ |
| `@ffmpeg/core-mt` | MT wasm core files | ✗ (not yet installed) | 0.12.10 | Install + copy to public-mt/ |
| `packages/pipeline/package.json` | Pipeline package exists | ✗ (no package.json, only README) | — | Create package.json in Wave 0 |
| Vite dev server COOP/COEP headers | crossOriginIsolated detection | ✓ | Already set in apps/web/vite.config.ts | — |

**Missing dependencies with no fallback:**
- `@ffmpeg/ffmpeg`, `@ffmpeg/util`, `@ffmpeg/core`, `@ffmpeg/core-mt` — must be installed before any encoding work
- `packages/pipeline/package.json` — package must be initialized before imports work

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.4 (already installed in packages/core) |
| Config file | Vitest config embedded in vite.config or package.json scripts |
| Quick run command | `pnpm --filter @svg-exporter/pipeline test` |
| Full suite command | `pnpm -r test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| EXPO-01 | `computeOutputDimensions` + even-dim enforcement | unit | `pnpm --filter @svg-exporter/pipeline test -- resolution` | ❌ Wave 0 |
| EXPO-02 | GIF flag set construction (palettegen/paletteuse args) | unit | `pnpm --filter @svg-exporter/pipeline test -- gif-flags` | ❌ Wave 0 |
| EXPO-03 | Resolution scaling math preserves aspect ratio | unit | `pnpm --filter @svg-exporter/pipeline test -- resolution` | ❌ Wave 0 |
| EXPO-04 | Framerate control validates positive integer | unit | `pnpm --filter @svg-exporter/pipeline test -- fps` | ❌ Wave 0 |
| EXPO-09 | Progress phase transitions (loading→rendering→encoding) | unit (export-store) | `pnpm --filter @svg-exporter/ui test` | ❌ Wave 0 |
| EXPO-10 | Cancel via AbortSignal stops frame loop | unit | `pnpm --filter @svg-exporter/pipeline test -- cancel` | ❌ Wave 0 |
| EXPO-11 | Error state resets export-store to idle | unit (export-store) | `pnpm --filter @svg-exporter/ui test` | ❌ Wave 0 |
| TIER-02 | Self-hosted core URL construction | unit | `pnpm --filter @svg-exporter/pipeline test -- core-loader` | ❌ Wave 0 |
| TIER-03 | crossOriginIsolated → MT vs ST core selection | unit (mock self) | `pnpm --filter @svg-exporter/pipeline test -- core-loader` | ❌ Wave 0 |

**Note:** ffmpeg.wasm integration tests (actual encode) are integration-level and run manually. Unit tests cover the pure logic around the encoder (dimension math, flag construction, store transitions, cancellation logic). Actual `ffmpeg.exec()` calls are not unit-testable without a browser environment and real wasm binary.

### Sampling Rate
- **Per task commit:** `pnpm --filter @svg-exporter/pipeline test`
- **Per wave merge:** `pnpm -r test`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `packages/pipeline/package.json` — initialize package with Vitest
- [ ] `packages/pipeline/src/__tests__/resolution.test.ts` — covers EXPO-01, EXPO-03
- [ ] `packages/pipeline/src/__tests__/core-loader.test.ts` — covers TIER-02, TIER-03
- [ ] `packages/pipeline/src/__tests__/encoder-flags.test.ts` — covers EXPO-01 (MP4 flags), EXPO-02 (GIF flags), EXPO-04
- [ ] `packages/ui/src/__tests__/export-store.test.ts` — covers EXPO-09, EXPO-10, EXPO-11
- [ ] Framework install: `pnpm add --filter @svg-exporter/pipeline vitest typescript`

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | — |
| V5 Input Validation | yes | Validate resolution preset is enum member; validate fps is positive integer; validate output dimensions are even before encode |
| V6 Cryptography | no | — |

### Known Threat Patterns for ffmpeg.wasm + file download

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| User SVG with `<script>` executed during rasterization | Elevation of Privilege | SVG is sanitized by DOMPurify (already a dep in packages/core) before DOM insertion in Phase 1 |
| Malformed output filename leading to path traversal | Tampering | Phase 2 uses `<a download>` with basename only — browser enforces download directory; no server path involved |
| Blob URL lingering in memory | Info Disclosure | Revoke with `URL.revokeObjectURL()` after download initiated + setTimeout cleanup |
| ffmpeg.wasm worker accessing origin resources | Elevation of Privilege | Worker origin is `blob:` URL — cannot access same-origin cookies/storage; isolated context |

---

## Sources

### Primary (HIGH confidence)
- `packages/core/src/raster-worker-message.ts` — Phase 1 worker boundary contract [VERIFIED: codebase read]
- `packages/ui/src/hooks/usePlayback.ts` — SMIL seek pattern to adapt for capture loop [VERIFIED: codebase read]
- `packages/ui/src/state/project-store.ts` — ProjectState shape; ready state inputs [VERIFIED: codebase read]
- `apps/web/vite.config.ts` — COOP/COEP headers already configured [VERIFIED: codebase read]
- `.planning/research/STACK.md` — ffmpeg.wasm 0.12 API, version matrix, loading pattern [VERIFIED: project research]
- `.planning/research/PITFALLS.md` — Pitfalls 2 (odd dims), 6 (memory leak), 7 (GIF halos), 8 (faststart) [VERIFIED: project research]
- `.planning/research/ARCHITECTURE.md` — Encoder interface sketch, pipeline topology, worker boundaries [VERIFIED: project research]
- npm registry — @ffmpeg/ffmpeg 0.12.15, @ffmpeg/core 0.12.10, @ffmpeg/core-mt 0.12.10, @ffmpeg/util 0.12.2 [VERIFIED: npm view 2026-04-21]
- `.planning/phases/02-encoder-spike-wasm-mvp-export/02-CONTEXT.md` — All locked decisions D-01 through D-11 [VERIFIED: codebase read]

### Secondary (MEDIUM confidence)
- [ffmpegwasm.netlify.app](https://ffmpegwasm.netlify.app/docs/api/ffmpeg/classes/ffmpeg/) — 0.12 class API (load/exec/writeFile patterns) [CITED: STACK.md sources]
- [blog.pkh.me/p/21-high-quality-gif-with-ffmpeg.html](https://blog.pkh.me/p/21-high-quality-gif-with-ffmpeg.html) — GIF palettegen stats_mode=diff rationale [CITED: PITFALLS.md sources]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions npm-verified; API patterns cited from official docs via prior research
- Architecture: HIGH — Encoder interface shape derived from Architecture.md sketch; recording controller pattern confirmed against Phase 1 artifacts
- Pitfalls: HIGH — Sourced from project's own PITFALLS.md which was researched against official ffmpeg.wasm issues + community
- Test strategy: MEDIUM — unit tests cover pure logic; actual encode integration is manual-only due to wasm runtime requirement

**Research date:** 2026-04-21
**Valid until:** 2026-05-21 (stable library; 0.12.x line unlikely to change in 30 days)
