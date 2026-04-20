import { useCallback } from 'react';
import DOMPurify from 'dompurify';
import { parseSvg, inlineResources, detectDuration } from '@svg-exporter/core';
import { useProjectStore } from '../state/project-store.js';

export function useSvgLoader() {
  const setProject = useProjectStore(s => s.setProject);

  const load = useCallback(async (markup: string, sourceName?: string) => {
    setProject({ status: 'loading' });

    try {
      const clean = DOMPurify.sanitize(markup, {
        USE_PROFILES: { svg: true, svgFilters: true },
        ADD_TAGS: ['use'],
        FORBID_TAGS: ['script'],
        FORBID_ATTR: ['onload', 'onerror', 'onclick'],
      });

      const parsed = parseSvg(clean);
      if (!parsed.ok) {
        setProject({ status: 'error', message: parsed.error });
        return;
      }

      const { svgEl, viewBox, intrinsicSize } = parsed;

      const { warnings } = await inlineResources(svgEl);
      const duration = detectDuration(svgEl, { timeoutMs: 100, maxSeconds: 60 });

      // Store svgEl — Preview mounts it into the visible container via useEffect.
      // useSvgLoader intentionally does NOT touch the DOM here.
      setProject({ status: 'ready', svgEl, viewBox, intrinsicSize, duration, resourceWarnings: warnings, sourceName });
    } catch (err) {
      setProject({
        status: 'error',
        message: err instanceof Error ? err.message : 'Unexpected error loading SVG.',
      });
    }
  }, [setProject]);

  return { load };
}
