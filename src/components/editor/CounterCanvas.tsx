"use client";

import { useEffect, useRef } from "react";
import { counterFont, drawCounter } from "@/lib/video/counter";
import type { Overlay } from "@/types";

/** Longest side of the picture the counter is drawn at on screen (the export draws it at the video's size). */
const MAX_SIDE = 1600;

/**
 * The year counter over the preview. It draws itself every screen frame, because it changes faster than the
 * editor's clock is updated while playing.
 */
export default function CounterCanvas({
  overlay,
  time,
  clock,
  z,
}: {
  overlay: Overlay;
  /** The playhead, in seconds of the video. */
  time: number;
  /** The exact moment while playing (null when stopped). */
  clock?: () => number | null;
  z?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ overlay, time, clock });
  useEffect(() => {
    live.current = { overlay, time, clock };
  });
  const font = counterFont(overlay, 32);
  useEffect(() => {
    void document.fonts?.load(font).catch(() => []);
  }, [font]);

  useEffect(() => {
    let raf = 0;
    let drawn = "";
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const el = canvas.current;
      const g = el?.getContext("2d");
      if (!el || !g || !el.clientWidth) return;
      const { overlay: o, time: head, clock: now } = live.current;
      const k = Math.min(
        window.devicePixelRatio || 1,
        MAX_SIDE / Math.max(el.clientWidth, el.clientHeight),
      );
      const w = Math.round(el.clientWidth * k);
      const h = Math.round(el.clientHeight * k);
      const t = (now?.() ?? head) - o.start;
      // Drawn again only when something about it changed (the font arriving included).
      const sig = `${JSON.stringify(o)}|${t.toFixed(3)}|${w}x${h}|${document.fonts?.check(counterFont(o, 32))}`;
      if (sig === drawn) return;
      drawn = sig;
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      drawCounter(g, o, t, w, h);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-label={`Year counter ${overlay.text}`}
      className="pointer-events-none absolute"
      // A hair bigger than the picture, so rounding never leaves a line of video showing at an edge.
      style={{
        zIndex: z,
        left: -1,
        top: -1,
        width: "calc(100% + 2px)",
        height: "calc(100% + 2px)",
      }}
    />
  );
}
