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
});
