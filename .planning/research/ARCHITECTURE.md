# Architecture Research

**Domain:** Dual-deploy (browser + Tauri desktop) client-side SVG-to-video exporter
**Researched:** 2026-04-20
**Confidence:** HIGH for structure/patterns, MEDIUM for CSP specifics (Tauri docs are explicit; ffmpeg.wasm integration in Tauri is less documented), MEDIUM for SVG-in-worker rasterization (known Chrome limitation)

## Standard Architecture

### System Overview

```
┌───────────────────────────────────────────────────────────────────────┐
│  HOST SHELL (browser tab  /  Tauri WebView)                           │
│                                                                        │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │                    UI LAYER (React + Vite)                       │  │
│  │  ┌────────────┐  ┌────────────┐  ┌─────────────┐  ┌──────────┐ │  │
│  │  │ DropZone / │  │  Preview   │  │Customization│  │  Export  │ │  │
│  │  │ RecentList │  │ + Scrubber │  │   Panel     │  │  Panel   │ │  │
│  │  └──────┬─────┘  └──────┬─────┘  └──────┬──────┘  └────┬─────┘ │  │
│  └─────────┼────────────────┼───────────────┼──────────────┼──────┘  │
│            │                │               │              │          │
│  ┌─────────┴────────────────┴───────────────┴──────────────┴───────┐ │
│  │                   APPLICATION STATE (Zustand)                     │ │
│  │   svgSource | parsedTokens | customizations | exportSettings     │ │
│  └─────────┬────────────────────────────────┬───────────────────────┘ │
│            │                                │                          │
│  ┌─────────┴────────────┐         ┌────────┴──────────────────────┐  │
│  │  CORE (pure logic)   │         │    PIPELINE (orchestration)    │  │
│  │  - svg-parser        │         │    - RecordingController       │  │
│  │  - token-extractor   │         │    - FrameProducer (main)     │  │
│  │  - customization-    │◄────────┤    - Encoder (worker)         │  │
│  │    applier           │ uses    │    - ProgressReporter          │  │
│  │  - duration-detector │         └─────┬──────────────────────────┘  │
│  │  - filename-builder  │               │                              │
│  └──────────────────────┘               │                              │
│                                         │                              │
│  ┌──────────────────────────────────────┴──────────────────────────┐  │
│  │              PlatformAdapter (interface)                          │  │
│  │  detectFfmpeg | invokeFfmpeg | saveFile | openFile              │  │
│  │  recentFiles  | persistState | openExternal                      │  │
│  └───┬──────────────────────────────────────────────┬──────────────┘  │
│      │                                              │                   │
│  ┌───┴──────────────────┐                  ┌───────┴─────────────────┐ │
│  │ BrowserAdapter       │                  │  TauriAdapter            │ │
│  │ - File System Access │                  │  - @tauri/plugin-fs     │ │
│  │ - localStorage       │                  │  - @tauri/plugin-dialog │ │
│  │ - <a download>       │                  │  - @tauri/plugin-shell  │ │
│  │ - ffmpeg.wasm only   │                  │  - @tauri/plugin-store  │ │
│  └──────────────────────┘                  └──────────┬──────────────┘ │
│                                                       │                 │
└───────────────────────────────────────────────────────┼─────────────────┘
                                                        │ IPC
                                         ┌──────────────┴──────────────┐
                                         │    Rust backend (src-tauri) │
                                         │    - ffmpeg_detect cmd      │
                                         │    - ffmpeg_invoke cmd      │
                                         │    (std::process::Command)  │
                                         └─────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| `packages/core` | Pure, deterministic SVG logic — parse, extract tokens, apply customizations, compute duration, build filenames. Zero DOM, zero platform assumptions. | TypeScript library; unit-tested in isolation |
| `packages/pipeline` | Orchestrates the record → rasterize → encode → save flow. Owns timing, progress, cancellation. Platform-agnostic; calls into `core` + `adapter`. | TS module with async generators for frame streams |
| `packages/ui` | React components, hooks, Zustand stores. Renders SVG, binds scrubber, wires customization events. Imports `core` and calls `adapter` through a React context. | React 18 + Zustand + Tailwind |
| `packages/adapter` | Defines `PlatformAdapter` interface + both implementations. Selected at runtime via `import.meta.env.VITE_PLATFORM` + capability detection. | TS + dynamic `import()` |
| `apps/web` | Vite entry point for the static site. Picks `BrowserAdapter`. Ships `ffmpeg.wasm` core. | Vite + static hosting (GitHub Pages / Netlify) |
| `apps/desktop` | Tauri 2 project that wraps the same Vite build, overriding adapter selection to `TauriAdapter`. Contains `src-tauri/` with Rust commands. | Tauri 2 + Rust backend |

Core principle: **dependencies point inward.** `ui` depends on `core` + `adapter`; `core` depends on nothing; `adapter` defines the interface and has two leaf implementations.

## Recommended Project Structure

Monorepo with pnpm workspaces. One Vite config per app; shared packages are plain TS with `"type": "module"`.

```
svg-animation-exporter/
├── pnpm-workspace.yaml
├── package.json                    # root scripts: dev:web, dev:desktop, build:*
├── tsconfig.base.json              # shared TS config; apps extend it
│
├── packages/
│   ├── core/                       # pure logic, no DOM, no platform
│   │   ├── src/
│   │   │   ├── svg-parser.ts
│   │   │   ├── token-extractor.ts  # CSS vars, named classes
│   │   │   ├── customization-applier.ts
│   │   │   ├── duration-detector.ts # SMIL LCM + timeout fallback
│   │   │   ├── filename-builder.ts
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   ├── adapter/                    # PlatformAdapter interface + impls
│   │   ├── src/
│   │   │   ├── types.ts            # interface definitions
│   │   │   ├── browser.ts          # BrowserAdapter
│   │   │   ├── tauri.ts            # TauriAdapter
│   │   │   ├── select.ts           # runtime selection logic
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   ├── pipeline/                   # recording orchestration
│   │   ├── src/
│   │   │   ├── recording-controller.ts
│   │   │   ├── frame-producer.ts   # main-thread: setCurrentTime → canvas
│   │   │   ├── encoder-interface.ts
│   │   │   ├── encoders/
│   │   │   │   ├── ffmpeg-native.ts
│   │   │   │   ├── ffmpeg-wasm.ts  # lazy-loads @ffmpeg/ffmpeg
│   │   │   │   └── svg-fallback.ts # Tier 3 "baked SVG" export
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   └── ui/                         # React components + state
│       ├── src/
│       │   ├── components/
│       │   │   ├── DropZone.tsx
│       │   │   ├── Preview.tsx     # <svg> host + scrubber
│       │   │   ├── CustomizationPanel.tsx
│       │   │   ├── ExportPanel.tsx
│       │   │   └── FilenameEditor.tsx
│       │   ├── hooks/
│       │   │   ├── useAdapter.ts   # React context for PlatformAdapter
│       │   │   └── useRecording.ts
│       │   ├── state/
│       │   │   ├── project-store.ts       # loaded SVG, tokens
│       │   │   ├── customization-store.ts # with localStorage middleware
│       │   │   └── export-store.ts
│       │   └── index.ts
│       └── package.json
│
├── apps/
│   ├── web/
│   │   ├── index.html
│   │   ├── vite.config.ts          # define: __PLATFORM__ = 'browser'
│   │   ├── src/
│   │   │   ├── main.tsx            # selects BrowserAdapter, mounts <App />
│   │   │   └── App.tsx             # imports from packages/ui
│   │   ├── public/
│   │   │   └── ffmpeg-core/        # @ffmpeg/core-st assets (CDN alt OK)
│   │   └── package.json
│   │
│   └── desktop/
│       ├── index.html
│       ├── vite.config.ts          # define: __PLATFORM__ = 'tauri'
│       ├── src/
│       │   └── main.tsx            # selects TauriAdapter, mounts <App />
│       ├── src-tauri/
│       │   ├── tauri.conf.json     # CSP, capabilities, bundle config
│       │   ├── Cargo.toml
│       │   ├── capabilities/
│       │   │   └── default.json    # shell:allow-execute, fs:allow-write
│       │   └── src/
│       │       ├── main.rs
│       │       └── ffmpeg.rs       # #[tauri::command] detect/invoke
│       └── package.json
│
└── .planning/                      # GSD planning artifacts
```

### Structure Rationale

- **Separate `apps/` from `packages/`:** standard pnpm monorepo convention. `apps/*` are deployables; `packages/*` are libraries imported by apps.
- **Two apps, not one with conditional build:** Vite supports conditional bundling via env vars, but a separate `apps/desktop/` is cleaner for Tauri because (a) Tauri's `tauri.conf.json` expects a stable `devPath`/`frontendDist`, and (b) it keeps the browser bundle free of any `@tauri-apps/*` imports that would otherwise need tree-shaking discipline. The shared UI lives in `packages/ui`, so the two apps stay thin (~20 lines each).
- **`adapter` as its own package:** makes the interface the unit of testing. A fake adapter can drive the pipeline in unit tests without DOM or Rust.
- **`pipeline` separate from `ui`:** recording is a long-running stateful process with cancellation and progress. Isolating it from React avoids tying it to component lifecycles.
- **`core` is dependency-free:** parsing/duration-detection can run in tests, in a worker later, or in a Node script. Keeps the seam clean.

## Architectural Patterns

### Pattern 1: PlatformAdapter (Hexagonal / Ports-and-Adapters)

**What:** Define a single TypeScript interface for every capability that differs between web and desktop. Provide two implementations, select one at startup.

**When to use:** Any dual-deploy app where most of the code is identical but I/O differs.

**Trade-offs:**
- **Pro:** Core app code stays ignorant of the host; testable with a mock adapter.
- **Pro:** Adding a third target (e.g. mobile, VS Code extension) means one more adapter, not a rewrite.
- **Con:** Every capability must be pre-designed into the interface; adding a Tauri-only feature requires widening the interface and teaching the browser adapter a sensible fallback.

**Interface sketch:**

```typescript
// packages/adapter/src/types.ts

export type PlatformKind = 'browser' | 'tauri';

export interface FfmpegCapability {
  available: boolean;
  version?: string;      // e.g. "6.1.1"
  source: 'system' | 'wasm' | 'none';
  path?: string;         // tauri only
}

export interface FileEntry {
  id: string;            // stable key (path on desktop, handle id on web)
  name: string;
  lastOpened: number;    // epoch ms
  sizeBytes?: number;
  // NB: do NOT store file contents here; open on demand.
}

export interface InvokeResult {
  exitCode: number;
  stderr: string;
  outputPath?: string;   // tauri writes to disk; adapter returns path
  outputBlob?: Blob;     // wasm returns blob
}

export interface PlatformAdapter {
  readonly kind: PlatformKind;

  // --- ffmpeg ---
  detectFfmpeg(): Promise<FfmpegCapability>;
  invokeFfmpeg(
    args: string[],
    inputs: Map<string, Uint8Array>,         // virtual filename → bytes
    onProgress: (p: { pct: number; line?: string }) => void,
    signal: AbortSignal
  ): Promise<InvokeResult>;

  // --- file I/O ---
  openSvgFile(): Promise<{ name: string; text: string; id: string } | null>;
  saveBlob(blob: Blob, defaultName: string, mimeType: string): Promise<void>;

  // --- recent files ---
  listRecentFiles(): Promise<FileEntry[]>;
  recordRecentFile(entry: FileEntry): Promise<void>;
  reopenRecentFile(id: string): Promise<{ text: string } | null>;

  // --- persistent K/V (customizations keyed by SVG hash) ---
  loadJson<T>(key: string): Promise<T | null>;
  saveJson<T>(key: string, value: T): Promise<void>;

  // --- misc ---
  openExternal(url: string): Promise<void>;
}
```

**Dispatch table:**

| Operation | BrowserAdapter | TauriAdapter |
|-----------|----------------|--------------|
| `detectFfmpeg` | returns `{ source: 'wasm', available: <probe> }` | `invoke('detect_ffmpeg')` → Rust `which::which("ffmpeg")` + `--version` parse; falls back to `'wasm'` if not found |
| `invokeFfmpeg` | runs `@ffmpeg/ffmpeg` wasm instance; progress from `ffmpeg.on('progress')` | `Command.create('ffmpeg', args).execute()` via `@tauri-apps/plugin-shell`; progress parsed from stderr `frame=` lines |
| `openSvgFile` | File System Access API (`showOpenFilePicker`) with `<input type=file>` fallback | `@tauri-apps/plugin-dialog` `open()` + `readTextFile()` |
| `saveBlob` | `showSaveFilePicker` or `<a download>` trigger | `@tauri-apps/plugin-dialog` `save()` + `writeFile()` |
| `listRecentFiles` | `localStorage['recents']` JSON array (no file reopening without user gesture) | `@tauri-apps/plugin-store` persistent JSON store; file paths are reopenable |
| `recordRecentFile` | append to localStorage array, trim to N | append to store |
| `loadJson` / `saveJson` | `localStorage.getItem/setItem` | `@tauri-apps/plugin-store` |
| `openExternal` | `window.open(url, '_blank', 'noopener')` | `@tauri-apps/plugin-shell` `open()` |

### Pattern 2: Encoder Strategy (plug-in backends)

**What:** A single `Encoder` interface with three implementations selected at export time based on capability detection + user format choice.

**When to use:** Whenever a single operation has multiple backend paths with the same contract.

**Interface sketch:**

```typescript
// packages/pipeline/src/encoder-interface.ts

export type EncoderFormat = 'mp4' | 'gif';

export interface EncoderInit {
  format: EncoderFormat;
  width: number;
  height: number;
  fps: number;
  background: { kind: 'transparent' } | { kind: 'color'; value: string };
  onProgress: (p: { framesDone: number; framesTotal: number }) => void;
  signal: AbortSignal;
}

export interface Encoder {
  readonly id: 'ffmpeg-native' | 'ffmpeg-wasm' | 'svg-fallback';
  init(config: EncoderInit): Promise<void>;
  /** Called once per frame, in order. */
  writeFrame(bitmap: ImageBitmap | ImageData | HTMLCanvasElement): Promise<void>;
  /** Returns finished bytes (blob) OR writes to a path (tauri). */
  finalize(): Promise<{ blob?: Blob; path?: string }>;
  dispose(): Promise<void>;
}

