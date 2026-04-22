# Phase 3: Platform Adapter + Color Customization + Persistence - Pattern Map

**Mapped:** 2026-04-22
**Files analyzed:** 28 (19 new, 9 modified, plus 5 test files)
**Analogs found:** 24 / 28 (3 files have no close analog — build fresh; 1 is green-field package infra)

## File Classification

### packages/core — pure logic (no DOM mount, no React)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `packages/core/src/token-extractor.ts` | pure-function module | transform (SVGSVGElement → TokenSet) | `packages/core/src/svg-parser.ts` | exact — same "pure fn over SVG root, returns discriminated-union result type" shape |
| `packages/core/src/svg-normalize.ts` | pure-function module | transform (SVGSVGElement → string) | `packages/core/src/svg-parser.ts` (imports + return-shape) | role-match — no existing normalizer |
| `packages/core/src/svg-hash.ts` | async pure function | transform (string → hex string) | `packages/core/src/duration-detector.ts` (async-ish with opts) | role-match — no crypto callers exist |
| `packages/core/src/customization-applier.ts` | DOM-mutating helper | event-driven mutation (svgEl, edits → svgEl mutated in place) | `packages/core/src/resource-inliner.ts` | exact — mutates-in-place, documents mutation, returns same reference |
| `packages/core/src/types.ts` (shared types for Token / CustomizationRecord) | type declarations | — | inline type exports at top of `svg-parser.ts`, `resource-inliner.ts`, `duration-detector.ts` | role-match — repo keeps types colocated, no shared types.ts yet |
| `packages/core/src/index.ts` (modified) | barrel | — | existing `packages/core/src/index.ts` | exact |

### packages/adapter — platform seam (currently stub)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `packages/adapter/package.json` | package manifest | — | `packages/core/package.json` (peer package) | role-match (not inspected; planner to mirror) |
| `packages/adapter/src/types.ts` | interface definitions | — | none in repo (green-field) | NO ANALOG — use RESEARCH.md D-15 |
| `packages/adapter/src/browser.ts` | adapter implementation | CRUD over localStorage | none in repo (green-field) | NO ANALOG — LS access currently absent |
| `packages/adapter/src/select.ts` | factory | request-response | none in repo | NO ANALOG — trivial singleton factory |
| `packages/adapter/src/index.ts` | barrel | — | `packages/core/src/index.ts` | exact |

### packages/ui — state

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `packages/ui/src/state/customization-store.ts` | Zustand store | CRUD in memory | `packages/ui/src/state/export-store.ts` | exact — same "discriminated status + settings + setters" Zustand pattern |
| `packages/ui/src/state/project-store.ts` (modified — add `tokens`, `hash`) | Zustand store | CRUD | itself, existing Phase 2 shape | exact |
| `packages/ui/src/state/export-store.ts` (modified — add `durationOverride`) | Zustand store | CRUD | itself, existing Phase 2 shape | exact |

### packages/ui — hooks

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `packages/ui/src/hooks/useAdapter.ts` | hook (singleton access) | request-response | `packages/ui/src/hooks/useSvgLoader.ts` (minimal hook shell) | role-match — thin hook over stored object |
| `packages/ui/src/hooks/useCustomizationsPersistence.ts` | hook (store ↔ adapter subscription) | event-driven (store change → debounced write) | `packages/ui/src/hooks/usePlayback.ts` (effect-with-cleanup pattern) | role-match — effect drives side-effects off state |
| `packages/ui/src/hooks/useCustomizations.ts` (per RESEARCH) | hook (edits + applier) | event-driven | `packages/ui/src/hooks/usePlayback.ts` | role-match |
| `packages/ui/src/hooks/useRecentFiles.ts` | hook (adapter-backed list) | CRUD async | `packages/ui/src/hooks/useSvgLoader.ts` (adapter call + store write) | role-match |
| `packages/ui/src/hooks/useSvgLoader.ts` (modified — tokens + hash + recent-files push) | hook | request-response | itself | exact |
| `packages/ui/src/hooks/useExport.ts` (modified — honor durationOverride) | hook | request-response | itself | exact |

