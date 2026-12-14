import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";
import { clipLength, clipSpeed, clipStarts } from "@/lib/clip";
import { getAudioBlob } from "@/lib/storage/file-store";
import type { Cue } from "@/lib/video/srt";
import type { Clip } from "@/types";
import {
  CAPTION_MODELS,
  MAX_CAPTION_SECONDS,
  LANGUAGE_CODES,
  languageName,
  type CaptionOptions,
} from "@/lib/video/caption-options";
import type { CaptionIn, CaptionOut } from "@/workers/captions.worker";

const RATE = 16000;

/** The sound of a clip's kept part as mono 16 kHz samples, which is what the speech model reads. */
async function clipAudio(clip: Clip): Promise<Float32Array> {
  const input = new Input({
    source: new BlobSource(await getAudioBlob(clip.fileId)),
    formats: ALL_FORMATS,
  });
  try {
    const length = Math.max(1, Math.ceil((clip.end - clip.start) * RATE));
    const sum = new Float32Array(length);
    const count = new Uint16Array(length);
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return new Float32Array(0);
    for await (const { buffer, timestamp } of new AudioBufferSink(
      track,
    ).buffers(clip.start, clip.end)) {
      const rate = buffer.sampleRate;
      const ch = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
        buffer.getChannelData(c),
      );
      for (let i = 0; i < buffer.length; i++) {
        const t = timestamp + i / rate - clip.start;
        if (t < 0) continue;
        const k = Math.floor(t * RATE);
        if (k >= length) break;
        let v = 0;
        for (const d of ch) v += d[i];
        sum[k] += v / ch.length;
        count[k]++;
      }
    }
    for (let k = 0; k < length; k++) if (count[k] > 1) sum[k] /= count[k];
    return sum;
  } finally {
    input.dispose?.();
  }
}

/** Breaks a long line into readable captions of about `max` letters, sharing the time by length. */
export function splitCue(cue: Cue, max = 34): Cue[] {
  const words = cue.text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && (line + " " + w).length > max) {
      lines.push(line);
      line = w;
    } else line = line ? line + " " + w : w;
  }
  if (line) lines.push(line);
  if (lines.length <= 1) return [{ ...cue, text: lines[0] ?? cue.text }];
  const total = lines.reduce((s, l) => s + l.length, 0);
  let at = cue.start;
  return lines.map((l) => {
    const d = ((cue.end - cue.start) * l.length) / total;
    const out = { start: at, end: at + d, text: l };
    at += d;
    return out;
  });
}

/** The model reads up to 30 seconds at a time; windows are a bit shorter and end in a quiet spot, not mid-word. */
const WINDOW = 28;
const SEARCH = 4;
const LOOKAHEAD = 3;

/** Cuts the audio into windows of about 28 s, each ending where the sound is quietest near its end. */
export function planWindows(audio: Float32Array): Array<[number, number]> {
  const len = audio.length;
  const win = WINDOW * RATE;
  const hop = Math.round(RATE * 0.05);
  const out: Array<[number, number]> = [];
  let at = 0;
  while (at < len) {
    let end = Math.min(len, at + win);
    if (len - at > win + SEARCH * RATE) {
      let best = Infinity;
      for (let t = end - SEARCH * RATE; t <= end; t += hop) {
        let sum = 0;
        for (let i = t; i < Math.min(len, t + hop); i++)
          sum += audio[i] * audio[i];
        if (sum < best) {
          best = sum;
          end = t + hop;
        }
      }
    } else end = len;
    out.push([at, end]);
    at = end;
  }
  return out;
}

class StallError extends Error {}

/** How long the model download may go without any sign of life before it is given up on. */
const STALL_MS = 25000;

/**
 * Turns the speech in the clips into captions timed on the video (clips are read one after another, and a clip's
 * speed is taken into account). `status` tells what is happening and how far along it is (0 to 1).
 */
