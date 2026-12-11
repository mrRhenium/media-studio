"use client";

import { DeleteOutlined, SaveOutlined } from "@ant-design/icons";
import { Button, Modal } from "antd";

interface Props {
  open: boolean;
  busy: boolean;
  /** The project was made in this visit and has nothing else in it, so discarding removes it. */
  isNew: boolean;
  onSave: () => void;
  onDiscard: () => void;
  /** Tapping outside the popup: stay where you are. */
  onCancel: () => void;
  /** Different wording, for other places that ask the same thing. */
  title?: string;
  message?: string;
  saveLabel?: string;
  discardLabel?: string;
}

/** Shown on the editor's back button when there are changes: keep them, or go back to how it was. */
export default function LeaveModal({
  open,
  busy,
  isNew,
  onSave,
  onDiscard,
  onCancel,
  title = "Save your changes?",
  message,
  saveLabel = "Save",
  discardLabel = "Discard",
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
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand/15 text-tile-icon leading-base text-brand-text">
            <SaveOutlined />
          </span>
          {title}
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="m-0 text-message-sm leading-snug text-muted">
          {message ??
            (isNew
              ? "Save this project, or discard it. Discarding deletes this new project."
              : "Save the changes you made, or discard them to go back to how this project was when you opened it.")}
        </p>
        <div className="flex flex-col gap-2.5">
          <Button
            block
            size="large"
            type="primary"
            icon={<SaveOutlined />}
            loading={busy}
            onClick={onSave}
          >
            {saveLabel}
          </Button>
          <Button
            block
            size="large"
            danger
            icon={<DeleteOutlined />}
            disabled={busy}
            onClick={onDiscard}
          >
            {discardLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
