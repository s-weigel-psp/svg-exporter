# Phase 2: Encoder Spike + Wasm MVP Export — Pattern Map

**Mapped:** 2026-04-21
**Files analyzed:** 14 (new/modified)
**Analogs found:** 10 / 14

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `packages/pipeline/package.json` | config | — | `packages/core/package.json` | exact |
| `packages/pipeline/tsconfig.json` | config | — | `packages/core/tsconfig.json` | exact |
| `packages/pipeline/src/index.ts` | utility (barrel) | — | `packages/core/src/index.ts` | exact |
| `packages/pipeline/src/encoder-interface.ts` | model (types) | — | `packages/core/src/raster-worker-message.ts` | role-match |
| `packages/pipeline/src/resolution.ts` | utility | transform | `packages/core/src/raster-worker-message.ts` | partial (pure TS, no DOM) |
| `packages/pipeline/src/core-loader.ts` | service | file-I/O | `packages/ui/src/hooks/useSvgLoader.ts` | partial (async fetch vs XHR) |
| `packages/pipeline/src/ffmpeg-wasm-encoder.ts` | service | streaming | `packages/core/src/raster-worker-message.ts` | partial |
| `packages/pipeline/src/recording-controller.ts` | service | streaming | `packages/ui/src/hooks/usePlayback.ts` | role-match |
| `packages/pipeline/src/__tests__/resolution.test.ts` | test | — | `packages/core/src/__tests__/` (if exists) | no analog |
| `packages/pipeline/src/__tests__/encoder-flags.test.ts` | test | — | none | no analog |
| `packages/pipeline/src/__tests__/core-loader.test.ts` | test | — | none | no analog |
| `packages/ui/src/state/export-store.ts` | store | event-driven | `packages/ui/src/state/project-store.ts` | exact |
| `packages/ui/src/hooks/useExport.ts` | hook | streaming | `packages/ui/src/hooks/useSvgLoader.ts` | role-match |
| `packages/ui/src/components/ExportPanel.tsx` | component | request-response | `packages/ui/src/components/Scrubber.tsx` + `RightColumnStub.tsx` | role-match |

---

## Pattern Assignments

### `packages/pipeline/package.json` (config)

**Analog:** `packages/core/package.json` (lines 1-26)

**Full pattern to copy:**
```json
{
  "name": "@svg-exporter/pipeline",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "exports": {
    ".": "./src/index.ts"
  },
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "build": "tsc --noEmit"
  },
  "dependencies": {
    "@ffmpeg/ffmpeg": "0.12.15",
    "@ffmpeg/util": "0.12.2"
  },
  "devDependencies": {
    "typescript": "5.2.2",
    "vitest": "4.1.4"
  }
}
```

**Key delta from core:** Add `@ffmpeg/ffmpeg` and `@ffmpeg/util` as runtime deps. Drop `jsdom`/`dompurify` (pipeline has no DOM deps). Pipeline is browser-only (not Node-testable for encoding — unit tests cover pure math only).

---

### `packages/pipeline/tsconfig.json` (config)

**Analog:** `packages/core/tsconfig.json` (lines 1-9)

**Full pattern to copy verbatim:**
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*.ts"]
}
```

No JSX needed. `tsconfig.base.json` already includes `"DOM"` lib (lines 10-10 of base), which covers `ImageBitmap`, `OffscreenCanvas`, `AbortSignal`, `ReadableStream`.

---

### `packages/pipeline/src/index.ts` (barrel)

**Analog:** `packages/core/src/index.ts` (lines 1-4)

**Pattern to copy — one `export *` per source module:**
```typescript
export * from './encoder-interface.js';
export * from './resolution.js';
export * from './core-loader.js';
export * from './recording-controller.js';
// ffmpeg-wasm-encoder.ts is NOT re-exported from index —
// it is an implementation detail; only FfmpegWasmEncoder class is used via recording-controller
```

**Key convention from analog:** All re-exports use `.js` extension (ESM bundler resolution, `"moduleResolution": "bundler"` in tsconfig.base). Never omit the `.js` suffix in import/export paths within this monorepo.

---

### `packages/pipeline/src/encoder-interface.ts` (model/types)

**Analog:** `packages/core/src/raster-worker-message.ts` (lines 1-22)

**Import pattern** — no imports needed (pure type declarations, no runtime deps):
```typescript
// No imports — pure type/interface file
```

**Core pattern from analog** (raster-worker-message.ts lines 1-22):
```typescript
// Phase 1 established: narrow discriminated union types for worker messages
export interface RasterWorkerRequest {
  type: 'rasterize';
  frameTime: number;
  width: number;
  height: number;
}

