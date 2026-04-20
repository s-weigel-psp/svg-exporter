# Project Research Summary

**Project:** SVG Animation Exporter
**Domain:** Client-side SVG → video exporter with token-aware color customization, dual-deploy (static web + Tauri 2 desktop)
**Researched:** 2026-04-20
**Confidence:** HIGH on stack and pitfalls; HIGH-MEDIUM on architecture and features

## Executive Summary

The SVG Animation Exporter is a privacy-first, fully client-side tool that loads animated SVGs, lets users recolor them through token-aware handles (CSS custom properties and named classes), and exports to MP4 or GIF without uploading anything. The same codebase ships as a static web app (encoding via `ffmpeg.wasm`) and a Tauri 2 desktop app (preferring system `ffmpeg` when available, falling back to wasm). The research is consistent: none of the surveyed competitors (SVGator, LottieFiles, Expressive Animator, Rive, html5animationtogif, jcubic/svg-video) sit in this exact niche — they are either cloud editors, cloud converters, or developer CLIs — so the product has real whitespace around "private, GUI, token-first recolor-and-export" positioning.

The recommended build is **React 19.2 + TypeScript 5.2 + Vite 8 + Tauri 2.10**, with **single-threaded `@ffmpeg/core` 0.12 as the default** browser encoder (opportunistically upgrading to `@ffmpeg/core-mt` when `self.crossOriginIsolated === true`). All ffmpeg.wasm assets must be self-hosted; the web build must target **Cloudflare Pages / Netlify / Vercel**, not GitHub Pages, because COOP/COEP response headers are required to unlock the multi-threaded path and to keep the asset story clean. Code lives in a pnpm monorepo with `apps/web`, `apps/desktop`, and shared `packages/{core,adapter,pipeline,ui}`, with a runtime-detected `PlatformAdapter` as the hexagonal seam between host-agnostic logic and platform I/O.

The top risks are concrete and all well-documented: (1) SMIL `setCurrentTime()` is not natively frame-accurate — the rasterization phase must `pauseAnimations()`, force a layout read, and wait one `rAF` per seek; (2) the COOP/COEP hosting landmine silently breaks or slows the web deploy if mishandled; (3) canvas tainting from external `<image>`, `<use>`, or `@font-face` references in the SVG breaks `getImageData()` — an inline-everything preprocessor is mandatory before rasterization; (4) H.264 requires even dimensions plus `yuv420p` plus `-movflags +faststart`, all of which are easy to miss and all of which fail in user-visible ways; (5) Tauri 2 sidecar/shell invocation requires three things configured correctly (`externalBin` + target-triple binary name + capability JSON) or production builds reject the execution. Each of these has a known right answer and each must be baked into its phase's acceptance criteria, not treated as a polish item.

## Key Findings

### Recommended Stack

A conservative, ecosystem-aligned React stack. The one non-obvious but load-bearing choice is shipping the **single-threaded ffmpeg.wasm core by default** — it works on any static host, doesn't need `SharedArrayBuffer`, and avoids the COOP/COEP tax for users who happen to land on the ST path. The MT core is loaded opportunistically when the page is already cross-origin isolated. Self-host all core assets (`public/ffmpeg/`); do not load from unpkg/jsDelivr at runtime.

**Core technologies:**
- **React 19.2.5** — best ecosystem alignment for Tauri + ffmpeg.wasm + react-colorful; React 18 idioms carry forward.
- **TypeScript 5.2.2** — non-negotiable for the `PlatformAdapter` interface pattern.
- **Vite 8.0.9 + @vitejs/plugin-react 6.0.1** — Tauri's official frontend recommendation; Rolldown-based build for speed.
- **Tauri 2.10.1** — **v2 only**, not v1. v1 is maintenance-mode. v2 brings the capability/permission system we rely on and the `shell`/`dialog`/`fs`/`os`/`store`/`process` plugins we need.
- **@ffmpeg/ffmpeg 0.12.15 + @ffmpeg/util 0.12.2 + @ffmpeg/core 0.12.10** — ST core default; MT core opportunistic.
- **Zustand 5.0.12** — per-slice stores (project, customizations, export).
- **react-colorful 5.6.1** — 2.8 KB vs react-color's 140 KB; zero deps.
- **Tailwind CSS 4.2.2** (with `@tailwindcss/vite`).
- **Cloudflare Pages** (or Netlify / Vercel) — **NOT GitHub Pages**, which cannot set COOP/COEP headers.
- **pnpm workspaces** — monorepo layout: `apps/web` + `apps/desktop` + `packages/{core,adapter,pipeline,ui}`.

