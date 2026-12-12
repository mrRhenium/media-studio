"use client";

import { DeleteOutlined, FolderOpenOutlined } from "@ant-design/icons";
import { App, Button, Empty, Modal, Popconfirm, Spin } from "antd";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { deleteProject, listProjects } from "@/lib/storage/projects";
import { hasRoomFor, storageEstimate } from "@/lib/storage/space";
import { formatBytes, timeAgo } from "@/lib/utils/format";
import type { ProjectSummary } from "@/types";
import { noteInAppNav } from "@/lib/back-stack";

interface Props {
  open: boolean;
  /** The project being edited, which is not offered for removal. */
  currentProjectId?: string;
  /** About how much space the new files need. */
  neededBytes: number;
  onClose: () => void;
  /** Called once enough room has been freed. */
  onFreed: () => void;
}

export default function LowSpaceModal({
  open,
  currentProjectId,
  neededBytes,
  onClose,
  onFreed,
}: Props) {
  const { message } = App.useApp();
  const router = useRouter();
  const [items, setItems] = useState<ProjectSummary[] | null>(null);
  const [free, setFree] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      const [list, est] = await Promise.all([
        listProjects(),
        storageEstimate(),
      ]);
      if (cancelled) return;
      setItems(list.filter((s) => s.project.id !== currentProjectId));
      setFree(est?.free ?? null);
    })().catch(() => {
      if (!cancelled) setItems([]);
    });
    return () => {
      cancelled = true;
    };
  }, [open, currentProjectId, version]);

  async function remove(id: string) {
    setBusyId(id);
    try {
      await deleteProject(id);
      setVersion((v) => v + 1);
      if (await hasRoomFor(neededBytes)) {
        message.success("Space freed. Adding your files now.");
        onFreed();
      } else {
        message.info("Removed. You may need to free a little more.");
      }
    } catch {
      message.error("Couldn't remove that project. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      title="Not enough space on your phone"
      destroyOnHidden
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-muted">
          There isn&apos;t enough space on your phone for this project. Finish
          or delete an older project to make room.
          {free !== null && (
            <>
              {" "}
              (About {formatBytes(free)} free, {formatBytes(neededBytes)}{" "}
              needed.)
            </>
          )}
        </p>

        {items === null ? (
          <div className="grid place-items-center py-6">
            <Spin />
          </div>
        ) : items.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="There are no other projects to remove. Free up space on your phone, or add fewer files."
          />
        ) : (
          <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
            {items.map(({ project, sizeBytes }) => (
              <div
                key={project.id}
                className="flex items-center gap-2 rounded-2xl border border-line bg-soft p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{project.name}</div>
                  <div className="text-card-meta leading-xs text-muted">
                    {formatBytes(sizeBytes)} · edited{" "}
                    {timeAgo(project.updatedAt)}
                  </div>
                </div>
                <Button
                  icon={<FolderOpenOutlined />}
                  onClick={() => {
                    noteInAppNav();
                    router.push(`/editor?id=${project.id}`);
                  }}
                  disabled={busyId !== null}
                >
                  Finish
                </Button>
                <Popconfirm
                  title="Delete this project?"
                  description="Its audio is removed from this phone for good."
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => remove(project.id)}
                >
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    loading={busyId === project.id}
                    aria-label={`Delete ${project.name}`}
                  />
                </Popconfirm>
              </div>
            ))}
          </div>
        )}

        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
