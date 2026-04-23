import { useState } from 'react';
import { HexColorInput } from 'react-colorful';
import type { Token } from '@svg-exporter/core';
import { useCustomizationStore } from '../state/customization-store.js';
import { ColorPickerPopover } from './ColorPickerPopover.js';

interface ColorTokenRowProps {
  token: Token;
}

export function ColorTokenRow({ token }: ColorTokenRowProps) {
  const editValue = useCustomizationStore(s => s.edits[token.id]);
  const setEdit = useCustomizationStore(s => s.setEdit);
  const [isOpen, setIsOpen] = useState(false);

  const currentColor = editValue ?? token.originalValue;

  return (
    <div className="relative flex items-center justify-between gap-3 py-2 min-h-[44px]">
      <button
        type="button"
        onClick={() => setIsOpen(o => !o)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`Edit color for ${token.label}`}
        style={{ backgroundColor: currentColor }}
        className={`shrink-0 w-6 h-6 rounded border border-gray-700 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 ${isOpen ? 'ring-2 ring-sky-500' : ''}`}
      />
      <span className="text-sm text-gray-100 flex-1 truncate font-medium">
        {token.label}
        {token.tier === 'advanced' && (
          <span className="text-xs text-gray-500 ml-2">advanced</span>
        )}
      </span>
      <HexColorInput
        color={currentColor}
        onChange={(hex) => setEdit(token.id, hex)}
        prefixed
        aria-label={`Hex value for ${token.label}`}
        className="w-24 bg-gray-800 border border-gray-700 rounded-md text-xs text-gray-100 px-2 py-2 font-mono tabular-nums text-right focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
      />
      {isOpen && (
        <ColorPickerPopover
          tokenLabel={token.label}
          color={currentColor}
          onChange={(hex) => setEdit(token.id, hex)}
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}
