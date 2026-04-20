# CLAUDE.md — SVG Animation Exporter

This file provides guidance to Claude Code (claude.ai/code) when working in this project directory.

> The parent workspace (`../CLAUDE.md`) covers workspace-level conventions. This file is specific to the SVG Animation Exporter subproject.

## Project

**SVG Animation Exporter** — a fully client-side app that loads animated SVGs, lets users customize their colors interactively, and exports the animation to shareable video formats (MP4, animated GIF). Dual-deploy: static web app + Tauri 2 desktop app. The SVG content never leaves the user's machine.

See `.planning/PROJECT.md` for full context, core value, requirements, and constraints.

## Technology Stack

- **Framework**: React 19.2.5 + TypeScript 5.2.2
- **Build**: Vite 8.0.9 with `@vitejs/plugin-react` 6.0.1
- **Desktop shell**: Tauri 2.10.x (plugins: `shell`, `dialog`, `fs`, `os`, `store`)
- **Encoding (browser)**: `@ffmpeg/ffmpeg` + `@ffmpeg/core` 0.12.x (single-threaded default; MT opportunistic when `crossOriginIsolated`)
- **Encoding (desktop Tier 1)**: System `ffmpeg` invoked via Tauri `shell` plugin
- **State**: Zustand 5.0.x
- **Color picker**: `react-colorful` 5.6.x
- **Layout**: pnpm monorepo — `apps/web`, `apps/desktop` (Tauri), `packages/{core, adapter, pipeline, ui}`
- **Hosting**: Cloudflare Pages / Netlify / Vercel (NOT GitHub Pages — needs COOP/COEP headers)

Details in `.planning/research/STACK.md` and `.planning/research/ARCHITECTURE.md`.

## Conventions

- **PlatformAdapter seam**: All native-only concerns (file dialogs, ffmpeg invocation, persistent storage, recent files) route through the `PlatformAdapter` TypeScript interface in `packages/adapter`. Browser and Tauri implementations live beside each other. **Never import `@tauri-apps/*` outside `packages/adapter`.**
- **Rasterization on main thread only**: Chrome can't render `<svg>` in `Worker` + `OffscreenCanvas`. Rasterize on main, transfer `ImageBitmap` to the encoder worker zero-copy.
- **Inline before rasterize**: External `<image href>`, external `<use>`, external `@font-face`, and fetched CSS all taint the canvas. Pre-inline every external resource before serializing to data URI.
- **SMIL seek pattern**: `svg.pauseAnimations()` → `svg.setCurrentTime(t)` → await `requestAnimationFrame` → serialize + rasterize. Skipping any step produces off-by-one frames.
- **MP4 requirements**: Always `yuv420p`, always even dimensions (`scale=trunc(iw/2)*2:trunc(ih/2)*2`), always `-movflags +faststart`.
- **Privacy-by-construction**: No third-party CDN assets at runtime. No analytics, telemetry, or error services that transmit user content. SVG bytes never leave the client.
- **Self-host ffmpeg.wasm**: Never load `@ffmpeg/core` from a CDN at runtime — privacy + CSP concerns.

## Architecture

See `.planning/research/ARCHITECTURE.md` for component boundaries, data flow, build order, and the PlatformAdapter interface sketch.

## Current Phase

See `.planning/STATE.md` for the active phase and `.planning/ROADMAP.md` for the full phase list. Run `/gsd-progress` for a status snapshot.

**Next step:** `/gsd-discuss-phase 1` (or `/gsd-plan-phase 1` to skip discussion)

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Entry points:
- `/gsd-quick` — small fixes, doc updates, ad-hoc tasks
- `/gsd-debug` — investigation and bug fixing
- `/gsd-execute-phase` — planned phase work
- `/gsd-discuss-phase <N>` — gather context before planning a phase
- `/gsd-plan-phase <N>` — create PLAN.md for a phase

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
