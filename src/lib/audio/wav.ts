/** Builds a 16-bit PCM WAV file from interleaved Int16 chunks. */
export function buildWav(parts: Int16Array[], sampleRate: number, channels: number): Blob {
  const dataBytes = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * channels * 2, true);
  v.setUint16(32, channels * 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, dataBytes, true);
  return new Blob([header, ...parts.map((p) => p as BlobPart)], { type: "audio/wav" });
}

export function interleave(left: Int16Array, right: Int16Array): Int16Array {
  const out = new Int16Array(left.length * 2);
  for (let i = 0; i < left.length; i++) {
    out[i * 2] = left[i];
    out[i * 2 + 1] = right[i];
  }
  return out;
}
