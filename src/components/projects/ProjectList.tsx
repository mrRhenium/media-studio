"use client";

import { useBlobUrl } from "@/hooks/useBlobUrl";
import { useDisposeOnUnmount } from "@/hooks/useDisposeOnUnmount";
import {
  CustomerServiceFilled,
  DeleteOutlined,
  EditOutlined,
  DownloadOutlined,
  FolderOpenOutlined,
  MoreOutlined,
  PlayCircleOutlined,
  SaveOutlined,
  ScissorOutlined,
  ShareAltOutlined,
  VideoCameraFilled,
  WarningFilled,
} from "@ant-design/icons";
import { App, Button, Dropdown, Skeleton, Tag } from "antd";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { clipLength } from "@/lib/clip";
import { VIDEO_ENABLED } from "@/lib/features";
import { runStartupCheck } from "@/lib/storage/maintenance";
import CategoryPicker from "@/components/projects/CategoryPicker";
import ConfirmModal from "@/components/ui/ConfirmModal";
import ExportSheet from "@/components/editor/ExportSheet";
import FinishModal from "@/components/editor/FinishModal";
import PlayerModal from "@/components/projects/PlayerModal";
import RenameModal from "@/components/projects/RenameModal";
import { PreviewPlayer, clipToPlayItem } from "@/lib/audio/player";
import { renderMix } from "@/lib/audio/render";
import { BIN_DAYS, moveProjectToBin } from "@/lib/storage/bin";
import { BACKUP_EXT, backupProject } from "@/lib/storage/backup";
import { canShareFile, downloadBlob, shareFile } from "@/lib/utils/download";
import { matchesFilters, type ProjectFilters } from "@/lib/projects/filters";
import { createCategory, setProjectCategory } from "@/lib/storage/categories";
import {
  deleteProject,
  listProjects,
  renameProject,
  saveProject,
} from "@/lib/storage/projects";
import {
  formatBytes,
  formatDate,
  formatTime,
  safeFileName,
  timeAgo,
} from "@/lib/utils/format";
import type { Category, Project, ProjectSummary } from "@/types";
import { noteInAppNav } from "@/lib/back-stack";

/** A stored picture (a video's cover), shown on the project's card. */
function CoverImage({ blob }: { blob: Blob }) {
  const url = useBlobUrl(blob);
  // eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link
  return url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null;
}

/** The note kept on a project after it was exported, until the user answers "did it download?". */
function markExported(fileName: string) {
  return { fileName, at: Date.now() };
}

// Video-only code is loaded on demand, and left out of the build completely while the flag is off.
const VideoPlayerModal =
  process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
    ? dynamic(() => import("@/components/projects/VideoPlayerModal"), {
        ssr: false,
      })
    : null;
const VideoExportSheet =
  process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
    ? dynamic(() => import("@/components/editor/VideoExportSheet"), {
        ssr: false,
      })
    : null;

