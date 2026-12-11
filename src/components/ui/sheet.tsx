"use client";

import { ArrowLeftOutlined, CloseOutlined } from "@ant-design/icons";
import { Button, type DrawerProps } from "antd";
import { useEffect, useRef, useState } from "react";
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

/**
 * A full page for a long task (Edit Clip, Split Clip): a header with a Back button on the left (no close button),
 * the content, and a footer bar. It covers the whole screen. The phone's own Back button (or the browser's) leaves
 * it too, the same as the header's, by way of one history entry that is added while it is open.
 */
export function SheetPage({
  open,
  onBack,
  icon,
  title,
  subtitle,
  badge,
  footer,
  children,
}: {
  open: boolean;
  /** Back was pressed. It may ask a question first; the page stays until `open` turns false. */
  onBack: () => void;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const backRef = useRef(onBack);
  useEffect(() => {
    backRef.current = onBack;
  });

  useEffect(() => {
    if (!open) return;
    const mark = { ...(window.history.state ?? {}), sheetPage: true };
    window.history.pushState(mark, "");
    const onPop = (e: PopStateEvent) => {
      if (e.state?.sheetPage) return; // still on our own entry
      // Back was pressed: stay here until the page decides (it may ask about unsaved changes first).
      window.history.pushState(mark, "");
      backRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".ant-modal-wrap"))
        backRef.current();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      // Closing the page takes its history entry away again.
      if (window.history.state?.sheetPage) window.history.back();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-label={title}
      className="fixed inset-0 z-[990] flex flex-col bg-surface"
    >
      <header
        className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-2 py-2"
        style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={() => backRef.current()}
          aria-label="Back"
          className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-heading text-fg hover:bg-fg/5"
        >
          <ArrowLeftOutlined />
        </button>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
          {icon}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-sheet-title font-bold">{title}</span>
          {subtitle && (
            <span className="block truncate text-sheet-subtitle font-normal text-muted">
              {subtitle}
            </span>
          )}
        </span>
        {badge}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-[14px] pb-3.5 pt-3">
        {children}
      </div>
      {footer && (
        <footer
          className="shrink-0 border-t border-line bg-surface"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {footer}
        </footer>
      )}
    </div>
  );
}
