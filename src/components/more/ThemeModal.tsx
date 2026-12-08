"use client";

import { BgColorsOutlined, MoonFilled, SunFilled } from "@ant-design/icons";
import { Button, Modal } from "antd";
import { useTheme } from "@/components/providers/Providers";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ThemeModal({ open, onClose }: Props) {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <Modal
      rootClassName="dialog-modal"
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      closable={false}
      title={
        <span className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/15 text-lg text-brand-text">
            <BgColorsOutlined />
          </span>
          App Theme
        </span>
      }
    >
      <div className="flex flex-col items-center gap-4 pt-2 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand/15 text-3xl text-brand-text">
          <BgColorsOutlined />
        </span>
        <div>
          <div className="text-[18px] font-bold">App Theme</div>
          <div className="mt-1 text-[14px] text-muted">
            Personalize how MediaStudio looks.
          </div>
        </div>

        <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-soft p-3.5 text-left">
          <div className="min-w-0">
            <div className="text-sm font-bold">Display Theme</div>
            <div className="text-[14px] text-muted">
              Toggle between light and dark visual themes
            </div>
          </div>
          <Button
            shape="circle"
            size="large"
            onClick={toggle}
            aria-label={label}
            title={label}
            icon={
              isDark ? (
                <SunFilled style={{ color: "#fadb14" }} />
              ) : (
                <MoonFilled style={{ color: "var(--brand-dark)" }} />
              )
            }
          />
        </div>
      </div>
    </Modal>
  );
}
