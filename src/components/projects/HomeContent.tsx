"use client";

import {
  CheckCircleFilled,
  CustomerServiceFilled,
  FilterOutlined,
  PlusOutlined,
  SearchOutlined,
  VideoCameraFilled,
} from "@ant-design/icons";
import { Alert, App, Badge, Button, Input } from "antd";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import FilterDrawer from "@/components/projects/FilterDrawer";
import NewProjectModal from "@/components/projects/NewProjectModal";
import ProjectList from "@/components/projects/ProjectList";
import { useCategories } from "@/components/projects/useCategories";
import {
  NO_FILTERS,
  activeFilterCount,
  type ProjectFilters,
} from "@/lib/projects/filters";
import StorageNote from "@/components/projects/StorageNote";
import { APP_NAME } from "@/constants/app";
import { VIDEO_ENABLED } from "@/lib/features";
import { createProject } from "@/lib/storage/projects";
import type { ProjectKind } from "@/types";
import { looksLikePrivateMode } from "@/lib/storage/space";
import { noteInAppNav } from "@/lib/back-stack";
import { sharedTypes } from "@/lib/shared-files";

export default function HomeContent() {
  const router = useRouter();
  const { message } = App.useApp();
  const [creating, setCreating] = useState(false);
  const [chooseOpen, setChooseOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const [privateMode, setPrivateMode] = useState(false);
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(0);
  const [filters, setFilters] = useState<ProjectFilters>(NO_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const { categories, reload: reloadCategories } = useCategories();
  const activeFilters = activeFilterCount(filters);
  const resetAll = useCallback(() => {
    setQuery("");
    setFilters(NO_FILTERS);
  }, []);

  const onError = useCallback(() => setBroken(true), []);

  useEffect(() => {
    void looksLikePrivateMode().then((limited) => {
      if (limited && !sessionStorage.getItem("media-studio-private-dismissed"))
        setPrivateMode(true);
    });
  }, []);

  // Files shared from the phone's Share menu start a new project with those files in it.
  const sharedHandled = useRef(false);
  useEffect(() => {
    if (sharedHandled.current) return;
    if (!new URLSearchParams(window.location.search).get("shared")) return;
    sharedHandled.current = true;
    window.history.replaceState(window.history.state, "", "/");
    void sharedTypes().then((types) => {
      if (types.length === 0) return;
      const video = VIDEO_ENABLED && types.some((t) => t.startsWith("video/"));
      void newProject(video ? "video" : "audio", true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  async function newProject(kind: ProjectKind = "audio", shared = false) {
    setCreating(true);
    try {
      const p = await createProject(
        kind === "video" ? "Untitled video" : "Untitled mix",
        kind,
      );
      noteInAppNav();
      router.push(
        `${kind === "video" ? "/video" : "/editor"}?id=${p.id}${shared ? "&shared=1" : ""}`,
      );
    } catch {
      setBroken(true);
      setCreating(false);
      message.error(
        "Couldn't create a project. Saving may not be available here.",
      );
    }
  }

  return (
    <div className="flex flex-col gap-3 pt-2">
      <section
        className="rounded-3xl border border-line bg-surface p-5 text-center"
        style={{
          boxShadow: "var(--shadow-card)",
          backgroundImage:
            "linear-gradient(180deg, color-mix(in srgb, var(--brand) 9%, transparent) 0%, transparent 60%)",
        }}
      >
        <h1 className="m-0 text-hero max-[381px]:text-hero-sm font-bold leading-tight tracking-tight text-fg sm:text-display-xl">
          Create.{" "}
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "var(--brand-grad-text)" }}
          >
            Edit.
          </span>{" "}
          Inspire.
        </h1>
        <p className="mx-auto mb-0 mt-2 max-w-sm text-subtitle max-[381px]:text-small leading-snug text-muted">
          {VIDEO_ENABLED
            ? "Turn your ideas into finished audio and video, right on your phone."
            : "Turn your songs, voice notes and ringtones into one finished track."}
        </p>

        {/* The two ways in, straight to the kind of project rather than through a question. */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <KindTile
            label="Audio"
            hint="Edit Audio"
            icon={<CustomerServiceFilled />}
            disabled={broken || creating}
            onClick={() => void newProject("audio")}
          />
          {VIDEO_ENABLED && (
            <KindTile
              label="Video"
              hint="Edit Video"
              icon={<VideoCameraFilled />}
              disabled={broken || creating}
              onClick={() => void newProject("video")}
            />
          )}
        </div>

        <ul className="m-0 mt-3.5 flex list-none flex-wrap justify-center gap-x-3 gap-y-1.5 p-0 text-caption text-muted">
          {[
            "Free, no sign-up",
            "Works offline",
            "Stays on your phone",
          ].map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <CheckCircleFilled style={{ color: "var(--brand)" }} />
              {t}
            </li>
          ))}
        </ul>
      </section>

      {/* Stays at the top of the screen under the header while the page scrolls. */}
      <div className="sticky top-14 z-10 -mx-4 -my-2 bg-header px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6">
        <Button
          type="primary"
          size="large"
          block
          icon={<PlusOutlined />}
          loading={creating}
          disabled={broken}
          onClick={() =>
            VIDEO_ENABLED ? setChooseOpen(true) : void newProject()
          }
          className="!h-11 !border-0 !text-button !leading-sm !font-bold"
          style={{
            background: "var(--brand-grad)",
            color: "var(--brand-contrast)",
            boxShadow:
              "0 8px 20px color-mix(in srgb, var(--brand) 35%, transparent)",
          }}
        >
          New project
        </Button>
        {count > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <Input
              allowClear
              size="large"
              prefix={<SearchOutlined className="text-muted" />}
              placeholder="Search your projects"
              aria-label="Search your projects"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="!h-11 !min-w-0 !flex-1 !rounded-xl !bg-surface !text-button-lg"
              style={{ boxShadow: "var(--shadow-card)" }}
            />
            <Badge
              count={activeFilters}
              color="var(--brand)"
              size="small"
              offset={[-4, 4]}
            >
              <Button
                size="large"
                icon={<FilterOutlined />}
                aria-label={
                  activeFilters ? `Filters, ${activeFilters} active` : "Filters"
                }
                onClick={() => setFilterOpen(true)}
                className="!h-11 !w-11 !rounded-xl !bg-surface"
                style={{ boxShadow: "var(--shadow-card)" }}
              />
            </Badge>
          </div>
        )}
      </div>

      {broken && (
        <Alert
          type="error"
          showIcon
          title="Saving isn't available in this browser"
          description={`${APP_NAME} keeps your projects in the browser. This may be a private window or a browser with storage turned off. Try a normal window.`}
        />
      )}
      {privateMode && !broken && (
        <Alert
          type="warning"
          showIcon
          closable={{
            onClose: () => {
              sessionStorage.setItem("media-studio-private-dismissed", "1");
              setPrivateMode(false);
            },
          }}
          title="This looks like a private window"
          description="Projects may be forgotten when you close it. Use a normal window to keep your work."
        />
      )}

      <section className="flex flex-col gap-3">
        <ProjectList
          refreshKey={0}
          onError={onError}
          query={query}
          filters={filters}
          categories={categories}
          onCategoriesChange={reloadCategories}
          onReset={resetAll}
          onCount={setCount}
        />
      </section>

      {VIDEO_ENABLED && (
        <NewProjectModal
          open={chooseOpen}
          busy={creating}
          onPick={(kind) => void newProject(kind)}
          onClose={() => setChooseOpen(false)}
        />
      )}

      <FilterDrawer
        open={filterOpen}
        filters={filters}
        categories={categories}
        onApply={setFilters}
        onClose={() => setFilterOpen(false)}
      />

      <StorageNote refreshKey={0} />
    </div>
  );
}

/** One of the two ways into a new project, straight to the kind it makes. */
function KindTile({
  label,
  hint,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  hint: string;
  icon: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="group flex cursor-pointer items-center gap-2.5 rounded-2xl border border-line bg-brand-wash-soft p-3 text-left transition-colors hover:border-brand/40 hover:bg-brand-wash disabled:cursor-wait disabled:opacity-60"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
        {icon}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-card-title font-bold text-fg">
          {label}
        </span>
        <span className="block truncate text-card-meta-sm text-muted">
          {hint}
        </span>
      </span>
    </button>
  );
}
