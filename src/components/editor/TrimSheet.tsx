"use client";

import {
  PauseCircleFilled,
  PlayCircleFilled,
  ScissorOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { Button, Drawer, Slider } from "antd";
import { useCallback, useState } from "react";
import type { PlayPosition } from "@/lib/audio/player";
import Waveform from "@/components/editor/Waveform";
import {
  SheetFooter,
  SheetSection,
  sheetProps,
  useSheetFooterSlot,
} from "@/components/ui/sheet";
import { MIN_CLIP_SECONDS } from "@/constants/limits";
import { formatTime } from "@/lib/utils/format";
import type { Clip } from "@/types";

/** Everything this sheet can change on a clip. */
export interface ClipEdit {
  start: number;
  end: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
}

interface Props {
  clip: Clip | null;
  peaks?: Uint8Array;
  playing: boolean;
  getPosition: () => PlayPosition | null;
  onPlaySelection: (edit: ClipEdit) => void;
  onStop: () => void;
  onCancel: () => void;
  onApply: (edit: ClipEdit) => void;
}

const MAX_FADE = 10; // seconds
const near = (a: number, b: number) => Math.abs(a - b) < 0.001;

const MIN_SPAN = 4; // closest zoom: 4 seconds across the screen

export default function TrimSheet(props: Props) {
  const { clip, onCancel } = props;
  const { slot, mount } = useSheetFooterSlot();
  return (
    <Drawer
      {...sheetProps}
      size="88dvh"
      open={!!clip}
      onClose={onCancel}
      title={
        <span
          className="flex items-center gap-2 text-[16px]"
          style={{ maxWidth: "calc(100vw - 90px)" }}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand/15 text-sm text-brand-text">
            <ScissorOutlined />
          </span>
          <span className="truncate">
            {clip ? `Edit · ${clip.name}` : "Edit clip"}
          </span>
        </span>
      }
      footer={slot}
    >
      {clip && <TrimBody key={clip.id} {...props} clip={clip} mount={mount} />}
    </Drawer>
  );
}

function TrimBody({
  clip,
  peaks,
  playing,
  getPosition,
  onPlaySelection,
  onStop,
  onApply,
  mount,
}: Props & { clip: Clip; mount: (node: React.ReactNode) => React.ReactNode }) {
  const duration = clip.sourceDuration;
  const getPlayhead = useCallback(() => {
    const pos = getPosition();
    return pos && pos.key === "trim" ? pos.sourceTime : null;
  }, [getPosition]);
  const [start, setStart] = useState(clip.start);
  const [end, setEnd] = useState(clip.end);
  const [volume, setVolume] = useState(clip.volume);
  const [fadeIn, setFadeIn] = useState(clip.fadeIn);
  const [fadeOut, setFadeOut] = useState(clip.fadeOut);
  const [zoom, setZoom] = useState(1);
  const [viewStart, setViewStart] = useState(0);

  const maxZoom = Math.max(1, duration / Math.min(duration, MIN_SPAN));
  const span = duration / zoom;
  const clampView = (v: number, s = span) =>
    Math.min(Math.max(0, v), Math.max(0, duration - s));
  const viewFrom = clampView(viewStart);
  const length = end - start;
  // A fade can take at most half of the kept part, so both fades always fit.
  const fadeMax = Math.max(0.1, Math.min(MAX_FADE, +(length / 2).toFixed(1)));
  const fadeInShown = Math.min(fadeIn, fadeMax);
  const fadeOutShown = Math.min(fadeOut, fadeMax);
  const cutChanged = !near(start, clip.start) || !near(end, clip.end);
  const soundChanged =
    !near(volume, clip.volume) ||
    !near(fadeInShown, Math.min(clip.fadeIn, fadeMax)) ||
    !near(fadeOutShown, Math.min(clip.fadeOut, fadeMax));
  const changed = cutChanged || soundChanged;
  const edit: ClipEdit = {
    start,
    end,
    volume,
    fadeIn: fadeInShown,
    fadeOut: fadeOutShown,
  };

  const nudge = (which: "start" | "end", delta: number) => {
    onStop();
    if (which === "start")
      setStart((s) =>
        Math.min(Math.max(0, +(s + delta).toFixed(3)), end - MIN_CLIP_SECONDS),
      );
    else
      setEnd((e) =>
        Math.max(
          Math.min(duration, +(e + delta).toFixed(3)),
          start + MIN_CLIP_SECONDS,
        ),
      );
  };

  const changeZoom = (z: number) => {
    const centre = viewFrom + span / 2;
    const nextSpan = duration / z;
    setZoom(z);
    setViewStart(clampView(centre - nextSpan / 2, nextSpan));
  };

  const focus = (t: number) => {
    setViewStart(clampView(t - span / 2));
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      <Waveform
        peaks={peaks}
        viewStart={viewFrom}
        viewEnd={viewFrom + span}
        selStart={start}
        selEnd={end}
        duration={duration}
        height={140}
        minGap={MIN_CLIP_SECONDS}
        onDragStart={onStop}
        onChange={(s, e) => {
          setStart(s);
          setEnd(e);
        }}
        playing={playing}
        getPlayhead={getPlayhead}
        label="Drag the handles to choose what to keep"
      />

      {/* Start and End: one bordered group, split by a thin line */}
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-soft">
        {(["start", "end"] as const).map((which) => {
          const value = which === "start" ? start : end;
          return (
            <div
              key={which}
              className="min-w-0 p-2.5 text-center"
              style={
                which === "end"
                  ? { borderLeft: "1px solid var(--line)" }
                  : undefined
              }
            >
              <button
                type="button"
                onClick={() => focus(value)}
                className="mb-2 w-full cursor-pointer border-0 bg-transparent p-0 text-fg"
                aria-label={`Show the ${which} handle`}
              >
                <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">
                  {which === "start" ? "Start" : "End"}
                </div>
                <div className="text-[22px] font-bold leading-tight tabular-nums">
                  {formatTime(value, true)}
                </div>
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  className="!min-w-0 !px-0 !text-[14px]"
                  onClick={() => nudge(which, -0.1)}
                  aria-label={`${which} 0.1 seconds earlier`}
                >
                  −0.1s
                </Button>
                <Button
                  className="!min-w-0 !px-0 !text-[14px]"
                  onClick={() => nudge(which, 0.1)}
                  aria-label={`${which} 0.1 seconds later`}
                >
                  +0.1s
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {maxZoom > 1.05 && (
        <SheetSection>
          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-[13px] text-muted">Zoom</span>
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
              <span className="w-12 shrink-0 text-[13px] text-muted">Move</span>
              <Slider
                className="flex-1"
                min={0}
                max={Math.max(0.1, duration - span)}
                step={0.05}
                value={viewFrom}
                onChange={(v) => setViewStart(clampView(v))}
                tooltip={{ formatter: (v) => formatTime(v ?? 0, true) }}
              />
            </div>
          )}
        </SheetSection>
      )}

      <SheetSection label="Sound">
        <SoundSlider
          label="Volume"
          min={0}
          max={150}
          step={5}
          value={Math.round(volume * 100)}
          format={(v) => `${v}%`}
          onChange={(v) => {
            onStop();
            setVolume(v / 100);
          }}
        />
        <SoundSlider
          label="Fade in"
          min={0}
          max={fadeMax}
          step={0.1}
          value={fadeInShown}
          format={(v) => (v === 0 ? "Off" : `${v.toFixed(1)}s`)}
          onChange={(v) => {
            onStop();
            setFadeIn(v);
          }}
        />
        <SoundSlider
          label="Fade out"
          min={0}
          max={fadeMax}
          step={0.1}
          value={fadeOutShown}
          format={(v) => (v === 0 ? "Off" : `${v.toFixed(1)}s`)}
          onChange={(v) => {
            onStop();
            setFadeOut(v);
          }}
        />
        {volume > 1 && (
          <div className="pb-1 text-[12px] text-muted">
            Above 100% can sound distorted on loud audio.
          </div>
        )}
      </SheetSection>

      <SheetSection>
        <div className="flex items-center justify-between gap-3">
          <div className="text-[14px] text-muted">
            Keeping <b className="text-fg">{formatTime(length, true)}</b> of{" "}
            {formatTime(duration, true)}
          </div>
          <Button
            icon={<UndoOutlined />}
            onClick={() => {
              onStop();
              setStart(0);
              setEnd(duration);
              setVolume(1);
              setFadeIn(0);
              setFadeOut(0);
            }}
            disabled={
              start === 0 &&
              end === duration &&
              volume === 1 &&
              fadeIn === 0 &&
              fadeOut === 0
            }
          >
            Reset
          </Button>
        </div>
      </SheetSection>

      {mount(
        <SheetFooter
          left={{
            label: playing ? "Stop" : "Play",
            icon: playing ? <PauseCircleFilled /> : <PlayCircleFilled />,
            onClick: () => (playing ? onStop() : onPlaySelection(edit)),
          }}
          right={{
            label: "Apply",
            disabled: !changed,
            onClick: () => {
              onStop();
              onApply(edit);
            },
          }}
        />,
      )}
    </div>
  );
}

function SoundSlider({
  label,
  min,
  max,
  step,
  value,
  format,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-16 shrink-0 text-[13px] text-muted">{label}</span>
      <Slider
        className="flex-1"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
        tooltip={{ formatter: (v) => format(v ?? 0) }}
        aria-label={label}
      />
      <span className="w-12 shrink-0 text-right text-[13px] font-semibold tabular-nums">
        {format(value)}
      </span>
    </div>
  );
}
