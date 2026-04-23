import { describe, it, expect, beforeEach } from 'vitest';
import { useCustomizationStore } from '../state/customization-store.js';

beforeEach(() => {
  useCustomizationStore.setState({
    edits: {},
    advanced: false,
    confirmingReset: false,
  });
});

describe('useCustomizationStore', () => {
  it('has correct initial state', () => {
    const s = useCustomizationStore.getState();
    expect(s.edits).toEqual({});
    expect(s.advanced).toBe(false);
    expect(s.confirmingReset).toBe(false);
  });

  it('setEdit merges into edits without replacing existing entries', () => {
    const s = useCustomizationStore.getState();
    s.setEdit('a', '#111');
    s.setEdit('b', '#222');
    expect(useCustomizationStore.getState().edits).toEqual({ a: '#111', b: '#222' });
  });

  it('setEdit overwrites existing key', () => {
    const s = useCustomizationStore.getState();
    s.setEdit('a', '#111');
    s.setEdit('a', '#999');
    expect(useCustomizationStore.getState().edits).toEqual({ a: '#999' });
  });

  it('clearEdit removes a single key', () => {
    const s = useCustomizationStore.getState();
    s.setEdit('a', '#111');
    s.setEdit('b', '#222');
    s.clearEdit('a');
    expect(useCustomizationStore.getState().edits).toEqual({ b: '#222' });
  });

  it('toggleAdvanced flips the boolean', () => {
    const s = useCustomizationStore.getState();
    s.toggleAdvanced();
    expect(useCustomizationStore.getState().advanced).toBe(true);
    s.toggleAdvanced();
    expect(useCustomizationStore.getState().advanced).toBe(false);
  });

  it('resetAll clears edits AND confirmingReset', () => {
    const s = useCustomizationStore.getState();
    s.setEdit('a', '#111');
    s.setConfirmingReset(true);
    s.resetAll();
    const after = useCustomizationStore.getState();
    expect(after.edits).toEqual({});
    expect(after.confirmingReset).toBe(false);
  });

  it('hydrate replaces edits wholesale (not merge)', () => {
    const s = useCustomizationStore.getState();
    s.setEdit('a', '#111');
    s.hydrate({ b: '#222' });
    expect(useCustomizationStore.getState().edits).toEqual({ b: '#222' });
  });
});
