# Stack Research

**Domain:** Client-side SVG-to-video animation exporter (dual-deploy: static web + Tauri desktop)
**Researched:** 2026-04-20
**Confidence:** HIGH (versions verified against npm registry at research time; architecture patterns verified against Tauri v2 and ffmpeg.wasm official docs)

## Executive Recommendation

Build the app as a **React 19 + TypeScript + Vite 8** SPA, wrapped with **Tauri 2.10** for the desktop build. Use **ffmpeg.wasm 0.12** (single-threaded core by default, multi-threaded when the host page is cross-origin isolated). Route all native-only concerns (system ffmpeg detection, native file dialogs, recent-files persistence) through a `PlatformAdapter` interface with a Tauri implementation backed by the `shell`, `dialog`, `fs`, and `os` plugins.

**Prescriptive picks** (all verified current as of 2026-04-20):
- **Framework:** React 19.2.5 (not Svelte, not Solid — rationale below)
- **Build:** Vite 8.0.9 with `@vitejs/plugin-react` 6.0.1
- **Desktop shell:** Tauri 2.10.1 (JS API + CLI)
- **Encode (browser fallback):** `@ffmpeg/ffmpeg` 0.12.15 + `@ffmpeg/util` 0.12.2 + `@ffmpeg/core` 0.12.10 (single-threaded; no SAB needed)
- **Encode (native tier-1):** system `ffmpeg` via `@tauri-apps/plugin-shell` 2.3.5
- **State:** Zustand 5.0.12
- **Color picker:** react-colorful 5.6.1
- **Styling:** Tailwind CSS 4.2.2
- **Hosting:** Cloudflare Pages (native `_headers` support, global edge) — **not** GitHub Pages
- **MP4 via WebCodecs (optional phase-2 optimization):** Mediabunny 1.40.1

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **React** | 19.2.5 | UI framework | Overwhelming Tauri + ffmpeg.wasm ecosystem alignment. Every non-trivial ffmpeg.wasm demo, every Tauri starter, and every reusable UI control we need (react-colorful, drag-and-drop, scrubbers) has a first-class React answer. The SVG customization column is primarily form-shaped UI with live preview — React is boring-correct here. Svelte/Solid are faster on paper but the ecosystem tax (fewer canned components, smaller pool of ffmpeg.wasm sample code, fewer Tauri+Svelte references) is real for a public-facing polish target. Bundle size gap is irrelevant when the app already ships a 30 MB wasm binary. |
| **TypeScript** | 5.2.2 | Type system | Non-negotiable for a PlatformAdapter pattern — the whole point is that `BrowserAdapter` and `TauriAdapter` conform to the same interface. Also catches SMIL API footguns (`SVGSVGElement.setCurrentTime` is numeric-only, easy to misuse). |
| **Vite** | 8.0.9 | Build + dev server | Tauri's official recommendation for SPA frameworks. Vite 8 ships Rolldown (Rust bundler, 10-30× faster builds) which materially helps a codebase that has to produce two deploy artifacts. Dev-server `server.headers` config is the idiomatic way to set COOP/COEP locally for ffmpeg.wasm. |
| **Tauri** | 2.10.1 | Desktop shell | **Use v2, not v1.** Tauri 2.0 went stable 2024-10-02; v1 is in maintenance. v2 introduced the plugin system we need (`plugin-shell` for ffmpeg invocation, `plugin-dialog` for native open/save, `plugin-fs` for recent-files, `plugin-os` for platform detection), a proper capability/permission model, and Rust 2021 baseline. New Tauri projects in 2026 should start on v2 — the v1 docs and starter templates are now legacy. |
| **Rust (Tauri backend)** | stable (1.77+) | Tauri-side IPC handlers | Required by Tauri 2. The backend code we write is small: a couple of `#[tauri::command]` handlers for `detect_system_ffmpeg` and a streaming wrapper around the shell plugin. |

