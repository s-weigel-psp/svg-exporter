# Phase 3: Platform Adapter + Color Customization + Persistence - Context

**Gathered:** 2026-04-22
**Status:** Ready for research/planning
**Mode:** auto (session auto mode — all gray areas auto-selected, recommended options chosen with rationale logged inline)

<domain>
## Phase Boundary

Ship the product's single biggest differentiator — token-aware color customization — built against the real pipeline (Phases 1 + 2 proven). Simultaneously design the `PlatformAdapter` interface against actual usage (not speculation) and route persistence (+ recent-files + duration override) through it. By the end of the phase, the browser MVP has editable color tokens with live preview, restores prior customizations via hash-keyed localStorage, supports duration override, and exposes recent files — all with zero direct `localStorage` / `@tauri-apps/*` calls from UI components.

**In scope:** Token extractor (CSS vars, named classes with literal colors, structural paths for advanced), customization applier (apply edits to live preview + to serialized-for-export SVG), color picker UI (`react-colorful`), default vs advanced tier toggle, right-column structure additions, hash-keyed persistence, normalized-hash implementation, reset-to-originals, recent-files list + UX, duration override UI, `PlatformAdapter` interface + `BrowserAdapter` implementation, full migration of existing `localStorage` / file-dialog sites in UI to the adapter.

**Out of scope:** `TauriAdapter` (Phase 5), gradient customization (v2/ACOL-01), palette presets (v2/ACOL-03), color-blind simulation (v2/ACOL-02), export UX polish (Phase 4), privacy audit (Phase 6).

</domain>

<decisions>
## Implementation Decisions

### Token extraction strategy

- **D-01:** Token extraction lives in `packages/core/src/token-extractor.ts` as a pure function taking `SVGSVGElement` and returning a `TokenSet` (default-tier + advanced-tier tokens with their sources and values). Called once on load, results cached in `useProjectStore` alongside `svgEl`.
  `[auto] Selected: pure function in core — downstream planner can wire to store`

- **D-02:** **Default-tier extraction order** (per REQUIREMENTS COLOR-02/03/04):
  1. Parse all `<style>` blocks in the SVG.
  2. Extract every `--name: <color>` declaration → CSS custom property token. Label = variable name verbatim. Value = parsed color.
  3. Extract every named class whose declaration block has a literal `fill`/`stroke` color (not `var(...)`) → named-class token. Label = class name.
  4. **Deduplicate:** if any class consumes a var (`.brand { fill: var(--brand) }`), the class is dropped from tokens — only the var appears.
  `[auto] Selected: order matches REQUIREMENTS.md — no ambiguity`

- **D-03:** **Advanced-tier extraction** (COLOR-08/09) uses stable structural paths:
  - Format: `{elementIndex}-{tag}-{attr}` for inline attrs (e.g. `path-3-fill`), scoped by nearest `<g id>` or structural index when no id exists (e.g. `group2-path-3-fill`).
  - Format: `selector-{attr}` for literal colors inside `<style>` blocks that aren't CSS vars and aren't tied to named classes (e.g. `#header path -fill` or `nth-path-fill`).
  - Stability requirement: paths must be deterministic across repeated loads of the same SVG content. Uses element ordinal walk, not DOM-mutation-sensitive indices.
  `[auto] Selected: structural-path scheme matching REQUIREMENTS.md COLOR-08 example`

### Customization application

- **D-04:** Edits are applied by mutating an **inline `<style>` block** injected at the top of the SVG (tagged `data-customizations`), not by mutating individual elements. Rationale: SMIL animations target original attrs/classes; overriding via CSS specificity keeps animation state intact. CSS var overrides (`.customizations { --brand: #new; }` at :root/`svg` scope) naturally propagate through `var(...)` references.
  `[auto] Selected: inline <style> injection — animation-preserving`

- **D-05:** Same applier serves BOTH preview and export: the customizations block is part of the live `svgEl` in the DOM (preview sees it automatically) and part of the serialized markup passed to `recordAnimation` in `packages/pipeline` (export sees it automatically). No divergent code paths.

- **D-06:** Advanced-tier inline-attr overrides (`path-3-fill`) generate high-specificity attribute selectors (`svg path:nth-of-type(3) { fill: #new !important }`) inside the customizations block. Use `!important` to defeat SMIL `animate` on that attr when the user has locked a custom color. Decision notes this tradeoff: user-locked colors freeze SMIL color-animation on that element, which is the expected behavior (they picked a color).

### Color picker UI

- **D-07:** Use `react-colorful` (already in stack). One `<HexColorPicker>` component per token, revealed in a popover when the user clicks the swatch. Hex input field next to the swatch for manual entry. rgb/hsl inputs (REQUIREMENTS COLOR-05) are deferred to an optional secondary tab inside the popover — minimum viable UI is hex + picker.
  `[auto] Selected: minimum-viable hex+picker, secondary tabs for rgb/hsl if planner has budget`

