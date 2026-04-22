import type { ResolutionPreset } from './encoder-interface.js';

// WR-03: round odd dimensions DOWN to match ffmpeg's `scale=trunc(iw/2)*2`
// behaviour. Rounding up here would size the OffscreenCanvas 2px wider than
// the encoded output, producing a black right-column / bottom-row artifact.
// Minimum of 2 so a 1px input never degenerates to 0.
export function enforceEvenDimensions(w: number, h: number): { width: number; height: number } {
  return {
    width: Math.max(2, Math.floor(w / 2) * 2),
    height: Math.max(2, Math.floor(h / 2) * 2),
  };
}

export function computeOutputDimensions(
  viewBox: { width: number; height: number } | null,
  intrinsicSize: { width: number; height: number } | null,
  preset: ResolutionPreset,
): { width: number; height: number } {
  const srcW = viewBox?.width ?? intrinsicSize?.width ?? 800;
  const srcH = viewBox?.height ?? intrinsicSize?.height ?? 600;
  const aspectRatio = srcW / srcH;

  if (preset === 'native') return enforceEvenDimensions(srcW, srcH);

  const targetH = preset === '720p' ? 720 : preset === '1080p' ? 1080 : 2160;
  const targetW = Math.round(targetH * aspectRatio);
  return enforceEvenDimensions(targetW, targetH);
}

/** Returns estimated peak MEMFS usage in MB. Refuse export if > 800. */
export function estimatePeakMemoryMb(width: number, height: number, fps: number, durationSeconds: number): number {
  const totalFrames = Math.ceil(fps * durationSeconds);
  // PNG compressed is ~3:1; use uncompressed as conservative upper bound
  return Math.round((width * height * 4 * totalFrames) / 1_000_000);
}