### Expected Features

The v1 feature set is already well-defined by PROJECT.md and confirmed table-stakes/differentiator-valid by the competitive scan. The design discipline point from features research is the key takeaway: the product's identity depends on **saying no** to cloud, accounts, batch, editing, and ML theater — all of which would poll well but all of which competitors already ship.

**Must have (table stakes — every competitor ships these):**
- Drag-drop + file-picker + paste-markup input paths.
- Live preview with play/pause and timeline scrubber.
- MP4 (H.264) and animated GIF export.
- Resolution presets (native / 720p / 1080p / 4K, aspect-locked from viewBox).
- Frame-rate control (24/30/60 presets + free numeric, 30fps default).
- Background picker per export (transparent for GIF only; solid color for MP4).
- Output filename control.
- Empty / loading / error states.
- WCAG 2.1 AA keyboard and screen-reader support.

**Should have (differentiators — real whitespace in the surveyed market):**
- **Token-aware color customization** — CSS custom properties and named classes surfaced as first-class editable handles; advanced mode for inline fills/strokes/hex via structural paths. No surveyed competitor does this.
- **LCM-based auto duration detection** for compound SMIL animations (2s + 3s + 4s → 12s), with time-boxed fallback to `longest dur + begin`. jcubic/svg-video does single-animation base loop; no tool does compound LCM.
- **Inline-editable filename** — each segment (basename / fps / extension-as-format) is individually clickable. Design-system validated, novel in this domain.
- **Tier-3 "download customized SVG" fallback** — when both native and wasm encoding fail, serialize the DOM with baked colors and hand the user a usable asset. Trivial to implement, genuinely unique.
- **100% client-side / privacy by construction** — SVGator, LottieFiles, html5animationtogif all upload. This niche is unclaimed.
- **Dual deploy (web + Tauri) from one codebase** via `PlatformAdapter`.
- **localStorage persistence keyed by SVG content hash** — no accounts, re-opening restores edits.

**Defer (v2+):**
- CSS-keyframes, JS/GSAP/rAF, and Lottie animation support — explicitly deferred in PROJECT.md because only SMIL is deterministically seekable. Flagged as a later phase.
- WebM / APNG / animated WebP export.
- Recent-files list (low, defer behind MVP).
- Gradient customization, color-blind preview, export preset save/load.
- Batch processing (explicit anti-feature — breaks the one-file UX model).
- CLI companion.

### Architecture Approach

A hexagonal layout with runtime-detected platform adapters. Dependencies point inward: `packages/ui` and `packages/pipeline` depend on `packages/core` (pure logic) and call through the `PlatformAdapter` interface in `packages/adapter`, which has two implementations (`BrowserAdapter`, `TauriAdapter`). Two thin app entries (`apps/web`, `apps/desktop`) compose the shared packages; `apps/desktop` adds a minimal Rust backend (`src-tauri/`) for `detect_ffmpeg` and `ffmpeg_invoke` commands. The encoder is a strategy interface (`ffmpeg-native` / `ffmpeg-wasm` / `svg-fallback`) selected at export time based on adapter capability probe. Frames flow through an async-generator pipeline so backpressure is automatic and memory stays bounded (raw frames are never buffered in a list — 1080p60 × 10s = ~1.8 GB).

