import { overlapAfter } from "@/lib/clip";
import { KEY_EASES, keyEase } from "@/lib/video/ease";
import { hasKeys, keyPose } from "@/lib/video/keyframes";
import type {
  Clip,
  ClipTransition,
  DissolveEase,
  FilterId,
  Overlay,
  OverlayAnim,
  OverlayEnd,
  OverlayKey,
  OverlayPose,
  TextFontId,
  TextShadow,
  TransitionType,
} from "@/types";

/* ------------------------------ colour looks ------------------------------ */

/** The numbers behind a CSS filter (and the same maths used on the exported pictures). */
export interface FxParams {
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  grayscale: number;
}

const NEUTRAL: FxParams = {
  brightness: 1,
  contrast: 1,
  saturate: 1,
  sepia: 0,
  grayscale: 0,
};

export const FILTERS: Array<{
  id: FilterId;
  label: string;
  params: FxParams;
}> = [
  { id: "none", label: "None", params: NEUTRAL },
  {
    id: "vivid",
    label: "Vivid",
    params: { ...NEUTRAL, brightness: 1.05, contrast: 1.15, saturate: 1.5 },
  },
  {
    id: "warm",
    label: "Warm",
    params: {
      ...NEUTRAL,
      brightness: 1.05,
      contrast: 1.05,
      saturate: 1.2,
      sepia: 0.3,
    },
  },
  {
    id: "fresh",
    label: "Fresh",
    params: { ...NEUTRAL, brightness: 1.08, contrast: 0.95, saturate: 1.3 },
  },
  {
    id: "fade",
    label: "Fade",
    params: { ...NEUTRAL, brightness: 1.12, contrast: 0.82, saturate: 0.8 },
  },
  {
    id: "drama",
    label: "Drama",
    params: { ...NEUTRAL, brightness: 0.95, contrast: 1.4, saturate: 0.85 },
  },
  {
    id: "bw",
    label: "B&W",
    params: { ...NEUTRAL, contrast: 1.1, grayscale: 1 },
  },
  {
    id: "sepia",
    label: "Sepia",
    params: { ...NEUTRAL, sepia: 0.9, contrast: 1.05 },
  },
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The look of a clip: its filter (at its strength) with the brightness, contrast and colour sliders on top. */
export function clipFx(c: Pick<Clip, "filter" | "adjust">): FxParams {
  const preset =
    FILTERS.find((f) => f.id === (c.filter?.id ?? "none"))?.params ?? NEUTRAL;
  const k = Math.min(1, Math.max(0, c.filter?.strength ?? 1));
  const p: FxParams = {
    brightness: mix(1, preset.brightness, k),
    contrast: mix(1, preset.contrast, k),
    saturate: mix(1, preset.saturate, k),
    sepia: mix(0, preset.sepia, k),
    grayscale: mix(0, preset.grayscale, k),
  };
  const a = c.adjust;
  if (a) {
    p.brightness *= 1 + a.brightness * 0.5;
    p.contrast *= 1 + a.contrast * 0.5;
    p.saturate *= 1 + a.saturation;
  }
  return p;
}

export const isNeutralFx = (p: FxParams) =>
  Math.abs(p.brightness - 1) < 0.002 &&
  Math.abs(p.contrast - 1) < 0.002 &&
  Math.abs(p.saturate - 1) < 0.002 &&
  p.sepia < 0.002 &&
  p.grayscale < 0.002;

/** The CSS filter for these numbers ("" when the picture is left alone). Same text for the preview and the export. */
export function cssFilter(p: FxParams): string {
  if (isNeutralFx(p)) return "";
  const n = (v: number) => +v.toFixed(3);
  return `sepia(${n(p.sepia)}) grayscale(${n(p.grayscale)}) brightness(${n(
    p.brightness,
  )}) contrast(${n(p.contrast)}) saturate(${n(p.saturate)})`;
}

export const clipFilterCss = (c: Pick<Clip, "filter" | "adjust">) =>
  cssFilter(clipFx(c));

/**
 * The same look worked out one pixel at a time, for browsers whose canvas can't apply a CSS filter
 * (Safari). Follows the CSS definitions of each step, in the same order as `cssFilter`.
 */
export function applyFxToPixels(data: Uint8ClampedArray, p: FxParams) {
  const se = p.sepia;
  const gr = p.grayscale;
  const s = p.saturate;
  const sm = [
    0.393 + 0.607 * (1 - se),
    0.769 - 0.769 * (1 - se),
    0.189 - 0.189 * (1 - se),
    0.349 - 0.349 * (1 - se),
    0.686 + 0.314 * (1 - se),
    0.168 - 0.168 * (1 - se),
    0.272 - 0.272 * (1 - se),
    0.534 - 0.534 * (1 - se),
    0.131 + 0.869 * (1 - se),
  ];
  const gm = [
    0.2126 + 0.7874 * (1 - gr),
    0.7152 - 0.7152 * (1 - gr),
    0.0722 - 0.0722 * (1 - gr),
    0.2126 - 0.2126 * (1 - gr),
    0.7152 + 0.2848 * (1 - gr),
    0.0722 - 0.0722 * (1 - gr),
    0.2126 - 0.2126 * (1 - gr),
    0.7152 - 0.7152 * (1 - gr),
    0.0722 + 0.9278 * (1 - gr),
  ];
  const tm = [
    0.213 + 0.787 * s,
    0.715 - 0.715 * s,
    0.072 - 0.072 * s,
    0.213 - 0.213 * s,
    0.715 + 0.285 * s,
    0.072 - 0.072 * s,
    0.213 - 0.213 * s,
    0.715 - 0.715 * s,
    0.072 + 0.928 * s,
  ];
  const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;
    [r, g, b] = [
      clamp(sm[0] * r + sm[1] * g + sm[2] * b),
      clamp(sm[3] * r + sm[4] * g + sm[5] * b),
      clamp(sm[6] * r + sm[7] * g + sm[8] * b),
    ];
    [r, g, b] = [
      clamp(gm[0] * r + gm[1] * g + gm[2] * b),
      clamp(gm[3] * r + gm[4] * g + gm[5] * b),
      clamp(gm[6] * r + gm[7] * g + gm[8] * b),
    ];
    r = clamp(r * p.brightness);
    g = clamp(g * p.brightness);
    b = clamp(b * p.brightness);
    r = clamp((r - 0.5) * p.contrast + 0.5);
    g = clamp((g - 0.5) * p.contrast + 0.5);
    b = clamp((b - 0.5) * p.contrast + 0.5);
    [r, g, b] = [
      clamp(tm[0] * r + tm[1] * g + tm[2] * b),
      clamp(tm[3] * r + tm[4] * g + tm[5] * b),
      clamp(tm[6] * r + tm[7] * g + tm[8] * b),
    ];
    data[i] = Math.round(r * 255);
    data[i + 1] = Math.round(g * 255);
    data[i + 2] = Math.round(b * 255);
  }
}

