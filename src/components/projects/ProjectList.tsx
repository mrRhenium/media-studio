"use client";

import { DeleteOutlined, MoreOutlined, WarningFilled } from "@ant-design/icons";
import { App, Button, Dropdown, Skeleton, Tag } from "antd";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { runStartupCheck } from "@/lib/storage/maintenance";
import { deleteProject, listProjects } from "@/lib/storage/projects";
import { formatBytes, formatTime, timeAgo } from "@/lib/utils/format";
import type { ProjectSummary } from "@/types";

export default function ProjectList({ refreshKey, onError }: { refreshKey: number; onError: () => void }) {
  const router = useRouter();
  const { message, modal } = App.useApp();
  const [items, setItems] = useState<ProjectSummary[] | null>(null);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await runStartupCheck();
        const list = await listProjects();
        if (!cancelled) setItems(list);
      } catch {
        if (!cancelled) {
          setItems([]);
          onError();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [version, refreshKey, onError]);

  const confirmDelete = (s: ProjectSummary) => {
    modal.confirm({
      title: `Delete "${s.project.name}"?`,
      content: `This removes its audio (${formatBytes(s.sizeBytes)}) from this phone for good.`,
      okText: "Delete",
      okButtonProps: { danger: true },
      centered: true,
      onOk: async () => {
        try {
          await deleteProject(s.project.id);
          message.success("Project deleted.");
          setVersion((v) => v + 1);
        } catch {
          message.error("Couldn't delete the project. Please try again.");
        }
      },
    });
  };

  if (items === null) {
    return (
      <div className="flex flex-col gap-2.5">
        <Skeleton.Button active block style={{ height: 84 }} />
        <Skeleton.Button active block style={{ height: 84 }} />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
        No projects yet. Tap <b className="text-fg">New project</b> to start.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {items.map((s) => {
        const { project } = s;
        const length = project.clips.reduce((sum, c) => sum + (c.end - c.start), 0);
        return (
          <div key={project.id} className="flex items-center gap-1 rounded-2xl border border-line bg-soft pr-1">
            <button
              type="button"
              onClick={() => router.push(`/editor?id=${project.id}`)}
              className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1 border-0 bg-transparent p-4 text-left text-fg"
              aria-label={`Open ${project.name}`}
            >
              <div className="flex items-center gap-2">
                <span className="truncate text-base font-semibold">{project.name}</span>
                {project.pendingFinish && <Tag color="gold">Exported?</Tag>}
                {project.damaged && (
                  <Tag color="error" icon={<WarningFilled />}>
                    Damaged
                  </Tag>
                )}
              </div>
              <div className="text-xs text-muted">
                {project.clips.length} clip{project.clips.length === 1 ? "" : "s"} · {formatTime(length)} ·{" "}
                {formatBytes(s.sizeBytes)} · edited {timeAgo(project.updatedAt)}
              </div>
            </button>
            <Dropdown
              trigger={["click"]}
              placement="bottomRight"
              menu={{
                items: [{ key: "del", icon: <DeleteOutlined />, label: "Delete", danger: true }],
                onClick: () => confirmDelete(s),
              }}
            >
              <Button type="text" shape="circle" icon={<MoreOutlined />} aria-label={`More options for ${project.name}`} />
            </Dropdown>
          </div>
        );
      })}
    </div>
  );
}
