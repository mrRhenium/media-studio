"use client";

import {
  CheckOutlined,
  FontColorsOutlined,
  FontSizeOutlined,
} from "@ant-design/icons";
import { Button, Modal } from "antd";
import { useEffect, useState } from "react";
import { useAppearance } from "@/components/providers/Providers";
import {
  FONT_FAMILIES,
  FONT_SIZES,
  type FontFamilyId,
  type FontSizeId,
} from "@/lib/appearance";

interface Props {
  open: boolean;
  onClose: () => void;
}

/** One popup for both text preferences. Tapping a choice shows it on the whole app at once; Apply keeps it. */
function FontModal({
  open,
  onClose,
  kind,
}: Props & { kind: "size" | "family" }) {
  const isSize = kind === "size";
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
            {isSize ? <FontSizeOutlined /> : <FontColorsOutlined />}
          </span>
          {isSize ? "Font Size" : "Font Family"}
        </span>
      }
    >
      <Body kind={kind} onClose={onClose} />
    </Modal>
  );
}

export const FontSizeModal = (p: Props) => <FontModal {...p} kind="size" />;
export const FontFamilyModal = (p: Props) => <FontModal {...p} kind="family" />;

function Body({
  kind,
  onClose,
}: {
  kind: "size" | "family";
  onClose: () => void;
}) {
  const { saved, apply, preview, restore } = useAppearance();
  const isSize = kind === "size";
  const [pick, setPick] = useState<FontSizeId | FontFamilyId>(
    isSize ? saved.size : saved.font,
  );
  // Closing without Apply drops the trial and goes back to the saved look.
  useEffect(() => restore, [restore]);

  const choose = (id: FontSizeId | FontFamilyId) => {
    setPick(id);
    preview(
      isSize
        ? { size: id as FontSizeId, font: saved.font }
        : { size: saved.size, font: id as FontFamilyId },
    );
  };
  const keep = () => {
    apply(
      isSize
        ? { size: pick as FontSizeId, font: saved.font }
        : { size: saved.size, font: pick as FontFamilyId },
    );
    onClose();
  };
  const rows = isSize ? FONT_SIZES : FONT_FAMILIES;
  const current = isSize ? saved.size : saved.font;

  return (
    <div className="flex flex-col gap-3.5 pt-1">
      <p className="m-0 text-message-sm text-muted">
        {isSize
          ? "Make the text in the app smaller or larger. You see the change right away."
          : "Choose the typeface used across the app. You see the change right away."}
      </p>

      <div
        role="radiogroup"
        aria-label={isSize ? "Font size" : "Font family"}
        className="flex flex-col gap-2.5"
      >
        {rows.map((o, i) => {
          const on = pick === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(o.id)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-left text-fg ${
                on ? "border-brand bg-brand/10" : "border-line bg-surface"
              }`}
            >
              <span
                aria-hidden="true"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/15 font-bold text-brand-text"
                style={{
                  // Size rows: a bigger "A" for each step. Family rows: "Aa" in its own typeface.
                  fontFamily: isSize
                    ? undefined
                    : (o as (typeof FONT_FAMILIES)[number]).stack,
                  fontSize: isSize
                    ? `calc(var(--fs-small) * ${0.9 + i * 0.22})`
                    : undefined,
                }}
              >
                {isSize ? "A" : <span className="text-heading">Aa</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className="block text-card-title font-bold leading-tight"
                  style={
                    isSize
                      ? undefined
                      : {
                          fontFamily: (o as (typeof FONT_FAMILIES)[number])
                            .stack,
                        }
                  }
                >
                  {o.title}
                </span>
                <span className="mt-0.5 block text-card-meta leading-snug text-muted">
                  {o.text}
                </span>
                {current === o.id && (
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
        onClick={keep}
        className="!font-bold"
      >
        {isSize ? "Apply Font Size" : "Apply Font"}
      </Button>
    </div>
  );
}
