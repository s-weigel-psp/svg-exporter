import { useCallback, useEffect, useState } from 'react';
import { getAdapter } from '@svg-exporter/adapter';
import type { RecentFile } from '@svg-exporter/adapter';
import { useSvgLoader } from './useSvgLoader.js';

export function useRecentFiles() {
  const [entries, setEntries] = useState<RecentFile[]>([]);
  const { load } = useSvgLoader();

  const refresh = useCallback(async () => {
    const adapter = getAdapter();
    setEntries(await adapter.readRecentFiles());
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const open = useCallback(async (hash: string) => {
    const adapter = getAdapter();
    const list = await adapter.readRecentFiles();
    const entry = list.find(e => e.hash === hash);
    if (!entry) return;
    await load(entry.svgMarkup, entry.filename);
    // load() already calls pushRecentFile which updates lastOpenedAt.
    await refresh();
  }, [load, refresh]);

  const remove = useCallback(async (hash: string) => {
    const adapter = getAdapter();
    await adapter.removeRecentFile(hash);
    await refresh();
  }, [refresh]);

  const clearAll = useCallback(async () => {
    const adapter = getAdapter();
    await adapter.clearRecentFiles();
    await refresh();
  }, [refresh]);

  return { entries, refresh, open, remove, clearAll };
}
