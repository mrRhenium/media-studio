"use client";

import { useDisposeOnUnmount } from "@/hooks/useDisposeOnUnmount";
import {
  CaretRightOutlined,
  DownloadOutlined,
  PauseOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
} from "@ant-design/icons";
import { Button, Modal, Slider } from "antd";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import OverlayLayer from "@/components/editor/OverlayLayer";
import PipLayer from "@/components/editor/PipLayer";
import { zIndexes } from "@/lib/video/layers";
import VideoStage from "@/components/editor/VideoStage";
import {
  clipLength,
  clipSpeed,
  clipStarts,
  overlapAfter,
  slotLength,
  videoLength,
} from "@/lib/clip";
import { clipToPlayItem } from "@/lib/audio/player";
import { VideoPlayer } from "@/lib/video/player";
import { canvasAspect } from "@/lib/video/ratio";
import { dissolveProgress, edgesOf, lookOf } from "@/lib/video/fx";
import { formatTime } from "@/lib/utils/format";
import { useBlobUrl } from "@/hooks/useBlobUrl";
import type { Project } from "@/types";

interface Props {
  /** The video project to play. The popup is open while this is set. */
  project: Project | null;
  onExport: () => void;
  onClose: () => void;
}

const SKIP = 10; // seconds for the small back / forward buttons
const NO_OVERLAYS: never[] = [];
const NO_PIPS: never[] = [];
const noop = () => {};

/** Plays a whole video project (all clips, with their edits, transitions, text and stickers) in a popup. */
export default function VideoPlayerModal(props: Props) {
  return (
    <Modal
      rootClassName="player-modal"
      open={!!props.project}
      onCancel={props.onClose}
      footer={null}
      closable={false}
      mask={{ closable: true }}
      centered
      destroyOnHidden
      width={400}
      title={null}
    >
      {props.project && <Body {...props} project={props.project} />}
    </Modal>
  );
}

