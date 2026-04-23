// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import {
  parseSimpleBeginTime,
  serializeAtTime,
} from '../recording-controller.js';

describe('parseSimpleBeginTime', () => {
  it('returns 0 for null', () => {
    expect(parseSimpleBeginTime(null)).toBe(0);
  });

  it('returns 0 for empty string', () => {
    expect(parseSimpleBeginTime('')).toBe(0);
  });

  it('returns 0 for "0"', () => {
    expect(parseSimpleBeginTime('0')).toBe(0);
  });

  it('returns 1 for "1s"', () => {
    expect(parseSimpleBeginTime('1s')).toBe(1);
  });

  it('returns 0.5 for "500ms"', () => {
    expect(parseSimpleBeginTime('500ms')).toBe(0.5);
  });

  it('returns 1.5 for "1.5" (no unit = seconds)', () => {
    expect(parseSimpleBeginTime('1.5')).toBe(1.5);
  });

  it('returns 1.5 for "1.5s"', () => {
    expect(parseSimpleBeginTime('1.5s')).toBe(1.5);
  });

  it('returns null for "click" (event-based)', () => {
    expect(parseSimpleBeginTime('click')).toBeNull();
  });

  it('returns null for "indefinite"', () => {
    expect(parseSimpleBeginTime('indefinite')).toBeNull();
  });

  it('returns null for syncbase value "otherAnim.end"', () => {
    expect(parseSimpleBeginTime('otherAnim.end')).toBeNull();
  });
});

// Helper: build a minimal SVGSVGElement with one animate child
function makeSvgWithAnimate(beginAttr: string): SVGSVGElement {
  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg">
    <circle cx="50" cy="50" r="20">
      <animate attributeName="r" begin="${beginAttr}" dur="2s"
               from="20" to="40" repeatCount="indefinite"/>
    </circle>
  </svg>`;
  const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
  return doc.documentElement as unknown as SVGSVGElement;
}

describe('serializeAtTime', () => {
  it('shifts begin="0" by -frameTime (t=0.5 → begin="-0.5s")', () => {
    const svgEl = makeSvgWithAnimate('0');
    const result = serializeAtTime(svgEl, 0.5);
    expect(result).toContain('begin="-0.5s"');
  });

  it('shifts begin="1s" by -frameTime (t=0.5 → begin="0.5s")', () => {
    const svgEl = makeSvgWithAnimate('1s');
    const result = serializeAtTime(svgEl, 0.5);
    expect(result).toContain('begin="0.5s"');
  });

  it('leaves begin="click" unchanged (event-based fallback)', () => {
    const svgEl = makeSvgWithAnimate('click');
    const result = serializeAtTime(svgEl, 0.5);
    expect(result).toContain('begin="click"');
  });

  it('strips <script> elements from the serialized output', () => {
    const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg">
      <script>alert("xss")</script>
      <circle cx="50" cy="50" r="20"/>
    </svg>`;
    const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
    const svgEl = doc.documentElement as unknown as SVGSVGElement;
    const result = serializeAtTime(svgEl, 0);
    expect(result).not.toContain('<script');
  });
});
