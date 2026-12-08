"use client";

import { CloseOutlined } from "@ant-design/icons";
import { Button, type DrawerProps } from "antd";
import { useState } from "react";
import { createPortal } from "react-dom";

/**
 * The look shared by every bottom sheet: compact header with the close button on the right, small
 * padding, and a footer bar for the buttons. Spread `sheetProps` on the Drawer and pass a
 * <SheetFooter> as its `footer`.
 */
export const sheetProps: DrawerProps = {
  placement: "bottom",
  size: "auto",
  destroyOnHidden: true,
  closable: {
    placement: "end",
    closeIcon: (
      <span className="close-dot">
        <CloseOutlined />
      </span>
    ),
    "aria-label": "Close",
  },
  styles: {
    header: { padding: "8px 14px" },
    body: { padding: "12px 14px 14px" },
    footer: {
      padding: 0,
      paddingBottom: "env(safe-area-inset-bottom)",
      borderTop: "1px solid var(--line)",
      background: "var(--surface)",
    },
  },
  style: {
    borderTopLeftRadius: "var(--radius-sheet)",
    borderTopRightRadius: "var(--radius-sheet)",
  },
};

interface ButtonProps {
  label: React.ReactNode;
  onClick: () => void;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
}

/** Two buttons filling the bottom edge of a sheet: a quiet one on the left, the main action on the right. */
export function SheetFooter({
  left,
  right,
}: {
  left: ButtonProps;
  right: ButtonProps;
}) {
  return (
    <div className="grid grid-cols-2">
      <Button
        block
        type="text"
        icon={left.icon}
        disabled={left.disabled}
        onClick={left.onClick}
        className="!h-12 !rounded-none !text-[16px] !text-fg"
      >
        {left.label}
      </Button>
      <Button
        block
        type="primary"
        icon={right.icon}
        disabled={right.disabled}
        loading={right.loading}
        onClick={right.onClick}
        className="!h-12 !rounded-none !text-[16px]"
      >
        {right.label}
      </Button>
    </div>
  );
}

/** A titled part of a sheet, separated from the one above by a thin line that runs edge to edge. */
export function SheetSection({
  label,
  children,
}: {
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className="-mx-[14px] px-[14px] pt-3"
      style={{ borderTop: "1px solid var(--line)" }}
    >
      {label && (
        <div className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-muted">
          {label}
        </div>
      )}
      {children}
    </section>
  );
}

/** One button filling the whole bottom edge of a sheet (no space around it). */
export function SheetFooterSingle({ button }: { button: ButtonProps }) {
  return (
    <Button
      block
      type="primary"
      icon={button.icon}
      disabled={button.disabled}
      loading={button.loading}
      onClick={button.onClick}
      className="!h-12 !rounded-none !text-[16px]"
    >
      {button.label}
    </Button>
  );
}

/**
 * For sheets whose buttons depend on state kept inside the sheet's body: the Drawer gets `slot` as its
 * footer, and the body draws its <SheetFooter> into it with `mount(...)`.
 */
export function useSheetFooterSlot() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  return {
    slot: <div ref={setEl} />,
    mount: (node: React.ReactNode) => (el ? createPortal(node, el) : null),
  };
}
