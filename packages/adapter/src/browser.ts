import type {
  PlatformAdapter,
  CustomizationRecord,
  RecentFile,
} from './types.js';

const NS = 'svg-exporter';
const CUSTOM_KEY_PREFIX = `${NS}:customizations:`;
const RECENT_KEY = `${NS}:recent-files`;
const LRU_PRUNE_COUNT = 20;
const RECENT_CAP = 10;
const QUOTA_EVENT = 'svg-exporter:quota-pruned';

const customKey = (hash: string) => `${CUSTOM_KEY_PREFIX}${hash}`;

/**
 * BrowserAdapter — implements PlatformAdapter via localStorage.
 *
 * All localStorage access in the entire codebase is routed through this class
 * (D-17). No component, hook, or other module may import localStorage directly.
 *
 * Quota handling (D-14 / T-03-02-05):
 *   On QuotaExceededError, prune 20 oldest customization records (LRU by updatedAt),
 *   retry once. If retry succeeds, emit `svg-exporter:quota-pruned` CustomEvent on
 *   window so the UI can show a non-blocking toast. If retry also fails, propagate
 *   the error — in-memory edits remain visible; only persistence is lost.
 *
 * Schema versioning (T-03-02-08):
 *   readCustomizations returns null when stored record has version !== 1, preventing
 *   poisoned localStorage entries from crashing the UI on parse.
 */
export class BrowserAdapter implements PlatformAdapter {
  readonly kind = 'browser' as const;

  // ---------------------------------------------------------------------------
  // Customizations persistence
  // ---------------------------------------------------------------------------

  async readCustomizations(hash: string): Promise<CustomizationRecord | null> {
    const raw = localStorage.getItem(customKey(hash));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as CustomizationRecord;
      if (parsed?.version !== 1) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async writeCustomizations(hash: string, record: CustomizationRecord): Promise<void> {
    const key = customKey(hash);
    const body = JSON.stringify(record);
    try {
      localStorage.setItem(key, body);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        this.pruneLRU(LRU_PRUNE_COUNT);
        // Retry once — if this throws again, let it propagate
        localStorage.setItem(key, body);
        this.emitQuotaPruned();
      } else {
        throw err;
      }
    }
  }

  async deleteCustomizations(hash: string): Promise<void> {
    localStorage.removeItem(customKey(hash));
  }

  // ---------------------------------------------------------------------------
  // Recent files
  // ---------------------------------------------------------------------------

  async readRecentFiles(): Promise<RecentFile[]> {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as RecentFile[]) : [];
    } catch {
      return [];
    }
  }

  async pushRecentFile(entry: RecentFile): Promise<void> {
    const list = await this.readRecentFiles();
    // Dedupe by hash: remove any existing entry for the same hash
    const filtered = list.filter(e => e.hash !== entry.hash);
    // Prepend new entry, cap at RECENT_CAP
    const next = [entry, ...filtered].slice(0, RECENT_CAP);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  }

  async removeRecentFile(hash: string): Promise<void> {
    const list = await this.readRecentFiles();
    const next = list.filter(e => e.hash !== hash);
    if (next.length === 0) {
      localStorage.removeItem(RECENT_KEY);
    } else {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    }
  }

  async clearRecentFiles(): Promise<void> {
    localStorage.removeItem(RECENT_KEY);
  }

  // ---------------------------------------------------------------------------
  // Private: LRU prune of customization records by updatedAt (oldest first)
  // ---------------------------------------------------------------------------

  private pruneLRU(n: number): void {
    const entries: Array<{ key: string; updatedAt: string }> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(CUSTOM_KEY_PREFIX)) continue;
      try {
        const rec = JSON.parse(localStorage.getItem(key)!) as CustomizationRecord;
        entries.push({ key, updatedAt: rec.updatedAt ?? '' });
      } catch {
        // Corrupted entry — remove immediately
        localStorage.removeItem(key);
      }
    }
    // Sort oldest first (ISO-8601 strings sort lexicographically)
    entries.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    for (const e of entries.slice(0, n)) {
      localStorage.removeItem(e.key);
    }
  }

  private emitQuotaPruned(): void {
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent(QUOTA_EVENT));
    }
  }
}
