"use client";

import { videoLength } from "@/lib/clip";
import {
  DownloadOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  ShareAltOutlined,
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
import { keepAwake } from "@/lib/wake-lock";
import { pieceRanges, sliceTimeline } from "@/lib/video/slice";
import { canShareFile, downloadBlob, shareFile } from "@/lib/utils/download";
import { formatBytes, formatTime, safeFileName } from "@/lib/utils/format";
import type { Project } from "@/types";

interface Props {
  open: boolean;
  project: Project;
  onClose: () => void;
  onExported: (blob: Blob, fileName: string) => void;
  /** Parts were saved and the sheet was closed: ask "Did it download?" (the file name is the first part saved). */
  onPartsSaved?: (fileName: string) => void;
}

/** What the file is: the whole video, or just its sound. */
type SaveAs = "video" | "mp3" | "m4a";
const SAVE_AS: Array<[SaveAs, string]> = [
  ["video", "Video"],
  ["mp3", "MP3 sound"],
  ["m4a", "M4A sound"],
];
/** How long each piece is when a video is cut into pieces (0 = one file). WhatsApp Status takes 30 seconds. */
const PIECES: Array<[number, string]> = [
  [0, "One file"],
  [30, "30 s parts"],
  [60, "60 s parts"],
];

/** One tap for the size and quality most people want. */
const PRESETS: Array<[VideoResolution, VideoQuality, string]> = [
  [1080, "high", "Best"],
  [720, "medium", "Standard"],
  [480, "low", "WhatsApp"],
];

// Full size and best quality to start with: a video people keep should not look soft unless they choose smaller.
const DEFAULT_RES: VideoResolution = 1080;
const DEFAULT_QUALITY: VideoQuality = "high";
/** From this size on, the sheet suggests smaller settings. */
const BIG_FILE = 400 * 1024 * 1024;

/** The Download sheet for video projects: always an MP4, made on this device. */
export default function VideoExportSheet({
  open,
  project,
  onClose,
  onExported,
  onPartsSaved,
}: Props) {
  const [resolution, setResolution] = useState<VideoResolution>(DEFAULT_RES);
  const [quality, setQuality] = useState<VideoQuality>(DEFAULT_QUALITY);
  const [saveAs, setSaveAs] = useState<SaveAs>("video");
  const [piece, setPiece] = useState(0);
  /** Pieces that are made and waiting to be saved (each needs its own tap to download). */
  const [parts, setParts] = useState<
    Array<{ blob: Blob; fileName: string; label: string }>
  >([]);
  const [custom, setCustom] = useState<string | null>(null);
  const name = custom ?? safeFileName(project.name);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const savedPart = useRef<string | null>(null);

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

  const total = videoLength(project.clips);
  const size = outputSize(project.clips, resolution, project.ratio);
  const estimate =
    saveAs === "video"
      ? estimateVideoBytes(total, size, quality)
      : (saveAs === "mp3" ? 192_000 : 128_000) * total / 8;
  const ext = saveAs === "video" ? "mp4" : saveAs;
  const pieces =
    saveAs === "video" && piece > 0 && total > piece + 0.5
      ? pieceRanges(total, piece)
      : null;

  async function start() {
    const controller = new AbortController();
    abort.current = controller;
    setError(null);
    setProgress(0);
    setParts([]);
    setRunning(true);
    // Keep the screen on while the video is being made, or the phone may pause the work.
    const release = await keepAwake();
    try {
      const base = {
        ratio: project.ratio,
        background: project.background,
        resolution,
        quality,
        signal: controller.signal,
        audioOnly: saveAs === "video" ? undefined : saveAs,
        kbps: 192,
      } as const;
      if (pieces) {
        // Cut into pieces: each one is made like a video of its own, then offered for saving.
        const made: typeof parts = [];
        for (const [i, [from, to]] of pieces.entries()) {
          const part = sliceTimeline(project, from, to);
          const blob = await renderVideo({
            ...base,
            ...part,
            keepEarlier: i > 0,
            onProgress: (f) => setProgress((i + f) / pieces.length),
          });
          made.push({
            blob,
            fileName: `${safeFileName(name)} part ${i + 1}.${ext}`,
            label: `Part ${i + 1} · ${formatTime(from)}–${formatTime(to)}`,
          });
        }
        setParts(made);
        setProgress(1);
        return;
      }
      const blob = await renderVideo({
        ...base,
        clips: project.clips,
        overlays: project.overlays,
        audioTracks: project.audioTracks,
        pips: project.pips,
        onProgress: setProgress,
      });
      onExported(blob, `${safeFileName(name)}.${ext}`);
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
      release();
      setRunning(false);
      abort.current = null;
    }
  }

  const untouched =
    resolution === DEFAULT_RES &&
    quality === DEFAULT_QUALITY &&
    saveAs === "video" &&
    piece === 0 &&
    parts.length === 0 &&
    custom === null;
  const reset = () => {
    setResolution(DEFAULT_RES);
    setQuality(DEFAULT_QUALITY);
    setSaveAs("video");
    setPiece(0);
    setParts([]);
    setCustom(null);
  };
  const close = () => {
    if (running) abort.current?.abort();
    setCustom(null);
    setParts([]);
    onClose();
    const saved = savedPart.current;
    savedPart.current = null;
    if (saved) onPartsSaved?.(saved);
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
          {saveAs === "video" ? "Download video" : "Download sound"}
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
          right={
            parts.length > 0
              ? { label: "Done", onClick: close }
              : {
                  label: running
                    ? saveAs === "video"
                      ? "Making video…"
                      : "Making sound…"
                    : pieces
                      ? `Make ${pieces.length} parts`
                      : "Download",
                  icon: <DownloadOutlined />,
                  onClick: start,
                  loading: running,
                  disabled: total <= 0 || !name.trim(),
                }
          }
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
            suffix={`.${ext}`}
            aria-label="File name"
          />
        </div>

        <div>
          <Label>Save as</Label>
          <div
            role="radiogroup"
            aria-label="Save as"
            className="grid grid-cols-3 rounded-xl bg-soft"
          >
            {SAVE_AS.map(([value, label]) => (
              <Tile
                key={value}
                selected={saveAs === value}
                disabled={running}
                onClick={() => {
                  setSaveAs(value);
                  setParts([]);
                }}
              >
                {label}
              </Tile>
            ))}
          </div>
          {saveAs !== "video" && (
            <div className="mt-1 text-hint text-muted">
              Only the sound of your video (with music and voice-overs), without
              the picture.
            </div>
          )}
        </div>

        {saveAs === "video" && (
          <>
        <div>
          <Label>Quick settings</Label>
          <div
            role="radiogroup"
            aria-label="Quick settings"
            className="grid grid-cols-3 rounded-xl bg-soft"
          >
            {PRESETS.map(([res, q, label]) => (
              <Tile
                key={label}
                selected={resolution === res && quality === q}
                disabled={running}
                onClick={() => {
                  setResolution(res);
                  setQuality(q);
                }}
              >
                {label}
              </Tile>
            ))}
          </div>
          <div className="mt-1 text-hint text-muted">
            WhatsApp makes a small file that sends fast.
          </div>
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

        <div>
          <Label>Cut into parts</Label>
          <div
            role="radiogroup"
            aria-label="Cut into parts"
            className="grid grid-cols-3 rounded-xl bg-soft"
          >
            {PIECES.map(([value, label]) => (
              <Tile
                key={value}
                selected={piece === value}
                disabled={running}
                onClick={() => {
                  setPiece(value);
                  setParts([]);
                }}
              >
                {label}
              </Tile>
            ))}
          </div>
          <div className="mt-1 text-hint text-muted">
            {pieces
              ? `${pieces.length} files of up to ${piece} seconds each, for WhatsApp Status or Reels.`
              : "Long video? Cut it into 30 second parts for WhatsApp Status."}
          </div>
        </div>
          </>
        )}

        <div className="flex items-center gap-2.5 rounded-xl bg-soft px-3.5 py-3 text-message-sm text-muted">
          <FileTextOutlined className="text-heading" />
          <span>
            {project.clips.length} clip{project.clips.length === 1 ? "" : "s"} ·{" "}
            {formatTime(total)} · {ext.toUpperCase()} · about{" "}
            <b className="text-body text-fg">{formatBytes(estimate)}</b>
          </span>
        </div>

        {parts.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="text-message-sm text-muted">
              Your parts are ready. Tap each one to save it.
            </div>
            {parts.map((p) => (
              <div
                key={p.fileName}
                className="flex items-center gap-2 rounded-xl border border-line px-3 py-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">
                    {p.label}
                  </span>
                  <span className="block text-hint text-muted">
                    {formatBytes(p.blob.size)}
                  </span>
                </span>
                {canShareFile(p.blob, p.fileName) && (
                  <Button
                    icon={<ShareAltOutlined />}
                    aria-label={`Share ${p.label}`}
                    onClick={() => {
                      savedPart.current ??= p.fileName;
                      void shareFile(p.blob, p.fileName).catch(() => {});
                    }}
                  />
                )}
                <Button
                  type="primary"
                  icon={<DownloadOutlined />}
                  onClick={() => {
                    savedPart.current ??= p.fileName;
                    downloadBlob(p.blob, p.fileName);
                  }}
                >
                  Save
                </Button>
              </div>
            ))}
          </div>
        )}

        {audioOk === false && saveAs !== "mp3" && (
          <Alert
            type="warning"
            showIcon
            title="This browser can't add sound to videos, so the video will have no sound (music and voice-overs too). For sound, download it with Chrome or Edge."
          />
        )}
        {estimate > BIG_FILE && !running && saveAs === "video" && (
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
