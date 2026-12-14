"use client";

import { AppstoreAddOutlined } from "@ant-design/icons";
import { Drawer } from "antd";
import { SheetFooterSingle, sheetProps } from "@/components/ui/sheet";
import { useState } from "react";
import {
  TEMPLATES,
  TEMPLATE_GROUPS,
  type Template,
  type TemplateGroup,
} from "@/lib/video/templates";

/** Ready-made looks for the clips you already have. Tapping one applies it (one undo step) and closes the sheet. */
export default function TemplatesSheet({
  open,
  onPick,
  onCounter,
  onClose,
}: {
  open: boolean;
  onPick: (t: Template) => void;
  /** The year counter is not a look for the clips: it adds its own intro, whose years are chosen afterwards. */
  onCounter: () => void;
  onClose: () => void;
}) {
  const [group, setGroup] = useState<TemplateGroup | "All">("All");
  const shown = TEMPLATES.filter((t) => group === "All" || t.group === group);
  return (
    <Drawer
      open={open}
      {...sheetProps}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <AppstoreAddOutlined />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-modal-title font-bold">Templates</span>
            <span className="text-sheet-subtitle font-normal text-muted">
              A look for the clips you have. Undo puts it back.
            </span>
          </span>
        </span>
      }
      footer={
        <SheetFooterSingle button={{ label: "Cancel", onClick: onClose }} />
      }
    >
      <div
        role="tablist"
        aria-label="Template groups"
        className="-mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {(["All", ...TEMPLATE_GROUPS] as const).map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={group === g}
            onClick={() => setGroup(g)}
            className={`h-8 shrink-0 cursor-pointer rounded-full border px-3.5 text-button-sm font-semibold ${
              group === g
                ? "border-brand bg-brand/15 text-brand-text"
                : "border-line bg-surface text-fg"
            }`}
          >
            {g}
          </button>
        ))}
      </div>
      <div className="grid max-h-[52dvh] grid-cols-2 gap-2.5 overflow-y-auto pb-1">
        {(group === "All" || group === "Social") && (
          <button
            type="button"
            onClick={onCounter}
            className="col-span-2 flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-brand bg-brand/10 p-3 text-left text-fg active:bg-brand/20"
          >
            <span className="text-heading-lg leading-none">📅</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-section-title-sm font-bold">
                Year counter
              </span>
              <span className="text-hint text-muted">
                The years race by, then you zoom through them into your video
              </span>
            </span>
            <span className="rounded-md bg-brand/15 px-1.5 py-0.5 text-card-meta font-semibold text-brand-text">
              Intro
            </span>
          </button>
        )}
        {shown.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onPick(t)}
            className="flex min-w-0 cursor-pointer flex-col items-start gap-1 rounded-xl border border-line bg-surface p-3 text-left text-fg active:border-brand active:bg-brand/10"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            <span className="flex w-full items-center justify-between">
              <span className="text-heading-lg leading-none">{t.emoji}</span>
              <span className="rounded-md bg-brand/15 px-1.5 py-0.5 text-card-meta font-semibold text-brand-text">
                {t.ratio === "original" ? "As is" : t.ratio}
              </span>
            </span>
            <span className="text-section-title-sm font-bold">{t.name}</span>
            <span className="text-hint text-muted">{t.note}</span>
          </button>
        ))}
      </div>
    </Drawer>
  );
}
