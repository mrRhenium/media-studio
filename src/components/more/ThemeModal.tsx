"use client";

import { BgColorsOutlined, CheckOutlined } from "@ant-design/icons";
import { Button, Modal } from "antd";
import { useState } from "react";
import { useTheme, type ThemeMode } from "@/components/providers/Providers";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ThemeModal({ open, onClose }: Props) {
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
            <BgColorsOutlined />
          </span>
          App Theme
        </span>
      }
    >
      <Body onClose={onClose} />
    </Modal>
  );
}

const OPTIONS: { id: ThemeMode; title: string; text: string }[] = [
  {
    id: "light",
    title: "Light Theme",
    text: "Bright and easy to read in daylight.",
  },
  { id: "dark", title: "Dark Theme", text: "A sleek dark mode experience." },
];

function Body({ onClose }: { onClose: () => void }) {
  const { theme, toggle } = useTheme();
  // Nothing changes until "Apply Theme" is pressed.
  const [pick, setPick] = useState<ThemeMode>(theme);

  const apply = () => {
    if (pick !== theme) toggle();
    onClose();
  };

  return (
    <div className="flex flex-col gap-3.5 pt-1">
      <p className="m-0 text-message-sm text-muted">
        Personalize how MediaStudio looks.
      </p>

      <div
        role="radiogroup"
        aria-label="Theme"
        className="flex flex-col gap-2.5"
      >
        {OPTIONS.map((o) => {
          const on = pick === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPick(o.id)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-left text-fg ${
                on ? "border-brand bg-brand/10" : "border-line bg-surface"
              }`}
            >
              <Preview dark={o.id === "dark"} />
              <span className="min-w-0 flex-1">
                <span className="block text-card-title font-bold leading-tight">
                  {o.title}
                </span>
                <span className="mt-0.5 block text-card-meta leading-snug text-muted">
                  {o.text}
                </span>
                {theme === o.id && (
                  <span
                    className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-badge font-semibold ${
                      on ? "bg-brand/20 text-brand-text" : "bg-soft text-muted"
                    }`}
                  >
                    Current
                  </span>
                )}
              </span>
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center self-start rounded-full text-badge ${
                  on
                    ? "bg-brand text-brand-contrast"
                    : "border-2 border-line text-transparent"
                }`}
              >
                <CheckOutlined />
              </span>
            </button>
          );
        })}
      </div>

      <Button
        block
        size="large"
        type="primary"
        onClick={apply}
        className="!font-bold"
      >
        Apply Theme
      </Button>
    </div>
  );
}

/** A tiny picture of the app in that theme. */
function Preview({ dark }: { dark: boolean }) {
  const page = dark ? "#23242c" : "#ffffff";
  const side = dark ? "#2d2e37" : "#eef0f4";
  const bar = dark ? "#4a4c58" : "#d3d6de";
  const tile = dark ? "#3b3d49" : "#fbe3d6";
  return (
    <span
      aria-hidden="true"
      className="relative block h-[76px] w-[104px] shrink-0 overflow-hidden rounded-lg border border-line"
      style={{ background: page }}
    >
      <span className="absolute left-1.5 top-1.5 flex gap-1">
        {["#ee5a52", "#f5b83d", "#4cbb5a"].map((c) => (
          <i
            key={c}
            className="block h-1.5 w-1.5 rounded-full"
            style={{ background: c }}
          />
        ))}
      </span>
      <span
        className="absolute bottom-0 left-0 top-5 w-6"
        style={{ background: side }}
      >
        {[6, 12, 18].map((t, i) => (
          <i
            key={t}
            className="absolute left-1.5 block h-1 rounded-sm"
            style={{ top: t, width: i === 2 ? 8 : 14, background: bar }}
          />
        ))}
      </span>
      <span
        className="absolute left-[30px] right-2 top-6 grid h-8 place-items-center rounded"
        style={{ background: tile }}
      >
        <i
          className="block"
          style={{
            borderLeft: "9px solid var(--brand)",
            borderTop: "6px solid transparent",
            borderBottom: "6px solid transparent",
          }}
        />
      </span>
      <i
        className="absolute left-[30px] top-[62px] block h-1 w-12 rounded-sm"
        style={{ background: bar }}
      />
      <i
        className="absolute left-[30px] top-[69px] block h-1 w-7 rounded-sm"
        style={{ background: bar }}
      />
    </span>
  );
}
