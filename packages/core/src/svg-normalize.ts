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
  // 1. Clone so we don't mutate the live SVG
  const clone = svgEl.cloneNode(true) as SVGSVGElement;

  // 2. Strip comments
  stripComments(clone);

  // 3. Strip the data-customizations style block so hash is edit-invariant (PERS-03)
  clone.querySelector('style[data-customizations]')?.remove();

  // 4. Sort attributes alphabetically on every element
  sortAttrsRecursive(clone);

  // 5. Strip duplicate default-namespace declarations on descendants
  stripDupXmlns(clone);

  // 6. Serialize
  let s = new XMLSerializer().serializeToString(clone);

  // 7. Collapse inter-tag whitespace
  s = s.replace(/>\s+</g, '><');

  // 8. Trim
  return s.trim();
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/**
 * Remove all comment nodes from el and its descendants using TreeWalker.
 * Collects nodes first to avoid mutating while walking.
 */
function stripComments(el: Element): void {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_COMMENT);
  const toRemove: Node[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    toRemove.push(node);
  }
  for (const n of toRemove) {
    n.parentNode?.removeChild(n);
  }
}

/**
 * Sort all attributes alphabetically (by name) on el and every descendant.
 * Must remove all then re-add in sorted order — no stable reorder API exists.
 */
function sortAttrsRecursive(el: Element): void {
  const attrs = Array.from(el.attributes);
  attrs.sort((a, b) => a.name.localeCompare(b.name));
  for (const a of attrs) el.removeAttribute(a.name);
  for (const a of attrs) el.setAttributeNS(a.namespaceURI, a.name, a.value);
  for (const child of Array.from(el.children)) {
    sortAttrsRecursive(child);
  }
}

/**
 * Remove duplicate default xmlns declarations on descendants.
 * Keeps the declaration on the root only — descendant elements inherit it.
 */
function stripDupXmlns(root: Element): void {
  const rootXmlns = root.getAttribute('xmlns');
  if (!rootXmlns) return;
  const descendants = root.querySelectorAll('*');
  for (const el of Array.from(descendants)) {
    if (el.getAttribute('xmlns') === rootXmlns) {
      el.removeAttribute('xmlns');
    }
  }
}
