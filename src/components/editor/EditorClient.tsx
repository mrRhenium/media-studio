"use client";

import {
  ArrowLeftOutlined,
  CloseOutlined,
  CustomerServiceOutlined,
  HolderOutlined,
  EditOutlined,
  LoadingOutlined,
  DownloadOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  RedoOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Alert, App, Button, Popconfirm, Result, Slider, Spin } from "antd";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import ClipCard from "@/components/editor/ClipCard";
import ExportSheet from "@/components/editor/ExportSheet";
import FinishModal from "@/components/editor/FinishModal";
import SplitSheet from "@/components/editor/SplitSheet";
import TrimSheet, { type ClipEdit } from "@/components/editor/TrimSheet";
import { useClipHistory } from "@/components/editor/useClipHistory";
import { useProjectDoc } from "@/components/editor/useProjectDoc";
import {
  clearSession,
  patchSession,
  readSession,
} from "@/lib/storage/editor-session";
import LowSpaceModal from "@/components/projects/LowSpaceModal";
import RenameModal from "@/components/projects/RenameModal";
import { ACCEPT_ATTR } from "@/constants/limits";
import { ImportError, importFile } from "@/lib/audio/import";
import { warmMp3Worker } from "@/lib/audio/mp3-client";
import {
  PreviewPlayer,
  clipToPlayItem as toItem,
  type PlayItem,
} from "@/lib/audio/player";
import LeaveModal from "@/components/editor/LeaveModal";
import {
  getAudioBlob,
  listFileMetas,
  removeFiles,
} from "@/lib/storage/file-store";
import { deleteProject } from "@/lib/storage/projects";
import { requestPersistence } from "@/lib/storage/space";
import { currentLimits } from "@/lib/utils/device";
import { canShareFile, downloadBlob, shareFile } from "@/lib/utils/download";
import { formatTime, uid } from "@/lib/utils/format";
import type { Clip } from "@/types";

type Scope =
  { kind: "all" } | { kind: "clip"; id: string } | { kind: "trim" } | null;

interface FinishState {
  fileName: string;
  blob: Blob;
  canShare: boolean;
}