export interface RasterWorkerResponse {
  type: 'frame';
  bitmap: ImageBitmap;
  frameTime: number;
}
```

**Apply same pattern** for encoder types — discriminated string literals, interface-not-class for data shapes:
```typescript
export type ExportFormat = 'mp4' | 'gif';
export type ResolutionPreset = 'native' | '720p' | '1080p' | '4k';
export type ExportPhase = 'rendering' | 'encoding';

export interface EncoderConfig {
  format: ExportFormat;
  fps: number;
  resolution: ResolutionPreset;
  viewBox: { width: number; height: number } | null;
  intrinsicSize: { width: number; height: number } | null;
  coreURLs: { coreURL: string; wasmURL: string; workerURL?: string };
  onProgress: (phase: ExportPhase, pct: number) => void;
  signal: AbortSignal;
}

export interface Encoder {
  init(config: EncoderConfig): Promise<{ width: number; height: number }>;
  writeFrame(bitmap: ImageBitmap, frameIndex: number): Promise<void>;
  finalize(): Promise<Uint8Array>;
  dispose(): Promise<void>;
}
```

---

### `packages/pipeline/src/resolution.ts` (utility, transform)

**Analog:** `packages/core/src/raster-worker-message.ts` — same principle: pure TS, no browser globals, no side effects. Fully testable in Node (Vitest).

**Import pattern:**
```typescript
import type { ResolutionPreset } from './encoder-interface.js';
```

**No error handling needed** — pure math, inputs validated by callers. Functions throw on invalid preset (TypeScript exhaustive check).

**Core pattern** (from RESEARCH.md Pattern 5):
```typescript
export function computeOutputDimensions(
  viewBox: { width: number; height: number } | null,
  intrinsicSize: { width: number; height: number } | null,
  preset: ResolutionPreset,
): { width: number; height: number } { ... }

export function enforceEvenDimensions(
  w: number, h: number
): { width: number; height: number } {
  return { width: Math.ceil(w / 2) * 2, height: Math.ceil(h / 2) * 2 };
}
```

---

### `packages/pipeline/src/core-loader.ts` (service, file-I/O)

**Analog:** `packages/ui/src/hooks/useSvgLoader.ts` (lines 1-35) — async operation with progress reporting via callback, error propagation via thrown Error.

**Import pattern:**
```typescript
import { FFmpeg } from '@ffmpeg/ffmpeg';
```

**No React** — this is a plain async function, not a hook. Side-effect-free module-level cache for the loaded URLs (matches D-05 lazy load once pattern).

**Core async pattern** (adapted from useSvgLoader try/catch + RESEARCH.md Pattern 1):
```typescript
// Module-level cache — loaded once per session
let cachedCoreURLs: { coreURL: string; wasmURL: string; workerURL?: string } | null = null;