export default function ProjectList({
  refreshKey,
  onError,
  query = "",
  filters,
  categories = [],
  onCategoriesChange,
  onReset,
  onCount,
}: {
  refreshKey: number;
  onError: () => void;
  /** Only projects whose name contains this text are shown. */
  query?: string;
  /** Only projects that pass these filters (created date, category) are shown. */
  filters?: ProjectFilters;
  categories?: Category[];
  /** Called after a category is made, so the page can reload its list. */
  onCategoriesChange?: () => void;
  /** "Clear search and filters", offered when nothing matches. */
  onReset?: () => void;
  /** Tells the page how many projects exist (so it can show the search bar only when useful). */
  onCount?: (count: number) => void;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [items, setItems] = useState<ProjectSummary[] | null>(null);
  const [renaming, setRenaming] = useState<ProjectSummary | null>(null);
  const [renameBusy, setRenameBusy] = useState(false);
  // Play from the list: one shared player, and the id of the project it is playing.
  const [player] = useState(() => new PreviewPlayer());
  const isPlaying = useSyncExternalStore(
    player.subscribe,
    () => player.playing,
    () => false,
  );
  const [playerFor, setPlayerFor] = useState<ProjectSummary | null>(null);
  const [videoFor, setVideoFor] = useState<ProjectSummary | null>(null);
  useDisposeOnUnmount(player);

  const startPlayer = (s: ProjectSummary, from = 0) => {
    player
      .play(
        s.project.clips.map((c) => clipToPlayItem(c)),
        from,
      )
      .catch(() => message.error("Couldn't play this audio on this device."));
  };
  // Backup: the project and all its media in one file the user keeps (see src/lib/storage/backup.ts).
  const backUp = async (s: ProjectSummary) => {
    const hide = message.loading("Making the backup…", 0);
    try {
      const blob = await backupProject(s.project.id);
      downloadBlob(blob, `${safeFileName(s.project.name)}.${BACKUP_EXT}`);
      message.success("Backup saved. Restore it any time from More.");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Couldn't make the backup.",
      );
    } finally {
      hide();
    }
  };
  const openPlayer = (s: ProjectSummary) => {
    // Opens paused: the user starts it with the play button.
    player.stop();
    setPlayerFor(s);
  };
  // Share: makes an MP3 of the project, then opens the phone's share sheet with the file.
  const [sharing, setSharing] = useState<string | null>(null);
  // Set when the browser wants one more tap before it will open the share sheet.
  const [shareReady, setShareReady] = useState<{
    blob: Blob;
    fileName: string;
  } | null>(null);
  const shareProject = async (s: ProjectSummary) => {
    if (sharing) return;
    const { project } = s;
    const fileName = `${safeFileName(project.name)}.mp3`;
    const key = "share";
    player.stop();
    setSharing(project.id);
    message.loading({
      key,
      content: "Getting your audio ready to share…",
      duration: 0,
    });
    try {
      const blob = await renderMix({
        clips: project.clips,
        format: "mp3",
        kbps: 192,
        onProgress: (p) =>
          message.loading({
            key,
            content: `Getting your audio ready… ${Math.round(p * 100)}%`,
            duration: 0,
          }),
      });
      message.destroy(key);
      if (!canShareFile(blob, fileName)) {
        downloadBlob(blob, fileName);
        message.info(
          "Sharing isn't available here, so the file was saved instead.",
        );
        return;
      }
      try {
        await shareFile(blob, fileName);
      } catch (err) {
        // Some browsers only allow sharing right after a tap; ask for one more tap.
        if ((err as Error).name === "NotAllowedError") {
          setShareReady({ blob, fileName });
        }
      }
    } catch {
      message.destroy(key);
      message.error("Couldn't prepare this audio for sharing.");
    } finally {
      setSharing(null);
    }
  };
  // Export: opens the export sheet right here (no editor), then asks whether to free the space.
  const [exportProject, setExportProject] = useState<Project | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [finish, setFinish] = useState<{
    project: Project;
    fileName: string;
    blob: Blob;
    canShare: boolean;
  } | null>(null);
  const [finishBusy, setFinishBusy] = useState(false);
  const openExport = (s: ProjectSummary) => {
    player.stop();
    setExportProject(s.project);
    setExportOpen(true);
  };
  const onExported = async (blob: Blob, fileName: string) => {
    const project = exportProject;
    setExportOpen(false);
    if (!project) return;
    await saveProject({
      ...project,
      pendingFinish: markExported(fileName),
    }).catch(() => false);
    setFinish({
      project,
      fileName,
      blob,
      canShare: canShareFile(blob, fileName),
    });
    downloadBlob(blob, fileName);
    setVersion((v) => v + 1);
  };
  const keepExported = async () => {
    const f = finish;
    setFinish(null);
    if (f) {
      await saveProject({ ...f.project, pendingFinish: null }).catch(
        () => false,
      );
      setVersion((v) => v + 1);
    }
  };
  const removeExported = async () => {
    if (!finish) return;
    setFinishBusy(true);
    try {
      await deleteProject(finish.project.id);
      setFinish(null);
      message.success("Project removed. Space freed.");
      setVersion((v) => v + 1);
    } catch {
      message.error("Couldn't remove the project. Please try again.");
    } finally {
      setFinishBusy(false);
    }
  };
  const closePlayer = () => {
    player.stop();
    setPlayerFor(null);
  };

  const [moving, setMoving] = useState<ProjectSummary | null>(null);
  const [moveBusy, setMoveBusy] = useState(false);

  useEffect(() => {
    if (items) onCount?.(items.length);
  }, [items, onCount]);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await runStartupCheck();
        // Video projects stay hidden until the Video feature is switched on.
        const list = (await listProjects()).filter(
          (x) => VIDEO_ENABLED || x.project.kind !== "video",
        );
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

  const saveName = async (name: string) => {
    if (!renaming) return;
    setRenameBusy(true);
    try {
      const done = await renameProject(renaming.project.id, name);
      if (done) message.success("Project renamed.");
      else message.error("That project no longer exists.");
      setRenaming(null);
      setVersion((v) => v + 1);
    } catch {
      message.error("Couldn't rename the project. Please try again.");
    } finally {
      setRenameBusy(false);
    }
  };

  const moveTo = async (categoryId: string | null) => {
    if (!moving) return;
    setMoveBusy(true);
    try {
      const done = await setProjectCategory(moving.project.id, categoryId);
      if (done)
        message.success(
          categoryId ? "Moved to category." : "Removed from its category.",
        );
      else message.error("Couldn't move the project.");
      setMoving(null);
      setVersion((v) => v + 1);
    } catch {
      message.error("Couldn't move the project. Please try again.");
    } finally {
      setMoveBusy(false);
    }
  };

  // Makes the category only; the project moves when the user presses Save in the picker.
  const createOnly = async (name: string) => {
    const c = await createCategory(name);
    onCategoriesChange?.();
    return c;
  };

  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const confirmDelete = (s: ProjectSummary) => setDeleting(s);
  const doDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await moveProjectToBin(deleting.project.id);
      message.success("Moved to Recycle Bin.");
      setDeleting(null);
      setVersion((v) => v + 1);
    } catch {
      message.error("Couldn't move the project. Please try again.");
    } finally {
      setDeleteBusy(false);
    }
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
    const steps = [
      ["Add audio", "Songs or recordings from your phone"],
      ["Trim and arrange", "Cut each clip and drag it into order"],
      ["Save", "Get one MP3 or WAV file"],
    ];
    return (
      <div
        className="rounded-3xl border border-line bg-surface px-5 py-4"
        style={{ boxShadow: "var(--shadow-card)" }}
      >
        <div className="mb-3 text-overline-xl font-semibold uppercase tracking-wider text-muted">
          How it works
        </div>
        <ol className="m-0 flex list-none flex-col p-0">
          {steps.map(([title, text], i) => (
            <li key={title} className="flex gap-3.5">
              <div className="flex flex-col items-center">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-body leading-sm font-bold text-brand-contrast">
                  {i + 1}
                </span>
                {i < steps.length - 1 && (
                  <span className="my-1 w-0.5 flex-1 rounded bg-brand/25" />
                )}
              </div>
              <div
                className={`min-w-0 pt-0.5 ${i < steps.length - 1 ? "pb-4" : ""}`}
              >
                <div className="text-card-title font-semibold leading-tight">
                  {title}
                </div>
                <div className="mt-0.5 text-card-meta-lg leading-snug text-muted">
                  {text}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const needle = query.trim().toLowerCase();
  const shown = items.filter(
    (s) =>
      (!needle || s.project.name.toLowerCase().includes(needle)) &&
      (!filters || matchesFilters(s.project, filters)),
  );
  const categoryName = (id?: string | null) =>
    categories.find((c) => c.id === id)?.name;

  return (
    <div className="flex flex-col gap-2.5">
      {shown.length === 0 && (
        <div className="rounded-2xl border border-line bg-surface px-4 py-8 text-center text-message leading-sm text-muted">
          <div>
            No project matches
            {needle ? (
              <>
                {" "}
                <b className="text-fg">&ldquo;{query.trim()}&rdquo;</b>
              </>
            ) : (
              " these filters"
            )}
            .
          </div>
          {onReset && (
            <Button type="link" onClick={onReset} className="!mt-1">
              Clear search and filters
            </Button>
          )}
        </div>
      )}
      {shown.map((s) => {
        const { project } = s;
        const length = project.clips.reduce((sum, c) => sum + clipLength(c), 0);
        return (
          <div
            key={project.id}
            className="relative rounded-2xl border border-line bg-surface"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            {/* Not clickable: the ⋮ menu (Edit, Play, ...) is the way in. */}
            <div
              role="group"
              aria-label={project.name}
              className="flex w-full flex-col gap-1.5 p-2.5 text-left text-fg"
            >
              <span
                className={`flex min-w-0 items-center gap-2.5 ${categoryName(project.categoryId) ? "" : "pr-8"}`}
              >
                <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand/15 text-heading-lg leading-lg text-brand-text">
                  {project.kind === "video" ? (
                    s.thumb ? (
                      <CoverImage blob={s.thumb} />
                    ) : (
                      <VideoCameraFilled />
                    )
                  ) : (
                    <CustomerServiceFilled />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-card-title-lg leading-base font-semibold">
                      {project.name}
                    </span>
                    {project.kind === "video" && (
                      <span className="shrink-0 rounded-md bg-brand/15 px-1.5 py-px text-badge-sm font-semibold text-brand-text">
                        Video
                      </span>
                    )}
                    {project.pendingFinish && (
                      <Tag color="gold">Downloaded?</Tag>
                    )}
                    {project.damaged && (
                      <Tag color="error" icon={<WarningFilled />}>
                        Damaged
                      </Tag>
                    )}
                  </span>
                  <span className="text-card-meta leading-xs text-muted">
                    {project.clips.length} clip
                    {project.clips.length === 1 ? "" : "s"} ·{" "}
                    {formatTime(length)} · {formatBytes(s.sizeBytes)}
                  </span>
                </span>
                {/* Category badge: right side, under the ⋮ button. */}
                {categoryName(project.categoryId) && (
                  <span className="flex max-w-[40%] shrink-0 self-stretch items-end pl-1 pt-[34px]">
                    <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-brand/15 px-2 py-0.5 text-badge font-semibold text-brand-text">
                      <FolderOpenOutlined className="shrink-0" />
                      <span className="truncate">
                        {categoryName(project.categoryId)}
                      </span>
                    </span>
                  </span>
                )}
              </span>
              <span
                className="flex items-center justify-between gap-3 pt-1.5 text-card-meta leading-xs text-muted"
                style={{ borderTop: "1px solid var(--line)" }}
              >
                <span>Created {formatDate(project.createdAt)}</span>
                <span>Edited {timeAgo(project.updatedAt)}</span>
              </span>
            </div>
            <div className="absolute right-1 top-1">
              <Dropdown
                trigger={["click"]}
                placement="bottomRight"
                menu={{
                  items: [
                    {
                      key: "play",
                      icon: <PlayCircleOutlined />,
                      label: "Play",
                      disabled: project.clips.length === 0 || !!project.damaged,
                    },
                    { key: "edit", icon: <ScissorOutlined />, label: "Edit" },
                    {
                      key: "export",
                      icon: <DownloadOutlined />,
                      label: "Download",
                      disabled: project.clips.length === 0 || !!project.damaged,
                    },
                    ...(project.kind === "video"
                      ? []
                      : [
                          {
                            key: "share",
                            icon: <ShareAltOutlined />,
                            label: "Share",
                            disabled:
                              project.clips.length === 0 ||
                              !!project.damaged ||
                              sharing !== null,
                          },
                        ]),
                    { key: "rename", icon: <EditOutlined />, label: "Rename" },
                    {
                      key: "move",
                      icon: <FolderOpenOutlined />,
                      label: "Move to category",
                    },
                    {
                      key: "backup",
                      icon: <SaveOutlined />,
                      label: "Back up to a file",
                      disabled: !!project.damaged,
                    },
                    {
                      key: "del",
                      icon: <DeleteOutlined />,
                      label: "Delete",
                      danger: true,
                    },
                  ],
                  onClick: ({ key }) => {
                    if (key === "play") {
                      if (project.kind === "video") {
                        player.stop();
                        setVideoFor(s);
                      } else openPlayer(s);
                    } else if (key === "edit") {
                      player.stop();
                      noteInAppNav();
                      router.push(
                        `${project.kind === "video" ? "/video" : "/editor"}?id=${project.id}`,
                      );
                    } else if (key === "export") {
                      openExport(s);
                    } else if (key === "share") void shareProject(s);
                    else if (key === "rename") setRenaming(s);
                    else if (key === "move") setMoving(s);
                    else if (key === "backup") void backUp(s);
                    else confirmDelete(s);
                  },
                }}
              >
                <Button
                  type="text"
                  shape="circle"
                  icon={<MoreOutlined />}
                  aria-label={`More options for ${project.name}`}
                />
              </Dropdown>
            </div>
          </div>
        );
      })}
      {exportProject?.kind === "video" && VideoExportSheet && (
        <VideoExportSheet
          open={exportOpen}
          project={exportProject}
          onClose={() => setExportOpen(false)}
          onExported={onExported}
        />
      )}
      {exportProject && exportProject.kind !== "video" && (
        <ExportSheet
          open={exportOpen}
          project={exportProject}
          onClose={() => setExportOpen(false)}
          onExported={onExported}
        />
      )}
      <FinishModal
        open={!!finish}
        fileName={finish?.fileName ?? ""}
        blob={finish?.blob ?? null}
        busy={finishBusy}
        canShare={finish?.canShare ?? false}
        onYes={() => void removeExported()}
        onKeep={() => void keepExported()}
        onDownloadAgain={() =>
          finish && downloadBlob(finish.blob, finish.fileName)
        }
        onShare={() => {
          if (finish)
            void shareFile(finish.blob, finish.fileName).catch(() => {});
        }}
      />
      {VideoPlayerModal && (
        <VideoPlayerModal
          project={videoFor ? videoFor.project : null}
          onExport={() => {
            if (!videoFor) return;
            const s = videoFor;
            setVideoFor(null);
            openExport(s);
          }}
          onClose={() => setVideoFor(null)}
        />
      )}
      <PlayerModal
        project={playerFor ? playerFor.project : null}
        player={player}
        playing={isPlaying}
        onPlay={(from) => playerFor && startPlayer(playerFor, from)}
        onPause={() => player.stop()}
        onExport={() => {
          if (!playerFor) return;
          const s = playerFor;
          closePlayer();
          openExport(s);
        }}
        onClose={closePlayer}
      />
      <ConfirmModal
        open={!!shareReady}
        icon={<ShareAltOutlined />}
        title="Ready to share"
        subject={shareReady?.fileName}
        description="Your audio is ready. Tap Share to send it to another app."
        confirmLabel="Share"
        confirmIcon={<ShareAltOutlined />}
        onConfirm={() => {
          if (!shareReady) return;
          // Called straight from the tap, so the browser allows the share sheet.
          void shareFile(shareReady.blob, shareReady.fileName).catch(() => {});
          setShareReady(null);
        }}
        onCancel={() => setShareReady(null)}
      />
      <ConfirmModal
        open={!!deleting}
        danger
        icon={<DeleteOutlined />}
        title="Move to Recycle Bin?"
        subject={deleting ? `“${deleting.project.name}”` : undefined}
        description={`You can restore it from More › Recycle Bin for ${BIN_DAYS} days. After that it is deleted for good and its audio${deleting ? ` (${formatBytes(deleting.sizeBytes)})` : ""} is removed from this phone.`}
        confirmLabel="Move to bin"
        busy={deleteBusy}
        onConfirm={() => void doDelete()}
        onCancel={() => setDeleting(null)}
      />
      <CategoryPicker
        project={moving ? moving.project : null}
        categories={categories}
        busy={moveBusy}
        onPick={(id) => void moveTo(id)}
        onCreate={createOnly}
        onCancel={() => setMoving(null)}
      />
      <RenameModal
        name={renaming ? renaming.project.name : null}
        busy={renameBusy}
        onSave={(n) => void saveName(n)}
        onCancel={() => setRenaming(null)}
      />
    </div>
  );
}
