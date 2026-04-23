import type { Encoder } from './encoder-interface.js';
import { estimatePeakMemoryMb } from './resolution.js';

export const MEMFS_LIMIT_MB = 800;

export interface RecordParams {
  svgEl: SVGSVGElement;
  encoder: Encoder;
  fps: number;
  duration: number;
  outputDims: { width: number; height: number };
  signal: AbortSignal;
  onRenderProgress: (framesDone: number, framesTotal: number) => void;
}

/** Parse a simple SMIL time value ("0", "1s", "500ms", "1.5") → seconds.
 * Returns null for non-simple values (syncbase, event, "indefinite"). */
export function parseSimpleBeginTime(val: string | null): number | null {
  if (val === null || val === '') return 0;
  const t = val.trim();
  if (t === '0') return 0;
  const ms = t.match(/^([\d.]+)ms$/);
  if (ms) return parseFloat(ms[1]!) / 1000;
  const s = t.match(/^([\d.]+)s?$/);
  if (s) return parseFloat(s[1]!);
  return null;
}

/**
 * Clone the SVG, strip scripts, then offset every animation element's begin
 * time by -frameTime so the <img> renders at the correct animation frame when
 * first decoded by img.decode().
 *
 * SMIL allows negative begin values: begin="-0.5s" on a dur="2s" indefinite
 * animation renders the animation at the 0.5s mark. This is the correct way
 * to snapshot SMIL at arbitrary frame times without rasterizing the live DOM.
 *
 * Non-simple begin values (event-based, syncbase, "indefinite") are left
 * unchanged as a safe fallback.
 */
export function serializeAtTime(svgEl: SVGSVGElement, frameTime: number): string {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;

  // Strip scripts and on* handlers (security — T-03-06-01)
  clone.querySelectorAll('script').forEach(s => s.remove());
  clone.querySelectorAll('*').forEach(el => {
    for (const attr of [...el.attributes]) {
      if (attr.name.startsWith('on')) el.removeAttribute(attr.name);
    }
  });

  // Offset begin times on all animation elements
  clone
    .querySelectorAll('animate, animateTransform, animateMotion, set, animateColor')
    .forEach(animEl => {
      const beginSeconds = parseSimpleBeginTime(animEl.getAttribute('begin'));
      if (beginSeconds !== null) {
        animEl.setAttribute('begin', `${beginSeconds - frameTime}s`);
      }
      // Non-simple begin (event-based, syncbase) — leave unchanged as safe fallback
    });

  return new XMLSerializer().serializeToString(clone);
}

export async function recordAnimation(params: RecordParams): Promise<Uint8Array> {
  const { svgEl, encoder, fps, duration, outputDims, signal, onRenderProgress } = params;
  const totalFrames = Math.ceil(duration * fps);

  // Fail-fast memory check (D-10: validate before rendering)
  const estimatedMb = estimatePeakMemoryMb(outputDims.width, outputDims.height, fps, duration);
  if (estimatedMb > MEMFS_LIMIT_MB) {
    throw new Error(
      `Export would require ~${estimatedMb} MB (estimated) of encoder memory (limit: ${MEMFS_LIMIT_MB} MB). ` +
      `Try a lower resolution or shorter duration.`
    );
  }

  for (let i = 0; i < totalFrames; i++) {
    // Check cancellation at loop head — BEFORE the rAF await (RESEARCH.md anti-pattern note)
    signal.throwIfAborted();

    const t = i / fps;

    // SMIL seek sequence — non-negotiable order (CLAUDE.md conventions)
    svgEl.pauseAnimations();
    svgEl.setCurrentTime(t);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    signal.throwIfAborted(); // check after rAF yield — abort during frame yield is now caught

    // Serialize + rasterize on main thread.
    // serializeAtTime clones the SVG, strips scripts/on* handlers (CR-01 XSS fix),
    // and offsets animation begin times so img.decode() captures the correct frame.
    const serialized = serializeAtTime(svgEl, t);
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
    const img = new Image();
    img.src = dataUri;
    await img.decode();
    signal.throwIfAborted(); // check before writing to encoder MEMFS (WR-01)

    const canvas = new OffscreenCanvas(outputDims.width, outputDims.height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, outputDims.width, outputDims.height);
    const bitmap = canvas.transferToImageBitmap();

    // writeFrame closes the bitmap internally
    await encoder.writeFrame(bitmap, i);
    onRenderProgress(i + 1, totalFrames);
  }

  return encoder.finalize();
}
