// Module-level cache — loaded once per browser session (D-05).
// CR-02: URLs are revoked on abort/error during loading to prevent memory leaks.
// Do NOT call releaseFfmpegCore() on every encoder dispose — only on app unmount
// or explicit user request. The cached URLs remain valid for subsequent encoder
// init() calls after dispose(), per @ffmpeg/ffmpeg docs. (WR-04)
let cachedCoreURLs: { coreURL: string; wasmURL: string; workerURL?: string } | null = null;

export function getCoreBasePath(): string {
  return (typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated)
    ? '/ffmpeg-mt'
    : '/ffmpeg';
}

/**
 * Revoke all cached Blob URLs and clear the cache. Call only on app unmount
 * or when the user explicitly wants to free encoder memory. NOT on encoder dispose().
 */
export function releaseFfmpegCore(): void {
  if (!cachedCoreURLs) return;
  URL.revokeObjectURL(cachedCoreURLs.coreURL);
  URL.revokeObjectURL(cachedCoreURLs.wasmURL);
  if (cachedCoreURLs.workerURL) URL.revokeObjectURL(cachedCoreURLs.workerURL);
  cachedCoreURLs = null;
}

export async function loadFfmpegCore(
  onProgress: (bytesReceived: number, total: number) => void,
  signal: AbortSignal,
): Promise<{ coreURL: string; wasmURL: string; workerURL?: string }> {
  if (cachedCoreURLs) return cachedCoreURLs;

  const base = getCoreBasePath();
  const isMT = base === '/ffmpeg-mt';

  // Track every Blob URL created so we can revoke them on abort or error
  // before the cache is populated (CR-02: prevent orphaned Blob URL leaks).
  const created: string[] = [];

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
    const url = URL.createObjectURL(blob);
    created.push(url);
    return url;
  }

  try {
    const coreURL = await fetchWithProgress(`${base}/ffmpeg-core.js`, 'text/javascript');
    const wasmURL = await fetchWithProgress(`${base}/ffmpeg-core.wasm`, 'application/wasm');
    const workerURL = isMT
      ? await fetchWithProgress(`${base}/ffmpeg-core.worker.js`, 'text/javascript')
      : undefined;

    cachedCoreURLs = { coreURL, wasmURL, workerURL };
    return cachedCoreURLs;
  } catch (err) {
    // Revoke any Blob URLs created before the failure/abort to prevent leaks (CR-02)
    created.forEach(u => URL.revokeObjectURL(u));
    throw err;
  }
}
