import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_VERY_HIGH,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
} from "mediabunny";
import { MAX_PHOTO_SECONDS, MAX_REVERSE_SECONDS } from "@/constants/limits";
import { decodeBlob } from "@/lib/audio/decode";
import { getAudioBlob } from "@/lib/storage/file-store";

/*
 * Small videos made from a clip or a photo, so the editor can treat them like any other clip: a frozen picture that lasts a
 * few seconds, and a clip played backwards. Both are made on this device and saved as new files.
 */

const FPS = 30;
const SAMPLE_RATE = 48000;
/**
 * Longest side of the pictures that are made. 1080p, so a reversed clip keeps the detail the clip it came from
 * has: anything smaller quietly softens it, which is the same fault the export had. A freeze frame and a photo
 * already use this size (`PHOTO_MAX_SIDE`).
 */
const MAX_SIDE = 1920;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const aborted = () => new DOMException("Canceled", "AbortError");

async function openVideo(fileId: string) {
  const input = new Input({
    source: new BlobSource(await getAudioBlob(fileId)),
    formats: ALL_FORMATS,
  });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode()))
    throw new Error("This browser can't read this video.");
  const scale = Math.min(
    1,
    MAX_SIDE / Math.max(track.displayWidth, track.displayHeight),
  );
  const width = even(track.displayWidth * scale);
  const height = even(track.displayHeight * scale);
  return { input, track, width, height };
}

async function newVideoOutput(
  width: number,
  height: number,
  quality = QUALITY_HIGH,
) {
  const format = new Mp4OutputFormat();
  const codec = await getFirstEncodableVideoCodec(
    format.getSupportedVideoCodecs(),
    { width, height, quality },
  );
  if (!codec) throw new Error("This browser can't make this video.");
  const target = new BufferTarget();
  const output = new Output({ format, target });
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Couldn't prepare the picture.");
  const source = new CanvasSource(canvas, { codec, quality });
  output.addVideoTrack(source);
  return { format, output, target, canvas, g, source };
}

const asFile = (target: BufferTarget, name: string) => {
  const buffer = target.buffer;
  if (!buffer) throw new Error("Couldn't finish the video.");
  return new File([buffer], name, { type: "video/mp4" });
};

/** One picture of a video, held still for `seconds` (a freeze frame). It has no sound. */
export async function freezeFrameFile(opts: {
  fileId: string;
  /** Where in the file to take the picture, in seconds. */
  time: number;
  seconds: number;
}): Promise<File> {
  const { track, width, height } = await openVideo(opts.fileId);
  const sink = new CanvasSink(track, { width, height, fit: "fill" });
  const shot = await sink.getCanvas(Math.max(0, opts.time));
  if (!shot) throw new Error("Couldn't take a picture from the video here.");
  const out = await newVideoOutput(width, height);
  out.g.drawImage(shot.canvas, 0, 0, width, height);
  await out.output.start();
  const frames = Math.max(2, Math.round(opts.seconds * FPS));
  for (let i = 0; i < frames; i++) await out.source.add(i / FPS, 1 / FPS);
  await out.output.finalize();
  return asFile(out.target, "Freeze frame.mp4");
}

/**
 * One picture of a video as a PNG, for a freeze frame on a video on top: it becomes a picture on top, whose length
 * can be changed. Taken at the video's own size (up to the largest a video is saved at).
 */
export async function freezeFrameImage(opts: {
  fileId: string;
  time: number;
}): Promise<File> {
  const { track } = await openVideo(opts.fileId);
  const scale = Math.min(
    1,
    PHOTO_MAX_SIDE / Math.max(track.displayWidth, track.displayHeight),
  );
  const width = even(track.displayWidth * scale);
  const height = even(track.displayHeight * scale);
  const sink = new CanvasSink(track, { width, height, fit: "fill" });
  const shot = await sink.getCanvas(Math.max(0, opts.time));
  if (!shot) throw new Error("Couldn't take a picture from the video here.");
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Couldn't prepare the picture.");
  g.drawImage(shot.canvas, 0, 0, width, height);
  const png = await canvas.convertToBlob({ type: "image/png" });
  return new File([png], "Freeze frame.png", { type: "image/png" });
}

/** Longest side of a photo clip: the largest size a video is saved at. */
const PHOTO_MAX_SIDE = 1920;
/** A photo does not move, so its file needs very few pictures (the export adds the rest). */
const PHOTO_FPS = 2;

/**
 * A photo as a silent video that holds it still, so it can be a clip on the timeline like any other. The file is
 * the longest a photo can be shown; the clip uses only as much of it as it needs.
 */
