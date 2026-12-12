/** The longest "smooth join" offered, in seconds. */
export const MAX_CROSSFADE = 3;

/**
 * How much clip `i` and clip `i + 1` overlap when joins are smoothed by `crossfade` seconds. A clip never gives
 * up more than 40% of its length to one join, so a short clip still has a middle of its own.
 */
export function overlapsOf(lengths: number[], crossfade: number): number[] {
  return lengths.slice(0, -1).map((len, i) =>
    crossfade > 0
      ? Math.max(0, Math.min(crossfade, len * 0.4, lengths[i + 1] * 0.4))
      : 0,
  );
}

/** The length of the whole mix: the clips added up, less what each smoothed join overlaps. */
export function mixLength(lengths: number[], crossfade: number): number {
  const sum = lengths.reduce((s, l) => s + l, 0);
  return Math.max(0, sum - overlapsOf(lengths, crossfade).reduce((s, o) => s + o, 0));
}

/** An equal-power fade curve (for Web Audio): `up` rises from 0 to `peak`, otherwise it falls from `peak` to 0. */
export function fadeCurve(peak: number, up: boolean, points = 64): Float32Array {
  const out = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * (Math.PI / 2);
    out[i] = peak * (up ? Math.sin(x) : Math.cos(x));
  }
  return out;
}