### Right-column layout

- **D-08:** Right column gains a **Customization section** above the existing `ExportPanel`. Order top-to-bottom:
  1. Customization section (token list + Advanced toggle + Reset button)
  2. Divider
  3. ExportPanel (unchanged from Phase 2, plus new duration-override row)
  Single scrollable column; no tabs. Customization section is collapsed to a header + "N colors" count when no SVG loaded.
  `[auto] Selected: single scrollable column — avoids tab-navigation overhead for a narrow panel`

- **D-09:** **Default vs Advanced toggle** is a small switch at the top of the customization section: "Default (N)" / "Advanced (N)". Advanced is hidden by default (COLOR-10). Switching reveals the advanced tokens below the default ones (same list, extended).

- **D-10:** **Reset button** is a small link/button at the bottom of the customization section: "Reset all colors". Clicking shows a confirmation inline (`Reset · Confirm · Cancel` pattern, no modal). Resets to extracted original values and clears the localStorage entry for the current SVG hash.

### Persistence keying

- **D-11:** **Hash algorithm:** SHA-256 hex of normalized SVG markup (first 16 hex chars used as key for brevity). Implemented via Web Crypto `crypto.subtle.digest('SHA-256', bytes)`.
  `[auto] Selected: SHA-256 via subtle crypto — already available, collision-safe for this use case`

- **D-12:** **Normalization:** before hashing, the SVG is serialized with `XMLSerializer`, then whitespace between tags is collapsed (`>\s+<` → `><`), attribute order is alphabetized per element, and comments are stripped. Pure function in `packages/core/src/svg-normalize.ts` so `svg-parser` and persistence layer share it.
  `[auto] Selected: whitespace + attr-order + comment strip — covers the common false-miss cases`

- **D-13:** localStorage entry shape: key = `svg-exporter:customizations:{hash16}`, value = `{ version: 1, tokens: { [tokenId]: hexColor }, updatedAt: ISO8601 }`. Version field lets future schema migrations gate on it.

- **D-14:** **Quota handling:** on `QuotaExceededError`, show a non-blocking toast "Customization history full — oldest entries pruned" and drop the 20 least-recently-updated entries (LRU via `updatedAt`). Retry the write once.
  `[auto] Selected: LRU prune on quota — preserves user's current session, best-effort for history`

### PlatformAdapter interface

- **D-15:** **Interface scope (v1 — exactly what Phase 3 needs, nothing speculative):**
  ```ts
  interface PlatformAdapter {
    // Persistence
    readCustomizations(hash: string): Promise<CustomizationRecord | null>;
    writeCustomizations(hash: string, record: CustomizationRecord): Promise<void>;
    deleteCustomizations(hash: string): Promise<void>;
    // Recent files
    readRecentFiles(): Promise<RecentFile[]>;
    pushRecentFile(entry: RecentFile): Promise<void>;  // prepend + dedupe by hash, cap at 10
    clearRecentFiles(): Promise<void>;
  }
  ```
  File-system / ffmpeg-invoke methods are NOT added in Phase 3 — those arrive in Phase 5 when `TauriAdapter` lands. Deferring keeps the interface surface honest: every method has a caller.
  `[auto] Selected: narrow v1 interface — Phase 5 extends, not redesigns`

- **D-16:** Interface + `BrowserAdapter` live in `packages/adapter/src/`:
  - `types.ts` — the interface + record types
  - `browser.ts` — `BrowserAdapter` (localStorage-backed implementation)
  - `select.ts` — runtime selection (Phase 3: always returns `new BrowserAdapter()`; Phase 5 adds Tauri probe)
  - `index.ts` — `export { getAdapter } from './select.js'` (public API)

- **D-17:** **Callers migrate fully.** Any existing direct `localStorage.*` calls in `packages/ui` or `apps/web` move behind the adapter. This is a hard rule: no component/hook in `packages/ui` imports `localStorage` directly after Phase 3. Enforced by a lint rule or tracked with a grep-test.
  `[auto] Selected: strict migration — honors CLAUDE.md convention about PlatformAdapter seam`

### Recent files UX

- **D-18:** **Where it surfaces:** Recent files appear inside the DropZone's empty state as a small list below the "Drop an SVG here" prompt — up to 5 entries, most-recent-first, with filename + short hash. Clicking an entry reloads that SVG's markup from a memory/localStorage cache and restores its customizations. No separate "Recent files" page or modal.
  `[auto] Selected: inline below drop zone — lightweight, discoverable, no navigation overhead`

- **D-19:** **What we store:** `{ hash, filename, firstSeenAt, lastOpenedAt, svgMarkup }`. Markup is stored in the same record (bounded by LRU-capped list of 10 entries). This enables full reload without the user re-dropping the file. Browser-only concern — Tauri uses Tauri store later with the same record shape.

### Duration override UI

