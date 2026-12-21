"use client";

import {
  AlignCenterOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  ExpandAltOutlined,
  StopOutlined,
  VerticalAlignTopOutlined,
  ZoomInOutlined,
  MinusOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  AlignLeftOutlined,
  AlignRightOutlined,
  AudioMutedOutlined,
  AudioOutlined,
  BgColorsOutlined,
  CheckOutlined,
  CloseOutlined,
  BlockOutlined,
  BorderOutlined,
  BorderOuterOutlined,
  BoldOutlined,
  CameraOutlined,
  CustomerServiceOutlined,
  DashboardOutlined,
  DeleteOutlined,
  DownOutlined,
  DownloadOutlined,
  DragOutlined,
  ExperimentOutlined,
  FieldTimeOutlined,
  FontSizeOutlined,
  GlobalOutlined,
  InfoCircleOutlined,
  ItalicOutlined,
  LineChartOutlined,
  MessageOutlined,
  PlayCircleOutlined,
  ScissorOutlined,
  SlidersOutlined,
  SmileOutlined,
  StarOutlined,
  SwapOutlined,
  ThunderboltOutlined,
  VideoCameraOutlined,
  PictureOutlined,
  PlusOutlined,
  SoundOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  COUNTER_FONTS,
  COUNTER_SPEEDS,
  DEFAULT_COUNTER_FRAMES,
  MAX_YEAR,
  MIN_YEAR,
  counterFrames,
  counterLabel,
  counterSeconds,
} from "@/lib/video/counter";
import { Button, Input, Slider } from "antd";
import { useBlobUrl } from "@/hooks/useBlobUrl";
import {
  IMAGE_ACCEPT_ATTR,
  MAX_PHOTO_SECONDS,
  PHOTO_SECONDS,
} from "@/constants/limits";
import { BLEND_GROUPS } from "@/lib/video/blend";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatTime } from "@/lib/utils/format";
import CoverThumb from "@/components/editor/CoverThumb";
import { RATIOS } from "@/lib/video/ratio";
import { RAMPS, canRamp, type Ramp } from "@/lib/video/ramp";
import {
  CAPTION_LANGUAGES,
  CAPTION_MODELS,
  NEEDS_BEST,
  tightOnMemory,
  captionDevice,
  type CaptionDevice,
  type CaptionModel,
  type CaptionOptions,
} from "@/lib/video/caption-options";
import {
  SILENCE_LEVELS,
  planSilences,
  type SilenceLevel,
  type SilencePlan,
} from "@/lib/video/silence";
import { MAX_SPEED, MIN_SPEED, clipLength, clipSpeed } from "@/lib/clip";
import {
  BACKGROUND_COLORS,
  BACKGROUND_TEMPLATES,
  blendId,
  customId,
  customOf,
  gradientCss,
  gradientOf,
  type GradientSpec,
} from "@/lib/video/backdrop";
import {
  removeCustomBackground,
  saveCustomBackground,
  useCustomBackgrounds,
} from "@/lib/video/custom-backgrounds";
import {
  ANIMS,
  DEFAULT_STICKER_SIZE,
  DEFAULT_STROKE_WIDTH,
  DEFAULT_TEXT_SIZE,
  MAX_LAYER_SIZE,
  MAX_TEXT_SIZE,
  OFF_FRAME,
  clampPlace,
  DEFAULT_DISSOLVE,
  DEFAULT_TRANSITION,
  DISSOLVE_EASES,
  FILTERS,
  MAX_DISSOLVE,
  MAX_STROKE_WIDTH,
  MAX_TRANSITION,
  MIN_DISSOLVE,
  MIN_TRANSITION,
  STICKERS,
  TEXT_COLORS,
  DEFAULT_SHADOW,
  KEY_EASES,
  TEXT_PRESETS,
  TEXT_FONTS,
  TEXT_STYLE_RESET,
  TRANSITIONS,
  cssFilter,
  overlayAt,
  textLook,
} from "@/lib/video/fx";
import { MASK_SHAPES, defaultMask } from "@/lib/video/mask";
import {
  KEY_EPSILON,
  SHAPE_PROPS,
  clearKeyProp,
  dropKeysAt,
  easeOfKeysAt,
  easeKeysAt,
  keyAt,
  keyNear,
  keyProp,
  keyTimes,
  keyed,
  nextKeyTime,
  prevKeyTime,
  putKey,
  putKeys,
} from "@/lib/video/keyframes";
import type {
  AudioTrack,
  ChromaKey,
  Clip,
  ClipAdjust,
  ClipFilter,
  ClipTransition,
  DissolveEase,
  Overlay,
  OverlayAnim,
  OverlayEnd,
  OverlayKey,
  Pip,
  VideoBackground,
  VideoRatio,
  KeyProp,
  KeyTracks,
  LayerMask,
  MaskShape,
} from "@/types";

const SPEED_CHIPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const MAX_VOLUME = 2;

/**
 * Frame shared by every panel that takes the toolbar's place: a small icon tile, the title with a grey line under it
 * (and its current value as a chip), Reset and Done on the right, then the controls. Reset is always there, greyed
 * out while nothing has changed.
 */
