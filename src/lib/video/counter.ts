import { TEXT_FONTS } from "@/lib/video/fx";
import type { Overlay, TextFontId } from "@/types";

/*
 * The year counter: a solid sheet over the video with the digits cut out of it, so the video shows through them.
 * The years count up, the last one holds, and then the picture flies into the stroke of a digit until the video
 * fills the screen. The preview and the export draw it with the same code, so they look the same.
 *
 * It is a text overlay with `counter` set. Its length on the timeline is what sets the speed of the counting.
 */

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;
/** How long the last year stays, and how long the zoom takes, in seconds (both shorter for a very short counter). */
const HOLD = 0.5;
const ZOOM = 0.9;
/** The zoom is complete this long before the end, so the last pictures are surely clear of the sheet. */
const CLEAR = 0.08;
const FPS = 30;

export const COUNTER_SPEEDS: Array<{ frames: number; label: string }> = [
  { frames: 3, label: "Fast" },
  { frames: 5, label: "Normal" },
  { frames: 8, label: "Slow" },
  { frames: 12, label: "Slower" },
];
export const DEFAULT_COUNTER_FRAMES = 5;
export const DEFAULT_COUNTER_SIZE = 0.92;

/** The fonts that are heavy enough for digits to be windows. */
export const COUNTER_FONTS: Array<{
  id: TextFontId;
  label: string;
  weight: number;
}> = [
  { id: "classic", label: "Bold", weight: 900 },
  { id: "bebas", label: "Tall", weight: 400 },
  { id: "poppins", label: "Round", weight: 700 },
];

export const counterYears = (c: { from: number; to: number }) =>
  Math.abs(c.to - c.from) + 1;

export const counterLabel = (c: { from: number; to: number }) =>
  `${c.from} → ${c.to}`;

/** The full length of a counter that spends `frames` frames (at 30 a second) on each year. */
export const counterSeconds = (
  c: { from: number; to: number },
  frames: number,
) => (counterYears(c) * frames) / FPS + HOLD + ZOOM;

/** How many frames each year gets in a counter of this length (the other way round from `counterSeconds`). */
export const counterFrames = (o: Overlay) =>
  o.counter
    ? Math.round(
        (Math.max(0, o.duration - HOLD - ZOOM) * FPS) / counterYears(o.counter),
      )
    : DEFAULT_COUNTER_FRAMES;

