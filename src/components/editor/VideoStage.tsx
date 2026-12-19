"use client";

import { useEffect, useRef } from "react";
import type { VideoPlayer } from "@/lib/video/player";

/**
 * The picture of the video player, at the given shape. Whichever stage was mounted last shows the video,
 * so a sheet that opens on top of the editor can show it too, and the editor takes it back when it closes.
 */
export default function VideoStage({
  player,
  aspect,
  maxVh = 36,
  fill = false,
  className = "",
}: {
  player: VideoPlayer;
  /** Width divided by height. */
  aspect: number;
  /** The picture is never taller than this share of the screen height. */
  maxVh?: number;
  /** Fill the space around it (the picture is letterboxed inside) instead of sizing itself from the shape. */
  fill?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    return el ? player.attach(el) : undefined;
  }, [player]);
  if (fill)
    // The space around the picture is only room; the picture itself is a box in the video's shape (the one the
    // text, stickers and the finished file use), so clips that don't match it get bars inside it.
    return (
      <div
        className={`relative h-full w-full overflow-hidden rounded-2xl bg-canvas ${className}`}
        style={{ containerType: "size" }}
        aria-label="Video preview"
      >
        <div
          ref={box}
          data-stage
          className="absolute left-1/2 top-1/2 overflow-hidden bg-black"
          style={{
            transform: "translate(-50%, -50%)",
            containerType: "size",
            width: `min(100cqw, calc(100cqh * ${aspect}))`,
            aspectRatio: String(aspect),
          }}
        />
      </div>
    );
  return (
    <div
      ref={box}
      data-stage
      className={`relative mx-auto overflow-hidden rounded-2xl bg-canvas ${className}`}
      // A size container: a turned clip sizes itself from the stage's width and height (see VideoPlayer).
      style={{
        containerType: "size",
        aspectRatio: String(aspect),
        width: `min(100%, calc(${maxVh}dvh * ${aspect}))`,
      }}
      aria-label="Video preview"
    />
  );
}
