import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";
import { clipLength, clipSpeed } from "@/lib/clip";
import { getAudioBlob } from "@/lib/storage/file-store";
import type { Cue } from "@/lib/video/srt";
import type { Clip } from "@/types";
import {
  CAPTION_MODELS,
  MAX_CAPTION_SECONDS,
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
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(
      clip.start,
      clip.end,
    )) {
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

/**
 * Turns the speech in the clips into captions timed on the video (clips are read one after another, and a clip's
 * speed is taken into account). `status` tells what is happening and how far along it is (0 to 1).
 */
export async function transcribeClips(
  clips: Clip[],
  options: CaptionOptions,
  status: (message: string, fraction: number) => void,
  signal: AbortSignal,
): Promise<Cue[]> {
  const total = clips.reduce((s, c) => s + (c.end - c.start), 0);
  if (total > MAX_CAPTION_SECONDS)
    throw new Error(
      `Captions work on up to ${MAX_CAPTION_SECONDS / 60} minutes of video at a time. Trim the video or make it in parts.`,
    );
  const model = CAPTION_MODELS.find((m) => m.id === options.model)!.model;
  const language = options.language === "auto" ? null : options.language;
  const worker = new Worker(new URL("../../workers/captions.worker.ts", import.meta.url), {
    type: "module",
  });
  const abort = () => worker.terminate();
  signal.addEventListener("abort", abort);
  const ask = (msg: CaptionIn, onDownload?: (f: number) => void) =>
    new Promise<CaptionOut>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<CaptionOut>) => {
        if (e.data.type === "download") onDownload?.(e.data.fraction);
        else if (e.data.type === "error") reject(new Error(e.data.message));
        else resolve(e.data);
      };
      worker.onerror = () => reject(new Error("The speech tool stopped unexpectedly."));
      worker.postMessage(msg);
    });
  const stop = () => {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  };

  try {
    status("Getting the speech model ready…", 0);
    await ask({ type: "load", model }, (f) =>
      status(`Downloading the speech model… ${Math.round(f * 100)}%`, f * 0.15),
    );
    stop();
    const cues: Cue[] = [];
    let timeline = 0; // where the clip starts in the video
    let done = 0;
    for (const [i, clip] of clips.entries()) {
      stop();
      status(`Listening… clip ${i + 1} of ${clips.length}`, 0.15 + (0.85 * done) / total);
      const audio = await clipAudio(clip);
      const loud = audio.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      if (audio.length > RATE && loud > 0.005) {
        const out = await ask({ type: "run", model, audio, language });
        stop();
        if (out.type === "done") {
          const speed = clipSpeed(clip);
          const length = clipLength(clip);
          for (const c of out.chunks) {
            const text = c.text.trim();
            if (!text) continue;
            const a = timeline + Math.min(length, c.timestamp[0] / speed);
            const b = timeline + Math.min(length, (c.timestamp[1] ?? audio.length / RATE) / speed);
            if (b - a > 0.1) cues.push(...splitCue({ start: a, end: b, text }));
          }
        }
      }
      timeline += clipLength(clip);
      done += clip.end - clip.start;
    }
    status("Done", 1);
    return cues;
  } finally {
    signal.removeEventListener("abort", abort);
    worker.terminate();
  }
}