### Encoding Pipeline

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **@ffmpeg/ffmpeg** | 0.12.15 | Browser-side encoder (tier-2 fallback) | The 0.12 API (`new FFmpeg()` → `load()` → `writeFile()` → `exec()` → `readFile()`) is stable and the only actively-maintained pure-wasm ffmpeg port. Latest release line. |
| **@ffmpeg/util** | 0.12.2 | `toBlobURL`, `fetchFile` helpers | Needed for same-origin core loading when the host page is cross-origin isolated — the core files must be fetched as blobs, not cross-origin scripts. |
| **@ffmpeg/core** | 0.12.10 | Single-threaded wasm core | **Default choice.** The single-threaded core does **not** require `SharedArrayBuffer` and therefore does not require COOP/COEP cross-origin isolation. This is the single most important simplification in the stack — it means the web deploy works on any static host without header gymnastics. Slower than `-mt`, but for 30fps × ~5s GIFs/MP4s the wait is tolerable. |
| **@ffmpeg/core-mt** | 0.12.10 | Multi-threaded wasm core (optional, behind cross-origin-isolation check) | Load this variant at runtime **only** if `self.crossOriginIsolated === true`. 2-4× faster than the ST core. Treat it as a bonus, not a baseline. |
| **Mediabunny** | 1.40.1 | MP4 muxing for WebCodecs pipeline (phase-2 optional) | `Vanilagy/mp4-muxer` is now deprecated in favor of Mediabunny from the same author. If we later add a WebCodecs-based MP4 path (hardware-accelerated H.264 via `VideoEncoder`), Mediabunny is the muxer. Tree-shakable, zero deps, pure TS. Don't adopt in v1 — Safari/Firefox `VideoEncoder` H.264 support is uneven. Worth noting as a future-ready option. |

### UI and Interaction

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **react-colorful** | 5.6.1 | Color picker component | Pick this, not react-color. 2.8 KB gzipped (react-color is 140 KB with 11 transitive deps), zero dependencies, accessible, keyboard-navigable. Supports HEX/RGB/HSV with `<HexColorPicker>`, `<RgbaColorPicker>` etc. Exact match for the "right column of color handles" requirement. |
| **Zustand** | 5.0.12 | Client state store | ~3 KB. Plain hooks API, no providers, trivial to slice per concern (customization store, export-settings store, recent-files store). Handles the persist middleware for localStorage-backed color customizations keyed by SVG hash. Redux is overkill; signals/Jotai are fine alternatives but Zustand has the best React-centric docs-to-code ratio for a team new to the project. |
| **Tailwind CSS** | 4.2.2 | Styling | v4 dropped the PostCSS config-file dance and ships a Vite plugin (`@tailwindcss/vite`). Fast enough that dev HMR stays sub-100ms. Utility-first styling keeps the custom CSS surface small, which matters because we're already carrying SVG CSS complexity (`<style>` block parsing, CSS custom property introspection). |
| **@tanstack/react-virtual** | latest (v3.x) | Virtualized lists | Only if the recent-files list grows long; deferrable. |
| **lucide-react** | latest (v0.4xx) | Icon set | Consistent icon system. |

### Tauri Plugins (v2)

| Plugin | Version | Purpose | Notes |
|--------|---------|---------|-------|
| **@tauri-apps/api** | 2.10.1 | Core JS bindings | `invoke()`, event emitter. |
| **@tauri-apps/plugin-shell** | 2.3.5 | Execute system `ffmpeg` | Use `Command.create('ffmpeg', args)` (system binary) — **not** sidecar mode (we don't want to ship a 60 MB ffmpeg binary inside the app; we detect the user's install). Requires `shell:allow-execute` capability scoped to `ffmpeg` and optionally `ffprobe`. Stream stderr for progress. |
| **@tauri-apps/plugin-dialog** | 2.7.0 | Native open/save dialogs | Open-SVG and Save-MP4/GIF dialogs. |
| **@tauri-apps/plugin-fs** | 2.5.0 | File IO | Reading the dropped SVG, writing the encoded output. |
| **@tauri-apps/plugin-os** | 2.3.2 | Platform detection | Useful for platform-specific ffmpeg detection (`which ffmpeg` on Unix, `where.exe ffmpeg` on Windows). |
| **@tauri-apps/plugin-process** | 2.3.1 | Relaunch/exit | Minor — for an "update ffmpeg path" settings flow. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| **Vitest** | Test runner | Native Vite integration. Run pure-logic tests (LCM computation, SVG parsing, color-handle extraction) in jsdom. |
| **Playwright** | E2E (web build) | Only if we want a smoke test that exercises the ffmpeg.wasm path. Optional. |
| **@tauri-apps/cli** | Tauri build/dev CLI | `npm tauri dev` / `npm tauri build`. |
| **ESLint 9 + typescript-eslint** | Lint | Flat config. |
| **Prettier** | Format | Standard. |

