"use client";

import {
  CopyOutlined,
  DeleteOutlined,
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
import { useCallback } from "react";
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
  /** This clip is the one being previewed on its own (shows the stop icon). */
  playing: boolean;
  /** Something is playing, so the moving playhead should be active. */
  live: boolean;
  getPosition: () => PlayPosition | null;
  onPlay: () => void;
  onTrim: () => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

export default function ClipCard({
  clip,
  index,
  peaks,
  playing,
  live,
  getPosition,
  onPlay,
  onTrim,
  onSplit,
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
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
        boxShadow: isDragging ? "0 10px 30px rgba(0,0,0,.35)" : undefined,
      }}
      className="rounded-xl border border-line bg-surface p-2.5 shadow-sm"
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Drag to reorder ${clip.name}`}
          className="grid h-9 w-5 shrink-0 cursor-grab touch-none place-items-center border-0 bg-transparent text-base text-muted active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <HolderOutlined />
        </button>
        <button
          type="button"
          onClick={onTrim}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-fg"
          aria-label={`Edit ${clip.name}`}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand/15 text-[13px] font-bold text-brand-text">
            {index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-tight">
              {clip.name}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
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
                  className="rounded-md bg-brand/10 px-1.5 py-px text-[11px] font-medium text-brand-text"
                >
                  {e}
                </span>
              ))}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onPlay}
          aria-label={playing ? `Stop ${clip.name}` : `Play ${clip.name}`}
          className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center border-0 bg-transparent p-0"
        >
          {playing ? (
            <PauseCircleFilled
              style={{ fontSize: 34, color: "var(--brand)" }}
            />
          ) : (
            <PlayCircleFilled style={{ fontSize: 34, color: "var(--brand)" }} />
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
      <div className="mt-2 cursor-pointer" onClick={onTrim}>
        <Waveform
          peaks={peaks}
          viewStart={clip.start}
          viewEnd={clip.end}
          height={40}
          playing={live}
          getPlayhead={getPlayhead}
          label={`Waveform of ${clip.name}`}
        />
      </div>
    </div>
  );
}
