# Pitfalls Research

**Domain:** Client-side SVG animation → video exporter (dual browser/Tauri deploy)
**Researched:** 2026-04-20
**Confidence:** HIGH for well-documented technical pitfalls (SMIL, ffmpeg encoding constraints, Tauri prerequisites, localStorage limits); MEDIUM for cross-browser behavior nuances and UX heuristics (filename editing, color token detection).

> Scope note: this document catalogs pitfalls that commonly bite projects in this domain. It is opinionated: when there's a known-right-answer, the prevention section states it rather than listing options.

---

## Critical Pitfalls

### Pitfall 1: Missing COOP/COEP headers silently downgrades ffmpeg.wasm to single-threaded (or breaks it entirely)

**What goes wrong:**
`ffmpeg.wasm`'s multi-threaded build (`@ffmpeg/core-mt`) requires `SharedArrayBuffer`, which browsers only expose in cross-origin isolated contexts. Without the right response headers, `SharedArrayBuffer` is `undefined` and either the worker fails to initialize (`ReferenceError: SharedArrayBuffer is not defined`) or the app silently falls back to a much slower single-threaded build.

**Why it happens:**
Static hosts (GitHub Pages, plain S3, many CDNs) do not send `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` by default. Developers test locally behind a dev server that sets the headers, ship to a host that doesn't, and the problem only shows up in production. Even when the headers are set, any third-party `<img>`, `<script>`, or font that doesn't respond with `Cross-Origin-Resource-Policy` will block the page from loading.

