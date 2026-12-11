"use client";

import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderOpenOutlined,
} from "@ant-design/icons";
import { App, Button, Input, Modal } from "antd";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { BIN_DAYS, moveCategoryToBin } from "@/lib/storage/bin";
import { useCallback, useEffect, useState } from "react";
import {
  DuplicateCategoryError,
  MAX_CATEGORY_NAME,
  countByCategory,
  createCategory,
  listCategories,
  renameCategory,
} from "@/lib/storage/categories";
import type { Category } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function CategoriesModal({ open, onClose }: Props) {
  return (
    <Modal
      rootClassName="dialog-modal"
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      width={420}
      closable={false}
      title={
        <span className="flex items-center gap-2.5 text-modal-title-sm font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand/15 text-tile-icon-sm text-brand-text">
            <FolderOpenOutlined />
          </span>
          Categories
        </span>
      }
    >
      <Body onClose={onClose} />
    </Modal>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const { message } = App.useApp();
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [items, setItems] = useState<Category[] | null>(null);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [version, setVersion] = useState(0);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listCategories(), countByCategory()])
      .then(([list, c]) => {
        if (cancelled) return;
        setItems(list);
        setCounts(c);
      })
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [version]);

  const explain = (err: unknown) =>
    err instanceof DuplicateCategoryError
      ? "You already have a category with this name."
      : "Something went wrong. Please try again.";

  async function add() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await createCategory(name);
      setName("");
      setError("");
      refresh();
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(c: Category) {
    if (!draft.trim() || busy) return;
    setBusy(true);
    try {
      await renameCategory(c.id, draft);
      setEditing(null);
      setError("");
      refresh();
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  const confirmDelete = (c: Category) => setDeleting(c);
  async function doDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await moveCategoryToBin(deleting.id);
      message.success("Moved to Recycle Bin.");
      setDeleting(null);
      refresh();
    } catch {
      message.error("Couldn't delete the category. Please try again.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 pt-1">
      <p className="m-0 text-hint text-muted">
        Group your projects, then filter by category on the home page.
      </p>

      <div>
        <div className="flex gap-2">
          <Input
            value={name}
            maxLength={MAX_CATEGORY_NAME}
            placeholder="New category name"
            aria-label="New category name"
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            onPressEnter={() => void add()}
            size="large"
            className="!text-compact"
            prefix={<EditOutlined className="text-muted" />}
          />
          <Button
            size="large"
            type="primary"
            className="!px-5 !text-button-sm !font-bold"
            disabled={!name.trim()}
            loading={busy && editing === null}
            onClick={() => void add()}
          >
            Add
          </Button>
        </div>
        {error && editing === null && (
          <div className="mt-1.5 text-hint-sm text-[#ff4d4f]">{error}</div>
        )}
      </div>

      {items === null ? null : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-hint text-muted">
          No categories yet. Add your first one above.
        </div>
      ) : (
        <div
          className="max-h-[40vh] overflow-y-auto rounded-xl border border-line bg-surface"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          {items.map((c, i) => (
            <div
              key={c.id}
              className="flex items-center gap-3 px-3 py-2.5"
              style={i > 0 ? { borderTop: "1px solid var(--line)" } : undefined}
            >
              {/* Sr. no. */}
              <span
                className="grid h-8 min-w-8 shrink-0 place-items-center rounded-lg bg-brand/[0.12] px-1 text-compact font-semibold tabular-nums text-fg"
                aria-label={`Number ${i + 1}`}
              >
                {i + 1}
              </span>
              {editing === c.id ? (
                <>
                  <Input
                    autoFocus
                    value={draft}
                    maxLength={MAX_CATEGORY_NAME}
                    aria-label="Category name"
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setError("");
                    }}
                    onPressEnter={() => void saveEdit(c)}
                    className="!min-w-0 !flex-1 !text-compact"
                  />
                  <Button
                    type="text"
                    shape="circle"
                    aria-label="Save name"
                    icon={<CheckOutlined />}
                    disabled={!draft.trim()}
                    onClick={() => void saveEdit(c)}
                  />
                  <Button
                    type="text"
                    shape="circle"
                    aria-label="Cancel"
                    icon={<CloseOutlined />}
                    onClick={() => setEditing(null)}
                  />
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-card-title-sm font-bold">
                      {c.name}
                    </span>
                    <span className="block text-card-meta-sm text-muted">
                      {counts.get(c.id) ?? 0} project
                      {(counts.get(c.id) ?? 0) === 1 ? "" : "s"}
                    </span>
                  </span>
                  <Button
                    type="text"
                    shape="circle"
                    className="!h-8 !w-8 !min-w-8 !p-0 !bg-soft"
                    aria-label={`Rename ${c.name}`}
                    icon={<EditOutlined />}
                    onClick={() => {
                      setEditing(c.id);
                      setDraft(c.name);
                      setError("");
                    }}
                  />
                  <Button
                    type="text"
                    shape="circle"
                    danger
                    className="!h-8 !w-8 !min-w-8 !p-0 !bg-[#ff4d4f]/10"
                    aria-label={`Delete ${c.name}`}
                    icon={<DeleteOutlined />}
                    onClick={() => confirmDelete(c)}
                  />
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {error && editing !== null && (
        <div className="text-hint text-[#ff4d4f]">{error}</div>
      )}

      <Button
        block
        size="large"
        onClick={onClose}
        className="!text-button-sm !font-bold"
      >
        Done
      </Button>
      <ConfirmModal
        open={!!deleting}
        danger
        icon={<DeleteOutlined />}
        title="Move to Recycle Bin?"
        subject={deleting ? `“${deleting.name}”` : undefined}
        description={
          deleting
            ? `${(counts.get(deleting.id) ?? 0) > 0 ? `Its ${counts.get(deleting.id)} project${counts.get(deleting.id) === 1 ? "" : "s"} will stay in your list, with no category. ` : ""}You can restore it for ${BIN_DAYS} days.`
            : null
        }
        confirmLabel="Move to bin"
        busy={deleteBusy}
        onConfirm={() => void doDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
