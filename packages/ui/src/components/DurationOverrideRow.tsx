import { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useExportStore } from '../state/export-store.js';
import { useProjectStore } from '../state/project-store.js';

export function DurationOverrideRow() {
  const settings = useExportStore(s => s.settings);
  const updateSettings = useExportStore(s => s.updateSettings);
  const project = useProjectStore(s => s.project);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && expanded) setExpanded(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [expanded]);

  if (project.status !== 'ready') return null;

  const { duration } = project;
  const baseDuration = duration.duration;
  const { mode, value } = settings.durationOverride;

  const finalDuration =
    mode === 'seconds' && value != null && value > 0 ? value
    : mode === 'loops' && value != null && value > 0 ? baseDuration * value
    : baseDuration;

  const setMode = (m: 'auto' | 'seconds' | 'loops') =>
    updateSettings({ durationOverride: { mode: m, value: m === 'auto' ? null : (value ?? (m === 'seconds' ? baseDuration : 1)) } });

  const setValue = (v: number) =>
    updateSettings({ durationOverride: { mode, value: v } });

  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <label className="text-sm text-gray-400 shrink-0 w-28">Duration</label>
      <div className="flex-1">
        {!expanded ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Edit export duration"
            className="inline-flex items-center gap-2 text-sm text-gray-100 hover:text-sky-400 rounded px-2 py-1 min-h-[44px] focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
          >
            {duration.method === 'fallback' && (
              <span className="text-amber-400" title="Duration estimated — LCM exceeded time budget — using longest animation duration">⚠</span>
            )}
            <span>{finalDuration.toFixed(1)}s</span>
            <Pencil size={14} className="text-gray-400" />
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <label className="text-sm text-gray-100 flex items-center gap-2">
              <input
                type="radio"
                name="duration-mode"
                checked={mode === 'auto'}
                onChange={() => setMode('auto')}
                className="accent-sky-500 w-4 h-4"
              />
              Auto <span className="text-xs text-gray-400">({baseDuration.toFixed(1)}s)</span>
            </label>
            <label className="text-sm text-gray-100 flex items-center gap-2">
              <input
                type="radio"
                name="duration-mode"
                checked={mode === 'seconds'}
                onChange={() => setMode('seconds')}
                className="accent-sky-500 w-4 h-4"
              />
              Seconds:
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="600"
                disabled={mode !== 'seconds'}
                value={mode === 'seconds' && value != null ? value : ''}
                onFocus={() => { if (mode !== 'seconds') setMode('seconds'); }}
                onChange={e => {
                  const n = parseFloat(e.target.value);
                  if (!isNaN(n) && n > 0) setValue(n);
                }}
                aria-label="Duration in seconds"
                className="w-20 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 px-2 py-1 text-right focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 disabled:opacity-50 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </label>
            <label className="text-sm text-gray-100 flex items-center gap-2">
              <input
                type="radio"
                name="duration-mode"
                checked={mode === 'loops'}
                onChange={() => setMode('loops')}
                className="accent-sky-500 w-4 h-4"
              />
              Loops:
              <input
                type="number"
                step="1"
                min="1"
                max="100"
                disabled={mode !== 'loops'}
                value={mode === 'loops' && value != null ? value : ''}
                onFocus={() => { if (mode !== 'loops') setMode('loops'); }}
                onChange={e => {
                  const n = parseInt(e.target.value, 10);
                  if (!isNaN(n) && n > 0) setValue(n);
                }}
                title={mode === 'loops' && value != null ? `${value} × ${baseDuration.toFixed(1)}s = ${(baseDuration * value).toFixed(1)}s` : undefined}
                aria-label="Number of loops"
                className="w-16 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 px-2 py-1 text-right focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 disabled:opacity-50 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </label>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="self-end text-xs text-sky-400 hover:text-sky-300 rounded px-2 py-1 min-h-[44px] focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
