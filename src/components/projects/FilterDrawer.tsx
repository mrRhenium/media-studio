"use client";

import {
  AppstoreOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  FilterOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  TagOutlined,
} from "@ant-design/icons";
import { DatePicker, Drawer, Input, Select } from "antd";
import { useState } from "react";
import { SheetFooter, sheetProps } from "@/components/ui/sheet";
import {
  NO_CATEGORY,
  NO_FILTERS,
  type DateRange,
  type ProjectFilters,
} from "@/lib/projects/filters";
import type { Category } from "@/types";

interface Props {
  open: boolean;
  filters: ProjectFilters;
  categories: Category[];
  onApply: (f: ProjectFilters) => void;
  onClose: () => void;
}

const RANGES: { id: DateRange; label: string; icon?: React.ReactNode }[] = [
  { id: "any", label: "All", icon: <AppstoreOutlined /> },
  { id: "custom", label: "Date picker", icon: <CalendarOutlined /> },
];

export default function FilterDrawer({
  open,
  filters,
  categories,
  onApply,
  onClose,
}: Props) {
  // The draft starts from the applied filters each time the drawer opens.
  const [draft, setDraft] = useState<ProjectFilters>(filters);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(filters);
  }
  const set = (patch: Partial<ProjectFilters>) =>
    setDraft((d) => ({ ...d, ...patch }));
  const untouched = draft.range === "any" && draft.categories.length === 0;
  const datesOn = draft.range === "custom";

  return (
    <Drawer
      {...sheetProps}
      closable={false}
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5 text-modal-title font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/15 text-tile-icon text-brand-text">
            <FilterOutlined />
          </span>
          Filter Projects
        </span>
      }
      footer={
        <SheetFooter
          left={{
            label: "Reset",
            icon: <ReloadOutlined />,
            disabled: untouched,
            onClick: () => setDraft(NO_FILTERS),
          }}
          right={{
            label: "Apply",
            icon: <CheckCircleOutlined />,
            onClick: () => {
              onApply(draft);
              onClose();
            },
          }}
        />
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5">
        <section>
          <SectionTitle icon={<TagOutlined />}>Category</SectionTitle>
          <CategorySelect
            categories={categories}
            value={draft.categories}
            onChange={(v) => set({ categories: v })}
          />
          {categories.length === 0 && (
            <div className="mt-1.5 text-hint text-muted">
              No categories yet. Move a project into a new one from its ⋮ menu.
            </div>
          )}
        </section>

        {/* Thin line between the filters, edge to edge like the header and footer lines. */}
        <section
          className="-mx-[14px] px-[14px] pt-3.5"
          style={{ borderTop: "1px solid var(--line)" }}
        >
          <SectionTitle icon={<CalendarOutlined />}>Created</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {RANGES.map((r) => (
              <Chip
                key={r.id}
                icon={r.icon}
                selected={draft.range === r.id}
                onClick={() => set({ range: r.id })}
              >
                {r.label}
              </Chip>
            ))}
          </div>
          {/* Always shown, but only usable after choosing "Date picker". */}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <div className="mb-1 text-field-label-lg font-medium">From</div>
              <DatePicker
                className="w-full"
                size="large"
                prefix={<CalendarOutlined />}
                suffix={null}
                disabled={!datesOn}
                inputReadOnly
                needConfirm={false}
                format="DD MMM YYYY"
                placeholder="Start Date"
                aria-label="From date"
                value={draft.from}
                onChange={(d) => set({ from: d })}
                disabledDate={(d) =>
                  d.valueOf() > Date.now() ||
                  (!!draft.to &&
                    d.startOf("day").valueOf() > draft.to.valueOf())
                }
              />
            </div>
            <div className="min-w-0">
              <div className="mb-1 text-field-label-lg font-medium">To</div>
              <DatePicker
                className="w-full"
                size="large"
                prefix={<CalendarOutlined />}
                suffix={null}
                disabled={!datesOn}
                inputReadOnly
                needConfirm={false}
                format="DD MMM YYYY"
                placeholder="End Date"
                aria-label="To date"
                placement="bottomRight"
                value={draft.to}
                onChange={(d) => set({ to: d })}
                disabledDate={(d) =>
                  d.valueOf() > Date.now() ||
                  (!!draft.from &&
                    d.endOf("day").valueOf() < draft.from.valueOf())
                }
              />
            </div>
          </div>
          {/* A short line saying what the dates will do. */}
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-brand/10 px-3 py-2.5 text-message-sm text-muted">
            <InfoCircleOutlined className="text-body" />
            {datesOn && (draft.from || draft.to)
              ? `Projects created ${draft.from ? `from ${draft.from.format("D MMM YYYY")} ` : ""}${draft.to ? `to ${draft.to.format("D MMM YYYY")}` : ""}`.trim()
              : "Select a date range to filter projects"}
          </div>
        </section>
      </div>
    </Drawer>
  );
}

function SectionTitle({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center gap-2 text-section-title-lg font-bold">
      <span className="text-tile-icon">{icon}</span>
      {children}
    </div>
  );
}

function Chip({
  selected,
  onClick,
  icon,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      style={selected ? { background: "var(--brand-grad)" } : undefined}
      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-chip font-semibold ${
        selected
          ? "border-transparent text-brand-contrast"
          : "border-line bg-surface text-fg"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

/** Multi-select with a search box on top and a checkbox on every option. Styles: `.filter-select-popup` in globals.css. */
function CategorySelect({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const all = [
    { value: NO_CATEGORY, label: "No category" },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ];
  const needle = q.trim().toLowerCase();
  const options = needle
    ? all.filter((o) => o.label.toLowerCase().includes(needle))
    : all;

  return (
    <Select
      mode="multiple"
      allowClear
      className="w-full"
      size="large"
      prefix={<AppstoreOutlined />}
      placeholder="All Categories"
      aria-label="Categories"
      maxTagCount="responsive"
      value={value}
      onChange={onChange}
      options={options}
      onOpenChange={(open) => !open && setQ("")}
      classNames={{ popup: { root: "filter-select-popup" } }}
      popupRender={(menu) => (
        <div onMouseDown={(e) => e.stopPropagation()}>
          <div className="border-b border-line p-2">
            <Input
              allowClear
              prefix={<SearchOutlined className="text-muted" />}
              placeholder="Search"
              aria-label="Search categories"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {options.length === 0 ? (
            <div className="px-3 py-4 text-center text-message text-muted">
              No category found
            </div>
          ) : (
            menu
          )}
        </div>
      )}
      optionRender={(o) => {
        const on = value.includes(o.value as string);
        return (
          <span className="flex items-center gap-3">
            <span
              className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded border ${
                on
                  ? "border-brand bg-brand text-brand-contrast"
                  : "border-line bg-surface"
              }`}
            >
              {on && <CheckOutlined className="text-micro" />}
            </span>
            <span className={`truncate ${on ? "font-semibold" : ""}`}>
              {o.label}
            </span>
          </span>
        );
      }}
    />
  );
}