function Body({ project, onExport }: Props & { project: Project }) {
  const clips = project.clips;
  const overlays = project.overlays ?? NO_OVERLAYS;
  const [player] = useState(() => {
    const p = new VideoPlayer();
    p.setTracks(project.audioTracks);
    p.setPips(project.pips);
    p.setBackdrop(project.background === "blur");
    return p;
  });
  useDisposeOnUnmount(player);
  const playing = useSyncExternalStore(
    player.subscribe,
    () => player.playing,
    () => false,
  );

  const lens = useMemo(
    () => clips.map((_, i) => slotLength(clips, i)),
    [clips],
  );
  const total = useMemo(() => videoLength(clips), [clips]);
  const starts = useMemo(() => clipStarts(clips), [clips]);
  const aspect = canvasAspect(clips, project.ratio);
  const z = useMemo(
    () => zIndexes(project.pips, overlays),
    [project.pips, overlays],
  );

  const [elapsed, setElapsed] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);

  // Shows the still picture at a moment of the video (only while nothing plays).
  const still = (t: number) => {
    const i = Math.max(
      0,
      starts.findLastIndex((s) => s <= t + 0.001),
    );
    const c = clips[i];
    if (!c) return;
    const into = Math.min(Math.max(0, t - starts[i]), lens[i]);
    player.syncPips(t, false);
    // Inside a cross-dissolve the clip before is still there, under this one.
    const out = i > 0 ? clips[i - 1] : null;
    const overlap = i > 0 ? overlapAfter(clips, i - 1) : 0;
    void player.preview(
      c.fileId,
      c.start + into * clipSpeed(c),
      lookOf(c),
      out && into < overlap
        ? {
            fileId: out.fileId,
            at: out.end - (overlap - into) * clipSpeed(out),
            look: lookOf(out),
            alpha: dissolveProgress(into / overlap, out.transition?.ease),
          }
        : undefined,
    );
  };
  useEffect(() => {
    if (clips[0])
      void player.preview(clips[0].fileId, clips[0].start, lookOf(clips[0]));
    // Only the first picture, once, when the popup opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Read the position while playing (in a timer, so the page isn't redrawn every frame).
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const pos = player.getPosition();
      if (pos) setElapsed(Math.min(pos.elapsed, total));
    }, 60);
    return () => clearInterval(t);
  }, [playing, player, total]);

  // For what has to move every frame (the year counter).
  const clock = useCallback(
    () => player.getPosition()?.elapsed ?? null,
    [player],
  );

  const items = () =>
    clips.map((c, i) => ({
      ...clipToPlayItem(c),
      ...edgesOf(clips, i, clipLength),
    }));
  const play = (from: number) => {
    setElapsed(from);
    player.play(items(), from).catch(() => {});
  };
  const atEnd = elapsed >= total - 0.5;
  const shown = drag ?? elapsed;
  const current = Math.max(
    0,
    starts.findLastIndex((s) => s <= shown + 0.001),
  );

  const lastStill = useRef(0);
  const seekTo = (to: number) => {
    const t = Math.min(Math.max(0, to), total);
    setElapsed(t);
    if (playing) play(t);
    else still(t);
  };
  const toggle = () => {
    if (playing) return player.stop();
    play(atEnd ? 0 : elapsed);
  };
  const previous = () =>
    seekTo(
      shown - (starts[current] ?? 0) > 2 || current === 0
        ? (starts[current] ?? 0)
        : starts[current - 1],
    );
  const next = () =>
    seekTo(current + 1 < starts.length ? starts[current + 1] : total);

  // The cover stands in for the picture until the video is played or moved.
  const coverUrl = useBlobUrl(project.cover);
  const showCover = !!coverUrl && !playing && elapsed === 0 && drag === null;
  const status = playing
    ? "Now playing"
    : atEnd && elapsed > 0
      ? "Finished"
      : elapsed > 0
        ? "Paused"
        : "Ready";
  const small =
    "!h-9 !w-9 !border-0 !bg-soft !text-caption !font-bold !text-muted";
  const step =
    "grid h-10 w-10 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-metric text-fg active:scale-95";

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* The picture. Tap it to play or pause. */}
      <div
        className="relative isolate mx-auto overflow-hidden rounded-xl"
        style={{
          aspectRatio: String(aspect),
          width: `min(100%, calc(42dvh * ${aspect}))`,
          boxShadow: "var(--shadow-card)",
        }}
      >
        <VideoStage
          player={player}
          aspect={aspect}
          fill
          className="!rounded-none"
        />
        <PipLayer
          player={player}
          pips={project.pips ?? NO_PIPS}
          z={z}
          aspect={aspect}
          selectedId={null}
        />
        <OverlayLayer
          overlays={overlays}
          time={shown}
          aspect={aspect}
          selectedId={null}
          interactive={false}
          z={z}
          clock={playing ? clock : undefined}
          onSelect={noop}
          onMove={noop}
        />
        {showCover && (
          // eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link
          <img
            src={coverUrl}
            alt="Cover"
            draggable={false}
            className="pointer-events-none absolute inset-0 z-[19] h-full w-full select-none bg-black object-contain"
          />
        )}
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause video" : "Play video"}
          className="absolute inset-0 z-20 grid cursor-pointer place-items-center border-0 bg-transparent p-0"
        >
          <span
            className="grid h-14 w-14 place-items-center rounded-full text-display-xs text-brand-contrast"
            style={{
              background: "color-mix(in srgb, var(--brand) 88%, transparent)",
              boxShadow:
                "0 6px 18px color-mix(in srgb, var(--brand) 45%, transparent)",
              opacity: playing ? 0 : 1,
              transform: playing ? "scale(0.85)" : "scale(1)",
              transition: "opacity .18s, transform .18s",
            }}
          >
            <CaretRightOutlined />
          </span>
        </button>
      </div>

      {/* Title */}
      <div className="min-w-0 leading-tight">
        <div className="truncate text-player-title font-bold">
          {project.name}
        </div>
        <div className="mt-1 text-hint leading-xs text-muted">
          {status} · {clips.length} clip{clips.length === 1 ? "" : "s"} ·{" "}
          {formatTime(total)}
        </div>
      </div>

      {/* Progress */}
      <div>
        <Slider
          className="player-slider !my-1.5"
          min={0}
          max={Math.max(total, 0.1)}
          step={0.1}
          value={shown}
          tooltip={{ open: false }}
          onChange={(v) => {
            setDrag(v);
            const now = Date.now();
            if (!playing && now - lastStill.current > 120) {
              lastStill.current = now;
              still(v);
            }
          }}
          onChangeComplete={(v) => {
            setDrag(null);
            seekTo(v);
          }}
          aria-label="Playback position"
        />
        <div className="flex justify-between text-badge-sm tabular-nums text-muted">
          <span>{formatTime(shown)}</span>
          <span>-{formatTime(Math.max(0, total - shown))}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between px-1">
        <Button
          shape="circle"
          onClick={() => seekTo(shown - SKIP)}
          aria-label={`Back ${SKIP} seconds`}
          className={small}
        >
          -{SKIP}
        </Button>
        <button
          type="button"
          onClick={previous}
          aria-label="Previous clip"
          className={step}
        >
          <StepBackwardOutlined />
        </button>
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          className="grid h-16 w-16 cursor-pointer place-items-center rounded-full border-0 text-display-sm text-brand-contrast active:scale-95"
          style={{
            background: "var(--brand-grad)",
            boxShadow:
              "0 8px 20px color-mix(in srgb, var(--brand) 40%, transparent)",
            transition: "transform .12s",
          }}
        >
          {playing ? <PauseOutlined /> : <CaretRightOutlined />}
        </button>
        <button
          type="button"
          onClick={next}
          aria-label="Next clip"
          className={step}
        >
          <StepForwardOutlined />
        </button>
        <Button
          shape="circle"
          onClick={() => seekTo(shown + SKIP)}
          aria-label={`Forward ${SKIP} seconds`}
          className={small}
        >
          +{SKIP}
        </Button>
      </div>

      {/* The only action: download */}
      <Button
        block
        size="large"
        type="primary"
        icon={<DownloadOutlined />}
        onClick={onExport}
      >
        Download
      </Button>
    </div>
  );
}
