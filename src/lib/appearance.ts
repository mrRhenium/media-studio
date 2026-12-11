/**
 * The two text preferences in More: font size and font family. Both are stored in a cookie (so the server
 * can render the right look from the first paint, like the theme) and applied with an attribute on <html>:
 * `data-font-size` (see `--fs-scale` in globals.css) and `data-font` (see `--app-font` in globals.css).
 */
export type FontSizeId = "small" | "medium" | "default" | "large";
export type FontFamilyId = "inter" | "poppins" | "nunito" | "system" | "serif";

export const FONT_SIZES: Array<{
  id: FontSizeId;
  title: string;
  text: string;
  /** Multiplies every font size in the app. Must match `--fs-scale` in globals.css. */
  scale: number;
}> = [
  {
    id: "small",
    title: "Small",
    text: "Compact text, fits more on screen.",
    scale: 0.83,
  },
  {
    id: "medium",
    title: "Medium",
    text: "A little smaller than the default.",
    scale: 0.92,
  },
  {
    id: "default",
    title: "Default",
    text: "The standard size, best for reading.",
    scale: 1,
  },
  { id: "large", title: "Large", text: "The biggest size.", scale: 1.1 },
];

export const FONT_FAMILIES: Array<{
  id: FontFamilyId;
  title: string;
  text: string;
  /** A CSS variable holding the font stack (defined in globals.css), so a row can show its own typeface. */
  stack: string;
}> = [
  {
    id: "inter",
    title: "Inter",
    text: "Clean and modern. The default.",
    stack: "var(--ff-inter)",
  },
  {
    id: "poppins",
    title: "Poppins",
    text: "Round and friendly.",
    stack: "var(--ff-poppins)",
  },
  {
    id: "nunito",
    title: "Nunito",
    text: "Soft and easy on the eyes.",
    stack: "var(--ff-nunito)",
  },
  {
    id: "system",
    title: "System",
    text: "The font your phone already uses.",
    stack: "var(--ff-system)",
  },
  {
    id: "serif",
    title: "Serif",
    text: "Classic, with small strokes on the letters.",
    stack: "var(--ff-serif)",
  },
];

// "4": the sizes were redone, so an older saved choice is not carried over (it would look different).
export const FONT_SIZE_COOKIE = "fontsize4";
export const FONT_FAMILY_COOKIE = "fontfamily";

export const asFontSize = (v: string | undefined): FontSizeId =>
  FONT_SIZES.some((f) => f.id === v) ? (v as FontSizeId) : "default";
export const asFontFamily = (v: string | undefined): FontFamilyId =>
  FONT_FAMILIES.some((f) => f.id === v) ? (v as FontFamilyId) : "inter";
