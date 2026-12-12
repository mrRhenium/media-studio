"use client";

import {
  FontSizeOutlined,
  HolderOutlined,
  PictureOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons";
import { Drawer } from "antd";
import { useState } from "react";
import { SheetFooterSingle, sheetProps } from "@/components/ui/sheet";
import { formatTime } from "@/lib/utils/format";

/** One row of the Layers sheet. */
export interface LayerRow {
  id: string;
  kind: "video" | "image" | "text" | "sticker";
  name: string;
  /** Where it shows, in seconds of the finished video. */
  from: number;
  to: number;
  /** A small picture of it (videos and pictures). */
  thumb?: string;
}

const KIND = {
  video: { label: "Video", icon: <VideoCameraOutlined /> },
  image: { label: "Picture", icon: <PictureOutlined /> },
  text: { label: "Text", icon: <FontSizeOutlined /> },
  sticker: { label: "Sticker", icon: null },
} as const;

/**
 * Layers: everything on top of the video (videos, pictures, texts, stickers) in a bottom sheet, the front one at
 * the top of the list. Drag a row by its handle to put it in front of or behind the others; each drop is one
 * undo step and shows on the picture straight away.
 */
export default function LayersSheet({
  open,
  layers,
  selectedId,
  onReorder,
  onClose,
}: {
  open: boolean;
  /** From the front to the back. */
  layers: LayerRow[];
  selectedId?: string | null;
  /** The new order, from the front to the back. */
  onReorder: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [drag, setDrag] = useState<{
    id: string;
    from: number;
    y0: number;
    dy: number;
    step: number;
  } | null>(null);
  const to = drag
    ? Math.max(
        0,
        Math.min(
          layers.length - 1,
          Math.round(drag.from + drag.dy / drag.step),
        ),
      )
    : -1;
  const begin = (e: React.PointerEvent, id: string, from: number) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const row = e.currentTarget.closest("li");
    const next = row?.nextElementSibling ?? row?.previousElementSibling;
    // Distance from one row to the next (its height plus the gap).
    const step =
      row && next
        ? Math.abs(
            next.getBoundingClientRect().top - row.getBoundingClientRect().top,
          )
        : (row?.getBoundingClientRect().height ?? 56);
    setDrag({ id, from, y0: e.clientY, dy: 0, step });
  };
  const move = (e: React.PointerEvent) =>
    setDrag((d) => (d ? { ...d, dy: e.clientY - d.y0 } : d));
  const end = () => {
    if (drag && to !== drag.from) {
      const ids = layers.map((l) => l.id);
      ids.splice(drag.from, 1);
      ids.splice(to, 0, drag.id);
      onReorder(ids);
    }
    setDrag(null);
  };

  const edge = (text: string) => (
    <div className="flex items-center gap-2 text-overline font-semibold uppercase tracking-wider text-muted">
      {text}
      <span className="h-px flex-1 bg-line" />
    </div>
  );

  return (
    <Drawer
      open={open}
      {...sheetProps}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <LayersIcon />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-modal-title font-bold">Layers</span>
            <span className="text-sheet-subtitle font-normal text-muted">
              Drag to put one in front of another
            </span>
          </span>
        </span>
      }
      footer={
        <SheetFooterSingle button={{ label: "Done", onClick: onClose }} />
      }
    >
      <div className="flex flex-col gap-2.5">
        {edge("Front")}
        <ul className="m-0 flex max-h-[52dvh] list-none flex-col gap-1.5 overflow-y-auto p-0 pb-1">
          {layers.map((l, i) => {
            const k = KIND[l.kind];
            const dragging = drag?.id === l.id;
            // Rows between the old and the new place step aside to make room.
            let shift = 0;
            if (drag && !dragging) {
              if (drag.from < to && i > drag.from && i <= to)
                shift = -drag.step;
              if (drag.from > to && i < drag.from && i >= to) shift = drag.step;
            }
            const selected = l.id === selectedId;
            return (
              <li
                key={l.id}
                className="relative flex h-14 shrink-0 items-center gap-3 rounded-lg border bg-surface pl-2"
                style={{
                  borderColor:
                    selected || dragging ? "var(--brand)" : "var(--line)",
                  transform: `translateY(${dragging ? drag.dy : shift}px)`,
                  transition: dragging ? "none" : "transform 150ms ease",
                  zIndex: dragging ? 2 : 1,
                  boxShadow: dragging ? "var(--shadow-card)" : undefined,
                }}
              >
                <span className="grid h-10 w-14 shrink-0 place-items-center overflow-hidden rounded-md bg-soft text-heading text-muted">
                  {l.thumb ? (
                    <span
                      className="block h-full w-full bg-cover bg-center"
                      style={{ backgroundImage: `url(${l.thumb})` }}
                    />
                  ) : l.kind === "sticker" ? (
                    <span className="leading-none">{l.name}</span>
                  ) : (
                    k.icon
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
                  <span className="truncate text-compact font-semibold text-fg">
                    {l.kind === "sticker" ? "Sticker" : l.name}
                  </span>
                  <span className="truncate text-card-meta tabular-nums text-muted">
                    {k.label} · {formatTime(l.from)} – {formatTime(l.to)}
                  </span>
                </span>
                <span
                  role="button"
                  aria-label={`Drag ${l.kind === "sticker" ? "sticker" : l.name} to change its layer`}
                  onPointerDown={(e) => begin(e, l.id, i)}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerCancel={() => setDrag(null)}
                  className="grid h-full w-12 shrink-0 touch-none place-items-center text-heading text-muted"
                  style={{ cursor: dragging ? "grabbing" : "grab" }}
                >
                  <HolderOutlined />
                </span>
              </li>
            );
          })}
        </ul>
        {edge("Back")}
      </div>
    </Drawer>
  );
}

/** Three stacked sheets: the Layers icon. */
export function LayersIcon() {
  return (
    <span className="anticon" aria-hidden>
      <svg
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M12 3 2.5 8 12 13l9.5-5L12 3Z" />
        <path d="m2.5 12.5 9.5 5 9.5-5" />
        <path d="m2.5 17 9.5 5 9.5-5" />
      </svg>
    </span>
  );
}
