"use client";

import { BulbOutlined } from "@ant-design/icons";
import { Button, Modal } from "antd";

interface Props {
  open: boolean;
  onClose: () => void;
}

const TIPS: { title: string; text: string }[] = [
  {
    title: "Add audio",
    text: "Tap + in the editor and pick songs or videos. Only the sound is kept.",
  },
  {
    title: "Cut and arrange",
    text: "Tap a clip's name to trim it, or use ⋮ to split, rename, copy or remove it. Drag the number to change the order.",
  },
  {
    title: "Preview",
    text: "Play all plays the whole mix. Drag the slider or a clip's waveform to jump to any spot.",
  },
  {
    title: "Download or share",
    text: "Download makes an MP3 or WAV file. Share is in each project's ⋮ menu.",
  },
  {
    title: "Deleted something?",
    text: "It stays in the Recycle Bin for 7 days and can be restored.",
  },
  {
    title: "Your files stay with you",
    text: "Everything is stored on this device only, nothing is uploaded.",
  },
];

export default function HelpModal({ open, onClose }: Props) {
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
        <span className="flex items-center gap-2.5 text-modal-title font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <BulbOutlined />
          </span>
          Need Help?
        </span>
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div
          className="max-h-[52vh] overflow-y-auto rounded-xl border border-line bg-surface"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          {TIPS.map((t, i) => (
            <div
              key={t.title}
              className="px-3.5 py-3"
              style={i > 0 ? { borderTop: "1px solid var(--line)" } : undefined}
            >
              <div className="text-section-title font-bold">{t.title}</div>
              <div className="mt-0.5 text-hint leading-snug text-muted">
                {t.text}
              </div>
            </div>
          ))}
        </div>
        <Button block size="large" onClick={onClose} className="!font-bold">
          Done
        </Button>
      </div>
    </Modal>
  );
}
