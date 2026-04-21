import { useState, useRef, useCallback, useEffect } from 'react';

export interface UsePlaybackReturn {
  isPlaying: boolean;
  currentTime: number;
  play: () => void;
  pause: () => void;
  restart: () => void;
  seekTo: (t: number) => void;
}

export function usePlayback(svgEl: SVGSVGElement | null, duration: number): UsePlaybackReturn {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const rafRef = useRef<number | null>(null);

  // rAF loop — reads currentTime from SVG clock
  const tick = useCallback(() => {
    if (!svgEl) return;
    const t = svgEl.getCurrentTime();
    setCurrentTime(t);
    if (t >= duration) {
      // Reached end — pause
      svgEl.pauseAnimations();
      setIsPlaying(false);
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [svgEl, duration]);

  useEffect(() => {
    if (isPlaying && svgEl) {
      rafRef.current = requestAnimationFrame(tick);
    }
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, svgEl, tick]);

  const play = useCallback(() => {
    if (!svgEl) return;
    if (svgEl.getCurrentTime() >= duration) {
      svgEl.setCurrentTime(0);
      setCurrentTime(0);
    }
    svgEl.unpauseAnimations();
    setIsPlaying(true);
  }, [svgEl, duration]);

  const pause = useCallback(() => {
    if (!svgEl) return;
    svgEl.pauseAnimations();
    setIsPlaying(false);
  }, [svgEl]);

  const restart = useCallback(() => {
    if (!svgEl) return;
    svgEl.setCurrentTime(0);
    svgEl.unpauseAnimations();
    setCurrentTime(0);
    setIsPlaying(true);
  }, [svgEl]);

  const seekTo = useCallback((t: number) => {
    if (!svgEl) return;
    svgEl.pauseAnimations();
    svgEl.setCurrentTime(t);
    setCurrentTime(t);
    setIsPlaying(false);
  }, [svgEl]);

  return { isPlaying, currentTime, play, pause, restart, seekTo };
}
