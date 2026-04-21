# Requirements: SVG Animation Exporter

**Defined:** 2026-04-20
**Core Value:** A user can drop an animated SVG into the app, tweak its colors, and walk away with a video file — without uploading anything to a server.

## v1 Requirements

Requirements for initial release. Each maps to a roadmap phase.

### Loading

- [ ] **LOAD-01**: User can load an SVG by dragging-and-dropping a file anywhere in the app workspace
- [ ] **LOAD-02**: User can load an SVG via a file-picker button ("Open…" dialog)
- [ ] **LOAD-03**: User can load an SVG by pasting raw markup into a textarea
- [ ] **LOAD-04**: App remembers recently loaded SVGs and exposes them in a recent-files list (localStorage in browser; Tauri native store in desktop)
- [x] **LOAD-05
**: App displays a clear error state when a file is not a valid SVG or cannot be parsed

### Preview

- [ ] **PREV-01**: Animation preview renders in the top-left of the workspace with a reasonable margin around it
- [ ] **PREV-02**: Preview is sized to respect the SVG's `viewBox` or intrinsic dimensions (aspect-preserving, fitted within its allotted area)
- [x] **PREV-03
**: Preview includes a full timeline scrubber (draggable playhead, current-time readout, total-duration readout)
- [x] **PREV-04
**: Preview includes play/pause and restart controls
- [ ] **PREV-05**: Preview updates live when the user changes a color customization (no manual refresh)
- [ ] **PREV-06**: Preview honors the user's background selection (transparent/white/custom) visually via checkerboard or solid color underlay

### Color customization — default tier

- [ ] **COLOR-01**: Customization interface is in a right-hand column alongside the preview
- [ ] **COLOR-02**: App detects all CSS custom properties (`--name: <color>`) defined in any `<style>` block inside the SVG and exposes each as an editable color token with its variable name as label
- [ ] **COLOR-03**: App detects all named CSS classes in `<style>` blocks whose rule defines a literal `fill` or `stroke` color (not `var(...)`), and exposes each as an editable token labeled by class name
- [ ] **COLOR-04**: When a class consumes a CSS custom property (e.g. `.brand { fill: var(--brand) }`), only the custom property is editable — the class itself does not appear as a separate token
- [ ] **COLOR-05**: Each editable token uses a color picker UI with hex/rgb/hsl input and a visual swatch
- [ ] **COLOR-06**: Preview updates immediately when a color is changed

### Color customization — advanced tier

- [ ] **COLOR-07**: App has an "Advanced" toggle/section that, when activated, reveals additional customizable colors
- [ ] **COLOR-08**: Advanced tier exposes inline `fill`/`stroke` attributes on elements, labeled by a stable structural path (e.g. `group2-path-3-fill`)
- [ ] **COLOR-09**: Advanced tier exposes literal hex colors inside `<style>` blocks that are NOT custom properties and NOT tied to a named class (e.g. `path { fill: #f00 }`), labeled by structural selector
- [ ] **COLOR-10**: Advanced tier is hidden by default and does not clutter the default interface

### Persistence

- [ ] **PERS-01**: Color customizations persist locally, keyed by a hash of the loaded SVG markup
- [ ] **PERS-02**: Reopening the same SVG (by content) restores previous customizations automatically
- [ ] **PERS-03**: Hash is computed over a normalized form of the SVG (whitespace / attribute-order insensitive) to avoid false-miss collisions
- [ ] **PERS-04**: User can reset customizations for the current SVG to originals with one action
- [ ] **PERS-05**: Browser deploy uses localStorage; Tauri deploy uses Tauri's native store plugin — both behind the same PlatformAdapter persistence API

### Duration detection

- [ ] **DUR-01**: App auto-detects export duration from the SMIL timeline by computing the LCM of repeat durations for animations marked `repeatCount="indefinite"`
- [ ] **DUR-02**: For finite animations, app uses the longest `dur + begin` reached
- [ ] **DUR-03**: If LCM computation exceeds a configurable time budget (e.g. 100ms) or produces an unreasonably large value (configurable cap, e.g. 60s), app falls back to longest `dur + begin` and flags this to the user
- [ ] **DUR-04**: User can override the auto-detected duration (enter explicit seconds, or loop N times)
- [ ] **DUR-05**: Duration value used for export is visible in the UI before the user commits to exporting

