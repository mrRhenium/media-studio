"use client";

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

export default function ExportSheet({ open, project, onClose, onExported }: Props) {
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
  const effectiveFormat: ExportFormat = format === "wav" && wavTooLong ? "mp3" : format;
  const estimate = effectiveFormat === "mp3" ? (kbps * 1000 * total) / 8 : 44100 * 2 * 2 * total;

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
        setError(err instanceof Error ? err.message : "Export failed. Please try again.");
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
      placement="bottom"
      size="auto"
      onClose={close}
      mask={{ closable: !running }}
      title="Export"
      destroyOnHidden
      afterOpenChange={(o) => {
        if (o) {
          setProgress(0);
          setError(null);
        }
      }}
      styles={{ body: { paddingBottom: "calc(16px + env(safe-area-inset-bottom))" } }}
      style={{ borderTopLeftRadius: 20, borderTopRightRadius: 20 }}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">File name</div>
          <Input size="large" value={name} onChange={(e) => setCustom(e.target.value)} maxLength={80} disabled={running} suffix={`.${effectiveFormat}`} />
        </div>

        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Format</div>
          <Segmented<ExportFormat>
            block
            size="large"
            value={effectiveFormat}
            onChange={setFormat}
            disabled={running}
            options={[
              { value: "mp3", label: "MP3 (small)" },
              { value: "wav", label: "WAV (lossless)", disabled: wavTooLong },
            ]}
          />
          {wavTooLong && (
            <div className="mt-1.5 text-xs text-muted">
              WAV files are large, so WAV is limited to {WAV_TOTAL_MINUTES} minutes. Use MP3 for this mix.
            </div>
          )}
        </div>

        {effectiveFormat === "mp3" && (
          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Quality</div>
            <Segmented<number>
              block
              size="large"
              value={kbps}
              onChange={setKbps}
              disabled={running}
              options={MP3_QUALITIES.map((q) => ({ value: q, label: `${q}` }))}
            />
            <div className="mt-1.5 text-xs text-muted">kbps. Higher sounds better and makes a bigger file. 192 is a good balance.</div>
          </div>
        )}

        <div className="rounded-2xl border border-line bg-soft p-3 text-sm text-muted">
          {project.clips.length} clip{project.clips.length === 1 ? "" : "s"} · {formatTime(total)} · about{" "}
          <b className="text-fg">{formatBytes(estimate)}</b>
        </div>

        {running && <Progress percent={Math.round(progress * 100)} status="active" />}
        {error && <Alert type="error" showIcon title={error} />}

        <div className="grid grid-cols-[auto_1fr] gap-3">
          <Button size="large" onClick={close}>
            {running ? "Cancel" : "Close"}
          </Button>
          <Button size="large" type="primary" onClick={start} loading={running} disabled={total <= 0 || !name.trim()}>
            {running ? "Exporting…" : "Export"}
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
