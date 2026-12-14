import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";
import { clipLength, clipSpeed, clipStarts } from "@/lib/clip";
import { getAudioBlob } from "@/lib/storage/file-store";
import type { Cue } from "@/lib/video/srt";
import type { Clip } from "@/types";
import {
  CAPTION_MODELS,
  MAX_CAPTION_SECONDS,
  LANGUAGE_CODES,
  captionDevice,
  hasModel,
  languageName,
  turnOffGpu,
  type CaptionDevice,
  type CaptionModel,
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

/** Where the window that starts at `at` ends: about 28 s on, at the quietest moment near there (or the end). */
export function windowEnd(audio: Float32Array, at: number): number {
  const len = audio.length;
  const win = WINDOW * RATE;
  if (len - at <= win + SEARCH * RATE) return len;
  const hop = Math.round(RATE * 0.05);
  let end = at + win;
  let best = Infinity;
  for (let t = at + win - SEARCH * RATE; t <= at + win; t += hop) {
    let sum = 0;
    for (let i = t; i < Math.min(len, t + hop); i++) sum += audio[i] * audio[i];
    if (sum < best) {
      best = sum;
      end = t + hop;
    }
  }
  return end;
}

/**
 * Where the speech is, as [start, end) sample ranges. The sound is measured in 20 ms steps; a step counts as speech
 * when it is clearly louder than the quiet background of this clip (its 10% quietest steps). Pauses under a second
 * stay inside the speech, and every range gets a little margin so no word is clipped.
 */
export function speechSpans(audio: Float32Array): Array<[number, number]> {
  const frame = Math.round(RATE * 0.02);
  const frames = Math.floor(audio.length / frame);
  if (frames === 0) return [];
  const db = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * frame; i < (f + 1) * frame; i++)
      sum += audio[i] * audio[i];
    db[f] = 10 * Math.log10(sum / frame + 1e-10);
  }
  const floor = Float32Array.from(db).sort()[Math.floor(frames * 0.1)];
  const threshold = Math.min(-40, Math.max(-60, floor + 10));
  const spans: Array<[number, number]> = [];
  const gap = 1 / 0.02;
  for (let f = 0; f < frames; f++) {
    if (db[f] <= threshold) continue;
    const last = spans[spans.length - 1];
    if (last && f - last[1] <= gap) last[1] = f + 1;
    else spans.push([f, f + 1]);
  }
  const pad = Math.round(RATE * 0.3);
  const out: Array<[number, number]> = [];
  for (const [a, b] of spans) {
    const from = Math.max(0, a * frame - pad);
    const to = Math.min(audio.length, b * frame + pad);
    const last = out[out.length - 1];
    if (last && from <= last[1]) last[1] = to;
    else out.push([from, to]);
  }
  return out;
}

/** A piece of kept speech: where it sits in the packed sound and in the clip, in samples. */
type Piece = { packed: number; source: number; length: number };

/**
 * The clip's sound with long silences cut down to a short pause, so the model (which is slow) only listens to the
 * speech. `pieces` maps times in the packed sound back to the clip.
 */
export function packSpeech(audio: Float32Array): {
  packed: Float32Array;
  pieces: Piece[];
} {
  const spans = speechSpans(audio);
  // A second of quiet: with less the model runs a sentence on across the cut, onto the speech after it.
  const pause = Math.round(RATE * 1);
  const length = spans.reduce((s, [a, b]) => s + (b - a), 0);
  const packed = new Float32Array(
    length + pause * Math.max(0, spans.length - 1),
  );
  const pieces: Piece[] = [];
  let at = 0;
  for (const [a, b] of spans) {
    packed.set(audio.subarray(a, b), at);
    pieces.push({ packed: at, source: a, length: b - a });
    at += b - a + pause;
  }
  return { packed, pieces };
}

/**
 * A caption line's times in the packed sound (seconds) as times in the clip. A time inside a cut-down pause goes to
 * the next piece of speech when it starts the line, and to the end of the piece before when it ends it. A line is
 * kept to one piece, the one it mostly falls in, so it never stays on screen through a silence (the model often runs
 * a caption on to where the next speech starts).
 */