### Export — format and output

- [ ] **EXPO-01**: App can export the animation to MP4 (H.264) with `yuv420p` pixel format, even dimensions (round up to nearest even), and `+faststart` for progressive playback
- [ ] **EXPO-02**: App can export the animation to animated GIF via palette-generate + palette-use (ffmpeg `palettegen`/`paletteuse` pipeline)
- [ ] **EXPO-03**: Resolution can be selected from presets: Native SVG size, 720p, 1080p, 4K — all preserving the viewBox aspect ratio
- [ ] **EXPO-04**: Framerate can be selected: 30fps default; preset dropdown (24 / 30 / 60); free numeric input accepting any positive integer — all unified into one modest inline control
- [ ] **EXPO-05**: Background for the export can be selected per-export: transparent (GIF only), white, or custom color via color picker. MP4 always composites on a solid color (never transparent)
- [ ] **EXPO-06**: Output filename defaults to `{inputBasename}-{fps}_fps.{ext}` (e.g. `logo-30_fps.mp4`)
- [ ] **EXPO-07**: Filename is displayed as an inline-editable label; hovering/clicking the basename, fps, or extension segment opens the appropriate inline control for that segment
- [ ] **EXPO-08**: Changing the extension segment updates the format (and vice-versa — extension always matches format)
- [ ] **EXPO-09**: Export progress is shown to the user (percent complete, current frame, estimated time remaining)
- [ ] **EXPO-10**: User can cancel an in-progress export cleanly
- [ ] **EXPO-11**: On export failure, user sees a clear message and the app returns to a usable state (no orphaned state)
- [ ] **EXPO-12**: Filename is sanitized before export to strip path separators, reserved characters, and empty values

### Export — tiered fallback

- [ ] **TIER-01**: Tier 1 — when running in Tauri and system `ffmpeg` is detected on PATH, export shells out to the system binary
- [ ] **TIER-02**: Tier 2 — otherwise, export uses bundled `@ffmpeg/core` (single-threaded, self-hosted) running via `@ffmpeg/ffmpeg`
- [ ] **TIER-03**: Tier 2.5 — on hosts with `crossOriginIsolated === true`, opportunistically load `@ffmpeg/core-mt` for 2-4× encoding speed; degrade silently to single-threaded if unavailable
- [ ] **TIER-04**: Tier 3 — if no encoder is available (wasm load fails AND no system ffmpeg), offer "Download customized SVG" — the source SVG with current color edits baked into the markup so it re-opens with the new colors as its defaults
- [ ] **TIER-05**: App tells the user which tier is being used before they export (subtle, non-alarming UI hint)

### Rasterization pipeline

