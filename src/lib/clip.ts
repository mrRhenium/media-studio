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
export const clipGain = (c: Pick<Clip, "volume" | "gain">) => c.volume * (c.gain ?? 1);
