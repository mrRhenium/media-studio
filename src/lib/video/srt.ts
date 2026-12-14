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