- [ ] **RAST-01**: For each frame time `t`, app calls `svg.pauseAnimations()`, then `svg.setCurrentTime(t)`, waits one `requestAnimationFrame`, serializes the SVG via `XMLSerializer`, and rasterizes via a `data:image/svg+xml` URI + `Image.decode()` + `drawImage` to canvas
- [ ] **RAST-02**: External resources that would taint the canvas (external `<image href>`, external `<use>`, external `@font-face`, fetched CSS) are either inlined before rasterization OR surfaced to the user as a warning with fallback behavior
- [ ] **RAST-03**: SharedImageBitmap (or equivalent zero-copy transfer) is used where available to pipe frames from the rasterization context to the encoder worker
- [ ] **RAST-04**: Rasterization happens on the main thread (Chrome's SVG-in-worker limitation); ffmpeg encoding happens in a Web Worker

### Platform / distribution

- [ ] **PLAT-01**: The same codebase builds both a static web app (for browser deploy) and a Tauri 2 desktop app (for installer distribution)
- [ ] **PLAT-02**: UI targets a `PlatformAdapter` TypeScript interface; the adapter is dynamically imported at runtime based on environment detection (`window.__TAURI_INTERNALS__` probe)
- [ ] **PLAT-03**: `BrowserAdapter` implementation covers file picker (`<input type="file">`), drag-drop, save (Blob + `<a download>`), recent files (localStorage), persistence (localStorage)
- [ ] **PLAT-04**: `TauriAdapter` implementation covers file picker (Tauri dialog plugin), save (Tauri fs plugin), ffmpeg detection (Rust command), ffmpeg invocation (Tauri shell plugin), recent files (Tauri store plugin)
- [ ] **PLAT-05**: Browser build produces a fully static site (no server required) that can be deployed to Cloudflare Pages, Netlify, or Vercel
- [ ] **PLAT-06**: Desktop build produces Tauri 2 installers for macOS (.dmg), Windows (.msi or .exe), and Linux (.AppImage and .deb)
- [ ] **PLAT-07**: Both builds are reproducible via documented build commands in the repo README

### Privacy & hosting

- [ ] **PRIV-01**: SVG content is never transmitted to a remote server under any circumstance
- [ ] **PRIV-02**: All JavaScript, fonts, wasm, and static assets are served from the app's own origin (no third-party CDN requests at runtime)
- [ ] **PRIV-03**: No analytics, telemetry, or error-reporting services that transmit user-generated content are integrated
- [ ] **PRIV-04**: Production browser deploy serves the required COOP/COEP headers so `SharedArrayBuffer` is available for the MT wasm upgrade path (and has a documented fallback if a host cannot)
- [ ] **PRIV-05**: A privacy-review checklist is completed before first public release (DevTools Network inspection, CSP review, asset-origin audit)

### UX essentials

- [ ] **UX-01**: App has a visible empty state on first load ("Drop an SVG here to start") with clear onboarding affordances
- [ ] **UX-02**: App has a loading state during SVG parsing, frame rasterization, and encoding
- [x] **UX-03
**: App has explicit error states with actionable messages for: invalid SVG, unsupported animation type, export failure, encoder unavailable
- [ ] **UX-04**: App handles `prefers-reduced-motion` — preview does not auto-play by default when this is set
- [ ] **UX-05**: All interactive controls are keyboard-operable; focus order follows visual order
- [ ] **UX-06**: Color contrast meets WCAG 2.1 AA for the app's own UI (exporter chrome, not the user's SVG content)
- [ ] **UX-07**: App works on desktop browsers at viewport widths >= 1024px (no mobile/tablet responsive scope in v1)

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Extended animation support

- **ANIM-01**: Support CSS-keyframes (`@keyframes`) animations in SVGs
- **ANIM-02**: Support JS-driven animations (requestAnimationFrame, GSAP, Lottie-to-SMIL)
- **ANIM-03**: Worst-case / mixed-animation handling for SVGs that combine SMIL + CSS + JS (roadmap note from user during initialization)

### Extended formats

- **FMT-01**: WebM (VP9) export with alpha channel
- **FMT-02**: APNG export
- **FMT-03**: Animated WebP export
- **FMT-04**: MOV (H.264 / ProRes) export

### Advanced color features

- **ACOL-01**: Gradient customization (fill with `<linearGradient>` / `<radialGradient>`)
- **ACOL-02**: Color-blind simulation preview mode (protanopia, deuteranopia, tritanopia)
- **ACOL-03**: Palette presets / save-and-reuse color themes across SVGs

### Extended export UX

- **XUX-01**: Batch export — upload multiple SVGs, apply customizations, export in one pass
- **XUX-02**: Export preset save/load
- **XUX-03**: Comparison mode — see before/after side-by-side

### Platform polish

- **PP-01**: Auto-updater for Tauri desktop builds
- **PP-02**: Code signing + notarization for macOS distribution
- **PP-03**: Mobile / tablet responsive layout

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Server-side processing | Core privacy constraint — SVG content must never leave the client |
| User accounts / auth | No backend; no cloud storage |
| Cloud storage / sharing | No backend; out of domain (the tool is an exporter, not a DAM) |
| Animation editing (tweens, path changes, timing edits) | This is an exporter with color customization — not an animator; out of scope per user |
| Electron as desktop wrapper | Tauri selected; ~10× smaller installers and better perf for this tool |
| Real-time collaboration | Out of domain |
| ML / AI upscaling or effects | Out of domain; would compromise privacy via model-service calls |
| GitHub Pages as primary host | Cannot set COOP/COEP response headers needed for MT-wasm upgrade |
| Bundled CDN fonts / analytics / error services | Privacy leak vectors — must self-host everything |
| Non-SVG input (PNG, JPG, Lottie JSON direct) | Scope — tool is for animated SVGs specifically; non-SVG inputs belong in a different tool |

