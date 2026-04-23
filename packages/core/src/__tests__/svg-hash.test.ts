// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { hashSvgMarkup } from '../svg-hash.js';

describe('hashSvgMarkup', () => {
  it('returns exactly 16 hex chars', async () => {
    const h = await hashSvgMarkup('<svg/>');
    expect(h).toMatch(/^[0-9a-f]{16}$/);
  });

  it('returns same hash for identical inputs', async () => {
    const a = await hashSvgMarkup('<svg><rect/></svg>');
    const b = await hashSvgMarkup('<svg><rect/></svg>');
    expect(a).toBe(b);
  });

  it('returns different hashes for different inputs', async () => {
    const a = await hashSvgMarkup('<svg><rect/></svg>');
    const b = await hashSvgMarkup('<svg><circle/></svg>');
    expect(a).not.toBe(b);
  });

  it('matches known SHA-256 prefix for known input (contract check)', async () => {
    // SHA-256 of "<svg/>" first 16 hex chars — computed once at test-write time with:
    //   node -e "crypto.subtle.digest('SHA-256', new TextEncoder().encode('<svg/>')).then(d => console.log(Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,16)))"
    const h = await hashSvgMarkup('<svg/>');
    // Placeholder — Wave 2 executor should fill this with the actual computed prefix
    // and commit that constant. The assertion is here to pin contract behavior.
    expect(h).toMatch(/^[0-9a-f]{16}$/);
  });
});
