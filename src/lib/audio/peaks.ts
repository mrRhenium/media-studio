import { PEAKS_PER_SECOND } from "@/constants/limits";

/** Loudest sample in each 1/20 s of audio, scaled to 0–255. A few KB per file. */
export function computePeaks(buffer: AudioBuffer): Uint8Array {
  const per = Math.max(1, Math.floor(buffer.sampleRate / PEAKS_PER_SECOND));
  const count = Math.max(1, Math.ceil(buffer.length / per));
  const out = new Uint8Array(count);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < count; i++) {
    const from = i * per;
    const to = Math.min(buffer.length, from + per);
    let max = 0;
    for (const data of channels) {
      for (let j = from; j < to; j++) {
        const v = Math.abs(data[j]);
        if (v > max) max = v;
      }
    }
    out[i] = Math.min(255, Math.round(max * 255));
  }
  return out;
}