## Traceability

Which phases cover which requirements. Populated by the roadmapper.

| Requirement | Phase | Status |
|-------------|-------|--------|
| LOAD-01 | Phase 1 | Pending |
| LOAD-02 | Phase 1 | Pending |
| LOAD-03 | Phase 1 | Pending |
| LOAD-04 | Phase 3 | Pending |
| LOAD-05 | Phase 1 | Pending |
| PREV-01 | Phase 1 | Pending |
| PREV-02 | Phase 1 | Pending |
| PREV-03 | Phase 1 | Pending |
| PREV-04 | Phase 1 | Pending |
| PREV-05 | Phase 3 | Pending |
| PREV-06 | Phase 4 | Pending |
| COLOR-01 | Phase 3 | Pending |
| COLOR-02 | Phase 3 | Pending |
| COLOR-03 | Phase 3 | Pending |
| COLOR-04 | Phase 3 | Pending |
| COLOR-05 | Phase 3 | Pending |
| COLOR-06 | Phase 3 | Pending |
| COLOR-07 | Phase 3 | Pending |
| COLOR-08 | Phase 3 | Pending |
| COLOR-09 | Phase 3 | Pending |
| COLOR-10 | Phase 3 | Pending |
| PERS-01 | Phase 3 | Pending |
| PERS-02 | Phase 3 | Pending |
| PERS-03 | Phase 3 | Pending |
| PERS-04 | Phase 3 | Pending |
| PERS-05 | Phase 3 | Pending |
| DUR-01 | Phase 1 | Pending |
| DUR-02 | Phase 1 | Pending |
| DUR-03 | Phase 1 | Pending |
| DUR-04 | Phase 3 | Pending |
| DUR-05 | Phase 1 | Pending |
| EXPO-01 | Phase 2 | Pending |
| EXPO-02 | Phase 2 | Pending |
| EXPO-03 | Phase 2 | Pending |
| EXPO-04 | Phase 2 | Pending |
| EXPO-05 | Phase 4 | Pending |
| EXPO-06 | Phase 4 | Pending |
| EXPO-07 | Phase 4 | Pending |
| EXPO-08 | Phase 4 | Pending |
| EXPO-09 | Phase 2 | Pending |
| EXPO-10 | Phase 2 | Pending |
| EXPO-11 | Phase 2 | Pending |
| EXPO-12 | Phase 4 | Pending |
| TIER-01 | Phase 5 | Pending |
| TIER-02 | Phase 2 | Pending |
| TIER-03 | Phase 2 | Pending |
| TIER-04 | Phase 4 | Pending |
| TIER-05 | Phase 4 | Pending |
| RAST-01 | Phase 1 | Pending |
| RAST-02 | Phase 1 | Pending |
| RAST-03 | Phase 1 | Pending |
| RAST-04 | Phase 1 | Pending |
| PLAT-01 | Phase 5 | Pending |
| PLAT-02 | Phase 3 | Pending |
| PLAT-03 | Phase 3 | Pending |
| PLAT-04 | Phase 5 | Pending |
| PLAT-05 | Phase 6 | Pending |
| PLAT-06 | Phase 5 | Pending |
| PLAT-07 | Phase 6 | Pending |
| PRIV-01 | Phase 6 | Pending |
| PRIV-02 | Phase 6 | Pending |
| PRIV-03 | Phase 6 | Pending |
| PRIV-04 | Phase 6 | Pending |
| PRIV-05 | Phase 6 | Pending |
| UX-01 | Phase 1 | Pending |
| UX-02 | Phase 2 | Pending |
| UX-03 | Phase 1 | Pending |
| UX-04 | Phase 4 | Pending |
| UX-05 | Phase 4 | Pending |
| UX-06 | Phase 4 | Pending |
| UX-07 | Phase 4 | Pending |

**Coverage:**
- v1 requirements: 71 total (listed)
- Mapped to phases: 71 (100%)
- Unmapped: 0

**Note:** Header previously reported 73 v1 requirements; the actual count of IDs in the list above is 71. All 71 listed requirements are mapped to phases with no duplicates and no orphans.

---
*Requirements defined: 2026-04-20*
*Last updated: 2026-04-20 after roadmap creation — traceability populated*
