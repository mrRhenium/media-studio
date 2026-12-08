"use client";

import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  CustomerServiceOutlined,
  EditOutlined,
  DownloadOutlined,
  LoadingOutlined,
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
import { Alert, App, Button, Popconfirm, Result, Spin, Tooltip } from "antd";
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
import { getAudioBlob, removeFiles } from "@/lib/storage/file-store";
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

  const [trimId, setTrimId] = useState<string | null>(null);
  const [splitId, setSplitId] = useState<string | null>(null);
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
    const t = setInterval(
      () => setElapsed(player.getPosition()?.elapsed ?? 0),
      250,
    );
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

  const startPlayback = useCallback(
    (items: PlayItem[], next: Scope) => {
      setScope(next);
      setElapsed(0);
      player
        .play(items)
        .catch(() => message.error("Couldn't play this audio on this device."));
    },
    [player, message],
  );

  const playAll = () => {
    if (active?.kind === "all") return player.stop();
    startPlayback(
      clips.map((c) => toItem(c)),
      { kind: "all" },
    );
  };

  const playClip = (clip: Clip) => {
    if (active?.kind === "clip" && active.id === clip.id) return player.stop();
    startPlayback([toItem(clip)], { kind: "clip", id: clip.id });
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
    player.stop();
    void commit((p) => {
      const from = p.clips.findIndex((c) => c.id === a.id);
      const to = p.clips.findIndex((c) => c.id === over.id);
      return from < 0 || to < 0
        ? p
        : { ...p, clips: arrayMove(p.clips, from, to) };
    }, "Moved a clip");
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
    const what = undo();
    if (what) message.info({ content: `Undid: ${what}`, duration: 1.5 });
  }, [player, undo, message]);

  const doRedo = useCallback(() => {
    player.stop();
    const what = redo();
    if (what) message.info({ content: `Redid: ${what}`, duration: 1.5 });
  }, [player, redo, message]);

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
    ) : saveState === "saved" ? (
      <>
        <CheckCircleFilled className="text-[#52c41a]" />{" "}
        <span className="hidden min-[380px]:inline">Saved</span>
      </>
    ) : (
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
          <Link href="/" aria-label="Back to projects">
            <Button shape="circle" icon={<ArrowLeftOutlined />} />
          </Link>
          <button
            type="button"
            onClick={() => setRenameOpen(true)}
            disabled={editLocked}
            aria-label={`Project name: ${project.name}. Tap to rename.`}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent px-1 py-1 text-left text-fg"
          >
            <span className="min-w-0 truncate text-base font-bold">
              {project.name}
            </span>
            <EditOutlined className="shrink-0 text-[13px] text-muted" />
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
            className="shrink-0 whitespace-nowrap text-xs text-muted"
            aria-live="polite"
          >
            {saveLabel}
          </span>
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            disabled={clips.length === 0 || damaged}
            onClick={() => {
              player.stop();
              setExportOpen(true);
            }}
          >
            Download
          </Button>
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
            <div className="min-w-0 text-sm">
              <div className="font-semibold">
                Adding {importing.index} of {importing.total}…
              </div>
              <div className="truncate text-muted">{importing.name}</div>
            </div>
          </div>
        )}

        {(clips.length > 0 || history.undoLabel || history.redoLabel) && (
          <div className="flex items-center gap-2">
            <Tooltip
              title={
                history.undoLabel ? `Undo: ${history.undoLabel}` : undefined
              }
            >
              <Button
                icon={<UndoOutlined />}
                onClick={doUndo}
                disabled={!history.undoLabel || editLocked}
                aria-label={
                  history.undoLabel ? `Undo: ${history.undoLabel}` : "Undo"
                }
              >
                Undo
              </Button>
            </Tooltip>
            <Tooltip
              title={
                history.redoLabel ? `Redo: ${history.redoLabel}` : undefined
              }
            >
              <Button
                icon={<RedoOutlined />}
                onClick={doRedo}
                disabled={!history.redoLabel || editLocked}
                aria-label={
                  history.redoLabel ? `Redo: ${history.redoLabel}` : "Redo"
                }
              >
                Redo
              </Button>
            </Tooltip>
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
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-3xl text-brand-contrast">
              <CustomerServiceOutlined />
            </span>
            <span className="text-xl font-bold">Add your audio</span>
            <span className="max-w-xs text-sm text-muted">
              Tap to choose songs, voice notes or ringtones. You can pick
              several at once, and videos too (we keep only the sound).
            </span>
          </button>
        ) : (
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
                    playing={active?.kind === "clip" && active.id === clip.id}
                    live={playing}
                    getPosition={getPosition}
                    onPlay={() => playClip(clip)}
                    onTrim={() => {
                      player.stop();
                      setTrimId(clip.id);
                    }}
                    onSplit={() => {
                      player.stop();
                      setSplitId(clip.id);
                    }}
                    onDuplicate={() => duplicate(clip)}
                    onRemove={() => confirmRemove(clip)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </main>

      <div
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-header backdrop-blur-md"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-3 py-3 sm:gap-3 sm:px-6">
          <div className="shrink-0 leading-tight">
            <div className="whitespace-nowrap text-base font-bold tabular-nums">
              {active?.kind === "all" ? `${formatTime(elapsed)} / ` : ""}
              {formatTime(totalSeconds)}
            </div>
            <div className="text-xs text-muted">
              {clips.length} clip{clips.length === 1 ? "" : "s"}
            </div>
          </div>
          <Button
            size="large"
            icon={
              active?.kind === "all" ? (
                <PauseOutlined />
              ) : (
                <PlayCircleOutlined />
              )
            }
            onClick={playAll}
            disabled={clips.length === 0 || damaged}
            className="!min-w-0 !flex-1 !px-3"
          >
            {active?.kind === "all" ? "Stop" : "Play all"}
          </Button>
          <Button
            size="large"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => fileInput.current?.click()}
            disabled={!!importing}
            className="!min-w-0 !flex-1 !px-3"
          >
            Add<span className="hidden min-[400px]:inline"> audio</span>
          </Button>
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
        onCancel={() => {
          player.stop();
          setTrimId(null);
        }}
        onApply={(edit: ClipEdit) => {
          const target = trimId;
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
        onCancel={() => {
          player.stop();
          setSplitId(null);
        }}
        onApply={(at) => {
          const target = splitClip;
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
