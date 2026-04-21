# Roadmap: SVG Animation Exporter

## Overview

The project delivers a privacy-first, fully client-side tool that loads animated SVGs, lets users recolor them through token-aware handles (CSS custom properties and named classes), and exports to MP4 or GIF without uploading anything. The same codebase ships as a static web app (encoding via `ffmpeg.wasm`) and a Tauri 2 desktop app (preferring system `ffmpeg` when available).

The journey front-loads the two existential technical risks — SMIL `setCurrentTime` frame-accuracy and ffmpeg.wasm encoding — behind thin vertical slices so the tool is user-touchable early. Phase 1 is a tracer-bullet gate: if cross-browser rasterization of seek-able SMIL frames doesn't work, the project pivots. Phase 2 proves encoding. Phases 3 and 4 build the browser MVP to a dogfoodable, shippable state on a static host. Phase 5 adds Tauri desktop + native ffmpeg as an additive layer once the adapter interface has been battle-tested. Phase 6 is explicit pre-launch hardening including the privacy review — the product's central positioning rests on it and it is a hard launch gate.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Foundation + Rasterize-Seek Spike** - Monorepo scaffold, SVG parsing, duration detection, and a frame-accurate SMIL rasterization pipeline validated across browsers
- [ ] **Phase 2: Encoder Spike + Wasm MVP Export** - End-to-end MP4 and GIF export from the loaded SVG through a single-threaded `@ffmpeg/core` browser encoder
- [ ] **Phase 3: Platform Adapter + Color Customization + Persistence** - `BrowserAdapter`, token-aware recolor UI (default + advanced tiers), hash-keyed localStorage persistence, duration override
- [ ] **Phase 4: Export UX Surface + Tier-3 Fallback + Accessibility** - Inline-editable filename, per-export background picker, "download customized SVG" fallback, WCAG 2.1 AA pass — web MVP complete
- [ ] **Phase 5: Tauri Desktop + Tier-1 Native ffmpeg** - Tauri 2 desktop build, `TauriAdapter`, system-ffmpeg detection and invocation, signed installers for macOS/Windows/Linux
- [ ] **Phase 6: Deployment, Privacy Review, Launch Hardening** - Cloudflare Pages deploy with COOP/COEP, self-hosted assets, strict CSP, end-to-end privacy audit, reproducible build docs

## Phase Details

### Phase 1: Foundation + Rasterize-Seek Spike
**Goal**: Validate that frame-accurate SMIL rasterization works reliably across Chrome / Firefox / WebKit, and ship a monorepo with a working preview+scrubber for any dropped SVG. This is the project's existential-gate phase — if the rasterization approach doesn't hold, the scope pivots rather than continuing.
**Depends on**: Nothing (first phase)
**Requirements**: LOAD-01, LOAD-02, LOAD-03, LOAD-05, PREV-01, PREV-02, PREV-03, PREV-04, DUR-01, DUR-02, DUR-03, DUR-05, RAST-01, RAST-02, RAST-03, RAST-04, UX-01, UX-03
**Success Criteria** (what must be TRUE):
  1. User can load an SVG via drag-drop, file picker, or pasted markup, and sees it rendered in an aspect-preserving preview in the top-left with a visible timeline scrubber and play/pause/restart controls
  2. User loading an invalid or unparseable SVG sees a clear, specific error state; the empty "drop an SVG here" state is visible on first load
  3. For a compound SMIL SVG (e.g. 2s + 3s + 4s indefinite animations), the auto-detected export duration is shown in the UI and resolves to 12s; for pathological durations the app falls back safely to `longest dur + begin` within a time budget
  4. For any frame time `t`, two consecutive rasterizations produce pixel-identical canvas output on Chrome, Firefox, and Safari; SVGs referencing external images, fonts, or `<use>` targets either inline cleanly before rasterization or surface a specific warning
  5. Repository is a pnpm monorepo with `apps/web`, `packages/core`, `packages/ui` scaffolded; `core/svg-parser`, `core/duration-detector` (LCM + time-box), and `core/resource-inliner` are unit-tested in Node
**Plans**: 4 plans

