---
phase: 02-encoder-spike-wasm-mvp-export
verified: 2026-04-21T16:14:00Z
status: human_needed
score: 5/5 automated must-haves verified
overrides_applied: 0
human_verification:
  - test: "Load an animated SVG and click Export Video — verify full MP4 export round-trip"
    expected: "Loading encoder spinner → byte progress bar → frame counter → MP4 file downloads; file is playable in a browser video player with moov atom before mdat (progressive)"
    why_human: "Actual encoding round-trip requires a running browser with SharedArrayBuffer/wasm runtime; cannot be verified without a browser session"
  - test: "Switch format to GIF, click Export Video"
    expected: "Animated GIF downloads; animation plays in browser without visible color halos or palette bleed on a checkerboard background"
    why_human: "Two-pass palettegen/paletteuse GIF quality requires visual inspection in a browser"
  - test: "Click Export Video then immediately click Cancel export"
    expected: "Button shows 'Cancelling…', export stops, panel returns to idle Export Video button with no error state shown"
    why_human: "AbortController cancellation requires a live browser session to confirm clean state transition"
  - test: "Serve the app from a crossOriginIsolated host (e.g. with COOP/COEP headers) and trigger export"
    expected: "Network tab shows /ffmpeg-mt/ assets loaded instead of /ffmpeg/; no visible fallback error"
    why_human: "MT upgrade path requires a crossOriginIsolated context which cannot be simulated programmatically"
  - test: "Verify MP4 faststart: run ffprobe -v quiet -print_format json -show_format downloaded.mp4 | grep start_time"
    expected: "start_time shows 0.000000 (moov before mdat)"
    why_human: "Requires actual encoded output file from a browser session"
---

# Phase 2: Encoder Spike + Wasm MVP Export — Verification Report

**Phase Goal:** Prove the encoder half end-to-end. Ship single-threaded `@ffmpeg/core` browser-based MP4 and GIF export from frames produced by Phase 1's rasterization pipeline, with progress reporting, cancellation, and all the codec-correctness constraints (yuv420p, faststart, even dims, two-pass palette) baked in as non-negotiable defaults.
**Verified:** 2026-04-21T16:14:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can click Export on a loaded SVG and receive a playable MP4 file (yuv420p, faststart, even dims) | ? NEEDS HUMAN | Code path verified: `buildMp4Args` produces `yuv420p`, `scale=trunc(iw/2)*2`, `+faststart`; `enforceEvenDimensions` rounds odd dims up; end-to-end playback requires browser |
| 2 | User can click Export and receive an animated GIF via two-pass palettegen/paletteuse with Bayer dither and alpha-threshold | ? NEEDS HUMAN | Code path verified: `buildGifPass1Args` produces `stats_mode=diff`; `buildGifPass2Args` produces `dither=bayer:bayer_scale=5:alpha_threshold=128`; GIF quality requires browser |
| 3 | User sees live export progress (percent, current frame, ETA) and loading state for first wasm download; can cancel without broken state | ? NEEDS HUMAN | All three phases wired in code: `loading-core` with `bytesPct`, `rendering` with `framesDone/framesTotal`, `encoding` with `pct/eta`; `AbortError` resets to `idle`; cancel requires live browser session |
| 4 | On crossOriginIsolated host, app loads @ffmpeg/core-mt; falls back silently to ST | ? NEEDS HUMAN | `getCoreBasePath()` returns `/ffmpeg-mt` when `crossOriginIsolated===true`, `/ffmpeg` otherwise; both asset dirs present in public/; actual loading requires a crossOriginIsolated context |
| 5 | Resolution presets and framerate control produce correctly-sized outputs; ffmpeg worker terminated between exports | ✓ VERIFIED | `computeOutputDimensions` tested for all four presets (10 assertions GREEN); `dispose()` always calls `ffmpeg.terminate()` in try/finally; frame-rate `validateFps` guard present |

