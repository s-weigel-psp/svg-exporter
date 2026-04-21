# Phase 2: Encoder Spike + Wasm MVP Export - Context

**Gathered:** 2026-04-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Prove the encoder half end-to-end. Ship single-threaded `@ffmpeg/core` browser-based MP4 and GIF export from frames produced by Phase 1's rasterization pipeline. Includes progress reporting, cancellation, resolution/fps controls, and a real export panel structure that Phase 4 will complete with polished UX.

**In scope:** ffmpeg.wasm integration (Tier 2), encoder Web Worker, raster→encode pipeline wire-up, export panel (format/res/fps/progress/cancel), MT upgrade path when `crossOriginIsolated`, `packages/pipeline` population, Encoder interface finalization.

**Out of scope:** System ffmpeg invocation (Phase 5/Tier 1), background picker (Phase 4/EXPO-05), inline-editable filename segments (Phase 4/EXPO-07/EXPO-08), filename sanitization (Phase 4/EXPO-12), tier hint UI (Phase 4/TIER-05), tier-3 SVG fallback (Phase 4/TIER-04).

</domain>

<decisions>
## Implementation Decisions

### Export Panel Structure

- **D-01:** Build the real export panel in Phase 2 — same component tree Phase 4 will complete. Not a throwaway MVP, not full Phase 4 scope.

- **D-02:** **Functional in Phase 2:** format toggle (MP4 / GIF), resolution preset selector (native / 720p / 1080p / 4K), framerate control (30fps default, 24/30/60 preset + free numeric), progress display (percent, current frame, ETA), cancel button, plain-text filename input (basename only — the editable segment UI is Phase 4).

- **D-03:** **Stubbed for Phase 4:** background picker (EXPO-05) and tier hint (TIER-05) appear as greyed-out placeholder rows in the panel, labeled "Background — coming in Phase 4" / "Encoder tier — coming in Phase 4". Visible stubs, not hidden comment markers.

- **D-04:** The right column transitions from Phase 1's "No SVG loaded" placeholder to the export panel when an SVG is loaded. No redesign required in Phase 4 — Phase 4 fills in the stub sections.

### ffmpeg.wasm Loading

- **D-05:** Load `@ffmpeg/core` lazily — only when the user clicks Export for the first time. Zero cost on page load. Consistent with the single-threaded core's key property (no COOP/COEP requirement).

- **D-06:** On first Export click, show a loading state in the export panel with a real byte-progress bar ("Loading encoder — first time only") implemented via `ReadableStream` fetch streaming. The `@ffmpeg/util` `toBlobURL` helper fetches the core as a same-origin blob — wrap that fetch in a streaming reader to track bytes / total. Once loaded (cached by browser for subsequent sessions), this state is never shown again.

- **D-07:** After the core finishes loading, seamlessly transition to the real export progress display (percent, current frame, ETA). Same progress bar area, different content.

### Worker Lifecycle

