// @vitest-environment node
import { describe, it, expect } from 'vitest';

// Stubs — RED until Plan 02 implements duration-detector
// import { detectDuration, parseDuration } from '../duration-detector.js';

describe('detectDuration', () => {
  it.todo('DUR-01: returns lcm=12s for compound SVG with 2s+3s+4s indefinite animations');
  it.todo('DUR-02: returns longest dur+begin for finite animations (no indefinite repeats)');
  it.todo('DUR-03: falls back to longest dur+begin when LCM exceeds 60s cap');
  it.todo('DUR-03: falls back when LCM computation exceeds 100ms time budget');
  it.todo('returns method="lcm" for LCM path and method="fallback" for fallback path');
  it.todo('returns warnings array with message when fallback used');
  it.todo('returns duration=5 as final fallback when no animations detected');
});

describe('parseDuration', () => {
  it.todo('parses "2s" → 2');
  it.todo('parses "500ms" → 0.5');
  it.todo('parses "1min" → 60');
  it.todo('parses "01:30:00" clock value → 5400');
  it.todo('returns 0 for unrecognized or empty input');
});
