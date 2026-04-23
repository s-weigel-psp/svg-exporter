import type { TokenSet } from './types.js';

/**
 * Apply user color edits to an SVG by injecting / mutating a single
 * `<style data-customizations>` block that is the last child of svgEl.
 *
 * In-place mutation: svgEl is modified. The returned svgEl is the same reference.
 * (Follows the same contract as `inlineResources` in resource-inliner.ts.)
 *
 * Behavior per CONTEXT.md D-04/D-05/D-06:
 *  - CSS var overrides: `:root, svg { --var: #new; }` (no !important needed — cascade wins)
 *  - Named-class overrides: `.name { attr: #new !important; }` (beats SMIL)
 *  - Inline-attr overrides: `{positional selector} { attr: #new !important; }` (beats SMIL)
 *  - Style-literal overrides: `{selector} { attr: #new !important; }`
 *
 * When `edits` is empty (all edits cleared — PERS-04 reset), the block is removed
 * entirely so the cascade returns to the author's original rules.
 *
 * Idempotent: calling with the same edits produces identical markup.
 *
 * @param svgEl — mounted SVG element
 * @param tokens — TokenSet from extractTokens (used to resolve source.kind for each id)
 * @param edits — Record<tokenId, hex>; empty object = remove customizations block
 */
export function applyCustomizations(
  svgEl: SVGSVGElement,
  tokens: TokenSet,
  edits: Record<string, string>,
): void {
  throw new Error('applyCustomizations: not implemented — Wave 2 task 02');
}
