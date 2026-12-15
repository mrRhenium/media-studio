"use client";

import { useRef } from "react";
import CounterCanvas from "@/components/editor/CounterCanvas";
import { EMOJI_FONT, overlayActive, overlayAt, textLook } from "@/lib/video/fx";
import type { Overlay } from "@/types";

/** Splits a text for the typing animation: the letters shown so far, and the rest (kept in place, only hidden). */
const typed = (text: string, share: number): [string, string] => {
  let left = Math.round(text.replace(/\n/g, "").length * share);
  let cut = 0;
  while (cut < text.length && (left > 0 || text[cut] === "\n")) {
    if (text[cut] !== "\n") left--;
    cut++;
  }
  return [text.slice(0, cut), text.slice(cut)];
};

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(Math.max(v, lo), hi);

/**
 * The text and stickers on top of the picture. It is laid over the stage, in a box with the same shape as the
 * finished video, so a word placed here lands in the same spot in the exported file. Sizes are shares of
 * the picture's width (container units), never fixed pixels, for the same reason.
 */
export default function OverlayLayer({
  overlays,
  time,
  aspect,
  selectedId,
  interactive,
  onSelect,
  z,
  onMove,
  clock,
}: {
  overlays: Overlay[];
  /** The exact moment while playing (null when stopped), for what has to move every frame. */
  clock?: () => number | null;
  /** The playhead, in seconds of the video. */
  time: number;
  aspect: number;
  selectedId: string | null;
  /** Taps and drags are allowed (not while playing). */
  interactive: boolean;
  onSelect: (id: string) => void;
  /** Place of each one in the stack of things on top of the video (see zIndexes in src/lib/video/layers.ts). */
  z?: Map<string, number>;
  /** `done` is true when the finger lets go, so the move can be saved as one step. */
  onMove: (id: string, x: number, y: number, done: boolean) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  // A text with no words is only drawn (as a faint hint) while it is being edited.
  const shown = overlays.filter(
    (o) =>
      overlayActive(o, time) &&
      (o.kind !== "text" || o.text.trim() !== "" || o.id === selectedId),
  );

  const begin = (e: React.PointerEvent, o: Overlay) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelect(o.id);
    const box = frame.current?.getBoundingClientRect();
    if (!box) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let moved = false;
    let last = { x: o.x, y: o.y };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true;
      last = {
        x: clamp(o.x + (ev.clientX - x0) / box.width, 0.02, 0.98),
        y: clamp(o.y + (ev.clientY - y0) / box.height, 0.02, 0.98),
      };
      onMove(o.id, last.x, last.y, false);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (moved) onMove(o.id, last.x, last.y, true);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    // No z-index or transform on these two boxes: the texts and stickers are stacked together with the videos
    // and pictures on top (PipLayer), each by its own z-index, so they all have to share one stacking context.
    <div
      className="pointer-events-none absolute inset-0"
      style={{ containerType: "size" }}
    >
      <div
        ref={frame}
        // Clipped to the picture, so a text that starts outside the frame is hidden here exactly as it is in
        // the finished video (where the canvas clips it) instead of spilling over the editor around it.
        className="absolute overflow-hidden"
        style={{
          width: `min(100cqw, calc(100cqh * ${aspect}))`,
          height: `min(100cqh, calc(100cqw / ${aspect}))`,
          left: `calc((100cqw - min(100cqw, calc(100cqh * ${aspect}))) / 2)`,
          top: `calc((100cqh - min(100cqh, calc(100cqw / ${aspect}))) / 2)`,
          containerType: "inline-size",
        }}
      >
        {shown.map((base) => {
          if (base.counter)
            return (
              <CounterCanvas
                key={base.id}
                overlay={base}
                time={time}
                clock={clock}
                z={z?.get(base.id)}
              />
            );
          // The one being edited stays fully visible, so its appear animation never hides it.
          const o = overlayAt(base, time, interactive && base.id === selectedId);
          const pose = o.pose;
          const [said, unsaid] =
            pose && pose.reveal < 1 ? typed(o.text, pose.reveal) : [o.text, ""];
          const isSticker = o.kind === "sticker";
          const hint = o.kind === "text" && o.text.trim() === "";
          const look = textLook(o);
          return (
            <div
              key={o.id}
              onPointerDown={(e) => begin(e, base)}
              role="button"
              aria-label={isSticker ? `Sticker ${o.text}` : `Text: ${o.text}`}
              className="absolute whitespace-pre"
              style={{
                zIndex: z?.get(o.id),
                left: `${o.x * 100}%`,
                top: `${o.y * 100}%`,
                transform: pose
                  ? `translate(-50%, -50%) translate(${pose.dx * 100}cqw, ${pose.dy * 100}cqh) scale(${pose.scale})`
                  : "translate(-50%, -50%)",
                // A share of the picture's width, the same rule the export uses.
                fontSize: `${o.size * (isSticker ? 140 : 100)}cqw`,
                lineHeight: isSticker ? 1 : 1.2,
                fontFamily: isSticker ? EMOJI_FONT : look.family,
                fontWeight: isSticker ? 400 : look.weight,
                fontStyle: look.italic && !isSticker ? "italic" : "normal",
                textAlign: look.align,
                color: o.color,
                opacity: (hint ? 0.5 : 1) * (o.opacity ?? 1),
                pointerEvents: interactive ? "auto" : "none",
                touchAction: "none",
                cursor: interactive ? "move" : "default",
                ...(o.kind === "text"
                  ? {
                      ...(o.box
                        ? {
                            background: `color-mix(in srgb, ${look.boxColor} ${look.boxOpacity * 100}%, transparent)`,
                            padding: "0.25em 0.45em",
                            borderRadius: "0.3em",
                          }
                        : {}),
                      ...(look.strokeWidth > 0
                        ? {
                            WebkitTextStroke: `${look.strokeWidth}em ${look.strokeColor}`,
                            paintOrder: "stroke fill",
                            strokeLinejoin: "round",
                          }
                        : {}),
                      // Sizes are shares of the text's own size, so `em` here is what the export works out in pixels.
                      ...(look.shadow && look.shadow.opacity > 0
                        ? {
                            textShadow: `${look.shadow.x}em ${look.shadow.y}em ${look.shadow.blur}em color-mix(in srgb, ${look.shadow.color} ${Math.round(look.shadow.opacity * 100)}%, transparent)`,
                          }
                        : {}),
                    }
                  : {}),
                outline:
                  o.id === selectedId ? "2px dashed var(--brand)" : undefined,
                outlineOffset: o.id === selectedId ? "0.15em" : undefined,
              }}
            >
              {hint ? (
                "Type here"
              ) : (
                <>
                  {said}
                  {unsaid && (
                    <span style={{ visibility: "hidden" }}>{unsaid}</span>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
