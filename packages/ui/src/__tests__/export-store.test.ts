import { describe, it, expect, beforeEach } from 'vitest';
import { useExportStore } from '../state/export-store.js';

beforeEach(() => {
  // Reset store to initial state between tests
  useExportStore.setState({
    status: { phase: 'idle' },
    settings: { format: 'mp4', resolution: 'native', fps: 30, filename: 'export', durationOverride: { mode: 'auto', value: null } },
    controller: null,
  });
});

describe('export-store', () => {
  it('initial status is idle', () => {
    expect(useExportStore.getState().status.phase).toBe('idle');
  });

  it('setStatus transitions to loading-core', () => {
    useExportStore.getState().setStatus({ phase: 'loading-core', bytesPct: 0 });
    expect(useExportStore.getState().status.phase).toBe('loading-core');
  });

  it('setStatus transitions to rendering', () => {
    useExportStore.getState().setStatus({ phase: 'rendering', framesDone: 5, framesTotal: 100 });
    const s = useExportStore.getState().status;
    expect(s.phase).toBe('rendering');
    if (s.phase === 'rendering') {
      expect(s.framesDone).toBe(5);
      expect(s.framesTotal).toBe(100);
    }
  });

  it('setStatus transitions to encoding', () => {
    useExportStore.getState().setStatus({ phase: 'encoding', pct: 42, eta: 10 });
    const s = useExportStore.getState().status;
    expect(s.phase).toBe('encoding');
  });

  it('setStatus to idle resets (cancel path — EXPO-10)', () => {
    useExportStore.getState().setStatus({ phase: 'encoding', pct: 50, eta: 5 });
    useExportStore.getState().setStatus({ phase: 'idle' });
    expect(useExportStore.getState().status.phase).toBe('idle');
  });

  it('setStatus to error captures message (EXPO-11)', () => {
    useExportStore.getState().setStatus({ phase: 'error', message: 'Export failed' });
    const s = useExportStore.getState().status;
    expect(s.phase).toBe('error');
    if (s.phase === 'error') expect(s.message).toBe('Export failed');
  });

  it('updateSettings merges partial settings', () => {
    useExportStore.getState().updateSettings({ format: 'gif', fps: 24 });
    const { settings } = useExportStore.getState();
    expect(settings.format).toBe('gif');
    expect(settings.fps).toBe(24);
    expect(settings.resolution).toBe('native'); // unchanged
  });

  it('default settings match spec: format=mp4, fps=30, resolution=native', () => {
    const { settings } = useExportStore.getState();
    expect(settings.format).toBe('mp4');
    expect(settings.fps).toBe(30);
    expect(settings.resolution).toBe('native');
  });

  it('default durationOverride is auto mode with null value', () => {
    const { settings } = useExportStore.getState();
    expect(settings.durationOverride).toEqual({ mode: 'auto', value: null });
  });

  it('updateSettings merges durationOverride', () => {
    useExportStore.getState().updateSettings({ durationOverride: { mode: 'seconds', value: 10 } });
    const { settings } = useExportStore.getState();
    expect(settings.durationOverride).toEqual({ mode: 'seconds', value: 10 });
    expect(settings.format).toBe('mp4'); // unchanged
  });
});
