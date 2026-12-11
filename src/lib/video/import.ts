import type { Limits } from "@/constants/limits";
import { ImportError } from "@/lib/audio/import";
import { saveAudioFile } from "@/lib/storage/file-store";
import { hasRoomFor, isQuotaError } from "@/lib/storage/space";
import { formatTime, uid } from "@/lib/utils/format";
import type { Clip, FileMeta } from "@/types";

/** How many preview pictures are kept per video (the filmstrip on cards and in the editor sheets). */
export const THUMB_COUNT = 12;
const THUMB_WIDTH = 192;

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|3gp|mkv)$/i;

export const isVideoFile = (f: File) =>
  f.type.startsWith("video/") || (!f.type && VIDEO_EXT.test(f.name));

interface Opened {
  video: HTMLVideoElement;
  url: string;
  release: () => void;
}

/** Opens a video file in a hidden element so its size and length can be read and frames can be grabbed. */
function open(file: Blob): Promise<Opened> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const release = () => {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => {
      release();
      reject(new Error("timeout"));
    }, 20_000);
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve({ video, url, release });
    };
    video.onerror = () => {
      clearTimeout(timer);
      release();
      reject(new Error("unreadable"));
    };
    video.src = url;
  });
}

function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 4000);
    video.addEventListener("seeked", done);
    video.currentTime = t;
  });
}

/** Grabs evenly spaced frames as small JPEGs. */
async function grabThumbs(video: HTMLVideoElement): Promise<Blob[]> {
  const w = THUMB_WIDTH;
  const h = Math.max(
    1,
    Math.round((w * (video.videoHeight || 9)) / (video.videoWidth || 16)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (!g) return [];
  const out: Blob[] = [];
  const last = Math.max(0, video.duration - 0.05);
  for (let i = 0; i < THUMB_COUNT; i++) {
    const t = Math.min(last, ((i + 0.5) / THUMB_COUNT) * video.duration);
    await seek(video, t);
    g.drawImage(video, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/jpeg", 0.7),
    );
    if (blob) out.push(blob);
  }
  return out;
}

export const isImageFile = (f: File) =>
  /^image\/(png|jpeg|webp|gif|avif)$/.test(f.type) ||
  /\.(png|jpe?g|webp|gif|avif)$/i.test(f.name);

/**
 * Checks and saves one picked picture (for a picture on top). It is kept as it is. A picture has no length of its
 * own, so it is stored with none; the picture on top decides how long it shows.
 */
export async function importImageFile(
  file: File,
  projectId: string,
): Promise<{ meta: FileMeta; width: number; height: number; name: string }> {
  const name = file.name.replace(/\.[^.]+$/, "").trim() || "Picture";
  if (!(await hasRoomFor(file.size)))
    throw new ImportError("no_space", file.name, "Not enough space.");
  let width = 0;
  let height = 0;
  try {
    const bmp = await createImageBitmap(file);
    width = bmp.width;
    height = bmp.height;
    bmp.close();
  } catch {
    /* checked below */
  }
  if (!width || !height)
    throw new ImportError(
      "unsupported",
      file.name,
      `"${file.name}" can't be read on this browser. Try a PNG or JPG picture.`,
    );
  try {
    const meta = await saveAudioFile(
      {
        id: uid(),
        projectId,
        name: file.name,
        type: file.type || "image/png",
        size: file.size,
        duration: 0,
        width,
        height,
      },
      file,
      new Uint8Array(0),
    );
    return { meta, width, height, name };
  } catch (err) {
    if (isQuotaError(err))
      throw new ImportError("no_space", file.name, "Not enough space.");
    throw new ImportError(
      "failed",
      file.name,
      `Couldn't save "${file.name}" on this device.`,
    );
  }
}

export interface VideoImportResult {
  clip: Clip;
  meta: FileMeta;
}

/**
 * Checks and saves one picked video. The file is kept exactly as it is (no re-encoding on import), so
 * nothing is lost and importing is quick. Nothing is stored unless every step succeeds.
 */
export async function importVideoFile(
  file: File,
  projectId: string,
  opts: { limits: Limits; currentTotalSeconds: number },
): Promise<VideoImportResult> {
  const { limits, currentTotalSeconds } = opts;
  const baseName = file.name.replace(/\.[^.]+$/, "").trim() || "Video";

  if (!(await hasRoomFor(file.size)))
    throw new ImportError("no_space", file.name, "Not enough space.");

  let opened: Opened;
  try {
    opened = await open(file);
  } catch {
    throw new ImportError(
      "unsupported",
      file.name,
      `"${file.name}" can't be read on this browser. Try an MP4 (H.264) or WebM video.`,
    );
  }

  try {
    const { video } = opened;
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0 || !video.videoWidth)
      throw new ImportError(
        "unsupported",
        file.name,
        `"${file.name}" can't be read on this browser. Try an MP4 (H.264) or WebM video.`,
      );
    if (duration > limits.clipMinutes * 60)
      throw new ImportError(
        "too_long",
        file.name,
        `"${file.name}" is ${formatTime(duration)} long. This device can handle videos up to ${limits.clipMinutes} minutes.`,
      );
    if (currentTotalSeconds + duration > limits.totalMinutes * 60)
      throw new ImportError(
        "total_too_long",
        file.name,
        `Adding "${file.name}" would make the video longer than ${limits.totalMinutes} minutes, the most this device can handle.`,
      );

    const width = video.videoWidth;
    const height = video.videoHeight;
    const thumbs = await grabThumbs(video);

    const id = uid();
    let meta: FileMeta;
    try {
      meta = await saveAudioFile(
        {
          id,
          projectId,
          name: file.name,
          type: file.type || "video/mp4",
          size: file.size,
          duration,
          width,
          height,
          thumbs,
        },
        file,
        new Uint8Array(0), // no waveform for video
      );
    } catch (err) {
      if (isQuotaError(err))
        throw new ImportError("no_space", file.name, "Not enough space.");
      throw new ImportError(
        "failed",
        file.name,
        `Couldn't save "${file.name}" on this device.`,
      );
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
      width,
      height,
    };
    return { clip, meta };
  } finally {
    opened.release();
  }
}
