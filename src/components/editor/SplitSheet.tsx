"use client";

import {
  PauseCircleFilled,
  PlayCircleFilled,
  RedoOutlined,
  ScissorOutlined,
  SearchOutlined,
  UndoOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from "@ant-design/icons";
import { Button, Drawer, Slider } from "antd";
import { useCallback, useEffect, useRef, useState } from "react";
import LeaveModal from "@/components/editor/LeaveModal";
import type { SheetMedia } from "@/components/editor/sheet-media";
import Waveform from "@/components/editor/Waveform";
import {
  SheetFooterPair,
  SheetSection,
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
  /** Video: the filmstrip and live picture. Missing means an audio clip. */
  media?: SheetMedia;
  playing: boolean;
  getPosition: () => PlayPosition | null;
  /** Plays a stretch of the clip (source seconds) so the user can hear the cut point. */
  onPreview: (start: number, end: number) => void;
  onStop: () => void;
  onCancel: () => void;
  onApply: (at: number) => void;
  /** Split point to start from instead of the middle (after a page refresh). */
  restoreAt?: number;
  /** Called with the split point after every change, so it can survive a refresh. */
  onDraft?: (at: number) => void;
}

const MIN_SPAN = 4; // closest zoom: 4 seconds across the screen

export default function SplitSheet(props: Props) {
  const { clip, onCancel } = props;
  const { slot, mount } = useSheetFooterSlot();
  const guard = useRef<(() => void) | null>(null);
  return (
    <Drawer
      {...sheetProps}
      size="100dvh"
      style={{ borderRadius: 0 }}
      open={!!clip}
      onClose={() => (guard.current ? guard.current() : onCancel())}
      title={
        <span className="flex w-full items-center gap-2.5 pr-9">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <ScissorOutlined />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-sheet-title font-bold">Split Clip</span>
            <span className="block truncate text-sheet-subtitle font-normal text-muted">
              {clip?.name ?? ""}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand/15 px-2.5 py-1 text-badge font-semibold text-brand-text">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" />
            Editing
          </span>
        </span>
      }
      footer={slot}
    >
      {clip && (
        <SplitBody
          key={clip.id}
          {...props}
          clip={clip}
          mount={mount}
          guardRef={guard}
        />
      )}
    </Drawer>
  );
}

function SplitBody({
  clip,
  peaks,
  media,
  playing,
  getPosition,
  onPreview,
  onStop,
  onCancel,
  onApply,
  restoreAt,
  onDraft,
  mount,
  guardRef,
}: Props & {
  clip: Clip;
  mount: (node: React.ReactNode) => React.ReactNode;
  guardRef: React.MutableRefObject<(() => void) | null>;
}) {
  const { start, end } = clip;
  const length = end - start;
  const getPlayhead = useCallback(() => {
    const pos = getPosition();
    return pos && pos.key === "trim" ? pos.sourceTime : null;
  }, [getPosition]);

  const middle = Math.min(
    Math.max(
      start + MIN_CLIP_SECONDS,
      Math.round((start + length / 2) * 10) / 10,
    ),
    end - MIN_CLIP_SECONDS,
  );
  const [at, setAt] = useState(
    restoreAt === undefined
      ? middle
      : Math.min(
          Math.max(start + MIN_CLIP_SECONDS, restoreAt),
          end - MIN_CLIP_SECONDS,
        ),
  );
  const draftRef = useRef(onDraft);
  useEffect(() => {
    draftRef.current = onDraft;
  });
  useEffect(() => {
    draftRef.current?.(at);
  }, [at]);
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
  // Closing after moving the split point asks first: split there, or throw it away.
  const [at0] = useState(middle);
  const [ask, setAsk] = useState(false);
  const moved = Math.abs(at - at0) > 0.04;
  useEffect(() => {
    guardRef.current = () => {
      onStop();
      if (moved) setAsk(true);
      else onCancel();
    };
    return () => {
      guardRef.current = null;
    };
  });

  // Undo / Redo for the split point, only inside this sheet.
  const [past, setPast] = useState<number[]>([]);
  const [future, setFuture] = useState<number[]>([]);
  const remember = () => {
    setPast((p) => [...p.slice(-49), at]);
    setFuture([]);
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (prev === undefined) return;
    onStop();
    setPast(past.slice(0, -1));
    setFuture((f) => [...f, at]);
    setAt(prev);
  };
  const redo = () => {
    const next = future[future.length - 1];
    if (next === undefined) return;
    onStop();
    setFuture(future.slice(0, -1));
    setPast((p) => [...p, at]);
    setAt(next);
  };
  const nudge = (delta: number) => {
    onStop();
    remember();
    place(at + delta);
  };

  const changeZoom = (z: number) => {
    const centre = viewFrom + span / 2;
    const nextSpan = length / z;
    setZoom(z);
    setViewStart(clampView(centre - nextSpan / 2, nextSpan));
  };

  // Which of the two buttons started the sound, so only that one shows "Stop".
  const [side, setSide] = useState<"before" | "after" | null>(null);
  const heard = playing ? side : null;
  // "Listen from": the spot the sound starts at. Drag it to hear just the part you care about.
  const [listen, setListen] = useState(start);
  const scrubbing = useRef(false);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      if (scrubbing.current) return;
      const pos = getPosition();
      if (pos && pos.key === "trim") setListen(pos.sourceTime);
    }, 150);
    return () => clearInterval(t);
  }, [playing, getPosition]);
  const listenAt = Math.min(Math.max(start, listen), end);

  // Where each button starts: at the listen spot if it lies in that part, else at the part's beginning.
  const beforeFrom = listenAt < at - 0.2 ? listenAt : start;
  const afterFrom = listenAt >= at && listenAt < end - 0.2 ? listenAt : at;

  const hear = (which: "before" | "after", from: number, to: number) => {
    if (heard === which) {
      onStop();
      return;
    }
    setSide(which);
    onPreview(from, to);
  };

  const seek = (t: number) => {
    scrubbing.current = false;
    setListen(t);
    if (!heard) return;
    // Already playing a part: carry on from the new spot (or from the cut, if it's in the other part).
    if (heard === "before") onPreview(t < at - 0.2 ? t : start, at);
    else onPreview(t >= at && t < end - 0.2 ? t : at, end);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      {media?.stage}
      {/* Undo / Redo for the split point */}
      <div className="grid grid-cols-2 gap-2.5">
        {(
          [
            ["Undo", undo, past.length, <UndoOutlined key="u" />],
            ["Redo", redo, future.length, <RedoOutlined key="r" />],
          ] as const
        ).map(([word, run, count, icon]) => (
          <button
            key={word}
            type="button"
            onClick={run}
            disabled={count === 0}
            aria-label={count ? `${word} (${count})` : word}
            className="flex min-w-0 items-center justify-center gap-2 rounded-xl border-0 bg-surface px-3 py-2.5 text-fg"
            style={{
              cursor: count === 0 ? "not-allowed" : "pointer",
              opacity: count === 0 ? 0.5 : 1,
              boxShadow: "var(--shadow-card)",
            }}
          >
            <span className="text-tile-icon opacity-80">{icon}</span>
            <span className="text-section-title font-bold">{word}</span>
            {count > 0 && (
              <span
                className="grid h-[20px] min-w-[20px] place-items-center rounded-full px-1.5 text-badge font-bold leading-none tabular-nums"
                style={{
                  background:
                    "color-mix(in srgb, var(--brand) 16%, transparent)",
                  color: "var(--brand-text)",
                }}
              >
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="-mb-1.5 flex items-center justify-between">
        <span className="text-section-title font-bold">
          {media ? "Video Timeline" : "Audio Waveform"}
        </span>
        <span className="inline-flex items-center gap-1.5 text-hint text-muted">
          <SearchOutlined />
          Zoom {zoom.toFixed(1)}×
        </span>
      </div>
      <Waveform
        peaks={peaks}
        backdrop={media?.filmstrip}
        viewStart={viewFrom}
        viewEnd={viewFrom + span}
        selStart={start}
        selEnd={end}
        duration={clip.sourceDuration}
        height={140}
        minGap={MIN_CLIP_SECONDS}
        onDragStart={() => {
          onStop();
          remember();
        }}
        marker={at}
        onMarker={place}
        playing={playing}
        getPlayhead={getPlayhead}
        label="Tap or drag to choose where to split"
      />
      {/* Times at both ends, and the split time as a tag under the marker */}
      <div className="relative -mt-1.5 flex h-7 items-start justify-between text-caption tabular-nums text-muted">
        <span>{formatTime(viewFrom, true)}</span>
        <span
          className="absolute top-0 whitespace-nowrap rounded-full bg-brand/15 px-2.5 py-0.5 text-badge font-semibold text-brand-text"
          style={{
            left: `${Math.min(86, Math.max(14, ((at - viewFrom) / span) * 100))}%`,
            transform: "translateX(-50%)",
          }}
        >
          Split · {formatTime(at, true)}
        </span>
        <span>{formatTime(viewFrom + span, true)}</span>
      </div>

      {/* Zoom control right under the waveform it changes */}
      {maxZoom > 1.05 && (
        <div className="-mt-1 flex flex-col gap-0.5">
          <div className="flex items-center gap-2.5">
            <ZoomOutOutlined className="text-subtitle text-muted" />
            <Slider
              className="player-slider !my-1.5 min-w-0 flex-1"
              min={1}
              max={maxZoom}
              step={0.1}
              value={zoom}
              onChange={changeZoom}
              tooltip={{ formatter: (v) => `${(v ?? 1).toFixed(1)}×` }}
              aria-label="Zoom"
            />
            <ZoomInOutlined className="text-subtitle text-muted" />
          </div>
          {zoom > 1.05 && (
            <div className="flex items-center gap-2.5">
              <span className="w-4 shrink-0 text-center text-hint text-muted">
                ↔
              </span>
              <Slider
                className="player-slider !my-1.5 min-w-0 flex-1"
                min={start}
                max={Math.max(start + 0.1, end - span)}
                step={0.05}
                value={viewFrom}
                onChange={(v) => setViewStart(clampView(v))}
                tooltip={{ formatter: (v) => formatTime(v ?? 0, true) }}
                aria-label="Move along the waveform"
              />
              <span className="w-4 shrink-0" />
            </div>
          )}
        </div>
      )}

      {/* Where to split, with fine steps */}
      <div className="rounded-xl border border-line bg-soft p-3 text-center">
        <div className="text-small font-semibold">Split Position</div>
        <div className="mb-2 text-value-xl font-bold leading-tight tabular-nums">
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
              className="!min-w-0 !px-0 !text-button-sm"
              onClick={() => nudge(delta)}
              aria-label={`Split point ${words}`}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* The two resulting parts, as two separate cards */}
      <div className="grid grid-cols-2 gap-2.5 text-center">
        {(
          [
            ["Part 1", "Before split", at - start, "bg-brand"],
            ["Part 2", "After split", end - at, "bg-brand-alt"],
          ] as const
        ).map(([name, note, secs, dot]) => (
          <div
            key={name}
            className="rounded-xl border border-line bg-soft px-2 py-2.5"
          >
            <div className="text-card-meta-sm text-muted">
              <span
                className={`mr-1.5 inline-block h-2 w-2 rounded-full ${dot}`}
              />
              {name}
            </div>
            <b className="text-value-sm tabular-nums">{formatTime(secs, true)}</b>
            <div className="text-card-caption text-muted">{note}</div>
          </div>
        ))}
      </div>

      <SheetSection>
        {/* Preview Playback: pick where the sound starts, so there's no need to hear a whole part */}
        <div className="mb-2.5">
          <div className="text-section-title-sm font-bold">Preview Playback</div>
          <div className="flex items-center gap-3">
            <b className="w-[52px] shrink-0 text-body tabular-nums">
              {formatTime(listenAt - start, true)}
            </b>
            <Slider
              className="player-slider !my-2 min-w-0 flex-1"
              min={start}
              max={end}
              step={0.1}
              value={listenAt}
              tooltip={{ open: false }}
              onChange={(v) => {
                scrubbing.current = true;
                setListen(v);
              }}
              onChangeComplete={seek}
              aria-label="Start listening at"
            />
            <span className="w-[52px] shrink-0 text-right text-compact tabular-nums text-muted">
              {formatTime(length, true)}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            icon={
              heard === "before" ? <PauseCircleFilled /> : <PlayCircleFilled />
            }
            onClick={() => hear("before", beforeFrom, at)}
          >
            {heard === "before" ? "Stop" : media ? "Play before" : "Hear before"}
          </Button>
          <Button
            icon={
              heard === "after" ? <PauseCircleFilled /> : <PlayCircleFilled />
            }
            onClick={() => hear("after", afterFrom, end)}
          >
            {heard === "after" ? "Stop" : media ? "Play after" : "Hear after"}
          </Button>
        </div>
      </SheetSection>

      <LeaveModal
        open={ask}
        busy={false}
        isNew={false}
        title="Split the clip?"
        message={`You moved the split point to ${formatTime(at, true)}. Split the clip there, or discard it and leave the clip as it was.`}
        saveLabel="Split"
        onSave={() => {
          setAsk(false);
          onApply(at);
        }}
        onDiscard={() => {
          setAsk(false);
          onCancel();
        }}
        onCancel={() => setAsk(false)}
      />

      {mount(
        <SheetFooterPair
          left={{ label: "Cancel", onClick: onCancel }}
          right={{
            label: "Split into two clips",
            icon: <ScissorOutlined />,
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