## Installation

```bash
# Scaffold
npm create tauri-app@latest -- --template react-ts
# (or: npm create vite@latest + manually add tauri — same result)

# Core runtime
npm install react@19.2.5 react-dom@19.2.5
npm install zustand@5.0.12 react-colorful@5.6.1

# Encoding (browser)
npm install @ffmpeg/ffmpeg@0.12.15 @ffmpeg/util@0.12.2
# Core files ARE NOT a normal dep — they're loaded at runtime via toBlobURL.
# See "ffmpeg.wasm loading pattern" below.

# Tauri
npm install @tauri-apps/api@2.10.1
npm install @tauri-apps/plugin-shell@2.3.5 \
            @tauri-apps/plugin-dialog@2.7.0 \
            @tauri-apps/plugin-fs@2.5.0 \
            @tauri-apps/plugin-os@2.3.2 \
            @tauri-apps/plugin-process@2.3.1

# Styling
npm install -D tailwindcss@4.2.2 @tailwindcss/vite

# Build + dev
npm install -D vite@8.0.9 @vitejs/plugin-react@6.0.1 typescript@5.2.2
npm install -D @tauri-apps/cli@2.10.1
npm install -D vitest@3.10.0 @vitest/ui

# Optional (phase 2, if pursuing WebCodecs MP4 path)
# npm install mediabunny@1.40.1
```

## Critical Configuration

### ffmpeg.wasm hosting requirements — THE SAB/COOP/COEP LANDMINE

**The headline:** ffmpeg.wasm's multi-threaded core requires `SharedArrayBuffer`, which requires the page to be **cross-origin isolated**, which requires these two response headers on the host document:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

**Getting this wrong means the web deploy silently fails to encode** for any user unlucky enough to land on the multi-threaded code path. It is a hosting configuration landmine and must be treated as a first-class phase deliverable, not a deploy-day detail.

**Our strategy (two-layer):**

1. **Default to `@ffmpeg/core` (single-threaded) in the browser.** It does **not** need `SharedArrayBuffer` or COOP/COEP. This means the web app works correctly on **any** host, including GitHub Pages, without service-worker tricks. This is the safe baseline.

2. **Opportunistically load `@ffmpeg/core-mt` when `self.crossOriginIsolated === true`.** On hosts where we *do* set COOP/COEP (Cloudflare Pages, Netlify, Vercel, our Tauri build's webview), users get the 2-4× faster MT core. Runtime detection, no build-time branching.

```ts
const coreVariant = self.crossOriginIsolated
  ? '@ffmpeg/core-mt'
  : '@ffmpeg/core';
```

**Hosting platform verdict:**

| Host | Custom headers? | COOP/COEP config | Verdict |
|------|-----------------|------------------|---------|
| **Cloudflare Pages** | Yes, `_headers` file | Trivial | **Recommended.** Global edge, Workers if we ever need them, fast CI. |
| **Netlify** | Yes, `netlify.toml` or `_headers` | Trivial | Also fine; equivalent. |
| **Vercel** | Yes, `vercel.json` `headers:` | Trivial | Also fine; equivalent. |
| **GitHub Pages** | **No** | Only via `coi-serviceworker` workaround | **Avoid.** GitHub Pages does not let you set response headers. The `coi-serviceworker` shim (gzuidhof/coi-serviceworker) works but requires a full page reload on first visit, breaks in incognito/private tabs under some configurations, and is awkward to explain to the user. Use it only as a secondary mirror. |

**`_headers` for Cloudflare Pages / Netlify:**
```
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
```

**Vite dev server** (so local dev matches production):
```ts
// vite.config.ts
server: {
  headers: {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
  },
}
```

**Tauri 2 webview** is cross-origin isolated by default when you serve the bundled frontend over `tauri://localhost`, so the MT core just works there.

### ffmpeg.wasm loading pattern (v0.12 API)

```ts
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL, fetchFile } from '@ffmpeg/util';

const CORE_BASE = self.crossOriginIsolated
  ? 'https://unpkg.com/@ffmpeg/core-mt@0.12.10/dist/esm'
  : 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';

const ffmpeg = new FFmpeg();
await ffmpeg.load({
  coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
  wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
  // workerURL only needed for -mt variant:
  ...(self.crossOriginIsolated && {
    workerURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.worker.js`, 'text/javascript'),
  }),
});