### packages/ui — components

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `packages/ui/src/components/CustomizationPanel.tsx` | panel container | request-response | `packages/ui/src/components/ExportPanel.tsx` | exact — same shell (empty-state → ready-state, heading, Row pattern, dividers, padding) |
| `packages/ui/src/components/ColorTokenRow.tsx` | list-row component | event-driven (edit → store) | the `Row` inline helper inside `ExportPanel.tsx` + frame-rate row layout | role-match |
| `packages/ui/src/components/ColorPickerPopover.tsx` | popover dialog | event-driven | `packages/ui/src/components/ResourceWarningBanner.tsx` (positioned overlay + role=dialog-like pattern) + `PasteArea.tsx` (small focusable panel) | partial — no popover exists; use a11y + focus ring conventions |
| `packages/ui/src/components/AdvancedToggle.tsx` | switch control | event-driven | the Format toggle inside `ExportPanel.tsx` lines 70–91 | role-match — aria-pressed group, sky-500/20 "on" fill |
| `packages/ui/src/components/RecentFilesList.tsx` | list renderer | request-response | stub rows in `ExportPanel.tsx` lines 184–197 + `DropZone.tsx` error-state list container | role-match |
| `packages/ui/src/components/DurationOverrideRow.tsx` | inline editor row | event-driven | the Frame-rate Row inside `ExportPanel.tsx` lines 117–157 | exact — progressive-disclosure custom input, same "select → reveals input" pattern |
| `packages/ui/src/components/QuotaToast.tsx` | toast | event-driven | `packages/ui/src/components/ResourceWarningBanner.tsx` | exact — same role="alert"/status + lucide icon + amber-900/50 border |
| `packages/ui/src/components/DropZone.tsx` (modified — mount RecentFilesList in empty state) | component | — | itself | exact |
| `packages/ui/src/components/ExportPanel.tsx` (modified — insert DurationOverrideRow) | component | — | itself | exact |
| `apps/web/src/App.tsx` (modified — render CustomizationPanel above ExportPanel) | app shell | — | itself | exact |
| `packages/ui/src/index.ts` (modified — export new) | barrel | — | itself | exact |

### Tests

| New Test File | Role | Closest Analog |
|---------------|------|----------------|
| `packages/core/src/__tests__/token-extractor.test.ts` | Vitest + jsdom unit tests | `packages/core/src/__tests__/resource-inliner.test.ts` |
| `packages/core/src/__tests__/svg-normalize.test.ts` | Vitest + jsdom | `packages/core/src/__tests__/svg-parser.test.ts` |
| `packages/core/src/__tests__/svg-hash.test.ts` | Vitest + jsdom | `packages/core/src/__tests__/svg-parser.test.ts` |
| `packages/core/src/__tests__/customization-applier.test.ts` | Vitest + jsdom | `packages/core/src/__tests__/resource-inliner.test.ts` |
| `packages/adapter/src/__tests__/browser.test.ts` | Vitest + jsdom (localStorage shim) | `packages/core/src/__tests__/resource-inliner.test.ts` (jsdom-env), `packages/ui/src/__tests__/export-store.test.ts` (store reset) |
| `packages/ui/src/__tests__/customization-store.test.ts` | Vitest unit | `packages/ui/src/__tests__/export-store.test.ts` |

## Pattern Assignments

### `packages/core/src/token-extractor.ts` (pure fn, transform)

**Analog:** `packages/core/src/svg-parser.ts`

**Imports + exported-type pattern** (svg-parser.ts lines 1–10):
```typescript
import DOMPurify from 'dompurify';

export type ParsedSvg =
  | { ok: true; svgEl: SVGSVGElement; viewBox: /*…*/; intrinsicSize: /*…*/; }
  | { ok: false; error: string };
```
Apply: export `TokenSet`, `Token`, `TokenKind`, `TokenSource` at top of file; use discriminated-union on `source.kind` (as RESEARCH.md Pattern 1 already sketches).

**Pure-function-with-early-return pattern** (svg-parser.ts lines 21–77):
```typescript
export function parseSvg(markup: string): ParsedSvg {
  // 1. Pre-check: …
  if (rawParseError) {
    return { ok: false, error: 'SVG markup could not be parsed. …' };
  }
  // 2. Sanitize — …
  // 3. Parse sanitized markup via the HTML5 parser …
  // 4. Extract viewBox
  // 5. Extract intrinsic size
  return { ok: true, svgEl, viewBox: vb, intrinsicSize };
}
```
Apply numbered-comment walk-order in `extractTokens` (Pass 1: style blocks, Pass 1a: CSS vars, Pass 1b: class rules, Pass 2: advanced literals, Pass 3: inline attrs, Pass 4: dedupe).

