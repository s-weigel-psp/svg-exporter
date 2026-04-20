# Phase 1: Foundation + Rasterize-Seek Spike - Research

**Researched:** 2026-04-20
**Domain:** pnpm monorepo scaffold + SMIL rasterization pipeline + preview UI with scrubber
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Initialize only packages needed for Phase 1: `apps/web`, `packages/core`, `packages/ui`. Create `packages/adapter` and `packages/pipeline` as empty reserved stubs (README only, no code).
- **D-02:** `apps/desktop` (Tauri) is NOT initialized in Phase 1.
- **D-03:** pnpm workspaces, Vite 8 + `@vitejs/plugin-react`, TypeScript 5.2 project references across packages. Root `turbo.json` or `pnpm -r` scripts for build/test.
- **D-04:** Phase 1 starts the real two-column layout — left column for SVG preview, right column stub — using the full React component tree and Tailwind CSS class structure. Production-shaped hierarchy, no visual polish.
- **D-05:** Duration value displayed inside the scrubber component: `{currentTime} / {totalDuration}` formatted as `0.0s / 12.0s`.
- **D-06:** Right column shows "No SVG loaded" placeholder text in Phase 1.
- **D-07:** Unit tests for `packages/core` run in Node via Vitest.
- **D-08:** Cross-browser rasterization accuracy validated manually in Phase 1 with a documented fixture set (3-5 SVG files). Fixtures live in `packages/core/fixtures/`.
- **D-09:** Playwright cross-browser automation deferred (Phase 4 or 5).
- **D-10:** `core/resource-inliner` built with warn-first, inline-where-easy approach. Inline: `data:` URIs and same-origin `<image href>` via fetch+base64. Warn only: cross-origin image, external `<use xlink:href>`, `@font-face` with external URL, fetched CSS. Warning surfaced as amber notice above preview.
- **D-11:** Full resource inlining is Phase 3+ enhancement.
- **D-12:** Phase 1 establishes main-thread rasterize contract: `pauseAnimations → setCurrentTime → rAF → XMLSerializer → data URI → Image.decode → drawImage`. Output is a canvas element with the frame drawn. Tested via pixel hash comparison.
- **D-13:** `RasterWorkerMessage` TypeScript interface defined in `packages/core` to document future worker boundary. Actual worker wired in Phase 2.
- **D-14:** Rasterization in Phase 1 runs synchronously on the main thread. No OffscreenCanvas, no workers yet.

### Claude's Discretion

- Vitest vs Jest: Vitest is preferred (ESM-native, faster, matches Vite ecosystem). Claude decides.
- Tailwind version (v3 vs v4): Use whatever the current stable version is at scaffold time. Claude decides.
- Specific Zustand setup: Not needed in Phase 1 (no color customization yet). Defer to Phase 3.
- Error boundary strategy: Claude decides the React error boundary topology.
- Node version: >=20 LTS; Claude decides the exact `.nvmrc` / `engines` pin.

### Deferred Ideas (OUT OF SCOPE)

- Full resource inlining (cross-origin images, external `<use>`, `@font-face`) — Phase 3+
- Recent files list (LOAD-04) — Phase 3
- Duration user override (DUR-04) — Phase 3
- Color customization panel — Phase 3
- Export controls — Phase 2+
- Playwright cross-browser automation — Phase 4+
- Tauri desktop scaffold — Phase 5
- Zero-copy ImageBitmap worker transfer — Phase 2 (when encoder worker exists)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| LOAD-01 | User can load SVG via drag-and-drop | HTML5 drag events on full drop zone area |
| LOAD-02 | User can load SVG via file-picker button | `<input type="file" accept=".svg">` + programmatic trigger |
| LOAD-03 | User can load SVG by pasting raw markup into a textarea | Textarea with change handler + paste event; validate on input |
| LOAD-05 | App displays clear error state when file not a valid SVG | DOMParser + error detection; error boundary pattern |
| PREV-01 | Animation preview renders in top-left with margin | Two-column Tailwind layout, preview in left column |
| PREV-02 | Preview sized to respect viewBox/intrinsic dimensions, aspect-preserving | CSS `aspect-ratio` from parsed viewBox; `object-fit: contain` equivalent |
| PREV-03 | Preview includes timeline scrubber with draggable playhead | Range input or custom div-based slider; rAF loop for live position |
| PREV-04 | Preview includes play/pause and restart controls | SVG `resumeAnimations`/`pauseAnimations`/`setCurrentTime(0)` |
| DUR-01 | Auto-detect export duration from SMIL timeline via LCM of repeat durations | Pure TS function in `packages/core`; integer-millisecond grid LCM |
| DUR-02 | For finite animations, use longest `dur + begin` | SMIL attribute parsing; handle `s`, `ms`, `min` units |
| DUR-03 | LCM budget cap (100ms compute, 60s value cap) with user-visible fallback flag | `detectDuration(el, { timeoutMs: 100, maxSeconds: 60 })` signature |
| DUR-05 | Duration value visible in UI before export | Scrubber component shows `{current} / {total}` via D-05 decision |
| RAST-01 | `pauseAnimations → setCurrentTime → rAF → XMLSerializer → data URI → Image.decode → drawImage` | Canonical rasterize contract verified against MDN + cloud four article |
| RAST-02 | External resources inlined or surfaced as warning | `core/resource-inliner` with warn-first approach (D-10) |
| RAST-03 | SharedImageBitmap / zero-copy transfer where available | `RasterWorkerMessage` interface defined (D-13); wired in Phase 2 |
| RAST-04 | Rasterization on main thread; encoding in worker | Architecture contract established; Phase 2 wires the worker |
| UX-01 | Visible empty state ("Drop an SVG here to start") | Full-viewport drop target in left column (D-05 specifics note) |
| UX-03 | Explicit error states with actionable messages | React error boundary + per-feature error UI patterns |
</phase_requirements>

---

## Summary

Phase 1 builds the entire data path from file-drop to pixel-on-canvas with a real preview and scrubber. It is the project's existential gate: if `SVGSVGElement.setCurrentTime(t)` plus `data:image/svg+xml` rasterization cannot produce frame-accurate, pixel-stable output across Chrome, Firefox, and Safari, the recording strategy must pivot before anything else is built.

