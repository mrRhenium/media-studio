"use client";

import {
  CaretRightFilled,
  CustomerServiceFilled,
  PlusOutlined,
  RightOutlined,
  VideoCameraFilled,
} from "@ant-design/icons";
import { Modal } from "antd";
import type { ProjectKind } from "@/types";

interface Props {
  open: boolean;
  busy: boolean;
  onPick: (kind: ProjectKind) => void;
  onClose: () => void;
}

/** Five little sound bars, the small icon in front of "Export as MP3 or WAV". */
function WaveIcon() {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M2 8v4M6 5v10M10 2v16M14 6v8M18 9v2" />
    </svg>
  );
}

const OPTIONS: {
  kind: ProjectKind;
  title: string;
  text: string;
  meta: string;
  icon: React.ReactNode;
  metaIcon: React.ReactNode;
  tag?: string;
}[] = [
  {
    kind: "audio",
    title: "Audio Editor",
    text: "Edit, Split, Trim and Merge songs.",
    meta: "Export as MP3 or WAV",
    icon: <CustomerServiceFilled />,
    metaIcon: <WaveIcon />,
  },
  {
    kind: "video",
    title: "Video Editor",
    text: "Cut, merge and arrange video clips.",
    meta: "Export as MP4",
    icon: <VideoCameraFilled />,
    metaIcon: <CaretRightFilled />,
    tag: "New",
  },
];

/** Asks what to make. Only shown while the Video feature is switched on (see src/lib/features.ts). */
export default function NewProjectModal({
  open,
  busy,
  onPick,
  onClose,
}: Props) {
  return (
    <Modal
      rootClassName="dialog-modal"
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      closable={false}
      width={420}
      title={
        <span className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon-lg text-brand-text">
            <PlusOutlined />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-body font-bold">Create a project</span>
            <span className="mt-0.5 block text-card-meta-sm font-normal text-muted">
              Choose what you&apos;d like to create.
            </span>
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-2.5 pt-1">
        {OPTIONS.map((o) => (
          <button
            key={o.kind}
            type="button"
            disabled={busy}
            onClick={() => onPick(o.kind)}
            className="flex cursor-pointer items-center gap-3.5 rounded-2xl border border-line bg-surface p-3 text-left text-fg disabled:cursor-wait disabled:opacity-60"
          >
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon-lg text-brand-text">
              {o.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="text-body font-bold leading-tight">
                  {o.title}
                </span>
                {o.tag && (
                  <span className="rounded-full bg-brand/15 px-2 py-px text-badge-sm font-semibold text-brand-text">
                    {o.tag}
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-card-meta-sm leading-snug text-muted">
                {o.text}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-tiny text-muted">
                {o.metaIcon}
                {o.meta}
              </span>
            </span>
            <RightOutlined className="shrink-0 text-caption text-fg" />
          </button>
        ))}
      </div>
    </Modal>
  );
}
