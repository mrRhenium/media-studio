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
  return (
    <div
      ref={box}
      className={`relative overflow-hidden rounded-xl bg-black ${fill ? "h-full w-full" : "mx-auto"} ${className}`}
      // A size container: a turned clip sizes itself from the stage's width and height (see VideoPlayer).
      style={
        fill
          ? { containerType: "size" }
          : {
              containerType: "size",
              aspectRatio: String(aspect),
              width: `min(100%, calc(${maxVh}dvh * ${aspect}))`,
            }
      }
      aria-label="Video preview"
    />
  );
}
