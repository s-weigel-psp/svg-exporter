/**
 * Browser-only rasterization module.
 * Lives in packages/ui (not packages/core) because it depends on:
 *   requestAnimationFrame, Image, XMLSerializer, document.createElement
 * None of these are available in Node — keeping this in UI preserves
 * packages/core as a Node-compatible, unit-testable package.
 *
 * Implements RAST-01 contract (D-12, D-14).
 */

/**
 * Rasterize a single frame of an SVG animation at time t.
 *
 * Contract (RAST-01 / D-12):
 *   pauseAnimations → setCurrentTime → getBoundingClientRect (SMIL flush)
 *   → requestAnimationFrame → XMLSerializer → data URI → Image.decode → drawImage
 *
 * IMPORTANT: Uses data URI (not blob URL) — blob URLs taint the canvas in Safari (Pitfall 2).
 */
export async function rasterizeFrame(
  svgEl: SVGSVGElement,
  t: number,
  width: number,
  height: number,
): Promise<HTMLCanvasElement> {
  // 1. Freeze animation clock — prevents drift between seek and serialize
  svgEl.pauseAnimations();

  // 2. Seek to time t
  svgEl.setCurrentTime(t);

  // 3. Force synchronous SMIL queue flush (Firefox + WebKit require this)
  svgEl.getBoundingClientRect();

  // 4. Await one rAF — lets the browser apply the seek to all animated values
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

  // 5. Recurse into nested <svg> elements (each has its own independent timeline)
  svgEl.querySelectorAll('svg').forEach(inner => {
    (inner as SVGSVGElement).pauseAnimations();
    (inner as SVGSVGElement).setCurrentTime(t);
  });

  // 6. Serialize to string — captures current animVal state
  const markup = new XMLSerializer().serializeToString(svgEl);

  // 7. Use data URI, NOT blob URL — blob URLs taint canvas in Safari (Pitfall 2)
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

  // 8. Load into Image + decode
  const img = new Image(width, height);
  img.src = dataUri;
  await img.decode();

  // 9. Draw to canvas
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, width, height);

  return canvas;
}

/**
 * Compute a SHA-256 hash of a canvas's pixel data.
 * Used for frame-accuracy verification: two renders at the same t should produce identical hashes.
 *
 * Note: wraps getImageData in try/catch to handle canvas tainting (T-02-05).
 * Returns a generic error string if the canvas is tainted — never exposes SecurityError detail.
 */
export async function hashCanvas(canvas: HTMLCanvasElement): Promise<string> {
  try {
    const ctx = canvas.getContext('2d')!;
    const buf = ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer;
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // T-02-05: canvas tainted — return generic error, never expose SecurityError detail
    return 'canvas-read-failed';
  }
}
