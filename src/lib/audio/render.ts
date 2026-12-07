import { EXPORT_SAMPLE_RATE, EXPORT_SEGMENT_SECONDS } from "@/constants/limits";
import { decodeBlob } from "@/lib/audio/decode";
import { Mp3Session } from "@/lib/audio/mp3-client";
import { buildWav, interleave } from "@/lib/audio/wav";
import { getAudioBlob } from "@/lib/storage/file-store";
import type { Clip, ExportFormat } from "@/types";

export interface RenderOptions {
  clips: Clip[];
  format: ExportFormat;
  kbps: number;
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
export async function renderMix({ clips, format, kbps, onProgress, signal }: RenderOptions): Promise<Blob> {
  const total = clips.reduce((sum, c) => sum + Math.max(0, c.end - c.start), 0);
  if (total <= 0) throw new Error("There is nothing to export.");

  const segment = EXPORT_SAMPLE_RATE * EXPORT_SEGMENT_SECONDS;
  const wavParts: Int16Array[] = [];
  const mp3 = format === "mp3" ? await Mp3Session.start(EXPORT_SAMPLE_RATE, kbps) : null;
  let done = 0;

  try {
    for (const clip of clips) {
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
      const length = Math.max(0, to - from) / rate;
      const fadeIn = Math.min(clip.fadeIn, length / 2);
      const fadeOut = Math.min(clip.fadeOut, length / 2);
      const left = buffer.getChannelData(0);
      const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;

      for (let pos = from; pos < to; pos += segment) {
        if (signal?.aborted) throw abortError();
        const n = Math.min(segment, to - pos);
        const L = new Int16Array(n);
        const R = new Int16Array(n);
        for (let i = 0; i < n; i++) {
          const t = (pos + i - from) / rate;
          let gain = clip.volume;
          if (fadeIn > 0 && t < fadeIn) gain *= t / fadeIn;
          const remaining = length - t;
          if (fadeOut > 0 && remaining < fadeOut) gain *= remaining / fadeOut;
          L[i] = toInt16(left[pos + i] * gain);
          R[i] = toInt16(right[pos + i] * gain);
        }
        if (mp3) await mp3.push(L, R);
        else {
          wavParts.push(interleave(L, R));
          await tick();
        }
        done += n / rate;
        onProgress(Math.min(1, done / total));
      }
      buffer = null; // let the decoded audio be freed before the next clip
    }

    if (signal?.aborted) throw abortError();
    return mp3 ? await mp3.finish() : buildWav(wavParts, EXPORT_SAMPLE_RATE, 2);
  } catch (err) {
    mp3?.cancel();
    throw err;
  }
}