/** How a clip's picture is turned, fitted and coloured, as the player wants it. */
export const lookOf = (c: Clip) => ({
  rotate: c.rotate,
  flip: c.flip,
  fill: c.fill,
  crop: c.crop,
  aspect: c.width && c.height ? c.width / c.height : undefined,
  filter: clipFilterCss(c) || undefined,
  mask: c.mask,
});

/* ------------------------------ transitions ------------------------------ */

export const TRANSITIONS: Array<{ id: TransitionType; label: string }> = [
  { id: "dissolve", label: "Dissolve" },
  { id: "fade", label: "Fade" },
  { id: "zoom", label: "Zoom" },
  { id: "slide", label: "Slide" },
];

export const MIN_TRANSITION = 0.2;
export const MAX_TRANSITION = 1.5;
export const DEFAULT_TRANSITION = 0.6;
/** A dissolve is an overlap of two whole clips, so it can be longer than the other transitions. */
export const DEFAULT_DISSOLVE = 1;
export const MIN_DISSOLVE = 0.2;
export const MAX_DISSOLVE = 3;

export const DISSOLVE_EASES: Array<{ id: DissolveEase; label: string }> = [
  { id: "linear", label: "Even" },
  { id: "in", label: "Ease in" },
  { id: "out", label: "Ease out" },
  { id: "smooth", label: "Smooth" },
];

/** How far a dissolve has gone (0 to 1) after `p` of its length has passed (0 to 1). */
export function dissolveProgress(p: number, ease: DissolveEase = "linear") {
  const k = Math.min(1, Math.max(0, p));
  if (ease === "in") return k * k;
  if (ease === "out") return 1 - (1 - k) * (1 - k);
  if (ease === "smooth") return k * k * (3 - 2 * k);
  return k;
}

/** The sound of a dissolve: the clip going out and the clip coming in keep a steady loudness together. */
export const dissolveGain = (p: number) =>
  Math.sin((Math.min(1, Math.max(0, p)) * Math.PI) / 2);

