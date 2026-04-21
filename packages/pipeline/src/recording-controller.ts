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

/**
 * Strip <script> elements and on* event-handler attributes from an SVG clone
 * before serialization to prevent XSS via data URI + img.decode() execution.
 * Operates on a clone so the live preview element is never mutated.
 */
function stripScripts(svgEl: SVGSVGElement): SVGSVGElement {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  // Remove <script> elements
  clone.querySelectorAll('script').forEach(s => s.remove());
  // Remove on* event handler attributes from all elements
  clone.querySelectorAll('*').forEach(el => {
    for (const attr of [...el.attributes]) {
      if (attr.name.startsWith('on')) el.removeAttribute(attr.name);
    }
  });
  return clone;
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
    // Clone and strip scripts/event-handlers before serialization (CR-01 XSS fix).
    const sanitized = stripScripts(svgEl);
    const serialized = new XMLSerializer().serializeToString(sanitized);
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
