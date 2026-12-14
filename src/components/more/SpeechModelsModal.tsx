"use client";

import {
  AudioOutlined,
  DeleteOutlined,
  GlobalOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";
import { App, Button, Modal, Skeleton } from "antd";
import { useEffect, useState } from "react";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { formatBytes } from "@/lib/utils/format";
import {
  CAPTION_MODELS,
  modelLanguages,
  removeSpeechModel,
  removeSpeechModels,
  speechModels,
  type CaptionDevice,
  type CaptionModel,
  type SpeechModelInfo,
} from "@/lib/video/caption-options";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called after anything is removed, so the page can show the new size. */
  onChanged?: () => void;
}

/** The speech models auto captions downloaded, each with its size and its own Remove button. */
export default function SpeechModelsModal({ open, onClose, onChanged }: Props) {
  return (
    <Modal
      rootClassName="dialog-modal dialog-flush"
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      closable={false}
      width={420}
      title={null}
    >
      <Body onChanged={onChanged} />
    </Modal>
  );
}

const CHIP_NAME: Record<CaptionDevice, string> = {
  webgpu: "graphics chip",
  wasm: "processor",
};

/** Which chip a model was downloaded for, in plain words (a model can be on the phone for both). */
function chipText(m: SpeechModelInfo) {
  const parts: string[] = [];
  if (m.devices.length > 0)
    parts.push(
      `For the ${m.devices.map((d) => CHIP_NAME[d]).join(" and the ")}`,
    );
  for (const d of m.partial)
    parts.push(`${CHIP_NAME[d]} download not finished`);
  if (m.unused > 0)
    parts.push(`${formatBytes(m.unused)} of older unused files`);
  const text = parts.join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The languages a quality writes, for its row. */
function languageText(id: CaptionModel) {
  const names = modelLanguages(id).join(", ");
  return id === "best"
    ? names
    : `${names}. Hindi and other Indian languages come out in English.`;
}

function Body({ onChanged }: { onChanged?: () => void }) {
  const { message } = App.useApp();
  const [list, setList] = useState<{
    models: SpeechModelInfo[];
    other: number;
  } | null>(null);
  const [version, setVersion] = useState(0);
  // The model asked about (or "all"), and whether its removal is running.
  const [asking, setAsking] = useState<SpeechModelInfo | "all" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    speechModels()
      .then((l) => !cancelled && setList(l))
      .catch(() => !cancelled && setList({ models: [], other: 0 }));
    return () => {
      cancelled = true;
    };
  }, [version]);

  const total = list
    ? list.models.reduce((s, m) => s + m.bytes, list.other)
    : 0;

  async function remove() {
    if (!asking) return;
    setBusy(true);
    try {
      if (asking === "all") await removeSpeechModels();
      else await removeSpeechModel(asking.model);
      message.success(
        asking === "all"
          ? "Speech models removed."
          : `${asking.label} model removed.`,
      );
      setAsking(null);
      setVersion((v) => v + 1);
      onChanged?.();
    } catch {
      message.error("Couldn't remove it. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col">
      {/* Header: title on the left, Remove all on the right */}
      <div
        className="flex items-center gap-2.5 px-3.5 py-3"
        style={{ borderBottom: "1px solid var(--line)" }}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon-sm text-brand-text">
          <AudioOutlined />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-modal-title-sm font-bold">
            Speech models
          </span>
          {total > 0 && (
            <span className="block text-card-meta-sm text-muted">
              {formatBytes(total)} on this phone
            </span>
          )}
        </span>
        {total > 0 && (
          <Button
            danger
            size="small"
            icon={<DeleteOutlined />}
            onClick={() => setAsking("all")}
            className="!text-button-xs !font-bold"
          >
            Remove all
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2.5 p-3.5">
        <p className="m-0 flex items-start gap-2.5 rounded-xl bg-brand/10 px-3 py-2.5 text-hint leading-snug text-muted">
          <InfoCircleOutlined className="mt-0.5 text-body text-brand" />
          <span>
            Auto captions download a model the first time each quality is used.
            A removed model downloads again when you need it.
          </span>
        </p>

        {list === null ? (
          <Skeleton.Button active block style={{ height: 120 }} />
        ) : (
          <div
            className="overflow-hidden rounded-xl border border-line bg-surface"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            {/* Every quality, downloaded or not, so the list also says which one to pick for a language. */}
            {CAPTION_MODELS.map((c, i) => {
              const m = list.models.find((x) => x.id === c.id);
              return (
                <Row
                  key={c.id}
                  first={i === 0}
                  name={c.label}
                  meta={`${c.model.split("/").pop()} · ${m ? formatBytes(m.bytes) : "Not downloaded"}`}
                  caption={m ? chipText(m) : undefined}
                  languages={languageText(c.id)}
                  onRemove={m ? () => setAsking(m) : undefined}
                />
              );
            })}
            {list.other > 0 && (
              <Row
                first={false}
                name="Speech engine"
                meta={formatBytes(list.other)}
                caption="Shared by all models · goes with Remove all"
              />
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        open={asking !== null}
        danger
        icon={<DeleteOutlined />}
        title={
          asking === "all"
            ? "Remove all speech models?"
            : `Remove the ${asking?.label ?? ""} model?`
        }
        description={
          asking === "all"
            ? `Frees ${formatBytes(total)} on this phone. Auto captions download a model again the next time you use them.`
            : asking
              ? `Frees ${formatBytes(asking.bytes)} on this phone. Captions with ${asking.label} download it again the next time.`
              : null
        }
        confirmLabel="Remove"
        confirmIcon={<DeleteOutlined />}
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => !busy && setAsking(null)}
      />
    </div>
  );
}

function Row({
  first,
  name,
  meta,
  caption,
  languages,
  onRemove,
}: {
  first: boolean;
  name: string;
  meta: string;
  caption?: string;
  /** The languages it writes, shown in full (it wraps). */
  languages?: string;
  onRemove?: () => void;
}) {
  return (
    <div
      className="flex items-center gap-2.5 px-2.5 py-2.5"
      style={first ? undefined : { borderTop: "1px solid var(--line)" }}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-soft text-tile-icon-lg">
        <AudioOutlined />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
        <span className="truncate text-card-title-sm font-bold">{name}</span>
        <span className="truncate text-card-meta-sm text-muted">{meta}</span>
        {caption && (
          <span className="truncate text-card-caption text-muted">
            {caption}
          </span>
        )}
        {languages && (
          <span className="mt-0.5 flex items-start gap-1 text-card-caption leading-snug text-fg">
            <GlobalOutlined className="mt-px shrink-0 text-brand" />
            <span>{languages}</span>
          </span>
        )}
      </span>
      {onRemove && (
        <Button
          type="text"
          shape="circle"
          danger
          onClick={onRemove}
          aria-label={`Remove the ${name} model`}
          title="Remove"
          icon={<DeleteOutlined />}
          className="!h-8 !w-8 !min-w-8 !p-0 !bg-danger/10"
        />
      )}
    </div>
  );
}