**Score:** 5/5 truths — all automated aspects verified. End-to-end browser behaviors routed to human verification (per Step 8 pattern).

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `packages/pipeline/src/encoder-interface.ts` | ExportFormat, ResolutionPreset, EncoderConfig, Encoder types | ✓ VERIFIED | Exists, substantive (22 lines), exported from index.ts |
| `packages/pipeline/src/resolution.ts` | computeOutputDimensions, enforceEvenDimensions | ✓ VERIFIED | Exists, substantive, 23 pipeline tests pass GREEN |
| `packages/pipeline/src/ffmpeg-flags.ts` | buildMp4Args, buildGifPass1Args, buildGifPass2Args, validateFps | ✓ VERIFIED | Exists, substantive, all flag tests pass GREEN |
| `packages/pipeline/src/core-loader.ts` | loadFfmpegCore, getCoreBasePath | ✓ VERIFIED | Exists, substantive, core-loader tests pass GREEN |
| `packages/pipeline/src/ffmpeg-wasm-encoder.ts` | FfmpegWasmEncoder class implementing Encoder | ✓ VERIFIED | Exists, substantive (80 lines), exported from index.ts |
| `packages/pipeline/src/recording-controller.ts` | recordAnimation async orchestrator | ✓ VERIFIED | Exists, substantive (58 lines), exported from index.ts |
| `packages/ui/src/state/export-store.ts` | ExportStatus union, useExportStore | ✓ VERIFIED | Exists, substantive, 8 store tests pass GREEN |
| `packages/ui/src/hooks/useExport.ts` | useExport with startExport() and cancel() | ✓ VERIFIED | Exists, substantive (133 lines), wired to pipeline and store |
| `packages/ui/src/components/ExportPanel.tsx` | Full export panel with all Phase 2 controls and status states | ✓ VERIFIED | Exists, substantive (307 lines), wired into App.tsx |
| `apps/web/src/App.tsx` | Right column wired to ExportPanel | ✓ VERIFIED | ExportPanel imported and rendered in aside; RightColumnStub entirely absent |
| `apps/web/public/ffmpeg/ffmpeg-core.wasm` | ST wasm core self-hosted | ✓ VERIFIED | File present: `apps/web/public/ffmpeg/ffmpeg-core.js` + `ffmpeg-core.wasm` |
| `apps/web/public/ffmpeg-mt/ffmpeg-core.worker.js` | MT wasm core + worker | ✓ VERIFIED | All three MT files present: `ffmpeg-core.js`, `ffmpeg-core.wasm`, `ffmpeg-core.worker.js` |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `recording-controller.ts` | `ffmpeg-wasm-encoder.ts` | `encoder.writeFrame(bitmap, i)` in frame loop | ✓ WIRED | Line 53: `await encoder.writeFrame(bitmap, i)` |
| `ffmpeg-wasm-encoder.ts` | `ffmpeg-flags.ts` | `buildMp4Args` / `buildGifPass1Args` / `buildGifPass2Args` in `finalize()` | ✓ WIRED | Lines 56, 61, 62 in `finalize()` |
| `core-loader.ts` | `apps/web/public/ffmpeg/` | `getCoreBasePath()` returning `/ffmpeg` or `/ffmpeg-mt` | ✓ WIRED | Lines 5-8: conditional on `crossOriginIsolated` |
| `useExport.ts` | `export-store.ts` | `useExportStore` for status dispatch and controller | ✓ WIRED | `setStatus`, `setController` called throughout `startExport` |
| `useExport.ts` | `@svg-exporter/pipeline` | `loadFfmpegCore`, `recordAnimation`, `FfmpegWasmEncoder` imports | ✓ WIRED | Lines 3-8 imports; called in `startExport` body |
| `useExport.ts` | `project-store.ts` | `useProjectStore` for svgEl, viewBox, intrinsicSize, duration | ✓ WIRED | Line 16; `project.svgEl`, `project.viewBox`, etc. used in `startExport` |
| `ExportPanel.tsx` | `useExport.ts` | `useExport()` hook for startExport and cancel | ✓ WIRED | Line 14: `const { startExport, cancel } = useExport()` |
| `ExportPanel.tsx` | `export-store.ts` | `useExportStore` for status rendering and settings | ✓ WIRED | Lines 10-12: `status`, `settings`, `updateSettings` from store |
| `apps/web/src/App.tsx` | `ExportPanel.tsx` | ExportPanel in aside element | ✓ WIRED | Line 50: `<ExportPanel />` in aside; no RightColumnStub |
| `apps/web/vite.config.ts` | `packages/pipeline/src/index.ts` | resolve.alias `@svg-exporter/pipeline` | ✓ WIRED | Alias confirmed present |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|--------------------|--------|
| `ExportPanel.tsx` `status` | `useExportStore(s => s.status)` | `setStatus()` called by `useExport.startExport()` at each phase transition | Yes — dispatches real phase transitions from live pipeline callbacks | ✓ FLOWING |
| `ExportPanel.tsx` `settings` | `useExportStore(s => s.settings)` | User input → `updateSettings()` merged into Zustand state | Yes — user-driven settings | ✓ FLOWING |
| `recording-controller.ts` frame loop | `encoder.writeFrame(bitmap, i)` | SMIL seek → rasterize → `transferToImageBitmap` | Yes — real frame rasterization from SVG DOM | ✓ FLOWING |
| `useExport.ts` encoding progress | `setStatus({ phase: 'encoding', pct, eta })` | `ffmpeg.on('progress', ...)` callback in `FfmpegWasmEncoder.init()` | Yes — real ffmpeg progress events | ✓ FLOWING |

