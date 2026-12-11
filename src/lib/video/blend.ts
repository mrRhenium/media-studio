import type { BlendMode } from "@/types";

/** The blend modes, in groups (darker, lighter, contrast, difference, colour), as picture editors list them. */
export const BLEND_GROUPS: Array<{
  label: string;
  modes: Array<{ id: BlendMode; label: string }>;
}> = [
  { label: "Normal", modes: [{ id: "normal", label: "Normal" }] },
  {
    label: "Darker",
    modes: [
      { id: "darken", label: "Darken" },
      { id: "multiply", label: "Multiply" },
      { id: "color-burn", label: "Color burn" },
    ],
  },
  {
    label: "Lighter",
    modes: [
      { id: "lighten", label: "Lighten" },
      { id: "screen", label: "Screen" },
      { id: "plus-lighter", label: "Plus lighter" },
      { id: "color-dodge", label: "Color dodge" },
    ],
  },
  {
    label: "Contrast",
    modes: [
      { id: "overlay", label: "Overlay" },
      { id: "soft-light", label: "Soft light" },
      { id: "hard-light", label: "Hard light" },
    ],
  },
  {
    label: "Difference",
    modes: [
      { id: "difference", label: "Difference" },
      { id: "exclusion", label: "Exclusion" },
    ],
  },
  {
    label: "Colour",
    modes: [
      { id: "hue", label: "Hue" },
      { id: "saturation", label: "Saturation" },
      { id: "color", label: "Color" },
      { id: "luminosity", label: "Luminosity" },
    ],
  },
];

/** The same blend for drawing on a canvas (the export). Canvas calls "plus lighter" just "lighter". */
export function canvasBlend(
  mode: BlendMode | undefined,
): GlobalCompositeOperation {
  if (!mode || mode === "normal") return "source-over";
  if (mode === "plus-lighter") return "lighter";
  return mode;
}
