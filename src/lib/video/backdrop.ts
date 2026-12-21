import type { VideoBackground } from "@/types";

/*
 * What fills the bars around a picture that does not fill the shape of the video: black (the default), a blurred
 * copy of the picture, a plain colour, a ready-made colour template, or a template the user built. The preview
 * (CSS) and the export (canvas) both paint it from the same description here, with the canvas maths written to
 * land exactly where CSS puts the colours, so the two match.
 *
 * How it is written in the project:
 *   "#rrggbb"                             a plain colour
 *   "blend:<id>"                          one of the ready-made templates below
 *   "grad:<linear|radial>:<angle>:<c1>,<c2>[,<c3>]"   a template the user built — complete in itself, so it
 *                                         exports the same on any device without a saved list to look it up in
 */

/** A colour template: two or three colours, along a line at an angle or outwards from the middle. */
export interface GradientSpec {
  kind: "linear" | "radial";
  /** CSS angle in degrees (0 = towards the top, 90 = towards the right). Unused for radial. */
  angle: number;
  /** Two or three colours, evenly spread. */
  stops: string[];
}

/** Plain colours to choose from. */
export const BACKGROUND_COLORS: Array<{ id: string; label: string }> = [
  { id: "#ffffff", label: "White" },
  { id: "#f2f2f2", label: "Paper" },
  { id: "#1c1c22", label: "Charcoal" },
  { id: "#0f3d2e", label: "Forest" },
  { id: "#13314f", label: "Navy" },
  { id: "#5b1f3a", label: "Plum" },
  { id: "#b23a2f", label: "Brick" },
  { id: "#e8c37a", label: "Sand" },
];

/**
 * Ready-made colour templates. The first eight keep the ids projects already use ("blend:sunset" …), so nothing
 * saved before changes name.
 */
export const BACKGROUND_TEMPLATES: Array<{
  id: string;
  label: string;
  spec: GradientSpec;
}> = [
  {
    id: "sunset",
    label: "Sunset",
    spec: { kind: "linear", angle: 180, stops: ["#ff7a45", "#c41d7f"] },
  },
  {
    id: "ocean",
    label: "Ocean",
    spec: { kind: "linear", angle: 180, stops: ["#1f6fb2", "#0b2a4a"] },
  },
  {
    id: "mint",
    label: "Mint",
    spec: { kind: "linear", angle: 135, stops: ["#9be8c9", "#2f8f6b"] },
  },
  {
    id: "berry",
    label: "Berry",
    spec: { kind: "linear", angle: 135, stops: ["#7b2ff7", "#f107a3"] },
  },
  {
    id: "dusk",
    label: "Dusk",
    spec: { kind: "linear", angle: 180, stops: ["#2b2b57", "#0d0d1a"] },
  },
  {
    id: "peach",
    label: "Peach",
    spec: { kind: "linear", angle: 225, stops: ["#ffd3a5", "#fd6585"] },
  },
  {
    id: "slate",
    label: "Slate",
    spec: { kind: "linear", angle: 180, stops: ["#8e9eab", "#2c3e50"] },
  },
  {
    id: "gold",
    label: "Gold",
    spec: { kind: "linear", angle: 135, stops: ["#f7971e", "#8e5a00"] },
  },
  {
    id: "aurora",
    label: "Aurora",
    spec: {
      kind: "linear",
      angle: 160,
      stops: ["#00c9a7", "#845ec2", "#2c1a4d"],
    },
  },
  {
    id: "flamingo",
    label: "Flamingo",
    spec: {
      kind: "linear",
      angle: 135,
      stops: ["#ffafbd", "#ff6f91", "#c34a7a"],
    },
  },
  {
    id: "lagoon",
    label: "Lagoon",
    spec: {
      kind: "linear",
      angle: 180,
      stops: ["#a8edea", "#38a3a5", "#22577a"],
    },
  },
  {
    id: "citrus",
    label: "Citrus",
    spec: {
      kind: "linear",
      angle: 120,
      stops: ["#fdfc47", "#f9a826", "#f3722c"],
    },
  },
  {
    id: "lavender",
    label: "Lavender",
    spec: { kind: "linear", angle: 180, stops: ["#e0c3fc", "#8ec5fc"] },
  },
  {
    id: "glow",
    label: "Glow",
    spec: {
      kind: "radial",
      angle: 0,
      stops: ["#ffb26b", "#ff5e62", "#3a0f2e"],
    },
  },
  {
    id: "spotlight",
    label: "Spotlight",
    spec: { kind: "radial", angle: 0, stops: ["#4a4a5e", "#121218"] },
  },
  {
    id: "neon",
    label: "Neon",
    spec: {
      kind: "radial",
      angle: 0,
      stops: ["#00f5d4", "#7b2ff7", "#0b0b1f"],
    },
  },
];

