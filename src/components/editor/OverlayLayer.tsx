"use client";

import { useRef } from "react";
import { EMOJI_FONT, overlayActive, overlayAt, textLook } from "@/lib/video/fx";
import type { Overlay } from "@/types";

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
  onMove,
}: {
  overlays: Overlay[];
  /** The playhead, in seconds of the video. */
  time: number;
  aspect: number;
  selectedId: string | null;
  /** Taps and drags are allowed (not while playing). */
  interactive: boolean;
  onSelect: (id: string) => void;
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
    <div
      className="pointer-events-none absolute inset-0 z-10"
      style={{ containerType: "size" }}
    >
      <div
        ref={frame}
        className="absolute left-1/2 top-1/2"
        style={{
          transform: "translate(-50%, -50%)",
          width: `min(100cqw, calc(100cqh * ${aspect}))`,
          aspectRatio: String(aspect),
          containerType: "inline-size",
        }}
      >
        {shown.map((base) => {
          const o = overlayAt(base, time);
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
                left: `${o.x * 100}%`,
                top: `${o.y * 100}%`,
                transform: "translate(-50%, -50%)",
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
                    }
                  : {}),
                outline:
                  o.id === selectedId ? "2px dashed var(--brand)" : undefined,
                outlineOffset: o.id === selectedId ? "0.15em" : undefined,
              }}
            >
              {hint ? "Type here" : o.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