### `packages/core/src/svg-normalize.ts` (pure fn, transform)

**Analog:** `packages/core/src/svg-parser.ts` for structure; no existing normalizer.

**Return-typed function pattern:**
```typescript
export function normalizeSvgMarkup(svgEl: SVGSVGElement): string {
  // 1. XMLSerializer clone-serialize
  // 2. Strip comments
  // 3. Sort attributes alphabetically per element
  // 4. Collapse inter-tag whitespace >\s+< → ><
  return normalized;
}
```
Use `new XMLSerializer().serializeToString(svgEl)` → TreeWalker for comment strip / attr sort — both jsdom-supported (verified working in existing tests).

### `packages/core/src/svg-hash.ts` (async pure fn)

**Analog:** `packages/core/src/duration-detector.ts` lines 1–5 (typed return) + any async call-site pattern.

**Shape:**
```typescript
export async function hashSvgMarkup(normalized: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}
```
Verified in RESEARCH.md: `crypto.subtle` works under Vitest + jsdom + Node 20 without shims.

### `packages/core/src/customization-applier.ts` (DOM-mutating helper)

**Analog:** `packages/core/src/resource-inliner.ts`

**In-place-mutation documentation pattern** (resource-inliner.ts lines 7–25):
```typescript
export interface InlineResult {
  /** The mutated SVGSVGElement (in-place mutation) */
  svgEl: SVGSVGElement;
  warnings: ResourceWarning[];
}
/**
 * Pre-process an SVG element to inline same-origin images and surface warnings
 * …
 * Mutation: svgEl is modified in-place. The returned svgEl is the same reference.
 */
export async function inlineResources(svgEl: SVGSVGElement): Promise<InlineResult> {
```
Apply: `applyCustomizations(svgEl, edits, tokens)` → mutates/upserts a `<style data-customizations>` child at the top of svgEl; document "in-place mutation" in JSDoc. Returns the same svgEl reference.

**Query + mutate pattern** (resource-inliner.ts lines 49–75):
```typescript
const images = svgEl.querySelectorAll('image');
for (const img of images) {
  // …
  img.setAttribute('href', dataUri);
}
```
Apply: look up `svgEl.querySelector('style[data-customizations]')`; create if missing with `svgEl.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'style')`, insert as first child. Mutate `.textContent` only.

### `packages/adapter/src/types.ts` (interface definitions)

**Analog:** NONE — green-field. Use CONTEXT.md D-15 verbatim.

**Pattern to adopt** (mirroring how `ExportStore` declares a `ExportSettings` interface + a `ExportStatus` union in `packages/ui/src/state/export-store.ts`):
```typescript
// Same file may export interface PlatformAdapter + record types.
export interface CustomizationRecord { version: 1; tokens: Record<string, string>; updatedAt: string; }
export interface RecentFile { hash: string; filename: string; firstSeenAt: string; lastOpenedAt: string; svgMarkup: string; }
export interface PlatformAdapter {
  readCustomizations(hash: string): Promise<CustomizationRecord | null>;
  writeCustomizations(hash: string, record: CustomizationRecord): Promise<void>;
  deleteCustomizations(hash: string): Promise<void>;
  readRecentFiles(): Promise<RecentFile[]>;
  pushRecentFile(entry: RecentFile): Promise<void>;
  clearRecentFiles(): Promise<void>;
}
```

### `packages/adapter/src/browser.ts` (BrowserAdapter — localStorage)

**Analog:** NONE. Build fresh. Follow these existing-code conventions:

- Async-function signatures match the interface exactly (even though LS is sync; `async` lets TauriAdapter be a drop-in later).
- Key constants at top of file — mirror the convention of `parseDuration`'s enumerated-path comments (duration-detector.ts lines 13–40).
- Error handling: try/catch around JSON.parse only (matches `resource-inliner.ts` line 54 try/catch shape around fetch).

