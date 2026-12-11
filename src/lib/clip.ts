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
  c: Pick<Clip, "width" | "height" | "rotate">,
): { width: number; height: number } | null {
  if (!c.width || !c.height) return null;
  const sideways = (c.rotate ?? 0) % 180 !== 0;
  return sideways
    ? { width: c.height, height: c.width }
    : { width: c.width, height: c.height };
}
