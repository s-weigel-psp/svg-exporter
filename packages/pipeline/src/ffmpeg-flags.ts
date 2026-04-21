interface Mp4Args { fps: number; inputPattern: string; output: string; }
interface GifArgs { fps: number; inputPattern: string; palette: string; output?: string; }

export function buildMp4Args(a: Mp4Args): string[] {
  return [
    '-framerate', String(a.fps),
    '-i', a.inputPattern,
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-crf', '18',
    '-movflags', '+faststart',
    a.output,
  ];
}

export function buildGifPass1Args(a: GifArgs): string[] {
  return [
    '-framerate', String(a.fps),
    '-i', a.inputPattern,
    '-vf', 'palettegen=stats_mode=diff',
    a.palette,
  ];
}

export function buildGifPass2Args(a: Required<GifArgs>): string[] {
  return [
    '-framerate', String(a.fps),
    '-i', a.inputPattern,
    '-i', a.palette,
    '-lavfi', 'paletteuse=dither=bayer:bayer_scale=5:alpha_threshold=128',
    a.output,
  ];
}

export function validateFps(fps: number): boolean {
  return Number.isInteger(fps) && fps > 0;
}