### Behavioral Spot-Checks

Step 7b: SKIPPED (no runnable entry points — encoding pipeline requires a live browser with wasm runtime; unit tests cover pure-logic modules)

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| EXPO-01 | 02-02, 02-04 | MP4 with yuv420p, even dims, faststart | ✓ SATISFIED | `buildMp4Args` verified; `enforceEvenDimensions` tested GREEN; e2e playback needs human |
| EXPO-02 | 02-02, 02-04 | GIF via two-pass palettegen/paletteuse | ✓ SATISFIED | `buildGifPass1Args`/`buildGifPass2Args` verified; GIF quality needs human |
| EXPO-03 | 02-02 | Resolution presets preserving aspect ratio | ✓ SATISFIED | `computeOutputDimensions` 6 assertions GREEN; ExportPanel has 4-option select |
| EXPO-04 | 02-02, 02-04 | Framerate: 30fps default, 24/30/60 presets, free numeric | ✓ SATISFIED | `validateFps` tested; ExportPanel has preset select + custom input; default 30fps in store |
| EXPO-09 | 02-03, 02-04 | Progress: percent, current frame, ETA | ✓ SATISFIED | Store has `loading-core`/`rendering`/`encoding` phases; ExportPanel renders all three; wired to real pipeline callbacks |
| EXPO-10 | 02-03, 02-04 | Cancel without broken state | ✓ SATISFIED (code) | `AbortError` → `idle`; `dispose()` in finally; cancel button present; live behavior needs human |
| EXPO-11 | 02-03, 02-04 | Export failure shows message, app stays usable | ✓ SATISFIED | `role="alert"` error state with message and "Try again" link; non-abort errors dispatched to `error` phase |
| TIER-02 | 02-01, 02-02 | Tier 2: bundled @ffmpeg/core single-threaded | ✓ SATISFIED | ST core in `apps/web/public/ffmpeg/`; `getCoreBasePath()` returns `/ffmpeg` by default |
| TIER-03 | 02-01, 02-02 | Tier 2.5: @ffmpeg/core-mt when crossOriginIsolated | ✓ SATISFIED (code) | `getCoreBasePath()` returns `/ffmpeg-mt` when `crossOriginIsolated===true`; MT assets present; live upgrade needs human |
| UX-02 | 02-03, 02-04 | Loading states during parsing, rasterization, encoding | ✓ SATISFIED | WasmLoadingState with spinner + byte progress; rendering/encoding progress bar; all wired to real pipeline events |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `ExportPanel.tsx` | 183 | `{/* Stub rows (Phase 4 placeholders) */}` — two greyed-out UI rows | ℹ️ Info | Intentional, specified in plan must_haves as required Phase 4 placeholders; `aria-hidden="true"` prevents screen reader confusion |
| `ExportPanel.tsx` | 170 | HTML `placeholder="animation"` attribute | ℹ️ Info | HTML input placeholder text — not a code stub |

