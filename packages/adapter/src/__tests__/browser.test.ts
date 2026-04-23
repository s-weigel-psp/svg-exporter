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
    // Wave 2 owns: stub localStorage.setItem to throw QuotaExceededError once, then succeed.
    // Assert a `svg-exporter:quota-pruned` CustomEvent fires and write succeeds on retry.
    // Skeleton: placeholder expect — Wave 2 fleshes out the mock and assertions.
    expect(true).toBe(false);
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