**Major components:**
1. **`packages/core`** — pure, DOM-free TS library: SVG parsing, token extraction, customization applier, LCM duration detector, filename builder. Unit-testable in Node.
2. **`packages/adapter`** — `PlatformAdapter` interface + `BrowserAdapter` (File System Access, localStorage, ffmpeg.wasm) + `TauriAdapter` (plugin-dialog, plugin-fs, plugin-shell, plugin-store, Rust IPC). Runtime-selected via a `__TAURI_INTERNALS__` probe with dynamic `import()` so `@tauri-apps/*` tree-shakes out of the web bundle.
3. **`packages/pipeline`** — orchestrates record → rasterize → encode → save. Owns timing, progress, `AbortSignal`-based cancellation. Encoder strategies plug in behind a single interface.
4. **`packages/ui`** — React components, hooks, Zustand stores (`project-store`, `customization-store`, `export-store`), Tailwind styling.
5. **`apps/web`** — Vite entry, `BrowserAdapter` default, `public/ffmpeg-core/` self-hosted assets, `_headers` file setting COOP/COEP.
6. **`apps/desktop`** — Tauri 2 project wrapping the same UI, `TauriAdapter` default, `src-tauri/` Rust backend, capability JSON, CSP.

**Key patterns:**
- **Hexagonal / Ports-and-Adapters** — one `PlatformAdapter` interface, two leaf implementations.
- **Encoder Strategy** — `ffmpeg-native | ffmpeg-wasm | svg-fallback` behind a common `Encoder` interface; tier selection via `adapter.detectFfmpeg()` + user format.
- **Unidirectional Recording Pipeline** — async-generator frame flow; `AbortSignal` cancellation; `Transferable` (`ImageBitmap`) across worker boundaries (zero-copy).
- **Runtime adapter selection** — dynamic `import()` so the web bundle never loads `@tauri-apps/*`.
- **SVG rasterization on the main thread** — `setCurrentTime` + `pauseAnimations` + data-URI `<img>` + `drawImage`. Chrome does not reliably rasterize SVG in a worker; this is a hard constraint, not a preference.

### Critical Pitfalls

Each has a known right answer; each must be baked into its phase's acceptance criteria.

1. **SMIL `setCurrentTime()` is not frame-accurate by default.** Always `pauseAnimations()` before seeking, force a synchronous layout read (`getBoundingClientRect()`) to flush the SMIL queue, then wait one `requestAnimationFrame` before rasterizing. Nested `<svg>` need recursive seeking; syncbase-chained animations need a warmup-seek pass. This is the single most likely source of "preview looks right, export is broken" reports. [Rasterization phase]
2. **COOP/COEP + SharedArrayBuffer is a hosting landmine.** Default the browser build to single-threaded `@ffmpeg/core` so it works on any host. Detect `self.crossOriginIsolated` at runtime and only then load `@ffmpeg/core-mt`. Deploy to Cloudflare Pages / Netlify / Vercel (all can set response headers); avoid GitHub Pages as primary. Self-host every asset to avoid CORP tangles. [Deployment + browser-ffmpeg phases]
3. **Canvas tainting from external SVG resources.** An inline-everything preprocessor before rasterization is mandatory: rewrite `<image href="http://...">`, `<use href="other.svg#...">`, and `@font-face src: url(...)` to inline data URIs. Serialize the mutated SVG as a `data:image/svg+xml;base64,...` URI — never blob URLs (Safari taints). Wrap `getImageData` in try/catch and surface a specific error. [Rasterization phase]
4. **H.264 rejects odd dimensions; MP4 without `+faststart` is unplayable in browsers; iOS needs `yuv420p`.** Round output dimensions to even values; always pass `-pix_fmt yuv420p` and `-movflags +faststart` on every MP4 codepath (system AND wasm); add `scale=trunc(iw/2)*2:trunc(ih/2)*2` as defense in depth. Validate dimensions before rendering frame 1, not after the encode fails. [MP4 export phase]
5. **Tauri 2 sidecar/shell invocation is a three-layer config.** The `externalBin` entry must match a binary named `<name>-<target-triple>`; the capability JSON must include `shell:allow-execute` scoped with `sidecar: true` and `args: true`; macOS needs signing and notarization from day one (unsigned sidecars trip Gatekeeper in production even though dev works). "Works in `tauri dev`" is not a green light — smoke-test packaged builds on clean VMs per platform. [Tauri phase]

