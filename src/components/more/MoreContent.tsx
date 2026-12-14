"use client";

import {
  AudioOutlined,
  BgColorsOutlined,
  BulbOutlined,
  DeleteOutlined,
  FontColorsOutlined,
  FontSizeOutlined,
  FolderOpenOutlined,
  QuestionCircleOutlined,
  RightOutlined,
  SearchOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { App, Input } from "antd";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MoreIcon } from "@/components/layout/icons";
import CategoriesModal from "@/components/more/CategoriesModal";
import BinModal from "@/components/more/BinModal";
import HelpModal from "@/components/more/HelpModal";
import { FontFamilyModal, FontSizeModal } from "@/components/more/FontModals";
import ThemeModal from "@/components/more/ThemeModal";
import { listBin } from "@/lib/storage/bin";
import { restoreBackups } from "@/lib/storage/backup";
import { noteInAppNav } from "@/lib/back-stack";
import SpeechModelsModal from "@/components/more/SpeechModelsModal";
import { formatBytes } from "@/lib/utils/format";
import { speechModelBytes } from "@/lib/video/caption-options";

interface Item {
  key:
    | "theme"
    | "fontSize"
    | "fontFamily"
    | "categories"
    | "bin"
    | "restore"
    | "speech"
    | "help";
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
    key: "restore",
    title: "Restore from backup",
    description: "Bring back projects from backup files",
    icon: <UploadOutlined />,
  },
  {
    key: "theme",
    title: "App Theme",
    description: "App theme & appearance",
    icon: <BgColorsOutlined />,
  },
  {
    key: "fontSize",
    title: "Font Size",
    description: "Make text smaller or larger",
    icon: <FontSizeOutlined />,
  },
  {
    key: "fontFamily",
    title: "Font Family",
    description: "Choose the typeface of the app",
    icon: <FontColorsOutlined />,
  },
  // Auto captions are part of the video editor, so this shows only where it is turned on.
  ...(process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true"
    ? [
        {
          key: "speech" as const,
          title: "Speech models",
          description: "Downloaded for auto captions",
          icon: <AudioOutlined />,
        },
      ]
    : []),
];

