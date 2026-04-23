import { useCustomizationStore } from '../state/customization-store.js';

interface AdvancedToggleProps {
  advancedCount: number;
}

export function AdvancedToggle({ advancedCount }: AdvancedToggleProps) {
  const advanced = useCustomizationStore(s => s.advanced);
  const toggleAdvanced = useCustomizationStore(s => s.toggleAdvanced);

  // UI-SPEC assumption #3: hide when no advanced tokens exist (toggle would be a no-op)
  if (advancedCount === 0) return null;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={advanced}
      aria-label="Show advanced color tokens"
      onClick={toggleAdvanced}
      className="flex items-center gap-2 min-h-[44px] px-2 py-1 rounded-md focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
    >
      <span className={`text-xs ${advanced ? 'text-sky-400' : 'text-gray-400'}`}>
        {advanced ? 'Advanced' : 'Default'}
      </span>
      <span
        className={`relative w-6 h-3.5 rounded-full transition-colors ${
          advanced ? 'bg-sky-500/20' : 'bg-gray-700'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-2.5 h-2.5 rounded-full transition-transform ${
            advanced ? 'translate-x-2.5 bg-sky-400' : 'translate-x-0 bg-white'
          }`}
        />
      </span>
    </button>
  );
}
