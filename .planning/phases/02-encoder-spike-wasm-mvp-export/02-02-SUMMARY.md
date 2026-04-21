---
phase: 02-encoder-spike-wasm-mvp-export
plan: "02"
subsystem: pipeline
tags: [ffmpeg-wasm, pipeline, tdd, encoding, resolution, gif, mp4]
dependency_graph:
  requires:
    - packages/pipeline workspace package with @ffmpeg/ffmpeg@0.12.15 (02-01)
    - Wave 0 failing test stubs (02-01)
  provides:
    - encoder-interface.ts type contracts (ExportFormat, ResolutionPreset, EncoderConfig, Encoder)
    - resolution.ts pure math (computeOutputDimensions, enforceEvenDimensions, estimatePeakMemoryMb)
    - ffmpeg-flags.ts pure flag builders (buildMp4Args, buildGifPass1Args, buildGifPass2Args, validateFps)
    - core-loader.ts (getCoreBasePath, loadFfmpegCore with streaming fetch + module-level cache)
    - FfmpegWasmEncoder class implementing Encoder interface
    - recordAnimation async orchestrator with SMIL seek loop
    - All 23 pipeline unit tests passing GREEN
  affects:
    - packages/pipeline
    - Plans 03 and 04 (consume these exports)
tech_stack:
  added: []
  patterns:
    - TDD GREEN phase: Wave 0 failing tests turned GREEN by implementing modules
    - Two-pass GIF encoding (palettegen + paletteuse) via separate FFmpeg exec calls sharing MEMFS
    - Streaming fetch with byte-progress for large wasm assets
    - Module-level cache for loaded ffmpeg core URLs (one-per-session)
    - SMIL seek sequence: pauseAnimations -> setCurrentTime -> rAF -> serialize -> rasterize
key_files:
  created:
    - packages/pipeline/src/encoder-interface.ts
    - packages/pipeline/src/resolution.ts
    - packages/pipeline/src/ffmpeg-flags.ts
    - packages/pipeline/src/core-loader.ts
    - packages/pipeline/src/ffmpeg-wasm-encoder.ts
    - packages/pipeline/src/recording-controller.ts
  modified:
    - packages/pipeline/src/index.ts
decisions:
  - "FfmpegWasmEncoder.dispose() uses try/finally to guarantee ffmpeg.terminate() even on error — prevents MEMFS leaks"
  - "recordAnimation checks signal.throwIfAborted() at loop head before rAF await — ensures cancel is responsive without requiring rAF scheduling"
  - "Two-pass GIF uses separate exec() calls rather than a filter_complex graph — simpler and palette.png persists in MEMFS between calls"
  - "estimatePeakMemoryMb uses uncompressed byte count (w*h*4*frames) as conservative upper bound — PNG compression ratio varies too much to rely on"
metrics:
  duration: "2m"
  completed_date: "2026-04-21"
  tasks_completed: 2
  tasks_total: 2
requirements_satisfied:
  - EXPO-01
  - EXPO-02
  - EXPO-03
  - EXPO-04
  - EXPO-09
  - EXPO-10
  - TIER-02
  - TIER-03
---

# Phase 02 Plan 02: Pipeline Module Implementation Summary

**One-liner:** Implemented all six @svg-exporter/pipeline modules — type contracts, resolution math, ffmpeg flag builders, core loader with streaming fetch, FfmpegWasmEncoder (ffmpeg.wasm 0.12 class API), and SMIL-seek recordAnimation orchestrator — turning all 23 Wave 0 pipeline tests GREEN.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Implement encoder-interface.ts, resolution.ts, ffmpeg-flags.ts (pure modules, tests to GREEN) | 6c7be92 | encoder-interface.ts, resolution.ts, ffmpeg-flags.ts, index.ts |
| 2 | Implement core-loader.ts, FfmpegWasmEncoder, and RecordingController | 2135c34 | core-loader.ts, ffmpeg-wasm-encoder.ts, recording-controller.ts |

## What Was Built

### encoder-interface.ts
Pure TypeScript type file — no runtime code:
- `ExportFormat` union: `'mp4' | 'gif'`
- `ResolutionPreset` union: `'native' | '720p' | '1080p' | '4k'`
- `ExportPhase` union: `'rendering' | 'encoding'`
- `EncoderConfig` interface with format, fps, resolution, viewBox, intrinsicSize, coreURLs, onProgress, signal
- `Encoder` interface with init/writeFrame/finalize/dispose

