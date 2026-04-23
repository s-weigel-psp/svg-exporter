import type { TokenSet, Token } from './types.js';

/**
 * Extract editable color tokens from a parsed SVGSVGElement.
 *
 * Default-tier: CSS custom properties + named classes with literal fill/stroke.
 * Advanced-tier: inline fill/stroke attrs + literal style-rule colors not tied to a class.
 *
 * Dedupe rule (COLOR-04): classes consuming a var (e.g. `.brand { fill: var(--brand) }`)
 * are dropped — only the var appears.
 *
 * Preconditions: svgEl MUST be mounted in a document before calling. CSSOM requires a
 * mounted HTML document to parse stylesheets. jsdom does not expose `.sheet` on
 * SVG `<style>` elements parsed via `image/svg+xml`; this implementation uses a proxy
 * HTML `<style>` element mounted in `document.head` to read CSSOM, then removes it.
 *
 * Pure function — does not mutate svgEl.
 *
 * See .planning/phases/03-platform-adapter-color-customization-persistence/03-RESEARCH.md
 * Pattern 1 for the full algorithm.
 */
export function extractTokens(svgEl: SVGSVGElement): TokenSet {
  const defaults: Token[] = [];
  const advanced: Token[] = [];

  // Pass 1: walk <style> blocks, collect CSS vars + named-class color rules + literal rules
  const styleBlocks = Array.from(svgEl.querySelectorAll('style'));
  const cssVarMap = new Map<string, string>(); // varName → normalized color
  const classColorMap = new Map<
    string,
    { attr: 'fill' | 'stroke'; color: string; consumesVar: boolean }
  >();
  const literalRules: Array<{
    selector: string;
    attr: 'fill' | 'stroke';
    color: string;
  }> = [];

  for (const style of styleBlocks) {
    // jsdom does not expose `.sheet` on SVG <style> elements parsed from image/svg+xml.
    // Work around by mounting a proxy HTML <style> in document.head, reading its CSSOM,
    // then immediately removing it. This keeps us on browser CSSOM — no hand-rolled parser.
    const sheet = getCssomSheet(style, svgEl.ownerDocument);
    if (!sheet) continue;

    for (const rule of Array.from(sheet.cssRules)) {
      if (!(rule instanceof CSSStyleRule)) continue;
      const sel = rule.selectorText;

      // Pass 1a: CSS custom properties on any selector (typically :root or svg)
      for (const prop of Array.from(rule.style)) {
        if (prop.startsWith('--')) {
          const val = rule.style.getPropertyValue(prop).trim();
          if (isColorValue(val)) {
            cssVarMap.set(prop, normalizeColor(val));
          }
        }
      }

      // Pass 1b: class selectors with literal fill/stroke (or var-consuming classes)
      const classMatch = /^\.([a-zA-Z_][\w-]*)$/.exec(sel);
      if (classMatch) {
        const className = classMatch[1]!;
        for (const attr of ['fill', 'stroke'] as const) {
          const val = rule.style.getPropertyValue(attr).trim();
          if (!val) continue;
          const consumesVar = /var\(/i.test(val);
          if (consumesVar) {
            classColorMap.set(className, { attr, color: '', consumesVar: true });
          } else if (isColorValue(val)) {
            if (!classColorMap.has(className)) {
              classColorMap.set(className, {
                attr,
                color: normalizeColor(val),
                consumesVar: false,
              });
            }
          }
        }
      } else {
        // Non-class, non-var literal — candidate for advanced style-literal
        for (const attr of ['fill', 'stroke'] as const) {
          const val = rule.style.getPropertyValue(attr).trim();
          if (val && !/var\(/i.test(val) && isColorValue(val)) {
            literalRules.push({ selector: sel, attr, color: normalizeColor(val) });
          }
        }
      }
    }
  }

  // Build default-tier tokens — CSS vars first (D-02 order), then named classes
  for (const [varName, color] of cssVarMap) {
    defaults.push({
      id: `var:${varName}`,
      label: varName,
      kind: 'css-var',
      tier: 'default',
      originalValue: color,
      source: { kind: 'css-var', varName },
    });
  }

  for (const [className, info] of classColorMap) {
    if (info.consumesVar) continue; // COLOR-04: skip var-consuming classes
    defaults.push({
      id: `class:${className}:${info.attr}`,
      label: className,
      kind: 'named-class',
      tier: 'default',
      originalValue: info.color,
      source: { kind: 'named-class', className, attr: info.attr },
    });
  }

  // Pass 2: advanced tier — inline fill/stroke attrs via ordinal walk (D-03)
  // Uses document-order walk via querySelectorAll; ordinal is global across all descendants.
  const allEls = Array.from(svgEl.querySelectorAll('*'));
  let ordinal = 0;
  for (const el of allEls) {
    ordinal++;
    for (const attr of ['fill', 'stroke'] as const) {
      const val = el.getAttribute(attr);
      if (!val || val === 'none' || val === 'currentColor' || !isColorValue(val)) continue;
      const nearestId = findNearestGroupId(el);
      const tag = el.tagName.toLowerCase();
      const path = nearestId
        ? `${nearestId}-${tag}-${ordinal}-${attr}`
        : `${tag}-${ordinal}-${attr}`;
      advanced.push({
        id: `inline:${path}`,
        label: path,
        kind: 'inline-attr',
        tier: 'advanced',
        originalValue: normalizeColor(val),
        source: {
          kind: 'inline-attr',
          selector: buildPositionalSelector(el, svgEl),
          attr,
        },
      });
    }
  }

  // Pass 3: advanced tier — literal-rule style-literals (non-class, non-var)
  for (const rule of literalRules) {
    advanced.push({
      id: `literal:${rule.selector}:${rule.attr}`,
      label: `${rule.selector} [${rule.attr}]`,
      kind: 'style-literal',
      tier: 'advanced',
      originalValue: rule.color,
      source: { kind: 'style-literal', selector: rule.selector, attr: rule.attr },
    });
  }

  return { default: defaults, advanced };
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/**
 * Return a CSSStyleSheet for the given SVG <style> element.
 *
 * jsdom does not attach `.sheet` to SVG <style> elements parsed from image/svg+xml.
 * Solution: create a temporary HTML <style> element in document.head, copy the CSS text,
 * read the CSSOM sheet, then remove the element. This uses the browser's real CSS parser
 * (no hand-rolled parsing) and is a standard jsdom compatibility shim.
 */
function getCssomSheet(
  style: Element,
  ownerDoc: Document,
): CSSStyleSheet | null {
  // Fast path: if the native sheet is available (browser environment), use it
  const nativeSheet = (style as HTMLStyleElement).sheet;
  if (nativeSheet) return nativeSheet;

  // Fallback: mount a proxy HTML <style> in <head> to activate CSSOM
  const text = style.textContent;
  if (!text) return null;

  // Use the ownerDoc's head if it exists, otherwise use the global document.head
  const targetDoc: Document =
    typeof document !== 'undefined' ? document : ownerDoc;
  const head = targetDoc.head ?? targetDoc.documentElement;
  if (!head) return null;

  const proxy = targetDoc.createElement('style');
  proxy.textContent = text;
  head.appendChild(proxy);
  const sheet = proxy.sheet ?? null;
  head.removeChild(proxy);
  return sheet;
}

/** Known CSS color keywords that should be treated as color values. */
const COLOR_KEYWORDS = new Set([
  'red', 'green', 'blue', 'black', 'white', 'yellow', 'cyan', 'magenta',
  'lime', 'orange', 'purple', 'pink', 'gray', 'grey', 'transparent',
]);

/**
 * Returns true if `val` looks like a CSS color.
 * Returns false for 'none', 'currentColor', and empty string.
 */
function isColorValue(val: string): boolean {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  if (v === 'none' || v === 'currentcolor') return false;
  if (/^#[0-9a-f]{3,8}$/.test(v)) return true;
  if (v.startsWith('rgb(') || v.startsWith('rgba(')) return true;
  if (v.startsWith('hsl(') || v.startsWith('hsla(')) return true;
  if (COLOR_KEYWORDS.has(v)) return true;
  return false;
}

/**
 * Normalize a color value for consistent storage.
 *
 * - Hex values (#rrggbb, #rgb, #rrggbbaa): return lowercase.
 * - rgb(r, g, b) values: convert to #rrggbb hex (jsdom returns computed values as rgb()).
 * - All other values (hsl, named, css var): return trimmed verbatim.
 */
function normalizeColor(val: string): string {
  const v = val.trim();

  // Already hex — lowercase
  if (/^#[0-9a-fA-F]{3,8}$/.test(v)) return v.toLowerCase();

  // rgb(r, g, b) → #rrggbb — jsdom converts hex/named colors to rgb() in computed style
  const rgbMatch = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(v);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1]!, 10);
    const g = parseInt(rgbMatch[2]!, 10);
    const b = parseInt(rgbMatch[3]!, 10);
    return `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;
  }

  // rgba(r, g, b, a) → #rrggbb (drop alpha in v1)
  const rgbaMatch = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*[\d.]+\s*\)$/i.exec(v);
  if (rgbaMatch) {
    const r = parseInt(rgbaMatch[1]!, 10);
    const g = parseInt(rgbaMatch[2]!, 10);
    const b = parseInt(rgbaMatch[3]!, 10);
    return `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;
  }

  // All other formats (hsl, css var, named keyword) — return verbatim
  return v;
}

function toHex2(n: number): string {
  return n.toString(16).padStart(2, '0');
}

/**
 * Walk up the parent chain and return the first `<g id="...">` ancestor's id.
 * Returns null if no such ancestor exists (stops at svg root).
 */
function findNearestGroupId(el: Element): string | null {
  let current: Element | null = el.parentElement;
  while (current && current.tagName.toLowerCase() !== 'svg') {
    if (current.tagName.toLowerCase() === 'g' && current.id) {
      return current.id;
    }
    current = current.parentElement;
  }
  return null;
}

/**
 * Build a CSS `tag:nth-of-type(N)` chain from svgRoot to el.
 * Skips the svg root element itself. Prepends `svg ` for higher specificity.
 *
 * Example: `svg g:nth-of-type(2) > path:nth-of-type(3)`
 */
function buildPositionalSelector(el: Element, svgRoot: SVGSVGElement): string {
  const parts: string[] = [];
  let current: Element | null = el;

  while (current && current !== svgRoot) {
    const tag = current.tagName.toLowerCase();
    const parent: Element | null = current.parentElement;
    if (!parent) break;

    // Count siblings of the same tag name before this element (1-based)
    let nth = 1;
    for (const sibling of Array.from<Element>(parent.children)) {
      if (sibling === current) break;
      if (sibling.tagName.toLowerCase() === tag) nth++;
    }

    parts.unshift(`${tag}:nth-of-type(${nth})`);
    current = parent;
  }

  return `svg ${parts.join(' > ')}`;
}
