import type { VideoBackground } from "@/types";

/*
 * What fills the bars around a picture that does not fill the shape of the video: black (the default), a blurred
 * copy of the picture, a plain colour, or one of the ready-made colour blends. The preview and the export both
 * paint it with the code here, so they match.
 */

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

/** Ready-made colour blends: two colours down a slope, as a share of the picture (0,0 is the top left). */
export const BACKGROUND_BLENDS: Array<{
  id: string;
  label: string;
  from: string;
  to: string;
  /** Where the blend runs, as shares of the width and height. */
  line: [number, number, number, number];
}> = [
  {
    id: "sunset",
    label: "Sunset",
    from: "#ff7a45",
    to: "#c41d7f",
    line: [0, 0, 0, 1],
  },
  {
    id: "ocean",
    label: "Ocean",
    from: "#1f6fb2",
    to: "#0b2a4a",
    line: [0, 0, 0, 1],
  },
  {
    id: "mint",
    label: "Mint",
    from: "#9be8c9",
    to: "#2f8f6b",
    line: [0, 0, 1, 1],
  },
  {
    id: "berry",
    label: "Berry",
    from: "#7b2ff7",
    to: "#f107a3",
    line: [0, 0, 1, 1],
  },
  {
    id: "dusk",
    label: "Dusk",
    from: "#2b2b57",
    to: "#0d0d1a",
    line: [0, 0, 0, 1],
  },
  {
    id: "peach",
    label: "Peach",
    from: "#ffd3a5",
    to: "#fd6585",
    line: [1, 0, 0, 1],
  },
  {
    id: "slate",
    label: "Slate",
    from: "#8e9eab",
    to: "#2c3e50",
    line: [0, 0, 0, 1],
  },
  {
    id: "gold",
    label: "Gold",
    from: "#f7971e",
    to: "#8e5a00",
    line: [0, 0, 1, 1],
  },
];

/** How a blend is written down in the project. */
export const blendId = (id: string) => `blend:${id}`;

/** The blend a background names, or nothing when it names something else. */
export function blendOf(background: VideoBackground | undefined) {
  if (typeof background !== "string" || !background.startsWith("blend:"))
    return null;
  const id = background.slice(6);
  return BACKGROUND_BLENDS.find((b) => b.id === id) ?? null;
}

/** True when the background is a plain colour. */
export const colorOf = (background: VideoBackground | undefined) =>
  typeof background === "string" && background.startsWith("#")
    ? background
    : null;

/**
 * Paints the bars on a canvas, for a plain colour or a blend. Black and the blurred copy are not painted here:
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
  const blend = blendOf(background);
  if (!blend) return false;
  const [x0, y0, x1, y1] = blend.line;
  const grad = g.createLinearGradient(
    x0 * width,
    y0 * height,
    x1 * width,
    y1 * height,
  );
  grad.addColorStop(0, blend.from);
  grad.addColorStop(1, blend.to);
  g.fillStyle = grad;
  g.fillRect(0, 0, width, height);
  return true;
}

/** The same thing as a CSS value, for the little pictures on the buttons. */
export function backgroundCss(background: VideoBackground | undefined) {
  const color = colorOf(background);
  if (color) return color;
  const blend = blendOf(background);
  if (!blend) return "#000000";
  const [x0, y0, x1, y1] = blend.line;
  const deg = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI + 90;
  return `linear-gradient(${Math.round(deg)}deg, ${blend.from}, ${blend.to})`;
}