export function unpackCue(
  pieces: Piece[],
  a: number,
  b: number,
): [number, number] {
  if (pieces.length === 0) return [a, b];
  const find = (t: number) => {
    const k = t * RATE;
    let i = 0;
    while (i + 1 < pieces.length && k >= pieces[i + 1].packed) i++;
    return { i, into: k - pieces[i].packed };
  };
  const endOf = (p: Piece) => (p.source + p.length) / RATE;
  const s = find(a);
  const sp = pieces[s.i];
  // Past this piece's end: in the pause after it, so the caption starts with the next piece.
  let start =
    s.into > sp.length && s.i + 1 < pieces.length
      ? pieces[s.i + 1].source / RATE
      : (sp.source + Math.min(s.into, sp.length)) / RATE;
  const e = find(b);
  const ep = pieces[e.i];
  let end =
    e.into > ep.length ? endOf(ep) : (ep.source + Math.max(0, e.into)) / RATE;
  if (e.i > s.i) {
    if (sp.packed + sp.length - a * RATE >= e.into) end = endOf(sp);
    else start = ep.source / RATE;
  }
  // A line that falls inside a pause keeps its length, shown with the speech after it.
  if (end - start < 0.1) end = start + Math.max(0.1, b - a);
  return [start, end];
}

class StallError extends Error {}

/** How long the model download may go without any sign of life before it is given up on. */
const STALL_MS = 25000;
/** A loaded model is let go after this long unused, to give the phone its memory back. */
const IDLE_MS = 5 * 60 * 1000;

/** Set while captions are being made; still there when the page loads again = the page died (out of memory). */
const RUNNING_KEY = "kinistudio-captions-running";

/** A phone or tablet (touch screen): its page gets much less memory than a computer's. */
function isPhone() {
  try {
    return (
      navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches
    );
  } catch {
    return false;
  }
}

/**
 * The speech worker, kept between caption runs with its model loaded (loading takes seconds, even from the cache).
 * Requests go one at a time; `fail` rejects the one waiting when the worker is stopped.
 */
type Engine = {
  worker: Worker;
  up: Promise<void>;
  fail?: (err: Error) => void;
  idle?: ReturnType<typeof setTimeout>;
};

let engine: Engine | null = null;
let queue: Promise<unknown> = Promise.resolve();
let running = 0;

/** Runs `job` after the jobs before it, so two of them never talk to the worker at once. */
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = async () => {
    running++;
    try {
      return await job();
    } finally {
      running--;
    }
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

function start(): Engine {
  if (engine) {
    clearTimeout(engine.idle);
    return engine;
  }
  const worker = new Worker(
    new URL("../../workers/captions.worker.ts", import.meta.url),
    { type: "module" },
  );
  const e: Engine = { worker, up: Promise.resolve() };
  // Nothing is sent until the worker says the speech code is running (see the end of captions.worker.ts).
  e.up = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          new Error(
            "The speech tool didn't start. Reload the page and try again.",
          ),
        ),
      STALL_MS,
    );
    e.fail = (err) => {
      clearTimeout(timer);
      reject(err);
    };
    worker.onmessage = (m: MessageEvent<CaptionOut>) => {
      if (m.data.type !== "up") return;
      clearTimeout(timer);
      e.fail = undefined;
      resolve();
    };
    worker.onerror = (m) => {
      clearTimeout(timer);
      reject(new Error(m.message || "The speech tool couldn't start."));
    };
  });
  e.up.catch(() => stopEngine(e));
  engine = e;
  return e;
}

/** Stops the worker (its model goes with it); whatever was waiting on it fails with `reason`. */
function stopEngine(e: Engine | null = engine, reason?: Error) {
  if (!e) return;
  clearTimeout(e.idle);
  e.worker.terminate();
  e.fail?.(reason ?? new DOMException("Cancelled", "AbortError"));
  if (engine === e) engine = null;
}

/** Lets the loaded model go now (the editor closed). The next captions start the worker again. */
export function releaseCaptions() {
  stopEngine();
}

/**
 * Sends one message and waits for the answer. `onSign` is called for every sign of life from the worker; with
 * `stallMs` set, no sign for that long fails it with a StallError (a download that hangs must not wait forever).
 */
