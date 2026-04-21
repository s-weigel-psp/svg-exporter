import { describe, it, expect } from 'vitest';
import { buildMp4Args, buildGifPass1Args, buildGifPass2Args, validateFps } from '../ffmpeg-flags.js';

describe('buildMp4Args', () => {
  it('includes yuv420p pixel format', () => {
    const args = buildMp4Args({ fps: 30, inputPattern: 'frame_%05d.png', output: 'out.mp4' });
    expect(args).toContain('yuv420p');
  });
  it('includes scale filter for even dimensions', () => {
    const args = buildMp4Args({ fps: 30, inputPattern: 'frame_%05d.png', output: 'out.mp4' });
    expect(args.join(' ')).toContain('trunc(iw/2)*2');
  });
  it('includes +faststart movflags', () => {
    const args = buildMp4Args({ fps: 30, inputPattern: 'frame_%05d.png', output: 'out.mp4' });
    expect(args.join(' ')).toContain('+faststart');
  });
  it('uses the provided fps as -framerate', () => {
    const args = buildMp4Args({ fps: 24, inputPattern: 'frame_%05d.png', output: 'out.mp4' });
    const idx = args.indexOf('-framerate');
    expect(args[idx + 1]).toBe('24');
  });
});

describe('buildGifPass1Args (palettegen)', () => {
  it('uses stats_mode=diff', () => {
    const args = buildGifPass1Args({ fps: 30, inputPattern: 'frame_%05d.png', palette: 'palette.png' });
    expect(args.join(' ')).toContain('stats_mode=diff');
  });
});

describe('buildGifPass2Args (paletteuse)', () => {
  it('uses Bayer dither with bayer_scale=5', () => {
    const args = buildGifPass2Args({ fps: 30, inputPattern: 'frame_%05d.png', palette: 'palette.png', output: 'out.gif' });
    expect(args.join(' ')).toContain('dither=bayer');
    expect(args.join(' ')).toContain('bayer_scale=5');
  });
  it('includes alpha_threshold=128', () => {
    const args = buildGifPass2Args({ fps: 30, inputPattern: 'frame_%05d.png', palette: 'palette.png', output: 'out.gif' });
    expect(args.join(' ')).toContain('alpha_threshold=128');
  });
});

describe('validateFps', () => {
  it('accepts positive integers', () => {
    expect(validateFps(30)).toBe(true);
    expect(validateFps(1)).toBe(true);
    expect(validateFps(120)).toBe(true);
  });
  it('rejects zero', () => { expect(validateFps(0)).toBe(false); });
  it('rejects negative', () => { expect(validateFps(-1)).toBe(false); });
  it('rejects non-integer', () => { expect(validateFps(29.97)).toBe(false); });
});
