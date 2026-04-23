// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { applyCustomizations } from '../customization-applier.js';
import type { TokenSet } from '../types.js';

function makeMountedSvg(innerHTML: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${innerHTML}</svg>`,
    'image/svg+xml',
  );
  const svg = doc.documentElement as unknown as SVGSVGElement;
  document.body.appendChild(svg);
  return svg;
}

const EMPTY: TokenSet = { default: [], advanced: [] };

describe('applyCustomizations', () => {
  it('is a no-op when there are no edits and no existing customizations block', () => {
    const svg = makeMountedSvg(`<rect/>`);
    applyCustomizations(svg, EMPTY, {});
    expect(svg.querySelector('style[data-customizations]')).toBeNull();
  });

  it('injects a <style data-customizations> block when edits exist', () => {
    const svg = makeMountedSvg(`<style>:root{--brand:#f00;}</style><rect/>`);
    const tokens: TokenSet = {
      default: [{
        id: 'var:--brand', label: '--brand', kind: 'css-var', tier: 'default',
        originalValue: '#ff0000', source: { kind: 'css-var', varName: '--brand' },
      }],
      advanced: [],
    };
    applyCustomizations(svg, tokens, { 'var:--brand': '#00ff00' });
    const styleEl = svg.querySelector('style[data-customizations]');
    expect(styleEl).not.toBeNull();
    expect(styleEl!.textContent).toContain('--brand');
    expect(styleEl!.textContent).toContain('#00ff00');
  });

  it('removes the block entirely when edits is empty (reset)', () => {
    const svg = makeMountedSvg(`<rect/>`);
    const tokens: TokenSet = {
      default: [{
        id: 'var:--brand', label: '--brand', kind: 'css-var', tier: 'default',
        originalValue: '#ff0000', source: { kind: 'css-var', varName: '--brand' },
      }],
      advanced: [],
    };
    applyCustomizations(svg, tokens, { 'var:--brand': '#00ff00' });
    expect(svg.querySelector('style[data-customizations]')).not.toBeNull();
    applyCustomizations(svg, tokens, {});
    expect(svg.querySelector('style[data-customizations]')).toBeNull();
  });

  it('uses !important for named-class overrides (beats SMIL)', () => {
    const svg = makeMountedSvg(`<style>.hd{fill:#f00;}</style><rect class="hd"/>`);
    const tokens: TokenSet = {
      default: [{
        id: 'class:hd:fill', label: 'hd', kind: 'named-class', tier: 'default',
        originalValue: '#ff0000', source: { kind: 'named-class', className: 'hd', attr: 'fill' },
      }],
      advanced: [],
    };
    applyCustomizations(svg, tokens, { 'class:hd:fill': '#00ff00' });
    const css = svg.querySelector('style[data-customizations]')!.textContent!;
    expect(css).toMatch(/\.hd\s*\{[^}]*!important/);
  });

  it('is idempotent — calling twice with the same edits produces identical textContent', () => {
    const svg = makeMountedSvg(`<rect/>`);
    const tokens: TokenSet = {
      default: [{
        id: 'var:--x', label: '--x', kind: 'css-var', tier: 'default',
        originalValue: '#000', source: { kind: 'css-var', varName: '--x' },
      }],
      advanced: [],
    };
    applyCustomizations(svg, tokens, { 'var:--x': '#abc' });
    const a = svg.querySelector('style[data-customizations]')!.textContent;
    applyCustomizations(svg, tokens, { 'var:--x': '#abc' });
    const b = svg.querySelector('style[data-customizations]')!.textContent;
    expect(a).toBe(b);
    expect(svg.querySelectorAll('style[data-customizations]')).toHaveLength(1);
  });
});
