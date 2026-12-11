"use client";

import { clipLength } from "@/lib/clip";
import {
  DownloadOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { Alert, Button, Drawer, Input, Progress } from "antd";
import { useEffect, useRef, useState } from "react";
import { Label, Tile } from "@/components/editor/ExportSheet";
import { SheetFooter, sheetProps } from "@/components/ui/sheet";
import {
  VIDEO_QUALITIES,
  VIDEO_RESOLUTIONS,
  canEncodeAudio,
  estimateVideoBytes,
  outputSize,
  renderVideo,
  type VideoQuality,
  type VideoResolution,
} from "@/lib/video/export";
import { formatBytes, formatTime, safeFileName } from "@/lib/utils/format";
import type { Project } from "@/types";

interface Props {
  open: boolean;
  project: Project;
  onClose: () => void;
  onExported: (blob: Blob, fileName: string) => void;
}

const DEFAULT_RES: VideoResolution = 720;
const DEFAULT_QUALITY: VideoQuality = "medium";
/** From this size on, the sheet suggests smaller settings. */
const BIG_FILE = 400 * 1024 * 1024;

/** The Download sheet for video projects: always an MP4, made on this device. */
export default function VideoExportSheet({
  open,
  project,
  onClose,
  onExported,
}: Props) {
  const [resolution, setResolution] = useState<VideoResolution>(DEFAULT_RES);
  const [quality, setQuality] = useState<VideoQuality>(DEFAULT_QUALITY);
  const [custom, setCustom] = useState<string | null>(null);
  const name = custom ?? safeFileName(project.name);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  // Safari and some phones can't put sound in a video yet. Say so before the work starts, not after.
  const [audioOk, setAudioOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void canEncodeAudio().then((ok) => alive && setAudioOk(ok));
    return () => {
      alive = false;
    };
  }, [open]);

  const total = project.clips.reduce((s, c) => s + clipLength(c), 0);
  const size = outputSize(project.clips, resolution, project.ratio);
  const estimate = estimateVideoBytes(total, size, quality);

  async function start() {
    const controller = new AbortController();
    abort.current = controller;
    setError(null);
    setProgress(0);
    setRunning(true);
    // Keep the screen on while the video is being made, or the phone may pause the work.
    let lock: WakeLockSentinel | null = null;
    try {
      lock = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      /* not allowed here; carry on */
    }
    try {
      const blob = await renderVideo({
        clips: project.clips,
        overlays: project.overlays,
        audioTracks: project.audioTracks,
        pips: project.pips,
        ratio: project.ratio,
        resolution,
        quality,
        onProgress: setProgress,
        signal: controller.signal,
      });
      onExported(blob, `${safeFileName(name)}.mp4`);
      setCustom(null);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(
          err instanceof Error
            ? err.message
            : "Export failed. Please try again.",
        );
      }
    } finally {
      void lock?.release().catch(() => {});
      setRunning(false);
      abort.current = null;
    }
  }

  const untouched =
    resolution === DEFAULT_RES &&
    quality === DEFAULT_QUALITY &&
    custom === null;
  const reset = () => {
    setResolution(DEFAULT_RES);
    setQuality(DEFAULT_QUALITY);
    setCustom(null);
  };
  const close = () => {
    if (running) abort.current?.abort();
    setCustom(null);
    onClose();
  };

  return (
    <Drawer
      open={open}
      {...sheetProps}
      onClose={close}
      mask={{ closable: !running }}
      closable={false}
      title={
        <span className="flex items-center gap-2.5 text-modal-title font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <DownloadOutlined />
          </span>
          Download video
        </span>
      }
      afterOpenChange={(o) => {
        if (o) {
          setProgress(0);
          setError(null);
        }
      }}
      footer={
        <SheetFooter
          left={{
            label: "Reset",
            icon: <ReloadOutlined />,
            disabled: untouched || running,
            onClick: reset,
          }}
          right={{
            label: running ? "Making video…" : "Download",
            icon: <DownloadOutlined />,
            onClick: start,
            loading: running,
            disabled: total <= 0 || !name.trim(),
          }}
        />
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5">
        <div>
          <Label>File name</Label>
          <Input
            size="large"
            value={name}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={80}
            disabled={running}
            suffix=".mp4"
            aria-label="File name"
          />
        </div>

        <div>
          <Label>Size</Label>
          <div
            role="radiogroup"
            aria-label="Video size"
            className="grid grid-cols-4 gap-2"
          >
            {VIDEO_RESOLUTIONS.map(([value, label]) => (
              <Tile
                key={String(value)}
                selected={resolution === value}
                disabled={running}
                onClick={() => setResolution(value)}
                soft
              >
                {label}
              </Tile>
            ))}
          </div>
          <div className="mt-1 text-hint text-muted">
            {size.width} × {size.height} pixels. Smaller sizes make smaller
            files and finish faster.
          </div>
        </div>

        <div>
          <Label>Quality</Label>
          <div
            role="radiogroup"
            aria-label="Quality"
            className="grid grid-cols-3 rounded-xl bg-soft"
          >
            {VIDEO_QUALITIES.map(([value, label]) => (
              <Tile
                key={value}
                selected={quality === value}
                disabled={running}
                onClick={() => setQuality(value)}
              >
                {label}
              </Tile>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2 text-message-sm text-muted">
            <InfoCircleOutlined />
            Higher quality looks sharper and makes a bigger file.
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl bg-soft px-3.5 py-3 text-message-sm text-muted">
          <FileTextOutlined className="text-heading" />
          <span>
            {project.clips.length} clip{project.clips.length === 1 ? "" : "s"} ·{" "}
            {formatTime(total)} · MP4 · about{" "}
            <b className="text-body text-fg">{formatBytes(estimate)}</b>
          </span>
        </div>

        {audioOk === false && (
          <Alert
            type="warning"
            showIcon
            title="This browser can't add sound to videos, so the video will have no sound (music and voice-overs too). For sound, download it with Chrome or Edge."
          />
        )}
        {estimate > BIG_FILE && !running && (
          <Alert
            type="info"
            showIcon
            title={`This will be a big file (about ${formatBytes(estimate)}). A smaller size or lower quality finishes faster and is safer on a phone.`}
            action={
              <Button
                size="small"
                onClick={() => {
                  setResolution(720);
                  setQuality("low");
                }}
              >
                Make it smaller
              </Button>
            }
          />
        )}

        {running && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <Progress
                className="!m-0 flex-1"
                percent={Math.round(progress * 100)}
                status="active"
              />
              <Button size="small" onClick={close}>
                Cancel
              </Button>
            </div>
            <div className="text-hint text-muted">
              Keep this screen open until it finishes. Your video is made on
              this device and never uploaded.
            </div>
          </div>
        )}
        {error && <Alert type="error" showIcon title={error} />}
      </div>
    </Drawer>
  );
}
