import { Mp3Encoder } from "@breezystack/lamejs";

/** Encodes PCM chunks to MP3 off the main thread, so the screen stays smooth during export. */

type In =
  | { type: "init"; sampleRate: number; kbps: number }
  | { type: "chunk"; left: ArrayBuffer; right: ArrayBuffer }
  | { type: "finish" };

const scope = self as unknown as {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<In>) => void) | null;
};

const BLOCK = 1152 * 16;
let encoder: Mp3Encoder | null = null;

function emit(bytes: Uint8Array) {
  if (bytes.length === 0) return;
  // copy into its own buffer so it can be transferred
  const copy = bytes.slice().buffer;
  scope.postMessage({ type: "data", buf: copy }, [copy]);
}

scope.onmessage = (e) => {
  try {
    const m = e.data;
    if (m.type === "init") {
      encoder = new Mp3Encoder(2, m.sampleRate, m.kbps);
      scope.postMessage({ type: "ready" });
    } else if (m.type === "chunk") {
      if (!encoder) throw new Error("Encoder not started");
      const left = new Int16Array(m.left);
      const right = new Int16Array(m.right);
      for (let i = 0; i < left.length; i += BLOCK) {
        emit(encoder.encodeBuffer(left.subarray(i, i + BLOCK), right.subarray(i, i + BLOCK)));
      }
      scope.postMessage({ type: "ack" });
    } else if (m.type === "finish") {
      if (!encoder) throw new Error("Encoder not started");
      emit(encoder.flush());
      scope.postMessage({ type: "done" });
    }
  } catch (err) {
    scope.postMessage({ type: "error", message: err instanceof Error ? err.message : "Encoding failed" });
  }
};