Additional high-value pitfalls flagged:
- **ffmpeg.wasm memory leaks across exports** — terminate the worker between jobs; cap `resolution × fps × duration` in the UI.
- **LCM duration blowup on pathological SMIL** — time-box on an integer millisecond grid; hard-cap at 60s; fallback to `longest dur + begin`.
- **localStorage quota** — store only hash + customizations, never SVG bodies; LRU-evict recent-files entries.
- **GIF transparency halos** — two-pass `palettegen stats_mode=diff` → `paletteuse dither=bayer:bayer_scale=5` + `alpha_threshold=128`; matte against solid background *before* rasterization when user picks one.
- **webkit2gtk-4.1 on Linux** — declared as a Tauri 2 runtime dependency; document per-distro package names.
- **Privacy leaks from third-party CDN assets** — self-host fonts, ffmpeg core, icons; no third-party analytics or error-reporting SDKs; strict CSP.

## Implications for Roadmap

### Recommended Phase Ordering

The two research docs proposed complementary orderings: ARCHITECTURE prioritized de-risking the hardest primitives (rasterize-seek → encode → adapter+shell → UI → fallback), while FEATURES prioritized progressive user-visible value (foundation/preview → customization → export MVP → tiered fallback → polish). The reconciliation below front-loads the risky primitives but wraps each one in a shippable vertical slice so the tool is user-touchable early.

#### Phase 1: Foundation + Rasterize-Seek Spike
**Rationale:** Steps 1.3 and 2.2 of the architecture's build order are the two "does this fundamentally work?" gates. Rasterize-seek is the deeper unknown — if Chrome/Firefox/WebKit can't reliably produce frame-accurate SMIL rasters, the entire project pivots. Scaffolding the monorepo at the same time lets everything downstream land in its permanent home.
**Delivers:** Monorepo with `packages/{core,ui}` and `apps/web`; `core/svg-parser` + `core/duration-detector` (LCM + time-box) with unit tests; a standalone rasterization test page that loads a SMIL SVG, scrubs via `setCurrentTime`, and produces pixel-identical frames across two consecutive renders at the same `t`.
**Addresses:** File loading (drop/pick/paste), live preview, scrubber, LCM duration detection.
**Avoids:** Pitfall 5 (SMIL `setCurrentTime` non-determinism), Pitfall 4 (LCM blowup), Pitfall 3 (canvas tainting — inline preprocessor built here).

#### Phase 2: Encoder Spike + MVP Export (wasm tier only)
**Rationale:** Once rasterization is proven, prove the encoder half. Single-threaded `@ffmpeg/core` first — it works on any host and lets us ship a usable web tool before Tauri exists. Finalizing the `Encoder` interface after real usage (not before) is the point of doing this as a spike.
**Delivers:** `packages/pipeline` with `Encoder` interface + `ffmpeg-wasm` implementation; end-to-end MP4 and GIF export from a loaded SVG through wasm; MP4 encode uses `yuv420p` + `+faststart` + even-dimension guard; GIF uses two-pass palette with bayer dither.
**Uses:** `@ffmpeg/ffmpeg@0.12.15`, `@ffmpeg/core@0.12.10` (single-threaded, self-hosted).
**Implements:** Encoder Strategy pattern; Unidirectional Recording Pipeline with `AbortSignal`.
**Avoids:** Pitfall 2 (COOP/COEP — pick ST core default), Pitfall 4 (H.264 constraints), Pitfall 6 (wasm memory — terminate worker between jobs), Pitfall 7 (GIF halos), Pitfall 8 (faststart).

#### Phase 3: PlatformAdapter + Color Customization UI
**Rationale:** At this point the pipeline works end-to-end in a browser. Now build the adapter interface (informed by what the pipeline actually needed, not speculation) and the color-customization surface — which is the product's single biggest differentiator and the most UX-design-intensive feature.
**Delivers:** `packages/adapter` with interface + `BrowserAdapter`; `core/token-extractor` + `core/customization-applier`; `packages/ui` with `DropZone`, `Preview`, `CustomizationPanel` (default mode for CSS vars + named classes, advanced mode with structural paths), Zustand stores, localStorage persistence keyed by SVG hash via adapter.
**Addresses:** Token-aware color customization (the differentiator), hash-keyed persistence, drag-drop and picker paths.
**Avoids:** Pitfall 11 (localStorage quota — store hash + customizations only), Pitfall 14 (color-token false-positives — stay strict to CSS vars + named classes in default mode).

