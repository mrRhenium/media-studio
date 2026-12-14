"use client";

import {
  ClockCircleOutlined,
  CustomerServiceOutlined,
  DeleteOutlined,
  FolderOpenOutlined,
  InfoCircleOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { App, Button, Modal, Skeleton } from "antd";
import { useCallback, useEffect, useState } from "react";
import ConfirmModal from "@/components/ui/ConfirmModal";
import {
  BIN_DAYS,
  DAY_MS,
  type BinItem,
  deleteForever,
  emptyBin,
  listBin,
  purgeExpired,
  restoreFromBin,
} from "@/lib/storage/bin";
import { formatBytes, formatTime, timeAgo } from "@/lib/utils/format";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called after anything is restored or removed, so the page can refresh its badge. */
  onChanged?: () => void;
}

export default function BinModal({ open, onClose, onChanged }: Props) {
  return (
    <Modal
      rootClassName="dialog-modal dialog-flush"
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      closable={false}
      width={420}
      title={null}
    >
      <Body onChanged={onChanged} onClose={onClose} />
    </Modal>
  );
}

function Body({
  onChanged,
  onClose,
}: {
  onChanged?: () => void;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const [items, setItems] = useState<BinItem[] | null>(null);
  // "Now" is taken when the list loads, so the day counters stay steady while the page is open.
  const [now, setNow] = useState(0);
  const [version, setVersion] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [forever, setForever] = useState<BinItem | null>(null);
  const [restoring, setRestoring] = useState<BinItem | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [emptyBusy, setEmptyBusy] = useState(false);
  const reload = useCallback(() => {
    setVersion((v) => v + 1);
    onChanged?.();
  }, [onChanged]);

  useEffect(() => {
    let cancelled = false;
    purgeExpired()
      .catch(() => 0)
      .then(() => listBin())
      .then((list) => {
        if (cancelled) return;
        setNow(Date.now());
        setItems(list);
      })
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [version]);

  const totalBytes = (items ?? []).reduce(
    (sum, i) => sum + (i.kind === "project" ? i.sizeBytes : 0),
    0,
  );

  async function restore(item: BinItem) {
    setBusyId(item.id);
    try {
      const name = await restoreFromBin(item);
      if (name === null) message.error("That item is no longer in the bin.");
      else if (name !== item.name)
        message.success(`Restored as “${name}” (that name was taken).`);
      else
        message.success(
          item.kind === "project"
            ? "Restored to your projects."
            : "Category restored.",
        );
      setRestoring(null);
      reload();
    } catch {
      message.error("Couldn't restore it. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeForever() {
    if (!forever) return;
    setBusyId(forever.id);
    try {
      await deleteForever(forever);
      message.success("Deleted for good.");
      setForever(null);
      reload();
    } catch {
      message.error("Couldn't delete it. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function doEmpty() {
    setEmptyBusy(true);
    try {
      const n = await emptyBin();
      message.success(`Recycle Bin emptied (${n} item${n === 1 ? "" : "s"}).`);
      setEmptying(false);
      reload();
    } catch {
      message.error("Couldn't empty the bin. Please try again.");
    } finally {
      setEmptyBusy(false);
    }
  }

  const count = items?.length ?? 0;

  return (
    <div className="flex flex-col">
      {/* Header: title on the left, Empty bin on the right */}
      <div
        className="flex items-center gap-2.5 px-3.5 py-3"
        style={{ borderBottom: "1px solid var(--line)" }}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand/15 text-tile-icon-sm text-brand-text">
          <DeleteOutlined />
        </span>
        <span className="min-w-0 flex-1 truncate text-modal-title-sm font-bold">
          Recycle Bin
        </span>
        {count > 0 && (
          <Button
            danger
            size="small"
            icon={<DeleteOutlined />}
            onClick={() => setEmptying(true)}
            className="!text-button-xs !font-bold"
          >
            Empty Bin
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2.5 p-3.5">
        <p className="m-0 flex items-start gap-2.5 rounded-xl bg-brand/10 px-3 py-2.5 text-hint leading-snug text-muted">
          <InfoCircleOutlined className="mt-0.5 text-body text-brand" />
          <span>
            Deleted items stay here for {BIN_DAYS} days, then are removed
            automatically.
          </span>
        </p>

        {items === null ? (
          <Skeleton.Button active block style={{ height: 120 }} />
        ) : count === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-6 py-8 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand/15 text-metric text-brand-text">
              <DeleteOutlined />
            </span>
            <div className="mt-2.5 text-section-title font-bold">
              Recycle Bin is empty
            </div>
            <p className="m-0 mt-1 max-w-xs text-hint-sm leading-snug text-muted">
              Projects and categories you delete show up here, and can be
              restored for {BIN_DAYS} days.
            </p>
          </div>
        ) : (
          <>
            {/* One thin-lined list; each row has its own Restore and Delete icons. */}
            <div
              className="max-h-[48vh] overflow-y-auto rounded-xl border border-line bg-surface"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              {items.map((item, i) => (
                <BinRow
                  key={`${item.kind}-${item.id}`}
                  item={item}
                  now={now}
                  first={i === 0}
                  no={i + 1}
                  busy={busyId === item.id}
                  onRestore={() => setRestoring(item)}
                  onDelete={() => setForever(item)}
                />
              ))}
            </div>
          </>
        )}

        <ConfirmModal
          open={!!restoring}
          icon={<UndoOutlined />}
          title="Restore this item?"
          subject={restoring ? `“${restoring.name}”` : undefined}
          description={
            restoring
              ? restoring.kind === "project"
                ? "It goes back to your projects, with its audio and category."
                : `It comes back to your categories${restoring.projects > 0 ? `, and its ${restoring.projects} project${restoring.projects === 1 ? "" : "s"} go back into it` : ""}.`
              : null
          }
          confirmLabel="Restore"
          confirmIcon={<UndoOutlined />}
          busy={busyId !== null && restoring !== null}
          onConfirm={() => restoring && void restore(restoring)}
          onCancel={() => setRestoring(null)}
        />
        <ConfirmModal
          open={!!forever}
          danger
          icon={<DeleteOutlined />}
          title="Delete forever?"
          subject={forever ? `“${forever.name}”` : undefined}
          description={
            forever
              ? forever.kind === "project"
                ? `Its audio (${formatBytes(forever.sizeBytes)}) will be removed from this phone. This can't be undone.`
                : "The category will be removed for good. This can't be undone."
              : null
          }
          confirmLabel="Delete forever"
          busy={busyId !== null && forever !== null}
          onConfirm={() => void removeForever()}
          onCancel={() => setForever(null)}
        />
        <ConfirmModal
          open={emptying}
          danger
          icon={<DeleteOutlined />}
          title="Empty Recycle Bin?"
          description={`${count} item${count === 1 ? "" : "s"} will be deleted for good${totalBytes > 0 ? `, freeing ${formatBytes(totalBytes)}` : ""}. This can't be undone.`}
          confirmLabel="Empty bin"
          busy={emptyBusy}
          onConfirm={() => void doEmpty()}
          onCancel={() => setEmptying(false)}
        />

        {/* Full-width Close, with space around it */}
        <Button
          block
          size="large"
          onClick={onClose}
          className="!text-button-sm !font-bold"
        >
          Close
        </Button>
      </div>
    </div>
  );
}

function BinRow({
  item,
  now,
  first,
  no,
  busy,
  onRestore,
  onDelete,
}: {
  item: BinItem;
  now: number;
  first: boolean;
  /** Sr. no. */
  no: number;
  busy: boolean;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const daysLeft = Math.max(0, Math.ceil((item.expiresAt - now) / DAY_MS));
  const soon = daysLeft <= 1;
  const meta =
    item.kind === "project"
      ? `${item.clips} clip${item.clips === 1 ? "" : "s"} · ${formatTime(item.seconds)} · ${formatBytes(item.sizeBytes)}`
      : item.projects > 0
        ? `Category · had ${item.projects} project${item.projects === 1 ? "" : "s"}`
        : "Category";

  return (
    <div
      className="flex items-center gap-1.5 px-2.5 py-3"
      style={first ? undefined : { borderTop: "1px solid var(--line)" }}
    >
      <span
        className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-soft text-caption font-semibold tabular-nums"
        aria-label={`Number ${no}`}
      >
        {no}
      </span>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-soft text-tile-icon-lg">
        {item.kind === "project" ? (
          <CustomerServiceOutlined />
        ) : (
          <FolderOpenOutlined />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
        <span className="truncate text-card-title-sm font-bold">
          {item.name}
        </span>
        <span className="truncate text-card-meta-sm text-muted">{meta}</span>
        <span className="flex flex-wrap items-center gap-x-1 text-card-caption text-muted">
          <ClockCircleOutlined />
          Deleted {timeAgo(item.deletedAt)} ·{" "}
          <b
            className="font-bold"
            style={soon ? { color: "#d9363e" } : { color: "var(--fg)" }}
          >
            {daysLeft === 0
              ? "deleting today"
              : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
          </b>
        </span>
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-1">
        <Button
          type="text"
          shape="circle"
          loading={busy}
          onClick={onRestore}
          aria-label={`Restore ${item.name}`}
          title="Restore"
          icon={<UndoOutlined />}
          className="!h-8 !w-8 !min-w-8 !p-0 !bg-brand/[0.12] !text-brand"
        />
        <Button
          type="text"
          shape="circle"
          danger
          disabled={busy}
          onClick={onDelete}
          aria-label={`Delete ${item.name} forever`}
          title="Delete forever"
          icon={<DeleteOutlined />}
          className="!h-8 !w-8 !min-w-8 !p-0 !bg-[#ff4d4f]/10"
        />
      </span>
    </div>
  );
}
