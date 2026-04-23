import { create } from 'zustand';
import type { DurationResult, ResourceWarning, TokenSet } from '@svg-exporter/core';

export type ProjectState =
  | { status: 'empty' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      svgEl: SVGSVGElement;
      viewBox: { x: number; y: number; width: number; height: number } | null;
      intrinsicSize: { width: number; height: number } | null;
      duration: DurationResult;
      resourceWarnings: ResourceWarning[];
      sourceName?: string;
      tokens: TokenSet;
      hash: string;
    };

interface ProjectStore {
  project: ProjectState;
  setProject: (state: ProjectState) => void;
}

export const useProjectStore = create<ProjectStore>(set => ({
  project: { status: 'empty' },
  setProject: (state) => set({ project: state }),
}));
