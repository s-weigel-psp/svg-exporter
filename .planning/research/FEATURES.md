# Feature Research

**Domain:** Client-side SVG animation to video/GIF exporter with color customization
**Researched:** 2026-04-20
**Confidence:** MEDIUM-HIGH

## Executive Summary

The SVG-animation-export space splits cleanly into three camps:

1. **Full-blown editors** that happen to export (SVGator, Rive, Expressive Animator, Lottielab, LottieFiles Creator). These provide rich timeline editing AND format export. Output: MP4/WebM/MOV/GIF/Lottie. Most are SaaS with cloud rendering.
2. **Convert-only utilities** (html5animationtogif, online-convert, Clideo, Aspose, SVGAI tools). Thin form-based converters. Upload SVG → set duration/size/fps → download MP4/GIF. Server-side rendering. Little or no color customization.
3. **CLI/OSS one-trick ponies** (sharmaeklavya2/svg-to-video, jcubic/svg-video, andchir/svg_to_video, devforth/scriptimate). Node + headless browser + ffmpeg. No GUI. Aimed at developers/automation.

The project's positioning — client-side, privacy-first, no editing, color-tokens-as-first-class, inline-editable filename, tiered fallback — slots into a gap none of these occupy well. The closest analogs are jcubic/svg-video (auto duration detection, SMIL focus) and SVGator (rich format selection) but neither is a private, GUI-first, token-aware recolor-and-export tool.

Confidence is HIGH for what competitors do (direct docs) and MEDIUM for the inline-editable filename pattern — it's established in design systems (Carbon, PatternFly) but has no direct competitor implementation in this space, meaning it's a genuine differentiator rather than table stakes.

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete or "not a real tool."

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Drag-and-drop file loading | Every modern web/desktop tool has it; users have had this since at least 2012 | LOW | `ondragover`/`ondrop` on root; highlight drop zone on `dragenter`. Tauri 2.0 uses `tauri://drag-drop` event |
| File-picker button as alternative | Users without drag comfort (touchpads, keyboard-only, accessibility) still need a click path. PatternFly and Uploadcare both recommend offering both. | LOW | Plain `<input type="file" accept="image/svg+xml">`. Tauri uses `dialog.open()` |
| Live preview with play/pause | Every animation tool from After Effects to Figma to Google Web Designer has this. Missing it feels broken. | LOW | HTML `<svg>` or `<object>` renders natively; bind to `svg.pauseAnimations()`/`unpauseAnimations()` |
| Timeline scrubber | Google Web Designer, SVGator, Rive, Expressive Animator, After Effects all have this. Users assume any animation tool lets them seek. | MEDIUM | Range input + `svg.setCurrentTime(t)` for SMIL. Must stay in sync with play state |
| MP4 export (H.264) | Universal distribution target. Every competitor supports this. If you only ship GIF, users will ask "but can I put this on X/Twitter?" | HIGH | Requires ffmpeg (native or wasm). H.264 in yuv420p + fast-start is the web-friendly default (jcubic/svg-video uses this exact recipe) |
| Animated GIF export | The "send it in Slack" format. Every tool from EZGif to SVGator supports it. | HIGH | ffmpeg palette-based two-pass encoding is the quality-correct approach |
| Frame rate control | 30 fps default with 24/30/60 presets is the cross-tool convention (CapCut, Expressive Animator, SVGator all use these three). | LOW | Numeric input + dropdown is the common pattern |
| Resolution control with presets | Native/720p/1080p/4K is the standard SVGator/CapCut preset list. | LOW | Aspect ratio must be preserved from viewBox; do not let user break aspect |
| Custom duration override | Users with CSS/JS animations (not just SMIL) will need this. jcubic/svg-video has `-d`, SVG-AI has iteration count, SVGator has iterations. Auto-detect is the differentiator; override is the fallback. | LOW | Free-text seconds input or "loop N times" toggle |
| Output filename control | Users want to save `my-logo.mp4`, not `export-2026-04-20-01.mp4`. Every tool lets users rename. | LOW | Default to `{inputBasename}-{fps}_fps.{ext}` is a sensible derivation |
| Empty / loading / error states | "Drop an SVG here" empty state. Loading spinner for ffmpeg.wasm (~25MB download). Clear error on malformed SVG. Public-facing tools must nail this. | MEDIUM | Part of polish, not a feature per se |
| Native SVG viewBox-aware rendering | Non-negotiable. A 500x500 SVG in a 200x200 preview needs to respect aspect ratio. | LOW | `preserveAspectRatio="xMidYMid meet"` or CSS |
| Keyboard-accessible color picker | WCAG 2.1 baseline. Color pickers with only drag-based selection fail. | MEDIUM | Every control needs hex-input fallback; arrow keys must move hue slider |