export async function loadFfmpegCore(
  onProgress: (bytesReceived: number, total: number) => void,
  signal: AbortSignal,
): Promise<{ coreURL: string; wasmURL: string; workerURL?: string }> {
  if (cachedCoreURLs) return cachedCoreURLs;
  // ... streaming fetch ...
  cachedCoreURLs = result;
  return result;
}
```

**Error handling pattern** (from useSvgLoader lines 23-30):
```typescript
// useSvgLoader:
} catch (err) {
  setProject({
    status: 'error',
    message: err instanceof Error ? err.message : 'Unexpected error loading SVG.',
  });
}
// Apply same pattern in core-loader: rethrow as Error with message string
// caller (useExport) catches and dispatches to export-store error state
```

---

### `packages/pipeline/src/ffmpeg-wasm-encoder.ts` (service, streaming)

**No direct codebase analog** — first stateful service class in the project. See RESEARCH.md Patterns 1-4 for the ffmpeg.wasm API patterns.

**Import pattern** (establish for this project):
```typescript
import { FFmpeg } from '@ffmpeg/ffmpeg';
import type { Encoder, EncoderConfig, ExportFormat } from './encoder-interface.js';
```

**Core lifecycle pattern** (from RESEARCH.md Pattern 1 — per-export instance):
```typescript
export class FfmpegWasmEncoder implements Encoder {
  private ffmpeg: FFmpeg | null = null;
  private config: EncoderConfig | null = null;

  async init(config: EncoderConfig): Promise<{ width: number; height: number }> {
    this.config = config;
    this.ffmpeg = new FFmpeg();
    this.ffmpeg.on('progress', ({ progress }) => {
      config.onProgress('encoding', Math.round(progress * 100));
    });
    await this.ffmpeg.load({
      coreURL: config.coreURLs.coreURL,
      wasmURL: config.coreURLs.wasmURL,
      workerURL: config.coreURLs.workerURL,
    });
    return computeOutputDimensions(config.viewBox, config.intrinsicSize, config.resolution);
  }

  async dispose(): Promise<void> {
    await this.ffmpeg?.terminate();
    this.ffmpeg = null;
  }
}
```

**Error handling:** Wrap `ffmpeg.exec()` in try/finally that always calls `this.dispose()`. Never let a failed export leave an active FFmpeg instance alive.

---

### `packages/pipeline/src/recording-controller.ts` (service, streaming)

**Analog:** `packages/ui/src/hooks/usePlayback.ts` (lines 1-73) — SMIL seek pattern to adapt.

**Key pattern from analog** (usePlayback.ts lines 50-70):
```typescript
// usePlayback seekTo — the core SMIL seek sequence:
const seekTo = useCallback((t: number) => {
  if (!svgEl) return;
  svgEl.pauseAnimations();
  svgEl.setCurrentTime(t);
  setCurrentTime(t);
  setIsPlaying(false);
}, [svgEl]);
```

**Adapt into capture loop** (not a React hook — plain async function):
```typescript
export async function recordAnimation(params: {
  svgEl: SVGSVGElement;
  encoder: Encoder;
  fps: number;
  duration: number;
  signal: AbortSignal;
  onRenderProgress: (done: number, total: number) => void;
}): Promise<Uint8Array> {
  const totalFrames = Math.ceil(params.duration * params.fps);
  for (let i = 0; i < totalFrames; i++) {
    params.signal.throwIfAborted();
    const t = i / params.fps;
    // SMIL seek (same sequence as usePlayback.seekTo, but without React state)
    params.svgEl.pauseAnimations();
    params.svgEl.setCurrentTime(t);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    // ... rasterize, writeFrame ...
    params.onRenderProgress(i + 1, totalFrames);
  }
  return params.encoder.finalize();
}
```

**Cancellation pattern** (from RESEARCH.md Pattern 7): `signal.throwIfAborted()` at loop head; `signal.addEventListener('abort', () => encoder.dispose())` before the `exec()` call inside `finalize()`.

---

### `packages/ui/src/state/export-store.ts` (store, event-driven)

**Analog:** `packages/ui/src/state/project-store.ts` (lines 1-26) — exact same Zustand `create` pattern.

**Import pattern** (from project-store.ts lines 1-2):
```typescript
import { create } from 'zustand';
import type { ExportFormat, ResolutionPreset } from '@svg-exporter/pipeline';
```

**Core Zustand pattern** (from project-store.ts lines 23-26):
```typescript
export const useProjectStore = create<ProjectStore>(set => ({
  project: { status: 'empty' },
  setProject: (state) => set({ project: state }),
}));
```

**Apply same pattern** for export store:
```typescript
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

