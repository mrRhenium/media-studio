import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * The brand color lives in ONE place: `--brand` in src/app/globals.css. Ant Design needs a real color
 * value (it works out hover and pressed shades from it), so this reads that same line on the server
 * instead of keeping a second copy. Server code only.
 */
const FALLBACK = "#ee6a1f"; // used only if globals.css can't be read or has no `--brand: #rrggbb;` line

let cached: string | null = null;

export function getBrandColor(): string {
  if (cached) return cached;
  let color = FALLBACK;
  try {
    const css = readFileSync(
      path.join(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const found = css.match(/--brand:\s*(#[0-9a-fA-F]{3,8})\s*;/);
    if (found) color = found[1];
    else
      console.warn(
        "[media-studio] no `--brand: #rrggbb;` line in globals.css, using the fallback color",
      );
  } catch {
    console.warn(
      "[media-studio] couldn't read globals.css, using the fallback brand color",
    );
  }
  // Re-read on every request while developing so a change shows up without a restart.
  if (process.env.NODE_ENV === "production") cached = color;
  return color;
}

/** The corner size (`--radius: Npx;` in globals.css), as a number for Ant Design. Server code only. */
const RADIUS_FALLBACK = 8;
let cachedRadius: number | null = null;

export function getRadius(): number {
  if (cachedRadius !== null) return cachedRadius;
  let radius = RADIUS_FALLBACK;
  try {
    const css = readFileSync(
      path.join(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const found = css.match(/--radius:\s*(\d+(?:\.\d+)?)px\s*;/);
    if (found) radius = Number(found[1]);
  } catch {
    /* use the fallback */
  }
  if (process.env.NODE_ENV === "production") cachedRadius = radius;
  return radius;
}

/**
 * Font sizes Ant Design needs as plain numbers, read from the TYPOGRAPHY block in globals.css (`--fs-*`) so its own
 * text (inputs, selects, menus, button labels) follows the same tokens as the rest of the app. Server code only.
 * `--fs-ui: var(--fs-subtitle);` is followed through to `--fs-subtitle: 16px;`.
 */
const FONT_FALLBACK = { ui: 16, button: 15, buttonLg: 15 };
let cachedFonts: typeof FONT_FALLBACK | null = null;

export function getFontSizes(): typeof FONT_FALLBACK {
  if (cachedFonts) return cachedFonts;
  let fonts = FONT_FALLBACK;
  try {
    const css = readFileSync(
      path.join(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const table: Record<string, string> = {};
    for (const m of css.matchAll(/(--fs-[\w-]+):\s*([^;]+);/g))
      table[m[1]] = m[2].trim();
    const px = (name: string, fallback: number): number => {
      let value = table[name];
      for (let i = 0; i < 8 && value?.startsWith("var("); i++)
        value = table[value.slice(4, -1).trim()];
      // The scale is written `calc(Npx * var(--fs-scale, 1))` (the user's Font Size choice); the base is N.
      const n = value?.match(
        /^(?:calc\()?(\d+(?:\.\d+)?)px(?:\s*\*\s*var\(--fs-scale[^)]*\)\))?$/,
      );
      return n ? Number(n[1]) : fallback;
    };
    fonts = {
      ui: px("--fs-ui", FONT_FALLBACK.ui),
      button: px("--fs-button", FONT_FALLBACK.button),
      buttonLg: px("--fs-button", FONT_FALLBACK.buttonLg),
    };
  } catch {
    /* use the fallback */
  }
  if (process.env.NODE_ENV === "production") cachedFonts = fonts;
  return fonts;
}
