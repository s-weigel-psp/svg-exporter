// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { BrowserAdapter } from '../browser.js';
import { getAdapter, __resetAdapterCacheForTests } from '../select.js';
import type { CustomizationRecord, RecentFile } from '../types.js';

const HASH = 'abc123def4567890';
const RECORD: CustomizationRecord = {
  version: 1,
  tokens: { 'var:--brand': '#ff6b00' },
  updatedAt: '2026-04-22T10:00:00.000Z',
};
const RF: RecentFile = {
  hash: HASH,
  filename: 'logo.svg',
  firstSeenAt: '2026-04-22T10:00:00.000Z',
  lastOpenedAt: '2026-04-22T10:00:00.000Z',
  svgMarkup: '<svg xmlns="http://www.w3.org/2000/svg"/>',
};

beforeEach(() => {
  localStorage.clear();
  __resetAdapterCacheForTests();
});

describe('BrowserAdapter.readCustomizations', () => {
  it('returns null when no record exists for the hash', async () => {
    const a = new BrowserAdapter();
    await expect(a.readCustomizations(HASH)).resolves.toBeNull();
  });
  it('returns the stored record after writeCustomizations', async () => {
    const a = new BrowserAdapter();
    await a.writeCustomizations(HASH, RECORD);
    await expect(a.readCustomizations(HASH)).resolves.toEqual(RECORD);
  });
  it('returns null when stored record has unknown version', async () => {
    localStorage.setItem(
      `svg-exporter:customizations:${HASH}`,
      JSON.stringify({ version: 99, tokens: {}, updatedAt: '' }),
    );
    const a = new BrowserAdapter();
    await expect(a.readCustomizations(HASH)).resolves.toBeNull();
  });
});

describe('BrowserAdapter.writeCustomizations / deleteCustomizations', () => {
  it('persists to localStorage under svg-exporter:customizations:{hash}', async () => {
    const a = new BrowserAdapter();
    await a.writeCustomizations(HASH, RECORD);
    const raw = localStorage.getItem(`svg-exporter:customizations:${HASH}`);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!)).toEqual(RECORD);
  });
  it('deleteCustomizations removes the key', async () => {
    const a = new BrowserAdapter();
    await a.writeCustomizations(HASH, RECORD);
    await a.deleteCustomizations(HASH);
    expect(localStorage.getItem(`svg-exporter:customizations:${HASH}`)).toBeNull();
  });
});

describe('BrowserAdapter.writeCustomizations QuotaExceeded LRU prune', () => {
  it('prunes 20 oldest entries + retries + emits quota-pruned event', async () => {
    // Seed 25 customization records with staggered updatedAt timestamps
    for (let i = 0; i < 25; i++) {
      const h = `hash${String(i).padStart(4, '0')}`;
      const rec: CustomizationRecord = {
        version: 1,
        tokens: {},
        updatedAt: new Date(2026, 0, 1 + i).toISOString(), // increasing
      };
      localStorage.setItem(`svg-exporter:customizations:${h}`, JSON.stringify(rec));
    }

    // Capture the quota event
    let quotaEventFired = false;
    const listener = () => { quotaEventFired = true; };
    window.addEventListener('svg-exporter:quota-pruned', listener);

    // Monkey-patch localStorage.setItem to throw QuotaExceededError on the first call
    // for the NEW key, then succeed on retry.
    const realSetItem = Storage.prototype.setItem;
    let throwCount = 0;
    Storage.prototype.setItem = function(key: string, value: string) {
      if (key === 'svg-exporter:customizations:NEW' && throwCount === 0) {
        throwCount++;
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return realSetItem.call(this, key, value);
    };

    try {
      const a = new BrowserAdapter();
      await a.writeCustomizations('NEW', {
        version: 1,
        tokens: { 'var:--x': '#123' },
        updatedAt: new Date().toISOString(),
      });

      // Verify retry wrote the new key
      const stored = localStorage.getItem('svg-exporter:customizations:NEW');
      expect(stored).not.toBeNull();

      // Verify 20 oldest were removed — only 5 originals + 1 new = 6 customization entries remain
      let remaining = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith('svg-exporter:customizations:')) remaining++;
      }
      expect(remaining).toBe(6);

      // Verify event fired
      expect(quotaEventFired).toBe(true);
    } finally {
      Storage.prototype.setItem = realSetItem;
      window.removeEventListener('svg-exporter:quota-pruned', listener);
    }
  });
});

describe('BrowserAdapter recent files', () => {
  it('readRecentFiles returns [] when none stored', async () => {
    const a = new BrowserAdapter();
    await expect(a.readRecentFiles()).resolves.toEqual([]);
  });
  it('pushRecentFile prepends and dedupes by hash, cap 10', async () => {
    const a = new BrowserAdapter();
    await a.pushRecentFile(RF);
    await a.pushRecentFile({ ...RF, lastOpenedAt: '2026-04-22T11:00:00.000Z' });
    const list = await a.readRecentFiles();
    expect(list).toHaveLength(1);
    expect(list[0]!.lastOpenedAt).toBe('2026-04-22T11:00:00.000Z');
  });
  it('removeRecentFile removes by hash', async () => {
    const a = new BrowserAdapter();
    await a.pushRecentFile(RF);
    await a.removeRecentFile(HASH);
    await expect(a.readRecentFiles()).resolves.toEqual([]);
  });
  it('clearRecentFiles empties the list', async () => {
    const a = new BrowserAdapter();
    await a.pushRecentFile(RF);
    await a.clearRecentFiles();
    await expect(a.readRecentFiles()).resolves.toEqual([]);
  });
});

describe('getAdapter factory', () => {
  it('returns a BrowserAdapter instance', () => {
    const a = getAdapter();
    expect(a.kind).toBe('browser');
  });
  it('returns the same instance on repeated calls (singleton)', () => {
    const a1 = getAdapter();
    const a2 = getAdapter();
    expect(a1).toBe(a2);
  });
});
