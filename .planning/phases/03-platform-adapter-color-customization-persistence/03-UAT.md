---
status: diagnosed
phase: 03-platform-adapter-color-customization-persistence
source: 03-01-SUMMARY.md, 03-02-SUMMARY.md, 03-03-SUMMARY.md, 03-04-SUMMARY.md
started: 2026-04-23T00:00:00Z
updated: 2026-04-23T00:00:00Z
---

## Current Test

[testing complete]

## Tests

### 1. CustomizationPanel appears on SVG load
expected: Load an SVG with CSS custom properties or named class colors. A "Customize" section appears in the right panel above ExportPanel, showing labelled token rows with swatches and hex inputs. Before loading, the section is absent.
result: pass

### 2. Color swatch opens picker
expected: Click a color swatch button in a token row. A floating color picker popover appears (react-colorful HexColorPicker wheel/gradient above a hex input). Pressing Escape or clicking outside dismisses it without changing the color. The swatch button shows a sky-blue ring while the picker is open.
result: issue
reported: "The swatch button is a rounded square so the sky-blue border does not really resemble a ring (fine). Problem is: the color picker of the top color is not fully displayed but seems to transcend the top of the browser view."
severity: major

### 3. Live color preview update
expected: With the picker open (or by typing directly into the inline hex input), change a color. The SVG preview on the left updates immediately — no manual refresh needed. The swatch also updates to reflect the new color.
result: pass

### 4. Advanced toggle reveals more tokens
expected: Load an SVG that also has inline `fill` or `stroke` attributes on elements (not just CSS vars/classes). An "Advanced" toggle pill appears next to the token count. Clicking it reveals additional token rows for those inline attrs. Toggling off hides them again. If no advanced tokens exist, the toggle is absent.
result: pass

### 5. Color customizations persist across reloads
expected: Load an SVG, change some colors, then load the exact same SVG again (same file or same content). The previously chosen colors are restored automatically — no manual re-entry needed. Loading a different SVG shows that file's default colors, not the prior ones.
result: pass

### 6. Reset all colors
expected: With color edits applied, click "Reset all colors" at the bottom of the Customize panel. An inline Confirm / Cancel prompt appears (no modal). Clicking Confirm resets all colors to their original values and the preview updates. Clicking Cancel dismisses the prompt with no change.
result: pass

### 7. Recent files list in DropZone
expected: After loading at least one SVG, drop a new file or navigate away so the DropZone empty state is visible. A "Recent files" section appears listing the previously opened files (up to 5). Clicking a recent file entry re-loads that SVG. A "Clear all" button appears when 2+ entries exist.
result: pass
note: "Recent files, click-to-reload, and Clear all all work correctly. Observation: page reload is currently the only way to return to the DropZone empty state after loading a file (no unload/load-new button). Logged as minor UX gap for Phase 4."

### 8. Duration override in ExportPanel
expected: Load an SVG. In the ExportPanel, a duration chip shows the auto-detected export duration (e.g. "12.0s"). Clicking it expands a row with 3 radio options: Auto / Seconds / Loops. Selecting "Seconds" and entering a value (e.g. 5) changes the active duration. Selecting "Loops" with a value multiplies by the base duration. Clicking "Done" or pressing Escape collapses back to the chip.
result: issue
reported: "Everything is as described. The increment and decrement buttons in the inputs look old though. They are not styled as the rest of the page and seem out of place."
severity: cosmetic

## Summary

total: 8
passed: 6
issues: 2
pending: 0
skipped: 0
blocked: 0

## Gaps

- truth: "Color picker popover appears fully within the viewport for all token rows including the topmost"
  status: failed
  reason: "User reported: the color picker of the top color is not fully displayed but seems to transcend the top of the browser view"
  severity: major
  test: 2
  root_cause: "ColorPickerPopover root div uses `absolute z-50 mt-2 right-0` with no `top` or `bottom`. Inside ColorTokenRow's `items-center` flex container, the browser resolves the absolute element's vertical static position at the flex cross-axis center — placing the popover ~78px above the row top. For the topmost row this clips above the viewport."
  artifacts:
    - path: "packages/ui/src/components/ColorPickerPopover.tsx"
      issue: "Root div line 70: missing `top-full` — no top anchor causes upward overflow inside items-center flex container"
    - path: "packages/ui/src/components/ColorTokenRow.tsx"
      issue: "Line 19: `items-center` flex container is the context that drives the misalignment"
  missing:
    - "Add `top-full` to ColorPickerPopover root div className to anchor popover below the row"
  debug_session: ".planning/debug/color-picker-popover-viewport-clip.md"

- truth: "Number inputs in DurationOverrideRow have styled spinner buttons consistent with the dark UI theme"
  status: failed
  reason: "User reported: increment and decrement buttons look old, not styled as the rest of the page, seem out of place"
  severity: cosmetic
  test: 8
  root_cause: "Both number inputs in DurationOverrideRow.tsx (lines 86 and 112) have no appearance suppression classes. Tailwind v4 Preflight does not globally suppress ::-webkit-inner-spin-button, so the browser renders native OS-chrome spinner arrows on the dark surface."
  artifacts:
    - path: "packages/ui/src/components/DurationOverrideRow.tsx"
      issue: "Lines 86 and 112: number inputs missing `[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`"
    - path: "apps/web/src/index.css"
      issue: "No global Firefox reset for input[type=number] -moz-appearance"
  missing:
    - "Add `[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none` to both number inputs"
    - "Add Firefox global reset to apps/web/src/index.css: `input[type='number'] { -moz-appearance: textfield; }`"
  debug_session: ".planning/debug/duration-input-unstyled-spinners.md"
