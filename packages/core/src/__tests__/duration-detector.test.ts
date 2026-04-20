// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { detectDuration, parseDuration } from '../duration-detector.js';

function makeSvg(innerHTML: string): SVGSVGElement {
  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${innerHTML}</svg>`,
    'image/svg+xml',
  );
  return doc.documentElement as unknown as SVGSVGElement;
}

describe('parseDuration', () => {
  it('parses "2s" → 2', () => {
    expect(parseDuration('2s')).toBe(2);
  });

  it('parses "500ms" → 0.5', () => {
    expect(parseDuration('500ms')).toBe(0.5);
  });

  it('parses "1min" → 60', () => {
    expect(parseDuration('1min')).toBe(60);
  });

  it('parses "01:30:00" clock value → 5400', () => {
    expect(parseDuration('01:30:00')).toBe(5400);
  });

  it('returns 0 for empty string', () => {
    expect(parseDuration('')).toBe(0);
  });

  it('returns 0 for unrecognized input', () => {
    expect(parseDuration('indefinite')).toBe(0);
    expect(parseDuration('none')).toBe(0);
  });
});

describe('detectDuration', () => {
  it('DUR-01: returns lcm=12s for compound SVG with 2s+3s+4s indefinite animations', () => {
    const svg = makeSvg(`
      <circle>
        <animate attributeName="opacity" dur="2s" repeatCount="indefinite"/>
      </circle>
      <circle>
        <animate attributeName="opacity" dur="3s" repeatCount="indefinite"/>
      </circle>
      <circle>
        <animate attributeName="opacity" dur="4s" repeatCount="indefinite"/>
      </circle>
    `);
    const result = detectDuration(svg);
    expect(result.duration).toBe(12);
    expect(result.method).toBe('lcm');
    expect(result.warnings).toHaveLength(0);
  });

  it('DUR-02: returns longest dur+begin for finite animations (no indefinite repeats)', () => {
    const svg = makeSvg(`
      <circle>
        <animate attributeName="opacity" dur="5s" begin="2s"/>
      </circle>
    `);
    const result = detectDuration(svg);
    expect(result.duration).toBe(7);
    expect(result.method).toBe('fallback');
  });

  it('DUR-03: falls back to longest dur+begin when LCM exceeds maxSeconds cap', () => {
    // 7s and 11s are coprime — LCM = 77s > 10s cap
    const svg = makeSvg(`
      <circle>
        <animate attributeName="opacity" dur="7s" repeatCount="indefinite"/>
      </circle>
      <circle>
        <animate attributeName="opacity" dur="11s" repeatCount="indefinite"/>
      </circle>
    `);
    const result = detectDuration(svg, { maxSeconds: 10 });
    expect(result.method).toBe('fallback');
  });

  it('returns method="lcm" for LCM path and method="fallback" for fallback path', () => {
    const lcmSvg = makeSvg(`
      <circle>
        <animate attributeName="opacity" dur="2s" repeatCount="indefinite"/>
      </circle>
    `);
    expect(detectDuration(lcmSvg).method).toBe('lcm');

    const fallbackSvg = makeSvg(`
      <circle>
        <animate attributeName="opacity" dur="5s" begin="0s"/>
      </circle>
    `);
    expect(detectDuration(fallbackSvg).method).toBe('fallback');
  });

  it('returns warnings array with message when fallback used due to LCM cap', () => {
    const svg = makeSvg(`
      <circle>
        <animate attributeName="opacity" dur="7s" repeatCount="indefinite"/>
      </circle>
      <circle>
        <animate attributeName="opacity" dur="11s" repeatCount="indefinite"/>
      </circle>
    `);
    const result = detectDuration(svg, { maxSeconds: 10 });
    expect(result.method).toBe('fallback');
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('returns duration=5 as final fallback when no animations detected', () => {
    const svg = makeSvg(`<circle cx="50" cy="50" r="30"/>`);
    const result = detectDuration(svg);
    expect(result.duration).toBe(5);
    expect(result.method).toBe('fallback');
  });
});
