"use client";

import { EditOutlined } from "@ant-design/icons";
import { Button, Input, Modal } from "antd";
import { useState } from "react";

export const MAX_NAME_LENGTH = 60;

interface Props {
  /** The current name. The popup is open while this is not null. */
  name: string | null;
  busy: boolean;
  /** What is being renamed (changes the title and label). Default: a project. */
  kind?: "project" | "clip";
  onSave: (name: string) => void;
  onCancel: () => void;
}

export default function RenameModal({
  name,
  busy,
  kind = "project",
  onSave,
  onCancel,
}: Props) {
  const noun = kind === "clip" ? "Clip" : "Project";
  return (
    <Modal
      rootClassName="dialog-modal"
      open={name !== null}
      onCancel={onCancel}
      footer={null}
      centered
      destroyOnHidden
      width={400}
      mask={{ closable: !busy }}
      closable={false}
      title={
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand/15 text-tile-icon leading-base text-brand-text">
            <EditOutlined />
          </span>
          Rename {noun.toLowerCase()}
        </span>
      }
    >
      {name !== null && (
        <RenameBody initial={name} busy={busy} noun={noun} onSave={onSave} />
      )}
    </Modal>
  );
}

function RenameBody({
  initial,
  busy,
  noun,
  onSave,
}: {
  initial: string;
  busy: boolean;
  noun: string;
  onSave: (name: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const clean = value.trim().replace(/\s+/g, " ");
  const canSave = clean.length > 0 && clean !== initial && !busy;
  const submit = () => canSave && onSave(clean);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-1.5 text-field-label text-muted">{noun} name</div>
        <Input
          autoFocus
          size="large"
          value={value}
          maxLength={MAX_NAME_LENGTH}
          placeholder={noun === "Clip" ? "e.g. Intro" : "e.g. Wedding ringtone"}
          aria-label={`${noun} name`}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.target.select()}
          onPressEnter={submit}
          disabled={busy}
        />
        <div className="mt-1 text-right text-hint leading-xs tabular-nums text-muted">
          {value.length} / {MAX_NAME_LENGTH}
        </div>
      </div>
      {/* The only button, full width with space around it (like Export in the player). */}
      <Button
        block
        size="large"
        type="primary"
        onClick={submit}
        disabled={!canSave}
        loading={busy}
      >
        Save
      </Button>
    </div>
  );
}