export default function MoreContent() {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const { message } = App.useApp();
  const backupInput = useRef<HTMLInputElement>(null);
  // Restore: one or more backup files, each with one or more projects.
  const restore = async (files: File[]) => {
    const key = "restore";
    message.loading({ key, content: "Restoring…", duration: 0 });
    try {
      const r = await restoreBackups(files, (done, total) =>
        message.loading({
          key,
          content:
            total > 1
              ? `Restoring ${Math.min(done + 1, total)} of ${total}…`
              : "Restoring…",
          duration: 0,
        }),
      );
      message.destroy(key);
      const n = r.restored.length;
      if (n > 0)
        message.success(
          n === 1
            ? `Restored “${r.restored[0].name}” as a new project.`
            : `Restored ${n} projects.`,
        );
      if (r.already.length > 0)
        message.info({
          content:
            r.already.length === 1
              ? `“${r.already[0]}” is already in your projects, so it was left out.`
              : `${r.already.length} projects are already in your projects, so they were left out.`,
          duration: 6,
        });
      if (r.failed.length > 0)
        message.error({
          content:
            r.failed.length === 1
              ? `${r.failed[0].file}: ${r.failed[0].message}`
              : `${r.failed.length} couldn't be restored: ${r.failed.map((f) => `${f.file} (${f.message})`).join(", ")}`,
          duration: 8,
        });
      if (n > 0) {
        noteInAppNav();
        router.push("/");
      }
    } catch (err) {
      message.destroy(key);
      message.error(
        err instanceof Error ? err.message : "Couldn't restore that file.",
      );
    }
  };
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

  // Space taken by the speech models that auto captions downloaded (null while it is being measured).
  const [speechBytes, setSpeechBytes] = useState<number | null>(null);
  const [speechVersion, setSpeechVersion] = useState(0);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_ENABLE_VIDEO !== "true") return;
    let cancelled = false;
    speechModelBytes()
      .then((n) => !cancelled && setSpeechBytes(n))
      .catch(() => !cancelled && setSpeechBytes(0));
    return () => {
      cancelled = true;
    };
  }, [speechVersion]);
  const q = query.trim().toLowerCase();
  const shown = ITEMS.filter(
    (i) => !q || `${i.title} ${i.description}`.toLowerCase().includes(q),
  );

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6">
          <h1 className="m-0 flex items-center gap-2 text-page-title font-bold leading-tight text-fg">
            <span className="text-headline-lg text-brand">
              <MoreIcon />
            </span>{" "}
            More
          </h1>
          <p className="m-0 mt-1 text-message-sm leading-snug text-muted">
            Your categories and app preferences.
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-2.5 px-4 pb-32 pt-3 sm:px-6">
        <Input
          allowClear
          prefix={<SearchOutlined className="text-muted" />}
          placeholder="Search menu…"
          aria-label="Search More"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="!h-10 !rounded-xl !bg-soft !text-small"
        />

        <div className="flex flex-col gap-2.5">
          {shown.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.key === "restore") backupInput.current?.click();
                else setOpen(item.key);
              }}
              className="flex w-full cursor-pointer items-center gap-3.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-left text-fg"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon-lg text-brand-text">
                {item.icon}
                {/* Recycle Bin: how many items are waiting, as a badge on the icon */}
                {item.key === "bin" && binCount > 0 && (
                  <span
                    className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full px-1 text-badge-sm font-bold leading-none tabular-nums"
                    style={{
                      background: "#e5412d",
                      color: "#ffffff",
                      boxShadow: "0 0 0 2px var(--surface)",
                    }}
                    aria-label={`${binCount} items`}
                  >
                    {binCount > 99 ? "99+" : binCount}
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-section-title font-bold">
                  {item.title}
                </span>
                <span className="mt-0.5 block text-card-meta-sm text-muted">
                  {item.key === "bin"
                    ? `${binCount > 0 ? `${binCount} item${binCount === 1 ? "" : "s"}` : "Empty"} · kept for 7 days`
                    : item.key === "speech"
                      ? speechBytes
                        ? `${item.description} · ${formatBytes(speechBytes)}`
                        : speechBytes === 0
                          ? "None downloaded"
                          : item.description
                      : item.description}
                </span>
              </span>
              <RightOutlined className="text-caption text-muted" />
            </button>
          ))}
          {!q && (
            <button
              type="button"
              onClick={() => setOpen("help")}
              className="mt-1 flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 bg-brand/10 px-3.5 py-3.5 text-left text-fg"
            >
              <span className="text-metric text-brand">
                <BulbOutlined />
              </span>
              <span
                className="self-stretch"
                style={{ borderLeft: "1.5px solid var(--brand)", opacity: 0.5 }}
              />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-section-title-sm font-bold">
                  Need Help?
                </span>
                <span className="mt-0.5 block text-card-meta-sm text-muted">
                  Tips for using KiNiStudio.
                </span>
              </span>
              <QuestionCircleOutlined className="text-heading text-brand" />
            </button>
          )}
          {shown.length === 0 && (
            <p className="m-0 py-8 text-center text-message-sm text-muted">
              Nothing matches “{query.trim()}”.
            </p>
          )}
        </div>
      </main>

      <input
        ref={backupInput}
        type="file"
        multiple
        className="hidden"
        aria-label="Choose backup files"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length > 0) void restore(files);
        }}
      />
      <CategoriesModal
        open={open === "categories"}
        onClose={() => setOpen(null)}
      />
      <HelpModal open={open === "help"} onClose={() => setOpen(null)} />
      <ThemeModal open={open === "theme"} onClose={() => setOpen(null)} />
      <FontSizeModal open={open === "fontSize"} onClose={() => setOpen(null)} />
      <FontFamilyModal
        open={open === "fontFamily"}
        onClose={() => setOpen(null)}
      />
      <SpeechModelsModal
        open={open === "speech"}
        onClose={() => setOpen(null)}
        onChanged={() => setSpeechVersion((v) => v + 1)}
      />
      <BinModal
        open={open === "bin"}
        onClose={() => setOpen(null)}
        onChanged={() => setBinVersion((v) => v + 1)}
      />
    </>
  );
}
