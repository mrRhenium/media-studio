import type { LayerMask, MaskShape } from "@/types";

/**
 * Masks: keeping only the part of a clip or a window that falls inside a shape. The same four numbers drive
 * both the preview and the finished file — the preview lays an SVG mask over the picture with CSS, and the
 * export draws the very same shape onto a canvas and keeps what is under it.
 *
 * Every measurement is a share of the layer's own box, so a mask follows its layer whatever size it is drawn
 * at, and a feathered edge keeps the same softness on a phone screen and in a 4K file.
 */

export const MASK_SHAPES: Array<{
  id: MaskShape;
  label: string;
  /** What the sliders mean for this shape, so the panel can hide the ones it has no use for. */
  uses: { width: boolean; height: boolean };
}> = [
  { id: "linear", label: "Linear", uses: { width: false, height: false } },
  { id: "mirror", label: "Mirror", uses: { width: false, height: true } },
  { id: "circle", label: "Circle", uses: { width: true, height: true } },
  { id: "rect", label: "Rectangle", uses: { width: true, height: true } },
];

/** A mask as it first appears: over the middle of the layer, half its size, with a gentle edge. */
export function defaultMask(shape: MaskShape): LayerMask {
  return {
    shape,
    x: 0.5,
    y: 0.5,
    width: 0.6,
    height: shape === "mirror" ? 0.4 : 0.6,
    angle: 0,
    feather: 0.02,
  };
}

/** How big the shape that stands in for "everything" has to be, as a multiple of the layer's longer side. */
const BIG = 4;

/**
 * The shape in the layer's own pixels, before it is turned: a rectangle or an ellipse centred on nothing, plus
 * how far it is pushed along the turn's own up-and-down axis. `w` and `h` are the layer's size in pixels.
 */
function localShape(m: LayerMask, w: number, h: number) {
  const big = BIG * Math.max(w, h);
  if (m.shape === "linear")
    // One side of a line: a square far bigger than the layer, with its edge on the line.
    return { kind: "rect" as const, w: big, h: big, dy: -big / 2 };
  if (m.shape === "mirror")
    // A band between two lines: as wide as everything, as tall as the mask says.
    return { kind: "rect" as const, w: big, h: Math.max(1, m.height * h), dy: 0 };
  if (m.shape === "circle")
    return {
      kind: "ellipse" as const,
      w: Math.max(1, m.width * w),
      h: Math.max(1, m.height * h),
      dy: 0,
    };
  return {
    kind: "rect" as const,
    w: Math.max(1, m.width * w),
    h: Math.max(1, m.height * h),
    dy: 0,
  };
}

/** The soft edge in pixels: a share of the layer's shorter side, so it looks the same at any size. */
export const featherPx = (m: LayerMask, w: number, h: number) =>
  Math.max(0, m.feather) * Math.min(w, h);

/**
 * The shape written as an SVG path, in coordinates where the layer's top-left is 0,0. Inverted masks are the
 * same path inside a far bigger square, drawn with the even-odd rule so the shape becomes a hole.
 */
function shapePath(m: LayerMask, w: number, h: number): string {
  const s = localShape(m, w, h);
  const hw = s.w / 2;
  const hh = s.h / 2;
  const inner =
    s.kind === "ellipse"
      ? `M ${-hw} ${s.dy} a ${hw} ${hh} 0 1 0 ${s.w} 0 a ${hw} ${hh} 0 1 0 ${-s.w} 0 Z`
      : `M ${-hw} ${s.dy - hh} h ${s.w} v ${s.h} h ${-s.w} Z`;
  if (!m.invert) return inner;
  // Everything but the shape: a square big enough to cover the layer however it is turned, with a hole in it.
  const big = BIG * Math.max(w, h);
  return `M ${-big} ${-big} h ${2 * big} v ${2 * big} h ${-2 * big} Z ${inner}`;
}

/**
 * The mask as a picture, for the preview. It is laid over the layer with CSS, at the layer's own size, so the
 * turn is a real turn and not a stretched one.
 */
export function maskSvg(m: LayerMask, w: number, h: number): string {
  const blur = featherPx(m, w, h);
  const cx = m.x * w;
  const cy = m.y * h;
  const pad = BIG * Math.max(w, h);
  const filter =
    blur > 0.01
      ? `<filter id="f" x="${-pad}" y="${-pad}" width="${2 * pad + w}" height="${2 * pad + h}" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="${blur.toFixed(2)}"/></filter>`
      : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    (filter ? `<defs>${filter}</defs>` : "") +
    `<g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${m.angle.toFixed(2)})"${blur > 0.01 ? ' filter="url(#f)"' : ""}>` +
    `<path fill="#fff" fill-rule="evenodd" d="${shapePath(m, w, h)}"/>` +
    `</g></svg>`
  );
}

/** The CSS that lays that mask over an element. `w` and `h` only set the shape — the mask is stretched to fit. */
export function maskCss(
  m: LayerMask | undefined,
  w: number,
  h: number,
): string | undefined {
  if (!m) return undefined;
  const url = `url("data:image/svg+xml,${encodeURIComponent(maskSvg(m, w, h))}")`;
  return url;
}

/** Everything a masked element needs, ready to spread into a style. */
export function maskStyle(
  m: LayerMask | undefined,
  w: number,
  h: number,
): React.CSSProperties {
  const url = maskCss(m, w, h);
  if (!url) return {};
  return {
    maskImage: url,
    WebkitMaskImage: url,
    maskSize: "100% 100%",
    WebkitMaskSize: "100% 100%",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
  };
}

/**
 * Keeps only what the mask covers, on a canvas that already holds the drawn layer. The shape is drawn into a
 * second canvas and then used to rub out everything it does not cover.
 */
export function applyMask(
  g: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  m: LayerMask,
  w: number,
  h: number,
  scratch: OffscreenCanvas,
) {
  const mg = scratch.getContext("2d");
  if (!mg) return;
  mg.setTransform(1, 0, 0, 1, 0, 0);
  mg.clearRect(0, 0, w, h);
  const blur = featherPx(m, w, h);
  // Safari's canvas has no filter, so there the edge is simply hard.
  if (blur > 0.01 && "filter" in mg) mg.filter = `blur(${blur.toFixed(2)}px)`;
  mg.save();
  mg.translate(m.x * w, m.y * h);
  mg.rotate((m.angle * Math.PI) / 180);
  mg.fillStyle = "#fff";
  mg.fill(new Path2D(shapePath(m, w, h)), "evenodd");
  mg.restore();
  if ("filter" in mg) mg.filter = "none";
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(scratch, 0, 0);
  g.restore();
}
