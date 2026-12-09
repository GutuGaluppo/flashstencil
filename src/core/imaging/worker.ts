/// <reference lib="webworker" />
import { runStyle, type StyleParams } from "./pipeline";

export interface WorkerRequest {
  id: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
  params: StyleParams;
  referenceSide?: number;
}

export type WorkerResponse =
  | {
      id: number;
      ok: true;
      ink: Float32Array<ArrayBuffer>;
      width: number;
      height: number;
      ms: number;
    }
  | { id: number; ok: false; error: string };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, rgba, width, height, params, referenceSide } = event.data;
  try {
    const t0 = performance.now();
    const out = runStyle(rgba, width, height, params, referenceSide);
    const ms = performance.now() - t0;
    const ink = out.data as Float32Array<ArrayBuffer>;
    const msg: WorkerResponse = { id, ok: true, ink, width, height, ms };
    self.postMessage(msg, [ink.buffer]);
  } catch (e) {
    const msg: WorkerResponse = {
      id,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    };
    self.postMessage(msg);
  }
};
