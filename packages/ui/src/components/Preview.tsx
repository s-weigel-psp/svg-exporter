import { useRef, useEffect } from 'react';
import type { DurationResult, ResourceWarning } from '@svg-exporter/core';

interface PreviewProps {
  svgEl: SVGSVGElement;
  duration: DurationResult;
  resourceWarnings: ResourceWarning[];
}

export function Preview({ svgEl }: PreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    // Mount svgEl directly — this is the only place it enters the document.
    // replaceChildren clears any previous SVG before mounting the new one.
    containerRef.current.replaceChildren(svgEl);
    // Apply sizing styles after mounting so the SVG fits its container.
    svgEl.style.maxWidth = '100%';
    svgEl.style.maxHeight = '100%';
    svgEl.style.display = 'block';
    // SMIL activates as soon as the element is in the document.
  }, [svgEl]);

  return (
    <div className="flex flex-col flex-1 min-h-0 items-center justify-center">
      <div
        ref={containerRef}
        className="w-full max-h-[calc(100vh-180px)] flex items-center justify-center overflow-hidden"
        aria-label="SVG animation preview"
      />
    </div>
  );
}
