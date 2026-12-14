import { clipLength, clipSpeed, clipStarts } from "@/lib/clip";
import type { AudioTrack, Clip, Overlay, Pip } from "@/types";

/** The parts of a video project that have a place in time. */
export interface Timeline {
  clips: Clip[];
  overlays?: Overlay[];
  audioTracks?: AudioTrack[];
  pips?: Pip[];
}

/** Anything shorter than this is not worth keeping as a piece (it would be a flash). */
const MIN = 0.05;
const EPS = 1e-6;

/**
 * The part of a video project between `from` and `to` (seconds of the finished video), as a project of its own
 * that starts at 0: clips are cut where the range begins and ends, and texts, stickers, music, voice-overs and
 * videos on top are moved earlier and cut to fit. Fades and transitions stay only at an end that is the real
 * end of the thing (a cut made here does not fade).
 */
export function sliceTimeline(t: Timeline, from: number, to: number): Timeline {
  // Each clip is on the timeline from `a` for its whole length (a clip that a cross-dissolve starts over keeps
  // its tail under the next clip's start). The pieces that fall in the range keep that overlap.
  const starts = clipStarts(t.clips);
  const pieces: Array<{ index: number; clip: Clip; s0: number; s1: number }> =
    [];
  for (const [index, c] of t.clips.entries()) {
    const a = starts[index];
    const b = a + clipLength(c);
    const s0 = Math.max(a, from);
    const s1 = Math.min(b, to);
    if (s1 - s0 > MIN) {
      const sp = clipSpeed(c);
      const cutStart = s0 > a + EPS;
      const cutEnd = s1 < b - EPS;
      pieces.push({
        index,
        s0,
        s1,
        clip: {
          ...c,
          start: c.start + (s0 - a) * sp,
          end: c.start + (s1 - a) * sp,
          fadeIn: cutStart ? 0 : c.fadeIn,
          fadeOut: cutEnd ? 0 : c.fadeOut,
          transition: cutEnd ? undefined : c.transition,
        },
      });
    }
  }
  // A dissolve stays only between two pieces that still overlap, and lasts as long as they overlap now.
  pieces.forEach((p, k) => {
    const tr = t.clips[p.index].transition;
    if (tr?.type !== "dissolve") return;
    const next = pieces[k + 1];
    const overlap = next && next.index === p.index + 1 ? p.s1 - next.s0 : 0;
    p.clip.transition =
      overlap > MIN ? { ...tr, duration: overlap } : undefined;
  });
  const clips: Clip[] = pieces.map((p) => p.clip);

  const overlays: Overlay[] = [];
  for (const o of t.overlays ?? []) {
    // The year counter keeps its whole length (a cut must not change how fast it counts).
    if (o.counter) {
      if (o.start < to && o.start + o.duration > from)
        overlays.push({ ...o, start: o.start - from });
      continue;
    }
    const s0 = Math.max(o.start, from);
    const s1 = Math.min(o.start + o.duration, to);
    if (s1 - s0 > MIN)
      overlays.push({ ...o, start: s0 - from, duration: s1 - s0 });
  }

  /** Music, voice-overs and videos on top all have `at`, a used part (start..end) and fades. */
  const part = <
    T extends { at: number; start: number; end: number; speed?: number },
  >(
    item: T,
  ): T | null => {
    const sp = clipSpeed(item);
    const len = (item.end - item.start) / sp;
    const s0 = Math.max(item.at, from);
    const s1 = Math.min(item.at + len, to);
    if (s1 - s0 <= MIN) return null;
    const cutStart = s0 > item.at + EPS;
    const cutEnd = s1 < item.at + len - EPS;
    const next = {
      ...item,
      at: s0 - from,
      start: item.start + (s0 - item.at) * sp,
      end: item.start + (s1 - item.at) * sp,
    } as T & { fadeIn?: number; fadeOut?: number };
    if (cutStart && "fadeIn" in next) next.fadeIn = 0;
    if (cutEnd && "fadeOut" in next) next.fadeOut = 0;
    const moving = next as { animIn?: unknown; animOut?: unknown };
    if (cutStart && moving.animIn) moving.animIn = undefined;
    if (cutEnd && moving.animOut) moving.animOut = undefined;
    return next;
  };
  const audioTracks = (t.audioTracks ?? []).flatMap((x) => part(x) ?? []);
  const pips = (t.pips ?? []).flatMap((x) => part(x) ?? []);

  return { clips, overlays, audioTracks, pips };
}

/** Start and end (seconds) of each piece when a video of `total` seconds is cut into pieces of `size` seconds. */
export function pieceRanges(
  total: number,
  size: number,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let from = 0; from < total - MIN; from += size)
    out.push([from, Math.min(total, from + size)]);
  return out;
}

/**
 * The project as it looks at one moment, ready to draw one picture: the clip under `time` (cut so it starts there),
 * and texts, stickers and videos on top moved so that moment is 0 (they keep their whole length, so a motion
 * is at the right point). Sound is left out.
 */
export function stillTimeline(t: Timeline, time: number): Timeline {
  const clips = sliceTimeline({ clips: t.clips }, time, time + 0.2).clips;
  return {
    clips,
    overlays: (t.overlays ?? []).map((o) => ({ ...o, start: o.start - time })),
    pips: (t.pips ?? []).map((p) => ({ ...p, at: p.at - time })),
    audioTracks: [],
  };
}
