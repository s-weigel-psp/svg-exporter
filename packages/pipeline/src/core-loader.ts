// Module-level cache — loaded once per browser session (D-05)
let cachedCoreURLs: { coreURL: string; wasmURL: string; workerURL?: string } | null = null;

export function getCoreBasePath(): string {
  return (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated)
    ? '/ffmpeg-mt'
    : '/ffmpeg';
}

export async function loadFfmpegCore(
  onProgress: (bytesReceived: number, total: number) => void,
  signal: AbortSignal,
): Promise<{ coreURL: string; wasmURL: string; workerURL?: string }> {
  if (cachedCoreURLs) return cachedCoreURLs;

  const base = getCoreBasePath();
  const isMT = base === '/ffmpeg-mt';

  async function fetchWithProgress(path: string, mime: string): Promise<string> {
    const res = await fetch(path, { signal });
    if (!res.ok) throw new Error(`Failed to fetch ${path}: ${res.status}`);
    const total = Number(res.headers.get('content-length') ?? 0);
    const reader = res.body!.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onProgress(received, total);
    }
    const blob = new Blob(chunks, { type: mime });
    return URL.createObjectURL(blob);
  }

  const coreURL = await fetchWithProgress(`${base}/ffmpeg-core.js`, 'text/javascript');
  const wasmURL = await fetchWithProgress(`${base}/ffmpeg-core.wasm`, 'application/wasm');
  const workerURL = isMT
    ? await fetchWithProgress(`${base}/ffmpeg-core.worker.js`, 'text/javascript')
    : undefined;

  cachedCoreURLs = { coreURL, wasmURL, workerURL };
  return cachedCoreURLs;
}
