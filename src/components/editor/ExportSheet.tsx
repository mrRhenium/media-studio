"use client";

import { DownloadOutlined } from "@ant-design/icons";
import { SheetFooterSingle, sheetProps } from "@/components/ui/sheet";
import { Alert, Button, Drawer, Input, Progress, Segmented } from "antd";
import { useRef, useState } from "react";
import { MP3_QUALITIES, WAV_TOTAL_MINUTES } from "@/constants/limits";
import { renderMix } from "@/lib/audio/render";
import { formatBytes, formatTime, safeFileName } from "@/lib/utils/format";
import type { ExportFormat, Project } from "@/types";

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
  const [format, setFormat] = useState<ExportFormat>("mp3");
  const [kbps, setKbps] = useState<number>(192);
  // Follows the project name until the user types their own file name.
  const [custom, setCustom] = useState<string | null>(null);
  const name = custom ?? safeFileName(project.name);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const total = project.clips.reduce((s, c) => s + (c.end - c.start), 0);
  const wavTooLong = total > WAV_TOTAL_MINUTES * 60;
  const effectiveFormat: ExportFormat =
    format === "wav" && wavTooLong ? "mp3" : format;
  const estimate =
    effectiveFormat === "mp3"
      ? (kbps * 1000 * total) / 8
      : 44100 * 2 * 2 * total;

  async function start() {
    const controller = new AbortController();
    abort.current = controller;
    setError(null);
    setProgress(0);
    setRunning(true);
    try {
      const blob = await renderMix({
        clips: project.clips,
        format: effectiveFormat,
        kbps,
        onProgress: setProgress,
        signal: controller.signal,
      });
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
      setRunning(false);
      abort.current = null;
    }
  }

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
        <span className="flex items-center gap-2 text-[17px]">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand/15 text-sm text-brand-text">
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
        <SheetFooterSingle
          button={{
            label: running ? "Preparing…" : "Download",
            icon: <DownloadOutlined />,
            onClick: start,
            loading: running,
            disabled: total <= 0 || !name.trim(),
          }}
        />
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
        <div>
          <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-muted">
            File name
          </div>
          <Input
            className="!text-[15px]"
            value={name}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={80}
            disabled={running}
            suffix={`.${effectiveFormat}`}
          />
        </div>

        <div>
          <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-muted">
            Format
          </div>
          <Segmented<ExportFormat>
            block
            className="[&_.ant-segmented-item-label]:!text-[15px]"
            value={effectiveFormat}
            onChange={setFormat}
            disabled={running}
            options={[
              { value: "mp3", label: "MP3 (small)" },
              { value: "wav", label: "WAV (lossless)", disabled: wavTooLong },
            ]}
          />
          {wavTooLong && (
            <div className="mt-1 text-[13px] text-muted">
              WAV files are large, so WAV is limited to {WAV_TOTAL_MINUTES}{" "}
              minutes. Use MP3 for this mix.
            </div>
          )}
        </div>

        {effectiveFormat === "mp3" && (
          <div>
            <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-muted">
              Quality
            </div>
            <Segmented<number>
              block
              className="[&_.ant-segmented-item-label]:!text-[15px]"
              value={kbps}
              onChange={setKbps}
              disabled={running}
              options={MP3_QUALITIES.map((q) => ({ value: q, label: `${q}` }))}
            />
            <div className="mt-1 text-[13px] text-muted">
              kbps. Higher sounds better and makes a bigger file. 192 is a good
              balance.
            </div>
          </div>
        )}

        <div className="rounded-xl border border-line bg-soft px-3 py-2 text-[14px] text-muted">
          {project.clips.length} clip{project.clips.length === 1 ? "" : "s"} ·{" "}
          {formatTime(total)} · about{" "}
          <b className="text-fg">{formatBytes(estimate)}</b>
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