The monorepo scaffold uses pnpm workspaces with `apps/web` and `packages/core`, `packages/ui`. Two additional packages (`packages/adapter`, `packages/pipeline`) are created as empty stubs with README files only — their import paths are claimed so Phase 2 and 3 can populate them without structural changes. TypeScript 5.2 project references wire the packages together; Vite 8 with `@vitejs/plugin-react` 6 serves the web app in dev. Tailwind CSS 4.2 styles the production-shaped two-column layout from day one.

The single most critical technical discipline for this phase is the SMIL seek-and-rasterize contract: always `pauseAnimations()` before seeking, force a synchronous layout flush (`getBoundingClientRect()`), await one `requestAnimationFrame`, then serialize via `XMLSerializer`, encode as `data:image/svg+xml;charset=utf-8,…` (not a blob URL — blob URLs taint the canvas in Safari), load into an `Image`, await `img.decode()`, then `drawImage` to a canvas. Skipping any step produces off-by-one frames or stale SMIL state. The resource-inliner must pre-inline same-origin external `<image href>` assets before rasterization to prevent canvas tainting.

**Primary recommendation:** Implement the rasterize contract exactly as specified in D-12 and RAST-01, validate it with pixel-hash comparison of two consecutive renders at the same time `t`, and document the Chrome/Firefox/Safari test results in `packages/core/fixtures/RESULTS.md` as a Phase 1 success artifact.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| SVG loading (drop/pick/paste) | Browser / Client | — | File I/O and drag events are browser-native; no server involved |
| SVG parsing + duration detection | Core package (pure TS) | — | Pure computation; DOM-free so unit-testable in Node |
| Resource inlining | Core package + Browser | — | Fetch runs in browser context; inline logic is pure |
| SMIL animation seek | Browser / Client (main thread) | — | `setCurrentTime` requires mounted `SVGSVGElement` in document |
| Frame rasterization | Browser / Client (main thread) | — | Chrome cannot rasterize SVG in Worker + OffscreenCanvas |
| Preview rendering | Browser / Client | — | Live `<svg>` DOM element in the left column |
| Timeline scrubber | UI package (React) | — | Pure UI interaction; reads/sets playback time |
| Duration detection | Core package | — | Pure computation on SMIL attributes; no DOM needed at test time |
| State management | UI package (Zustand) | — | Session state only in Phase 1; no persistence this phase |
| Error boundaries | UI package (React) | — | React's built-in error boundary mechanism |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.2.5 | UI framework | Verified current [VERIFIED: npm registry]; overwhelming ecosystem alignment with ffmpeg.wasm + Tauri; component model fits the preview+scrubber pattern cleanly |
| TypeScript | 5.2.2 | Type system | Locked decision (D-03); enables `PlatformAdapter` interface pattern and catches SVG API misuse |
| Vite | 8.0.9 | Build + dev server | Verified current [VERIFIED: npm registry]; Tauri's official recommendation; Rolldown-based; dev-server `server.headers` config sets COOP/COEP for local ffmpeg.wasm testing |
| @vitejs/plugin-react | 6.0.1 | React JSX transform + HMR | Verified current [VERIFIED: npm registry]; supports React 19 compiler features |
| Tailwind CSS | 4.2.2 | Styling | Verified current [VERIFIED: npm registry]; v4 uses `@tailwindcss/vite` plugin, no PostCSS config dance; utility-first keeps CSS surface small alongside SVG `<style>` complexity |
| @tailwindcss/vite | 4.2.2 | Tailwind v4 Vite plugin | Verified current [VERIFIED: npm registry]; replaces old PostCSS plugin for v4 |

### Supporting (Phase 1)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Vitest | 4.1.4 | Unit test runner | Verified current [VERIFIED: npm registry]; ESM-native, matches Vite config; runs `packages/core` tests in Node with jsdom for DOM-touching tests |
| @vitest/ui | 4.1.4 | Vitest browser UI | Optional; local development convenience |
| jsdom | 29.0.2 | DOM in Node for testing | Verified current [VERIFIED: npm registry]; used by Vitest environment; needed to test SVG parsing functions that return DOM-shaped objects |
| DOMPurify | 3.4.0 | SVG sanitization | Verified current [VERIFIED: npm registry]; strip `<script>`, `on*` attributes from user-uploaded SVGs before insertion into the app |
| @types/dompurify | 3.2.0 | DOMPurify TS types | Verified current [VERIFIED: npm registry] |
| @types/react | 19.2.14 | React TS types | Verified current [VERIFIED: npm registry] |
| lucide-react | 1.8.0 | Icon set | Verified current [VERIFIED: npm registry]; play/pause/restart icons for preview controls |
| ESLint | 10.2.1 | Linting | Verified current [VERIFIED: npm registry]; flat config (eslint.config.ts) |
| typescript-eslint | 8.58.2 | TS-aware ESLint rules | Verified current [VERIFIED: npm registry]; catches platform-import violations |
| Prettier | 3.8.3 | Code formatting | Verified current [VERIFIED: npm registry] |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Tailwind v4 | Tailwind v3 | v3 is still supported but uses the legacy PostCSS setup; v4 is the current stable and works with `@tailwindcss/vite` natively — use v4 |
| Vitest | Jest | Jest requires extra ESM config, slower; Vitest is the natural choice for a Vite project |
| DOMPurify | sanitize-html | sanitize-html is HTML-focused; DOMPurify has first-class SVG profile support |
| lucide-react | heroicons | Both work; lucide-react has wider icon coverage and is the more actively maintained option in 2026 |

### pnpm Note

pnpm is not globally installed on the current machine [VERIFIED: `which pnpm` returned empty]. The scaffold step must install it first via `npm install -g pnpm` or `corepack enable pnpm`. Node v20.20.1 is available [VERIFIED: `node --version`], which is >= 20 LTS as required.

