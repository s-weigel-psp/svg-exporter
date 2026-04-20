import DOMPurify from 'dompurify';

export type ParsedSvg =
  | {
      ok: true;
      svgEl: SVGSVGElement;
      viewBox: { x: number; y: number; width: number; height: number } | null;
      intrinsicSize: { width: number; height: number } | null;
    }
  | { ok: false; error: string };

/**
 * Parse and sanitize SVG markup.
 *
 * Security: DOMPurify strips <script> tags, on* event attributes, and other
 * XSS vectors before any DOM element is returned (T-02-01, T-02-02).
 *
 * Returns { ok: false, error } if the markup cannot be parsed or the root
 * element is not <svg>.
 */
export function parseSvg(markup: string): ParsedSvg {
  // 1. Pre-check: parse raw markup first to detect XML parse errors before DOMPurify heals them.
  //    DOMPurify is lenient and fixes malformed XML; we want to reject truly invalid SVG files.
  const rawParser = new DOMParser();
  const rawDoc = rawParser.parseFromString(markup, 'image/svg+xml');
  const rawParseError = rawDoc.querySelector('parsererror');
  if (rawParseError) {
    return { ok: false, error: 'SVG markup could not be parsed. Check for syntax errors.' };
  }

  // 2. Sanitize — strip <script>, on* attributes, etc. (T-02-01, T-02-02)
  const clean = DOMPurify.sanitize(markup, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['use'],
    FORBID_TAGS: ['script'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick'],
  });

  // 3. Parse sanitized markup
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, 'image/svg+xml');

  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    return { ok: false, error: 'SVG markup could not be parsed. Check for syntax errors.' };
  }

  const root = doc.documentElement;
  if (root.tagName.toLowerCase() !== 'svg') {
    return { ok: false, error: 'Not a valid SVG file — root element is not <svg>.' };
  }

  const svgEl = root as unknown as SVGSVGElement;

  // 3. Extract viewBox
  let vb: { x: number; y: number; width: number; height: number } | null = null;
  const vbAttr = svgEl.getAttribute('viewBox');
  if (vbAttr) {
    const parts = vbAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every(n => !Number.isNaN(n))) {
      vb = { x: parts[0]!, y: parts[1]!, width: parts[2]!, height: parts[3]! };
    }
  }

  // 4. Extract intrinsic size
  const wAttr = svgEl.getAttribute('width');
  const hAttr = svgEl.getAttribute('height');
  const intrinsicSize =
    wAttr && hAttr ? { width: parseFloat(wAttr), height: parseFloat(hAttr) } : null;

  return { ok: true, svgEl, viewBox: vb, intrinsicSize };
}
