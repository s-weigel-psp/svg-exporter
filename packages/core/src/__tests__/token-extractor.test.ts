// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { extractTokens } from '../token-extractor.js';

function makeMountedSvg(innerHTML: string): SVGSVGElement {
  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${innerHTML}</svg>`,
    'image/svg+xml',
  );
  const svg = doc.documentElement as unknown as SVGSVGElement;
  document.body.appendChild(svg);
  return svg;
}

describe('extractTokens — default tier', () => {
  it('extracts CSS custom properties as css-var tokens', () => {
    const svg = makeMountedSvg(`
      <style>:root { --brand: #ff6b00; --accent: #0ea5e9; }</style>
      <rect />
    `);
    const tokens = extractTokens(svg);
    expect(tokens.default).toHaveLength(2);
    const brand = tokens.default.find(t => t.source.kind === 'css-var' && t.source.varName === '--brand');
    expect(brand?.originalValue.toLowerCase()).toBe('#ff6b00');
    expect(brand?.tier).toBe('default');
    expect(brand?.id).toBe('var:--brand');
  });

  it('extracts named classes with literal fill as named-class tokens', () => {
    const svg = makeMountedSvg(`<style>.heading { fill: #ffffff; }</style><path class="heading"/>`);
    const tokens = extractTokens(svg);
    const heading = tokens.default.find(t => t.source.kind === 'named-class');
    expect(heading?.label).toBe('heading');
    expect(heading?.originalValue.toLowerCase()).toBe('#ffffff');
  });

  it('drops classes consuming a var (COLOR-04)', () => {
    const svg = makeMountedSvg(`
      <style>:root{--brand:#ff0000;} .brand{fill:var(--brand);}</style>
    `);
    const tokens = extractTokens(svg);
    expect(tokens.default.some(t => t.source.kind === 'named-class' && (t.source as { className?: string }).className === 'brand')).toBe(false);
    expect(tokens.default.some(t => t.source.kind === 'css-var' && (t.source as { varName?: string }).varName === '--brand')).toBe(true);
  });
});

describe('extractTokens — advanced tier', () => {
  it('extracts inline fill attrs as inline-attr tokens in the advanced set', () => {
    const svg = makeMountedSvg(`<path fill="#333"/><circle fill="#888"/>`);
    const tokens = extractTokens(svg);
    expect(tokens.default).toHaveLength(0);
    expect(tokens.advanced.length).toBeGreaterThanOrEqual(2);
    expect(tokens.advanced.every(t => t.tier === 'advanced')).toBe(true);
    expect(tokens.advanced.every(t => t.source.kind === 'inline-attr')).toBe(true);
  });

  it('generates deterministic structural-path ids across repeated loads', () => {
    const markup = `<path fill="#333"/><g><path fill="#aaa"/></g>`;
    const set1 = extractTokens(makeMountedSvg(markup));
    const set2 = extractTokens(makeMountedSvg(markup));
    expect(set1.advanced.map(t => t.id)).toEqual(set2.advanced.map(t => t.id));
  });

  it('skips fill="none", fill="currentColor"', () => {
    const svg = makeMountedSvg(`<path fill="none"/><path fill="currentColor"/><path fill="#123456"/>`);
    const tokens = extractTokens(svg);
    expect(tokens.advanced).toHaveLength(1);
    expect(tokens.advanced[0]!.originalValue.toLowerCase()).toBe('#123456');
  });

  it('extracts literal hex in non-class non-var <style> rules as style-literal tokens', () => {
    const svg = makeMountedSvg(`<style>#header path { fill: #abc; }</style>`);
    const tokens = extractTokens(svg);
    expect(tokens.advanced.some(t => t.source.kind === 'style-literal')).toBe(true);
  });
});