**Installation (after pnpm available):**
```bash
# Install pnpm if not present
corepack enable pnpm
# or: npm install -g pnpm

# Scaffold monorepo root
pnpm init

# Install per-workspace packages (examples)
pnpm --filter apps/web add react@19.2.5 react-dom@19.2.5
pnpm --filter apps/web add -D vite@8.0.9 @vitejs/plugin-react@6.0.1 typescript@5.2.2
pnpm --filter apps/web add -D tailwindcss@4.2.2 @tailwindcss/vite@4.2.2
pnpm --filter packages/core add -D vitest@4.1.4 @vitest/ui@4.1.4 jsdom@29.0.2 typescript@5.2.2
pnpm add -D dompurify@3.4.0 @types/dompurify@3.2.0
pnpm add -D lucide-react@1.8.0
pnpm add -D eslint@10.2.1 typescript-eslint@8.58.2 prettier@3.8.3
```

---

## Architecture Patterns

### System Architecture Diagram

```
User Action (drop / pick / paste)
        │
        ▼
[DropZone / FileInput / PasteArea]  ← apps/web → packages/ui
        │ raw SVG string
        ▼
[SVG Sanitizer] (DOMPurify, SVG profile)
        │ sanitized SVG string
        ▼
[svg-parser] (packages/core)  ← DOMParser in browser; pure string in tests
        │ { svgEl: SVGSVGElement, viewBox, intrinsicSize }
        ▼
[resource-inliner] (packages/core + fetch)
        │ mutated SVG with same-origin images inlined; warn list emitted
        ▼
[duration-detector] (packages/core)
        │ { duration: number, method: 'lcm'|'fallback', warnings: string[] }
        ▼
[Project Store] (Zustand, packages/ui)
        │ svgSource, svgEl, duration, resourceWarnings
        ├──────────────────────────────────────────────────┐
        ▼                                                  ▼
[Preview Component]                              [Resource Warning Banner]
   ├── live <svg> in DOM (left column)            amber notice if warnings
   ├── aspect-preserving container
   └── [Scrubber Component]
          ├── rAF loop → svgEl.currentTime read
          ├── drag → setCurrentTime(t) + rasterize
          └── play/pause/restart controls
                    │
                    │  (on scrub or frame request)
                    ▼
          [rasterize-frame] (main thread, D-14)
               pauseAnimations()
               setCurrentTime(t)
               getBoundingClientRect()   ← flush SMIL queue
               await rAF
               XMLSerializer.serializeToString()
               encodeURIComponent() → data:image/svg+xml,…
               img.src = dataUri
               await img.decode()
               ctx.drawImage(img, 0, 0, w, h)
               → canvas (for pixel hash verification)
```

### Recommended Project Structure

```
svg-animation-exporter/
├── pnpm-workspace.yaml           # packages: ['apps/*', 'packages/*']
├── package.json                  # root: scripts dev:web, test, lint
├── tsconfig.base.json            # shared: strict, moduleResolution bundler
├── .nvmrc                        # "20"
├── .prettierrc
├── eslint.config.ts
│
├── packages/
│   ├── core/                     # pure TS, no DOM, no platform
│   │   ├── src/
│   │   │   ├── svg-parser.ts             # parseSvg(markup: string) → ParsedSvg
│   │   │   ├── duration-detector.ts      # detectDuration(el, opts) → DurationResult
│   │   │   ├── resource-inliner.ts       # inlineResources(el) → InlineResult
│   │   │   ├── rasterize.ts              # rasterizeFrame(el, t, w, h) → HTMLCanvasElement
│   │   │   ├── raster-worker-message.ts  # RasterWorkerMessage interface (D-13)
│   │   │   └── index.ts
│   │   ├── fixtures/                     # SMIL SVG test files + RESULTS.md
│   │   │   ├── simple-spin.svg           # single animation
│   │   │   ├── compound-lcm.svg          # 2s+3s+4s = 12s LCM
│   │   │   ├── external-image-warn.svg   # triggers resource-inliner warn path
│   │   │   ├── syncbase-chain.svg        # begin="anim.end" chaining
│   │   │   └── RESULTS.md                # cross-browser test results (filled manually)
│   │   ├── package.json                  # "type": "module"; exports "."
│   │   ├── tsconfig.json                 # extends ../../tsconfig.base.json
│   │   └── vitest.config.ts
│   │
│   ├── ui/                       # React components + Zustand stores
│   │   ├── src/
│   │   │   ├── components/
│   │   │   │   ├── DropZone.tsx          # drag-drop + click-to-open; full viewport in left col
│   │   │   │   ├── Preview.tsx           # aspect-preserving SVG host
│   │   │   │   ├── Scrubber.tsx          # range slider + time readout + play/pause/restart
│   │   │   │   ├── ResourceWarningBanner.tsx   # amber notice
│   │   │   │   ├── ErrorBoundary.tsx     # React class error boundary
│   │   │   │   └── RightColumnStub.tsx   # "No SVG loaded" placeholder (D-06)
│   │   │   ├── hooks/
│   │   │   │   ├── useSvgLoader.ts       # orchestrates load → sanitize → parse → inline → detect
│   │   │   │   └── usePlayback.ts        # rAF loop, play/pause/seek state
│   │   │   ├── state/
│   │   │   │   └── project-store.ts      # svgSource, svgEl, duration, resourceWarnings, error
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── adapter/
│   │   └── README.md             # STUB — Phase 3 populates
│   │
│   └── pipeline/
│       └── README.md             # STUB — Phase 2 populates
│
└── apps/
    └── web/
        ├── index.html
        ├── vite.config.ts        # COOP/COEP dev headers; VITE_PLATFORM='browser'
        ├── src/
        │   ├── main.tsx
        │   └── App.tsx           # two-column layout; imports packages/ui
        ├── public/               # static assets (favicon etc.)
        └── package.json
```

### Pattern 1: SMIL Seek-and-Rasterize Contract (RAST-01)

**What:** Deterministic, frame-accurate rasterization of any SMIL time `t`.

**When to use:** For every frame produced by the scrubber or the recording pipeline.

