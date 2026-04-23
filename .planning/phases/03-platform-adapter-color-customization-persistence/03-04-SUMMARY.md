---
phase: 03
plan: 04
subsystem: ui-components
tags: [ui, components, human-verify, react-colorful, color-customization, persistence]
dependency_graph:
  requires:
    - "03-03 (useAdapter, useRecentFiles, useCustomizationsPersistence, stores with tokens+hash)"
    - "03-02 (BrowserAdapter, applyCustomizations, extractTokens)"
    - "03-01 (PlatformAdapter interface, adapter package)"
  provides:
    - "CustomizationPanel — Customize section in right column above ExportPanel"
    - "ColorTokenRow — swatch + HexColorInput row"
    - "ColorPickerPopover — role=dialog, focus-trap, Escape, click-outside"
    - "AdvancedToggle — role=switch pill, hidden when no advanced tokens"
    - "RecentFilesList — up to 5 recent entries in DropZone empty state"
    - "DurationOverrideRow — 3-mode inline radio editor in ExportPanel"
    - "QuotaToast — amber toast on svg-exporter:quota-pruned, 6s auto-dismiss"
    - "App.tsx wired — CustomizationPanel + QuotaToast + useCustomizationsPersistence"
    - "DropZone wired — RecentFilesList in empty state"
    - "ExportPanel wired — DurationOverrideRow between Frame-rate and Filename"
  affects:
    - "Phase 4 (export UX polish will build on CustomizationPanel + DurationOverrideRow)"
tech_stack:
  added:
    - "react-colorful@5.6.1 — HexColorPicker + HexColorInput (bundled, never CDN)"
  patterns:
    - "Absolute-positioned popover with focus trap (no floating-ui dependency)"
    - "Progressive-disclosure: focusing number input auto-switches radio mode"
    - "Inline reset confirmation (no modal) per CONTEXT.md D-10"
    - "Event-driven toast: window.addEventListener('svg-exporter:quota-pruned')"
    - "Zustand selector per-field to avoid excess re-renders"
key_files:
  created:
    - packages/ui/src/components/ColorPickerPopover.tsx
    - packages/ui/src/components/ColorTokenRow.tsx
    - packages/ui/src/components/AdvancedToggle.tsx
    - packages/ui/src/components/CustomizationPanel.tsx
    - packages/ui/src/components/QuotaToast.tsx
    - packages/ui/src/components/RecentFilesList.tsx
    - packages/ui/src/components/DurationOverrideRow.tsx
  modified:
    - packages/ui/package.json (react-colorful@5.6.1 added)
    - packages/ui/src/index.ts (7 new component exports)
    - apps/web/src/App.tsx (CustomizationPanel, QuotaToast, useCustomizationsPersistence)
    - packages/ui/src/components/DropZone.tsx (RecentFilesList in empty state)
    - packages/ui/src/components/ExportPanel.tsx (DurationOverrideRow between fps and divider)
decisions:
  - "react-colorful 5.6.1 pinned in ui package.json; bundled locally (CLAUDE.md privacy: no CDN)"
  - "Popover uses manual absolute positioning (no floating-ui) per RESEARCH.md alternatives table"
  - "AdvancedToggle hidden when advancedCount === 0 — UI-SPEC assumption #3 applied"
  - "CustomizationPanel hidden entirely when project.status !== 'ready' — UI-SPEC assumption #1"
  - "DurationOverrideRow is NOT wrapped in ExportPanel's Row helper — provides its own flex container matching Row layout"
metrics:
  duration_minutes: 9
  completed_date: "2026-04-23"
  tasks_completed: 2
  files_created: 7
  files_modified: 5
---

# Phase 3 Plan 04: UI Components (Wave 4) Summary

**One-liner:** Built 7 React components (CustomizationPanel, ColorTokenRow, ColorPickerPopover, AdvancedToggle, RecentFilesList, DurationOverrideRow, QuotaToast) with react-colorful@5.6.1; wired into App.tsx, DropZone, and ExportPanel; PLAT-02 and D-17 invariants green.

## What Was Built

Wave 4 delivers the user-visible surface of Phase 3 — all the UI components that exercise the hooks, stores, and adapter wired in waves 1–3.

**Task 1 — Color customization components + App.tsx wiring (commit f6b9bf0)**

