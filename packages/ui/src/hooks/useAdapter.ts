import { useMemo } from 'react';
import { getAdapter } from '@svg-exporter/adapter';
import type { PlatformAdapter } from '@svg-exporter/adapter';

/**
 * Returns the singleton PlatformAdapter for the current runtime.
 * In Phase 3 this is always BrowserAdapter (browser-storage-backed).
 * Phase 5 will probe window.__TAURI_INTERNALS__ and return TauriAdapter instead.
 */
export function useAdapter(): PlatformAdapter {
  return useMemo(() => getAdapter(), []);
}
