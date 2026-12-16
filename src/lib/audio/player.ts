import { getAudioBlob } from "@/lib/storage/file-store";
import type { ItemDissolve, ItemFx } from "@/lib/video/fx";
import { clipFilterCss } from "@/lib/video/fx";
import { clipGain } from "@/lib/clip";
import { RUMBLE_HZ } from "@/lib/audio/filter";
import { fadeCurve, overlapsOf } from "@/lib/audio/crossfade";
import type {
  Clip,
  ClipAdjust,
  ClipCrop,
  ClipFilter,
  KeyTracks,
  LayerMask,
} from "@/types";

export interface PlayItem {
  key: string;
  fileId: string;
  start: number;
  end: number;
  volume: number;
  /** Audio only: cut the low rumble. */
  clean?: boolean;
  fadeIn: number;
  fadeOut: number;
  /** Video only. */
  speed?: number;
  rotate?: 0 | 90 | 180 | 270;
  flip?: boolean;
  fill?: boolean;
  /** Video only: the part of the picture that is kept, and the picture's width over height (needed to crop). */
  crop?: ClipCrop;
  aspect?: number;
  /** Video only: the CSS filter of the clip's colour look. */
  filter?: string;
  /** Video only: what the start and end of the clip do at a transition. */
  fxIn?: ItemFx;
  fxOut?: ItemFx;
  /** Video only: the clip before ends over this clip's start (dissolveIn), or the clip after starts over its end. */
  dissolveIn?: ItemDissolve;
  dissolveOut?: ItemDissolve;
  /** Keyframes: properties of the clip that change over time (see src/lib/video/keyframes.ts). */
  kf?: KeyTracks;
  /** Video only: the clip's colour settings, needed again when a keyframe changes them while it plays. */
  filterId?: ClipFilter;
  adjust?: ClipAdjust;
  /** Video only: only the part inside this shape is shown. */
  mask?: LayerMask;
}

/** What the player needs from a clip. */
export function clipToPlayItem(c: Clip, key = c.id): PlayItem {
  return {
    key,
    fileId: c.fileId,
    start: c.start,
    end: c.end,
    volume: clipGain(c),
    clean: c.clean,
    fadeIn: c.fadeIn,
    fadeOut: c.fadeOut,
    speed: c.speed,
    rotate: c.rotate,
    flip: c.flip,
    fill: c.fill,
    crop: c.crop,
    aspect: c.width && c.height ? c.width / c.height : undefined,
    filter: clipFilterCss(c) || undefined,
    kf: c.kf,
    filterId: c.filter,
    adjust: c.adjust,
    mask: c.mask,
  };
}

export interface PlayPosition {
  key: string;
  /** Time inside the source file, in seconds. */
  sourceTime: number;
  /** Time since playback began, in seconds. */
  elapsed: number;
}

interface Scheduled {
  key: string;
  at: number;
  duration: number;
  start: number;
  before: number;
}

type AudioCtor = new () => AudioContext;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Plays clips one after another through the Web Audio engine, with the same cuts, volume and
 * fades as the export. Only the current and next clip are decoded, so memory stays low.
 */
export class PreviewPlayer {
  private ctx: AudioContext | null = null;
  private run = 0;
  private nodes: AudioBufferSourceNode[] = [];
  private schedule: Scheduled[] = [];
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private listeners = new Set<() => void>();
  playing = false;

