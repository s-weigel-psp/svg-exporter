import { describe, it, expect } from 'vitest';
import { computeOutputDimensions, enforceEvenDimensions } from '../resolution.js';

describe('enforceEvenDimensions', () => {
  it('returns same value when already even', () => {
    expect(enforceEvenDimensions(100, 200)).toEqual({ width: 100, height: 200 });
  });
  // WR-03: round DOWN to match ffmpeg `scale=trunc(iw/2)*2`; rounding up caused
  // a 2px canvas/output mismatch that produced black right-column artifacts.
  it('rounds odd width down to previous even', () => {
    expect(enforceEvenDimensions(101, 200)).toEqual({ width: 100, height: 200 });
  });
  it('rounds odd height down to previous even', () => {
    expect(enforceEvenDimensions(100, 201)).toEqual({ width: 100, height: 200 });
  });
  it('rounds both odd dims down', () => {
    expect(enforceEvenDimensions(501, 333)).toEqual({ width: 500, height: 332 });
  });
  it('clamps sub-2 inputs to 2 to avoid zero-sized canvas', () => {
    expect(enforceEvenDimensions(1, 1)).toEqual({ width: 2, height: 2 });
  });
});

describe('computeOutputDimensions', () => {
  const vb = { width: 1920, height: 1080 };
  it('native preset returns even-enforced source dims', () => {
    expect(computeOutputDimensions(vb, null, 'native')).toEqual({ width: 1920, height: 1080 });
  });
  it('720p preset preserves 16:9 aspect ratio', () => {
    const result = computeOutputDimensions(vb, null, '720p');
    expect(result.height).toBe(720);
    expect(result.width).toBe(1280);
  });
  it('1080p preset preserves aspect ratio', () => {
    const result = computeOutputDimensions(vb, null, '1080p');
    expect(result.height).toBe(1080);
    expect(result.width).toBe(1920);
  });
  it('4k preset preserves aspect ratio', () => {
    const result = computeOutputDimensions(vb, null, '4k');
    expect(result.height).toBe(2160);
    expect(result.width).toBe(3840);
  });
  it('falls back to intrinsicSize when viewBox is null', () => {
    expect(computeOutputDimensions(null, { width: 800, height: 600 }, 'native'))
      .toEqual({ width: 800, height: 600 });
  });
  it('uses 800x600 default when both viewBox and intrinsicSize are null', () => {
    const r = computeOutputDimensions(null, null, 'native');
    expect(r.width).toBe(800);
    expect(r.height).toBe(600);
  });
});
