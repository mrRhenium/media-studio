import { clipLength, clipSpeed } from "@/lib/clip";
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
  const clips: Clip[] = [];
  let a = 0;
  for (const c of t.clips) {
    const len = clipLength(c);
    const b = a + len;
    const s0 = Math.max(a, from);
    const s1 = Math.min(b, to);
    if (s1 - s0 > MIN) {
      const sp = clipSpeed(c);
      const cutStart = s0 > a + EPS;
      const cutEnd = s1 < b - EPS;
      clips.push({
        ...c,
        start: c.start + (s0 - a) * sp,
        end: c.start + (s1 - a) * sp,
        fadeIn: cutStart ? 0 : c.fadeIn,
        fadeOut: cutEnd ? 0 : c.fadeOut,
        transition: cutEnd ? undefined : c.transition,
      });
    }
    a = b;
  }

  const overlays: Overlay[] = [];
  for (const o of t.overlays ?? []) {
    const s0 = Math.max(o.start, from);
    const s1 = Math.min(o.start + o.duration, to);
    if (s1 - s0 > MIN) overlays.push({ ...o, start: s0 - from, duration: s1 - s0 });
  }

  /** Music, voice-overs and videos on top all have `at`, a used part (start..end) and fades. */
  const part = <T extends { at: number; start: number; end: number }>(
    item: T,
  ): T | null => {
    const len = item.end - item.start;
    const s0 = Math.max(item.at, from);
    const s1 = Math.min(item.at + len, to);
    if (s1 - s0 <= MIN) return null;
    const cutStart = s0 > item.at + EPS;
    const cutEnd = s1 < item.at + len - EPS;
    const next = {
      ...item,
      at: s0 - from,
      start: item.start + (s0 - item.at),
      end: item.start + (s1 - item.at),
    } as T & { fadeIn?: number; fadeOut?: number };
    if (cutStart && "fadeIn" in next) next.fadeIn = 0;
    if (cutEnd && "fadeOut" in next) next.fadeOut = 0;
    return next;
  };
  const audioTracks = (t.audioTracks ?? []).flatMap((x) => part(x) ?? []);
  const pips = (t.pips ?? []).flatMap((x) => part(x) ?? []);

  return { clips, overlays, audioTracks, pips };
}

/** Start and end (seconds) of each piece when a video of `total` seconds is cut into pieces of `size` seconds. */
export function pieceRanges(total: number, size: number): Array<[number, number]> {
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