**Step-by-step (main thread, D-12 + D-14):**
```typescript
// Source: MDN SVGSVGElement + Cloud Four article + PITFALLS.md Pitfall 5
// [CITED: https://cloudfour.com/thinks/rasterizing-svg-animations/]
// [CITED: https://wiki.mozilla.org/SMIL:Timing_Model]

export async function rasterizeFrame(
  svgEl: SVGSVGElement,
  t: number,
  width: number,
  height: number,
): Promise<HTMLCanvasElement> {
  // 1. Freeze animation clock — prevents drift between seek and serialize
  svgEl.pauseAnimations();

  // 2. Seek to time t
  svgEl.setCurrentTime(t);

  // 3. Force synchronous SMIL queue flush (Firefox + WebKit require this)
  svgEl.getBoundingClientRect();

  // 4. Await one rAF — lets the browser apply the seek to all animated values
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

  // 5. Recurse into nested <svg> elements (each has its own timeline)
  svgEl.querySelectorAll('svg').forEach(inner => {
    inner.pauseAnimations();
    inner.setCurrentTime(t);
  });

  // 6. Serialize to string — captures current animVal state
  const markup = new XMLSerializer().serializeToString(svgEl);

  // 7. Use data URI, NOT blob URL — blob URLs taint canvas in Safari
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

  // 8. Load into Image + decode
  const img = new Image(width, height);
  img.src = dataUri;
  await img.decode();

  // 9. Draw to canvas
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, width, height);

  return canvas;
}
```

**Verification:** Call `rasterizeFrame` twice at the same `t`. Hash each canvas with:
```typescript
async function hashCanvas(canvas: HTMLCanvasElement): Promise<string> {
  const ctx = canvas.getContext('2d')!;
  const buf = ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer;
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2,'0')).join('');
}
// PASS if hash1 === hash2 for the same t on the same SVG
```

### Pattern 2: Duration Detection (DUR-01, DUR-02, DUR-03)

**What:** LCM of `dur` values of `repeatCount="indefinite"` animations, time-boxed to prevent blowup.

```typescript
// Source: PROJECT.md + PITFALLS.md Pitfall 4
// [ASSUMED] LCM integer-millisecond grid approach; verified against PITFALLS.md guidance

export interface DurationResult {
  duration: number;          // seconds
  method: 'lcm' | 'fallback';
  warnings: string[];        // populated when fallback used
}

export function detectDuration(
  svgEl: SVGSVGElement,
  opts: { timeoutMs?: number; maxSeconds?: number } = {}
): DurationResult {
  const { timeoutMs = 100, maxSeconds = 60 } = opts;
  const deadline = performance.now() + timeoutMs;

  // Collect all SMIL animation elements
  const anims = svgEl.querySelectorAll('animate, animateTransform, animateMotion, set');

  // Phase A: find indefinite-repeat durations for LCM
  const indefiniteDursMs: number[] = [];
  let longestFiniteMs = 0;

  for (const el of anims) {
    const dur = parseDuration(el.getAttribute('dur') ?? '');
    const begin = parseDuration(el.getAttribute('begin') ?? '0s');
    const repeatCount = el.getAttribute('repeatCount');
    if (dur <= 0) continue;

    if (repeatCount === 'indefinite') {
      // Sub-frame durations treated as 16ms minimum (one frame at 60fps)
      indefiniteDursMs.push(Math.max(Math.round(dur * 1000), 16));
    } else {
      const repeatDur = parseDuration(el.getAttribute('repeatDur') ?? '');
      const end = begin + (repeatDur > 0 ? repeatDur : dur * (Number(repeatCount) || 1));
      longestFiniteMs = Math.max(longestFiniteMs, Math.round(end * 1000));
    }
  }

  // Phase B: attempt LCM
  if (indefiniteDursMs.length > 0) {
    let lcmMs = indefiniteDursMs[0];
    let overflow = false;

    for (let i = 1; i < indefiniteDursMs.length; i++) {
      if (performance.now() > deadline) { overflow = true; break; }
      lcmMs = lcm(lcmMs, indefiniteDursMs[i]);
      if (lcmMs > maxSeconds * 1000) { overflow = true; break; }
    }

    if (!overflow) {
      return { duration: lcmMs / 1000, method: 'lcm', warnings: [] };
    }
  }

  // Phase C: fallback to longest dur + begin
  const fallbackMs = Math.max(longestFiniteMs, ...indefiniteDursMs.map(d => d));
  const fallbackS = fallbackMs > 0 ? fallbackMs / 1000 : 5; // final default: 5s
  return {
    duration: Math.min(fallbackS, maxSeconds),
    method: 'fallback',
    warnings: ['LCM computation exceeded budget or cap. Using longest animation duration as fallback.'],
  };
}

function lcm(a: number, b: number): number {
  return (a / gcd(a, b)) * b;
}
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}
```

`parseDuration` must handle `s`, `ms`, `min` units and clock values (`HH:MM:SS.fraction`).

### Pattern 3: Resource Inliner (RAST-02, D-10)

**What:** Pre-process SVG to inline same-origin images; warn on cross-origin.

