---
status: complete
phase: 01-foundation-rasterize-seek-spike
source:
  - 01-01-SUMMARY.md
  - 01-02-SUMMARY.md
  - 01-03-SUMMARY.md
  - 01-04-SUMMARY.md
started: 2026-04-21T00:00:00Z
updated: 2026-04-21T10:00:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: |
  Kill any running dev server. From the repo root, run:
    pnpm --filter @svg-exporter/web dev
  The Vite dev server starts without errors and the app is accessible at http://localhost:5173.
  The browser shows a two-column dark layout (not a blank page or error).
result: pass

### 2. Empty State
expected: |
  On first load (no SVG loaded yet), the left column shows an empty drop zone with an Upload icon and
  instructions like "Drop an SVG file here". The right column shows a "No SVG loaded" placeholder.
  No preview or scrubber is visible yet.
result: pass

### 3. Drag-Drop SVG Load
expected: |
  Drag any animated or static .svg file from your filesystem onto the drop zone.
  The file is accepted, the preview renders the SVG in an aspect-preserving box in the left column,
  and a timeline scrubber appears below the preview with a time readout like "0.0s / N.Ns".
result: pass
notes: "Animation autoplays on load"

### 4. File Picker Load (Open SVG button)
expected: |
  Click the "Open SVG" (or equivalent) button in the drop zone.
  A native file picker opens. Selecting a valid .svg file loads it and shows the preview + scrubber
  (same result as drag-drop).
result: pass

### 5. Paste SVG Markup Load
expected: |
  Below the drop zone there is a textarea or paste area. Paste raw SVG markup that starts with <svg
  (e.g. copy source from a simple SVG file). The app detects it and loads the SVG into the preview
  without requiring any button click (fires on paste or after a short debounce).
result: pass
notes: "Fires immediately on paste (no debounce delay observed)"

### 6. Invalid SVG Error State
expected: |
  Drop a non-SVG file (e.g. a .png or a .txt) onto the drop zone, OR paste malformed XML like
  "<not-svg><unclosed". The app does NOT crash. Instead, a specific error message is displayed in
  the left column (e.g. "Please drop an SVG file" or "Invalid SVG markup"). The error state is
  dismissable or replaced by the next load attempt.
result: issue
reported: "Error shown and 'Try another file' button works, but pasting new/corrected SVG markup into the paste area does not recover from the error state"
severity: major

### 7. Play / Pause / Restart Controls
expected: |
  With an animated SVG loaded, the scrubber area shows Play, Pause, and Restart buttons.
  - Clicking Play starts the SMIL animation and the time readout advances.
  - Clicking Pause freezes the animation at the current frame.
  - Clicking Restart resets the animation to 0.0s and begins playing again.
result: issue
reported: "Play/Pause/Restart work, but after autoplay runs for multiple loops the internal SMIL time accumulates past the detected duration. Hitting Play after this shows readout like '4.2s / 2.0s' — current time exceeds total duration. Restart and manual scrubber drag work correctly from that point."
severity: major

### 8. Scrubber Drag Updates Preview Frame
expected: |
  With an animated SVG loaded, drag the scrubber thumb left and right.
  The SVG preview updates to show the frame at the dragged time position.
  The time readout reflects the current scrubber position (e.g. "2.4s / 12.0s").
  While dragging, animation is paused; releasing resumes from the new position (or stays paused
  if it was paused before dragging).
result: pass

### 9. Compound LCM Duration Detection
expected: |
  Load the file packages/core/fixtures/compound-lcm.svg (a compound SMIL SVG with 2s + 3s + 4s
  indefinite animations). The scrubber's total duration reads 12.0s — the LCM of 2, 3, and 4.
  (You can drag the thumb to the end and check the time readout shows "12.0s / 12.0s".)
result: pass

### 10. SMIL Rasterization Idempotency
expected: |
  With any SMIL-animated SVG loaded, open the browser DevTools console and run this script:
    const svg = document.querySelector('svg');
    async function rasterize(t) {
      svg.pauseAnimations();
      svg.setCurrentTime(t);
      await new Promise(r => requestAnimationFrame(r));
      const c = document.createElement('canvas');
      c.width = svg.viewBox.baseVal.width || svg.width.baseVal.value;
      c.height = svg.viewBox.baseVal.height || svg.height.baseVal.value;
      const ctx = c.getContext('2d');
      const img = new Image();
      img.src = 'data:image/svg+xml;base64,' + btoa(new XMLSerializer().serializeToString(svg));
      await img.decode();
      ctx.drawImage(img, 0, 0);
      return c.toDataURL();
    }
    const [a, b] = await Promise.all([rasterize(2.5), rasterize(2.5)]);
    console.log(a === b ? 'PASS: frames identical' : 'FAIL: frames differ');
  Expected console output: "PASS: frames identical"
result: pass

## Summary

total: 10
passed: 8
issues: 2
skipped: 0
pending: 0

## Gaps

- truth: "Error state is dismissable or replaced by the next load attempt via any load method (drag-drop, file picker, or paste)"
  status: failed
  reason: "User reported: pasting new/corrected SVG markup into the paste area does not recover from the error state — only 'Try another file' button works"
  severity: major
  test: 6
  root_cause: "PasteArea is passed as children to DropZone, but DropZone only renders {children} in the non-error branch — when state is 'error', PasteArea is unmounted entirely and cannot receive input"
  artifacts: [packages/ui/src/components/DropZone.tsx]
  fix: "Add {children} to the DropZone error branch (below the 'Try another file' button), or lift PasteArea out of DropZone in App.tsx so it renders independently of error state"

- truth: "After autoplay loops, the scrubber time readout stays within 0..duration and the playback loop wraps at the duration boundary"
  status: failed
  reason: "User reported: after multiple autoplay loops SMIL time accumulates past duration; readout shows e.g. '4.2s / 2.0s'. rAF loop does not wrap currentTime % duration or stop at boundary."
  severity: major
  test: 7
  root_cause: "play() calls svgEl.unpauseAnimations() without resetting the clock — if clock is at/past duration from a previous loop, getCurrentTime() immediately returns ≥ duration on the first tick and the rAF loop stops without advancing"
  artifacts: [packages/ui/src/hooks/usePlayback.ts]
  fix: "In play(), check if svgEl.getCurrentTime() >= duration and reset to 0 before unpauseAnimations(); add duration to useCallback deps"
