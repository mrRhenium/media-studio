"use client";

import {
  BgColorsOutlined,
  DeleteOutlined,
  FolderOpenOutlined,
  RightOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { Input } from "antd";
import { useEffect, useState } from "react";
import { MoreIcon } from "@/components/layout/icons";
import CategoriesModal from "@/components/more/CategoriesModal";
import BinModal from "@/components/more/BinModal";
import ThemeModal from "@/components/more/ThemeModal";
import { listBin } from "@/lib/storage/bin";

interface Item {
  key: "theme" | "categories" | "bin";
  title: string;
  description: string;
  icon: React.ReactNode;
}

/** Add a new setting by adding an item here and opening its popup below. */
const ITEMS: Item[] = [
  {
    key: "categories",
    title: "Categories",
    description: "Organize your projects into groups",
    icon: <FolderOpenOutlined />,
  },
  {
    key: "bin",
    title: "Recycle Bin",
    description: "Restore deleted items",
    icon: <DeleteOutlined />,
  },
  {
    key: "theme",
    title: "App Theme",
    description: "App theme & appearance",
    icon: <BgColorsOutlined />,
  },
];

export default function MoreContent() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Item["key"] | null>(null);
  // How many things are in the Recycle Bin, shown as a badge on its row.
  const [binCount, setBinCount] = useState(0);
  const [binVersion, setBinVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    listBin()
      .then((list) => !cancelled && setBinCount(list.length))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [binVersion]);

  const q = query.trim().toLowerCase();
  const shown = ITEMS.filter(
    (i) => !q || `${i.title} ${i.description}`.toLowerCase().includes(q),
  );

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6">
          <h1 className="m-0 flex items-center gap-2 text-[18px] font-bold leading-tight text-fg">
            <span className="text-[21px] text-brand">
              <MoreIcon />
            </span>{" "}
            More
          </h1>
          <p className="m-0 mt-1 text-[14px] leading-snug text-muted">
            Your categories and app preferences.
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-2.5 px-4 pb-32 pt-3 sm:px-6">
        <Input
          allowClear
          prefix={<SearchOutlined className="text-muted" />}
          placeholder="Search…"
          aria-label="Search More"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="!h-10 !rounded-2xl !bg-surface !text-[14px]"
        />
        <div className="mx-0.5 border-t border-line" />

        <div className="flex flex-col gap-2.5">
          {shown.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setOpen(item.key)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-fg"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-[19px] text-brand-text">
                {item.icon}
                {/* Recycle Bin: how many items are waiting, as a badge on the icon */}
                {item.key === "bin" && binCount > 0 && (
                  <span
                    className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] font-bold leading-none tabular-nums"
                    style={{
                      background: "var(--brand)",
                      color: "var(--brand-contrast)",
                      boxShadow: "0 0 0 2px var(--surface)",
                    }}
                    aria-label={`${binCount} items`}
                  >
                    {binCount > 99 ? "99+" : binCount}
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[15px] font-bold">
                  {item.title}
                </span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  {item.key === "bin"
                    ? `${binCount > 0 ? `${binCount} item${binCount === 1 ? "" : "s"}` : "Empty"} · kept for 7 days`
                    : item.description}
                </span>
              </span>
              <RightOutlined className="text-xs text-muted" />
            </button>
          ))}
          {shown.length === 0 && (
            <p className="m-0 py-8 text-center text-[14px] text-muted">
              Nothing matches “{query.trim()}”.
            </p>
          )}
        </div>
      </main>

      <CategoriesModal
        open={open === "categories"}
        onClose={() => setOpen(null)}
      />
      <ThemeModal open={open === "theme"} onClose={() => setOpen(null)} />
      <BinModal
        open={open === "bin"}
        onClose={() => setOpen(null)}
        onChanged={() => setBinVersion((v) => v + 1)}
      />
    </>
  );
}
