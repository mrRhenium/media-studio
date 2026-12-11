"use client";

import { DownloadOutlined, ShareAltOutlined } from "@ant-design/icons";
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
      title={blob ? "Your file is ready" : "Did your file download?"}
    >
      <div className="flex flex-col gap-4">
        <div>
          <div className="text-card-title-lg leading-base font-semibold">
            {blob ? "Did it download?" : "You downloaded this project earlier."}
          </div>
          <div className="mt-1 break-all text-message leading-sm text-muted">
            {fileName}
          </div>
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
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="link"
              icon={<DownloadOutlined />}
              onClick={onDownloadAgain}
              disabled={busy}
            >
              Download again
            </Button>
            {canShare && (
              <Button
                type="link"
                icon={<ShareAltOutlined />}
                onClick={onShare}
                disabled={busy}
              >
                Share / save to Files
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
