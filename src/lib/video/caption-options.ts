// Small and free of heavy imports: the panel uses these without loading the speech code.

/**
 * The speech models, from small and fast to big and accurate (a larger first download, and slower). Only the
 * biggest writes Hindi and the other Indian languages in their own script: the two smaller ones turn that speech
 * into English instead.
 */
export const CAPTION_MODELS = [
  {
    id: "fast",
    label: "Fast",
    model: "Xenova/whisper-tiny",
    size: "about 40 MB",
    gpuSize: "about 60 MB",
  },
  {
    id: "better",
    label: "Better",
    model: "Xenova/whisper-base",
    size: "about 80 MB",
    gpuSize: "about 105 MB",
  },
  {
    id: "best",
    label: "Best",
    model: "Xenova/whisper-small",
    size: "about 250 MB",
    gpuSize: "about 310 MB",
  },
] as const;

/**
 * Where the model runs: on the graphics chip (WebGPU, several times faster) or on the processor (WebAssembly,
 * works everywhere). Each needs its own model files: the graphics chip uses half-precision ones.
 */
export type CaptionDevice = "webgpu" | "wasm";

/** The model files for each, as the speech library names them. */
export const DEVICE_DTYPE = {
  webgpu: { encoder_model: "fp16", decoder_model_merged: "q4f16" },
  wasm: { encoder_model: "q8", decoder_model_merged: "q8" },
} as const;

/** The two model files each chip uses (the rest of a model's files are small and shared). */
const MODEL_FILES: Record<CaptionDevice, readonly string[]> = {
  webgpu: ["encoder_model_fp16.onnx", "decoder_model_merged_q4f16.onnx"],
  wasm: ["encoder_model_quantized.onnx", "decoder_model_merged_quantized.onnx"],
};

/**
 * Set when the graphics chip itself failed once on this phone, so it is not tried again. The "-2" is on purpose:
 * one version wrote the old key after any out-of-memory crash, which wrongly pushed the Best model onto the
 * heavier processor path for good. Those old flags are ignored.
 */
const GPU_OFF_KEY = "kinistudio-captions-gpu-off-2";

let deviceCheck: Promise<CaptionDevice> | null = null;

/**
 * The graphics chip, when this browser has WebGPU with half-precision maths (needed by the smaller model files)
 * and it has not failed here before; otherwise the processor.
 */
export function captionDevice(): Promise<CaptionDevice> {
  deviceCheck ??= (async () => {
    try {
      if (localStorage.getItem(GPU_OFF_KEY)) return "wasm";
      const gpu = (
        navigator as Navigator & {
          gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> };
        }
      ).gpu;
      const adapter = await gpu?.requestAdapter();
      return adapter?.features.has("shader-f16") ? "webgpu" : "wasm";
    } catch {
      return "wasm";
    }
  })();
  return deviceCheck;
}

/** The graphics chip failed (a driver problem): use the processor from now on, on this phone. */
export function turnOffGpu() {
  try {
    localStorage.setItem(GPU_OFF_KEY, "1");
  } catch {
    /* private mode: it is still off for this visit */
  }
  deviceCheck = Promise.resolve("wasm");
}

/**
 * True when this is a small-memory phone that the Best model may be too heavy for: its files alone are about
 * 240 MB on the processor, and the browser needs room for a copy while it loads. Chrome on Android tells us how
 * much memory the phone has (rounded, and never above 8); other browsers say nothing, and then we don't warn.
 */
export function tightOnMemory(): boolean {
  try {
    const gb = (navigator as Navigator & { deviceMemory?: number })
      .deviceMemory;
    return typeof gb === "number" && gb <= 4;
  } catch {
    return false;
  }
}

/** Where the speech library keeps the downloaded model files (the browser's Cache Storage). */
const MODEL_CACHE = "transformers-cache";

/** True when this model's files for this device were downloaded before, so loading it needs no internet. */
export async function hasModel(model: string, device: CaptionDevice) {
  try {
    if (typeof caches === "undefined" || !(await caches.has(MODEL_CACHE)))
      return false;
    const keys = await (await caches.open(MODEL_CACHE)).keys();
    return MODEL_FILES[device].every((f) =>
      keys.some((k) => k.url.includes(`/${model}/`) && k.url.endsWith(`/${f}`)),
    );
  } catch {
    return false;
  }
}

/** A downloaded model: which quality it is, how much space it takes, and for which chip it was downloaded. */
export type SpeechModelInfo = {
  id: (typeof CAPTION_MODELS)[number]["id"];
  label: string;
  /** The model's name on the model host, e.g. "Xenova/whisper-tiny". */
  model: string;
  bytes: number;
  /** The chips it is fully downloaded for. */
  devices: CaptionDevice[];
  /** The chips it has only one of its two files for (a download that was stopped). */
  partial: CaptionDevice[];
  /** Model files this app no longer uses (left by an older version), in bytes; counted in `bytes`. */
  unused: number;
};

/**
 * The downloaded speech models, Fast to Best (only those on the phone), and the space taken by files that belong to
 * no model (`other`: the speech engine's own code, shared by all of them).
 */
