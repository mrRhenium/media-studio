/** Talks to the MP3 worker: send PCM chunks one at a time, get an MP3 file back. */

type Out =
  | { type: "ready" }
  | { type: "ack" }
  | { type: "data"; buf: ArrayBuffer }
  | { type: "done" }
  | { type: "error"; message: string };

function createWorker(): Worker {
  return new Worker(new URL("../../workers/mp3.worker.ts", import.meta.url), { type: "module" });
}

/** Loads the worker script once while idle, so it is cached for offline use. */
export function warmMp3Worker(): void {
  try {
    createWorker().terminate();
  } catch {
    /* not supported here; export will report it */
  }
}

export class Mp3Session {
  private parts: Uint8Array[] = [];
  private waiting: { resolve: () => void; reject: (e: Error) => void } | null = null;
  private failure: Error | null = null;

  private constructor(private worker: Worker) {
    worker.onmessage = (e: MessageEvent<Out>) => {
      const m = e.data;
      if (m.type === "data") this.parts.push(new Uint8Array(m.buf));
      else if (m.type === "ack" || m.type === "done" || m.type === "ready") this.settle();
      else if (m.type === "error") this.fail(new Error(m.message));
    };
    worker.onerror = () => this.fail(new Error("The MP3 encoder stopped unexpectedly."));
  }

  static async start(sampleRate: number, kbps: number): Promise<Mp3Session> {
    const session = new Mp3Session(createWorker());
    await session.send({ type: "init", sampleRate, kbps });
    return session;
  }

  private settle() {
    const w = this.waiting;
    this.waiting = null;
    w?.resolve();
  }

  private fail(err: Error) {
    this.failure = err;
    const w = this.waiting;
    this.waiting = null;
    w?.reject(err);
  }

  private send(message: unknown, transfer: Transferable[] = []): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.waiting = { resolve, reject };
      this.worker.postMessage(message, transfer);
    });
  }

  /** Resolves when the chunk is encoded, which keeps memory use flat. The arrays are handed to the worker. */
  push(left: Int16Array, right: Int16Array): Promise<void> {
    return this.send({ type: "chunk", left: left.buffer, right: right.buffer }, [left.buffer, right.buffer]);
  }

  async finish(): Promise<Blob> {
    await this.send({ type: "finish" });
    this.worker.terminate();
    return new Blob(this.parts.map((p) => p as BlobPart), { type: "audio/mpeg" });
  }

  cancel() {
    this.worker.terminate();
    this.parts = [];
  }
}
