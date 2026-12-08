"use client";

import { BgColorsOutlined, RightOutlined, SearchOutlined, SettingOutlined } from "@ant-design/icons";
import { Input } from "antd";
import { useState } from "react";
import ThemeModal from "@/components/settings/ThemeModal";

interface Item {
  key: "theme";
  title: string;
  description: string;
  icon: React.ReactNode;
}

/** Add a new setting by adding an item here and opening its popup below. */
const ITEMS: Item[] = [
  { key: "theme", title: "App Theme", description: "App theme & appearance", icon: <BgColorsOutlined /> },
];

export default function SettingsContent() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Item["key"] | null>(null);

  const q = query.trim().toLowerCase();
  const shown = ITEMS.filter((i) => !q || `${i.title} ${i.description}`.toLowerCase().includes(q));

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6">
          <h1 className="m-0 flex items-center gap-2 text-[17px] font-bold leading-tight text-fg">
            <SettingOutlined className="text-[19px] text-brand" /> Settings
          </h1>
          <p className="m-0 mt-1 text-[13px] leading-snug text-muted">Manage your preferences.</p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-2.5 px-4 pb-32 pt-3 sm:px-6">
        <Input
          allowClear
          prefix={<SearchOutlined className="text-muted" />}
          placeholder="Search settings…"
          aria-label="Search settings"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="!h-10 !rounded-2xl !bg-surface !text-[13px]"
        />
        <div className="mx-0.5 border-t border-line" />

        <div className="flex flex-col gap-2.5">
          {shown.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setOpen(item.key)}
              className="flex w-full cursor-pointer items-center gap-3.5 rounded-[20px] border border-line bg-surface p-3.5 text-left text-fg"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-[19px] text-brand-text">
                {item.icon}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-bold">{item.title}</span>
                <span className="mt-0.5 block text-[13px] text-muted">{item.description}</span>
              </span>
              <RightOutlined className="text-xs text-muted" />
            </button>
          ))}
          {shown.length === 0 && <p className="m-0 py-8 text-center text-[13px] text-muted">No settings match “{query.trim()}”.</p>}
        </div>
      </main>

      <ThemeModal open={open === "theme"} onClose={() => setOpen(null)} />
    </>
  );
}