/** What a clip knows about a dissolve at its start (`In`: the clip before ends over it) or its end (`Out`). */
export interface ItemDissolve {
  /** Seconds the two clips overlap. */
  overlap: number;
  ease: DissolveEase;
}

/** How the end of one clip and the start of the next are changed at a transition. */
export interface EdgeFx {
  alpha: number;
  scale: number;
  /** Sideways move, as a share of the picture's width. */
  dx: number;
  /** Up-and-down move, as a share of the picture's height (keyframes only; a transition leaves it at 0). */
  dy?: number;
  /** Extra turn in degrees, on top of the clip's quarter turns (keyframes only). */
  spin?: number;
}

export const NO_FX: EdgeFx = { alpha: 1, scale: 1, dx: 0 };

/**
 * `p` is 0 when the picture is fully there and 1 when it is fully gone. The end of a clip goes from 0 to 1,
 * the start of the next one from 1 to 0.
 */
export function edgeFx(
  type: Exclude<TransitionType, "dissolve">,
  p: number,
  side: "out" | "in",
): EdgeFx {
  const k = Math.min(1, Math.max(0, p));
  if (type === "fade") return { alpha: 1 - k, scale: 1, dx: 0 };
  if (type === "zoom") return { alpha: 1 - k, scale: 1 + 0.4 * k, dx: 0 };
  return { alpha: 1, scale: 1, dx: side === "out" ? -k : k };
}

/** Half of a transition (the share that falls on each side of the cut), kept short enough for both clips. */
export function transitionHalf(
  t: ClipTransition,
  lengthA: number,
  lengthB: number,
): number {
  return Math.max(
    0,
    Math.min(t.duration, 0.8 * Math.min(lengthA, lengthB)) / 2,
  );
}

export interface ItemFx {
  type: Exclude<TransitionType, "dissolve">;
  half: number;
}

/** What the end and start of clip `index` do, given its neighbours. `len` is a clip's length in the video. */
export function edgesOf(
  clips: Clip[],
  index: number,
  len: (c: Clip) => number,
): {
  fxIn?: ItemFx;
  fxOut?: ItemFx;
  dissolveIn?: ItemDissolve;
  dissolveOut?: ItemDissolve;
} {
  const me = clips[index];
  const prev = clips[index - 1];
  const next = clips[index + 1];
  const out: ReturnType<typeof edgesOf> = {};
  if (me.transition && next) {
    if (me.transition.type === "dissolve") {
      const overlap = overlapAfter(clips, index);
      if (overlap > 0)
        out.dissolveOut = { overlap, ease: me.transition.ease ?? "linear" };
    } else
      out.fxOut = {
        type: me.transition.type,
        half: transitionHalf(me.transition, len(me), len(next)),
      };
  }
  if (prev?.transition) {
    if (prev.transition.type === "dissolve") {
      const overlap = overlapAfter(clips, index - 1);
      if (overlap > 0)
        out.dissolveIn = { overlap, ease: prev.transition.ease ?? "linear" };
    } else
      out.fxIn = {
        type: prev.transition.type,
        half: transitionHalf(prev.transition, len(prev), len(me)),
      };
  }
  return out;
}

/** The effect on a frame `r` seconds into a clip that lasts `length` seconds. */
export function fxAt(
  fx: {
    fxIn?: ItemFx;
    fxOut?: ItemFx;
    dissolveIn?: ItemDissolve;
    fadeIn?: number;
    fadeOut?: number;
  },
  r: number,
  length: number,
): EdgeFx {
  let out = NO_FX;
  // The clip's own Fade (in and out) darkens the picture to black, the same way it lowers the sound.
  const fi = Math.min(fx.fadeIn ?? 0, length / 2);
  const fo = Math.min(fx.fadeOut ?? 0, length / 2);
  let fade = 1;
  if (fi > 0) fade *= Math.min(1, Math.max(0, r / fi));
  if (fo > 0) fade *= Math.min(1, Math.max(0, (length - r) / fo));
  if (fade < 1) out = { ...NO_FX, alpha: fade };
  // A dissolve brings the clip in over the end of the one before it (which is still playing underneath).
  const d = fx.dissolveIn;
  if (d && d.overlap > 0 && r < d.overlap)
    out = {
      ...out,
      alpha: out.alpha * dissolveProgress(r / d.overlap, d.ease),
    };
  if (fx.fxIn && fx.fxIn.half > 0 && r < fx.fxIn.half) {
    out = edgeFx(fx.fxIn.type, 1 - r / fx.fxIn.half, "in");
  }
  if (fx.fxOut && fx.fxOut.half > 0 && r > length - fx.fxOut.half) {
    const o = edgeFx(
      fx.fxOut.type,
      (r - (length - fx.fxOut.half)) / fx.fxOut.half,
      "out",
    );
    out = {
      alpha: out.alpha * o.alpha,
      scale: out.scale * o.scale,
      dx: out.dx + o.dx,
    };
  }
  return out;
}

