"use client";

import {
  CheckCircleFilled,
  FilterOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { Alert, App, Badge, Button, Input } from "antd";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import FilterDrawer from "@/components/projects/FilterDrawer";
import ProjectList from "@/components/projects/ProjectList";
import { useCategories } from "@/components/projects/useCategories";
import {
  NO_FILTERS,
  activeFilterCount,
  type ProjectFilters,
} from "@/lib/projects/filters";
import StorageNote from "@/components/projects/StorageNote";
import { APP_NAME } from "@/constants/app";
import { createProject } from "@/lib/storage/projects";
import { looksLikePrivateMode } from "@/lib/storage/space";

export default function HomeContent() {
  const router = useRouter();
  const { message } = App.useApp();
  const [creating, setCreating] = useState(false);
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

  async function newProject() {
    setCreating(true);
    try {
      const p = await createProject();
      router.push(`/editor?id=${p.id}`);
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
        <h1 className="m-0 text-[1.65rem] max-[381px]:text-[1.4rem] font-bold leading-tight tracking-tight text-fg sm:text-4xl">
          Cut &amp;{" "}
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "var(--brand-grad-text)" }}
          >
            merge audio
          </span>
        </h1>
        <p className="mx-auto mb-0 mt-2 max-w-sm text-[16px] max-[381px]:text-[13px] leading-snug text-muted">
          Trim songs, voice notes and ringtones, put them in order and save them
          as one file.
        </p>

        <ul className="m-0 mt-4 grid list-none grid-cols-2 gap-x-3 gap-y-2 p-0 text-left text-[14px] max-[381px]:gap-x-2 max-[381px]:text-[12px] max-[340px]:text-[11px] text-fg">
          {[
            "Free, no sign-up",
            "Works offline",
            "MP3 and WAV",
            "Stays on your phone",
          ].map((t) => (
            <li key={t} className="flex items-center gap-2">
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
          onClick={newProject}
          className="!h-11 !border-0 !text-sm !font-bold"
          style={{
            background:
              "linear-gradient(135deg, var(--brand) 0%, var(--brand-dark) 100%)",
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
              className="!h-11 !min-w-0 !flex-1 !rounded-xl !bg-surface !text-[16px]"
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