### resolution.ts
Pure math functions:
- `enforceEvenDimensions(w, h)` — rounds up to nearest even (ceil(n/2)*2)
- `computeOutputDimensions(viewBox, intrinsicSize, preset)` — preserves aspect ratio for all four presets, falls back 800×600
- `estimatePeakMemoryMb(w, h, fps, duration)` — conservative uncompressed frame byte count

### ffmpeg-flags.ts
Pure string array builders for ffmpeg CLI args:
- `buildMp4Args` — libx264, yuv420p, scale=trunc(iw/2)*2:trunc(ih/2)*2, -movflags +faststart
- `buildGifPass1Args` — palettegen=stats_mode=diff
- `buildGifPass2Args` — paletteuse=dither=bayer:bayer_scale=5:alpha_threshold=128
- `validateFps` — positive integer check

### core-loader.ts
- `getCoreBasePath()` — returns `/ffmpeg-mt` when `crossOriginIsolated` is true, `/ffmpeg` otherwise
- `loadFfmpegCore(onProgress, signal)` — streaming fetch of JS + WASM + optional worker files, byte-progress callback, module-level cache

### FfmpegWasmEncoder (ffmpeg-wasm-encoder.ts)
Full `Encoder` interface implementation using ffmpeg.wasm 0.12 class API:
- `init()` — creates FFmpeg instance, registers progress listener before load(), returns output dims
- `writeFrame()` — converts ImageBitmap to PNG via OffscreenCanvas, writes frame_NNNNN.png to MEMFS
- `finalize()` — runs MP4 or two-pass GIF exec, reads output file; abort listener terminates encoder on signal
- `dispose()` — try/finally guarantees `ffmpeg.terminate()` and clears all state

### recordAnimation (recording-controller.ts)
SMIL seek orchestration loop:
- Fail-fast MEMFS memory check (800 MB ceiling) before any frames rendered
- `signal.throwIfAborted()` at head of every iteration
- SMIL seek sequence: `pauseAnimations` → `setCurrentTime(t)` → `requestAnimationFrame` → XMLSerializer → data URI → `Image.decode()` → OffscreenCanvas → `transferToImageBitmap()`
- Calls `encoder.writeFrame(bitmap, i)` and `onRenderProgress(i+1, totalFrames)` per frame

## Deviations from Plan

None — plan executed exactly as written.

## Verification Results

| Check | Result |
|-------|--------|
| pnpm --filter @svg-exporter/pipeline test (all 23) | PASS GREEN |
| pnpm --filter @svg-exporter/pipeline build (tsc --noEmit) | PASS — no errors |
| grep throwIfAborted recording-controller.ts | PASS |
| grep terminate ffmpeg-wasm-encoder.ts | PASS (dispose + finalize abort handler) |
| grep stats_mode=diff ffmpeg-flags.ts | PASS |
| grep alpha_threshold=128 ffmpeg-flags.ts | PASS |

## TDD Gate Compliance

This plan completes the GREEN phase for Wave 0 pipeline tests written in Plan 01.

- RED gate: `a64a8df` (from Plan 01 — test(02-01): write Wave 0 failing test stubs)
- GREEN gate: `6c7be92` + `2135c34` (feat(02-02): implement modules)

Tests by file:
- `resolution.test.ts` — 10 assertions (enforceEvenDimensions x4, computeOutputDimensions x6)
- `encoder-flags.test.ts` — 11 assertions (buildMp4Args x4, buildGifPass1Args x1, buildGifPass2Args x2, validateFps x4)
- `core-loader.test.ts` — 2 assertions (getCoreBasePath ST/MT)

Total: 23 tests, all GREEN.

## Known Stubs

None. All implemented functions have full runtime logic.

## Threat Flags

No new threat surface beyond what is documented in the plan's threat model. T-02-02-03 (MEMFS overflow DoS) is mitigated by `estimatePeakMemoryMb` check in `recordAnimation`. T-02-02-04 (fps validation) is mitigated by `validateFps` in ffmpeg-flags.ts.

## Self-Check: PASSED

Files confirmed present:
- packages/pipeline/src/encoder-interface.ts: FOUND
- packages/pipeline/src/resolution.ts: FOUND
- packages/pipeline/src/ffmpeg-flags.ts: FOUND
- packages/pipeline/src/core-loader.ts: FOUND
- packages/pipeline/src/ffmpeg-wasm-encoder.ts: FOUND
- packages/pipeline/src/recording-controller.ts: FOUND
- packages/pipeline/src/index.ts: FOUND (updated)

Commits confirmed:
- 6c7be92: FOUND
- 2135c34: FOUND
