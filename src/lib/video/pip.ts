import { clipLength, clipSpeed } from "@/lib/clip";
import { overlayAt } from "@/lib/video/fx";
import { keptAspect } from "@/lib/video/crop";
import type { Clip, Overlay, OverlayPose, Pip } from "@/types";

/** How long a video or picture on top shows in the video, in seconds (a faster one is shorter). */
export const pipLength = (p: Pip) => clipLength(p);

/** The moment in its own file that is on screen at `t` seconds into the video. */
export const pipFileTime = (p: Pip, t: number) =>
  p.start + Math.max(0, t - p.at) * clipSpeed(p);

/** Shape of its window (width / height): the kept part, lying down when it is turned a quarter. */
export function pipShape(p: Pip) {
  const a = keptAspect(p.aspect, p.crop);
  return p.rotate === 90 || p.rotate === 270 ? 1 / a : a;
}

/** How loud (0 to 1) and how visible it is `r` seconds after it appears, from its fade in and out. */
export function pipFade(p: Pip, r: number) {
  const length = pipLength(p);
  const fi = Math.min(p.fadeIn ?? 0, length / 2);
  const fo = Math.min(p.fadeOut ?? 0, length / 2);
  let k = 1;
  if (fi > 0) k *= Math.min(1, Math.max(0, r / fi));
  if (fo > 0) k *= Math.min(1, Math.max(0, (length - r) / fo));
  return k;
}

const STILL_POSE: OverlayPose = { scale: 1, dx: 0, dy: 0, reveal: 1 };

/**
 * The fade and the appear / disappear animation at `t` seconds into the video: how visible it is (a share of its
 * own opacity), how much bigger or smaller, and how far moved (a share of the video's width and height).
 */
export function pipPose(p: Pip, t: number) {
  const fade = pipFade(p, t - p.at);
  if (!p.animIn && !p.animOut) return { alpha: fade, pose: STILL_POSE };
  // The same movements as texts and stickers have.
  const o = overlayAt(
    {
      kind: "sticker",
      start: p.at,
      duration: pipLength(p),
      animIn: p.animIn,
      animOut: p.animOut,
    } as Overlay,
    t,
  );
  return { alpha: fade * (o.opacity ?? 1), pose: o.pose ?? STILL_POSE };
}

/** A video or picture on top seen as a clip, so the clip's own tool panels can change it. */
export const pipAsClip = (p: Pip): Clip => ({
  id: p.id,
  fileId: p.fileId,
  name: p.name,
  sourceDuration: p.sourceDuration,
  start: p.start,
  end: p.end,
  volume: p.volume,
  still: p.kind === "image",
  fadeIn: p.fadeIn ?? 0,
  fadeOut: p.fadeOut ?? 0,
  speed: p.speed,
  rotate: p.rotate,
  flip: p.flip,
  filter: p.filter,
  adjust: p.adjust,
});