### Differentiators (Competitive Advantage)

Features that set the product apart. Not required, but valuable. These align with the Core Value in PROJECT.md.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **100% client-side execution** | SVGator/LottieFiles render in the cloud. html5animationtogif uploads. Privacy-sensitive users (design agencies, enterprise, government) literally cannot use cloud tools for branded SVG assets. This is the pitch. | HIGH | Requires ffmpeg.wasm + PlatformAdapter. Payoff is real: "your SVG never leaves your device" is a unique claim |
| **Token-aware color customization** | Competitors expose color pickers per-element (SVGator Fill panel) or for "monotone icons" only (Iconify). None surface CSS-custom-properties and named classes as first-class editable handles. This matches how designers actually author themeable SVGs. | MEDIUM | Parse `<style>` block; detect `--vars` and `.classnames`; build UI around them. Advanced mode reveals the long tail |
| **"Themeable vs literal" distinction** | This concept is implicit in Iconify (monotone vs colored icons have hardcoded palettes), Lucide (currentColor stroke only), Phosphor (single currentColor default), but no tool surfaces it as a user-facing model. Making it explicit is genuinely novel. | MEDIUM | UX: default view = themeable tokens only; advanced toggle = all colors including hardcoded hex |
| **Inline-editable filename as export surface** | Every competitor uses a form with four fields (filename / format / resolution / fps). The inline pattern ("`logo-30_fps.mp4`" with each segment clickable) is used in Carbon Design and PatternFly guidelines but not in any SVG-export tool surveyed. | MEDIUM | Shows exact output name; each editable segment opens its own control inline. Higher design cost but visually cleaner |
| **LCM-based auto duration for compound SMIL** | jcubic/svg-video does "base loop duration" for single indefinite animations. No surveyed tool does LCM for *multiple* indefinite-repeat animations of different durations. For a 2s+3s+4s compound animation, most tools give you 2s or 4s; user has to manually figure out 12s. | MEDIUM | LCM is well-known math, novel *application*. Must time-box for pathological floats |
| **Tiered fallback (native ffmpeg → wasm → "download SVG with baked colors")** | No competitor surveyed offers a "here's your SVG with the color edits applied" fallback. This makes the tool useful even when encoding is impossible. | MEDIUM | Tier 3 is just DOM serialization + download; trivially implementable and hugely valuable. Turns "encoding failed" into "here's the next best thing" |
| **localStorage persistence by SVG hash** | Opening the same file next week restores your edits. No accounts needed. Competitors require accounts for persistence (SVGator, LottieFiles); offline tools have no persistence. | LOW | Hash the normalized SVG markup; keyed storage |
| **Background picker per export** | EZGif, onlinegiftools, and convertico all have this for *static* GIFs. Integrating it into the animation export workflow (transparent for GIF, composite on solid for MP4) isn't universal — SVGator requires separate exports. | LOW | Transparent / white / custom with swatches |
| **Dual deploy (web + Tauri) from one codebase** | Web for casual use, Tauri for power users with system ffmpeg. No competitor in this space offers both; Rive is desktop+web but they're separate apps. | HIGH | PlatformAdapter pattern. Investment upfront; enables Tier 1 fallback that wasm-only tools can't reach |
| **Paste raw SVG markup** | html5animationtogif supports this (editable text area + drop zone). SVGator does not. Useful for copy-paste from Figma export dialogs, design system docs. | LOW | Just a `<textarea>` that parses on blur/change |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good on paper but create scope-creep, privacy violations, or UX problems.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **User accounts / cloud sync** | "I want to access my edits on any device" | Kills the privacy pitch. Requires a backend (infra, cost, security surface). Adds login friction to a tool that should be drop-and-go. | localStorage hash-keyed persistence; users can export the customized SVG and take it with them |
| **Server-side rendering / cloud queue** | "My browser is slow to render, offload it" (this is what LottieFiles and SVGator actually do) | Kills the privacy pitch. Same reasoning. | Tier 1 native ffmpeg (Tauri path) for users who need speed; Tier 2 ffmpeg.wasm for everyone else |
| **Animation editing (timing, easing, keyframes)** | "I already opened it, why can't I tweak it?" Scope-creep gravity well — this is what SVGator, Rive, Expressive Animator all do. | This is a different product. Takes years of iteration. Directly conflicts with "color customizer" positioning. | Be proudly scoped: "This is not an editor. Use SVGator/Rive for authoring." Maybe link to them. |
| **Batch processing** | "I have 50 icons to convert" | UX is built around one-file-at-a-time (single preview, single editable filename). Batch forces either a spreadsheet UI or "same settings for all" — both break the single-file mental model. | Users who need batch should script around CLI tools (jcubic/svg-video, sharmaeklavya2/svg-to-video). Possibly recommend these. |
| **CSS-keyframes / JS / GSAP / Lottie animation support in v1** | "What do you mean you don't support CSS animations?" (the bulk of animated SVGs in the wild) | SMIL is the only format with deterministic seek via `setCurrentTime()`. CSS/JS require a different pipeline (rAF frame grab, non-deterministic). Trying to do both at once means neither works well. | SMIL-first v1; flag CSS/JS as "detected but export uses fallback Tier 3." Roadmap multi-pipeline support as explicit later phase. |
| **ML upscaling / AI "enhancement" of exports** | "Make it 4K" (when source SVG renders at native 4K losslessly by definition) | SVG is vector. Upscaling is a raster concept. Adding ML here is theater. Also ships a huge model into a client-side bundle. | Resolution presets including 4K do the real thing for free — SVG rasterizes at any size. |
| **AI text-to-SVG-animation** | Current trend (SVGenius, Vector Wizard, SVGAI all doing this) | Completely different product. Also server-dependent (inference). Violates privacy pitch. | Stay in the exporter lane |
| **WebM / APNG / animated WebP in v1** | "WebP is more modern than GIF" | True, but GIF+MP4 covers 95% of distribution cases. APNG has poor social media support. WebM lacks Safari/iOS pre-2024. Adding three formats triples the encoding-preset test matrix. | MP4 + GIF v1; add others based on demand. Key Decisions table in PROJECT.md already commits to this. |
| **Telemetry on SVG bodies / usage analytics** | "We need metrics on what's being exported" | Violates "no server" constraint at philosophical level even if metadata-only. | Anonymous client-side event count (aggregated, no SVG data) or none at all |
| **Electron** | "Standard desktop wrapper" | 100MB installer for a small tool. Already eliminated in Key Decisions. | Tauri |
| **Live collaborative editing** | "What if two people need to edit together" (LottieFiles, Figma do this) | Requires server + CRDT + accounts. Cascading scope. Not needed for a recolor-and-export tool. | One user, one file, local |
| **Version history / undo beyond session** | "What if I want to revert yesterday's edits" | Requires either accounts or large local storage with versioning. | In-session undo only (Ctrl+Z while tool is open); persist current state; accept that closing = commit |
| **Pause/reduced-motion toggle in export** | "Respect prefers-reduced-motion in the output" | The output is a video file. It's the same bytes for everyone regardless of their OS motion preference at playback time. The preference matters for the live preview, not the export. | Honor `prefers-reduced-motion` in the app's own UI animations only (panel transitions, etc.). Export is the user's responsibility. |
| **Cloud render queue fallback** | "When wasm fails, try our servers" | Privacy violation. Already eliminated. | Tier 3 (download customized SVG) is the replacement |

