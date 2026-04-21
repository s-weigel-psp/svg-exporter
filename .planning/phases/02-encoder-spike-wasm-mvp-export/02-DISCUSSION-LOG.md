# Phase 2: Encoder Spike + Wasm MVP Export - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-21
**Phase:** 02 - Encoder Spike + Wasm MVP Export
**Areas discussed:** Export panel scope, ffmpeg.wasm loading moment

---

## Export panel scope

| Option | Description | Selected |
|--------|-------------|----------|
| Functional panel | Working right-column panel: format, res, fps, progress, cancel. No polish. | |
| Minimal trigger only | Two hardcoded buttons (Export MP4/GIF) with fixed settings. | |
| Start the real panel | Build the export panel structure that Phase 4 will complete. | ✓ |

**User's choice:** Start the real panel

---

| Option | Description | Selected |
|--------|-------------|----------|
| Pipeline controls live, UX polish stubs | Format/res/fps/progress/cancel live; background picker, tier hint, filename editor stubbed. | |
| Everything functional except filename | All controls functional including background picker. Plain text filename only. | ✓ |

**User's choice:** Everything functional except filename (clarified in follow-up: background picker/tier hint stay Phase 4)

---

| Option | Description | Selected |
|--------|-------------|----------|
| Stub — keep Phase 4 scope in Phase 4 | Background picker and tier hint are visible stubs only. | ✓ |
| Pull into Phase 2 | Ship background picker and tier hint in Phase 2. | |

**User's choice:** Keep Phase 4 scope in Phase 4

---

| Option | Description | Selected |
|--------|-------------|----------|
| Visible stubs | Greyed-out placeholder rows labeled "Filename (Phase 4)", "Background (Phase 4)". | ✓ |
| Hidden stubs | Comment markers only, nothing visible in UI. | |

**User's choice:** Visible stubs

---

## ffmpeg.wasm loading moment

| Option | Description | Selected |
|--------|-------------|----------|
| Lazy — on Export click | Load only when user clicks Export. Show loading screen first time. | ✓ |
| Opportunistic — after SVG loads | Start fetching in background once SVG is loaded. | |
| Eager — on app init | Fetch on app startup. | |

**User's choice:** Lazy — on Export click

---

| Option | Description | Selected |
|--------|-------------|----------|
| Progress bar + message | Progress bar with "Loading encoder (first time only)..." | ✓ |
| Spinner + message | Spinner with same message, no byte-level progress. | |
| Disable Export button while loading | Spinner inside button only. | |

**User's choice:** Progress bar + message

---

| Option | Description | Selected |
|--------|-------------|----------|
| Indeterminate bar | Animated pulse bar + message. No extra plumbing. | |
| Real byte progress | Stream fetch with ReadableStream to show bytes downloaded. | ✓ |

**User's choice:** Real byte progress via ReadableStream streaming

---

## Claude's Discretion

- Worker lifecycle (create/destroy per export)
- `packages/pipeline` Encoder interface design
- MT upgrade path detection implementation
- Error state design for export failures (EXPO-11)
- ffmpeg stderr → percent/frame/ETA parsing

## Deferred Ideas

- Background picker → Phase 4
- Inline-editable filename segments → Phase 4
- System ffmpeg → Phase 5
- WebCodecs/Mediabunny path → future optimization
