import { EXPORT_SAMPLE_RATE, EXPORT_SEGMENT_SECONDS } from "@/constants/limits";
import { decodeBlob } from "@/lib/audio/decode";
import { Mp3Session } from "@/lib/audio/mp3-client";
import { buildWav, interleave } from "@/lib/audio/wav";
import { getAudioBlob } from "@/lib/storage/file-store";
import { overlapsOf } from "@/lib/audio/crossfade";
import { HighPass } from "@/lib/audio/filter";
import { clipGain } from "@/lib/clip";
import type { Clip, ExportFormat } from "@/types";

export interface RenderOptions {
  clips: Clip[];
  format: ExportFormat;
  kbps: number;
  /** Seconds the end of each clip overlaps the start of the next (missing or 0 = joined end to end). */
  crossfade?: number;
  onProgress: (fraction: number) => void;
  signal?: AbortSignal;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const toInt16 = (x: number) => (x > 1 ? 32767 : x < -1 ? -32768 : x * 32767);

function abortError() {
  return new DOMException("Export cancelled", "AbortError");
}

/**
 * Joins the clips in order into one MP3 or WAV file.
 * Memory stays low: one clip is decoded at a time and turned into the file in ~30 s pieces,
 * and each piece is encoded (MP3 in a worker) before the next is made.
 */
export async function renderMix({ clips, format, kbps, crossfade = 0, onProgress, signal }: RenderOptions): Promise<Blob> {
  const total = clips.reduce((sum, c) => sum + Math.max(0, c.end - c.start), 0);
  if (total <= 0) throw new Error("There is nothing to export.");

  const segment = EXPORT_SAMPLE_RATE * EXPORT_SEGMENT_SECONDS;
  const wavParts: Int16Array[] = [];
  const mp3 = format === "mp3" ? await Mp3Session.start(EXPORT_SAMPLE_RATE, kbps) : null;
  let done = 0;
  // Smoothed joins: the end of a clip is held back here (a pair of channels) until the next clip's start is mixed into it.
  const over = overlapsOf(
    clips.map((c) => Math.max(0, c.end - c.start)),
    crossfade,
  );
  let carry: [Float32Array, Float32Array] | null = null;

  try {
    for (const [index, clip] of clips.entries()) {
      if (signal?.aborted) throw abortError();

      let buffer: AudioBuffer | null;
      try {
        buffer = await decodeBlob(await getAudioBlob(clip.fileId));
      } catch {
        throw new Error(`Couldn't read "${clip.name}". Remove it and add the file again.`);
      }

      const rate = buffer.sampleRate;
      const from = Math.max(0, Math.round(clip.start * rate));
      const to = Math.min(buffer.length, Math.round(clip.end * rate));
      const count = Math.max(0, to - from);
      const length = count / rate;
      const headN = carry ? carry[0].length : 0;
      const tailN = Math.min(
        index < over.length ? Math.round(over[index] * rate) : 0,
        Math.floor(count / 2.5),
      );
      // A fade at a smoothed join is the join itself.
      const fadeIn = headN > 0 ? 0 : Math.min(clip.fadeIn, length / 2);
      const fadeOut = tailN > 0 ? 0 : Math.min(clip.fadeOut, length / 2);
      const left = buffer.getChannelData(0);
      const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
      const held: [Float32Array, Float32Array] | null =
        tailN > 0 ? [new Float32Array(tailN), new Float32Array(tailN)] : null;

      const hpL = clip.clean ? new HighPass(rate) : null;
      const hpR = clip.clean ? new HighPass(rate) : null;
      for (let pos = from; pos < to; pos += segment) {
        if (signal?.aborted) throw abortError();
        const n = Math.min(segment, to - pos);
        const L = new Int16Array(n);
        const R = new Int16Array(n);
        let m = 0; // samples that go out now (the held-back end does not)
        for (let i = 0; i < n; i++) {
          const k = pos + i - from;
          const t = k / rate;
          let gain = clipGain(clip);
          if (fadeIn > 0 && t < fadeIn) gain *= t / fadeIn;
          const remaining = length - t;
          if (fadeOut > 0 && remaining < fadeOut) gain *= remaining / fadeOut;
          const l = left[pos + i];
          const r = right[pos + i];
          let lv = (hpL ? hpL.process(l) : l) * gain;
          let rv = (hpR ? hpR.process(r) : r) * gain;
          if (held && k >= count - tailN) {
            held[0][k - (count - tailN)] = lv;
            held[1][k - (count - tailN)] = rv;
            continue;
          }
          if (carry && k < headN) {
            // Equal-power crossfade: the old end fades out as the new start fades in.
            const x = ((k + 0.5) / headN) * (Math.PI / 2);
            lv = carry[0][k] * Math.cos(x) + lv * Math.sin(x);
            rv = carry[1][k] * Math.cos(x) + rv * Math.sin(x);
          }
          L[m] = toInt16(lv);
          R[m] = toInt16(rv);
          m++;
        }
        if (m > 0) {
          const outL = m === n ? L : L.slice(0, m);
          const outR = m === n ? R : R.slice(0, m);
          if (mp3) await mp3.push(outL, outR);
          else {
            wavParts.push(interleave(outL, outR));
            await tick();
          }
        }
        done += n / rate;
        onProgress(Math.min(1, done / total));
      }
      carry = held;
      buffer = null; // let the decoded audio be freed before the next clip
    }

    if (signal?.aborted) throw abortError();
    // A held-back end with no clip after it (the next one was empty): let it out rather than lose it.
    if (carry) {
      const [cl, cr] = carry;
      const L = Int16Array.from(cl, toInt16);
      const R = Int16Array.from(cr, toInt16);
      if (mp3) await mp3.push(L, R);
      else wavParts.push(interleave(L, R));
    }
    return mp3 ? await mp3.finish() : buildWav(wavParts, EXPORT_SAMPLE_RATE, 2);
  } catch (err) {
    mp3?.cancel();
    throw err;
  }
}