## Feature Dependencies

```
File loading (drop / picker / paste / recent-files)
    └──enables──> Preview
                     └──enables──> Color customization
                                       └──enables──> Persistence (localStorage)
                     └──enables──> Duration detection
                                       └──enables──> Export pipeline
                                                         └──requires──> ffmpeg adapter (native OR wasm OR SVG-baked fallback)
                                                         └──consumes──> Format/resolution/fps controls
                                                         └──consumes──> Background picker
                                                         └──consumes──> Filename (inline-editable)

PlatformAdapter ──enables──> Tauri native ffmpeg (Tier 1)
PlatformAdapter ──enables──> Tauri native file dialogs
PlatformAdapter ──enables──> Tauri native recent-files (OS menu integration)

Color customization ──conflicts──> Animation editing (must stay out of scope)
LCM duration detection ──conflicts──> Non-SMIL animations (v1 limitation)
Client-side-only ──conflicts──> Cloud rendering / accounts / batch-at-scale
```

### Dependency Notes

- **File loading enables everything downstream:** No SVG, nothing to preview, nothing to customize, nothing to export. This is the first-phase workstream.
- **Preview enables both color customization and duration detection:** Customization needs live feedback; duration detection runs on the parsed DOM that the preview uses.
- **Duration detection enables the export pipeline:** Without knowing how long the clip is, the frame loop has no stopping condition. The LCM-with-timeout approach from PROJECT.md is the contract between these two.
- **PlatformAdapter is the backbone:** Tier 1 fallback, native dialogs, recent-files, all route through it. Building it right early avoids a rewrite when Tauri is added.
- **Color customization must not become editing:** The boundary is "change token values, never change ruleset structure or animation timing." This is a cultural/scope discipline, not a technical one.
- **Client-side-only conflicts with several growth paths:** Teams will request batch, cloud, accounts. The "no backend" constraint is the product moat; defending it means saying no to these with an explicit anti-feature stance.

