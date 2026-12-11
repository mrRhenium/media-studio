"use client";

import { GatewayOutlined } from "@ant-design/icons";
import { useEffect, useRef, useState } from "react";
import {
  SheetFooterPair,
  SheetPage,
  useSheetFooterSlot,
} from "@/components/ui/sheet";
import {
  CROP_SHAPES,
  FULL_CROP,
  MIN_CROP,
  centredCrop,
  cropFromShown,
  cropToShown,
  isFullCrop,
  CROP_CORNERS,
  cornerRadius,
} from "@/lib/video/crop";
import type { VideoPlayer } from "@/lib/video/player";
import type { Clip, ClipCrop } from "@/types";

/** Longest side of the still picture the crop box is drawn on. */
const STILL_SIZE = 960;

type Corner = "nw" | "ne" | "sw" | "se";
type Edge = "n" | "s" | "e" | "w";
type Handle = Corner | Edge;

/** What can be cropped: a clip, or a video or picture on top (`image`). */
export type CropSubject = Pick<
  Clip,
  "id" | "fileId" | "name" | "start" | "end" | "width" | "height" | "rotate" | "flip" | "crop"
> & { image?: boolean };

/**
 * Crop: a full page with one still picture of the clip (turned and mirrored as it is shown) and a box to drag
 * over it. Corners and the middle of each side resize the box, the middle moves it, and the box can be locked to a shape (9:16, 1:1, ...).
 */
export default function CropPage({
  clip,
  player,
  onBack,
  onApply,
}: {
  clip: CropSubject | null;
  player: VideoPlayer;
  onBack: () => void;
  /** The new crop, or undefined to keep the whole picture. */
  onApply: (crop: ClipCrop | undefined) => void;
}) {
  const { slot, mount } = useSheetFooterSlot();
  return (
    <SheetPage
      open={!!clip}
      onBack={onBack}
      icon={<GatewayOutlined />}
      title="Crop"
      subtitle={clip?.name ?? ""}
      footer={slot}
    >
      {clip && (
        <CropBody
          key={clip.id}
          clip={clip}
          player={player}
          mount={mount}
          onApply={onApply}
        />
      )}
    </SheetPage>
  );
}

