// Phase 2 worker boundary contract — types only in Phase 1

export interface RasterWorkerRequest {
  type: 'rasterize';
  /** Frame time in seconds */
  frameTime: number;
  width: number;
  height: number;
}

export interface RasterWorkerResponse {
  type: 'frame';
  /**
   * Transferable zero-copy — use in postMessage([response], [response.bitmap])
   *
   * NOTE: ImageBitmap is a browser global type, present via DOM lib in tsconfig.base.json.
   * If this package is ever tested in a Node environment without DOM lib, change this type
   * to `unknown` and cast at call sites in packages/ui.
   */
  bitmap: ImageBitmap;
  frameTime: number;
}