## MVP Definition

### Launch With (v1)

Minimum viable product — what's needed to validate "user drops SVG, tweaks colors, walks away with a video."

- [ ] **Drag-drop file loading** — Primary input path; every modern tool has it
- [ ] **File picker button** — Accessibility fallback; keyboard-only and cautious users
- [ ] **Paste-SVG-markup textarea** — Power-user path; copy-paste from design tools
- [ ] **Preview with play/pause** — Baseline "does my animation look right?" feedback loop
- [ ] **Timeline scrubber** — Users have assumed this since Flash. Non-optional for a tool calling itself an exporter
- [ ] **Color customization via CSS variables + named classes** — The differentiator's core; must be in v1 or the product has no thesis
- [ ] **Advanced mode for inline fills/strokes/hex** — Escape hatch; SVGs in the wild aren't always well-tokenized
- [ ] **Live color feedback in preview** — Customization without live preview is unusable
- [ ] **Duration auto-detect (LCM + timeout fallback)** — The clever thing. User override is the safety valve
- [ ] **User duration override** — Mandatory because auto-detect will fail for CSS/JS SVGs
- [ ] **MP4 export (H.264)** — Universal distribution format
- [ ] **GIF export** — The "paste in Slack" format
- [ ] **Resolution presets (native/720p/1080p/4K)** — Cross-industry convention
- [ ] **Frame rate control (24/30/60 preset + free numeric)** — Same convention
- [ ] **Background picker per export** — Must be per-export because MP4 can't be transparent but GIF can
- [ ] **Inline-editable filename** — The opinionated UX; if it's not in v1, it's probably never coming
- [ ] **Tiered fallback: native ffmpeg → wasm → SVG-with-baked-colors** — Makes the tool useful on every tier of user environment
- [ ] **localStorage persistence keyed by SVG hash** — Retains edits across sessions, no account needed
- [ ] **Empty / loading / error states** — Public-facing polish; PROJECT.md flags this explicitly
- [ ] **WCAG 2.1 AA keyboard + screen reader support** — Public web app = must be accessible
- [ ] **Dual deploy (web + Tauri)** — Architectural commitment; adding Tauri later is a rewrite of the whole IO layer