Plans:
- [x] 01-01-PLAN.md — Monorepo scaffold, pnpm workspaces, Vitest config, Wave 0 test stubs, SMIL fixtures
- [x] 01-02-PLAN.md — packages/core implementation: svg-parser, duration-detector, resource-inliner, rasterize contract, worker message types
- [x] 01-03-PLAN.md — packages/ui: Zustand store, useSvgLoader, usePlayback, all React components
- [x] 01-04-PLAN.md — apps/web integration, Vite config, App shell, human verification checkpoint

### Phase 2: Encoder Spike + Wasm MVP Export
**Goal**: Prove the encoder half end-to-end. Ship single-threaded `@ffmpeg/core` browser-based MP4 and GIF export from frames produced by Phase 1's rasterization pipeline, with progress reporting, cancellation, and all the codec-correctness constraints (yuv420p, faststart, even dims, two-pass palette) baked in as non-negotiable defaults. Finalize the `Encoder` interface once both MP4 and GIF paths exist.
**Depends on**: Phase 1
**Requirements**: EXPO-01, EXPO-02, EXPO-03, EXPO-04, EXPO-09, EXPO-10, EXPO-11, TIER-02, TIER-03, UX-02
**Success Criteria** (what must be TRUE):
  1. User can click Export on a loaded SVG and receive a playable MP4 file that plays progressively in a browser (verified moov-before-mdat), plays on iOS (yuv420p), and never errors on odd-dimension viewBoxes
  2. User can click Export and receive an animated GIF generated via two-pass `palettegen`/`paletteuse` with explicit Bayer dither and alpha-threshold — no visible palette bleed or transparency halos on a checkerboard
  3. User sees live export progress (percent, current frame, estimated time remaining) and a loading state for the first-ever ffmpeg.wasm core download; the user can cancel mid-export without the app entering a broken state
  4. On a host with `crossOriginIsolated === true`, the app opportunistically loads `@ffmpeg/core-mt` for 2-4× encode speed and falls back silently to the ST core otherwise
  5. Resolution presets (native / 720p / 1080p / 4K) and framerate control (24/30/60 preset + free numeric, 30fps default) all produce correctly-sized, aspect-preserving outputs; the ffmpeg worker is terminated between exports so memory does not grow monotonically
**Plans**: 4 plans

Plans:
- [ ] 01-01-PLAN.md — Monorepo scaffold, pnpm workspaces, Vitest config, Wave 0 test stubs, SMIL fixtures
- [ ] 01-02-PLAN.md — packages/core implementation: svg-parser, duration-detector, resource-inliner, rasterize contract, worker message types
- [ ] 01-03-PLAN.md — packages/ui: Zustand store, useSvgLoader, usePlayback, all React components
- [ ] 01-04-PLAN.md — apps/web integration, Vite config, App shell, human verification checkpoint

### Phase 3: Platform Adapter + Color Customization + Persistence
**Goal**: With rasterization and encoding proven, design the `PlatformAdapter` interface against real usage (not speculation) and ship the product's single biggest differentiator: token-aware color customization. Persistence is routed through the adapter, not direct localStorage, so Tauri can swap in its native store later without touching callers.
**Depends on**: Phase 2
**Requirements**: COLOR-01, COLOR-02, COLOR-03, COLOR-04, COLOR-05, COLOR-06, COLOR-07, COLOR-08, COLOR-09, COLOR-10, PREV-05, PERS-01, PERS-02, PERS-03, PERS-04, PERS-05, PLAT-02, PLAT-03, LOAD-04, DUR-04
**Success Criteria** (what must be TRUE):
  1. On loading an SVG with `<style>` containing CSS custom properties and named class rules, the right-hand customization panel surfaces each unique CSS variable and each class-with-literal-color as a labelled editable token with a color picker; classes consuming `var(...)` do not appear as separate tokens
  2. Changing any color in the customization panel updates the preview live (no manual refresh); switching on the Advanced toggle reveals the long-tail (inline `fill`/`stroke` attrs and hardcoded hex inside `<style>`) addressed by stable structural paths
  3. Closing and reopening the same SVG (by content) restores all prior customizations automatically via hash-keyed persistence; reset-to-originals works; localStorage quota is handled gracefully with user feedback
  4. User can override the auto-detected export duration (explicit seconds or "loop N times") and the recent-files list shows prior opens; both are routed through the `PlatformAdapter` interface
  5. No component imports `@tauri-apps/*` packages directly; platform-specific code lives only in `packages/adapter` behind the runtime-selected interface