- **D-08 (Claude's discretion):** The ffmpeg worker must be terminated between exports per success criterion 5. Approach: create a new `FFmpeg` instance and Web Worker per export, terminate after the output is read. This is the safest memory-clean approach given `ffmpeg.wasm`'s MEMFS accumulation behavior.

### packages/pipeline Structure

- **D-09 (Claude's discretion):** Populate `packages/pipeline` as the home for the `Encoder` interface and its wasm implementation. The interface is finalized at the end of Phase 2 once both MP4 and GIF paths are working. `packages/ui` consumes `packages/pipeline` but does not contain encoder logic. `packages/core` stays focused on SVG/rasterization primitives.

### Codec Correctness (Non-negotiable)

- **D-10:** All constraints are hard requirements, not defaults: `yuv420p` pixel format, even dimensions via `scale=trunc(iw/2)*2:trunc(ih/2)*2`, `-movflags +faststart` for all MP4 output. GIF uses two-pass `palettegen`/`paletteuse` with explicit Bayer dither. Validate dimensions before rendering a single frame (fail fast, not after all frames are rasterized).

### MT Upgrade Path (TIER-03)

- **D-11 (Claude's discretion):** Check `self.crossOriginIsolated` at export time. If true, attempt to load `@ffmpeg/core-mt` first; fall back silently to the ST core if the MT load fails. Log which path was taken to the console. No user-visible tier hint in Phase 2 (that's Phase 4).

### Claude's Discretion

- Worker lifecycle: create/destroy per export (see D-08)
- `packages/pipeline` Encoder interface design (see D-09)
- MT upgrade path detection implementation (see D-11)
- Error boundary / error state design for export failures (EXPO-11)
- Exact approach for reading ffmpeg stderr progress into percent/frame/ETA

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project context
- `.planning/PROJECT.md` — Core value, constraints, all key decisions (privacy-by-construction, SMIL-only, tiered export)
- `.planning/REQUIREMENTS.md` — Phase 2 requirements: EXPO-01, EXPO-02, EXPO-03, EXPO-04, EXPO-09, EXPO-10, EXPO-11, TIER-02, TIER-03, UX-02

### Prior phase context
- `.planning/phases/01-foundation-rasterize-seek-spike/01-CONTEXT.md` — D-13/D-14 (worker boundary contract, Phase 2 wires it up), D-12 (main-thread rasterize contract)

### Research
- `.planning/research/STACK.md` — Exact library versions: `@ffmpeg/ffmpeg` 0.12.15, `@ffmpeg/core` 0.12.10, `@ffmpeg/core-mt` 0.12.10, `@ffmpeg/util` 0.12.2. Mediabunny 1.40.1 noted as optional future WebCodecs muxer (not in Phase 2).
- `.planning/research/PITFALLS.md` — **Critical:** Pitfall 2 (odd dimensions + yuv420p), Pitfall 1 (COOP/COEP and MT wasm)
- `.planning/research/ARCHITECTURE.md` — Worker boundary, PlatformAdapter interface sketch, build order

### Roadmap
- `.planning/ROADMAP.md` — Phase 2 success criteria (5 items), research flags for Phase 2 (memory behavior, chunked MEMFS strategy)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/core/src/raster-worker-message.ts` — `RasterWorkerRequest` / `RasterWorkerResponse` interfaces. Phase 2 wires the actual worker using these types.
- `packages/ui/src/state/project-store.ts` — `useProjectStore` with `ProjectState` union. The `ready` state has `svgEl`, `viewBox`, `intrinsicSize`, `duration` — all inputs Phase 2 needs for the rasterization loop.
- `packages/ui/src/hooks/usePlayback.ts` — `seekTo(t)` and `pause()` already implemented. Phase 2's rasterization loop calls `svg.pauseAnimations()` + `svg.setCurrentTime(t)` directly (same pattern, but in a capture loop not a live preview loop).
- `packages/ui/src/components/RightColumnStub.tsx` — The Phase 2 export panel replaces this stub.

### Established Patterns
- State management: Zustand (`create`) for global state; React hooks for component-local state
- TypeScript strict mode throughout
- `packages/core` is pure TS tested in Node; avoid browser globals there
- Component files in `packages/ui/src/components/`, hooks in `packages/ui/src/hooks/`

### Integration Points
- `packages/pipeline` (empty stub) → will be populated in Phase 2 with Encoder interface + wasm impl
- `apps/web` → imports from `packages/ui` which imports from `packages/core` and (after Phase 2) `packages/pipeline`
- The raster loop lives in a new hook (`useExport`?) in `packages/ui` that orchestrates: main-thread rasterize → postMessage ImageBitmap → encoder worker → receive output → trigger download

</code_context>

<specifics>
## Specific Ideas

- The byte-progress streaming for wasm load: fetch the core wasm/js files manually with `fetch()`, read the `Content-Length` header, pipe through a `ReadableStream` reader accumulating bytes, compute `(bytesReceived / total) * 100`. Then pass the assembled blob to `toBlobURL`. This gives a real 0→100% progress bar for the ~30MB download.
- The per-export worker lifecycle: `const ffmpeg = new FFmpeg(); await ffmpeg.load({ coreURL, wasmURL }); /* encode */ await ffmpeg.terminate();` — each export is self-contained with no shared MEMFS state between runs.
- Validate even dimensions immediately after the user picks a resolution preset or the SVG loads, not after all frames are rasterized. Show an inline warning if native resolution is odd ("Adjusting to {w+1}×{h+1} for H.264 compatibility").

</specifics>

<deferred>
## Deferred Ideas

- Background picker (EXPO-05) — Phase 4
- Inline-editable filename segments (EXPO-07/EXPO-08) — Phase 4
- Filename sanitization (EXPO-12) — Phase 4
- Tier hint UI (TIER-05) — Phase 4
- Tier-3 SVG-with-baked-colors fallback (TIER-04) — Phase 4
- System ffmpeg detection and invocation (TIER-01) — Phase 5
- WebCodecs MP4 path via Mediabunny — future optimization, not v1

</deferred>

---

*Phase: 02-encoder-spike-wasm-mvp-export*
*Context gathered: 2026-04-21*