### Add After Validation (v1.x)

Features to add once the MVP is shipped and confirms user need.

- [ ] **Recent-files list** — localStorage in browser; native history / OS menu in Tauri. Deferrable because users can re-drop. Pull in after we see re-use patterns.
- [ ] **WebM export** — Add once users ask for it. Smaller files, Chrome/Firefox only-ish.
- [ ] **APNG / animated WebP export** — Low demand; add if metrics show GIF-alpha-limitation complaints.
- [ ] **Side-by-side before/after color comparison** — If users struggle to remember original colors, add a "revert to original" swatch row.
- [ ] **Gradient customization** — SVGator has this (linear + radial gradient pickers). Add if SVGs in the wild use gradients as tokens frequently.
- [ ] **Export preset save/load** — Save "1080p @ 30fps MP4 on white" as "LinkedIn banner." Premature until we see repeat usage patterns.
- [ ] **Color-blind simulation preview** — Deuteranopia/protanopia filter on the preview pane. Accessibility polish.

### Future Consideration (v2+)

Features to defer until product-market fit is established.

- [ ] **CSS-keyframes animation support** — Explicit roadmap item per PROJECT.md. Requires non-deterministic frame capture pipeline.
- [ ] **JS/GSAP/rAF animation support** — Same pipeline investment as CSS. Even trickier.
- [ ] **Lottie animation support** — Requires Lottie player integration. Overlaps with LottieFiles' territory.
- [ ] **Custom fonts in SVG** — Font-face handling in rasterization is its own rabbit hole.
- [ ] **SVG filter effects fidelity check** — `feGaussianBlur`, `feDisplacementMap` rasterize differently across engines.
- [ ] **Multi-output per session** — Export same animation to both MP4 and GIF in one pass.
- [ ] **CLI companion** — For users who graduated to scripting workflows.

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Drag-drop + file picker | HIGH | LOW | P1 |
| Preview + play/pause | HIGH | LOW | P1 |
| Timeline scrubber | HIGH | MEDIUM | P1 |
| MP4 export (wasm) | HIGH | HIGH | P1 |
| GIF export | HIGH | HIGH | P1 |
| Token-aware color customization | HIGH | MEDIUM | P1 |
| Advanced color mode (fills/strokes/hex) | MEDIUM | MEDIUM | P1 |
| LCM duration detection + timeout | HIGH | MEDIUM | P1 |
| User duration override | HIGH | LOW | P1 |
| Resolution + fps controls | HIGH | LOW | P1 |
| Background picker | HIGH | LOW | P1 |
| Inline-editable filename | MEDIUM | MEDIUM | P1 |
| localStorage persistence | MEDIUM | LOW | P1 |
| Tier 3 SVG-with-baked-colors fallback | HIGH | LOW | P1 |
| Tier 1 native ffmpeg (Tauri) | MEDIUM | MEDIUM | P1 |
| Tauri desktop build | MEDIUM | HIGH | P1 |
| Keyboard + screen reader support | HIGH | MEDIUM | P1 |
| Paste SVG markup | MEDIUM | LOW | P1 |
| Recent-files list | MEDIUM | LOW | P2 |
| Color-blind preview | LOW | MEDIUM | P2 |
| WebM export | LOW | MEDIUM | P2 |
| Gradient customization | LOW | HIGH | P2 |
| APNG / animated WebP | LOW | HIGH | P3 |
| CSS-keyframes support | HIGH | HIGH | P3 (v2+) |
| JS animation support | HIGH | HIGH | P3 (v2+) |
| Lottie support | MEDIUM | HIGH | P3 (v2+) |

**Priority key:**
- P1: Must have for v1 launch
- P2: Should have, add in v1.x post-launch
- P3: Nice to have, v2+ only

