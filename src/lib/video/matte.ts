/**
 * Tidying up the see-through map that the cut-out model hands back.
 *
 * The model is good at finding the outline but often leaves the middle of the subject half see-through, so
 * whatever sits behind shows faintly through a jacket or a face. This closes those patches: anything the real
 * background cannot reach from the edge of the picture is made solid, while a thin band along the outline keeps
 * its soft fade so hair does not turn into a cut-out shape.
 */

/** See-through at or below this counts as background while tracing in from the edge of the picture. */
const BACKGROUND = 128;
/** Below this share of see-through the picture is cleared away; above it, it is made solid. */
const CLEAR = 0.06;
const SOLID = 0.72;
/** How wide the soft band along the outline is, as a share of the picture's shorter side. */
const EDGE_SHARE = 0.012;
const EDGE_MIN = 3;

/** Firms up the middle without hardening the outline: a smooth step between clear and solid. */
const CURVE = (() => {
  const table = new Uint8Array(256);
  for (let a = 0; a < 256; a++) {
    const t = (a / 255 - CLEAR) / (SOLID - CLEAR);
    table[a] = t <= 0 ? 0 : t >= 1 ? 255 : Math.round(255 * t * t * (3 - 2 * t));
  }
  return table;
})();

export type Matte = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
  channels: number;
};

/**
 * Closes the holes the model left inside the subject, in place. Pictures without a see-through channel are left
 * alone.
 */
export function solidify(image: Matte): void {
  const { width: w, height: h, channels, data } = image;
  if (channels !== 4 || w < 3 || h < 3) return;

  const count = w * h;
  /** 1 where the background outside the subject reaches. */
  const outside = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;

  const reach = (i: number) => {
    if (outside[i] || data[i * 4 + 3] > BACKGROUND) return;
    outside[i] = 1;
    queue[tail++] = i;
  };

  // The background is whatever see-through part joins up with the edge of the picture.
  for (let x = 0; x < w; x++) {
    reach(x);
    reach((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    reach(y * w);
    reach(y * w + w - 1);
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    if (x > 0) reach(i - 1);
    if (x < w - 1) reach(i + 1);
    if (i >= w) reach(i - w);
    if (i < count - w) reach(i + w);
  }

  // The outline keeps its fade: every spot within a few steps of the real background.
  const reachSteps = Math.max(EDGE_MIN, Math.round(Math.min(w, h) * EDGE_SHARE));
  /** Steps left before a spot stops counting as outline. */
  const edge = new Uint8Array(count);
  head = 0;
  tail = 0;
  const walk = (i: number, left: number) => {
    if (outside[i] || edge[i] >= left) return;
    edge[i] = left;
    queue[tail++] = i;
  };
  for (let i = 0; i < count; i++) {
    if (!outside[i]) continue;
    const x = i % w;
    if (x > 0) walk(i - 1, reachSteps);
    if (x < w - 1) walk(i + 1, reachSteps);
    if (i >= w) walk(i - w, reachSteps);
    if (i < count - w) walk(i + w, reachSteps);
  }
  while (head < tail) {
    const i = queue[head++];
    const left = edge[i] - 1;
    if (left <= 0) continue;
    const x = i % w;
    if (x > 0) walk(i - 1, left);
    if (x < w - 1) walk(i + 1, left);
    if (i >= w) walk(i - w, left);
    if (i < count - w) walk(i + w, left);
  }

  // Outline and background keep a firmed-up fade; everything the background could not reach is made solid.
  for (let i = 0; i < count; i++) {
    const at = i * 4 + 3;
    data[at] = outside[i] || edge[i] > 0 ? CURVE[data[at]] : 255;
  }
}