export const useExportStore = create<ExportStore>(set => ({
  status: { phase: 'idle' },
  settings: { format: 'mp4', resolution: 'native', fps: 30, filename: 'export' },
  controller: null,
  setStatus: (status) => set({ status }),
  updateSettings: (partial) => set(s => ({ settings: { ...s.settings, ...partial } })),
  setController: (controller) => set({ controller }),
}));
```

---

### `packages/ui/src/hooks/useExport.ts` (hook, streaming)

**Analog:** `packages/ui/src/hooks/useSvgLoader.ts` (lines 1-35) — async operation dispatched to store, error caught and written to store's error state.

**Import pattern** (adapted from useSvgLoader.ts lines 1-3):
```typescript
import { useCallback } from 'react';
import { loadFfmpegCore, recordAnimation, FfmpegWasmEncoder } from '@svg-exporter/pipeline';
import { useExportStore } from '../state/export-store.js';
import { useProjectStore } from '../state/project-store.js';
```

**Core async dispatch pattern** (from useSvgLoader.ts lines 8-33):
```typescript
// useSvgLoader:
const load = useCallback(async (markup: string, sourceName?: string) => {
  setProject({ status: 'loading' });
  try {
    // ... async work ...
    setProject({ status: 'ready', ... });
  } catch (err) {
    setProject({ status: 'error', message: err instanceof Error ? err.message : '...' });
  }
}, [setProject]);
```

**Apply same pattern** for export:
```typescript
export function useExport() {
  const { settings, setStatus, setController } = useExportStore();
  const project = useProjectStore(s => s.project);

  const startExport = useCallback(async () => {
    if (project.status !== 'ready') return;
    const controller = new AbortController();
    setController(controller);
    setStatus({ phase: 'loading-core', bytesPct: 0 });
    try {
      const coreURLs = await loadFfmpegCore(
        (received, total) => setStatus({ phase: 'loading-core', bytesPct: Math.round((received / total) * 100) }),
        controller.signal,
      );
      // ... render + encode ...
      setStatus({ phase: 'done', blob, filename });
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') {
        setStatus({ phase: 'idle' });
      } else {
        setStatus({ phase: 'error', message: err instanceof Error ? err.message : 'Export failed.' });
      }
    } finally {
      setController(null);
    }
  }, [project, settings, setStatus, setController]);

  const cancel = useCallback(() => {
    useExportStore.getState().controller?.abort();
  }, []);

  return { startExport, cancel };
}
```

---

### `packages/ui/src/components/ExportPanel.tsx` (component, request-response)

**Analogs:**
- `packages/ui/src/components/RightColumnStub.tsx` (lines 1-22) — file being replaced; shows store read pattern
- `packages/ui/src/components/Scrubber.tsx` (lines 1-66) — button + progress display pattern, Tailwind classes, Lucide icons, aria attributes

**Import pattern** (from Scrubber.tsx lines 1-5):
```typescript
import { useRef } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import type { DurationResult } from '@svg-exporter/core';
import { usePlayback } from '../hooks/usePlayback.js';
```

**Adapted for ExportPanel:**
```typescript
import { Download, X, Loader2 } from 'lucide-react';
import { useExportStore } from '../state/export-store.js';
import { useProjectStore } from '../state/project-store.js';
import { useExport } from '../hooks/useExport.js';
```

**Store read pattern** (from RightColumnStub.tsx lines 1-5):
```typescript
// RightColumnStub:
const status = useProjectStore(s => s.project.status);
const isReady = status === 'ready';
```

**Button + progress pattern** (from Scrubber.tsx lines 18-30):
```typescript
<button
  aria-pressed={isPlaying}
  aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-100 hover:text-sky-400 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 rounded"
  onClick={isPlaying ? pause : play}
