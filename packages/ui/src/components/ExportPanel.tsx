import { useState, useEffect } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { DurationOverrideRow } from './DurationOverrideRow.js';
import { useExportStore } from '../state/export-store.js';
import { useProjectStore } from '../state/project-store.js';
import { useExport } from '../hooks/useExport.js';
import { computeOutputDimensions } from '@svg-exporter/pipeline';
import type { ResolutionPreset } from '@svg-exporter/pipeline';

export function ExportPanel() {
  const status = useExportStore(s => s.status);
  const settings = useExportStore(s => s.settings);
  const updateSettings = useExportStore(s => s.updateSettings);
  const project = useProjectStore(s => s.project);
  const { startExport, cancel } = useExport();
  const [customFps, setCustomFps] = useState('');
  const [cancellingText, setCancellingText] = useState(false);

  const isReady = project.status === 'ready';
  const isExporting =
    status.phase === 'loading-core' ||
    status.phase === 'rendering' ||
    status.phase === 'encoding';

  // Reset "Cancelling…" text when status returns to idle
  useEffect(() => {
    if (status.phase === 'idle') setCancellingText(false);
  }, [status.phase]);

  // Odd-dimension warning: shown when native resolution has odd source dims
  let oddDimWarning: string | null = null;
  if (isReady && settings.resolution === 'native' && project.status === 'ready') {
    const viewBoxDims = project.viewBox
      ? { width: project.viewBox.width, height: project.viewBox.height }
      : null;
    const srcW = viewBoxDims?.width ?? project.intrinsicSize?.width ?? 800;
    const srcH = viewBoxDims?.height ?? project.intrinsicSize?.height ?? 600;
    const dims = computeOutputDimensions(viewBoxDims, project.intrinsicSize, 'native');
    if (dims.width !== srcW || dims.height !== srcH) {
      oddDimWarning = `Adjusting to ${dims.width}×${dims.height} for H.264 compatibility`;
    }
  }

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6">
        <p className="text-gray-400 text-sm">No SVG loaded</p>
        <p className="text-gray-600 text-xs mt-1">Load an SVG to get started</p>
      </div>
    );
  }

  // Panel row layout helper — inline to keep sub-components private to ExportPanel
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <label className="text-sm text-gray-400 shrink-0 w-28">{label}</label>
      <div className="flex-1">{children}</div>
    </div>
  );

  const isCustomFps =
    settings.fps !== 24 && settings.fps !== 30 && settings.fps !== 60;

  return (
    <div className="flex flex-col h-full p-6 gap-1">
      {/* Heading */}
      <h2 className="text-base font-semibold text-gray-100 mb-2">Export</h2>

      {/* Format toggle */}
      <Row label="Format">
        <div
          role="group"
          aria-label="Export format"
          className="flex rounded-md overflow-hidden border border-gray-700"
        >
          {(['mp4', 'gif'] as const).map(fmt => (
            <button
              key={fmt}
              type="button"
              aria-pressed={settings.format === fmt}
              disabled={isExporting}
              onClick={() => updateSettings({ format: fmt })}
              className={`flex-1 px-3 text-sm font-medium min-h-[44px] focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 disabled:opacity-50 disabled:cursor-not-allowed ${
                settings.format === fmt
                  ? 'bg-sky-500/20 text-sky-400'
                  : 'bg-gray-800 text-gray-400 hover:text-gray-100'
              }`}
            >
              {fmt.toUpperCase()}
            </button>
          ))}
        </div>
      </Row>

      {/* Resolution */}
      <Row label="Resolution">
        <div>
          <select
            value={settings.resolution}
            disabled={isExporting}
            onChange={e =>
              updateSettings({ resolution: e.target.value as ResolutionPreset })
            }
            aria-label="Export resolution"
            className="bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 px-3 py-2 w-full focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="native">Native SVG size</option>
            <option value="720p">720p</option>
            <option value="1080p">1080p</option>
            <option value="4k">4K</option>
          </select>
          {oddDimWarning && (
            <p className="text-xs text-amber-400 mt-1">{oddDimWarning}</p>
          )}
        </div>
      </Row>

      {/* Frame rate */}
      <Row label="Frame rate">
        <div className="flex gap-2 items-center">
          <select
            value={isCustomFps ? 'custom' : String(settings.fps)}
            disabled={isExporting}
            onChange={e => {
              if (e.target.value === 'custom') {
                setCustomFps(String(settings.fps));
              } else {
                updateSettings({ fps: Number(e.target.value) });
                setCustomFps('');
              }
            }}
            aria-label="Frame rate preset"
            className="bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 px-2 py-2 focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="24">24 fps</option>
            <option value="30">30 fps</option>
            <option value="60">60 fps</option>
            <option value="custom">Custom</option>
          </select>
          {isCustomFps && (
            <input
              type="number"
              min={1}
              max={120}
              value={customFps}
              disabled={isExporting}
              aria-label="Custom frame rate"
              onChange={e => {
                setCustomFps(e.target.value);
                const n = parseInt(e.target.value, 10);
                if (n > 0 && n <= 120) updateSettings({ fps: n });
              }}
              className="w-16 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 px-2 py-2 text-right focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          )}
          <span className="text-xs text-gray-400">fps</span>
        </div>
      </Row>

      {/* Duration override */}
      <DurationOverrideRow />

      {/* Divider */}
      <div className="border-t border-gray-800 my-2" />

      {/* Filename */}
      <Row label="Filename">
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={settings.filename}
            disabled={isExporting}
            aria-label="Output filename (basename)"
            placeholder="animation"
            onChange={e => updateSettings({ filename: e.target.value })}
            className="flex-1 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 px-3 py-2 focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-50 disabled:cursor-not-allowed placeholder:text-gray-600"
          />
          <span className="text-gray-500 text-sm">
            .{settings.format === 'mp4' ? 'mp4' : 'gif'}
          </span>
        </div>
      </Row>

      {/* Divider */}
      <div className="border-t border-gray-800 my-2" />

      {/* Stub rows (Phase 4 placeholders) */}
      <div
        className="flex items-center gap-2 py-2 opacity-40 cursor-not-allowed"
        aria-hidden="true"
      >
        <div className="w-4 h-4 rounded bg-gray-700 shrink-0" />
        <span className="text-sm text-gray-600">Background — available in Phase 4</span>
      </div>
      <div
        className="flex items-center gap-2 py-2 opacity-40 cursor-not-allowed"
        aria-hidden="true"
      >
        <div className="w-4 h-4 rounded bg-gray-700 shrink-0" />
        <span className="text-sm text-gray-600">Encoder tier — available in Phase 4</span>
      </div>

      {/* Spacer pushes CTA to bottom */}
      <div className="flex-1" />

      {/* CTA area — switches between idle/loading/progress/error */}
      {status.phase === 'idle' || status.phase === 'done' ? (
        <button
          type="button"
          onClick={startExport}
          className="w-full py-3 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900"
        >
          <span className="flex items-center justify-center gap-2">
            <Download size={16} />
            Export Video
          </span>
        </button>
      ) : status.phase === 'loading-core' ? (
        // WR-05: aria-live announces progress changes to screen readers.
        <div
          aria-live="polite"
          aria-atomic="false"
          className="flex flex-col gap-2"
        >
          <div className="flex items-center gap-2">
            <Loader2 size={14} className="animate-spin text-sky-400" />
            <span className="text-xs font-medium text-gray-300">
              Loading encoder — first time only
            </span>
          </div>
          <div className="w-full bg-gray-800 rounded-full overflow-hidden h-2">
            <div
              role="progressbar"
              aria-valuenow={status.bytesPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Export progress"
              className="bg-sky-500 h-2 rounded-full transition-all"
              style={{ width: `${status.bytesPct}%` }}
            />
          </div>
        </div>
      ) : status.phase === 'rendering' || status.phase === 'encoding' ? (
        // WR-05: aria-live announces progress changes to screen readers.
        <div
          aria-live="polite"
          aria-atomic="false"
          className="flex flex-col gap-2"
        >
          <div className="w-full bg-gray-800 rounded-full overflow-hidden h-2">
            <div
              role="progressbar"
              aria-valuenow={
                status.phase === 'rendering'
                  ? Math.round((status.framesDone / status.framesTotal) * 100)
                  : status.pct
              }
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Export progress"
              className="bg-sky-500 h-2 rounded-full transition-all"
              style={{
                width: `${
                  status.phase === 'rendering'
                    ? Math.round((status.framesDone / status.framesTotal) * 100)
                    : status.pct
                }%`,
              }}
            />
          </div>
          <div className="flex justify-between text-xs font-medium text-gray-400">
            <span>
              {status.phase === 'rendering'
                ? `${Math.round((status.framesDone / status.framesTotal) * 100)}%`
                : `${status.pct}%`}
            </span>
            <span>
              {status.phase === 'rendering'
                ? `Frame ${status.framesDone} / ${status.framesTotal}`
                : 'Encoding…'}
            </span>
            <span>
              {status.phase === 'encoding' && status.eta > 0
                ? `~${status.eta}s remaining`
                : '~— remaining'}
            </span>
          </div>
          <button
            type="button"
            disabled={cancellingText}
            aria-label={cancellingText ? 'Cancelling export' : 'Cancel export'}
            onClick={() => {
              setCancellingText(true);
              cancel();
            }}
            className="mt-2 w-full py-2 rounded-md border border-gray-700 text-sm text-gray-400 hover:text-red-400 hover:border-red-800 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
          >
            {cancellingText ? 'Cancelling…' : 'Cancel export'}
          </button>
        </div>
      ) : status.phase === 'error' ? (
        <div>
          <div
            role="alert"
            className="bg-red-950/40 border border-red-900/50 rounded-md p-3 mb-3"
          >
            <p className="text-sm font-semibold text-red-400">Export failed</p>
            <p className="text-xs text-gray-400 mt-1">{status.message}</p>
            <button
              type="button"
              onClick={() => useExportStore.getState().setStatus({ phase: 'idle' })}
              className="text-xs text-sky-400 hover:text-sky-300 mt-2 inline-block"
            >
              Try again
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