No blockers found. The two "stubs" are explicitly required by the Phase 2 plan must_haves ("Two greyed-out stub rows visible: 'Background — available in Phase 4' and 'Encoder tier — available in Phase 4'").

### Human Verification Required

#### 1. MP4 Export Round-Trip

**Test:** Start the dev server (`pnpm --filter @svg-exporter/web dev`). Load an animated SVG. Click "Export Video" with MP4 format.
**Expected:** Panel transitions through Loading encoder → byte progress → Frame N/M counter → ETA → file downloads. Open the downloaded file in a browser or video player — it plays back correctly. Run `ffprobe -v quiet -print_format json -show_format file.mp4 | grep start_time` and confirm `start_time` is `0.000000` (moov before mdat = faststart confirmed).
**Why human:** Encoding round-trip requires a live browser with wasm runtime and the actual output file.

#### 2. GIF Export Quality

**Test:** Switch format to GIF, click "Export Video".
**Expected:** Animated GIF downloads. Open it in a browser tab — animation plays smoothly without visible color halos, palette bleed, or hard transparency edges on a checkerboard background.
**Why human:** Palette quality (two-pass palettegen/paletteuse Bayer dither) requires visual inspection.

#### 3. Cancellation Clean State

**Test:** Click "Export Video" then immediately click "Cancel export".
**Expected:** Button changes to "Cancelling…", export halts, panel returns to idle "Export Video" button. No error state shown. No stuck state. Re-clicking Export Video starts a fresh export.
**Why human:** AbortController propagation and state machine correctness requires a live browser session.

#### 4. MT Core Upgrade Path (crossOriginIsolated)

**Test:** Serve the app with COOP/COEP headers (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`). Verify `self.crossOriginIsolated === true` in DevTools console. Trigger an export and check the Network tab.
**Expected:** Network requests go to `/ffmpeg-mt/ffmpeg-core.js`, `/ffmpeg-mt/ffmpeg-core.wasm`, and `/ffmpeg-mt/ffmpeg-core.worker.js` instead of `/ffmpeg/`.
**Why human:** crossOriginIsolated context cannot be simulated without serving with the actual headers.

#### 5. Even-Dimension Handling for Odd-Source SVGs

**Test:** Load an SVG whose viewBox or intrinsic size has an odd dimension (e.g. 801×601). Select "Native SVG size" resolution.
**Expected:** Amber warning text appears below the Resolution dropdown ("Adjusting to 802×602 for H.264 compatibility"). The exported MP4 uses the rounded-up even dimensions without error.
**Why human:** Requires an actual odd-dimension SVG and visual confirmation of the warning text.

### Gaps Summary

No structural gaps found. All five roadmap success criteria are supported by substantive, wired code:

- SC1 (MP4 export) — codec flags (`yuv420p`, `+faststart`, even dims) are baked into `buildMp4Args` and `enforceEvenDimensions`; full pipeline wired through `useExport` → `recordAnimation` → `FfmpegWasmEncoder`
- SC2 (GIF export) — two-pass palettegen/paletteuse with Bayer dither/alpha-threshold baked into `buildGifPass1Args`/`buildGifPass2Args`; full two-pass flow in `FfmpegWasmEncoder.finalize()`
- SC3 (Progress + cancel) — all five status phases in store; `AbortError` → idle reset in `useExport`; `dispose()` in finally; ExportPanel renders all states
- SC4 (MT upgrade) — `getCoreBasePath()` reads `crossOriginIsolated`; both ST and MT asset dirs present; module-level cache prevents redundant fetches
- SC5 (Resolution/fps/worker cleanup) — `computeOutputDimensions` for all four presets; `validateFps` guard; `ffmpeg.terminate()` in `dispose()` via try/finally; ExportPanel has all four resolution options and fps controls

The phase goal is structurally achieved. End-to-end behavior (actual video playback quality, MT upgrade in a live browser, cancel timing) requires human sign-off.

---

_Verified: 2026-04-21T16:14:00Z_
_Verifier: Claude (gsd-verifier)_
