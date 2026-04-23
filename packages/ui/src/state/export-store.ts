import { create } from 'zustand';
import type { ExportFormat, ResolutionPreset } from '@svg-exporter/pipeline';

export type ExportStatus =
  | { phase: 'idle' }
  | { phase: 'loading-core'; bytesPct: number }
  | { phase: 'rendering'; framesDone: number; framesTotal: number }
  | { phase: 'encoding'; pct: number; eta: number }
  | { phase: 'done'; blob: Blob; filename: string }
  | { phase: 'error'; message: string };

export interface DurationOverride {
  mode: 'auto' | 'seconds' | 'loops';
  value: number | null;
}

export interface ExportSettings {
  format: ExportFormat;
  resolution: ResolutionPreset;
  fps: number;
  filename: string; // basename only, no extension
  durationOverride: DurationOverride;
}

interface ExportStore {
  status: ExportStatus;
  settings: ExportSettings;
  controller: AbortController | null;
  setStatus: (s: ExportStatus) => void;
  updateSettings: (partial: Partial<ExportSettings>) => void;
  setController: (c: AbortController | null) => void;
}

export const useExportStore = create<ExportStore>(set => ({
  status: { phase: 'idle' },
  settings: {
    format: 'mp4',
    resolution: 'native',
    fps: 30,
    filename: 'export',
    durationOverride: { mode: 'auto', value: null },
  },
  controller: null,
  setStatus: (status) => set({ status }),
  updateSettings: (partial) => set(s => ({ settings: { ...s.settings, ...partial } })),
  setController: (controller) => set({ controller }),
}));