>
```

**Apply same ARIA + Tailwind class conventions** to ExportPanel Export/Cancel buttons. Use `min-h-[44px]` touch target size, `focus-visible:ring-2 focus-visible:ring-sky-500` focus ring, `text-gray-100 hover:text-sky-400` color tokens.

**Conditional render pattern** (from RightColumnStub.tsx lines 6-21):
```tsx
// Panel renders export controls when SVG is loaded, placeholder when not
if (!isReady) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center">
      <p className="text-gray-400 text-sm">No SVG loaded</p>
      <p className="text-gray-600 text-xs mt-1">Load an SVG to get started</p>
    </div>
  );
}
// ... export panel content ...
```

---

## Shared Patterns

### TypeScript strict-mode imports (`.js` extension)

**Source:** `packages/core/src/index.ts` (lines 1-4), `packages/ui/src/hooks/useSvgLoader.ts` (line 3)

**Apply to:** All new files in `packages/pipeline/src/` and `packages/ui/src/`

```typescript
// Correct — always use .js extension in ESM imports (even for .ts source files)
import { parseSvg } from '@svg-exporter/core';
import { useProjectStore } from '../state/project-store.js';
export * from './resolution.js';

// Wrong — omitting extension breaks ESM moduleResolution: bundler
import { parseSvg } from '@svg-exporter/core/svg-parser';
import { useProjectStore } from '../state/project-store';
```

### Zustand store shape

**Source:** `packages/ui/src/state/project-store.ts` (lines 1-26)

**Apply to:** `packages/ui/src/state/export-store.ts`

```typescript
import { create } from 'zustand';

// Pattern: discriminated union for status, flat interface for store
interface MyStore {
  thing: ThingState;           // discriminated union
  setThing: (s: ThingState) => void;
}

export const useMyStore = create<MyStore>(set => ({
  thing: { status: 'initial' },
  setThing: (state) => set({ thing: state }),
}));
```

### Async hook error handling

**Source:** `packages/ui/src/hooks/useSvgLoader.ts` (lines 8-33)

**Apply to:** `packages/ui/src/hooks/useExport.ts`

```typescript
// Dispatch loading state first, then dispatch result or error
setStatus({ phase: 'loading-core', bytesPct: 0 });
try {
  const result = await asyncOperation();
  setStatus({ phase: 'done', ...result });
} catch (err) {
  setStatus({
    phase: 'error',
    message: err instanceof Error ? err.message : 'Unexpected error.',
  });
}
```

### SMIL seek sequence

**Source:** `packages/ui/src/hooks/usePlayback.ts` (lines 64-70)

**Apply to:** `packages/pipeline/src/recording-controller.ts` frame loop

```typescript
// Non-negotiable order — skipping any step produces off-by-one frames
svgEl.pauseAnimations();
svgEl.setCurrentTime(t);
await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
// Only after the rAF flush: serialize + rasterize
```

### Tailwind + Lucide component conventions

**Source:** `packages/ui/src/components/Scrubber.tsx` (lines 18-30, 36-52)

**Apply to:** `packages/ui/src/components/ExportPanel.tsx`

- Touch targets: `min-h-[44px] min-w-[44px]`
- Focus rings: `focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950`
- Icon color: `text-gray-100 hover:text-sky-400` (active), `text-gray-400 hover:text-gray-100` (secondary)
- ARIA: all interactive elements have `aria-label`; progress elements use `aria-valuenow`/`aria-valuemin`/`aria-valuemax`

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `packages/pipeline/src/__tests__/resolution.test.ts` | test | — | No tests exist in packages/pipeline yet (empty package) |
| `packages/pipeline/src/__tests__/encoder-flags.test.ts` | test | — | No encoder tests exist anywhere in the codebase |
| `packages/pipeline/src/__tests__/core-loader.test.ts` | test | — | No async-fetch unit tests exist in the codebase |
| `packages/ui/src/__tests__/export-store.test.ts` | test | — | No UI store tests exist in packages/ui |

For tests: use `packages/core` test files as structural reference once the pipeline package is initialized with Vitest. Follow the same `vitest run` + `jsdom` environment setup from `packages/core/package.json`.

---

## Metadata

**Analog search scope:** `packages/core/src/`, `packages/ui/src/`, `packages/pipeline/` (empty)
**Files scanned:** 11 source files + 4 config files
**Pattern extraction date:** 2026-04-21
