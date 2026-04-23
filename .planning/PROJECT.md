# SVG Animation Exporter

## What This Is

A fully client-side app that loads animated SVGs, lets users customize their colors interactively, and exports the animation to shareable video formats (MP4, animated GIF). The same codebase deploys two ways: a public web app (runs in any browser via `ffmpeg.wasm`) and a Tauri desktop app (can use system `ffmpeg` when installed for faster, higher-quality export). The SVG content never leaves the user's machine.

## Core Value

A user can drop an animated SVG into the app, tweak its colors, and walk away with a video file — without uploading anything to a server.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

**Input & file handling (Phase 1)**
- [x] User can load an SVG via drag-and-drop anywhere in the app — Validated in Phase 01
- [x] User can load an SVG via a file picker button — Validated in Phase 01
- [x] User can paste raw SVG markup into a textarea — Validated in Phase 01

**Preview (Phase 1)**
- [x] Animation preview renders with aspect-preserving sizing — Validated in Phase 01
- [x] Preview has a full timeline scrubber + play/pause — Validated in Phase 01

**Export — duration detection (Phase 1)**
- [x] Compute duration via LCM of indefinite-repeat SMIL durations — Validated in Phase 01
- [x] Timeout fallback to longest dur+begin — Validated in Phase 01

**Rasterization (Phase 1 — Existential Gate)**
- [x] Frame-accurate SMIL seek: pauseAnimations → setCurrentTime → rAF → rasterize — Validated in Phase 01 (Chrome confirmed; Firefox/Safari pending human cross-browser test)

**Color customization (Phase 3)**
- [x] Default tier: CSS custom properties and named CSS classes extracted as editable tokens — Validated in Phase 03
- [x] Advanced tier: inline attrs and hardcoded hex addressed by structural paths — Validated in Phase 03
- [x] var-consumer dedup: class consuming a CSS var exposes only the var — Validated in Phase 03
- [x] Live preview reflects color customizations — Validated in Phase 03
- [x] Advanced toggle shows/hides based on whether advanced tokens exist — Validated in Phase 03

**Persistence (Phase 3)**
- [x] Customizations persist to localStorage keyed by SVG content hash — Validated in Phase 03
- [x] Reopening same SVG restores edits — Validated in Phase 03
- [x] Quota handling: LRU prune + retry on QuotaExceededError — Validated in Phase 03
- [x] Reset confirmation flow clears customizations — Validated in Phase 03

**Export — duration override (Phase 3)**
- [x] User can override auto-detected duration (loop N times, force N seconds) — Validated in Phase 03

**Platform adapter (Phase 3)**
- [x] PlatformAdapter interface in packages/adapter; BrowserAdapter implemented — Validated in Phase 03
- [x] No @tauri-apps imports outside packages/adapter — Validated in Phase 03
- [x] Recent files list via adapter — Validated in Phase 03

**Export — animated video (Phase 3 fix)**
- [x] All SMIL animation attributes preserved through DOMPurify (values, keyTimes, etc.) — Validated in Phase 03
- [x] begin-offset serialization: each frame serialized with begin shifted by -t so img.decode() captures correct frame — Validated in Phase 03

### Active

<!-- Current scope. Building toward these. All hypotheses until shipped. -->

**Input & file handling**
- [ ] User can load an SVG via drag-and-drop anywhere in the app
- [ ] User can load an SVG via a file picker button
- [ ] User can paste raw SVG markup into a textarea
- [ ] App shows a recent-files list (localStorage in browser; native history in Tauri)

**Preview**
- [ ] Animation preview renders top-left of the workspace with reasonable margin
- [ ] Preview is sized to respect the SVG's `viewBox` or intrinsic dimensions (aspect-preserving)
- [ ] Preview has a full timeline scrubber + play/pause (video-editor feel)
- [ ] Preview reflects current color customizations live

**Color customization**
- [ ] Right column hosts the customization interface and export controls
- [ ] Default customizable colors = anything referenced by a **unique human-named handle**:
  - CSS custom properties (e.g. `--brand: #ff3366`)
  - Named CSS classes defined in `<style>` (e.g. `.accent { fill: ... }`)
- [ ] If a class consumes a custom property (`.brand { fill: var(--brand) }`), only the variable is editable — not the class ruleset
- [ ] Advanced mode reveals the rest: inline `fill`/`stroke` attrs, hardcoded hex inside `<style>`, addressed by structural paths (e.g. `nth-path-fill`, `groupN-nth-rect-stroke`)
- [ ] Color customizations persist to localStorage, keyed by a hash of the SVG markup; reopening the same file restores edits

**Export — duration detection**
- [ ] Compute export duration by scanning the SMIL timeline and taking the **LCM of repeat durations** for animations marked `repeatCount="indefinite"` (e.g. 2s + 3s + 4s → 12s)
- [ ] If LCM calculation exceeds a time budget (pathological durations, floats), fall back to longest `dur + begin`
- [ ] User can override auto-detected duration (loop N times, force N seconds)

**Export — format and output**
- [ ] MP4 (H.264) export
- [ ] Animated GIF export
- [ ] Background picker per export: transparent (GIF only), white, or custom color. MP4 always composites on a solid color.
- [ ] Resolution presets: native SVG size, 720p, 1080p, 4K — always preserving viewBox aspect ratio
- [ ] Framerate control: 30fps default, preset dropdown (24/30/60), and free numeric input, all in one modest input
- [ ] Output filename defaulting to `{inputBasename}-{fps}_fps.{ext}` (e.g. `logo-30_fps.mp4`)
- [ ] Filename is displayed as an inline-editable label: hovering/clicking each meaningful part (basename / fps / extension-as-format) opens its control inline

