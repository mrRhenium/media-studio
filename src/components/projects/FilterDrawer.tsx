"use client";

import {
  CheckOutlined,
  FilterOutlined,
  SearchOutlined,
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

const RANGES: { id: DateRange; label: string }[] = [
  { id: "any", label: "All" },
  { id: "custom", label: "Date picker" },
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
        <span className="flex items-center gap-2 text-[17px]">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand/15 text-sm text-brand-text">
            <FilterOutlined />
          </span>
          Filter projects
        </span>
      }
      footer={
        <SheetFooter
          left={{
            label: "Reset",
            disabled: untouched,
            onClick: () => setDraft(NO_FILTERS),
          }}
          right={{
            label: "Apply",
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
          <div className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-muted">
            Category
          </div>
          <CategorySelect
            categories={categories}
            value={draft.categories}
            onChange={(v) => set({ categories: v })}
          />
          {categories.length === 0 && (
            <div className="mt-1.5 text-[13px] text-muted">
              No categories yet. Move a project into a new one from its ⋮ menu.
            </div>
          )}
        </section>

        {/* Thin line between the filters, edge to edge like the header and footer lines. */}
        <section
          className="-mx-[14px] px-[14px] pt-3.5"
          style={{ borderTop: "1px solid var(--line)" }}
        >
          <div className="mb-1.5 text-[13px] font-semibold uppercase tracking-wider text-muted">
            Created
          </div>
          <div className="flex flex-wrap gap-1.5">
            {RANGES.map((r) => (
              <Chip
                key={r.id}
                selected={draft.range === r.id}
                onClick={() => set({ range: r.id })}
              >
                {r.label}
              </Chip>
            ))}
          </div>
          {/* Always shown, but only usable after choosing "Date picker". */}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <div className="mb-1 text-[14px] text-muted">From</div>
              <DatePicker
                className="w-full"
                disabled={!datesOn}
                inputReadOnly
                needConfirm={false}
                format="DD MMM YYYY"
                placeholder="Start date"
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
              <div className="mb-1 text-[14px] text-muted">To</div>
              <DatePicker
                className="w-full"
                disabled={!datesOn}
                inputReadOnly
                needConfirm={false}
                format="DD MMM YYYY"
                placeholder="End date"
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
        </section>
      </div>
    </Drawer>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[15px] font-medium ${
        selected
          ? "border-brand bg-brand text-brand-contrast"
          : "border-line bg-surface text-fg"
      }`}
    >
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
      placeholder="All categories"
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
            <div className="px-3 py-4 text-center text-[15px] text-muted">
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
              {on && <CheckOutlined className="text-[10px]" />}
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