**Plans**: 4 plans

Plans:
- [ ] 01-01-PLAN.md — Monorepo scaffold, pnpm workspaces, Vitest config, Wave 0 test stubs, SMIL fixtures
- [ ] 01-02-PLAN.md — packages/core implementation: svg-parser, duration-detector, resource-inliner, rasterize contract, worker message types
- [ ] 01-03-PLAN.md — packages/ui: Zustand store, useSvgLoader, usePlayback, all React components
- [ ] 01-04-PLAN.md — apps/web integration, Vite config, App shell, human verification checkpoint
**UI hint**: yes

### Phase 4: Export UX Surface + Tier-3 Fallback + Accessibility
**Goal**: Build the export UX against real pipeline behavior rather than mock-ups. The inline-editable filename, per-export background picker, tier-3 SVG-fallback, and full WCAG 2.1 AA pass land together as the browser MVP's coherent final surface. At the end of this phase the web app is feature-complete for v1 and dogfoodable.
**Depends on**: Phase 3
**Requirements**: EXPO-05, EXPO-06, EXPO-07, EXPO-08, EXPO-12, PREV-06, TIER-04, TIER-05, UX-04, UX-05, UX-06, UX-07
**Success Criteria** (what must be TRUE):
  1. User sees the output filename as an inline-editable label (`logo-30_fps.mp4`); clicking or hovering each segment (basename / fps / extension-as-format) opens the appropriate inline control; changing the extension changes the format and vice versa; invalid characters and Windows reserved names are rejected with visible feedback
  2. User can pick an export background per-export: transparent (GIF only), white, or custom color; the preview reflects the chosen background (checkerboard for transparent, solid otherwise); MP4 always composites on a solid color
  3. When both ffmpeg paths fail, the user is offered "Download customized SVG" — a serialized SVG with color edits baked into the markup so it re-opens with the new colors as its defaults; the active encoding tier is shown in a subtle UI hint before every export
  4. The entire app (scrubber, color pickers, filename segments, export controls) is keyboard-operable with visible focus, meets WCAG 2.1 AA contrast for chrome, respects `prefers-reduced-motion` (preview does not auto-play), and works correctly at viewport widths >= 1024px
  5. Every error path (invalid SVG, unsupported animation type, export failure, encoder unavailable) surfaces an actionable message and leaves the app in a usable state
**Plans**: 4 plans

Plans:
- [ ] 01-01-PLAN.md — Monorepo scaffold, pnpm workspaces, Vitest config, Wave 0 test stubs, SMIL fixtures
- [ ] 01-02-PLAN.md — packages/core implementation: svg-parser, duration-detector, resource-inliner, rasterize contract, worker message types
- [ ] 01-03-PLAN.md — packages/ui: Zustand store, useSvgLoader, usePlayback, all React components
- [ ] 01-04-PLAN.md — apps/web integration, Vite config, App shell, human verification checkpoint
**UI hint**: yes

### Phase 5: Tauri Desktop + Tier-1 Native ffmpeg
**Goal**: Ship the Tauri 2 desktop build as an additive layer on top of the proven web app. `TauriAdapter` implements the same interface; the Rust backend adds `detect_ffmpeg` and `ffmpeg_invoke` commands; the success criterion is "signed, notarized, launches on a clean machine per platform" — not "builds locally."
**Depends on**: Phase 4
**Requirements**: PLAT-01, PLAT-04, PLAT-06, TIER-01
**Success Criteria** (what must be TRUE):
  1. The same codebase produces both a working static web build (from Phase 4) and a Tauri 2 desktop build from `apps/desktop`; at runtime the Tauri build loads `TauriAdapter` with plugin-dialog, plugin-fs, plugin-shell, plugin-store, plugin-os
  2. On a desktop with system `ffmpeg` on PATH, the app detects it, uses it for export (tier 1), and streams stderr-derived progress to the UI; when absent, the app falls back silently to the same ffmpeg.wasm path the web build uses
  3. Signed, notarized installers exist for macOS (.dmg), Windows (.msi or .exe), and Linux (.AppImage and .deb); each has been smoke-tested on a clean VM of its target OS
  4. The capability JSON scopes `shell:allow-execute` to `ffmpeg` only with `args: true`; the Linux packaging metadata declares `webkit2gtk-4.1` as a runtime dependency with per-distro package names documented in the README
