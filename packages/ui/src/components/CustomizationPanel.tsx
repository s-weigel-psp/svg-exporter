import { useProjectStore } from '../state/project-store.js';
import { useCustomizationStore } from '../state/customization-store.js';
import { ColorTokenRow } from './ColorTokenRow.js';
import { AdvancedToggle } from './AdvancedToggle.js';

export function CustomizationPanel() {
  const project = useProjectStore(s => s.project);
  const advanced = useCustomizationStore(s => s.advanced);
  const confirmingReset = useCustomizationStore(s => s.confirmingReset);
  const setConfirmingReset = useCustomizationStore(s => s.setConfirmingReset);
  const resetAll = useCustomizationStore(s => s.resetAll);

  // UI-SPEC assumption #1: hide entirely when no SVG loaded
  if (project.status !== 'ready') return null;

  const defaultTokens = project.tokens.default;
  const advancedTokens = project.tokens.advanced;
  const visibleCount = defaultTokens.length + (advanced ? advancedTokens.length : 0);
  const totalCount = defaultTokens.length + advancedTokens.length;

  // Zero-tokens state
  if (totalCount === 0) {
    return (
      <div className="w-full p-6 flex flex-col gap-2 bg-gray-900 border-b border-gray-800">
        <h2 className="text-base font-semibold text-gray-100">Customize</h2>
        <p className="text-sm text-gray-600">No customizable colors detected</p>
        <p className="text-xs text-gray-500">
          This SVG uses no CSS custom properties, named classes, or inline fills we recognize.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full p-6 flex flex-col gap-1 bg-gray-900 border-b border-gray-800">
      {/* Heading row */}
      <div className="flex items-center justify-between py-2">
        <h2 className="text-base font-semibold text-gray-100">
          Customize <span className="text-xs font-medium text-gray-400 ml-1">({visibleCount})</span>
        </h2>
        <AdvancedToggle advancedCount={advancedTokens.length} />
      </div>

      {/* Default tokens */}
      <div className="flex flex-col">
        {defaultTokens.map(t => <ColorTokenRow key={t.id} token={t} />)}
      </div>

      {/* Advanced tokens */}
      {advanced && advancedTokens.length > 0 && (
        <>
          <div className="border-t border-gray-800 my-2" />
          <div className="flex flex-col">
            {advancedTokens.map(t => <ColorTokenRow key={t.id} token={t} />)}
          </div>
        </>
      )}

      {/* Reset */}
      <div className="flex items-center justify-end gap-2 py-2 mt-2">
        {confirmingReset ? (
          <>
            <span className="text-xs text-gray-400">Reset all colors?</span>
            <button
              type="button"
              onClick={() => { resetAll(); }}
              className="bg-sky-600 hover:bg-sky-500 text-white px-3 py-2 rounded-md min-h-[44px] text-xs font-semibold focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="text-gray-400 hover:text-gray-100 px-3 py-2 rounded-md min-h-[44px] text-xs font-medium focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            className="text-xs text-sky-400 hover:text-sky-300 rounded px-2 py-1 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
          >
            Reset all colors
          </button>
        )}
      </div>
    </div>
  );
}
