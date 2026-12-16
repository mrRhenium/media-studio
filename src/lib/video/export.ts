import { counterFont, drawCounter } from "@/lib/video/counter";
import { pipFileTime, pipLength, pipPose, pipShape } from "@/lib/video/pip";
import {
  colourKeyed,
  keyAdjust,
  keyFx,
  keyMask,
  keyVolume,
} from "@/lib/video/keyframes";
import { applyMask } from "@/lib/video/mask";
import { canvasBlend } from "@/lib/video/blend";
import { paintBackdrop } from "@/lib/video/backdrop";
import { stackOf } from "@/lib/video/layers";
import { cornerRadius } from "@/lib/video/crop";
import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  StreamTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
} from "mediabunny";
import {
  clipLength,
  clipSpeed,
  shownSize,
  videoLength,
} from "@/lib/clip";
import { HighPass } from "@/lib/audio/filter";
import { getAudioBlob } from "@/lib/storage/file-store";
import {
  textFontCss,
  applyFxToPixels,
  clipFilterCss,
  clipFx,
  dissolveGain,
  drawOverlay,
  edgesOf,
  fxAt,
  type EdgeFx,
  overlayActive,
  overlayAt,
  applyChromaKey,
} from "@/lib/video/fx";
import { openVideoTemp } from "@/lib/video/temp";
import { decodeBlob } from "@/lib/audio/decode";
import { Mp3Session } from "@/lib/audio/mp3-client";
import { canvasAspect } from "@/lib/video/ratio";
import type {
  AudioTrack,
  Clip,
  Overlay,
  Pip,
  VideoBackground,
  VideoRatio,
} from "@/types";

export type VideoResolution = "original" | 1080 | 720 | 480;
export type VideoQuality = "low" | "medium" | "high";

export const VIDEO_RESOLUTIONS: Array<[VideoResolution, string]> = [
  ["original", "Original"],
  [1080, "1080p"],
  [720, "720p"],
  [480, "480p"],
];
export const VIDEO_QUALITIES: Array<[VideoQuality, string]> = [
  ["low", "Small"],
  ["medium", "Balanced"],
  ["high", "Best"],
];

const SAMPLE_RATE = 48000;
const CHUNK_SECONDS = 4;
/** Every sound starts and ends with a fade this short, so a hard cut doesn't click. Too short to hear. */
const DECLICK_SECONDS = 0.005;

/** Gain for a tiny fade at both edges of a sound `length` seconds long, at `time` seconds into it. */
const declick = (time: number, length: number) => {
  const edge = Math.min(DECLICK_SECONDS, length / 2);
  return edge > 0
    ? Math.max(0, Math.min(1, time / edge, (length - time) / edge))
    : 1;
};

/** Keeps a sample inside -1..1 by bending loud peaks smoothly instead of cutting them flat (which crackles). */
const softLimit = (x: number) => {
  const m = Math.abs(x);
  if (m <= 0.8) return x;
  return Math.sign(x) * (0.8 + 0.2 * Math.tanh((m - 0.8) / 0.2));
};

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** The picture size of the finished video: the shape of the first clip, no bigger than the chosen size. */
export function outputSize(
  clips: Clip[],
  resolution: VideoResolution,
  shape?: VideoRatio,
) {
  const first = clips.map(shownSize).find(Boolean);
  const cw = first?.width ?? 1280;
  const ch = first?.height ?? 720;
  // The shape comes from the chosen ratio (or the first clip); the size is never more than the first clip has.
  const aspect = canvasAspect(clips, shape);
  const w = aspect;
  const h = 1;
  const portrait = h > w;
  const shortSide = Math.min(cw, ch);
  const target =
    resolution === "original" ? shortSide : Math.min(resolution, shortSide);
  const ratio = Math.max(w, h) / Math.min(w, h);
  const long = even(target * ratio);
  const short = even(target);
  return portrait
    ? { width: short, height: long }
    : { width: long, height: short };
}

/** The pictures a second the finished video is encoded at. */
const EXPORT_FPS = 30;

/**
 * Bits for every pixel of every picture. The speech library's own quality levels work out far too low here
 * (720p "Balanced" came to about 1.5 Mbit/s, where YouTube asks for 5 and a phone camera records 8 to 12), which
 * is what made finished videos look soft. These numbers put "Balanced" at roughly what YouTube asks for and
 * "Best" well above it.
 */
const BITS_PER_PIXEL: Record<VideoQuality, number> = {
  low: 0.07,
  medium: 0.13,
  high: 0.22,
};

/** Newer codecs reach the same look with fewer bits, so they are asked for fewer. */
const CODEC_BITS: Record<string, number> = {
  avc: 1,
  hevc: 0.6,
  vp9: 0.6,
  av1: 0.4,
  vp8: 1.2,
};

/** Bits a second for the picture, from its size, the chosen quality and the codec actually used. */
export function videoBitrate(
  size: { width: number; height: number },
  quality: VideoQuality,
  codec = "avc",
) {
  const perPixel = BITS_PER_PIXEL[quality];
  const codecShare = CODEC_BITS[codec] ?? 1;
  return Math.round(
    size.width * size.height * EXPORT_FPS * perPixel * codecShare,
  );
}

