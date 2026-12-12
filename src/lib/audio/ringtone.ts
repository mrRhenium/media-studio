import type { Clip } from "@/types";

/** A ringtone fades out over this long, so it doesn't stop with a click. */
const FADE_OUT = 2;

/**
 * The first `seconds` of the mix, as clips: later clips are dropped, the one that crosses the limit is cut
 * there, and the end fades out. A mix that is already short enough is left as it is.
 */
export function ringtoneClips(clips: Clip[], seconds: number): Clip[] {
  const out: Clip[] = [];
  let used = 0;
  for (const c of clips) {
    const room = seconds - used;
    if (room <= 0.01) break;
    const len = c.end - c.start;
    out.push(len <= room ? c : { ...c, end: c.start + room });
    used += Math.min(len, room);
  }
  const last = out[out.length - 1];
  if (last && used >= seconds - 0.01) {
    const len = last.end - last.start;
    out[out.length - 1] = {
      ...last,
      fadeOut: Math.max(last.fadeOut, Math.min(FADE_OUT, len / 2)),
    };
  }
  return out;
}
