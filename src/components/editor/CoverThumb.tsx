"use client";

import { EyeOutlined } from "@ant-design/icons";
import { Button, Modal } from "antd";
import { useState, type ReactNode } from "react";

/**
 * A cover picture as a small, fixed box (the picture is cut to fill it, so a tall or wide picture never changes the
 * layout around it). Tapping it opens the whole picture in a popup.
 */
export default function CoverThumb({
  url,
  title = "Cover picture",
  empty,
  className = "",
}: {
  /** The picture to show; null/undefined shows `empty` instead (no popup then). */
  url?: string | null;
  title?: string;
  empty?: ReactNode;
  /** Size and shape of the box (width/height or aspect ratio); it always clips and rounds. */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {url ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Preview the cover picture"
          title="Preview"
          className={`relative block cursor-pointer overflow-hidden rounded-xl border border-line bg-soft p-0 ${className}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link */}
          <img
            src={url}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <span
            className="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-thumb-badge text-caption text-thumb-badge-fg"
            aria-hidden
          >
            <EyeOutlined />
          </span>
        </button>
      ) : (
        <span
          className={`grid place-items-center overflow-hidden rounded-xl border border-line bg-soft text-hint font-semibold text-muted ${className}`}
        >
          {empty}
        </span>
      )}
      {url && (
        <CoverPopup url={url} title={title} open={open} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** The whole cover picture in a popup, fitted inside (never cut). Tap outside or Close to leave. */
export function CoverPopup({
  url,
  title = "Cover picture",
  open,
  onClose,
}: {
  url: string;
  title?: string;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      rootClassName="dialog-modal"
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      closable={false}
      width={400}
      title={title}
    >
      <div className="flex flex-col gap-4">
        <div className="grid place-items-center overflow-hidden rounded-xl bg-soft">
          {/* eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link */}
          <img
            src={url}
            alt={title}
            className="block max-h-[70vh] w-full object-contain"
          />
        </div>
        <Button block size="large" type="primary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
