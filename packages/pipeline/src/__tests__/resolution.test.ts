import { describe, it, expect } from 'vitest';
import { computeOutputDimensions, enforceEvenDimensions } from '../resolution.js';

describe('enforceEvenDimensions', () => {
  it('returns same value when already even', () => {
    expect(enforceEvenDimensions(100, 200)).toEqual({ width: 100, height: 200 });
  });
  it('rounds odd width up to next even', () => {
    expect(enforceEvenDimensions(101, 200)).toEqual({ width: 102, height: 200 });
  });
  it('rounds odd height up to next even', () => {
    expect(enforceEvenDimensions(100, 201)).toEqual({ width: 100, height: 202 });
  });
  it('rounds both odd dims up', () => {
    expect(enforceEvenDimensions(501, 333)).toEqual({ width: 502, height: 334 });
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
