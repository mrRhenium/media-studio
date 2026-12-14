"use client";

import {
  CustomerServiceFilled,
  DeleteOutlined,
  PictureOutlined,
} from "@ant-design/icons";
import { Button } from "antd";
import { useRef } from "react";
import { IMAGE_ACCEPT_ATTR } from "@/constants/limits";
import CoverThumb from "@/components/editor/CoverThumb";
import { useBlobUrl } from "@/hooks/useBlobUrl";

/**
 * The cover picture of an audio project: shown on its card in the project list. One picture from the gallery,
 * cut to the card's 16:9 shape (see `coverFromPicture` in EditorClient).
 */
export default function AudioCoverRow({
  cover,
  busy,
  disabled,
  onPick,
  onClear,
}: {
  cover?: Blob;
  busy: boolean;
  disabled: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const url = useBlobUrl(cover ?? null);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2">
      <CoverThumb
        url={url}
        empty={
          <CustomerServiceFilled
            className="text-heading-lg"
            style={{ color: "var(--kind-audio-text)" }}
          />
        }
        className="aspect-video w-20 shrink-0 !rounded-lg"
      />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-card-title-sm font-semibold">
          Cover picture
        </span>
        <span className="block text-card-meta-sm text-muted">
          {cover
            ? "Shown on this project's card"
            : "Pick a picture for this project's card"}
        </span>
      </span>
      <Button
        size="small"
        icon={<PictureOutlined />}
        loading={busy}
        disabled={disabled}
        onClick={() => input.current?.click()}
        className="!font-semibold"
      >
        {cover ? "Change" : "Add"}
      </Button>
      {cover && (
        <Button
          size="small"
          danger
          type="text"
          shape="circle"
          icon={<DeleteOutlined />}
          disabled={disabled || busy}
          onClick={onClear}
          aria-label="Remove the cover picture"
          title="Remove"
        />
      )}
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT_ATTR}
        hidden
        aria-label="Choose a cover picture"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPick(f);
        }}
      />
    </div>
  );
}
