"use client";

import { FormatPainterOutlined } from "@ant-design/icons";
import { Checkbox, Drawer, Switch } from "antd";
import { useState } from "react";
import { SheetFooterSingle, sheetProps } from "@/components/ui/sheet";
import { formatTime } from "@/lib/utils/format";

/** What to copy from the chosen text onto the other texts. */
export interface StyleParts {
  /** Font, size, colours, outline, box, opacity, bold, italic, alignment. */
  look: boolean;
  /** How the text appears and disappears. */
  anim: boolean;
  /** Where it sits on the picture, and its motion. */
  place: boolean;
}

const ROWS: Array<{ key: keyof StyleParts; title: string; note: string }> = [
  {
    key: "look",
    title: "Look",
    note: "Font, size, colour, outline and box",
  },
  {
    key: "anim",
    title: "Animation",
    note: "How the words appear and go",
  },
  {
    key: "place",
    title: "Position and motion",
    note: "Where it sits, and how it moves",
  },
];

/**
 * Copies one text's style onto all the other texts at once (the subtitles made from speech are many texts, and
 * changing them one by one takes long). The words and the times are never touched. One undo step.
 */
export default function StyleAllSheet({
  open,
  texts,
  onApply,
  onClose,
}: {
  open: boolean;
  /** The other texts that can be changed, in the order they show. */
  texts: Array<{ id: string; text: string; start: number }>;
  onApply: (parts: StyleParts, ids: string[]) => void;
  onClose: () => void;
}) {
  const [parts, setParts] = useState<StyleParts>({
    look: true,
    anim: true,
    place: false,
  });
  // null = every text ticked (the start); a set once the user changes the ticks. Reset when the sheet closes.
  const [ticked, setTicked] = useState<Set<string> | null>(null);
  const chosen = texts.filter((t) => !ticked || ticked.has(t.id));
  const count = chosen.length;
  const any = parts.look || parts.anim || parts.place;
  const toggle = (id: string) =>
    setTicked((cur) => {
      const next = new Set(cur ?? texts.map((t) => t.id));
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const close = () => {
    setTicked(null);
    onClose();
  };
  return (
    <Drawer
      open={open}
      {...sheetProps}
      onClose={close}
      title={
        <span className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <FormatPainterOutlined />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-modal-title font-bold">Style all texts</span>
            <span className="text-sheet-subtitle font-normal text-muted">
              Copy this text&apos;s style to the others. Undo puts it back.
            </span>
          </span>
        </span>
      }
      footer={
        <SheetFooterSingle
          button={{
            label: `Apply to ${count} other text${count === 1 ? "" : "s"}`,
            disabled: !any || count === 0,
            onClick: () => {
              onApply(
                parts,
                chosen.map((t) => t.id),
              );
              setTicked(null);
            },
          }}
        />
      }
    >
      <div className="flex flex-col">
        {ROWS.map((r, i) => (
          <label
            key={r.key}
            className={`flex cursor-pointer items-center gap-3 py-2.5 ${i > 0 ? "border-t border-line" : ""}`}
          >
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="text-card-title font-semibold">{r.title}</span>
              <span className="text-hint text-muted">{r.note}</span>
            </span>
            <Switch
              checked={parts[r.key]}
              onChange={(v) => setParts((p) => ({ ...p, [r.key]: v }))}
              aria-label={r.title}
            />
          </label>
        ))}
      </div>
      <div
        className="-mx-[14px] mt-1 px-[14px] pt-2.5"
        style={{ borderTop: "1px solid var(--line)" }}
      >
        <div className="mb-1 flex items-center justify-between">
          <span className="text-overline font-semibold uppercase tracking-wider text-muted">
            Texts to change · {count} of {texts.length}
          </span>
          <button
            type="button"
            onClick={() => setTicked(count === texts.length ? new Set() : null)}
            className="cursor-pointer border-0 bg-transparent p-0 text-button-sm font-semibold text-brand-text"
          >
            {count === texts.length ? "Clear" : "Select all"}
          </button>
        </div>
        <div
          className="max-h-[26dvh] overflow-y-auto"
          role="group"
          aria-label="Texts to change"
        >
          {texts.map((t) => (
            <label
              key={t.id}
              className="flex cursor-pointer items-center gap-2.5 border-t border-line py-2 first:border-t-0"
            >
              <Checkbox
                checked={!ticked || ticked.has(t.id)}
                onChange={() => toggle(t.id)}
              />
              <span className="min-w-0 flex-1 truncate text-body">
                {t.text.trim() || "(empty text)"}
              </span>
              <span className="shrink-0 text-hint tabular-nums text-muted">
                {formatTime(t.start)}
              </span>
            </label>
          ))}
        </div>
      </div>
    </Drawer>
  );
}
