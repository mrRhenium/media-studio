import { PEAKS_PER_SECOND } from "@/constants/limits";

const SILENT = 0.03; // quieter than this (of full scale) is a pause, not sound
const TARGET = 0.5; // the typical level of the sound parts, as a share of full scale
const MIN_GAIN = 0.4;
const MAX_GAIN = 4;
const SAFE_PEAK = 0.98;

/**
 * How much louder (or softer) the part [start, end] of a file should play to sit at an even, comfortable level.
 * Worked out from the stored waveform (the loudest point of each 1/20 s), so it needs no decoding. Quiet audio is
 * lifted, loud audio is brought down a little, and the loudest point never goes past full scale.
 * Returns 1 when there is not enough sound to judge.
 */
export function evenGain(peaks: Uint8Array | undefined, start: number, end: number): number {
  if (!peaks) return 1;
  const from = Math.max(0, Math.floor(start * PEAKS_PER_SECOND));
  const to = Math.min(peaks.length, Math.ceil(end * PEAKS_PER_SECOND));
  let sum = 0;
  let count = 0;
  let max = 0;
  for (let i = from; i < to; i++) {
    const v = peaks[i] / 255;
    if (v > max) max = v;
    if (v >= SILENT) {
      sum += v * v;
      count++;
    }
  }
  if (count < 5 || max <= 0) return 1;
  const level = Math.sqrt(sum / count);
  const gain = Math.min(MAX_GAIN, Math.max(MIN_GAIN, TARGET / level), SAFE_PEAK / max);
  return Math.abs(gain - 1) < 0.03 ? 1 : +gain.toFixed(3);
}
