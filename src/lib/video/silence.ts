import { PEAKS_PER_SECOND } from "@/constants/limits";
import type { Clip } from "@/types";

/** How long a quiet stretch must last before it is cut, in seconds, for each setting. */
export const SILENCE_LEVELS = [
  { id: "gentle", label: "Gentle", minSilence: 0.9 },
  { id: "normal", label: "Normal", minSilence: 0.5 },
  { id: "tight", label: "Tight", minSilence: 0.3 },
] as const;
export type SilenceLevel = (typeof SILENCE_LEVELS)[number]["id"];

/** A little of the quiet is kept at each side of what is said, so words are not clipped. */
const PAD = 0.12;
/** Parts shorter than this are dropped (a click or a breath). */
const MIN_KEEP = 0.2;

export interface SilencePlan {
  /** The parts of the clip to keep, as [start, end] seconds in the file. */
  keep: Array<[number, number]>;
  /** How many seconds are cut, and in how many places. */
  removed: number;
  gaps: number;
}

/**
 * Finds the quiet stretches of a clip from the stored waveform (the loudest point of every 1/20 s). "Quiet" is
 * judged against the clip itself: a small share of its usual loud level, so a quiet voice or a noisy room still works.
 * Returns null when the clip has no usable sound.
 */
export function planSilences(
  peaks: Uint8Array | undefined,
  start: number,
  end: number,
  level: SilenceLevel,
): SilencePlan | null {
  if (!peaks) return null;
  const from = Math.max(0, Math.floor(start * PEAKS_PER_SECOND));
  const to = Math.min(peaks.length, Math.ceil(end * PEAKS_PER_SECOND));
  if (to - from < 10) return null;
  const values = Array.from(peaks.subarray(from, to)).map((v) => v / 255);
  const sorted = [...values].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.9)];
  if (loud < 0.03) return null; // nothing to tell apart
  const threshold = Math.min(0.1, Math.max(0.012, loud * 0.12));
  const min = SILENCE_LEVELS.find((l) => l.id === level)!.minSilence;
  const step = 1 / PEAKS_PER_SECOND;

  // Runs of quiet bins that last long enough.
  const gaps: Array<[number, number]> = [];
  let runStart = -1;
  for (let i = 0; i <= values.length; i++) {
    const quiet = i < values.length && values[i] < threshold;
    if (quiet && runStart < 0) runStart = i;
    if (!quiet && runStart >= 0) {
      if ((i - runStart) * step >= min)
        gaps.push([from * step + runStart * step, from * step + i * step]);
      runStart = -1;
    }
  }
  // Cut inside each quiet stretch, leaving PAD of it at both sides.
  const cuts = gaps
    .map(([a, b]): [number, number] => [
      Math.max(start, a) + PAD,
      Math.min(end, b) - PAD,
    ])
    .filter(([a, b]) => b - a > 0.05);
  if (cuts.length === 0) return { keep: [[start, end]], removed: 0, gaps: 0 };
  const keep: Array<[number, number]> = [];
  let at = start;
  for (const [a, b] of cuts) {
    if (a - at >= MIN_KEEP) keep.push([at, a]);
    at = b;
  }
  if (end - at >= MIN_KEEP) keep.push([at, end]);
  const kept = keep.reduce((s, [a, b]) => s + (b - a), 0);
  return { keep, removed: Math.max(0, end - start - kept), gaps: cuts.length };
}

/** The clips that replace `clip` once the quiet parts are cut. The first keeps the fade-in, the last the fade-out and transition. */
export function silenceParts(
  clip: Clip,
  keep: Array<[number, number]>,
  newId: () => string,
): Clip[] {
  return keep.map(([a, b], i) => {
    const part: Clip = {
      ...clip,
      id: i === 0 ? clip.id : newId(),
      start: +a.toFixed(3),
      end: +b.toFixed(3),
    };
    if (i > 0) part.fadeIn = 0;
    if (i < keep.length - 1) {
      part.fadeOut = 0;
      part.transition = undefined;
    }
    return part;
  });
}
