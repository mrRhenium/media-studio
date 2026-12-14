import type { Overlay } from "@/types";

export interface Cue {
  start: number;
  end: number;
  text: string;
}

const STAMP =
  /(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/;

const seconds = (h?: string, m = "0", s = "0", ms = "0") =>
  Number(h ?? 0) * 3600 +
  Number(m) * 60 +
  Number(s) +
  Number(ms.padEnd(3, "0")) / 1000;

/** Reads the text of an .srt subtitle file (also tolerates .vtt style times and a missing counter). */
export function parseSrt(text: string): Cue[] {
  const lines = text.replace(/^﻿/, "").replace(/\r/g, "").split("\n");
  const cues: Cue[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = STAMP.exec(lines[i]);
    if (!m) {
      i++;
      continue;
    }
    const start = seconds(m[1], m[2], m[3], m[4]);
    const end = seconds(m[5], m[6], m[7], m[8]);
    i++;
    const body: string[] = [];
    while (i < lines.length && lines[i].trim() !== "") body.push(lines[i++]);
    const words = body
      .join("\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\{\\[^}]*\}/g, "")
      .trim();
    if (words && end > start) cues.push({ start, end, text: words });
  }
  return cues;
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
function stamp(t: number) {
  const ms = Math.round(Math.max(0, t) * 1000);
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

/** The video's texts, in time order, as the text of an .srt file. Stickers are left out. */
export function toSrt(overlays: Overlay[]): string {
  return overlays
    .filter((o) => o.kind === "text" && !o.counter && o.text.trim())
    .sort((a, b) => a.start - b.start)
    .map(
      (o, n) =>
        `${n + 1}\n${stamp(o.start)} --> ${stamp(o.start + o.duration)}\n${o.text.trim()}\n`,
    )
    .join("\n");
}

/** The shortest a subtitle stays on screen, and the breath left between two of them. */
const MIN_SHOWN = 0.3;
const GAP = 0.04;

/**
 * Lays cues out so no two are ever on screen together (they all sit in the same place, so two at once draw on
 * top of each other). Cues are put in time order; when one would still be showing as the next begins, it is cut
 * short, and only when there is no room left does the next one wait for it. Nothing is reworded.
 */
export function spreadCues(cues: Cue[], videoEnd: number): Cue[] {
  const sorted = cues
    .map((c) => ({
      text: c.text,
      start: Math.max(0, Math.min(c.start, c.end)),
      end: Math.min(Math.max(c.start, c.end), videoEnd),
    }))
    .filter((c) => c.text.trim() !== "" && c.start < videoEnd)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Cue[] = [];
  for (const c of sorted) {
    const prev = out[out.length - 1];
    let start = c.start;
    if (prev && start < prev.end + GAP) {
      // The one before has not finished: cut it short, but never below the time it takes to read.
      const cut = Math.max(prev.start + MIN_SHOWN, start - GAP);
      if (cut < prev.end) prev.end = cut;
      // Still in the way (two cues at almost the same moment): this one waits for it.
      if (start < prev.end + GAP) start = prev.end + GAP;
    }
    const end = Math.min(Math.max(c.end, start + MIN_SHOWN), videoEnd);
    if (end - start < 0.08) continue; // no room left before the end of the video
    out.push({ start, end, text: c.text });
  }
  return out;
}
