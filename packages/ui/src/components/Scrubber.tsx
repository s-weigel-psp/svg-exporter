import { useRef } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import type { DurationResult } from '@svg-exporter/core';
import { usePlayback } from '../hooks/usePlayback.js';

interface ScrubberProps {
  svgEl: SVGSVGElement;
  duration: DurationResult;
}

export function Scrubber({ svgEl, duration }: ScrubberProps) {
  const { isPlaying, currentTime, play, pause, restart, seekTo } = usePlayback(svgEl, duration.duration);
  const wasPlayingRef = useRef<boolean>(false);

  return (
    <div className="flex items-center gap-3 px-0 py-3 w-full">
      {/* Play/Pause button */}
      <button
        aria-pressed={isPlaying}
        aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-100 hover:text-sky-400 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 rounded"
        onClick={isPlaying ? pause : play}
      >
        {isPlaying ? <Pause size={20} /> : <Play size={20} />}
      </button>
      {/* Restart button */}
      <button
        aria-label="Restart animation"
        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-400 hover:text-gray-100 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 rounded"
        onClick={restart}
      >
        <RotateCcw size={16} />
      </button>
      {/* Range input */}
      <input
        type="range"
        className="flex-1 accent-sky-500"
        min={0}
        max={duration.duration}
        step={0.016}
        value={currentTime}
        aria-label="Animation timeline"
        aria-valuemin={0}
        aria-valuemax={duration.duration}
        aria-valuenow={currentTime}
        aria-valuetext={`${currentTime.toFixed(1)}s`}
        onMouseDown={() => { wasPlayingRef.current = isPlaying; pause(); }}
        onTouchStart={() => { wasPlayingRef.current = isPlaying; pause(); }}
        onChange={e => seekTo(parseFloat(e.target.value))}
        onMouseUp={() => { if (wasPlayingRef.current) play(); }}
        onTouchEnd={() => { if (wasPlayingRef.current) play(); }}
        readOnly={false}
      />
      {/* Time readout */}
      <span className="text-xs font-medium text-gray-400 whitespace-nowrap">
        {duration.method === 'fallback' && (
          <span
            className="text-amber-400 mr-1"
            title="Duration estimated — LCM exceeded time budget — using longest animation duration"
          >⚠</span>
        )}
        {currentTime.toFixed(1)}s / {duration.duration.toFixed(1)}s
      </span>
    </div>
  );
}