**Plans**: 4 plans

Plans:
- [ ] 01-01-PLAN.md — Monorepo scaffold, pnpm workspaces, Vitest config, Wave 0 test stubs, SMIL fixtures
- [ ] 01-02-PLAN.md — packages/core implementation: svg-parser, duration-detector, resource-inliner, rasterize contract, worker message types
- [ ] 01-03-PLAN.md — packages/ui: Zustand store, useSvgLoader, usePlayback, all React components
- [ ] 01-04-PLAN.md — apps/web integration, Vite config, App shell, human verification checkpoint

### Phase 6: Deployment, Privacy Review, Launch Hardening
**Goal**: Pre-launch hardening as an explicit phase, not a scatter of TODOs. The privacy review is a hard gate because the product's entire positioning ("your SVG never leaves your machine") rests on it. Cross-host the web build to Cloudflare Pages / Netlify / Vercel with COOP/COEP, self-host every asset, and walk the "Looks Done But Isn't" checklist end-to-end.
**Depends on**: Phase 5 (or Phase 4 if shipping web-only first)
**Requirements**: PLAT-05, PLAT-07, PRIV-01, PRIV-02, PRIV-03, PRIV-04, PRIV-05
**Success Criteria** (what must be TRUE):
  1. The production web build is deployed to Cloudflare Pages (or Netlify / Vercel) with `_headers` setting `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`; `self.crossOriginIsolated === true` in production and the MT wasm upgrade path works
  2. DevTools Network inspection on first load shows zero third-party requests — no CDN fonts, no analytics, no error-reporting SDKs; all JavaScript, wasm, and font assets are served from the app's own origin; a strict CSP with no wildcards is in place on both web and Tauri builds
  3. A dedicated `/privacy` page documents the privacy posture, and a signed-off privacy-review checklist (DevTools Network audit, CSP review, asset-origin audit, no SVG content in any telemetry or error payload) is completed and archived in the repo
  4. Both web and desktop builds are reproducible via documented build commands in the README; a CI pipeline produces each artifact from a clean checkout
**Plans**: 4 plans

Plans:
- [ ] 01-01-PLAN.md — Monorepo scaffold, pnpm workspaces, Vitest config, Wave 0 test stubs, SMIL fixtures
- [ ] 01-02-PLAN.md — packages/core implementation: svg-parser, duration-detector, resource-inliner, rasterize contract, worker message types
- [ ] 01-03-PLAN.md — packages/ui: Zustand store, useSvgLoader, usePlayback, all React components
- [ ] 01-04-PLAN.md — apps/web integration, Vite config, App shell, human verification checkpoint

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation + Rasterize-Seek Spike | 0/TBD | Not started | - |
| 2. Encoder Spike + Wasm MVP Export | 0/TBD | Not started | - |
| 3. Platform Adapter + Color Customization + Persistence | 0/TBD | Not started | - |
| 4. Export UX Surface + Tier-3 Fallback + Accessibility | 0/TBD | Not started | - |
| 5. Tauri Desktop + Tier-1 Native ffmpeg | 0/TBD | Not started | - |
| 6. Deployment, Privacy Review, Launch Hardening | 0/TBD | Not started | - |

## Research Flags (for future `/gsd-plan-phase` runs)

Per research/SUMMARY.md, these phases will benefit from deeper research when planning:

- **Phase 1 (rasterize-seek):** Cross-browser frame-accuracy matrix for `setCurrentTime` + warmup-seek patterns for nested SVGs, syncbase-chained `begin`, `<foreignObject>` — verify against real SMIL fixtures before committing to the rasterization contract.
- **Phase 2 (encoder):** ffmpeg.wasm memory behavior across many exports without reload; chunked encode-to-MEMFS strategy if peak memory proves problematic; exact flag set for `palettegen`/`paletteuse` on animated inputs.
- **Phase 5 (Tauri distribution):** macOS signing + notarization workflow; Windows code-signing authority choice; Linux packaging matrix (AppImage / `.deb` / `.rpm`); Tauri updater plugin adoption.

Phases 3, 4, 6 use well-trodden patterns (hexagonal adapter, Carbon/PatternFly inline-edit, CSP boilerplate); dedicated research-phases are not expected.