```typescript
// [CITED: https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Drawing_DOM_objects_into_a_canvas]

export interface InlineResult {
  /** The mutated SVGSVGElement (in-place mutation) */
  svgEl: SVGSVGElement;
  warnings: ResourceWarning[];
}

export interface ResourceWarning {
  element: string;   // 'image' | 'use' | 'font-face'
  href: string;
  reason: string;
}

export async function inlineResources(svgEl: SVGSVGElement): Promise<InlineResult> {
  const warnings: ResourceWarning[] = [];

  // Inline <image href="…"> same-origin references
  const images = svgEl.querySelectorAll('image');
  for (const img of images) {
    const href = img.getAttribute('href') ?? img.getAttribute('xlink:href') ?? '';
    if (!href || href.startsWith('data:')) continue; // already inline

    try {
      const url = new URL(href, location.href);
      if (url.origin === location.origin) {
        // Same-origin: fetch and base64
        const res = await fetch(href);
        const blob = await res.blob();
        const dataUri = await blobToDataUri(blob);
        img.setAttribute('href', dataUri);
      } else {
        // Cross-origin: warn only
        img.removeAttribute('href');
        img.removeAttribute('xlink:href');
        warnings.push({ element: 'image', href, reason: 'Cross-origin image removed to prevent canvas tainting' });
      }
    } catch {
      warnings.push({ element: 'image', href, reason: 'Failed to fetch — removed' });
    }
  }

  // Warn on cross-origin <use> and @font-face (full inline is Phase 3+)
  svgEl.querySelectorAll('use').forEach(u => {
    const href = u.getAttribute('href') ?? u.getAttribute('xlink:href') ?? '';
    if (href.includes('#') && !href.startsWith('#')) {
      warnings.push({ element: 'use', href, reason: 'External <use> reference not yet inlined' });
    }
  });

  // @font-face with external URL warnings
  svgEl.querySelectorAll('style').forEach(style => {
    const matches = [...style.textContent!.matchAll(/@font-face[^}]*src:\s*url\(([^)]+)\)/g)];
    matches.forEach(m => {
      const url = m[1].replace(/['"`]/g, '');
      if (!url.startsWith('data:')) {
        warnings.push({ element: 'font-face', href: url, reason: 'External @font-face not inlined' });
      }
    });
  });

  return { svgEl, warnings };
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => res(reader.result as string);
    reader.onerror = rej;
    reader.readAsDataURL(blob);
  });
}
```

### Pattern 4: SVG Loader Hook (LOAD-01, LOAD-02, LOAD-03, LOAD-05)

**What:** Orchestrates the full load pipeline for all three input methods.

```typescript
// packages/ui/src/hooks/useSvgLoader.ts  [ASSUMED — standard React hook pattern]

type LoadState =
  | { status: 'empty' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; svgEl: SVGSVGElement; duration: DurationResult; warnings: ResourceWarning[] };

export function useSvgLoader() {
  const setProject = useProjectStore(s => s.setProject);

  const load = useCallback(async (markup: string, sourceName?: string) => {
    setProject({ status: 'loading' });

    // 1. Sanitize (DOMPurify SVG profile)
    const clean = DOMPurify.sanitize(markup, {
      USE_PROFILES: { svg: true, svgFilters: true },
      ADD_TAGS: ['use'],
    });

    // 2. Parse
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'image/svg+xml');
    const parseError = doc.querySelector('parsererror');
    if (parseError) {
      setProject({ status: 'error', message: 'Not a valid SVG file.' });
      return;
    }
    const svgEl = doc.documentElement as unknown as SVGSVGElement;

    // 3. Inline resources
    const { warnings } = await inlineResources(svgEl);

    // 4. Detect duration
    const duration = detectDuration(svgEl);

    // 5. Mount in hidden container to activate SMIL engine
    const host = document.getElementById('svg-host')!;
    host.replaceChildren(svgEl);

    setProject({ status: 'ready', svgEl, duration, warnings });
  }, [setProject]);

  return { load };
}
```

The hidden `#svg-host` div is in the DOM but `visibility: hidden; position: absolute; pointer-events: none` — SMIL requires the SVG to be in the document to animate.

### Pattern 5: Scrubber Component (PREV-03, PREV-04, DUR-05)

**What:** Timeline bar with draggable playhead and play/pause/restart controls.

Key behavior points (not full component code):
- A `useRef<number>` tracks the rAF ID for the playback loop
- During playback: each rAF reads `svgEl.getCurrentTime()`, updates the range input value
- On drag: `svgEl.pauseAnimations()` → `svgEl.setCurrentTime(value)` — do NOT rasterize during live scrub (too slow); render the live SVG preview only
- Display: `{(currentTime).toFixed(1)}s / {(totalDuration).toFixed(1)}s` per D-05
- Restart: `svgEl.setCurrentTime(0); svgEl.resumeAnimations()`
- The range input's `step` should be `0.016` (one 60fps frame) to allow fine control

### Pattern 6: RasterWorkerMessage Interface (D-13, RAST-03)

**What:** TypeScript contract for future worker boundary.

```typescript
// packages/core/src/raster-worker-message.ts
// Defines Phase 2 worker boundary — no implementation in Phase 1

export interface RasterWorkerRequest {
  type: 'rasterize';
  /** Frame time in seconds */
  frameTime: number;
  width: number;
  height: number;
}

export interface RasterWorkerResponse {
  type: 'frame';
  /** Transferable zero-copy — use in postMessage([response], [response.bitmap]) */
  bitmap: ImageBitmap;
  frameTime: number;
}
```

### Anti-Patterns to Avoid

- **Using blob URLs as `<img src>`:** Blob URLs taint the canvas in Safari. Always use `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}` [CITED: .planning/research/PITFALLS.md Pitfall 3]
- **Reading SMIL state immediately after `setCurrentTime`:** The update queue is asynchronous; always force a layout flush + rAF wait before serializing [CITED: .planning/research/PITFALLS.md Pitfall 5]
- **Skipping `pauseAnimations()` before seeking:** Without pausing, the clock keeps advancing and accumulated drift makes consecutive same-t rasters differ [CITED: Mozilla SMIL Timing Model wiki]
- **Putting DOM work in `packages/core`:** `core` must remain Node-compatible for Vitest; any code that calls `document.*` or returns an `SVGSVGElement` lives in `packages/ui` hooks or `apps/web` [CITED: .planning/research/ARCHITECTURE.md Anti-Pattern 2]
- **Mounting the SVG with `dangerouslySetInnerHTML` without sanitization:** `<script>` tags in SVG execute at the app's origin; always DOMPurify first [CITED: .planning/research/PITFALLS.md Security Mistakes]
- **Scrubbing via rasterize-per-drag-event:** Rasterizing on every mousemove is too slow (each rasterize includes a rAF + decode). During live drag, update `setCurrentTime` and let the live SVG render naturally; only rasterize on mouseup if a snapshot is needed.
- **Naive LCM without time-boxing:** Must time-box at 100ms and cap at 60s [CITED: .planning/research/PITFALLS.md Pitfall 4]

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SVG sanitization | Custom tag allowlist | DOMPurify with `USE_PROFILES: { svg: true, svgFilters: true }` | XSS via `<script>`, `on*` attributes; DOMPurify maintains the allowlist against current browser capabilities |
| SVG rendering in JS | `canvg` or similar re-implementations | Native `<img src="data:image/svg+xml,…">` + `drawImage` | Only the browser's rendering engine honors SMIL; JS reimplementations cannot seek animations |
| Range/slider scrubber | Custom drag handler | HTML `<input type="range">` with CSS styling | Keyboard accessibility is built-in; cross-browser normalization is handled |
| Crypto hashing (for pixel verification) | Manual CRC | `crypto.subtle.digest('SHA-256', buffer)` | Available in all modern browsers, works in workers too |
| Icon SVGs inline | Manually maintained SVGs | `lucide-react` | Tree-shakable, consistent style, maintained |

