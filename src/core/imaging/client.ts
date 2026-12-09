import type { Gray } from "./filters";
import type { StyleParams } from "./pipeline";
import type { WorkerRequest, WorkerResponse } from "./worker";

export interface StyleResult {
  ink: Gray;
  ms: number;
}

/** Fila de um trabalho por vez num Web Worker, como no plano de arquitetura. */
export class StyleWorkerClient {
  private worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (r: StyleResult) => void; reject: (e: Error) => void }
  >();

  constructor() {
    this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      if (msg.ok) {
        entry.resolve({
          ink: { data: msg.ink, width: msg.width, height: msg.height },
          ms: msg.ms,
        });
      } else {
        entry.reject(new Error(msg.error));
      }
    };
  }

  run(image: ImageData, params: StyleParams, referenceSide?: number): Promise<StyleResult> {
    const id = this.nextId++;
    // Copia os pixels para poder transferir sem esvaziar a imagem original.
    const rgba = new Uint8ClampedArray(image.data);
    const req: WorkerRequest = {
      id,
      rgba,
      width: image.width,
      height: image.height,
      params,
      referenceSide,
    };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage(req, [rgba.buffer]);
    });
  }

  terminate(): void {
    this.worker.terminate();
    for (const { reject } of this.pending.values()) reject(new Error("Worker encerrado."));
    this.pending.clear();
  }
}
