// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { normalizeSvgMarkup } from '../svg-normalize.js';

function parseSvg(markup: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  return doc.documentElement as unknown as SVGSVGElement;
}

describe('normalizeSvgMarkup', () => {
  it('produces identical output for whitespace-different inputs', () => {
    const a = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect x="1"/></svg>`);
    const b = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg">\n  <rect  x="1"/>\n</svg>`);
    expect(normalizeSvgMarkup(a)).toBe(normalizeSvgMarkup(b));
  });

  it('produces identical output for attribute-order-different inputs', () => {
    const a = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect x="1" y="2"/></svg>`);
    const b = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect y="2" x="1"/></svg>`);
    expect(normalizeSvgMarkup(a)).toBe(normalizeSvgMarkup(b));
  });

  it('strips comments', () => {
    const a = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg"><!-- a --><rect/></svg>`);
    expect(normalizeSvgMarkup(a)).not.toMatch(/<!--/);
  });

  it('strips data-customizations style blocks so hash is edit-invariant', () => {
    const a = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg"><style data-customizations="">:root{--x:#000;}</style><rect/></svg>`);
    const b = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>`);
    expect(normalizeSvgMarkup(a)).toBe(normalizeSvgMarkup(b));
  });

  it('produces deterministic output for the same input', () => {
    const a = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect fill="red" x="1"/></svg>`);
    expect(normalizeSvgMarkup(a)).toBe(normalizeSvgMarkup(a));
  });
});