- **D-20:** **Location:** inside the ExportPanel, replacing the read-only "Duration: 12.0s" row with an editable segment: display shows detected duration with a pencil icon; clicking reveals a small form with two radio modes — `[○ Auto (12.0s)]  [○ Seconds: __]  [○ Loops: __]`. Auto is default/current behavior.
  `[auto] Selected: inline-edit in ExportPanel — consistent with the inline-filename pattern planned for Phase 4`

- **D-21:** Override state is kept in `export-store` as `durationOverride: { mode: 'auto' | 'seconds' | 'loops'; value: number | null }`. `useExport` computes final duration: auto → `project.duration.duration`; seconds → value; loops → base-duration × value.

### Claude's Discretion

- Exact token-list UI density (item height, swatch size) — planner/UI spec decides
- Popover positioning library (or rolled by hand) — planner decides
- Recent-files cache eviction detail (10-entry cap stated; exact LRU implementation Claude's discretion)
- The `resource-inliner` from Phase 1 is already producing inlined SVGs — token extraction assumes it sees the inlined form so no external-resource handling here
- Lint rule vs grep-test to enforce the adapter migration (D-17) — Claude picks

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project context
- `.planning/PROJECT.md` — Core value, privacy constraint, key decisions (customization handle = unique named identifier, localStorage persistence keyed by SVG content hash)
- `.planning/REQUIREMENTS.md` — Phase 3 requirements: COLOR-01–10, PREV-05, PERS-01–05, PLAT-02, PLAT-03, LOAD-04, DUR-04

### Prior phase context
- `.planning/phases/01-foundation-rasterize-seek-spike/01-CONTEXT.md` — D-10/D-11 (resource-inliner warn-first approach produces clean inlined SVG for token extraction), D-04 (real two-column layout shell already in place)
- `.planning/phases/02-encoder-spike-wasm-mvp-export/02-CONTEXT.md` — D-02 (ExportPanel already has resolution/fps controls; Phase 3 adds the duration-override row above them), right-column structure

### Research
- `.planning/research/STACK.md` — `react-colorful` 5.6.x locked, Zustand 5.0.x for state
- `.planning/research/ARCHITECTURE.md` — PlatformAdapter interface sketch (full version includes saveFile/openFile/detectFfmpeg — Phase 3 takes only the persistence + recent-files subset per D-15)
- `.planning/research/PITFALLS.md` — Review for any tokenization / canvas / persistence pitfalls before planning

### CLAUDE.md non-negotiables
- `CLAUDE.md` conventions: **Never import `@tauri-apps/*` outside `packages/adapter`** (enforces D-16/D-17)
- `CLAUDE.md` conventions: **PlatformAdapter seam** — all native-only concerns route through the interface

### Existing code
- `packages/core/src/svg-parser.ts` — existing SVG parsing; token-extractor builds on this (or lives beside it)
- `packages/ui/src/state/project-store.ts` — `ProjectState.ready` shape; token set will be added here
- `packages/ui/src/state/export-store.ts` — `ExportSettings`; Phase 3 adds `durationOverride`
- `packages/ui/src/hooks/useSvgLoader.ts` — existing load path; Phase 3 hooks recent-files push here
- `packages/adapter/` — currently stub (README.md only); Phase 3 populates src/

</canonical_refs>

<deferred_ideas>
## Deferred Ideas (Not in Phase 3)

Captured during discussion, deferred to avoid scope creep:

- **Gradient customization** — `<linearGradient>` / `<radialGradient>` editing. v2/ACOL-01.
- **Palette presets** — save-and-reuse color themes across SVGs. v2/ACOL-03.
- **Color-blind simulation** — protanopia/deuteranopia/tritanopia overlays. v2/ACOL-02.
- **Export preset save/load** — save combinations of resolution/fps/duration. v2/XUX-02.
- **rgb/hsl tabs in color picker** — COLOR-05 mentions these; if the planner has budget, add a secondary tab; otherwise hex-only is acceptable for v1 ship.
- **Recent-files page/modal** — rejected in favor of inline surfacing (D-18); capture here in case larger recent-files UX becomes a v2 request.
- **Inline lint rule** for adapter boundary — if not added in Phase 3 via a simple grep-test, a full ESLint rule could follow in Phase 6 (privacy hardening phase).

</deferred_ideas>

<open_questions>
## Open Questions (Resolved in Research or Planning)

None — all gray areas have auto-selected defaults with rationale. Research phase may surface additional tokenization edge cases (e.g., `currentColor`, nested SVG symbols, CSS `@import`) and the planner may refine the structural-path scheme (D-03) against real fixture SVGs.

</open_questions>

<next_steps>
## Next Steps

Run `/gsd-plan-phase 3` to generate research + pattern mapping + the 4 plans for Phase 3.

Or run `/gsd-research-phase 3` first if a deeper research pass is desired before planning (research flags in ROADMAP.md mark Phase 3 as well-trodden — dedicated research is **not expected**, but remains an option).

</next_steps>
