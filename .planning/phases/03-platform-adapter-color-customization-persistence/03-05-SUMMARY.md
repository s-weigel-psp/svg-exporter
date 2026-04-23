---
phase: 03-platform-adapter-color-customization-persistence
plan: "05"
subsystem: ui
tags: [bugfix, gap-closure, color-picker, duration-input, appearance, css]
dependency_graph:
  requires: ["03-04"]
  provides: ["ColorPickerPopover viewport fix", "DurationOverrideRow spinner suppression"]
  affects: ["packages/ui", "apps/web"]
tech_stack:
  added: []
  patterns: ["Tailwind arbitrary variant for CSS pseudo-element targeting", "Firefox -moz-appearance global reset"]
key_files:
  created: []
  modified:
    - packages/ui/src/components/ColorPickerPopover.tsx
    - packages/ui/src/components/DurationOverrideRow.tsx
    - apps/web/src/index.css
decisions:
  - "Used top-full Tailwind class to anchor popover below trigger row (avoids JS positioning logic)"
  - "Used Tailwind arbitrary variants for WebKit spin-button suppression; separate CSS rule for Firefox -moz-appearance"
metrics:
  duration: "<5 minutes"
  completed_date: "2026-04-23"
---

# Phase 03 Plan 05: Gap Closure — Color Picker Clip + Input Spinner Styling Summary

**One-liner:** Adds `top-full` to ColorPickerPopover and `appearance-none` variants to DurationOverrideRow inputs, plus a Firefox `-moz-appearance` global reset in index.css.

## What Was Built

Three targeted CSS className patches closing two UAT gaps from Phase 03 testing:

1. **ColorPickerPopover viewport clip fix** — added `top-full` after `absolute` on the root div so the popover anchors to the bottom edge of its positioned ancestor (ColorTokenRow's relative wrapper) rather than the flex cross-axis center. This prevents the popover from clipping above the viewport on the topmost token row.

2. **DurationOverrideRow spinner suppression** — appended `[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none` to both number inputs (seconds at line 86, loops at line 112). Added a Firefox global reset `input[type='number'] { -moz-appearance: textfield; }` to `apps/web/src/index.css` because Firefox requires a separate CSS rule that cannot be expressed as a Tailwind utility.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Fix ColorPickerPopover viewport clip | c6efc0a | packages/ui/src/components/ColorPickerPopover.tsx |
| 2 | Suppress native spinner buttons on number inputs | c3c5d33 | packages/ui/src/components/DurationOverrideRow.tsx, apps/web/src/index.css |
| 3 | Verify build passes | (no commit — verification only) | — |

## Build Verification

Both builds passed with exit 0:
- `pnpm --filter @svg-exporter/ui build` — TypeScript check passed, no errors
- `pnpm --filter @svg-exporter/web build` — TypeScript check + Vite build passed, 1778 modules transformed

## Checkpoint: Human Verification Required

**Type:** checkpoint:human-verify (blocking)
**Status:** AWAITING HUMAN SIGN-OFF

### What to verify

Start the web dev server:
```
pnpm --filter @svg-exporter/web dev
```

Open http://localhost:5173

**Gap 1 — Color picker viewport clip:**
1. Load any animated SVG that produces multiple color token rows in the Customize panel.
2. Click the color swatch on the TOPMOST token row.
3. Confirm: the entire color picker popover (HexColorPicker wheel + hex input + close button) is visible within the viewport — nothing clips above the top of the browser window.
4. Click swatches on lower rows and confirm they also open correctly below their row.

**Gap 2 — Duration input spinners:**
1. Load any SVG so the ExportPanel appears.
2. Click the duration chip to expand DurationOverrideRow.
3. Select "Seconds" or "Loops" to enable the number inputs.
4. Confirm: no native increment/decrement arrow buttons appear on the right side of the inputs.
5. If you have Firefox available, repeat step 4 there and confirm spinners are also absent.

**Resume signal:** Type "approved" if both gaps are fixed, or describe any remaining issue.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

None — changes are purely CSS className edits with no new network endpoints, auth paths, file access patterns, or schema changes.

## Self-Check: PASSED

- [x] `packages/ui/src/components/ColorPickerPopover.tsx` — modified, `top-full` present on line 70
- [x] `packages/ui/src/components/DurationOverrideRow.tsx` — modified, `appearance-none` present on lines 86 and 112
- [x] `apps/web/src/index.css` — modified, `-moz-appearance` present on line 9
- [x] Commit c6efc0a exists (Task 1)
- [x] Commit c3c5d33 exists (Task 2)
- [x] Both builds exit 0
