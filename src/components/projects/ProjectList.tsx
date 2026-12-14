"use client";

import { useBlobUrl } from "@/hooks/useBlobUrl";
import { useDisposeOnUnmount } from "@/hooks/useDisposeOnUnmount";
import {
  CaretRightFilled,
  CheckCircleFilled,
  CloseOutlined,
  LoadingOutlined,
  CheckCircleOutlined,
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
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { videoLength } from "@/lib/clip";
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
import { backupFileName, backupProjects } from "@/lib/storage/backup";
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
import { noteInAppNav, useBackLayer } from "@/lib/back-stack";

/** A stored picture (a video's cover), shown on the project's card. */
function CoverImage({ blob }: { blob: Blob }) {
  const url = useBlobUrl(blob);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element -- a stored picture shown from a blob link
  return <img src={url} alt="" className="h-full w-full object-cover" />;
}

/** A number from 0 to 1 for each bar of the little waveform, the same every time for the same project. */
function waveBars(seed: string, count: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++)
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const r = ((h >>> 0) % 1000) / 1000;
    // Louder in the middle, like a phrase of speech or a bar of music.
    const shape = 0.55 + 0.45 * Math.sin((Math.PI * (i + 0.5)) / count);
    out.push(Math.max(0.18, Math.min(1, shape * (0.35 + 0.65 * r))));
  }
  return out;
}

/**
 * The picture on a project card, 16:9: a video's cover with a play mark, or a waveform for audio, each in its own
 * color, with the length in the corner.
 */
function ProjectThumb({
  summary,
  length,
}: {
  summary: ProjectSummary;
  length: number;
}) {
  const { project, thumb } = summary;
  const video = project.kind === "video";
  const empty = project.clips.length === 0;
  return (
    <span
      className="relative grid aspect-video w-24 shrink-0 place-items-center overflow-hidden rounded-lg"
      style={{
        background: video
          ? "linear-gradient(135deg, color-mix(in srgb, var(--kind-video) 24%, transparent), color-mix(in srgb, var(--kind-video) 8%, transparent))"
          : "linear-gradient(135deg, color-mix(in srgb, var(--kind-audio) 24%, transparent), color-mix(in srgb, var(--kind-audio) 8%, transparent))",
      }}
      aria-hidden
    >
      {!video && thumb ? (
        <CoverImage blob={thumb} />
      ) : video ? (
        thumb ? (
          <>
            <CoverImage blob={thumb} />
            <span className="absolute grid h-6 w-6 place-items-center rounded-full bg-thumb-badge text-caption text-thumb-badge-fg">
              <CaretRightFilled />
            </span>
          </>
        ) : (
          <VideoCameraFilled
            className="text-heading-lg"
            style={{ color: "var(--kind-video-text)" }}
          />
        )
      ) : empty ? (
        <CustomerServiceFilled
          className="text-heading-lg"
          style={{ color: "var(--kind-audio-text)" }}
        />
      ) : (
        <span className="mb-2 mr-5 flex h-7 items-center gap-0.5">
          {waveBars(project.id, 12).map((v, i) => (
            <span
              key={i}
              className="w-1 rounded-full bg-kind-audio"
              style={{ height: `${Math.round(v * 100)}%` }}
            />
          ))}
        </span>
      )}
      {!empty && (
        <span className="absolute bottom-1 right-1 rounded-md bg-thumb-badge px-1 py-px text-badge-sm font-semibold leading-tight tabular-nums text-thumb-badge-fg">
          {formatTime(length)}
        </span>
      )}
    </span>
  );
}

