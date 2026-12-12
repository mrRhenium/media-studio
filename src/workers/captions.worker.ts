/// <reference lib="webworker" />
import { env, pipeline } from "@huggingface/transformers";

/**
 * Speech to text on this device (a small Whisper model). The model files are downloaded once from the model
 * host and kept in the browser's cache (when the browser has one); the audio itself never leaves the phone.
 */
env.allowLocalModels = false;

export type CaptionIn =
  | { type: "load"; model: string }
  | {
      type: "run";
      model: string;
      audio: Float32Array;
      language: string | null;
    };

export type CaptionOut =
  /** Something happened while loading (a file was asked for, some bytes came): proof that it is not stuck. */
  | { type: "alive" }
  | { type: "download"; fraction: number; loaded: number; total: number }
  | { type: "ready" }
  | {
      type: "done";
      chunks: Array<{ text: string; timestamp: [number, number | null] }>;
    }
  | { type: "error"; message: string };

const post = (m: CaptionOut) => (self as unknown as Worker).postMessage(m);

type Recognizer = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{
  chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
  text: string;
}>;

let loaded: { model: string; run: Recognizer } | null = null;

async function load(model: string): Promise<Recognizer> {
  if (loaded?.model === model) return loaded.run;
  const files = new Map<string, { loaded: number; total: number }>();
  const run = (await pipeline("automatic-speech-recognition", model, {
    progress_callback: (p: {
      status: string;
      file?: string;
      loaded?: number;
      total?: number;
    }) => {
      post({ type: "alive" });
      if (p.status !== "progress" || !p.file || !p.total) return;
      files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
      let done = 0;
      let all = 0;
      for (const f of files.values()) {
        done += f.loaded;
        all += f.total;
      }
      post({
        type: "download",
        fraction: all > 0 ? done / all : 0,
        loaded: done,
        total: all,
      });
    },
  })) as unknown as Recognizer;
  loaded = { model, run };
  return run;
}

self.onmessage = async (e: MessageEvent<CaptionIn>) => {
  const m = e.data;
  try {
    const run = await load(m.model);
    if (m.type === "load") {
      post({ type: "ready" });
      return;
    }
    // The caller sends at most 30 seconds at a time, which the model reads in one go.
    const out = await run(m.audio, {
      return_timestamps: true,
      task: "transcribe",
      ...(m.language ? { language: m.language } : {}),
    });
    post({
      type: "done",
      chunks: out.chunks ?? [{ text: out.text, timestamp: [0, null] }],
    });
  } catch (err) {
    post({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
