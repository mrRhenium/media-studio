"use client";

import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  HolderOutlined,
  MoreOutlined,
  PauseCircleFilled,
  PlayCircleFilled,
  ScissorOutlined,
  SplitCellsOutlined,
} from "@ant-design/icons";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button, Dropdown } from "antd";
import { useCallback, useEffect, useRef } from "react";
import type { PlayPosition } from "@/lib/audio/player";
import Waveform from "@/components/editor/Waveform";
import { MIN_CLIP_SECONDS } from "@/constants/limits";
import { formatTime } from "@/lib/utils/format";
import type { Clip } from "@/types";

/** Shortest clip that can still be split into two parts of at least the minimum cut each. */
const MIN_SPLIT_LENGTH = MIN_CLIP_SECONDS * 2 + 0.05;

interface Props {
  clip: Clip;
  index: number;
  peaks?: Uint8Array;
  /** There is more than one clip, so the card shows a grip: this is where to hold it to drag it elsewhere. */
  reorderable?: boolean;
  /** Video: the filmstrip pictures, shown where the waveform goes. */
  filmstrip?: string[];
  /** This clip is the one being previewed on its own (shows the stop icon). */
  playing: boolean;
  /** This clip is the one being heard right now (highlighted). */
  current: boolean;
  /** Something is playing, so the moving playhead should be active. */
  live: boolean;
  getPosition: () => PlayPosition | null;
  onPlay: () => void;
  /** The waveform was tapped or dragged to a spot (seconds in the source file). */
  onSeek: (t: number) => void;
  onTrim: () => void;
  onSplit: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

export default function ClipCard({
  clip,
  index,
  peaks,
  reorderable,
  filmstrip,
  playing,
  current,
  live,
  getPosition,
  onPlay,
  onSeek,
  onTrim,
  onSplit,
  onRename,
  onDuplicate,
  onRemove,
}: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: clip.id });
  const getPlayhead = useCallback(() => {
    const pos = getPosition();
    return pos && pos.key === clip.id ? pos.sourceTime : null;
  }, [getPosition, clip.id]);
  const box = useRef<HTMLDivElement | null>(null);
  // When playback moves on to this clip, bring it into view if it's hidden behind the bars.
  useEffect(() => {
    const el = box.current;
    if (!current || !el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 130 || r.bottom > window.innerHeight - 150)
      el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [current]);
  const length = clip.end - clip.start;
  const trimmed = clip.start > 0.05 || clip.end < clip.sourceDuration - 0.05;
  const effects = [
    Math.abs(clip.volume - 1) > 0.01
      ? `volume ${Math.round(clip.volume * 100)}%`
      : "",
    clip.fadeIn > 0 ? `fade in ${clip.fadeIn.toFixed(1)}s` : "",
    clip.fadeOut > 0 ? `fade out ${clip.fadeOut.toFixed(1)}s` : "",
  ].filter(Boolean);

  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        box.current = node;
      }}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
        boxShadow: isDragging ? "0 10px 30px rgba(0,0,0,.35)" : undefined,
      }}
      className={`flex items-stretch gap-1 rounded-xl border p-2 transition-colors ${
        current
          ? "border-brand bg-brand/[0.07] shadow-md ring-1 ring-brand"
          : "border-line/60 bg-surface shadow-[0_2px_10px_rgba(30,30,70,0.07)]"
      }`}
    >
      {/* The grip runs the full height of the card and sits in the middle of it. It is a handle for dragging the clip. */}
      {reorderable && (
        <button
          type="button"
          aria-label={`Drag to reorder ${clip.name}`}
          className="flex w-5 shrink-0 cursor-grab touch-none items-center justify-center self-stretch border-0 bg-transparent p-0 text-muted active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <HolderOutlined aria-hidden="true" className="text-tile-icon" />
        </button>
      )}
      {/* Everything else sits to the right of the grip, lined up under the number tile. */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          {/* The number tile is a handle too (people already drag it). With only one clip there is nothing to move. */}
          <button
            type="button"
            className="grid h-9 w-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg border-0 bg-brand/[0.12] p-0 text-card-title font-bold text-brand-text active:cursor-grabbing"
            {...(reorderable ? {} : attributes)}
            {...listeners}
            {...(reorderable
              ? { "aria-hidden": true, tabIndex: -1 }
              : { "aria-label": `Drag to reorder ${clip.name}` })}
          >
            {index + 1}
          </button>
          <button
            type="button"
            onClick={onTrim}
            className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-fg"
            aria-label={`Edit ${clip.name}`}
          >
            <span className="block truncate text-card-title font-bold leading-tight">
              {clip.name}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-card-meta text-muted">
              <span className="font-semibold tabular-nums text-fg">
                {formatTime(length, true)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {trimmed
                  ? `cut ${formatTime(clip.start, true)}–${formatTime(clip.end, true)}`
                  : "full length"}
              </span>
              {effects.map((e) => (
                <span
                  key={e}
                  className="rounded-md bg-brand/10 px-1.5 py-px text-badge-sm font-medium text-brand-text"
                >
                  {e}
                </span>
              ))}
            </span>
          </button>
          <button
            type="button"
            onClick={onPlay}
            aria-label={playing ? `Stop ${clip.name}` : `Play ${clip.name}`}
            className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center border-0 bg-transparent p-0"
          >
            {playing ? (
              <PauseCircleFilled className="text-play-icon !text-brand" />
            ) : (
              <PlayCircleFilled className="text-play-icon !text-brand" />
            )}
          </button>
          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            menu={{
              items: [
                {
                  key: "trim",
                  icon: <ScissorOutlined />,
                  label: "Trim, volume & fades",
                },
                {
                  key: "split",
                  icon: <SplitCellsOutlined />,
                  label: "Split into two",
                  disabled: length < MIN_SPLIT_LENGTH,
                },
                { key: "rename", icon: <EditOutlined />, label: "Rename" },
                { key: "dup", icon: <CopyOutlined />, label: "Duplicate" },
                {
                  key: "rm",
                  icon: <DeleteOutlined />,
                  label: "Remove",
                  danger: true,
                },
              ],
              onClick: ({ key }) =>
                key === "trim"
                  ? onTrim()
                  : key === "split"
                    ? onSplit()
                    : key === "rename"
                      ? onRename()
                      : key === "dup"
                        ? onDuplicate()
                        : onRemove(),
            }}
          >
            <Button
              type="text"
              shape="circle"
              icon={<MoreOutlined />}
              aria-label={`More options for ${clip.name}`}
            />
          </Dropdown>
        </div>
        <div className="mt-2">
          <Waveform
            peaks={peaks}
            backdrop={filmstrip}
            duration={clip.sourceDuration}
            viewStart={clip.start}
            viewEnd={clip.end}
            height={filmstrip ? 52 : 40}
            playing={live}
            getPlayhead={getPlayhead}
            onSeek={onSeek}
            label={`${filmstrip ? "Filmstrip" : "Waveform"} of ${clip.name}`}
          />
        </div>
      </div>
    </div>
  );
}
