import { useCallback } from 'react';
import {
  parseSvg,
  inlineResources,
  detectDuration,
  extractTokens,
  normalizeSvgMarkup,
  hashSvgMarkup,
  applyCustomizations,
} from '@svg-exporter/core';
import { getAdapter } from '@svg-exporter/adapter';
import { useProjectStore } from '../state/project-store.js';
import { useCustomizationStore } from '../state/customization-store.js';

export function useSvgLoader() {
  const setProject = useProjectStore(s => s.setProject);
  const hydrateCustomizations = useCustomizationStore(s => s.hydrate);

  const load = useCallback(async (markup: string, sourceName?: string) => {
    setProject({ status: 'loading' });

    try {
      const parsed = parseSvg(markup);
      if (!parsed.ok) {
        setProject({ status: 'error', message: parsed.error });
        return;
      }

      const { svgEl, viewBox, intrinsicSize } = parsed;
      const { warnings } = await inlineResources(svgEl);
      const duration = detectDuration(svgEl, { timeoutMs: 100, maxSeconds: 60 });

      // CSSOM-on-<style> requires the element to be document-mounted.
      // Preview.tsx mounts svgEl into the preview container via useEffect AFTER
      // setProject runs. extractTokens/applyCustomizations need a mount NOW to
      // expose sheet.cssRules. Mount into a hidden offscreen host, extract, then
      // detach — Preview.tsx re-mounts the same element into the visible container.
      const offscreen = document.createElement('div');
      offscreen.setAttribute('aria-hidden', 'true');
      offscreen.style.cssText =
        'position:absolute;left:-10000px;top:-10000px;width:1px;height:1px;overflow:hidden;';
      document.body.appendChild(offscreen);
      offscreen.appendChild(svgEl);

      try {
        const tokens = extractTokens(svgEl);
        const normalized = normalizeSvgMarkup(svgEl);
        const hash = await hashSvgMarkup(normalized);

        const adapter = getAdapter();
        const record = await adapter.readCustomizations(hash);
        const persistedEdits = record?.tokens ?? {};
        applyCustomizations(svgEl, tokens, persistedEdits);

        // Hydrate the store before the ready state fires so UI subscriptions
        // see the edits immediately.
        hydrateCustomizations(persistedEdits);

        setProject({
          status: 'ready',
          svgEl,
          viewBox,
          intrinsicSize,
          duration,
          resourceWarnings: warnings,
          sourceName,
          tokens,
          hash,
        });

        // Push recent-files entry (only when we have a filename — pasted markup has none).
        if (sourceName) {
          const now = new Date().toISOString();
          const existing = (await adapter.readRecentFiles()).find(e => e.hash === hash);
          await adapter.pushRecentFile({
            hash,
            filename: sourceName,
            firstSeenAt: existing?.firstSeenAt ?? now,
            lastOpenedAt: now,
            svgMarkup: markup,
          });
        }
      } finally {
        // Detach from offscreen so Preview.tsx can re-parent into the visible
        // preview area.
        if (svgEl.parentNode === offscreen) offscreen.removeChild(svgEl);
        offscreen.remove();
      }
    } catch (err) {
      setProject({
        status: 'error',
        message: err instanceof Error ? err.message : 'Unexpected error loading SVG.',
      });
    }
  }, [setProject, hydrateCustomizations]);

  return { load };
}
