"use client";

import {
  CaretRightOutlined,
  DownloadOutlined,
  PauseOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
} from "@ant-design/icons";
import { Button, Modal, Slider } from "antd";
import { useEffect, useState } from "react";
import { useBlobUrl } from "@/hooks/useBlobUrl";
import type { PreviewPlayer } from "@/lib/audio/player";
import { formatTime } from "@/lib/utils/format";
import type { Project } from "@/types";

interface Props {
  /** The project to play. The popup is open while this is set. */
  project: Project | null;
  player: PreviewPlayer;
  playing: boolean;
  /** Starts (or restarts) playing from this many seconds into the mix. */
  onPlay: (from: number) => void;
  onPause: () => void;
  onExport: () => void;
  onClose: () => void;
}

const SKIP = 10; // seconds for the small back / forward buttons

export default function PlayerModal(props: Props) {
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
      width={360}
      title={null}
    >
      {props.project && <PlayerBody {...props} project={props.project} />}
    </Modal>
  );
}

function PlayerBody({
  project,
  player,
  playing,
  onPlay,
  onPause,
  onExport,
}: Props & { project: Project }) {
  const clips = project.clips;
  const total = clips.reduce((sum, c) => sum + (c.end - c.start), 0);
  // Where each clip begins inside the whole mix, for the previous / next buttons.
  const starts = clips.reduce<number[]>(
    (acc, c, i) => [
      ...acc,
      i === 0 ? 0 : acc[i - 1] + (clips[i - 1].end - clips[i - 1].start),
    ],
    [],
  );
  const [elapsed, setElapsed] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const coverUrl = useBlobUrl(project.cover);

  // Read the position while playing. (In a timer callback, so the page isn't redrawn every frame.)
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const pos = player.getPosition();
      if (pos) setElapsed(Math.min(pos.elapsed, total));
    }, 100);
    return () => clearInterval(t);
  }, [playing, player, total]);

  const atEnd = elapsed >= total - 0.35;
  const shown = drag ?? elapsed;
  const current = Math.max(
    0,
    starts.findLastIndex((s) => s <= shown + 0.001),
  );

  const seekTo = (to: number) => {
    const t = Math.min(Math.max(0, to), total);
    setElapsed(t);
    if (playing) onPlay(t);
  };
  const toggle = () => {
    if (playing) return onPause();
    const from = atEnd ? 0 : elapsed;
    setElapsed(from);
    onPlay(from);
  };
  // Previous: back to the start of this clip, or of the one before it when already near its start.
  const previous = () =>
    seekTo(
      shown - (starts[current] ?? 0) > 2 || current === 0
        ? (starts[current] ?? 0)
        : starts[current - 1],
    );
  const next = () =>
    seekTo(current + 1 < starts.length ? starts[current + 1] : total);

  const status = playing
    ? "Now playing"
    : atEnd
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
      {/* Cover: the project's own picture when it has one (the whole picture, never cut), else the orange tile */}
      {coverUrl ? (
        <div
          className="relative grid w-full place-items-center overflow-hidden rounded-2xl bg-soft"
          style={{
            boxShadow:
              "0 14px 30px color-mix(in srgb, var(--brand) 30%, transparent)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link */}
          <img
            src={coverUrl}
            alt="Cover picture"
            className="block max-h-[46vh] w-full object-contain"
          />
          {playing && (
            <span className="absolute bottom-2 left-2 grid h-7 place-items-center rounded-lg bg-thumb-badge px-2 text-thumb-badge-fg">
              <span className="eq on">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            </span>
          )}
        </div>
      ) : (
        <div
          className="grid aspect-square w-full place-items-center rounded-2xl"
          style={{
            background: "var(--brand-grad)",
            boxShadow:
              "0 14px 30px color-mix(in srgb, var(--brand) 30%, transparent)",
          }}
          aria-hidden="true"
        >
          <span
            className={`eq eq-lg text-brand-contrast ${playing ? "on" : ""}`}
          >
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      )}

      {/* Title */}
      <div className="min-w-0 leading-tight">
        <div className="truncate text-player-title font-bold">
          {project.name}
        </div>
        <div className="mt-1 text-hint leading-xs text-muted">
          {status} · {clips.length} clip{clips.length === 1 ? "" : "s"}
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
          onChange={(v) => setDrag(v)}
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

      {/* The only action: export */}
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
