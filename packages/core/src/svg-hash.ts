/**
 * Compute the first 16 hex chars of the SHA-256 of a normalized SVG markup string.
 *
 * Uses `crypto.subtle.digest('SHA-256', ...)` — available in browser, Web Worker,
 * and Node 20+ via `globalThis.crypto.subtle`. No polyfill needed.
 *
 * 64 bits of collision resistance is safe for any realistic user library
 * (birthday bound ~2e-11 at 10k entries).
 */
export async function hashSvgMarkup(normalized: string): Promise<string> {
  throw new Error('hashSvgMarkup: not implemented — Wave 2 task 02');
}
