"use client";

import {
  CaretRightFilled,
  CustomerServiceFilled,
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
      // No icon tile here: with one it looked like a third choice sitting above the two real ones.
      title={
        <span className="block border-b border-line pb-2.5 leading-tight">
          <span className="block text-modal-title font-bold">
            Create a project
          </span>
          <span className="mt-1 block text-sheet-subtitle font-normal text-muted">
            Choose what you&apos;d like to create.
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-2">
        {OPTIONS.map((o) => (
          <button
            key={o.kind}
            type="button"
            disabled={busy}
            onClick={() => onPick(o.kind)}
            className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left text-fg transition-colors hover:border-brand/40 hover:bg-brand/[0.04] disabled:cursor-wait disabled:opacity-60"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text transition-colors group-hover:bg-brand/25">
              {o.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-card-title font-bold leading-tight">
                  {o.title}
                </span>
                {o.tag && (
                  <span className="shrink-0 rounded-full bg-brand/15 px-1.5 py-px text-badge-sm font-bold uppercase tracking-wide text-brand-text">
                    {o.tag}
                  </span>
                )}
              </span>
              <span className="mt-0.5 block truncate text-card-meta-sm leading-snug text-muted">
                {o.text}
              </span>
              {/* The file it makes, as its own small chip: loose under the line above it read as a stray note. */}
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-fg/[0.06] px-1.5 py-0.5 text-badge-sm font-semibold text-muted">
                {o.metaIcon}
                {o.meta}
              </span>
            </span>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-fg/[0.06] text-badge text-muted transition-colors group-hover:bg-brand/15 group-hover:text-brand-text">
              <RightOutlined />
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