**Export — tool tier fallback**
- [ ] Tier 1 (Tauri + system ffmpeg detected): shell out to native ffmpeg
- [ ] Tier 2 (anywhere): use bundled `ffmpeg.wasm`
- [ ] Tier 3 (wasm failed / unavailable): offer "download customized SVG" — the source SVG with current color edits baked in, so it re-opens with the new colors as its defaults

**Platform / distribution**
- [ ] One codebase builds a web app and a Tauri desktop app
- [ ] UI targets a `PlatformAdapter` interface; runtime detection chooses the right adapter (browser vs Tauri IPC)
- [ ] Web build is a static site (no server; SVG never uploaded)
- [ ] Desktop build is a Tauri installer

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- **CSS-keyframes and JS-driven (GSAP/rAF/Lottie) animations in v1** — SMIL is deterministic (seekable) so the recording pipeline is much simpler; broader animation-type support is on the roadmap as a later phase per user request ("Support worst-case / different kinds of animations")
- **Batch processing multiple SVGs in one pass** — the UX (single preview, single editable filename) is built around one file at a time
- **Animation editing** (changing timings, tweens, paths) — this is an exporter with color customization, not an editor
- **Server-side processing** — core privacy constraint; SVG content must never be uploaded
- **User accounts, auth, cloud storage** — no backend, full stop
- **WebM, APNG, animated WebP** — not selected for v1; can be added later if demand emerges
- **Electron** — Tauri was chosen for smaller bundle and better performance

## Context

**Part of a broader experiment.** This directory is one of several test projects under the user's `code/vibe/` workspace, each exploring vibe-coding potential for the team. Each subproject is independent with its own stack.

**Animation landscape.** Animated SVGs in the wild are a mix of SMIL, CSS keyframes, and JS-driven libraries (GSAP, rAF loops, Lottie-SMIL). v1 scopes to SMIL because it's the only format where we can programmatically seek (`svg.setCurrentTime(t)`) and rasterize clean frames deterministically. CSS/JS support is on the roadmap.

**Recording pipeline intuition.** For SMIL, the core loop is: compute duration → for each frame time, set `currentTime`, rasterize to canvas via data URI or hidden iframe → encode frames → ffmpeg (native or wasm) → file. Color customizations are applied by mutating the DOM `<style>` block / CSS custom properties before rasterization.

**Platform abstraction matters.** Since the same code runs in two environments, the team needs discipline about keeping native-only features behind the adapter. Any direct `window`/`document` assumptions should hold, but anything file-system, ffmpeg-invoke, or native-dialog-shaped must route through the adapter.

**Public-facing polish.** This is a public web app, not a personal script. That means: real error handling, accessible UI, sensible defaults, and graceful degradation when `ffmpeg.wasm` fails to load or an SVG is malformed.

## Constraints

- **Privacy**: SVG content never leaves the client — no server upload, no telemetry on SVG bodies. Drives the fully-client-side architecture.
- **Tech stack — platform**: Must run in any modern browser (pure static site) AND as a Tauri desktop app, from one codebase. Drives the `PlatformAdapter` pattern.
- **Tech stack — encoding**: `ffmpeg.wasm` for browser fallback (~30MB, lazy-load). System `ffmpeg` via Tauri IPC when available.
- **Compatibility**: v1 handles SMIL animations only. Non-SMIL SVGs should load and be color-customizable, but video export will be degraded or unavailable until later phases.
- **Performance — duration detection**: LCM computation must time-box (floating durations or many indefinite-repeat animations can blow up); fallback path is mandatory.
- **Performance — browser memory**: Frame-by-frame rasterization of large SVGs can balloon memory; need a sane upper limit on resolution × fps × duration.
- **UX polish**: Public-facing, so error states, empty states, and accessibility are first-class, not afterthoughts.

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Dual-deploy (web + Tauri) from one codebase via PlatformAdapter | User wants both a public browser app and a native app with system-ffmpeg access; adapter pattern is the standard way to reconcile | — Pending |
| Tauri over Electron for the desktop wrapper | ~10MB vs ~100MB installers, better perf, fits a small tool well | — Pending |
| SMIL-only animation support in v1 | Only format with deterministic seeking; enables clean frame-by-frame capture. Broader support deferred to later phase | — Pending |
| Tiered export fallback: system ffmpeg → ffmpeg.wasm → SVG-with-baked-colors | Gives best quality where tools exist, graceful degradation elsewhere, never leaves user empty-handed | — Pending |
| Customization handle = unique named identifier (CSS var or class name), not ruleset or literal value | Matches how SVG authors already think about themeable tokens; `var(--x)` users want the var editable, not the class | — Pending |
| Duration = LCM of indefinite-repeat SMIL durations, with timeout fallback | Matches user intuition of "one clean loop" for compound animations while staying robust to pathological inputs | — Pending |
| Inline-editable filename as the export control surface | Single consolidated UI pattern rather than a form with four fields; shows exactly what you'll get | — Pending |
| localStorage-based customization persistence keyed by SVG content hash | Lets users reopen work without accounts or a backend | — Pending |
| MP4 + GIF only for v1 export formats | Covers the two most universal distribution targets; WebM/APNG can follow | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-04-23 after Phase 03 completion*