await ffmpeg.writeFile('frame_00000.png', await fetchFile(blob));
// ...write all frames
await ffmpeg.exec([
  '-framerate', '30',
  '-i', 'frame_%05d.png',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
  '-crf', '18',
  'out.mp4',
]);
const data = await ffmpeg.readFile('out.mp4');
```

**Ship core files from the same origin**, not from `unpkg.com`, in production — `unpkg` requires the `crossorigin` attribute dance and CORP:cross-origin server cooperation. Bundle `@ffmpeg/core` files under `public/ffmpeg/` and reference `/ffmpeg/ffmpeg-core.js`.

### Tauri system-ffmpeg invocation pattern

```ts
// PlatformAdapter.detectFfmpeg()
import { Command } from '@tauri-apps/plugin-shell';

async function detectSystemFfmpeg(): Promise<string | null> {
  try {
    const result = await Command.create('ffmpeg', ['-version']).execute();
    return result.code === 0 ? 'ffmpeg' : null;
  } catch {
    return null;
  }
}

// Streaming encode with progress
async function encodeWithSystemFfmpeg(args: string[], onProgress: (line: string) => void) {
  const cmd = Command.create('ffmpeg', args);
  cmd.stderr.on('data', line => onProgress(line));
  const child = await cmd.spawn();
  return new Promise<number>((resolve) => {
    cmd.on('close', ({ code }) => resolve(code ?? 1));
  });
}
```

Progress parsing: ffmpeg writes `frame=  123` and `time=00:00:04.10` lines to stderr. Parse those in the progress handler.

**Capabilities** — add to `src-tauri/capabilities/default.json`:
```json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "shell:allow-execute",
    {
      "identifier": "shell:allow-execute",
      "allow": [{ "name": "ffmpeg", "cmd": "ffmpeg", "args": true }]
    }
  ]
}
```

### SVG → canvas rasterization pattern

The canonical pattern is: serialize the live SVG (with `setCurrentTime(t)` already called) to a `data:image/svg+xml` URI, feed it to an `Image`, `drawImage` into a canvas.

```ts
async function rasterizeFrame(
  svgElement: SVGSVGElement,
  t: number,
  width: number,
  height: number,
): Promise<ImageBitmap> {
  svgElement.setCurrentTime(t);
  svgElement.pauseAnimations();  // keep state frozen while we serialize

  const serialized = new XMLSerializer().serializeToString(svgElement);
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

**Why data URI and not blob URL:** all browsers treat `data:image/svg+xml` as origin-clean for canvas purposes. Blob URLs taint the canvas in Safari (as of 2026). Data URIs are the portable path.

**No library dependency needed.** `canvg` is not recommended here — it re-implements SVG rendering in JS, which defeats the point (we want the browser's SVG engine to do the SMIL work for us). The native `<img src="data:image/svg+xml,…">` + `drawImage` path uses the real rendering engine and honors SMIL.

**Gotcha:** if the SVG references external fonts/images, they won't load from a data URI. Inline fonts as base64 or render into a hidden `<iframe srcdoc>` and rasterize from there. For v1 (scope: SMIL-animated SVGs with internal styling only), the simple data-URI path suffices.

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| React | **Svelte 5** | If we had fewer interactive controls and cared more about bundle size. Svelte wins on raw perf, loses on ecosystem (fewer ffmpeg.wasm examples, fewer Tauri-production stories). A 2-person team new to the codebase will debug faster in React. |
| React | **SolidJS** | If we were primarily doing fine-grained reactive graphics updates. The color-customization panel is form-shaped, not graphics-shaped. Solid's ergonomics shine in dashboards and visualizations, not pickers and timelines. |
| React | **Vanilla + Vite** | If this were a 200-line script. It's not — the feature list spans file handling, preview, customization, export, persistence, two platforms. Hand-rolled state management at this scope is a footgun. |
| Vite 8 | **Rspack / Turbopack** | If we already had a Webpack codebase. Greenfield → Vite is the default; Rspack's advantage is Webpack-compat, not relevant here. |
| Tauri 2 | **Tauri 1** | Never for a new project in 2026. v1 is in maintenance; v2 has been stable 18 months. |
| Tauri 2 | **Electron** | If we absolutely needed Node APIs in the renderer. We don't. Tauri's ~10 MB installer vs Electron's ~100 MB is decisive for a "public-facing polished tool." |
| ffmpeg.wasm | **WebCodecs + Mediabunny** | Phase-2 optimization path for MP4 only. WebCodecs `VideoEncoder` with `'avc1.42E01E'` is hardware-accelerated and **much** faster than ffmpeg.wasm when available. Downside: Firefox mobile doesn't support it, Safari's encoder support is newer (2024-2025), and GIF is not a WebCodecs format. So WebCodecs **supplements** ffmpeg.wasm for MP4; it doesn't replace it. v1: ffmpeg.wasm only. v2: add WebCodecs-first tier for MP4 on supporting browsers. |
| ffmpeg.wasm | **mp4-h264** (mattdesl) | Project suspended. Dead end. |
| ffmpeg.wasm | **mp4-muxer** (Vanilagy) | Deprecated; migrate to Mediabunny from the same author. |
| Zustand | **Jotai** | If we had many small, independent reactive cells (form-heavy UIs). Our state is more cohesive (document, customizations, export settings) — Zustand's store-per-slice fits better. |
| Zustand | **Redux Toolkit** | If we had complex time-travel debugging needs or a large team. Neither applies. |
| Zustand | **React Context + useReducer** | Works for small apps, falls apart on perf once the preview re-renders on every timeline tick. Use Zustand's selector-based subscription model instead. |
| Cloudflare Pages | **Netlify / Vercel** | All three work identically for our needs. Pick based on existing team accounts. |
| react-colorful | **Native `<input type="color">`** | Tempting for simplicity, but (a) native picker UX varies wildly across browsers/OS, (b) no HSL/HSV mode, (c) no alpha channel. For a polished tool, ship the consistent custom component. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| **Tauri 1.x** | Maintenance mode since Tauri 2 GA (Oct 2024). Plugin API, capabilities/permissions, and mobile support are all v2-only. | Tauri 2.10 |
| **Electron** | 100 MB+ installers, full Node renderer = larger attack surface, higher memory, slower cold start. None of its advantages apply to this tool. | Tauri 2 |
| **`@ffmpeg/core-mt` as the default** (without runtime fallback) | Requires COOP/COEP, which will break on any host that doesn't set those headers (including `file://` protocol in some test cases). Silent failure is the worst failure mode. | Load `@ffmpeg/core` by default; switch to `-mt` only when `self.crossOriginIsolated` is true. |
| **GitHub Pages as the primary host** | No custom response headers. `coi-serviceworker` workaround is fragile (requires first-load reload, breaks in some incognito modes). | Cloudflare Pages or Netlify. |
| **`canvg` or any JS-side SVG renderer** | Re-implements SVG in JS, doesn't support SMIL seeking, gives up on the one thing we actually need (the browser's live animation state at time t). | Native `setCurrentTime()` + data-URI + `drawImage`. |
| **`mp4-muxer` npm package (direct)** | Deprecated by its author in favor of Mediabunny. | Mediabunny (if pursuing WebCodecs path) or ffmpeg.wasm (default). |
| **`gif.js`** | Slower than gifenc (~2×) and older. But we don't need it at all — **ffmpeg can do GIF via `palettegen` + `paletteuse`** which produces better-quality GIFs than either JS library. Shell out to ffmpeg (native or wasm) for GIF too. | ffmpeg's `palettegen` + `paletteuse` two-pass. |
| **`react-color`** | 140 KB, 11 transitive deps, no tree-shaking, maintenance slowed post-2021. | react-colorful (2.8 KB, zero deps). |
| **Redux** (without specific need) | Overkill. Store-per-slice pattern, thunks, middlewares — all carrying weight for features we won't use. | Zustand. |
| **jQuery / any legacy DOM lib** | No benefit in a React 19 codebase. | React refs + native DOM APIs. |
| **Lottie runtime** | Different animation format. Out of scope for v1. | Document as a future roadmap item. |
| **CSS-in-JS runtime libs (Emotion, styled-components)** | Runtime cost, worse with React 19 streaming, pointless next to Tailwind v4. | Tailwind v4. |

## Stack Patterns by Variant

**If we deploy to Cloudflare Pages / Netlify / Vercel (recommended):**
- Set `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` via `_headers` / `netlify.toml` / `vercel.json`.
- Load `@ffmpeg/core-mt` for 2-4× encode speed.
- Ship all core files from same origin (`public/ffmpeg/`).

**If we deploy to GitHub Pages (secondary mirror only):**
- Cannot set headers.
- Option A: load `@ffmpeg/core` (single-threaded) — works, slower encode.
- Option B: use `coi-serviceworker` — works but reloads page on first visit, flag this in a user-facing notice.
- Recommend Option A + make it clear in docs that the "primary" URL is the Cloudflare one.

**If the Tauri desktop app has system ffmpeg installed (tier 1):**
- Use `Command.create('ffmpeg', args)` via `@tauri-apps/plugin-shell`.
- Stream stderr for progress bar parsing.
- Writes output file directly via plugin-fs to user-chosen path from plugin-dialog.

**If the Tauri desktop app does NOT have system ffmpeg (tier 2 in desktop):**
- Same ffmpeg.wasm path as browser. Tauri webview is cross-origin isolated so `-mt` core works.

**If both ffmpeg paths fail (tier 3):**
- Generate a downloadable SVG with color customizations baked into the `<style>` block / CSS custom property values.
- No encoding; just serialized DOM. Pure browser API.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `@ffmpeg/ffmpeg@0.12.x` | `@ffmpeg/core@0.12.x` + `@ffmpeg/util@0.12.x` | The 0.12 line is a matched set. Do not mix with 0.11.x — the API changed (class-based vs function-based). |
| `Tauri@2.10` | `@tauri-apps/plugin-shell@2.3.x`, other plugins `2.x` | Tauri v2 plugins follow their own minor versions but share the v2 major. Don't mix with v1 plugins. |
| `React@19` | `@vitejs/plugin-react@6.x` | Plugin v6+ supports React 19 compiler + features. |
| `Vite@8` | `@vitejs/plugin-react@6`, `@tailwindcss/vite@4` | Vite 8 is Rolldown-based; a few niche plugins haven't migrated. For our stack, all picks are Vite 8 compatible. |
| `Tailwind@4` | PostCSS optional (v4 has its own engine) | v4 uses `@tailwindcss/vite`, not the old PostCSS plugin. |

## Confidence Assessment

| Area | Confidence | Reason |
|------|------------|--------|
| Current versions | HIGH | Pulled from live npm registry 2026-04-20 |
| Tauri v1-vs-v2 decision | HIGH | v2 stable since Oct 2024; multiple official sources |
| ffmpeg.wasm SAB/COOP/COEP requirements | HIGH | Verified against ffmpegwasm official docs + multiple community confirmations |
| ffmpeg.wasm ST-vs-MT strategy | HIGH | `@ffmpeg/core` single-thread confirmed to not require SAB (deepwiki + github discussions) |
| Framework choice (React) | MEDIUM | Reasonable alternatives exist (Svelte, Solid); recommendation is opinion-informed-by-ecosystem, not measurably-superior |
| Hosting choice (Cloudflare Pages) | MEDIUM | Any of Cloudflare/Netlify/Vercel works identically; picked one for prescriptiveness |
| SVG rasterization via data URI + drawImage | HIGH | Web standards behavior; canvas-tainting rules for data URIs are universal |
| WebCodecs deferral to phase 2 | HIGH | Firefox mobile + Safari encoder gaps are well-documented |
| Mediabunny as future muxer | MEDIUM | New library; supersedes mp4-muxer per author; adoption trajectory strong but <1 year since rebrand |
| Color picker (react-colorful) | HIGH | Bundle-size + maintenance + features all clearly favor it over react-color |

## Roadmap Implications

Phases that will need deeper per-phase research:
- **Frame capture / SVG rasterization phase** — edge cases around `<foreignObject>`, external assets, and dynamic font loading. The happy path is well-understood; the edge cases aren't.
- **Export pipeline phase** — progress reporting, memory management (30fps × 5s × 4K = 600 raw frames at 33 MB each = 20 GB if naive), backpressure.
- **Tauri packaging + distribution phase** — code signing on macOS/Windows, notarization, auto-update (Tauri's updater plugin), installer aesthetics.

Phases with likely-standard patterns (lower research need):
- Project scaffolding (Tauri's `create-tauri-app` starter is canonical).
- Color picker integration (react-colorful is drop-in).
- State management (Zustand patterns are well-trodden).

## Sources

### HIGH confidence — official and primary
- [Tauri 2.0 Stable Release Blog](https://v2.tauri.app/blog/tauri-20/) — v2 GA date, feature set
- [Tauri 2 Shell Plugin Docs](https://v2.tauri.app/plugin/shell/) — sidecar vs system binary execution
- [Tauri 2 Embedding External Binaries](https://v2.tauri.app/develop/sidecar/) — capability configuration
- [Tauri 2 Frontend Configuration](https://v2.tauri.app/start/frontend/) — Vite+React/Svelte recommendation
- [Tauri v2 Releases](https://v2.tauri.app/release/) — latest version verification
- [ffmpeg.wasm Overview](https://ffmpegwasm.netlify.app/) — 0.12 API
- [ffmpeg.wasm FFmpeg class API](https://ffmpegwasm.netlify.app/docs/api/ffmpeg/classes/ffmpeg/) — `load`/`exec`/`writeFile`
- [ffmpeg.wasm multithreading doc (DeepWiki)](https://deepwiki.com/ffmpegwasm/ffmpeg.wasm/4.4-multi-threading) — ST vs MT core, SAB requirement
- [@ffmpeg/ffmpeg on npm](https://www.npmjs.com/package/@ffmpeg/ffmpeg) — version 0.12.15 confirmed
- [coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) — GitHub Pages workaround
- [Vite 8 release announcement](https://vite.dev/blog/announcing-vite8) — Rolldown integration, features
- [Mediabunny docs](https://mediabunny.dev/) — mp4-muxer successor
- [mp4-muxer deprecation migration guide](https://vanilagy.github.io/mp4-muxer/MIGRATION-GUIDE.html) — confirms deprecation
- [react-colorful on GitHub](https://github.com/omgovich/react-colorful) — bundle-size, API
- [Chromium Intent to Ship: SVG foreignObject / blob URL tainting](https://groups.google.com/a/chromium.org/g/blink-dev/c/JpA2vmA9XT8) — canvas-tainting rules for SVG sources

### MEDIUM confidence — community, multi-sourced
- [Cloudflare Community — COEP/COOP headers discussion](https://community.cloudflare.com/t/enable-coep-and-coop-response-headers/252256) — header config
- [GitHub Community Discussion on GH-Pages header limits](https://github.com/orgs/community/discussions/13309) — confirms GH Pages limitation
- [MDN WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API) — browser support matrix
- [State management comparisons 2026 (DEV community)](https://dev.to/jsgurujobs/state-management-in-2026-zustand-vs-jotai-vs-redux-toolkit-vs-signals-2gge)
- [ffmpeg.wasm Setup in React (Vite, 2025)](https://debugplay.com/posts/ffmpeg-react-setup/) — COOP/COEP Vite dev server config pattern
- [Cloud Four — Rasterizing SVG Animations](https://cloudfour.com/thinks/rasterizing-svg-animations/) — setCurrentTime pattern

### LOW confidence — flag for validation during implementation
- Exact memory ceiling for ffmpeg.wasm multi-threaded core (1024 MB fixed). Needs phase-level verification with our actual frame sizes.
- WebCodecs `avc1.42E01E` encoder availability in Firefox desktop 147+. Needs device-matrix testing when the WebCodecs phase lands.

---

*Stack research for: Client-side SVG-to-video animation exporter with dual deploy*
*Researched: 2026-04-20*