**Skeleton:**
```typescript
const KEY_CUSTOMIZATIONS = (hash: string) => `svg-exporter:customizations:${hash}`;
const KEY_RECENT = 'svg-exporter:recent-files';

export class BrowserAdapter implements PlatformAdapter {
  async readCustomizations(hash: string): Promise<CustomizationRecord | null> {
    try {
      const raw = localStorage.getItem(KEY_CUSTOMIZATIONS(hash));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.version !== 1) return null; // schema guard
      return parsed;
    } catch { return null; }
  }
  async writeCustomizations(hash: string, record: CustomizationRecord): Promise<void> {
    try {
      localStorage.setItem(KEY_CUSTOMIZATIONS(hash), JSON.stringify(record));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        this.pruneLRU(20);
        localStorage.setItem(KEY_CUSTOMIZATIONS(hash), JSON.stringify(record)); // retry once
      } else throw err;
    }
  }
  // …
}
```

### `packages/adapter/src/select.ts` (runtime factory)

**Analog:** NONE. Phase 3 always returns `BrowserAdapter`; Phase 5 adds `window.__TAURI_INTERNALS__` probe per RESEARCH.md.

```typescript
import { BrowserAdapter } from './browser.js';
import type { PlatformAdapter } from './types.js';

let cached: PlatformAdapter | null = null;
export function getAdapter(): PlatformAdapter {
  if (!cached) cached = new BrowserAdapter();
  return cached;
}
```

### `packages/ui/src/state/customization-store.ts` (Zustand)

**Analog:** `packages/ui/src/state/export-store.ts`

**Zustand create + discriminated-state pattern** (export-store.ts lines 1–35):
```typescript
import { create } from 'zustand';
import type { ExportFormat, ResolutionPreset } from '@svg-exporter/pipeline';

export interface ExportSettings {
  format: ExportFormat;
  resolution: ResolutionPreset;
  fps: number;
  filename: string;
}

interface ExportStore {
  status: ExportStatus;
  settings: ExportSettings;
  setStatus: (s: ExportStatus) => void;
  updateSettings: (partial: Partial<ExportSettings>) => void;
}

export const useExportStore = create<ExportStore>(set => ({
  status: { phase: 'idle' },
  settings: { format: 'mp4', resolution: 'native', fps: 30, filename: 'export' },
  setStatus: (status) => set({ status }),
  updateSettings: (partial) => set(s => ({ settings: { ...s.settings, ...partial } })),
}));
```
Apply: `useCustomizationStore` holds `{ edits: Record<string,string>; advanced: boolean; confirmingReset: boolean }` with setters `setEdit(id, hex)`, `resetAll()`, `toggleAdvanced()`, `hydrate(record)`. Same set-with-spread idiom.

### `packages/ui/src/state/project-store.ts` (modified — add tokens + hash)

**Analog:** itself (existing lines 4–16).

**Extension pattern:**
```typescript
// Extend the 'ready' variant — keep other variants untouched.
| {
    status: 'ready';
    svgEl: SVGSVGElement;
    viewBox: { x: number; y: number; width: number; height: number } | null;
    intrinsicSize: { width: number; height: number } | null;
    duration: DurationResult;
    resourceWarnings: ResourceWarning[];
    sourceName?: string;
    tokens: TokenSet;       // NEW — imported from @svg-exporter/core
    hash: string;           // NEW — 16-hex from svg-hash
  };
```
Retain `setProject` signature; callers update.

### `packages/ui/src/state/export-store.ts` (modified — add durationOverride)

Append to `ExportSettings`:
```typescript
export interface DurationOverride {
  mode: 'auto' | 'seconds' | 'loops';
  value: number | null;
}
export interface ExportSettings {
  // …existing
  durationOverride: DurationOverride;
}
// default in create():
settings: { format: 'mp4', resolution: 'native', fps: 30, filename: 'export',
            durationOverride: { mode: 'auto', value: null } },
```

### `packages/ui/src/hooks/useSvgLoader.ts` (modified)

**Analog:** itself.