/** The canvas `font` of a counter at `px` pixels. */
export function counterFont(o: Pick<Overlay, "font">, px: number) {
  const f = COUNTER_FONTS.find((x) => x.id === o.font) ?? COUNTER_FONTS[0];
  const family =
    TEXT_FONTS.find((x) => x.id === f.id)?.family ?? TEXT_FONTS[0].family;
  return `${f.weight} ${px}px ${family}`;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Every digit gets the same room, so the number does not shake while it counts. */
function measure(g: Ctx) {
  let cell = 0;
  for (let d = 0; d <= 9; d++)
    cell = Math.max(cell, g.measureText(String(d)).width);
  const m = g.measureText("0");
  // Moves the baseline down so the digits sit in the middle of the line.
  const lift = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  return { cell, lift, height };
}

function drawYear(g: Ctx, year: string, cell: number, lift: number) {
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  for (let i = 0; i < year.length; i++)
    g.fillText(year[i], (i - (year.length - 1) / 2) * cell, lift);
}

/** A place well inside a stroke of the last year, and how much solid room there is round it (in font sizes). */
interface Target {
  x: number;
  y: number;
  r: number;
}
const targets = new Map<string, Target>();
const REF = 160;

function findTarget(o: Overlay, year: string): Target {
  const font = counterFont(o, REF);
  const key = `${font}|${year}`;
  const known = targets.get(key);
  if (known) return known;
  const canvas = new OffscreenCanvas(REF * year.length, Math.round(REF * 1.4));
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const fallback = { x: 0, y: 0, r: 0.05 };
  if (!g) return fallback;
  g.font = font;
  const { cell, lift } = measure(g);
  g.translate(w / 2, h / 2);
  drawYear(g, year, cell, lift);
  const data = g.getImageData(0, 0, w, h).data;
  // How far each solid pixel is from the nearest see-through one (two sweeps over the picture).
  const dist = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) dist[i] = data[i * 4 + 3] > 200 ? 1e6 : 0;
  const near = (i: number, j: number, cost: number) => {
    if (dist[j] + cost < dist[i]) dist[i] = dist[j] + cost;
  };
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      near(i, i - 1, 1);
      near(i, i - w, 1);
      near(i, i - w - 1, 1.41);
      near(i, i - w + 1, 1.41);
    }
  for (let y = h - 2; y > 0; y--)
    for (let x = w - 2; x > 0; x--) {
      const i = y * w + x;
      near(i, i + 1, 1);
      near(i, i + w, 1);
      near(i, i + w + 1, 1.41);
      near(i, i + w - 1, 1.41);
    }
  // The roomiest spot, leaning towards the middle so the flight does not head for the edge of the screen.
  let best = -1;
  let score = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const s = dist[i] * (1 - 0.3 * (Math.abs(x - w / 2) / (w / 2)));
      if (s > score) {
        score = s;
        best = i;
      }
    }
  if (best < 0) return fallback;
  const bx = best % w;
  const by = Math.floor(best / w);
  // The sweeps measure a little long on slants, so the room round the chosen spot is measured exactly. A pixel
  // is taken off for the soft edge and for the digits sitting a fraction differently at another size.
  let room = Math.hypot(w, h);
  for (let i = 0; i < w * h; i++)
    if (data[i * 4 + 3] <= 200)
      room = Math.min(room, Math.hypot((i % w) - bx, Math.floor(i / w) - by));
  const t = {
    x: (bx - w / 2) / REF,
    y: (by - h / 2) / REF,
    r: Math.max(1, room - 2) / REF,
  };
  // Kept only once the real font is in, or the spot would belong to a stand-in font.
  if (typeof document === "undefined" || document.fonts?.check(font) !== false)
    targets.set(key, t);
  return t;
}

/**
 * Draws the counter `t` seconds after it starts onto a canvas of `W` x `H` pixels that holds nothing else. Where
 * the canvas is left see-through, the video shows. Draws nothing before it starts or after it ends.
 */
export function drawCounter(
  g: Ctx,
  o: Overlay,
  t: number,
  W: number,
  H: number,
) {
  g.clearRect(0, 0, W, H);
  const c = o.counter;
  const length = o.duration;
  if (!c || t < -1e-6 || t >= length) return;

  const tail = Math.min(HOLD + ZOOM, length / 2);
  const zoom = (tail * ZOOM) / (HOLD + ZOOM);
  const years = counterYears(c);
  const step = (length - tail) / years;
  const index = Math.max(0, Math.min(years - 1, Math.floor(t / step + 1e-4)));
  const year = String(c.from + (c.to >= c.from ? index : -index));

  g.save();
  g.fillStyle = o.color;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "destination-out";

  // The number is `size` of the picture's width, but never taller than most of a wide picture.
  g.font = counterFont(o, 100);
  const at100 = measure(g);
  const px = Math.min(
    (o.size * W) / ((at100.cell * year.length) / 100),
    (0.6 * H) / (at100.height / 100),
  );
  g.font = counterFont(o, px);
  const { cell, lift } = measure(g);

  const cx = o.x * W;
  const cy = o.y * H;
  const z = Math.min(
    1,
    Math.max(0, (t - (length - zoom)) / Math.max(0.01, zoom - CLEAR)),
  );
  if (z > 0) {
    const last = String(c.to);
    const spot = findTarget(o, last);
    const sx = spot.x * px;
    const sy = spot.y * px;
    // Big enough for the solid room round the spot to cover the whole screen from its middle.
    const most = Math.max(2, (Math.hypot(W, H) / 2 / (spot.r * px)) * 1.15);
    const scale = most ** (z * z);
    // The spot moves to the middle of the screen as it grows.
    const k = z * z * (3 - 2 * z);
    g.translate(
      cx + sx + (W / 2 - cx - sx) * k,
      cy + sy + (H / 2 - cy - sy) * k,
    );
    g.scale(scale, scale);
    g.translate(-sx, -sy);
  } else g.translate(cx, cy);
  g.fillStyle = "#000";
  drawYear(g, year, cell, lift);
  g.restore();
}
