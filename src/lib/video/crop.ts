import type { ClipCrop } from "@/types";

/** The smallest crop, as a share of the picture's width or height. */
export const MIN_CROP = 0.1;

export const FULL_CROP: ClipCrop = { x: 0, y: 0, w: 1, h: 1 };

/** Shapes the crop box can be locked to (width over height); `free` can be any shape. */
export const CROP_SHAPES: Array<{
  id: string;
  label: string;
  ratio: number | null;
}> = [
  { id: "free", label: "Free", ratio: null },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

type Turn = 0 | 90 | 180 | 270;

/** The same part of the picture after the picture is turned a quarter turn clockwise. */
function quarter(r: ClipCrop): ClipCrop {
  return { x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w };
}

function turnBy(r: ClipCrop, turn: number): ClipCrop {
  let out = r;
  for (let i = 0; i < (((turn / 90) % 4) + 4) % 4; i++) out = quarter(out);
  return out;
}

const mirror = (r: ClipCrop): ClipCrop => ({ ...r, x: 1 - r.x - r.w });

/** A crop stored on the clip (on the file's picture), as it looks on the turned and mirrored picture. */
export function cropToShown(c: ClipCrop, rotate: Turn = 0, flip = false) {
  const turned = turnBy(c, rotate);
  return flip ? mirror(turned) : turned;
}

/** A crop drawn on the turned and mirrored picture, as it is stored on the clip. */
export function cropFromShown(c: ClipCrop, rotate: Turn = 0, flip = false) {
  return turnBy(flip ? mirror(c) : c, 360 - rotate);
}

/** True when the crop keeps (practically) the whole picture, so it can be left out. */
export function isFullCrop(c: ClipCrop) {
  return c.x < 0.002 && c.y < 0.002 && c.w > 0.996 && c.h > 0.996;
}

/** The corner styles on the crop page (how round, 0 to 1). */
export const CROP_CORNERS: Array<{ id: string; label: string; round: number }> =
  [
    { id: "sharp", label: "Sharp", round: 0 },
    { id: "rounded", label: "Rounded", round: 0.3 },
    { id: "circle", label: "Circle", round: 1 },
  ];

/**
 * The corner radius for a kept part of `w` x `h` pixels: `round` of half its shorter side, so 1 makes a circle
 * (or a pill when it isn't square).
 */
export const cornerRadius = (round: number | undefined, w: number, h: number) =>
  ((round ?? 0) * Math.min(w, h)) / 2;

/** The biggest box of a shape (width over height, in pixels) in the middle of a picture of `w` x `h` pixels. */
export function centredCrop(ratio: number, w: number, h: number): ClipCrop {
  const bw = Math.min(w, h * ratio);
  const bh = bw / ratio;
  return { x: (1 - bw / w) / 2, y: (1 - bh / h) / 2, w: bw / w, h: bh / h };
}

/** Width over height of the kept part of a picture that is `aspect` wide (all of it when not cropped). */
export const keptAspect = (aspect: number, crop?: ClipCrop) =>
  crop ? (aspect * crop.w) / crop.h : aspect;

/** CSS border-radius for rounded crop corners on a box that is `aspect` wide (same radius across and down). */
export function roundedCorners(round: number | undefined, aspect: number) {
  if (!round) return undefined;
  const rx = round * Math.min(1, 1 / aspect) * 50;
  const ry = round * Math.min(aspect, 1) * 50;
  return `${rx}% / ${ry}%`;
}
