/// <reference lib="webworker" />
import { RawImage, env, pipeline } from "@huggingface/transformers";
import { solidify } from "@/lib/video/matte";

/**
 * Cutting the background away from a picture, on this device. The model (MODNet, about 6 MB) is downloaded once
 * from the model host and kept in the browser's cache; the picture itself never leaves the phone.
 *
 * It runs on the processor on purpose: a picture is cut out once, not many times a second, so the seconds saved
 * by the graphics chip are not worth the driver trouble it brings on phones.
 */
env.allowLocalModels = false;

const MODEL = "Xenova/modnet";

export type CutoutIn = { type: "load" } | { type: "cut"; picture: Blob };

export type CutoutOut =
  /** The worker's code is running and listening. */
  | { type: "up" }
  /** Something happened while loading: proof that it is not stuck. */
  | { type: "alive" }
  | { type: "download"; fraction: number; loaded: number; total: number }
  | { type: "ready" }
  /** The picture with its background taken away, as a PNG (PNG keeps the see-through parts). */
  | { type: "done"; picture: Blob }
  | { type: "error"; message: string };

const post = (m: CutoutOut) => (self as unknown as Worker).postMessage(m);

type Remover = ((image: RawImage) => Promise<RawImage | RawImage[]>) & {
  dispose: () => Promise<void>;
};

let loaded: Remover | null = null;

async function load(): Promise<Remover> {
  if (loaded) return loaded;
  const files = new Map<string, { loaded: number; total: number }>();
  loaded = (await pipeline("background-removal", MODEL, {
    device: "wasm",
    dtype: "q8",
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
  })) as unknown as Remover;
  return loaded;
}

/** Lets the model go, so the phone has its memory back. */
export function release() {
  const old = loaded;
  loaded = null;
  void old?.dispose().catch(() => undefined);
}

self.onmessage = async (e: MessageEvent<CutoutIn>) => {
  const m = e.data;
  try {
    const remove = await load();
    if (m.type === "load") {
      post({ type: "ready" });
      return;
    }
    const image = await RawImage.fromBlob(m.picture);
    // Some versions hand back one picture, others a list of them.
    const result = await remove(image);
    const out = Array.isArray(result) ? result[0] : result;
    if (!out) throw new Error("The cut-out tool gave nothing back.");
    // The model often leaves the middle of the subject half see-through; this closes those patches.
    solidify(out);
    const picture: Blob = await out.toBlob("image/png");
    post({ type: "done", picture });
  } catch (err) {
    post({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};

// Tells the page that this code is running, so a worker that started the wrong code is noticed at once.
post({ type: "up" });
