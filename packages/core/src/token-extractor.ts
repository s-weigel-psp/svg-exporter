import type { TokenSet } from './types.js';

/**
 * Extract editable color tokens from a parsed SVGSVGElement.
 *
 * Default-tier: CSS custom properties + named classes with literal fill/stroke.
 * Advanced-tier: inline fill/stroke attrs + literal style-rule colors not tied to a class.
 *
 * Dedupe rule (COLOR-04): classes consuming a var (e.g. `.brand { fill: var(--brand) }`)
 * are dropped — only the var appears.
 *
 * Preconditions: svgEl must be mounted in document (CSSOM requires mounted stylesheets
 * for `<style>.sheet.cssRules` access — caller: useSvgLoader mounts before calling).
 *
 * Pure function — does not mutate svgEl.
 *
 * See .planning/phases/03-platform-adapter-color-customization-persistence/03-RESEARCH.md Pattern 1 for the full algorithm.
 */
export function extractTokens(svgEl: SVGSVGElement): TokenSet {
  throw new Error('extractTokens: not implemented — Wave 2 task 02');
}
