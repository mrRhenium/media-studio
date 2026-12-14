/// <reference lib="webworker" />
import { Tensor, env, pipeline } from "@huggingface/transformers";
import { DEVICE_DTYPE, type CaptionDevice } from "@/lib/video/caption-options";

/**
 * Speech to text on this device (a small Whisper model). The model files are downloaded once from the model
 * host and kept in the browser's cache (when the browser has one); the audio itself never leaves the phone.
 */
env.allowLocalModels = false;

export type CaptionIn =
  | { type: "load"; model: string; device: CaptionDevice }
  /** Which language is spoken in this sound (up to 30 seconds). */
  | {
      type: "detect";
      model: string;
      device: CaptionDevice;
      audio: Float32Array;
    }
  | {
      type: "run";
      model: string;
      device: CaptionDevice;
      audio: Float32Array;
      language: string | null;
    };

export type CaptionOut =
  /** The worker's code has loaded and it is listening (anything sent before this would be lost). */
  | { type: "up" }
  /** Something happened while loading (a file was asked for, some bytes came): proof that it is not stuck. */
  | { type: "alive" }
  | { type: "download"; fraction: number; loaded: number; total: number }
  | { type: "ready" }
  /** The model's code for the language it hears most likely ("hi", "en", ...). */
  | { type: "language"; code: string }
  | {
      type: "done";
      chunks: Array<{ text: string; timestamp: [number, number | null] }>;
    }
  | { type: "error"; message: string };

const post = (m: CaptionOut) => (self as unknown as Worker).postMessage(m);

type Recognizer = ((
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{
  chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
  text: string;
}>) & {
  dispose: () => Promise<void>;
  processor: (audio: Float32Array) => Promise<{ input_features: Tensor }>;
  model: ((inputs: Record<string, Tensor>) => Promise<{ logits: Tensor }>) & {
    generation_config: {
      lang_to_id?: Record<string, number>;
      decoder_start_token_id: number;
    };
  };
};

/**
 * Which language is spoken: the model is asked for the first word of its answer, which is always the language
 * (Whisper writes "<|hi|>", "<|en|>" ... before the words), and the likeliest one is taken.
 */
async function detect(run: Recognizer, audio: Float32Array) {
  const config = run.model.generation_config;
  const langs = Object.entries(config.lang_to_id ?? {});
  if (langs.length === 0) return "en";
  const { input_features } = await run.processor(audio);
  const start = new Tensor(
    "int64",
    BigInt64Array.from([BigInt(config.decoder_start_token_id)]),
    [1, 1],
  );
  const { logits } = await run.model({
    input_features,
    decoder_input_ids: start,
  });
  // On the graphics chip the scores come as half-precision numbers, which are read as full ones first.
  const scores = (logits.type === "float32" ? logits : logits.to("float32"))
    .data as Float32Array;
  let best = langs[0];
  for (const l of langs) if (scores[l[1]] > scores[best[1]]) best = l;
  return best[0].replace(/[<|>]/g, "");
}

/** The model stays loaded between requests, so captions made again (or a second video) start at once. */
let loaded: { model: string; device: CaptionDevice; run: Recognizer } | null =
  null;

async function load(model: string, device: CaptionDevice): Promise<Recognizer> {
  if (loaded?.model === model && loaded.device === device) return loaded.run;
  // One model at a time: a phone has no memory for two.
  const old = loaded;
  loaded = null;
  await old?.run.dispose().catch(() => undefined);
  const files = new Map<string, { loaded: number; total: number }>();
  const run = (await pipeline("automatic-speech-recognition", model, {
    device,
    dtype: DEVICE_DTYPE[device],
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
  loaded = { model, device, run };
  return run;
}

self.onmessage = async (e: MessageEvent<CaptionIn>) => {
  const m = e.data;
  try {
    const run = await load(m.model, m.device);
    if (m.type === "load") {
      post({ type: "ready" });
      return;
    }
    if (m.type === "detect") {
      post({ type: "language", code: await detect(run, m.audio) });
      return;
    }
    // The caller sends at most 30 seconds at a time, which the model reads in one go.
    const out = await run(m.audio, {
      return_timestamps: true,
      task: "transcribe",
      // Always set: without it the model takes the speech to be English (and translates anything else).
      language: m.language ?? "en",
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

// Tells the page that this code is running, so a worker that started the wrong code (or none) is noticed at once
// instead of looking like a download that never begins.
post({ type: "up" });