  /** Arrow property, so it keeps a stable identity for useSyncExternalStore. */
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  private context(): AudioContext {
    if (!this.ctx) {
      const w = window as unknown as {
        AudioContext?: AudioCtor;
        webkitAudioContext?: AudioCtor;
      };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) throw new Error("This browser can't play audio.");
      this.ctx = new Ctor();
    }
    return this.ctx;
  }

  private buffer(fileId: string): Promise<AudioBuffer> {
    let p = this.buffers.get(fileId);
    if (!p) {
      const ctx = this.context();
      p = getAudioBlob(fileId)
        .then((b) => b.arrayBuffer())
        .then((bytes) => ctx.decodeAudioData(bytes));
      p.catch(() => this.buffers.delete(fileId));
      this.buffers.set(fileId, p);
    }
    return p;
  }

  private keepOnly(fileIds: string[]) {
    for (const id of [...this.buffers.keys()])
      if (!fileIds.includes(id)) this.buffers.delete(id);
  }

  /** Drops decoded audio for a file (call after its clip is removed or replaced). */
  forget(fileId: string) {
    this.buffers.delete(fileId);
  }

  /**
   * Plays from the start, or from `from` seconds into the whole mix (used to resume and to seek). With `crossfade`
   * the end of each clip fades out while the start of the next fades in, so the mix is that much shorter.
   */
  async play(items: PlayItem[], from = 0, crossfade = 0): Promise<void> {
    this.stop();
    const run = ++this.run;
    const all = items.filter((i) => i.end - i.start > 0.01);
    const lens = all.map((i) => i.end - i.start);
    const over = overlapsOf(lens, crossfade);
    // Where each clip begins in the mix.
    const begins: number[] = [];
    lens.forEach((l, i) =>
      begins.push(i === 0 ? 0 : begins[i - 1] + lens[i - 1] - over[i - 1]),
    );
    const target = Math.max(0, from);
    const first = all.findIndex(
      (_, i) =>
        target < (i + 1 < all.length ? begins[i + 1] : begins[i] + lens[i]),
    );
    if (first < 0) return;
    // The clip we land in starts part-way, so its fade-in is already over and it has no join before it.
    const skip = Math.max(0, target - begins[first]);
    const list = all.slice(first).map((item, k) => {
      const i = first + k;
      const head = k > 0 ? over[i - 1] : 0;
      const tail = i < over.length ? over[i] : 0;
      return {
        item:
          k === 0 && skip > 0
            ? { ...item, start: item.start + skip, fadeIn: 0 }
            : item,
        head,
        tail,
        before: k === 0 ? target : begins[i],
      };
    });
    if (list.length === 0) return;

    const ctx = this.context();
    await ctx.resume();
    this.playing = true;
    this.emit();

    let cursor = ctx.currentTime + 0.08;
    let lastEnd = cursor;

    try {
      for (let i = 0; i < list.length; i++) {
        const { item, head, tail, before } = list[i];
        const buffer = await this.buffer(item.fileId);
        if (run !== this.run) return;
        if (list[i + 1]) void this.buffer(list[i + 1].item.fileId).catch(() => {});
        this.keepOnly(
          [item.fileId, list[i + 1]?.item.fileId].filter(
            (x): x is string => !!x,
          ),
        );

        const offset = Math.min(item.start, buffer.duration);
        const duration = Math.max(
          0,
          Math.min(item.end, buffer.duration) - offset,
        );
        if (duration <= 0) continue;
        // The next clip starts while this one's end is still fading out.
        const wanted = cursor - head;
        const at = Math.max(wanted, ctx.currentTime + 0.02);
        const h = Math.max(0, Math.min(head, cursor - at, duration / 2.5));
        const t = Math.min(tail, duration / 2.5);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        const fadeIn = Math.min(item.fadeIn, duration / 2);
        const fadeOut = Math.min(item.fadeOut, duration / 2);
        if (h > 0) {
          gain.gain.value = 0;
          gain.gain.setValueCurveAtTime(fadeCurve(item.volume, true), at, h);
        } else {
          gain.gain.setValueAtTime(fadeIn > 0 ? 0 : item.volume, at);
          if (fadeIn > 0)
            gain.gain.linearRampToValueAtTime(item.volume, at + fadeIn);
        }
        if (t > 0) {
          gain.gain.setValueCurveAtTime(
            fadeCurve(item.volume, false),
            at + duration - t,
            t,
          );
        } else if (fadeOut > 0) {
          gain.gain.setValueAtTime(item.volume, at + duration - fadeOut);
          gain.gain.linearRampToValueAtTime(0, at + duration);
        }
        if (item.clean) {
          const hp = ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.value = RUMBLE_HZ;
          hp.Q.value = Math.SQRT1_2;
          source.connect(hp).connect(gain).connect(ctx.destination);
        } else source.connect(gain).connect(ctx.destination);
        source.start(at, offset, duration);
        this.nodes.push(source);
        this.schedule.push({
          key: item.key,
          at,
          duration,
          start: offset,
          before,
        });

        cursor = at + duration;
        lastEnd = cursor;

        // Wait until this clip is nearly over before preparing the next one.
        while (
          run === this.run &&
          list[i + 1] &&
          ctx.currentTime < cursor - 1.2 - (list[i + 1].head ?? 0)
        )
          await sleep(150);
        if (run !== this.run) return;
      }

      while (run === this.run && ctx.currentTime < lastEnd) await sleep(100);
    } catch (err) {
      if (run === this.run) this.stop();
      throw err;
    }
    if (run === this.run) this.stop();
  }

  stop() {
    this.run++;
    for (const n of this.nodes) {
      try {
        n.stop();
      } catch {
        /* not started */
      }
      n.disconnect();
    }
    this.nodes = [];
    this.schedule = [];
    this.buffers.clear();
    const was = this.playing;
    this.playing = false;
    if (was) this.emit();
  }

  getPosition(): PlayPosition | null {
    if (!this.playing || !this.ctx || this.schedule.length === 0) return null;
    const t = this.ctx.currentTime;
    let current = this.schedule[0];
    for (const s of this.schedule) if (t >= s.at) current = s;
    const into = Math.min(Math.max(0, t - current.at), current.duration);
    return {
      key: current.key,
      sourceTime: current.start + into,
      elapsed: current.before + into,
    };
  }

  dispose() {
    this.stop();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