**Key insight:** SVG-in-browser animation is a platform feature, not a library feature. Fighting the platform by re-rendering in JS (canvg) gives up SMIL support entirely and gains nothing.

---

## Common Pitfalls

### Pitfall 1: SMIL Queue Not Flushed Before Serialize

**What goes wrong:** `setCurrentTime(t)` puts an event on the SMIL queue; reading `animVal` or calling `XMLSerializer` immediately after can return stale values from the previous frame.

**Why it happens:** The SMIL update cycle is queue-based, not synchronous, in Firefox and WebKit.

**How to avoid:** Always: `pauseAnimations()` → `setCurrentTime(t)` → `getBoundingClientRect()` (forces layout flush) → await one `requestAnimationFrame` → then `XMLSerializer.serializeToString()`. [CITED: .planning/research/PITFALLS.md Pitfall 5]

**Warning signs:** Export frames look "one frame behind" the preview; two consecutive renders at same `t` produce different pixels; Firefox-only drift.

### Pitfall 2: Blob URL Canvas Tainting

**What goes wrong:** Using `URL.createObjectURL(blob)` as the `<img src>` for rasterization taints the canvas in Safari, causing `SecurityError` on `getImageData()` or `toBlob()`.

**Why it happens:** Blob URL origin-clean semantics differ across engines; Safari (and pre-recent Chromium) treats `drawImage` with a blob-URL SVG as tainted.

**How to avoid:** Always use `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`. Data URIs are universally origin-clean. [CITED: .planning/research/STACK.md — SVG rasterization pattern]

**Warning signs:** Works in Chrome, fails in Safari; `SecurityError` on canvas pixel read; exports are blank in Safari.

### Pitfall 3: Nested SVG Timelines

**What goes wrong:** An `<svg>` nested inside another `<svg>` has its own independent animation timeline. Calling `setCurrentTime` on the outer SVG does not seek the inner one.

**Why it happens:** Each `SVGSVGElement` maintains its own clock. Nested SVGs are common in icon-based animations.

**How to avoid:** After seeking the root SVG, call `svgEl.querySelectorAll('svg').forEach(inner => { inner.pauseAnimations(); inner.setCurrentTime(t); })`. [CITED: .planning/research/PITFALLS.md Pitfall 5]

**Warning signs:** Inner animated elements don't move during export; nested components appear frozen at t=0.

### Pitfall 4: LCM Blowup on Pathological Durations

**What goes wrong:** Durations like `0.017s`, `1.3s`, `7.11s` are near-coprime on the millisecond grid; LCM reaches tens of thousands of seconds.

**Why it happens:** LCM is unbounded. Floating-point durations become irrational on integer grids.

**How to avoid:** Time-box the LCM loop to 100ms; cap the running LCM at 60s; fall back to `longest dur + begin`; use a minimum floor of 16ms per duration. [CITED: .planning/research/PITFALLS.md Pitfall 4]

**Warning signs:** Duration detection hangs; detected duration is suspiciously large; preview and export lengths differ.

### Pitfall 5: Canvas Tainting From External SVG Resources

**What goes wrong:** SVGs referencing `<image href="https://example.com/…">` or external `@font-face` URLs taint the canvas when drawn via `drawImage`, causing `SecurityError` on `getImageData`.

**Why it happens:** Same-origin-policy applies to `drawImage` of images containing cross-origin sub-resources.

**How to avoid:** Run `inlineResources(svgEl)` before rasterization; for cross-origin resources that cannot be inlined, remove the element and surface a warning to the user. [CITED: .planning/research/PITFALLS.md Pitfall 3]

**Warning signs:** `SecurityError` on `getImageData`; canvas appears blank; works locally (with CORS-cooperative server) but fails in production.

### Pitfall 6: pnpm Not Installed

**What goes wrong:** `pnpm` is not available on the current machine [VERIFIED: `which pnpm` returned empty].

**Why it happens:** pnpm is not globally installed; Node v20 ships corepack but it may need enabling.

**How to avoid:** First task in the wave must enable pnpm via `corepack enable pnpm` or `npm install -g pnpm`. Verify with `pnpm --version` before any workspace commands.

**Warning signs:** `command not found: pnpm`; workspace commands fail immediately.

### Pitfall 7: TypeScript 5.2 vs 6.x

**What goes wrong:** TypeScript 6.x was released after the stack was researched; using the wrong TS version may introduce incompatibilities with Vite 8 or @vitejs/plugin-react 6.

**Why it happens:** TypeScript has a fast release cadence. The stack pins to 5.2.2 per the project decision.

**How to avoid:** Pin `typescript@5.2.2` explicitly in each package's `package.json`. The current latest on npm is 6.0.3 [VERIFIED: npm registry] — do NOT use this; stick to 5.2.2 per D-03.

**Warning signs:** TS errors from 5.x → 6.x API changes; plugin-react type incompatibilities.

---

## Code Examples

### Verified Patterns

#### Vite dev server COOP/COEP headers (for future ffmpeg.wasm in Phase 2)
```typescript
// apps/web/vite.config.ts
// Source: [CITED: https://vite.dev/guide/env-and-mode + .planning/research/STACK.md]
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.VITE_PLATFORM': JSON.stringify('browser'),
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
});
```

#### pnpm-workspace.yaml
```yaml
# svg-animation-exporter/pnpm-workspace.yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

#### tsconfig.base.json (shared)
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"]
  }
}
```

#### packages/core/vitest.config.ts
```typescript
// Source: [CITED: https://vitest.dev/config/] [ASSUMED — standard vitest config]
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',          // pure TS tests run in node
    include: ['src/**/*.test.ts'],
    globals: true,
  },
});
```

