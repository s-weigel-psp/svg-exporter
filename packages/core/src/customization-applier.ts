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
 * CRITICAL: Uses `svgEl.appendChild(styleEl)` (NOT insertBefore) so our rules are LAST
 * in source order — CSS var declarations win over author's for equal specificity.
 * See RESEARCH.md Pattern 2, line 564 correction.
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
  const css = buildCustomizationsCss(tokens, edits);

  let styleEl = svgEl.querySelector<SVGStyleElement>(`style[${CUSTOMIZATIONS_ATTR}]`);

  if (!css.trim()) {
    styleEl?.remove();
    return;
  }

  if (!styleEl) {
    styleEl = svgEl.ownerDocument.createElementNS(SVG_NS, 'style') as SVGStyleElement;
    styleEl.setAttribute(CUSTOMIZATIONS_ATTR, '');
    svgEl.appendChild(styleEl); // LAST child — wins cascade for equal specificity
  }

  styleEl.textContent = css;
}

// ---------------------------------------------------------------------------
// Private constants + helpers
// ---------------------------------------------------------------------------

const CUSTOMIZATIONS_ATTR = 'data-customizations';
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Build the CSS text for the customizations style block from the token set and
 * the user's current edits map.
 *
 * Section order:
 *  1. CSS custom property overrides — :root, svg scope, no !important
 *  2. Named-class overrides — .className { attr: hex !important; }
 *  3. Inline-attr overrides — positional selector { attr: hex !important; }
 *  4. Style-literal overrides — selector { attr: hex !important; }
 */
function buildCustomizationsCss(tokens: TokenSet, edits: Record<string, string>): string {
  const all = [...tokens.default, ...tokens.advanced];
  const lines: string[] = [];

  // 1. CSS custom property overrides — :root, svg scope, no !important needed
  const varEdits: Record<string, string> = {};
  for (const t of all) {
    if (t.source.kind === 'css-var' && edits[t.id]) {
      varEdits[t.source.varName] = edits[t.id]!;
    }
  }
  if (Object.keys(varEdits).length > 0) {
    const decls = Object.entries(varEdits)
      .map(([name, hex]) => `  ${name}: ${hex};`)
      .join('\n');
    lines.push(`:root, svg {\n${decls}\n}`);
  }

  // 2. Named-class overrides — same selector, !important beats SMIL
  for (const t of all) {
    if (t.source.kind !== 'named-class' || !edits[t.id]) continue;
    lines.push(`.${t.source.className} { ${t.source.attr}: ${edits[t.id]} !important; }`);
  }

  // 3. Inline-attr overrides — positional selector, !important
  for (const t of all) {
    if (t.source.kind !== 'inline-attr' || !edits[t.id]) continue;
    lines.push(`${t.source.selector} { ${t.source.attr}: ${edits[t.id]} !important; }`);
  }

  // 4. Style-literal overrides
  for (const t of all) {
    if (t.source.kind !== 'style-literal' || !edits[t.id]) continue;
    lines.push(`${t.source.selector} { ${t.source.attr}: ${edits[t.id]} !important; }`);
  }

  return lines.join('\n');
}