`packages/ui/package.json`:
- Added `"react-colorful": "5.6.1"` to dependencies (alphabetical; pinned exact version per CLAUDE.md privacy: bundled at build time, never loaded from CDN)

`packages/ui/src/components/ColorPickerPopover.tsx` (new):
- `role="dialog"` with `aria-label="Edit color for {tokenLabel}"`
- Focus trap via keydown listener cycling between all focusables
- Escape closes via keydown listener
- Click-outside closes via deferred `pointerdown` listener (1-tick delay prevents swatch-click from immediately closing)
- Auto-focuses close button on mount for predictable keyboard landing
- Layout: `<HexColorPicker>` above, `<HexColorInput prefixed>` + close X below

`packages/ui/src/components/ColorTokenRow.tsx` (new):
- 24×24 swatch button with `aria-haspopup="dialog"` + `aria-expanded`
- `ring-2 ring-sky-500` on swatch when popover open
- `<HexColorInput prefixed>` inline for direct hex entry
- Renders `<ColorPickerPopover>` as sibling when `isOpen`

`packages/ui/src/components/AdvancedToggle.tsx` (new):
- `role="switch"` + `aria-checked` on wrapping button
- Returns `null` when `advancedCount === 0` (UI-SPEC assumption #3)
- Pill: 24×14 `bg-gray-700` / `bg-sky-500/20` with 10×10 dot at left/right

`packages/ui/src/components/CustomizationPanel.tsx` (new):
- Returns `null` when `project.status !== 'ready'` (UI-SPEC assumption #1)
- Zero-tokens state shows copy: "No customizable colors detected"
- Populated state: heading row (Customize + count + AdvancedToggle) -> default tokens -> optional divider + advanced tokens -> reset affordance
- Reset: resting "Reset all colors" link -> inline Confirm/Cancel row (no modal, CONTEXT.md D-10)
- Confirm calls `resetAll()`, Cancel calls `setConfirmingReset(false)`

`packages/ui/src/components/QuotaToast.tsx` (new):
- `role="status"` `aria-live="polite"`
- Listens for `window` custom event `svg-exporter:quota-pruned`
- Auto-dismisses after 6000ms via `setTimeout`
- Manual X button dismisses immediately

`apps/web/src/App.tsx` (updated):
- Imports: `useCustomizationsPersistence`, `CustomizationPanel`, `QuotaToast`
- `useCustomizationsPersistence()` called once in App body
- Right column `<aside>` changed to `flex flex-col overflow-y-auto`; now holds `<CustomizationPanel />` then `<div className="flex-1"><ExportPanel /></div>`
- `<QuotaToast />` rendered at root (outside aside)

`packages/ui/src/index.ts`:
- Added: `CustomizationPanel`, `ColorTokenRow`, `ColorPickerPopover`, `AdvancedToggle`, `QuotaToast`

**Task 2 — RecentFilesList + DurationOverrideRow + host wiring (commit d63d8c2)**

`packages/ui/src/components/RecentFilesList.tsx` (new):
- Reads from `useRecentFiles()` — all storage routed through adapter (no direct localStorage)
- `visible = entries.slice(0, 5)` — returns `null` when 0 entries
- Section heading + optional "Clear all" (shown when 2+ entries)
- Entry row: `<button>` (click -> `open(hash)`), filename + 4-char short-hash, delete X (`stopPropagation`)
- `aria-label="Open {filename}"` on entry button, `aria-label="Remove {filename} from recent files"` on X

`packages/ui/src/components/DurationOverrideRow.tsx` (new):
- Returns `null` when `project.status !== 'ready'`
- Collapsed: `{finalDuration.toFixed(1)}s` chip with pencil icon + amber warning when `duration.method === 'fallback'`
- Expanded: three native radio rows (Auto / Seconds / Loops) + number inputs
  - `accent-sky-500` on radio inputs
  - Progressive-disclosure: `onFocus` on number input calls `setMode()` to switch radio
  - Loops input shows `title` tooltip: `{N} x {base}s = {total}s`
  - Done button collapses; Escape also collapses via `keydown` listener
- State lives in `useExportStore(s => s.settings.durationOverride)` — not in project store (CONTEXT.md D-21)

`packages/ui/src/components/ExportPanel.tsx` (updated):
- Added import `DurationOverrideRow`
- `<DurationOverrideRow />` inserted between Frame-rate `<Row>` and first `<div class="border-t border-gray-800 my-2">`
- No other ExportPanel changes

`packages/ui/src/components/DropZone.tsx` (updated):
- Added import `RecentFilesList`
- `<RecentFilesList />` inserted in the empty-state branch, after Open SVG button, before `{children}`

`packages/ui/src/index.ts`:
- Added: `RecentFilesList`, `DurationOverrideRow`

## Verification Results

```
pnpm --filter @svg-exporter/ui test:   18/18 PASS (3 test files)
pnpm --filter @svg-exporter/web build: SUCCESS (276.77 kB bundle, no type errors)
```

All automated acceptance criteria from the plan passed.

| Check | Result |
|-------|--------|
| react-colorful in package.json | PASS |
| Version "5.6.1" pinned | PASS |
| HexColorPicker in ColorPickerPopover | PASS |
| role="dialog" in ColorPickerPopover | PASS |
| role="switch" in AdvancedToggle | PASS |
| CustomizationPanel in App.tsx | PASS |
| useCustomizationsPersistence() in App.tsx | PASS |
| QuotaToast in App.tsx | PASS |
| RecentFilesList imported in DropZone | PASS |
| RecentFilesList rendered in DropZone | PASS |
| DurationOverrideRow imported in ExportPanel | PASS |
| DurationOverrideRow rendered in ExportPanel | PASS |
| durationOverride used in DurationOverrideRow | PASS |
| accent-sky-500 in DurationOverrideRow | PASS |
| git grep @tauri-apps packages/ui packages/core apps/web | PASS — nothing |
| git grep localStorage packages/ui/src packages/core/src apps/web/src (excl __tests__) | PASS — nothing |

## Human Verification Checkpoint

**Status: PENDING** — Task 3 is a checkpoint:human-verify. The dev server needs to be started and checks 1-9 exercised manually.

## Deviations from Plan

None — plan executed exactly as written. All 7 components match the plan's action sections verbatim. No auto-fix rules triggered.

## Known Stubs

None. All components are fully implemented with live data from the Zustand stores and adapter hooks established in waves 1-3. No hardcoded empty arrays, placeholder text, or disconnected props.

## Threat Surface Scan

No new surface beyond the plan's threat model. All 7 threats (T-03-04-01 through T-03-04-07) are addressed:

- T-03-04-01: HexColorInput validates hex format; applier receives only valid hex strings.
- T-03-04-02: useRecentFiles.open() routes through useSvgLoader.load (DOMPurify sanitization from Phase 1).
- T-03-04-06: D-17 grep-test still green (18/18 passes); PLAT-02 grep returns nothing.
- T-03-04-07: react-colorful@5.6.1 pinned; installed as pnpm dep (bundled at build, never CDN).

## UI-SPEC Assumptions Confirmed by Implementation

| Assumption | Status |
|------------|--------|
| 1. CustomizationPanel hidden when no SVG loaded | Applied |
| 2. Swatch 24x24, row min-height 44px | Applied |
| 3. AdvancedToggle hidden when advancedCount === 0 | Applied |
| 4. "advanced" secondary-tag on advanced tokens | Applied |
| 5. Popover manual-positioning (no floating-ui) | Applied |
| 6. Popover dismisses on Escape, click-outside | Applied |
| 7. Recent-files short-hash = 4 hex chars | Applied |
| 8. Clear all visible when 2+ entries | Applied |
| 11. Duration Loops tooltip shows math | Applied |
| 12. Progressive-disclosure on number input focus | Applied |
| 14. QuotaToast auto-dismiss 6 seconds | Applied |

## Self-Check: PASSED

Files exist:
- packages/ui/src/components/ColorPickerPopover.tsx — FOUND
- packages/ui/src/components/ColorTokenRow.tsx — FOUND
- packages/ui/src/components/AdvancedToggle.tsx — FOUND
- packages/ui/src/components/CustomizationPanel.tsx — FOUND
- packages/ui/src/components/QuotaToast.tsx — FOUND
- packages/ui/src/components/RecentFilesList.tsx — FOUND
- packages/ui/src/components/DurationOverrideRow.tsx — FOUND

Commits verified:
- f6b9bf0 — feat(03-04): add color customization components — FOUND
- d63d8c2 — feat(03-04): add RecentFilesList + DurationOverrideRow — FOUND
