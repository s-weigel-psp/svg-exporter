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

export async function recordAnimation(params: RecordParams): Promise<Uint8Array> {
  const { svgEl, encoder, fps, duration, outputDims, signal, onRenderProgress } = params;
  const totalFrames = Math.ceil(duration * fps);

  // Fail-fast memory check (D-10: validate before rendering)
  const estimatedMb = estimatePeakMemoryMb(outputDims.width, outputDims.height, fps, duration);
  if (estimatedMb > MEMFS_LIMIT_MB) {
    throw new Error(
      `Export would require ~${estimatedMb} MB of encoder memory (limit: ${MEMFS_LIMIT_MB} MB). ` +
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

    // Serialize + rasterize on main thread
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
    const img = new Image();
    img.src = dataUri;
    await img.decode();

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