function ask(
  e: Engine,
  msg: CaptionIn,
  onSign?: (m: CaptionOut) => void,
  stallMs?: number,
) {
  return new Promise<CaptionOut>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = () => {
      clearTimeout(timer);
      e.fail = undefined;
      e.worker.onmessage = null;
    };
    const arm = () => {
      if (!stallMs) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        end();
        reject(new StallError("stalled"));
      }, stallMs);
    };
    e.fail = (err) => {
      end();
      reject(err);
    };
    e.worker.onmessage = (m: MessageEvent<CaptionOut>) => {
      arm();
      if (m.data.type === "download" || m.data.type === "alive")
        onSign?.(m.data);
      else if (m.data.type === "error") {
        end();
        reject(new Error(m.data.message));
      } else if (m.data.type !== "up") {
        end();
        resolve(m.data);
      }
    };
    e.worker.onerror = (m) => {
      end();
      reject(new Error(m.message || "The speech tool stopped unexpectedly."));
      stopEngine(e);
    };
    e.worker.onmessageerror = () => {
      end();
      reject(new Error("The speech tool stopped unexpectedly."));
    };
    arm();
    e.worker.postMessage(msg);
  });
}

/** Lets the worker go after a while unused (the timer is cleared when it is used again). */
function rest(e: Engine) {
  clearTimeout(e.idle);
  e.idle = setTimeout(() => {
    if (running === 0) stopEngine(e);
  }, IDLE_MS);
}

/**
 * Loads the model ahead of time when the captions panel opens, so the button works at once; only when the model
 * is already on the phone (a download is never started without the button).
 */
export function prepareCaptions(id: CaptionModel) {
  const model = CAPTION_MODELS.find((m) => m.id === id)!.model;
  void serial(async () => {
    const device = await captionDevice();
    if (!(await hasModel(model, device))) return;
    const e = start();
    await e.up;
    await ask(e, { type: "load", model, device }, undefined, STALL_MS);
    rest(e);
  }).catch(() => undefined);
}

/**
 * Turns the speech in the clips into captions timed on the video (clips are read one after another, and a clip's
 * speed is taken into account). `status` tells what is happening and how far along it is (0 to 1).
 */
export function transcribeClips(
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
    return Promise.reject(
      new Error(
        `Captions work on up to ${MAX_CAPTION_SECONDS / 60} minutes of video at a time. Trim the video or make it in parts.`,
      ),
    );
  status("Starting the speech tool…", 0);
  return serial(async () => {
    // The last try never finished and the page was reloaded: it ran out of memory. Go the gentle way this time:
    // the processor instead of the graphics chip, and a fresh model every window.
    let gentle = false;
    try {
      gentle = sessionStorage.getItem(RUNNING_KEY) !== null;
      sessionStorage.setItem(RUNNING_KEY, String(Date.now()));
    } catch {
      /* no session storage: no crash memory */
    }
    // The graphics chip is NOT turned off here: for the Best model it is the lighter path (its files are about
    // 190 MB against 240 MB, and the weights sit on the graphics chip instead of in the page's memory).
    if (gentle)
      status("The last try ran out of memory. Going the gentle way…", 0);
    const device = await captionDevice();
    try {
      const out = await transcribeOn(
        device,
        clips,
        options,
        status,
        signal,
        gentle,
      );
      return out;
    } catch (err) {
      if (device !== "webgpu" || signal.aborted || err instanceof StallError)
        throw err;
      // The graphics chip failed (some phones' drivers can't run the model): do it on the processor instead, and
      // keep to the processor on this phone from then on, once that has worked.
      stopEngine();
      const out = await transcribeOn(
        "wasm",
        clips,
        options,
        status,
        signal,
        gentle,
      );
      turnOffGpu();
      return out;
    } finally {
      // Finished, failed or cancelled: the page is alive, so the next run is not a "after a crash" run.
      try {
        sessionStorage.removeItem(RUNNING_KEY);
      } catch {
        /* nothing to clear */
      }
    }
  });
}

