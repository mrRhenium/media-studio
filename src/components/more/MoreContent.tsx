"use client";

import {
  BgColorsOutlined,
  FolderOpenOutlined,
  RightOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { Input } from "antd";
import { useState } from "react";
import { MoreIcon } from "@/components/layout/icons";
import CategoriesModal from "@/components/more/CategoriesModal";
import ThemeModal from "@/components/more/ThemeModal";

interface Item {
  key: "theme" | "categories";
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
    key: "theme",
    title: "App Theme",
    description: "App theme & appearance",
    icon: <BgColorsOutlined />,
  },
];

export default function MoreContent() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Item["key"] | null>(null);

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
              className="flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line bg-surface p-3.5 text-left text-fg"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-[19px] text-brand-text">
                {item.icon}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-bold">{item.title}</span>
                <span className="mt-0.5 block text-[14px] text-muted">
                  {item.description}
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
    </>
  );
}
