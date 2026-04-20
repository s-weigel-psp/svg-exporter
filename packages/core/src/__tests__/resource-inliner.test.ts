// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { inlineResources } from '../resource-inliner.js';

function makeSvg(innerHTML: string, extraNs = ''): SVGSVGElement {
  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${extraNs}>${innerHTML}</svg>`,
    'image/svg+xml',
  );
  return doc.documentElement as unknown as SVGSVGElement;
}

describe('inlineResources', () => {
  it('RAST-02: returns empty warnings array for SVG with only data: URIs in <image>', async () => {
    const svg = makeSvg(`<image href="data:image/png;base64,abc123"/>`);
    const result = await inlineResources(svg);
    expect(result.warnings).toHaveLength(0);
    expect(result.svgEl).toBe(svg);
  });

  it('RAST-02: emits warning for cross-origin <image href> and removes the href', async () => {
    const svg = makeSvg(`<image href="https://example.com/logo.png"/>`);
    const result = await inlineResources(svg);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]!.element).toBe('image');
    expect(result.warnings[0]!.href).toContain('example.com');
    // The href attribute should be removed
    const img = svg.querySelector('image');
    expect(img?.getAttribute('href')).toBeFalsy();
  });

  it('RAST-02: emits warning for external <use xlink:href> with path component', async () => {
    const svg = makeSvg(`<use xlink:href="external.svg#icon"/>`);
    const result = await inlineResources(svg);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]!.element).toBe('use');
    expect(result.warnings[0]!.href).toContain('external.svg');
  });

  it('RAST-02: emits warning for @font-face with external src URL', async () => {
    const svg = makeSvg(`<style>@font-face { font-family: "Test"; src: url(https://fonts.example.com/test.woff2); }</style>`);
    const result = await inlineResources(svg);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]!.element).toBe('font-face');
    expect(result.warnings[0]!.href).toContain('fonts.example.com');
  });

  it('mutates svgEl in-place and returns the same element reference', async () => {
    const svg = makeSvg(`<image href="data:image/png;base64,abc123"/>`);
    const result = await inlineResources(svg);
    expect(result.svgEl).toBe(svg);
  });

  it('passes through data: URIs without warnings', async () => {
    const svg = makeSvg(`<image href="data:image/svg+xml;base64,PHN2Zy8+"/>`);
    const result = await inlineResources(svg);
    expect(result.warnings).toHaveLength(0);
  });

  it('handles <use href> (non-xlink) with path component', async () => {
    const svg = makeSvg(`<use href="icons.svg#close"/>`);
    const result = await inlineResources(svg);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]!.element).toBe('use');
  });

  it('does not warn for fragment-only <use> reference', async () => {
    const svg = makeSvg(`<use href="#localIcon"/>`);
    const result = await inlineResources(svg);
    expect(result.warnings).toHaveLength(0);
  });
});
