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

/** Two buttons at the bottom of a sheet: a quiet one on the left, a thin divider, and the main action as a rounded button on the right. */
export function SheetFooter({
  left,
  right,
}: {
  left: ButtonProps;
  right: ButtonProps;
}) {
  return (
    <div className="flex items-center gap-2.5 px-3.5 py-2.5">
      <Button
        block
        type="text"
        icon={left.icon}
        disabled={left.disabled}
        onClick={left.onClick}
        className="!h-12 !min-w-0 !flex-1 !rounded-xl !text-button-lg !font-semibold !text-fg"
      >
        {left.label}
      </Button>
      <span
        aria-hidden="true"
        className="h-8 w-px shrink-0"
        style={{ background: "var(--line)" }}
      />
      <Button
        block
        type="primary"
        icon={right.icon}
        disabled={right.disabled}
        loading={right.loading}
        onClick={right.onClick}
        className="!h-12 !min-w-0 !flex-[1.7] !rounded-xl !text-button-lg !font-semibold"
        style={{
          boxShadow: right.disabled
            ? undefined
            : "0 6px 16px color-mix(in srgb, var(--brand) 28%, transparent)",
        }}
      >
        {right.label}
      </Button>
    </div>
  );
}

/** Two equal buttons side by side, same size as the editor's Play all / Download bar: an outlined one and a filled one. */
export function SheetFooterPair({
  left,
  right,
}: {
  left: ButtonProps;
  right: ButtonProps;
}) {
  return (
    <div className="flex gap-2 px-3 py-2.5">
      <Button
        size="large"
        icon={left.icon}
        disabled={left.disabled}
        onClick={left.onClick}
        className="!h-11 !min-w-0 !flex-1 !px-3 !font-bold"
      >
        {left.label}
      </Button>
      <Button
        size="large"
        type="primary"
        icon={right.icon}
        disabled={right.disabled}
        loading={right.loading}
        onClick={right.onClick}
        className="!h-11 !min-w-0 !flex-1 !px-3 !font-bold"
        style={{
          boxShadow: right.disabled
            ? undefined
            : "0 6px 16px color-mix(in srgb, var(--brand) 32%, transparent)",
        }}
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
        <div className="mb-1 text-overline font-semibold uppercase tracking-wider text-muted">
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
      className="!h-12 !rounded-none !text-button-lg"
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