For tests that need DOM (SVG parsing tests that use `DOMParser`), use `environment: 'jsdom'` per-file with `// @vitest-environment jsdom` comment directive.

#### Tailwind v4 CSS entry
```css
/* apps/web/src/index.css */
@import "tailwindcss";
```

No `tailwind.config.js` needed for v4 — Tailwind scans source automatically. [CITED: https://tailwindcss.com/docs/upgrade-guide#changes-from-v3-to-v4]

#### Two-column layout shell (App.tsx)
```tsx
// apps/web/src/App.tsx  [ASSUMED — standard Tailwind two-column pattern]
export default function App() {
  return (
    <div className="flex h-screen bg-gray-950 text-gray-100">
      {/* Left column: SVG preview area */}
      <main className="flex flex-1 flex-col p-6">
        <DropZoneOrPreview />
      </main>
      {/* Right column: controls stub */}
      <aside className="w-80 border-l border-gray-800 p-6 flex flex-col">
        <RightColumnStub />
      </aside>
    </div>
  );
}
```

#### DOMPurify SVG sanitization
```typescript
// [CITED: https://github.com/cure53/DOMPurify#use-dompurify-in-a-vue-react-or-another-framework]
import DOMPurify from 'dompurify';

const clean = DOMPurify.sanitize(rawMarkup, {
  USE_PROFILES: { svg: true, svgFilters: true },
  ADD_TAGS: ['use'],              // <use> is safe and needed
  FORBID_TAGS: ['script'],        // explicit block (sanitizer strips anyway)
  FORBID_ATTR: ['onload', 'onerror', 'onclick'],  // belt-and-braces
});
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Tailwind v3 (PostCSS plugin) | Tailwind v4 (`@tailwindcss/vite`) | v4 released 2025 | No `tailwind.config.js`; faster builds via Vite plugin |
| `mp4-muxer` for WebCodecs | Mediabunny (same author) | 2025 | Not relevant to Phase 1; note for Phase 2+ |
| React 18 concurrent features | React 19 (Actions, `use`, Server Actions) | React 19 stable Dec 2024 | `use(promise)` simplifies async state; not needed in Phase 1 but available |
| TypeScript 5.x module resolution | TypeScript `"moduleResolution": "bundler"` | TS 5.0+ | Correctly resolves ESM package exports in a Vite/pnpm monorepo |

**SMIL deprecation status:** Chromium's 2015 deprecation intent was reversed in 2017 after community pushback. SMIL is NOT deprecated in any browser as of 2026. [CITED: https://css-tricks.com/smil-is-dead-long-live-smil-a-guide-to-alternatives-to-smil-features/] [CITED: https://caniuse.com/svg-smil — shows GREEN across all modern browsers]

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `corepack enable pnpm` works on the target machine to install pnpm | Environment Availability | Wave 0 must use `npm install -g pnpm` as fallback; delays first task |
| A2 | TypeScript 5.2.2 is compatible with the current `@types/react@19.2.14` | Standard Stack | May need to use a different `@types/react` version pinned to TS 5.2 |
| A3 | `getBoundingClientRect()` reliably flushes the SMIL queue in current Firefox and Safari | Pattern 1 (rasterize) | May need a `document.documentElement.offsetHeight` alternative flush method; cross-browser validation required |
| A4 | Tailwind v4's automatic source scanning will find all classes in `packages/ui` when the Tailwind plugin is configured in `apps/web/vite.config.ts` | Standard Stack | May need to add explicit `@source` directives pointing to workspace packages |
| A5 | The `detectDuration` LCM function's `parseDuration` handles all SMIL time value formats (clock values, metric offsets) correctly | Pattern 2 | Edge-case formats (e.g. `"2min"`, `"01:30:00.5"`) may return 0 if not handled; validated by fixture tests |

---

## Open Questions (RESOLVED)

1. **Tailwind v4 cross-workspace scanning** — RESOLVED
   - What we know: Tailwind v4 auto-scans by default; `@tailwindcss/vite` is the plugin
   - What's unclear: Whether auto-scan covers files in sibling `packages/ui/src/` when the Vite config is in `apps/web/`
   - Resolution: `@source "../../packages/ui/src"` added in `apps/web/src/index.css` (Plan 04, Task 1). This is explicit and safe regardless of auto-scan behaviour.

2. **SMIL `pauseAnimations` in hidden containers** — RESOLVED
   - What we know: SMIL requires the SVG to be in the document for `setCurrentTime` to work; the SVG host is `visibility: hidden`
   - What's unclear: Whether `visibility: hidden` sufficiently activates the SMIL engine across all browsers (display:none definitely does not)
   - Resolution: Moot — the Option B mounting strategy (adopted in Plan 03) places `svgEl` directly in the visible Preview container via `useEffect`. There is no hidden host div. SMIL activates as soon as the element enters the live document.

3. **TypeScript 5.2.2 + pnpm workspace package resolution** — RESOLVED
   - What we know: `"moduleResolution": "bundler"` handles ESM correctly; pnpm uses symlinks for workspace packages
   - What's unclear: Whether TS project references require explicit `references` entries in every tsconfig or whether `paths` aliases suffice in a Vite-only build
   - Resolution: Using Vite's `resolve.alias` in `apps/web/vite.config.ts` for build-time resolution (Plan 04, Task 1). Full TS project references skipped — Vite handles module resolution at build time; `tsc --noEmit` type-checks each package independently.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All | ✓ | v20.20.1 | — |
| pnpm | Monorepo | ✗ | — | `corepack enable pnpm` or `npm i -g pnpm` |
| Git | Version control | ✓ | (system git) | — |
| npm | Bootstrapping pnpm | ✓ | (bundled with Node) | — |
| Chrome/Edge | Manual cross-browser test | [ASSUMED] ✓ | current | Firefox-only baseline if missing |
| Firefox | Manual cross-browser test | [ASSUMED] ✓ | current | Chrome-only baseline |
| Safari/WebKit | Manual cross-browser test | [ASSUMED] — Linux only, no Safari | — | Test on macOS or use WebKitGTK |

**Missing dependencies with no fallback:**
- Safari native for cross-browser testing on Linux — WebKitGTK may be available but is not Safari

**Missing dependencies with fallback:**
- pnpm — install via corepack or npm; must be done in Wave 0 before any workspace commands

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.4 |
| Config file | `packages/core/vitest.config.ts` (Wave 0 gap) |
| Quick run command | `pnpm --filter packages/core test` |
| Full suite command | `pnpm -r test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DUR-01 | LCM detection from indefinite-repeat SMIL | unit | `pnpm --filter packages/core test -- duration-detector` | ❌ Wave 0 |
| DUR-02 | Longest `dur + begin` for finite animations | unit | `pnpm --filter packages/core test -- duration-detector` | ❌ Wave 0 |
| DUR-03 | LCM budget cap fallback | unit | `pnpm --filter packages/core test -- duration-detector` | ❌ Wave 0 |
| RAST-01 | `pauseAnimations → setCurrentTime → rAF → drawImage` contract | manual | See fixtures/RESULTS.md | ❌ Wave 0 |
| RAST-01 | Pixel-hash idempotency (same t → same hash) | unit | `pnpm --filter packages/core test -- rasterize` | ❌ Wave 0 |
| RAST-02 | Same-origin image inlining | unit | `pnpm --filter packages/core test -- resource-inliner` | ❌ Wave 0 |
| RAST-02 | Cross-origin warning emitted | unit | `pnpm --filter packages/core test -- resource-inliner` | ❌ Wave 0 |
| LOAD-05 | Invalid SVG surfaces error state | unit | `pnpm --filter packages/core test -- svg-parser` | ❌ Wave 0 |

Note: RAST-01 pixel-hash idempotency requires a browser environment (jsdom cannot run SMIL). Mark as manual cross-browser test validated via fixture set per D-08. The unit test can verify the function's structural contract (correct call sequence, correct data URI format) with a mock SVG element.

### Sampling Rate

- **Per task commit:** `pnpm --filter packages/core test`
- **Per wave merge:** `pnpm -r test`
- **Phase gate:** Full suite green + manual fixture validation documented in `packages/core/fixtures/RESULTS.md` before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] `packages/core/vitest.config.ts` — test runner config
- [ ] `packages/core/src/duration-detector.test.ts` — covers DUR-01/02/03
- [ ] `packages/core/src/resource-inliner.test.ts` — covers RAST-02
- [ ] `packages/core/src/svg-parser.test.ts` — covers LOAD-05
- [ ] `packages/core/fixtures/` directory with 4-5 SVG fixture files
- [ ] `packages/core/fixtures/RESULTS.md` — cross-browser test results template
- [ ] Framework install: `corepack enable pnpm` — if pnpm not detected

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | No auth in this tool |
| V3 Session Management | no | No sessions |
| V4 Access Control | no | Single-user local app |
| V5 Input Validation | yes | DOMPurify SVG profile on all user-supplied SVG markup; parse-error detection |
| V6 Cryptography | yes | `crypto.subtle.digest` for pixel hash verification; no hand-rolled crypto |

