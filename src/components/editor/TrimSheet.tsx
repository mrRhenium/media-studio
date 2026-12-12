"use client";

import {
  AudioOutlined,
  BarChartOutlined,
  CheckCircleFilled,
  CheckOutlined,
  CustomerServiceFilled,
  DownOutlined,
  PauseCircleFilled,
  PlayCircleFilled,
  RedoOutlined,
  ReloadOutlined,
  ScissorOutlined,
  SearchOutlined,
  SoundOutlined,
  ThunderboltOutlined,
  UndoOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from "@ant-design/icons";
import { Button, Slider, Switch } from "antd";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayPosition } from "@/lib/audio/player";
import LeaveModal from "@/components/editor/LeaveModal";
import type { SheetMedia } from "@/components/editor/sheet-media";
import Waveform from "@/components/editor/Waveform";
import {
  SheetFooterPair,
  SheetPage,
  useSheetFooterSlot,
} from "@/components/ui/sheet";
import { MIN_CLIP_SECONDS } from "@/constants/limits";
import { evenGain } from "@/lib/audio/level";
import { formatTime } from "@/lib/utils/format";
import type { Clip } from "@/types";

/** Everything this sheet can change on a clip. */
export interface ClipEdit {
  start: number;
  end: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** "Even out volume" gain and "Cut low rumble" (missing = off). */
  gain?: number;
  clean?: boolean;
}

interface Props {
  clip: Clip | null;
  peaks?: Uint8Array;
  /** Video: the filmstrip and live picture. Missing means an audio clip. */
  media?: SheetMedia;
  playing: boolean;
  getPosition: () => PlayPosition | null;
  onPlaySelection: (edit: ClipEdit) => void;
  onStop: () => void;
  onCancel: () => void;
  onApply: (edit: ClipEdit) => void;
  /** Values to start from instead of the clip's own (after a page refresh). */
  restoreEdit?: ClipEdit;
  /** Called with the current values after every change, so they can survive a refresh. */
  onDraft?: (edit: ClipEdit) => void;
}

const MAX_FADE = 10; // seconds
const near = (a: number, b: number) => Math.abs(a - b) < 0.001;

const MIN_SPAN = 4; // closest zoom: 4 seconds across the screen

export default function TrimSheet(props: Props) {
  const { clip, onCancel } = props;
  const { slot, mount } = useSheetFooterSlot();
  // The body tells us whether closing needs a question first (it knows if anything changed).
  const guard = useRef<(() => void) | null>(null);
  return (
    <SheetPage
      open={!!clip}
      onBack={() => (guard.current ? guard.current() : onCancel())}
      icon={<ScissorOutlined />}
      title="Edit Clip"
      subtitle={clip?.name ?? ""}
      badge={
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand/15 px-2.5 py-1 text-badge font-semibold text-brand-text">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" />
          Editing
        </span>
      }
      footer={slot}
    >
      {clip && (
        <TrimBody
          key={clip.id}
          {...props}
          clip={clip}
          mount={mount}
          guardRef={guard}
        />
      )}
    </SheetPage>
  );
}

/** Every value this sheet changes, so Undo / Redo can put them back. */
interface Snap {
  start: number;
  end: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  even: boolean;
  clean: boolean;
}

