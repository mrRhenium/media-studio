import { keyEase } from "@/lib/video/ease";
import type { EdgeFx } from "@/lib/video/fx";
import type {
  ClipAdjust,
  LayerMask,
  KeyEase,
  KeyProp,
  KeyTracks,
  Keyframe,
} from "@/types";

export type { KeyProp, KeyTracks, Keyframe };

/**
 * Keyframes, the way a cutting app does them: on any layer — a clip on the main line, a video or picture on top,
 * a text, a sticker, a piece of music — pick a moment, set a value, and the app travels between the moments you
 * set. Each property keeps its own list, so a size that changes four times and a place that changes twice do not
 * have to agree about when.
 *
 * `at` is seconds from the moment that layer begins, not seconds into the finished video, so a layer keeps its
 * movement when it is dragged along the timeline.
 *
 * A property with no list is simply whatever the layer's own setting says; a property with a list is driven by
 * that list and the setting is ignored. That is why changing a slider while a layer has keyframes writes a new
 * keyframe at the playhead instead of changing the setting.
 */

/** Two keyframes closer together than this are the same moment, so one replaces the other. */
export const KEY_EPSILON = 0.02;

export interface KeyPropInfo {
  id: KeyProp;
  label: string;
  /** What the slider offers, and the value that means "leave it alone". */
  min: number;
  max: number;
  step: number;
  neutral: number;
  /** Shown as a percentage rather than a bare number. */
  percent?: boolean;
  /** Degrees. */
  degrees?: boolean;
  /** Only makes sense on something that can be heard. */
  sound?: boolean;
  /** One of the colour settings, which are read from `adjust` when there is no list. */
  colour?: boolean;
  /** One of the mask settings; only offered while the layer has a mask. */
  mask?: boolean;
}

export const KEY_PROPS: KeyPropInfo[] = [
  { id: "scale", label: "Size", min: 0.1, max: 4, step: 0.01, neutral: 1, percent: true },
  { id: "x", label: "Across", min: -1, max: 1, step: 0.005, neutral: 0 },
  { id: "y", label: "Down", min: -1, max: 1, step: 0.005, neutral: 0 },
  { id: "rotate", label: "Turn", min: -180, max: 180, step: 1, neutral: 0, degrees: true },
  { id: "opacity", label: "See-through", min: 0, max: 1, step: 0.01, neutral: 1, percent: true },
  { id: "volume", label: "Loudness", min: 0, max: 2, step: 0.01, neutral: 1, percent: true, sound: true },
  { id: "brightness", label: "Brightness", min: -1, max: 1, step: 0.01, neutral: 0, colour: true },
  { id: "contrast", label: "Contrast", min: -1, max: 1, step: 0.01, neutral: 0, colour: true },
  { id: "saturation", label: "Colour", min: -1, max: 1, step: 0.01, neutral: 0, colour: true },
  { id: "maskX", label: "Mask across", min: -0.5, max: 1.5, step: 0.005, neutral: 0.5, mask: true },
  { id: "maskY", label: "Mask down", min: -0.5, max: 1.5, step: 0.005, neutral: 0.5, mask: true },
  { id: "maskSize", label: "Mask size", min: 0.02, max: 2, step: 0.01, neutral: 0.6, percent: true, mask: true },
  { id: "maskAngle", label: "Mask turn", min: -180, max: 180, step: 1, neutral: 0, degrees: true, mask: true },
  { id: "maskFeather", label: "Mask edge", min: 0, max: 0.4, step: 0.005, neutral: 0.02, percent: true, mask: true },
];

export const keyProp = (id: KeyProp): KeyPropInfo =>
  KEY_PROPS.find((p) => p.id === id) ?? KEY_PROPS[0];

/** The properties that place and shape the picture (everything but sound and colour). */
export const SHAPE_PROPS: KeyProp[] = ["scale", "x", "y", "rotate", "opacity"];
export const COLOUR_PROPS: KeyProp[] = ["brightness", "contrast", "saturation"];
export const MASK_PROPS: KeyProp[] = [
  "maskX",
  "maskY",
  "maskSize",
  "maskAngle",
  "maskFeather",
];

const sorted = (list: Keyframe[]) => [...list].sort((a, b) => a.at - b.at);

/**
 * The value of one property `r` seconds into the layer. With no keyframes it is `fallback` — the layer's own
 * setting. Before the first keyframe it holds that one, after the last it holds that one, and in between it
 * travels on the curve of the keyframe it is heading for.
 */
export function keyAt(
  kf: KeyTracks | undefined,
  prop: KeyProp,
  r: number,
  fallback: number,
): number {
  const list = kf?.[prop];
  if (!list || list.length === 0) return fallback;
  if (list.length === 1) return list[0].value;
  if (r <= list[0].at) return list[0].value;
  const end = list[list.length - 1];
  if (r >= end.at) return end.value;
  let i = 0;
  while (i < list.length - 2 && r > list[i + 1].at) i++;
  const a = list[i];
  const b = list[i + 1];
  const span = Math.max(0.0001, b.at - a.at);
  const k = keyEase(Math.min(1, Math.max(0, (r - a.at) / span)), b.ease ?? "linear");
  return a.value + (b.value - a.value) * k;
}