export async function transcribeClips(
  clips: Clip[],
  options: CaptionOptions,
  status: (message: string, fraction: number) => void,
  signal: AbortSignal,
): Promise<{
  cues: Cue[];
  /** The language the captions are in (found by listening when Auto-detect was chosen), as its name. */
  language: string;
}> {
  const total = clips.reduce((s, c) => s + (c.end - c.start), 0);
  if (total > MAX_CAPTION_SECONDS)
    throw new Error(
      `Captions work on up to ${MAX_CAPTION_SECONDS / 60} minutes of video at a time. Trim the video or make it in parts.`,
    );
  const model = CAPTION_MODELS.find((m) => m.id === options.model)!.model;
  // Auto-detect: the language is found from the first stretch of speech, then used for the whole video.
  let language: string | null =
    options.language === "auto"
      ? null
      : (LANGUAGE_CODES[options.language] ?? options.language);
  const worker = new Worker(
    new URL("../../workers/captions.worker.ts", import.meta.url),
    {
      type: "module",
    },
  );
  const abort = () => worker.terminate();
  signal.addEventListener("abort", abort);
  // Nothing is sent until the worker says the speech code is running (see the end of captions.worker.ts).
  const up = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          new Error(
            "The speech tool didn't start. Reload the page and try again.",
          ),
        ),
      STALL_MS,
    );
    worker.onmessage = (e: MessageEvent<CaptionOut>) => {
      if (e.data.type !== "up") return;
      clearTimeout(timer);
      resolve();
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      reject(new Error(e.message || "The speech tool couldn't start."));
    };
  });
  /**
   * Sends one message and waits for the answer. `onSign` is called for every sign of life from the worker; with
   * `stallMs` set, no sign for that long fails it with a StallError (a download that hangs must not wait forever).
   */
  const ask = (
    msg: CaptionIn,
    onSign?: (m: CaptionOut) => void,
    stallMs?: number,
  ) =>
    new Promise<CaptionOut>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const arm = () => {
        if (!stallMs) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          worker.onmessage = null;
          reject(new StallError("stalled"));
        }, stallMs);
      };
      const finish = () => clearTimeout(timer);
      worker.onmessage = (e: MessageEvent<CaptionOut>) => {
        arm();
        if (e.data.type === "download" || e.data.type === "alive")
          onSign?.(e.data);
        else if (e.data.type === "error") {
          finish();
          reject(new Error(e.data.message));
        } else {
          finish();
          resolve(e.data);
        }
      };
      worker.onerror = (e) => {
        finish();
        reject(new Error(e.message || "The speech tool stopped unexpectedly."));
      };
      worker.onmessageerror = () => {
        finish();
        reject(new Error("The speech tool stopped unexpectedly."));
      };
      arm();
      worker.postMessage(msg);
    });
  const stop = () => {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  };
  const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

  try {
    status("Starting the speech tool…", 0);
    await up;
    stop();
    status("Downloading the speech model…", 0);
    try {
      await ask(
        { type: "load", model },
        (m) => {
          if (m.type === "download")
            status(
              `Downloading the speech model… ${mb(m.loaded)} of ${mb(m.total)}`,
              m.fraction * 0.15,
            );
        },
        STALL_MS,
      );
    } catch (err) {
      if (err instanceof StallError)
        throw new Error(
          "The speech model is not downloading. Check your internet connection (it needs to reach huggingface.co once) and try again.",
        );
      throw err;
    }
    stop();
    const cues: Cue[] = [];
    const starts = clipStarts(clips); // where each clip starts in the video
    let done = 0;
    for (const [i, clip] of clips.entries()) {
      stop();
      status(
        `Reading the sound… clip ${i + 1} of ${clips.length}`,
        0.15 + (0.85 * done) / total,
      );
      const audio = await clipAudio(clip);
      const loud = audio.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const timeline = starts[i];
      const speed = clipSpeed(clip);
      const length = clipLength(clip);
      if (audio.length > RATE && loud > 0.005) {
        for (const [from, to] of planWindows(audio)) {
          stop();
          // The model also hears a few seconds past the cut, so the last words of the window are not treated as the
          // end of the recording (they get dropped otherwise); what it hears past the cut is left for the next window.
          const part = audio.slice(
            from,
            Math.min(audio.length, to + LOOKAHEAD * RATE),
          );
          const offset = from / RATE;
          status(
            `Listening… ${Math.round(((done + offset) / total) * 100)}%`,
            0.15 + (0.85 * (done + offset)) / total,
          );
          if (
            to - from < RATE * 0.5 ||
            part.reduce((m, v) => Math.max(m, Math.abs(v)), 0) < 0.005
          )
            continue;
          if (!language) {
            status(
              "Finding the language…",
              0.15 + (0.85 * (done + offset)) / total,
            );
            const found = await ask({
              type: "detect",
              model,
              audio: part.subarray(0, 30 * RATE),
            });
            stop();
            language = found.type === "language" ? found.code : "en";
          }
          const out = await ask({ type: "run", model, audio: part, language });
          stop();
          if (out.type !== "done") continue;
          for (const c of out.chunks) {
            const text = c.text.trim();
            // What starts past the cut belongs to the next window.
            if (!text || c.timestamp[0] >= (to - from) / RATE - 0.05) continue;
            const a =
              timeline + Math.min(length, (offset + c.timestamp[0]) / speed);
            const b =
              timeline +
              Math.min(
                length,
                (offset + (c.timestamp[1] ?? part.length / RATE)) / speed,
              );
            if (b - a > 0.1) cues.push(...splitCue({ start: a, end: b, text }));
          }
        }
      }
      done += clip.end - clip.start;
    }
    status("Done", 1);
    return { cues, language: languageName(language ?? "en") };
  } finally {
    signal.removeEventListener("abort", abort);
    worker.terminate();
  }
}
