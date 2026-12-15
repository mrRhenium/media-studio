import { clipLength, clipSpeed } from "@/lib/clip";
import { overlayAt } from "@/lib/video/fx";
import { hasKeys, keyPose } from "@/lib/video/keyframes";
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
export function pipPose(p: Pip, t: number, still = false) {
  const r = t - p.at;
  const fade = still ? 1 : pipFade(p, r);
  // Keyframes sit on top of everything else: the fade, the way in and out, and the older start-to-end move.
  const k = hasKeys(p.kf) ? keyPose(p.kf, r) : null;
  const fold = (alpha: number, pose: OverlayPose) =>
    k
      ? {
          alpha: alpha * k.alpha,
          pose: {
            ...pose,
            scale: pose.scale * k.scale,
            dx: pose.dx + k.dx,
            dy: pose.dy + k.dy,
          },
          spin: k.rotate,
        }
      : { alpha, pose, spin: 0 };
  if (!p.animIn && !p.animOut && !p.to) return fold(fade, STILL_POSE);
  // The same movements as texts and stickers have, worked out by the same code: its place and size are handed
  // over as a sticker's x, y and size, so keyframes between them need no maths of their own.
  const o = overlayAt(
    {
      kind: "sticker",
      start: p.at,
      duration: pipLength(p),
      x: p.x,
      y: p.y,
      size: p.width,
      opacity: 1,
      to: p.to
        ? {
            x: p.to.x,
            y: p.to.y,
            size: p.to.width,
            opacity: 1,
            ease: p.to.ease,
          }
        : undefined,
      keys: p.keys?.map((k) => ({
        at: k.at,
        x: k.x,
        y: k.y,
        size: k.width,
        opacity: 1,
        ease: k.ease,
      })),
      animIn: p.animIn,
      animOut: p.animOut,
    } as Overlay,
    t,
    // The one being worked on keeps its keyframed place and size (so the Motion panel shows what it does), but
    // not its way in or out, which would hide it.
    still,
  );
  const pose = o.pose ?? STILL_POSE;
  // Keyframed movement is given back as part of the pose (a shift and a size), because that is what both the
  // preview and the export already place it by; nothing else about them has to change.
  const moved = p.to
    ? {
        ...pose,
        dx: pose.dx + (o.x - p.x),
        dy: pose.dy + (o.y - p.y),
        scale: pose.scale * (p.width > 0 ? o.size / p.width : 1),
      }
    : pose;
  return fold(fade * (o.opacity ?? 1), moved);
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
