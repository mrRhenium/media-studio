import { clipLength } from "@/lib/clip";
import { renderVideo, type VideoResolution } from "@/lib/video/export";
import { stillTimeline } from "@/lib/video/slice";
import type { Project } from "@/types";

/**
 * One picture of the finished video at `time` seconds, as a JPEG: exactly what the exported video shows there
 * (the shape, blurred bars, texts, stickers and videos on top), drawn by the same code as the export. Works by
 * starting an export and stopping it after the first picture.
 */
export async function renderStill(
  project: Pick<
    Project,
    "clips" | "overlays" | "pips" | "ratio" | "background"
  >,
  time: number,
  resolution: VideoResolution,
  quality = 0.92,
): Promise<Blob> {
  const total = project.clips.reduce((s, c) => s + clipLength(c), 0);
  if (total <= 0) throw new Error("There is nothing to take a picture of.");
  // The last moments are not a whole picture long; take the picture a little earlier.
  const at = Math.max(0, Math.min(time, total - 0.25));
  const part = stillTimeline(project, at);
  if (part.clips.length === 0)
    throw new Error("Couldn't take a picture at this moment.");
  const controller = new AbortController();
  let shot: Blob | null = null;
  try {
    await renderVideo({
      ...part,
      ratio: project.ratio,
      background: project.background,
      resolution,
      quality: "low",
      silent: true,
      signal: controller.signal,
      onProgress: () => {},
      onFrame: async (canvas) => {
        shot = await canvas.convertToBlob({ type: "image/jpeg", quality });
        controller.abort();
      },
    });
  } catch (err) {
    if ((err as Error).name !== "AbortError" || !shot) throw err;
  }
  if (!shot) throw new Error("Couldn't take a picture at this moment.");
  return shot;
}
