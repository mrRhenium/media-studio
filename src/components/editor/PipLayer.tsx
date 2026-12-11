"use client";

import { useCallback, useEffect, useRef } from "react";
import { applyChromaKey } from "@/lib/video/fx";
import type { VideoPlayer } from "@/lib/video/player";
import type { Pip } from "@/types";

/** Longest side of the picture the green screen is worked on (smaller is faster, and plenty for a small window). */
const KEY_SIZE = 480;

/**
 * The videos on top of the main one. It is laid over the stage in a box with the same shape as the finished
 * video (like the text and stickers), so a window placed here lands in the same spot in the exported file.
 * The player starts, stops and shows each <video>; this only places them. A window with a green screen is
 * drawn onto a canvas instead, one frame at a time, with that colour made see-through.
 */
export default function PipLayer({
  player,
  pips,
  aspect,
  selectedId,
}: {
  player: VideoPlayer;
  pips: Pip[];
  aspect: number;
  selectedId: string | null;
}) {
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const canvases = useRef(new Map<string, HTMLCanvasElement>());
  const setVideo = useCallback((id: string, el: HTMLVideoElement | null) => {
    if (el) videos.current.set(id, el);
    else videos.current.delete(id);
  }, []);
  const setCanvas = useCallback((id: string, el: HTMLCanvasElement | null) => {
    if (el) canvases.current.set(id, el);
    else canvases.current.delete(id);
  }, []);
  const live = useRef(pips);
  useEffect(() => {
    live.current = pips;
  });

  // Draws the keyed windows while there is any (about 30 times a second is plenty).
  const keyed = pips.some((p) => p.chroma);
  useEffect(() => {
    if (!keyed) return;
    let raf = 0;
    let last = 0;
    const scratch = document.createElement("canvas");
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return;
      last = now;
      for (const p of live.current) {
        if (!p.chroma) continue;
        const v = videos.current.get(p.id);
        const c = canvases.current.get(p.id);
        if (!v || !c || v.readyState < 2 || !v.videoWidth) continue;
        if (v.parentElement?.style.visibility === "hidden") continue;
        const k = Math.min(1, KEY_SIZE / Math.max(v.videoWidth, v.videoHeight));
        const w = Math.max(2, Math.round(v.videoWidth * k));
        const h = Math.max(2, Math.round(v.videoHeight * k));
        if (scratch.width !== w || scratch.height !== h) {
          scratch.width = w;
          scratch.height = h;
        }
        const sg = scratch.getContext("2d", { willReadFrequently: true });
        const cg = c.getContext("2d");
        if (!sg || !cg) continue;
        sg.drawImage(v, 0, 0, w, h);
        const px = sg.getImageData(0, 0, w, h);
        applyChromaKey(px.data, p.chroma);
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        cg.putImageData(px, 0, 0);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [keyed]);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[5]"
      style={{ containerType: "size" }}
    >
      <div
        className="absolute left-1/2 top-1/2 overflow-hidden"
        style={{
          transform: "translate(-50%, -50%)",
          width: `min(100cqw, calc(100cqh * ${aspect}))`,
          aspectRatio: String(aspect),
        }}
      >
        {pips.map((p) => (
          <PipWindow
            key={p.id}
            pip={p}
            player={player}
            selected={p.id === selectedId}
            setVideo={setVideo}
            setCanvas={setCanvas}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * One window. Its two refs are kept the same between draws: a ref that changes makes React take the video away
 * and give it back on every draw, and the player would then reset it (sound included) many times a second.
 */
function PipWindow({
  pip: p,
  player,
  selected,
  setVideo,
  setCanvas,
}: {
  pip: Pip;
  player: VideoPlayer;
  selected: boolean;
  setVideo: (id: string, el: HTMLVideoElement | null) => void;
  setCanvas: (id: string, el: HTMLCanvasElement | null) => void;
}) {
  const { id, fileId } = p;
  const videoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      setVideo(id, el);
      player.registerPip(id, fileId, el);
    },
    [id, fileId, player, setVideo],
  );
  const canvasRef = useCallback(
    (el: HTMLCanvasElement | null) => {
      setCanvas(id, el);
    },
    [id, setCanvas],
  );
  return (
    <div
      aria-label={`Video on top: ${p.name}`}
      className="absolute"
      style={{
        left: `${p.x * 100}%`,
        top: `${p.y * 100}%`,
        width: `${p.width * 100}%`,
        aspectRatio: String(p.aspect),
        transform: "translate(-50%, -50%)",
        opacity: p.opacity,
        visibility: "hidden",
        outline: selected ? "2px dashed var(--brand)" : undefined,
      }}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        className="absolute inset-0 h-full w-full"
        style={{
          objectFit: "fill",
          // A keyed window is shown through the canvas below; the video only keeps playing.
          opacity: p.chroma ? 0 : 1,
        }}
      />
      {p.chroma && (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}
