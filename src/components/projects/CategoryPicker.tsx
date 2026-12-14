"use client";

import {
  CheckOutlined,
  FolderAddOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  MinusCircleOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Button, Input, Modal } from "antd";
import { useState } from "react";
import {
  DuplicateCategoryError,
  MAX_CATEGORY_NAME,
} from "@/lib/storage/categories";
import type { Category, Project } from "@/types";

interface Props {
  /** The projects being moved (one or more). The popup is open while this is set. */
  projects: Project[] | null;
  categories: Category[];
  busy: boolean;
  /** Called by Save. null = take the projects out of their category. */
  onPick: (categoryId: string | null) => void;
  /** Makes a new category (does not move the project). Throws if the name can't be used. */
  onCreate: (name: string) => Promise<Category>;
  onCancel: () => void;
}

export default function CategoryPicker({
  projects,
  categories,
  busy,
  onPick,
  onCreate,
  onCancel,
}: Props) {
  return (
    <Modal
      rootClassName="dialog-modal dialog-flush"
      open={!!projects && projects.length > 0}
      onCancel={onCancel}
      footer={null}
      centered
      destroyOnHidden
      width={400}
      mask={{ closable: !busy }}
      closable={false}
      title={null}
    >
      {projects && projects.length > 0 && (
        <PickerBody
          projects={projects}
          categories={categories}
          busy={busy}
          onPick={onPick}
          onCreate={onCreate}
        />
      )}
    </Modal>
  );
}

function PickerBody({
  projects,
  categories,
  busy,
  onPick,
  onCreate,
}: Omit<Props, "onCancel" | "projects"> & { projects: Project[] }) {
  // The category they are all in; undefined when they are in different ones (then nothing is picked yet).
  const first = projects[0].categoryId ?? null;
  const current = projects.every((p) => (p.categoryId ?? null) === first)
    ? first
    : undefined;
  const [selected, setSelected] = useState<string | null | undefined>(current);
  const [adding, setAdding] = useState(false);
  // Categories made in this popup, in case the page's list hasn't refreshed yet.
  const [made, setMade] = useState<Category[]>([]);

  const all = [
    ...categories,
    ...made.filter((m) => !categories.some((c) => c.id === m.id)),
  ];
  const rows: { id: string | null; label: string }[] = [
    { id: null, label: "No category" },
    ...all.map((c) => ({ id: c.id, label: c.name })),
  ];

  return (
    <div className="flex flex-col">
      {/* Header: title on the left, "New" on the right */}
      <div
        className="flex items-center gap-2.5 px-3.5 py-2.5"
        style={{ borderBottom: "1px solid var(--line)" }}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon leading-base text-brand-text">
          <FolderOpenOutlined />
        </span>
        <span className="min-w-0 flex-1 truncate text-modal-title-sm font-bold">
          Move to category
        </span>
        <Button
          size="small"
          type="text"
          icon={<PlusOutlined />}
          onClick={() => setAdding(true)}
          disabled={busy}
          aria-label="New category"
          className="!font-semibold !text-brand-text"
        >
          New
        </Button>
      </div>

      <div className="flex flex-col gap-3 p-3.5">
        <div className="truncate text-card-meta-lg text-muted">
          Move{" "}
          <b className="font-semibold text-fg">
            {projects.length === 1
              ? projects[0].name
              : `${projects.length} projects`}
          </b>{" "}
          to:
        </div>

        <div className="max-h-[40vh] overflow-y-auto rounded-xl border border-line">
          {rows.map((row, i) => {
            const isSelected = row.id === selected;
            return (
              <button
                key={row.id ?? "none"}
                type="button"
                disabled={busy}
                onClick={() => setSelected(row.id)}
                aria-pressed={isSelected}
                className="flex w-full cursor-pointer items-center gap-2.5 border-0 px-3 py-2.5 text-left text-card-title text-fg"
                style={{
                  borderTop: i > 0 ? "1px solid var(--line)" : undefined,
                  background: isSelected
                    ? "color-mix(in srgb, var(--brand) 10%, transparent)"
                    : "transparent",
                }}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-compact ${
                    isSelected
                      ? "bg-brand/20 text-brand-text"
                      : "bg-soft text-muted"
                  }`}
                >
                  {row.id === null ? (
                    <MinusCircleOutlined />
                  ) : (
                    <FolderOutlined />
                  )}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate ${isSelected ? "font-semibold" : ""} ${row.id === null && !isSelected ? "text-muted" : ""}`}
                >
                  {row.label}
                </span>
                <span
                  className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-micro"
                  style={
                    isSelected
                      ? {
                          background: "var(--brand)",
                          color: "var(--brand-contrast)",
                        }
                      : { border: "1.5px solid var(--line)" }
                  }
                  aria-hidden="true"
                >
                  {isSelected && <CheckOutlined />}
                </span>
              </button>
            );
          })}
        </div>

        {/* The only action: full width, with space around it. */}
        <Button
          block
          size="large"
          type="primary"
          loading={busy}
          disabled={selected === undefined || selected === current}
          onClick={() => selected !== undefined && onPick(selected)}
        >
          Save
        </Button>
      </div>

      <NewCategoryModal
        open={adding}
        onClose={() => setAdding(false)}
        onCreate={async (name) => {
          const c = await onCreate(name);
          setMade((m) => [...m, c]);
          setSelected(c.id); // picked, but only moved when Save is pressed
          setAdding(false);
        }}
      />
    </div>
  );
}

function NewCategoryModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  return (
    <Modal
      rootClassName="dialog-modal"
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      width={360}
      closable={false}
      title={
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand/15 text-tile-icon leading-base text-brand-text">
            <FolderAddOutlined />
          </span>
          New category
        </span>
      }
    >
      <NewCategoryBody onCreate={onCreate} />
    </Modal>
  );
}

function NewCategoryBody({
  onCreate,
}: {
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await onCreate(name);
    } catch (err) {
      setError(
        err instanceof DuplicateCategoryError
          ? "You already have a category with this name."
          : "Couldn't make the category. Please try again.",
      );
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-1.5 text-field-label text-muted">Category name</div>
        <Input
          autoFocus
          size="large"
          value={name}
          maxLength={MAX_CATEGORY_NAME}
          placeholder="e.g. Ringtones"
          aria-label="Category name"
          status={error ? "error" : undefined}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          onPressEnter={() => void save()}
          disabled={busy}
        />
        <div className="mt-1 flex justify-between gap-2 text-hint leading-xs tabular-nums text-muted">
          <span className="text-[#ff4d4f]">{error}</span>
          <span>
            {name.length} / {MAX_CATEGORY_NAME}
          </span>
        </div>
      </div>
      <Button
        block
        size="large"
        type="primary"
        loading={busy}
        disabled={!name.trim()}
        onClick={() => void save()}
      >
        Save
      </Button>
    </div>
  );
}