**Extension points** (current lines 8–32):
```typescript
const parsed = parseSvg(markup);
// …
const { warnings } = await inlineResources(svgEl);
const duration = detectDuration(svgEl, { timeoutMs: 100, maxSeconds: 60 });
// NEW — after inlineResources, BEFORE setProject({status:'ready',…}):
const tokens = extractTokens(svgEl);
const normalized = normalizeSvgMarkup(svgEl);
const hash = await hashSvgMarkup(normalized);
const adapter = getAdapter();
const record = await adapter.readCustomizations(hash);
if (record) applyCustomizations(svgEl, record.tokens, tokens);
// setProject({status:'ready', svgEl, viewBox, intrinsicSize, duration,
//             resourceWarnings: warnings, sourceName, tokens, hash });
if (sourceName) await adapter.pushRecentFile({ hash, filename: sourceName,
  firstSeenAt: new Date().toISOString(), lastOpenedAt: new Date().toISOString(),
  svgMarkup: markup });
```
Same try/catch envelope — existing error path untouched.

### `packages/ui/src/hooks/useExport.ts` (modified — honor durationOverride)

**Analog:** itself lines 60–68.

**Current:**
```typescript
const { viewBox, intrinsicSize, duration } = project;
// …
const totalFrames = Math.ceil(duration.duration * settings.fps);
```
**Change:** compute `finalDuration` from `settings.durationOverride`:
```typescript
const base = duration.duration;
const { mode, value } = settings.durationOverride;
const finalDuration = mode === 'seconds' && value != null ? value
                    : mode === 'loops'   && value != null ? base * value
                    : base;
const totalFrames = Math.ceil(finalDuration * settings.fps);
// …pass finalDuration to recordAnimation duration arg.
```

### `packages/ui/src/components/CustomizationPanel.tsx` (panel container)

**Analog:** `packages/ui/src/components/ExportPanel.tsx`

**Shell pattern** (ExportPanel.tsx lines 9–66):
```typescript
import { useState, useEffect } from 'react';
// … lucide icons
import { useExportStore } from '../state/export-store.js';
import { useProjectStore } from '../state/project-store.js';

export function ExportPanel() {
  const settings = useExportStore(s => s.settings);
  const project = useProjectStore(s => s.project);
  const isReady = project.status === 'ready';

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6">
        <p className="text-gray-400 text-sm">No SVG loaded</p>
        …
      </div>
    );
  }
  return (
    <div className="flex flex-col h-full p-6 gap-1">
      <h2 className="text-base font-semibold text-gray-100 mb-2">Export</h2>
      {/* Rows … */}
    </div>
  );
}
```
Apply: `CustomizationPanel` returns `null` (or hidden wrapper) when `!isReady` per UI-SPEC assumption #1; populated state uses `flex flex-col gap-3 p-6 bg-gray-900 border-b border-gray-800` (UI-SPEC). Heading row uses same `<h2>` class + count suffix.

**Section-divider pattern** (ExportPanel.tsx lines 160, 181):
```typescript
<div className="border-t border-gray-800 my-2" />
```
Apply: between default and advanced token groups.

### `packages/ui/src/components/AdvancedToggle.tsx` (switch)

**Analog:** The Format toggle inside `ExportPanel.tsx` lines 70–91.

**aria-pressed + sky-500/20 "on" pattern:**
```typescript
<div role="group" aria-label="Export format"
     className="flex rounded-md overflow-hidden border border-gray-700">
  {(['mp4', 'gif'] as const).map(fmt => (
    <button key={fmt} type="button"
      aria-pressed={settings.format === fmt}
      onClick={() => updateSettings({ format: fmt })}
      className={`flex-1 px-3 text-sm font-medium min-h-[44px]
        focus-visible:ring-2 focus-visible:ring-sky-500
        focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900
        ${settings.format === fmt
          ? 'bg-sky-500/20 text-sky-400'
          : 'bg-gray-800 text-gray-400 hover:text-gray-100'}`}>
      {fmt.toUpperCase()}
    </button>
  ))}
</div>
```
Apply: AdvancedToggle renders a `role="switch"` `<button>` with `aria-checked`, reusing the sky-500/20 fill + focus-ring conventions.

### `packages/ui/src/components/ColorTokenRow.tsx` (row component)

**Analog:** the `Row` inline helper inside `ExportPanel.tsx` (lines 53–58) + frame-rate row (lines 117–157).

**Row layout pattern:**
```typescript
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3 py-2">
    <label className="text-sm text-gray-400 shrink-0 w-28">{label}</label>
    <div className="flex-1">{children}</div>
  </div>
);
```
Apply: token-row self-describes (no `w-28` label column) — use `flex items-center justify-between gap-3 py-2 min-h-[44px]` with swatch (`<button>` 24×24) + label (`flex-1 truncate`) + hex input (`w-24`). Focus ring classes inherited.

