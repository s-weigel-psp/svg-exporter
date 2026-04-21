import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getCoreBasePath } from '../core-loader.js';

describe('getCoreBasePath', () => {
  beforeEach(() => {
    // Reset crossOriginIsolated mock between tests
    vi.stubGlobal('crossOriginIsolated', false);
  });

  it('returns /ffmpeg when crossOriginIsolated is false', () => {
    vi.stubGlobal('crossOriginIsolated', false);
    expect(getCoreBasePath()).toBe('/ffmpeg');
  });

  it('returns /ffmpeg-mt when crossOriginIsolated is true', () => {
    vi.stubGlobal('crossOriginIsolated', true);
    expect(getCoreBasePath()).toBe('/ffmpeg-mt');
  });
});
