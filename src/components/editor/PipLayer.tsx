"use client";

import { Spin } from "antd";
import { useCallback, useEffect, useRef } from "react";
import { applyChromaKey, clampPlace, clipFilterCss } from "@/lib/video/fx";
import { roundedCorners } from "@/lib/video/crop";
import { maskStyle } from "@/lib/video/mask";
import { pipShape } from "@/lib/video/pip";
import type { VideoPlayer } from "@/lib/video/player";
import type { Pip } from "@/types";

/** Longest side of the picture the green screen is worked on (smaller is faster, and plenty for a small window). */
const KEY_SIZE = 480;
/** The mask shape is drawn at this width and stretched to the window, so its turn is a real one. */
const MASK_UNITS = 1000;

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
  interactive = false,
  onGrab,
  onChange,
  z,
  busy,
}: {
  player: VideoPlayer;
  pips: Pip[];
  aspect: number;
  selectedId: string | null;
  /** A window that something slow is being done to, and what to say while it runs. */
  busy?: { id: string; label: string } | null;
  /** Windows can be tapped, dragged and pinched (the editor; not the player popup). */
  interactive?: boolean;
  /** A window was touched: select it. */
  onGrab?: (id: string) => void;
  /** Where a window is and how big, while it is dragged (`done` once the finger lifts). */
  onChange?: (id: string, patch: Partial<Pip>, done: boolean) => void;
  /** Place of each one in the stack of things on top of the video (see zIndexes in src/lib/video/layers.ts). */
  z?: Map<string, number>;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const getBox = useCallback(
    () => frame.current?.getBoundingClientRect() ?? null,
    [],
  );
  const videos = useRef(new Map<string, HTMLVideoElement | HTMLImageElement>());
  const canvases = useRef(new Map<string, HTMLCanvasElement>());
  const setVideo = useCallback(
    (id: string, el: HTMLVideoElement | HTMLImageElement | null) => {
      if (el) videos.current.set(id, el);
      else videos.current.delete(id);
    },
    [],
  );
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
        if (!v || !c) continue;
        const isVideo = v instanceof HTMLVideoElement;
        const vw = isVideo ? v.videoWidth : v.naturalWidth;
        const vh = isVideo ? v.videoHeight : v.naturalHeight;
        if (!vw || (isVideo ? v.readyState < 2 : !v.complete)) continue;
        const win = v.closest<HTMLElement>("[data-pip-window]");
        if (win?.style.visibility === "hidden") continue;
        // A still picture is keyed once, and again only when the green screen settings change.
        const sig = JSON.stringify(p.chroma);
        if (!isVideo && c.dataset.sig === sig) continue;
        c.dataset.sig = sig;
        const k = Math.min(1, KEY_SIZE / Math.max(vw, vh));
        const w = Math.max(2, Math.round(vw * k));
        const h = Math.max(2, Math.round(vh * k));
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

  // The selected window is shown without its fade or animation while paused (see the player).
  useEffect(() => {
    player.refreshPips();
  }, [player, selectedId, interactive]);

  return (
    // No z-index or transform on these two boxes: either would cut the windows off from the picture below, and
    // their blend modes would then have nothing to mix with. They are placed above the stage by coming after it.
    <div
      className="pointer-events-none absolute inset-0"
      style={{ containerType: "size" }}
    >
      <div
        ref={frame}
        data-pip-frame
        className="absolute overflow-hidden"
        style={{
          width: `min(100cqw, calc(100cqh * ${aspect}))`,
          height: `min(100cqh, calc(100cqw / ${aspect}))`,
          left: `calc((100cqw - min(100cqw, calc(100cqh * ${aspect}))) / 2)`,
          top: `calc((100cqh - min(100cqh, calc(100cqw / ${aspect}))) / 2)`,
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
            interactive={interactive}
            getBox={getBox}
            onGrab={onGrab}
            onChange={onChange}
            z={z?.get(p.id)}
            busy={busy?.id === p.id ? busy.label : null}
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
  interactive,
  getBox,
  onGrab,
  onChange,
  z,
  busy,
}: {
  pip: Pip;
  player: VideoPlayer;
  selected: boolean;
  /** What is being done to this window right now, shown over it; null when nothing is. */
  busy?: string | null;
  setVideo: (
    id: string,
    el: HTMLVideoElement | HTMLImageElement | null,
  ) => void;
  setCanvas: (id: string, el: HTMLCanvasElement | null) => void;
  interactive: boolean;
  getBox: () => DOMRect | null;
  onGrab?: (id: string) => void;
  onChange?: (id: string, patch: Partial<Pip>, done: boolean) => void;
  z?: number;
}) {
  const { id, fileId } = p;
  const videoRef = useCallback(
    (el: HTMLVideoElement | HTMLImageElement | null) => {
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

  // Fingers on the window: one drags it, two pinch it bigger or smaller. The corner handle resizes with a mouse.
  const touch = useRef<{
    pts: Map<number, { x: number; y: number }>;
    base: {
      x: number;
      y: number;
      width: number;
      cx: number;
      cy: number;
      d: number;
    };
    resize: boolean;
    moved: boolean;
    last: Partial<Pip>;
  } | null>(null);
  // Listeners that follow a drag on the whole page (see `down`); they call the latest move/up.
  const handlers = useRef<{
    move: (e: PointerEvent) => void;
    up: (e: PointerEvent) => void;
  }>({ move: () => {}, up: () => {} });
  const listening = useRef(false);
  const onWinMove = useRef((e: PointerEvent) => handlers.current.move(e)).current;
  const onWinUp = useRef((e: PointerEvent) => handlers.current.up(e)).current;
  const stopListening = () => {
    if (!listening.current) return;
    listening.current = false;
    window.removeEventListener("pointermove", onWinMove);
    window.removeEventListener("pointerup", onWinUp);
    window.removeEventListener("pointercancel", onWinUp);
  };
  useEffect(() => stopListening, []); // eslint-disable-line react-hooks/exhaustive-deps
  const baseline = (
    t: NonNullable<typeof touch.current>,
    from: Partial<Pip>,
  ) => {
    const list = [...t.pts.values()];
    const cx = list.reduce((a, q) => a + q.x, 0) / list.length;
    const cy = list.reduce((a, q) => a + q.y, 0) / list.length;
    const d =
      list.length > 1
        ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y)
        : 0;
    t.base = {
      x: from.x ?? p.x,
      y: from.y ?? p.y,
      width: from.width ?? p.width,
      cx,
      cy,
      d,
    };
  };
  const down = (e: React.PointerEvent, resize = false) => {
    if (!interactive) return;
    e.stopPropagation();
    onGrab?.(id);
    const t = touch.current ?? {
      pts: new Map(),
      base: { x: p.x, y: p.y, width: p.width, cx: 0, cy: 0, d: 0 },
      resize,
      moved: false,
      last: {},
    };
    t.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    t.resize = resize && t.pts.size === 1;
    baseline(t, t.last);
    touch.current = t;
    // The rest of the drag is followed on the whole page, not on the window: the browser can let go of the
    // window part-way (and the finger may end up over a text in front of it), and the drag must still be saved.
    if (!listening.current) {
      listening.current = true;
      window.addEventListener("pointermove", onWinMove);
      window.addEventListener("pointerup", onWinUp);
      window.addEventListener("pointercancel", onWinUp);
    }
  };
  const move = (e: { pointerId: number; clientX: number; clientY: number }) => {
    const t = touch.current;
    const box = getBox();
    if (!t || !box || !t.pts.has(e.pointerId)) return;
    t.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const list = [...t.pts.values()];
    const cx = list.reduce((a, q) => a + q.x, 0) / list.length;
    const cy = list.reduce((a, q) => a + q.y, 0) / list.length;
    if (
      !t.moved &&
      Math.hypot(cx - t.base.cx, cy - t.base.cy) < 4 &&
      list.length < 2
    )
      return;
    t.moved = true;
    const b = t.base;
    let patch: Partial<Pip>;
    if (t.resize) {
      // The window grows around its centre, so the corner moves half as far as the width changes.
      const grow = Math.max(
        ((cx - b.cx) * 2) / box.width,
        ((cy - b.cy) * 2 * pipShape(p)) / box.width,
      );
      patch = { width: clamp(b.width + grow, 0.1, 1) };
    } else {
      patch = {
        x: clampPlace(b.x + (cx - b.cx) / box.width),
        y: clampPlace(b.y + (cy - b.cy) / box.height),
      };
      if (list.length > 1 && b.d > 0) {
        const d = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
        patch.width = clamp((b.width * d) / b.d, 0.1, 1);
      }
    }
    t.last = { ...t.last, ...patch };
    onChange?.(id, t.last, false);
  };
  const up = (e: { pointerId: number }) => {
    const t = touch.current;
    if (!t || !t.pts.delete(e.pointerId)) return;
    if (t.pts.size > 0) {
      // One finger lifted from a pinch: carry on dragging with the other one from here.
      t.resize = false;
      baseline(t, t.last);
      return;
    }
    touch.current = null;
    stopListening();
    if (t.moved) onChange?.(id, t.last, true);
  };

  // The page-wide listeners always call the latest move/up (they see the current props).
  useEffect(() => {
    handlers.current = { move, up };
  });

  // Where the whole picture sits inside the window, so only its kept part shows.
  const c = p.crop;
  const media: React.CSSProperties = c
    ? {
        width: `${100 / c.w}%`,
        height: `${100 / c.h}%`,
        left: `${(-c.x / c.w) * 100}%`,
        top: `${(-c.y / c.h) * 100}%`,
      }
    : { left: 0, top: 0, width: "100%", height: "100%" };

  // A quarter turn lays the picture down: it is as wide as the window is tall, then turned to fit it.
  const turn = p.rotate ?? 0;
  const shape = pipShape(p);
  const sideways = turn === 90 || turn === 270;

  return (
    <div
      aria-label={`Video on top: ${p.name}`}
      role={interactive ? "button" : undefined}
      onPointerDown={(e) => down(e)}
      data-pip-window
      className="absolute"
      style={{
        left: `${p.x * 100}%`,
        top: `${p.y * 100}%`,
        width: `${p.width * 100}%`,
        aspectRatio: String(shape),
        transform: "translate(-50%, -50%)",
        opacity: p.opacity,
        visibility: "hidden",
        outline: selected ? "2px dashed var(--brand)" : undefined,
        zIndex: z,
        mixBlendMode: p.blend && p.blend !== "normal" ? p.blend : undefined,
        pointerEvents: interactive ? "auto" : "none",
        touchAction: "none",
        cursor: interactive ? "move" : undefined,
      }}
    >
      {/* The player fades and moves this box; the look and the crop are inside it. */}
      <div
        data-pip-host
        data-still={selected && interactive}
        className="absolute inset-0"
      >
        {/* The picture, cut to its crop (the whole picture is made bigger and moved, and the rest is hidden). */}
        <div
          data-pip-look
          className="absolute inset-0 overflow-hidden"
          style={{
            borderRadius: roundedCorners(p.crop?.round, shape),
            filter: clipFilterCss(p) || undefined,
            // The mask is measured against the window's own box, in its own shape.
            ...maskStyle(p.mask, MASK_UNITS, Math.round(MASK_UNITS / shape)),
          }}
        >
          <div
            className="absolute left-1/2 top-1/2 overflow-hidden"
            style={{
              width: sideways ? `${100 / shape}%` : "100%",
              height: sideways ? `${shape * 100}%` : "100%",
              transform: `translate(-50%, -50%) scaleX(${p.flip ? -1 : 1}) rotate(${turn}deg)`,
            }}
          >
            {p.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link
              <img
                ref={videoRef}
                alt=""
                draggable={false}
                className="absolute max-w-none"
                style={{
                  ...media,
                  objectFit: "fill",
                  opacity: p.chroma ? 0 : 1,
                }}
              />
            ) : (
              <video
                ref={videoRef}
                playsInline
                muted
                className="absolute max-w-none"
                style={{
                  ...media,
                  objectFit: "fill",
                  // A keyed window is shown through the canvas below; the video only keeps playing.
                  opacity: p.chroma ? 0 : 1,
                }}
              />
            )}
            {p.chroma && (
              <canvas
                ref={canvasRef}
                className="absolute max-w-none"
                style={media}
              />
            )}
          </div>
        </div>
      </div>
      {/* Something slow is running on this window: dim it and say what, so the tap plainly did something. */}
      {busy && (
        <div
          role="status"
          onPointerDown={(e) => e.stopPropagation()}
          className="@container absolute inset-0 grid place-items-center overflow-hidden bg-busy-shade px-2 text-center"
          style={{ borderRadius: roundedCorners(p.crop?.round, shape) }}
        >
          <span className="flex max-w-full flex-col items-center gap-1.5">
            <Spin size="small" />
            {/* Too narrow a window has room for the spinner alone; the banner above still spells it out. */}
            <span className="hidden @[6rem]:block">
              <span className="line-clamp-3 text-badge font-semibold leading-sm text-busy-fg">
                {busy}
              </span>
            </span>
          </span>
        </div>
      )}
      {selected && interactive && !busy && (
        <span
          aria-label="Resize video on top"
          onPointerDown={(e) => down(e, true)}
          className="absolute -bottom-3 -right-3 grid h-6 w-6 cursor-nwse-resize place-items-center"
        >
          <span className="h-3 w-3 rounded-full border-2 border-crop-frame bg-brand" />
        </span>
      )}
    </div>
  );
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