**Focus ring pattern** (recurring across ExportPanel):
```typescript
focus-visible:ring-2 focus-visible:ring-sky-500
focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900
```

### `packages/ui/src/components/ColorPickerPopover.tsx` (popover)

**Analog:** partial. `ResourceWarningBanner.tsx` for role+a11y; `PasteArea.tsx` for textarea-scoped focus styling; no existing popover.

**Container + a11y pattern adapted from ResourceWarningBanner.tsx:**
```typescript
<div role="dialog" aria-label={`Edit color for ${tokenLabel}`}
     className="absolute z-50 mt-2 bg-gray-900 border border-gray-800
                rounded-md shadow-xl p-3">
  {/* <HexColorPicker /> from react-colorful */}
  {/* <HexColorInput prefixed /> + close button */}
</div>
```
Manual positioning (no floating-ui) per CONTEXT.md Discretion. Trap focus via existing `usePlayback`-style `useEffect` + `tabindex` convention; click-outside/Escape handlers follow usePlayback's pointer/keyboard effect setup (see `usePlayback.ts` lines 31–38):
```typescript
useEffect(() => {
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}, [onClose]);
```

### `packages/ui/src/components/DurationOverrideRow.tsx` (inline editor)

**Analog:** Frame-rate Row inside `ExportPanel.tsx` lines 117–157 — exact match for "select + conditional reveal of number input" progressive-disclosure.

**Progressive-disclosure pattern:**
```typescript
<Row label="Frame rate">
  <div className="flex gap-2 items-center">
    <select value={isCustomFps ? 'custom' : String(settings.fps)}
            onChange={e => { /* select or 'custom' */ }} …>
      <option value="24">24 fps</option>…
    </select>
    {isCustomFps && (
      <input type="number" min={1} max={120} value={customFps}
             onChange={e => { setCustomFps(e.target.value); /* validate */ }}
             className="w-16 bg-gray-800 border border-gray-700 rounded-md
                        text-sm text-gray-100 px-2 py-2 text-right
                        focus-visible:ring-2 focus-visible:ring-sky-500
                        disabled:opacity-50" />
    )}
    <span className="text-xs text-gray-400">fps</span>
  </div>
</Row>
```
Apply: radio group (Auto / Seconds / Loops) where selecting Seconds/Loops focuses the adjacent number input. Reuse `w-16`/`w-20` + `accent-sky-500` from Scrubber.tsx line 37.

**Fallback-duration amber-icon pattern** (Scrubber.tsx lines 56–61):
```typescript
{duration.method === 'fallback' && (
  <span className="text-amber-400 mr-1"
        title="Duration estimated — LCM exceeded time budget — using longest animation duration">⚠</span>
)}
```
Reuse verbatim in the collapsed duration chip.

### `packages/ui/src/components/RecentFilesList.tsx` (list)

**Analog:** `packages/ui/src/components/DropZone.tsx` (empty-state layout) + ExportPanel.tsx stub rows (lines 184–197) for row visual style.

**Container pattern** (DropZone.tsx lines 125–140 show the empty-state flex column):
```typescript
<div className="flex flex-col items-center text-center">
  <Upload size={48} className="text-gray-600 mb-4" />
  <h2 className="text-base font-semibold text-gray-100">Drop an SVG here to start</h2>
  …
</div>
```
Apply: `<div className="flex flex-col gap-2 mt-8 w-full max-w-sm mx-auto">` wrapping section heading + entry buttons per UI-SPEC diagram.

**Entry row pattern** (a new element — not a 1:1 analog — but styling matches the "Open SVG…" button pattern at DropZone.tsx line 135):
```typescript
<button onClick={handleOpenClick}
  className="mt-4 px-4 py-2 text-sm text-gray-100 bg-gray-800 hover:bg-gray-700
             rounded-md focus-visible:ring-2 focus-visible:ring-sky-500
             focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950">
  Open SVG…
</button>
```
Apply: each entry is a `<button>` with `w-full text-left min-h-[44px] bg-gray-800 hover:bg-gray-700 rounded-md`; the delete X uses lucide's `X` icon (pattern in ResourceWarningBanner.tsx for lucide import — line 1: `import { AlertTriangle } from 'lucide-react';`).