function TrimBody({
  clip,
  peaks,
  media,
  playing,
  getPosition,
  onPlaySelection,
  onStop,
  onApply,
  onCancel,
  restoreEdit,
  onDraft,
  mount,
  guardRef,
}: Props & {
  clip: Clip;
  mount: (node: React.ReactNode) => React.ReactNode;
  guardRef: React.MutableRefObject<(() => void) | null>;
}) {
  const duration = clip.sourceDuration;
  const getPlayhead = useCallback(() => {
    const pos = getPosition();
    return pos && pos.key === "trim" ? pos.sourceTime : null;
  }, [getPosition]);
  const [start, setStart] = useState(restoreEdit?.start ?? clip.start);
  const [end, setEnd] = useState(restoreEdit?.end ?? clip.end);
  const [volume, setVolume] = useState(restoreEdit?.volume ?? clip.volume);
  const [fadeIn, setFadeIn] = useState(restoreEdit?.fadeIn ?? clip.fadeIn);
  const [fadeOut, setFadeOut] = useState(restoreEdit?.fadeOut ?? clip.fadeOut);
  const [even, setEven] = useState(
    restoreEdit ? restoreEdit.gain !== undefined : clip.gain !== undefined,
  );
  const [clean, setClean] = useState(restoreEdit?.clean ?? !!clip.clean);
  // Report every change so the editor can keep it across a page refresh.
  const draftRef = useRef(onDraft);
  useEffect(() => {
    draftRef.current = onDraft;
  });
  // The gain is worked out for the part that is kept, so it follows the handles.
  const gain = even ? evenGain(peaks, start, end) : undefined;
  useEffect(() => {
    draftRef.current?.({
      start,
      end,
      volume,
      fadeIn,
      fadeOut,
      gain,
      clean: clean || undefined,
    });
  }, [start, end, volume, fadeIn, fadeOut, gain, clean]);
  const [zoom, setZoom] = useState(1);
  const [viewStart, setViewStart] = useState(0);
  // Sound settings start folded so a first-time user sees only the essentials; the header still shows a summary.
  const [soundOpen, setSoundOpen] = useState(false);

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
    !near(fadeOutShown, Math.min(clip.fadeOut, fadeMax)) ||
    even !== (clip.gain !== undefined) ||
    clean !== !!clip.clean;
  const changed = cutChanged || soundChanged;
  const edit: ClipEdit = {
    start,
    end,
    volume,
    fadeIn: fadeInShown,
    fadeOut: fadeOutShown,
    gain,
    clean: clean || undefined,
  };

  // Closing with unsaved changes asks first: apply them or throw them away.
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    guardRef.current = () => {
      onStop();
      if (changed) setAsk(true);
      else onCancel();
    };
    return () => {
      guardRef.current = null;
    };
  });

  // Undo / Redo, only inside this sheet.
  const snap = (): Snap => ({
    start,
    end,
    volume,
    fadeIn,
    fadeOut,
    even,
    clean,
  });
  const restore = (v: Snap) => {
    setStart(v.start);
    setEnd(v.end);
    setVolume(v.volume);
    setFadeIn(v.fadeIn);
    setFadeOut(v.fadeOut);
    setEven(v.even);
    setClean(v.clean);
  };
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const remember = () => {
    setPast((p) => [...p.slice(-49), snap()]);
    setFuture([]);
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    onStop();
    setPast(past.slice(0, -1));
    setFuture((f) => [...f, snap()]);
    restore(prev);
  };
  const redo = () => {
    const next = future[future.length - 1];
    if (!next) return;
    onStop();
    setFuture(future.slice(0, -1));
    setPast((p) => [...p, snap()]);
    restore(next);
  };

  const nudge = (which: "start" | "end", delta: number) => {
    onStop();
    remember();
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

  const untouched =
    start === 0 &&
    end === duration &&
    volume === 1 &&
    fadeIn === 0 &&
    fadeOut === 0 &&
    !even &&
    !clean;
  const retained = Math.round((length / duration) * 100);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      {media?.stage}
      {/* Undo / Redo */}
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
        duration={duration}
        height={140}
        minGap={MIN_CLIP_SECONDS}
        onDragStart={() => {
          onStop();
          remember();
        }}
        onChange={(s, e) => {
          setStart(s);
          setEnd(e);
        }}
        playing={playing}
        getPlayhead={getPlayhead}
        label="Drag the handles to choose what to keep"
      />
      <div className="-mt-1.5 flex justify-between text-caption tabular-nums text-muted">
        <span>{formatTime(viewFrom, true)}</span>
        <span>{formatTime(viewFrom + span, true)}</span>
      </div>

      {/* Zoom right under the waveform it changes */}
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
              tooltip={{ open: false }}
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
                min={0}
                max={Math.max(0.1, duration - span)}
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

      {/* Start and End: two separate cards */}
      <div className="grid grid-cols-2 gap-2.5">
        {(["start", "end"] as const).map((which) => {
          const value = which === "start" ? start : end;
          return (
            <div
              key={which}
              className="min-w-0 rounded-xl border border-line bg-soft p-2 text-center"
            >
              <button
                type="button"
                onClick={() => focus(value)}
                className="mb-2 w-full cursor-pointer border-0 bg-transparent p-0 text-fg"
                aria-label={`Show the ${which} handle`}
              >
                <div className="text-overline-sm font-semibold uppercase tracking-wider text-muted">
                  {which === "start" ? "Start" : "End"}
                </div>
                <div className="text-value font-bold leading-tight tabular-nums">
                  {formatTime(value, true)}
                </div>
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  className="!h-8 !min-w-0 !px-0 !text-button-xs"
                  onClick={() => nudge(which, -0.1)}
                  aria-label={`${which} 0.1 seconds earlier`}
                >
                  −0.1s
                </Button>
                <Button
                  className="!h-8 !min-w-0 !px-0 !text-button-xs"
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

      {/* Sound settings (folded by default). Video has none here: its volume is not part of this page. */}
      {!media && (
        <div
          className={`rounded-xl border border-line bg-surface px-3 pt-2.5 ${soundOpen ? "pb-1" : "pb-2.5"}`}
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <button
            type="button"
            aria-expanded={soundOpen}
            aria-controls="sound-settings-body"
            onClick={() => setSoundOpen((o) => !o)}
            className={`flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-fg ${soundOpen ? "mb-2" : ""}`}
          >
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-brand/15 text-small text-brand-text">
              <AudioOutlined />
            </span>
            <span className="shrink-0 text-section-title-sm font-bold">
              Sound Settings
            </span>
            {!soundOpen && (
              <span className="min-w-0 flex-1 truncate text-card-meta-sm text-muted">
                {Math.round(volume * 100)}% ·{" "}
                {fadeInShown > 0 || fadeOutShown > 0
                  ? [
                      fadeInShown > 0 && `fade in ${fadeInShown.toFixed(1)}s`,
                      fadeOutShown > 0 &&
                        `fade out ${fadeOutShown.toFixed(1)}s`,
                    ]
                      .filter(Boolean)
                      .join(", ")
                  : "no fades"}
              </span>
            )}
            <DownOutlined
              className={`ml-auto shrink-0 text-caption text-muted transition-transform ${soundOpen ? "rotate-180" : ""}`}
            />
          </button>
          {soundOpen && (
            <div id="sound-settings-body">
              <div onPointerDownCapture={remember}>
                <SoundSlider
                  icon={<SoundOutlined />}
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
              </div>
              <FadeRow
                label="Fade in"
                note="Gradually increase volume"
                value={fadeInShown}
                max={fadeMax}
                onBegin={remember}
                onChange={(v) => {
                  onStop();
                  setFadeIn(v);
                }}
              />
              <FadeRow
                label="Fade out"
                note="Gradually decrease volume"
                value={fadeOutShown}
                max={fadeMax}
                onBegin={remember}
                onChange={(v) => {
                  onStop();
                  setFadeOut(v);
                }}
              />
              <ToggleRow
                label="Even out volume"
                note="Quiet audio louder, loud audio softer"
                on={even}
                onChange={(v) => {
                  onStop();
                  remember();
                  setEven(v);
                }}
              />
              <ToggleRow
                label="Cut low rumble"
                note="Less wind, hum and handling noise"
                on={clean}
                onChange={(v) => {
                  onStop();
                  remember();
                  setClean(v);
                }}
              />
              {volume > 1 && (
                <div className="pb-1 text-card-meta-sm text-muted">
                  Above 100% can sound distorted on loud audio.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* What will be kept */}
      <div className="rounded-xl bg-brand/10 px-3 py-2.5">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/15 text-tile-icon-lg text-brand">
            <CustomerServiceFilled />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-card-meta-sm text-muted">
              {media ? "Selected Video" : "Selected Audio"}
            </span>
            <span className="block whitespace-nowrap text-value-lg font-bold tabular-nums">
              {formatTime(length, true)}
            </span>
          </span>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            disabled={untouched}
            onClick={() => {
              onStop();
              remember();
              setStart(0);
              setEnd(duration);
              setVolume(1);
              setFadeIn(0);
              setFadeOut(0);
              setEven(false);
              setClean(false);
            }}
          >
            Reset
          </Button>
        </div>
        <div className="mt-2 flex items-center gap-2.5">
          <span
            className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full"
            style={{
              background: "color-mix(in srgb, var(--fg) 10%, transparent)",
            }}
            aria-hidden="true"
          >
            <span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{ width: `${retained}%`, background: "var(--brand-grad)" }}
            />
          </span>
          <span className="shrink-0 whitespace-nowrap text-card-caption text-muted">
            Original {formatTime(duration, true)}
          </span>
          <span
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-badge-sm font-semibold"
            style={{ background: "rgba(34,160,90,.14)", color: "#1f8a50" }}
          >
            <CheckCircleFilled />
            {retained}% kept
          </span>
        </div>
      </div>

      <LeaveModal
        open={ask}
        busy={false}
        isNew={false}
        title="Apply your changes?"
        message="You changed this clip. Apply the changes, or discard them to keep the clip as it was."
        saveLabel="Apply"
        onSave={() => {
          setAsk(false);
          onApply(edit);
        }}
        onDiscard={() => {
          setAsk(false);
          onCancel();
        }}
        onCancel={() => setAsk(false)}
      />

      {mount(
        <SheetFooterPair
          left={{
            label: playing ? "Stop" : "Play",
            icon: playing ? <PauseCircleFilled /> : <PlayCircleFilled />,
            onClick: () => (playing ? onStop() : onPlaySelection(edit)),
          }}
          right={{
            label: "Apply",
            icon: <CheckOutlined />,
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
  icon,
  label,
  min,
  max,
  step,
  value,
  format,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="my-2 flex flex-col rounded-xl border border-line bg-surface px-3 pb-0.5 pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-small font-medium text-muted">
          {icon}
          {label}
        </span>
        <span className="text-small font-bold tabular-nums">
          {format(value)}
        </span>
      </div>
      <div className="px-1">
        <Slider
          className="player-slider !my-1.5"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={onChange}
          tooltip={{ open: false }}
          aria-label={label}
        />
      </div>
    </div>
  );
}

/** A sound fix: one switch. */
function ToggleRow({
  label,
  note,
  on,
  onChange,
}: {
  label: string;
  note: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      style={{ borderTop: "1px solid var(--line)" }}
      className="flex items-center gap-2.5 py-2"
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-soft text-compact">
        <ThunderboltOutlined />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-small font-medium">{label}</span>
        <span className="block text-tiny text-muted">{note}</span>
      </span>
      <Switch
        size="small"
        checked={on}
        aria-label={label}
        onChange={onChange}
      />
    </div>
  );
}

/** A fade: switch it on or off, and when on pick how long it lasts. */
function FadeRow({
  label,
  note,
  value,
  max,
  onBegin,
  onChange,
}: {
  label: string;
  note: string;
  value: number;
  max: number;
  onBegin: () => void;
  onChange: (v: number) => void;
}) {
  const on = value > 0;
  return (
    <div style={{ borderTop: "1px solid var(--line)" }} className="py-2">
      <div className="flex items-center gap-2.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-soft text-compact">
          <BarChartOutlined />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-small font-medium">{label}</span>
          <span className="block text-tiny text-muted">{note}</span>
        </span>
        <span
          className={`text-caption font-semibold tabular-nums ${on ? "text-brand-text" : "text-muted"}`}
        >
          {on ? `${value.toFixed(1)}s` : "Off"}
        </span>
        <Switch
          size="small"
          checked={on}
          aria-label={label}
          onChange={(c) => {
            onBegin();
            onChange(c ? Math.min(1, max) : 0);
          }}
        />
      </div>
      {on && (
        <div onPointerDownCapture={onBegin} className="pl-[38px] pr-1">
          <Slider
            className="player-slider !my-2"
            min={0.1}
            max={max}
            step={0.1}
            value={value}
            onChange={onChange}
            tooltip={{ open: false }}
            aria-label={`${label} length`}
          />
        </div>
      )}
    </div>
  );
}