#### Phase 4: Export UX Surface + Tier-3 Fallback
**Rationale:** With wasm export and customization working, the export UX can be designed against real behavior rather than mock-ups. The inline-editable filename, resolution/fps/background controls, tier-3 fallback, and live validation all land together as a coherent surface.
**Delivers:** `ExportPanel` with inline-editable filename (live validation, Windows reserved names blocked, cross-platform invalid-char handling), resolution presets (aspect-locked), fps control, per-export background picker; `svg-fallback` encoder (tier 3 — DOM serialize with baked colors); progress reporting and cancel button; empty/loading/error states; first a11y pass.
**Addresses:** Inline-editable filename, background picker per export, tiered fallback (tier 2 wasm + tier 3 SVG-baked), WCAG 2.1 AA baseline.
**Avoids:** Pitfall 13 (filename validation), Pitfall 16 (prefers-reduced-motion), UX pitfalls around silent tier fallback and progress feedback.

**At this point: the web app is feature-complete for v1 and could ship as a static site on Cloudflare Pages.**

#### Phase 5: Tauri Desktop Build + Tier-1 Native ffmpeg
**Rationale:** Deferring Tauri until here means the adapter interface has been battle-tested against real usage, and the product is de-risked even if Tauri packaging hits unexpected snags. The Tauri phase's success criterion is "signed, notarized, launches on a clean machine per platform" — not "builds locally."
**Delivers:** `apps/desktop` Tauri 2 project; `TauriAdapter` with plugin-dialog / plugin-fs / plugin-shell / plugin-store / plugin-os; Rust commands for `detect_ffmpeg` and `ffmpeg_invoke` (streaming stderr for progress); capability JSON scoped to `ffmpeg`; signed + notarized installers for macOS / Windows / Linux; CSP configured; `webkit2gtk-4.1` dependency declared in packaging metadata.
**Uses:** `@tauri-apps/api@2.10.1`, plugins at matched 2.x versions.
**Implements:** Tier-1 native ffmpeg path; `ffmpeg-native` encoder.
**Avoids:** Pitfall 9 (capability mis-scoping — three-layer config), Pitfall 10 (webkit2gtk mismatch).

#### Phase 6: Deployment, Polish, Privacy Review
**Rationale:** Pre-launch hardening as an explicit phase, not a scatter of TODOs. The privacy review is a hard gate because the product's entire positioning rests on it.
**Delivers:** Cloudflare Pages (or Netlify / Vercel) deploy with `_headers` setting COOP/COEP; self-hosted all assets (no third-party CDN requests at runtime); strict CSP on both web and Tauri builds; no third-party analytics / error-reporting; dedicated `/privacy` page; full a11y audit; rendered-frame export preview (parity check); "Looks Done But Isn't" checklist from PITFALLS.md walked end to end.
**Avoids:** Pitfall 1 (COOP/COEP), Pitfall 15 (preview/export parity), Pitfall 17 (third-party privacy leaks).

### Phase Ordering Rationale

- **De-risks the hardest primitives first.** Rasterize-seek (Phase 1) and encode (Phase 2) are the two existential technical questions; finding a problem here in month 1 is cheap, in month 3 it's a pivot.
- **Ships user-visible value early.** Phase 3 already has drag-drop + preview + color customization; Phase 4 finishes the web MVP; Tauri is additive on top. The tool is dogfoodable from Phase 3 onward, not just at the end.
- **Finalizes the adapter interface after real usage.** Phase 3 designs the interface against Phase 2's observed needs, avoiding the biggest hexagonal-architecture mistake (defining the ports before you know what the adapters need).
- **Respects the pitfalls' phase-mapping.** Every phase has a pre-identified set of pitfalls to prevent up front rather than patch later.
- **Web-first, Tauri-additive.** The browser build is forced to work end-to-end before Tauri is introduced, because (a) it's the riskier of the two and (b) it's what most users will touch first.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1 (rasterize-seek):** Cross-browser frame-accuracy matrix for `setCurrentTime` + the warmup-seek pattern. The happy path is well-understood; edge cases (nested SVGs, syncbase-chained `begin`, `<foreignObject>`) need verification with real SMIL fixtures before committing to the rasterization contract.
- **Phase 2 (encoder):** ffmpeg.wasm memory behavior across many exports without reload; chunked encode-to-MEMFS strategy if peak memory proves problematic; exact flag set for GIF palette generation on animated inputs (`stats_mode`, `alpha_threshold`, dither choice).
- **Phase 5 (Tauri distribution):** macOS signing + notarization workflow; Windows code-signing (cert authority choice); Linux packaging matrix (AppImage vs `.deb` vs `.rpm`); auto-update strategy (Tauri updater plugin).