### `packages/ui/src/components/QuotaToast.tsx` (toast)

**Analog:** `packages/ui/src/components/ResourceWarningBanner.tsx` — essentially the same thing, re-purposed as a fixed-position toast.

**Full-file pattern to adapt:**
```typescript
import { AlertTriangle } from 'lucide-react';

export function ResourceWarningBanner({ warnings }: ResourceWarningBannerProps) {
  if (warnings.length === 0) return null;
  return (
    <div role="alert" aria-live="polite"
         className="rounded-md px-4 py-3 bg-amber-950/40 border border-amber-800/60
                    text-amber-400 text-sm flex items-start gap-2">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <span>Some external resources were removed…</span>
    </div>
  );
}
```
Apply: QuotaToast wraps same role/aria/border/icon, positions `fixed top-4 right-4 z-50`, uses `role="status"` + `aria-live="polite"` per UI-SPEC, auto-dismisses after 6s via a `useEffect` + `setTimeout` cleanup (pattern in ExportPanel.tsx line 119: `setTimeout(() => URL.revokeObjectURL(url), 60_000)`).

### Hook: `packages/ui/src/hooks/useCustomizationsPersistence.ts`

**Analog:** `packages/ui/src/hooks/usePlayback.ts` for effect-with-cleanup pattern (lines 31–38).

**Store-subscribe-with-debounced-side-effect pattern:**
```typescript
import { useEffect, useRef } from 'react';
// …
useEffect(() => {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unsub = useCustomizationStore.subscribe((state) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await adapter.writeCustomizations(hash, {
        version: 1, tokens: state.edits, updatedAt: new Date().toISOString(),
      });
    }, 250);
  });
  return () => { unsub(); if (timer.current) clearTimeout(timer.current); };
}, [hash, adapter]);
```
Debounce idiom mirrors `PasteArea.tsx` lines 21–37 (`debounceRef.current = setTimeout(…, 300)` + clear on next change).

## Shared Patterns

### Pattern S1: Zustand store shape

**Source:** `packages/ui/src/state/export-store.ts`
**Apply to:** `customization-store.ts`, `project-store.ts` (modifications), `export-store.ts` (modifications)

```typescript
import { create } from 'zustand';
export interface StoreState { /* fields */ }
interface Store extends StoreState { set…: (…) => void; }
export const useStore = create<Store>(set => ({
  /* initial fields */,
  setX: (x) => set({ x }),
  updateY: (p) => set(s => ({ y: { ...s.y, ...p } })),
}));
```

### Pattern S2: Store reset in tests

**Source:** `packages/ui/src/__tests__/export-store.test.ts` lines 4–11
**Apply to:** `customization-store.test.ts`, and any adapter test that resets a store

```typescript
beforeEach(() => {
  useExportStore.setState({
    status: { phase: 'idle' },
    settings: { format: 'mp4', resolution: 'native', fps: 30, filename: 'export' },
    controller: null,
  });
});
```

### Pattern S3: Focus ring + touch target

**Source:** every interactive element in ExportPanel.tsx (lines 82, 104, 132, 152, 172, 207, 292)
**Apply to:** every new clickable component (swatch, hex input, reset, toggle, duration chip, recent entry, delete X, close button, toast close)

```text
min-h-[44px]
focus-visible:ring-2 focus-visible:ring-sky-500
focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900
```
Use `ring-offset-gray-950` instead of `gray-900` when the parent surface is gray-950 (DropZone / RecentFilesList — matches DropZone.tsx line 119).

### Pattern S4: Vitest + jsdom environment pragma

**Source:** `packages/core/src/__tests__/resource-inliner.test.ts` line 1, `packages/core/src/__tests__/svg-parser.test.ts` line 1
**Apply to:** all DOM-bearing tests in Phase 3 (token-extractor, svg-normalize, svg-hash, customization-applier, browser adapter)

```typescript
// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
```

### Pattern S5: SVG fixture builder in tests

**Source:** `packages/core/src/__tests__/resource-inliner.test.ts` lines 5–12