/** "Video" or "Audio", each in its own color, at the foot of a project card. */
function KindChip({ video }: { video: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-badge-sm font-semibold ${video ? "bg-kind-video/15 text-kind-video-text" : "bg-kind-audio/15 text-kind-audio-text"}`}
    >
      {video ? <VideoCameraFilled /> : <CustomerServiceFilled />}
      {video ? "Video" : "Audio"}
    </span>
  );
}

/** A button of the selection bar: an icon over a short word. */
function BarAction({
  icon,
  label,
  aria,
  danger,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  aria: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={aria}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-12 w-13 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-0 bg-transparent p-0 text-badge-sm font-semibold leading-none disabled:cursor-not-allowed disabled:opacity-40 ${danger ? "text-danger" : "text-fg"}`}
    >
      <span className="text-tile-icon leading-none">{icon}</span>
      {label}
    </button>
  );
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
  // Backup: projects and all their media in one file the user keeps (see src/lib/storage/backup.ts).
  const [backingUp, setBackingUp] = useState(false);
  const backUp = async (list: ProjectSummary[]) => {
    if (backingUp || list.length === 0) return;
    setBackingUp(true);
    const hide = message.loading(
      list.length === 1
        ? "Making the backup…"
        : `Making the backup of ${list.length} projects…`,
      0,
    );
    try {
      const { blob, count, skipped } = await backupProjects(
        list.map((s) => s.project.id),
      );
      const names = list
        .map((s) => s.project.name)
        .filter((n) => !skipped.includes(n));
      downloadBlob(blob, backupFileName(names));
      message.success(
        count === 1
          ? "Backup saved. Restore it any time from More."
          : `Backup of ${count} projects saved in one file. Restore it any time from More.`,
      );
      if (skipped.length > 0)
        message.warning({
          content: `Left out (a file is missing): ${skipped.join(", ")}`,
          duration: 8,
        });
      setSelected(null);
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Couldn't make the backup.",
      );
    } finally {
      hide();
      setBackingUp(false);
    }
  };
  // Select mode: tick projects, then act on all of them at once (Back up). null = not selecting.
  const [selected, setSelected] = useState<Set<string> | null>(null);
  useBackLayer(selected !== null, () => setSelected(null));
  // The bottom tabs make way for the selection bar.
  useEffect(() => {
    if (selected === null) return;
    document.body.dataset.selecting = "1";
    return () => {
      delete document.body.dataset.selecting;
    };
  }, [selected]);
  // A tap anywhere but a card, the selection bar or a popup ends select mode (and does nothing else, like a tap
  // outside a popup). A scroll is not a tap, so scrolling the list keeps it.
  const selecting = selected !== null;
  useEffect(() => {
    if (!selecting) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (
        !t?.isConnected ||
        t.closest(
          "[data-project-card], [data-selection-bar], .ant-modal-root, .ant-modal-wrap, .ant-message, .ant-dropdown",
        )
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      setSelected(null);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [selecting]);
  // Press and hold a card (about half a second, without moving) to start select mode with it ticked.
  const press = useRef<{
    timer: ReturnType<typeof setTimeout>;
    x: number;
    y: number;
  } | null>(null);
  // The tap that ends a hold must not untick the card it just ticked.
  const swallowClick = useRef(false);
  const endPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  const startPress = (e: React.PointerEvent, s: ProjectSummary) => {
    swallowClick.current = false;
    endPress();
    if (selected || e.button !== 0) return;
    // Not on the ⋮ button (it has its own menu).
    if ((e.target as HTMLElement).closest("button")) return;
    press.current = {
      x: e.clientX,
      y: e.clientY,
      timer: setTimeout(() => {
        press.current = null;
        swallowClick.current = true;
        navigator.vibrate?.(15);
        player.stop();
        setSelected(new Set([s.project.id]));
      }, 500),
    };
  };
  // Moving the finger (scrolling) is not a hold.
  const movePress = (e: React.PointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) endPress();
  };
  // Delete from select mode: the ticked projects go to the Recycle Bin together, after one question.
  const [deletingMany, setDeletingMany] = useState<ProjectSummary[] | null>(
    null,
  );
  const [deleteManyBusy, setDeleteManyBusy] = useState(false);
  const doDeleteMany = async () => {
    if (!deletingMany) return;
    setDeleteManyBusy(true);
    let moved = 0;
    try {
      for (const s of deletingMany)
        if (await moveProjectToBin(s.project.id)) moved++;
      message.success(
        moved === 1
          ? "Moved to Recycle Bin."
          : `${moved} projects moved to Recycle Bin.`,
      );
    } catch {
      message.error(
        moved > 0
          ? `${moved} moved to Recycle Bin; the rest couldn't be. Please try again.`
          : "Couldn't move the projects. Please try again.",
      );
    } finally {
      setDeleteManyBusy(false);
      setDeletingMany(null);
      setSelected(null);
      setVersion((v) => v + 1);
    }
  };
  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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

  // The projects being moved to a category: one from its ⋮ menu, or the ticked ones in select mode.
  const [moving, setMoving] = useState<ProjectSummary[] | null>(null);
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
    let done = 0;
    try {
      for (const m of moving)
        if (await setProjectCategory(m.project.id, categoryId)) done++;
      const name = categories.find((c) => c.id === categoryId)?.name;
      if (done === 0) message.error("Couldn't move the project.");
      else if (moving.length === 1)
        message.success(
          categoryId ? "Moved to category." : "Removed from its category.",
        );
      else
        message.success(
          categoryId
            ? `${done} projects moved to ${name ? `“${name}”` : "the category"}.`
            : `${done} projects taken out of their category.`,
        );
      setMoving(null);
      if (moving.length > 1 || selected) setSelected(null);
      setVersion((v) => v + 1);
    } catch {
      message.error(
        done > 0
          ? `${done} moved; the rest couldn't be. Please try again.`
          : "Couldn't move the project. Please try again.",
      );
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
  // Every shown project can be ticked; a damaged one (audio missing) is left out of a backup, and named.
  const selectable = shown;
  const picked = selectable.filter((s) => selected?.has(s.project.id));
  const allPicked =
    selectable.length > 0 && picked.length === selectable.length;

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
        const length = videoLength(project.clips);
        return (
          <div
            key={project.id}
            className={`relative select-none overflow-hidden rounded-2xl border bg-surface ${selected && selected.has(project.id) ? "border-brand" : "border-line"} ${selected ? "cursor-pointer" : ""}`}
            style={{
              boxShadow:
                selected && selected.has(project.id)
                  ? "0 0 0 1px var(--brand), var(--shadow-card)"
                  : "var(--shadow-card)",
              WebkitTouchCallout: "none",
            }}
            data-project-card
            onPointerDown={(e) => startPress(e, s)}
            onPointerMove={movePress}
            onPointerUp={endPress}
            onPointerCancel={endPress}
            onPointerLeave={endPress}
            onClickCapture={(e) => {
              if (!swallowClick.current) return;
              swallowClick.current = false;
              e.stopPropagation();
              e.preventDefault();
            }}
            // A hold opens select mode, not the phone's text or picture menu.
            onContextMenu={(e) => e.preventDefault()}
            {...(selected
              ? {
                  role: "checkbox",
                  "aria-checked": selected.has(project.id),
                  "aria-label": `Select ${project.name}`,
                  tabIndex: 0,
                  onClick: () => toggle(project.id),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      toggle(project.id);
                    }
                  },
                }
              : {})}
          >
            {/* Not clickable: the ⋮ menu (Edit, Play, ...) is the way in. */}
            <div
              role="group"
              aria-label={project.name}
              className="relative flex w-full flex-col gap-2 p-2.5 text-left text-fg"
            >
              {/* A big faint camera or headphones at the right edge, level and centred up and down, behind everything: a quiet hint of the kind. */}
              <span
                aria-hidden
                className={`pointer-events-none absolute -right-5 top-1/2 flex -translate-y-1/2 text-watermark leading-none ${project.kind === "video" ? "-scale-x-100 text-kind-video/[0.08]" : "text-kind-audio/[0.08]"}`}
              >
                {project.kind === "video" ? (
                  <VideoCameraFilled />
                ) : (
                  <CustomerServiceFilled />
                )}
              </span>
              <span className="flex min-w-0 items-center gap-3 pr-8">
                <ProjectThumb summary={s} length={length} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-card-title-lg leading-base font-semibold">
                      {project.name}
                    </span>
                    {project.pendingFinish && (
                      <Tag color="gold" className="!m-0">
                        Downloaded?
                      </Tag>
                    )}
                    {project.damaged && (
                      <Tag
                        color="error"
                        icon={<WarningFilled />}
                        className="!m-0"
                      >
                        Damaged
                      </Tag>
                    )}
                  </span>
                  <span className="truncate text-card-meta leading-xs text-muted">
                    {project.clips.length === 0
                      ? "No clips yet"
                      : `${project.clips.length} clip${project.clips.length === 1 ? "" : "s"} · ${formatBytes(s.sizeBytes)}`}
                  </span>
                  <span className="truncate text-card-meta leading-xs text-muted">
                    Edited {timeAgo(project.updatedAt)}
                  </span>
                </span>
              </span>
              <span
                className="flex min-w-0 items-center gap-1.5 pt-2 text-card-meta leading-xs text-muted"
                style={{ borderTop: "1px solid var(--line)" }}
              >
                <KindChip video={project.kind === "video"} />
                {categoryName(project.categoryId) && (
                  <span className="inline-flex min-w-0 items-center gap-1 rounded-md bg-fg/5 px-1.5 py-0.5 text-badge-sm font-semibold text-fg">
                    <FolderOpenOutlined className="shrink-0 text-muted" />
                    <span className="truncate">
                      {categoryName(project.categoryId)}
                    </span>
                  </span>
                )}
                <span className="ml-auto shrink-0 whitespace-nowrap">
                  Created {formatDate(project.createdAt)}
                </span>
              </span>
            </div>
            {selected ? (
              <span
                className="absolute right-2.5 top-2.5 text-heading-lg leading-none"
                aria-hidden
              >
                {selected.has(project.id) ? (
                  <CheckCircleFilled style={{ color: "var(--brand)" }} />
                ) : (
                  <span className="block h-5 w-5 rounded-full border-2 border-line" />
                )}
              </span>
            ) : (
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
                        disabled:
                          project.clips.length === 0 || !!project.damaged,
                      },
                      { key: "edit", icon: <ScissorOutlined />, label: "Edit" },
                      {
                        key: "export",
                        icon: <DownloadOutlined />,
                        label: "Download",
                        disabled:
                          project.clips.length === 0 || !!project.damaged,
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
                      {
                        key: "rename",
                        icon: <EditOutlined />,
                        label: "Rename",
                      },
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
                        key: "select",
                        icon: <CheckCircleOutlined />,
                        label: "Select projects",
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
                      else if (key === "move") setMoving([s]);
                      else if (key === "backup") void backUp([s]);
                      else if (key === "select")
                        setSelected(new Set([project.id]));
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
            )}
          </div>
        );
      })}
      {/* Select mode: takes the place of the bottom tabs. */}
      {selected && (
        <div
          role="toolbar"
          aria-label="Selected projects"
          data-selection-bar
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-nav"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <div className="mx-auto flex h-16 w-full max-w-3xl items-center gap-1 px-3">
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-card-title-sm font-bold text-fg">
                {picked.length} selected
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelected(
                    new Set(
                      allPicked ? [] : selectable.map((s) => s.project.id),
                    ),
                  )
                }
                className="w-fit cursor-pointer border-0 bg-transparent p-0 text-card-meta-sm font-semibold text-brand-text"
              >
                {allPicked ? "Clear" : "Select all"}
              </button>
            </span>
            <BarAction
              icon={<FolderOpenOutlined />}
              label="Move"
              aria="Move the selected projects to a category"
              disabled={picked.length === 0}
              onClick={() => setMoving(picked)}
            />
            <BarAction
              icon={backingUp ? <LoadingOutlined /> : <SaveOutlined />}
              label="Back up"
              aria="Back up the selected projects"
              disabled={picked.length === 0 || backingUp}
              onClick={() => void backUp(picked)}
            />
            <BarAction
              icon={<DeleteOutlined />}
              label="Delete"
              aria="Delete the selected projects"
              danger
              disabled={picked.length === 0}
              onClick={() => setDeletingMany(picked)}
            />
            <span className="h-8 self-center border-l border-line" />
            {/* Leaves select mode (so does the phone's Back). */}
            <BarAction
              icon={<CloseOutlined />}
              label="Cancel"
              aria="Stop selecting"
              onClick={() => setSelected(null)}
            />
          </div>
        </div>
      )}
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
      <ConfirmModal
        open={!!deletingMany}
        danger
        icon={<DeleteOutlined />}
        title={
          deletingMany?.length === 1
            ? "Move to Recycle Bin?"
            : `Move ${deletingMany?.length ?? 0} projects to Recycle Bin?`
        }
        subject={
          deletingMany?.length === 1
            ? `“${deletingMany[0].project.name}”`
            : undefined
        }
        description={`You can restore ${deletingMany?.length === 1 ? "it" : "them"} from More › Recycle Bin for ${BIN_DAYS} days. After that ${deletingMany?.length === 1 ? "it is" : "they are"} deleted for good and ${deletingMany?.length === 1 ? "its" : "their"} audio (${formatBytes((deletingMany ?? []).reduce((n, s) => n + s.sizeBytes, 0))}) is removed from this phone.`}
        confirmLabel="Move to bin"
        busy={deleteManyBusy}
        onConfirm={() => void doDeleteMany()}
        onCancel={() => !deleteManyBusy && setDeletingMany(null)}
      />
      <CategoryPicker
        projects={moving ? moving.map((m) => m.project) : null}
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
