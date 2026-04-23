/**
 * Produce a normalized string representation of an SVG for content-hashing.
 *
 * Normalization steps (per CONTEXT.md D-12 + RESEARCH.md Pattern 4):
 *  1. Clone svgEl (do not mutate the live DOM)
 *  2. Strip all comment nodes
 *  3. Remove any `<style data-customizations>` block (content-hash must be edit-invariant)
 *  4. Sort attributes alphabetically on every element
 *  5. Strip duplicate default-namespace declarations on descendants
 *  6. Serialize with XMLSerializer
 *  7. Collapse inter-tag whitespace (`>\s+<` -> `><`)
 *  8. Trim leading/trailing whitespace
 *
 * Pure function — does not mutate svgEl.
 */
export function normalizeSvgMarkup(svgEl: SVGSVGElement): string {
  throw new Error('normalizeSvgMarkup: not implemented — Wave 2 task 02');
}