function Panel({
  title,
  icon,
  subtitle,
  value,
  hint,
  canReset,
  onReset,
  onClose,
  children,
}: {
  title: string;
  /** Goes in the rounded tile before the title. */
  icon?: ReactNode;
  /** The grey line under the title: what the panel is for. */
  subtitle?: string;
  value?: string;
  /** Replaces the subtitle while it has something more useful to say (the voice-over start time). */
  hint?: string;
  /** Leave out for a panel with nothing to put back (the sticker picker). */
  onReset?: () => void;
  canReset?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const line = hint ?? subtitle;
  return (
    <div className="flex flex-col gap-3 px-1 pb-1.5 pt-2">
      <div className="flex items-center gap-2.5 border-b border-line pb-2.5">
        {icon && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1 leading-tight">
          <span className="flex items-center gap-2">
            <span className="truncate text-section-title-sm font-bold">
              {title}
            </span>
            {value && (
              <span className="shrink-0 rounded-md bg-brand/15 px-2 py-0.5 text-card-meta font-semibold tabular-nums text-brand-text">
                {value}
              </span>
            )}
          </span>
          {line && (
            <span className="block truncate text-sheet-subtitle text-muted">
              {line}
            </span>
          )}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              disabled={!canReset}
              aria-label={`Reset ${title.toLowerCase()}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border-0 bg-transparent px-2.5 text-button-sm font-semibold text-muted enabled:hover:bg-fg/5 enabled:hover:text-fg disabled:opacity-40"
              style={{ cursor: canReset ? "pointer" : "not-allowed" }}
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-0 px-4 text-button-sm font-bold text-brand-contrast"
            style={{
              background: "var(--brand-grad)",
              boxShadow:
                "0 4px 12px color-mix(in srgb, var(--brand) 28%, transparent)",
            }}
          >
            Done
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}

/** A small label with an icon, above a control. */
function Field({
  icon,
  label,
  children,
}: {
  icon?: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-center gap-1.5 text-field-label font-semibold">
        {icon && <span className="text-muted">{icon}</span>}
        {label}
      </span>
      {children}
    </div>
  );
}

/** A quiet card that explains something: a blue "i" in a round tile, then the words. */
function Note({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-line bg-soft px-2.5 py-2">
      <span className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full bg-info/15 text-hint text-info">
        <InfoCircleOutlined />
      </span>
      <span className="min-w-0 text-hint text-muted">{children}</span>
    </div>
  );
}

/** One choice button (a speed, a transition ...). */
function Choice({
  on,
  onClick,
  disabled,
  children,
  label,
}: {
  on: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      aria-label={label}
      className={`h-9 min-w-0 shrink-0 cursor-pointer rounded-xl border px-2 text-button-sm font-semibold tabular-nums ${
        on
          ? "border-brand bg-brand/15 text-brand-text"
          : "border-line bg-soft text-fg"
      }`}
    >
      {children}
    </button>
  );
}

/** One slider in a small card: the name on the left, the value on the right, the slider under them. */
/** The number a row shows, typed in directly. Shows the row's own words until it is tapped. */
function ValueInput({
  text,
  edit,
}: {
  text: string;
  edit: NonNullable<RowEdit>;
}) {
  const { value, min, max, scale = 1, decimals = 0, onChange } = edit;
  const [typing, setTyping] = useState<string | null>(null);
  const shown = (value * scale).toFixed(decimals);
  const commit = (raw: string) => {
    setTyping(null);
    const n = Number.parseFloat(raw.replace(/[^0-9.+-]/g, ""));
    if (!Number.isFinite(n)) return;
    onChange(Math.min(max, Math.max(min, n / scale)));
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      value={typing ?? text}
      onFocus={(e) => {
        setTyping(shown);
        e.currentTarget.select();
      }}
      onChange={(e) => setTyping(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setTyping(null);
          e.currentTarget.blur();
        }
      }}
      aria-label={`${text} — type a value`}
      className="w-12 shrink-0 rounded-md border border-transparent bg-transparent px-1 py-0 text-right text-badge-sm font-bold tabular-nums text-fg outline-none hover:border-line focus:border-brand focus:bg-surface"
    />
  );
}

/** What a row needs to let its number be typed in. `scale` is what the stored number is shown multiplied by. */
type RowEdit =
  | {
      value: number;
      min: number;
      max: number;
      scale?: number;
      decimals?: number;
      onChange: (v: number) => void;
    }
  | undefined;

function Row({
  label,
  value,
  disabled,
  lead,
  edit,
  children,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  /** Something small before the label, such as the keyframe diamond. */
  lead?: ReactNode;
  /** Given, the number on the right can be typed in instead of only dragged. */
  edit?: RowEdit;
  children: ReactNode;
}) {
  return (
    <div
      className="flex min-h-[4.25rem] min-w-0 flex-col justify-between rounded-xl border border-line bg-surface px-2 pb-3 pt-1.5"
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      {/* Pushed into the two top corners, out of the way of the track below. */}
      <div className="flex items-center justify-between gap-2 leading-tight">
        <span className="flex min-w-0 items-center gap-1.5">
          {lead}
          <span className="truncate text-badge-sm font-medium text-muted">
            {label}
          </span>
        </span>
        {edit ? (
          <ValueInput text={value} edit={edit} />
        ) : (
          <span className="shrink-0 text-badge-sm font-bold tabular-nums text-fg">
            {value}
          </span>
        )}
      </div>
      <div className="px-0.5">{children}</div>
    </div>
  );
}

/** Slider cards two to a row; an odd one out at the end takes the full width. */
function Cards({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 [&>*:last-child:nth-child(odd)]:col-span-2">
      {children}
    </div>
  );
}

/**
 * A slider with a minus and a plus either side, each nudging it by one step of whatever the row shows. The
 * sliders themselves are hard to land on an exact number with a thumb, and the buttons give that back.
 */
function Stepped({
  value,
  min,
  max,
  step,
  onChange,
  children,
}: {
  value: number;
  min: number;
  max: number;
  /** One tap's worth: the amount that moves the number shown on the row by one. */
  step: number;
  onChange: (v: number) => void;
  children: ReactNode;
}) {
  // Added up in whole steps and rounded, so a long press never drifts off the step by a fraction.
  const go = (dir: 1 | -1) => {
    const next = Math.min(max, Math.max(min, value + dir * step));
    onChange(Number(next.toFixed(6)));
  };
  // Light and round, so the track keeps the weight of the row and the two buttons read as helpers beside it.
  const tile =
    "grid h-6.5 w-6.5 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface text-badge-sm text-muted transition-colors hover:border-brand/40 hover:bg-brand/10 hover:text-brand-text active:bg-brand/20 disabled:cursor-default disabled:border-line disabled:bg-transparent disabled:text-muted disabled:opacity-35";
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <button
        type="button"
        onClick={() => go(-1)}
        disabled={value <= min + 1e-6}
        aria-label="Less"
        className={tile}
      >
        <MinusOutlined />
      </button>
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        onClick={() => go(1)}
        disabled={value >= max - 1e-6}
        aria-label="More"
        className={tile}
      >
        <PlusOutlined />
      </button>
    </div>
  );
}

/** A slider with its smallest and largest value written at the two ends. */
function Scale({
  lo,
  hi,
  lead,
  children,
}: {
  lo?: string;
  hi: string;
  /** Something that goes before the slider (the mute button). */
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-1">
      {lead}
      {lo && (
        <span className="w-9 shrink-0 text-hint tabular-nums text-muted">
          {lo}
        </span>
      )}
      <div className="min-w-0 flex-1">{children}</div>
      <span className="w-9 shrink-0 text-right text-hint tabular-nums text-muted">
        {hi}
      </span>
    </div>
  );
}

/** Slider position (0 to 1) and speed, on a curve where each step feels the same size (0.25x ... 4x). */
const toPos = (speed: number) =>
  Math.log(speed / MIN_SPEED) / Math.log(MAX_SPEED / MIN_SPEED);
const fromPos = (pos: number) =>
  Math.min(
    MAX_SPEED,
    Math.max(
      MIN_SPEED,
      Math.round(MIN_SPEED * (MAX_SPEED / MIN_SPEED) ** pos * 20) / 20,
    ),
  );

export function SpeedPanel({
  clip,
  onChange,
  onClose,
}: {
  clip: Clip;
  onChange: (speed: number) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(clipSpeed(clip));
  const set = (v: number) => {
    setValue(v);
    if (Math.abs(v - clipSpeed(clip)) > 0.001) onChange(v);
  };
  return (
    <Panel
      title="Speed"

      icon={<DashboardOutlined />}
      subtitle="Slower or faster playback"
      value={`${+value.toFixed(2)}×`}
      canReset={Math.abs(value - 1) > 0.001}
      onReset={() => set(1)}
      onClose={onClose}
    >
      <div className="grid grid-cols-4 gap-1.5">
        {SPEED_CHIPS.map((v) => (
          <Choice
            key={v}
            on={Math.abs(value - v) < 0.001}
            onClick={() => set(v)}
          >
            {v}×
          </Choice>
        ))}
      </div>
      <Scale lo="0.25×" hi="4×">
        <Stepped
          min={0}
          max={1}
          step={0.01}
          value={toPos(value)}
          onChange={(p) => setValue(fromPos(p))}
        >
          <Slider
            className="player-slider !my-1.5"
            min={0}
            max={1}
            step={0.005}
            value={toPos(value)}
            tooltip={{ open: false }}
            onChange={(p) => setValue(fromPos(p))}
            onChangeComplete={(p) => set(fromPos(p))}
            aria-label="Speed"
          />
        </Stepped>
      </Scale>
    </Panel>
  );
}

export function VolumePanel({
  clip,
  onChange,
  onClose,
}: {
  clip: Clip;
  onChange: (volume: number) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(clip.volume);
  // What the volume was before it was muted, so unmuting puts it back.
  const [before, setBefore] = useState(clip.volume > 0 ? clip.volume : 1);
  const set = (v: number) => {
    setValue(v);
    if (v > 0) setBefore(v);
    if (Math.abs(v - clip.volume) > 0.001) onChange(v);
  };
  return (
    <Panel
      title="Volume"

      icon={<SoundOutlined />}
      subtitle="Make this clip louder or quieter"
      value={value === 0 ? "Muted" : `${Math.round(value * 100)}%`}
      canReset={Math.abs(value - 1) > 0.001}
      onReset={() => set(1)}
      onClose={onClose}
    >
      <Scale
        hi="200%"
        lead={
          <button
            type="button"
            onClick={() => set(value === 0 ? before : 0)}
            aria-label={value === 0 ? "Unmute" : "Mute"}
            aria-pressed={value === 0}
            className={`grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border text-tool-icon ${
              value === 0
                ? "border-brand bg-brand/15 text-brand-text"
                : "border-line bg-surface text-fg"
            }`}
          >
            {value === 0 ? <AudioMutedOutlined /> : <SoundOutlined />}
          </button>
        }
      >
        <Stepped
          min={0}
          max={MAX_VOLUME}
          step={0.01}
          value={value}
          onChange={(v) => setValue(v)}
        >
          <Slider
            className="player-slider !my-1.5"
            min={0}
            max={MAX_VOLUME}
            step={0.01}
            value={value}
            tooltip={{ open: false }}
            onChange={(v) => setValue(v)}
            onChangeComplete={(v) => set(v)}
            aria-label="Volume"
          />
        </Stepped>
      </Scale>
    </Panel>
  );
}

const PHOTO_CHIPS = [3, 5, 10, 15, 30, MAX_PHOTO_SECONDS];
const MIN_PHOTO_SECONDS = 0.5;

/** How long a photo stays on screen. */
export function DurationPanel({
  clip,
  toMusic,
  onChange,
  onClose,
}: {
  clip: Clip;
  /** The length that makes the video end with the music (missing = there is no music). */
  toMusic?: number;
  onChange: (seconds: number) => void;
  onClose: () => void;
}) {
  const [seconds, setSeconds] = useState(clip.end - clip.start);
  const set = (v: number) => {
    const next = Math.min(MAX_PHOTO_SECONDS, Math.max(MIN_PHOTO_SECONDS, v));
    setSeconds(next);
    onChange(+next.toFixed(3));
  };
  const fits =
    toMusic !== undefined &&
    toMusic >= MIN_PHOTO_SECONDS &&
    toMusic <= MAX_PHOTO_SECONDS;
  return (
    <Panel
      title="Duration"
      icon={<FieldTimeOutlined />}
      subtitle="How long the photo shows"
      value={`${seconds.toFixed(1)}s`}
      canReset={Math.abs(seconds - PHOTO_SECONDS) > 0.01}
      onReset={() => set(PHOTO_SECONDS)}
      onClose={onClose}
    >
      <div className="grid grid-cols-6 gap-1.5">
        {PHOTO_CHIPS.map((v) => (
          <Choice
            key={v}
            on={Math.abs(seconds - v) < 0.01}
            onClick={() => set(v)}
          >
            {v}s
          </Choice>
        ))}
      </div>
      <Row
        label="Length"
        value={`${seconds.toFixed(1)}s`}
        edit={{
          value: seconds,
          min: MIN_PHOTO_SECONDS,
          max: MAX_PHOTO_SECONDS,
          scale: 1,
          decimals: 1,
          onChange: (v) => setSeconds(v),
        }}
      >
        <Stepped
          min={MIN_PHOTO_SECONDS}
          max={MAX_PHOTO_SECONDS}
          step={0.1}
          value={seconds}
          onChange={(v) => setSeconds(v)}
        >
          <Slider
            className="player-slider !my-1.5"
            min={MIN_PHOTO_SECONDS}
            max={MAX_PHOTO_SECONDS}
            step={0.5}
            value={seconds}
            tooltip={{ open: false }}
            onChange={(v) => setSeconds(v)}
            onChangeComplete={set}
            aria-label="Photo length"
          />
        </Stepped>
      </Row>
      {toMusic !== undefined && (
        <button
          type="button"
          onClick={() => set(toMusic)}
          disabled={!fits}
          className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand bg-brand/15 text-button-sm font-bold text-brand-text disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CustomerServiceOutlined />
          Match the music
        </button>
      )}
    </Panel>
  );
}

/** Fade in and fade out of a clip: the picture goes from and to black, and the sound rises and falls with it. */
export function FadePanel({
  clip,
  onChange,
  onClose,
}: {
  clip: Clip;
  onChange: (fade: { fadeIn: number; fadeOut: number }) => void;
  onClose: () => void;
}) {
  const max = Math.max(0.1, Math.min(3, clipLength(clip) / 2));
  const [fin, setFin] = useState(Math.min(clip.fadeIn, max));
  const [fout, setFout] = useState(Math.min(clip.fadeOut, max));
  const text = (v: number) => (v > 0 ? `${v.toFixed(1)}s` : "Off");
  const slider = (
    label: string,
    v: number,
    set: (n: number) => void,
    done: (n: number) => void,
  ) => (
    <Row
      label={label}
      value={text(v)}
      edit={{
        value: v,
        min: 0,
        max: max,
        scale: 1,
        decimals: 0,
        onChange: set,
      }}
    >
      <Stepped min={0} max={max} step={0.1} value={v} onChange={set}>
        <Slider
          className="player-slider !my-1.5"
          min={0}
          max={max}
          step={0.1}
          value={v}
          tooltip={{ open: false }}
          onChange={set}
          onChangeComplete={done}
          aria-label={label}
        />
      </Stepped>
    </Row>
  );
  return (
    <Panel
      title="Fade"
      icon={<LineChartOutlined />}
      subtitle="Ease picture and sound in and out"
      canReset={fin > 0 || fout > 0}
      onReset={() => {
        setFin(0);
        setFout(0);
        onChange({ fadeIn: 0, fadeOut: 0 });
      }}
      onClose={onClose}
    >
      <Cards>
        {slider("Fade in", fin, setFin, (n) =>
          onChange({ fadeIn: n, fadeOut: fout }),
        )}
        {slider("Fade out", fout, setFout, (n) =>
          onChange({ fadeIn: fin, fadeOut: n }),
        )}
      </Cards>
    </Panel>
  );
}

export function FilterPanel({
  clip,
  thumb,
  onLive,
  onChange,
  onClose,
}: {
  clip: Clip;
  /** A picture from this clip, so each look is shown on the real footage. */
  thumb?: string;
  /** Shows the look on the picture while a slider is still moving. */
  onLive: (filter: ClipFilter | undefined) => void;
  onChange: (filter: ClipFilter | undefined) => void;
  onClose: () => void;
}) {
  const [id, setId] = useState(clip.filter?.id ?? "none");
  const [strength, setStrength] = useState(clip.filter?.strength ?? 1);
  const make = (i: typeof id, k: number): ClipFilter | undefined =>
    i === "none" ? undefined : { id: i, strength: k };
  const pick = (i: typeof id, k: number) => {
    setId(i);
    setStrength(k);
    onChange(make(i, k));
  };
  return (
    <Panel
      title="Filter"

      icon={<BgColorsOutlined />}
      subtitle="Give the clip a colour look"
      value={
        id === "none" ? undefined : FILTERS.find((f) => f.id === id)?.label
      }
      canReset={id !== "none"}
      onReset={() => pick("none", 1)}
      onClose={onClose}
    >
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((f) => {
          const on = id === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => pick(f.id, strength)}
              aria-pressed={on}
              aria-label={f.label}
              className="flex w-14 shrink-0 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
            >
              <span
                className="relative block h-12 w-14 overflow-hidden rounded-lg border-2 bg-fg/5"
                style={{ borderColor: on ? "var(--brand)" : "transparent" }}
              >
                {thumb && (
                  <span
                    className="block h-full w-full bg-cover bg-center"
                    style={{
                      backgroundImage: `url(${thumb})`,
                      filter: cssFilter(f.params) || undefined,
                    }}
                  />
                )}
              </span>
              <span
                className={`text-card-meta ${on ? "font-bold text-brand-text" : "font-medium text-muted"}`}
              >
                {f.label}
              </span>
            </button>
          );
        })}
      </div>
      <Row
        label="Strength"
        value={`${Math.round(strength * 100)}%`}
        disabled={id === "none"}
        edit={{
          value: strength,
          min: 0,
          max: 1,
          scale: 100,
          decimals: 0,
          onChange: (v) => {
            setStrength(v);
            onLive(make(id, v));
          },
        }}
      >
        <Stepped
          min={0}
          max={1}
          step={0.01}
          value={strength}
          onChange={(v) => {
            setStrength(v);
            onLive(make(id, v));
          }}
        >
          <Slider
            className="player-slider !my-1.5"
            min={0}
            max={1}
            step={0.01}
            value={strength}
            disabled={id === "none"}
            tooltip={{ open: false }}
            onChange={(v) => {
              setStrength(v);
              onLive(make(id, v));
            }}
            onChangeComplete={(v) => onChange(make(id, v))}
            aria-label="Filter strength"
          />
        </Stepped>
      </Row>
    </Panel>
  );
}

/** A slider that starts in the middle and goes both ways; a small tick marks the middle. */
function Bipolar({
  value,
  onChange,
  onDone,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  onDone: (v: number) => void;
  label: string;
}) {
  return (
    // The tick marking the middle belongs over the track alone, not over the row with its two buttons.
    <Stepped min={-1} max={1} step={0.01} value={value} onChange={onChange}>
      <div className="relative">
        <span className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg/30" />
        <Slider
          className="player-slider !my-1.5"
          min={-1}
          max={1}
          step={0.01}
          value={value}
          styles={{ track: { display: "none" } }}
          tooltip={{ open: false }}
          onChange={onChange}
          onChangeComplete={onDone}
          aria-label={label}
        />
      </div>
    </Stepped>
  );
}

const ZERO_ADJUST: ClipAdjust = { brightness: 0, contrast: 0, saturation: 0 };

export function AdjustPanel({
  clip,
  onLive,
  onChange,
  onClose,
}: {
  clip: Clip;
  onLive: (adjust: ClipAdjust | undefined) => void;
  onChange: (adjust: ClipAdjust | undefined) => void;
  onClose: () => void;
}) {
  const [a, setA] = useState<ClipAdjust>(clip.adjust ?? ZERO_ADJUST);
  const flat = (v: ClipAdjust) =>
    v.brightness === 0 && v.contrast === 0 && v.saturation === 0
      ? undefined
      : v;
  const rows: Array<[keyof ClipAdjust, string]> = [
    ["brightness", "Brightness"],
    ["contrast", "Contrast"],
    ["saturation", "Color"],
  ];
  const signed = (v: number) => {
    const n = Math.round(v * 100);
    return n > 0 ? `+${n}` : `${n}`;
  };
  return (
    <Panel
      title="Adjust"

      icon={<SlidersOutlined />}
      subtitle="Brightness, contrast and colour"
      canReset={flat(a) !== undefined}
      onReset={() => {
        setA(ZERO_ADJUST);
        onLive(undefined);
        onChange(undefined);
      }}
      onClose={onClose}
    >
      <Cards>
        {rows.map(([key, label]) => (
          <Row
            key={key}
            label={label}
            value={signed(a[key])}
            edit={{
              value: a[key],
              min: -1,
              max: 1,
              scale: 100,
              decimals: 0,
              onChange: (v) => {
                const next = { ...a, [key]: v };
                setA(next);
                onLive(flat(next));
                onChange(flat(next));
              },
            }}
          >
            <Bipolar
              label={label}
              value={a[key]}
              onChange={(v) => {
                const next = { ...a, [key]: v };
                setA(next);
                onLive(flat(next));
              }}
              onDone={(v) => onChange(flat({ ...a, [key]: v }))}
            />
          </Row>
        ))}
      </Cards>
    </Panel>
  );
}

export function TransitionPanel({
  clip,
  onChange,
  onClose,
}: {
  clip: Clip;
  onChange: (t: ClipTransition | undefined) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState<string>(clip.transition?.type ?? "none");
  const [duration, setDuration] = useState(
    clip.transition?.duration ?? DEFAULT_TRANSITION,
  );
  const [ease, setEase] = useState<DissolveEase>(
    clip.transition?.ease ?? "linear",
  );
  const dissolve = type === "dissolve";
  const make = (
    t: string,
    d: number,
    e: DissolveEase,
  ): ClipTransition | undefined =>
    t === "none"
      ? undefined
      : {
          type: t as ClipTransition["type"],
          duration: d,
          ...(t === "dissolve" && e !== "linear" ? { ease: e } : {}),
        };
  const pick = (t: string, d: number, e = ease) => {
    setType(t);
    setDuration(d);
    onChange(make(t, d, e));
  };
  // A dissolve is an overlap of two clips, so it has its own usual length and a longer range.
  const choose = (t: string) => {
    if (t === "dissolve" && !dissolve) pick(t, DEFAULT_DISSOLVE);
    else if (t !== "dissolve" && dissolve)
      pick(t, Math.min(DEFAULT_TRANSITION, MAX_TRANSITION));
    else pick(t, duration);
  };
  return (
    <Panel
      title="Transition"
      icon={<SwapOutlined />}
      subtitle={
        dissolve
          ? "Blend into the next clip"
          : "How this clip joins the next one"
      }
      canReset={type !== "none"}
      onReset={() => pick("none", DEFAULT_TRANSITION, "linear")}
      onClose={onClose}
    >
      <div className="grid grid-cols-5 gap-1.5">
        {[{ id: "none", label: "None" }, ...TRANSITIONS].map((t) => (
          <Choice key={t.id} on={type === t.id} onClick={() => choose(t.id)}>
            {t.label}
          </Choice>
        ))}
      </div>
      <Row
        label={dissolve ? "Overlap" : "Length"}
        value={`${duration.toFixed(1)}s`}
        disabled={type === "none"}
        edit={{
          value: duration,
          min: dissolve ? MIN_DISSOLVE : MIN_TRANSITION,
          max: dissolve ? MAX_DISSOLVE : MAX_TRANSITION,
          scale: 1,
          decimals: 1,
          onChange: (v) => setDuration(v),
        }}
      >
        <Stepped
          min={dissolve ? MIN_DISSOLVE : MIN_TRANSITION}
          max={dissolve ? MAX_DISSOLVE : MAX_TRANSITION}
          step={0.1}
          value={duration}
          onChange={(v) => setDuration(v)}
        >
          <Slider
            className="player-slider !my-1.5"
            min={dissolve ? MIN_DISSOLVE : MIN_TRANSITION}
            max={dissolve ? MAX_DISSOLVE : MAX_TRANSITION}
            step={0.1}
            value={duration}
            disabled={type === "none"}
            tooltip={{ open: false }}
            onChange={(v) => setDuration(v)}
            onChangeComplete={(v) => onChange(make(type, v, ease))}
            aria-label={dissolve ? "Dissolve overlap" : "Transition length"}
          />
        </Stepped>
      </Row>
      {dissolve && (
        <div className="grid grid-cols-4 gap-1.5">
          {DISSOLVE_EASES.map((e) => (
            <Choice
              key={e.id}
              on={ease === e.id}
              onClick={() => {
                setEase(e.id);
                onChange(make(type, duration, e.id));
              }}
            >
              {e.label}
            </Choice>
          ))}
        </div>
      )}
    </Panel>
  );
}

/** A row of colour dots, plus a rainbow dot that opens the phone's own colour picker for any colour. */
function Swatches({
  value,
  onPick,
  lead,
  disabled,
  colors = TEXT_COLORS,
}: {
  value: string | null;
  onPick: (c: string) => void;
  /** The ready-made colours (the text colours when left out). */
  colors?: readonly string[];
  /** Something that goes first in the row (a "None" button). */
  lead?: ReactNode;
  disabled?: boolean;
}) {
  const custom = value !== null && !colors.includes(value);
  return (
    <div
      className="-mx-1 flex items-center gap-2.5 overflow-x-auto px-2 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      {lead}
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          disabled={disabled}
          onClick={() => onPick(c)}
          aria-label={`Colour ${c}`}
          aria-pressed={value === c}
          className="h-7 w-7 shrink-0 cursor-pointer rounded-full border p-0"
          style={{
            background: c,
            borderColor: "var(--line)",
            outline: value === c ? "2px solid var(--brand)" : "none",
            outlineOffset: 2,
          }}
        />
      ))}
      <label
        aria-label="Pick any colour"
        className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-full border"
        style={{
          background: custom
            ? (value as string)
            : "conic-gradient(hsl(0 90% 60%), hsl(60 90% 55%), hsl(120 70% 50%), hsl(180 80% 50%), hsl(240 85% 62%), hsl(300 80% 62%), hsl(360 90% 60%))",
          borderColor: "var(--line)",
          outline: custom ? "2px solid var(--brand)" : "none",
          outlineOffset: 2,
        }}
      >
        <input
          type="color"
          disabled={disabled}
          value={
            custom && /^#[0-9a-f]{6}$/i.test(value as string)
              ? (value as string)
              : "#ff8800"
          }
          onChange={(e) => onPick(e.target.value)}
          aria-label="Custom colour"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

/** Icon buttons joined into one bar (bold and italic; left, centre and right). */
function IconGroup({ children }: { children: ReactNode }) {
  return (
    <div className="flex divide-x divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {children}
    </div>
  );
}

/** One button of an `IconGroup`: on or off. */
function IconToggle({
  on,
  onClick,
  label,
  children,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className={`grid h-10 min-w-0 flex-1 cursor-pointer place-items-center border-0 text-tool-icon ${
        on ? "bg-brand/15 text-brand-text" : "bg-transparent text-fg"
      }`}
    >
      {children}
    </button>
  );
}

const SIZE_PRESETS: Array<[string, number]> = [
  ["Small", 0.05],
  ["Medium", DEFAULT_TEXT_SIZE],
  ["Large", 0.1],
  ["Huge", 0.15],
];

type TextTab =
  "look" | "font" | "size" | "color" | "stroke" | "shadow" | "box" | "style";
const TEXT_TABS: Array<{ id: TextTab; label: string }> = [
  { id: "look", label: "Look" },
  { id: "font", label: "Font" },
  { id: "size", label: "Size" },
  { id: "color", label: "Color" },
  { id: "stroke", label: "Stroke" },
  { id: "shadow", label: "Shadow" },
  { id: "box", label: "Box" },
  { id: "style", label: "Style" },
];

/** Edit text (words, font, size, colour, stroke, box, style) or the size of a sticker. Changes show at once; one undo step is saved when the panel closes. */
export function OverlayPanel({
  overlay,
  onLive,
  onCommit,
  onClose,
}: {
  overlay: Overlay;
  onLive: (patch: Partial<Overlay>) => void;
  onCommit: (patch: Partial<Overlay>) => void;
  onClose: () => void;
}) {
  const isText = overlay.kind === "text";
  const [tab, setTab] = useState<TextTab>("look");
  // The row of tabs slides, so the chosen one is brought into sight when it sits off the edge.
  const tabBar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabBar.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [tab]);
  const [draft, setDraft] = useState<Partial<Overlay>>({});
  const latest = useRef({ draft, onCommit });
  useEffect(() => {
    latest.current = { draft, onCommit };
  });
  // Closing the panel (Done, or selecting something else) saves what was changed, as one step.
  useEffect(
    () => () => {
      const { draft: d, onCommit: save } = latest.current;
      if (Object.keys(d).length > 0) save(d);
    },
    [],
  );
  const set = (patch: Partial<Overlay>) => {
    setDraft((d) => ({ ...d, ...patch }));
    onLive(patch);
  };
  const cur = { ...overlay, ...draft };
  const look = textLook(cur);
  const defaultSize = isText ? DEFAULT_TEXT_SIZE : DEFAULT_STICKER_SIZE;
  const same = (a: unknown, b: unknown) => a === b || (a == null && b == null);
  const canReset = isText
    ? Math.abs(cur.size - defaultSize) > 0.0005 ||
      cur.color !== (TEXT_STYLE_RESET.color as string) ||
      cur.box ||
      !same(cur.font, undefined) ||
      !same(cur.bold, undefined) ||
      !same(cur.italic, undefined) ||
      !same(cur.align, undefined) ||
      !same(cur.opacity, undefined) ||
      !same(cur.strokeColor, undefined) ||
      !same(cur.strokeWidth, undefined) ||
      !same(cur.boxColor, undefined) ||
      !same(cur.boxOpacity, undefined) ||
      !same(cur.shadow, undefined)
    : Math.abs(cur.size - defaultSize) > 0.0005 ||
      !same(cur.opacity, undefined);
  const grow = (el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  };
  const sizeRow = (
    <Row
      label="Size"
      value={`${Math.round(cur.size * 100)}`}
      edit={{
        value: cur.size,
        min: isText ? 0.03 : 0.06,
        max: MAX_TEXT_SIZE,
        scale: 100,
        decimals: 0,
        onChange: (v) => set({ size: v }),
      }}
    >
      <Stepped
        min={isText ? 0.03 : 0.06}
        max={MAX_TEXT_SIZE}
        step={0.01}
        value={cur.size}
        onChange={(v) => set({ size: v })}
      >
        <Slider
          className="player-slider !my-1.5"
          min={isText ? 0.03 : 0.06}
          max={MAX_TEXT_SIZE}
          step={0.005}
          value={cur.size}
          tooltip={{ open: false }}
          onChange={(v) => set({ size: v })}
          aria-label="Size"
        />
      </Stepped>
    </Row>
  );
  const opacityRow = (
    <Row
      label="Opacity"
      value={`${Math.round(look.opacity * 100)}%`}
      edit={{
        value: look.opacity,
        min: 0.1,
        max: 1,
        scale: 100,
        decimals: 0,
        onChange: (v) => set({ opacity: v >= 0.995 ? undefined : v }),
      }}
    >
      <Stepped
        min={0.1}
        max={1}
        step={0.01}
        value={look.opacity}
        onChange={(v) => set({ opacity: v >= 0.995 ? undefined : v })}
      >
        <Slider
          className="player-slider !my-1.5"
          min={0.1}
          max={1}
          step={0.01}
          value={look.opacity}
          tooltip={{ open: false }}
          onChange={(v) => set({ opacity: v >= 0.995 ? undefined : v })}
          aria-label="Opacity"
        />
      </Stepped>
    </Row>
  );
  return (
    <Panel
      title={isText ? "Text" : "Sticker"}
      icon={isText ? <FontSizeOutlined /> : <SmileOutlined />}
      subtitle={
        isText ? "Words on top of the video" : "A picture on top of the video"
      }
      canReset={canReset}
      onReset={() =>
        set(
          isText
            ? TEXT_STYLE_RESET
            : { size: DEFAULT_STICKER_SIZE, opacity: undefined },
        )
      }
      onClose={onClose}
    >
      {!isText && (
        <Cards>
          {sizeRow}
          {opacityRow}
        </Cards>
      )}
      {isText && (
        <>
          <textarea
            value={cur.text}
            onChange={(e) => {
              set({ text: e.target.value });
              grow(e.target);
            }}
            ref={(el) => {
              if (el) grow(el);
            }}
            rows={1}
            maxLength={120}
            // Left unfocused on purpose: opening the panel must not throw the phone's keyboard up over the
            // picture and the tabs. The user taps the box when they want to type.
            placeholder="Type here"
            aria-label="Text"
            className="max-h-24 w-full resize-none rounded-lg border border-line bg-surface px-3 py-2 text-ui text-fg outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
          />
          {/* Each tab is only as wide as its word, and the row slides: eight equal boxes crowded the long ones. */}
          <div
            ref={tabBar}
            role="tablist"
            className="-mx-0.5 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {TEXT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                // Every tab keeps a border, see-through when it is not the chosen one, so picking one never
                // shifts the row by a pixel.
                className={`h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-xl border px-3.5 text-button-sm font-bold transition-colors ${
                  tab === t.id
                    ? "border-brand/35 bg-brand/10 text-brand-text"
                    : "border-transparent bg-transparent text-muted hover:bg-fg/5 hover:text-fg"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex min-h-[5.75rem] flex-col gap-2.5">
            {tab === "look" && (
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {TEXT_PRESETS.map((pr) => {
                  const v = textLook({ ...overlay, ...pr.patch } as Overlay);
                  const sample = { ...overlay, ...pr.patch } as Overlay;
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => set(pr.patch)}
                      aria-label={`Look ${pr.label}`}
                      className="flex w-16 shrink-0 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
                    >
                      <span className="grid h-12 w-16 place-items-center overflow-hidden rounded-lg border border-line bg-sample-stage">
                        <span
                          className="text-body leading-none"
                          style={{
                            fontFamily: v.family,
                            fontWeight: v.weight,
                            fontStyle: v.italic ? "italic" : "normal",
                            color: sample.color,
                            ...(sample.box
                              ? {
                                  background: `color-mix(in srgb, ${v.boxColor} ${v.boxOpacity * 100}%, transparent)`,
                                  padding: "0.1em 0.3em",
                                  borderRadius: "0.25em",
                                }
                              : {}),
                            ...(v.strokeWidth > 0
                              ? {
                                  WebkitTextStroke: `${v.strokeWidth * 0.6}em ${v.strokeColor}`,
                                  paintOrder: "stroke fill",
                                }
                              : {}),
                          }}
                        >
                          Aa
                        </span>
                      </span>
                      <span className="text-card-meta font-medium text-muted">
                        {pr.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {tab === "font" && (
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {TEXT_FONTS.map((f) => {
                  const on = look.family === f.family;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => set({ font: f.id })}
                      aria-pressed={on}
                      aria-label={`Font ${f.label}`}
                      className="flex w-16 shrink-0 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
                    >
                      <span
                        className={`grid h-12 w-16 place-items-center rounded-lg border-2 text-heading-lg ${
                          on
                            ? "border-brand bg-brand/10 text-brand-text"
                            : "border-line bg-surface text-fg"
                        }`}
                        style={{ fontFamily: f.family, fontWeight: 700 }}
                      >
                        Aa
                      </span>
                      <span
                        className={`text-card-meta ${on ? "font-bold text-brand-text" : "font-medium text-muted"}`}
                      >
                        {f.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {tab === "size" && (
              <>
                <div className="grid grid-cols-4 gap-1.5">
                  {SIZE_PRESETS.map(([label, v]) => (
                    <Choice
                      key={label}
                      on={Math.abs(cur.size - v) < 0.004}
                      onClick={() => set({ size: v })}
                    >
                      {label}
                    </Choice>
                  ))}
                </div>
                {sizeRow}
              </>
            )}
            {tab === "color" && (
              <>
                <Swatches value={cur.color} onPick={(c) => set({ color: c })} />
                {opacityRow}
              </>
            )}
            {tab === "stroke" && (
              <>
                <Swatches
                  value={
                    look.strokeWidth > 0 ? (cur.strokeColor ?? null) : null
                  }
                  lead={
                    <Choice
                      on={look.strokeWidth === 0}
                      onClick={() => set({ strokeWidth: 0 })}
                    >
                      None
                    </Choice>
                  }
                  onPick={(c) =>
                    set({
                      strokeColor: c,
                      strokeWidth:
                        look.strokeWidth > 0
                          ? look.strokeWidth
                          : DEFAULT_STROKE_WIDTH,
                    })
                  }
                />
                <Row
                  label="Width"
                  disabled={look.strokeWidth === 0}
                  value={
                    look.strokeWidth === 0
                      ? "Off"
                      : `${Math.round(look.strokeWidth * 100)}`
                  }
                  edit={{
                    value: look.strokeWidth,
                    min: 0,
                    max: MAX_STROKE_WIDTH,
                    scale: 100,
                    decimals: 0,
                    onChange: (v) => set({ strokeWidth: v }),
                  }}
                >
                  <Stepped
                    min={0}
                    max={MAX_STROKE_WIDTH}
                    step={0.01}
                    value={look.strokeWidth}
                    onChange={(v) => set({ strokeWidth: v })}
                  >
                    <Slider
                      className="player-slider !my-1.5"
                      min={0}
                      max={MAX_STROKE_WIDTH}
                      step={0.01}
                      value={look.strokeWidth}
                      tooltip={{ open: false }}
                      onChange={(v) => set({ strokeWidth: v })}
                      aria-label="Stroke width"
                    />
                  </Stepped>
                </Row>
              </>
            )}
            {tab === "shadow" && (
              <>
                <Swatches
                  value={cur.shadow ? cur.shadow.color : null}
                  lead={
                    <Choice
                      on={!cur.shadow}
                      onClick={() => set({ shadow: undefined })}
                    >
                      None
                    </Choice>
                  }
                  onPick={(c) =>
                    set({
                      shadow: { ...(cur.shadow ?? DEFAULT_SHADOW), color: c },
                    })
                  }
                />
                {(
                  [
                    ["Blur", "blur", 0, 0.4],
                    ["Across", "x", -0.3, 0.3],
                    ["Down", "y", -0.3, 0.3],
                  ] as const
                ).map(([label, key, min, max]) => (
                  <Row
                    key={key}
                    label={label}
                    disabled={!cur.shadow}
                    value={
                      cur.shadow
                        ? `${Math.round((cur.shadow[key] ?? 0) * 100)}`
                        : "Off"
                    }
                    edit={{
                      value: cur.shadow?.[key] ?? 0,
                      min: min,
                      max: max,
                      scale: 100,
                      decimals: 0,
                      onChange: (v) =>
                        set({
                          shadow: {
                            ...(cur.shadow ?? DEFAULT_SHADOW),
                            [key]: v,
                          },
                        }),
                    }}
                  >
                    <Stepped
                      min={min}
                      max={max}
                      step={0.01}
                      value={cur.shadow?.[key] ?? 0}
                      onChange={(v) =>
                        set({
                          shadow: {
                            ...(cur.shadow ?? DEFAULT_SHADOW),
                            [key]: v,
                          },
                        })
                      }
                    >
                      <Slider
                        className="player-slider !my-1.5"
                        min={min}
                        max={max}
                        step={0.01}
                        disabled={!cur.shadow}
                        value={cur.shadow?.[key] ?? 0}
                        tooltip={{ open: false }}
                        onChange={(v) =>
                          set({
                            shadow: {
                              ...(cur.shadow ?? DEFAULT_SHADOW),
                              [key]: v,
                            },
                          })
                        }
                        aria-label={`Shadow ${label.toLowerCase()}`}
                      />
                    </Stepped>
                  </Row>
                ))}
                <Row
                  label="Strength"
                  disabled={!cur.shadow}
                  value={
                    cur.shadow
                      ? `${Math.round(cur.shadow.opacity * 100)}%`
                      : "Off"
                  }
                  edit={{
                    value: cur.shadow?.opacity ?? 1,
                    min: 0.1,
                    max: 1,
                    scale: 100,
                    decimals: 0,
                    onChange: (v) =>
                      set({
                        shadow: {
                          ...(cur.shadow ?? DEFAULT_SHADOW),
                          opacity: v,
                        },
                      }),
                  }}
                >
                  <Stepped
                    min={0.1}
                    max={1}
                    step={0.01}
                    value={cur.shadow?.opacity ?? 1}
                    onChange={(v) =>
                      set({
                        shadow: {
                          ...(cur.shadow ?? DEFAULT_SHADOW),
                          opacity: v,
                        },
                      })
                    }
                  >
                    <Slider
                      className="player-slider !my-1.5"
                      min={0.1}
                      max={1}
                      step={0.01}
                      disabled={!cur.shadow}
                      value={cur.shadow?.opacity ?? 1}
                      tooltip={{ open: false }}
                      onChange={(v) =>
                        set({
                          shadow: {
                            ...(cur.shadow ?? DEFAULT_SHADOW),
                            opacity: v,
                          },
                        })
                      }
                      aria-label="Shadow strength"
                    />
                  </Stepped>
                </Row>
              </>
            )}
            {tab === "box" && (
              <>
                <Swatches
                  value={cur.box ? look.boxColor : null}
                  onPick={(c) => set({ box: true, boxColor: c })}
                  lead={
                    <Choice on={!cur.box} onClick={() => set({ box: false })}>
                      None
                    </Choice>
                  }
                />
                <Row
                  label="Opacity"
                  value={`${Math.round(look.boxOpacity * 100)}%`}
                  disabled={!cur.box}
                  edit={{
                    value: look.boxOpacity,
                    min: 0.1,
                    max: 1,
                    scale: 100,
                    decimals: 0,
                    onChange: (v) => set({ boxOpacity: v }),
                  }}
                >
                  <Stepped
                    min={0.1}
                    max={1}
                    step={0.01}
                    value={look.boxOpacity}
                    onChange={(v) => set({ boxOpacity: v })}
                  >
                    <Slider
                      className="player-slider !my-1.5"
                      min={0.1}
                      max={1}
                      step={0.01}
                      value={look.boxOpacity}
                      disabled={!cur.box}
                      tooltip={{ open: false }}
                      onChange={(v) => set({ boxOpacity: v })}
                      aria-label="Box opacity"
                    />
                  </Stepped>
                </Row>
              </>
            )}
            {tab === "style" && (
              <div className="grid grid-cols-[2fr_3fr] gap-4 px-1">
                <div className="flex flex-col gap-1.5">
                  <span className="text-hint text-muted">Style</span>
                  <IconGroup>
                    <IconToggle
                      on={look.weight === 700}
                      label="Bold"
                      onClick={() =>
                        set({ bold: look.weight === 700 ? false : undefined })
                      }
                    >
                      <BoldOutlined />
                    </IconToggle>
                    <IconToggle
                      on={look.italic}
                      label="Italic"
                      onClick={() =>
                        set({ italic: look.italic ? undefined : true })
                      }
                    >
                      <ItalicOutlined />
                    </IconToggle>
                  </IconGroup>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-hint text-muted">Alignment</span>
                  <IconGroup>
                    {(
                      [
                        ["left", "Align left", <AlignLeftOutlined key="l" />],
                        [
                          "center",
                          "Align centre",
                          <AlignCenterOutlined key="c" />,
                        ],
                        [
                          "right",
                          "Align right",
                          <AlignRightOutlined key="r" />,
                        ],
                      ] as const
                    ).map(([a, label, icon]) => (
                      <IconToggle
                        key={a}
                        on={look.align === a}
                        label={label}
                        onClick={() =>
                          set({ align: a === "center" ? undefined : a })
                        }
                      >
                        {icon}
                      </IconToggle>
                    ))}
                  </IconGroup>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}

/** The sticker choices; tapping one puts it on the picture at the playhead. */
export function StickerPicker({
  onPick,
  onClose,
}: {
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  return (
    <Panel
      title="Stickers"
      icon={<SmileOutlined />}
      subtitle="Tap one to add it"
      onClose={onClose}
    >
      <div
        className="-mx-1 grid grid-flow-col grid-rows-2 gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ gridAutoColumns: "2.75rem" }}
      >
        {STICKERS.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => onPick(e)}
            aria-label={`Add ${e}`}
            className="grid h-11 w-11 cursor-pointer place-items-center rounded-lg border border-line bg-surface p-0 text-heading-lg"
          >
            {e}
          </button>
        ))}
      </div>
    </Panel>
  );
}

/* ------------------------------ music and voice-overs ------------------------------ */

/** Volume and fades of one music or voice-over track. */
export function TrackPanel({
  track,
  onChange,
  onClose,
}: {
  track: AudioTrack;
  onChange: (patch: Pick<AudioTrack, "volume" | "fadeIn" | "fadeOut">) => void;
  onClose: () => void;
}) {
  const len = track.end - track.start;
  const max = Math.max(0.1, Math.min(5, len / 2));
  const [vol, setVol] = useState(track.volume);
  const [fin, setFin] = useState(Math.min(track.fadeIn, max));
  const [fout, setFout] = useState(Math.min(track.fadeOut, max));
  const text = (v: number) => (v > 0 ? `${v.toFixed(1)}s` : "Off");
  const save = (
    p: Partial<Pick<AudioTrack, "volume" | "fadeIn" | "fadeOut">>,
  ) => onChange({ volume: vol, fadeIn: fin, fadeOut: fout, ...p });
  const line = (
    label: string,
    value: string,
    hi: number,
    v: number,
    set: (n: number) => void,
    done: (n: number) => void,
    step: number,
  ) => (
    <Row
      label={label}
      value={value}
      edit={{ value: v, min: 0, max: hi, scale: 1, decimals: 0, onChange: set }}
    >
      <Stepped min={0} max={hi} step={step} value={v} onChange={set}>
        <Slider
          className="player-slider !my-1.5"
          min={0}
          max={hi}
          step={step}
          value={v}
          tooltip={{ open: false }}
          onChange={set}
          onChangeComplete={done}
          aria-label={label}
        />
      </Stepped>
    </Row>
  );
  return (
    <Panel
      title={track.voice ? "Voice-over" : "Music"}
      icon={track.voice ? <AudioOutlined /> : <CustomerServiceOutlined />}
      subtitle={track.voice ? "Your recorded voice" : "Sound under the video"}
      value={vol === 0 ? "Muted" : `${Math.round(vol * 100)}%`}
      canReset={Math.abs(vol - 1) > 0.001 || fin > 0 || fout > 0}
      onReset={() => {
        setVol(1);
        setFin(0);
        setFout(0);
        onChange({ volume: 1, fadeIn: 0, fadeOut: 0 });
      }}
      onClose={onClose}
    >
      <Cards>
        {line(
          "Volume",
          `${Math.round(vol * 100)}%`,
          MAX_VOLUME,
          vol,
          setVol,
          (n) => {
            setVol(n);
            save({ volume: n });
          },
          0.01,
        )}
        {line(
          "Fade in",
          text(fin),
          max,
          fin,
          setFin,
          (n) => save({ fadeIn: n }),
          0.1,
        )}
        {line(
          "Fade out",
          text(fout),
          max,
          fout,
          setFout,
          (n) => save({ fadeOut: n }),
          0.1,
        )}
      </Cards>
    </Panel>
  );
}

/** The two ways to add sound: a music file, or a recording of your own voice. */
export function AddAudioPanel({
  onMusic,
  onVoice,
  onClose,
}: {
  onMusic: () => void;
  onVoice: () => void;
  onClose: () => void;
}) {
  const card = (
    icon: ReactNode,
    title: string,
    hint: string,
    go: () => void,
  ) => (
    <button
      type="button"
      onClick={go}
      className="flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-line bg-surface px-3 pb-3 pt-3.5 text-center"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand/15 text-tool-icon text-brand-text">
        {icon}
      </span>
      <span className="text-button-sm font-bold">{title}</span>
      <span className="text-hint leading-tight text-muted">{hint}</span>
    </button>
  );
  return (
    <Panel
      title="Add audio"
      icon={<CustomerServiceOutlined />}
      subtitle="Music, a sound or your own voice"
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-2.5">
        {card(
          <CustomerServiceOutlined />,
          "Music",
          "Pick a song or sound from your files",
          onMusic,
        )}
        {card(
          <AudioOutlined />,
          "Voice-over",
          "Record your voice with the mic",
          onVoice,
        )}
      </div>
    </Panel>
  );
}

/** One button of the Cover panel: a filled main one, or an outlined one. */
function CoverButton({
  icon,
  label,
  onClick,
  disabled,
  main,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled: boolean;
  main?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-button-sm font-bold disabled:cursor-wait disabled:opacity-50 ${
        main
          ? "border-transparent text-brand-contrast"
          : "border-line bg-surface text-fg"
      }`}
      style={main ? { background: "var(--brand-grad)" } : undefined}
    >
      <span className="text-body leading-none">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

/**
 * The video's cover: the picture that stands for it on the project list. It is taken from the frame under the
 * playhead, exactly as the finished video shows it there, and can also be saved as a picture (for a thumbnail).
 */
export function CoverPanel({
  cover,
  time,
  busy,
  onUse,
  onSave,
  onPick,
  onRemove,
  onClose,
}: {
  cover?: Blob;
  /** Where the playhead is (seconds): the frame that "Use this frame" and "Save picture" take. */
  time: number;
  busy: boolean;
  onUse: () => void;
  onSave: () => void;
  /** A picture chosen from the gallery, to be the cover instead. */
  onPick: (file: File) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const url = useBlobUrl(cover);
  const gallery = useRef<HTMLInputElement>(null);
  return (
    <Panel
      title="Cover"

      icon={<PictureOutlined />}
      subtitle="The picture that stands for the video"
      value={formatTime(time)}
      canReset={!!cover}
      onReset={onRemove}
      onClose={onClose}
    >
      <div className="grid grid-cols-[5.5rem_1fr_1fr] grid-rows-2 gap-2">
        {/* A fixed box: the picture is cut to fill it, so a tall picture never stretches the panel. Tap = whole picture. */}
        <CoverThumb url={url} empty="Auto" className="row-span-2 min-h-0" />
        <div className="col-span-2 grid">
          <CoverButton
            icon={<CameraOutlined />}
            label="Use this frame"
            onClick={onUse}
            disabled={busy}
            main
          />
        </div>
        <CoverButton
          icon={<PictureOutlined />}
          label="From gallery"
          onClick={() => gallery.current?.click()}
          disabled={busy}
        />
        <CoverButton
          icon={<DownloadOutlined />}
          label="Save picture"
          onClick={onSave}
          disabled={busy}
        />
        <input
          ref={gallery}
          type="file"
          accept={IMAGE_ACCEPT_ATTR}
          className="hidden"
          aria-label="Choose a picture from your gallery for the cover"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPick(file);
          }}
        />
      </div>
      <div className="-mt-1 text-hint text-muted">
        Move the playhead to pick another frame.
      </div>
    </Panel>
  );
}

/** Cuts out the quiet stretches of a clip (pauses in a talking video), leaving the parts with sound. */
export function SilencePanel({
  clip,
  peaks,
  onAnalyze,
  onApply,
  onClose,
}: {
  clip: Clip;
  peaks?: Uint8Array;
  /** Makes the waveform when the file has none yet. */
  onAnalyze: () => Promise<Uint8Array | undefined>;
  onApply: (plan: SilencePlan) => void;
  onClose: () => void;
}) {
  const [level, setLevel] = useState<SilenceLevel>("normal");
  const known = !!peaks && peaks.length > 0;
  // "listening" while the sound is being read; "done" once it has been (with or without a result).
  const [state, setState] = useState<"listening" | "done">(
    known ? "done" : "listening",
  );
  useEffect(() => {
    if (known) return;
    let cancelled = false;
    onAnalyze().finally(() => {
      if (!cancelled) setState("done");
    });
    return () => {
      cancelled = true;
    };
    // Once per clip: the panel is keyed by the clip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const plan = known ? planSilences(peaks, clip.start, clip.end, level) : null;
  const can = !!plan && plan.removed >= 0.2;
  return (
    <Panel
      title="Cut silences"
      icon={<ScissorOutlined />}
      subtitle="Remove the quiet gaps"
      onClose={onClose}
    >
      <div className="grid grid-cols-3 gap-1.5">
        {SILENCE_LEVELS.map((l) => (
          <Choice key={l.id} on={level === l.id} onClick={() => setLevel(l.id)}>
            {l.label}
          </Choice>
        ))}
      </div>
      <div className="text-hint text-muted">
        {state === "listening" && !known
          ? "Listening to the clip…"
          : !plan
            ? "This clip has no clear sound to work with."
            : can
              ? `Removes ${plan.removed.toFixed(1)} s of quiet in ${plan.gaps} place${plan.gaps === 1 ? "" : "s"} and splits the clip into ${plan.keep.length} parts.`
              : "No pauses long enough to cut. Try Tight."}
      </div>
      <button
        type="button"
        disabled={!can}
        onClick={() => plan && onApply(plan)}
        className="h-11 w-full cursor-pointer rounded-xl border-0 text-button font-bold text-brand-contrast disabled:cursor-not-allowed disabled:opacity-45"
        style={{ background: "var(--brand-grad)" }}
      >
        Cut silences
      </button>
    </Panel>
  );
}

/** The tallest bar in the ramp pictures, so every picture is drawn to the same scale. */
const RAMP_TOP = Math.max(...RAMPS.flatMap((r) => r.speeds));

/** Speed ramps: cuts the clip into five parts at different speeds (slow-mo moments, bursts, build-ups). */
export function RampPanel({
  clip,
  onPick,
  onClose,
}: {
  clip: Clip;
  onPick: (ramp: Ramp) => void;
  onClose: () => void;
}) {
  const ok = canRamp(clip);
  return (
    <Panel
      title="Speed ramp"
      icon={<ThunderboltOutlined />}
      subtitle="Speed changes inside one clip"
      onClose={onClose}
    >
      <div className="grid grid-cols-4 gap-2">
        {RAMPS.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={!ok}
            onClick={() => onPick(r)}
            aria-label={`${r.label}: ${r.note}`}
            className="flex min-w-0 cursor-pointer flex-col items-stretch gap-2 rounded-xl border border-line bg-surface px-2 pb-2 pt-2.5 active:border-brand active:bg-brand/10 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span className="flex h-10 items-end justify-center gap-1 border-b border-line">
              {r.speeds.map((m, i) => (
                <span
                  key={i}
                  className="w-full max-w-2 rounded-t-sm bg-brand"
                  style={{ height: `${Math.round((m / RAMP_TOP) * 100)}%` }}
                />
              ))}
            </span>
            <span className="truncate text-center text-card-meta font-semibold text-fg">
              {r.label}
            </span>
          </button>
        ))}
      </div>
      <div className="-mt-1 text-hint text-muted">
        {ok
          ? "Splits the clip into 5 parts at different speeds. Taller bar = faster."
          : "This clip is too short to ramp. Pick a clip of at least 1.5 seconds."}
      </div>
    </Panel>
  );
}

/** Subtitles: automatic captions from the speech, an .srt file brought in, or the video's texts saved as an .srt file. */
/** Where the Subtitles panel remembers the quality chosen last. */
const LAST_MODEL_KEY = "kinistudio-captions-model";

export function SubtitlesPanel({
  count,
  auto,
  onAuto,
  onCancelAuto,
  onPrepare,
  onImport,
  onExport,
  onClose,
}: {
  /** How many texts the video has (what "Save .srt" would write). */
  count: number;
  /** Set while captions are being made: what is happening and how far along it is (0 to 1). */
  auto: { message: string; fraction: number } | null;
  onAuto: (options: CaptionOptions) => void;
  onCancelAuto: () => void;
  /** Loads the chosen model ahead of time (only when it is already downloaded), so making captions starts at once. */
  onPrepare: (model: CaptionModel) => void;
  onImport: (file: File) => void;
  onExport: () => void;
  onClose: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  // The quality used last time comes back (it is the model that is on the phone).
  const [model, setModel] = useState<CaptionModel>(() => {
    try {
      const saved = localStorage.getItem(LAST_MODEL_KEY);
      return CAPTION_MODELS.find((m) => m.id === saved)?.id ?? "fast";
    } catch {
      return "fast";
    }
  });
  const [language, setLanguage] = useState("auto");
  const [device, setDevice] = useState<CaptionDevice>("wasm");
  useEffect(() => {
    let live = true;
    void captionDevice().then((d) => live && setDevice(d));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    // A moment after the choice settles, so tapping through the qualities doesn't load each one.
    const t = setTimeout(() => onPrepare(model), 600);
    return () => clearTimeout(t);
  }, [model, onPrepare]);
  const info = CAPTION_MODELS.find((m) => m.id === model);
  // The graphics chip uses other (larger) model files than the processor.
  const size = device === "webgpu" ? info?.gpuSize : info?.size;
  // Best on a small-memory phone, run on the processor, is where the browser can run out of memory and reload.
  const heavy = model === "best" && device !== "webgpu" && tightOnMemory();
  return (
    <Panel
      title="Subtitles"
      icon={<MessageOutlined />}
      subtitle="Add subtitles to your video"
      onClose={() => {
        if (auto) onCancelAuto();
        onClose();
      }}
    >
      {auto ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-small font-medium">
            <span className="min-w-0 flex-1 truncate">{auto.message}</span>
            <span className="tabular-nums text-muted">
              {Math.round(auto.fraction * 100)}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-fg/10">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.round(auto.fraction * 100)}%`,
                background: "var(--brand-grad)",
              }}
            />
          </div>
          <button
            type="button"
            onClick={onCancelAuto}
            className="h-10 w-full cursor-pointer rounded-xl border border-line bg-surface text-button-sm font-semibold text-fg"
          >
            Cancel
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field icon={<GlobalOutlined />} label="Language">
              <span className="relative block">
                <select
                  value={language}
                  onChange={(e) => {
                    setLanguage(e.target.value);
                    // Only the Best model writes these in their own script.
                    if (NEEDS_BEST.has(e.target.value)) setModel("best");
                  }}
                  aria-label="Language of the speech"
                  className="h-10 w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-line bg-surface pl-3 pr-8 text-small text-fg"
                >
                  {CAPTION_LANGUAGES.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                <DownOutlined className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-hint text-muted" />
              </span>
            </Field>
            <Field icon={<StarOutlined />} label="Quality">
              <div className="grid grid-cols-3 gap-1">
                {CAPTION_MODELS.map((m) => (
                  <Choice
                    key={m.id}
                    on={model === m.id}
                    onClick={() => setModel(m.id)}
                  >
                    {m.label}
                  </Choice>
                ))}
              </div>
            </Field>
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.setItem(LAST_MODEL_KEY, model);
              } catch {
                /* private mode: nothing is remembered */
              }
              onAuto({ model, language });
            }}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand bg-brand/15 text-button font-bold text-brand-text"
          >
            <AudioOutlined />
            Make captions from speech
          </button>
          {heavy && (
            <Note>
              This phone may not have the memory for Best on its processor: the
              page can reload part-way. Make captions for a short piece at a
              time (split a long video first), close other apps and tabs, or do
              it on a computer.
            </Note>
          )}
          <Note>
            {NEEDS_BEST.has(language) && model !== "best"
              ? `Fast and Better write ${language.charAt(0).toUpperCase() + language.slice(1)} in English. Choose Best for ${language.charAt(0).toUpperCase() + language.slice(1)} captions.`
              : model === "best"
                ? device === "webgpu"
                  ? `Done on your phone. The first time it downloads a speech model (${size}), then it works offline. Best is slower than Fast and Better, and it is the heaviest: on a phone, a few minutes of video at a time is safest.`
                  : `Done on your phone. The first time it downloads a speech model (${size}), then it works offline. Best is slow and heavy: on a phone, a few minutes for each minute of video, and a few minutes of video at a time is safest.`
                : `Done on your phone. The first time it downloads a speech model (${size}), then it works offline. For Hindi and other Indian languages choose Best.`}
          </Note>
          <div className="grid grid-cols-2 gap-2">
            <CoverButton
              icon={<UploadOutlined />}
              label="Import .srt"
              onClick={() => file.current?.click()}
              disabled={false}
            />
            <CoverButton
              icon={<DownloadOutlined />}
              label="Save .srt"
              onClick={onExport}
              disabled={count === 0}
            />
          </div>
        </>
      )}
      <input
        ref={file}
        type="file"
        accept=".srt,.vtt,text/plain"
        className="hidden"
        aria-label="Choose a subtitle file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onImport(f);
        }}
      />
    </Panel>
  );
}

/** Records your voice while the video plays, then puts it on the timeline where you started. */
export function VoicePanel({
  startAt,
  playing,
  onPlayFrom,
  onPause,
  onRecorded,
  onClose,
}: {
  /** Where on the timeline (seconds) the recording begins. */
  startAt: number;
  /** The video is playing (the recording stops with it). */
  playing: boolean;
  onPlayFrom: (from: number) => void;
  onPause: () => void;
  onRecorded: (file: File, at: number) => Promise<void>;
  onClose: () => void;
}) {
  const [state, setState] = useState<"idle" | "recording" | "saving">("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const job = useRef<{
    mr: MediaRecorder;
    stream: MediaStream;
    discard: boolean;
    sawPlaying: boolean;
  } | null>(null);

  const stop = () => {
    const j = job.current;
    if (j && j.mr.state === "recording") j.mr.stop();
    onPause();
  };

  const start = async () => {
    setError(null);
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("This browser can't record sound.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      setError(
        "The microphone is blocked. Allow it for this site in the browser settings, then try again.",
      );
      return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
      (m) => MediaRecorder.isTypeSupported(m),
    );
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    const at = startAt;
    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const j = job.current;
      if (!j || j.discard || chunks.length === 0) {
        setState("idle");
        return;
      }
      const type = mr.mimeType || mime || "audio/webm";
      const file = new File(
        [new Blob(chunks, { type })],
        `Voice-over.${type.includes("mp4") ? "m4a" : "webm"}`,
        { type },
      );
      setState("saving");
      void onRecorded(file, at).finally(() => setState("idle"));
    };
    job.current = { mr, stream, discard: false, sawPlaying: false };
    mr.start(250);
    setSeconds(0);
    setState("recording");
    onPlayFrom(at);
  };

  // The clock, and stopping together with the video (it reached its end, or something paused it).
  useEffect(() => {
    if (state !== "recording") return;
    const t0 = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - t0) / 1000), 200);
    return () => clearInterval(timer);
  }, [state]);
  useEffect(() => {
    const j = job.current;
    if (state !== "recording" || !j) return;
    if (playing) j.sawPlaying = true;
    else if (j.sawPlaying && j.mr.state === "recording") j.mr.stop();
  }, [playing, state]);
  // Leaving the panel while recording throws the recording away and frees the microphone.
  useEffect(
    () => () => {
      const j = job.current;
      if (!j) return;
      j.discard = true;
      if (j.mr.state === "recording") j.mr.stop();
      j.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const recording = state === "recording";
  return (
    <Panel
      title="Voice-over"
      icon={<AudioOutlined />}
      subtitle="Record your voice while the video plays"
      value={recording ? formatTime(seconds, true) : undefined}
      hint={recording ? undefined : `starts at ${formatTime(startAt, true)}`}
      onClose={() => {
        if (recording) stop();
        onClose();
      }}
    >
      <div className="flex items-center gap-3 px-1">
        <button
          type="button"
          onClick={recording ? stop : start}
          disabled={state === "saving"}
          aria-label={recording ? "Stop recording" : "Start recording"}
          className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-full border-0 text-tool-icon text-white disabled:opacity-50"
          style={{
            background: "var(--danger)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          {recording ? (
            <span className="h-4 w-4 rounded-sm bg-white" />
          ) : (
            <AudioOutlined />
          )}
        </button>
        <div className="min-w-0 flex-1 text-hint text-muted">
          {state === "saving"
            ? "Saving your recording…"
            : recording
              ? "Recording… the video plays while you talk. Tap the square to stop."
              : "The video plays while you record. Use headphones so the video's sound isn't picked up."}
        </div>
      </div>
      {error && <div className="px-1 text-hint text-danger">{error}</div>}
    </Panel>
  );
}

/* ------------------------------ motion (keyframes) ------------------------------ */

/**
 * How far outside the picture a text or sticker may sit: half a frame each way. A slide-in has to start right
 * outside the edge, not on it, or the words are already half read before they move.
 */
export const OFF_SCREEN = OFF_FRAME;

/** A ready-made movement. `rest` is where the text should be at rest; the preset works out the other end. */
interface MotionPreset {
  id: string;
  label: string;
  /** Gives the first keyframe and the last one, from the resting values. */
  make: (rest: OverlayEnd) => { from: OverlayEnd; to: OverlayEnd };
}
/** A picture for each motion: which way it moves, or how it appears. */
const MOTION_ICONS: Record<string, ReactNode> = {
  "fade-in": <EyeOutlined />,
  pop: <ZoomInOutlined />,
  "from-left": <ArrowRightOutlined />,
  "from-right": <ArrowLeftOutlined />,
  "from-below": <ArrowUpOutlined />,
  "fade-out": <EyeInvisibleOutlined />,
  grow: <ExpandAltOutlined />,
  rise: <VerticalAlignTopOutlined />,
};

const PRESETS: MotionPreset[] = [
  {
    id: "fade-in",
    label: "Fade in",
    make: (r) => ({ from: { ...r, opacity: 0 }, to: r }),
  },
  {
    id: "pop",
    label: "Pop in",
    make: (r) => ({ from: { ...r, size: r.size * 0.25, opacity: 0 }, to: r }),
  },
  {
    id: "from-left",
    label: "From left",
    // Right outside the edge, not on it: the words are read as they arrive, not before they move. The picture
    // hides them until then, so they need no fade.
    make: (r) => ({ from: { ...r, x: -0.3 }, to: r }),
  },
  {
    id: "from-right",
    label: "From right",
    make: (r) => ({ from: { ...r, x: 1.3 }, to: r }),
  },
  {
    id: "from-below",
    label: "From below",
    make: (r) => ({ from: { ...r, y: 1.25 }, to: r }),
  },
  {
    id: "fade-out",
    label: "Fade out",
    make: (r) => ({ from: r, to: { ...r, opacity: 0 } }),
  },
  {
    id: "grow",
    label: "Grow",
    make: (r) => ({ from: r, to: { ...r, size: r.size * 1.6 } }),
  },
  {
    id: "rise",
    label: "Float up",
    make: (r) => ({ from: r, to: { ...r, y: clampPlace(r.y - 0.2) } }),
  },
];

/** How a text or sticker appears and disappears: a short animation at its start and at its end. */
/** A year typed into the counter: saved when the box is left (or Enter), so typing is not cut off half-way. */
function YearBox({
  label,
  value,
  onSet,
}: {
  label: string;
  value: number;
  onSet: (year: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  // Reset (and Undo) change the year from outside.
  if (seen !== value) {
    setSeen(value);
    setText(String(value));
  }
  const commit = () => {
    const year = Math.round(Number(text));
    if (!text || !Number.isFinite(year) || year < MIN_YEAR || year > MAX_YEAR)
      setText(String(value));
    else if (year !== value) onSet(year);
  };
  return (
    <Input
      prefix={<span className="text-hint text-muted">{label}</span>}
      value={text}
      inputMode="numeric"
      maxLength={4}
      aria-label={label}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onPressEnter={(e) => e.currentTarget.blur()}
    />
  );
}

const SHEET_COLORS = ["#000000", "#ffffff", "#ffd60a", "#ff453a", "#0a84ff"];

/** The year counter intro: which years, how fast they go by, and how it looks. */
export function CounterPanel({
  overlay,
  total,
  onCommit,
  onClose,
}: {
  overlay: Overlay;
  /** The length of the video: the counter is never longer. */
  total: number;
  onCommit: (patch: Partial<Overlay>) => void;
  onClose: () => void;
}) {
  const c = overlay.counter ?? { from: MIN_YEAR, to: MIN_YEAR };
  const frames = counterFrames(overlay);
  const font = overlay.font ?? "classic";
  /** New years or a new speed set the length again. */
  const retime = (counter: { from: number; to: number }, per: number) =>
    onCommit({
      counter,
      text: counterLabel(counter),
      duration: Math.min(counterSeconds(counter, per), total),
    });
  const year = new Date().getFullYear();
  const home = { from: year - 20, to: year };
  const speed = frames || DEFAULT_COUNTER_FRAMES;
  return (
    <Panel
      title="Year counter"
      icon={<FieldTimeOutlined />}
      subtitle="Play the video to see it"
      value={`${overlay.duration.toFixed(1)}s`}
      canReset={
        c.from !== home.from ||
        c.to !== home.to ||
        frames !== DEFAULT_COUNTER_FRAMES ||
        font !== "classic" ||
        overlay.color !== "#000000"
      }
      onReset={() =>
        onCommit({
          counter: home,
          text: counterLabel(home),
          duration: Math.min(
            counterSeconds(home, DEFAULT_COUNTER_FRAMES),
            total,
          ),
          font: undefined,
          color: "#000000",
        })
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <YearBox
            label="From"
            value={c.from}
            onSet={(from) => retime({ ...c, from }, speed)}
          />
          <YearBox
            label="To"
            value={c.to}
            onSet={(to) => retime({ ...c, to }, speed)}
          />
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {COUNTER_SPEEDS.map((s) => (
            <Choice
              key={s.frames}
              on={frames === s.frames}
              onClick={() => retime(c, s.frames)}
            >
              {s.label}
            </Choice>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {COUNTER_FONTS.map((f) => (
            <Choice
              key={f.id}
              on={font === f.id}
              onClick={() => onCommit({ font: f.id })}
            >
              {f.label}
            </Choice>
          ))}
        </div>
        <Swatches
          colors={SHEET_COLORS}
          value={overlay.color}
          onPick={(color) => onCommit({ color })}
        />
      </div>
    </Panel>
  );
}

export function AnimPanel({
  target,
  onCommit,
  onClose,
}: {
  /** A text, a sticker, or a video or picture on top. */
  target: Overlay | Pip;
  onCommit: (patch: Pick<Overlay, "animIn" | "animOut">) => void;
  onClose: () => void;
}) {
  const onTop = "fileId" in target;
  const isText = !onTop && target.kind === "text";
  // A video or picture on top has its own Fade tool, so fading is not offered twice.
  const choices = ANIMS.filter(
    (a) => (!a.text || isText) && !(onTop && a.id === "fade"),
  );
  const row = (
    title: string,
    value: OverlayAnim | undefined,
    key: "animIn" | "animOut",
  ) => (
    <div className="flex flex-col gap-1.5">
      <span className="text-hint text-muted">{title}</span>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Choice on={!value} onClick={() => onCommit({ [key]: undefined })}>
          None
        </Choice>
        {choices.map((a) => (
          <Choice
            key={a.id}
            on={value === a.id}
            onClick={() => onCommit({ [key]: a.id })}
          >
            {a.label}
          </Choice>
        ))}
      </div>
    </div>
  );
  return (
    <Panel
      title="Animate"

      icon={<PlayCircleOutlined />}
      subtitle="How it comes in and goes out"
      canReset={!!target.animIn || !!target.animOut}
      onReset={() => onCommit({ animIn: undefined, animOut: undefined })}
      onClose={onClose}
    >
      {row("Appears", target.animIn, "animIn")}
      {row("Disappears", target.animOut, "animOut")}
      <div className="-mt-1 text-hint text-muted">
        Play the video to see it. What you are editing stays fully visible while
        paused.
      </div>
    </Panel>
  );
}

/**
 * Moves a text or sticker over the time it shows: a first and a last keyframe, with smooth movement between
 * them. Quick presets set both; the sliders change where it ends up.
 */
export function MotionPanel({
  overlay,
  time,
  subtitle = "Move it across the picture",
  showOpacity = true,
  sizeRange,
  onLive,
  onCommit,
  onClose,
}: {
  overlay: Overlay;
  /** Where the playhead is (seconds of the video): "Add keyframe" is put there. */
  time: number;
  /** The words under the title; a video or picture on top says it differently. */
  subtitle?: string;
  /** A video or picture on top keeps its own see-through-ness, so its panel leaves that slider out. */
  showOpacity?: boolean;
  /** Smallest and largest size, when the usual text / sticker range does not fit. */
  sizeRange?: [number, number];
  onLive: (patch: Partial<Overlay>) => void;
  onCommit: (patch: Partial<Overlay>) => void;
  onClose: () => void;
}) {
  const isText = overlay.kind === "text";
  const [draft, setDraft] = useState<Partial<Overlay>>({});
  const latest = useRef({ draft, onCommit });
  useEffect(() => {
    latest.current = { draft, onCommit };
  });
  // Closing the panel saves what was changed, as one undo step.
  useEffect(
    () => () => {
      const { draft: d, onCommit: save } = latest.current;
      if (Object.keys(d).length > 0) save(d);
    },
    [],
  );
  const set = (patch: Partial<Overlay>) => {
    setDraft((d) => ({ ...d, ...patch }));
    onLive(patch);
  };
  const cur = { ...overlay, ...draft };
  const first: OverlayEnd = {
    x: cur.x,
    y: cur.y,
    size: cur.size,
    opacity: cur.opacity ?? 1,
  };
  const last = cur.to;
  const keys = cur.keys ?? [];
  // Which keyframe the four sliders change: the start, the end, or one of the ones in between.
  const [at, setAt] = useState<"start" | "end" | number>("end");
  const target: OverlayEnd | undefined =
    at === "start" ? first : at === "end" ? last : keys[at];
  const [preset, setPreset] = useState<string | null>(null);
  const range = sizeRange ?? [isText ? 0.03 : 0.06, MAX_TEXT_SIZE];
  const pick = (p: MotionPreset) => {
    // The look it has when it is at rest: the last keyframe if it already moves, else its own values.
    const rest = { ...(last ?? first) };
    const { from, to } = p.make(rest);
    setPreset(p.id);
    setAt("end");
    set({
      x: from.x,
      y: from.y,
      size: from.size,
      opacity: from.opacity >= 0.995 ? undefined : from.opacity,
      to,
      keys: undefined,
    });
  };
  const clear = () => {
    const rest = last ?? first;
    setPreset(null);
    set({
      x: rest.x,
      y: rest.y,
      size: rest.size,
      opacity: rest.opacity >= 0.995 ? undefined : rest.opacity,
      to: undefined,
      keys: undefined,
    });
    setAt("end");
  };
  // Changes the chosen keyframe.
  const end = (patch: Partial<OverlayEnd>) => {
    if (at === "start")
      set({
        ...patch,
        ...(patch.opacity !== undefined
          ? { opacity: patch.opacity >= 0.995 ? undefined : patch.opacity }
          : {}),
      });
    else if (at === "end") set({ to: { ...(last ?? first), ...patch } });
    else
      set({
        keys: keys.map((k, i) => (i === at ? { ...k, ...patch } : k)),
      });
  };
  // Adds a keyframe where the playhead is, holding the look it has there now (so nothing jumps), and selects it.
  const addKey = () => {
    const share = (time - cur.start) / Math.max(0.01, cur.duration);
    const p = Math.min(0.95, Math.max(0.05, share));
    const near = keys.findIndex((k) => Math.abs(k.at - p) < 0.04);
    if (near >= 0) {
      setAt(near);
      return;
    }
    const now = overlayAt(cur, cur.start + p * cur.duration, true);
    const key: OverlayKey = {
      at: p,
      x: now.x,
      y: now.y,
      size: now.size,
      opacity: now.opacity ?? 1,
    };
    const next = [...keys, key].sort((a, b) => a.at - b.at);
    set({ keys: next });
    setAt(next.indexOf(key));
  };
  const removeKey = () => {
    if (typeof at !== "number") return;
    const next = keys.filter((_, i) => i !== at);
    set({ keys: next.length ? next : undefined });
    setAt("end");
  };
  // The dots of the keyframe line, and where the playhead is on it.
  const dots: Array<{
    id: "start" | "end" | number;
    at: number;
    label: string;
  }> = [
    { id: "start", at: 0, label: "Start" },
    ...keys.map((k, i) => ({
      id: i,
      at: k.at,
      label: `Keyframe at ${Math.round(k.at * 100)} percent`,
    })),
    { id: "end", at: 1, label: "End" },
  ];
  const headShare = Math.min(
    1,
    Math.max(0, (time - cur.start) / Math.max(0.01, cur.duration)),
  );
  // A small slider card with its name and value above it, two to a row, so the panel stays short.
  const line = (
    label: string,
    value: string,
    min: number,
    max: number,
    v: number,
    on: (n: number) => void,
  ) => (
    <Row
      label={label}
      value={value}
      edit={{
        value: v,
        min: min,
        max: max,
        scale: 1,
        decimals: 0,
        onChange: on,
      }}
    >
      <Stepped min={min} max={max} step={0.01} value={v} onChange={on}>
        <Slider
          className="player-slider !my-1.5"
          min={min}
          max={max}
          step={0.005}
          value={v}
          tooltip={{ open: false }}
          onChange={on}
          aria-label={`Keyframe: ${label}`}
        />
      </Stepped>
    </Row>
  );
  const tile = (
    key: string,
    label: string,
    icon: ReactNode,
    on: boolean,
    onClick: () => void,
  ) => (
    <button
      key={key}
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className="flex min-w-14 shrink-0 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
    >
      <span
        className="grid h-11 w-14 place-items-center rounded-lg border-2 bg-soft text-heading"
        style={{
          borderColor: on ? "var(--brand)" : "transparent",
          color: on ? "var(--brand-text)" : "var(--fg)",
        }}
      >
        {icon}
      </span>
      <span
        className={`whitespace-nowrap text-card-meta ${on ? "font-bold text-brand-text" : "font-medium text-muted"}`}
      >
        {label}
      </span>
    </button>
  );
  return (
    <Panel
      title="Motion"
      icon={<DragOutlined />}
      subtitle={subtitle}
      value={
        last
          ? (PRESETS.find((p) => p.id === preset)?.label ?? "Custom")
          : undefined
      }
      canReset={!!last}
      onReset={clear}
      onClose={onClose}
    >
      <div className="-mx-1 flex items-start gap-3 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tile("none", "None", <StopOutlined />, !last, clear)}
        {PRESETS.map((p) =>
          tile(
            p.id,
            p.label,
            MOTION_ICONS[p.id],
            !!last && preset === p.id,
            () => pick(p),
          ),
        )}
      </div>
      {last && target && (
        <>
          <div className="flex items-center gap-2">
            {/* The overlay's time as a line: a dot for the start, each keyframe and the end (tap to pick). */}
            <div
              role="group"
              aria-label="Keyframes"
              className="relative h-9 min-w-0 flex-1 rounded-lg bg-soft"
            >
              <div className="absolute inset-x-3 inset-y-0">
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-line" />
                <span
                  aria-hidden="true"
                  title="Playhead"
                  className="absolute inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full bg-fg/40"
                  style={{ left: `${headShare * 100}%` }}
                />
                {dots.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-label={d.label}
                    aria-pressed={at === d.id}
                    onClick={() => setAt(d.id)}
                    className={`absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 p-0 ${
                      at === d.id
                        ? "border-brand bg-brand"
                        : "border-brand bg-surface"
                    }`}
                    style={{ left: `${d.at * 100}%` }}
                  />
                ))}
              </div>
            </div>
            <span className="w-14 shrink-0 text-center text-card-meta font-semibold text-brand-text">
              {at === "start"
                ? "Start"
                : at === "end"
                  ? "End"
                  : `${Math.round(keys[at].at * 100)}%`}
            </span>
            <button
              type="button"
              onClick={addKey}
              aria-label="Add keyframe at the playhead"
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-button-sm font-semibold text-fg"
            >
              <PlusOutlined />
              Keyframe
            </button>
            {typeof at === "number" && (
              <button
                type="button"
                onClick={removeKey}
                aria-label="Remove this keyframe"
                className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-line bg-surface text-body text-fg"
              >
                <DeleteOutlined />
              </button>
            )}
          </div>
          {/* How it arrives at the chosen keyframe. The start is where it sets off, so it has no curve. */}
          {at !== "start" && (
            <Field icon={<LineChartOutlined />} label="Curve">
              <div className="grid grid-cols-4 gap-1">
                {KEY_EASES.map((e) => (
                  <Choice
                    key={e.id}
                    on={(target.ease ?? "linear") === e.id}
                    onClick={() => end({ ease: e.id })}
                  >
                    {e.label}
                  </Choice>
                ))}
              </div>
            </Field>
          )}
          {/* The four sliders in a 2 x 2 grid of cards. */}
          <Cards>
            {line(
              "Left–right",
              `${Math.round(target.x * 100)}`,
              -OFF_SCREEN,
              1 + OFF_SCREEN,
              target.x,
              (n) => end({ x: n }),
            )}
            {line(
              "Up–down",
              `${Math.round(target.y * 100)}`,
              -OFF_SCREEN,
              1 + OFF_SCREEN,
              target.y,
              (n) => end({ y: n }),
            )}
            {line(
              "Size",
              `${Math.round(target.size * 100)}`,
              range[0],
              range[1] * 2,
              target.size,
              (n) => end({ size: n }),
            )}
            {showOpacity &&
              line(
                "Opacity",
                `${Math.round(target.opacity * 100)}%`,
                0,
                1,
                target.opacity,
                (n) => end({ opacity: n }),
              )}
          </Cards>
        </>
      )}
    </Panel>
  );
}

/* ------------------------------ video on top ------------------------------ */

/** Where a video on top sits, how big it is, how see-through, and its sound. */
export function PipPanel({
  pip,
  onLive,
  onCommit,
  onClose,
}: {
  pip: Pip;
  onLive: (patch: Partial<Pip>) => void;
  onCommit: (patch: Partial<Pip>) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Partial<Pip>>({});
  const latest = useRef({ draft, onCommit });
  useEffect(() => {
    latest.current = { draft, onCommit };
  });
  // Closing the panel saves what was changed, as one undo step.
  useEffect(
    () => () => {
      const { draft: d, onCommit: save } = latest.current;
      if (Object.keys(d).length > 0) save(d);
    },
    [],
  );
  const set = (patch: Partial<Pip>) => {
    setDraft((d) => ({ ...d, ...patch }));
    onLive(patch);
  };
  const cur = { ...pip, ...draft };
  const line = (
    label: string,
    value: string,
    min: number,
    max: number,
    v: number,
    on: (n: number) => void,
  ) => (
    <Row
      label={label}
      value={value}
      edit={{
        value: v,
        min: min,
        max: max,
        scale: 1,
        decimals: 0,
        onChange: on,
      }}
    >
      <Stepped min={min} max={max} step={0.01} value={v} onChange={on}>
        <Slider
          className="player-slider !my-1.5"
          min={min}
          max={max}
          step={0.005}
          value={v}
          tooltip={{ open: false }}
          onChange={on}
          aria-label={label}
        />
      </Stepped>
    </Row>
  );
  const image = pip.kind === "image";
  const home = {
    x: 0.74,
    y: 0.26,
    width: 0.4,
    opacity: 1,
    volume: image ? 0 : 1,
  };
  return (
    <Panel
      title={image ? "Picture on top" : "Video on top"}
      icon={<BlockOutlined />}
      subtitle="Place and resize it on the picture"
      canReset={
        cur.x !== home.x ||
        cur.y !== home.y ||
        cur.width !== home.width ||
        cur.opacity !== 1 ||
        cur.volume !== home.volume
      }
      onReset={() => set(home)}
      onClose={onClose}
    >
      <Cards>
        {line(
          "Left–right",
          `${Math.round(cur.x * 100)}`,
          -OFF_FRAME,
          1 + OFF_FRAME,
          cur.x,
          (n) => set({ x: n }),
        )}
        {line(
          "Up–down",
          `${Math.round(cur.y * 100)}`,
          -OFF_FRAME,
          1 + OFF_FRAME,
          cur.y,
          (n) => set({ y: n }),
        )}
        {line(
          "Size",
          `${Math.round(cur.width * 100)}%`,
          0.1,
          MAX_LAYER_SIZE,
          cur.width,
          (n) => set({ width: n }),
        )}
        {line(
          "Opacity",
          `${Math.round(cur.opacity * 100)}%`,
          0.1,
          1,
          cur.opacity,
          (n) => set({ opacity: n }),
        )}
        {!image &&
          line(
            "Volume",
            cur.volume === 0 ? "Muted" : `${Math.round(cur.volume * 100)}%`,
            0,
            MAX_VOLUME,
            cur.volume,
            (n) => set({ volume: n }),
          )}
      </Cards>
    </Panel>
  );
}

const KEY_COLORS = ["#00ff00", "#00b140", "#0000ff", "#ff00ff"] as const;
const KEY_DEFAULT: ChromaKey = {
  color: "#00ff00",
  similarity: 0.35,
  smooth: 0.15,
};

/** Green screen: makes one colour of a video on top see-through, so what is behind it shows. */
/**
 * How a video or picture on top mixes with the picture below. One row of tiles, each showing the real footage
 * with the window mixed in that way (like the Filter panel), with a thin line between the groups, and a
 * strength (opacity) slider. A tap applies a mode (one undo step).
 */
export function BlendPanel({
  pip,
  base,
  top,
  onLive,
  onCommit,
  onClose,
}: {
  pip: Pip;
  /** A picture of the main video, and of the window, for the tiles. */
  base?: string;
  top?: string;
  onLive: (patch: Partial<Pip>) => void;
  onCommit: (patch: Partial<Pip>) => void;
  onClose: () => void;
}) {
  const cur = pip.blend ?? "normal";
  const [opacity, setOpacity] = useState(pip.opacity);
  const label = BLEND_GROUPS.flatMap((g) => g.modes).find(
    (m) => m.id === cur,
  )?.label;
  return (
    <Panel
      title="Blend"

      icon={<ExperimentOutlined />}
      subtitle="Mix it into the picture below"
      value={cur === "normal" ? undefined : label}
      canReset={cur !== "normal" || opacity !== 1}
      onReset={() => {
        setOpacity(1);
        onCommit({ blend: undefined, opacity: 1 });
      }}
      onClose={onClose}
    >
      <div className="-mx-1 flex items-start gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {BLEND_GROUPS.map((g, gi) => (
          <div key={g.label} className="flex shrink-0 items-start gap-2">
            {gi > 0 && (
              <span className="mt-1 h-10 w-px shrink-0 self-start bg-line" />
            )}
            {g.modes.map((m) => {
              const on = cur === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={m.label}
                  onClick={() =>
                    onCommit({ blend: m.id === "normal" ? undefined : m.id })
                  }
                  className="flex min-w-14 shrink-0 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
                >
                  <span
                    className="relative block h-12 w-14 overflow-hidden rounded-lg border-2 bg-fg/5"
                    style={{
                      borderColor: on ? "var(--brand)" : "transparent",
                      isolation: "isolate",
                    }}
                  >
                    {base && (
                      <span
                        className="absolute inset-0 bg-cover bg-center"
                        style={{ backgroundImage: `url(${base})` }}
                      />
                    )}
                    {top && (
                      <span
                        className="absolute inset-[18%] bg-cover bg-center"
                        style={{
                          backgroundImage: `url(${top})`,
                          mixBlendMode: m.id,
                        }}
                      />
                    )}
                  </span>
                  <span
                    className={`whitespace-nowrap text-card-meta ${on ? "font-bold text-brand-text" : "font-medium text-muted"}`}
                  >
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <Row
        label="Strength"
        value={`${Math.round(opacity * 100)}%`}
        edit={{
          value: opacity,
          min: 0.1,
          max: 1,
          scale: 100,
          decimals: 0,
          onChange: (n: number) => {
            setOpacity(n);
            onLive({ opacity: n });
          },
        }}
      >
        <Stepped
          min={0.1}
          max={1}
          step={0.01}
          value={opacity}
          onChange={(n: number) => {
            setOpacity(n);
            onLive({ opacity: n });
          }}
        >
          <Slider
            className="player-slider !my-1.5"
            min={0.1}
            max={1}
            step={0.01}
            value={opacity}
            tooltip={{ open: false }}
            onChange={(n: number) => {
              setOpacity(n);
              onLive({ opacity: n });
            }}
            onChangeComplete={(n: number) => onCommit({ opacity: n })}
            aria-label="Strength"
          />
        </Stepped>
      </Row>
    </Panel>
  );
}

export function ChromaPanel({
  pip,
  onLive,
  onChange,
  onClose,
}: {
  pip: Pip;
  onLive: (chroma: ChromaKey | undefined) => void;
  onChange: (chroma: ChromaKey | undefined) => void;
  onClose: () => void;
}) {
  const [key, setKey] = useState<ChromaKey | undefined>(pip.chroma);
  const on = !!key;
  const k = key ?? KEY_DEFAULT;
  const live = (next: ChromaKey | undefined) => {
    setKey(next);
    onLive(next);
  };
  const line = (
    label: string,
    v: number,
    set: (n: number) => void,
    done: (n: number) => void,
  ) => (
    <Row
      label={label}
      value={`${Math.round(v * 100)}%`}
      disabled={!on}
      edit={{
        value: v,
        min: 0,
        max: 1,
        scale: 100,
        decimals: 0,
        onChange: set,
      }}
    >
      <Stepped min={0} max={1} step={0.01} value={v} onChange={set}>
        <Slider
          className="player-slider !my-1.5"
          min={0}
          max={1}
          step={0.01}
          value={v}
          disabled={!on}
          tooltip={{ open: false }}
          onChange={set}
          onChangeComplete={done}
          aria-label={label}
        />
      </Stepped>
    </Row>
  );
  return (
    <Panel
      title="Green screen"

      icon={<VideoCameraOutlined />}
      subtitle="Remove one colour from the picture"
      value={on ? "On" : "Off"}
      canReset={on}
      onReset={() => {
        setKey(undefined);
        onChange(undefined);
      }}
      onClose={onClose}
    >
      <div className="flex items-center gap-2 px-1">
        <Choice
          on={!on}
          onClick={() => {
            setKey(undefined);
            onChange(undefined);
          }}
        >
          Off
        </Choice>
        <div className="min-w-0 flex-1">
          <Swatches
            value={on ? k.color : null}
            colors={KEY_COLORS}
            onPick={(c) => {
              const next = { ...k, color: c };
              setKey(next);
              onChange(next);
            }}
          />
        </div>
      </div>
      <Cards>
        {line(
          "Strength",
          k.similarity,
          (n) => live({ ...k, similarity: n }),
          (n) => onChange({ ...k, similarity: n }),
        )}
        {line(
          "Soft edge",
          k.smooth,
          (n) => live({ ...k, smooth: n }),
          (n) => onChange({ ...k, smooth: n }),
        )}
      </Cards>
      <div className="px-1 text-hint text-muted">
        Pick the colour of the screen behind the person. A higher strength
        removes more of it.
      </div>
    </Panel>
  );
}

/* ------------------------------ video shape ------------------------------ */

/** The shape of the finished video: Reels / Shorts, square, feed, YouTube ... Clips are fitted inside it (or filled, per clip). */
export function RatioPanel({
  value,
  onChange,
  background,
  onBackground,
  onClose,
}: {
  value: VideoRatio;
  onChange: (ratio: VideoRatio) => void;
  /** What fills the bars: missing is black, "blur" a blurred copy, "#rrggbb" a colour, "blend:<id>" a blend. */
  background?: VideoBackground;
  onBackground: (
    background: VideoBackground | undefined,
    label: string,
  ) => void;
  onClose: () => void;
}) {
  return (
    <Panel
      title="Video shape"

      icon={<BorderOutlined />}
      subtitle="Pick the shape of the whole video"
      value={value === "original" ? "Original" : value}
      canReset={value !== "original"}
      onReset={() => onChange("original")}
      onClose={onClose}
    >
      <div className="grid grid-cols-3 gap-1.5">
        {RATIOS.map((r) => {
          const on = r.id === value;
          // A small drawing of the shape, always inside a 22px square.
          const long = 22;
          const w =
            r.id === "original"
              ? long
              : Math.round((long * Math.min(r.w, r.h)) / Math.max(r.w, r.h));
          const portrait = r.h > r.w;
          const wide = r.id === "original" || !portrait;
          const boxW = wide ? long : w;
          const boxH = wide ? (r.id === "original" ? 16 : w) : long;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onChange(r.id)}
              aria-pressed={on}
              aria-label={`${r.label}: ${r.hint}`}
              className={`flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg border px-1.5 py-2 ${
                on
                  ? "border-brand bg-brand/15 text-brand-text"
                  : "border-line bg-surface text-fg"
              }`}
            >
              <span
                className="grid place-items-center"
                style={{ width: long, height: long }}
              >
                <span
                  className="rounded-[3px] border-2 border-current"
                  style={{
                    width: boxW,
                    height: boxH,
                    borderStyle: r.id === "original" ? "dashed" : "solid",
                  }}
                />
              </span>
              <span className="text-button-sm font-bold leading-none">
                {r.label}
              </span>
              <span className="line-clamp-2 text-center text-badge-sm leading-tight text-muted">
                {r.hint}
              </span>
            </button>
          );
        })}
      </div>
      {/* What fills the bars when a clip does not match the shape. */}
      <BackgroundPicker background={background} onBackground={onBackground} />
    </Panel>
  );
}

/** One tile of the template gallery: the colours shown like a picture, its name under it. */
function TemplateTile({
  css,
  label,
  on,
  onClick,
  onRemove,
}: {
  css: string;
  label: string;
  on: boolean;
  onClick: () => void;
  /** Built templates can be taken off the list again. */
  onRemove?: () => void;
}) {
  return (
    <div className="relative flex min-w-0 flex-col items-center gap-1">
      <button
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={label}
        onClick={onClick}
        className={`relative aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-lg border-2 p-0 ${
          on ? "border-brand" : "border-transparent"
        }`}
        style={{ background: css }}
      >
        {on && (
          <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-brand-contrast bg-brand text-badge-sm text-brand-contrast">
            <CheckOutlined />
          </span>
        )}
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Delete ${label}`}
          className="absolute left-1 top-1 grid h-5 w-5 cursor-pointer place-items-center rounded-full border-0 bg-black/55 text-badge-sm text-white"
        >
          <CloseOutlined />
        </button>
      )}
      <span
        className={`max-w-full truncate text-hint ${on ? "font-semibold text-brand-text" : "text-muted"}`}
      >
        {label}
      </span>
    </div>
  );
}

/** One colour of a template being built: a swatch that opens the phone's own colour picker. */
function ColorStop({
  value,
  label,
  onChange,
  onRemove,
}: {
  value: string;
  label: string;
  onChange: (hex: string) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="relative flex min-w-0 flex-1 flex-col items-center gap-1">
      <label
        className="relative block h-11 w-full cursor-pointer overflow-hidden rounded-lg border border-line"
        style={{ background: value }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <span className="text-badge-sm font-semibold uppercase tabular-nums text-muted">
        {value}
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          className="absolute -right-1 -top-1 grid h-5 w-5 cursor-pointer place-items-center rounded-full border-0 bg-fg text-badge-sm text-surface"
        >
          <CloseOutlined />
        </button>
      )}
    </div>
  );
}

const ANGLE_PRESETS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * What fills the bars around a picture that doesn't fill the shape: black, a blurred copy, a plain colour, one
 * of the ready-made colour templates (shown like pictures), or a template the user builds here and keeps.
 */
function BackgroundPicker({
  background,
  onBackground,
}: {
  background?: VideoBackground;
  onBackground: (
    background: VideoBackground | undefined,
    label: string,
  ) => void;
}) {
  const saved = useCustomBackgrounds();
  const [building, setBuilding] = useState(false);
  const [draft, setDraft] = useState<GradientSpec>({
    kind: "linear",
    angle: 135,
    stops: ["#ff7a45", "#7b2ff7"],
  });
  const startBuilding = () => {
    // A template already in use is the natural starting point for a new one.
    const from = gradientOf(background);
    if (from) setDraft({ ...from, stops: [...from.stops] });
    setBuilding(true);
  };
  const setStop = (i: number, hex: string) =>
    setDraft((d) => ({
      ...d,
      stops: d.stops.map((c, j) => (j === i ? hex : c)),
    }));
  const use = () => {
    const id = customId(draft);
    saveCustomBackground(id);
    onBackground(id, "Custom colour template");
    setBuilding(false);
  };

  return (
    <div className="mt-2 border-t border-line pt-2.5">
      <div className="mb-1.5 text-overline font-semibold uppercase tracking-wider text-muted">
        Background
      </div>
      <div
        role="radiogroup"
        aria-label="Background behind the picture"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {[
          { id: undefined, label: "Black", css: "#000000" },
          { id: "blur", label: "Blurred", css: "blur" },
          ...BACKGROUND_COLORS.map((c) => ({
            id: c.id,
            label: c.label,
            css: c.id,
          })),
        ].map((o) => {
          const on = (background ?? undefined) === o.id;
          return (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={o.label}
              onClick={() => onBackground(o.id, o.label)}
              className="flex w-12 shrink-0 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
            >
              <span
                className={`relative grid h-9 w-12 place-items-center overflow-hidden rounded-lg border ${
                  on ? "border-brand ring-1 ring-brand" : "border-line"
                }`}
                style={o.css === "blur" ? undefined : { background: o.css }}
              >
                {o.css === "blur" && (
                  <span
                    aria-hidden
                    className="absolute inset-0 opacity-80 blur-[2px]"
                    style={{
                      background:
                        "linear-gradient(var(--brand-light), var(--brand-dark))",
                    }}
                  />
                )}
              </span>
              <span
                className={`max-w-full truncate text-hint ${on ? "font-semibold text-brand-text" : "text-muted"}`}
              >
                {o.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-1.5 mt-3 text-overline font-semibold uppercase tracking-wider text-muted">
        Colour templates
      </div>
      <div
        role="radiogroup"
        aria-label="Colour templates"
        className="grid grid-cols-4 gap-2"
      >
        {BACKGROUND_TEMPLATES.map((t) => (
          <TemplateTile
            key={t.id}
            css={gradientCss(t.spec)}
            label={t.label}
            on={background === blendId(t.id)}
            onClick={() => onBackground(blendId(t.id), t.label)}
          />
        ))}
      </div>

      <div className="mb-1.5 mt-3 text-overline font-semibold uppercase tracking-wider text-muted">
        My templates
      </div>
      <div
        role="radiogroup"
        aria-label="My colour templates"
        className="grid grid-cols-4 gap-2"
      >
        <div className="flex min-w-0 flex-col items-center gap-1">
          <button
            type="button"
            onClick={startBuilding}
            aria-label="Create a colour template"
            className={`grid aspect-[3/4] w-full cursor-pointer place-items-center rounded-lg border-2 border-dashed text-heading transition-colors ${
              building
                ? "border-brand bg-brand-wash text-brand-text"
                : "border-line bg-soft text-muted hover:border-brand/40 hover:text-brand-text"
            }`}
          >
            <PlusOutlined />
          </button>
          <span className="text-hint text-muted">Create</span>
        </div>
        {saved.map((id, i) => {
          const spec = customOf(id);
          if (!spec) return null;
          return (
            <TemplateTile
              key={id}
              css={gradientCss(spec)}
              label={`Custom ${saved.length - i}`}
              on={background === id}
              onClick={() => onBackground(id, "Custom colour template")}
              onRemove={() => removeCustomBackground(id)}
            />
          );
        })}
      </div>

      {building && (
        <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-line bg-soft p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-card-title font-bold">New template</span>
            <button
              type="button"
              onClick={() => setBuilding(false)}
              aria-label="Close the template builder"
              className="grid h-7 w-7 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-fg/5"
            >
              <CloseOutlined />
            </button>
          </div>
          {/* What the bars will look like: the template, with a stand-in for the picture in the middle. */}
          <div
            className="relative grid h-24 place-items-center overflow-hidden rounded-lg border border-line"
            style={{ background: gradientCss(draft) }}
          >
            <span className="h-10 w-full bg-crop-frame/90" />
          </div>
          <div className="flex gap-1.5">
            <Choice
              on={draft.kind === "linear"}
              onClick={() => setDraft((d) => ({ ...d, kind: "linear" }))}
            >
              Linear
            </Choice>
            <Choice
              on={draft.kind === "radial"}
              onClick={() => setDraft((d) => ({ ...d, kind: "radial" }))}
            >
              Radial
            </Choice>
          </div>
          <div className="flex items-start gap-2">
            {draft.stops.map((c, i) => (
              <ColorStop
                key={i}
                value={c}
                label={`Colour ${i + 1}`}
                onChange={(hex) => setStop(i, hex)}
                onRemove={
                  draft.stops.length > 2
                    ? () =>
                        setDraft((d) => ({
                          ...d,
                          stops: d.stops.filter((_, j) => j !== i),
                        }))
                    : undefined
                }
              />
            ))}
            {draft.stops.length < 3 && (
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({ ...d, stops: [...d.stops, "#ffffff"] }))
                }
                aria-label="Add a third colour"
                className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-dashed border-line bg-surface text-muted hover:border-brand/40 hover:text-brand-text"
              >
                <PlusOutlined />
              </button>
            )}
          </div>
          {draft.kind === "linear" && (
            <>
              <Row
                label="Direction"
                value={`${Math.round(draft.angle)}°`}
                edit={{
                  value: draft.angle,
                  min: 0,
                  max: 360,
                  onChange: (v) => setDraft((d) => ({ ...d, angle: v })),
                }}
              >
                <Stepped
                  min={0}
                  max={360}
                  step={1}
                  value={draft.angle}
                  onChange={(v) => setDraft((d) => ({ ...d, angle: v }))}
                >
                  <Slider
                    className="player-slider !my-1.5"
                    min={0}
                    max={360}
                    step={1}
                    value={draft.angle}
                    tooltip={{ open: false }}
                    onChange={(v: number) =>
                      setDraft((d) => ({ ...d, angle: v }))
                    }
                    aria-label="Direction"
                  />
                </Stepped>
              </Row>
              <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {ANGLE_PRESETS.map((a) => (
                  <Choice
                    key={a}
                    on={Math.round(draft.angle) === a}
                    onClick={() => setDraft((d) => ({ ...d, angle: a }))}
                    label={`${a} degrees`}
                  >
                    <span
                      className="inline-block"
                      style={{ transform: `rotate(${a}deg)` }}
                      aria-hidden
                    >
                      ↑
                    </span>
                  </Choice>
                ))}
              </div>
            </>
          )}
          <Button
            type="primary"
            icon={<CheckOutlined />}
            onClick={use}
            className="!h-11 !rounded-xl !font-semibold"
          >
            Use this template
          </Button>
        </div>
      )}
    </div>
  );
}

/** A small diamond, the mark every cutting app uses for a keyframe. Filled when there is one. */
function Diamond({
  on,
  dim,
  danger,
}: {
  on: boolean;
  dim?: boolean;
  danger?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`block h-2.5 w-2.5 rotate-45 rounded-[1px] border ${
        danger
          ? "border-danger bg-danger"
          : on
            ? "border-brand bg-brand"
            : dim
              ? "border-fg/40 bg-transparent"
              : "border-fg/60 bg-transparent"
      }`}
    />
  );
}

/** Steps the playhead to the keyframe before or after it; greyed out when there is none that way. */
function KeyStep({
  to,
  onSeek,
  label,
  children,
}: {
  to: number | null;
  onSeek: (r: number) => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={to === null}
      onClick={() => to !== null && onSeek(to)}
      aria-label={label}
      className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-line bg-soft text-tool-icon text-fg transition-colors hover:bg-fg/5 disabled:cursor-default disabled:opacity-35"
    >
      {children}
    </button>
  );
}

/**
 * Keyframes, layer by layer. Every slider here writes a keyframe at the playhead rather than changing the
 * layer's own setting — that is what the other panels are for — so a property either holds still at its setting
 * or is driven by the marks on its bar.
 */
export function KeyframePanel({
  kf,
  length,
  time,
  props,
  base,
  title = "Keyframes",
  subtitle = "Set a value, move the playhead, set another",
  onLive,
  onCommit,
  onSeek,
  onClose,
}: {
  kf: KeyTracks | undefined;
  /** How long the layer runs, in seconds. */
  length: number;
  /** Where the playhead is, in seconds from the start of the layer. */
  time: number;
  /** The properties this layer can have keyframes on. */
  props: KeyProp[];
  /** The layer's own settings, used wherever a property has no keyframes yet. */
  base?: Partial<Record<KeyProp, number>>;
  title?: string;
  subtitle?: string;
  onLive: (kf: KeyTracks | undefined) => void;
  onCommit: (kf: KeyTracks | undefined, label: string) => void;
  /** Moves the playhead to `r` seconds into the layer. */
  onSeek: (r: number) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<KeyTracks | undefined>(kf);
  // The panel owns the keyframes while it is open; the layer's own copy is caught up on every change.
  const cur = draft;
  const at = Math.min(Math.max(0, time), Math.max(0, length));
  const here = keyNear(cur, at);
  const marks = keyTimes(cur);
  const valueOf = (p: KeyProp) =>
    keyAt(cur, p, at, base?.[p] ?? keyProp(p).neutral);

  const put = (next: KeyTracks | undefined, label: string, live = false) => {
    setDraft(next);
    onLive(next);
    if (!live) onCommit(next, label);
  };

  const show = (p: KeyProp, v: number) => {
    const info = keyProp(p);
    if (info.percent) return `${Math.round(v * 100)}%`;
    if (info.degrees) return `${Math.round(v)}°`;
    if (info.colour) {
      const n = Math.round(v * 100);
      return n > 0 ? `+${n}` : `${n}`;
    }
    return v.toFixed(2);
  };

  /** The diamond in the header: sets a keyframe on every property at once, or takes this moment away. */
  const toggleAll = () => {
    if (here !== null) {
      put(dropKeysAt(cur, here), "Removed a keyframe");
      return;
    }
    const keyedNow = props.filter((p) => keyed(cur, p));
    // The first tap sets only what places the picture; colour and loudness wait until their own row is tapped,
    // so a layer does not quietly gather nine flat lists it never needed.
    const shape = props.filter((p) => SHAPE_PROPS.includes(p));
    const write =
      keyedNow.length > 0 ? keyedNow : shape.length > 0 ? shape : props;
    const values: Partial<Record<KeyProp, number>> = {};
    for (const p of write) values[p] = valueOf(p);
    put(putKeys(cur, at, values), "Added a keyframe");
  };

  const ease = easeOfKeysAt(cur, here ?? -1);

  return (
    <Panel
      title={title}
      icon={<Diamond on />}
      subtitle={subtitle}
      value={marks.length > 0 ? `${marks.length}` : undefined}
      canReset={!!cur}
      onReset={() => put(undefined, "Cleared the keyframes")}
      onClose={onClose}
    >
      {/* Step between the marks, and put one here or take it away. */}
      <div className="flex items-center gap-2">
        <KeyStep
          to={prevKeyTime(cur, at)}
          onSeek={onSeek}
          label="Previous keyframe"
        >
          <StepBackwardOutlined />
        </KeyStep>
        <button
          type="button"
          onClick={toggleAll}
          aria-label={
            here !== null ? "Remove this keyframe" : "Add a keyframe here"
          }
          className={`flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border text-button-sm font-bold transition-colors ${
            here !== null
              ? "border-danger/35 bg-danger/10 text-danger"
              : "border-brand/35 bg-brand/10 text-brand-text"
          }`}
        >
          <Diamond on={here === null} danger={here !== null} />
          {here !== null ? "Remove keyframe" : "Add keyframe"}
        </button>
        <KeyStep
          to={nextKeyTime(cur, at)}
          onSeek={onSeek}
          label="Next keyframe"
        >
          <StepForwardOutlined />
        </KeyStep>
      </div>

      {/* The marks themselves, on a strip the length of the layer: tap one to jump to it. The marks are kept
          clear of the two ends, so one at the very start or finish is still whole and still tappable. */}
      <div className="relative h-9 rounded-xl border border-line bg-soft px-3.5">
        <span className="pointer-events-none absolute inset-x-3.5 top-1/2 h-px -translate-y-1/2 rounded-full bg-fg/10" />
        <span className="pointer-events-none absolute inset-x-3.5 inset-y-0">
          <span
            className="absolute top-1.5 h-6 w-0.5 -translate-x-1/2 rounded-full bg-brand"
            style={{ left: `${(at / Math.max(0.01, length)) * 100}%` }}
          />
        </span>
        <span className="absolute inset-x-3.5 inset-y-0 block">
          {marks.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onSeek(t)}
              aria-label={`Keyframe at ${t.toFixed(1)} seconds`}
              className="absolute top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-0 bg-transparent"
              style={{ left: `${(t / Math.max(0.01, length)) * 100}%` }}
            >
              <Diamond on={Math.abs(t - at) < KEY_EPSILON} dim />
            </button>
          ))}
        </span>
        {marks.length === 0 && (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-hint text-muted">
            No keyframes yet
          </span>
        )}
      </div>

      <Cards>
        {props.map((p) => {
          const info = keyProp(p);
          const v = valueOf(p);
          const on = keyed(cur, p);
          return (
            <Row
              key={p}
              label={info.label}
              value={show(p, v)}
              // The diamond rides with the name, leaving the whole width below for the track.
              lead={
                <button
                  type="button"
                  onClick={() =>
                    put(
                      keyNear({ [p]: cur?.[p] }, at) !== null
                        ? (clearKeyProp(cur, p) ?? undefined)
                        : putKey(cur, p, at, v),
                      on
                        ? `Keyframed ${info.label.toLowerCase()}`
                        : "Added a keyframe",
                    )
                  }
                  aria-label={`Keyframe ${info.label.toLowerCase()} here`}
                  className={`grid h-5 w-5 shrink-0 cursor-pointer place-items-center rounded-full border-0 transition-colors ${
                    on ? "bg-brand/20" : "bg-fg/5 hover:bg-fg/10"
                  }`}
                >
                  <Diamond on={on} dim={!on} />
                </button>
              }
              edit={{
                value: v,
                min: info.min,
                max: info.max,
                scale: 1,
                decimals: 0,
                onChange: (nv: number) => put(putKey(cur, p, at, nv), "", true),
              }}
            >
              <Stepped
                min={info.min}
                max={info.max}
                step={info.step}
                value={v}
                onChange={(nv: number) => put(putKey(cur, p, at, nv), "", true)}
              >
                <Slider
                  className="player-slider !my-1.5 min-w-0 flex-1"
                  min={info.min}
                  max={info.max}
                  step={info.step}
                  value={v}
                  tooltip={{ open: false }}
                  onChange={(nv: number) =>
                    put(putKey(cur, p, at, nv), "", true)
                  }
                  onChangeComplete={(nv: number) =>
                    put(
                      putKey(cur, p, at, nv),
                      `Keyframed ${info.label.toLowerCase()}`,
                    )
                  }
                  aria-label={info.label}
                />
              </Stepped>
            </Row>
          );
        })}
      </Cards>

      {/* How the picture arrives at the keyframe under the playhead. */}
      {here !== null && (
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-field-label font-medium text-muted">
            How it arrives here
          </span>
          <div className="flex gap-1.5 overflow-x-auto">
            {KEY_EASES.map((e) => (
              <Choice
                key={e.id}
                on={ease === e.id}
                onClick={() =>
                  put(easeKeysAt(cur, here, e.id), `Curve: ${e.label}`)
                }
              >
                {e.label}
              </Choice>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

/**
 * Where a text or sticker sits on the picture, and how big and how see-through it is — the same panel a video
 * or picture on top gets, by its numbers rather than by dragging it around the preview.
 */
export function PlacePanel({
  overlay,
  onLive,
  onCommit,
  onClose,
}: {
  overlay: Overlay;
  onLive: (patch: Partial<Overlay>) => void;
  onCommit: (patch: Partial<Overlay>) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Partial<Overlay>>({});
  const latest = useRef({ draft, onCommit });
  useEffect(() => {
    latest.current = { draft, onCommit };
  });
  // Closing the panel saves what was changed, as one undo step.
  useEffect(
    () => () => {
      const { draft: d, onCommit: save } = latest.current;
      if (Object.keys(d).length > 0) save(d);
    },
    [],
  );
  const set = (patch: Partial<Overlay>) => {
    setDraft((d) => ({ ...d, ...patch }));
    onLive(patch);
  };
  const cur = { ...overlay, ...draft };
  const isText = overlay.kind === "text";
  const [lo, hi] = [isText ? 0.03 : 0.06, MAX_TEXT_SIZE];
  const home = {
    x: 0.5,
    y: 0.5,
    size: isText ? DEFAULT_TEXT_SIZE : DEFAULT_STICKER_SIZE,
    opacity: 1,
  };
  const line = (
    label: string,
    value: string,
    min: number,
    max: number,
    v: number,
    on: (n: number) => void,
  ) => (
    <Row
      label={label}
      value={value}
      edit={{
        value: v,
        min: min,
        max: max,
        scale: 1,
        decimals: 0,
        onChange: on,
      }}
    >
      <Stepped min={min} max={max} step={0.01} value={v} onChange={on}>
        <Slider
          className="player-slider !my-1.5"
          min={min}
          max={max}
          step={0.005}
          value={v}
          tooltip={{ open: false }}
          onChange={on}
          aria-label={label}
        />
      </Stepped>
    </Row>
  );
  return (
    <Panel
      title={isText ? "Place the text" : "Place the sticker"}
      icon={<BlockOutlined />}
      subtitle="Set where it sits, its size and how see-through it is"
      canReset={
        cur.x !== home.x ||
        cur.y !== home.y ||
        cur.size !== home.size ||
        (cur.opacity ?? 1) !== 1
      }
      onReset={() => set(home)}
      onClose={onClose}
    >
      <Cards>
        {line(
          "Left–right",
          `${Math.round(cur.x * 100)}`,
          -OFF_FRAME,
          1 + OFF_FRAME,
          cur.x,
          (n) => set({ x: n }),
        )}
        {line(
          "Up–down",
          `${Math.round(cur.y * 100)}`,
          -OFF_FRAME,
          1 + OFF_FRAME,
          cur.y,
          (n) => set({ y: n }),
        )}
        {line("Size", `${Math.round(cur.size * 100)}%`, lo, hi, cur.size, (n) =>
          set({ size: n }),
        )}
        {line(
          "Opacity",
          `${Math.round((cur.opacity ?? 1) * 100)}%`,
          0.1,
          1,
          cur.opacity ?? 1,
          (n) => set({ opacity: n }),
        )}
      </Cards>
    </Panel>
  );
}

/**
 * A mask over a clip or a window: a shape, where it sits, how big, how turned and how soft its edge is.
 * Inverting it keeps what is outside the shape instead.
 */
export function MaskPanel({
  mask,
  title,
  onLive,
  onCommit,
  onClose,
}: {
  mask: LayerMask | undefined;
  title: string;
  onLive: (mask: LayerMask | undefined) => void;
  onCommit: (mask: LayerMask | undefined) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<LayerMask | undefined>(mask);
  const latest = useRef({ draft, onCommit });
  useEffect(() => {
    latest.current = { draft, onCommit };
  });
  // Closing the panel saves what was changed, as one undo step.
  useEffect(
    () => () => {
      const { draft: d, onCommit: save } = latest.current;
      save(d);
    },
    [],
  );
  const set = (patch: Partial<LayerMask>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    onLive(next);
  };
  const pick = (shape: MaskShape | null) => {
    const next = shape
      ? { ...(draft ?? defaultMask(shape)), shape }
      : undefined;
    setDraft(next);
    onLive(next);
  };
  const uses = draft
    ? (MASK_SHAPES.find((s) => s.id === draft.shape)?.uses ?? {
        width: true,
        height: true,
      })
    : { width: false, height: false };
  const line = (
    label: string,
    value: string,
    min: number,
    max: number,
    step: number,
    v: number,
    on: (n: number) => void,
  ) => (
    <Row
      label={label}
      value={value}
      edit={{
        value: v,
        min: min,
        max: max,
        scale: 1,
        decimals: 0,
        onChange: on,
      }}
    >
      <Stepped min={min} max={max} step={step} value={v} onChange={on}>
        <Slider
          className="player-slider !my-1.5"
          min={min}
          max={max}
          step={step}
          value={v}
          tooltip={{ open: false }}
          onChange={on}
          aria-label={label}
        />
      </Stepped>
    </Row>
  );
  return (
    <Panel
      title={title}
      icon={<BorderOuterOutlined />}
      subtitle="Keep only the part inside a shape"
      canReset={!!draft}
      onReset={() => pick(null)}
      onClose={onClose}
    >
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Choice on={!draft} onClick={() => pick(null)}>
          None
        </Choice>
        {MASK_SHAPES.map((s) => (
          <Choice
            key={s.id}
            on={draft?.shape === s.id}
            onClick={() => pick(s.id)}
          >
            {s.label}
          </Choice>
        ))}
      </div>
      {draft && (
        <>
          <Cards>
            {line(
              "Across",
              `${Math.round(draft.x * 100)}`,
              -0.5,
              1.5,
              0.005,
              draft.x,
              (n) => set({ x: n }),
            )}
            {line(
              "Down",
              `${Math.round(draft.y * 100)}`,
              -0.5,
              1.5,
              0.005,
              draft.y,
              (n) => set({ y: n }),
            )}
            {line(
              "Turn",
              `${Math.round(draft.angle)}°`,
              -180,
              180,
              1,
              draft.angle,
              (n) => set({ angle: n }),
            )}
            {uses.width &&
              line(
                "Width",
                `${Math.round(draft.width * 100)}%`,
                0.02,
                2,
                0.01,
                draft.width,
                (n) => set({ width: n }),
              )}
            {uses.height &&
              line(
                draft.shape === "mirror" ? "Band" : "Height",
                `${Math.round(draft.height * 100)}%`,
                0.02,
                2,
                0.01,
                draft.height,
                (n) => set({ height: n }),
              )}
            {line(
              "Soft edge",
              `${Math.round(draft.feather * 100)}%`,
              0,
              0.4,
              0.005,
              draft.feather,
              (n) => set({ feather: n }),
            )}
          </Cards>
          <Choice
            on={!!draft.invert}
            onClick={() => set({ invert: draft.invert ? undefined : true })}
          >
            Keep the outside instead
          </Choice>
        </>
      )}
    </Panel>
  );
}