### Known Threat Patterns for {SVG input + canvas rendering}

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| `<script>` tag in uploaded SVG | Spoofing / Elevation of Privilege | DOMPurify strips `<script>` before insertion into DOM |
| `on*` event attributes (onclick, onload) in SVG | Tampering | DOMPurify strips all event handlers in SVG profile |
| External `<image href>` loading attacker-controlled content | Information Disclosure | resource-inliner removes cross-origin hrefs; same-origin only fetched |
| `<foreignObject>` containing hostile HTML | Tampering / XSS | DOMPurify SVG profile strips or sanitizes `<foreignObject>` content |
| Canvas tainting → error message info leak | Information Disclosure | Always wrap `getImageData` in try/catch; return generic error to user |
| SVG CSS `@import url(evil.css)` | Tampering | DOMPurify strips `@import` in style blocks |

---

## Sources

### Primary (HIGH confidence)
- `.planning/research/STACK.md` — exact library versions, ffmpeg.wasm loading pattern, Tauri patterns [VERIFIED: cross-referenced with npm registry]
- `.planning/research/ARCHITECTURE.md` — monorepo structure, component boundaries, rasterization pipeline topology
- `.planning/research/PITFALLS.md` — SMIL seek pitfalls, canvas tainting, LCM blowup, security mistakes
- `.planning/research/SUMMARY.md` — executive synthesis, Phase 1 scope and success criteria
- npm registry (2026-04-20) — versions verified for: react, vite, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite, vitest, dompurify, typescript, lucide-react, eslint, typescript-eslint, prettier [VERIFIED: npm view]
- MDN — `SVGSVGElement.setCurrentTime`, `SVGSVGElement.pauseAnimations`, `XMLSerializer`, canvas tainting rules
- Mozilla SMIL Timing Model wiki — queue-based update semantics [CITED: https://wiki.mozilla.org/SMIL:Timing_Model]
- Cloud Four rasterizing SVG animations article — `setCurrentTime` + data URI pattern [CITED: https://cloudfour.com/thinks/rasterizing-svg-animations/]

### Secondary (MEDIUM confidence)
- DOMPurify GitHub README — SVG profile configuration options [CITED: https://github.com/cure53/DOMPurify]
- Tailwind CSS v4 upgrade guide — `@tailwindcss/vite` plugin, `@source` directives [CITED: https://tailwindcss.com/docs/upgrade-guide]
- caniuse.com/svg-smil — SMIL browser support matrix (all green as of 2026)

### Tertiary (LOW confidence — flag for validation)
- Whether `getBoundingClientRect()` is the most reliable SMIL flush in current Safari — needs fixture validation
- Whether Tailwind v4 auto-scan covers cross-workspace source files without `@source` — needs smoke test in Wave 0

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified against npm registry on 2026-04-20
- Architecture: HIGH — directly based on verified research docs produced 2026-04-20
- Pitfalls: HIGH — all critical pitfalls cross-referenced to primary sources
- Environment (pnpm): VERIFIED-MISSING — `which pnpm` returned empty; must install in Wave 0

**Research date:** 2026-04-20
**Valid until:** 2026-05-20 (stable stack; Tailwind v4 minor updates possible but non-breaking)