/* -------------------------------- overlays -------------------------------- */

export const TEXT_COLORS = [
  "#ffffff",
  "#111111",
  "#ffd60a",
  "#ff453a",
  "#ff9f0a",
  "#30d158",
  "#0a84ff",
  "#ff6bd6",
];

/**
 * The largest a text or sticker may be made: fifteen times the width of the picture, so a single letter can
 * fill the frame and run far off both edges.
 */
export const MAX_TEXT_SIZE = 15;
/** The largest a video or picture on top may be made. */
export const MAX_LAYER_SIZE = 5;
/**
 * How far past the edge of the picture a text, sticker or window may be dragged or placed, as a share of the
 * picture's width and height. Half a picture each way, so something can sit almost entirely off screen and be
 * brought in by a movement.
 */
export const OFF_FRAME = 0.5;
/** Keeps a place within that limit. */
export const clampPlace = (v: number) =>
  Math.min(1 + OFF_FRAME, Math.max(-OFF_FRAME, v));
export const DEFAULT_TEXT_SIZE = 0.07;
export const DEFAULT_STICKER_SIZE = 0.16;
export const MIN_OVERLAY_SECONDS = 0.3;

/** How long an appear / disappear animation lasts at most, in seconds (shorter for a short text). */
export const ANIM_SECONDS = 0.5;

/**
 * Typing in runs across almost the whole time the text is up, so there is no static tail — and, because
 * subtitles are laid out end to end (see `spreadCues`), the typing of one carries on until the next is due.
 * It stops at this share of the time, so the finished line can be read as a whole before it goes.
 */
const TYPE_SHARE = 0.9;

/** A text held far longer than its words need is capped here, so the typing never crawls. */
const TYPE_SLOWEST_PER_LETTER = 0.25;

/** Typing out un-types at a steady pace instead, so going away never takes the whole time the text is up. */
const TYPE_OUT_PER_LETTER = 0.045;

const letterCount = (o: Overlay) =>
  Math.max(1, o.text.replace(/\n/g, "").length);

/** How long the typing-in of this text takes, in seconds. */
function typeInSeconds(o: Overlay, length: number) {
  return Math.min(
    length * TYPE_SHARE,
    letterCount(o) * TYPE_SLOWEST_PER_LETTER,
  );
}

/** How long the typing-out of this text takes, in seconds. */
function typeOutSeconds(o: Overlay, length: number) {
  return Math.min(
    Math.max(letterCount(o) * TYPE_OUT_PER_LETTER, 0.25),
    length * 0.6,
  );
}

export const ANIMS: Array<{ id: OverlayAnim; label: string; text?: boolean }> =
  [
    { id: "fade", label: "Fade" },
    { id: "pop", label: "Pop" },
    { id: "slide", label: "Slide up" },
    { id: "bounce", label: "Bounce" },
    { id: "type", label: "Typing", text: true },
  ];

const easeInOut = (p: number) =>
  p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);

const outBack = (p: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
};
const outBounce = (p: number) => {
  const n = 7.5625;
  const d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
};

/** How far along the appear animation is, `e` from 0 (just starting) to 1 (finished), as extra size, shift, see-through-ness and typing. */
function animate(kind: OverlayAnim, e: number, isText: boolean) {
  const pose: OverlayPose = { scale: 1, dx: 0, dy: 0, reveal: 1 };
  let alpha = 1;
  switch (kind) {
    case "fade":
      alpha = e;
      break;
    case "pop":
      pose.scale = Math.max(0.01, 0.55 + 0.45 * outBack(e));
      alpha = Math.min(1, e * 3);
      break;
    case "slide":
      pose.dy = (1 - e) * 0.07;
      alpha = e;
      break;
    case "bounce":
      pose.dy = -(1 - outBounce(e)) * 0.16;
      alpha = Math.min(1, e * 5);
      break;
    case "type":
      if (isText) pose.reveal = e;
      else alpha = e;
      break;
  }
  return { pose, alpha };
}

