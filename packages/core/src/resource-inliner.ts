export interface ResourceWarning {
  element: string; // 'image' | 'use' | 'font-face'
  href: string;
  reason: string;
}

export interface InlineResult {
  /** The mutated SVGSVGElement (in-place mutation) */
  svgEl: SVGSVGElement;
  warnings: ResourceWarning[];
}

/**
 * Pre-process an SVG element to inline same-origin images and surface warnings
 * for cross-origin resources that cannot be safely inlined (RAST-02, D-10).
 *
 * - data: URIs are passed through without any network request
 * - Same-origin <image href> elements are fetched and base64-encoded in-place
 * - Cross-origin <image href> elements are removed; a warning is emitted (T-02-03)
 * - External <use> references (path component, not just #fragment) emit a warning
 * - @font-face with external URL sources emit a warning
 *
 * Mutation: svgEl is modified in-place. The returned svgEl is the same reference.
 */
/** xlink namespace URI used by SVG 1.1 href attributes */
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** Get href from an element, checking both plain href and xlink:href (namespace-aware) */
function getHref(el: Element): string {
  return (
    el.getAttribute('href') ??
    el.getAttributeNS(XLINK_NS, 'href') ??
    el.getAttribute('xlink:href') ??
    ''
  );
}

/** Remove all href variants from an element */
function removeHref(el: Element): void {
  el.removeAttribute('href');
  el.removeAttributeNS(XLINK_NS, 'href');
  el.removeAttribute('xlink:href');
}

export async function inlineResources(svgEl: SVGSVGElement): Promise<InlineResult> {
  const warnings: ResourceWarning[] = [];

  // --- <image> elements ---
  const images = svgEl.querySelectorAll('image');
  for (const img of images) {
    const href = getHref(img);
    if (!href || href.startsWith('data:')) continue; // already inline — skip

    try {
      const url = new URL(href, location.href);
      if (url.origin === location.origin) {
        // Same-origin: fetch and base64-encode
        const res = await fetch(href);
        const blob = await res.blob();
        const dataUri = await blobToDataUri(blob);
        img.setAttribute('href', dataUri);
      } else {
        // Cross-origin: remove href to prevent canvas tainting; warn user (T-02-03)
        removeHref(img);
        warnings.push({
          element: 'image',
          href,
          reason: 'Cross-origin image removed to prevent canvas tainting',
        });
      }
    } catch {
      removeHref(img);
      warnings.push({ element: 'image', href, reason: 'Failed to fetch — removed' });
    }
  }

  // --- <use> elements with external references ---
  svgEl.querySelectorAll('use').forEach(u => {
    const href = getHref(u);
    // External reference = has a path component before the '#' (or no '#' at all)
    if (href && href.includes('#') && !href.startsWith('#')) {
      warnings.push({
        element: 'use',
        href,
        reason: 'External <use> reference not yet inlined (Phase 3+)',
      });
    }
  });

  // --- @font-face with external URL sources ---
  svgEl.querySelectorAll('style').forEach(style => {
    const text = style.textContent ?? '';
    const matches = [...text.matchAll(/@font-face[^}]*src:\s*url\(([^)]+)\)/g)];
    matches.forEach(m => {
      const url = (m[1] ?? '').replace(/['"`]/g, '').trim();
      if (url && !url.startsWith('data:')) {
        warnings.push({
          element: 'font-face',
          href: url,
          reason: 'External @font-face not inlined (Phase 3+)',
        });
      }
    });
  });

  return { svgEl, warnings };
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
