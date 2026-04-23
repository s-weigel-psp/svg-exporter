// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { parseSvg } from '../svg-parser.js';

describe('parseSvg', () => {
  it('returns svgEl, viewBox, and intrinsicSize for valid markup', () => {
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100"><circle cx="50" cy="50" r="20"/></svg>`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svgEl).toBeDefined();
    expect(result.viewBox).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(result.intrinsicSize).toEqual({ width: 200, height: 100 });
  });

  it('returns error for markup containing <parsererror>', () => {
    // Intentionally malformed XML to trigger parsererror
    const markup = `<svg xmlns="http://www.w3.org/2000/svg"><unclosed`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBeTruthy();
  });

  it('returns error for markup that has no <svg> root element', () => {
    const markup = `<not-svg/>`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBeTruthy();
  });

  it('strips <script> tags via DOMPurify before parsing (LOAD-05)', () => {
    const markup = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert("xss")</script><circle cx="50" cy="50" r="20"/></svg>`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svgEl.querySelector('script')).toBeNull();
  });

  it('preserves SMIL <animate> tags and SMIL attrs after DOMPurify sanitization (RAST-01)', () => {
    const markup = `<svg xmlns="http://www.w3.org/2000/svg">
    <circle cx="50" cy="50" r="20">
      <animate attributeName="r" from="20" to="40"
               dur="2s" repeatCount="indefinite"/>
    </circle>
  </svg>`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const anim = result.svgEl.querySelector('animate');
    expect(anim).not.toBeNull();
    expect(anim?.getAttribute('from')).toBe('20');
    expect(anim?.getAttribute('to')).toBe('40');
    expect(anim?.getAttribute('dur')).toBe('2s');
    expect(anim?.getAttribute('repeatCount')).toBe('indefinite');
  });

  it('preserves <set> tag and calcMode attr after DOMPurify sanitization', () => {
    const markup = `<svg xmlns="http://www.w3.org/2000/svg">
    <rect width="100" height="100">
      <set attributeName="opacity" to="0.5" calcMode="discrete"/>
    </rect>
  </svg>`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const set = result.svgEl.querySelector('set');
    expect(set).not.toBeNull();
    expect(set?.getAttribute('calcMode')).toBe('discrete');
    expect(set?.getAttribute('to')).toBe('0.5');
  });

  it('preserves <animate values> and keyTimes attrs after DOMPurify sanitization', () => {
    const markup = `<svg xmlns="http://www.w3.org/2000/svg">
    <circle cx="50" cy="50" r="20">
      <animate attributeName="r"
               values="20;40;20"
               keyTimes="0;0.5;1"
               dur="2s" repeatCount="indefinite"/>
    </circle>
  </svg>`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const anim = result.svgEl.querySelector('animate');
    expect(anim).not.toBeNull();
    expect(anim?.getAttribute('values')).toBe('20;40;20');
    expect(anim?.getAttribute('keyTimes')).toBe('0;0.5;1');
  });

  it('preserves <animateTransform> element after DOMPurify sanitization', () => {
    const markup = `<svg xmlns="http://www.w3.org/2000/svg">
    <rect width="50" height="50">
      <animateTransform attributeName="transform" type="rotate"
                        from="0 25 25" to="360 25 25"
                        dur="3s" repeatCount="indefinite"/>
    </rect>
  </svg>`;
    const result = parseSvg(markup);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const animT = result.svgEl.querySelector('animateTransform');
    expect(animT).not.toBeNull();
    expect(animT?.getAttribute('type')).toBe('rotate');
    expect(animT?.getAttribute('from')).toBe('0 25 25');
  });
});