/** Where the picture of a layer sits `r` seconds in, from its keyframes alone. */
export interface KeyPose {
  scale: number;
  /** Shift, as a share of the picture's width and height. */
  dx: number;
  dy: number;
  /** Extra turn, in degrees. */
  rotate: number;
  alpha: number;
}

export const NO_KEY_POSE: KeyPose = {
  scale: 1,
  dx: 0,
  dy: 0,
  rotate: 0,
  alpha: 1,
};

/** True when a layer has any keyframe at all (so the preview and the export can skip the work when it has none). */
export const hasKeys = (kf: KeyTracks | undefined): boolean =>
  !!kf && KEY_PROPS.some((p) => (kf[p.id]?.length ?? 0) > 0);

/** True when one property is driven by keyframes. */
export const keyed = (kf: KeyTracks | undefined, prop: KeyProp): boolean =>
  (kf?.[prop]?.length ?? 0) > 0;

/** The place, size, turn and see-through-ness of a layer `r` seconds in. `baseAlpha` is its own opacity. */
export function keyPose(
  kf: KeyTracks | undefined,
  r: number,
  baseAlpha = 1,
): KeyPose {
  if (!hasKeys(kf)) return baseAlpha === 1 ? NO_KEY_POSE : { ...NO_KEY_POSE, alpha: baseAlpha };
  return {
    scale: keyAt(kf, "scale", r, 1),
    dx: keyAt(kf, "x", r, 0),
    dy: keyAt(kf, "y", r, 0),
    rotate: keyAt(kf, "rotate", r, 0),
    alpha: keyAt(kf, "opacity", r, baseAlpha),
  };
}

/** Every moment that holds a keyframe of any property, in order: the diamonds drawn on the layer's bar. */
export function keyTimes(kf: KeyTracks | undefined): number[] {
  if (!kf) return [];
  const all: number[] = [];
  for (const p of KEY_PROPS) {
    for (const k of kf[p.id] ?? []) {
      if (!all.some((t) => Math.abs(t - k.at) < KEY_EPSILON)) all.push(k.at);
    }
  }
  return all.sort((a, b) => a - b);
}

/** The moment of the nearest keyframe to `at`, or null when none is within `KEY_EPSILON`. */
export function keyNear(kf: KeyTracks | undefined, at: number): number | null {
  for (const t of keyTimes(kf)) if (Math.abs(t - at) < KEY_EPSILON) return t;
  return null;
}

export const nextKeyTime = (kf: KeyTracks | undefined, after: number) =>
  keyTimes(kf).find((t) => t > after + KEY_EPSILON) ?? null;

export const prevKeyTime = (kf: KeyTracks | undefined, before: number) =>
  [...keyTimes(kf)].reverse().find((t) => t < before - KEY_EPSILON) ?? null;

/** The same list with one keyframe set at `at` (replacing any already there). */
export function putKey(
  kf: KeyTracks | undefined,
  prop: KeyProp,
  at: number,
  value: number,
  ease?: KeyEase,
): KeyTracks {
  const when = Math.max(0, at);
  const list = (kf?.[prop] ?? []).filter(
    (k) => Math.abs(k.at - when) >= KEY_EPSILON,
  );
  list.push({ at: when, value, ...(ease ? { ease } : {}) });
  return { ...kf, [prop]: sorted(list) };
}

/**
 * Sets several properties at one moment, the way the diamond button does. A property is only written when it is
 * given a value, so a layer that only ever changes size does not gather four other flat lists.
 */
export function putKeys(
  kf: KeyTracks | undefined,
  at: number,
  values: Partial<Record<KeyProp, number>>,
  ease?: KeyEase,
): KeyTracks {
  let out: KeyTracks = { ...kf };
  for (const [prop, value] of Object.entries(values) as [KeyProp, number][])
    out = putKey(out, prop, at, value, ease);
  return out;
}

/** Drops every keyframe at one moment, across all properties. */
export function dropKeysAt(
  kf: KeyTracks | undefined,
  at: number,
): KeyTracks | undefined {
  if (!kf) return undefined;
  const out: KeyTracks = {};
  for (const p of KEY_PROPS) {
    const list = (kf[p.id] ?? []).filter(
      (k) => Math.abs(k.at - at) >= KEY_EPSILON,
    );
    if (list.length > 0) out[p.id] = list;
  }
  return hasKeys(out) ? out : undefined;
}

/** Drops one property's keyframes, so its own setting takes over again. */
export function clearKeyProp(
  kf: KeyTracks | undefined,
  prop: KeyProp,
): KeyTracks | undefined {
  if (!kf) return undefined;
  const out = { ...kf };
  delete out[prop];
  return hasKeys(out) ? out : undefined;
}

