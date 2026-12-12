"use client";

import {
  DownloadOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { SheetFooter, sheetProps } from "@/components/ui/sheet";
import { Alert, Button, Drawer, Input, Progress } from "antd";
import { useRef, useState } from "react";
import { MP3_QUALITIES, WAV_TOTAL_MINUTES } from "@/constants/limits";
import { mixLength } from "@/lib/audio/crossfade";
import { renderMix } from "@/lib/audio/render";
import { ringtoneClips } from "@/lib/audio/ringtone";
import { keepAwake } from "@/lib/wake-lock";
import { formatBytes, formatTime, safeFileName } from "@/lib/utils/format";
import type { Project } from "@/types";

type SaveFormat = "mp3" | "wav" | "m4a";

interface Props {
  open: boolean;
  project: Project;
  onClose: () => void;
  onExported: (blob: Blob, fileName: string) => void;
}

export default function ExportSheet({
  open,
  project,
  onClose,
  onExported,
}: Props) {
  const [format, setFormat] = useState<SaveFormat>("mp3");
  const [kbps, setKbps] = useState<number>(192);
  // Follows the project name until the user types their own file name.
  const [custom, setCustom] = useState<string | null>(null);
  const name = custom ?? safeFileName(project.name);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  // 0 = the whole mix; otherwise only the first N seconds, fading out (a ringtone).
  const [ring, setRing] = useState(0);
  const clips = ring > 0 ? ringtoneClips(project.clips, ring) : project.clips;
  // A ringtone is cut from the plain clips; smoothed joins apply to the whole mix.
  const crossfade = ring > 0 ? 0 : (project.crossfade ?? 0);
  const total = mixLength(
    clips.map((c) => c.end - c.start),
    crossfade,
  );
  // M4A is made by the same engine as the video's sound, so it is only offered where that code is available.
  // (It does not do smoothed joins, so it is not offered when they are on.)
  const hasM4a =
    process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" && crossfade === 0; // written out in full so the build can drop this when off
  const wavTooLong = total > WAV_TOTAL_MINUTES * 60;
  const effectiveFormat: SaveFormat =
    format === "m4a" && !hasM4a
      ? "mp3"
      : format === "wav" && wavTooLong
        ? "mp3"
        : format;
  const estimate =
    effectiveFormat === "wav"
      ? 44100 * 2 * 2 * total
      : (kbps * 1000 * total) / 8;

  async function start() {
    const controller = new AbortController();
    abort.current = controller;
    setError(null);
    setProgress(0);
    setRunning(true);
    const release = await keepAwake();
    try {
      let blob: Blob;
      if (
        process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" &&
        effectiveFormat === "m4a"
      ) {
        const { renderVideo } = await import("@/lib/video/export");
        blob = await renderVideo({
          clips,
          resolution: 720,
          quality: "high",
          audioOnly: "m4a",
          onProgress: setProgress,
          signal: controller.signal,
        });
      } else {
        blob = await renderMix({
          clips,
          format: effectiveFormat === "wav" ? "wav" : "mp3",
          kbps,
          crossfade,
          onProgress: setProgress,
          signal: controller.signal,
        });
      }
      onExported(blob, `${safeFileName(name)}.${effectiveFormat}`);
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
    format === "mp3" && kbps === 192 && ring === 0 && custom === null;
  const reset = () => {
    setRing(0);
    setFormat("mp3");
    setKbps(192);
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
          Download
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
            label: running ? "Preparing…" : "Download",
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
            suffix={`.${effectiveFormat}`}
            aria-label="File name"
          />
        </div>

        <div>
          <Label>Length</Label>
          <div
            role="radiogroup"
            aria-label="Length"
            className="grid grid-cols-3 rounded-xl bg-soft"
          >
            {(
              [
                [0, "Whole mix"],
                [30, "Ringtone 30 s"],
                [40, "Ringtone 40 s"],
              ] as const
            ).map(([value, label]) => (
              <Tile
                key={value}
                selected={ring === value}
                disabled={running}
                onClick={() => setRing(value)}
              >
                {label}
              </Tile>
            ))}
          </div>
          {ring > 0 && (
            <div className="mt-1 text-hint text-muted">
              Only the first {ring} seconds, with a soft fade-out. Save it, then
              pick it as a ringtone in your phone&apos;s sound settings.
            </div>
          )}
        </div>

        <div>
          <Label>Format</Label>
          <div
            role="radiogroup"
            aria-label="Format"
            className={`grid rounded-xl bg-soft ${hasM4a ? "grid-cols-3" : "grid-cols-2"}`}
          >
            {(
              [
                ["mp3", "MP3 (small)", false],
                ...(hasM4a ? ([["m4a", "M4A", false]] as const) : []),
                ["wav", "WAV (lossless)", wavTooLong],
              ] as const
            ).map(([value, label, off]) => (
              <Tile
                key={value}
                selected={effectiveFormat === value}
                disabled={running || off}
                onClick={() => setFormat(value)}
              >
                {label}
              </Tile>
            ))}
          </div>
          {wavTooLong && (
            <div className="mt-1 text-hint text-muted">
              WAV files are large, so WAV is limited to {WAV_TOTAL_MINUTES}{" "}
              minutes. Use MP3 for this mix.
            </div>
          )}
        </div>

        {effectiveFormat !== "wav" && effectiveFormat !== "m4a" && (
          <div>
            <Label>Quality</Label>
            <div
              role="radiogroup"
              aria-label="Quality in kbps"
              className="grid grid-cols-4 gap-2"
            >
              {MP3_QUALITIES.map((q) => (
                <Tile
                  key={q}
                  selected={kbps === q}
                  disabled={running}
                  onClick={() => setKbps(q)}
                  soft
                >
                  {q}
                </Tile>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2 text-message-sm text-muted">
              <InfoCircleOutlined />
              Higher sounds better and makes a bigger file.
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5 rounded-xl bg-soft px-3.5 py-3 text-message-sm text-muted">
          <FileTextOutlined className="text-heading" />
          <span>
            {project.clips.length} clip{project.clips.length === 1 ? "" : "s"} ·{" "}
            {formatTime(total)} · about{" "}
            <b className="text-body text-fg">{formatBytes(estimate)}</b>
          </span>
        </div>

        {running && (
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
        )}
        {error && <Alert type="error" showIcon title={error} />}
      </div>
    </Drawer>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-1.5 text-overline-lg font-semibold uppercase tracking-wider text-muted">
      {children}
    </div>
  );
}

/** One choice. By default the chosen one gets a soft brand tint; with `soft` it is a separate tile and the chosen one is filled. */
export function Tile({
  selected,
  disabled,
  onClick,
  soft,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  soft?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      style={selected && soft ? { background: "var(--brand-grad)" } : undefined}
      className={`rounded-xl border py-3 text-body ${
        soft ? "bg-soft" : "bg-transparent"
      } ${
        selected
          ? soft
            ? "border-transparent font-bold text-brand-contrast"
            : "border-brand/40 bg-brand/15 font-semibold text-fg"
          : "border-transparent font-medium text-fg"
      } ${disabled && !selected ? "cursor-not-allowed opacity-45" : "cursor-pointer"}`}
    >
      {children}
    </button>
  );
}
