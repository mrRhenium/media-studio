"use client";

import { Button, Modal } from "antd";

interface Props {
  open: boolean;
  /** Short title, e.g. "Delete project?" */
  title: string;
  /** Icon in the tinted tile beside the title. */
  icon: React.ReactNode;
  /** Red tile and red button. */
  danger?: boolean;
  /** What is being asked about, shown in bold (e.g. the project name). */
  subject?: string;
  description: React.ReactNode;
  confirmLabel: string;
  confirmIcon?: React.ReactNode;
  /** An optional quieter choice under the main one (e.g. "Add as well" beside "Replace"). */
  otherLabel?: string;
  onOther?: () => void;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * The shared "are you sure?" popup: tinted icon + title, a short explanation, and one full-width
 * button (with space around it). Tapping outside the popup cancels.
 */
export default function ConfirmModal({
  open,
  title,
  icon,
  danger,
  subject,
  description,
  confirmLabel,
  confirmIcon,
  otherLabel,
  onOther,
  busy,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Modal
      rootClassName="dialog-modal"
      open={open}
      onCancel={onCancel}
      footer={null}
      centered
      destroyOnHidden
      width={360}
      closable={false}
      mask={{ closable: !busy }}
      title={
        <span className="flex items-center gap-2.5">
          <span
            className={`grid h-8 w-8 place-items-center rounded-xl text-tile-icon leading-base ${danger ? "" : "bg-brand/15 text-brand-text"}`}
            style={
              danger
                ? {
                    background: "color-mix(in srgb, #ff4d4f 14%, transparent)",
                    color: "#ff4d4f",
                  }
                : undefined
            }
          >
            {icon}
          </span>
          {title}
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="text-message leading-snug text-muted">
          {subject && (
            <div className="mb-1 break-words text-card-title font-semibold text-fg">
              {subject}
            </div>
          )}
          {description}
        </div>
        <Button
          block
          size="large"
          type="primary"
          danger={danger}
          icon={confirmIcon}
          loading={busy}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        {otherLabel && onOther && (
          <Button block size="large" disabled={busy} onClick={onOther}>
            {otherLabel}
          </Button>
        )}
      </div>
    </Modal>
  );
}
