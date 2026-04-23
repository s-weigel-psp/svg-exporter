import { useCallback } from 'react';
import {
  loadFfmpegCore,
  recordAnimation,
  FfmpegWasmEncoder,
  validateFps,
  computeOutputDimensions,
} from '@svg-exporter/pipeline';
import { useExportStore } from '../state/export-store.js';
import { useProjectStore } from '../state/project-store.js';

export { type ExportSettings } from '../state/export-store.js';

export function useExport() {
  const { settings, setStatus, setController } = useExportStore();
  const project = useProjectStore(s => s.project);

  const startExport = useCallback(async () => {
    if (project.status !== 'ready') return;

    // CR-03: synchronous guard against double-start race. Read the store state
    // before any await so a rapid second click cannot slip past between the
    // project check and the first setStatus call.
    const currentPhase = useExportStore.getState().status.phase;
    if (
      currentPhase !== 'idle' &&
      currentPhase !== 'done' &&
      currentPhase !== 'error'
    ) {
      return;
    }

    // T-02-03-01: validateFps guard — invalid fps produces error state, never reaches encoder
    if (!validateFps(settings.fps)) {
      setStatus({ phase: 'error', message: 'Export failed — invalid frame rate.' });
      return;
    }

    const controller = new AbortController();
    setController(controller);
    setStatus({ phase: 'loading-core', bytesPct: 0 });

    const encoder = new FfmpegWasmEncoder();

    // ETA tracking for encoding phase — mutated by onProgress callback closure.
    // WR-02: reset encodeStartTime when pct drops (exec() boundary for GIF's two
    // passes) so pass-2 ETA is not inflated by pass-1 elapsed time.
    let encodeStartTime = 0;
    let lastPct = -1;

    try {
      // Phase: loading-core — stream-fetch ffmpeg wasm with byte progress
      const coreURLs = await loadFfmpegCore(
        (received, total) => {
          const pct = total > 0 ? Math.round((received / total) * 100) : 0;
          setStatus({ phase: 'loading-core', bytesPct: pct });
        },
        controller.signal,
      );

      // Compute output dimensions for progress display (framesTotal)
      const { viewBox, intrinsicSize, duration } = project;
      const viewBoxDims = viewBox ? { width: viewBox.width, height: viewBox.height } : null;
      const outputDims = computeOutputDimensions(viewBoxDims, intrinsicSize, settings.resolution);

      // Honor durationOverride (D-21): auto → detected duration, seconds → value,
      // loops → base * value. null or non-positive value falls back to auto.
      const baseDuration = duration.duration;
      const { mode, value } = settings.durationOverride;
      const finalDuration =
        mode === 'seconds' && value != null && value > 0 ? value
        : mode === 'loops' && value != null && value > 0 ? baseDuration * value
        : baseDuration;

      // Phase: rendering — dispatch initial progress before frame loop starts
      const totalFrames = Math.ceil(finalDuration * settings.fps);
      setStatus({ phase: 'rendering', framesDone: 0, framesTotal: totalFrames });

      // Init encoder with ETA-aware onProgress callback closed over encodeStartTime
      const verifiedDims = await encoder.init({
        format: settings.format,
        fps: settings.fps,
        resolution: settings.resolution,
        viewBox: viewBoxDims,
        intrinsicSize,
        coreURLs,
        onProgress: (_phase: string, pct: number) => {
          // T-02-03-03: encoding progress dispatched via ffmpeg.on('progress') listener.
          // WR-02: pct dropping below the last observed value indicates a new
          // ffmpeg exec() pass (GIF pass 2) — reset the start time so ETA is
          // measured against the current pass only.
          if (encodeStartTime === 0 || pct < lastPct) {
            encodeStartTime = Date.now();
          }
          lastPct = pct;
          const elapsed = (Date.now() - encodeStartTime) / 1000;
          const eta = pct >= 5 ? Math.round((elapsed / pct) * (100 - pct)) : 0;
          setStatus({ phase: 'encoding', pct, eta });
        },
        signal: controller.signal,
      });

      // Phase: rendering + encoding — recordAnimation drives both phases
      const outputBytes = await recordAnimation({
        svgEl: project.svgEl,
        encoder,
        fps: settings.fps,
        duration: finalDuration,
        outputDims: verifiedDims,
        signal: controller.signal,
        onRenderProgress: (framesDone, framesTotal) => {
          setStatus({ phase: 'rendering', framesDone, framesTotal });
        },
      });

      // Phase: done — create blob and trigger download
      const mimeType = settings.format === 'mp4' ? 'video/mp4' : 'image/gif';
      const blob = new Blob([outputBytes], { type: mimeType });
      const ext = settings.format === 'mp4' ? 'mp4' : 'gif';
      const filename = `${settings.filename || 'export'}-${settings.fps}_fps.${ext}`;

      // T-02-03-02: revoke blob URL after 60s to release memory
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);

      // WR-07: clear the controller before flipping to 'done' so the Export
      // button re-enables with a null controller (a fast re-click then installs
      // a fresh controller that the finally block cannot clobber).
      setController(null);
      setStatus({ phase: 'done', blob, filename });

    } catch (err) {
      // AbortError → idle (clean cancel — not an error)
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatus({ phase: 'idle' });
      } else if (err instanceof Error && err.message.includes('memory limit')) {
        setStatus({
          phase: 'error',
          message: 'Export failed — file too large. Try a lower resolution or shorter duration.',
        });
      } else {
        setStatus({
          phase: 'error',
          message: err instanceof Error
            ? err.message
            : 'An error occurred during encoding. Check that the SVG is fully loaded and try again.',
        });
      }
    } finally {
      // T-02-03-03: always dispose encoder to terminate FFmpeg worker and prevent MEMFS leaks
      await encoder.dispose();
      setController(null);
    }
  }, [project, settings, setStatus, setController]);

  const cancel = useCallback(() => {
    // Propagates into recordAnimation via signal.throwIfAborted() and ffmpeg.terminate()
    useExportStore.getState().controller?.abort();
  }, []);

  return { startExport, cancel };
}