/**
 * The values of a text or sticker `t` seconds into the video: its own, or moving between its keyframes, with the
 * appear / disappear animation on top. `still` leaves the animation out (a text being edited stays fully visible).
 */
export function overlayAt(o: Overlay, t: number, still = false): Overlay {
  const length = Math.max(0.01, o.duration);
  const p = Math.min(1, Math.max(0, (t - o.start) / length));
  let out: Overlay = o;
  const to = o.to;
  if (to) {
    const mine = (at: number, v: OverlayEnd): OverlayKey => ({ at, ...v });
    const points: OverlayKey[] = [
      mine(0, { x: o.x, y: o.y, size: o.size, opacity: o.opacity ?? 1 }),
      ...[...(o.keys ?? [])]
        .filter((k) => k.at > 0.001 && k.at < 0.999)
        .sort((a, b) => a.at - b.at),
      mine(1, to),
    ];
    let i = 0;
    while (i < points.length - 2 && p > points[i + 1].at) i++;
    const a = points[i];
    const b = points[i + 1];
    const span = Math.max(0.001, b.at - a.at);
    const q = Math.min(1, Math.max(0, (p - a.at) / span));
    // The curve belongs to the keyframe being moved towards. Without one: a single move eases in and out, and
    // with keyframes in between it keeps going through them evenly (what it did before curves could be chosen).
    const k = b.ease
      ? keyEase(q, b.ease)
      : points.length === 2
        ? easeInOut(q)
        : q;
    const mix = (x: number, y: number) => x + (y - x) * k;
    out = {
      ...o,
      x: mix(a.x, b.x),
      y: mix(a.y, b.y),
      size: mix(a.size, b.size),
      opacity: mix(a.opacity, b.opacity),
    };
  }
  // Keyframes sit on top of the older start-to-end move: a shift, a size, a turn and a see-through-ness.
  const k = hasKeys(o.kf) ? keyPose(o.kf, t - o.start, out.opacity ?? 1) : null;
  if (k)
    out = {
      ...out,
      x: out.x + k.dx,
      y: out.y + k.dy,
      size: out.size * k.scale,
      opacity: k.alpha,
    };
  const spin = k?.rotate ?? 0;
  if (still || (!o.animIn && !o.animOut))
    return spin
      ? { ...out, pose: { scale: 1, dx: 0, dy: 0, reveal: 1, spin } }
      : out;
  const isText = o.kind === "text";
  const span = Math.min(ANIM_SECONDS, length / 3);
  // Typing has its own time (in: the whole stay; out: a steady pace); every other animation keeps its short one.
  const inSpan =
    isText && o.animIn === "type" ? typeInSeconds(o, length) : span;
  const outSpan =
    isText && o.animOut === "type" ? typeOutSeconds(o, length) : span;
  const seen = t - o.start;
  const left = o.start + length - t;
  let pose: OverlayPose = { scale: 1, dx: 0, dy: 0, reveal: 1 };
  let alpha = 1;
  if (o.animIn && seen < inSpan) {
    const r = animate(o.animIn, Math.max(0, seen / inSpan), isText);
    pose = r.pose;
    alpha = r.alpha;
  } else if (o.animOut && left < outSpan) {
    // The way out is the way in played backwards.
    const r = animate(o.animOut, Math.max(0, left / span), isText);
    pose = r.pose;
    alpha = r.alpha;
  } else return out;
  return {
    ...out,
    opacity: (out.opacity ?? 1) * alpha,
    pose: spin ? { ...pose, spin: (pose.spin ?? 0) + spin } : pose,
  };
}

/* ------------------------------- green screen ------------------------------- */

