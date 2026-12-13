import type { Clip } from "@/types";

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;

/** How fast a clip plays (1 = normal). Audio clips have no speed. */
export const clipSpeed = (c: Pick<Clip, "speed">) =>
  c.speed && c.speed > 0 ? c.speed : 1;

/** How long a clip lasts in the finished mix, in seconds (faster clips are shorter). */
export const clipLength = (c: Pick<Clip, "start" | "end" | "speed">) =>
  (c.end - c.start) / clipSpeed(c);

/** The picture size of a video clip as it looks after turning it. */
export function shownSize(
  c: Pick<Clip, "width" | "height" | "rotate" | "crop">,
): { width: number; height: number } | null {
  if (!c.width || !c.height) return null;
  // A cropped clip is only as big as the part that is kept.
  const w = Math.max(2, Math.round(c.width * (c.crop?.w ?? 1)));
  const h = Math.max(2, Math.round(c.height * (c.crop?.h ?? 1)));
  const sideways = (c.rotate ?? 0) % 180 !== 0;
  return sideways ? { width: h, height: w } : { width: w, height: h };
}

/** The volume a clip plays at: its own setting, times the "even out volume" gain when that is on. */
export const clipGain = (c: Pick<Clip, "volume" | "gain">) =>
  c.volume * (c.gain ?? 1);

/** The longest a cross-dissolve can be, as a share of the shorter of its two clips (so no clip is covered whole). */
const MAX_OVERLAP_SHARE = 0.4;

/**
 * How many seconds the next clip overlaps the end of clip `i` (a cross-dissolve), or 0. The next clip starts
 * that long before this one ends and fades in over it.
 */
export function overlapAfter(clips: ReadonlyArray<Clip>, i: number): number {
  const c = clips[i];
  const next = clips[i + 1];
  if (!next || c?.transition?.type !== "dissolve") return 0;
  return Math.max(
    0,
    Math.min(
      c.transition.duration,
      MAX_OVERLAP_SHARE * Math.min(clipLength(c), clipLength(next)),
    ),
  );
}

/** The stretch of the video that clip `i` is in charge of: its length, less what the next clip overlaps. */
export const slotLength = (clips: ReadonlyArray<Clip>, i: number) =>
  clipLength(clips[i]) - overlapAfter(clips, i);

/** Where each clip begins in the finished video, in seconds (cross-dissolves make clips start early). */
export function clipStarts(clips: ReadonlyArray<Clip>): number[] {
  const out: number[] = [];
  let t = 0;
  for (let i = 0; i < clips.length; i++) {
    out.push(t);
    t += slotLength(clips, i);
  }
  return out;
}

/** How long the whole video is, in seconds. */
export function videoLength(clips: ReadonlyArray<Clip>): number {
  let t = 0;
  for (let i = 0; i < clips.length; i++) t += slotLength(clips, i);
  return t;
}
