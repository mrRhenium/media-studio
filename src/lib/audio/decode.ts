import { EXPORT_SAMPLE_RATE } from "@/constants/limits";

type OfflineCtor = new (channels: number, length: number, sampleRate: number) => OfflineAudioContext;

/** Decodes an audio (or video) file's sound into raw audio at 44.1 kHz. Memory-heavy: release it when done. */
export async function decodeBlob(blob: Blob, sampleRate = EXPORT_SAMPLE_RATE): Promise<AudioBuffer> {
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  const Ctor = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!Ctor) throw new Error("This browser can't process audio.");
  const ctx = new Ctor(2, 1, sampleRate);
  const bytes = await blob.arrayBuffer();
  return ctx.decodeAudioData(bytes);
}

/**
 * Reads the length of a file without decoding it (cheap), so too-long files are refused before
 * they use any memory. Returns null when the browser can't tell.
 */
export function probeDuration(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith("video/") ? "video" : "audio");
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (value: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => done(null), 8000);
    el.preload = "metadata";
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}