async function transcribeOn(
  device: CaptionDevice,
  clips: Clip[],
  options: CaptionOptions,
  status: (message: string, fraction: number) => void,
  signal: AbortSignal,
  gentle = false,
) {
  const total = clips.reduce((s, c) => s + (c.end - c.start), 0);
  const model = CAPTION_MODELS.find((m) => m.id === options.model)!.model;
  // Auto-detect: the language is found from the first stretch of speech, then used for the whole video.
  let language: string | null =
    options.language === "auto"
      ? null
      : (LANGUAGE_CODES[options.language] ?? options.language);
  const stop = () => {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  };
  stop();
  let e = start();
  const abort = () => stopEngine(e);
  signal.addEventListener("abort", abort);
  // A phone has little memory, and the speech model grows a little with every window it listens to: a fresh model
  // every few windows keeps it from piling up (a computer needs no such thing).
  const fresh = gentle ? 1 : isPhone() ? 4 : 0;
  let heard = 0;
  const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

  const load = async () => {
    await e.up;
    stop();
    try {
      await ask(
        e,
        { type: "load", model, device },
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
      if (err instanceof StallError) {
        stopEngine(e);
        throw new StallError(
          "The speech model is not downloading. Check your internet connection (it needs to reach huggingface.co once) and try again.",
        );
      }
      throw err;
    }
    stop();
  };

  try {
    status("Starting the speech tool…", 0);
    status("Loading the speech model…", 0);
    await load();
    const cues: Cue[] = [];
    const starts = clipStarts(clips); // where each clip starts in the video
    let done = 0;
    for (const [i, clip] of clips.entries()) {
      stop();
      const seconds = clip.end - clip.start;
      status(
        `Reading the sound… clip ${i + 1} of ${clips.length}`,
        0.15 + (0.85 * done) / total,
      );
      let audio: Float32Array | null = await clipAudio(clip);
      const loud = audio.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const timeline = starts[i];
      const speed = clipSpeed(clip);
      const length = clipLength(clip);
      // Only the speech is listened to: long silences are cut down first (see packSpeech).
      const { packed, pieces } =
        audio.length > RATE && loud > 0.005
          ? packSpeech(audio)
          : { packed: new Float32Array(0), pieces: [] };
      // Only the packed speech is needed from here on: let the whole clip's sound go (it can be tens of MB).
      audio = null;
      const progress = (at: number) =>
        0.15 +
        (0.85 * (done + (seconds * at) / Math.max(1, packed.length))) / total;
      // Windows of about 28 s, one after another. A sentence the model hears running on past the cut is left
      // for the next window, which then starts where that sentence starts (so it is neither cut nor written twice).
      let from = 0;
      while (packed.length > RATE * 0.3 && from < packed.length - RATE * 0.3) {
        stop();
        const to = windowEnd(packed, from);
        const last = to >= packed.length;
        // The model also hears a few seconds past the cut, so the last words of the window are not treated as the
        // end of the recording (they get dropped otherwise).
        const part = packed.slice(
          from,
          Math.min(packed.length, to + LOOKAHEAD * RATE),
        );
        const offset = from / RATE;
        const cut = (to - from) / RATE;
        let next = to;
        status(
          `Listening… ${Math.round(progress(from) * 100)}%`,
          progress(from),
        );
        if (part.reduce((m, v) => Math.max(m, Math.abs(v)), 0) >= 0.005) {
          if (!language) {
            status("Finding the language…", progress(from));
            const found = await ask(e, {
              type: "detect",
              model,
              device,
              audio: part.subarray(0, 30 * RATE),
            });
            stop();
            language = found.type === "language" ? found.code : "en";
          }
          const out = await ask(e, {
            type: "run",
            model,
            device,
            audio: part,
            language,
          });
          stop();
          if (fresh && ++heard % fresh === 0 && to < packed.length) {
            status("Freeing memory…", progress(to));
            stopEngine(e);
            e = start();
            await load();
          }
          const chunks = out.type === "done" ? out.chunks : [];
          for (const [k, c] of chunks.entries()) {
            const text = c.text.trim();
            const [a, b] = [
              c.timestamp[0],
              c.timestamp[1] ?? part.length / RATE,
            ];
            // What starts past the cut belongs to the next window.
            if (a >= cut - 0.05) break;
            if (!last && b > cut + 0.3) {
              if (k > 0) {
                next = from + Math.round(a * RATE);
                break;
              }
              // One sentence fills the whole window: keep it, and go on after it.
              next = from + Math.round(b * RATE);
            }
            if (!text) continue;
            // Split into lines in the packed sound (where the time is all speech), then each line goes back to the
            // clip.
            for (const line of splitCue({
              start: offset + a,
              end: offset + b,
              text,
            })) {
              const [x, y] = unpackCue(pieces, line.start, line.end);
              const start = timeline + Math.min(length, x / speed);
              const end = timeline + Math.min(length, y / speed);
              if (end - start > 0.1) cues.push({ start, end, text: line.text });
            }
          }
        }
        // Always forward, by at least a few seconds.
        from = last ? packed.length : Math.max(next, from + 5 * RATE);
      }
      done += seconds;
    }
    status("Done", 1);
    return { cues, language: languageName(language ?? "en") };
  } finally {
    signal.removeEventListener("abort", abort);
    if (engine === e) rest(e);
  }
}