```typescript
function makeSvg(innerHTML: string, extraNs = ''): SVGSVGElement {
  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${extraNs}>${innerHTML}</svg>`,
    'image/svg+xml',
  );
  return doc.documentElement as unknown as SVGSVGElement;
}
```
Apply: reuse verbatim in token-extractor.test.ts, svg-normalize.test.ts, customization-applier.test.ts. For CSSOM-dependent tests (extractor), remember to mount the svg into `document.body` before reading `style.sheet.cssRules` — jsdom only parses stylesheets for mounted elements.

### Pattern S6: In-place DOM mutation documentation

**Source:** `packages/core/src/resource-inliner.ts` JSDoc lines 12–24
**Apply to:** `customization-applier.ts` — the mutation semantics (svgEl modified in place, returned ref is same) must be documented identically so callers know they can keep their `svgEl` reference.

### Pattern S7: Discriminated-union status/kind types

**Source:** `ExportStatus` union in `export-store.ts` lines 4–10, `ParsedSvg` in `svg-parser.ts` lines 3–10
**Apply to:** `Token` (via `source.kind`), `CustomizationRecord` (version-tagged), any adapter read result.

### Pattern S8: lucide-react icon import

**Source:** `ExportPanel.tsx` line 2, `DropZone.tsx` line 2, `Scrubber.tsx` line 2, `ResourceWarningBanner.tsx` line 1
```typescript
import { Download, Loader2 } from 'lucide-react';
```
Apply: import `Pencil`, `X`, `ChevronDown` as needed for Phase 3 components.

### Pattern S9: Barrel file update

**Source:** `packages/ui/src/index.ts` + `packages/core/src/index.ts`
```typescript
export * from './state/project-store.js';
export { ExportPanel } from './components/ExportPanel.js';
```
Apply: export each new public component/hook/store by named re-export via `.js` extension (project uses NodeNext module resolution — every import inside the monorepo uses `.js` even though source is `.ts`).

## No Analog Found

| File | Role | Reason | Planner Guidance |
|------|------|--------|------------------|
| `packages/adapter/src/types.ts` | interface definitions | No interfaces-only file currently exists in the repo; the pattern is green-field | Follow CONTEXT.md D-15 verbatim; keep file dependency-free |
| `packages/adapter/src/browser.ts` | localStorage-backed adapter | No code in the repo currently touches `localStorage` — this is the first | Build fresh; use pattern sketch above; LRU prune is the one tricky piece — see RESEARCH.md Pattern 6 for the algorithm |
| `packages/adapter/src/select.ts` | runtime factory | Trivial singleton — no analog needed | Build fresh per Phase 3 scope; Phase 5 extends |
| `packages/adapter/package.json` | package manifest | Not inspected here | Planner should mirror `packages/core/package.json` minimally (no runtime deps; vitest+jsdom in devDeps) |

## Metadata

**Analog search scope:**
- `packages/core/src/*.ts` (5 files + 3 tests)
- `packages/ui/src/components/*.tsx` (8 files)
- `packages/ui/src/hooks/*.ts` (3 files)
- `packages/ui/src/state/*.ts` (2 files)
- `packages/ui/src/__tests__/*.ts` (1 file)
- `apps/web/src/*.tsx` (1 file)
- `packages/adapter/` (README only — confirmed stub)

**Files scanned:** 23 source + 4 test files fully read; another 4 listed via directory inspection.
**Pattern extraction date:** 2026-04-22

## Key Project-Wide Observations

1. **Module resolution uses `.js` extensions in `.ts` imports** (NodeNext). Every barrel/import in Phase 3 must follow this — e.g. `from '../state/customization-store.js'`.
2. **Everything SVG-DOM-ish gets `// @vitest-environment jsdom` at top of the test file** — consistently applied across core tests. Adapter tests will also need this because `localStorage` lives on jsdom's `window`.
3. **React components consistently use arrow-function `const X =` for local helpers** (the `Row` inside ExportPanel) and `export function X(…)` for top-level components. Maintain this split.
4. **No third-party UI kit** — all styling is raw Tailwind v4 utility classes, matching UI-SPEC.
5. **Focus ring is a 4-class incantation repeated everywhere** — Pattern S3 should be treated as a copy-paste string.
6. **"Mutation in place" is openly documented** where it happens (resource-inliner JSDoc). The customization-applier must follow the same transparency.
7. **No existing popover, modal, or toast** in the codebase. ResourceWarningBanner is the closest to a "notification surface"; ColorPickerPopover is the only genuinely new UI primitive introduced in Phase 3.