/** Rough size of the finished file, for the summary in the Download sheet. */
export function estimateVideoBytes(
  seconds: number,
  size: { width: number; height: number },
  quality: VideoQuality,
) {
  // Worked out for H.264, the codec nearly every browser picks and the one that needs the most bits.
  return ((videoBitrate(size, quality) + 128_000) * seconds) / 8;
}

export interface VideoExportOptions {
  clips: Clip[];
  /** Text and stickers on top of the picture. */
  overlays?: Overlay[];
  /** Music and voice-overs mixed in with the clips' own sound. */
  audioTracks?: AudioTrack[];
  /** Videos on top of the main one (picture in picture). */
  pips?: Pip[];
  /** The shape of the finished video. */
  ratio?: VideoRatio;
  /** One of several parts made in a row: keep the files of the parts made before it. */
  keepEarlier?: boolean;
  /** What fills the bars around a picture that does not fill the shape (missing = black). */
  background?: VideoBackground;
  resolution: VideoResolution;
  quality: VideoQuality;
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
  /**
   * Only the sound, no picture: "m4a" (an audio file made like the video's sound) or "mp3" (needs `kbps`).
   * The same mix as the video's own sound: clips with speed and fades, music, voice-overs and videos on top.
   */
  audioOnly?: "m4a" | "mp3";
  kbps?: number;
  /** Called with each finished picture before it is encoded. It may stop the export (see `renderStill`). */
  onFrame?: (canvas: OffscreenCanvas) => void | Promise<void>;
  /** No sound at all (used when only a picture is wanted). */
  silent?: boolean;
}

/**
 * Whether this browser can put sound in the video. Safari and some phones can't encode the usual sound
 * formats yet, and then the video comes out silent, so the Download sheet warns about it first.
 */
export async function canEncodeAudio(): Promise<boolean> {
  try {
    if (typeof AudioEncoder === "undefined") return false;
    const codec = await getFirstEncodableAudioCodec(
      new Mp4OutputFormat().getSupportedAudioCodecs(),
      { numberOfChannels: 2, sampleRate: SAMPLE_RATE },
    );
    return !!codec;
  } catch {
    return false;
  }
}

/** Music that is long enough to need a lot of memory while it is mixed in (decoded at 48 kHz stereo). */
export const MAX_TRACK_SECONDS = 20 * 60;

/** Decodes the music and gives back a function that adds its sound to a stretch of the finished video's sound. */
async function prepareTracks(
  tracks: Array<AudioTrack & { optional?: boolean; speed?: number }>,
  check: () => void,
) {
  const parts: Array<{
    t: AudioTrack & { speed?: number };
    a: Float32Array;
    b: Float32Array;
  }> = [];
  for (const t of tracks) {
    if (t.end - t.start <= 0.01) continue;
    check();
    try {
      const buf = await decodeBlob(await getAudioBlob(t.fileId), SAMPLE_RATE);
      const a = buf.getChannelData(0);
      parts.push({
        t,
        a,
        b: buf.numberOfChannels > 1 ? buf.getChannelData(1) : a,
      });
    } catch {
      // A video on top with no sound of its own is fine; music that can't be read is not.
      if (t.optional) continue;
      throw new Error(`The music "${t.name}" can't be read on this browser.`);
    }
  }
  if (parts.length === 0) return null;
  /** Adds the music to samples `from` .. `from + n` of the finished sound. */
  return (l: Float32Array, r: Float32Array, from: number, n: number) => {
    for (const { t, a, b } of parts) {
      // A faster video on top gets through its sound sooner (and higher), like a clip.
      const speed = clipSpeed(t);
      const len = (t.end - t.start) / speed;
      const fi = Math.min(t.fadeIn, len / 2);
      const fo = Math.min(t.fadeOut, len / 2);
      const at = Math.round(t.at * SAMPLE_RATE);
      const count = Math.round(len * SAMPLE_RATE);
      const src = Math.round(t.start * SAMPLE_RATE);
      const lo = Math.max(from, at);
      const hi = Math.min(from + n, at + count);
      for (let j = lo; j < hi; j++) {
        const o = j - at;
        // Between two samples of the file the sound is blended from both (only needed at another speed).
        const pos = src + o * speed;
        const i = Math.floor(pos);
        if (i >= a.length) break;
        const i1 = Math.min(a.length - 1, i + 1);
        const f = pos - i;
        const time = o / SAMPLE_RATE;
        let g = Math.max(0, keyVolume(t.kf, time, t.volume)) * declick(time, len);
        if (fi > 0) g *= Math.min(1, time / fi);
        if (fo > 0) g *= Math.min(1, (len - time) / fo);
        const k = j - from;
        l[k] += (a[i] + (a[i1] - a[i]) * f) * g;
        r[k] += (b[i] + (b[i1] - b[i]) * f) * g;
      }
    }
  };
}

/**
 * Reads every frame of an animated GIF (so it moves in the finished video too). Returns null for a still
 * picture, or when this browser can't read GIF frames. Very long GIFs keep every other frame to save memory.
 */
async function decodeGif<T>(
  blob: Blob,
  pixels: number,
  make: (frame: VideoFrame) => Promise<T>,
): Promise<{ frames: T[]; starts: number[]; total: number } | null> {
  if (blob.type !== "image/gif" || typeof ImageDecoder === "undefined")
    return null;
  const decoder = new ImageDecoder({ data: blob.stream(), type: "image/gif" });
  try {
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
    if (count < 2) return null;
    // About 48 million pixels of frames at most.
    const step = Math.max(1, Math.ceil((count * pixels) / 48_000_000));
    const frames: T[] = [];
    const starts: number[] = [];
    let at = 0;
    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      const seconds = Math.max(0.02, (image.duration ?? 100_000) / 1e6);
      if (i % step === 0) {
        starts.push(at);
        frames.push(await make(image));
      }
      at += seconds;
      image.close();
    }
    return { frames, starts, total: at };
  } finally {
    decoder.close();
  }
}