function CropBody({
  clip,
  player,
  mount,
  onApply,
}: {
  clip: CropSubject;
  player: VideoPlayer;
  mount: (node: React.ReactNode) => React.ReactNode;
  onApply: (crop: ClipCrop | undefined) => void;
}) {
  const turn = clip.rotate ?? 0;
  const sideways = turn === 90 || turn === 270;
  // Size of the picture as shown (turned), in the file's pixels.
  const fileW = clip.width ?? 16;
  const fileH = clip.height ?? 9;
  const shownW = sideways ? fileH : fileW;
  const shownH = sideways ? fileW : fileH;

  const [box, setBox] = useState<ClipCrop>(() =>
    clip.crop ? cropToShown(clip.crop, turn, clip.flip) : FULL_CROP,
  );
  const [shape, setShape] = useState("free");
  const [round, setRound] = useState(clip.crop?.round ?? 0);
  const ratio = CROP_SHAPES.find((s) => s.id === shape)?.ratio ?? null;

  // One still picture of the clip, turned and mirrored the same way as on the stage.
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const pic = new Image();
    const draw = () => {
      const c = canvas.current;
      const src: CanvasImageSource = clip.image ? pic : v;
      const vw = clip.image ? pic.naturalWidth : v.videoWidth;
      const vh = clip.image ? pic.naturalHeight : v.videoHeight;
      if (!alive || !c || !vw) return;
      const k = Math.min(1, STILL_SIZE / Math.max(vw, vh));
      const w = Math.round(vw * k);
      const h = Math.round(vh * k);
      c.width = sideways ? h : w;
      c.height = sideways ? w : h;
      const g = c.getContext("2d");
      if (!g) return;
      g.save();
      g.translate(c.width / 2, c.height / 2);
      g.scale(clip.flip ? -1 : 1, 1);
      g.rotate((turn * Math.PI) / 180);
      g.drawImage(src, -w / 2, -h / 2, w, h);
      g.restore();
      setReady(true);
    };
    pic.onload = draw;
    v.addEventListener("seeked", draw, { once: true });
    v.addEventListener(
      "loadedmetadata",
      () => {
        v.currentTime = Math.min(clip.end - 0.05, clip.start + 0.05);
      },
      { once: true },
    );
    void player
      .fileUrl(clip.fileId)
      .then((u) => {
        if (!alive) return;
        if (clip.image) pic.src = u;
        else v.src = u;
      })
      .catch(() => {});
    return () => {
      alive = false;
      v.removeAttribute("src");
      v.load();
    };
  }, [
    clip.fileId,
    clip.image,
    clip.start,
    clip.end,
    clip.flip,
    turn,
    sideways,
    player,
  ]);

  // Dragging: the middle moves the box, a corner resizes it (the opposite corner stays put).
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    corner: Handle | null;
    x: number;
    y: number;
    from: ClipCrop;
  } | null>(null);
  const at = (e: React.PointerEvent) => {
    const r = frame.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width,
      y: (e.clientY - r.top) / r.height,
    };
  };
  const begin = (e: React.PointerEvent, corner: Handle | null) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e);
    drag.current = { corner, x: p.x, y: p.y, from: box };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    const f = d.from;
    if (!d.corner) {
      setBox({
        ...f,
        x: clamp(f.x + p.x - d.x, 0, 1 - f.w),
        y: clamp(f.y + p.y - d.y, 0, 1 - f.h),
      });
      return;
    }
    const k = ratio ? (ratio * shownH) / shownW : 0; // locked width over height, as shares of the picture
    if (d.corner.length === 1) {
      // A side: only that side moves. A locked shape grows the other way too, around the box's middle.
      const side = d.corner as Edge;
      if (side === "e" || side === "w") {
        const ax = side === "w" ? f.x + f.w : f.x;
        let w = clamp(
          side === "w" ? ax - p.x : p.x - ax,
          MIN_CROP,
          side === "w" ? ax : 1 - ax,
        );
        let h = f.h;
        let y = f.y;
        if (k) {
          const cy = f.y + f.h / 2;
          h = Math.min(w / k, 2 * Math.min(cy, 1 - cy));
          w = h * k;
          y = cy - h / 2;
        }
        setBox({ x: side === "w" ? ax - w : ax, y, w, h });
      } else {
        const ay = side === "n" ? f.y + f.h : f.y;
        let h = clamp(
          side === "n" ? ay - p.y : p.y - ay,
          MIN_CROP,
          side === "n" ? ay : 1 - ay,
        );
        let w = f.w;
        let x = f.x;
        if (k) {
          const cx = f.x + f.w / 2;
          w = Math.min(h * k, 2 * Math.min(cx, 1 - cx));
          h = w / k;
          x = cx - w / 2;
        }
        setBox({ x, y: side === "n" ? ay - h : ay, w, h });
      }
      return;
    }
    const west = d.corner.includes("w");
    const north = d.corner.includes("n");
    const ax = west ? f.x + f.w : f.x; // the corner that stays put
    const ay = north ? f.y + f.h : f.y;
    const roomW = west ? ax : 1 - ax;
    const roomH = north ? ay : 1 - ay;
    let w = clamp(west ? ax - p.x : p.x - ax, MIN_CROP, roomW);
    let h = clamp(north ? ay - p.y : p.y - ay, MIN_CROP, roomH);
    if (k) {
      // Locked shape: follow the drag across, and shrink both sides if the box would leave the picture.
      h = w / k;
      if (h > roomH) {
        h = roomH;
        w = h * k;
      }
    }
    setBox({ x: west ? ax - w : ax, y: north ? ay - h : ay, w, h });
  };
  const end = () => {
    drag.current = null;
  };

  const pickShape = (id: string) => {
    setShape(id);
    const r = CROP_SHAPES.find((s) => s.id === id)?.ratio;
    if (r) setBox(centredCrop(r, shownW, shownH));
  };

  const corners: Corner[] = ["nw", "ne", "sw", "se"];
  // Size of the kept part, in the file's pixels (shown under the picture).
  const keptW = Math.round(box.w * shownW);
  const keptH = Math.round(box.h * shownH);
  // The rounded corners of the box (the same pixel radius across and down, as a share of its width and height).
  const radius = cornerRadius(round, box.w * shownW, box.h * shownH);
  const boxRadius = round
    ? `${(radius / (box.w * shownW)) * 100}% / ${(radius / (box.h * shownH)) * 100}%`
    : undefined;
  // The parts of the picture that are cut away, darkened (above, below, left and right of the box).
  const shades = [
    { left: 0, top: 0, width: 1, height: box.y },
    { left: 0, top: box.y + box.h, width: 1, height: 1 - box.y - box.h },
    { left: 0, top: box.y, width: box.x, height: box.h },
    {
      left: box.x + box.w,
      top: box.y,
      width: 1 - box.x - box.w,
      height: box.h,
    },
  ];
  return (
    <div className="-mx-[14px] -mb-3.5 -mt-3 flex h-[calc(100%+var(--spacing)*6.5)] flex-col">
      {/* The picture, on a dark stage like the editor's. It takes all the room the shapes leave. */}
      <div className="relative min-h-[40dvh] flex-1 bg-black">
        <div
          className="absolute inset-x-5 bottom-10 top-5"
          style={{ containerType: "size" }}
        >
          <div
            ref={frame}
            className="absolute left-1/2 top-1/2 touch-none select-none"
            style={{
              transform: "translate(-50%, -50%)",
              aspectRatio: `${shownW} / ${shownH}`,
              width: `min(100cqw, calc(100cqh * ${shownW / shownH}))`,
            }}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          >
            <canvas
              ref={canvas}
              className="block h-full w-full"
              aria-label="Picture to crop"
            />
            {ready && (
              <>
                {shades.map((r, i) => (
                  <span
                    key={i}
                    className="pointer-events-none absolute bg-crop-shade"
                    style={{
                      left: `${r.left * 100}%`,
                      top: `${r.top * 100}%`,
                      width: `${r.width * 100}%`,
                      height: `${r.height * 100}%`,
                    }}
                  />
                ))}
                {round > 0 && (
                  // The corners cut off by the rounding are darkened too.
                  <span
                    className="pointer-events-none absolute overflow-hidden"
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                    }}
                  >
                    <span
                      className="absolute inset-0"
                      style={{
                        borderRadius: boxRadius,
                        boxShadow: "0 0 0 100vmax var(--crop-shade)",
                      }}
                    />
                  </span>
                )}
                <div
                  role="button"
                  aria-label="Crop box"
                  tabIndex={-1}
                  onPointerDown={(e) => begin(e, null)}
                  className="absolute cursor-move border-2 border-crop-frame"
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.w * 100}%`,
                    height: `${box.h * 100}%`,
                    borderRadius: boxRadius,
                  }}
                >
                  {/* Thirds, to help placing the subject. */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }, (_, i) => (
                      <span key={i} className="border border-crop-frame/30" />
                    ))}
                  </div>
                  {(["n", "s", "e", "w"] as Edge[]).map((side) => {
                    const across = side === "n" || side === "s";
                    return (
                      <span
                        key={side}
                        role="button"
                        aria-label={`Resize from ${side}`}
                        onPointerDown={(e) => begin(e, side)}
                        className="absolute grid place-items-center"
                        style={{
                          // A wide grab area along the middle of the side, with a short bar drawn in it.
                          width: across ? 48 : 32,
                          height: across ? 32 : 48,
                          left: across ? "50%" : side === "w" ? -16 : undefined,
                          right: side === "e" ? -16 : undefined,
                          top: across
                            ? side === "n"
                              ? -16
                              : undefined
                            : "50%",
                          bottom: side === "s" ? -16 : undefined,
                          transform: across
                            ? "translateX(-50%)"
                            : "translateY(-50%)",
                          cursor: across ? "ns-resize" : "ew-resize",
                        }}
                      >
                        <span
                          className="rounded-full bg-crop-frame"
                          style={{
                            width: across ? 24 : 5,
                            height: across ? 5 : 24,
                          }}
                        />
                      </span>
                    );
                  })}
                  {corners.map((c) => (
                    <span
                      key={c}
                      role="button"
                      aria-label={`Resize from ${c}`}
                      onPointerDown={(e) => begin(e, c)}
                      className="absolute h-8 w-8"
                      style={{
                        left: c.includes("w") ? -16 : undefined,
                        right: c.includes("e") ? -16 : undefined,
                        top: c.includes("n") ? -16 : undefined,
                        bottom: c.includes("s") ? -16 : undefined,
                        cursor:
                          c === "nw" || c === "se"
                            ? "nwse-resize"
                            : "nesw-resize",
                      }}
                    >
                      <span className="absolute inset-[9px] rounded-xs bg-crop-frame" />
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 text-caption font-semibold tabular-nums text-crop-frame">
          {keptW} × {keptH}
        </span>
      </div>

      <div className="shrink-0 px-[14px] pb-1 pt-3">
        <div className="mb-2 text-overline font-semibold uppercase tracking-wider text-muted">
          Shape
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {CROP_SHAPES.map((s) => {
            const on = shape === s.id;
            // A small outline of the shape (Free shows a dashed square).
            const r = s.ratio ?? 1;
            const iw = r >= 1 ? 20 : Math.round(20 * r);
            const ih = r >= 1 ? Math.round(20 / r) : 20;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => pickShape(s.id)}
                className={`flex h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border ${
                  on
                    ? "border-brand bg-brand/10 text-brand-text"
                    : "border-line bg-soft text-fg"
                }`}
              >
                <span className="grid h-5 place-items-center">
                  <span
                    className="rounded-xs border-2 border-current"
                    style={{
                      width: iw,
                      height: ih,
                      borderStyle: s.ratio ? "solid" : "dashed",
                    }}
                  />
                </span>
                <span className="text-caption font-semibold">{s.label}</span>
              </button>
            );
          })}
        </div>
        <div className="mb-2 mt-3 text-overline font-semibold uppercase tracking-wider text-muted">
          Corners
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {CROP_CORNERS.map((c) => {
            const on = Math.abs(round - c.round) < 0.001;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setRound(c.round);
                  // A circle needs a square box.
                  if (c.id === "circle") pickShape("1:1");
                }}
                className={`flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border ${
                  on
                    ? "border-brand bg-brand/10 text-brand-text"
                    : "border-line bg-soft text-fg"
                }`}
              >
                <span
                  className="h-4 w-4 border-2 border-current"
                  style={{ borderRadius: `${c.round * 50}%` }}
                />
                <span className="text-caption font-semibold">{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      {mount(
        <SheetFooterPair
          left={{
            label: "Reset",
            onClick: () => {
              setShape("free");
              setRound(0);
              setBox(FULL_CROP);
            },
          }}
          right={{
            label: "Apply",
            icon: <GatewayOutlined />,
            onClick: () =>
              onApply(
                isFullCrop(box) && !round
                  ? undefined
                  : {
                      ...roundCrop(cropFromShown(box, turn, clip.flip)),
                      ...(round ? { round } : {}),
                    },
              ),
          }}
        />,
      )}
    </div>
  );
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/** Keeps the stored numbers short (4 decimals is far finer than a pixel). */
const roundCrop = (c: ClipCrop): ClipCrop => ({
  x: +c.x.toFixed(4),
  y: +c.y.toFixed(4),
  w: +c.w.toFixed(4),
  h: +c.h.toFixed(4),
});