const hex3 = (c: string) => {
  const n = parseInt(c.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const cbcr = (r: number, g: number, b: number) =>
  [
    -0.168736 * r - 0.331264 * g + 0.5 * b,
    0.5 * r - 0.418688 * g - 0.081312 * b,
  ] as const;

/**
 * Makes the pixels close to the key colour see-through. Distance is measured in colour only (not brightness), so
 * the shadows on a green screen go too. Used by the preview and the export alike.
 */
export function applyChromaKey(
  data: Uint8ClampedArray,
  key: { color: string; similarity: number; smooth: number },
) {
  const [kr, kg, kb] = hex3(key.color);
  const [kcb, kcr] = cbcr(kr, kg, kb);
  const lo = key.similarity * 120;
  const hi = lo + Math.max(1, key.smooth * 120);
  for (let i = 0; i < data.length; i += 4) {
    const [cb, cr] = cbcr(data[i], data[i + 1], data[i + 2]);
    const d = Math.hypot(cb - kcb, cr - kcr);
    if (d >= hi) continue;
    const a = d <= lo ? 0 : (d - lo) / (hi - lo);
    data[i + 3] = Math.round(data[i + 3] * a);
  }
}

/** The sticker picker. */
export const STICKERS = [
  "😀",
  "😂",
  "🥹",
  "😍",
  "😎",
  "🤩",
  "😭",
  "😡",
  "👍",
  "👏",
  "🙏",
  "💪",
  "🔥",
  "✨",
  "❤️",
  "💯",
  "🎉",
  "🎂",
  "🎁",
  "🎵",
  "⭐",
  "🌈",
  "☀️",
  "🌙",
  "🚀",
  "💥",
  "💡",
  "📍",
  "✅",
  "❌",
  "⚠️",
  "➡️",
];

/** The emoji font stack, shared by the preview and the export so both look the same. */
export const EMOJI_FONT =
  '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
export const TEXT_FONT =
  'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

/**
 * The fonts offered for text. They are loaded with the app (see `app/layout.tsx`), so they work offline too. The
 * first name of each is the one the bundled file is registered under; the second is for a copy on the device.
 */
export const TEXT_FONTS: Array<{
  id: TextFontId;
  label: string;
  family: string;
}> = [
  { id: "classic", label: "Classic", family: TEXT_FONT },
  {
    id: "poppins",
    label: "Poppins",
    family: 'Poppins, "Segoe UI", sans-serif',
  },
  {
    id: "playfair",
    label: "Playfair",
    family: 'playfair, "Playfair Display", Georgia, serif',
  },
  {
    id: "bebas",
    label: "Bebas",
    family: 'bebas, "Bebas Neue", Impact, sans-serif',
  },
  {
    id: "pacifico",
    label: "Pacifico",
    family: 'Pacifico, "Snell Roundhand", cursive',
  },
  { id: "caveat", label: "Caveat", family: 'Caveat, "Bradley Hand", cursive' },
  {
    id: "mono",
    label: "Mono",
    family: 'spaceMono, "Space Mono", Menlo, Consolas, monospace',
  },
  {
    id: "montserrat",
    label: "Montserrat",
    family: 'montserrat, "Segoe UI", sans-serif',
  },
  {
    id: "oswald",
    label: "Oswald",
    family: 'oswald, "Arial Narrow", sans-serif',
  },
  {
    id: "lato",
    label: "Lato",
    family: 'lato, "Segoe UI", sans-serif',
  },
  {
    id: "raleway",
    label: "Raleway",
    family: 'raleway, "Segoe UI", sans-serif',
  },
  {
    id: "rubik",
    label: "Rubik",
    family: 'rubik, "Segoe UI", sans-serif',
  },
  {
    id: "josefin",
    label: "Josefin",
    family: 'josefinSans, "Century Gothic", sans-serif',
  },
  {
    id: "comfortaa",
    label: "Comfortaa",
    family: 'comfortaa, "Trebuchet MS", sans-serif',
  },
  {
    id: "anton",
    label: "Anton",
    family: 'anton, Impact, sans-serif',
  },
  {
    id: "archivo",
    label: "Archivo",
    family: 'archivoBlack, Impact, sans-serif',
  },
  {
    id: "merriweather",
    label: "Merriweather",
    family: 'merriweather, Georgia, serif',
  },
  {
    id: "lora",
    label: "Lora",
    family: 'lora, Georgia, serif',
  },
  {
    id: "abril",
    label: "Abril",
    family: 'abrilFatface, Georgia, serif',
  },
  {
    id: "lobster",
    label: "Lobster",
    family: 'lobster, cursive',
  },
  {
    id: "bungee",
    label: "Bungee",
    family: 'bungee, Impact, sans-serif',
  },
  {
    id: "alfaslab",
    label: "Alfa Slab",
    family: 'alfaSlab, Georgia, serif',
  },
  {
    id: "luckiest",
    label: "Luckiest",
    family: 'luckiestGuy, Impact, cursive',
  },
  {
    id: "marker",
    label: "Marker",
    family: 'permanentMarker, cursive',
  },
  {
    id: "bangers",
    label: "Bangers",
    family: 'bangers, Impact, cursive',
  },
  {
    id: "shrikhand",
    label: "Shrikhand",
    family: 'shrikhand, Georgia, serif',
  },
  {
    id: "titan",
    label: "Titan",
    family: 'titanOne, Impact, cursive',
  },
  {
    id: "dancing",
    label: "Dancing",
    family: 'dancingScript, "Brush Script MT", cursive',
  },
  {
    id: "satisfy",
    label: "Satisfy",
    family: 'satisfy, cursive',
  },
  {
    id: "indie",
    label: "Indie",
    family: 'indieFlower, cursive',
  },
  {
    id: "greatvibes",
    label: "Great Vibes",
    family: 'greatVibes, cursive',
  },
  {
    id: "courier",
    label: "Courier",
    family: 'courierPrime, Courier, monospace',
  },
];

/** What the optional text settings mean when they are missing. */
export const DEFAULT_STROKE_COLOR = "rgba(0,0,0,0.55)";
export const DEFAULT_STROKE_WIDTH = 0.16;
export const DEFAULT_BOX_COLOR = "#000000";
export const DEFAULT_BOX_OPACITY = 0.62;
export const MAX_STROKE_WIDTH = 0.4;

/** Every setting of a text worked out (missing ones filled with the defaults), for the preview and the export alike. */
export function textLook(o: Overlay) {
  const font = TEXT_FONTS.find((f) => f.id === o.font) ?? TEXT_FONTS[0];
  return {
    family: font.family,
    weight: o.bold === false ? 400 : 700,
    italic: !!o.italic,
    align: o.align ?? "center",
    opacity: o.opacity ?? 1,
    strokeWidth: o.strokeWidth ?? (o.box ? 0 : DEFAULT_STROKE_WIDTH),
    strokeColor: o.strokeColor ?? DEFAULT_STROKE_COLOR,
    boxColor: o.boxColor ?? DEFAULT_BOX_COLOR,
    boxOpacity: o.boxOpacity ?? DEFAULT_BOX_OPACITY,
    shadow: o.shadow,
  };
}

/** The `font` value for a canvas, for a text of `px` pixels. */
export const textFontCss = (o: Overlay, px: number) => {
  const l = textLook(o);
  return `${l.italic ? "italic " : ""}${l.weight} ${px}px ${l.family}`;
};

/** A shadow to start from when one is first switched on: a soft dark one, just below the letters. */
export const DEFAULT_SHADOW: TextShadow = {
  color: "#000000",
  opacity: 0.55,
  blur: 0.08,
  x: 0.03,
  y: 0.04,
};

/** The settings put back to the default look (words, place and timing stay). */
export const TEXT_STYLE_RESET: Partial<Overlay> = {
  size: DEFAULT_TEXT_SIZE,
  color: "#ffffff",
  box: false,
  font: undefined,
  bold: undefined,
  italic: undefined,
  align: undefined,
  opacity: undefined,
  strokeColor: undefined,
  strokeWidth: undefined,
  boxColor: undefined,
  boxOpacity: undefined,
  shadow: undefined,
};

/** Text looks to start from: each sets the font, colour, outline and box in one tap (words, place and timing stay). */
export const TEXT_PRESETS: Array<{
  id: string;
  label: string;
  patch: Partial<Overlay>;
}> = [
  { id: "classic", label: "Classic", patch: { ...TEXT_STYLE_RESET } },
  {
    id: "boxed",
    label: "Boxed",
    patch: {
      ...TEXT_STYLE_RESET,
      box: true,
      boxColor: "#000000",
      boxOpacity: 0.62,
    },
  },
  {
    id: "caption",
    label: "Caption",
    patch: {
      ...TEXT_STYLE_RESET,
      color: "#ffd60a",
      strokeColor: "#000000",
      strokeWidth: 0.22,
      size: 0.06,
    },
  },
  {
    id: "title",
    label: "Title",
    patch: {
      ...TEXT_STYLE_RESET,
      font: "bebas",
      size: 0.11,
      strokeColor: "#000000",
      strokeWidth: 0.12,
    },
  },
  {
    id: "script",
    label: "Script",
    patch: {
      ...TEXT_STYLE_RESET,
      font: "pacifico",
      size: 0.08,
      color: "#ff6bd6",
      strokeColor: "#ffffff",
      strokeWidth: 0.1,
    },
  },
  {
    id: "elegant",
    label: "Elegant",
    patch: { ...TEXT_STYLE_RESET, font: "playfair", italic: true, size: 0.07 },
  },
  {
    id: "label",
    label: "Label",
    patch: {
      ...TEXT_STYLE_RESET,
      color: "#000000",
      box: true,
      boxColor: "#ffffff",
      boxOpacity: 1,
      strokeWidth: 0,
    },
  },
  {
    id: "neon",
    label: "Neon",
    patch: {
      ...TEXT_STYLE_RESET,
      font: "poppins",
      color: "#30d158",
      strokeColor: "#003d14",
      strokeWidth: 0.18,
    },
  },
];

/** Is this overlay showing at second `t` of the video? */
export const overlayActive = (o: Overlay, t: number) =>
  t >= o.start - 1e-6 && t < o.start + o.duration - 1e-6;

/** Draws a text or sticker onto a canvas of `W` x `H` the same way the preview shows it. */
export function drawOverlay(
  g: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  o: Overlay,
  W: number,
  H: number,
) {
  if (o.kind === "text" && !o.text.trim()) return;
  const px = o.size * W;
  const look = textLook(o);
  g.save();
  g.translate(o.x * W, o.y * H);
  const pose = o.pose;
  if (pose) {
    g.translate(pose.dx * W, pose.dy * H);
    g.scale(pose.scale, pose.scale);
    if (pose.spin) g.rotate((pose.spin * Math.PI) / 180);
  }
  g.globalAlpha = o.opacity ?? 1;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (o.kind === "sticker") {
    g.font = `${px * 1.4}px ${EMOJI_FONT}`;
    g.fillText(o.text, 0, 0);
    g.restore();
    return;
  }
  const lines = o.text.split("\n");
  g.font = textFontCss(o, px);
  const lh = px * 1.2;
  const top = (-(lines.length - 1) * lh) / 2;
  const widths = lines.map((l) => g.measureText(l).width);
  const block = Math.max(...widths);
  // Lines are lined up inside the block; the block itself stays centred on the spot.
  const x =
    look.align === "left" ? -block / 2 : look.align === "right" ? block / 2 : 0;
  // Typing: only the first letters show, but each line keeps the place it will have when it is complete.
  let shown = lines;
  let at: (i: number) => number = () => x;
  if (pose && pose.reveal < 1) {
    let left = Math.round(lines.join("").length * pose.reveal);
    shown = lines.map((l) => {
      const part = l.slice(0, Math.max(0, left));
      left -= l.length;
      return part;
    });
    g.textAlign = "left";
    at = (i) =>
      look.align === "left"
        ? -block / 2
        : look.align === "right"
          ? block / 2 - widths[i]
          : -widths[i] / 2;
  } else g.textAlign = look.align;
  if (o.box) {
    const w = block + px * 0.9;
    const h = lines.length * lh + px * 0.5;
    g.save();
    g.globalAlpha = look.opacity * look.boxOpacity;
    g.fillStyle = look.boxColor;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, px * 0.3);
    g.fill();
    g.restore();
  }
  // The shadow is drawn under the outline and the letters, as its own pass, so the letters never darken it.
  const sh = look.shadow;
  if (sh && sh.opacity > 0) {
    g.save();
    g.globalAlpha = look.opacity * sh.opacity;
    g.shadowColor = sh.color;
    g.shadowBlur = px * sh.blur;
    g.shadowOffsetX = px * sh.x;
    g.shadowOffsetY = px * sh.y;
    // The letters themselves are drawn in the shadow's colour: with no blur and no offset it reads as a halo,
    // and with an offset the shadow sits where it should while the letters above cover this pass.
    g.fillStyle = sh.color;
    if (look.strokeWidth > 0) {
      g.lineJoin = "round";
      g.lineWidth = px * look.strokeWidth;
      g.strokeStyle = sh.color;
      shown.forEach((l, i) => g.strokeText(l, at(i), top + i * lh));
    }
    shown.forEach((l, i) => g.fillText(l, at(i), top + i * lh));
    g.restore();
  }
  if (look.strokeWidth > 0) {
    g.lineJoin = "round";
    g.lineWidth = px * look.strokeWidth;
    g.strokeStyle = look.strokeColor;
    shown.forEach((l, i) => g.strokeText(l, at(i), top + i * lh));
  }
  g.fillStyle = o.color;
  shown.forEach((l, i) => g.fillText(l, at(i), top + i * lh));
  g.restore();
}

// Kept here as well, because the panels have always reached for them through this module.
export { KEY_EASES, keyEase };