/** Moves every keyframe at one moment to another, for dragging a diamond along the bar. */
export function moveKeysAt(
  kf: KeyTracks | undefined,
  from: number,
  to: number,
): KeyTracks | undefined {
  if (!kf) return undefined;
  const when = Math.max(0, to);
  const out: KeyTracks = {};
  for (const p of KEY_PROPS) {
    const list = kf[p.id] ?? [];
    const moving = list.find((k) => Math.abs(k.at - from) < KEY_EPSILON);
    const rest = list.filter(
      (k) =>
        Math.abs(k.at - from) >= KEY_EPSILON &&
        Math.abs(k.at - when) >= KEY_EPSILON,
    );
    if (moving) rest.push({ ...moving, at: when });
    if (rest.length > 0) out[p.id] = sorted(rest);
  }
  return hasKeys(out) ? out : undefined;
}

/** Puts the same curve on every keyframe at one moment. */
export function easeKeysAt(
  kf: KeyTracks | undefined,
  at: number,
  ease: KeyEase,
): KeyTracks | undefined {
  if (!kf) return undefined;
  const out: KeyTracks = {};
  for (const p of KEY_PROPS) {
    const list = kf[p.id] ?? [];
    if (list.length > 0)
      out[p.id] = list.map((k) =>
        Math.abs(k.at - at) < KEY_EPSILON
          ? { ...k, ...(ease === "linear" ? { ease: undefined } : { ease }) }
          : k,
      );
  }
  return out;
}

/** The curve shared by the keyframes at one moment, or "linear" when they disagree or have none. */
export function easeOfKeysAt(
  kf: KeyTracks | undefined,
  at: number,
): KeyEase {
  let found: KeyEase | null = null;
  for (const p of KEY_PROPS) {
    for (const k of kf?.[p.id] ?? []) {
      if (Math.abs(k.at - at) >= KEY_EPSILON) continue;
      const e = k.ease ?? "linear";
      if (found && found !== e) return "linear";
      found = e;
    }
  }
  return found ?? "linear";
}

/** True when any of the colour settings is driven by keyframes, so the look has to be worked out every frame. */
export const colourKeyed = (kf: KeyTracks | undefined): boolean =>
  COLOUR_PROPS.some((p) => keyed(kf, p));

/**
 * The brightness, contrast and colour of a layer `r` seconds in. Returns `base` untouched when none of them is
 * keyframed, so the usual path keeps working on the object it already had.
 */
export function keyAdjust(
  kf: KeyTracks | undefined,
  r: number,
  base: ClipAdjust | undefined,
): ClipAdjust | undefined {
  if (!colourKeyed(kf)) return base;
  const b = base ?? { brightness: 0, contrast: 0, saturation: 0 };
  return {
    brightness: keyAt(kf, "brightness", r, b.brightness),
    contrast: keyAt(kf, "contrast", r, b.contrast),
    saturation: keyAt(kf, "saturation", r, b.saturation),
  };
}

/**
 * Folds a layer's keyframes into the move a transition is already making, so the picture is placed once by both
 * the preview and the export. `r` is seconds from the start of the layer.
 */
export function keyFx(
  fx: EdgeFx,
  kf: KeyTracks | undefined,
  r: number,
): EdgeFx {
  if (!hasKeys(kf)) return fx;
  const k = keyPose(kf, r);
  return {
    alpha: fx.alpha * k.alpha,
    scale: fx.scale * k.scale,
    dx: fx.dx + k.dx,
    dy: (fx.dy ?? 0) + k.dy,
    spin: (fx.spin ?? 0) + k.rotate,
  };
}

/** How loud a layer is `r` seconds in: its keyframed loudness, or its own setting when it has none. */
export const keyVolume = (
  kf: KeyTracks | undefined,
  r: number,
  base: number,
) => keyAt(kf, "volume", r, base);

/** True when any part of the mask is driven by keyframes, so it has to be worked out every frame. */
export const maskKeyed = (kf: KeyTracks | undefined): boolean =>
  MASK_PROPS.some((p) => keyed(kf, p));

/**
 * The mask of a layer `r` seconds in. Returns the layer's own mask untouched when none of it is keyframed, so
 * the usual path keeps the object it already had (and the preview does not rebuild the shape every frame).
 */
export function keyMask(
  kf: KeyTracks | undefined,
  r: number,
  base: LayerMask | undefined,
): LayerMask | undefined {
  if (!base || !maskKeyed(kf)) return base;
  // Size is one number for both sides, so a mask keeps its shape as it grows; the two keep their ratio.
  const grow = keyAt(kf, "maskSize", r, Math.max(base.width, base.height));
  const was = Math.max(0.0001, Math.max(base.width, base.height));
  const k = grow / was;
  return {
    ...base,
    x: keyAt(kf, "maskX", r, base.x),
    y: keyAt(kf, "maskY", r, base.y),
    width: base.width * k,
    height: base.height * k,
    angle: keyAt(kf, "maskAngle", r, base.angle),
    feather: Math.max(0, keyAt(kf, "maskFeather", r, base.feather)),
  };
}