export async function selectEncoder(
  adapter: PlatformAdapter,
  format: EncoderFormat
): Promise<Encoder> {
  const cap = await adapter.detectFfmpeg();
  if (cap.source === 'system') return new FfmpegNativeEncoder(adapter);
  if (cap.source === 'wasm') return new FfmpegWasmEncoder();  // lazy-import
  if (format === 'gif') return new FfmpegWasmEncoder();        // forced attempt
  return new SvgFallbackEncoder(); // Tier 3
}
```

**Trade-offs:**
- **Pro:** Pipeline code is blind to the backend.
- **Pro:** Swapping backends per-export is trivial (e.g. MP4 native, GIF wasm if native `libgif` missing).
- **Con:** `writeFrame` signature has to accept the lowest-common-denominator shape; expect Canvas → `toBlob` → `Uint8Array` conversions for the wasm path.

### Pattern 3: Unidirectional Recording Pipeline

**What:** Frames flow one direction — producer → encoder — via an async generator. Cancellation via `AbortSignal`; progress via callback.

**Why generators:** Backpressure is free — wasm encode is slower than SVG render, so `await encoder.writeFrame()` naturally gates the producer.

```typescript
// packages/pipeline/src/recording-controller.ts

export async function recordAnimation(params: {
  svgEl: SVGSVGElement;
  duration: number;
  fps: number;
  width: number;
  height: number;
  background: EncoderInit['background'];
  encoder: Encoder;
  onProgress: (p: { phase: 'render'|'encode'|'finalize'; pct: number }) => void;
  signal: AbortSignal;
}): Promise<{ blob?: Blob; path?: string }> {
  const totalFrames = Math.ceil(params.duration * params.fps);
  await params.encoder.init({ ...params, onProgress: (p) =>
    params.onProgress({ phase: 'encode', pct: p.framesDone / totalFrames }) });

  for (let i = 0; i < totalFrames; i++) {
    params.signal.throwIfAborted();
    const t = i / params.fps;
    params.svgEl.setCurrentTime(t);
    const bitmap = await rasterizeFrame(params.svgEl, params.width, params.height, params.background);
    await params.encoder.writeFrame(bitmap);
    params.onProgress({ phase: 'render', pct: (i + 1) / totalFrames });
    bitmap.close?.();  // release ImageBitmap
  }

  return params.encoder.finalize();
}
```

### Pattern 4: Runtime Adapter Selection (not build-time split)

**What:** Both apps import `selectAdapter()` from `packages/adapter`; the function picks by probing `window.__TAURI_INTERNALS__`. The two app entry points differ only in which default adapter they pass when detection is ambiguous.

**Why not pure build-time:** Vite's `define` + dynamic `import()` works, but runtime detection keeps the adapter logic in one place and makes dev-in-browser of the Tauri build trivially possible.

```typescript
// packages/adapter/src/select.ts
export async function selectAdapter(): Promise<PlatformAdapter> {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    const { TauriAdapter } = await import('./tauri');
    return new TauriAdapter();
  }
  const { BrowserAdapter } = await import('./browser');
  return new BrowserAdapter();
}
```

The dynamic `import()` ensures `@tauri-apps/*` packages are tree-shaken out of the web bundle (Vite splits them into a chunk that's never loaded).

## Data Flow

### Load → Preview flow

```
User drops file
    ↓
DropZone.onDrop(file)
    ↓
FileReader.readAsText → string
    ↓
core.parseSvg(string) → { dom: SVGSVGElement, errors, warnings }
    ↓
core.extractTokens(dom) → { cssVars, namedClasses, advanced }  (pure)
    ↓
projectStore.setSource(string, dom, tokens)
    ↓
customizationStore.hydrate(hash(string), adapter.loadJson)   ← from localStorage / Tauri store
    ↓
<Preview /> renders dom, <CustomizationPanel /> reads tokens
    ↓
adapter.recordRecentFile({ id, name, lastOpened: Date.now() })
```

### Customize → Live preview flow

```
User edits color
    ↓
customizationStore.setToken(name, value)
    ↓
    ├→ persist: debounced adapter.saveJson(hash, customizations)
    └→ applier: core.applyCustomizations(dom, customizations)  // mutates <style>
         ↓
    SVG re-renders automatically (DOM mutation)
```

### Export flow (the hardest part)

```
User clicks "Export"
    ↓
exportStore.beginExport({ format, fps, width, height, bg })
    ↓
encoder = pipeline.selectEncoder(adapter, format)
    ↓
duration = core.detectDuration(dom)    // LCM of SMIL repeats, timeboxed
    ↓
recordingController.recordAnimation({ svgEl, encoder, duration, ... })
    │
    │  async loop @ fps:
    │    svgEl.setCurrentTime(t)           ← MAIN THREAD (SVG anim engine)
    │    rasterize to <canvas>              ← MAIN THREAD (required; see pitfall)
    │    canvas.transferToImageBitmap()     ← zero-copy when possible
    │    encoder.writeFrame(bitmap)         ← WORKER (ffmpeg.wasm) or IPC (native)
    │
    ↓
encoder.finalize() → { blob } or { path }
    ↓
adapter.saveBlob(blob, filename) or (path already written)
    ↓
exportStore.complete(url)
```

### State Ownership

```
┌──────────────────────────────────────────────────────────────────────┐
│ STATE KIND            │ WHERE IT LIVES                 │ LIFETIME    │
├──────────────────────────────────────────────────────────────────────┤
│ Loaded SVG source     │ projectStore (Zustand, memory)│ session     │
│ Parsed SVG DOM        │ React ref (in <Preview>)      │ session     │
│ Parsed color tokens   │ projectStore (derived)        │ session     │
│ Active customizations │ customizationStore            │ persistent  │
│                       │   + adapter.saveJson(hash,.)  │ (keyed by   │
│                       │                               │  SVG hash)  │
│ Recent files list     │ Not in app state; read via    │ persistent  │
│                       │   adapter.listRecentFiles()   │             │
│ Export settings       │ exportStore (ephemeral)       │ per-export  │
│ Preview playback time │ local component state (ref)   │ ephemeral   │
│ Recording progress    │ exportStore                   │ per-export  │
│ PlatformAdapter itself│ React context (AdapterProvider)│ session    │
└──────────────────────────────────────────────────────────────────────┘
```

Design rule: **persistent state goes through the adapter**, never direct `localStorage` calls from components. This keeps everything testable with a fake adapter and lets Tauri transparently swap in its native store.

## Worker Boundaries & Threading

This is the **trickiest part of the architecture** — handle with care.

### What CAN run in a worker
- **ffmpeg.wasm encoding** — it natively runs in a worker. You post frame bytes to it.
- **Duration detection** — pure computation; easy win later if pathological inputs bog down the main thread.
- **Hashing the SVG source** — use `crypto.subtle.digest` (works in workers too).

### What CANNOT run in a worker (reliably)
- **SVG rasterization.** Chrome does not rasterize `<svg>` inside a `Worker` + `OffscreenCanvas`. This is a known, unfixed limitation (see Pitfalls research). `drawImage(svgImg, …)` requires an `HTMLImageElement` loaded from a data URI, which isn't fully available in workers across browsers.
- **SMIL animation seeking.** `setCurrentTime()` requires a mounted `SVGSVGElement` in the document. Must run on main thread.

### Resulting pipeline topology

```
                  Main thread                          Worker thread
                  ────────────                         ──────────────
 (1) setCurrentTime(t)
 (2) new Image(); img.src = svgDataUri
 (3) img.decode()
 (4) ctx.drawImage(img) onto canvas
 (5) canvas.transferToImageBitmap()
 (6) postMessage(bitmap, [bitmap])  ──────────────→   (7) ffmpeg.FS.writeFile('frame.png', ...)
                                                      (8) when all frames buffered:
                                                          ffmpeg.exec([-i frame_%04d.png -c:v libx264 out.mp4])
                                          ←──────────  (9) progress messages
                                                      (10) postMessage(blob)
```

Async boundaries: `img.decode()` (step 3), `transferToImageBitmap()` (step 5), and the `postMessage` to the encoder worker (step 6). These are the four natural `await` points that let UI remain responsive.

**Do NOT** attempt to use `SharedArrayBuffer` to stream frames — ffmpeg.wasm's multi-threaded core needs SAB for its own thread pool, but frame delivery via `postMessage` with `Transferable` is already zero-copy enough for this workload.

### SharedArrayBuffer decision: ship single-threaded core (`@ffmpeg/core`)

**Recommendation:** Ship the single-threaded ffmpeg core (`@ffmpeg/core`), not `@ffmpeg/core-mt`.

**Rationale:**
| Factor | Single-threaded | Multi-threaded |
|--------|-----------------|----------------|
| Needs SAB | No | Yes |
| Needs COOP/COEP headers | No | Yes (`Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`) |
| Works on GitHub Pages / Netlify / S3 static | Yes | Painful — COEP blocks most third-party assets (fonts, analytics) unless they ship `CORP: cross-origin` |
| Works in Tauri out of the box | Yes | Yes (Tauri always has SAB) |
| Encode speed on a 1080p 10s export | ~30s | ~10s |

For a dual-deploy app where the web build is a public static site, the COEP tax is significant — and crucially, it is not symmetric: the desktop build doesn't benefit from MT being faster because Tier 1 (system ffmpeg) is already much faster than any wasm variant.

**Upgrade path:** if web users complain about wasm encode speed, (a) add COOP/COEP headers and the `core-mt` package, or (b) nudge them toward the desktop app.

## Build-Time Conditionals

### Environment variable strategy

```typescript
// packages/adapter/src/select.ts — prefers runtime probe over build flag,
// but honors VITE_PLATFORM as a tiebreaker when probing is ambiguous.

const buildHint = import.meta.env.VITE_PLATFORM as 'browser' | 'tauri' | undefined;
```

Vite statically replaces `import.meta.env.VITE_*`, so dead branches get tree-shaken.

### Two vite configs, not one

```typescript
// apps/web/vite.config.ts
export default defineConfig({
  define: { 'import.meta.env.VITE_PLATFORM': JSON.stringify('browser') },
  build: {
    rollupOptions: {
      // No-op; dynamic import() of ./tauri.ts won't bundle @tauri-apps/*
    },
  },
});

// apps/desktop/vite.config.ts — per Tauri docs recommendation
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  define: { 'import.meta.env.VITE_PLATFORM': JSON.stringify('tauri') },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
});
```

The dynamic `import('./tauri')` inside `selectAdapter()` is the key — it creates a separate Rollup chunk that the web build never loads, so `@tauri-apps/*` packages don't leak into the web bundle.

### Skill ceiling: `package.json` `exports` with conditions

If dynamic imports feel fragile, an alternative is package-level conditions:

```json
// packages/adapter/package.json
{
  "exports": {
    ".": {
      "tauri":   "./src/tauri.ts",
      "browser": "./src/browser.ts",
      "default": "./src/browser.ts"
    }
  }
}
```

Vite 5+ supports custom resolve conditions. The web app's vite config adds `resolve.conditions: ['browser']`; desktop adds `['tauri']`. More static, more toolchain-aware. Start with dynamic imports; migrate to conditions if the adapter grows.

## Content Security Policy

### Web build (static site)

No CSP needed in HTML by default; the hosting provider may set one. If hosting does, the minimum is:

```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval' blob:;
worker-src 'self' blob:;
connect-src 'self' blob: data:;
img-src 'self' data: blob:;
style-src 'self' 'unsafe-inline';      # tailwind JIT + SVG <style> inlining
```

- `'wasm-unsafe-eval'` — required to instantiate ffmpeg.wasm.
- `blob:` in `script-src` and `worker-src` — ffmpeg.wasm creates its worker from a Blob URL.
- `data:` / `blob:` in `img-src` — SVG rasterization pipeline loads the SVG via a data URI into an `<img>`.

### Tauri build

In `src-tauri/tauri.conf.json`:

```json
{
  "app": {
    "security": {
      "csp": {
        "default-src": "'self'",
        "script-src": "'self' 'wasm-unsafe-eval' blob: ipc: http://ipc.localhost",
        "worker-src": "'self' blob:",
        "img-src": "'self' asset: http://asset.localhost data: blob:",
        "style-src": "'self' 'unsafe-inline'",
        "connect-src": "'self' ipc: http://ipc.localhost"
      }
    }
  }
}
```

Tauri automatically appends nonces/hashes for its bundled scripts; `ipc:` and `http://ipc.localhost` are required so the frontend can reach the Rust IPC bridge.

### Capabilities (Tauri 2 permission system)

```json
// apps/desktop/src-tauri/capabilities/default.json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "dialog:allow-open",
    "dialog:allow-save",
    "fs:allow-read-text-file",
    "fs:allow-write-file",
    "shell:allow-execute",   // for invoking system ffmpeg
    "shell:allow-open",       // for openExternal
    "store:default"
  ]
}
```

Scope `shell:allow-execute` to only allow `ffmpeg` (and common paths) via `shell.scope` to avoid shipping an arbitrary-command-execution primitive.

## Suggested Build Order

The ordering prioritizes **retiring the biggest risks first** (can we even rasterize SMIL reliably? does wasm encode work?) before committing to UI polish.

```
Phase 1 — Rasterize-Seek-Spike (de-risk core loop)
  1.1 core/svg-parser + core/duration-detector  [pure, fast, testable]
  1.2 pipeline/frame-producer (standalone page: load SVG, scrub, rasterize)
  1.3 Verify setCurrentTime + <img src=dataURI> + drawImage works on real
       SMIL SVGs (Chrome, Firefox, Safari)
       → if this doesn't work reliably, the whole project pivots
  1.4 Measure: can we hit 30fps render on a 1080p 10s SMIL in <30s main-thread?

Phase 2 — Encoder Spike
  2.1 pipeline/encoders/ffmpeg-wasm (single-threaded core)
  2.2 End-to-end: frames → wasm → MP4 blob → <video> playback
  2.3 Same with GIF (palette quantization notes apply)
  2.4 Encoder interface finalized based on what both backends actually need

Phase 3 — Adapter + Platform shell
  3.1 adapter/types + adapter/browser (File System Access + localStorage)
  3.2 Integrate: real SVG load, persist customizations, export via wasm
  3.3 Tauri project scaffolded; adapter/tauri with dialog + fs + store
  3.4 Tauri Rust: detect_ffmpeg command + ffmpeg_invoke with progress
  3.5 Both apps render same UI, export works on both

Phase 4 — UI polish (after the pipe is proven)
  4.1 DropZone, RecentList, Preview+scrubber
  4.2 CustomizationPanel (tokens, advanced mode)
  4.3 ExportPanel + inline-editable filename
  4.4 Error states, empty states, a11y pass

Phase 5 — Tier 3 fallback + hardening
  5.1 encoders/svg-fallback (bake colors into source, download SVG)
  5.2 Cancellation UX, memory budget guardrails
  5.3 Build + distribution (web deploy, Tauri installers per-OS)
```

**Why this order de-risks correctly:**
- Steps 1.3 and 2.2 are the two "does this fundamentally work?" gates. If Chrome silently drops SMIL support further (they've deprecated threats), or if ffmpeg.wasm can't handle the frame throughput, you want to know before building any UI.
- The adapter interface (Phase 3) is designed *after* the pipeline (Phase 2) so its shape is informed by real usage, not speculation. This is important — the biggest adapter-pattern mistake is defining the interface before you know what the callers actually need.
- UI (Phase 4) is last because shipping a broken exporter with a pretty UI is a worse outcome than an ugly-but-working one.

## Scaling Considerations

This is a single-user client-side tool, so "scaling" is really "handling larger inputs" rather than "more users."

| Input size | Architecture adjustments |
|------------|--------------------------|
| 5s @ 30fps @ 720p (150 frames) | Default path works; no changes needed |
| 20s @ 60fps @ 1080p (1200 frames, ~9GB uncompressed) | Must stream frames directly to encoder; never buffer the frame array. Already the design. |
| 60s @ 60fps @ 4K (3600 frames) | Wasm path will hit memory/time limits. Surface a warning; push users toward desktop + native ffmpeg. |
| Pathological SMIL (1000s of indefinite animations) | `duration-detector` must time-box its LCM computation (~100ms cap) and fall back to `longest dur + begin`. |

### Scaling Priorities

1. **First bottleneck: wasm encoder memory.** At 1080p60, ffmpeg.wasm keeps decoded frames + output buffer in linear memory. Mitigation: encode in chunks — flush to a tempfile in wasm FS every N frames, concat at the end. Ship with a single-encode path; add chunking only if users report OOM.
2. **Second bottleneck: SVG rasterization throughput.** If drawImage-of-SVG is slow on complex SVGs, consider caching rasterized static elements between frames and only redrawing animated nodes. This is a significant optimization, not something to build initially.
3. **Third bottleneck: customization persistence.** localStorage is ~5-10MB per origin; enough for hundreds of SVGs' customizations. If it fills up, evict LRU from the persisted list (handled inside the adapter, invisible to app logic).

## Anti-Patterns

### Anti-Pattern 1: Scattered platform detection

**What people do:** Sprinkle `if (window.__TAURI__) {...}` through component code.
**Why it's wrong:** Every such check is a seam that breaks dual-deploy; you can't mock it, you can't test browser logic in the desktop build, and every new feature introduces more of them.
**Do this instead:** Every capability that differs between platforms goes through the `PlatformAdapter` interface. Components receive the adapter via context and never reach for `window.__TAURI__`.

### Anti-Pattern 2: Mixing DOM work into `core`

**What people do:** `core/svg-parser` calls `new DOMParser()` or returns an `SVGSVGElement`.
**Why it's wrong:** `core` becomes untestable in Node, unusable in a worker, and impossible to ship as a standalone package later.
**Do this instead:** `core` operates on strings and plain-object ASTs (or opaque refs). The `ui` layer owns the actual `SVGSVGElement` because only it lives in the DOM.

### Anti-Pattern 3: Buffering all frames before encoding

**What people do:** `const frames = []; for (...) frames.push(canvas.toBlob()); encoder.encode(frames);`
**Why it's wrong:** A 10s 1080p60 export at PNG = 600 × ~3MB = 1.8GB in memory. Browser tab dies.
**Do this instead:** Async-iterator pipeline. `writeFrame` one at a time; dispose `ImageBitmap` immediately after send.

### Anti-Pattern 4: Using the MediaRecorder API for export

**What people do:** Pipe the canvas to `MediaRecorder` to avoid ffmpeg entirely.
**Why it's wrong:** MediaRecorder gives you WebM/VP9 (not MP4 directly), no frame-rate guarantee (you get wall-clock timing, not deterministic), no GIF, and inconsistent codec support across browsers. You can't skip the transcode step to MP4 anyway, so you've added a pipeline stage for nothing.
**Do this instead:** Deterministic frame-by-frame rasterization → ffmpeg. You control everything.

### Anti-Pattern 5: Opening Tauri IPC without capabilities

**What people do:** Grant `shell:allow-execute` globally, then call `Command.create('ffmpeg')`.
**Why it's wrong:** Tauri 2's security model is capability-scoped; granting broad shell access in a public desktop app is an AVE primitive.
**Do this instead:** Define a specific `ffmpeg` sidecar or scope `shell:allow-execute` to a fixed program name + arg validator. Better: write a Rust-side `#[tauri::command] fn ffmpeg_invoke(args: Vec<String>)` that validates args before shelling out.

### Anti-Pattern 6: Conditional UI components per platform

**What people do:** `{isTauri ? <DesktopOnlyFeature /> : <WebFeature />}` in JSX.
**Why it's wrong:** Leaks platform into the view tree, duplicates styling work, splits UX testing surface.
**Do this instead:** If a feature doesn't exist on a platform, make the adapter surface a capability flag (`adapter.supports.systemFfmpeg: boolean`) and let the same component render conditionally based on capability, not platform. This also gracefully handles "Tauri app on a system with no ffmpeg installed."

## Integration Points

### External Services

None — privacy constraint forbids servers. The only "integrations" are local binaries.

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `ui` → `core` | direct function calls | pure; no async unless the work is heavy |
| `ui` → `pipeline` | async functions + progress callbacks | returns `AbortController`-aware promises |
| `pipeline` → `adapter` | interface calls | never imports adapter impls directly; only the interface |
| `adapter (Tauri)` → Rust backend | `@tauri-apps/api` `invoke` + plugin APIs | serialized JSON; never pass `ArrayBuffer` larger than a few MB — use file paths for big data |
| `pipeline` → ffmpeg.wasm worker | `postMessage` with `Transferable` | `ImageBitmap` and `ArrayBuffer` transferred zero-copy |
| `apps/*` → `packages/*` | TS imports via pnpm workspace | `packages/*` compiled once or hot-reloaded by Vite |

### Key invariants

1. **No direct platform imports in `packages/ui`, `packages/core`, `packages/pipeline`.** Enforce with an ESLint rule banning `@tauri-apps/*` imports outside `packages/adapter`.
2. **All large binary data movement is by reference, not copy.** Use `Transferable` (`ImageBitmap`, `ArrayBuffer`) across worker boundaries; use file paths across the Tauri IPC boundary.
3. **State mutations go through stores, never direct store-variable assignment from components.** Zustand's action pattern; test each store in isolation with a fake adapter.

## Sources

- [Tauri v2 Project Structure](https://v2.tauri.app/start/project-structure/) — HIGH confidence, official
- [Tauri v2 Vite Integration](https://v2.tauri.app/start/frontend/vite/) — HIGH
- [Tauri v2 CSP Docs](https://v2.tauri.app/security/csp/) — HIGH
- [Tauri v2 Dialog Plugin](https://v2.tauri.app/plugin/dialog/) — HIGH
- [Tauri v2 Shell Plugin](https://v2.tauri.app/plugin/shell/) — HIGH
- [Tauri v2 Store Plugin](https://v2.tauri.app/plugin/store/) — HIGH
- [Tauri v2 Embedding External Binaries (Sidecar)](https://v2.tauri.app/develop/sidecar/) — HIGH
- [Tauri v2 Monorepo Integration Discussion](https://github.com/orgs/tauri-apps/discussions/7368) — MEDIUM (community-sourced)
- [ffmpegwasm/ffmpeg.wasm FFmpeg Core Module docs](https://deepwiki.com/ffmpegwasm/ffmpeg.wasm/2.1-ffmpeg-core-module) — MEDIUM (auto-generated but accurate on threading split)
- [WebAssembly Threads (web.dev)](https://web.dev/articles/webassembly-threads) — HIGH (Google official)
- [OffscreenCanvas pain points (dumbmatter.com)](https://dumbmatter.com/2022/11/offscreencanvas-pain-points/) — MEDIUM (documents SVG-in-worker Chrome limitation)
- [OffscreenCanvas (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) — HIGH
- [Rasterizing SVG Animations (Cloud Four)](https://cloudfour.com/thinks/rasterizing-svg-animations/) — MEDIUM (blog; corroborates the setCurrentTime approach)
- [Turn an animated svg into a video file (dev.to)](https://dev.to/lenra/turn-an-animated-svg-into-a-video-file-p49) — LOW (prototype reference only)
- [Vite Env Variables and Modes](https://vite.dev/guide/env-and-mode) — HIGH
- [Vite Environment-specific imports discussion](https://github.com/vitejs/vite/discussions/4172) — MEDIUM

---
*Architecture research for: dual-deploy client-side SVG-to-video exporter*
*Researched: 2026-04-20*