export default function EditorClient() {
  const params = useSearchParams();
  const id = params.get("id");
  // "Export" in a project's ⋮ menu on the home page opens the editor with the export sheet ready.
  const autoExport = params.get("export") === "1";
  const router = useRouter();
  const { message, modal } = App.useApp();
  const doc = useProjectDoc(id);
  const {
    project,
    peaks,
    saveState,
    update,
    flush,
    getLatest,
    stop: stopSaving,
    setPeak,
  } = doc;

  const [player] = useState(() => new PreviewPlayer());
  const playing = useSyncExternalStore(
    player.subscribe,
    () => player.playing,
    () => false,
  );
  const [scope, setScope] = useState<Scope>(null);
  const active = playing ? scope : null;
  const [elapsed, setElapsed] = useState(0);
  // Which clip the whole-mix playback is on right now (for the highlight).
  const [nowId, setNowId] = useState<string | null>(null);

  // After a page refresh, the sheet that was open comes back with the values the user had not applied yet.
  const [restored] = useState(() => (id ? readSession(id) : null));
  const [restoreSheet, setRestoreSheet] = useState(restored?.sheet ?? null);
  const [trimId, setTrimId] = useState<string | null>(
    restored?.sheet?.kind === "trim" ? restored.sheet.clipId : null,
  );
  const [splitId, setSplitId] = useState<string | null>(
    restored?.sheet?.kind === "split" ? restored.sheet.clipId : null,
  );
  const [exportOpen, setExportOpen] = useState(autoExport);
  const [renameOpen, setRenameOpen] = useState(false);
  const [finish, setFinish] = useState<FinishState | null>(null);
  const [finishBusy, setFinishBusy] = useState(false);

  const [importing, setImporting] = useState<{
    index: number;
    total: number;
    name: string;
  } | null>(null);
  const [pending, setPending] = useState<File[]>([]);
  const [lowSpace, setLowSpace] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const busy = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // A one-time tip that clips can be dragged (people didn't notice). Gone for good once closed or used.
  // (Only shown after the project has loaded in the browser, so reading localStorage here can't differ from the server HTML.)
  const [reorderTip, setReorderTip] = useState(() => {
    try {
      return !localStorage.getItem("media-studio-reorder-tip");
    } catch {
      return true; // private mode or the server: nothing to read, so show it
    }
  });
  const closeReorderTip = useCallback(() => {
    setReorderTip(false);
    try {
      localStorage.setItem("media-studio-reorder-tip", "1");
    } catch {
      /* nothing to remember it with */
    }
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const getPosition = useCallback(() => player.getPosition(), [player]);

  // Audio that no undo step can bring back any more is deleted here.
  const discardFiles = useCallback(
    (ids: string[]) => {
      for (const f of ids) player.forget(f);
      removeFiles(ids).catch(() => {
        /* the start-up check clears leftovers */
      });
    },
    [player],
  );
  const history = useClipHistory({
    getLatest,
    update,
    onDiscard: discardFiles,
  });
  const { commit, undo, redo } = history;

  /* ------------------------ back button: save or discard ------------------------ */

  // How the project looked when this visit began, so "Discard" can go back to it.
  const initial = useRef<{
    name: string;
    clips: Clip[];
    isNew: boolean;
  } | null>(null);
  useEffect(() => {
    if (project && !initial.current)
      initial.current = restored?.initial ?? {
        name: project.name,
        clips: project.clips,
        // Made a moment ago and never edited: nothing worth keeping if the user discards.
        isNew:
          project.clips.length === 0 && project.createdAt === project.updatedAt,
      };
  }, [project, restored]);

  // Keep what a refresh needs: the starting point for Back > Discard, and whether a sheet is open.
  useEffect(() => {
    if (id && project && initial.current)
      patchSession(id, { initial: initial.current });
  }, [id, project]);
  useEffect(() => {
    if (id && !trimId && !splitId) patchSession(id, { sheet: null });
  }, [id, trimId, splitId]);
  // Leaving the editor on purpose forgets it all; only a refresh keeps it.
  useEffect(
    () => () => {
      if (id) clearSession(id);
    },
    [id],
  );
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveIsNew, setLeaveIsNew] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);

  const onBack = () => {
    const first = initial.current;
    const changed =
      !!project &&
      !!first &&
      (project.name !== first.name ||
        JSON.stringify(project.clips) !== JSON.stringify(first.clips));
    player.stop();
    if (changed) {
      setLeaveIsNew(first?.isNew ?? false);
      setLeaveOpen(true);
    } else router.push("/");
  };

  const saveAndLeave = async () => {
    setLeaveBusy(true);
    try {
      await flush();
      router.push("/");
    } catch {
      setLeaveBusy(false);
      message.error("Couldn't save. Please try again.");
    }
  };

  const discardAndLeave = async () => {
    const first = initial.current;
    if (!project || !first) return;
    setLeaveBusy(true);
    try {
      if (first.isNew) {
        // A brand-new project with nothing to go back to: remove it.
        stopSaving();
        await deleteProject(project.id);
      } else {
        // The audio the project started with must still be stored, or going back isn't possible.
        const stored = new Set((await listFileMetas()).map((m) => m.id));
        if (first.clips.some((c) => !stored.has(c.fileId))) {
          setLeaveBusy(false);
          message.error(
            "Some of the original audio is gone, so these changes can't be discarded.",
          );
          return;
        }
        await update((p) => ({ ...p, name: first.name, clips: first.clips }), {
          immediate: true,
        });
        // Audio added during this visit isn't needed any more.
        const keep = new Set(first.clips.map((c) => c.fileId));
        const extra = (await listFileMetas())
          .filter((m) => m.projectId === project.id && !keep.has(m.id))
          .map((m) => m.id);
        for (const f of extra) player.forget(f);
        await removeFiles(extra).catch(() => undefined);
        stopSaving();
      }
      router.push("/");
    } catch {
      setLeaveBusy(false);
      message.error("Couldn't discard the changes. Please try again.");
    }
  };

  useEffect(() => () => player.dispose(), [player]);

  // Load the MP3 encoder script while idle, so exporting also works offline later.
  useEffect(() => {
    const idle = (
      window as unknown as { requestIdleCallback?: (cb: () => void) => number }
    ).requestIdleCallback;
    const handle = idle
      ? idle(warmMp3Worker)
      : window.setTimeout(warmMp3Worker, 2500);
    return () => {
      if (!idle) clearTimeout(handle);
    };
  }, []);

  // Drop ?export=1 from the address once used, so a refresh doesn't reopen the sheet.
  useEffect(() => {
    if (autoExport && id) router.replace(`/editor?id=${id}`);
  }, [autoExport, id, router]);

  // Elapsed time shown while the whole mix plays.
  useEffect(() => {
    if (!playing || scope?.kind !== "all") return;
    const t = setInterval(() => {
      const pos = player.getPosition();
      setElapsed(pos?.elapsed ?? 0);
      setNowId(pos?.key ?? null);
    }, 250);
    return () => clearInterval(t);
  }, [playing, scope, player]);

  // Work out which clips lost their audio, for damaged projects.
  const damaged = !!project?.damaged;
  const clipKey = project?.clips.map((c) => c.id + c.fileId).join("|") ?? "";
  useEffect(() => {
    const clips = getLatest()?.clips ?? [];
    if (!damaged || clips.length === 0) return;
    let cancelled = false;
    Promise.all(
      clips.map((c) =>
        getAudioBlob(c.fileId)
          .then(() => null)
          .catch(() => c.id),
      ),
    ).then((res) => {
      if (!cancelled) setMissing(res.filter((x): x is string => !!x));
    });
    return () => {
      cancelled = true;
    };
  }, [damaged, clipKey, getLatest]);

  const clips = useMemo(() => project?.clips ?? [], [project]);
  const totalSeconds = useMemo(
    () => clips.reduce((s, c) => s + (c.end - c.start), 0),
    [clips],
  );
  const trimClip = clips.find((c) => c.id === trimId) ?? null;
  const splitClip = clips.find((c) => c.id === splitId) ?? null;

  /* ------------------------------- playback ------------------------------- */

  // Where "Play all" was paused, and which clips/edits it was paused on. Any change to the
  // clips makes the saved spot useless, so the next play starts from the beginning.
  const [paused, setPaused] = useState<{ at: number; sig: string } | null>(
    null,
  );
  const mixSig = useMemo(
    () =>
      JSON.stringify(
        clips.map((c) => [
          c.id,
          c.fileId,
          c.start,
          c.end,
          c.volume,
          c.fadeIn,
          c.fadeOut,
        ]),
      ),
    [clips],
  );
  const resumeAt =
    paused && paused.sig === mixSig && paused.at < totalSeconds - 0.1
      ? paused.at
      : null;

  // Dragging the bottom slider: where the dot is before it's let go.
  const [scrubTo, setScrubTo] = useState<number | null>(null);
  const shownSeconds =
    scrubTo ?? (active?.kind === "all" ? elapsed : (resumeAt ?? 0));

  const startPlayback = useCallback(
    (items: PlayItem[], next: Scope, from = 0) => {
      setScope(next);
      setElapsed(from);
      setNowId(null);
      setPaused(null);
      player
        .play(items, from)
        .catch(() => message.error("Couldn't play this audio on this device."));
    },
    [player, message],
  );

  const playAll = () => {
    if (active?.kind === "all") {
      setPaused({ at: player.getPosition()?.elapsed ?? elapsed, sig: mixSig });
      return player.stop();
    }
    startPlayback(
      clips.map((c) => toItem(c)),
      { kind: "all" },
      resumeAt ?? 0,
    );
  };

  const seekAll = (t: number) =>
    startPlayback(
      clips.map((c) => toItem(c)),
      { kind: "all" },
      Math.min(Math.max(0, t), Math.max(0, totalSeconds - 0.1)),
    );

  const playClip = (clip: Clip) => {
    if (active?.kind === "clip" && active.id === clip.id) return player.stop();
    startPlayback([toItem(clip)], { kind: "clip", id: clip.id });
  };

  // Tap or drag on a clip's waveform: jump to that spot and play from there.
  const seekClip = (clip: Clip, t: number) => {
    const length = clip.end - clip.start;
    const into = Math.min(
      Math.max(0, t - clip.start),
      Math.max(0, length - 0.1),
    );
    if (active?.kind === "all") {
      let before = 0;
      for (const c of clips) {
        if (c.id === clip.id) break;
        before += c.end - c.start;
      }
      startPlayback(
        clips.map((c) => toItem(c)),
        { kind: "all" },
        before + into,
      );
    } else startPlayback([toItem(clip)], { kind: "clip", id: clip.id }, into);
  };

  /* -------------------------------- adding -------------------------------- */

  const addFiles = useCallback(
    async (files: File[]) => {
      if (!getLatest() || files.length === 0 || busy.current) return;
      busy.current = true;
      player.stop();
      const failures: string[] = [];
      let added = 0;
      let outOfSpace: File[] | null = null;

      try {
        for (let i = 0; i < files.length; i++) {
          setImporting({
            index: i + 1,
            total: files.length,
            name: files[i].name,
          });
          const current = getLatest()!;
          const total = current.clips.reduce(
            (s, c) => s + (c.end - c.start),
            0,
          );
          try {
            const res = await importFile(files[i], current.id, {
              limits: currentLimits(),
              currentTotalSeconds: total,
            });
            setPeak(res.meta.id, res.peaks);
            await commit(
              (p) => ({ ...p, clips: [...p.clips, res.clip] }),
              `Added “${res.clip.name}”`,
              { immediate: true },
            );
            added++;
          } catch (err) {
            if (err instanceof ImportError && err.code === "no_space") {
              outOfSpace = files.slice(i);
              break;
            }
            failures.push(
              err instanceof ImportError
                ? err.message
                : `Couldn't add "${files[i].name}".`,
            );
          }
        }
      } finally {
        setImporting(null);
        busy.current = false;
      }

      if (added > 0) {
        message.success(
          added === 1 ? "Added 1 file." : `Added ${added} files.`,
        );
        void requestPersistence();
        const standalone = window.matchMedia(
          "(display-mode: standalone)",
        ).matches;
        if (!standalone && !localStorage.getItem("media-studio-install-tip")) {
          localStorage.setItem("media-studio-install-tip", "1");
          message.info({
            content:
              "Tip: install MediaStudio from the home page so your projects stay safe on this phone.",
            duration: 8,
          });
        }
      }
      if (failures.length > 0) {
        modal.warning({
          title:
            failures.length === 1
              ? "One file couldn't be added"
              : `${failures.length} files couldn't be added`,
          content: (
            <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5">
              {failures.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ),
        });
      }
      if (outOfSpace) {
        setPending(outOfSpace);
        setLowSpace(true);
      }
    },
    [getLatest, player, setPeak, commit, message, modal],
  );

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    void addFiles(files);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(false);
    void addFiles(Array.from(e.dataTransfer.files));
  };

  /* -------------------------------- editing ------------------------------- */

  const onDragEnd = (e: DragEndEvent) => {
    const { active: a, over } = e;
    if (!over || a.id === over.id) return;
    closeReorderTip();
    player.stop();
    void commit((p) => {
      const from = p.clips.findIndex((c) => c.id === a.id);
      const to = p.clips.findIndex((c) => c.id === over.id);
      return from < 0 || to < 0
        ? p
        : { ...p, clips: arrayMove(p.clips, from, to) };
    }, "Moved a clip");
  };

  const [renameClipId, setRenameClipId] = useState<string | null>(null);
  const renameClip = (id: string, name: string) => {
    const old = clips.find((c) => c.id === id)?.name ?? "";
    setRenameClipId(null);
    void commit(
      (p) => ({
        ...p,
        clips: p.clips.map((c) => (c.id === id ? { ...c, name } : c)),
      }),
      `Renamed “${old}”`,
    );
  };

  const duplicate = (clip: Clip) => {
    player.stop();
    void commit((p) => {
      const at = p.clips.findIndex((c) => c.id === clip.id);
      const copy: Clip = { ...clip, id: uid(), name: `${clip.name} (copy)` };
      const next = [...p.clips];
      next.splice(at + 1, 0, copy);
      return { ...p, clips: next };
    }, `Duplicated “${clip.name}”`);
  };

  /** Cuts one clip into two at `at` (a time in the audio file). Both parts keep using the same file. */
  const splitClipAt = (clip: Clip, at: number) => {
    player.stop();
    const m = clip.name.match(/^(.*) \(part (\d+)\)$/);
    const base = m ? m[1] : clip.name;
    void commit(
      (p) => {
        const i = p.clips.findIndex((c) => c.id === clip.id);
        if (i < 0) return p;
        const cur = p.clips[i];
        if (at <= cur.start + 0.05 || at >= cur.end - 0.05) return p;
        // Part numbers stay unique: the first half keeps its number, the second takes the next free one.
        const taken = p.clips
          .map((c) => c.name.match(/^(.*) \(part (\d+)\)$/))
          .filter((x) => x && x[1] === base)
          .map((x) => +x![2]);
        const firstNo = m ? +m[2] : 1;
        const secondNo = Math.max(firstNo, ...taken) + 1;
        const first: Clip = {
          ...cur,
          name: `${base} (part ${firstNo})`,
          end: at,
          fadeOut: 0,
        };
        const second: Clip = {
          ...cur,
          id: uid(),
          name: `${base} (part ${secondNo})`,
          start: at,
          fadeIn: 0,
        };
        const next = [...p.clips];
        next.splice(i, 1, first, second);
        return { ...p, clips: next };
      },
      `Split “${clip.name}”`,
      { immediate: true },
    );
  };

  /** Normal removal can be undone. Repairing a damaged project cannot (the audio is already gone). */
  const removeClips = useCallback(
    async (ids: string[], undoable: boolean) => {
      player.stop();
      const first = getLatest()?.clips.find((c) => ids.includes(c.id));
      const label =
        ids.length === 1 && first
          ? `Removed “${first.name}”`
          : `Removed ${ids.length} clips`;
      await commit(
        (p) => ({ ...p, clips: p.clips.filter((c) => !ids.includes(c.id)) }),
        label,
        {
          immediate: true,
          reset: !undoable,
        },
      );
    },
    [player, getLatest, commit],
  );

  const confirmRemove = (clip: Clip) => {
    modal.confirm({
      title: `Remove "${clip.name}"?`,
      content: "It will be taken out of this mix.",
      okText: "Remove",
      okButtonProps: { danger: true },
      centered: true,
      onOk: () => removeClips([clip.id], true),
    });
  };

  /* ------------------------------ undo / redo ----------------------------- */

  const editLocked =
    !!importing ||
    damaged ||
    !!trimId ||
    !!splitId ||
    exportOpen ||
    !!finish ||
    !!project?.pendingFinish ||
    lowSpace;

  const doUndo = useCallback(() => {
    player.stop();
    undo(); // no toast: the change is visible in the list
  }, [player, undo]);

  const doRedo = useCallback(() => {
    player.stop();
    redo();
  }, [player, redo]);

  // Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z and Ctrl+Y on computers. Typing in a text box keeps its own undo.
  useEffect(() => {
    if (editLocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.isContentEditable)
      )
        return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        doUndo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        doRedo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editLocked, doUndo, doRedo]);

  /* -------------------------------- finishing ----------------------------- */

  const onExported = async (blob: Blob, fileName: string) => {
    setExportOpen(false);
    await update(
      (p) => ({ ...p, pendingFinish: { fileName, at: Date.now() } }),
      { immediate: true },
    );
    setFinish({ fileName, blob, canShare: canShareFile(blob, fileName) });
    downloadBlob(blob, fileName);
  };

  const pendingFinish = project?.pendingFinish ?? null;
  const finishView =
    finish ??
    (pendingFinish
      ? { fileName: pendingFinish.fileName, blob: null, canShare: false }
      : null);

  const keepProject = async () => {
    setFinish(null);
    await update((p) => ({ ...p, pendingFinish: null }), { immediate: true });
  };

  const removeProject = async () => {
    if (!project) return;
    setFinishBusy(true);
    try {
      player.stop();
      await deleteProject(project.id);
      stopSaving();
      setFinish(null);
      message.success("Project removed. Space freed.");
      router.replace("/");
    } catch {
      setFinishBusy(false);
      message.error("Couldn't remove the project. Please try again.");
    }
  };

  const deleteDamaged = async () => {
    if (!project) return;
    await deleteProject(project.id);
    stopSaving();
    router.replace("/");
  };

  /* -------------------------------- render -------------------------------- */

  if (doc.load === "loading") {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spin size="large" />
      </div>
    );
  }

  if (doc.load !== "ready" || !project) {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <Result
          status={doc.load === "error" ? "error" : "404"}
          title={
            doc.load === "error"
              ? "Couldn't open your saved projects"
              : "Project not found"
          }
          subTitle={
            doc.load === "error"
              ? "Saving may not be available in this browser or in private mode."
              : "It may have been removed from this phone."
          }
          extra={
            <Link href="/">
              <Button type="primary">Back to projects</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const neededBytes = pending.reduce((s, f) => s + f.size, 0) || 1024 * 1024;
  const saveLabel =
    saveState === "saving" ? (
      <>
        <LoadingOutlined />{" "}
        <span className="hidden min-[380px]:inline">Saving…</span>
      </>
    ) : saveState === "saved" ? null /* nothing to show when all is saved */ : (
      <span className="text-[#ff7875]">Not saved</span>
    );

  return (
    <div
      className="flex min-h-dvh flex-col"
      onDragOver={(e) => {
        e.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDropActive(false);
      }}
      onDrop={onDrop}
    >
      <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-2 px-3 sm:px-6">
          <Button
            shape="circle"
            icon={<ArrowLeftOutlined />}
            onClick={onBack}
            aria-label="Back to projects"
            className="!h-10 !w-10 !shrink-0 !border-0 !bg-surface"
            style={{ boxShadow: "var(--shadow-card)" }}
          />
          <button
            type="button"
            onClick={() => setRenameOpen(true)}
            disabled={editLocked}
            aria-label={`Project name: ${project.name}. Tap to rename.`}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent px-1 py-1 text-left text-fg"
          >
            <span className="min-w-0 truncate text-sheet-title font-bold">
              {project.name}
            </span>
            <EditOutlined className="shrink-0 text-body text-muted" />
          </button>
          <RenameModal
            name={renameOpen ? project.name : null}
            busy={false}
            onSave={(name) => {
              void update((p) => ({ ...p, name }));
              setRenameOpen(false);
            }}
            onCancel={() => setRenameOpen(false)}
          />
          <span
            className="shrink-0 whitespace-nowrap text-hint leading-xs text-muted"
            aria-live="polite"
          >
            {saveLabel}
          </span>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => fileInput.current?.click()}
            disabled={!!importing || editLocked}
            aria-label="Add audio"
            className="!h-10 !w-10 !shrink-0 !p-0 !text-heading"
            style={{
              boxShadow:
                "0 4px 12px color-mix(in srgb, var(--brand) 30%, transparent)",
            }}
          />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 px-3 pb-36 pt-3 sm:px-6">
        {damaged && (
          <Alert
            type="warning"
            showIcon
            title="Some audio in this project is missing"
            description="The phone may have cleared it. Remove the missing clips to keep working, or delete the project."
            action={
              <div className="flex flex-col gap-2">
                {missing.length > 0 && (
                  <Button
                    size="small"
                    type="primary"
                    onClick={() =>
                      void removeClips(missing, false).then(() =>
                        setMissing([]),
                      )
                    }
                  >
                    Remove {missing.length} clip
                    {missing.length === 1 ? "" : "s"}
                  </Button>
                )}
                <Popconfirm
                  title="Delete this project?"
                  okText="Delete"
                  okButtonProps={{ danger: true }}
                  onConfirm={deleteDamaged}
                >
                  <Button size="small" danger>
                    Delete project
                  </Button>
                </Popconfirm>
              </div>
            }
          />
        )}

        {saveState === "full" && (
          <Alert
            type="error"
            showIcon
            title="Your phone is out of space, so your latest changes aren't saved"
            action={
              <Button
                size="small"
                type="primary"
                onClick={() => setLowSpace(true)}
              >
                Free up space
              </Button>
            }
          />
        )}
        {saveState === "error" && (
          <Alert
            type="error"
            showIcon
            title="Couldn't save your latest changes"
            action={
              <Button size="small" onClick={() => void flush()}>
                Try again
              </Button>
            }
          />
        )}

        {importing && (
          <div
            className="flex items-center gap-3 rounded-2xl border border-line bg-soft p-3"
            role="status"
          >
            <Spin />
            <div className="min-w-0 text-message leading-sm">
              <div className="font-semibold">
                Adding {importing.index} of {importing.total}…
              </div>
              <div className="truncate text-muted">{importing.name}</div>
            </div>
          </div>
        )}

        {(clips.length > 0 || history.undoLabel || history.redoLabel) && (
          // Two separate soft cards side by side. Stays under the header while the clip list scrolls.
          <div
            className="sticky top-14 z-10 -mx-3 -mt-3 bg-header px-3 py-2 backdrop-blur-md sm:-mx-6 sm:px-6"
            style={{ borderBottom: "1px solid var(--line)" }}
          >
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  [
                    "Undo",
                    history.undoLabel,
                    doUndo,
                    <UndoOutlined key="u" />,
                    history.undoCount,
                  ],
                  [
                    "Redo",
                    history.redoLabel,
                    doRedo,
                    <RedoOutlined key="r" />,
                    history.redoCount,
                  ],
                ] as const
              ).map(([word, label, run, icon, count]) => {
                const off = !label || editLocked;
                return (
                  <button
                    key={word}
                    type="button"
                    onClick={run}
                    disabled={off}
                    aria-label={label ? `${word} (${count}): ${label}` : word}
                    className="flex min-w-0 items-center justify-center gap-2 rounded-xl border-0 bg-surface px-3 py-3 text-fg"
                    style={{
                      cursor: off ? "not-allowed" : "pointer",
                      opacity: off ? 0.5 : 1,
                      boxShadow: "var(--shadow-card)",
                    }}
                  >
                    <span className="text-heading opacity-80">{icon}</span>
                    <span className="text-section-title font-bold">{word}</span>
                    {count > 0 && (
                      <span
                        className="grid h-[20px] min-w-[20px] place-items-center rounded-full px-1.5 text-badge font-bold leading-none tabular-nums"
                        style={{
                          background:
                            "color-mix(in srgb, var(--brand) 16%, transparent)",
                          color: "var(--brand-text)",
                        }}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {clips.length === 0 ? (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={!!importing}
            className={`mt-2 flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-14 text-center text-fg ${
              dropActive ? "border-brand bg-brand/10" : "border-line bg-soft"
            } cursor-pointer`}
          >
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-empty-icon leading-3xl text-brand-contrast">
              <CustomerServiceOutlined />
            </span>
            <span className="text-empty-title leading-xl font-bold">Add your audio</span>
            <span className="max-w-xs text-message leading-sm text-muted">
              Tap to choose songs, voice notes or ringtones. You can pick
              several at once, and videos too (we keep only the sound).
            </span>
          </button>
        ) : (
          <>
          {reorderTip && clips.length > 1 && (
            <div
              className="flex items-center gap-2 rounded-xl border border-line bg-soft py-1.5 pl-3 pr-1.5 text-hint text-muted"
              role="note"
            >
              <HolderOutlined
                aria-hidden="true"
                className="shrink-0 text-tile-icon text-brand-text"
              />
              <span className="min-w-0 flex-1">
                Hold the dotted handle on a clip and drag it up or down to
                change the order.
              </span>
              <button
                type="button"
                onClick={closeReorderTip}
                aria-label="Got it, hide this tip"
                className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-close-icon text-muted"
              >
                <CloseOutlined />
              </button>
            </div>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={clips.map((c) => c.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-2.5">
                {clips.map((clip, i) => (
                  <ClipCard
                    key={clip.id}
                    clip={clip}
                    index={i}
                    peaks={peaks[clip.fileId]}
                    reorderable={clips.length > 1}
                    playing={active?.kind === "clip" && active.id === clip.id}
                    current={
                      active?.kind === "clip"
                        ? active.id === clip.id
                        : active?.kind === "all" && nowId === clip.id
                    }
                    live={playing}
                    getPosition={getPosition}
                    onPlay={() => playClip(clip)}
                    onSeek={(t) => seekClip(clip, t)}
                    onTrim={() => {
                      player.stop();
                      setRestoreSheet(null);
                      setTrimId(clip.id);
                    }}
                    onSplit={() => {
                      player.stop();
                      setRestoreSheet(null);
                      setSplitId(clip.id);
                    }}
                    onRename={() => setRenameClipId(clip.id)}
                    onDuplicate={() => duplicate(clip)}
                    onRemove={() => confirmRemove(clip)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          </>
        )}
      </main>

      <div
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-header backdrop-blur-md"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-3 pb-2.5 pt-2 sm:px-6">
          {/* Seek slider for the whole mix: drag the dot, the song jumps there when you let go */}
          <div className="px-1">
            <Slider
              className="player-slider !my-1"
              min={0}
              max={Math.max(totalSeconds, 0.1)}
              step={0.1}
              value={Math.min(shownSeconds, totalSeconds)}
              disabled={clips.length === 0 || damaged}
              tooltip={{ open: false }}
              onChange={(v) => setScrubTo(v)}
              onChangeComplete={(v) => {
                setScrubTo(null);
                seekAll(v);
              }}
              aria-label="Playback position"
            />
            <div className="flex justify-between text-caption tabular-nums text-muted">
              <span>{formatTime(shownSeconds)}</span>
              <span>{formatTime(totalSeconds)}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              size="large"
              type="primary"
              icon={
                active?.kind === "all" ? (
                  <PauseOutlined />
                ) : (
                  <PlayCircleOutlined />
                )
              }
              onClick={playAll}
              disabled={clips.length === 0 || damaged}
              className="!h-11 !min-w-0 !flex-1 !border-0 !px-3 !font-bold"
              style={{
                boxShadow:
                  clips.length === 0 || damaged
                    ? undefined
                    : "0 6px 16px color-mix(in srgb, var(--brand) 32%, transparent)",
              }}
            >
              {active?.kind === "all"
                ? "Pause"
                : resumeAt !== null
                  ? "Resume"
                  : "Play all"}
            </Button>
            <Button
              size="large"
              icon={<DownloadOutlined />}
              onClick={() => {
                player.stop();
                setExportOpen(true);
              }}
              disabled={clips.length === 0 || damaged}
              className="!h-11 !min-w-0 !flex-1 !px-3 !font-bold"
            >
              Download
            </Button>
          </div>
        </div>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT_ATTR}
        multiple
        hidden
        onChange={onPick}
      />

      <TrimSheet
        clip={trimClip}
        peaks={trimClip ? peaks[trimClip.fileId] : undefined}
        playing={active?.kind === "trim"}
        getPosition={getPosition}
        onPlaySelection={(edit) => {
          if (!trimClip) return;
          startPlayback([toItem({ ...trimClip, ...edit }, "trim")], {
            kind: "trim",
          });
        }}
        onStop={() => player.stop()}
        restoreEdit={
          restoreSheet?.kind === "trim" && restoreSheet.clipId === trimId
            ? restoreSheet.edit
            : undefined
        }
        onDraft={(edit) => {
          if (id && trimId)
            patchSession(id, { sheet: { kind: "trim", clipId: trimId, edit } });
        }}
        onCancel={() => {
          player.stop();
          setRestoreSheet(null);
          setTrimId(null);
        }}
        onApply={(edit: ClipEdit) => {
          const target = trimId;
          setRestoreSheet(null);
          setTrimId(null);
          void commit(
            (p) => ({
              ...p,
              clips: p.clips.map((c) =>
                c.id === target ? { ...c, ...edit } : c,
              ),
            }),
            `Edited “${trimClip?.name ?? "clip"}”`,
            { immediate: true },
          );
        }}
      />

      <SplitSheet
        clip={splitClip}
        peaks={splitClip ? peaks[splitClip.fileId] : undefined}
        playing={active?.kind === "trim"}
        getPosition={getPosition}
        onPreview={(from, to) => {
          if (!splitClip) return;
          startPlayback(
            [
              toItem(
                { ...splitClip, start: from, end: to, fadeIn: 0, fadeOut: 0 },
                "trim",
              ),
            ],
            { kind: "trim" },
          );
        }}
        onStop={() => player.stop()}
        restoreAt={
          restoreSheet?.kind === "split" && restoreSheet.clipId === splitId
            ? restoreSheet.at
            : undefined
        }
        onDraft={(at) => {
          if (id && splitId)
            patchSession(id, { sheet: { kind: "split", clipId: splitId, at } });
        }}
        onCancel={() => {
          player.stop();
          setRestoreSheet(null);
          setSplitId(null);
        }}
        onApply={(at) => {
          const target = splitClip;
          setRestoreSheet(null);
          setSplitId(null);
          if (target) splitClipAt(target, at);
        }}
      />

      <ExportSheet
        open={exportOpen}
        project={project}
        onClose={() => setExportOpen(false)}
        onExported={onExported}
      />

      <RenameModal
        kind="clip"
        name={clips.find((c) => c.id === renameClipId)?.name ?? null}
        busy={false}
        onSave={(name) => renameClip(renameClipId!, name)}
        onCancel={() => setRenameClipId(null)}
      />

      <LeaveModal
        open={leaveOpen}
        busy={leaveBusy}
        isNew={leaveIsNew}
        onSave={() => void saveAndLeave()}
        onDiscard={() => void discardAndLeave()}
        onCancel={() => setLeaveOpen(false)}
      />

      <FinishModal
        open={!!finishView}
        fileName={finishView?.fileName ?? ""}
        blob={finishView?.blob ?? null}
        busy={finishBusy}
        canShare={finishView?.canShare ?? false}
        onYes={removeProject}
        onKeep={() => void keepProject()}
        onDownloadAgain={() =>
          finish && downloadBlob(finish.blob, finish.fileName)
        }
        onShare={() => {
          if (finish)
            void shareFile(finish.blob, finish.fileName).catch(() => {});
        }}
      />

      <LowSpaceModal
        open={lowSpace}
        currentProjectId={project.id}
        neededBytes={neededBytes}
        onClose={() => {
          setLowSpace(false);
          setPending([]);
        }}
        onFreed={() => {
          setLowSpace(false);
          const files = pending;
          setPending([]);
          if (files.length > 0) void addFiles(files);
          else void flush();
        }}
      />
    </div>
  );
}