export async function speechModels(): Promise<{
  models: SpeechModelInfo[];
  other: number;
}> {
  const models: SpeechModelInfo[] = [];
  let other = 0;
  if (typeof caches === "undefined" || !(await caches.has(MODEL_CACHE)))
    return { models, other };
  const cache = await caches.open(MODEL_CACHE);
  const found = new Map<string, SpeechModelInfo & { files: Set<string> }>();
  for (const req of await cache.keys()) {
    const res = await cache.match(req);
    if (!res) continue;
    const length = Number(res.headers.get("content-length"));
    const bytes = length > 0 ? length : (await res.blob()).size;
    const m = CAPTION_MODELS.find((c) => req.url.includes(`/${c.model}/`));
    if (!m) {
      other += bytes;
      continue;
    }
    const info = found.get(m.id) ?? {
      id: m.id,
      label: m.label,
      model: m.model,
      bytes: 0,
      devices: [],
      partial: [],
      unused: 0,
      files: new Set<string>(),
    };
    info.bytes += bytes;
    const name = req.url.split("/").pop() ?? "";
    if (name.endsWith(".onnx")) {
      info.files.add(name);
      if (
        !MODEL_FILES.webgpu.includes(name) &&
        !MODEL_FILES.wasm.includes(name)
      )
        info.unused += bytes;
    }
    found.set(m.id, info);
  }
  for (const m of CAPTION_MODELS) {
    const info = found.get(m.id);
    if (!info) continue;
    const { files, ...rest } = info;
    for (const d of ["webgpu", "wasm"] as const) {
      const have = MODEL_FILES[d].filter((f) => files.has(f)).length;
      if (have === MODEL_FILES[d].length) rest.devices.push(d);
      else if (have > 0) rest.partial.push(d);
    }
    models.push(rest);
  }
  return { models, other };
}

/**
 * The languages each quality writes in their own words (from the language list). Fast and Better turn Hindi and the
 * other Indian languages into English; Best writes them all.
 */
export function modelLanguages(id: CaptionModel): string[] {
  return CAPTION_LANGUAGES.filter(
    ([code]) => code !== "auto" && (id === "best" || !NEEDS_BEST.has(code)),
  ).map(([, name]) => name);
}

/** How much space the downloaded speech models take, in bytes (0 when there are none). */
export async function speechModelBytes(): Promise<number> {
  const { models, other } = await speechModels();
  return models.reduce((s, m) => s + m.bytes, other);
}

/** Deletes one downloaded model (all its files, for both chips). The next captions with it download it again. */
export async function removeSpeechModel(model: string) {
  if (typeof caches === "undefined" || !(await caches.has(MODEL_CACHE))) return;
  const cache = await caches.open(MODEL_CACHE);
  for (const req of await cache.keys())
    if (req.url.includes(`/${model}/`)) await cache.delete(req);
}

/** Deletes every downloaded speech model. The next captions download the chosen one again. */
export async function removeSpeechModels() {
  if (typeof caches !== "undefined") await caches.delete(MODEL_CACHE);
}

export type CaptionModel = (typeof CAPTION_MODELS)[number]["id"];

/** Languages offered (the model also guesses by itself with "Auto"). The value is what the model expects. */
export const CAPTION_LANGUAGES: Array<[string, string]> = [
  ["auto", "Auto-detect"],
  ["english", "English"],
  ["hindi", "Hindi"],
  ["urdu", "Urdu"],
  ["bengali", "Bengali"],
  ["tamil", "Tamil"],
  ["telugu", "Telugu"],
  ["marathi", "Marathi"],
  ["gujarati", "Gujarati"],
  ["punjabi", "Punjabi"],
  ["spanish", "Spanish"],
  ["french", "French"],
  ["arabic", "Arabic"],
  ["portuguese", "Portuguese"],
  ["indonesian", "Indonesian"],
];

/** The code the speech model gives for each language offered (what Auto-detect finds). */
export const LANGUAGE_CODES: Record<string, string> = {
  english: "en",
  hindi: "hi",
  urdu: "ur",
  bengali: "bn",
  tamil: "ta",
  telugu: "te",
  marathi: "mr",
  gujarati: "gu",
  punjabi: "pa",
  spanish: "es",
  french: "fr",
  arabic: "ar",
  portuguese: "pt",
  indonesian: "id",
};

/** Languages the Fast and Better models write in English instead (they need Best). */
export const NEEDS_BEST = new Set([
  "hindi",
  "urdu",
  "bengali",
  "tamil",
  "telugu",
  "marathi",
  "gujarati",
  "punjabi",
]);

/** The name of a language from the speech model's code (the code itself for one that is not offered). */
export const languageName = (code: string) =>
  Object.entries(LANGUAGE_CODES).find(([, c]) => c === code)?.[0] ?? code;

/** Most speech that is turned into captions at once, in seconds (the work is done on the phone and takes a while). */
export const MAX_CAPTION_SECONDS = 600;
export interface CaptionOptions {
  model: CaptionModel;
  language: string;
}
