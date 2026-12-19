"use client";

import { LoadingOutlined, PlusOutlined } from "@ant-design/icons";
import { App } from "antd";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { MoreIcon } from "@/components/layout/icons";
import NewProjectModal from "@/components/projects/NewProjectModal";
import { VIDEO_ENABLED } from "@/lib/features";
import { createProject } from "@/lib/storage/projects";
import type { ProjectKind } from "@/types";
import { noteInAppNav, useBackLayer } from "@/lib/back-stack";

/** More was opened from the Projects tab (so going back returns there). */
let moreFromProjects = false;

const noSubscribe = () => () => {};
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Bottom navigation for the main pages (Projects, More). The raised middle button starts a new project. */
export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { message } = App.useApp();
  const [creating, setCreating] = useState(false);
  // With video switched on, the + button asks what to make first (audio or video).
  const [chooseOpen, setChooseOpen] = useState(false);

  // In the installed app, Back on Projects warns once before it closes the app.
  const standalone = useSyncExternalStore(
    noSubscribe,
    isStandalone,
    () => false,
  );
  useBackLayer(pathname === "/" && standalone, () =>
    message.info("Press back again to exit"),
  );

  async function newProject(kind: ProjectKind = "audio") {
    if (creating) return;
    setCreating(true);
    try {
      const p =
        kind === "video"
          ? await createProject("Untitled video", "video")
          : await createProject();
      noteInAppNav();
      router.push(`${kind === "video" ? "/video" : "/editor"}?id=${p.id}`);
    } catch {
      setCreating(false);
      message.error(
        "Couldn't create a project. Saving may not be available here.",
      );
    }
  }

  const tabs = [
    {
      href: "/",
      label: "Projects",
      icon: <DashboardIcon />,
      active: <DashboardIcon filled />,
    },
    {
      href: "/more",
      label: "More",
      icon: <MoreIcon />,
      active: <MoreIcon filled />,
    },
  ];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-nav"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid h-16 w-full max-w-3xl grid-cols-3 items-center px-2">
        <NavTab
          {...tabs[0]}
          current={pathname === tabs[0].href}
          onClick={(e) => {
            // Back to Projects from More goes back, so switching tabs doesn't pile up steps.
            if (pathname === "/more" && moreFromProjects) {
              e.preventDefault();
              moreFromProjects = false;
              router.back();
            }
          }}
        />

        <div className="flex flex-col items-center justify-center gap-0.5">
          <button
            type="button"
            onClick={() =>
              VIDEO_ENABLED ? setChooseOpen(true) : void newProject()
            }
            disabled={creating}
            aria-label="New project"
            className="-mt-10 grid h-14 w-14 cursor-pointer place-items-center rounded-full border-4 text-display-xs leading-2xl text-brand-contrast active:scale-95"
            style={{
              borderColor: "var(--nav-bg)",
              background: "var(--brand-grad)",
              boxShadow:
                "0 8px 20px color-mix(in srgb, var(--brand) 45%, transparent)",
              transition: "transform .12s",
            }}
          >
            {creating ? <LoadingOutlined /> : <PlusOutlined />}
          </button>
          <span className="text-nav-label font-medium leading-xs text-nav-gray">
            Create
          </span>
        </div>

        <NavTab
          {...tabs[1]}
          current={pathname === tabs[1].href}
          onClick={() => {
            if (pathname === "/") moreFromProjects = true;
          }}
        />
      </div>
      {VIDEO_ENABLED && (
        <NewProjectModal
          open={chooseOpen}
          busy={creating}
          onPick={(kind) => void newProject(kind)}
          onClose={() => setChooseOpen(false)}
        />
      )}
    </nav>
  );
}

function NavTab({
  href,
  label,
  icon,
  active,
  current,
  onClick,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  active: React.ReactNode;
  current: boolean;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      // The `!` matters: antd's global link color would otherwise win over these classes.
      // Same gray for every tab; the current one is marked by its filled icon and bold label.
      className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-nav-label leading-xs no-underline ${
        current ? "font-bold !text-brand-text" : "font-medium !text-nav-gray"
      }`}
    >
      <span className="text-metric leading-none">
        {current ? active : icon}
      </span>
      <span>{label}</span>
    </Link>
  );
}

/** Dashboard icon: four panels, tall and short, in a grid. Draws in the text color, outlined or filled. */
function DashboardIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  );
}
