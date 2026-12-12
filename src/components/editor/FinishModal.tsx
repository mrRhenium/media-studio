"use client";

import {
  CheckOutlined,
  DownloadOutlined,
  ShareAltOutlined,
} from "@ant-design/icons";
import { Alert, Button, Modal } from "antd";

interface Props {
  open: boolean;
  fileName: string;
  /** The exported file, when it is still in memory. Null when the app was closed before answering. */
  blob: Blob | null;
  busy: boolean;
  onYes: () => void;
  /** "No, keep it", also used when the popup is closed. */
  onKeep: () => void;
  onDownloadAgain: () => void;
  onShare: () => void;
  canShare: boolean;
}

export default function FinishModal({
  open,
  fileName,
  blob,
  busy,
  onYes,
  onKeep,
  onDownloadAgain,
  onShare,
  canShare,
}: Props) {
  return (
    <Modal
      rootClassName="dialog-modal"
      open={open}
      onCancel={onKeep}
      footer={null}
      centered
      destroyOnHidden
      mask={{ closable: !busy }}
      closable={false}
      title={
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-body text-brand-contrast">
            {blob ? <CheckOutlined /> : <DownloadOutlined />}
          </span>
          <span className="min-w-0">
            <span className="block leading-sm">
              {blob ? "Your file is ready" : "Did your file download?"}
            </span>
            <span className="block truncate text-hint font-normal leading-xs text-muted">
              {fileName}
            </span>
          </span>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="text-body font-semibold leading-sm">
          {blob ? "Did it download?" : "You downloaded this project earlier."}
        </div>

        <Alert
          type="info"
          showIcon
          title="If it downloaded, we can remove this project from your phone to free space. This can't be undone."
        />

        <div className="flex flex-col gap-2.5">
          <Button
            type="primary"
            size="large"
            block
            loading={busy}
            onClick={onYes}
          >
            Yes, remove my project
          </Button>
          <Button size="large" block disabled={busy} onClick={onKeep}>
            No, keep it
          </Button>
        </div>

        {blob ? (
          <div
            className={`-mx-[14px] -mb-[14px] grid border-t border-line ${canShare ? "grid-cols-2 divide-x divide-line" : "grid-cols-1"}`}
          >
            <Button
              type="text"
              icon={<DownloadOutlined />}
              onClick={onDownloadAgain}
              disabled={busy}
              className="!h-11 !rounded-none !text-compact !font-medium"
            >
              Download again
            </Button>
            {canShare && (
              <Button
                type="text"
                icon={<ShareAltOutlined />}
                onClick={onShare}
                disabled={busy}
                className="!h-11 !rounded-none !text-compact !font-medium"
              >
                Save to Files
              </Button>
            )}
          </div>
        ) : (
          <div className="text-center text-hint leading-xs text-muted">
            Not sure? Choose &ldquo;No, keep it&rdquo; and download again from
            the editor.
          </div>
        )}
      </div>
    </Modal>
  );
}