export async function photoClipFile(image: Blob, name: string): Promise<File> {
  // Turns the picture upright first (phones store rotation beside the pixels).
  const bmp = await createImageBitmap(image, {
    imageOrientation: "from-image",
  });
  try {
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bmp.width, bmp.height));
    const width = even(bmp.width * scale);
    const height = even(bmp.height * scale);
    const out = await newVideoOutput(width, height, QUALITY_VERY_HIGH);
    // See-through parts of a picture show black, the same as the bars round a video.
    out.g.fillStyle = "#000";
    out.g.fillRect(0, 0, width, height);
    out.g.imageSmoothingQuality = "high";
    out.g.drawImage(bmp, 0, 0, width, height);
    await out.output.start();
    for (let i = 0; i < MAX_PHOTO_SECONDS * PHOTO_FPS; i++)
      await out.source.add(i / PHOTO_FPS, 1 / PHOTO_FPS);
    await out.output.finalize();
    return asFile(out.target, `${name}.mp4`);
  } finally {
    bmp.close();
  }
}

/** The part `start`..`end` of a video, played backwards (picture and sound). */
export async function reverseVideoFile(opts: {
  fileId: string;
  start: number;
  end: number;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}): Promise<File> {
  const { start, end, signal } = opts;
  if (end - start > MAX_REVERSE_SECONDS)
    throw new Error(
      `Reverse works on clips up to ${MAX_REVERSE_SECONDS} seconds. Trim or split this clip first.`,
    );
  const { track, width, height } = await openVideo(opts.fileId);
  const sink = new CanvasSink(track, { width, height, fit: "fill" });

  // Pass 1: read the frames forward and keep each as a small JPEG (a whole clip as pictures would not fit in memory).
  const frames: Array<{ jpeg: Blob; at: number; length: number }> = [];
  const scratch = new OffscreenCanvas(width, height);
  const sg = scratch.getContext("2d");
  if (!sg) throw new Error("Couldn't prepare the picture.");
  for await (const f of sink.canvases(start, end)) {
    if (signal?.aborted) throw aborted();
    sg.drawImage(f.canvas, 0, 0, width, height);
    const jpeg = await scratch.convertToBlob({
      type: "image/jpeg",
      quality: 0.95,
    });
    frames.push({ jpeg, at: Math.max(start, f.timestamp), length: f.duration });
    opts.onProgress?.(
      Math.min(0.45, ((f.timestamp - start) / (end - start)) * 0.45),
    );
  }
  if (frames.length === 0) throw new Error("There is nothing to reverse here.");

  // Pass 2: play them back from the last to the first.
  const out = await newVideoOutput(width, height);
  const audioCodec = await getFirstEncodableAudioCodec(
    out.format.getSupportedAudioCodecs(),
    { numberOfChannels: 2, sampleRate: SAMPLE_RATE, quality: QUALITY_HIGH },
  );
  const audio = audioCodec
    ? new AudioBufferSource({ codec: audioCodec, quality: QUALITY_HIGH })
    : null;
  if (audio) out.output.addAudioTrack(audio);
  await out.output.start();

  // The sound and the pictures are fed at the same time: the file is written in time order, so one waits for the other.
  const feedSound = async () => {
    if (!audio) return;
    try {
      const buf = await decodeBlob(
        await getAudioBlob(opts.fileId),
        SAMPLE_RATE,
      );
      const from = Math.max(0, Math.round(start * SAMPLE_RATE));
      const to = Math.min(buf.length, Math.round(end * SAMPLE_RATE));
      const n = Math.max(0, to - from);
      if (n > 0) {
        const rev = new AudioBuffer({
          length: n,
          numberOfChannels: 2,
          sampleRate: SAMPLE_RATE,
        });
        for (let c = 0; c < 2; c++) {
          const src = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1));
          const dst = new Float32Array(n);
          for (let i = 0; i < n; i++) dst[i] = src[to - 1 - i];
          rev.copyToChannel(dst, c);
        }
        await audio.add(rev);
      }
    } catch {
      /* a video with no sound of its own stays silent */
    }
  };
  const feedPictures = async () => {
    for (let j = frames.length - 1, k = 0; j >= 0; j--, k++) {
      if (signal?.aborted) throw aborted();
      const f = frames[j];
      const bmp = await createImageBitmap(f.jpeg);
      out.g.drawImage(bmp, 0, 0, width, height);
      bmp.close();
      // A frame that was shown at [at, at + length] is shown at [end - at - length, end - at] backwards.
      const when = Math.max(0, end - f.at - f.length);
      await out.source.add(when, Math.max(1 / 120, f.length));
      opts.onProgress?.(0.45 + 0.55 * ((k + 1) / frames.length));
    }
  };
  await Promise.all([feedSound(), feedPictures()]);
  await out.output.finalize();
  return asFile(out.target, "Reversed.mp4");
}