Phases with well-trodden patterns (skip dedicated research-phase):
- **Phase 3 (adapter + color UI):** react-colorful is drop-in; Zustand slice-per-concern is canonical; hexagonal adapter pattern is mature; localStorage hash-keyed persistence is a standard idiom. Design decisions are UX-sized, not research-sized.
- **Phase 4 (export UX surface):** Inline-edit is documented in Carbon and PatternFly; filename validation rules are well-known; tier-3 SVG serialization is trivial. Mostly execution.
- **Phase 6 (deployment, polish):** Cloudflare Pages + `_headers` is boilerplate; CSP construction is routine. Checklist-driven.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Versions verified on live npm; Tauri v2 stable since Oct 2024; ffmpeg.wasm ST/MT trade-off verified against multiple sources. React-vs-Svelte recommendation is opinion-informed, not measurably superior. |
| Features | HIGH | Competitive scan direct from vendor docs (SVGator, LottieFiles, Expressive Animator, Rive, html5animationtogif, jcubic/svg-video). Inline-editable-filename pattern has design-system precedent but no domain precedent — genuine whitespace. |
| Architecture | HIGH on structure / MEDIUM on CSP specifics | Tauri v2 project structure is official; SVG-in-worker Chrome limitation is well-documented; CSP for Tauri is explicit in their docs but ffmpeg.wasm-inside-Tauri CSP specifics are less-trodden and worth a smoke test. |
| Pitfalls | HIGH | Every critical pitfall cross-referenced to primary sources (ffmpeg.wasm issues, Chromium intents-to-ship, Mozilla bugzilla, Tauri issues, W3C specs). |

**Overall confidence:** HIGH. The four research docs are substantively consistent; the remaining variance is shape (phase ordering emphasis), not substance.

### Gaps to Address

- **Frame-accuracy test matrix on real browsers.** The warmup-seek pattern is documented but needs a hands-on verification against Chrome / Firefox / Safari + Tauri's webkit2gtk on Linux during Phase 1.
- **Peak memory behavior in ffmpeg.wasm across chained exports.** Known issue with "monotonic growth" is documented; exact chunking threshold to stay under the 2 GB cap needs measurement in Phase 2 on representative 1080p/4K inputs.
- **Color-token detection heuristic tuning.** PROJECT.md's strict rule (CSS vars + named classes only) is the correct v1 default; how much advanced-mode structural-path detail to surface is a UX question that only dogfooding in Phase 3 will answer.
- **macOS / Windows signing workflow.** Required for a distributable desktop build; costs and timelines need to be identified before Phase 5 starts.
- **WebCodecs path in Phase 2+.** Flagged in STACK.md as a phase-2 optimization using Mediabunny; browser support matrix (especially Firefox mobile, Safari H.264 encoder) needs re-verification at the time we consider adopting it.

## Sources

### Primary (HIGH confidence)

**Platform and framework:**
- Tauri 2.0 Stable Release Blog — https://v2.tauri.app/blog/tauri-20/
- Tauri v2 Project Structure — https://v2.tauri.app/start/project-structure/
- Tauri v2 Vite Integration — https://v2.tauri.app/start/frontend/vite/
- Tauri v2 Shell / Dialog / Store / Sidecar / Capabilities / CSP plugin docs — https://v2.tauri.app/plugin/shell/, /plugin/dialog/, /plugin/store/, /develop/sidecar/, /reference/acl/capability/, /security/csp/
- Vite 8 release announcement — https://vite.dev/blog/announcing-vite8