/** @deprecated kept for callers written before templates had a spec; same list. */
export const BACKGROUND_BLENDS = BACKGROUND_TEMPLATES;

/** How a ready-made template is written down in the project. */
export const blendId = (id: string) => `blend:${id}`;

const HEX = /^#[0-9a-f]{6}$/i;

/** How a built template is written down: complete in itself, so it needs no saved list to be read back. */
export function customId(spec: GradientSpec): string {
  const angle = Math.round(((spec.angle % 360) + 360) % 360);
  return `grad:${spec.kind}:${angle}:${spec.stops.join(",")}`;
}

/** A built template read back, or null when the text isn't one (or is damaged). */
export function customOf(
  background: VideoBackground | undefined,
): GradientSpec | null {
  if (typeof background !== "string" || !background.startsWith("grad:"))
    return null;
  const [, kind, angle, list] = background.split(":");
  const stops = (list ?? "").split(",");
  if (kind !== "linear" && kind !== "radial") return null;
  if (stops.length < 2 || stops.length > 3 || !stops.every((s) => HEX.test(s)))
    return null;
  const a = Number(angle);
  return { kind, angle: Number.isFinite(a) ? a : 180, stops };
}

/** The ready-made template a background names, or nothing when it names something else. */
export function blendOf(background: VideoBackground | undefined) {
  if (typeof background !== "string" || !background.startsWith("blend:"))
    return null;
  const id = background.slice(6);
  return BACKGROUND_TEMPLATES.find((b) => b.id === id) ?? null;
}

/** Any colour template a background describes — ready-made or built — as one shape to paint. */
export function gradientOf(
  background: VideoBackground | undefined,
): GradientSpec | null {
  return blendOf(background)?.spec ?? customOf(background);
}

/** True when the background is a plain colour. */
export const colorOf = (background: VideoBackground | undefined) =>
  typeof background === "string" && background.startsWith("#")
    ? background
    : null;

/** A template as a CSS value. Radial templates spread to the farthest corner, the same as the canvas does. */
export function gradientCss(spec: GradientSpec): string {
  const stops = spec.stops.join(", ");
  return spec.kind === "radial"
    ? `radial-gradient(circle farthest-corner at 50% 50%, ${stops})`
    : `linear-gradient(${Math.round(spec.angle)}deg, ${stops})`;
}

/**
 * Paints the bars on a canvas, for a plain colour or a template. Black and the blurred copy are not painted here:
 * black is the canvas's own fill and the blurred copy is made from the picture itself.
 */
export function paintBackdrop(
  g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  background: VideoBackground | undefined,
): boolean {
  const color = colorOf(background);
  if (color) {
    g.fillStyle = color;
    g.fillRect(0, 0, width, height);
    return true;
  }
  const spec = gradientOf(background);
  if (!spec) return false;
  const cx = width / 2;
  const cy = height / 2;
  let grad: CanvasGradient;
  if (spec.kind === "radial") {
    // CSS "circle farthest-corner": the outer colour lands exactly on the corners.
    grad = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(cx, cy));
  } else {
    // The CSS gradient line: through the middle at the given angle, just long enough that its ends meet the
    // corners — so the first and last colours sit exactly where the browser puts them in the preview.
    const rad = (spec.angle * Math.PI) / 180;
    const dx = Math.sin(rad);
    const dy = -Math.cos(rad);
    const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
    grad = g.createLinearGradient(
      cx - dx * half,
      cy - dy * half,
      cx + dx * half,
      cy + dy * half,
    );
  }
  spec.stops.forEach((c, i) =>
    grad.addColorStop(i / (spec.stops.length - 1), c),
  );
  g.fillStyle = grad;
  g.fillRect(0, 0, width, height);
  return true;
}

/** The same thing as a CSS value, for the preview and the little pictures on the buttons. */
export function backgroundCss(background: VideoBackground | undefined) {
  const color = colorOf(background);
  if (color) return color;
  const spec = gradientOf(background);
  return spec ? gradientCss(spec) : "#000000";
}