**How to avoid:**
- Ship `coi-serviceworker` (or an equivalent) as a belt-and-braces solution for hosts where you cannot set response headers (GitHub Pages, Netlify's free tier, etc.).
- Pick a hosting target up front that can set COOP/COEP (Cloudflare Pages, Vercel, Netlify with `_headers`, any server you control). Put this in the deployment phase's acceptance criteria.
- Detect `crossOriginIsolated === true` at runtime and log clearly when it's false. Fall back to the single-threaded build explicitly, not accidentally.
- Inline every asset the page serves, or host them on a CORS-cooperative origin with `Cross-Origin-Resource-Policy: cross-origin`.

**Warning signs:**
- `self.crossOriginIsolated === false` in dev tools
- Service Worker registration failing
- Third-party assets 404'ing or being blocked with CORP errors
- Slower-than-expected encode times with no obvious cause

**Phase to address:**
Deployment/hosting phase. Flag as a hard prerequisite for the ffmpeg.wasm integration phase — there's no point building against `@ffmpeg/core-mt` until the hosting path is validated.

---

### Pitfall 2: H.264 rejects odd dimensions; users get a cryptic error after a 30-second export

**What goes wrong:**
`libx264` hard-requires width and height to be divisible by 2. An SVG with a `viewBox="0 0 501 333"` scaled "natively" produces a 501×333 output buffer. After rasterizing all frames and feeding them to ffmpeg, the encode fails with `[libx264 @ ...] width or height not divisible by 2`. The user has waited through the entire render and gets nothing.

**Why it happens:**
SVG authors routinely use odd viewBox dimensions; the SVG spec has no opinion about pixel parity. Developers assume their resolution presets (720p, 1080p, 4K) are safe but forget "native SVG size" is a user-reachable option.

**How to avoid:**
- Always round the output dimensions to even values before handing frames to ffmpeg (round up for both width and height so aspect ratio stays close). Use a scale filter `scale=trunc(iw/2)*2:trunc(ih/2)*2` as defense in depth.
- Force `-pix_fmt yuv420p` on every H.264 encode — it's the only pixel format that plays in all browsers / QuickTime / mobile. Without it, an encode might succeed but be unplayable on iOS.
- Validate dimensions before rendering a single frame, not after. Fail fast with a user-visible message.

**Warning signs:**
- User picks "native SVG size" resolution on a file with odd viewBox
- Encode succeeds but file won't play on iOS / QuickTime → pixel format is wrong
- `libx264` error in ffmpeg logs

**Phase to address:**
Export pipeline phase (MP4 output). Add "validates even dimensions + yuv420p on every MP4 encode" to the phase's acceptance criteria.

---

### Pitfall 3: Canvas tainting from external SVG resources silently breaks export

**What goes wrong:**
You rasterize the SVG by loading it into an `<img>` and `drawImage`-ing to a canvas, then call `canvas.toBlob()` / `canvas.toDataURL()` / `getImageData()` to hand pixels to the encoder. If the SVG contains `<image href="https://example.com/...">`, `<use href="other.svg#id">`, external `@font-face` URLs in a `<style>` block, or (for Chromium pre-change, and still for WebKit) a `<foreignObject>` loaded via HTTP/blob URL, the canvas becomes origin-tainted. Every pixel-read throws `SecurityError: The canvas has been tainted by cross-origin data.`

**Why it happens:**
The same-origin-policy rules for SVG-as-image are subtle and poorly specified. Browsers disagree on edge cases (especially blob URLs vs data URIs vs HTTP URIs, and foreignObject). An SVG that renders fine in a browser preview can taint the canvas when drawn via an `<img>` source.

**How to avoid:**
- **Inline everything before rasterization.** Before drawing, rewrite the SVG DOM to replace every external reference with an inline equivalent:
  - `<image href="http://...">` → fetch the asset, convert to a `data:` URI, replace `href`.
  - `<use href="other.svg#id">` → fetch the external file, inline the referenced sub-tree, rewrite the `<use>` to a local fragment reference (or inline the subtree directly).
  - `@font-face { src: url(...) }` → fetch the font, convert to a `data:` URI, rewrite `src`.
- **Always serialize the mutated SVG as a `data:image/svg+xml;base64,...` URI**, not a blob URL, when loading into the `<img>` for rasterization. Data URIs are the most portable origin-clean path across Chromium/Gecko/WebKit.
- Render via `<img src="data:...">` + `drawImage`, not via `<foreignObject>` wrapping, unless you have a specific reason to need HTML content rendered — foreignObject's origin-clean semantics vary by browser.
- Detect tainting proactively: wrap `getImageData` in try/catch and surface a specific error ("This SVG references external resources we couldn't inline. Try a version with embedded assets.").

**Warning signs:**
- `SecurityError` on the first `getImageData` call or `canvas.toBlob`
- Works in one browser, fails in another
- Exports are entirely black or silently empty (some browsers return blank data instead of throwing)

**Phase to address:**
Rasterization phase. Bake "resource-inlining preprocessor" into the rasterization contract as a hard step, not an optional optimization.

---

### Pitfall 4: LCM of indefinite-repeat durations blows up on pathological SVGs

**What goes wrong:**
The project's duration strategy is to LCM the `dur` of `animate[repeatCount="indefinite"]` elements. A malicious or just-poorly-authored SVG with `dur="0.017s"` (one frame), `dur="1.3s"`, and `dur="7.11s"` produces an LCM of tens of thousands of seconds — a render that would outlive the heat death of the tab. Worse: floating-point `dur` values (`"0.333s"`) make LCM mathematically undefined; naive conversion to integer milliseconds compounds the blowup.

**Why it happens:**
LCM is unbounded in the size of its inputs. Any near-coprime pair of moderately-sized durations produces a huge result. Floats introduce rounding that can turn `0.333` + `0.667` into mutually-prime millisecond values.

**How to avoid:**
- Convert durations to an integer grid (milliseconds, then GCD-reduced), and hard-cap the LCM-in-progress at a threshold (e.g., 60 seconds). If the running LCM exceeds the cap, bail to the fallback path (`longest dur + begin`).
- Add a per-animation sanity floor: treat any `dur < 16ms` as 16ms for LCM purposes (sub-frame durations don't visibly contribute to loop composition).
- Treat the LCM as a *recommendation*. Always let the user override. The fallback UI ("loop N times" / "force N seconds") must be exposed from the start, not added later.
- Time-box the LCM calculation itself (wrap in a try/catch that aborts after a few ms).

**Warning signs:**
- Duration detection takes more than a single frame (>16ms)
- Detected duration suspiciously high for a visually short animation
- Users complaining that preview and export don't match in length

**Phase to address:**
Duration-detection phase. Add test SVGs with pathological durations to the phase's test matrix explicitly.

---

### Pitfall 5: SMIL `setCurrentTime()` is not frame-accurate across browsers

**What goes wrong:**
The recording pipeline relies on `svgElement.setCurrentTime(t)` being a clean, deterministic seek. In reality: in low-resource conditions Chromium/Firefox/WebKit batch the animation sample to a subsequent microtask, so reading the DOM state immediately after `setCurrentTime()` can return stale `animVal` values. Nested SVGs (an `<svg>` inside another `<svg>`) don't share a timeline with the outer document — `setCurrentTime` on the outer only seeks the outer. `begin="otherAnim.end+0.5s"` syncbase timing requires the referenced animation's resolved-end time to propagate; if the sample hasn't happened yet, the dependent animation hasn't started, and the frame is wrong.

**Why it happens:**
The SMIL timing model's update cycle is queue-based, not synchronous. `setCurrentTime` puts a sample event on the queue; implementations differ on whether the queue flushes synchronously before the next JS tick.

**How to avoid:**
- Always `pauseAnimations()` before seeking. This prevents the document clock from advancing between the seek and the rasterization, so you don't accumulate drift across a long render.
- Force a synchronous re-sample after seek: call `setCurrentTime(t)`, then force a layout read (`element.getBoundingClientRect()` or `document.documentElement.offsetHeight`) to flush the animation queue, then wait one `requestAnimationFrame` before rasterizing. In Firefox + WebKit this double-beat is usually required.
- For nested SVGs, recursively call `setCurrentTime` on every inner `<svg>` after the outer seek. Walk the tree at pipeline init time and keep a list of seekable roots.
- For `begin`-chained animations, run a "warmup seek" pass: seek once to time 0, then to a small delta, then to 0 again, before starting frame capture. This forces the syncbase resolution to settle.
- Compare two consecutive renders at the same `t` — if pixels differ, the timing model hasn't settled. Fail the export with an actionable error.

**Warning signs:**
- First frame of export is blank but subsequent frames are fine (warmup missing)
- Animation looks "one frame behind" compared to the live preview
- Nested SVGs don't animate in the export but do in the preview
- Firefox-only frame drift

**Phase to address:**
Rasterization phase. This is the single most likely source of "preview looks right, export is broken" reports.

---

### Pitfall 6: ffmpeg.wasm memory leaks across multiple exports

**What goes wrong:**
Each `ffmpeg.run()` allocates into a `WebAssembly.Memory` that grows but never shrinks, even after `ffmpeg.exit()`. After a few exports the tab hits the WASM 2GB/4GB cap and throws `RangeError: WebAssembly.Memory(): could not allocate memory`. User has to reload the page to export another video.

**Why it happens:**
WebAssembly linear memory is monotonically growing in the browser. The ffmpeg.wasm core holds internal pools and caches that don't release on exit. Users encoding many/long videos exhaust the allotment.

**How to avoid:**
- Terminate and re-instantiate the FFmpeg worker between exports, not just between `run()` calls. Create a fresh `FFmpeg` instance per export and `terminate()` the old one.
- Cap the ffmpeg.wasm path at a sane upper limit of `resolution × fps × duration`. For a 1080p@30fps@10s export that's ~1.8GB of raw RGBA; the wasm 2GB cap is already in range. Compute the upper bound and refuse to start if it would exceed a conservative threshold (say, 70% of cap). This is also called out as a project constraint — enforce it in UI, not just in code comments.
- Stream frames to the encoder instead of accumulating them in memory. The standard ffmpeg.wasm flow is to write every frame to MEMFS before running; prefer piping via stdin where possible, or batch in chunks so peak memory stays bounded.
- In the Tauri build, prefer the system-ffmpeg path for anything above a small threshold — it doesn't share the browser's memory ceiling.

**Warning signs:**
- Second export significantly slower than first
- `could not allocate memory` on subsequent exports
- DevTools memory tab shows monotonic growth across exports

**Phase to address:**
Browser-ffmpeg integration phase. Tier-fallback phase should include "terminate the worker between jobs" as a constraint.

---

### Pitfall 7: Animated GIF transparency + dithering produces halos and color bleed

**What goes wrong:**
GIF has 1-bit alpha — a pixel is either fully opaque or fully transparent. When you anti-alias SVG edges, the rasterizer produces semi-transparent pixels. If you encode with `palettegen`+`paletteuse` using the default dithering, those semi-transparent edges get mapped to the matte background color, producing a visible halo against any non-matching viewing background. Worse: `paletteuse` with `dither=sierra2_4a` (default) error-diffuses across the transparent region, smearing bleed into the transparent zone.

**Why it happens:**
Error-diffusion dither has no concept of "the alpha channel means this pixel has no color." `palettegen` reads all pixels including transparent ones.

**How to avoid:**
- Use the two-pass pipeline, not one-pass: `palettegen` with `stats_mode=diff` (for animations, it weights moving regions) → `paletteuse` with `dither=bayer:bayer_scale=5` for transparent output. Bayer dither is predictable and does not diffuse across alpha boundaries.
- For opaque backgrounds (user picked white / custom color), matte the SVG against the chosen color *before* rasterization, not after. Transparent edges disappear cleanly into the matte.
- Pre-threshold the alpha channel to 0 or 255 before palette generation if targeting transparent GIF, to avoid semi-transparent pixels leaking into the palette.
- Always set `alpha_threshold=128` in `paletteuse` for transparent output — it controls the binary-alpha cutoff.

**Warning signs:**
- Halos around animated elements against off-white backgrounds
- "Dirty" transparent area with faint color artifacts
- Colors subtly off-hue compared to source SVG (palette packed with transparency-alias colors instead of real content)

**Phase to address:**
GIF export phase. Have a "GIF quality checklist" as a phase artifact: palettegen stats_mode, paletteuse dither, alpha_threshold, stats_mode.

---

### Pitfall 8: MP4 without `+faststart` is unplayable in browsers until fully downloaded

**What goes wrong:**
A default MP4 encode places the `moov` atom (the index describing where every frame lives) at the end of the file. If the user uploads the file somewhere that serves it via progressive download (Slack, Discord, any web video player), playback can't start until the entire file is downloaded because the player has no index. Short videos work because the file downloads fast; a 30-second 4K export feels broken ("video won't play").

**Why it happens:**
`libx264` writes the moov atom last by default (so it doesn't need to know the final size up front). `-movflags +faststart` rewrites the file to move it to the front.

**How to avoid:**
- Always pass `-movflags +faststart` on MP4 encodes. Not optional. Add it to every codepath (system ffmpeg AND ffmpeg.wasm).
- Test playback by serving the output via a progressive-download context (curl | vlc --file-caching=100) — streaming from a web server with Range requests, not a local file load.
- Verify with `ffprobe -v trace -i out.mp4 2>&1 | head` or `mp4box -info`: the moov atom should appear before the mdat atom in the output.

**Warning signs:**
- Exports play fine locally but feel broken when shared
- "Video starts after a long pause"
- Exports don't seek cleanly in-browser until fully buffered

**Phase to address:**
MP4 export phase. Add faststart to the encode preset constants, not as a toggle.

---

### Pitfall 9: Tauri 2 capability mis-scoping blocks the ffmpeg sidecar at runtime

**What goes wrong:**
In Tauri 2 the permission model moved to explicit capability JSON files. A common mistake: set up the `externalBin` correctly, but forget to add a `shell:allow-execute` capability scoped to the specific sidecar binary name, with `sidecar: true` and `args: true`. The dev build works (capabilities are permissive in dev for some plugins), production rejects the invocation with a permission denied error.

Adjacent landmines:
- Binary naming convention: the sidecar must be named `<name>-<target-triple>` (e.g., `ffmpeg-x86_64-unknown-linux-gnu`). Wrong triple → "No such file or directory (os error 2)" on launch.
- On macOS, unsigned sidecars trigger Gatekeeper quarantine, so shipping an un-notarized ffmpeg binary produces `PermissionDenied` on first launch. Dev builds skip this because the binary isn't quarantined.
- `args: true` is required for passing arbitrary args to ffmpeg — scoped args are safer but brittle across ffmpeg versions.

**Why it happens:**
Tauri 2's capability system is more granular than v1, and the docs fragmented across `/security/capabilities/`, `/develop/sidecar/`, and plugin-specific pages. It's easy to configure one layer correctly and miss another.

**How to avoid:**
- Produce a capability JSON template as part of the project scaffolding, with a comment explaining each field.
- Test the packaged production build on every target platform at least once before declaring the sidecar path working. "Works in `tauri dev`" is not a green light.
- For macOS, plan for signing and notarization from day one, not at release. An unsigned sidecar is a blocker even for internal testing.
- Keep the sidecar invocation behind the `PlatformAdapter` abstraction, so a failing sidecar degrades to `ffmpeg.wasm` rather than crashing.

**Warning signs:**
- `shell.execute` rejected in production but fine in dev
- `os error 2` on launch (wrong target-triple suffix)
- macOS quarantine dialog on first launch

**Phase to address:**
Tauri desktop-app phase. Treat "signed, notarized, launches on a clean machine" as the completion criterion, not "builds locally."

---

### Pitfall 10: webkit2gtk version mismatch silently breaks Tauri 2 on Linux

**What goes wrong:**
Tauri 2 requires `webkit2gtk-4.1` (soup3-based). Older distros ship `webkit2gtk-4.0` (soup2-based). A user on Debian stable or Ubuntu 22.04 LTS may have `libwebkit2gtk-4.0` installed (from Tauri 1 era) and not the 4.1 package. The build fails with `could not find system library 'webkit2gtk-4.1' required by the 'webkit2gtk-sys' crate`; the installed binary will crash at launch with a missing `.so`.

**Why it happens:**
Distro packaging for 4.1 lagged behind the Tauri 2 release. Names vary: Ubuntu/Debian `libwebkit2gtk-4.1-dev`, Fedora `webkit2gtk4.1-devel`, Arch `webkit2gtk-4.1`.

**How to avoid:**
- Document prerequisite packages per distro in the project README. Don't trust the user to figure out their distro's package name.
- For the installer (Linux `.deb`/`.rpm`/AppImage), declare the runtime dependency explicitly in packaging metadata.
- On Linux CI, use a container image pinned to a distro version known to have `webkit2gtk-4.1`.
- An AppImage can bundle webkit2gtk inside the payload; for wider distro reach this may be worth the size.

**Warning signs:**
- Build error mentioning `webkit2gtk-4.1`
- `.desktop` binary launches but crashes immediately with a shared-library error
- Works for you; user says "doesn't launch" with no more info

**Phase to address:**
Tauri desktop-app phase. Include a platform-matrix compatibility smoke test (Ubuntu LTS, Fedora, Arch, at minimum) before declaring the phase done.

---

## Moderate Pitfalls

### Pitfall 11: localStorage quota exceeded for large SVGs

**What goes wrong:**
The spec requires 5MiB per origin; Chrome/Firefox typically allow 5-10MB. Storing SVG markup + customizations keyed by content hash, a user with 10+ complex SVGs (~500KB each after customization metadata) can easily hit the ceiling. `setItem` throws `QuotaExceededError`; if uncaught, the color-edit "save" silently fails.

**Why it happens:**
localStorage quota is small and shared across all app keys on the origin. It's easy to forget that detailed SVGs (especially those with embedded base64 assets) can be hundreds of KB each.

**How to avoid:**
- Don't store the SVG body in localStorage. Store only the **content hash + the set of color customizations** (which are kilobytes, not megabytes). On file reopen, recompute the hash and look up the saved customizations.
- Set a hard upper limit on what goes into localStorage (say, 2MB total). When over, LRU-evict oldest recent-files-list entries.
- Wrap every `setItem` in try/catch. Surface a non-blocking "couldn't save edits — storage full" notice rather than failing silently.
- For Tauri, bypass localStorage entirely and use a proper on-disk JSON file via `tauri-plugin-store` or an equivalent. localStorage in the webview is bizarrely the same constrained 5-10MB there too, so a native sidestep is free.
- Hash with SHA-256 via `crypto.subtle.digest` — collision probability is astronomical, so collisions are not the practical risk; quota is.

**Warning signs:**
- Silent data loss on "save"
- `QuotaExceededError` in console
- Users with >10 recent files reporting stale customizations

**Phase to address:**
Persistence phase. Separate the concerns: "recent files list" storage vs. "per-file customizations" storage vs. "SVG body caching" (don't do the last one).

---

### Pitfall 12: `<foreignObject>`-wrapping HTML to canvas has mixed browser support

**What goes wrong:**
A popular trick to rasterize HTML-inside-SVG is to wrap HTML in `<foreignObject>` then drawImage the SVG. This doesn't apply here for the primary SMIL animation (SMIL doesn't need it), but it is the standard trick for rendering CSS `@font-face` text. When the CSS-keyframes/HTML-content support phase rolls in, the trick has known hazards: canvas tainting varies between Chromium, Gecko, and WebKit; foreignObject with blob URLs taints in Chromium pre-recent-change and WebKit, does not taint in Gecko.

**Why it happens:**
`foreignObject` origin-clean semantics are not normatively specified.

**How to avoid:**
- For v1 (SMIL-only), do not rely on foreignObject at all. Explicitly reject SVGs that only contain foreignObject content as "not yet supported" rather than silently producing browser-dependent exports.
- When CSS/HTML support lands, test on all three engines as part of the phase's acceptance criteria.

**Warning signs:**
- Export works in Chrome, fails in Safari (or vice versa)
- Canvas tainting error only in one engine

**Phase to address:**
Later phase (CSS-keyframes / HTML-content support). Not a v1 concern but flag the phase's research note.

---

### Pitfall 13: Inline-editable filename UX trap: invalid characters, empty strings, Windows reserved names

**What goes wrong:**
Users type `/` in the basename to organize into folders. Users hit space-space-space thinking it'll be trimmed. Users clear the field entirely. On Windows, a user saves as `CON.mp4` or `PRN.gif` and the OS refuses to write the file.

Forbidden characters by platform:
- **Windows:** `< > : " | ? * \ /` plus `CON PRN AUX NUL COM1-9 LPT1-9` (with or without extension), plus no trailing `.` or space.
- **macOS:** `:` in Finder (sometimes; legacy).
- **Linux:** `/` and NUL byte.

Cross-platform safe: `A-Z a-z 0-9 _ - .`.

**Why it happens:**
contenteditable / inline-input UIs let users type anything. Validation logic usually lags the design.

**How to avoid:**
- Validate on input, not on save. Strip/replace invalid chars in real time; flash the field to show the change; tooltip-explain the rule once.
- On empty basename, fall back to the default (`{inputBasename}` from the loaded file; if that's also empty, `animation`).
- Normalize trailing/leading whitespace, collapse runs of whitespace. Handle `\u00A0` (non-breaking space from copy-paste) in the whitespace regex — plain `\s` doesn't match it by default.
- Hard-cap filename length at 200 chars so the full path stays under Windows' 260-char MAX_PATH.
- Block Windows reserved names case-insensitively (compare basename stripped of extension), regardless of platform the user is currently on — the file may travel.
- Do this as validation not sanitization — don't silently replace characters the user typed; give visible feedback.

**Warning signs:**
- "Save failed" with no obvious cause (often OS-level refusal)
- User complains filename doesn't match what they typed
- File loads fine on macOS, fails to download on Windows

**Phase to address:**
Export UX phase. Include cross-platform filename validation in the phase's acceptance criteria.

---

### Pitfall 14: Color-token detection false-positives push users into advanced mode for no reason

**What goes wrong:**
The heuristic "any hex literal inside `<style>` is a customizable color" captures cases that shouldn't be themed: `rgba(0,0,0,0.5)` shadows, `#ffffff` strokes used for highlights, gradient stops that only make sense together as a unit. The user sees 20 "customize-me" chips and feels overwhelmed. Conversely, being too strict (only CSS vars + named classes) means a user with a thoughtfully-authored SVG-without-vars has no editable colors and has to open advanced mode to touch anything.

**Why it happens:**
Hex literals carry no metadata about authorial intent.

**How to avoid:**
- Stick strictly to the PROJECT.md rule as v1: **unique human-named handle only** — CSS custom properties + named CSS class selectors. Nothing more. This sets expectations correctly: "we customize *tokens*, not *colors*."
- In advanced mode, group literals by the structural path they appear at (not by hex value). A user who sees `group1-path3-fill: #223344` at least understands what they're touching.
- Expose the heuristic's reasoning in the UI: hover the chip, see "detected from `--brand` at line 12." Makes the heuristic inspectable.
- Offer "collapse same-value literals" in advanced mode so fifteen copies of `#ff0000` become one editable token. Treat this as an optional grouping, not a semantic merge.
- Don't invest early in smarter heuristics (same hex appearing N times = "probably themed") — they backfire more than they help.

**Warning signs:**
- Default mode has too many chips on real SVGs → heuristic too loose
- Default mode has zero chips on real SVGs → heuristic too tight
- Users can't figure out why a specific element is/isn't customizable

**Phase to address:**
Color-customization phase. Ship conservatively and iterate based on feedback; the PROJECT.md constraint is already the right default.

---

### Pitfall 15: SVG filters render inconsistently across browsers and rasterization paths

**What goes wrong:**
`<filter>` with `feGaussianBlur` + `feOffset` + `feMerge` (the classic drop-shadow recipe) renders at subtly different sizes and positions in Chromium, Firefox, and WebKit. Large `stdDeviation` values get clipped by the default filter region (`x="-10%" y="-10%" width="120%" height="120%"`). When rasterized via the `<img>` + canvas path, filter quality drops further because the browser often skips GPU paths for SVG-in-image.

**Why it happens:**
SVG filter primitives are complex and spec ambiguity exists; browsers implement aggressive fast paths for filters in live SVG that don't apply to raster paths.

**How to avoid:**
- Don't promise "your SVG looks exactly like the preview" — show a rendered-frame preview (not the live SVG) so users see what the export will actually look like.
- For filters that look wrong, in the "export preview" surface a gentle warning "This SVG uses filters that may render differently in the export."
- Use the Chromium rendering path as the canonical export (in the browser build it already is; in Tauri build it's webkit2gtk on Linux — note the difference and test there).
- Don't attempt to "fix" filter regions automatically — it's a rabbit hole. Document the limitation.

**Warning signs:**
- Preview and export differ visually around blurred/shadowed regions
- Clipped blur halos at region edges

**Phase to address:**
Preview/export-parity phase. Rendered-frame preview is the single best mitigation.

---

### Pitfall 16: `prefers-reduced-motion` + WCAG flashing compliance for animated exports

**What goes wrong:**
The app's own UI uses animation (playback preview) which should honor `prefers-reduced-motion`. More subtly: the exports themselves might flash at >3Hz (common in SMIL logo animations with toggling colors), which violates WCAG 2.3.1 for the user's viewers. The app could proactively detect flashing content and warn the exporter.

**Why it happens:**
A1y is often bolted on late. Seizure-safety is an even easier miss — it's about the content's output, not the tool.

**How to avoid:**
- App UI: respect `prefers-reduced-motion` media query. When enabled, don't auto-play preview on file load — require a click. Reduce chrome animation (spinners, etc.) to non-flashing equivalents.
- Exported content: on detecting an SMIL animation with a change rate >3Hz for colored elements covering >25% of viewport (the WCAG safe-area rule), show a non-blocking warning "This animation may trigger photosensitive seizures. Consider slowing it down before export." Detection is heuristic and not bulletproof — don't block export over it.
- Provide a link to WCAG 2.3.1 from the warning. Users get educated, app isn't paternalistic.

**Warning signs:**
- No a11y audit has been done (expected warning sign, not a bug)
- SVG with obviously fast color-toggle passes through without warning

**Phase to address:**
Polish/pre-launch phase for `prefers-reduced-motion`; flashing-content detection is a nice-to-have add-on.

---

### Pitfall 17: Privacy leaks from CDN assets, fonts, and third-party scripts

**What goes wrong:**
The project's top constraint is "SVG content never leaves the client." But analytics scripts, CDN-hosted fonts (Google Fonts, jsDelivr-loaded ffmpeg.wasm from upstream), Sentry/error-reporting SDKs, and even favicons hosted on third-party CDNs can leak metadata: user's IP → CDN logs, user-agent → font foundry, error stack trace including inline SVG content snippets → Sentry. The *SVG* doesn't upload, but a lot *about* the user and their session does.

**Why it happens:**
"Client-side" is casually conflated with "private." CDN-hosted assets are a default industry pattern and easy to reach for.

**How to avoid:**
- **No third-party analytics.** If you want usage data, self-host a privacy-respecting analytics tool (Plausible self-hosted, or no analytics) — and put it behind opt-in consent explicitly.
- **No third-party error reporting with stack trace bodies.** If you must, scrub any string that looks like SVG markup from the payload before sending. Better: log errors to a local crash log the user can choose to submit.
- **Self-host every asset.** Fonts, ffmpeg-core.wasm, ffmpeg-core.js — bundle them with the app, don't load from jsDelivr/unpkg at runtime. This doubles as a COEP/CORP simplification.
- **No third-party scripts, period.** Including "harmless" ones like `cookieconsent.js`.
- **Strict CSP** with no `unsafe-inline` for scripts, no wildcard hosts. Tauri bakes a CSP in; mirror a similarly strict policy in the web build.
- **Document the privacy posture** in a dedicated `/privacy` page: what stays local, what (if anything) is sent, why.

**Warning signs:**
- `connect-src` / `script-src` in CSP has external hosts
- Any network request in DevTools going to non-project origins
- Package list includes an analytics or telemetry SDK

**Phase to address:**
Pre-launch privacy review phase. Treat as a hard gate before public launch.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Ship single-threaded ffmpeg.wasm only, skip COOP/COEP hosting work | Easier initial deploy | Exports are slow; users complain; will need to migrate later | Only if the target user exports short clips (<5s) infrequently |
| Use blob URLs for rasterization instead of data URIs | Slightly less memory copying | Canvas-tainting bugs on WebKit and old Chromium; user reports are hard to reproduce | Never — the perf difference is not worth the portability loss |
| Skip `+faststart` on MP4 | One fewer ffmpeg flag | Shared exports feel broken on progressive-download hosts | Never |
| Store SVG body in localStorage alongside customizations | Simpler cache invalidation | Hits quota at 10+ files | Never — store only hash+customizations |
| Naive LCM without time-boxing | Simpler duration code | Hangs on pathological SVGs | Never — time-box from day one |
| Skip resource-inlining in the rasterizer, let CORS fail "normally" | Faster first implementation | Random SVGs fail silently with blank frames | Never — inline from day one |
| Use SHA-256 of full SVG markup (unnormalized) as the cache key | Simple | Any whitespace change invalidates the cache | Acceptable initially; normalize (remove trailing whitespace, sort attributes) in polish phase |
| Bundle a heavyweight SVG sanitizer to handle "any SVG safely" | Broad safety | Large bundle, slow parsing | Accept bundle cost — untrusted user SVG is the whole use case |
| Defer Tauri notarization/signing | Faster initial desktop builds | Can't test on clean macOS/Windows; users can't run the binary | Dev-only; must be signed before first external distribution |
| Use `cdn.jsdelivr.net` for ffmpeg-core at runtime | Simpler bundling | Privacy leak; CSP pain; offline app fails | Never — self-host |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| ffmpeg.wasm (browser) | Loading `@ffmpeg/core-mt` without checking `crossOriginIsolated` | Detect isolation at runtime; fall back to single-thread explicitly |
| ffmpeg.wasm worker | Leaving old instances alive between jobs | `terminate()` the worker between exports; fresh `FFmpeg` instance each time |
| System ffmpeg (Tauri) | Relying on `$PATH` detection only | Try PATH, then common install locations (`/usr/local/bin`, `/opt/homebrew/bin`, `C:\ffmpeg\bin`), then sidecar, then wasm |
| Tauri sidecar | Forgetting the target-triple suffix | Check for binary existence under every expected name at build time; CI gate |
| Tauri shell permission | `shell:allow-execute` missing or misscoped | Template the capability JSON with strict per-sidecar scope and `sidecar: true` |
| canvas drawImage | Using blob URL for SVG source | Use data URI (`data:image/svg+xml;base64,...`) |
| SMIL seeking | Reading DOM state right after `setCurrentTime` | Pause animations, force layout read, wait one rAF |
| localStorage | Synchronous write of big SVG bodies | Store hash+customizations only; IndexedDB if you need more; Tauri store plugin on desktop |
| H.264 encode | Odd dimensions or non-yuv420p | `scale=trunc(iw/2)*2:trunc(ih/2)*2`, `-pix_fmt yuv420p`, `-movflags +faststart` on every MP4 |
| GIF encode | Default one-pass GIF | Two-pass: palettegen → paletteuse with explicit dither and alpha_threshold |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Accumulating all frames in memory before encode | Tab crashes on long exports | Stream frames to encoder; enforce max `res × fps × duration` cap | 1080p × 30fps × 10s ≈ 1.8GB (wasm 2GB cap) |
| Rasterizing at full output resolution when preview is small | Slow preview even with simple SVGs | Preview at display size, upscale only for export | Any SVG with "native SVG size" > viewport |
| Single-threaded ffmpeg.wasm | 3-10× slower encode | Ship MT build with proper COOP/COEP | Any export >2s shows user-visible slowdown |
| Re-rasterizing on every color edit | Laggy color picker | Separate "preview SVG DOM" from "rendered frame"; debounce rasterize | Large SVGs (>1k elements) |
| Hashing full SVG on every edit | Laggy UI during typing | Hash once on load; only re-hash on file change | Large SVGs (>500KB) |
| Creating new FFmpeg instances per frame | OOM after few frames | One instance per export job; feed all frames | Long exports, many exports without reload |
| Not reusing the same `<img>`/`<canvas>` between frames | DOM node churn, GC pressure | Single offscreen canvas + single `Image`; reassign `.src` | 300+ frames per export |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| `v-html` / `dangerouslySetInnerHTML` of user SVG without sanitization | `<script>` in SVG executes in app origin | Sanitize with DOMPurify configured for SVG (`USE_PROFILES: { svg: true, svgFilters: true }`); whitelist only known-safe elements |
| SVG `<foreignObject>` containing hostile HTML | XSS inside the app | Strip foreignObject in v1 (out of scope anyway); sanitizer enforces |
| SVG with external `href` on `<image>`/`<use>` | Data exfiltration via loader (loading URL reveals user has the file) | Strip external hrefs during ingestion; inline or reject |
| Inline `<script>` in uploaded SVG | Full app-origin XSS | Sanitizer must strip `<script>` and on-event attributes (`onclick`, etc.) |
| Canvas `toBlob` on tainted canvas leaking error | Info disclosure via error message | Always try/catch; return generic error to user |
| CSP with `unsafe-inline` for scripts | Script injection easier | Never `unsafe-inline` scripts; `wasm-unsafe-eval` is required for WASM and acceptable |
| Tauri capabilities with wildcard shell | Sidecar permission excessive | Scope shell:allow-execute to named sidecar binaries only |
| localStorage contains trusted customizations that control DOM | Future XSS through poisoned storage | Validate customization JSON schema on load; reject malformed |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Inline-editable filename accepts anything then fails silently | User downloads file that won't save on their OS | Live validation with visible feedback; fallback default on empty |
| No progress feedback during export | User thinks app froze at 30-second mark | Frame counter + estimated time; cancel button |
| Export tier fallback silent | User doesn't know why export was slower this time | Show which tier is active ("Using system ffmpeg" / "Using ffmpeg.wasm" / "Downloading ffmpeg.wasm...") |
| Color chips change order on every SVG reload | User re-finds the one they were editing | Stable ordering keyed on variable/class name, not order-of-detection |
| Preview and export mismatch without explanation | Users lose trust in the tool | Rendered-frame preview (not live SVG) for final check |
| Dropping a non-SVG file just errors | User confused why their PNG didn't work | Specific error: "This tool handles SVG files only. For other formats, try [X]." |
| No way to cancel a slow export | User force-reloads the tab, loses customizations | Cancel button; persist customizations before encode starts |
| Dark-mode styling makes white-background exports look transparent in preview | User exports wrong background | Explicit checkerboard/matte preview showing "this is transparent" vs "this is white" |
| Advanced mode hidden behind a small toggle, users never find it | Power users leave | Advanced-mode link prominent once basic options are exhausted |

## "Looks Done But Isn't" Checklist

- [ ] **MP4 export:** Verify `-movflags +faststart` is on every encode codepath (system + wasm)
- [ ] **MP4 export:** Verify `-pix_fmt yuv420p` on every encode codepath
- [ ] **Dimensions:** Verify even-width/height enforcement for H.264 — test with an SVG of viewBox ending in odd numbers
- [ ] **GIF export:** Verify two-pass palettegen→paletteuse with explicit dither
- [ ] **GIF export:** Verify transparent output doesn't have color-bleed halos (test against a patterned background)
- [ ] **Rasterization:** Verify canvas isn't tainted for SVGs with external references (test with an SVG referencing an external font or image)
- [ ] **Rasterization:** Verify data URI is used as the `<img src>`, not blob URL
- [ ] **SMIL seeking:** Verify `pauseAnimations()` is called before seeking, not just once at setup
- [ ] **SMIL seeking:** Verify nested SVGs are detected and seeked recursively
- [ ] **Duration detection:** Verify LCM is time-boxed (test with adversarial durations)
- [ ] **ffmpeg.wasm:** Verify `crossOriginIsolated` detection is honest (site headers configured correctly in prod)
- [ ] **ffmpeg.wasm:** Verify no hard dependency on third-party CDN for core assets
- [ ] **ffmpeg.wasm:** Verify memory is released between exports (terminate/restart worker)
- [ ] **Tauri:** Verify signed + notarized builds on macOS before claiming desktop-ready
- [ ] **Tauri:** Verify capabilities JSON is not broader than needed
- [ ] **Tauri:** Verify production build on a clean VM for each target platform
- [ ] **Tauri:** Verify webkit2gtk-4.1 dependency declared in installer metadata on Linux
- [ ] **localStorage:** Verify quota is handled with try/catch and user feedback
- [ ] **Privacy:** Verify no third-party network requests in the deployed web build (check DevTools Network on first load)
- [ ] **Privacy:** Verify CSP has no wildcard or external hosts
- [ ] **Filename:** Verify Windows reserved names (CON, PRN, etc.) are rejected case-insensitively
- [ ] **Filename:** Verify invalid characters are stripped/replaced consistently with visible feedback
- [ ] **A11y:** Verify `prefers-reduced-motion` is respected by the app's own UI
- [ ] **Preview parity:** Verify the preview shown matches the export bit-for-bit (render-a-frame preview, not live SVG)
- [ ] **Export cancel:** Verify a mid-export cancel doesn't leak workers, memory, or leave orphaned temp files

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Canvas tainted in production | MEDIUM | Add resource-inliner pre-pass; require data URI; deploy fix; users retry |
| H.264 odd-dim encode failure | LOW | Add scale filter; deploy; affected exports just need retry |
| ffmpeg.wasm OOM on long exports | MEDIUM | Add per-export worker teardown; enforce upper bound with UI warning |
| LCM blowup hangs tab | LOW | Add time-box + fallback; no data lost (user still has SVG) |
| COOP/COEP misconfigured in production | LOW | Fix headers, redeploy; no data loss |
| Tauri sidecar permission denied in prod | LOW | Fix capability JSON, rebuild installer; users reinstall |
| webkit2gtk version mismatch | LOW | Document prereq; update packaging metadata; users install the missing package |
| localStorage quota exceeded | MEDIUM | Migrate persistence to hash+customizations-only model; existing users lose cached SVG bodies (not customizations) |
| MP4 without faststart shipped | LOW | Add flag, redeploy; old exports work fine locally, just slow to stream |
| GIF halos shipped | LOW | Update palettegen/paletteuse flags; users re-export |
| Unintentional third-party request in the wild | HIGH | Privacy trust damaged; must self-host asset, publish post-mortem |
| Unsigned Tauri binary distributed | MEDIUM | Sign and re-release; users reinstall; document in release notes |

## Pitfall-to-Phase Mapping

> Phase names here are generic placeholders; the roadmap will assign concrete phase numbers.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1. COOP/COEP headers | Deployment/hosting phase | `crossOriginIsolated === true` in production; SAB available |
| 2. H.264 odd dims / yuv420p | MP4 export phase | Test SVG with odd viewBox; playback on iOS |
| 3. Canvas tainting from external resources | Rasterization phase | Test SVG with external font/image; getImageData succeeds |
| 4. LCM duration blowup | Duration-detection phase | Adversarial test fixtures; time-boxed execution |
| 5. SMIL setCurrentTime non-determinism | Rasterization phase | Repeated same-time rasters produce pixel-identical output |
| 6. ffmpeg.wasm memory leak | Browser-ffmpeg integration phase | Run 10 consecutive exports without reload; memory within cap |
| 7. GIF transparency halos | GIF export phase | Visual inspection against checkerboard |
| 8. MP4 faststart | MP4 export phase | `ffprobe` shows moov before mdat |
| 9. Tauri capability mis-scoping | Tauri desktop-app phase | Packaged-build smoke test invokes sidecar |
| 10. webkit2gtk mismatch | Tauri desktop-app phase | Clean-VM install test on Ubuntu LTS, Fedora, Arch |
| 11. localStorage quota | Persistence phase | Load 20 large SVGs; storage stays under quota |
| 12. foreignObject browser differences | Later phase (CSS/HTML support) | Cross-engine visual diff |
| 13. Filename validation | Export UX phase | Test matrix of Windows reserved names, invalid chars, empty |
| 14. Color-token false-positives | Color-customization phase | Dogfood on representative real-world SVGs |
| 15. SVG filter rendering differences | Preview/export-parity phase | Rendered-frame preview parity check |
| 16. Reduced-motion / flashing | Polish / pre-launch phase | a11y audit; `prefers-reduced-motion` toggle works |
| 17. Privacy leaks | Pre-launch privacy review phase | DevTools Network shows no external requests |

## Sources

- [Intent to deprecate: SMIL (Chromium blink-dev, 2015 announcement + later suspension)](https://groups.google.com/a/chromium.org/g/blink-dev/c/5o0yiO440LM/m/YGEJBsjUAwAJ)
- [SMIL is dead! Long live SMIL! (CSS-Tricks)](https://css-tricks.com/smil-is-dead-long-live-smil-a-guide-to-alternatives-to-smil-features/)
- [SVG SMIL animation | Can I use](https://caniuse.com/svg-smil)
- [MDN: Use cross-origin images in a canvas](https://developer.mozilla.org/en-US/docs/Web/HTML/How_to/CORS_enabled_image)
- [Intent to Ship: SVG foreignObject does not taint the canvas for blob URLs (Chromium)](https://groups.google.com/a/chromium.org/g/blink-dev/c/JpA2vmA9XT8)
- [SVG-as-an-image external resources (Bugzilla 628747)](https://bugzilla.mozilla.org/show_bug.cgi?id=628747)
- [Mozilla SMIL Timing Model wiki](https://wiki.mozilla.org/SMIL:Timing_Model)
- [SVG Animations spec (svgwg)](https://svgwg.org/specs/animations/)
- [setCurrentTime should update DOM state immediately (Bugzilla 474357)](https://bugzilla.mozilla.org/show_bug.cgi?id=474357)
- [ffmpeg.wasm: SharedArrayBuffer undefined in Firefox 79+ (issue 106)](https://github.com/ffmpegwasm/ffmpeg.wasm/issues/106)
- [ffmpeg.wasm: cross-origin resources + SharedArrayBuffer (discussion 576)](https://github.com/ffmpegwasm/ffmpeg.wasm/discussions/576)
- [ffmpeg.wasm memory leak after ffmpeg.run() (issue 494)](https://github.com/ffmpegwasm/ffmpeg.wasm/issues/494)
- [ffmpeg.wasm ERR_OUT_OF_MEMORY (issue 200)](https://github.com/ffmpegwasm/ffmpeg.wasm/issues/200)
- [ffmpeg.wasm 4GB large-file support (issue 876)](https://github.com/ffmpegwasm/ffmpeg.wasm/issues/876)
- [High quality GIF with FFmpeg (ubitux)](https://blog.pkh.me/p/21-high-quality-gif-with-ffmpeg.html)
- [FFmpeg GIF creation and optimization guide](https://www.videoscompress.com/blog/FFmpeg-Gif-Optimization-Guide)
- [H264 Encoding Guidelines (ORI)](https://academysoftwarefoundation.github.io/EncodingGuidelines/Encodeh264.html)
- [ffmpeg MP4 Faststart / moov atom explainer](https://sanjeev-pandey.medium.com/understanding-the-mpeg-4-moov-atom-pseudo-streaming-in-mp4-93935e1b9e9a)
- [Tauri v2: Embedding External Binaries (sidecar)](https://v2.tauri.app/develop/sidecar/)
- [Tauri v2: Capabilities reference](https://v2.tauri.app/reference/acl/capability/)
- [Tauri v2: Permissions](https://v2.tauri.app/security/permissions/)
- [Tauri v2: Content Security Policy](https://v2.tauri.app/security/csp/)
- [Tauri v2: Prerequisites](https://v2.tauri.app/start/prerequisites/)
- [Tauri 2 webkit2gtk-4.1 migration (alpha-3 notes)](https://v2.tauri.app/blog/tauri-2-0-0-alpha-3/)
- [Tauri sidecar ffmpeg dyld issues (discussion 9029)](https://github.com/orgs/tauri-apps/discussions/9029)
- [Tauri webkit2gtk version support feature request (issue 3961)](https://github.com/tauri-apps/tauri/issues/3961)
- [MDN: SubtleCrypto.digest()](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest)
- [MDN: Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- [Understanding and resolving localStorage quota exceeded errors](https://medium.com/@zahidbashirkhan/understanding-and-resolving-localstorage-quota-exceeded-errors-5ce72b1d577a)
- [Windows: Naming Files, Paths, and Namespaces](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file)
- [sanitize-filename (npm)](https://www.npmjs.com/package/sanitize-filename)
- [SVG use with external reference (CSS-Tricks)](https://css-tricks.com/svg-use-with-external-reference-take-2/)
- [Migrate away from data URLs in SVG use (Chrome for Developers)](https://developer.chrome.com/blog/migrate-way-from-data-urls-in-svg-use)
- [Rendering SVG with external fonts to canvas (alligator)](https://alligatr.co.uk/blog/render-an-svg-using-external-fonts-to-a-canvas/)
- [html2canvas @font-face issue (niklasvh/html2canvas 1709)](https://github.com/niklasvh/html2canvas/issues/1709)
- [WCAG Understanding 2.3.1: Three Flashes or Below Threshold](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)
- [MDN: Web accessibility for seizures and physical reactions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Seizure_disorders)
- [prefers-reduced-motion (CSS-Tricks)](https://css-tricks.com/almanac/rules/m/media/prefers-reduced-motion/)
- [OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)

---
*Pitfalls research for: Client-side SVG animation exporter (dual browser/Tauri)*
*Researched: 2026-04-20*
