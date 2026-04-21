import { FFmpeg } from '@ffmpeg/ffmpeg';
import type { Encoder, EncoderConfig } from './encoder-interface.js';
import { computeOutputDimensions } from './resolution.js';
import { buildMp4Args, buildGifPass1Args, buildGifPass2Args } from './ffmpeg-flags.js';

async function bitmapToPng(bitmap: ImageBitmap): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

export class FfmpegWasmEncoder implements Encoder {
  private ffmpeg: FFmpeg | null = null;
  private config: EncoderConfig | null = null;
  private outputDims: { width: number; height: number } | null = null;

  async init(config: EncoderConfig): Promise<{ width: number; height: number }> {
    this.config = config;
    this.outputDims = computeOutputDimensions(config.viewBox, config.intrinsicSize, config.resolution);

    this.ffmpeg = new FFmpeg();
    // Register progress listener BEFORE load() to avoid missing events (Assumption A3)
    this.ffmpeg.on('progress', ({ progress }) => {
      config.onProgress('encoding', Math.round(progress * 100));
    });

    await this.ffmpeg.load({
      coreURL: config.coreURLs.coreURL,
      wasmURL: config.coreURLs.wasmURL,
      ...(config.coreURLs.workerURL ? { workerURL: config.coreURLs.workerURL } : {}),
    });

    return this.outputDims;
  }

  async writeFrame(bitmap: ImageBitmap, frameIndex: number): Promise<void> {
    if (!this.ffmpeg) throw new Error('Encoder not initialized');
    const idx = String(frameIndex).padStart(5, '0');
    const png = await bitmapToPng(bitmap);
    bitmap.close(); // release immediately — do not accumulate bitmaps
    await this.ffmpeg.writeFile(`frame_${idx}.png`, png);
  }

  async finalize(): Promise<Uint8Array> {
    if (!this.ffmpeg || !this.config) throw new Error('Encoder not initialized');
    const { fps, format, signal } = this.config;

    // Abort listener — terminate encoder if signal fires during exec()
    const onAbort = () => { void this.ffmpeg?.terminate(); };
    signal.addEventListener('abort', onAbort, { once: true });

    try {
      if (format === 'mp4') {
        await this.ffmpeg.exec(buildMp4Args({ fps, inputPattern: 'frame_%05d.png', output: 'out.mp4' }));
        const data = await this.ffmpeg.readFile('out.mp4') as Uint8Array;
        return data;
      } else {
        // GIF: two-pass (separate exec calls share MEMFS — palette.png persists between calls)
        await this.ffmpeg.exec(buildGifPass1Args({ fps, inputPattern: 'frame_%05d.png', palette: 'palette.png' }));
        await this.ffmpeg.exec(buildGifPass2Args({ fps, inputPattern: 'frame_%05d.png', palette: 'palette.png', output: 'out.gif' }));
        const data = await this.ffmpeg.readFile('out.gif') as Uint8Array;
        return data;
      }
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  }

  async dispose(): Promise<void> {
    try {
      await this.ffmpeg?.terminate();
    } finally {
      this.ffmpeg = null;
      this.config = null;
      this.outputDims = null;
    }
  }
}
