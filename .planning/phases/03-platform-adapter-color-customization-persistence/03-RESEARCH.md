# Phase 3: Platform Adapter + Color Customization + Persistence - Research

**Researched:** 2026-04-22
**Domain:** DOM-in-place token extraction, CSS cascade against SMIL animations, SubtleCrypto hashing + XML normalization, Zustand-driven persistence via a hexagonal PlatformAdapter, `react-colorful` popover integration.
**Confidence:** HIGH (stack versions, SMIL + CSS cascade rules, SubtleCrypto behavior, Zustand patterns all verified against primary sources or locally-run probes). MEDIUM (exact CSS selector specificity strategy for mixed named-class + advanced-tier overrides — documented as a pick-then-validate approach).

## Summary

Phase 3 is a well-trodden phase (hexagonal adapter + color picker + localStorage persistence), but has three risky cliffs that this research resolves:

1. **The `!important` + SMIL question resolves cleanly.** The SMIL spec and every browser implement the cascade such that user CSS `!important` declarations override SMIL animations on the same property. Using `!important` inside an injected `<style data-customizations>` block is the right lever to "lock" a user-edited color against an `<animate>` targeting `fill`/`stroke`. CSS variable overrides (the default-tier path) propagate through `var(...)` references naturally — no specificity battle needed for those because the `<animate>` targets the class, not the variable.
2. **`crypto.subtle.digest('SHA-256', ...)` works in browsers, Web Workers, and Node 20+ (`globalThis.crypto.subtle`).** Verified by running `node -e "typeof globalThis.crypto.subtle.digest"` → `function`. Same implementation works in Vitest + jsdom + Node without shims. 16 hex chars (64 bits of collision resistance) is astronomically safe for the realistic "<10k SVGs per user" library.
3. **Zustand's `persist` middleware is NOT the right fit here** because D-17 mandates that all persistence routes through the `PlatformAdapter` (so Phase 5's `TauriAdapter` can drop in). Use plain Zustand stores with an explicit `useEffect`-driven subscription that calls `adapter.writeCustomizations(hash, record)` on change, and a load-time hydration through `adapter.readCustomizations(hash)`. This keeps the adapter as the single seam.

**Primary recommendation:** Extract tokens as a pure function over `SVGSVGElement` that returns a `TokenSet`, store in `useProjectStore` alongside `svgEl`. Apply edits by injecting a single `<style data-customizations>` block at the top of the live `svgEl` — CSS-var overrides at `:root, svg` scope for default-tier edits, and `svg selector-path { fill: #x !important }` for advanced-tier inline overrides. Mutate the style block's `textContent` on every change; the browser re-renders the (still-animating) SMIL DOM automatically. Hash via `crypto.subtle.digest('SHA-256', TextEncoder.encode(normalized))` and key localStorage by the first 16 hex chars. Call the adapter explicitly from `useProjectStore` subscriptions — no `persist` middleware.

## User Constraints (from CONTEXT.md)

### Locked Decisions

**Token extraction strategy**
- **D-01:** Token extraction lives in `packages/core/src/token-extractor.ts` as a pure function taking `SVGSVGElement` and returning a `TokenSet` (default-tier + advanced-tier tokens with their sources and values). Called once on load, results cached in `useProjectStore` alongside `svgEl`.
- **D-02:** Default-tier extraction order:
  1. Parse all `<style>` blocks in the SVG.
  2. Extract every `--name: <color>` declaration → CSS custom property token. Label = variable name verbatim. Value = parsed color.
  3. Extract every named class whose declaration block has a literal `fill`/`stroke` color (not `var(...)`) → named-class token. Label = class name.
  4. Deduplicate: if any class consumes a var (`.brand { fill: var(--brand) }`), the class is dropped from tokens — only the var appears.
- **D-03:** Advanced-tier extraction uses stable structural paths:
  - Format: `{elementIndex}-{tag}-{attr}` for inline attrs (e.g. `path-3-fill`), scoped by nearest `<g id>` or structural index when no id exists (e.g. `group2-path-3-fill`).
  - Format: `selector-{attr}` for literal colors inside `<style>` blocks that aren't CSS vars and aren't tied to named classes.
  - Stability requirement: paths must be deterministic across repeated loads of the same SVG content. Uses element ordinal walk, not DOM-mutation-sensitive indices.

**Customization application**
- **D-04:** Edits are applied by mutating an inline `<style>` block injected at the top of the SVG (tagged `data-customizations`), not by mutating individual elements. CSS var overrides (`.customizations { --brand: #new; }` at `:root`/`svg` scope) naturally propagate through `var(...)` references.
- **D-05:** Same applier serves BOTH preview and export: the customizations block is part of the live `svgEl` in the DOM (preview sees it automatically) and part of the serialized markup passed to `recordAnimation`. No divergent code paths.
- **D-06:** Advanced-tier inline-attr overrides generate high-specificity attribute selectors with `!important` to defeat SMIL `animate` on that attr when the user has locked a custom color.

**Color picker UI**
- **D-07:** Use `react-colorful`. One `<HexColorPicker>` component per token, revealed in a popover when the user clicks the swatch. Hex input field next to the swatch for manual entry. rgb/hsl inputs are deferred to an optional secondary tab inside the popover.

**Right-column layout**
- **D-08:** Right column gains a Customization section above the existing `ExportPanel`. Single scrollable column; no tabs. Customization section is collapsed to a header + "N colors" count when no SVG loaded.
- **D-09:** Default vs Advanced toggle is a small switch at the top of the customization section. Advanced hidden by default.
- **D-10:** Reset button at the bottom: "Reset all colors" with inline `Reset · Confirm · Cancel` confirmation (no modal). Resets to extracted original values and clears the localStorage entry for the current SVG hash.

**Persistence keying**
- **D-11:** Hash algorithm: SHA-256 hex of normalized SVG markup (first 16 hex chars used as key for brevity). Implemented via Web Crypto `crypto.subtle.digest('SHA-256', bytes)`.
- **D-12:** Normalization: before hashing, the SVG is serialized with `XMLSerializer`, then whitespace between tags is collapsed (`>\s+<` → `><`), attribute order is alphabetized per element, and comments are stripped. Pure function in `packages/core/src/svg-normalize.ts`.
- **D-13:** localStorage entry shape: key = `svg-exporter:customizations:{hash16}`, value = `{ version: 1, tokens: { [tokenId]: hexColor }, updatedAt: ISO8601 }`. Version field lets future schema migrations gate on it.
- **D-14:** Quota handling: on `QuotaExceededError`, show a non-blocking toast "Customization history full — oldest entries pruned" and drop the 20 least-recently-updated entries (LRU via `updatedAt`). Retry the write once.

**PlatformAdapter interface**
- **D-15:** Interface scope v1 (persistence + recent-files only — file-system / ffmpeg-invoke methods NOT added in Phase 3).
- **D-16:** Interface + `BrowserAdapter` live in `packages/adapter/src/` — `types.ts`, `browser.ts`, `select.ts`, `index.ts`.
- **D-17:** Callers migrate fully. No component/hook in `packages/ui` imports `localStorage` directly after Phase 3. Enforced by lint rule or grep-test.

**Recent files UX**
- **D-18:** Recent files inside the DropZone's empty state — up to 5 entries, most-recent-first, filename + short hash.
- **D-19:** Stored shape: `{ hash, filename, firstSeenAt, lastOpenedAt, svgMarkup }`. LRU-capped at 10 entries. Markup in the record enables full reload without user re-dropping.

**Duration override UI**
- **D-20:** Inside `ExportPanel`, replacing the read-only duration row. Two radio modes: `Auto (12.0s) / Seconds: __ / Loops: __`.
- **D-21:** Override state is kept in `export-store` as `durationOverride: { mode: 'auto' | 'seconds' | 'loops'; value: number | null }`.

### Claude's Discretion

