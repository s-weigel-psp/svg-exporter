export type ExportFormat = 'mp4' | 'gif';
export type ResolutionPreset = 'native' | '720p' | '1080p' | '4k';
export type ExportPhase = 'rendering' | 'encoding';

export interface EncoderConfig {
  format: ExportFormat;
  fps: number;
  resolution: ResolutionPreset;
  viewBox: { width: number; height: number } | null;
  intrinsicSize: { width: number; height: number } | null;
  coreURLs: { coreURL: string; wasmURL: string; workerURL?: string };
  onProgress: (phase: ExportPhase, pct: number) => void;
  signal: AbortSignal;
}

export interface Encoder {
  init(config: EncoderConfig): Promise<{ width: number; height: number }>;
  writeFrame(bitmap: ImageBitmap, frameIndex: number): Promise<void>;
  finalize(): Promise<Uint8Array>;
  dispose(): Promise<void>;
}
