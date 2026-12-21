"use client";

import {
  AudioMutedOutlined,
  AudioOutlined,
  BgColorsOutlined,
  BlockOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  CommentOutlined,
  FieldTimeOutlined,
  LineChartOutlined,
  RocketOutlined,
  SwitcherOutlined,
  GatewayOutlined,
  BackwardOutlined,
  BorderOutlined,
  CameraOutlined,
  EditOutlined,
  EyeOutlined,
  FormatPainterOutlined,
  CaretRightFilled,
  CompressOutlined,
  CopyOutlined,
  CustomerServiceOutlined,
  DashboardOutlined,
  PictureOutlined,
  VideoCameraOutlined,
  ThunderboltOutlined,
  BulbOutlined,
  DeleteOutlined,
  DragOutlined,
  ExpandOutlined,
  FontSizeOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  RedoOutlined,
  PauseCircleOutlined,
  RotateRightOutlined,
  ScissorOutlined,
  SlidersOutlined,
  SmileOutlined,
  SoundOutlined,
  SplitCellsOutlined,
  StepBackwardOutlined,
  FullscreenOutlined,
  BorderOuterOutlined,
  FullscreenExitOutlined,
  StepForwardOutlined,
  SwapOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { App, Drawer } from "antd";
import {
  cloneElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import OverlayLayer from "@/components/editor/OverlayLayer";
import PipLayer from "@/components/editor/PipLayer";
import { NEEDS_BEST } from "@/lib/video/caption-options";
import {
  DEFAULT_COUNTER_FRAMES,
  DEFAULT_COUNTER_SIZE,
  counterLabel,
  counterSeconds,
} from "@/lib/video/counter";
import { pipAsClip, pipLength, pipShape } from "@/lib/video/pip";
import CropPage, { type CropSubject } from "@/components/editor/CropPage";
import { SheetFooterSingle, sheetProps } from "@/components/ui/sheet";
import LayersSheet, {
  LayersIcon,
  type LayerRow,
} from "@/components/editor/LayersSheet";
import KeyframeIcon from "@/components/editor/KeyframeIcon";

/** Which properties each kind of layer can have keyframes on. */
const CLIP_KEYS: KeyProp[] = [
  "scale",
  "x",
  "y",
  "rotate",
  "opacity",
  "volume",
  "brightness",
  "contrast",
  "saturation",
];
const CLIP_STILL_KEYS: KeyProp[] = CLIP_KEYS.filter((p) => p !== "volume");
const PIP_VIDEO_KEYS: KeyProp[] = CLIP_KEYS;
const PIP_IMAGE_KEYS: KeyProp[] = CLIP_STILL_KEYS;
/** The mask's own rows only make sense once the layer has a mask, so they are added then. */
const withMask = (keys: KeyProp[], masked: boolean) =>
  masked ? [...keys, ...MASK_PROPS] : keys;
const OVERLAY_KEYS: KeyProp[] = ["scale", "x", "y", "rotate", "opacity"];
const TRACK_KEYS: KeyProp[] = ["volume"];
import { MASK_PROPS, hasKeys, keyTimes } from "@/lib/video/keyframes";
import { MAX_REVERSE_SECONDS } from "@/constants/limits";
import { stackOf, zIndexes } from "@/lib/video/layers";
import {
  AddAudioPanel,
  DurationPanel,
  BlendPanel,
  AdjustPanel,
  ChromaPanel,
  FilterPanel,
  CounterPanel,
  AnimPanel,
  RampPanel,
  KeyframePanel,
  PlacePanel,
  MaskPanel,
  SilencePanel,
  MotionPanel,
  PipPanel,
  RatioPanel,
  CoverPanel,
  SubtitlesPanel,
  TrackPanel,
  VoicePanel,
  OverlayPanel,
  SpeedPanel,
  StickerPicker,
  TransitionPanel,
  VolumePanel,
  FadePanel,
} from "@/components/editor/VideoPanels";
import VideoStage from "@/components/editor/VideoStage";
import { CoverPopup } from "@/components/editor/CoverThumb";
import ConfirmModal from "@/components/ui/ConfirmModal";
import StyleAllSheet, {
  type StyleParts,
} from "@/components/editor/StyleAllSheet";
import { useBlobUrl } from "@/hooks/useBlobUrl";
import {
  ACCEPT_ATTR,
  MIN_CLIP_SECONDS,
  PEAKS_PER_SECOND,
  IMAGE_ACCEPT_ATTR,
  VIDEO_ACCEPT_ATTR,
} from "@/constants/limits";
import {
  clipLength,
  clipSpeed,
  clipStarts,
  overlapAfter,
  shownSize,
  slotLength,
} from "@/lib/clip";
import {
  DEFAULT_STICKER_SIZE,
  DEFAULT_TEXT_SIZE,
  MAX_LAYER_SIZE,
  MIN_OVERLAY_SECONDS,
  clipFilterCss,
  dissolveProgress,
  lookOf,
} from "@/lib/video/fx";
import { uid } from "@/lib/utils/format";
import { downloadBlob } from "@/lib/utils/download";
import { parseSrt, spreadCues, toSrt, type Cue } from "@/lib/video/srt";
import type { Ramp } from "@/lib/video/ramp";
import type { SilencePlan } from "@/lib/video/silence";
import TemplatesSheet from "@/components/editor/TemplatesSheet";
import type { Template } from "@/lib/video/templates";
import type { CaptionModel, CaptionOptions } from "@/lib/video/caption-options";
import type { VideoPlayer } from "@/lib/video/player";
import { formatTime } from "@/lib/utils/format";
import type {
  AudioTrack,
  Clip,
  KeyProp,
  KeyTracks,
  Overlay,
  Pip,
  VideoBackground,
  VideoRatio,
} from "@/types";
import { useBackLayer } from "@/lib/back-stack";

/** The speech code, once loaded (it is only loaded when captions are used). */
let captionsModule: typeof import("@/lib/video/captions") | null = null;

/** Height of imported subtitles, as a share of the picture width (a little smaller than a normal text). */
const SUBTITLE_SIZE = 0.05;

/** Height of the picture strip of one clip, and of the ruler above it. */
const TRACK_H = 56;
const COVER_W = 96;
/** The breath between the cover and the first clip. */
const COVER_GAP = 10;
/** The most of the screen an open panel may take; below that it is only as tall as its own contents. */
const PANEL_MAX_H = "40dvh";
const RULER_H = 22;
/** Height of one row of text and sticker bars under the clips. */
const OVERLAY_ROW = 26;
/** Height of one row of music and voice-over bars. */
const AUDIO_ROW = 30;
/** Shortest piece of music that is kept when its ends are dragged. */
const MIN_TRACK = 0.2;
const MIN_PPS = 10;
const MAX_PPS = 240;
/** Shortest clip that can be cut into two parts. */
const MIN_PART = 0.05;
const HOLD_MS = 380;
/** One step of the frame buttons (most phone videos are 25 to 30 frames a second). */
const FRAME = 1 / 30;
/** A trim handle sticks to the playhead when it is this close (in pixels). */
const SNAP_PX = 8;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(Math.max(v, lo), hi);

interface Lay {
  clip: Clip;
  t0: number;
  len: number;
}

/** The clip under time `t` of the whole video, and how far into it `t` is. */
function locate(list: Lay[], t: number) {
  for (let i = 0; i < list.length; i++) {
    const l = list[i];
    if (t < l.t0 + l.len - 1e-6 || i === list.length - 1)
      return { ...l, index: i, offset: clamp(t - l.t0, 0, l.len) };
  }
  return null;
}

interface HistoryButton {
  onClick: () => void;
  count: number;
  label: string | null;
}

interface Props {
  player: VideoPlayer;
  clips: Clip[];
  /** Filmstrip pictures of each file. */
  thumbs: Record<string, string[]>;
  aspect: number;
  /** The whole mix is playing (not a preview inside a sheet). */
  following: boolean;
  /** Something stops editing (a sheet is open, a file is being added). */
  locked: boolean;
  undo: HistoryButton;
  redo: HistoryButton;
  onPlay: (from: number) => void;
  onPause: () => void;
  onSplit: (clip: Clip, at: number) => void;
  /** Holds the picture still for a few seconds at this moment (seconds into the file). */
  onFreeze: (clip: Clip, at: number) => void;
  /** Holds the picture at `at` (seconds into the file) of a video on top. */
  onFreezePip: (pip: Pip, at: number) => void;
  /** Takes the background away from a picture on top (it becomes a new, see-through picture). */
  onCutOutPip: (pip: Pip) => void;
  /** Swaps a clip's or a window's footage for another file, keeping everything set on it. */
  onReplace: (kind: "clip" | "pip", id: string) => void;
  /** A picture on top that something slow is running on, and what to say over it while it runs. */
  busyPip?: { id: string; label: string } | null;
  /** Cut a clip into parts at different speeds (see src/lib/video/ramp.ts). */
  onRamp: (clip: Clip, ramp: Ramp) => void;
  /** Cut the quiet parts out of a clip (see src/lib/video/silence.ts). */
  onSilences: (clip: Clip, plan: SilencePlan) => void;
  /** Makes the waveform of a clip's file when it has none yet (video files start without one). */
  onAnalyze: (fileId: string) => Promise<Uint8Array | undefined>;
  /** Apply a ready-made look to the whole project (see src/lib/video/templates.ts). */
  onTemplate: (t: Template) => void;
  /** Replaces the clip with a copy that plays backwards. */
  onReverse: (clip: Clip) => void;
  onReversePip: (pip: Pip) => void;
  onTrim: (clip: Clip, start: number, end: number) => void;
  onOpenSheet: (clip: Clip) => void;
  onDuplicate: (clip: Clip) => void;
  onRename: (clip: Clip) => void;
  onDelete: (clip: Clip) => void;
  onMove: (from: number, to: number) => void;
  onEdit: (clip: Clip, patch: Partial<Clip>, label: string) => void;
  /** Text and stickers on the picture. */
  overlays: Overlay[];
  /** Changes the list of text and stickers as one undo step. */
  onOverlays: (fn: (list: Overlay[]) => Overlay[], label: string) => void;
  /** Music and voice-overs. */
  tracks: AudioTrack[];
  /** Waveforms of the stored audio files, by file id. */
  peaks: Record<string, Uint8Array>;
  onTracks: (fn: (list: AudioTrack[]) => AudioTrack[], label: string) => void;
  /** Adds a music file or a recording at a time on the timeline. Gives back the new track's id (null if it failed). */
  onAddTrack: (
    file: File,
    at: number,
    voice: boolean,
  ) => Promise<string | null>;
  /** The shape of the finished video, and how to change it. */
  ratio: VideoRatio;
  onRatio: (ratio: VideoRatio) => void;
  /** Blurred background in the bars around the picture (instead of black). */
  /** What fills the bars around a picture that does not fill the shape. */
  background?: VideoBackground;
  onBackground: (
    background: VideoBackground | undefined,
    label: string,
  ) => void;
  /** The video's cover picture, and what can be done with it (a time is seconds into the finished video). */
  cover?: Blob;
  coverBusy: boolean;
  onCover: (time: number) => void;
  onSavePicture: (time: number) => void;
  /** A picture from the gallery, to be the cover. */
  onPickCover: (file: File) => void;
  onClearCover: () => void;
  /** Videos on top of the main one (picture in picture). */
  pips: Pip[];
  onPips: (fn: (list: Pip[]) => Pip[], label: string) => void;
  /** Puts the videos, pictures, texts and stickers on top in a new order (ids from the back to the front). */
  onLayers: (order: string[]) => void;
  /** Adds a video on top at a time on the timeline. Gives back the new one's id (null if it failed). */
  onAddPip: (file: File, at: number) => Promise<string | null>;
  onAdd: () => void;
}

/**
 * The video editing screen: a big picture, play controls, one timeline that scrolls under a fixed
 * playhead, and a toolbar for the selected clip. Same idea as CapCut / InShot / VN.
 */
export default function VideoWorkspace({
  player,
  clips,
  thumbs,
  aspect,
  following,
  locked,
  undo,
  redo,
  onPlay,
  onPause,
  onSplit,
  onFreeze,
  onCutOutPip,
  onReplace,
  busyPip,
  onFreezePip,
  onRamp,
  onSilences,
  onAnalyze,
  onTemplate,
  onReverse,
  onReversePip,
  onTrim,
  onOpenSheet,
  onDuplicate,
  onRename,
  onDelete,
  onMove,
  onEdit,
  overlays,
  onOverlays,
  tracks,
  peaks,
  onTracks,
  onAddTrack,
  ratio,
  background,
  onBackground,
  cover,
  coverBusy,
  onCover,
  onSavePicture,
  onPickCover,
  onClearCover,
  onRatio,
  pips,
  onPips,
  onLayers,
  onAddPip,
  onAdd,
}: Props) {
  const { message } = App.useApp();

  /* ------------------------------ geometry ------------------------------ */

  const lays = useMemo(() => {
    // A clip's tile is its own stretch of the video: a clip that a cross-dissolve starts over ends where the next begins.
    const starts = clipStarts(clips);
    return clips.map((clip, i): Lay => ({
      clip,
      t0: starts[i],
      len: Math.max(0.01, slotLength(clips, i)),
    }));
  }, [clips]);
  const total = lays.length
    ? lays[lays.length - 1].t0 + lays[lays.length - 1].len
    : 0;

  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const pad = width / 2;
  const coverUrl = useBlobUrl(cover);
  const [coverOpen, setCoverOpen] = useState(false);
  const [pps, setPpsState] = useState(48);
  const ppsRef = useRef(48);
  const setPps = useCallback((v: number) => {
    const next = clamp(v, MIN_PPS, MAX_PPS);
    ppsRef.current = next;
    setPpsState(next);
  }, []);

  // The exact moment while playing, for what has to move every frame (`headT` is updated less often).
  const clock = useCallback(
    () => player.getPosition()?.elapsed ?? null,
    [player],
  );
  const [headT, setHeadT] = useState(0);
  const headRef = useRef(0);
  const lastSet = useRef(-1e6); // where we last put the scroll ourselves (far away once the user moves it)
  const playingRef = useRef(following);
  const totalRef = useRef(total);
  const laysRef = useRef(lays);
  useEffect(() => {
    totalRef.current = total;
    laysRef.current = lays;
  });

  const setScroll = useCallback((t: number) => {
    const el = scroller.current;
    if (!el) return;
    const x = t * ppsRef.current;
    lastSet.current = x;
    el.scrollLeft = x;
  }, []);

  const moveHead = useCallback((t: number) => {
    headRef.current = t;
    setHeadT(t);
  }, []);

  // Measure the strip; the first time, pick a zoom that shows most of the video.
  const zoomed = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      setWidth(el.clientWidth);
      if (!zoomed.current && el.clientWidth > 0 && totalRef.current > 0) {
        zoomed.current = true;
        setPps(
          clamp((el.clientWidth * 0.7) / Math.max(totalRef.current, 1), 24, 80),
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [setPps]);

  // Zooming or resizing keeps the same moment under the playhead.
  useLayoutEffect(() => {
    setScroll(headRef.current);
  }, [pps, width, setScroll]);

  /* ------------------------------ the picture ------------------------------ */

  const find = useCallback((t: number) => locate(laysRef.current, t), []);

  const showAt = useCallback(
    (
      clip: Clip,
      at: number,
      under?: { clip: Clip; at: number; alpha: number },
      /** Seconds the playhead is into this clip, so its keyframes show while nothing is playing. */
      into = 0,
    ) => {
      if (player.playing) return;
      void player.preview(
        clip.fileId,
        at,
        lookOf(clip),
        under && {
          fileId: under.clip.fileId,
          at: under.at,
          look: lookOf(under.clip),
          alpha: under.alpha,
        },
        hasKeys(clip.kf)
          ? {
              kf: clip.kf,
              r: into,
              filter: clip.filter,
              adjust: clip.adjust,
            }
          : undefined,
      );
    },
    [player],
  );

  const previewAt = useCallback(
    (t: number) => {
      if (!player.playing) player.syncPips(t, false);
      const hit = find(t);
      if (!hit) return;
      // In the first moments of a clip that a cross-dissolve starts over, the clip before is still there.
      const before = hit.index > 0 ? hit.index - 1 : -1;
      const overlap = before >= 0 ? overlapAfter(clips, before) : 0;
      const out = before >= 0 ? clips[before] : null;
      showAt(
        hit.clip,
        hit.clip.start +
          Math.min(hit.offset, Math.max(0, hit.len - 0.04)) *
            clipSpeed(hit.clip),
        out && hit.offset < overlap
          ? {
              clip: out,
              at: out.end - (overlap - hit.offset) * clipSpeed(out),
              alpha: dissolveProgress(
                hit.offset / overlap,
                out.transition?.ease,
              ),
            }
          : undefined,
        hit.offset,
      );
    },
    [find, showAt, player, clips],
  );

  // Pictures while the finger scrubs: at most about 14 per second.
  const throttle = useRef<{
    timer: number | null;
    last: number;
    job: (() => void) | null;
  }>({ timer: null, last: 0, job: null });
  const schedule = useCallback((job: () => void) => {
    const th = throttle.current;
    th.job = job;
    if (th.timer !== null) return;
    th.timer = window.setTimeout(
      () => {
        th.timer = null;
        th.last = Date.now();
        const run = th.job;
        th.job = null;
        run?.();
      },
      Math.max(0, 70 - (Date.now() - th.last)),
    );
  }, []);
  useEffect(() => {
    const th = throttle.current;
    return () => {
      if (th.timer !== null) clearTimeout(th.timer);
      th.timer = null;
    };
  }, []);

  // Whenever the clips change (and at the start), put the playhead back in range and show its picture.
  const mixSig = useMemo(
    () =>
      clips
        .map(
          (c) =>
            `${c.id}:${c.fileId}:${c.start}:${c.end}:${c.speed ?? 1}:${c.rotate ?? 0}:${c.flip ? 1 : 0}:${c.fill ? 1 : 0}:${c.crop ? Object.values(c.crop).join(",") : ""}:${clipFilterCss(c)}:${c.kf ? JSON.stringify(c.kf) : ""}`,
        )
        .join("|"),
    [clips],
  );
  useEffect(() => {
    if (following) return;
    const t = clamp(headRef.current, 0, total);
    if (t !== headRef.current) {
      moveHead(t);
      setScroll(t);
    }
    previewAt(t);
    // `following` is read, not watched: pausing must not jump the picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixSig]);

  /* ------------------------------ playing ------------------------------ */

  useEffect(() => {
    playingRef.current = following;
    if (!following) return;
    let raf = 0;
    let labelAt = 0;
    let lastT = headRef.current;
    const loop = (now: number) => {
      const pos = player.getPosition();
      if (pos) {
        lastT = pos.elapsed;
        setScroll(lastT);
        if (now - labelAt > 100) {
          labelAt = now;
          setHeadT(lastT);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      // Stopped: stay where it stopped, or at the very end when it played all the way.
      const end = totalRef.current;
      const t = lastT >= end - 0.12 ? end : lastT;
      headRef.current = t;
      setHeadT(t);
      setScroll(t);
    };
  }, [following, player, setScroll]);

  const pauseNow = useCallback(() => {
    if (!playingRef.current) return;
    playingRef.current = false;
    onPause();
  }, [onPause]);

  const togglePlay = () => {
    if (following) return pauseNow();
    if (clips.length === 0) return;
    const from = headRef.current >= total - 0.1 ? 0 : headRef.current;
    onPlay(from);
  };

  /* ------------------------------ scrolling ------------------------------ */

  const onScroll = () => {
    const el = scroller.current;
    if (!el || playingRef.current) return; // while playing, the scroll is ours
    if (Math.abs(el.scrollLeft - lastSet.current) < 1.5) return;
    lastSet.current = -1e6;
    const t = clamp(el.scrollLeft / ppsRef.current, 0, totalRef.current);
    moveHead(t);
    if (!busyDrag.current) schedule(() => previewAt(headRef.current));
  };

  /* ---------------------------- selecting & tools ---------------------------- */

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = clips.find((c) => c.id === selectedId) ?? null;
  const suppressClick = useRef(false);
  const swallowClick = () => {
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
  };

  const here = locate(lays, headT);
  // Where the last music or voice-over stops, in seconds of the video.
  const musicEnd = tracks.reduce(
    (m, t) => Math.max(m, t.at + (t.end - t.start)),
    0,
  );
  const canSplit =
    !!here && here.offset > MIN_PART && here.offset < here.len - MIN_PART;

  const split = () => {
    if (locked || !here) return;
    if (!canSplit) {
      message.info("Move the playhead inside a clip to split it there.");
      return;
    }
    pauseNow();
    setSelectedId(null);
    onSplit(here.clip, here.clip.start + here.offset * clipSpeed(here.clip));
  };

  /* ------------------------------ trimming by dragging ------------------------------ */

  const [draft, setDraft] = useState<{
    id: string;
    start: number;
    end: number;
  } | null>(null);
  const busyDrag = useRef(false);
  const setBusy = (on: boolean) => {
    busyDrag.current = on;
  };

  const beginTrim = (
    e: React.PointerEvent,
    clip: Clip,
    side: "left" | "right",
  ) => {
    if (locked) return;
    e.stopPropagation();
    pauseNow();
    busyDrag.current = true;
    const x0 = e.clientX;
    const speed = clipSpeed(clip);
    // The moment under the playhead, in the file's own time, if the playhead is on this clip: edges stick to it.
    const under = locate(laysRef.current, headRef.current);
    const snapTo =
      under && under.clip.id === clip.id
        ? clip.start + under.offset * speed
        : null;
    const near = (v: number) =>
      snapTo !== null &&
      (Math.abs(v - snapTo) / speed) * ppsRef.current < SNAP_PX
        ? snapTo
        : v;
    let cur = { id: clip.id, start: clip.start, end: clip.end };
    const move = (ev: PointerEvent) => {
      const dt = ((ev.clientX - x0) / ppsRef.current) * speed;
      cur =
        side === "left"
          ? {
              id: clip.id,
              start: clamp(
                near(clip.start + dt),
                0,
                clip.end - MIN_CLIP_SECONDS,
              ),
              end: clip.end,
            }
          : {
              id: clip.id,
              start: clip.start,
              end: clamp(
                near(clip.end + dt),
                clip.start + MIN_CLIP_SECONDS,
                clip.sourceDuration,
              ),
            };
      setDraft(cur);
      const at =
        side === "left" ? cur.start : Math.max(cur.start, cur.end - 0.05);
      schedule(() => showAt(clip, at));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      busyDrag.current = false;
      setDraft(null);
      swallowClick();
      if (
        Math.abs(cur.start - clip.start) > 0.02 ||
        Math.abs(cur.end - clip.end) > 0.02
      )
        onTrim(clip, +cur.start.toFixed(3), +cur.end.toFixed(3));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  /* ------------------------------ long-press to move a clip ------------------------------ */

  const [moving, setMoving] = useState<{
    id: string;
    dx: number;
    to: number;
  } | null>(null);
  const hold = useRef<{ on: boolean } | null>(null);

  const holdStart = (e: React.PointerEvent, clip: Clip) => {
    if (locked || e.button > 0) return;
    const h = {
      on: false,
      x: e.clientX,
      cx: e.clientX,
      scroll0: scroller.current?.scrollLeft ?? 0,
      to: laysRef.current.findIndex((l) => l.clip.id === clip.id),
      raf: 0,
    };
    hold.current = h;
    // Where the dragged clip is now, counting how far the strip has scrolled since the grab.
    const refresh = () => {
      const list = laysRef.current;
      const i = list.findIndex((l) => l.clip.id === clip.id);
      if (i < 0) return;
      const dx = h.cx - h.x + ((scroller.current?.scrollLeft ?? 0) - h.scroll0);
      const mid = (list[i].t0 + list[i].len / 2) * ppsRef.current + dx;
      let to = 0;
      list.forEach((l, k) => {
        if (k !== i && (l.t0 + l.len / 2) * ppsRef.current < mid) to++;
      });
      h.to = to;
      setMoving({ id: clip.id, dx, to });
    };
    // Held near the left or right edge: the strip scrolls so a clip can be carried a long way.
    const edgeScroll = () => {
      const el = scroller.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const zone = 48;
        let v = 0;
        if (h.cx < r.left + zone) v = -((r.left + zone - h.cx) / zone) * 14;
        else if (h.cx > r.right - zone)
          v = ((h.cx - (r.right - zone)) / zone) * 14;
        if (v) {
          el.scrollLeft += v;
          refresh();
        }
      }
      h.raf = requestAnimationFrame(edgeScroll);
    };
    const timer = window.setTimeout(() => {
      h.on = true;
      busyDrag.current = true;
      navigator.vibrate?.(12);
      selectClip(clip.id);
      setMoving({ id: clip.id, dx: 0, to: h.to });
      h.raf = requestAnimationFrame(edgeScroll);
    }, HOLD_MS);
    const finish = (drop: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      clearTimeout(timer);
      cancelAnimationFrame(h.raf);
      hold.current = null;
      if (!h.on) return;
      busyDrag.current = false;
      swallowClick();
      setMoving(null);
      const from = laysRef.current.findIndex((l) => l.clip.id === clip.id);
      if (drop && from >= 0 && h.to !== from) onMove(from, h.to);
    };
    const move = (ev: PointerEvent) => {
      h.cx = ev.clientX;
      if (!h.on) {
        // Moved before the hold finished: the user is scrolling, not moving a clip.
        if (Math.abs(h.cx - h.x) > 8) finish(false);
        return;
      }
      refresh();
    };
    const up = () => finish(true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // Touch screens: no scrolling while a clip is being moved or the timeline is pinched.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let d0 = 0;
    let p0 = 0;
    let pinching = false;
    const dist = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const start = (e: TouchEvent) => {
      if (playingRef.current) pauseNow();
      if (e.touches.length === 2) {
        pinching = true;
        d0 = dist(e.touches);
        p0 = ppsRef.current;
      }
    };
    const move = (e: TouchEvent) => {
      if (pinching && e.touches.length === 2) {
        e.preventDefault();
        setPps((p0 * dist(e.touches)) / Math.max(d0, 1));
      } else if (busyDrag.current || hold.current?.on) e.preventDefault();
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) pinching = false;
    };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        setPps(ppsRef.current * Math.exp(-e.deltaY * 0.01));
      } else if (playingRef.current) pauseNow();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("wheel", wheel);
    };
  }, [pauseNow, setPps]);

  /* ------------------------------ drawing ------------------------------ */

  const step =
    [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * pps >= 64) ??
    900;
  const ticks: number[] = [];
  for (let t = 0; t <= total + 1e-6; t += step) ticks.push(t);

  /* ------------------------------ full screen ------------------------------ */

  const stageBox = useRef<HTMLDivElement>(null);
  const [fullScreen, setFullScreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullScreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullScreen = () => {
    const el = stageBox.current;
    if (!el) return;
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    else void el.requestFullscreen?.().catch(() => {});
  };

  /** Moves the playhead to one moment of the video and shows it (used to step between keyframes). */
  const jumpTo = (t: number) => {
    if (clips.length === 0) return;
    pauseNow();
    const at = clamp(t, 0, totalRef.current);
    moveHead(at);
    setScroll(at);
    previewAt(at);
  };

  const stepFrame = (dir: 1 | -1) => {
    if (clips.length === 0) return;
    pauseNow();
    const t = clamp(headRef.current + dir * FRAME, 0, totalRef.current);
    moveHead(t);
    setScroll(t);
    previewAt(t);
  };

  /* ------------------------- text and stickers ------------------------- */

  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(
    null,
  );
  // While a handle or a slider is being dragged, the change is only shown; it is saved when the finger lets go.
  const [liveOverlay, setLiveOverlay] = useState<{
    id: string;
    patch: Partial<Overlay>;
  } | null>(null);
  const shownOverlays = useMemo(
    () =>
      liveOverlay
        ? overlays.map((o) =>
            o.id === liveOverlay.id ? { ...o, ...liveOverlay.patch } : o,
          )
        : overlays,
    [overlays, liveOverlay],
  );
  const selectedOverlay =
    shownOverlays.find((o) => o.id === selectedOverlayId) ?? null;

  // One row per overlapping text or sticker, so bars never hide each other.
  const rows = useMemo(() => {
    const ends: number[] = [];
    const rowOf = new Map<string, number>();
    [...shownOverlays]
      .sort((a, b) => a.start - b.start)
      .forEach((o) => {
        let r = ends.findIndex((e) => e <= o.start + 1e-6);
        if (r < 0) r = ends.length;
        ends[r] = o.start + o.duration;
        rowOf.set(o.id, r);
      });
    return { rowOf, count: Math.max(1, ends.length) };
  }, [shownOverlays]);

  const selectClip = (id: string | null) => {
    setSelectedId(id);
    if (id) {
      setSelectedOverlayId(null);
      setSelectedTrackId(null);
    }
  };
  const selectOverlay = (id: string | null) => {
    setSelectedOverlayId(id);
    if (id) {
      setSelectedId(null);
      setSelectedTrackId(null);
    }
  };
  const selectTrack = (id: string | null) => {
    setSelectedTrackId(id);
    if (id) {
      setSelectedId(null);
      setSelectedOverlayId(null);
    }
  };

  /* ------------------------- music and voice-overs ------------------------- */

  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  // While an end of a bar is being dragged the change is only shown; it is saved when the finger lets go.
  const [liveTrack, setLiveTrack] = useState<{
    id: string;
    patch: Partial<AudioTrack> & Partial<Pip>;
  } | null>(null);
  const musicInput = useRef<HTMLInputElement>(null);
  const shownTracks = useMemo(
    () =>
      liveTrack
        ? tracks.map((t) =>
            t.id === liveTrack.id ? { ...t, ...liveTrack.patch } : t,
          )
        : tracks,
    [tracks, liveTrack],
  );
  const shownPips = useMemo(
    () =>
      liveTrack
        ? pips.map((p) =>
            p.id === liveTrack.id ? ({ ...p, ...liveTrack.patch } as Pip) : p,
          )
        : pips,
    [pips, liveTrack],
  );
  const selectedTrack =
    shownTracks.find((t) => t.id === selectedTrackId) ?? null;
  const selectedPip = shownPips.find((p) => p.id === selectedTrackId) ?? null;
  // The video or picture on top being cropped, shaped like a clip for the crop page.
  const [cropPipId, setCropPipId] = useState<string | null>(null);
  const cropPip = shownPips.find((p) => p.id === cropPipId);
  const cropPipSubject: CropSubject | null = cropPip
    ? {
        id: cropPip.id,
        fileId: cropPip.fileId,
        name: cropPip.name,
        start: cropPip.start,
        end: cropPip.kind === "image" ? cropPip.start + 1 : cropPip.end,
        width: Math.round(1000 * cropPip.aspect),
        height: 1000,
        crop: cropPip.crop,
        rotate: cropPip.rotate,
        flip: cropPip.flip,
        image: cropPip.kind === "image",
      }
    : null;
  // Which of the windows, texts and stickers is in front of which.
  const zOrder = useMemo(
    () => zIndexes(shownPips, shownOverlays),
    [shownPips, shownOverlays],
  );
  const pipInput = useRef<HTMLInputElement>(null);
  // One row per overlapping track, so bars never hide each other.
  const trackRows = useMemo(() => {
    const ends: number[] = [];
    const rowOf = new Map<string, number>();
    [...shownTracks, ...shownPips]
      .sort((a, b) => a.at - b.at)
      .forEach((t) => {
        let r = ends.findIndex((e) => e <= t.at + 1e-6);
        if (r < 0) r = ends.length;
        ends[r] = t.at + clipLength(t);
        rowOf.set(t.id, r);
      });
    return { rowOf, count: Math.max(1, ends.length) };
  }, [shownTracks, shownPips]);
  const lanesH =
    shownTracks.length + shownPips.length ? trackRows.count * AUDIO_ROW + 6 : 0;

  const saveTrack = (id: string, patch: Partial<AudioTrack>, label: string) => {
    setLiveTrack(null);
    if (pips.some((p) => p.id === id))
      onPips(
        (list) =>
          list.map((p) => (p.id === id ? ({ ...p, ...patch } as Pip) : p)),
        label,
      );
    else
      onTracks(
        (list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        label,
      );
  };
  const savePip = (id: string, patch: Partial<Pip>, label: string) => {
    setLiveTrack(null);
    onPips(
      (list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      label,
    );
  };

  /** Moves a bar along the timeline, or drags one of its ends to use less (or more) of the file. */
  const beginTrackDrag = (
    e: React.PointerEvent,
    t: Pick<
      AudioTrack,
      "id" | "name" | "start" | "end" | "at" | "sourceDuration"
    > & { speed?: number },
    mode: "move" | "left" | "right",
  ) => {
    if (locked) return;
    e.stopPropagation();
    pauseNow();
    setBusy(true);
    const x0 = e.clientX;
    let patch: Partial<AudioTrack> = {};
    // A faster video on top gets through more of its file for every second of the timeline.
    const sp = clipSpeed(t);
    const len = clipLength(t);
    const move = (ev: PointerEvent) => {
      const dt = (ev.clientX - x0) / ppsRef.current;
      if (mode === "move") {
        patch = {
          at: clamp(t.at + dt, 0, Math.max(0, totalRef.current - 0.1)),
        };
      } else if (mode === "left") {
        // The start moves, and the bar keeps its right end where it was.
        const d = clamp(dt, -Math.min(t.start / sp, t.at), len - MIN_TRACK);
        patch = { start: t.start + d * sp, at: t.at + d };
      } else {
        const room = Math.max(MIN_TRACK, totalRef.current - t.at);
        // The bar is drawn no longer than the video, so the end is measured from where the bar ends on screen.
        const shown = Math.min(len, Math.max(0.2, totalRef.current - t.at));
        const end = clamp(
          t.start + (shown + dt) * sp,
          t.start + MIN_TRACK * sp,
          Math.min(t.sourceDuration, t.start + room * sp),
        );
        patch = { end };
      }
      setLiveTrack({ id: t.id, patch });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setBusy(false);
      swallowClick();
      if (Object.keys(patch).length)
        saveTrack(
          t.id,
          patch,
          mode === "move" ? `Moved “${t.name}”` : `Trimmed “${t.name}”`,
        );
      else setLiveTrack(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const addedTrack = (id: string | null) => {
    if (!id) return;
    selectTrack(id);
    setPanel(null);
  };
  const pickPip = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const at = clamp(headRef.current, 0, Math.max(0, totalRef.current - 0.1));
    addedTrack(await onAddPip(file, at));
  };
  const pickMusic = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const at = clamp(headRef.current, 0, Math.max(0, totalRef.current - 0.1));
    addedTrack(await onAddTrack(file, at, false));
  };

  const splitTrack = () => {
    if (!selectedTrack || locked) return;
    const t = selectedTrack;
    const into = headRef.current - t.at;
    const len = t.end - t.start;
    if (into <= MIN_TRACK || into >= len - MIN_TRACK) {
      message.info("Move the playhead inside the audio to cut it there.");
      return;
    }
    pauseNow();
    onTracks(
      (list) =>
        list.flatMap((x) =>
          x.id === t.id
            ? [
                { ...x, end: x.start + into, fadeOut: 0 },
                {
                  ...x,
                  id: uid(),
                  start: x.start + into,
                  at: x.at + into,
                  fadeIn: 0,
                },
              ]
            : [x],
        ),
      `Cut “${t.name}”`,
    );
  };

  /** Cuts the video or picture on top in two at the playhead. */
  const splitPip = () => {
    if (!selectedPip || locked) return;
    const p = selectedPip;
    const into = headRef.current - p.at;
    if (into <= MIN_TRACK || into >= clipLength(p) - MIN_TRACK) {
      message.info("Move the playhead inside it to cut it there.");
      return;
    }
    pauseNow();
    const cut = p.start + into * clipSpeed(p);
    onPips(
      (list) =>
        list.flatMap((x) =>
          x.id === p.id
            ? [
                { ...x, end: cut, fadeOut: undefined, animOut: undefined },
                {
                  ...x,
                  id: uid(),
                  start: cut,
                  at: x.at + into,
                  fadeIn: undefined,
                  animIn: undefined,
                },
              ]
            : [x],
        ),
      `Cut “${p.name}”`,
    );
  };
  /** A copy right after it, or (with no room left) at the same time and a little to the side. */
  const duplicatePip = () => {
    if (!selectedPip || locked) return;
    const p = selectedPip;
    pauseNow();
    const after = p.at + clipLength(p);
    const fits = after < totalRef.current - 0.1;
    const nudge = (v: number) => (v > 0.5 ? v - 0.08 : v + 0.08);
    const copy: Pip = {
      ...p,
      id: uid(),
      layer: undefined,
      ...(fits ? { at: after } : { x: nudge(p.x), y: nudge(p.y) }),
    };
    onPips((list) => [...list, copy], `Duplicated “${p.name}”`);
    selectTrack(copy.id);
  };
  /** Holds the picture under the playhead for a few seconds, between the two halves of the video on top. */
  const freezePip = () => {
    if (!selectedPip || locked) return;
    const p = selectedPip;
    const into = headRef.current - p.at;
    if (into < -0.05 || into > clipLength(p) + 0.05) {
      message.info("Move the playhead inside it to freeze that picture.");
      return;
    }
    pauseNow();
    selectTrack(null);
    onFreezePip(p, clamp(p.start + into * clipSpeed(p), p.start, p.end));
  };
  const reversePip = () => {
    if (!selectedPip || locked) return;
    if (selectedPip.end - selectedPip.start > MAX_REVERSE_SECONDS) {
      message.info(
        `Reverse works on videos up to ${MAX_REVERSE_SECONDS} seconds. Trim or split this one first.`,
      );
      return;
    }
    pauseNow();
    onReversePip(selectedPip);
  };
  /** A quarter turn. The window turns with the picture, so it stays the same size. */
  const rotatePip = () => {
    if (!selectedPip || locked) return;
    const p = selectedPip;
    savePip(
      p.id,
      {
        rotate: (((p.rotate ?? 0) + 90) % 360 || undefined) as Pip["rotate"],
        width: clamp(p.width / pipShape(p), 0.1, 1),
      },
      `Rotated “${p.name}”`,
    );
  };
  /** The clip's own tool panels, working on the video or picture on top. */
  const livePip = (patch: Partial<Pip>) => {
    if (selectedPip) setLiveTrack({ id: selectedPip.id, patch });
  };

  /** Puts the year counter at the start of the video (in place of one that is already there). */
  const addCounter = () => {
    if (locked || clips.length === 0) return;
    pauseNow();
    const year = new Date().getFullYear();
    const counter = { from: year - 20, to: year };
    const o: Overlay = {
      id: uid(),
      kind: "text",
      text: counterLabel(counter),
      counter,
      start: 0,
      duration: Math.min(
        counterSeconds(counter, DEFAULT_COUNTER_FRAMES),
        totalRef.current,
      ),
      x: 0.5,
      y: 0.5,
      size: DEFAULT_COUNTER_SIZE,
      color: "#000000",
      box: false,
    };
    onOverlays(
      (list) => [...list.filter((x) => !x.counter), o],
      "Added a year counter",
    );
    selectOverlay(o.id);
    setPanel({ kind: "counter", owner: o.id });
    moveHead(0);
    setScroll(0);
    previewAt(0);
  };

  /**
   * A video or picture on top, seen as a sticker, so the Motion panel (and the keyframe maths behind it) can be
   * used on it unchanged. Its width stands in for the sticker's size; see-through-ness is left out of keyframes.
   */
  const pipAsMotion = (p: Pip): Overlay =>
    ({
      id: p.id,
      kind: "sticker",
      text: "",
      start: p.at,
      duration: pipLength(p),
      x: p.x,
      y: p.y,
      size: p.width,
      opacity: 1,
      color: "#ffffff",
      box: false,
      to: p.to
        ? {
            x: p.to.x,
            y: p.to.y,
            size: p.to.width,
            opacity: 1,
            ease: p.to.ease,
          }
        : undefined,
      keys: p.keys?.map((k) => ({
        at: k.at,
        x: k.x,
        y: k.y,
        size: k.width,
        opacity: 1,
        ease: k.ease,
      })),
      animIn: p.animIn,
      animOut: p.animOut,
    }) as Overlay;

  /** What the Motion panel changed, back in the words a video or picture on top uses. */
  const motionAsPip = (patch: Partial<Overlay>): Partial<Pip> => {
    const out: Partial<Pip> = {};
    if (patch.x !== undefined) out.x = patch.x;
    if (patch.y !== undefined) out.y = patch.y;
    if (patch.size !== undefined) out.width = patch.size;
    if ("to" in patch)
      out.to = patch.to
        ? {
            x: patch.to.x,
            y: patch.to.y,
            width: patch.to.size,
            ease: patch.to.ease,
          }
        : undefined;
    if ("keys" in patch)
      out.keys = patch.keys?.map((k) => ({
        at: k.at,
        x: k.x,
        y: k.y,
        width: k.size,
        ease: k.ease,
      }));
    return out;
  };

  /** The other texts (not the year counter) that "Style all" would change. */
  const otherTexts = (src: Overlay | null) =>
    src && src.kind === "text" && !src.counter
      ? shownOverlays.filter(
          (o) => o.kind === "text" && !o.counter && o.id !== src.id,
        )
      : [];

  /** Copies the look, animation and/or place of the selected text onto every other text, as one undo step. */
  const styleAll = (parts: StyleParts, only: string[]) => {
    const src = selectedOverlay;
    if (!src || locked) return;
    const patch: Partial<Overlay> = {};
    if (parts.look) {
      patch.size = src.size;
      patch.color = src.color;
      patch.box = src.box;
      patch.font = src.font;
      patch.bold = src.bold;
      patch.italic = src.italic;
      patch.align = src.align;
      patch.opacity = src.opacity;
      patch.strokeColor = src.strokeColor;
      patch.strokeWidth = src.strokeWidth;
      patch.boxColor = src.boxColor;
      patch.boxOpacity = src.boxOpacity;
    }
    if (parts.anim) {
      patch.animIn = src.animIn;
      patch.animOut = src.animOut;
    }
    if (parts.place) {
      patch.x = src.x;
      patch.y = src.y;
      patch.to = src.to;
      patch.keys = src.keys;
    }
    const ids = new Set(
      otherTexts(src)
        .map((o) => o.id)
        .filter((id) => only.includes(id)),
    );
    setStyleAllOpen(false);
    if (ids.size === 0) return;
    onOverlays(
      (list) => list.map((o) => (ids.has(o.id) ? { ...o, ...patch } : o)),
      `Styled ${ids.size} text${ids.size === 1 ? "" : "s"} like this one`,
    );
    void message.success(
      `Styled ${ids.size} other text${ids.size === 1 ? "" : "s"}.`,
    );
  };

  const addOverlay = (kind: Overlay["kind"], text: string) => {
    if (locked) return;
    pauseNow();
    const len = Math.min(3, Math.max(totalRef.current, MIN_OVERLAY_SECONDS));
    const start = clamp(
      headRef.current,
      0,
      Math.max(0, totalRef.current - len),
    );
    const o: Overlay = {
      id: uid(),
      kind,
      text,
      start,
      duration: Math.max(
        MIN_OVERLAY_SECONDS,
        Math.min(len, totalRef.current - start),
      ),
      x: 0.5,
      y: kind === "text" ? 0.78 : 0.5,
      size: kind === "text" ? DEFAULT_TEXT_SIZE : DEFAULT_STICKER_SIZE,
      color: "#ffffff",
      box: false,
    };
    onOverlays(
      (list) => [...list, o],
      kind === "text" ? "Added text" : "Added sticker",
    );
    setSelectedOverlayId(o.id);
    setSelectedId(null);
    setSelectedTrackId(null);
    // Make sure it is on screen where the playhead is.
    if (
      start > headRef.current + 1e-6 ||
      start + o.duration <= headRef.current
    ) {
      moveHead(start);
      setScroll(start);
      previewAt(start);
    }
    setPanel(kind === "text" ? { kind: "overlay", owner: o.id } : null);
  };

  /** Cues become texts along the bottom, timed like the cues (one undo step). Returns how many were added. */
  /**
   * The subtitles already on the timeline: the ones a set of subtitles made (`sub`), and -- for projects made
   * before that mark existed -- texts that still look like them (boxed, small, along the bottom).
   */
  const subtitlesNow = () =>
    overlays.filter(
      (o) =>
        o.kind === "text" &&
        !o.counter &&
        (o.sub === true ||
          (o.box && o.y > 0.8 && Math.abs(o.size - SUBTITLE_SIZE) < 0.006)),
    );

  const addCues = (all: Cue[], replace = false) => {
    const end = totalRef.current;
    // Laid out first, so two subtitles are never on screen at once (they would be drawn on top of each other).
    const cues = spreadCues(all, end);
    if (cues.length === 0) return 0;
    const made: Overlay[] = cues.map((c) => ({
      id: uid(),
      kind: "text",
      text: c.text,
      start: c.start,
      duration: Math.max(MIN_OVERLAY_SECONDS, c.end - c.start),
      x: 0.5,
      y: 0.88,
      size: SUBTITLE_SIZE,
      color: "#ffffff",
      box: true,
      bold: true,
      boxColor: "#000000",
      boxOpacity: 0.55,
      sub: true,
    }));
    const gone = replace ? new Set(subtitlesNow().map((o) => o.id)) : null;
    onOverlays(
      (list) => [
        ...(gone ? list.filter((o) => !gone.has(o.id)) : list),
        ...made,
      ],
      gone && gone.size > 0
        ? `Replaced the subtitles with ${made.length}`
        : `Added ${made.length} subtitles`,
    );
    return made.length;
  };

  /**
   * Subtitles are all in the same place on the picture, so a second set drawn over the first is unreadable.
   * When some are already there the choice is offered; with none it goes straight in.
   */
  const [subAsk, setSubAsk] = useState<{
    count: number;
    add: (replace: boolean) => void;
  } | null>(null);
  const withSubtitleCheck = (add: (replace: boolean) => void) => {
    const already = subtitlesNow().length;
    if (already === 0) add(false);
    else setSubAsk({ count: already, add });
  };

  /** An .srt file becomes subtitles. */
  const importSubtitles = async (file: File) => {
    if (locked) return;
    let cues: Cue[];
    try {
      cues = parseSrt(await file.text());
    } catch {
      cues = [];
    }
    withSubtitleCheck((replace) => {
      const added = addCues(cues, replace);
      if (added === 0) {
        message.info(
          "No subtitles found in that file, or they come after the end of the video.",
        );
        return;
      }
      message.success(`Added ${added} subtitles.`);
      setPanel(null);
    });
  };

  // Captions made from the speech, on this device. Closing the panel (or Cancel) stops it.
  const [captionBusy, setCaptionBusy] = useState<{
    message: string;
    fraction: number;
  } | null>(null);
  const captionAbort = useRef<AbortController | null>(null);
  const loadCaptions = async () => {
    captionsModule ??=
      process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
        ? await import("@/lib/video/captions")
        : null;
    return captionsModule;
  };
  const prepareCaptions = useCallback((model: CaptionModel) => {
    void loadCaptions().then((m) => m?.prepareCaptions(model));
  }, []);
  // The speech model is kept loaded between runs; closing the editor lets it go.
  useEffect(() => () => captionsModule?.releaseCaptions(), []);
  const makeCaptions = async (options: CaptionOptions) => {
    if (locked || captionAbort.current) return;
    const ctrl = new AbortController();
    captionAbort.current = ctrl;
    setCaptionBusy({ message: "Starting…", fraction: 0 });
    try {
      const mod = await loadCaptions();
      if (!mod) return;
      const { cues, language } = await mod.transcribeClips(
        clips,
        options,
        (m, f) => setCaptionBusy({ message: m, fraction: f }),
        ctrl.signal,
      );
      const name = language.charAt(0).toUpperCase() + language.slice(1);
      withSubtitleCheck((replace) => {
        const added = addCues(cues, replace);
        if (added === 0) message.info("No speech was found in this video.");
        else if (options.model !== "best" && NEEDS_BEST.has(language)) {
          // The smaller models write these languages in English: say so, and how to get the real words.
          message.warning({
            content: `The speech sounds like ${name}. Fast and Better write it in English; choose Best to get ${name} captions.`,
            duration: 8,
          });
        } else {
          message.success(
            `Added ${added} ${name} captions. Edit any of them like a text.`,
          );
          setPanel(null);
        }
      });
    } catch (err) {
      if ((err as Error).name !== "AbortError")
        message.error(
          err instanceof Error
            ? err.message
            : "Couldn't make captions on this device.",
        );
    } finally {
      captionAbort.current = null;
      setCaptionBusy(null);
    }
  };

  const exportSubtitles = () => {
    const text = toSrt(overlays);
    if (!text) return;
    downloadBlob(
      new Blob([text], { type: "application/x-subrip" }),
      "subtitles.srt",
    );
  };

  /** Saves a change to one overlay as one undo step. */
  const saveOverlay = (id: string, patch: Partial<Overlay>, label: string) => {
    setLiveOverlay(null);
    onOverlays(
      (list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      label,
    );
  };

  /** Tapping a text or sticker brings the playhead into the stretch where it shows. */
  const showOverlayAtHead = (o: Overlay) => {
    if (headRef.current >= o.start && headRef.current < o.start + o.duration)
      return;
    moveHead(o.start);
    setScroll(o.start);
    previewAt(o.start);
  };

  /** Moves a text or sticker on the timeline, or drags one of its ends to change how long it shows. */
  const beginOverlayDrag = (
    e: React.PointerEvent,
    o: Overlay,
    mode: "move" | "left" | "right",
  ) => {
    if (locked) return;
    e.stopPropagation();
    pauseNow();
    setBusy(true);
    const x0 = e.clientX;
    let patch: Partial<Overlay> = {};
    const end0 = o.start + o.duration;
    const move = (ev: PointerEvent) => {
      const dt = (ev.clientX - x0) / ppsRef.current;
      if (mode === "move")
        patch = {
          start: clamp(
            o.start + dt,
            0,
            Math.max(0, totalRef.current - o.duration),
          ),
        };
      else if (mode === "left") {
        const start = clamp(o.start + dt, 0, end0 - MIN_OVERLAY_SECONDS);
        patch = { start, duration: end0 - start };
      } else
        patch = {
          duration: clamp(
            o.duration + dt,
            MIN_OVERLAY_SECONDS,
            Math.max(MIN_OVERLAY_SECONDS, totalRef.current - o.start),
          ),
        };
      setLiveOverlay({ id: o.id, patch });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setBusy(false);
      swallowClick();
      if (Object.keys(patch).length)
        saveOverlay(
          o.id,
          patch,
          mode === "move"
            ? "Moved a text or sticker"
            : "Changed how long it shows",
        );
      else setLiveOverlay(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // A small panel takes the toolbar's place. It belongs to what was selected when it opened (a clip, a text or
  // nothing), so it disappears by itself when the selection changes.
  type PanelKind =
    | "speed"
    | "duration"
    | "volume"
    | "fade"
    | "filter"
    | "adjust"
    | "transition"
    | "overlay"
    | "stickers"
    | "track"
    | "pip"
    | "ratio"
    | "chroma"
    | "blend"
    | "motion"
    | "pipmotion"
    | "keys"
    | "place"
    | "mask"
    | "addaudio"
    | "voice"
    | "cover"
    | "subtitles"
    | "animate"
    | "counter"
    | "ramp"
    | "silence";
  const [cropId, setCropId] = useState<string | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [styleAllOpen, setStyleAllOpen] = useState(false);
  // "Delete" always asks first; `run` does the removal once the user confirms.
  const [asking, setAsking] = useState<{
    title: string;
    subject: string;
    run: () => void;
  } | null>(null);
  const askDelete = (title: string, subject: string, run: () => void) =>
    setAsking({ title, subject, run });
  const [moreOpen, setMoreOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [pipPanelKey, setPipPanelKey] = useState(0);
  const [panel, setPanel] = useState<{
    kind: PanelKind;
    owner: string | null;
  } | null>(null);
  const currentOwner =
    selectedId ?? selectedOverlayId ?? selectedTrackId ?? null;
  const openPanel = panel && panel.owner === currentOwner ? panel.kind : null;

  // Phone Back, one step at a time: first the open panel closes, then the selected item is let go
  // (back to the main tools), and only then is the editor left. Two layers, so each step has its own Back.
  useBackLayer(!!currentOwner, () => {
    setSelectedId(null);
    setSelectedOverlayId(null);
    setSelectedTrackId(null);
  });
  useBackLayer(!!openPanel, () => setPanel(null));

  // Pictures for the Blend tiles: the main video where the window begins, and the window itself.
  const blendPip = openPanel === "blend" ? selectedPip : null;
  // A plain number, so the pictures are worked out again only when the window moves in time.
  const blendAt = blendPip ? Number(blendPip.at) : undefined;
  const blendBase = useMemo(() => {
    if (blendAt === undefined) return undefined;
    const starts = clipStarts(clips);
    for (const [k, c] of clips.entries()) {
      const t = starts[k];
      const len = slotLength(clips, k);
      if (blendAt < t + len || c === clips[clips.length - 1]) {
        const shots = thumbs[c.fileId] ?? [];
        const src = c.start + Math.max(0, blendAt - t) * clipSpeed(c);
        const i = Math.floor(
          (src / Math.max(0.01, c.sourceDuration)) * shots.length,
        );
        return shots[clamp(i, 0, shots.length - 1)];
      }
    }
    return undefined;
  }, [blendAt, clips, thumbs]);
  // Links to the stored pictures on top, for the Blend tiles and the Layers list (loaded while one is open).
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const needImages =
    openPanel === "blend" || openPanel === "filter" || layersOpen;
  const imageIds = shownPips
    .filter((p) => p.kind === "image")
    .map((p) => p.fileId)
    .join("|");
  useEffect(() => {
    if (!needImages || !imageIds) return;
    let alive = true;
    for (const id of imageIds.split("|"))
      void player
        .fileUrl(id)
        .then(
          (url) =>
            alive && setImageUrls((m) => (m[id] ? m : { ...m, [id]: url })),
        )
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [needImages, imageIds, player]);
  /** A small picture of a video or picture on top. */
  const pipThumb = (p: Pip) => {
    if (p.kind === "image") return imageUrls[p.fileId];
    const shots = thumbs[p.fileId] ?? [];
    const i = Math.floor(
      (p.start / Math.max(0.01, p.sourceDuration)) * shots.length,
    );
    return shots[clamp(i, 0, shots.length - 1)];
  };
  const blendTop = blendPip ? pipThumb(blendPip) : undefined;
  // The Layers list: everything on top, the front one first.
  const layerRows: LayerRow[] = stackOf(shownPips, shownOverlays)
    .reverse()
    .map((l) =>
      l.kind === "pip"
        ? {
            id: l.id,
            kind: l.item.kind === "image" ? "image" : "video",
            name: l.item.name,
            from: l.item.at,
            to: l.item.at + clipLength(l.item),
            thumb: pipThumb(l.item),
          }
        : {
            id: l.id,
            kind: l.item.kind,
            name: l.item.text.trim() || "Empty text",
            from: l.item.start,
            to: l.item.start + l.item.duration,
          },
    );
  // Leaving the editor forgets the toolbar position, so the next project starts at the beginning.
  useEffect(
    () => () => {
      toolScroll.main = 0;
      toolScroll.overlay = 0;
    },
    [],
  );
  const showPanel = (kind: PanelKind) =>
    setPanel({ kind, owner: currentOwner });

  const removeSelected = () => {
    if (!selected) return;
    pauseNow();
    const clip = selected;
    askDelete("Delete this clip?", clip.name, () => {
      setSelectedId(null);
      onDelete(clip);
    });
  };

  const slide = (k: number): number => {
    if (!moving) return 0;
    const from = lays.findIndex((l) => l.clip.id === moving.id);
    if (from < 0) return 0;
    if (k === from) return moving.dx;
    const w = lays[from].len * pps;
    if (from < moving.to && k > from && k <= moving.to) return -w;
    if (from > moving.to && k >= moving.to && k < from) return w;
    return 0;
  };

  /* The toolbar: the everyday tools stay in the row; the rest are in the More panel. */
  const toolSplit = (
    <Tool
      label="Split"
      icon={<SplitCellsOutlined />}
      onClick={split}
      off={locked || !canSplit}
      alwaysTappable
    />
  );
  const toolTrim = (
    <Tool
      label="Trim"
      icon={<ScissorOutlined />}
      onClick={() => selected && onOpenSheet(selected)}
      off={locked || !selected}
    />
  );
  // A photo has no speed: it has a length to choose instead.
  const toolSpeed = selected?.still ? (
    <Tool
      label="Duration"
      icon={<FieldTimeOutlined />}
      onClick={() => showPanel("duration")}
      off={locked}
    />
  ) : (
    <Tool
      label="Speed"
      icon={<DashboardOutlined />}
      onClick={() => showPanel("speed")}
      off={locked || !selected}
      active={!!selected && clipSpeed(selected) !== 1}
    />
  );
  const toolRamp = (
    <Tool
      label="Ramp"
      icon={<LineChartOutlined />}
      onClick={() => showPanel("ramp")}
      off={locked || !selected || !!selected.still}
    />
  );
  const toolVolume = (
    <Tool
      label="Volume"
      icon={
        selected && selected.volume === 0 ? (
          <AudioMutedOutlined />
        ) : (
          <SoundOutlined />
        )
      }
      onClick={() => showPanel("volume")}
      off={locked || !selected || !!selected.still}
      active={!!selected && selected.volume !== 1}
    />
  );
  const toolSilence = (
    <Tool
      label="Silences"
      icon={<FieldTimeOutlined />}
      onClick={() => showPanel("silence")}
      off={locked || !selected || !!selected.still}
    />
  );
  const toolFade = (
    <Tool
      label="Fade"
      icon={<BulbOutlined />}
      onClick={() => showPanel("fade")}
      off={locked || !selected}
      active={!!selected && (selected.fadeIn > 0 || selected.fadeOut > 0)}
    />
  );
  const toolFilter = (
    <Tool
      label="Filter"
      icon={<BgColorsOutlined />}
      onClick={() => showPanel("filter")}
      off={locked || !selected}
      active={!!selected?.filter}
    />
  );
  const toolAdjust = (
    <Tool
      label="Adjust"
      icon={<SlidersOutlined />}
      onClick={() => showPanel("adjust")}
      off={locked || !selected}
      active={!!selected?.adjust}
    />
  );
  const toolTransition = (
    <Tool
      label="Transition"
      icon={<BlockOutlined />}
      onClick={() => {
        if (selected && selected.id === clips[clips.length - 1]?.id) {
          message.info(
            "A transition goes between two clips. Pick a clip that has another clip after it.",
          );
          return;
        }
        showPanel("transition");
      }}
      off={locked || !selected}
      active={!!selected?.transition}
      alwaysTappable
    />
  );
  const toolCover = (
    <Tool
      label="Cover"
      icon={<CameraOutlined />}
      onClick={() => {
        setSelectedId(null);
        setPanel({ kind: "cover", owner: null });
      }}
      off={locked || clips.length === 0}
      active={!!cover}
    />
  );
  const toolSubtitles = (
    <Tool
      label="Subtitles"
      icon={<CommentOutlined />}
      onClick={() => {
        setSelectedId(null);
        selectOverlay(null);
        setPanel({ kind: "subtitles", owner: null });
      }}
      off={locked || clips.length === 0}
    />
  );
  const toolTemplates = (
    <Tool
      label="Templates"
      icon={<AppstoreAddOutlined />}
      onClick={() => setTemplatesOpen(true)}
      off={locked || clips.length === 0}
    />
  );
  const toolShape = (
    <Tool
      label="Shape"
      icon={<BorderOutlined />}
      onClick={() => showPanel("ratio")}
      off={locked}
      active={ratio !== "original"}
    />
  );
  const toolOverlay = (
    <Tool
      label="Overlay"
      icon={<PictureOutlined />}
      onClick={() => pipInput.current?.click()}
      off={locked || clips.length === 0}
      active={shownPips.length > 0}
    />
  );
  const toolLayers = (
    <Tool
      label="Layers"
      icon={<LayersIcon />}
      onClick={() => setLayersOpen(true)}
      off={locked || layerRows.length < 2}
    />
  );
  const toolAudio = (
    <Tool
      label="Audio"
      icon={<CustomerServiceOutlined />}
      onClick={() => {
        setSelectedId(null);
        setPanel({ kind: "addaudio", owner: null });
      }}
      off={locked || clips.length === 0}
      active={shownTracks.length > 0}
    />
  );
  const toolText = (
    <Tool
      label="Text"
      icon={<FontSizeOutlined />}
      onClick={() => addOverlay("text", "")}
      off={locked}
    />
  );
  const toolSticker = (
    <Tool
      label="Sticker"
      icon={<SmileOutlined />}
      onClick={() => {
        setSelectedId(null);
        setPanel({ kind: "stickers", owner: null });
      }}
      off={locked}
    />
  );
  const toolCrop = (
    <Tool
      label="Crop"
      icon={<GatewayOutlined />}
      onClick={() => {
        if (!selected) return;
        player.stop();
        setCropId(selected.id);
      }}
      off={locked || !selected}
      active={!!selected?.crop}
    />
  );
  const toolFreeze = (
    <Tool
      label="Freeze"
      icon={<PauseCircleOutlined />}
      onClick={() => {
        if (locked || !here) return;
        pauseNow();
        setSelectedId(null);
        onFreeze(
          here.clip,
          here.clip.start + here.offset * clipSpeed(here.clip),
        );
      }}
      off={locked || !here || !!here.clip.still}
      alwaysTappable
    />
  );
  const toolReverse = (
    <Tool
      label="Reverse"
      icon={<BackwardOutlined />}
      onClick={() => {
        if (!selected) return;
        if (selected.end - selected.start > MAX_REVERSE_SECONDS) {
          message.info(
            `Reverse works on clips up to ${MAX_REVERSE_SECONDS} seconds. Trim or split this clip first.`,
          );
          return;
        }
        pauseNow();
        onReverse(selected);
      }}
      off={locked || !selected || !!selected.still}
      alwaysTappable
    />
  );
  const toolRotate = (
    <Tool
      label="Rotate"
      icon={<RotateRightOutlined />}
      onClick={() =>
        selected &&
        onEdit(
          selected,
          {
            rotate: (((selected.rotate ?? 0) + 90) % 360 || 0) as
              0 | 90 | 180 | 270,
          },
          `Rotated “${selected.name}”`,
        )
      }
      off={locked || !selected}
      active={!!selected && (selected.rotate ?? 0) !== 0}
    />
  );
  const toolMirror = (
    <Tool
      label="Mirror"
      icon={<SwapOutlined />}
      onClick={() =>
        selected &&
        onEdit(
          selected,
          { flip: selected.flip ? undefined : true },
          `Mirrored “${selected.name}”`,
        )
      }
      off={locked || !selected}
      active={!!selected?.flip}
    />
  );
  const toolFill = (
    <Tool
      label={selected?.fill ? "Fit" : "Fill"}
      icon={selected?.fill ? <CompressOutlined /> : <ExpandOutlined />}
      onClick={() =>
        selected &&
        onEdit(
          selected,
          { fill: selected.fill ? undefined : true },
          `${selected.fill ? "Fit" : "Filled"} “${selected.name}”`,
        )
      }
      off={locked || !selected}
      active={!!selected?.fill}
    />
  );
  const toolDuplicate = (
    <Tool
      label="Duplicate"
      icon={<CopyOutlined />}
      onClick={() => selected && onDuplicate(selected)}
      off={locked || !selected}
    />
  );
  /** The stretch of the video one layer covers, and how far the playhead is into it. */
  const selectedLay = selected
    ? (lays.find((l) => l.clip.id === selected.id) ?? null)
    : null;
  const toolReplace = (
    <Tool
      label="Replace"
      icon={<SwapOutlined />}
      onClick={() => selected && onReplace("clip", selected.id)}
      off={locked || !selected}
    />
  );
  const toolMask = (
    <Tool
      label="Mask"
      icon={<BorderOuterOutlined />}
      onClick={() => showPanel("mask")}
      off={locked || !selected}
      active={!!selected?.mask}
    />
  );
  const toolKeys = (
    <Tool
      label="Keyframes"
      icon={<KeyframeIcon />}
      onClick={() => showPanel("keys")}
      off={locked || !selected}
      active={hasKeys(selected?.kf)}
    />
  );

  const toolRename = (
    <Tool
      label="Rename"
      icon={<EditOutlined />}
      onClick={() => selected && onRename(selected)}
      off={locked || !selected}
    />
  );
  const toolDelete = (
    <Tool
      label="Delete"
      icon={<DeleteOutlined />}
      onClick={removeSelected}
      off={locked || !selected}
      danger
    />
  );
  const toolAdd = (
    <Tool label="Add" icon={<PlusOutlined />} onClick={onAdd} off={locked} />
  );
  const moreGroups = [
    {
      title: "Clip",
      tools: [
        toolRename,
        toolRamp,
        toolSilence,
        toolFade,
        toolAdjust,
        toolTransition,
        toolCrop,
        toolFreeze,
        toolReverse,
        toolRotate,
        toolMirror,
        toolFill,
        toolDuplicate,
      ],
    },
    { title: "Add", tools: [toolOverlay, toolSticker, toolSubtitles] },
    {
      title: "Video",
      tools: [toolTemplates, toolShape, toolCover, toolLayers],
    },
  ];
  // The tools of a video or picture on top that are not in its toolbar row.
  const pipMoreGroups = selectedPip
    ? [
        {
          title: selectedPip.kind === "image" ? "Picture" : "Video",
          tools: [
            <Tool
              key="fade"
              label="Fade"
              icon={<BulbOutlined />}
              onClick={() => showPanel("fade")}
              off={locked}
              active={!!selectedPip.fadeIn || !!selectedPip.fadeOut}
            />,
            <Tool
              key="animate"
              label="Animate"
              icon={<PlayCircleOutlined />}
              onClick={() => showPanel("animate")}
              off={locked}
              active={!!selectedPip.animIn || !!selectedPip.animOut}
            />,
            <Tool
              key="adjust"
              label="Adjust"
              icon={<SlidersOutlined />}
              onClick={() => showPanel("adjust")}
              off={locked}
              active={!!selectedPip.adjust}
            />,
            <Tool
              key="crop"
              label="Crop"
              icon={<GatewayOutlined />}
              onClick={() => {
                player.stop();
                setCropPipId(selectedPip.id);
              }}
              off={locked}
              active={!!selectedPip.crop}
            />,
            <Tool
              key="freeze"
              label="Freeze"
              icon={<PauseCircleOutlined />}
              onClick={freezePip}
              off={locked || selectedPip.kind === "image"}
            />,
            <Tool
              key="reverse"
              label="Reverse"
              icon={<BackwardOutlined />}
              onClick={reversePip}
              off={locked || selectedPip.kind === "image"}
            />,
            <Tool
              key="rotate"
              label="Rotate"
              icon={<RotateRightOutlined />}
              onClick={rotatePip}
              off={locked}
              active={!!selectedPip.rotate}
            />,
            <Tool
              key="mirror"
              label="Mirror"
              icon={<SwapOutlined />}
              onClick={() =>
                savePip(
                  selectedPip.id,
                  { flip: selectedPip.flip ? undefined : true },
                  `Mirrored “${selectedPip.name}”`,
                )
              }
              off={locked}
              active={!!selectedPip.flip}
            />,
            <Tool
              key="duplicate"
              label="Duplicate"
              icon={<CopyOutlined />}
              onClick={duplicatePip}
              off={locked}
            />,
          ],
        },
        {
          title: "Overlay",
          tools: [
            ...(selectedPip.kind === "image"
              ? [
                  <Tool
                    key="cutout"
                    label="Cut out"
                    icon={<ScissorOutlined />}
                    onClick={() => onCutOutPip(selectedPip)}
                    off={locked}
                  />,
                ]
              : []),
            <Tool
              key="pipmotion"
              label="Motion"
              icon={<DragOutlined />}
              onClick={() => showPanel("pipmotion")}
              off={locked}
              active={!!selectedPip.to}
            />,
            <Tool
              key="chroma"
              label="Green screen"
              icon={<BgColorsOutlined />}
              onClick={() => showPanel("chroma")}
              off={locked}
              active={!!selectedPip.chroma}
            />,
            <Tool
              key="blend"
              label="Blend"
              icon={<SwitcherOutlined />}
              onClick={() => showPanel("blend")}
              off={locked}
              active={!!selectedPip.blend && selectedPip.blend !== "normal"}
            />,
            <Tool
              key="layers"
              label="Layers"
              icon={<LayersIcon />}
              onClick={() => setLayersOpen(true)}
              off={locked || layerRows.length < 2}
            />,
          ],
        },
      ]
    : [];
  /** The layer the times after the dot belong to: whichever one is chosen. */
  const pickedSpan = selectedPip
    ? { at: selectedPip.at, len: pipLength(selectedPip) }
    : selectedTrack
      ? {
          at: selectedTrack.at,
          len: Math.max(0.01, selectedTrack.end - selectedTrack.start),
        }
      : selectedOverlay
        ? { at: selectedOverlay.start, len: selectedOverlay.duration }
        : selectedLay
          ? { at: selectedLay.t0, len: selectedLay.len }
          : null;

  const moreActive = moreGroups.some((g) =>
    g.tools.some((t) => t.props.active),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Picture: tap it to play or pause */}
      {/* `isolate`: the windows, texts and stickers are stacked by z-index inside the picture only. */}
      <div
        ref={stageBox}
        className="relative isolate min-h-[120px] flex-1 overflow-hidden rounded-2xl bg-canvas"
      >
        <VideoStage player={player} aspect={aspect} fill />
        {/* Tapping the picture plays or pauses. It lies under the windows, text and stickers, so those can be grabbed. */}
        <button
          type="button"
          aria-label={following ? "Pause" : "Play"}
          onClick={togglePlay}
          className="absolute inset-0 cursor-pointer border-0 bg-transparent"
        />
        <PipLayer
          player={player}
          pips={shownPips}
          aspect={aspect}
          selectedId={selectedTrackId}
          interactive={!following && !locked}
          z={zOrder}
          busy={busyPip}
          onGrab={(id) => {
            if (id !== selectedTrackId) selectTrack(id);
            // An open size panel saves its own changes first, so the two never undo each other.
            else setPipPanelKey((k) => k + 1);
          }}
          onChange={(id, patch, done) => {
            if (!done) setLiveTrack({ id, patch });
            else
              savePip(
                id,
                patch,
                `Moved “${pips.find((p) => p.id === id)?.name ?? "video"}”`,
              );
          }}
        />
        <OverlayLayer
          overlays={shownOverlays}
          time={headT}
          aspect={aspect}
          selectedId={selectedOverlayId}
          z={zOrder}
          interactive={!following && !locked}
          clock={following ? clock : undefined}
          onSelect={selectOverlay}
          onMove={(id, x, y, done) =>
            done
              ? saveOverlay(id, { x, y }, "Moved a text or sticker")
              : setLiveOverlay({ id, patch: { x, y } })
          }
        />
        {/* Fills the screen with the picture. Sits above the tap-to-play layer so it can be reached. */}
        <button
          type="button"
          onClick={toggleFullScreen}
          aria-label={fullScreen ? "Leave full screen" : "Fill the screen"}
          className="absolute left-2 top-2 z-30 grid h-9 w-9 cursor-pointer place-items-center rounded-lg border-0 bg-stage-button text-tool-icon text-stage-button-fg"
        >
          {fullScreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
        </button>
      </div>

      {/* Controls: time, play, undo / redo */}
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center">
        <div className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-timecode tabular-nums text-muted">
          <span className="shrink-0">
            <span className="font-semibold text-fg">
              {formatTime(headT, true)}
            </span>
            {" / "}
            {formatTime(total, true)}
          </span>
          {/* Where the chosen layer begins and how long it runs, the way a cutting app shows it. */}
          {pickedSpan && (
            <>
              <span aria-hidden className="shrink-0 opacity-50">
                ·
              </span>
              <span className="shrink-0" title="Starts at">
                {formatTime(pickedSpan.at, true)}
              </span>
              <span aria-hidden className="shrink-0 opacity-50">
                ·
              </span>
              <span className="shrink-0" title="Length">
                {formatTime(pickedSpan.len, true)}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepFrame(-1)}
            aria-label="Back one frame"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-tool-icon text-fg"
          >
            <StepBackwardOutlined />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={following ? "Pause" : "Play"}
            className="grid h-11 w-11 cursor-pointer place-items-center rounded-full border-0 text-transport-icon text-brand-contrast"
            style={{
              background: "var(--brand-grad)",
              boxShadow:
                "0 4px 12px color-mix(in srgb, var(--brand) 32%, transparent)",
            }}
          >
            {following ? <PauseOutlined /> : <CaretRightFilled />}
          </button>
          <button
            type="button"
            onClick={() => stepFrame(1)}
            aria-label="Forward one frame"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-tool-icon text-fg"
          >
            <StepForwardOutlined />
          </button>
        </div>
        <div className="flex items-center justify-end gap-1">
          {(
            [
              ["Undo", undo, <UndoOutlined key="u" />],
              ["Redo", redo, <RedoOutlined key="r" />],
            ] as const
          ).map(([word, h, icon]) => {
            const off = !h.label || locked;
            return (
              <button
                key={word}
                type="button"
                onClick={h.onClick}
                disabled={off}
                aria-label={h.label ? `${word}: ${h.label}` : word}
                className="relative grid h-10 w-10 place-items-center rounded-xl border-0 bg-transparent text-transport-icon text-fg"
                style={{
                  cursor: off ? "not-allowed" : "pointer",
                  opacity: off ? 0.35 : 1,
                }}
              >
                {icon}
                {h.count > 0 && !off && (
                  <span
                    className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-badge-sm font-bold leading-none tabular-nums text-brand-contrast"
                    style={{ background: "var(--brand)" }}
                  >
                    {h.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Timeline: scrolls under the fixed playhead */}
      <div
        className="relative shrink-0 overflow-hidden rounded-xl border border-line bg-surface"
        style={{
          height:
            RULER_H +
            TRACK_H +
            20 +
            (overlays.length ? rows.count * OVERLAY_ROW + 6 : 0) +
            lanesH,
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          ref={scroller}
          onScroll={onScroll}
          onPointerDown={() => pauseNow()}
          onClick={() => {
            if (suppressClick.current) return;
            setSelectedId(null);
            setSelectedOverlayId(null);
            setSelectedTrackId(null);
          }}
          className="h-full overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ touchAction: "pan-x" }}
          aria-label="Timeline"
        >
          <div
            className="relative h-full"
            style={{ width: width + total * pps }}
          >
            {/* ruler */}
            {ticks.map((t) => (
              <div
                key={t}
                className="absolute top-0 text-ruler leading-none tabular-nums text-muted"
                style={{ left: pad + t * pps, paddingTop: 4 }}
              >
                <span className="block h-1.5 w-px bg-line" />
                <span className="ml-1 block -translate-y-[7px] pl-0.5">
                  {formatTime(t)}
                </span>
              </div>
            ))}

            {/* cover: the picture of the video, at the far left of the timeline (tap to change it, the eye shows it whole) */}
            {clips.length > 0 && (
              <div
                className="absolute"
                // A fixed box the same height as a clip's tile, set just before the first clip with a small
                // breath between them: adding texts or subtitles makes the timeline taller, and the cover must
                // not grow with it.
                style={{
                  left: Math.max(
                    0,
                    pad -
                      COVER_GAP -
                      Math.min(COVER_W, Math.max(40, pad - COVER_GAP)),
                  ),
                  top: RULER_H + 6,
                  height: TRACK_H,
                  width: Math.min(COVER_W, Math.max(40, pad - COVER_GAP)),
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setSelectedId(null);
                    setPanel({ kind: "cover", owner: null });
                  }}
                  aria-label={cover ? "Edit the cover" : "Add a cover"}
                  className="group relative block h-full w-full cursor-pointer overflow-hidden rounded-track border border-line bg-soft p-0 shadow-sm disabled:cursor-default"
                >
                  {coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link
                    <img
                      src={coverUrl}
                      alt=""
                      draggable={false}
                      className="absolute inset-0 h-full w-full select-none object-cover"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center pb-4 text-metric text-muted">
                      <PlusOutlined />
                    </span>
                  )}
                  {coverUrl ? (
                    <span
                      className="absolute bottom-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-thumb-badge text-caption text-thumb-badge-fg"
                      aria-hidden
                    >
                      <EditOutlined />
                    </span>
                  ) : (
                    <span className="absolute inset-x-0 bottom-2 text-center text-hint font-semibold leading-none text-muted">
                      Cover
                    </span>
                  )}
                </button>
                {coverUrl && (
                  <button
                    type="button"
                    onClick={() => setCoverOpen(true)}
                    aria-label="Preview the cover picture"
                    title="Preview"
                    className="absolute bottom-1.5 left-1.5 grid h-6 w-6 cursor-pointer place-items-center rounded-full border-0 bg-thumb-badge p-0 text-caption text-thumb-badge-fg"
                  >
                    <EyeOutlined />
                  </button>
                )}
                {coverUrl && (
                  <CoverPopup
                    url={coverUrl}
                    open={coverOpen}
                    onClose={() => setCoverOpen(false)}
                  />
                )}
              </div>
            )}

            {/* clips */}
            <div
              className="absolute flex"
              style={{ left: pad, top: RULER_H + 6, height: TRACK_H }}
            >
              {lays.map((l, k) => {
                const { clip } = l;
                const isSel = clip.id === selectedId;
                const d = draft && draft.id === clip.id ? draft : null;
                const vs = d ? d.start : clip.start;
                const ve = d ? d.end : clip.end;
                const sp = clipSpeed(clip);
                const slotW = l.len * pps;
                const left = ((vs - clip.start) / sp) * pps;
                // The end that the next clip starts over (a cross-dissolve) is not shown: the next tile covers it.
                const visW = Math.max(
                  2,
                  ((ve - vs) / sp) * pps - overlapAfter(clips, k) * pps,
                );
                const lifted = moving?.id === clip.id;
                const shots = thumbs[clip.fileId] ?? [];
                const shown = shownSize(clip);
                const ratio = shown ? shown.width / shown.height : 16 / 9;
                const turn = clip.rotate ?? 0;
                const sideways = turn === 90 || turn === 270;
                const tileW = Math.max(24, Math.round(TRACK_H * ratio));
                const n = Math.max(1, Math.ceil(visW / tileW));
                return (
                  <div
                    key={clip.id}
                    className="relative shrink-0"
                    style={{
                      width: slotW,
                      height: TRACK_H,
                      zIndex: lifted ? 30 : isSel ? 20 : 1,
                      transform: `translateX(${slide(k)}px)`,
                      transition: lifted ? "none" : "transform 160ms ease",
                      touchAction: "pan-x",
                    }}
                    onPointerDown={(e) => holdStart(e, clip)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (suppressClick.current) return;
                      selectClip(isSel ? null : clip.id);
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`${clip.name}, ${formatTime(l.len, true)}${isSel ? ", selected" : ""}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectClip(isSel ? null : clip.id);
                      }
                    }}
                  >
                    <div
                      className="absolute top-0 overflow-hidden rounded-track bg-soft"
                      style={{
                        left,
                        width: visW,
                        height: TRACK_H,
                        outline: isSel ? "2px solid var(--brand)" : undefined,
                        outlineOffset: -2,
                        boxShadow: lifted
                          ? "0 8px 22px rgba(0,0,0,.35)"
                          : "inset 1.5px 0 0 var(--surface), inset -1.5px 0 0 var(--surface)",
                        opacity: lifted ? 0.92 : 1,
                      }}
                    >
                      <div className="flex h-full">
                        {Array.from({ length: n }, (_, i) => {
                          const at = vs + ((i + 0.5) / n) * (ve - vs);
                          const src = shots.length
                            ? shots[
                                clamp(
                                  Math.floor(
                                    (at / clip.sourceDuration) * shots.length,
                                  ),
                                  0,
                                  shots.length - 1,
                                )
                              ]
                            : null;
                          return src ? (
                            <span
                              key={i}
                              className="relative h-full flex-none overflow-hidden"
                              style={{ width: tileW }}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={src}
                                alt=""
                                draggable={false}
                                className="absolute left-1/2 top-1/2 max-w-none select-none object-cover"
                                style={{
                                  width: sideways ? TRACK_H : tileW,
                                  height: sideways ? tileW : TRACK_H,
                                  transform: `translate(-50%, -50%) scaleX(${clip.flip ? -1 : 1}) rotate(${turn}deg)`,
                                }}
                              />
                            </span>
                          ) : (
                            <span
                              key={i}
                              className="h-full flex-none"
                              style={{ width: tileW }}
                            />
                          );
                        })}
                      </div>
                      <KeyMarks
                        kf={clip.kf}
                        pps={pps}
                        width={visW}
                        bright={isSel}
                      />
                      {visW > 46 && (
                        <span className="pointer-events-none absolute bottom-1 left-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-md bg-black/55 px-1.5 py-px text-badge-sm font-semibold leading-snug tabular-nums text-white">
                          {clip.volume === 0 && <AudioMutedOutlined />}{" "}
                          {formatTime((ve - vs) / sp, true)}
                          {sp !== 1 && ` · ${+sp.toFixed(2)}×`}
                          {visW > 150 && clip.name && ` · ${clip.name}`}
                        </span>
                      )}
                    </div>
                    {isSel && (
                      <>
                        {(["left", "right"] as const).map((side) => (
                          <div
                            key={side}
                            onPointerDown={(e) => beginTrim(e, clip, side)}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute top-0 z-10 grid w-[18px] cursor-ew-resize place-items-center bg-brand"
                            style={{
                              height: TRACK_H,
                              touchAction: "none",
                              left: side === "left" ? left : left + visW - 18,
                              borderRadius:
                                side === "left"
                                  ? "var(--radius-compact) 0 0 var(--radius-compact)"
                                  : "0 var(--radius-compact) var(--radius-compact) 0",
                            }}
                            role="slider"
                            aria-label={
                              side === "left" ? "Trim start" : "Trim end"
                            }
                            aria-valuenow={side === "left" ? vs : ve}
                          >
                            <span className="h-5 w-[3px] rounded-full bg-brand-contrast" />
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* transitions: a small button at every cut */}
            {lays.slice(0, -1).map((l, k) => {
              const boundary = l.t0 + l.len;
              const hidden =
                !!moving ||
                l.clip.id === selectedId ||
                lays[k + 1].clip.id === selectedId;
              if (hidden) return null;
              return (
                <button
                  key={`tr-${l.clip.id}`}
                  type="button"
                  disabled={locked}
                  aria-label={
                    l.clip.transition
                      ? `Transition after ${l.clip.name}: ${l.clip.transition.type}`
                      : `Add a transition after ${l.clip.name}`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    selectClip(l.clip.id);
                    setPanel({ kind: "transition", owner: l.clip.id });
                  }}
                  className="absolute z-20 grid h-[22px] w-[22px] cursor-pointer place-items-center rounded-full border p-0 text-ruler"
                  style={{
                    left: pad + boundary * pps - 11,
                    top: RULER_H + 6 + (TRACK_H - 22) / 2,
                    background: l.clip.transition
                      ? "var(--brand)"
                      : "var(--surface)",
                    color: l.clip.transition
                      ? "var(--brand-contrast)"
                      : "var(--fg)",
                    borderColor: l.clip.transition
                      ? "var(--brand)"
                      : "var(--line)",
                    boxShadow: "var(--shadow-card)",
                  }}
                >
                  <BlockOutlined />
                </button>
              );
            })}

            {/* text and stickers: a bar for the stretch where each one shows */}
            {shownOverlays.map((o) => (
              <OverlayBar
                key={o.id}
                overlay={o}
                selected={o.id === selectedOverlayId}
                left={pad + o.start * pps}
                width={Math.max(o.duration * pps, 28)}
                top={
                  RULER_H +
                  6 +
                  TRACK_H +
                  6 +
                  (rows.rowOf.get(o.id) ?? 0) * OVERLAY_ROW
                }
                onDrag={beginOverlayDrag}
                onTap={() => {
                  if (suppressClick.current) return;
                  selectOverlay(o.id === selectedOverlayId ? null : o.id);
                  if (o.id !== selectedOverlayId) showOverlayAtHead(o);
                }}
              />
            ))}

            {/* music and voice-overs: a bar with the sound's waveform for the stretch where each one plays */}
            {shownTracks.map((t) => (
              <AudioBar
                key={t.id}
                kind={t.voice ? "voice" : "music"}
                track={t}
                peaks={peaks[t.fileId]}
                selected={t.id === selectedTrackId}
                left={pad + t.at * pps}
                width={Math.max(
                  Math.min(t.end - t.start, Math.max(0.2, total - t.at)) * pps,
                  28,
                )}
                top={
                  RULER_H +
                  6 +
                  TRACK_H +
                  6 +
                  (overlays.length ? rows.count * OVERLAY_ROW + 6 : 0) +
                  (trackRows.rowOf.get(t.id) ?? 0) * AUDIO_ROW
                }
                onDrag={beginTrackDrag}
                kf={t.kf}
                pps={pps}
                onTap={() => {
                  if (suppressClick.current) return;
                  selectTrack(t.id === selectedTrackId ? null : t.id);
                }}
              />
            ))}

            {/* videos on top: a bar for the stretch where each one shows */}
            {shownPips.map((p) => (
              <AudioBar
                key={p.id}
                kind={p.kind === "image" ? "image" : "video"}
                track={p}
                selected={p.id === selectedTrackId}
                left={pad + p.at * pps}
                width={Math.max(
                  Math.min(clipLength(p), Math.max(0.2, total - p.at)) * pps,
                  28,
                )}
                top={
                  RULER_H +
                  6 +
                  TRACK_H +
                  6 +
                  (overlays.length ? rows.count * OVERLAY_ROW + 6 : 0) +
                  (trackRows.rowOf.get(p.id) ?? 0) * AUDIO_ROW
                }
                onDrag={beginTrackDrag}
                kf={p.kf}
                pps={pps}
                onTap={() => {
                  if (suppressClick.current) return;
                  selectTrack(p.id === selectedTrackId ? null : p.id);
                }}
              />
            ))}

            {/* add more videos at the end */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAdd();
              }}
              disabled={locked}
              aria-label="Add video or photo"
              className="absolute grid w-11 cursor-pointer place-items-center rounded-lg border-0 text-tool-icon text-brand-contrast"
              style={{
                left: pad + total * pps + 10,
                top: RULER_H + 6,
                height: TRACK_H,
                background: "var(--brand-grad)",
                opacity: locked ? 0.5 : 1,
              }}
            >
              <PlusOutlined />
            </button>
          </div>
        </div>

        {/* playhead */}
        <div
          className="pointer-events-none absolute bottom-1 top-1 z-30 w-[2px] -translate-x-1/2 rounded-full bg-fg"
          style={{
            left: "50%",
            boxShadow: "0 0 0 1px var(--surface)",
          }}
        >
          <span
            className="absolute -top-0.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-fg"
            style={{ boxShadow: "0 0 0 1.5px var(--surface)" }}
          />
        </div>
      </div>

      {/* Toolbar, or the small panel that takes its place */}
      <div
        className="-mx-3 shrink-0 border-t border-line bg-surface px-2 pt-1 sm:-mx-6 sm:px-5 [scrollbar-width:thin]"
        style={{
          paddingBottom: "max(28px, calc(env(safe-area-inset-bottom) + 18px))",
          // A panel is as tall as it needs to be, up to a share of the screen: a short one (Duration) takes
          // only its own height, and a long one stops there and scrolls inside itself.
          ...(openPanel
            ? {
                maxHeight: PANEL_MAX_H,
                overflowY: "auto" as const,
                overscrollBehavior: "contain" as const,
              }
            : null),
        }}
      >
        {/* Keyed on which panel is open, so each one plays the rise again as it takes the toolbar's place. */}
        <div
          key={openPanel ?? "tools"}
          className={openPanel ? "panel-rise" : undefined}
        >
          {openPanel === "keys" && selectedPip ? (
            <KeyframePanel
              key={`kf-${selectedPip.id}`}
              kf={selectedPip.kf}
              length={pipLength(selectedPip)}
              time={headT - selectedPip.at}
              props={withMask(
                selectedPip.kind === "image" ? PIP_IMAGE_KEYS : PIP_VIDEO_KEYS,
                !!selectedPip.mask,
              )}
              base={{
                opacity: selectedPip.opacity,
                volume: selectedPip.volume,
                maskX: selectedPip.mask?.x ?? 0.5,
                maskY: selectedPip.mask?.y ?? 0.5,
                maskSize: Math.max(
                  selectedPip.mask?.width ?? 0.6,
                  selectedPip.mask?.height ?? 0.6,
                ),
                maskAngle: selectedPip.mask?.angle ?? 0,
                maskFeather: selectedPip.mask?.feather ?? 0.02,
                brightness: selectedPip.adjust?.brightness ?? 0,
                contrast: selectedPip.adjust?.contrast ?? 0,
                saturation: selectedPip.adjust?.saturation ?? 0,
              }}
              subtitle={`Keyframes on “${selectedPip.name}”`}
              onLive={(kf) => livePip({ kf })}
              onCommit={(kf, label) => savePip(selectedPip.id, { kf }, label)}
              onSeek={(r) => jumpTo(selectedPip.at + r)}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "keys" && selectedOverlay ? (
            <KeyframePanel
              key={`kf-${selectedOverlay.id}`}
              kf={selectedOverlay.kf}
              length={selectedOverlay.duration}
              time={headT - selectedOverlay.start}
              props={OVERLAY_KEYS}
              base={{ opacity: selectedOverlay.opacity ?? 1 }}
              subtitle="Keyframes on this text or sticker"
              onLive={(kf) =>
                setLiveOverlay({ id: selectedOverlay.id, patch: { kf } })
              }
              onCommit={(kf, label) =>
                saveOverlay(selectedOverlay.id, { kf }, label)
              }
              onSeek={(r) => jumpTo(selectedOverlay.start + r)}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "place" && selectedOverlay ? (
            <PlacePanel
              key={`place-${selectedOverlay.id}`}
              overlay={selectedOverlay}
              onLive={(patch) =>
                setLiveOverlay((cur) => ({
                  id: selectedOverlay.id,
                  patch: {
                    ...(cur?.id === selectedOverlay.id ? cur.patch : {}),
                    ...patch,
                  },
                }))
              }
              onCommit={(patch) =>
                saveOverlay(
                  selectedOverlay.id,
                  patch,
                  selectedOverlay.kind === "text"
                    ? "Placed a text"
                    : "Placed a sticker",
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "mask" && selectedPip ? (
            <MaskPanel
              key={`mask-${selectedPip.id}`}
              mask={selectedPip.mask}
              title={`Mask on “${selectedPip.name}”`}
              onLive={(mask) => livePip({ mask })}
              onCommit={(mask) =>
                savePip(
                  selectedPip.id,
                  { mask },
                  `Masked “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "mask" && selected ? (
            <MaskPanel
              key={`mask-${selected.id}`}
              mask={selected.mask}
              title={`Mask on “${selected.name}”`}
              onLive={(mask) =>
                player.relook(lookOf({ ...selected, mask } as Clip))
              }
              onCommit={(mask) =>
                onEdit(selected, { mask }, `Masked “${selected.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "keys" && selectedTrack ? (
            <KeyframePanel
              key={`kf-${selectedTrack.id}`}
              kf={selectedTrack.kf}
              length={Math.max(0.01, selectedTrack.end - selectedTrack.start)}
              time={headT - selectedTrack.at}
              props={TRACK_KEYS}
              base={{ volume: selectedTrack.volume }}
              subtitle={`Loudness of “${selectedTrack.name}” over time`}
              onLive={(kf) =>
                setLiveTrack({ id: selectedTrack.id, patch: { kf } })
              }
              onCommit={(kf, label) =>
                saveTrack(selectedTrack.id, { kf }, label)
              }
              onSeek={(r) => jumpTo(selectedTrack.at + r)}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "keys" && selected && selectedLay ? (
            <KeyframePanel
              key={`kf-${selected.id}`}
              kf={selected.kf}
              length={selectedLay.len}
              time={headT - selectedLay.t0}
              props={withMask(
                selected.still ? CLIP_STILL_KEYS : CLIP_KEYS,
                !!selected.mask,
              )}
              base={{
                volume: selected.volume,
                maskX: selected.mask?.x ?? 0.5,
                maskY: selected.mask?.y ?? 0.5,
                maskSize: Math.max(
                  selected.mask?.width ?? 0.6,
                  selected.mask?.height ?? 0.6,
                ),
                maskAngle: selected.mask?.angle ?? 0,
                maskFeather: selected.mask?.feather ?? 0.02,
                brightness: selected.adjust?.brightness ?? 0,
                contrast: selected.adjust?.contrast ?? 0,
                saturation: selected.adjust?.saturation ?? 0,
              }}
              subtitle={`Keyframes on “${selected.name}”`}
              onLive={(kf) =>
                player.previewKeys(kf, headT - selectedLay.t0, {
                  filter: selected.filter,
                  adjust: selected.adjust,
                })
              }
              onCommit={(kf, label) => onEdit(selected, { kf }, label)}
              onSeek={(r) => jumpTo(selectedLay.t0 + r)}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "silence" && selected ? (
            <SilencePanel
              key={selected.id}
              clip={selected}
              peaks={peaks[selected.fileId]}
              onAnalyze={() => onAnalyze(selected.fileId)}
              onApply={(plan) => {
                pauseNow();
                setPanel(null);
                onSilences(selected, plan);
              }}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "ramp" && selected ? (
            <RampPanel
              key={selected.id}
              clip={selected}
              onPick={(ramp) => {
                pauseNow();
                setPanel(null);
                onRamp(selected, ramp);
              }}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "duration" && selected?.still ? (
            <DurationPanel
              key={selected.id}
              clip={selected}
              // How long this photo has to show for the video to end together with the music.
              toMusic={
                musicEnd > 0
                  ? clipLength(selected) + musicEnd - total
                  : undefined
              }
              onChange={(seconds) =>
                onEdit(
                  selected,
                  // Any part of a photo's file is the same picture, so it always starts from the beginning.
                  { start: 0, end: seconds },
                  `Length of “${selected.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "speed" && selected ? (
            <SpeedPanel
              key={selected.id}
              clip={selected}
              onChange={(speed) =>
                onEdit(
                  selected,
                  { speed: speed === 1 ? undefined : speed },
                  `Speed of “${selected.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "volume" && selected ? (
            <VolumePanel
              key={selected.id}
              clip={selected}
              onChange={(volume) =>
                onEdit(selected, { volume }, `Volume of “${selected.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "fade" && selected ? (
            <FadePanel
              key={selected.id}
              clip={selected}
              onChange={(fade) =>
                onEdit(selected, fade, `Fade on “${selected.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "track" && selectedTrack ? (
            <TrackPanel
              key={selectedTrack.id}
              track={selectedTrack}
              onChange={(patch) =>
                saveTrack(
                  selectedTrack.id,
                  patch,
                  `Sound of “${selectedTrack.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "duration" && selectedPip ? (
            <DurationPanel
              key={selectedPip.id}
              clip={pipAsClip(selectedPip)}
              toMusic={musicEnd > 0 ? musicEnd - selectedPip.at : undefined}
              onChange={(seconds) =>
                savePip(
                  selectedPip.id,
                  { start: 0, end: seconds },
                  `Length of “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "speed" && selectedPip ? (
            <SpeedPanel
              key={selectedPip.id}
              clip={pipAsClip(selectedPip)}
              onChange={(speed) =>
                savePip(
                  selectedPip.id,
                  { speed: speed === 1 ? undefined : speed },
                  `Speed of “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "volume" && selectedPip ? (
            <VolumePanel
              key={selectedPip.id}
              clip={pipAsClip(selectedPip)}
              onChange={(volume) =>
                savePip(
                  selectedPip.id,
                  { volume },
                  `Volume of “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "fade" && selectedPip ? (
            <FadePanel
              key={selectedPip.id}
              clip={pipAsClip(selectedPip)}
              onChange={(fade) =>
                savePip(selectedPip.id, fade, `Fade on “${selectedPip.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "filter" && selectedPip ? (
            <FilterPanel
              key={selectedPip.id}
              clip={pipAsClip(selectedPip)}
              thumb={pipThumb(selectedPip)}
              onLive={(filter) => livePip({ filter })}
              onChange={(filter) =>
                savePip(
                  selectedPip.id,
                  { filter },
                  `Filter on “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "adjust" && selectedPip ? (
            <AdjustPanel
              key={selectedPip.id}
              clip={pipAsClip(selectedPip)}
              onLive={(adjust) => livePip({ adjust })}
              onChange={(adjust) =>
                savePip(
                  selectedPip.id,
                  { adjust },
                  `Adjusted “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "animate" && selectedPip ? (
            <AnimPanel
              key={selectedPip.id}
              target={selectedPip}
              onCommit={(patch) =>
                savePip(selectedPip.id, patch, `Animated “${selectedPip.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "ratio" ? (
            <RatioPanel
              value={ratio}
              onChange={onRatio}
              background={background}
              onBackground={onBackground}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "pip" && selectedPip ? (
            <PipPanel
              key={`${selectedPip.id}:${pipPanelKey}`}
              pip={selectedPip}
              onLive={(patch) =>
                setLiveTrack((cur) => ({
                  id: selectedPip.id,
                  patch: {
                    ...(cur?.id === selectedPip.id ? cur.patch : {}),
                    ...patch,
                  },
                }))
              }
              onCommit={(patch) =>
                savePip(selectedPip.id, patch, `Changed “${selectedPip.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "blend" && selectedPip ? (
            <BlendPanel
              key={selectedPip.id}
              pip={selectedPip}
              base={blendBase}
              top={blendTop}
              onLive={(patch) =>
                setLiveTrack((cur) => ({
                  id: selectedPip.id,
                  patch: {
                    ...(cur?.id === selectedPip.id ? cur.patch : {}),
                    ...patch,
                  },
                }))
              }
              onCommit={(patch) =>
                savePip(
                  selectedPip.id,
                  patch,
                  "blend" in patch
                    ? `Blend ${patch.blend ?? "normal"} on “${selectedPip.name}”`
                    : `Changed “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "chroma" && selectedPip ? (
            <ChromaPanel
              key={selectedPip.id}
              pip={selectedPip}
              onLive={(chroma) =>
                setLiveTrack({ id: selectedPip.id, patch: { chroma } })
              }
              onChange={(chroma) =>
                savePip(
                  selectedPip.id,
                  { chroma },
                  `Green screen on “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "addaudio" ? (
            <AddAudioPanel
              onMusic={() => musicInput.current?.click()}
              onVoice={() => {
                if (clips.length === 0) return;
                showPanel("voice");
              }}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "subtitles" ? (
            <SubtitlesPanel
              count={
                overlays.filter((o) => o.kind === "text" && !o.counter).length
              }
              auto={captionBusy}
              onAuto={(o) => void makeCaptions(o)}
              onCancelAuto={() => captionAbort.current?.abort()}
              onPrepare={prepareCaptions}
              onImport={(f) => void importSubtitles(f)}
              onExport={exportSubtitles}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "cover" ? (
            <CoverPanel
              cover={cover}
              time={clamp(headT, 0, Math.max(0, total - 0.1))}
              busy={coverBusy}
              onUse={() => onCover(clamp(headT, 0, Math.max(0, total - 0.1)))}
              onSave={() =>
                onSavePicture(clamp(headT, 0, Math.max(0, total - 0.1)))
              }
              onPick={onPickCover}
              onRemove={onClearCover}
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "voice" ? (
            <VoicePanel
              startAt={clamp(headT, 0, Math.max(0, total - 0.1))}
              playing={following}
              onPlayFrom={(from) => onPlay(from)}
              onPause={() => onPause()}
              onRecorded={async (file, at) =>
                addedTrack(await onAddTrack(file, at, true))
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "filter" && selected ? (
            <FilterPanel
              key={selected.id}
              clip={selected}
              thumb={(() => {
                const shots = thumbs[selected.fileId] ?? [];
                return shots[Math.floor(shots.length / 2)];
              })()}
              onLive={(filter) =>
                player.relook(lookOf({ ...selected, filter }))
              }
              onChange={(filter) =>
                onEdit(selected, { filter }, `Filter on “${selected.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "adjust" && selected ? (
            <AdjustPanel
              key={selected.id}
              clip={selected}
              onLive={(adjust) =>
                player.relook(lookOf({ ...selected, adjust }))
              }
              onChange={(adjust) =>
                onEdit(selected, { adjust }, `Adjusted “${selected.name}”`)
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "transition" && selected ? (
            <TransitionPanel
              key={selected.id}
              clip={selected}
              onChange={(transition) =>
                onEdit(
                  selected,
                  { transition },
                  `Transition after “${selected.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "counter" && selectedOverlay?.counter ? (
            <CounterPanel
              key={selectedOverlay.id}
              overlay={selectedOverlay}
              total={total}
              onCommit={(patch) =>
                saveOverlay(
                  selectedOverlay.id,
                  patch,
                  "Changed the year counter",
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "overlay" && selectedOverlay ? (
            <OverlayPanel
              key={selectedOverlay.id}
              overlay={selectedOverlay}
              onLive={(patch) =>
                setLiveOverlay((cur) => ({
                  id: selectedOverlay.id,
                  patch: {
                    ...(cur?.id === selectedOverlay.id ? cur.patch : {}),
                    ...patch,
                  },
                }))
              }
              onCommit={(patch) =>
                saveOverlay(
                  selectedOverlay.id,
                  patch,
                  "Changed a text or sticker",
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "pipmotion" && selectedPip ? (
            <MotionPanel
              key={selectedPip.id}
              overlay={pipAsMotion(selectedPip)}
              time={headT}
              subtitle="Move it over the video"
              showOpacity={false}
              sizeRange={[0.05, MAX_LAYER_SIZE]}
              onLive={(patch) => livePip(motionAsPip(patch))}
              onCommit={(patch) =>
                savePip(
                  selectedPip.id,
                  motionAsPip(patch),
                  `Moved “${selectedPip.name}”`,
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "motion" && selectedOverlay ? (
            <MotionPanel
              key={selectedOverlay.id}
              overlay={selectedOverlay}
              time={headT}
              onLive={(patch) =>
                setLiveOverlay((cur) => ({
                  id: selectedOverlay.id,
                  patch: {
                    ...(cur?.id === selectedOverlay.id ? cur.patch : {}),
                    ...patch,
                  },
                }))
              }
              onCommit={(patch) =>
                saveOverlay(
                  selectedOverlay.id,
                  patch,
                  "Animated a text or sticker",
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "animate" && selectedOverlay ? (
            <AnimPanel
              key={selectedOverlay.id}
              target={selectedOverlay}
              onCommit={(patch) =>
                saveOverlay(
                  selectedOverlay.id,
                  patch,
                  "Animated a text or sticker",
                )
              }
              onClose={() => setPanel(null)}
            />
          ) : openPanel === "stickers" ? (
            <StickerPicker
              onPick={(emoji) => addOverlay("sticker", emoji)}
              onClose={() => setPanel(null)}
            />
          ) : selectedPip ? (
            <div className="flex items-stretch gap-1.5">
              <div className="min-w-0 flex-1">
                <ToolRow key="pip" which="overlay">
                  <Tool
                    label="Split"
                    icon={<SplitCellsOutlined />}
                    onClick={splitPip}
                    off={locked}
                  />
                  <Tool
                    label="Replace"
                    icon={<SwapOutlined />}
                    onClick={() => onReplace("pip", selectedPip.id)}
                    off={locked}
                  />
                  <Tool
                    label="Mask"
                    icon={<BorderOuterOutlined />}
                    onClick={() => showPanel("mask")}
                    off={locked}
                    active={!!selectedPip.mask}
                  />
                  <Tool
                    label="Keyframes"
                    icon={<KeyframeIcon />}
                    onClick={() => showPanel("keys")}
                    off={locked}
                    active={hasKeys(selectedPip.kf)}
                  />
                  <Tool
                    label="Edit"
                    icon={<SlidersOutlined />}
                    onClick={() => showPanel("pip")}
                    off={locked}
                  />
                  {selectedPip.kind === "image" ? (
                    <Tool
                      label="Duration"
                      icon={<FieldTimeOutlined />}
                      onClick={() => showPanel("duration")}
                      off={locked}
                    />
                  ) : (
                    <Tool
                      label="Speed"
                      icon={<DashboardOutlined />}
                      onClick={() => showPanel("speed")}
                      off={locked}
                      active={clipSpeed(selectedPip) !== 1}
                    />
                  )}
                  <Tool
                    label="Volume"
                    icon={
                      selectedPip.kind !== "image" &&
                      selectedPip.volume === 0 ? (
                        <AudioMutedOutlined />
                      ) : (
                        <SoundOutlined />
                      )
                    }
                    onClick={() => showPanel("volume")}
                    off={locked || selectedPip.kind === "image"}
                    active={
                      selectedPip.kind !== "image" && selectedPip.volume !== 1
                    }
                  />
                  <Tool
                    label="Filter"
                    icon={<BgColorsOutlined />}
                    onClick={() => showPanel("filter")}
                    off={locked}
                    active={!!selectedPip.filter}
                  />
                  <Tool
                    label="Delete"
                    icon={<DeleteOutlined />}
                    onClick={() => {
                      const p = selectedPip;
                      askDelete(
                        p.kind === "image"
                          ? "Delete this picture?"
                          : "Delete this video?",
                        p.name,
                        () => {
                          selectTrack(null);
                          onPips(
                            (l) => l.filter((x) => x.id !== p.id),
                            `Removed “${p.name}”`,
                          );
                        },
                      );
                    }}
                    off={locked}
                    danger
                  />
                  <Tool
                    label="Add more"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      selectTrack(null);
                      pipInput.current?.click();
                    }}
                    off={locked}
                  />
                </ToolRow>
              </div>
              <div className="flex shrink-0 items-stretch">
                <Tool
                  label="More"
                  icon={<AppstoreOutlined />}
                  onClick={() => setMoreOpen(true)}
                  off={false}
                  active={pipMoreGroups.some((g) =>
                    g.tools.some((t) => t.props.active),
                  )}
                />
              </div>
            </div>
          ) : selectedTrack ? (
            <ToolRow key="track" which="overlay">
              <Tool
                label="Keyframes"
                icon={<KeyframeIcon />}
                onClick={() => showPanel("keys")}
                off={locked}
                active={hasKeys(selectedTrack.kf)}
              />
              <Tool
                label="Sound"
                icon={
                  selectedTrack.volume === 0 ? (
                    <AudioMutedOutlined />
                  ) : (
                    <SoundOutlined />
                  )
                }
                onClick={() => showPanel("track")}
                off={locked}
                active={
                  selectedTrack.volume !== 1 ||
                  selectedTrack.fadeIn > 0 ||
                  selectedTrack.fadeOut > 0
                }
              />
              <Tool
                label="Split"
                icon={<SplitCellsOutlined />}
                onClick={splitTrack}
                off={locked}
                alwaysTappable
              />
              <Tool
                label="Add audio"
                icon={<CustomerServiceOutlined />}
                onClick={() => {
                  selectTrack(null);
                  setPanel({ kind: "addaudio", owner: null });
                }}
                off={locked}
              />
              <Tool
                label="Delete"
                icon={<DeleteOutlined />}
                onClick={() => {
                  const t = selectedTrack;
                  askDelete("Delete this sound?", t.name, () => {
                    selectTrack(null);
                    onTracks(
                      (l) => l.filter((x) => x.id !== t.id),
                      `Removed “${t.name}”`,
                    );
                  });
                }}
                off={locked}
                danger
              />
            </ToolRow>
          ) : selectedOverlay?.counter ? (
            <ToolRow key="counter" which="overlay">
              <Tool
                label="Edit"
                icon={<FieldTimeOutlined />}
                onClick={() => showPanel("counter")}
                off={locked}
              />
              <Tool
                label="Layers"
                icon={<LayersIcon />}
                onClick={() => setLayersOpen(true)}
                off={locked || layerRows.length < 2}
              />
              <Tool
                label="Delete"
                icon={<DeleteOutlined />}
                onClick={() => {
                  const id = selectedOverlay.id;
                  askDelete("Delete the year counter?", "Year counter", () => {
                    selectOverlay(null);
                    onOverlays(
                      (l) => l.filter((o) => o.id !== id),
                      "Removed the year counter",
                    );
                  });
                }}
                off={locked}
                danger
              />
            </ToolRow>
          ) : selectedOverlay ? (
            <ToolRow key="overlay" which="overlay">
              <Tool
                label="Edit"
                icon={<FontSizeOutlined />}
                onClick={() => showPanel("overlay")}
                off={locked}
              />
              <Tool
                label="Place"
                icon={<SlidersOutlined />}
                onClick={() => showPanel("place")}
                off={locked}
              />
              <Tool
                label="Motion"
                icon={<ThunderboltOutlined />}
                onClick={() => showPanel("motion")}
                off={locked}
                active={!!selectedOverlay.to}
              />
              <Tool
                label="Keyframes"
                icon={<KeyframeIcon />}
                onClick={() => showPanel("keys")}
                off={locked}
                active={hasKeys(selectedOverlay.kf)}
              />
              <Tool
                label="Animate"
                icon={<RocketOutlined />}
                onClick={() => showPanel("animate")}
                off={locked}
                active={!!selectedOverlay.animIn || !!selectedOverlay.animOut}
              />
              {selectedOverlay.kind === "text" &&
                otherTexts(selectedOverlay).length > 0 && (
                  <Tool
                    label="Style all"
                    icon={<FormatPainterOutlined />}
                    onClick={() => setStyleAllOpen(true)}
                    off={locked}
                  />
                )}
              <Tool
                label="Layers"
                icon={<LayersIcon />}
                onClick={() => setLayersOpen(true)}
                off={locked || layerRows.length < 2}
              />
              <Tool
                label="Text"
                icon={<FontSizeOutlined />}
                onClick={() => addOverlay("text", "")}
                off={locked}
              />
              <Tool
                label="Sticker"
                icon={<SmileOutlined />}
                onClick={() => {
                  selectOverlay(null);
                  setPanel({ kind: "stickers", owner: null });
                }}
                off={locked}
              />
              <Tool
                label="Duplicate"
                icon={<CopyOutlined />}
                onClick={() => {
                  const copy: Overlay = {
                    ...selectedOverlay,
                    id: uid(),
                    x: Math.min(0.9, selectedOverlay.x + 0.06),
                    y: Math.min(0.9, selectedOverlay.y + 0.06),
                  };
                  onOverlays(
                    (l) => [...l, copy],
                    "Duplicated a text or sticker",
                  );
                  selectOverlay(copy.id);
                }}
                off={locked}
              />
              <Tool
                label="Delete"
                icon={<DeleteOutlined />}
                onClick={() => {
                  const id = selectedOverlay.id;
                  const isText = selectedOverlay.kind === "text";
                  askDelete(
                    isText ? "Delete this text?" : "Delete this sticker?",
                    selectedOverlay.text.trim() ||
                      (isText ? "(empty text)" : ""),
                    () => {
                      selectOverlay(null);
                      onOverlays(
                        (l) => l.filter((o) => o.id !== id),
                        "Removed a text or sticker",
                      );
                    },
                  );
                }}
                off={locked}
                danger
              />
            </ToolRow>
          ) : (
            <div className="flex items-stretch gap-1.5">
              <div className="min-w-0 flex-1">
                <ToolRow key="main" which="main">
                  {toolSplit}
                  {toolTrim}
                  {toolReplace}
                  {toolMask}
                  {toolKeys}
                  {toolSpeed}
                  {toolVolume}
                  {toolFilter}
                  {toolText}
                  {toolAudio}
                  {toolRename}
                  {toolDelete}
                  {toolAdd}
                </ToolRow>
              </div>
              <div className="flex shrink-0 items-stretch">
                <Tool
                  label="More"
                  icon={<AppstoreOutlined />}
                  onClick={() => setMoreOpen(true)}
                  off={false}
                  active={moreActive}
                />
              </div>
            </div>
          )}
        </div>
      </div>
      <TemplatesSheet
        open={templatesOpen}
        onPick={(t) => {
          pauseNow();
          setTemplatesOpen(false);
          onTemplate(t);
        }}
        onCounter={() => {
          setTemplatesOpen(false);
          addCounter();
        }}
        onClose={() => setTemplatesOpen(false)}
      />
      <MoreSheet
        open={moreOpen}
        groups={selectedPip ? pipMoreGroups : moreGroups}
        onClose={() => setMoreOpen(false)}
      />
      <ConfirmModal
        open={!!subAsk}
        icon={<CommentOutlined />}
        title="Subtitles are already here"
        subject={`${subAsk?.count ?? 0} on the timeline`}
        description="They all sit in the same place, so a second set would be drawn over the first. Undo brings back whichever you choose."
        confirmLabel="Replace them"
        otherLabel="Add as well"
        onOther={() => {
          const job = subAsk;
          setSubAsk(null);
          job?.add(false);
        }}
        onConfirm={() => {
          const job = subAsk;
          setSubAsk(null);
          job?.add(true);
        }}
        onCancel={() => setSubAsk(null)}
      />
      <ConfirmModal
        open={!!asking}
        danger
        icon={<DeleteOutlined />}
        title={asking?.title ?? "Delete?"}
        subject={asking?.subject}
        description="Undo brings it back."
        confirmLabel="Delete"
        confirmIcon={<DeleteOutlined />}
        onConfirm={() => {
          const run = asking?.run;
          setAsking(null);
          run?.();
        }}
        onCancel={() => setAsking(null)}
      />
      <StyleAllSheet
        open={styleAllOpen}
        texts={[...otherTexts(selectedOverlay)]
          .sort((a, b) => a.start - b.start)
          .map((o) => ({ id: o.id, text: o.text, start: o.start }))}
        onApply={styleAll}
        onClose={() => setStyleAllOpen(false)}
      />
      <LayersSheet
        open={layersOpen}
        layers={layerRows}
        selectedId={selectedPip?.id ?? selectedOverlay?.id ?? null}
        onReorder={(frontToBack) => onLayers([...frontToBack].reverse())}
        onClose={() => setLayersOpen(false)}
      />
      <CropPage
        clip={clips.find((c) => c.id === cropId) ?? null}
        player={player}
        onBack={() => setCropId(null)}
        onApply={(crop) => {
          const clip = clips.find((c) => c.id === cropId);
          setCropId(null);
          if (clip)
            onEdit(
              clip,
              { crop },
              crop ? `Cropped “${clip.name}”` : `Uncropped “${clip.name}”`,
            );
        }}
      />
      <CropPage
        clip={cropPipSubject}
        player={player}
        onBack={() => setCropPipId(null)}
        onApply={(crop) => {
          const pip = shownPips.find((p) => p.id === cropPipId);
          setCropPipId(null);
          if (pip)
            savePip(
              pip.id,
              { crop },
              crop ? `Cropped “${pip.name}”` : `Uncropped “${pip.name}”`,
            );
        }}
      />
      <input
        ref={pipInput}
        type="file"
        accept={`${VIDEO_ACCEPT_ATTR},${IMAGE_ACCEPT_ATTR}`}
        className="hidden"
        aria-label="Choose a video or picture to put on top"
        onChange={(e) => {
          const files = e.target.files;
          void pickPip(files).finally(() => {
            e.target.value = "";
          });
        }}
      />
      <input
        ref={musicInput}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        aria-label="Choose music or a sound file"
        onChange={(e) => {
          const files = e.target.files;
          void pickMusic(files).finally(() => {
            e.target.value = "";
          });
        }}
      />
    </div>
  );
}

/** The bar for one music or voice-over track: its waveform, name, and (when selected) handles on both ends. */
function AudioBar({
  track: t,
  kind,
  peaks,
  selected: sel,
  left,
  width,
  top,
  onDrag,
  onTap,
  kf,
  pps,
}: {
  track: Pick<
    AudioTrack,
    "id" | "name" | "start" | "end" | "at" | "sourceDuration"
  >;
  /** Music, a recording of the voice, or a video on top (it has no waveform). */
  kind: "music" | "voice" | "video" | "image";
  peaks?: Uint8Array;
  selected: boolean;
  left: number;
  width: number;
  top: number;
  onDrag: (
    e: React.PointerEvent,
    t: Pick<
      AudioTrack,
      "id" | "name" | "start" | "end" | "at" | "sourceDuration"
    >,
    mode: "move" | "left" | "right",
  ) => void;
  onTap: () => void;
  /** The layer's keyframes, and how many pixels one second takes, so the diamonds land on the right moments. */
  kf?: KeyTracks;
  pps: number;
}) {
  // The part of the waveform that is used, as at most ~300 bars.
  const wave = useMemo(() => {
    if (!peaks) return "";
    const from = Math.floor(t.start * PEAKS_PER_SECOND);
    const to = Math.min(peaks.length, Math.ceil(t.end * PEAKS_PER_SECOND));
    const n = Math.max(1, to - from);
    const bars = Math.min(n, 300);
    let d = "";
    for (let b = 0; b < bars; b++) {
      const i0 = from + Math.floor((b * n) / bars);
      const i1 = Math.max(i0 + 1, from + Math.floor(((b + 1) * n) / bars));
      let m = 0;
      for (let i = i0; i < i1 && i < peaks.length; i++)
        m = Math.max(m, peaks[i]);
      const h = Math.max(4, (m / 255) * 100);
      d += `M${b + 0.5} ${50 - h / 2}V${50 + h / 2}`;
    }
    return d;
  }, [peaks, t.start, t.end]);
  const bars = Math.min(
    Math.max(
      1,
      Math.ceil(t.end * PEAKS_PER_SECOND) -
        Math.floor(t.start * PEAKS_PER_SECOND),
    ),
    300,
  );
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${kind === "voice" ? "Voice-over" : kind === "video" ? "Video on top" : kind === "image" ? "Picture on top" : "Music"} ${t.name}${sel ? ", selected" : ""}`}
      onPointerDown={(e) => {
        if (sel) onDrag(e, t, "move");
      }}
      onClick={(e) => {
        e.stopPropagation();
        onTap();
      }}
      className="absolute flex items-center overflow-hidden rounded-track px-2 text-hint font-semibold"
      style={{
        left,
        width,
        top,
        height: AUDIO_ROW - 4,
        background: sel
          ? "var(--brand)"
          : "color-mix(in srgb, var(--brand) 22%, var(--surface))",
        color: sel ? "var(--brand-contrast)" : "var(--brand-text)",
        zIndex: sel ? 20 : 2,
        touchAction: sel ? "none" : "pan-x",
        cursor: sel ? "grab" : "pointer",
      }}
    >
      {wave && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${bars} 100`}
          preserveAspectRatio="none"
        >
          <path
            d={wave}
            stroke="currentColor"
            strokeWidth={0.7}
            opacity={0.45}
            fill="none"
          />
        </svg>
      )}
      <span className="relative flex min-w-0 items-center gap-1 truncate">
        {kind === "voice" ? (
          <AudioOutlined />
        ) : kind === "video" ? (
          <VideoCameraOutlined />
        ) : kind === "image" ? (
          <PictureOutlined />
        ) : (
          <CustomerServiceOutlined />
        )}
        <span className="truncate">{t.name}</span>
      </span>
      <KeyMarks kf={kf} pps={pps} width={width} bright={sel} />
      {sel &&
        (["left", "right"] as const).map((side) => (
          <span
            key={side}
            onPointerDown={(e) => onDrag(e, t, side)}
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 grid w-3.5 cursor-ew-resize place-items-center"
            style={{
              height: AUDIO_ROW - 4,
              [side]: 0,
              touchAction: "none",
              background:
                "color-mix(in srgb, var(--brand-contrast) 30%, transparent)",
            }}
          >
            <span className="h-3 w-[2px] rounded-full bg-brand-contrast" />
          </span>
        ))}
    </div>
  );
}

/** The bar for one text or sticker under the clips. A selected one can be dragged, and its ends stretched. */
/**
 * The keyframe diamonds along a layer's bar. `pps` is how many pixels one second takes, so a mark sits at the
 * very moment it belongs to; `width` keeps them inside the bar when the layer has been trimmed.
 */
function KeyMarks({
  kf,
  pps,
  width,
  bright,
}: {
  kf: KeyTracks | undefined;
  pps: number;
  width: number;
  bright?: boolean;
}) {
  const marks = keyTimes(kf);
  if (marks.length === 0 || width < 20) return null;
  return (
    <span
      className="pointer-events-none absolute inset-x-0 top-0.5 block"
      aria-hidden
    >
      {marks.map((t) => (
        <span
          key={t}
          className={`absolute block h-2 w-2 -translate-x-1/2 rotate-45 rounded-[1px] border ${
            bright
              ? "border-brand-contrast bg-brand"
              : "border-key-mark-edge bg-key-mark"
          }`}
          style={{ left: Math.min(width - 5, Math.max(5, t * pps)) }}
        />
      ))}
    </span>
  );
}

function OverlayBar({
  overlay: o,
  selected: sel,
  left,
  width,
  top,
  onDrag,
  onTap,
}: {
  overlay: Overlay;
  selected: boolean;
  left: number;
  width: number;
  top: number;
  onDrag: (
    e: React.PointerEvent,
    o: Overlay,
    mode: "move" | "left" | "right",
  ) => void;
  onTap: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${o.counter ? "Year counter" : o.kind === "text" ? "Text" : "Sticker"} ${o.text.split("\n")[0]}${sel ? ", selected" : ""}`}
      onPointerDown={(e) => {
        if (sel) onDrag(e, o, "move");
      }}
      onClick={(e) => {
        e.stopPropagation();
        onTap();
      }}
      className="absolute flex items-center overflow-hidden rounded-track px-2 text-hint font-semibold"
      style={{
        left,
        width,
        top,
        height: OVERLAY_ROW - 4,
        background: sel
          ? "var(--brand)"
          : "color-mix(in srgb, var(--brand) 22%, var(--surface))",
        color: sel ? "var(--brand-contrast)" : "var(--brand-text)",
        zIndex: sel ? 20 : 2,
        touchAction: sel ? "none" : "pan-x",
        cursor: sel ? "grab" : "pointer",
      }}
    >
      <span className="min-w-0 truncate">
        {o.kind === "sticker" ? o.text : o.text.split("\n")[0] || "Text"}
      </span>
      <KeyMarks
        kf={o.kf}
        pps={width / Math.max(0.01, o.duration)}
        width={width}
        bright={sel}
      />
      {sel &&
        (["left", "right"] as const).map((side) => (
          <span
            key={side}
            onPointerDown={(e) => onDrag(e, o, side)}
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 grid w-3.5 cursor-ew-resize place-items-center"
            style={{
              height: OVERLAY_ROW - 4,
              [side]: 0,
              touchAction: "none",
              background:
                "color-mix(in srgb, var(--brand-contrast) 30%, transparent)",
            }}
          >
            <span className="h-3 w-[2px] rounded-full bg-brand-contrast" />
          </span>
        ))}
    </div>
  );
}

/** How far each row of tool buttons was scrolled, so it comes back to the same place after a panel is closed. */
const toolScroll = { main: 0, overlay: 0 };

/** The row of tool buttons. A panel takes its place while open, so it puts the scroll position back when it returns. */
function ToolRow({
  which,
  children,
}: {
  which: keyof typeof toolScroll;
  children: React.ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (el.current) el.current.scrollLeft = toolScroll[which];
  }, [which]);
  return (
    <div
      ref={el}
      onScroll={(e) => {
        toolScroll[which] = e.currentTarget.scrollLeft;
      }}
      className="flex items-stretch gap-1.5 overflow-x-auto px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </div>
  );
}

/** The tools that are not in the toolbar row, in a bottom sheet. Picking one closes the sheet and does what the tool does. */
function MoreSheet({
  open,
  groups,
  onClose,
}: {
  open: boolean;
  groups: Array<{ title: string; tools: React.ReactElement<ToolProps>[] }>;
  onClose: () => void;
}) {
  return (
    <Drawer
      open={open}
      {...sheetProps}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <AppstoreOutlined />
          </span>
          <span className="text-modal-title font-bold">More tools</span>
        </span>
      }
      footer={
        <SheetFooterSingle button={{ label: "Done", onClick: onClose }} />
      }
    >
      <div className="flex flex-col gap-3">
        {groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-overline font-semibold uppercase tracking-wider text-muted">
              {g.title}
              <span className="h-px flex-1 bg-line" />
            </div>
            <div className="grid grid-cols-4 gap-2">
              {g.tools.map((t) =>
                cloneElement(t, {
                  key: t.props.label,
                  compact: true,
                  onClick: () => {
                    onClose();
                    t.props.onClick();
                  },
                }),
              )}
            </div>
          </section>
        ))}
      </div>
    </Drawer>
  );
}

/** One button of the toolbar under the timeline. */
interface ToolProps {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  off: boolean;
  danger?: boolean;
  /** Shows that the clip has this change applied (brand color). */
  active?: boolean;
  /** Stays tappable while dimmed, so it can say why it can't work right now. */
  alwaysTappable?: boolean;
  /** A small square tile for the More panel. */
  compact?: boolean;
}

function Tool({
  label,
  icon,
  onClick,
  off,
  danger,
  active,
  alwaysTappable,
  compact,
}: ToolProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-disabled={off}
      disabled={off && !alwaysTappable}
      className={`flex flex-col items-center justify-center whitespace-nowrap rounded-xl border bg-soft ${
        compact
          ? "min-w-0 gap-1.5 px-1 py-2.5"
          : "min-w-[4.75rem] shrink-0 grow basis-auto gap-1.5 px-5 py-2.5"
      }`}
      style={{
        color: danger ? "#ff7875" : active ? "var(--brand-text)" : "var(--fg)",
        borderColor: active ? "var(--brand)" : "var(--line)",
        opacity: off ? 0.35 : 1,
        cursor: off ? "not-allowed" : "pointer",
      }}
    >
      <span className="text-tool-icon leading-none">{icon}</span>
      <span className="text-tool-label leading-none">{label}</span>
    </button>
  );
}