**Encoding:**
- ffmpeg.wasm official — https://ffmpegwasm.netlify.app/
- ffmpeg.wasm FFmpeg class API — https://ffmpegwasm.netlify.app/docs/api/ffmpeg/classes/ffmpeg/
- ffmpeg.wasm multi-threading (DeepWiki) — https://deepwiki.com/ffmpegwasm/ffmpeg.wasm/4.4-multi-threading
- `@ffmpeg/ffmpeg` npm — https://www.npmjs.com/package/@ffmpeg/ffmpeg
- H264 Encoding Guidelines (ASWF) — https://academysoftwarefoundation.github.io/EncodingGuidelines/Encodeh264.html
- High-quality GIF with FFmpeg (ubitux) — https://blog.pkh.me/p/21-high-quality-gif-with-ffmpeg.html

**SMIL / rasterization:**
- MDN SVG Animation with SMIL — https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_animation_with_SMIL
- CSS-Tricks — Guide to SVG Animations (SMIL) — https://css-tricks.com/guide-svg-animations-smil/
- Mozilla SMIL Timing Model wiki — https://wiki.mozilla.org/SMIL:Timing_Model
- Rasterizing SVG Animations (Cloud Four) — https://cloudfour.com/thinks/rasterizing-svg-animations/
- Chromium Intent to Ship: SVG foreignObject + blob URL canvas tainting — https://groups.google.com/a/chromium.org/g/blink-dev/c/JpA2vmA9XT8
- MDN: CORS-enabled images and canvas — https://developer.mozilla.org/en-US/docs/Web/HTML/How_to/CORS_enabled_image

**Competitors (direct vendor docs):**
- SVGator — https://www.svgator.com/svg-to-video, /help/export-and-file-formats/video-export-settings
- LottieFiles — https://lottiefiles.com/lottie-creator
- Expressive Animator — https://expressive.app/expressive-animator/docs/v1/export/video/
- Rive — https://rive.app/docs/editor/exporting/exporting-for-video-and-static-design
- jcubic/svg-video — https://github.com/jcubic/svg-video

**Design patterns:**
- Carbon Design System Export Pattern — https://carbondesignsystem.com/community/patterns/export-pattern/
- PatternFly Inline Edit — https://www.patternfly.org/components/inline-edit/design-guidelines/

**Pitfalls:**
- ffmpeg.wasm issues #106, #494, #200, #876 (SAB, memory leak, OOM, 4GB) — github.com/ffmpegwasm/ffmpeg.wasm
- Tauri capability / permission docs — v2.tauri.app/security/permissions/, /reference/acl/capability/
- Tauri sidecar ffmpeg dyld discussion #9029 — github.com/orgs/tauri-apps/discussions/9029
- WCAG 2.3.1 Three Flashes — https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
- Windows Naming Files, Paths, and Namespaces — learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file

### Secondary (MEDIUM confidence)

- Cloudflare COEP/COOP community discussion — https://community.cloudflare.com/t/enable-coep-and-coop-response-headers/252256
- GitHub Community Discussion on GH-Pages header limits — https://github.com/orgs/community/discussions/13309
- ffmpeg.wasm Setup in React (Vite, 2025) — https://debugplay.com/posts/ffmpeg-react-setup/
- OffscreenCanvas pain points (dumbmatter.com) — SVG-in-worker Chrome limitation
- Tauri monorepo integration discussion — github.com/orgs/tauri-apps/discussions/7368
- MDN WebCodecs API — browser support matrix

### Tertiary (LOW confidence — flag for validation at implementation)

- Exact ffmpeg.wasm MT memory ceiling (1 GiB fixed? 2 GB fixed?) — needs Phase-2 measurement with representative frames.
- WebCodecs `avc1.42E01E` encoder availability in Firefox 147+ desktop — verify on a real device matrix when Phase-2+ WebCodecs path is considered.
- Mediabunny adoption trajectory (MP4 muxing successor to mp4-muxer) — stable but <1 year since rebrand; re-assess before adopting.

### Source detail in sibling docs

For the full source list including all tertiary references, see the individual research files:
- `.planning/research/STACK.md` — Stack detail, installation, version compatibility
- `.planning/research/FEATURES.md` — Competitor matrix, accessibility, design discipline
- `.planning/research/ARCHITECTURE.md` — Full component diagram, project structure, worker boundaries
- `.planning/research/PITFALLS.md` — All 17 pitfalls with warning signs, recovery costs, phase mapping, and the "Looks Done But Isn't" checklist

---
*Research completed: 2026-04-20*
*Ready for roadmap: yes*
