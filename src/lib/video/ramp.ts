import { MAX_SPEED, MIN_SPEED, clipSpeed } from "@/lib/clip";
import type { Clip } from "@/types";

/**
 * Speed ramps. A clip is cut into equal parts of the picture, each played at its own speed (a multiple of the clip's
 * own speed), so the speed changes in steps: slow motion in the middle, a burst of speed, building up or winding
 * down. Each part is an ordinary clip, so everything else (trim, filters, undo) keeps working.
 */
export interface Ramp {
  id: string;
  label: string;
  note: string;
  /** The speed of each part, as a multiple of the clip's own speed. */
  speeds: number[];
}

export const RAMPS: Ramp[] = [
  {
    id: "slow-middle",
    label: "Slow-mo",
    note: "Fast, then slow in the middle, then fast again",
    speeds: [1.6, 1, 0.45, 1, 1.6],
  },
  {
    id: "burst",
    label: "Burst",
    note: "Slow, a rush of speed, then slow again",
    speeds: [0.5, 1, 2, 1, 0.5],
  },
  {
    id: "speed-up",
    label: "Speed up",
    note: "Starts slow and builds up",
    speeds: [0.5, 0.8, 1.2, 1.8, 2.6],
  },
  {
    id: "slow-down",
    label: "Slow down",
    note: "Starts fast and winds down",
    speeds: [2.6, 1.8, 1.2, 0.8, 0.5],
  },
];

/** A clip shorter than this (in the file, seconds) is too short to ramp: each part would be a blink. */
export const MIN_RAMP_SECONDS = 1.5;

export const canRamp = (c: Pick<Clip, "start" | "end">) =>
  c.end - c.start >= MIN_RAMP_SECONDS;

/** The parts that replace `clip` for a ramp. The first keeps the fade-in, the last the fade-out and the transition. */
export function rampParts(clip: Clip, ramp: Ramp, newId: () => string): Clip[] {
  const n = ramp.speeds.length;
  const step = (clip.end - clip.start) / n;
  const base = clipSpeed(clip);
  return ramp.speeds.map((m, i) => {
    const part: Clip = {
      ...clip,
      id: i === 0 ? clip.id : newId(),
      start: +(clip.start + step * i).toFixed(4),
      end: i === n - 1 ? clip.end : +(clip.start + step * (i + 1)).toFixed(4),
      speed: Math.min(MAX_SPEED, Math.max(MIN_SPEED, +(base * m).toFixed(3))),
    };
    if (i > 0) part.fadeIn = 0;
    if (i < n - 1) {
      part.fadeOut = 0;
      part.transition = undefined;
    }
    return part;
  });
}
