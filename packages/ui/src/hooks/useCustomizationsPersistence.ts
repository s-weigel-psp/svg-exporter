import { useEffect, useRef } from 'react';
import { getAdapter } from '@svg-exporter/adapter';
import { applyCustomizations } from '@svg-exporter/core';
import { useProjectStore } from '../state/project-store.js';
import { useCustomizationStore } from '../state/customization-store.js';

const DEBOUNCE_MS = 250;

/**
 * Mount once in App.tsx. Owns the Zustand -> adapter subscription for
 * customization persistence. Does NOT render anything.
 *
 * Two effects:
 *   1. Hash change -> hydrate edits from adapter + apply to svgEl.
 *      (Primary hydration happens in useSvgLoader.load; this effect is a
 *       belt-and-suspenders layer so resetAll in one component + project-switch
 *       in another don't leave stale edits in the store.)
 *   2. Edits change (while project is ready) -> apply synchronously to svgEl,
 *      debounce write-through to adapter.
 */
export function useCustomizationsPersistence(): void {
  const project = useProjectStore(s => s.project);
  const edits = useCustomizationStore(s => s.edits);

  const writeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Effect 2: apply + debounced persist on edits change.
  useEffect(() => {
    if (project.status !== 'ready') return;
    applyCustomizations(project.svgEl, project.tokens, edits);

    if (writeTimer.current) clearTimeout(writeTimer.current);
    writeTimer.current = setTimeout(async () => {
      const adapter = getAdapter();
      if (Object.keys(edits).length === 0) {
        await adapter.deleteCustomizations(project.hash);
      } else {
        await adapter.writeCustomizations(project.hash, {
          version: 1,
          tokens: edits,
          updatedAt: new Date().toISOString(),
        });
      }
    }, DEBOUNCE_MS);

    return () => {
      if (writeTimer.current) clearTimeout(writeTimer.current);
    };
    // Intentional: re-run on edits change and on project-ready hash change.
  }, [edits, project]);
}