## Competitor Feature Analysis

| Feature | SVGator | LottieFiles | Expressive Animator | Rive | jcubic/svg-video (OSS) | html5animationtogif | **Our Approach** |
|---------|---------|-------------|---------------------|------|------------------------|---------------------|--------------------|
| SVG loading (drop/pick/paste) | Pick only (it's an editor) | N/A (Lottie-first) | Pick only | Pick only | CLI arg | Pick + embed | Drop + pick + paste + recent |
| Preview + scrubber | Yes (rich timeline) | Yes | Yes | Yes | No | Basic | Yes (scrubber + play/pause) |
| Color customization | Per-element color picker (Fill panel) | Runtime property adjustments | Per-element | Per-element | None | None | **Token-aware: CSS vars + classes as first-class, structural paths as escape hatch** |
| MP4 export | Yes (cloud render, up to 4K/60) | Yes (up to 4K, WebM/MOV too) | Yes (H.264 quality presets) | Yes (cloud render service) | Yes (ffmpeg, yuv420p) | Yes | Yes (local ffmpeg/wasm) |
| GIF export | Yes | Yes | Yes | No direct | Not directly | Yes | Yes |
| WebM / APNG / WebP | WebM/MOV/AVI/MKV (SVGator); WebM/MOV (LottieFiles); APNG (SVGator) | WebM/MOV | WebM | No | No | No | **Deferred to post-v1** |
| Duration auto-detect | User sets iterations | User sets iterations | Time range selector | Set on timeline | **Yes (base loop of indefinite SMIL)** | User enters seconds | **LCM of multiple indefinite SMIL animations + timeout fallback** |
| Fps control | Yes | Yes | Yes | Yes | Yes (--fps) | Limited | Preset + free numeric |
| Resolution | Up to 4K/60 | Up to 4K | Custom WxH | Custom | CLI --width/--height | Presets | Native/720p/1080p/4K, aspect-locked |
| Background / transparency | Per-format defaults | Transparent on WebM/MOV | Alpha on WebM | Canvas controls | N/A | Limited | **Per-export picker: transparent (GIF) / white / custom** |
| Filename control | Standard save dialog | Standard save dialog | Standard | Standard | CLI `-o` | Download button | **Inline-editable segments (basename / fps / format)** |
| Privacy model | Cloud render | Cloud render | Local desktop app | Cloud render option | Local CLI | Server upload | **100% client-side (browser wasm or Tauri native)** |
| Platform | Web (cloud) | Web (cloud) + desktop | Desktop native | Web + desktop (separate apps) | CLI | Web (cloud) | **Web + Tauri from one codebase** |
| Fallback strategy | Cloud retry | "Export via our server" button | No-op (desktop) | Local render or cloud | Error | Server fail | **3 tiers: native ffmpeg → wasm → SVG-with-baked-colors** |
| Accounts / pricing | Required for export, freemium | Required, freemium | One-time purchase | Free tier + subscription | Free OSS | Free (usage limits) | **None — no backend** |
| Scope | Editor + exporter | Editor + exporter | Editor + exporter | Editor + runtime | Export-only (CLI) | Export-only | **Color customizer + exporter (not editor)** |

## Key Observations from Competitor Analysis

1. **The "token-aware customization" gap is real.** Every surveyed tool exposes color as per-element. None surface CSS custom properties or named classes as the editable model. Iconify gets closest by distinguishing monotone (themeable) from colored (fixed) icons, but only conceptually, not as a UI primitive. This is genuine whitespace.

2. **The "inline-editable filename" pattern has precedent but no instance in this domain.** Carbon and PatternFly both document inline-edit as a legitimate pattern. Design tools like Figma use inline-edit for layer names. But *for export filenames specifically*, every surveyed competitor uses either a standard Save dialog or a form with disconnected fields. So: design-system validated, genuinely novel application.

3. **LCM duration detection is novel for multi-animation SMIL.** jcubic/svg-video does "base loop of the single indefinite animation." SVGator/LottieFiles/html5animationtogif all make users enter iterations or seconds. LCM of multiple compound durations is mentioned nowhere in the surveyed tooling.

4. **"Download customized SVG as fallback" is novel.** Every tool treats encoding failure as a failure. Offering the re-themed SVG (trivially produced, always available) as a graceful fallback is a small but meaningful UX win — users never leave empty-handed.

5. **Privacy positioning is thin in the market.** SVGator, LottieFiles, html5animationtogif all upload. Expressive Animator is local but one-OS-only. Rive has local + cloud. The "truly client-side in any browser" niche is unclaimed in the SVG-animation space.

6. **Format breadth consensus:**
   - **Must-have:** MP4, GIF (every tool ships these)
   - **Common:** WebM, MOV
   - **Niche:** APNG, animated WebP (few tools, Safari/iOS gaps historically, fixing in 2024+)
   - **Specialist:** Lottie JSON, PNG sequence, dotLottie

   MP4+GIF for v1 is the minimal credible surface.

## Accessibility Considerations (WCAG 2.1 AA Baseline)

Must-have for a public-facing tool:

- **Keyboard-only operation:** All interactive elements (color pickers, timeline scrubber, format selector, filename editor) must be reachable and operable via Tab + arrow keys. Timeline scrubbing should work with arrow keys (coarse) and Shift+Arrow (fine).
- **Screen reader support:** `aria-label` on every icon-only button. `aria-live="polite"` for status updates ("Export complete," "ffmpeg loading 15MB"). The animated preview needs a text description or alt-text fallback.
- **Color picker accessibility:** Every color input must accept hex via text, not just drag-select. Color-blind users cannot discriminate HSL wheels reliably. Include color name or hex readout beside every swatch.
- **Contrast:** UI meets 4.5:1 for text, 3:1 for UI boundaries.
- **`prefers-reduced-motion`:** Respect in the app's own UI (panel transitions, button hover effects). Do NOT respect for the user's SVG preview — that's their content; show it as-is. This is nuanced and worth documenting.
- **Do not rely on color alone:** The "themeable vs literal" distinction in the customization panel must use icons/labels/badges, not color-coding alone.
- **Captions/labels on the timeline:** Current time, duration, and position should be readable as text, not only as a visual scrubber.
- **Pause control on the preview:** Users with vestibular conditions need to stop animations; the preview play/pause already provides this.

## Key Design Discipline

Building this product well requires **saying no** to multiple seductive feature requests that would break its identity:

- **No editing.** Ever. This is an exporter with recolor.
- **No uploading.** Ever. This is the privacy pitch.
- **No accounts.** Ever. Persistence is local.
- **No batch in v1.** The whole UX is built around the one-file mental model.
- **No ML theater.** SVG is vector; it doesn't need upscaling.
- **No cloud fallback.** The Tier 3 fallback (download baked SVG) replaces it.

These are all features competitors ship. Resisting them is the differentiation.

## Sources

### Competitors & Tools Analyzed

- [SVGator — SVG to Video](https://www.svgator.com/svg-to-video)
- [SVGator — Export & File Formats Help](https://www.svgator.com/help/export-and-file-formats/video-export-settings)
- [SVGator — How to Change Element Color](https://www.svgator.com/help/getting-started/how-to-change-the-color-of-an-element)
- [LottieFiles — Lottie Creator](https://lottiefiles.com/lottie-creator)
- [LottieFiles — Export Troubleshooting](https://help.lottiefiles.com/hc/en-us/articles/29062996652057-Troubleshooting-Exporting-Lottie-Animations-as-GIF-or-MP4-Files)
- [Expressive Animator — Video Export Docs](https://expressive.app/expressive-animator/docs/v1/export/video/)
- [Rive — Exporting for Video](https://rive.app/docs/editor/exporting/exporting-for-video-and-static-design)
- [SVGator Alternatives (AlternativeTo)](https://alternativeto.net/software/svgator/)
- [jcubic/svg-video (GitHub)](https://github.com/jcubic/svg-video)
- [sharmaeklavya2/svg-to-video (GitHub)](https://github.com/sharmaeklavya2/svg-to-video)
- [devforth/scriptimate (GitHub)](https://github.com/devforth/scriptimate)
- [html5animationtogif — SVG to Video](https://html5animationtogif.com/svg-to-video)
- [SVG AI — SVG to Video Converter](https://www.svgai.org/tools/svg-to-video)
- [EZGif — GIF Transparency Help](https://ezgif.com/help/gif-transparency)

### Design Patterns & Standards

- [Carbon Design System — Export Pattern](https://carbondesignsystem.com/community/patterns/export-pattern/)
- [PatternFly — Inline Edit Guidelines](https://www.patternfly.org/components/inline-edit/design-guidelines/)
- [PatternFly — File Upload](https://pf3.patternfly.org/v3/pattern-library/forms-and-controls/file-upload/)
- [Uploadcare — File Uploader UX Best Practices](https://uploadcare.com/blog/file-uploader-ux-best-practices/)
- [Smart Interface Design Patterns — Drag-and-Drop UX](https://smart-interface-design-patterns.com/articles/drag-and-drop-ux/)

### Color Customization & Theming

- [Iconify — API & Usage](https://iconify.design/docs/api/)
- [Iconify — How to Use Icons](https://iconify.design/docs/usage/)
- [Lucide Icons](https://lucide.dev/)
- [Phosphor Icons](https://phosphoricons.com/)
- [CSS-Tricks — SVG currentColor for Theming](https://css-tricks.com/guide-svg-animations-smil/)
- [Maya Shavin — Color for SVG Icons with currentColor](https://mayashavin.com/articles/svg-icons-currentcolor)
- [Penpot — Design Tokens & CSS Variables Guide](https://penpot.app/blog/the-developers-guide-to-design-tokens-and-css-variables/)

### Duration Detection & SMIL

- [MDN — SVG Animation with SMIL](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_animation_with_SMIL)
- [CSS-Tricks — Guide to SVG Animations (SMIL)](https://css-tricks.com/guide-svg-animations-smil/)
- [SVG 1.1 Animation Spec](https://www.w3.org/TR/SVG11/animate.html)

### Encoding & Fallback

- [ffmpeg.wasm (Official)](https://ffmpegwasm.netlify.app/)
- [ffmpeg.wasm (GitHub)](https://github.com/ffmpegwasm/ffmpeg.wasm)
- [Shotstack — FFmpeg.wasm Guide](https://shotstack.io/learn/ffmpeg-wasm/)
- [Transloadit — Extract Thumbnails with ffmpeg.wasm](https://transloadit.com/devtips/extract-thumbnails-from-videos-in-browsers-with-ffmpeg-wasm/)

### Tauri Platform

- [Tauri v2 — Dialog Plugin](https://v2.tauri.app/plugin/dialog/)
- [Tauri — Drag & Drop Events (Discussion)](https://github.com/tauri-apps/tauri/discussions/4736)

### Format Comparison

- [Can I Use — APNG](https://caniuse.com/apng)
- [Can I Use — WebP](https://caniuse.com/webp)
- [EZGif — Animated Image Format Alternatives](https://ezgif.com/help/alternative-animated-image-formats)

### Accessibility

- [WCAG 2.2 — Color Contrast Checker](https://www.digitala11y.com/color-blind/)
- [Section508.gov — Making Color Usage Accessible](https://www.section508.gov/create/making-color-usage-accessible/)
- [A11Y Collective — Colorblindness Accessibility](https://www.a11y-collective.com/blog/color-blind-accessibility-guidelines/)
- [MDN — prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
- [GSAP — Accessible Animation](https://gsap.com/resources/a11y/)

### Scope / Product Discipline

- [Feature Creep — Wikipedia](https://en.wikipedia.org/wiki/Feature_creep)
- [Designli — What is Feature Creep](https://designli.co/blog/what-is-feature-creep-and-how-to-avoid-it)

---
*Feature research for: Client-side SVG animation exporter with color customization*
*Researched: 2026-04-20*
