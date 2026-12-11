import type { Overlay, Pip } from "@/types";

/** One thing on top of the main video: a video or picture, or a text or sticker. */
export type Layer =
  | { kind: "pip"; id: string; item: Pip }
  | { kind: "overlay"; id: string; item: Overlay };

/**
 * Things that were never put in order keep the old default: videos and pictures behind, text and stickers in
 * front, each in the order they were added, and all of them in front of anything that was put in order (so a
 * newly added one always lands on top).
 */
const UNSORTED = 1_000_000;

/** Everything on top of the main video, from the back to the front. */
export function stackOf(pips: Pip[] = [], overlays: Overlay[] = []): Layer[] {
  const all = [
    ...pips.map((item, i) => ({
      l: { kind: "pip" as const, id: item.id, item },
      k: item.layer ?? UNSORTED + i,
    })),
    ...overlays.map((item, i) => ({
      l: { kind: "overlay" as const, id: item.id, item },
      k: item.layer ?? 2 * UNSORTED + i,
    })),
  ];
  return all.sort((a, b) => a.k - b.k).map((x) => x.l);
}

/** The z-index of each thing on screen (1 = at the back). */
export function zIndexes(pips?: Pip[], overlays?: Overlay[]) {
  return new Map(stackOf(pips, overlays).map((l, i) => [l.id, i + 1]));
}

/** Gives every thing its place, from a list of ids from the back to the front. */
export function restack(order: string[], pips: Pip[] = [], overlays: Overlay[] = []) {
  const at = new Map(order.map((id, i) => [id, i]));
  return {
    pips: pips.map((p) => ({ ...p, layer: at.get(p.id) ?? p.layer })),
    overlays: overlays.map((o) => ({ ...o, layer: at.get(o.id) ?? o.layer })),
  };
}
