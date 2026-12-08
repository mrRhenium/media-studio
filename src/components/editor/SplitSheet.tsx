"use client";

import { PauseCircleFilled, PlayCircleFilled } from "@ant-design/icons";
import { Button, Drawer, Slider } from "antd";
import { useCallback, useState } from "react";
import Waveform from "@/components/editor/Waveform";
import {
  SheetFooter,
  sheetProps,
  useSheetFooterSlot,
} from "@/components/ui/sheet";
import { MIN_CLIP_SECONDS } from "@/constants/limits";
import type { PlayPosition } from "@/lib/audio/player";
import { formatTime } from "@/lib/utils/format";
import type { Clip } from "@/types";

interface Props {
  clip: Clip | null;
  peaks?: Uint8Array;
  playing: boolean;
  getPosition: () => PlayPosition | null;
  /** Plays a stretch of the clip (source seconds) so the user can hear the cut point. */
  onPreview: (start: number, end: number) => void;
  onStop: () => void;
  onCancel: () => void;
  onApply: (at: number) => void;
}

const MIN_SPAN = 4; // closest zoom: 4 seconds across the screen
const HEAR_SECONDS = 2.5; // how much is played before / after the cut point

export default function SplitSheet(props: Props) {
  const { clip, onCancel } = props;
  const { slot, mount } = useSheetFooterSlot();
  return (
    <Drawer
      {...sheetProps}
      open={!!clip}
      onClose={onCancel}
      title={
        <div
          className="truncate text-[16px]"
          style={{ maxWidth: "calc(100vw - 80px)" }}
        >
          {clip ? `Split · ${clip.name}` : "Split clip"}
        </div>
      }
      footer={slot}
    >
      {clip && <SplitBody key={clip.id} {...props} clip={clip} mount={mount} />}
    </Drawer>
  );
}

function SplitBody({
  clip,
  peaks,
  playing,
  getPosition,
  onPreview,
  onStop,
  onCancel,
  onApply,
  mount,
}: Props & { clip: Clip; mount: (node: React.ReactNode) => React.ReactNode }) {
  const { start, end } = clip;
  const length = end - start;
  const getPlayhead = useCallback(() => {
    const pos = getPosition();
    return pos && pos.key === "trim" ? pos.sourceTime : null;
  }, [getPosition]);

  const [at, setAt] = useState(
    Math.min(
      Math.max(
        start + MIN_CLIP_SECONDS,
        Math.round((start + length / 2) * 10) / 10,
      ),
      end - MIN_CLIP_SECONDS,
    ),
  );
  const [zoom, setZoom] = useState(1);
  const [viewStart, setViewStart] = useState(start);

  const maxZoom = Math.max(1, length / Math.min(length, MIN_SPAN));
  const span = length / zoom;
  const clampView = (v: number, s = span) =>
    Math.min(Math.max(start, v), Math.max(start, end - s));
  const viewFrom = clampView(viewStart);

  const lo = start + MIN_CLIP_SECONDS;
  const hi = end - MIN_CLIP_SECONDS;
  // The marker snaps to tenths of a second, the same steps as the nudge buttons and the time shown.
  const place = (t: number) =>
    setAt(Math.min(Math.max(lo, Math.round(t * 10) / 10), hi));
  const nudge = (delta: number) => {
    onStop();
    place(at + delta);
  };

  const changeZoom = (z: number) => {
    const centre = viewFrom + span / 2;
    const nextSpan = length / z;
    setZoom(z);
    setViewStart(clampView(centre - nextSpan / 2, nextSpan));
  };

  const hear = (from: number, to: number) =>
    playing ? onStop() : onPreview(from, to);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Waveform
        peaks={peaks}
        viewStart={viewFrom}
        viewEnd={viewFrom + span}
        selStart={start}
        selEnd={end}
        duration={clip.sourceDuration}
        height={110}
        minGap={MIN_CLIP_SECONDS}
        onDragStart={onStop}
        marker={at}
        onMarker={place}
        playing={playing}
        getPlayhead={getPlayhead}
        label="Tap or drag to choose where to split"
      />

      <div className="rounded-2xl border border-line bg-soft p-2.5 text-center">
        <div className="text-xs uppercase tracking-wider text-muted">
          Split at
        </div>
        <div className="mb-1.5 text-xl font-bold tabular-nums">
          {formatTime(at, true)}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              ["−1s", -1, "1 second earlier"],
              ["−0.1s", -0.1, "0.1 seconds earlier"],
              ["+0.1s", 0.1, "0.1 seconds later"],
              ["+1s", 1, "1 second later"],
            ] as const
          ).map(([label, delta, words]) => (
            <Button
              key={label}
              className="!min-w-0 !px-0"
              onClick={() => nudge(delta)}
              aria-label={`Split point ${words}`}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {maxZoom > 1.05 && (
        <div className="rounded-2xl border border-line bg-soft px-4 py-2">
          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-xs text-muted">Zoom</span>
            <Slider
              className="flex-1"
              min={1}
              max={maxZoom}
              step={0.1}
              value={zoom}
              onChange={changeZoom}
              tooltip={{ formatter: (v) => `${(v ?? 1).toFixed(1)}×` }}
            />
          </div>
          {zoom > 1.05 && (
            <div className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-xs text-muted">Move</span>
              <Slider
                className="flex-1"
                min={start}
                max={Math.max(start + 0.1, end - span)}
                step={0.05}
                value={viewFrom}
                onChange={(v) => setViewStart(clampView(v))}
                tooltip={{ formatter: (v) => formatTime(v ?? 0, true) }}
              />
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 text-center text-sm">
        <div className="rounded-2xl border border-line bg-soft p-2.5">
          <div className="text-xs text-muted">
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-brand" />
            Part 1
          </div>
          <b className="text-base tabular-nums">
            {formatTime(at - start, true)}
          </b>
        </div>
        <div className="rounded-2xl border border-line bg-soft p-2.5">
          <div className="text-xs text-muted">
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-brand-alt" />
            Part 2
          </div>
          <b className="text-base tabular-nums">{formatTime(end - at, true)}</b>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button
          size="large"
          icon={playing ? <PauseCircleFilled /> : <PlayCircleFilled />}
          onClick={() => hear(Math.max(start, at - HEAR_SECONDS), at)}
        >
          {playing ? "Stop" : "Hear before"}
        </Button>
        <Button
          size="large"
          icon={playing ? <PauseCircleFilled /> : <PlayCircleFilled />}
          onClick={() => hear(at, Math.min(end, at + HEAR_SECONDS))}
        >
          {playing ? "Stop" : "Hear after"}
        </Button>
      </div>

      {mount(
        <SheetFooter
          left={{ label: "Cancel", onClick: onCancel }}
          right={{
            label: "Split into two clips",
            onClick: () => {
              onStop();
              onApply(at);
            },
          }}
        />,
      )}
    </div>
  );
}
