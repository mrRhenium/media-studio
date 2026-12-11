import { shownSize } from "@/lib/clip";
import type { Clip, VideoRatio } from "@/types";

/** The shapes a video can be made in. `original` follows the first clip. */
export const RATIOS: Array<{
  id: VideoRatio;
  label: string;
  /** Where this shape is used. */
  hint: string;
  /** Width and height of the shape (not used by `original`). */
  w: number;
  h: number;
}> = [
  {
    id: "original",
    label: "Original",
    hint: "Shape of the first clip",
    w: 16,
    h: 9,
  },
  {
    id: "9:16",
    label: "9:16",
    hint: "Reels, Shorts, TikTok, Stories",
    w: 9,
    h: 16,
  },
  { id: "1:1", label: "1:1", hint: "Square post", w: 1, h: 1 },
  { id: "4:5", label: "4:5", hint: "Instagram and Facebook feed", w: 4, h: 5 },
  { id: "16:9", label: "16:9", hint: "YouTube, TV, computer", w: 16, h: 9 },
  { id: "4:3", label: "4:3", hint: "Classic, Facebook", w: 4, h: 3 },
];

/** Width over height of the finished picture. */
export function canvasAspect(
  clips: Clip[],
  ratio: VideoRatio | undefined,
): number {
  const r = RATIOS.find((x) => x.id === ratio);
  if (r && r.id !== "original") return r.w / r.h;
  const first = clips.map(shownSize).find(Boolean);
  return first ? first.width / first.height : 16 / 9;
}