const aborted = () => new DOMException("Export canceled", "AbortError");

/** Frames per second a photo clip is drawn at. */
const STILL_FPS = 30;

/** The pictures of a photo clip: the same one, `STILL_FPS` times for every second it shows. */
async function* stillFrames(sink: CanvasSink, clip: Clip) {
  const shot = await sink.getCanvas(clip.start);
  if (!shot) return;
  const speed = clipSpeed(clip);
  const step = speed / STILL_FPS; // in the file's own time
  const count = Math.max(1, Math.round((clip.end - clip.start) / step));
  for (let i = 0; i < count; i++)
    yield {
      canvas: shot.canvas,
      timestamp: clip.start + i * step,
      duration: step,
    };
}

/**
 * Makes one MP4 from the clips, in order, with their cuts, volume and fades. Runs on this device with the
 * browser's own video encoder, so nothing is uploaded. Video frames and sound are produced side by side.
 */
export async function renderVideo(opts: VideoExportOptions): Promise<Blob> {
  const { clips, signal, audioOnly } = opts;
  if (!audioOnly && typeof VideoEncoder === "undefined")
    throw new Error(
      "This browser can't make videos yet. Please try Chrome, Edge or a recent Safari.",
    );
  const { width, height } = outputSize(clips, opts.resolution, opts.ratio);
  const quality = new Quality(opts.quality);
  const total = videoLength(clips);

  const format = new Mp4OutputFormat();
  const videoCodec = audioOnly
    ? null
    : await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), {
        width,
        height,
        quality,
      });
  if (!audioOnly && !videoCodec)
    throw new Error("This browser can't encode video at this size.");
  const audioCodec = opts.silent
    ? null
    : await getFirstEncodableAudioCodec(format.getSupportedAudioCodecs(), {
        numberOfChannels: 2,
        sampleRate: SAMPLE_RATE,
        quality,
      });

  // The finished file goes to disk when this browser allows it, so a long video doesn't fill up memory.
  const temp = await openVideoTemp(opts.keepEarlier);
  const target = temp
    ? new StreamTarget(temp.writable as WritableStream<never>, {
        chunked: true,
      })
    : new BufferTarget();
  const output = new Output({ format, target });
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Couldn't prepare the picture.");
  const overlays = opts.overlays ?? [];
  if (overlays.some((o) => o.kind === "text")) {
    // Make sure the text font is ready before the first frame is drawn.
    const used = new Set(
      overlays
        .filter((o) => o.kind === "text")
        .map((o) => (o.counter ? counterFont(o, 32) : textFontCss(o, 32))),
    );
    await Promise.all(
      [...used].map((f) => document.fonts?.load(f).catch(() => [])),
    );
  }
  // Browsers without canvas filters (Safari) get the same look worked out pixel by pixel.
  const nativeFilter = "filter" in g;
  // The picture gets an explicit bitrate worked out from its size and the codec that was picked, instead of the
  // library's qualitative level, which is far too thrifty for video people keep (see BITS_PER_PIXEL).
  const videoSource = videoCodec
    ? new CanvasSource(canvas, {
        codec: videoCodec,
        quality: new Quality({
          bitrate: videoBitrate({ width, height }, opts.quality, videoCodec),
          bitrateMode: "variable",
        }),
      })
    : null;
  if (videoSource) output.addVideoTrack(videoSource);
  // A sound-only MP3 does not go through the video file at all: it is encoded by the MP3 worker.
  const mp3 =
    audioOnly === "mp3"
      ? await Mp3Session.start(SAMPLE_RATE, opts.kbps ?? 192)
      : null;
  if (audioOnly === "m4a" && !audioCodec)
    throw new Error(
      "This browser can't make M4A sound files. Try MP3, or Chrome or Edge.",
    );
  const audioSource =
    audioCodec && !mp3
      ? new AudioBufferSource({ codec: audioCodec, quality })
      : null;
  if (audioSource) output.addAudioTrack(audioSource);

  let videoDone = 0; // seconds of finished video
  let audioDone = 0;
  const report = () =>
    opts.onProgress(
      Math.min(
        0.99,
        total > 0
          ? audioOnly
            ? audioDone / total
            : (videoDone + audioDone) / (2 * total)
          : 0,
      ),
    );
  const check = () => {
    if (signal.aborted) throw aborted();
  };

  const openClip = async (clip: Pick<Clip, "fileId">) => {
    const blob = await getAudioBlob(clip.fileId);
    return new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  };

  // Each video on top gets its own reader, sized to the window it is drawn in.
  const pips = opts.pips ?? [];
  const pipReaders = new Map<
    string,
    {
      sink?: CanvasSink;
      /** A picture on top: read once, already sized (and keyed). */
      still?: CanvasImageSource;
      /** An animated picture (a GIF): every frame already sized, and when each one starts (seconds). */
      anim?: { frames: CanvasImageSource[]; starts: number[]; total: number };
      /** The size it is drawn at, before it is turned. */
      w: number;
      h: number;
      /** The kept part of each read frame, when the video on top is cropped. */
      cut?: { x: number; y: number; w: number; h: number };
      scratch?: OffscreenCanvas;
      /** A masked window is drawn here, and the shape is drawn on `maskPad` to rub the rest away. */
      sheet?: OffscreenCanvas;
      maskPad?: OffscreenCanvas;
    }
  >();

  // A cropped window reads the whole picture bigger, so its kept part fills the window.
  const pipSize = (pip: Pip) => {
    const c = pip.crop;
    // The window's size on screen; a picture turned a quarter is drawn lying the other way round in it.
    const winW = even(pip.width * width);
    const winH = even(winW / pipShape(pip));
    const sideways = pip.rotate === 90 || pip.rotate === 270;
    const w = sideways ? winH : winW;
    const h = sideways ? winW : winH;
    if (!c) return { w, h, readW: w, readH: h };
    const fullW = w / c.w;
    const fullH = h / c.h;
    const scale = Math.min(1, 4096 / Math.max(fullW, fullH));
    const readW = even(fullW * scale);
    const readH = even(fullH * scale);
    return {
      w,
      h,
      readW,
      readH,
      cut: { x: c.x * readW, y: c.y * readH, w: c.w * readW, h: c.h * readH },
    };
  };

  const stack = stackOf(pips, overlays);
  let sheet: OffscreenCanvas | null = null;

  const videoPipeline = async () => {
    for (const pip of pips) {
      check();
      if (pip.kind === "image") {
        const { w, h, readW, readH, cut } = pipSize(pip);
        const blob = await getAudioBlob(pip.fileId);
        // Sizes one decoded picture (and cuts / keys / colours it) the way the picture on top is drawn.
        const tint = clipFilterCss(pip) && !nativeFilter;
        const shape = (bmp: ImageBitmap): CanvasImageSource => {
          if (!pip.chroma && !cut && !tint) return bmp;
          const keyed = new OffscreenCanvas(w, h);
          const kg = keyed.getContext("2d", { willReadFrequently: true });
          if (!kg) return bmp;
          if (cut) kg.drawImage(bmp, cut.x, cut.y, cut.w, cut.h, 0, 0, w, h);
          else kg.drawImage(bmp, 0, 0, w, h);
          if (pip.chroma || tint) {
            const px = kg.getImageData(0, 0, w, h);
            if (pip.chroma) applyChromaKey(px.data, pip.chroma);
            if (tint) applyFxToPixels(px.data, clipFx(pip));
            kg.putImageData(px, 0, 0);
          }
          bmp.close();
          return keyed;
        };
        const resize = {
          resizeWidth: readW,
          resizeHeight: readH,
          resizeQuality: "high",
        } as const;
        const anim = await decodeGif(blob, readW * readH, async (frame) =>
          shape(await createImageBitmap(frame, resize)),
        );
        if (anim) {
          pipReaders.set(pip.id, { anim, w, h });
          continue;
        }
        const still = shape(await createImageBitmap(blob, resize));
        pipReaders.set(pip.id, { still, w, h });
        continue;
      }
      const input = await openClip(pip);
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode()))
        throw new Error(
          `"${pip.name}" uses a video format this browser can't read for export.`,
        );
      const { w, h, readW, readH, cut } = pipSize(pip);
      pipReaders.set(pip.id, {
        sink: new CanvasSink(track, {
          width: readW,
          height: readH,
          fit: "fill",
        }),
        w,
        h,
        cut,
      });
    }
    /** Everything needed to draw one clip's pictures: how its picture sits on the canvas, and `paint`. */
    interface ClipDraw {
      clip: Clip;
      speed: number;
      length: number;
      sink: CanvasSink;
      /** Draws one decoded picture of the clip onto the output canvas, with a transition's effect on it. */
      paint: (picture: CanvasImageSource, fx: EdgeFx, r: number) => void;
    }
    const openDraw = async (clip: Clip): Promise<ClipDraw> => {
      const speed = clipSpeed(clip);
      const length = clipLength(clip);
      const css = clipFilterCss(clip);
      const fxParams = clipFx(clip);
      // A keyframed colour changes every frame, so the look is worked out again each time instead of once here.
      const liveColour = colourKeyed(clip.kf);
      // A masked clip is drawn onto a sheet of its own first, so the mask rubs out the clip and not the bars.
      let sheetFor: OffscreenCanvas | null = null;
      let maskFor: OffscreenCanvas | null = null;
      let scratch: OffscreenCanvas | null = null;
      // Blurred bars: a small copy of the picture, blown up (smoothly) behind it and darkened.
      const BACK_W = 64;
      const backH = Math.max(8, Math.round((BACK_W * height) / width));
      const backdrop =
        opts.background === "blur" && !clip.fill
          ? new OffscreenCanvas(BACK_W, backH)
          : null;
      const input = await openClip(clip);
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode()))
        throw new Error(
          `"${clip.name}" uses a video format this browser can't read for export.`,
        );
      // How the picture sits on the canvas: turned, mirrored, and fitted (black bars) or filled (cropped).
      const turn = clip.rotate ?? 0;
      const sideways = turn === 90 || turn === 270;
      const boxW = sideways ? height : width;
      const boxH = sideways ? width : height;
      const natW = track.displayWidth;
      const natH = track.displayHeight;
      // The kept part of the picture (all of it when the clip isn't cropped), in the file's pixels.
      const crop = clip.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      const keptW = natW * crop.w;
      const keptH = natH * crop.h;
      const scale = clip.fill
        ? Math.max(boxW / keptW, boxH / keptH)
        : Math.min(boxW / keptW, boxH / keptH);
      const drawW = Math.max(2, Math.round(keptW * scale));
      const drawH = Math.max(2, Math.round(keptH * scale));
      // Frames are read at the size needed, but never bigger than the file (a small crop is enlarged when drawn).
      const read = Math.min(1, scale);
      const readW = Math.max(2, Math.round(natW * read));
      const readH = Math.max(2, Math.round(natH * read));
      const cut: [number, number, number, number] = [
        crop.x * readW,
        crop.y * readH,
        Math.max(1, crop.w * readW),
        Math.max(1, crop.h * readH),
      ];
      const sink = new CanvasSink(track, {
        width: readW,
        height: readH,
        fit: "fill",
      });
      const paint = (shot: CanvasImageSource, fx: EdgeFx, r: number) => {
        let picture = shot;
        let from = cut;
        const look = liveColour
          ? { filter: clip.filter, adjust: keyAdjust(clip.kf, r, clip.adjust) }
          : null;
        const nowCss = look ? clipFilterCss(look) : css;
        const nowParams = look ? clipFx(look) : fxParams;
        if (nowCss && !nativeFilter) {
          scratch ??= new OffscreenCanvas(drawW, drawH);
          const sg = scratch.getContext("2d", { willReadFrequently: true });
          if (sg) {
            sg.drawImage(picture, ...cut, 0, 0, drawW, drawH);
            from = [0, 0, drawW, drawH];
            const px = sg.getImageData(0, 0, drawW, drawH);
            applyFxToPixels(px.data, nowParams);
            sg.putImageData(px, 0, 0);
            picture = scratch;
          }
        }
        const bk = backdrop?.getContext("2d");
        if (backdrop && bk) {
          const sw = from[2];
          const sh = from[3];
          const k = Math.max(
            BACK_W / (sideways ? sh : sw),
            backH / (sideways ? sw : sh),
          );
          bk.clearRect(0, 0, BACK_W, backH);
          bk.save();
          bk.translate(BACK_W / 2, backH / 2);
          bk.scale(clip.flip ? -1 : 1, 1);
          bk.rotate((turn * Math.PI) / 180);
          bk.drawImage(
            picture,
            from[0],
            from[1],
            from[2],
            from[3],
            (-sw * k) / 2,
            (-sh * k) / 2,
            sw * k,
            sh * k,
          );
          bk.restore();
          g.save();
          g.globalAlpha = fx.alpha;
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = "high";
          g.drawImage(backdrop, 0, 0, width, height);
          g.fillStyle = "rgba(0,0,0,0.4)";
          g.fillRect(0, 0, width, height);
          g.restore();
        }
        const mask = keyMask(clip.kf, r, clip.mask);
        let tg = g;
        if (mask) {
          sheetFor ??= new OffscreenCanvas(width, height);
          const lg = sheetFor.getContext("2d");
          if (lg) {
            lg.setTransform(1, 0, 0, 1, 0, 0);
            lg.clearRect(0, 0, width, height);
            tg = lg;
          }
        }
        tg.save();
        tg.globalAlpha = fx.alpha;
        tg.translate(
          width / 2 + fx.dx * width,
          height / 2 + (fx.dy ?? 0) * height,
        );
        tg.scale(fx.scale * (clip.flip ? -1 : 1), fx.scale);
        tg.rotate(((turn + (fx.spin ?? 0)) * Math.PI) / 180);
        if (nowCss && nativeFilter) tg.filter = nowCss;
        if (clip.crop?.round) {
          // Rounded crop: only the inside of the rounded box is drawn.
          tg.beginPath();
          tg.roundRect(
            -drawW / 2,
            -drawH / 2,
            drawW,
            drawH,
            cornerRadius(clip.crop.round, drawW, drawH),
          );
          tg.clip();
        }
        tg.drawImage(picture, ...from, -drawW / 2, -drawH / 2, drawW, drawH);
        tg.restore();
        if (mask && sheetFor && tg !== g) {
          maskFor ??= new OffscreenCanvas(width, height);
          applyMask(tg, mask, width, height, maskFor);
          g.drawImage(sheetFor, 0, 0);
        }
      };
      return { clip, speed, length, sink, paint };
    };
    let offset = 0;
    let last = -1; // when the last picture was added (a picture is never added twice)
    let carry: ClipDraw | null = null; // the next clip, when the clip before already had to read it
    for (const [clipIndex, clip] of clips.entries()) {
      const draw = carry ?? (await openDraw(clip));
      carry = null;
      const { speed, length, sink } = draw;
      const sourceLength = clip.end - clip.start;
      const edges = edgesOf(clips, clipIndex, clipLength);
      // A clip that a cross-dissolve starts over: its first pictures were already drawn, under the end of the
      // clip before, so it carries on from where the dissolve is over.
      const dissolved = edges.dissolveIn?.overlap ?? 0;
      // A cross-dissolve at the end: the next clip is drawn over this one for the last `overlap` seconds.
      const overlap = edges.dissolveOut?.overlap ?? 0;
      const upcoming = overlap > 0 ? clips[clipIndex + 1] : undefined;
      const upcomingEdges = upcoming
        ? edgesOf(clips, clipIndex + 1, clipLength)
        : undefined;
      let upcomingDraw: ClipDraw | null = null;
      // A photo's file has hardly any pictures, so its one picture is given out at the normal frame rate
      // (texts, motion and transitions over it have to move smoothly).
      const frames = clip.still
        ? stillFrames(sink, clip)
        : sink.canvases(clip.start, clip.end);
      for await (const frame of frames) {
        check();
        const into = Math.max(0, frame.timestamp - clip.start);
        if (into >= sourceLength) break;
        const rel = into / speed;
        const ts = offset + rel;
        if (rel < dissolved - 1e-6 || ts <= last) continue;
        const fx = keyFx(
          fxAt(
            { ...edges, fadeIn: clip.fadeIn, fadeOut: clip.fadeOut },
            rel,
            length,
          ),
          clip.kf,
          rel,
        );
        if (!paintBackdrop(g, width, height, opts.background)) {
          g.fillStyle = "#000";
          g.fillRect(0, 0, width, height);
        }
        draw.paint(frame.canvas as CanvasImageSource, fx, rel);
        if (upcoming && rel >= length - overlap - 1e-6) {
          upcomingDraw ??= await openDraw(upcoming);
          const relNext = rel - (length - overlap);
          const shot = await upcomingDraw.sink.getCanvas(
            upcoming.start + relNext * upcomingDraw.speed,
          );
          if (shot)
            upcomingDraw.paint(
              shot.canvas as CanvasImageSource,
              keyFx(
                fxAt(
                  {
                    ...upcomingEdges,
                    fadeIn: upcoming.fadeIn,
                    fadeOut: upcoming.fadeOut,
                  },
                  relNext,
                  upcomingDraw.length,
                ),
                upcoming.kf,
                relNext,
              ),
              relNext,
            );
        }
        // Videos, pictures, texts and stickers on top, from the back to the front (the same order as on screen).
        for (const layer of stack) {
          if (layer.kind === "overlay") {
            const o = layer.item;
            if (!overlayActive(o, ts)) continue;
            if (!o.counter) {
              drawOverlay(g, overlayAt(o, ts), width, height);
              continue;
            }
            // The year counter is a sheet with holes: drawn on its own, then laid over the picture.
            sheet ??= new OffscreenCanvas(width, height);
            const sg = sheet.getContext("2d");
            if (!sg) continue;
            drawCounter(sg, o, ts - o.start, width, height);
            g.drawImage(sheet, 0, 0);
            continue;
          }
          const pip = layer.item;
          if (ts < pip.at || ts >= pip.at + pipLength(pip)) continue;
          const reader = pipReaders.get(pip.id);
          if (!reader) continue;
          let src: CanvasImageSource;
          if (reader.still) src = reader.still;
          else if (reader.anim) {
            // The animation loops for as long as the picture is on.
            const t = (ts - pip.at) % reader.anim.total;
            let k = 0;
            while (
              k + 1 < reader.anim.starts.length &&
              reader.anim.starts[k + 1] <= t
            )
              k++;
            src = reader.anim.frames[k];
          } else {
            const shot = await reader.sink?.getCanvas(pipFileTime(pip, ts));
            if (!shot) continue;
            src = shot.canvas as CanvasImageSource;
          }
          // A keyframed colour is worked out for this very moment; otherwise it is the pip's own setting.
          const pipLook = colourKeyed(pip.kf)
            ? { filter: pip.filter, adjust: keyAdjust(pip.kf, ts - pip.at, pip.adjust) }
            : pip;
          const css = clipFilterCss(pipLook);
          const tint = css && !nativeFilter;
          if (
            (pip.chroma || reader.cut || tint) &&
            !reader.still &&
            !reader.anim
          ) {
            reader.scratch ??= new OffscreenCanvas(reader.w, reader.h);
            const sg = reader.scratch.getContext("2d", {
              willReadFrequently: true,
            });
            if (sg) {
              sg.clearRect(0, 0, reader.w, reader.h);
              const cut = reader.cut;
              if (cut)
                sg.drawImage(
                  src,
                  cut.x,
                  cut.y,
                  cut.w,
                  cut.h,
                  0,
                  0,
                  reader.w,
                  reader.h,
                );
              else sg.drawImage(src, 0, 0, reader.w, reader.h);
              if (pip.chroma || tint) {
                const px = sg.getImageData(0, 0, reader.w, reader.h);
                if (pip.chroma) applyChromaKey(px.data, pip.chroma);
                if (tint) applyFxToPixels(px.data, clipFx(pipLook));
                sg.putImageData(px, 0, 0);
              }
              src = reader.scratch;
            }
          }
          // A masked window is drawn onto a sheet its own size, masked there, and that sheet is laid down.
          const pipMask = keyMask(pip.kf, ts - pip.at, pip.mask);
          if (pipMask) {
            reader.sheet ??= new OffscreenCanvas(reader.w, reader.h);
            reader.maskPad ??= new OffscreenCanvas(reader.w, reader.h);
            const pg = reader.sheet.getContext("2d");
            if (pg) {
              pg.setTransform(1, 0, 0, 1, 0, 0);
              pg.clearRect(0, 0, reader.w, reader.h);
              pg.drawImage(src, 0, 0, reader.w, reader.h);
              applyMask(pg, pipMask, reader.w, reader.h, reader.maskPad);
              src = reader.sheet;
            }
          }
          // Its fade and its way in or out, the same as in the preview.
          const { alpha, pose, spin } = pipPose(pip, ts);
          g.save();
          g.globalAlpha = pip.opacity * alpha;
          g.globalCompositeOperation = canvasBlend(pip.blend);
          g.translate(
            (pip.x + pose.dx) * width,
            (pip.y + pose.dy) * height,
          );
          g.scale(pose.scale * (pip.flip ? -1 : 1), pose.scale);
          g.rotate((((pip.rotate ?? 0) + spin) * Math.PI) / 180);
          if (css && nativeFilter) g.filter = css;
          const left = -reader.w / 2;
          const top = -reader.h / 2;
          if (pip.crop?.round) {
            g.beginPath();
            g.roundRect(
              left,
              top,
              reader.w,
              reader.h,
              cornerRadius(pip.crop.round, reader.w, reader.h),
            );
            g.clip();
          }
          g.drawImage(src, left, top, reader.w, reader.h);
          g.restore();
        }
        await opts.onFrame?.(canvas);
        check();
        await videoSource?.add(
          ts,
          Math.min(frame.duration / speed, length - rel),
        );
        last = ts;
        videoDone = offset + rel;
        report();
      }
      carry = upcomingDraw;
      offset += length - overlap;
      videoDone = offset;
      report();
    }
  };

  const audioPipeline = async () => {
    if (!audioSource && !mp3) return;
    const mix = await prepareTracks(
      [
        ...(opts.audioTracks ?? []),
        // The sound of the videos on top is mixed in the same way.
        ...(opts.pips ?? [])
          .filter((p) => p.kind !== "image" && p.volume > 0)
          .map((p) => ({
            id: p.id,
            fileId: p.fileId,
            name: p.name,
            sourceDuration: p.sourceDuration,
            start: p.start,
            end: p.end,
            at: p.at,
            volume: p.volume,
            speed: p.speed,
            fadeIn: p.fadeIn ?? 0,
            fadeOut: p.fadeOut ?? 0,
            kf: p.kf,
            optional: true,
          })),
      ],
      check,
    );
    let sent = 0; // samples of sound sent so far, i.e. where the next piece begins in the finished video
    const send = async (l: Float32Array, r: Float32Array, n: number) => {
      mix?.(l, r, sent, n);
      for (let k = 0; k < n; k++) {
        l[k] = softLimit(l[k]);
        r[k] = softLimit(r[k]);
      }
      sent += n;
      if (mp3) {
        const li = new Int16Array(n);
        const ri = new Int16Array(n);
        for (let k = 0; k < n; k++) {
          li[k] = Math.round(Math.max(-1, Math.min(1, l[k])) * 32767);
          ri[k] = Math.round(Math.max(-1, Math.min(1, r[k])) * 32767);
        }
        await mp3.push(li, ri);
        return;
      }
      const buffer = new AudioBuffer({
        length: n,
        numberOfChannels: 2,
        sampleRate: SAMPLE_RATE,
      });
      buffer.copyToChannel(l.subarray(0, n) as Float32Array<ArrayBuffer>, 0);
      buffer.copyToChannel(r.subarray(0, n) as Float32Array<ArrayBuffer>, 1);
      await audioSource?.add(buffer);
    };
    let offset = 0;
    // The end of the clip before, when the next clip starts over it (a cross-dissolve): it is mixed into the
    // start of this clip instead of being sent on its own.
    let carry: { l: Float32Array; r: Float32Array } | null = null;
    for (const [clipIndex, clip] of clips.entries()) {
      const speed = clipSpeed(clip);
      const length = clipLength(clip);
      const samples = Math.round(length * SAMPLE_RATE);
      const edges = edgesOf(clips, clipIndex, clipLength);
      const dissolveIn = edges.dissolveIn?.overlap ?? 0;
      const dissolveOut = edges.dissolveOut?.overlap ?? 0;
      // The part that the next clip starts over is held back; only the rest is sent from here.
      const slotSamples = samples - Math.round(dissolveOut * SAMPLE_RATE);
      const fadeIn = Math.min(clip.fadeIn, length / 2);
      const fadeOut = Math.min(clip.fadeOut, length / 2);
      const gainAt = (t: number) => {
        // A keyframed loudness takes the place of the clip's own setting ("even out volume" still applies).
        let v =
          keyVolume(clip.kf, t, clip.volume) *
          (clip.gain ?? 1) *
          declick(t, length);
        if (fadeIn > 0) v *= Math.min(1, t / fadeIn);
        if (fadeOut > 0) v *= Math.min(1, (length - t) / fadeOut);
        // In a dissolve this clip comes in (or goes out) while the other one goes out (or comes in).
        if (dissolveIn > 0 && t < dissolveIn) v *= dissolveGain(t / dissolveIn);
        if (dissolveOut > 0 && length - t < dissolveOut)
          v *= dissolveGain((length - t) / dissolveOut);
        return Math.max(0, v);
      };
      const chunk = CHUNK_SECONDS * SAMPLE_RATE;
      let L = new Float32Array(chunk);
      let R = new Float32Array(chunk);
      if (carry) {
        L.set(carry.l.subarray(0, chunk));
        R.set(carry.r.subarray(0, chunk));
        carry = null;
      }
      let chunkStart = 0; // first output sample held in L/R
      const hp = clip.clean
        ? [new HighPass(SAMPLE_RATE), new HighPass(SAMPLE_RATE)]
        : null;

      const flushUpTo = async (index: number) => {
        // Sends every full chunk that ends at or before `index` (and is not part of what the next clip starts over).
        while (
          index >= chunkStart + chunk &&
          chunkStart + chunk <= slotSamples
        ) {
          await send(L, R, chunk);
          audioDone = offset + (chunkStart + chunk) / SAMPLE_RATE;
          report();
          L = new Float32Array(chunk);
          R = new Float32Array(chunk);
          chunkStart += chunk;
          check();
        }
      };

      const input = await openClip(clip);
      const track = await input.getPrimaryAudioTrack();
      if (track && (await track.canDecode())) {
        const sink = new AudioBufferSink(track);
        // The file's sound comes in pieces. They are read as one unbroken stream: every output sample is
        // filled exactly once, and a sample that falls between two pieces is blended from both (a missed
        // or doubled sample at each join is heard as a constant crackle).
        let next = 0; // next output sample to fill
        let prevA = 0; // last sample of the piece before, to blend across the join
        let prevB = 0;
        let prevEnd = Number.NEGATIVE_INFINITY; // file time just after the piece before
        for await (const part of sink.buffers(clip.start, clip.end)) {
          check();
          const src = part.buffer;
          const rate = src.sampleRate;
          const a = src.getChannelData(0);
          const b = src.numberOfChannels > 1 ? src.getChannelData(1) : a;
          const lastPos = src.length - 1;
          // A piece that starts where the last one ended continues it; otherwise the gap stays silent.
          const joined = Math.abs(part.timestamp - prevEnd) < 2 / rate;
          // Output sample j is at mix time j / SAMPLE_RATE, which is `speed` times as far into the file.
          while (next < samples) {
            const j = next;
            const t = j / SAMPLE_RATE;
            const pos = (t * speed + clip.start - part.timestamp) * rate;
            if (pos > lastPos) break; // belongs to the next piece
            next++;
            let va: number;
            let vb: number;
            if (pos < 0) {
              if (!joined || pos < -1) continue;
              const f = pos + 1;
              va = prevA + (a[0] - prevA) * f;
              vb = prevB + (b[0] - prevB) * f;
            } else {
              const i0 = Math.floor(pos);
              const i1 = Math.min(lastPos, i0 + 1);
              const f = pos - i0;
              va = a[i0] + (a[i1] - a[i0]) * f;
              vb = b[i0] + (b[i1] - b[i0]) * f;
            }
            if (j >= chunkStart + chunk) await flushUpTo(j);
            if (j - chunkStart >= L.length) {
              // The held-back end of the clip is longer than what is left of the chunk: make room for all of it.
              const room = samples - chunkStart;
              const bigL = new Float32Array(room);
              const bigR = new Float32Array(room);
              bigL.set(L);
              bigR.set(R);
              L = bigL;
              R = bigR;
            }
            const gain = gainAt(t);
            const k = j - chunkStart;
            L[k] += (hp ? hp[0].process(va) : va) * gain;
            R[k] += (hp ? hp[1].process(vb) : vb) * gain;
          }
          if (src.length > 0) {
            prevA = a[lastPos];
            prevB = b[lastPos];
          }
          prevEnd = part.timestamp + src.length / rate;
        }
      }
      // Send what is left (zeros where there was no sound), so this clip is exactly as long as its picture.
      await flushUpTo(slotSamples - 1);
      const rest = slotSamples - chunkStart;
      if (dissolveOut > 0) {
        // Keep the end that the next clip starts over (the sound may have stopped short of it: zeros).
        const room = samples - chunkStart;
        const grown = (a: Float32Array) => {
          const b = new Float32Array(room);
          b.set(a.subarray(0, Math.min(a.length, room)));
          return b;
        };
        carry = {
          l: grown(L).slice(rest, room),
          r: grown(R).slice(rest, room),
        };
      }
      if (rest > 0) await send(L, R, rest);
      offset += length - dissolveOut;
      audioDone = offset;
      report();
    }
  };

  try {
    if (mp3) {
      // Sound only, as MP3: nothing goes to the video file.
      await audioPipeline();
      check();
      const blob = await mp3.finish();
      await temp?.discard();
      opts.onProgress(1);
      return blob;
    }
    await output.start();
    await Promise.all([
      videoSource ? videoPipeline() : Promise.resolve(),
      audioPipeline(),
    ]);
    check();
    await output.finalize();
  } catch (err) {
    mp3?.cancel();
    await output.cancel().catch(() => {});
    await temp?.discard();
    if (
      err instanceof RangeError ||
      (err instanceof DOMException && err.name === "QuotaExceededError")
    )
      throw new Error(
        "This device ran out of memory or space while making the video. Try a smaller size or lower quality, or a shorter video.",
      );
    throw err;
  }
  opts.onProgress(1);
  if (temp) {
    const file = await temp.finish();
    const type = audioOnly ? "audio/mp4" : "video/mp4";
    return file.type === type ? file : new Blob([file], { type });
  }
  const buffer = target instanceof BufferTarget ? target.buffer : null;
  if (!buffer) throw new Error("Couldn't finish the video.");
  return new Blob([buffer], { type: audioOnly ? "audio/mp4" : "video/mp4" });
}
