import type { Limits } from "@/constants/limits";
import { decodeBlob, probeDuration } from "@/lib/audio/decode";
import { Mp3Session } from "@/lib/audio/mp3-client";
import { computePeaks } from "@/lib/audio/peaks";
import { saveAudioFile } from "@/lib/storage/file-store";
import { hasRoomFor, isQuotaError } from "@/lib/storage/space";
import { formatTime, uid } from "@/lib/utils/format";
import type { Clip, FileMeta } from "@/types";

export type ImportErrorCode = "unsupported" | "too_long" | "total_too_long" | "no_space" | "failed";

export class ImportError extends Error {
  constructor(
    public code: ImportErrorCode,
    public fileName: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ImportResult {
  clip: Clip;
  meta: FileMeta;
  peaks: Uint8Array;
}

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|3gp)$/i;
const toInt16 = (x: number) => (x > 1 ? 32767 : x < -1 ? -32768 : x * 32767);

/** Turns decoded audio into an MP3 file (used to keep only the sound of a video). */
async function encodeToMp3(buffer: AudioBuffer, kbps: number): Promise<Blob> {
  const session = await Mp3Session.start(buffer.sampleRate, kbps);
  try {
    const left = buffer.getChannelData(0);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
    const step = buffer.sampleRate * 30;
    for (let pos = 0; pos < buffer.length; pos += step) {
      const n = Math.min(step, buffer.length - pos);
      const L = new Int16Array(n);
      const R = new Int16Array(n);
      for (let i = 0; i < n; i++) {
        L[i] = toInt16(left[pos + i]);
        R[i] = toInt16(right[pos + i]);
      }
      await session.push(L, R);
    }
    return await session.finish();
  } catch (err) {
    session.cancel();
    throw err;
  }
}

/**
 * Checks, decodes and saves one picked file. Nothing is kept unless every step succeeds.
 * Video files keep only their sound (saved as MP3), which saves a lot of space.
 */
export async function importFile(
  file: File,
  projectId: string,
  opts: { limits: Limits; currentTotalSeconds: number },
): Promise<ImportResult> {
  const { limits, currentTotalSeconds } = opts;
  const isVideo = file.type.startsWith("video/") || (!file.type && VIDEO_EXT.test(file.name));
  const baseName = file.name.replace(/\.[^.]+$/, "").trim() || "Audio";

  const checkLength = (seconds: number) => {
    if (seconds > limits.clipMinutes * 60) {
      throw new ImportError(
        "too_long",
        file.name,
        `"${file.name}" is ${formatTime(seconds)} long. This device can handle clips up to ${limits.clipMinutes} minutes.`,
      );
    }
    if (currentTotalSeconds + seconds > limits.totalMinutes * 60) {
      throw new ImportError(
        "total_too_long",
        file.name,
        `Adding "${file.name}" would make the mix longer than ${limits.totalMinutes} minutes, the most this device can handle.`,
      );
    }
  };

  const probed = await probeDuration(file);
  if (probed !== null) checkLength(probed);
  else if (file.size > 300 * 1024 * 1024) {
    throw new ImportError("too_long", file.name, `"${file.name}" is too large for this device.`);
  }

  const needed = isVideo ? (probed ? (probed * 192_000) / 8 : 20 * 1024 * 1024) : file.size;
  if (!(await hasRoomFor(needed))) throw new ImportError("no_space", file.name, "Not enough space.");

  let buffer: AudioBuffer | null;
  try {
    buffer = await decodeBlob(file);
  } catch (err) {
    if (err instanceof RangeError) {
      throw new ImportError("too_long", file.name, `"${file.name}" is too big for this device to open.`);
    }
    throw new ImportError(
      "unsupported",
      file.name,
      `"${file.name}" can't be read on this browser. Try an MP3, M4A or WAV file.`,
    );
  }

  const duration = buffer.duration;
  checkLength(duration);
  const peaks = computePeaks(buffer);

  let blob: Blob = file;
  let type = file.type || "audio/mpeg";
  let fileName = file.name;
  if (isVideo) {
    try {
      blob = await encodeToMp3(buffer, 192);
    } catch {
      throw new ImportError("failed", file.name, `Couldn't extract the sound from "${file.name}".`);
    }
    type = "audio/mpeg";
    fileName = `${baseName}.mp3`;
  }
  buffer = null; // free the decoded audio before saving

  const id = uid();
  let meta: FileMeta;
  try {
    meta = await saveAudioFile({ id, projectId, name: fileName, type, size: blob.size, duration }, blob, peaks);
  } catch (err) {
    if (isQuotaError(err)) throw new ImportError("no_space", file.name, "Not enough space.");
    throw new ImportError("failed", file.name, `Couldn't save "${file.name}" on this device.`);
  }

  const clip: Clip = {
    id: uid(),
    fileId: meta.id,
    name: baseName,
    sourceDuration: duration,
    start: 0,
    end: duration,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
  };
  return { clip, meta, peaks };
}