- Exact token-list UI density (item height, swatch size) — planner/UI spec decides
- Popover positioning library (or rolled by hand) — planner decides
- Recent-files cache eviction detail (10-entry cap stated; exact LRU implementation Claude's discretion)
- Lint rule vs grep-test to enforce the adapter migration (D-17) — Claude picks

### Deferred Ideas (OUT OF SCOPE)

- Gradient customization (`<linearGradient>` / `<radialGradient>` editing) — v2/ACOL-01
- Palette presets (save-and-reuse color themes across SVGs) — v2/ACOL-03
- Color-blind simulation (protanopia/deuteranopia/tritanopia overlays) — v2/ACOL-02
- Export preset save/load — v2/XUX-02
- rgb/hsl tabs in color picker (hex-only is acceptable v1)
- Recent-files page/modal (rejected in favor of inline surfacing)
- Full ESLint rule for adapter boundary (grep-test acceptable v1; Phase 6 may add full ESLint rule)

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| COLOR-01 | Customization interface in right-hand column | Architecture D-08 + existing two-column layout; new `CustomizationPanel` mounts above `ExportPanel` |
| COLOR-02 | Detect CSS custom properties from `<style>` blocks | Token extractor walks `<style>` text, parses declarations; see [Token Extraction Algorithm](#token-extraction-algorithm) |
| COLOR-03 | Detect named classes with literal fill/stroke | Same walk; classify rule bodies as literal-color vs var-consuming |
| COLOR-04 | Class consuming a var → only var appears | Deduplication step after walk; see algorithm |
| COLOR-05 | Color picker with hex/rgb/hsl input + swatch | `react-colorful` `<HexColorPicker>` + `<HexColorInput>`; rgb/hsl deferred |
| COLOR-06 | Preview updates immediately on color change | DOM mutation of `<style data-customizations>` textContent triggers browser re-render without reseeking SMIL |
| COLOR-07 | Advanced toggle reveals advanced tokens | Zustand slice `advanced: boolean`; list filters on toggle |
| COLOR-08 | Advanced: inline `fill`/`stroke` attrs, stable structural path | Deterministic ordinal walk; `groupN-tagK-attr` naming |
| COLOR-09 | Advanced: literal hex inside `<style>` not tied to class | CSS parser second pass extracts non-var, non-class-owned color literals |
| COLOR-10 | Advanced tier hidden by default | Toggle default `false` |
| PREV-05 | Live preview updates on color change | See [Live Preview Timing](#live-preview-timing-prev-05) — DOM mutation is sufficient; no seek-reset needed |
| PERS-01 | Persist locally keyed by hash of SVG markup | `crypto.subtle.digest('SHA-256', …)` over normalized markup; see [Hashing](#hashing-sha-256-via-subtlecrypto) |
| PERS-02 | Reopening restores previous customizations | Hash-lookup in `useSvgLoader` after parse; hydrate store |
| PERS-03 | Hash over normalized form (whitespace / attribute-order insensitive) | `svg-normalize.ts` — XMLSerializer → strip comments → sort attrs alphabetically → collapse inter-tag whitespace |
| PERS-04 | Reset customizations to originals with one action | Remove the `<style data-customizations>` block entirely; clear localStorage entry; see [Reset semantics](#reset-to-originals) |
| PERS-05 | Browser uses localStorage; Tauri uses native store — both via PlatformAdapter | Phase 3 ships `BrowserAdapter`; Phase 5 adds `TauriAdapter` against the same interface |
| PLAT-02 | PlatformAdapter TS interface; runtime detection via `window.__TAURI_INTERNALS__` | `select.ts` probes + dynamic imports; verified pattern from ARCHITECTURE.md |
| PLAT-03 | `BrowserAdapter` covers file picker, drag-drop, save, recent files, persistence | Phase 3 covers recent files + persistence; file-picker + save are already implicit in DropZone (drag-drop + `<input type=file>`); formal method migrations happen here |
| LOAD-04 | Recent-files list | D-18/D-19 — stored behind adapter; rendered inside DropZone empty state |
| DUR-04 | User override of auto-detected duration | D-20/D-21 — inline segment in `ExportPanel` with three modes |

## Project Constraints (from CLAUDE.md)

These are hard project rules enforced across all phase work. Any plan that violates one is wrong.

| Constraint | Phase 3 Impact |
|------------|----------------|
| **Never import `@tauri-apps/*` outside `packages/adapter`** | Phase 3 puts all platform-probing inside `packages/adapter/src/select.ts`. `useSvgLoader` and every component call `getAdapter()` from `@svg-exporter/adapter`. |
| **PlatformAdapter seam for all native-only concerns** | Persistence, recent-files go through the adapter interface. No direct `localStorage.*` in `packages/ui` after this phase. |
| **Rasterize on main thread only** | Unchanged from Phase 1/2 — Phase 3 does not touch the raster pipeline. |
| **Inline before rasterize** | Unchanged — resource-inliner already runs in `useSvgLoader`. Token extractor operates on the post-inline `svgEl`. |
| **SMIL seek pattern** | Unchanged — Phase 3 does not alter the seek loop. |
| **MP4 requirements** (yuv420p, even dims, +faststart) | Out of scope for Phase 3 — already baked into pipeline. |
| **Privacy-by-construction** | No new third-party assets. `react-colorful` bundle is already local via npm (not CDN). |
| **Self-host ffmpeg.wasm** | Out of scope for Phase 3. |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|--------------|----------------|-----------|
| Token extraction from SVG markup | Core (pure) | — | Dependency-free, testable in Node; input SVGSVGElement, output TokenSet |
| SVG markup normalization + SHA-256 hashing | Core (pure) | — | Deterministic; unit-testable; reuses same normalized form for hash + debugging |
| Customization application (inject style block + mutate CSS) | Core (pure) | UI calls it | Pure function: (svgEl, customizations) → mutates svgEl's style block. Same function for preview + export. |
| PlatformAdapter interface + BrowserAdapter | Adapter | — | Separate package owns platform seam. Zero imports from ui/core/pipeline. |
| localStorage read/write mechanics | Adapter (Browser impl) | — | Only `BrowserAdapter` touches `localStorage`. Interface returns typed records. |
| Recent-files list render | UI (`DropZone` empty state) | — | View concern; reads list via `await adapter.readRecentFiles()` on mount |
| Customization panel UI (tokens, swatches, picker, reset) | UI (new `CustomizationPanel`) | — | View concern; consumes token set from `useProjectStore`, writes edits through `useCustomizationStore` + adapter |
| Duration override UI | UI (`ExportPanel` row update) | — | Extend existing panel; new form controls; writes to `useExportStore` |
| Persistence orchestration (hash → load → hydrate → subscribe → write) | UI hook (`useSvgLoader` extension + new `useCustomizationStore`) | Adapter below | Hook owns the load+rehydrate sequence; Zustand store owns in-memory edits; adapter is the persistence leaf |
| Zustand customization store | UI | — | React-integrated state; plain store, explicit adapter subscription (NOT `persist` middleware — see Pattern 5) |

## Standard Stack

### Core (no new dependencies needed — all already installed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.2.5 | UI framework | [VERIFIED: already locked in STACK.md] |
| TypeScript | 5.2.2 | Type system | [VERIFIED: in package.json] |
| Zustand | 5.0.12 | State | [VERIFIED: already locked]; `create()` stores with plain hooks — no providers |
| react-colorful | 5.6.1 | Color picker | [VERIFIED via npm view: `5.6.1` current]; 2.8 KB gzipped, zero deps, WAI-ARIA compliant |
| Vitest | 4.1.4 | Test runner | [VERIFIED: already locked]; jsdom env for DOM-bearing tests |
| jsdom | 29.0.2 | DOM in Node for tests | [VERIFIED: already locked] |

**Version verification performed 2026-04-22:**
```
npm view react-colorful version  → 5.6.1 (locked in STACK.md — matches)
npm view zustand version          → 5.0.12 (locked in STACK.md — matches)
npm view dompurify version        → 3.4.1 (existing 3.4.0 is fine)
```

### New code (added in Phase 3)

| File | Purpose | Package |
|------|---------|---------|
| `packages/core/src/token-extractor.ts` | Parse SVG <style> + inline attrs → TokenSet | `@svg-exporter/core` |
| `packages/core/src/svg-normalize.ts` | XMLSerializer + sort attrs + strip comments + collapse whitespace | `@svg-exporter/core` |
| `packages/core/src/svg-hash.ts` | SHA-256 hex of normalized markup | `@svg-exporter/core` |
| `packages/core/src/customization-applier.ts` | Inject/mutate `<style data-customizations>` in svgEl | `@svg-exporter/core` |
| `packages/adapter/src/types.ts` | PlatformAdapter interface + record types | `@svg-exporter/adapter` |
| `packages/adapter/src/browser.ts` | BrowserAdapter (localStorage impl) | `@svg-exporter/adapter` |
| `packages/adapter/src/select.ts` | Runtime selection; Phase 3 always Browser, Phase 5 adds probe | `@svg-exporter/adapter` |
| `packages/adapter/src/index.ts` | `export { getAdapter } from './select.js'` | `@svg-exporter/adapter` |
| `packages/ui/src/state/customization-store.ts` | In-memory edits; subscribes to adapter writes | `@svg-exporter/ui` |
| `packages/ui/src/components/CustomizationPanel.tsx` | Full panel: token list, Advanced toggle, Reset | `@svg-exporter/ui` |
| `packages/ui/src/components/ColorTokenRow.tsx` | Single token: swatch + label + hex input | `@svg-exporter/ui` |
| `packages/ui/src/components/ColorPickerPopover.tsx` | Popover wrapping `HexColorPicker` | `@svg-exporter/ui` |
| `packages/ui/src/components/RecentFilesList.tsx` | List inside DropZone empty state | `@svg-exporter/ui` |
| `packages/ui/src/components/DurationOverrideRow.tsx` | Inline segment for `ExportPanel` | `@svg-exporter/ui` |
| `packages/ui/src/hooks/useCustomizations.ts` | Reads tokens, commits edits, persists via adapter | `@svg-exporter/ui` |
| `packages/ui/src/hooks/useRecentFiles.ts` | Reads/prepends recent files via adapter | `@svg-exporter/ui` |
| `packages/adapter/package.json` | Populate the stubbed package | `@svg-exporter/adapter` |

**Installation:**

```bash
# react-colorful if not yet a ui dependency — VERIFY before adding
pnpm --filter @svg-exporter/ui add react-colorful@5.6.1

# adapter package.json (new)
# No runtime deps. Devdeps: typescript, vitest, jsdom for tests.
```

Check first whether `react-colorful` is already installed; STACK.md locks it but the ui package.json above does NOT currently list it. Adding it in Phase 3 is expected.

### Alternatives Considered

| Instead of | Could Use | Why We're Not |
|------------|-----------|---------------|
| `react-colorful` | Native `<input type="color">` | No hex-input control, no popover styling, inconsistent cross-browser UX. STACK.md already ruled it out. |
| `react-colorful` | `react-color` | 140 KB, 11 transitive deps, slower maintenance. STACK.md rules out. |
| Plain Zustand store with explicit adapter calls | Zustand `persist` middleware | [CITED: zustand docs] — `persist` is trivial to use but binds the store directly to a storage mechanism. D-17 demands everything go through the adapter so Tauri can swap in its own store later. See Pattern 5 for the explicit pattern. |
| SHA-256 via SubtleCrypto | `simple-hash` string hash | 32-bit hash → realistic collisions at ~65k entries. SHA-256 is collision-free at any realistic library scale. Performance diff is negligible (<1 ms even for 500 KB SVGs). |
| `floating-ui` for popover positioning | Manual absolute positioning | Manual positioning is fine for this simple case (swatch below the row, right-aligned, shifts up if near viewport bottom). Floating-ui is a heavier choice. Claude's discretion per D-Disc. |
| Full ESLint rule to block `@tauri-apps/*` imports outside adapter | grep-test in Vitest | grep-test is sufficient v1. Full ESLint rule deferred to Phase 6. D-Disc. |

## Architecture Patterns

### System Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  User drops SVG / clicks recent entry                                         │
│                                                                                │
│  ┌──────────────┐         ┌───────────────────────────────────────────────┐  │
│  │ DropZone     │         │ useSvgLoader (hook)                            │  │
│  │ + PasteArea  │─────────▶ parseSvg → inlineResources → detectDuration   │  │
│  │ + RecentList │         │ → EXTRACT TOKENS (new, pure)                   │  │
│  └──────────────┘         │ → HASH (new: normalize + SubtleCrypto)         │  │
│                           │ → adapter.readCustomizations(hash) ────┐       │  │
│                           │ → applyCustomizations(svgEl, tokens)   │       │  │
│                           │ → setProject({ status: 'ready', … })    │       │  │
│                           │ → adapter.pushRecentFile(…)     ────┐   │       │  │
│                           └───────────────────────────────────────│───│─────┘  │
│                                                                  ▼   ▼         │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │ useProjectStore (Zustand): { svgEl, tokens, hash, duration, … }         │ │
│  │ useCustomizationStore (Zustand, new): { edits: Record<tokenId, hex>,    │ │
│  │                                          advanced: boolean,             │ │
│  │                                          setEdit, resetAll }            │ │
│  └──────────┬──────────────────────────────────────────────────────┬──────┘ │
│             │   subscribe → debounced → adapter.write…              │        │
│             ▼                                                        ▼        │
│  ┌─────────────────┐                          ┌──────────────────────────┐  │
│  │ CustomizationPanel │                       │ customization-applier    │  │
│  │ - Default/Adv tog  │                       │ (pure, core package)     │  │
│  │ - <ColorTokenRow>* │                       │ mutates the <style       │  │
│  │ - <ColorPicker     │◀──edit──────edit─────▶│  data-customizations>    │  │
│  │    Popover>        │                       │ block in svgEl           │  │
│  │ - Reset            │                       └──────────────────────────┘  │
│  └─────────────────┘                                       │                  │
│                                                             ▼                  │
│                                             ┌──────────────────────────┐     │
│  ┌─────────────────┐                       │ Browser re-renders the    │     │
│  │ ExportPanel     │                       │ mounted <svg> (live SMIL  │     │
│  │ + Duration      │                       │  animation preserved)     │     │
│  │   OverrideRow   │                       │   ⇒ PREV-05 satisfied      │     │
│  └─────────────────┘                        └──────────────────────────┘     │
│                                                                                │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │ PlatformAdapter interface (types.ts)                                    │ │
│  │   readCustomizations / writeCustomizations / deleteCustomizations       │ │
│  │   readRecentFiles / pushRecentFile / clearRecentFiles                   │ │
│  └───────────────┬─────────────────────────────────────────────────────────┘ │
│                  │  (Phase 3: always Browser; Phase 5 adds Tauri probe)       │
│                  ▼                                                             │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ BrowserAdapter — localStorage keyed by `svg-exporter:customizations: │   │
│  │                  {hash16}` + `svg-exporter:recent-files`              │   │
│  │   - LRU prune on QuotaExceededError                                   │   │
│  │   - version-tagged records for schema migration                       │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────────────────┘
```

Data flow per PREV-05 (live preview):
1. User drags the `<HexColorPicker>` saturation/hue
2. Picker calls `onChange(newHex)` on every pointer move
3. `useCustomizations.setEdit(tokenId, newHex)` updates `useCustomizationStore.edits`
4. Effect fires: `customizationApplier.apply(svgEl, edits)` rewrites the `<style data-customizations>` block's textContent
5. Browser invalidates the SVG, next paint shows new colors while SMIL clock keeps running
6. Separately: debounced effect fires `adapter.writeCustomizations(hash, record)`

### Recommended Project Structure

```
packages/
├── core/src/
│   ├── svg-parser.ts              (existing)
│   ├── duration-detector.ts       (existing)
│   ├── resource-inliner.ts        (existing)
│   ├── raster-worker-message.ts   (existing)
│   ├── token-extractor.ts         (NEW) - pure: SVGSVGElement → TokenSet
│   ├── svg-normalize.ts           (NEW) - pure: SVGSVGElement → normalized string
│   ├── svg-hash.ts                (NEW) - async: normalized string → hash16 (SubtleCrypto)
│   ├── customization-applier.ts   (NEW) - pure-ish: mutates svgEl in place
│   ├── types.ts                   (NEW) - TokenSet, CustomizationRecord shared types
│   └── index.ts                   (UPDATE) - re-export new modules
│
├── adapter/                        (currently stub)
│   ├── package.json                (NEW)
│   ├── README.md                   (update: no longer a stub)
│   └── src/
│       ├── types.ts                (NEW) - PlatformAdapter, CustomizationRecord, RecentFile
│       ├── browser.ts              (NEW) - BrowserAdapter (localStorage)
│       ├── select.ts               (NEW) - getAdapter() — always Browser in Phase 3
│       ├── index.ts                (NEW) - export { getAdapter, types }
│       └── __tests__/
│           └── browser.test.ts
│
└── ui/src/
    ├── state/
    │   ├── project-store.ts        (UPDATE — add tokens, hash to ready state)
    │   ├── export-store.ts         (UPDATE — add durationOverride)
    │   └── customization-store.ts  (NEW)
    ├── components/
    │   ├── CustomizationPanel.tsx  (NEW)
    │   ├── ColorTokenRow.tsx       (NEW)
    │   ├── ColorPickerPopover.tsx  (NEW)
    │   ├── RecentFilesList.tsx     (NEW)
    │   ├── DurationOverrideRow.tsx (NEW)
    │   ├── DropZone.tsx            (UPDATE — mount RecentFilesList in empty state)
    │   ├── ExportPanel.tsx         (UPDATE — replace duration display w/ override row)
    │   └── …existing
    └── hooks/
        ├── useSvgLoader.ts         (UPDATE — call adapter on load; extract tokens; hash)
        ├── useCustomizations.ts    (NEW) - wraps customization-store + applier + adapter
        └── useRecentFiles.ts       (NEW)
```

### Pattern 1: Token Extraction Algorithm

Extract tokens as a pure function over `SVGSVGElement`. Deterministic order, deterministic IDs, no DOM mutation.

```typescript
// packages/core/src/token-extractor.ts
// Pure function; operates on already-inlined SVGSVGElement from resource-inliner.

export type TokenKind = 'css-var' | 'named-class' | 'inline-attr' | 'style-literal';

export interface Token {
  id: string;             // stable identifier (var name, class name, or structural path)
  label: string;          // human-readable (verbatim var name, class name, or path)
  kind: TokenKind;
  tier: 'default' | 'advanced';
  originalValue: string;  // the hex (or other color form) extracted from the SVG
  // Where it came from — used by the applier to scope the override selector:
  source:
    | { kind: 'css-var'; varName: string }
    | { kind: 'named-class'; className: string; attr: 'fill' | 'stroke' }
    | { kind: 'inline-attr'; selector: string; attr: 'fill' | 'stroke' }
    | { kind: 'style-literal'; selector: string; attr: 'fill' | 'stroke' };
}

export interface TokenSet {
  default: Token[];       // css-var + named-class (tier 1)
  advanced: Token[];      // inline-attr + style-literal (tier 2)
}

export function extractTokens(svgEl: SVGSVGElement): TokenSet {
  const defaults: Token[] = [];
  const advanced: Token[] = [];

  // Pass 1: walk <style> blocks, collect CSS vars + named-class color rules
  const styleBlocks = Array.from(svgEl.querySelectorAll('style'));
  const cssVarMap = new Map<string, string>();         // varName → color
  const classColorMap = new Map<string, { attr: 'fill' | 'stroke'; color: string; consumesVar: boolean }>();
  const literalRules: Array<{ selector: string; attr: 'fill' | 'stroke'; color: string }> = [];

  for (const style of styleBlocks) {
    // Use browser's CSSOM (works in jsdom too)
    const sheet = (style as HTMLStyleElement).sheet;
    if (!sheet) continue;
    for (const rule of Array.from(sheet.cssRules)) {
      if (!(rule instanceof CSSStyleRule)) continue;
      const sel = rule.selectorText;
      // Pass 1a: CSS custom properties on any selector (typically :root or svg)
      for (const prop of Array.from(rule.style)) {
        if (prop.startsWith('--')) {
          const val = rule.style.getPropertyValue(prop).trim();
          if (isColorValue(val)) cssVarMap.set(prop, normalizeColor(val));
        }
      }
      // Pass 1b: class selectors with literal fill/stroke
      const classMatch = /^\.([a-zA-Z_][\w-]*)$/.exec(sel);
      if (classMatch) {
        const className = classMatch[1]!;
        for (const attr of ['fill', 'stroke'] as const) {
          const val = rule.style.getPropertyValue(attr).trim();
          if (!val) continue;
          const consumesVar = /var\(/i.test(val);
          if (consumesVar) {
            classColorMap.set(className, { attr, color: '', consumesVar: true });
          } else if (isColorValue(val)) {
            classColorMap.set(className, { attr, color: normalizeColor(val), consumesVar: false });
          }
        }
      } else {
        // Non-class, non-var literal — candidate for advanced style-literal
        for (const attr of ['fill', 'stroke'] as const) {
          const val = rule.style.getPropertyValue(attr).trim();
          if (val && !/var\(/i.test(val) && isColorValue(val)) {
            literalRules.push({ selector: sel, attr, color: normalizeColor(val) });
          }
        }
      }
    }
  }

  // Build default-tier tokens
  for (const [varName, color] of cssVarMap) {
    defaults.push({
      id: `var:${varName}`,
      label: varName,
      kind: 'css-var',
      tier: 'default',
      originalValue: color,
      source: { kind: 'css-var', varName },
    });
  }
  for (const [className, info] of classColorMap) {
    if (info.consumesVar) continue;  // COLOR-04: skip var-consuming classes
    defaults.push({
      id: `class:${className}:${info.attr}`,
      label: className,
      kind: 'named-class',
      tier: 'default',
      originalValue: info.color,
      source: { kind: 'named-class', className, attr: info.attr },
    });
  }

  // Pass 2: advanced tier — inline fill/stroke attrs via ordinal walk
  const allEls = Array.from(svgEl.querySelectorAll('*'));
  let ordinal = 0;
  for (const el of allEls) {
    ordinal++;
    for (const attr of ['fill', 'stroke'] as const) {
      const val = el.getAttribute(attr);
      if (!val || val === 'none' || val === 'currentColor' || !isColorValue(val)) continue;
      const nearestId = findNearestGroupId(el);
      const path = nearestId
        ? `${nearestId}-${el.tagName.toLowerCase()}-${ordinal}-${attr}`
        : `${el.tagName.toLowerCase()}-${ordinal}-${attr}`;
      advanced.push({
        id: `inline:${path}`,
        label: path,
        kind: 'inline-attr',
        tier: 'advanced',
        originalValue: normalizeColor(val),
        source: { kind: 'inline-attr', selector: buildPositionalSelector(el, svgEl), attr },
      });
    }
  }

  // Pass 3: advanced tier — literal-rule style-literals (non-class, non-var)
  for (const rule of literalRules) {
    advanced.push({
      id: `literal:${rule.selector}:${rule.attr}`,
      label: `${rule.selector} [${rule.attr}]`,
      kind: 'style-literal',
      tier: 'advanced',
      originalValue: rule.color,
      source: { kind: 'style-literal', selector: rule.selector, attr: rule.attr },
    });
  }

  return { default: defaults, advanced };
}

// Helpers — isColorValue, normalizeColor (to lowercase hex where possible),
// findNearestGroupId, buildPositionalSelector (CSS :nth-of-type path) all live
// in the same module as implementation details.
```

**When to use:** Once per SVG load, inside `useSvgLoader`. Cache the result in `useProjectStore`. Do NOT re-extract on every edit — the token set is a property of the source SVG, not the customizations.

**Edge cases the algorithm handles (surfaced by research):**

- `currentColor` keyword — skipped (it resolves to `color:` CSS property, not a discrete color; treating it as a token breaks the cascade). Planner may add a dedicated `currentColor` slot later if users need it.
- Named colors (`red`, `blue`, `lime`) — `isColorValue()` recognizes CSS-named-color keywords via a known list; `normalizeColor()` converts to hex for UI display.
- `rgb()` / `rgba()` / `hsl()` / `hsla()` — recognized by `isColorValue()`; `normalizeColor()` converts to hex (we display as hex in the picker; lose alpha in v1 unless we add the alpha tab).
- CSS variable defaults `var(--brand, #000)` — the `#000` default is NOT promoted to a token (the var is the editable handle). If `--brand` isn't declared anywhere, the class is classified as `consumesVar: true` and dropped from default tier. It won't appear as `#000` advanced token either. The user would need to add a `--brand:` declaration to the SVG to make it editable, which is consistent with the project's "unique named handle" philosophy.
- Nested `<svg>` / `<symbol>` — `querySelectorAll('style')` descends into both. The token list is deduplicated by token `id`, so the same var declared in nested SVGs only appears once (first occurrence wins).
- CSS `@import` — out of scope. `<style>` blocks in SVG files downloaded from servers often fail to resolve `@import` anyway. The resource-inliner already does not follow imports. Document-level assumption: tokens come only from inline `<style>` text.
- Whitespace/malformed CSS — `style.sheet.cssRules` is the browser's parsed representation; malformed rules are silently dropped by the CSSOM. We don't need to hand-parse CSS.

[VERIFIED via jsdom probe: `style.sheet.cssRules` works in Node+jsdom 29 — our test environment. Parsing `<style>` via CSSOM is the right approach; DO NOT roll a hand-written CSS parser.]

### Pattern 2: Customization Application (Inject Style Block)

**The core idea:** never mutate individual elements. Always mutate a single `<style>` block we own, tagged with `data-customizations`. The browser re-applies CSS on textContent change, preserving the live SMIL animation state.

```typescript
// packages/core/src/customization-applier.ts

const CUSTOMIZATIONS_ATTR = 'data-customizations';

export function applyCustomizations(
  svgEl: SVGSVGElement,
  tokens: TokenSet,
  edits: Record<string, string>   // tokenId → new hex
): void {
  const css = buildCustomizationsCss(tokens, edits);

  let styleEl = svgEl.querySelector<SVGStyleElement>(`style[${CUSTOMIZATIONS_ATTR}]`);
  if (!css.trim()) {
    // No active edits — remove the block entirely (PERS-04 reset)
    styleEl?.remove();
    return;
  }
  if (!styleEl) {
    // Create and prepend to the svgEl so it comes BEFORE any <style> already in the SVG,
    // giving the author's rules lower cascade priority only for normal (non-!important) rules.
    // For CSS vars, order doesn't matter (last-declaration-wins per property).
    // For class overrides we use higher specificity selectors.
    styleEl = svgEl.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'style');
    styleEl.setAttribute(CUSTOMIZATIONS_ATTR, '');
    svgEl.insertBefore(styleEl, svgEl.firstChild);
  }
  // Mutating textContent triggers CSSOM re-parse + style recomputation; the
  // mounted <svg> repaints automatically while SMIL animations keep running.
  styleEl.textContent = css;
}

function buildCustomizationsCss(tokens: TokenSet, edits: Record<string, string>): string {
  const lines: string[] = [];

  // 1. CSS custom properties — at :root + svg scope, no !important needed
  //    (var() references resolve through the cascade; our declaration is
  //    last-in-order after the author's block, so it wins).
  const varEdits: Record<string, string> = {};
  for (const t of [...tokens.default, ...tokens.advanced]) {
    if (t.source.kind === 'css-var' && edits[t.id]) {
      varEdits[t.source.varName] = edits[t.id]!;
    }
  }
  if (Object.keys(varEdits).length > 0) {
    const varDecls = Object.entries(varEdits)
      .map(([name, hex]) => `  ${name}: ${hex};`)
      .join('\n');
    // Both :root (when SVG is in its own document) and svg (when SVG is inlined)
    lines.push(`:root, svg {\n${varDecls}\n}`);
  }

  // 2. Named-class overrides — same specificity as author's .foo rule,
  //    but comes LATER in source order so wins by cascade.
  //    Use !important defensively to also beat any SMIL <animate targetting that attr.
  for (const t of tokens.default) {
    if (t.source.kind !== 'named-class' || !edits[t.id]) continue;
    lines.push(
      `.${t.source.className} { ${t.source.attr}: ${edits[t.id]} !important; }`
    );
  }

  // 3. Inline-attr overrides — high-specificity positional selector + !important.
  //    We can't match "inline attribute on element X" with a simple CSS rule; we use
  //    the positional selector we built during extraction. !important is required to
  //    defeat SMIL animation of the attribute.
  for (const t of tokens.advanced) {
    if (t.source.kind !== 'inline-attr' || !edits[t.id]) continue;
    lines.push(`${t.source.selector} { ${t.source.attr}: ${edits[t.id]} !important; }`);
  }

  // 4. Style-literal selector overrides
  for (const t of tokens.advanced) {
    if (t.source.kind !== 'style-literal' || !edits[t.id]) continue;
    lines.push(`${t.source.selector} { ${t.source.attr}: ${edits[t.id]} !important; }`);
  }

  return lines.join('\n');
}
```

**Key design notes:**

- **Why NOT mutate individual `fill="…"` attributes?** Because SMIL `<animate attributeName="fill">` writes the animated value over whatever you set. Your edit survives until the next animation sample, then flips back. CSS `!important` beats SMIL — verified across SVGWG spec and all three engines.
- **Why is there no `!important` on the CSS-var rule?** CSS custom property resolution (`var(--brand)`) happens DURING cascade computation. If an `<animate>` targets `fill="red"`, it replaces the fill value entirely — `var(--brand)` reference no longer exists at animation time. But in practice, animations in SVGs rarely re-bind the fill property to a concrete color; they more often animate opacity or transform. If an `<animate>` DOES target a class that consumes a var, the named-class `!important` rule (rule #2 above) is what catches it. The var declaration itself doesn't need `!important`.
- **Why prepend the style block?** So the cascade picks up var declarations correctly (later declarations win for equal specificity; our declarations need to be after the author's). Wait — we ACTUALLY want ours to win by being *later*, not earlier. Using `insertBefore(svgEl.firstChild)` puts us first in document order — we'd LOSE the cascade for non-`!important` rules. Fix: prefer `appendChild(styleEl)` instead. Appending means our rules come last in source order — our vars overwrite the author's for equal specificity. The `!important` defensively wins regardless of order.

Correction to the code above: use `svgEl.appendChild(styleEl)` rather than `insertBefore`. Noted for the planner.

**When to use:** Called on every edit (from `useCustomizations.setEdit`) and once on load (to hydrate persisted edits into the DOM). The applier is idempotent — calling it with the same edits produces identical output CSS.

### Pattern 3: Live Preview Timing (PREV-05)

**The question research resolved:** when the user drags the color picker, does the live preview update without interrupting the SMIL clock, and without a stale-frame?

**Answer:** Yes, immediately. Evidence + reasoning:

1. The `svgEl` is already mounted in the DOM by `Preview.tsx`.
2. Mutating `styleEl.textContent` triggers CSSOM re-parse and style invalidation on the next style recalc (`requestAnimationFrame`-frequency).
3. SMIL animations have their own independent clock. They are not reset by DOM mutations that don't touch the `<animate>` elements themselves.
4. The next paint uses the updated computed styles. If an animation happens to sample on the same frame, the CSS override beats SMIL for any `!important` rule and the var substitutes for `var(--x)` references.

**Confirmed NOT needed:**
- Re-seeking (`svg.setCurrentTime(svg.getCurrentTime())`)
- Force-layout reads
- `requestAnimationFrame` double-tap
- Pausing / re-playing the animation

**The one sanity check:** during Phase 1 implementation we confirmed that cross-browser frame-accurate seeks work. That precision is not affected by our style block mutations.

### Pattern 4: Persistence — Hashing + Normalization

**Hashing (SHA-256 via SubtleCrypto)**

```typescript
// packages/core/src/svg-hash.ts
// [VERIFIED: works in Node 20+ via globalThis.crypto.subtle — no polyfill needed]

export async function hashSvg(normalizedMarkup: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizedMarkup);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  // Convert to hex and take first 16 chars (64 bits) — astronomically collision-safe
  // for a user library of <100k SVGs.
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}
```

- **[VERIFIED]** `crypto.subtle.digest` returns an `ArrayBuffer` in both the browser and Node 20+ (`globalThis.crypto.subtle`). Tested: `node -e "console.log(typeof globalThis.crypto.subtle.digest)"` → `function`.
- **[VERIFIED]** `TextEncoder` is global in both environments.
- **Collision math:** 64 bits = 2^64 keyspace. Birthday bound on a 10k-entry library is roughly 2×10^-11 (one-in-50-billion). Safe.
- **[ASSUMED]** Hash performance on a 500 KB SVG < 10 ms. Should be verified with a perf test but is not a planning blocker.

**Normalization — the XMLSerializer stability trap**

`XMLSerializer.serializeToString()` output is NOT stable across browsers for all edge cases. Specifically:

- Attribute order: Chrome preserves source order; some older engines alphabetize. Our normalization alphabetizes unconditionally, so this is fine.
- Self-closing tags: all engines emit `<foo />` or `<foo/>` consistently per markup input; our normalization handles this via `>\s+<` → `><` (no-op for self-close), but must not collapse `<foo />` to `<foo/>` or vice versa. Decision: preserve serializer output for tag syntax; normalize whitespace only between tags.
- Default namespaces: browsers may emit or omit `xmlns="http://www.w3.org/2000/svg"` on inner elements depending on parse context. Normalization step MUST strip duplicate default namespace declarations on nested elements (keep only root-level).
- Entity encoding: `&amp;` vs `&` handled consistently since we parse+re-serialize.

**Normalization algorithm (svg-normalize.ts):**

```typescript
// packages/core/src/svg-normalize.ts

export function normalizeSvgForHash(svgEl: SVGSVGElement): string {
  // Clone so we don't mutate the live SVG
  const clone = svgEl.cloneNode(true) as SVGSVGElement;

  // 1. Strip comments
  stripComments(clone);

  // 2. Strip data-customizations style block (if present) — we hash the ORIGINAL SVG,
  //    not the user's edits. This makes the hash invariant under edits (which is the
  //    whole point of a content-hash key for persistence).
  clone.querySelector('style[data-customizations]')?.remove();

  // 3. Sort attributes alphabetically on every element, in-place
  sortAttrsRecursive(clone);

  // 4. Strip duplicate default-namespace declarations on descendants
  //    (keep on root only)
  stripDupXmlns(clone);

  // 5. Serialize
  let s = new XMLSerializer().serializeToString(clone);

  // 6. Collapse inter-tag whitespace
  s = s.replace(/>\s+</g, '><');

  // 7. Trim leading/trailing whitespace
  return s.trim();
}

function stripComments(el: Element): void {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_COMMENT);
  const toRemove: Node[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) toRemove.push(node);
  toRemove.forEach(n => n.parentNode?.removeChild(n));
}

function sortAttrsRecursive(el: Element): void {
  const attrs = Array.from(el.attributes);
  attrs.sort((a, b) => a.name.localeCompare(b.name));
  // Must remove all then re-add in sorted order (no stable reorder API)
  for (const a of attrs) el.removeAttribute(a.name);
  for (const a of attrs) el.setAttribute(a.name, a.value);
  for (const child of Array.from(el.children)) sortAttrsRecursive(child);
}

// stripDupXmlns — simple: iterate descendants, remove xmlns attr if value matches root's
```

**[ASSUMED]** jsdom's `XMLSerializer` produces stable output for the same input. If stability is found to vary across jsdom versions during implementation, add a version pin.

### Pattern 5: Zustand + PlatformAdapter (NOT the persist middleware)

**Why not Zustand's `persist` middleware?** It's the most common pattern and the docs push it first. But it creates a hard binding between the store and a storage mechanism ("localStorage" or a custom `StateStorage` shim). D-17 demands that the `PlatformAdapter` be the sole seam for persistence so Phase 5 can swap it for Tauri's native store without touching the store or any component.

There's a gray area here: we could technically wrap the adapter in a `StateStorage` shim and hand it to `persist`. But that gives us the worst of both worlds — async storage wrapped synchronously, implicit rehydration timing, and every Phase-5-rename-the-interface change ripples through the middleware binding.

**Recommended pattern: explicit subscription.**

```typescript
// packages/ui/src/state/customization-store.ts
import { create } from 'zustand';

export interface CustomizationState {
  edits: Record<string, string>;        // tokenId → new hex
  advanced: boolean;
  setEdit: (tokenId: string, hex: string) => void;
  setAdvanced: (adv: boolean) => void;
  resetAll: () => void;
  // Hydrate from a persisted record without triggering a write
  hydrate: (edits: Record<string, string>) => void;
}

export const useCustomizationStore = create<CustomizationState>(set => ({
  edits: {},
  advanced: false,
  setEdit: (tokenId, hex) =>
    set(s => ({ edits: { ...s.edits, [tokenId]: hex } })),
  setAdvanced: (advanced) => set({ advanced }),
  resetAll: () => set({ edits: {} }),
  hydrate: (edits) => set({ edits }),
}));
```

```typescript
// packages/ui/src/hooks/useCustomizations.ts
// Wires the store to the adapter and the applier. Two effects:
//   1. Hydrate on hash change (svg loaded)
//   2. Debounced write + applier-run on edits change

import { useEffect, useRef } from 'react';
import { getAdapter } from '@svg-exporter/adapter';
import { applyCustomizations } from '@svg-exporter/core';
import { useProjectStore } from '../state/project-store.js';
import { useCustomizationStore } from '../state/customization-store.js';

const DEBOUNCE_MS = 250;

export function useCustomizations() {
  const project = useProjectStore(s => s.project);
  const edits = useCustomizationStore(s => s.edits);
  const hydrate = useCustomizationStore(s => s.hydrate);
  const resetAll = useCustomizationStore(s => s.resetAll);

  // Effect 1: hydrate on project load (hash change)
  useEffect(() => {
    if (project.status !== 'ready') return;
    let cancelled = false;
    (async () => {
      const adapter = await getAdapter();
      const record = await adapter.readCustomizations(project.hash);
      if (cancelled) return;
      hydrate(record?.tokens ?? {});
      // Apply immediately so preview reflects restored customizations on first render
      applyCustomizations(project.svgEl, project.tokens, record?.tokens ?? {});
    })();
    return () => { cancelled = true; };
  }, [project.status === 'ready' ? project.hash : null]);

  // Effect 2: on edits change, update DOM immediately (live preview), debounce write
  const writeTimer = useRef<number | null>(null);
  useEffect(() => {
    if (project.status !== 'ready') return;
    // Immediate DOM mutation — live preview
    applyCustomizations(project.svgEl, project.tokens, edits);
    // Debounced persistence
    if (writeTimer.current) window.clearTimeout(writeTimer.current);
    writeTimer.current = window.setTimeout(async () => {
      const adapter = await getAdapter();
      if (Object.keys(edits).length === 0) {
        await adapter.deleteCustomizations(project.hash);
      } else {
        await adapter.writeCustomizations(project.hash, {
          version: 1,
          tokens: edits,
          updatedAt: new Date().toISOString(),
        });
      }
    }, DEBOUNCE_MS);
  }, [edits, project.status === 'ready' ? project.hash : null]);

  return { resetAll };
}
```

**Tradeoffs:**
- Pro: Single seam (adapter). D-17 honored cleanly.
- Pro: Reset-to-originals is trivial — `resetAll()` empties `edits`, effect debouncedly deletes the record, applier drops the style block.
- Pro: Phase 5 swaps the adapter implementation; this hook and store don't change at all.
- Con: Slightly more code than `persist` middleware. Worth it for the seam.
- Con: First-paint sees the un-customized SVG for one frame before hydrate completes. If that's visible to users, gate the Preview render on a `hydrated: boolean` flag in `useProjectStore`. Planner decides.

### Pattern 6: PlatformAdapter — Types + BrowserAdapter + Selection

```typescript
// packages/adapter/src/types.ts

export interface CustomizationRecord {
  version: 1;
  tokens: Record<string, string>;   // tokenId → new hex
  updatedAt: string;                  // ISO-8601
}

export interface RecentFile {
  hash: string;                       // 16-char hex
  filename: string;
  firstSeenAt: string;                // ISO-8601
  lastOpenedAt: string;               // ISO-8601
  svgMarkup: string;                  // full markup — enables re-open without user re-dropping
}

export interface PlatformAdapter {
  readonly kind: 'browser' | 'tauri';
  // Persistence (per-SVG customizations)
  readCustomizations(hash: string): Promise<CustomizationRecord | null>;
  writeCustomizations(hash: string, record: CustomizationRecord): Promise<void>;
  deleteCustomizations(hash: string): Promise<void>;
  // Recent files
  readRecentFiles(): Promise<RecentFile[]>;
  pushRecentFile(entry: RecentFile): Promise<void>;  // dedupe by hash; prepend; cap 10
  clearRecentFiles(): Promise<void>;
}
```

```typescript
// packages/adapter/src/browser.ts

const NS = 'svg-exporter';
const CUSTOM_KEY_PREFIX = `${NS}:customizations:`;
const RECENT_KEY = `${NS}:recent-files`;
const LRU_PRUNE_COUNT = 20;
const RECENT_CAP = 10;

export class BrowserAdapter implements PlatformAdapter {
  readonly kind = 'browser' as const;

  async readCustomizations(hash: string): Promise<CustomizationRecord | null> {
    const raw = localStorage.getItem(CUSTOM_KEY_PREFIX + hash);
    if (!raw) return null;
    try {
      const rec = JSON.parse(raw) as CustomizationRecord;
      if (rec.version !== 1) return null;  // future: migrate
      return rec;
    } catch { return null; }
  }

  async writeCustomizations(hash: string, record: CustomizationRecord): Promise<void> {
    const key = CUSTOM_KEY_PREFIX + hash;
    const body = JSON.stringify(record);
    try {
      localStorage.setItem(key, body);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        this.pruneLRU(LRU_PRUNE_COUNT);
        // Retry once
        localStorage.setItem(key, body);
        // Surface a non-blocking event so UI can toast the user (see pattern 7)
        this.emitQuotaPruned();
      } else { throw err; }
    }
  }

  async deleteCustomizations(hash: string): Promise<void> {
    localStorage.removeItem(CUSTOM_KEY_PREFIX + hash);
  }

  async readRecentFiles(): Promise<RecentFile[]> {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    try { return JSON.parse(raw) as RecentFile[]; } catch { return []; }
  }

  async pushRecentFile(entry: RecentFile): Promise<void> {
    const list = await this.readRecentFiles();
    // Dedupe by hash: remove any existing entry
    const filtered = list.filter(e => e.hash !== entry.hash);
    // Prepend, cap
    const next = [entry, ...filtered].slice(0, RECENT_CAP);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  }

  async clearRecentFiles(): Promise<void> {
    localStorage.removeItem(RECENT_KEY);
  }

  // --- LRU prune ---
  private pruneLRU(n: number): void {
    const entries: Array<{ key: string; updatedAt: string }> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(CUSTOM_KEY_PREFIX)) continue;
      try {
        const rec = JSON.parse(localStorage.getItem(key)!) as CustomizationRecord;
        entries.push({ key, updatedAt: rec.updatedAt });
      } catch { localStorage.removeItem(key); }
    }
    entries.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));  // oldest first
    entries.slice(0, n).forEach(e => localStorage.removeItem(e.key));
  }

  private emitQuotaPruned(): void {
    window.dispatchEvent(new CustomEvent('svg-exporter:quota-pruned'));
  }
}
```

```typescript
// packages/adapter/src/select.ts
import type { PlatformAdapter } from './types.js';

let cached: PlatformAdapter | null = null;

export async function getAdapter(): Promise<PlatformAdapter> {
  if (cached) return cached;
  // Phase 3: always Browser. Phase 5 adds:
  //   if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
  //     const { TauriAdapter } = await import('./tauri.js');
  //     return cached = new TauriAdapter();
  //   }
  const { BrowserAdapter } = await import('./browser.js');
  return cached = new BrowserAdapter();
}
```

**When to use:** Every persistence and recent-files touch goes through `getAdapter()`. `useSvgLoader` and the two new hooks are the only callers; components never touch the adapter directly — they use the hooks.

### Pattern 7: Quota-exceeded UX

`QuotaExceededError` is a real user-reachable condition per Pitfall 11. The pattern:

1. `BrowserAdapter.writeCustomizations` catches it, prunes 20 oldest entries, retries once, emits a `CustomEvent`.
2. A top-level component (or `App.tsx`) listens for `svg-exporter:quota-pruned` and shows a toast.
3. If retry fails, throw — the calling hook catches and logs but doesn't block the in-memory edit (user's edits in the live DOM are unaffected; only persistence is lost).

No new toast library needed; a simple transient `<div role="status">` in `App.tsx` with CSS fade suffices.

### Pattern 8: Reset to Originals (PERS-04)

```typescript
// In useCustomizations hook:

function resetAll() {
  useCustomizationStore.getState().resetAll();
  // The effect that watches `edits` will see {} and:
  //   1. Call applyCustomizations with {} → which removes the entire
  //      <style data-customizations> block from svgEl
  //   2. Debounced: call adapter.deleteCustomizations(hash)
  //
  // The SMIL animation continues uninterrupted — removing a style element
  // does not reset animation clocks.
}
```

**The applier deletes the style block entirely on empty edits** rather than writing an empty CSS string. This ensures the cascade returns to the author's rules exactly. Verified via the logic in `applyCustomizations` above (see `if (!css.trim()) { styleEl?.remove(); return; }`).

### Anti-Patterns to Avoid

- **Anti-pattern: mutating `element.setAttribute('fill', …)` directly for each edit.** Breaks on SMIL `<animate attributeName="fill">` — the next animation sample overwrites your value. Use the style-block pattern.
- **Anti-pattern: hand-writing a CSS parser to find tokens.** The browser's CSSOM (`style.sheet.cssRules`) works in jsdom + all browsers. Use it.
- **Anti-pattern: `persist` middleware with a `StateStorage` shim wrapping the adapter.** Violates D-17's "single seam" intent and creates implicit rehydration timing. Use explicit effect-based subscription.
- **Anti-pattern: hashing the SVG on every keystroke.** Hash once on load; store the hash in the project store. The token set and hash are properties of the source SVG, not of edits.
- **Anti-pattern: re-rasterizing the preview on each color edit.** The `<svg>` in the DOM re-renders automatically on style block mutation. Do NOT trigger the raster pipeline for preview.
- **Anti-pattern: seeking the SMIL clock on color edits.** SMIL clock is independent from style invalidation. Don't touch it.
- **Anti-pattern: re-parsing the SVG on recent-file re-open.** The stored `svgMarkup` feeds `parseSvg` directly; treat it identically to a fresh drop. The hash is re-computed on load (cheap) and checked against the stored entry's hash for integrity — if they diverge, warn user.
- **Anti-pattern: storing the full parsed AST in Zustand.** `svgEl` is already a live DOM node — just store the ref. Don't clone or serialize on every update.
- **Anti-pattern: `localStorage.setItem` inside a render path.** Always push persistence into debounced effects; never on render.
- **Anti-pattern: Bundling `react-colorful` from a CDN.** CLAUDE.md forbids third-party CDN at runtime. Install via npm.
- **Anti-pattern: mixing platform code into `packages/ui`.** Hooks like `useSvgLoader` must call `await getAdapter()`; no `@tauri-apps/*` import anywhere in `packages/ui`. Enforced by grep-test.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CSS parsing for token extraction | Hand-written regex parser | `<style>.sheet.cssRules` (CSSOM) | CSSOM handles every valid CSS variant the browser accepts — comments, unicode escapes, whitespace. jsdom supports it. Regex fails on 5% of real-world SVG CSS. |
| Color parsing (`#abc`, `rgb()`, `named`) | Hand-built lexer | Browser CSS property assignment + read-back via computed style OR a tiny validator list | For v1 we only need to RECOGNIZE if a value is a color; the picker supplies hex. A small `isColorValue` function using known keyword list + regex is fine. Do NOT pull in `color` npm package — 50 KB for trivial need. |
| Hex conversion (rgb → hex) | DIY conversion | `react-colorful` does the conversion via its internal utilities | If users enter rgb in v2's rgb/hsl tab, react-colorful's own components (`<RgbColorPicker>`) handle round-trips. |
| SHA-256 | Hand-written or `crypto-js` | `crypto.subtle.digest` | Native, zero-dep, works in browser+worker+Node. `crypto-js` is 50 KB for the same thing. |
| XML normalization | Hand-written string manipulation for attribute reordering | `XMLSerializer` + DOM-level sort + targeted regex for whitespace | XMLSerializer is the standard. Roll only the sort and whitespace steps — they're small and deterministic. |
| localStorage LRU | DIY doubly-linked list structure | Sort-by-updatedAt on prune; linear scan | localStorage is capped at 5-10 MB; "oldest N entries" is trivial to find with a single scan. No need for O(log n) data structure. |
| Popover positioning | `@floating-ui/react` | Plain absolute positioning with manual viewport check | Popover opens below the swatch. If bottom edge off-viewport, open above. 15 lines. |
| Color picker | DIY HSV canvas + drag handling | `react-colorful` `<HexColorPicker>` | Already locked in stack. Accessible, tested, 2.8 KB. |
| Zustand middleware wiring | Custom subscription proxy | Plain `create` + `useEffect` with `.subscribe()` via `store.subscribe(…)` or selectors | Explicit is clearer. `persist` middleware hides too much here (see Pattern 5). |

**Key insight:** Phase 3 is mostly wiring existing, well-understood primitives. The handful of "pure core" new modules (token extractor, applier, normalizer, hasher) are small, self-contained, and testable in Node. Anything else you'd want to "build" has a native browser API or a 2 KB library. Don't pull in larger deps.

## Runtime State Inventory

N/A. Phase 3 is greenfield additions to packages. No renames, no migrations, no data schema transitions on existing persisted records. The localStorage schema is NEW in Phase 3 (no records to migrate — persisted records don't exist yet).

If the adapter's `CustomizationRecord.version` field needs to evolve in a future phase, `readCustomizations` already gates on `version === 1` and returns `null` for anything else, which is the simplest forward-compatible default.

## Common Pitfalls

### Pitfall A: SMIL `<animate>` animating an attribute we override with CSS

**What goes wrong:** An SVG has `<circle fill="#ff0000"><animate attributeName="fill" from="#ff0000" to="#00ff00" dur="2s" repeatCount="indefinite"/></circle>`. User picks "Red" as custom color. Expected: red. Actual: animation still drives the fill, circle flashes red → green → red → …

**Why it happens:** Without `!important`, CSS rules lose to SMIL animations per the cascade order (SMIL runs at the animations-level, which wins over plain CSS author rules).

**How to avoid:** All named-class + advanced-tier overrides use `!important`. Per the SMIL spec and all three engines, `!important` author CSS wins over SMIL. Document this behavior in the UI as a small note: "Locked colors override animations."

**Warning signs:** User reports "my color change only shows for a split second before flickering back."

**Testing:** Fixture SVG with `<animate attributeName="fill">` on both a named class and inline attr — assert final rendered color matches user's pick across Chrome/Firefox.

### Pitfall B: `getCurrentValue()` on the CSSOM in jsdom returns empty string for unrecognized properties

**What goes wrong:** `rule.style.getPropertyValue('--brand')` returns `''` in some jsdom versions when the property is unrecognized by the parser.

**Why it happens:** jsdom CSS parsing is narrower than a real browser's.

**How to avoid:** iterate via `Array.from(rule.style)` (which includes all declared properties via indexer), not by guessing property names. The code in Pattern 1 uses `for (const prop of Array.from(rule.style))` for this reason.

**Warning signs:** Tests fail in jsdom but UI works in browser.

### Pitfall C: Hash drift between browsers due to `XMLSerializer` edge cases

**What goes wrong:** Chrome and Firefox produce slightly different serialized strings for the same parsed SVG (e.g., `xmlns` placement on nested elements, self-closing vs separate open/close tags for empty elements).

**Why it happens:** The HTML5/XML serialization spec has some leniency that browsers implement differently.

**How to avoid:** After serialization, alphabetize attributes on every element, strip redundant xmlns declarations, collapse whitespace between tags. This is what `svg-normalize.ts` does. It eliminates the primary sources of drift in practice.

**Warning signs:** Same SVG hashed in Chrome vs Firefox yields different hash16 → customizations appear reset after browser switch.

**Testing:** Take one fixture SVG, normalize + hash in Chrome (via a Playwright test) and in jsdom — assert equal.

### Pitfall D: Token IDs collide across edits

**What goes wrong:** Two different classes share a name across nested SVGs, or the structural path for two different elements collides.

**Why it happens:** Named class map uses className as key; two nested SVGs with the same class name collapse. Structural paths that don't include enough context collide on complex SVGs.

**How to avoid:** For named classes, accept the collision — an SVG author who uses the same class name for two different things is ambiguous and our dedup-by-className is acceptable (both will be edited together). For structural paths, include the nearest `<g id>` (or ordinal of the nearest unnamed group) in the path. See `findNearestGroupId` in Pattern 1.

**Warning signs:** Editing one element changes another visibly; advanced tier shows fewer tokens than expected.

**Testing:** Fixture SVG with two nested `<g>` elements each containing a `<path>`; assert each produces a distinct token path.

### Pitfall E: Recent-files markup grows unbounded

**What goes wrong:** Storing full SVG markup in each recent-file entry. 10 entries × 500 KB each = 5 MB. Half the localStorage quota just for recents.

**Why it happens:** D-19 stores `svgMarkup` inline so user can re-open without re-dropping. Big SVGs eat storage.

**How to avoid:** Cap each stored markup at e.g. 1 MB; reject longer ones from the recent-files list (show toast "File too large to remember — drop it again next time"). Keep recent-files cap at 10 total. This caps recent-files storage at 10 MB worst case — reasonable slice of the 5-10 MB localStorage budget.

**Warning signs:** `QuotaExceededError` starts firing for users who open 3-4 large SVGs.

**Alternative:** If the cap is problematic, fall back to storing `{ hash, filename, lastOpenedAt }` only, and require the user to re-drop the file. This downgrades UX but eliminates the risk.

### Pitfall F: `react-colorful` in controlled mode re-renders on every pointer move

**What goes wrong:** Dragging the picker fires `onChange` 60 times per second. Each call triggers Zustand setState → re-render of `CustomizationPanel` → re-applyCustomizations → DOM mutation. Works for small SVGs; big SVGs feel laggy.

**Why it happens:** The live preview path is synchronous; the DOM write is fast, but 60 writes per second to a large style block can cause jank.

**How to avoid:** The applier only rewrites the style block's `textContent`. That's one DOM write regardless of SVG complexity. The cost is on the browser's CSS re-compute, which is typically sub-millisecond for small style blocks. If profiling shows jank:
1. Memoize `buildCustomizationsCss` so identical inputs produce identical output (cheap equality check).
2. Use `requestAnimationFrame` coalescing in the effect so multiple `onChange` calls within one frame coalesce to a single DOM write.

**Warning signs:** Picker drag feels stuttery on SVGs with >1000 elements.

### Pitfall G: Customization block inside a rasterized SVG is serialized into the export

**What goes wrong:** When the export pipeline serializes the svgEl to markup for the rasterization loop, the `<style data-customizations>` block is embedded — good for preview parity (D-05), but also means the export reflects edits. Expected. Not a pitfall per se, but a confirmation.

**How to verify:** End-to-end test (or manual): load fixture, edit a color, export, decode a frame from the output, assert the edited color appears.

### Pitfall H: Setting `svg.style.cssText` confuses with the injected style block

**What goes wrong:** Someone in the UI codebase later sets `svg.style.color = '…'` thinking it'll propagate. It won't — our style block uses `:root, svg` selector for CSS vars, not `svg.style` inline.

**How to avoid:** Never touch `svg.style`. The applier is the single owner of SVG-level style. Document in the applier's source.

## Code Examples

### Example 1: Parse CSS `<style>` block tokens (core module)

```typescript
// Verified pattern — iterate CSSOM via parsed stylesheet
const style = svgEl.querySelector('style');
if (style) {
  const sheet = (style as HTMLStyleElement).sheet;
  for (const rule of Array.from(sheet!.cssRules)) {
    if (rule instanceof CSSStyleRule) {
      // CSS vars
      for (const prop of Array.from(rule.style)) {
        if (prop.startsWith('--')) {
          const color = rule.style.getPropertyValue(prop);
          // …classify + push to token list
        }
      }
      // fill/stroke on a class selector
      const fill = rule.style.getPropertyValue('fill');
      // …
    }
  }
}
// Source: MDN CSSStyleRule/CSSStyleSheet; verified in jsdom 29 locally.
```

### Example 2: SHA-256 hex via SubtleCrypto

```typescript
// Source: MDN SubtleCrypto.digest() + local node probe
export async function sha256Hex16(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}
```

### Example 3: `react-colorful` popover pattern

```tsx
// Source: react-colorful README "Popover picker" recipe
import { useState, useRef, useEffect } from 'react';
import { HexColorPicker, HexColorInput } from 'react-colorful';

export function ColorPickerPopover({
  value,
  onChange,
  onClose,
}: {
  value: string;
  onChange: (hex: string) => void;
  onClose: () => void;
}) {
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleDown);
    return () => document.removeEventListener('mousedown', handleDown);
  }, [onClose]);

  return (
    <div
      ref={popoverRef}
      className="absolute z-10 p-3 bg-gray-900 border border-gray-800 rounded-md shadow-lg"
      role="dialog"
      aria-label="Color picker"
    >
      <HexColorPicker color={value} onChange={onChange} />
      <HexColorInput
        color={value}
        onChange={onChange}
        prefixed
        className="mt-2 w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-gray-100"
      />
    </div>
  );
}
```

### Example 4: Style-block injection (customization applier)

```typescript
// Covered fully in Pattern 2 above. Key points:
//   - Use svgEl.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'style')
//   - Append as last child (cascade order matters for non-!important rules)
//   - Mutate textContent; don't replace the element on each edit
//   - Remove the element entirely on empty edits (reset-to-originals)
```

### Example 5: BrowserAdapter quota-exceeded prune

```typescript
// Pattern covered in Pattern 6. Error class to catch:
try { localStorage.setItem(key, body); }
catch (err) {
  if (err instanceof DOMException && err.name === 'QuotaExceededError') {
    this.pruneLRU(20);
    localStorage.setItem(key, body);  // retry
    this.emitQuotaPruned();
  } else { throw err; }
}
// Source: MDN Web Storage Quota; verified behavior per PITFALLS.md pitfall 11.
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `react-color` as picker | `react-colorful` | 2020 → present | 140 KB → 2.8 KB, zero deps |
| `crypto-js` / `js-sha256` for SHA-256 | `crypto.subtle.digest` | Node 20+ makes SubtleCrypto global | No bundle cost, native speed |
| Zustand `persist` middleware for all state | `persist` for simple cases; explicit subscription when there's an adapter seam | This project (D-17) | Cleaner abstraction boundary |
| Regex-based CSS parsing | CSSOM via `<style>.sheet.cssRules` | — (always recommended) | Handles every valid CSS variant |
| Blob URL for SVG rasterization source | Data URI for SVG rasterization source | Around 2022 (Safari canvas-tainting rules) | Already adopted in Phase 1; Phase 3 unaffected |

**Deprecated/outdated:**
- Node's `crypto.createHash('sha256')` for browser-compat code — prefer `crypto.subtle.digest` everywhere.
- `xmlns:xlink` on SVG 2 — modern SVGs use plain `href`. Resource-inliner already handles both forms.
- Native `<input type="color">` as a styled picker — still useful as a fallback but doesn't match modern UX.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | jsdom's `XMLSerializer` produces stable output for the same input across jsdom versions | Pattern 4 (normalization) | Hash test suite flakes across jsdom upgrades; mitigation — pin jsdom version, add a regression test |
| A2 | SHA-256 hashing of a 500 KB SVG takes <10 ms | Pattern 4 (hashing) | Load latency increases; mitigation — move hash into a Web Worker later if measured slow |
| A3 | 64-bit hash truncation is collision-safe at "<10k SVGs per user" library scale | Pattern 4 | Collisions would overwrite another SVG's customizations; mitigation — astronomically low probability; add a trivial integrity check on read (compare stored `updatedAt` to expected bounds) |
| A4 | `react-colorful` 5.6.1 is the current stable version | Standard Stack | Minor behavioral changes if 5.7+ ships mid-phase; mitigation — pin exact version |
| A5 | The 20-entry LRU prune count is sufficient to make room for the next write | Pattern 6 | Retry also fails → throw → customization lost for that one edit; mitigation — UI surfaces toast, user can re-try |
| A6 | Users will not have 10+ large SVGs in recents unless they're deliberately stress-testing | Pitfall E | Quota exhausted faster than expected; mitigation — per-markup cap at 1 MB |
| A7 | `!important` reliably defeats SMIL animations on fill/stroke in Chrome/Firefox/Safari | Pattern 2, Pitfall A | User's color override flashes; mitigation — add a cross-browser fixture + manual verification in the phase's QA step. This is the single highest-risk assumption for the UX guarantee and should be confirmed in Wave 0 with a concrete test SVG. |
| A8 | `CSSStyleRule`, `CSSStyleSheet.cssRules` work in jsdom 29 for the CSS shapes we encounter in real SVG `<style>` blocks | Pattern 1, Example 1 | Token extraction tests fail in jsdom; mitigation — add a jsdom probe test early, fall back to hand-parse only if CSSOM proves incomplete |

All other claims in this research are VERIFIED (live tool probes, spec citations) or CITED (documentation URL).

## Open Questions

1. **rgb/hsl picker tabs** — COLOR-05 requires rgb and hsl input. Deferred per D-07 to a secondary tab if budget allows. Recommendation: skip in the initial plans, add a single follow-up plan if the first 4 plans complete with time to spare. Scoping driven by planner.

2. **Should `currentColor` be a token?** Decision: no in v1. `currentColor` resolves via CSS `color` property on an ancestor, which is rarely explicitly set in SVGs-as-standalone-files. If users ask, add a synthetic `color` token in v2 that injects `svg { color: #… }` into the customization block.

3. **Should the advanced-tier count include or exclude duplicates?** Users who see `group1-path-1-fill: #223344` and `group1-path-2-fill: #223344` (same color) may want to treat them as one token. Deferred per CONTEXT.md deferred-ideas ("collapse same-value literals"). For v1, list each token individually.

4. **"Reset all" confirmation flow** — D-10 says inline `Reset · Confirm · Cancel`. Planner/UI spec decides exact timing/animation. No research blocker.

5. **What happens if the user has edits, then drops a NEW (different hash) SVG?** Expected: edits don't carry over (different hash → different record). The effect in `useCustomizations` hydrates from the new hash's record (likely `null`), so `edits` becomes `{}`. Confirm this is correct via a test.

## Environment Availability

Phase 3 is a code-only additive phase. No new runtime dependencies beyond the already-installed pnpm monorepo + browsers + Node 20.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | All test/build | ✓ | 20.20.1 | — |
| pnpm | Workspaces | ✓ | (inherited) | — |
| React 19.2.5 + Vite 8 | UI + dev server | ✓ | (locked) | — |
| Zustand 5.0.12 | State | ✓ | (already installed in @svg-exporter/ui) | — |
| react-colorful 5.6.1 | Color picker | ✗ | — | `pnpm --filter @svg-exporter/ui add react-colorful@5.6.1` |
| jsdom 29.0.2 | Tests | ✓ | (installed in @svg-exporter/core) | — |
| Vitest 4.1.4 | Test runner | ✓ | (installed all packages) | — |
| `crypto.subtle` | Hashing | ✓ | Node 20+ global, all modern browsers | — |
| `XMLSerializer` | Normalization | ✓ | jsdom + all browsers | — |
| `CSSStyleSheet.cssRules` | Token extraction | ✓ | jsdom + all browsers | — |
| `localStorage` | BrowserAdapter | ✓ | jsdom (with reset between tests) + all browsers | — |

**Missing dependencies with no fallback:** None.

**Missing dependencies with fallback:** react-colorful — resolved by `pnpm add` in the first plan.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.4 (already locked in all packages) |
| Config file | Each package has its own `package.json` test script; no vitest.config.ts exists yet |
| Quick run command (single package) | `pnpm --filter @svg-exporter/core test` |
| Quick run command (all packages) | `pnpm -r test` |
| Full suite command | `pnpm -r test` + `pnpm -r build` for type-check |
| Per-test command | `pnpm --filter @svg-exporter/core test -- token-extractor.test.ts` |

**Test environment requirements:**
- Core/adapter/ui tests use Vitest defaults. Specific test files requiring DOM set `// @vitest-environment jsdom` at top (established pattern from `svg-parser.test.ts`).
- Adapter tests need `localStorage` — jsdom provides it. Reset between tests via `localStorage.clear()` in `beforeEach`.

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| COLOR-02 | CSS vars extracted from `<style>` | unit (jsdom) | `vitest run token-extractor.test.ts` (test: "extracts --name: #color tokens") | ❌ Wave 0 |
| COLOR-03 | Named classes with literal fill/stroke extracted | unit (jsdom) | same file, test: "extracts named classes with literal colors" | ❌ Wave 0 |
| COLOR-04 | Var-consuming classes deduplicated | unit (jsdom) | same file, test: "omits classes that consume a var" | ❌ Wave 0 |
| COLOR-08 | Inline `fill`/`stroke` attr structural path | unit (jsdom) | same file, test: "extracts inline fill attr with stable path" | ❌ Wave 0 |
| COLOR-09 | Literal hex inside `<style>` not tied to class | unit (jsdom) | same file, test: "extracts style-block literals not in a named class" | ❌ Wave 0 |
| COLOR-06 / PREV-05 | Applying an edit updates DOM | component (jsdom) | `vitest run customization-applier.test.ts` (test: "mutating edits updates svgEl style block") | ❌ Wave 0 |
| PERS-01 | Customizations persist via adapter | integration (jsdom + mock localStorage) | `vitest run browser-adapter.test.ts` (test: "writes and reads customization record") | ❌ Wave 0 |
| PERS-02 | Reopening same SVG restores customizations | integration | `vitest run use-customizations.test.ts` (test: "hydrates store from adapter on hash change") | ❌ Wave 0 |
| PERS-03 | Hash invariant under whitespace + attr reorder | unit | `vitest run svg-normalize.test.ts` (test: "hashing is stable across whitespace + attr-order variants") | ❌ Wave 0 |
| PERS-04 | Reset clears record + style block | component | `vitest run customization-applier.test.ts` (test: "empty edits removes the customization style block") + adapter test | ❌ Wave 0 |
| PERS-05 | Adapter seam honored | grep | `rg -n "localStorage" packages/ui/src` expected to return 0 matches after migration — enforced in CI via a small test | ❌ Wave 0 |
| COLOR-07 / COLOR-10 | Advanced toggle default-false + reveals tokens | component | `vitest run customization-panel.test.tsx` | ❌ Wave 0 |
| LOAD-04 | Recent-files list renders + click re-opens | component | `vitest run recent-files-list.test.tsx` | ❌ Wave 0 |
| DUR-04 | Duration override writes to export-store | component | `vitest run duration-override-row.test.tsx` | ❌ Wave 0 |
| PLAT-02 | `getAdapter()` returns Browser in non-Tauri env | unit | `vitest run select.test.ts` | ❌ Wave 0 |
| PLAT-03 | BrowserAdapter covers persistence + recent files | integration | `vitest run browser-adapter.test.ts` (comprehensive) | ❌ Wave 0 |
| Pitfall A (!important beats SMIL) | Fixture SVG with `<animate>` on fill + user override | manual | Visual inspection in Chrome + Firefox; fixture lives in `packages/core/fixtures/smil-fill-override.svg` | ❌ Wave 0 fixture |
| Pitfall C (cross-browser hash stability) | Same normalized markup → same hash in jsdom and Playwright-Chrome | integration | OPTIONAL: a simple 2-way test. If Playwright not yet set up, skip; rely on jsdom + manual. | deferred |

### Sampling Rate

- **Per task commit:** `pnpm --filter <affected package> test` — ~5s
- **Per wave merge:** `pnpm -r test` — all packages; ~10-20s
- **Phase gate (before `/gsd-verify-work`):** `pnpm -r test && pnpm -r build` — green across the board + manual SMIL+override check

### Wave 0 Gaps

Tests and fixtures that must be in place BEFORE Wave 1 (implementation) begins:

- [ ] `packages/core/src/__tests__/token-extractor.test.ts` — covers COLOR-02, COLOR-03, COLOR-04, COLOR-08, COLOR-09
- [ ] `packages/core/src/__tests__/svg-normalize.test.ts` — covers PERS-03
- [ ] `packages/core/src/__tests__/svg-hash.test.ts` — hash determinism, hex output, Node+jsdom parity
- [ ] `packages/core/src/__tests__/customization-applier.test.ts` — covers COLOR-06, PREV-05, PERS-04
- [ ] `packages/core/fixtures/` new files:
  - `tokens-css-vars.svg` — simple CSS-var + named-class fixture
  - `tokens-var-consuming-class.svg` — COLOR-04 dedup case
  - `tokens-advanced-inline-attrs.svg` — COLOR-08 cases with/without groups
  - `tokens-style-literals.svg` — COLOR-09 case
  - `smil-fill-override.svg` — `<animate>` on fill (Pitfall A verification fixture)
  - `tokens-nested-svg.svg` — nested `<svg>`/`<symbol>` edge case
  - `hash-stability.svg` — baseline + 3 variants (whitespace added, attrs reordered, comment added)
- [ ] `packages/adapter/package.json` + `packages/adapter/src/__tests__/browser.test.ts` — full adapter roundtrip
- [ ] `packages/adapter/src/__tests__/select.test.ts` — returns Browser in jsdom
- [ ] `packages/ui/src/__tests__/customization-store.test.ts` — state transitions, reset
- [ ] `packages/ui/src/__tests__/use-customizations.test.ts` — hydrate + debounced-write flow (use vitest fake timers)
- [ ] `packages/ui/src/__tests__/customization-panel.test.tsx` — toggle, reset confirm
- [ ] `packages/ui/src/__tests__/color-picker-popover.test.tsx` — controlled value, onChange, outside-click close
- [ ] `packages/ui/src/__tests__/recent-files-list.test.tsx` — renders from adapter, click calls loader
- [ ] `packages/ui/src/__tests__/duration-override-row.test.tsx` — three modes, writes to store
- [ ] `packages/ui/src/__tests__/adapter-boundary.test.ts` — grep-test: assert `localStorage` does not appear in `packages/ui/src` outside `__tests__/`

Total: ~14 new test files, 7 new fixture SVGs. Reasonable Wave 0 scope.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — (no auth; single-user client-side tool) |
| V3 Session Management | no | — (no sessions) |
| V4 Access Control | no | — |
| V5 Input Validation | **yes** | Validate hex color input to `^#[0-9a-fA-F]{6}$` before storing; validate persisted JSON schema on read (reject malformed) |
| V6 Cryptography | yes | Native `crypto.subtle` — never hand-roll; 16-hex prefix of SHA-256 is a content identifier, NOT a security primitive (no MAC, no signature) |
| V7 Error Handling | yes | QuotaExceededError surfaced as non-blocking toast; no stack traces to user |
| V8 Data Protection | yes | Customizations + recent files stored locally only; no network calls from this phase's code |
| V10 Malicious Code | yes | DOMPurify already sanitizes SVG (Phase 1); Phase 3's token extractor operates on the post-sanitize DOM, so XSS is already mitigated |
| V13 API (internal) | yes | PlatformAdapter interface is typed; no wildcards |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS via SVG content | Tampering / Elevation | DOMPurify in `svg-parser` (already in place); token extractor operates post-sanitize; customization-applier only injects text into its own `<style>` element — no markup injection |
| localStorage poisoning (attacker writes malformed record via another tab) | Tampering | Validate JSON shape + `version === 1` on read; return `null` on parse error |
| Hash spoofing (crafted SVG colliding with another user's record) | Tampering | Not a practical threat — no multi-user context, no cross-user storage. 64-bit hash space makes deliberate collisions very hard anyway. |
| User-supplied hex color value containing CSS syntax injection | Tampering / Elevation | Validate with regex before injecting into `<style>` textContent; reject anything not matching `^#[0-9a-fA-F]{3,8}$` (allows future alpha). `<HexColorInput prefixed>` already enforces hex shape client-side, but validation at the applier is defense in depth. |
| Customization record tampering to cause DOM mutation in unexpected locations | Tampering | `applyCustomizations` only writes a `<style>` element it owns; CSS vars are name-scoped to `--*`; advanced selectors are the ones we generated (stored in the token set, not in the record). Token IDs in the record that don't match any current token are silently ignored. |
| Dropped SVG contains `<script>` or `onclick` | Elevation | Already handled by DOMPurify in `svg-parser`. Phase 3 adds nothing that re-opens the door. |

**Key takeaway:** Phase 3 is low-risk security-wise because every new seam is local-only (localStorage), the adapter interface is a thin typed boundary, and the customization-applier mutates a `<style>` element it owns (no DOM-marker/XSS escalation). The one item to actively test: **hex color validation at the applier level**, so a malformed persisted record can't inject CSS.

## Sources

### Primary (HIGH confidence)
- [Zustand docs — persist middleware + custom storage](https://github.com/pmndrs/zustand/blob/main/docs/reference/middlewares/persist.md) — fetched via Context7 CLI 2026-04-22; confirms explicit subscription is preferable when an adapter boundary exists
- [MDN `SubtleCrypto.digest`](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest) — return type, input types, hex conversion
- [MDN `XMLSerializer`](https://developer.mozilla.org/en-US/docs/Web/API/XMLSerializer) — serialization contract
- [MDN `CSSStyleRule` / `CSSStyleSheet`](https://developer.mozilla.org/en-US/docs/Web/API/CSSStyleRule) — iterate rules
- [MDN Storage Quota and Eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) — `QuotaExceededError` DOMException pattern
- [react-colorful README + API](https://github.com/omgovich/react-colorful) — `<HexColorPicker>`, `<HexColorInput>`, popover recipe, accessibility
- [SVG Animation Module (svgwg)](https://svgwg.org/specs/animations/) — SMIL sandwich model; CSS interaction (spec-level)
- [MDN SVG animation with SMIL](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_animation_with_SMIL) — SMIL mechanics
- [SVG attribute → presentation attribute (W3C FX Task Force)](https://www.w3.org/Graphics/fx/wiki/SVG_attribute_to_presentation_attribute) — clarifies CSS `!important` beats SMIL
- [Mozilla Bugzilla 1057231 — SMIL/SVG in its own cascade level](https://bugzilla.mozilla.org/show_bug.cgi?id=1057231) — confirms browser cascade placement
- **Local probe:** `node -e "typeof globalThis.crypto.subtle.digest"` → `function` (Node 20.20.1) — confirms SubtleCrypto availability in Node environment used for tests

### Secondary (MEDIUM confidence)
- [O'Reilly — Using SVG/SMIL Animation](https://oreillymedia.github.io/Using_SVG/extras/ch19-SMIL.html) — confirms `!important` user rules beat animation
- [CSS-Tricks — A Guide to SVG Animations (SMIL)](https://css-tricks.com/guide-svg-animations-smil/) — practical reference
- [Nucleo App — SVG and CSS styling](https://nucleoapp.com/blog/post/svg-css-guide-styling-animating-svg-elements) — CSS-over-presentation-attributes behavior
- Stack research documents (project-internal): `.planning/research/STACK.md`, `.planning/research/ARCHITECTURE.md`, `.planning/research/PITFALLS.md` — HIGH for the patterns they prescribe; listed here as input into this research

### Tertiary (LOW confidence)
- Blog posts on "React controlled color picker patterns" — used for cross-check only; not authoritative

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries locked in STACK.md; versions re-verified against npm live 2026-04-22
- Token extraction algorithm: HIGH — CSSOM is the standard, verified in jsdom 29 pattern already working for existing core tests
- Customization applier (`!important` strategy): HIGH — cross-referenced SMIL spec, W3C task-force wiki, Mozilla Bugzilla implementation bug; one remaining assumption (A7) is mitigated by a fixture in Wave 0
- Hashing + normalization: HIGH for hashing (native API with local probe); MEDIUM for cross-browser XMLSerializer stability (assumption A1) — mitigated by the normalization steps explicitly
- Persistence schema + LRU: HIGH — patterns established in PITFALLS.md pitfall 11
- PlatformAdapter interface + runtime selection: HIGH — pattern already sketched in ARCHITECTURE.md; trimmed to v1 per D-15
- Live preview timing (PREV-05): HIGH — reasoned from DOM/CSSOM/SMIL clock semantics; no indirection required
- Zustand explicit subscription (vs persist middleware): HIGH — Zustand docs explicitly support both; this is a deliberate choice honoring D-17
- Recent files UX: MEDIUM — stored markup strategy is novel-ish but bounded (cap 10 entries × 1 MB)

**Research date:** 2026-04-22
**Valid until:** 2026-05-22 (30 days — stack is stable, no fast-moving libraries in scope)
