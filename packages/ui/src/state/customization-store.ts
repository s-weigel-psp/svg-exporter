import { create } from 'zustand';

export interface CustomizationState {
  /** tokenId -> new hex (override). Empty === no overrides, applier removes the block. */
  edits: Record<string, string>;
  /** Advanced tier visible? Default false (COLOR-10). */
  advanced: boolean;
  /** Reset-confirmation inline dialog state (D-10). */
  confirmingReset: boolean;
  setEdit: (tokenId: string, hex: string) => void;
  clearEdit: (tokenId: string) => void;
  toggleAdvanced: () => void;
  setAdvanced: (advanced: boolean) => void;
  resetAll: () => void;
  setConfirmingReset: (v: boolean) => void;
  /** Replace edits wholesale (used by useCustomizationsPersistence on hydrate). */
  hydrate: (edits: Record<string, string>) => void;
}

export const useCustomizationStore = create<CustomizationState>(set => ({
  edits: {},
  advanced: false,
  confirmingReset: false,
  setEdit: (tokenId, hex) =>
    set(s => ({ edits: { ...s.edits, [tokenId]: hex } })),
  clearEdit: (tokenId) =>
    set(s => {
      const next = { ...s.edits };
      delete next[tokenId];
      return { edits: next };
    }),
  toggleAdvanced: () => set(s => ({ advanced: !s.advanced })),
  setAdvanced: (advanced) => set({ advanced }),
  resetAll: () => set({ edits: {}, confirmingReset: false }),
  setConfirmingReset: (confirmingReset) => set({ confirmingReset }),
  hydrate: (edits) => set({ edits }),
}));
