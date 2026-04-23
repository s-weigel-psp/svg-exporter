import { BrowserAdapter } from './browser.js';
import type { PlatformAdapter } from './types.js';

let cached: PlatformAdapter | null = null;

/**
 * Returns the singleton PlatformAdapter for the current runtime.
 * Phase 3: always BrowserAdapter. Phase 5 adds `window.__TAURI_INTERNALS__` probe
 * and dynamic import of `./tauri.js` — see 03-CONTEXT.md D-15.
 */
export function getAdapter(): PlatformAdapter {
  if (!cached) cached = new BrowserAdapter();
  return cached;
}

/** Test-only helper — clears the cached singleton so tests can re-instantiate. */
export function __resetAdapterCacheForTests(): void {
  cached = null;
}
