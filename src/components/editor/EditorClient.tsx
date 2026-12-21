"use client";

import { useDisposeOnUnmount } from "@/hooks/useDisposeOnUnmount";
import {
  ArrowLeftOutlined,
  CloseOutlined,
  CustomerServiceOutlined,
  DeleteOutlined,
  HolderOutlined,
  VideoCameraOutlined,
  EditOutlined,
  LoadingOutlined,
  DownloadOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  RedoOutlined,
  UndoOutlined,
  SaveOutlined,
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
import ConfirmModal from "@/components/ui/ConfirmModal";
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
import AudioCoverRow from "@/components/editor/AudioCoverRow";
import {
  ACCEPT_ATTR,
  IMAGE_ACCEPT_ATTR,
  PHOTO_SECONDS,
  VIDEO_ACCEPT_ATTR,
} from "@/constants/limits";
import { ImportError, importFile, type ImportResult } from "@/lib/audio/import";
import { clipLength, videoLength, clipSpeed } from "@/lib/clip";
import { edgesOf } from "@/lib/video/fx";
import { VideoPlayer } from "@/lib/video/player";
import { canvasAspect } from "@/lib/video/ratio";
import { restack } from "@/lib/video/layers";
import { useThumbs } from "@/lib/video/thumbs";
import VideoStage from "@/components/editor/VideoStage";
import VideoWorkspace from "@/components/editor/VideoWorkspace";
import dynamic from "next/dynamic";
import type { ComponentProps, ComponentType } from "react";
import type VideoExportSheetType from "@/components/editor/VideoExportSheet";
import { warmMp3Worker } from "@/lib/audio/mp3-client";
import {
  PreviewPlayer,
  clipToPlayItem as toItem,
  type PlayItem,
} from "@/lib/audio/player";
import { mixLength } from "@/lib/audio/crossfade";
import { canRamp, rampParts, type Ramp } from "@/lib/video/ramp";
import { applyTemplate, type Template } from "@/lib/video/templates";
import { silenceParts, type SilencePlan } from "@/lib/video/silence";
import LeaveModal from "@/components/editor/LeaveModal";
import {
  getAudioBlob,
  listFileMetas,
  removeFiles,
  savePeaks,
} from "@/lib/storage/file-store";
import { deleteProject } from "@/lib/storage/projects";
import { requestPersistence } from "@/lib/storage/space";
import { takeSharedFiles } from "@/lib/shared-files";
import { currentLimits, currentVideoLimits } from "@/lib/utils/device";
import { canShareFile, downloadBlob, shareFile } from "@/lib/utils/download";
import { formatTime, safeFileName, uid } from "@/lib/utils/format";
import type { AudioTrack, Clip, Overlay, Pip, Project, ProjectKind, VideoBackground, VideoRatio } from "@/types";
import { leaveScreen, useBackLayer } from "@/lib/back-stack";

type Scope =
  { kind: "all" } | { kind: "clip"; id: string } | { kind: "trim" } | null;

interface FinishState {
  fileName: string;
  blob: Blob;
  canShare: boolean;
}

/** How long a new picture on top shows, and the longest it can be stretched to, in seconds. */
const IMAGE_PIP_SECONDS = 5;
/** How long a freeze frame lasts at first (it can be trimmed shorter, or slowed down to last longer). */
const FREEZE_SECONDS = 3;
const IMAGE_PIP_MAX_SECONDS = 3600;

// Video-only code is loaded on demand, and left out of the build completely while the flag is off.
const VideoExportSheet: ComponentType<
  ComponentProps<typeof VideoExportSheetType>
> =
  process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
    ? dynamic(() => import("@/components/editor/VideoExportSheet"), {
        ssr: false,
      })
    : () => null;

/** The lengths of smoothed joins offered, in seconds (0 = off). */
const CROSSFADES = [0, 0.5, 1, 2];

const EMPTY_OVERLAYS: Overlay[] = [];
const EMPTY_TRACKS: AudioTrack[] = [];
const EMPTY_PIPS: Pip[] = [];
/** The longest side of a cover picture picked from the gallery, in pixels (a bigger picture is made smaller). */
const COVER_MAX_SIDE = 2048;

/** The editor screen. `kind` picks audio (/editor) or video (/video); everything else is the same screen. */
export default function EditorClient({
  kind = "audio",
}: {
  kind?: ProjectKind;
}) {
  const isVideo = kind === "video";
  const basePath = isVideo ? "/video" : "/editor";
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

  const [player] = useState<PreviewPlayer | VideoPlayer>(() =>
    isVideo ? new VideoPlayer() : new PreviewPlayer(),
  );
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
  // Set while the Save button is saving.
  const [savingNow, setSavingNow] = useState(false);
  const [finish, setFinish] = useState<FinishState | null>(null);
  const [finishBusy, setFinishBusy] = useState(false);

  const [importing, setImporting] = useState<{
    index: number;
    total: number;
    name: string;
    /** Replaces "Adding 1 of 1…" when something is being made (a freeze frame, a backwards clip). */
    title?: string;
  } | null>(null);
  /** A picture on top that something slow is running on, shown as a sign over that layer in the preview. */
  const [busyPip, setBusyPip] = useState<{ id: string; label: string } | null>(
    null,
  );
  /** Which layer the next picked file replaces, set just before the picker is opened. */
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<{ kind: "clip" | "pip"; id: string } | null>(
    null,
  );
  const askReplace = (kind: "clip" | "pip", id: string) => {
    replaceTarget.current = { kind, id };
    replaceInput.current?.click();
  };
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
    overlays?: Overlay[];
    audioTracks?: AudioTrack[];
    pips?: Pip[];
    ratio?: VideoRatio;
    isNew: boolean;
  } | null>(null);
  useEffect(() => {
    if (project && !initial.current)
      initial.current = restored?.initial ?? {
        name: project.name,
        clips: project.clips,
        overlays: project.overlays,
        audioTracks: project.audioTracks,
        pips: project.pips,
        ratio: project.ratio,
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
        JSON.stringify(project.clips) !== JSON.stringify(first.clips) ||
        JSON.stringify(project.overlays ?? []) !==
          JSON.stringify(first.overlays ?? []) ||
        JSON.stringify(project.audioTracks ?? []) !==
          JSON.stringify(first.audioTracks ?? []) ||
        JSON.stringify(project.pips ?? []) !==
          JSON.stringify(first.pips ?? []) ||
        (project.ratio ?? "original") !== (first.ratio ?? "original"));
    player.stop();
    if (changed) {
      setLeaveIsNew(first?.isNew ?? false);
      setLeaveOpen(true);
    } else goHome();
  };

  /** Back to the projects: back through history when the editor was opened from there, so no extra step piles up. */
  const goHome = () =>
    leaveScreen((cameFromApp) =>
      cameFromApp ? router.back() : router.replace("/"),
    );
  // Phone Back works like the editor's own Back button (asks about unsaved changes first).
  useBackLayer(!!project, onBack);

  const saveAndLeave = async () => {
    setLeaveBusy(true);
    try {
      await flush();
      goHome();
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
        if (
          [
            ...first.clips,
            ...(first.audioTracks ?? []),
            ...(first.pips ?? []),
          ].some((c) => !stored.has(c.fileId))
        ) {
          setLeaveBusy(false);
          message.error(
            "Some of the original audio is gone, so these changes can't be discarded.",
          );
          return;
        }
        await update(
          (p) => ({
            ...p,
            name: first.name,
            clips: first.clips,
            overlays: first.overlays,
            audioTracks: first.audioTracks,
            pips: first.pips,
            ratio: first.ratio,
          }),
          { immediate: true },
        );
        // Audio added during this visit isn't needed any more.
        const keep = new Set(
          [
            ...first.clips,
            ...(first.audioTracks ?? []),
            ...(first.pips ?? []),
          ].map((c) => c.fileId),
        );
        const extra = (await listFileMetas())
          .filter((m) => m.projectId === project.id && !keep.has(m.id))
          .map((m) => m.id);
        for (const f of extra) player.forget(f);
        await removeFiles(extra).catch(() => undefined);
        stopSaving();
      }
      goHome();
    } catch {
      setLeaveBusy(false);
      message.error("Couldn't discard the changes. Please try again.");
    }
  };

  useDisposeOnUnmount(player);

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
    if (autoExport && id) router.replace(`${basePath}?id=${id}`);
  }, [autoExport, id, router, basePath]);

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
  const crossfade = isVideo ? 0 : (project?.crossfade ?? 0);
  const totalSeconds = useMemo(
    () =>
      isVideo
        ? videoLength(clips)
        : mixLength(
            clips.map((c) => clipLength(c)),
            crossfade,
          ),
    [clips, isVideo, crossfade],
  );
  const trimClip = clips.find((c) => c.id === trimId) ?? null;
  const splitClip = clips.find((c) => c.id === splitId) ?? null;

  /* -------------------------------- video -------------------------------- */

  // Small pictures of the clips (timeline) and of the videos on top (their Blend tiles).
  const thumbs = useThumbs(
    [
      ...clips.map((c) => c.fileId),
      ...(project?.pips ?? [])
        .filter((p) => p.kind !== "image")
        .map((p) => p.fileId),
    ],
    isVideo,
  );
  // The picture is the shape of the first clip (the export uses the same shape).
  const aspect = canvasAspect(clips, project?.ratio);
  const videoPlayer = player instanceof VideoPlayer ? player : null;
  // The music and voice-overs play along with the clips.
  const tracksNow = project?.audioTracks;
  useEffect(() => {
    videoPlayer?.setTracks(tracksNow);
  }, [videoPlayer, tracksNow]);
  const pipsNow = project?.pips;
  useEffect(() => {
    videoPlayer?.setPips(pipsNow);
  }, [videoPlayer, pipsNow]);

  // Bars around a picture that doesn't fill the shape: black, a blurred copy of it, a colour or a blend.
  const backNow = project?.background;
  useEffect(() => {
    videoPlayer?.setBackdrop(backNow);
  }, [videoPlayer, backNow]);

  // Open the wrong kind of project here? Send it to its own editor.
  const projectKind = project?.kind === "video" ? "video" : "audio";
  useEffect(() => {
    if (project && projectKind !== kind)
      router.replace(
        `${projectKind === "video" ? "/video" : "/editor"}?id=${project.id}`,
      );
  }, [project, projectKind, kind, router]);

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
          c.gain,
          c.clean,
        ]),
      ) + crossfade,
    [clips, crossfade],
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
      // Smoothed joins apply to the whole mix (and the same in the export).
      (player instanceof PreviewPlayer
        ? player.play(items, from, next?.kind === "all" ? crossfade : 0)
        : player.play(items, from)
      ).catch(() =>
        message.error(
          isVideo
            ? "Couldn't play this video on this device."
            : "Couldn't play this audio on this device.",
        ),
      );
    },
    [player, message, isVideo, crossfade],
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

  /** Video editor: makes a picked photo into a clip that shows it for a few seconds. */
  const addPhoto = useCallback(async (file: File, projectId: string) => {
    const mods =
      process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
        ? await Promise.all([
            import("@/lib/video/generate"),
            import("@/lib/video/import"),
          ])
        : null;
    if (!mods) throw new Error("Photos need the video editor.");
    const [gen, vid] = mods;
    const name = file.name.replace(/\.[^.]+$/, "").trim() || "Photo";
    let made: File;
    try {
      made = await gen.photoClipFile(file, name);
    } catch {
      throw new ImportError(
        "unsupported",
        file.name,
        `"${file.name}" can't be read on this browser. Try a JPG or PNG photo.`,
      );
    }
    const res = await vid.importVideoFile(made, projectId, {
      limits: currentVideoLimits(),
      currentTotalSeconds: 0,
    });
    return {
      ...res,
      clip: { ...res.clip, name, end: PHOTO_SECONDS, still: true },
    };
  }, []);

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
            const video =
              process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" && isVideo
                ? await import("@/lib/video/import")
                : null;
            const photo = !!video && video.isImageFile(files[i]);
            if (video && !photo && !video.isVideoFile(files[i]))
              throw new ImportError(
                "unsupported",
                files[i].name,
                `"${files[i].name}" isn't a video or a photo. Pick an MP4, MOV or WebM video, or a JPG or PNG photo.`,
              );
            const res = video
              ? photo
                ? await addPhoto(files[i], current.id)
                : await video.importVideoFile(files[i], current.id, {
                    limits: currentVideoLimits(),
                    currentTotalSeconds: total,
                  })
              : await importFile(files[i], current.id, {
                  limits: currentLimits(),
                  currentTotalSeconds: total,
                });
            if (!isVideo) setPeak(res.meta.id, (res as ImportResult).peaks);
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
              "Tip: install KiNiStudio from the home page so your projects stay safe on this phone.",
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
    [getLatest, player, setPeak, commit, message, modal, isVideo, addPhoto],
  );

  // Files sent from the phone's Share menu: the home page started this project, and they are added once it is open.
  const sharedTaken = useRef(false);
  useEffect(() => {
    if (!project || sharedTaken.current) return;
    if (new URLSearchParams(window.location.search).get("shared") !== "1")
      return;
    sharedTaken.current = true;
    router.replace(`${basePath}?id=${project.id}`);
    void takeSharedFiles().then((files) => addFiles(files));
  }, [project, addFiles, router, basePath]);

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

  /** Video timeline: dragging a clip's edge handles. */
  const trimClipEdges = (clip: Clip, start: number, end: number) => {
    player.stop();
    void commit(
      (p) => ({
        ...p,
        clips: p.clips.map((c) =>
          c.id === clip.id ? { ...c, start, end } : c,
        ),
      }),
      `Trimmed “${clip.name}”`,
      { immediate: true },
    );
  };

  /** Video toolbar: speed, volume, rotate, mirror, fill. */
  const editClip = (clip: Clip, patch: Partial<Clip>, label: string) => {
    player.stop();
    void commit(
      (p) => ({
        ...p,
        clips: p.clips.map((c) => (c.id === clip.id ? { ...c, ...patch } : c)),
      }),
      label,
      { immediate: true },
    );
  };

  /** Text and stickers: one change to the list is one undo step. */
  const editOverlays = (fn: (list: Overlay[]) => Overlay[], label: string) => {
    player.stop();
    void commit((p) => ({ ...p, overlays: fn(p.overlays ?? []) }), label, {
      immediate: true,
    });
  };

  /** Music and voice-overs: one change to the list is one undo step. */
  const editTracks = (
    fn: (list: AudioTrack[]) => AudioTrack[],
    label: string,
  ) => {
    player.stop();
    void commit(
      (p) => ({ ...p, audioTracks: fn(p.audioTracks ?? []) }),
      label,
      {
        immediate: true,
      },
    );
  };

  /** The shape of the finished video (Reels, square, YouTube ...). One undo step. */
  /** Puts the videos, pictures, texts and stickers on top in a new order (ids from the back to the front). */
  const restackLayers = (order: string[]) => {
    player.stop();
    void commit(
      (p) => ({ ...p, ...restack(order, p.pips, p.overlays) }),
      "Changed the order of layers",
      { immediate: true },
    );
  };

  const setRatio = (ratio: VideoRatio) => {
    player.stop();
    void commit(
      (p) => ({ ...p, ratio: ratio === "original" ? undefined : ratio }),
      "Changed the video shape",
      { immediate: true },
    );
  };

  /* ------------------------------ cover picture ------------------------------ */

  const [coverBusy, setCoverBusy] = useState(false);
  /** Takes a picture of the finished video at `time` and gives it to `use`. */
  const takeStill = async (
    time: number,
    resolution: 480 | 1080,
    done: (jpeg: Blob) => Promise<void> | void,
  ) => {
    const current = getLatest();
    if (!current || coverBusy) return;
    setCoverBusy(true);
    player.stop();
    try {
      const still =
        process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
          ? await import("@/lib/video/still")
          : null;
      if (!still) return;
      await done(await still.renderStill(current, time, resolution));
    } catch (err) {
      message.error(
        err instanceof Error
          ? err.message
          : "Couldn't take the picture. Please try again.",
      );
    } finally {
      setCoverBusy(false);
    }
  };
  const useAsCover = (time: number) =>
    void takeStill(time, 480, async (jpeg) => {
      await commit((p) => ({ ...p, cover: jpeg }), "Changed the cover", {
        immediate: true,
      });
      message.success("This frame is now the cover.");
    });
  /**
   * A picture from the gallery as the cover: kept whole, with its own proportions (nothing is cut off; each place
   * that shows it fits it into its own box). Only a very large picture is made smaller, so the project stays light.
   */
  const coverFromPicture = async (file: File) => {
    if (coverBusy) return;
    setCoverBusy(true);
    try {
      let bmp: ImageBitmap;
      try {
        bmp = await createImageBitmap(file);
      } catch {
        message.error(
          "That picture can't be read. Try a PNG, JPG or WebP picture.",
        );
        return;
      }
      const k = Math.min(1, COVER_MAX_SIDE / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * k));
      const h = Math.max(1, Math.round(bmp.height * k));
      const canvas = new OffscreenCanvas(w, h);
      const g = canvas.getContext("2d");
      if (!g) throw new Error("Couldn't prepare the picture.");
      // A picture with see-through parts gets a white background (JPEG has no transparency).
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.imageSmoothingQuality = "high";
      g.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      const jpeg = await canvas.convertToBlob({
        type: "image/jpeg",
        quality: 0.9,
      });
      await commit((p) => ({ ...p, cover: jpeg }), "Changed the cover", {
        immediate: true,
      });
      message.success("Your picture is now the cover.");
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : "Couldn't set the cover.",
      );
    } finally {
      setCoverBusy(false);
    }
  };
  const [askCover, setAskCover] = useState(false);
  const clearCover = () => setAskCover(true);
  const doClearCover = () =>
    void commit((p) => ({ ...p, cover: undefined }), "Removed the cover", {
      immediate: true,
    });
  const saveCoverPicture = (time: number) =>
    void takeStill(time, 1080, (jpeg) => {
      downloadBlob(jpeg, `${safeFileName(project?.name ?? "Video")} cover.jpg`);
    });

  const setCrossfade = (seconds: number) => {
    player.stop();
    void commit(
      (p) => ({ ...p, crossfade: seconds > 0 ? seconds : undefined }),
      seconds > 0 ? `Smooth joins ${seconds} s` : "Smooth joins off",
      { immediate: true },
    );
  };

  const setBackground = (background: VideoBackground | undefined, label: string) => {
    player.stop();
    void commit((p) => ({ ...p, background }), `${label} background`, {
      immediate: true,
    });
  };

  /** Videos on top of the main one: one change to the list is one undo step. */
  const editPips = (fn: (list: Pip[]) => Pip[], label: string) => {
    player.stop();
    void commit((p) => ({ ...p, pips: fn(p.pips ?? []) }), label, {
      immediate: true,
    });
  };

  /** Adds a video on top of the main one at `at` seconds. Gives back its id, or null if it failed. */
  const addPip = async (file: File, at: number): Promise<string | null> => {
    const current = getLatest();
    if (!current || busy.current) return null;
    busy.current = true;
    player.stop();
    setImporting({ index: 1, total: 1, name: file.name });
    try {
      const video =
        process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
          ? await import("@/lib/video/import")
          : null;
      if (video && video.isImageFile(file)) {
        // A picture on top: shows for a few seconds (drag the ends of its bar to change that), with no sound.
        const img = await video.importImageFile(file, current.id);
        const pip: Pip = {
          id: uid(),
          fileId: img.meta.id,
          name: img.name,
          kind: "image",
          sourceDuration: IMAGE_PIP_MAX_SECONDS,
          start: 0,
          end: IMAGE_PIP_SECONDS,
          at,
          x: 0.74,
          y: 0.26,
          width: 0.4,
          aspect: img.width / img.height,
          opacity: 1,
          volume: 0,
        };
        await commit(
          (p) => ({ ...p, pips: [...(p.pips ?? []), pip] }),
          `Added “${pip.name}” on top`,
          { immediate: true },
        );
        void requestPersistence();
        return pip.id;
      }
      if (!video || !video.isVideoFile(file))
        throw new ImportError(
          "unsupported",
          file.name,
          `"${file.name}" isn't a video or a picture. Pick an MP4, MOV, WebM, PNG or JPG file.`,
        );
      const res = await video.importVideoFile(file, current.id, {
        limits: currentVideoLimits(),
        currentTotalSeconds: 0,
      });
      const c = res.clip;
      const pip: Pip = {
        id: uid(),
        fileId: res.meta.id,
        name: c.name,
        sourceDuration: c.sourceDuration,
        start: 0,
        end: c.end,
        at,
        x: 0.74,
        y: 0.26,
        width: 0.4,
        aspect: c.width && c.height ? c.width / c.height : 16 / 9,
        opacity: 1,
        volume: 1,
      };
      await commit(
        (p) => ({ ...p, pips: [...(p.pips ?? []), pip] }),
        `Added “${pip.name}” on top`,
        { immediate: true },
      );
      void requestPersistence();
      return pip.id;
    } catch (err) {
      if (err instanceof ImportError && err.code === "no_space")
        setLowSpace(true);
      else
        message.error(
          err instanceof ImportError
            ? err.message
            : `Couldn't add "${file.name}".`,
        );
      return null;
    } finally {
      setImporting(null);
      busy.current = false;
    }
  };

  /**
   * Swaps the footage of a clip or of a video / picture on top for another file, keeping everything that was
   * set on it: where it sits, how long it shows, its colour, crop, keyframes and the rest. The old file is left
   * alone, so Undo puts it straight back.
   */
  const replaceMedia = async (
    target: { kind: "clip" | "pip"; id: string },
    file: File,
  ) => {
    const current = getLatest();
    if (!current || busy.current) return;
    busy.current = true;
    player.stop();
    setImporting({ index: 1, total: 1, name: file.name, title: "Replacing…" });
    try {
      const video =
        process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
          ? await import("@/lib/video/import")
          : null;
      if (!video) throw new Error("Replacing needs the video editor.");
      const photo = video.isImageFile(file);
      if (!photo && !video.isVideoFile(file))
        throw new ImportError(
          "unsupported",
          file.name,
          `"${file.name}" isn't a video or a photo. Pick an MP4, MOV or WebM video, or a JPG or PNG photo.`,
        );

      if (target.kind === "clip") {
        // A photo on the main line is kept as a short silent video, the same as when one is added.
        const res = photo
          ? await addPhoto(file, current.id)
          : await video.importVideoFile(file, current.id, {
              limits: currentVideoLimits(),
              currentTotalSeconds: 0,
            });
        const fresh = res.clip;
        await commit(
          (p) => ({
            ...p,
            clips: p.clips.map((c) => {
              if (c.id !== target.id) return c;
              // The clip keeps the stretch it was showing, as far as the new file reaches.
              const want = Math.max(0.1, c.end - c.start);
              return {
                ...c,
                fileId: fresh.fileId,
                name: fresh.name,
                sourceDuration: fresh.sourceDuration,
                width: fresh.width,
                height: fresh.height,
                still: fresh.still,
                start: 0,
                end: Math.min(want, fresh.sourceDuration),
                crop: undefined,
              };
            }),
          }),
          `Replaced “${fresh.name}”`,
          { immediate: true },
        );
        void requestPersistence();
        return;
      }

      const was = current.pips?.find((x) => x.id === target.id);
      if (!was) return;
      if (photo) {
        const img = await video.importImageFile(file, current.id);
        await commit(
          (p) => ({
            ...p,
            pips: p.pips?.map((x) =>
              x.id === target.id
                ? {
                    ...x,
                    fileId: img.meta.id,
                    name: img.name,
                    kind: "image" as const,
                    sourceDuration: IMAGE_PIP_MAX_SECONDS,
                    start: 0,
                    end: Math.max(0.1, was.end - was.start),
                    aspect: img.width / img.height,
                    volume: 0,
                    crop: undefined,
                    chroma: undefined,
                  }
                : x,
            ),
          }),
          `Replaced “${img.name}”`,
          { immediate: true },
        );
        void requestPersistence();
        return;
      }
      const res = await video.importVideoFile(file, current.id, {
        limits: currentVideoLimits(),
        currentTotalSeconds: 0,
      });
      const c = res.clip;
      await commit(
        (p) => ({
          ...p,
          pips: p.pips?.map((x) =>
            x.id === target.id
              ? {
                  ...x,
                  fileId: res.meta.id,
                  name: c.name,
                  kind: undefined,
                  sourceDuration: c.sourceDuration,
                  start: 0,
                  end: Math.min(
                    Math.max(0.1, was.end - was.start),
                    c.sourceDuration,
                  ),
                  aspect: c.width && c.height ? c.width / c.height : x.aspect,
                  volume: x.kind === "image" ? 1 : x.volume,
                  crop: undefined,
                  chroma: undefined,
                }
              : x,
          ),
        }),
        `Replaced “${c.name}”`,
        { immediate: true },
      );
      void requestPersistence();
    } catch (err) {
      if (err instanceof ImportError && err.code === "no_space")
        setLowSpace(true);
      else
        message.error(
          err instanceof ImportError
            ? err.message
            : `Couldn't replace with "${file.name}".`,
        );
    } finally {
      setImporting(null);
      busy.current = false;
    }
  };

  /** Adds a music file or a voice-over recording at `at` seconds. Returns the new track's id, or null if it failed. */
  const addTrack = async (
    file: File,
    at: number,
    voice: boolean,
  ): Promise<string | null> => {
    const current = getLatest();
    if (!current || busy.current) return null;
    busy.current = true;
    player.stop();
    setImporting({ index: 1, total: 1, name: file.name });
    try {
      const res = await importFile(file, current.id, {
        limits: currentLimits(),
        currentTotalSeconds: current.clips.reduce(
          (s, c) => s + clipLength(c),
          0,
        ),
      });
      setPeak(res.meta.id, res.peaks);
      const track: AudioTrack = {
        id: uid(),
        fileId: res.meta.id,
        name: voice ? "Voice-over" : res.clip.name,
        sourceDuration: res.clip.sourceDuration,
        start: 0,
        end: res.clip.end,
        at,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        voice: voice || undefined,
      };
      await commit(
        (p) => ({ ...p, audioTracks: [...(p.audioTracks ?? []), track] }),
        `Added “${track.name}”`,
        { immediate: true },
      );
      void requestPersistence();
      return track.id;
    } catch (err) {
      if (err instanceof ImportError && err.code === "no_space")
        setLowSpace(true);
      else
        message.error(
          err instanceof ImportError
            ? err.message
            : `Couldn't add "${file.name}".`,
        );
      return null;
    } finally {
      setImporting(null);
      busy.current = false;
    }
  };

  /** Video timeline: a clip dropped in a new place. */
  const moveClip = (from: number, to: number) => {
    player.stop();
    void commit(
      (p) => ({ ...p, clips: arrayMove(p.clips, from, to) }),
      "Moved a clip",
      {
        immediate: true,
      },
    );
  };

  /** Cuts one clip into two at `at` (a time in the audio file). Both parts keep using the same file. */
  const applyLook = (t: Template) => {
    player.stop();
    void commit((p) => applyTemplate(p, t, uid), `Template “${t.name}”`, {
      immediate: true,
    });
  };

  const rampClip = (clip: Clip, ramp: Ramp) => {
    player.stop();
    void commit(
      (p) => {
        const i = p.clips.findIndex((c) => c.id === clip.id);
        if (i < 0 || !canRamp(p.clips[i])) return p;
        const next = [...p.clips];
        next.splice(i, 1, ...rampParts(p.clips[i], ramp, uid));
        return { ...p, clips: next };
      },
      `Speed ramp “${clip.name}”`,
      { immediate: true },
    );
  };

  // Video files have no waveform when they are added; the tools that need one (Cut silences) ask for it here.
  const analyzeSound = async (
    fileId: string,
  ): Promise<Uint8Array | undefined> => {
    const have = peaks[fileId];
    if (have && have.length > 0) return have;
    try {
      const mod =
        process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
          ? await import("@/lib/video/levels")
          : null;
      if (!mod) return undefined;
      const levels = await mod.fileLevels(await getAudioBlob(fileId));
      if (levels.length > 0) {
        await savePeaks(fileId, levels);
        setPeak(fileId, levels);
      }
      return levels;
    } catch {
      return undefined;
    }
  };

  const cutSilences = (clip: Clip, plan: SilencePlan) => {
    player.stop();
    if (plan.keep.length === 0) return;
    void commit(
      (p) => {
        const i = p.clips.findIndex((c) => c.id === clip.id);
        if (i < 0) return p;
        const next = [...p.clips];
        next.splice(i, 1, ...silenceParts(p.clips[i], plan.keep, uid));
        return { ...p, clips: next };
      },
      `Cut silences in “${clip.name}”`,
      { immediate: true },
    );
  };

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

  /**
   * Makes a new file for something on the timeline (a freeze frame, a backwards copy) and puts it in the project.
   * `run` makes and saves the file and gives back the change to make. Nothing changes if any step fails.
   */
  const makeFile = async (
    name: string,
    title: string,
    run: (
      gen: typeof import("@/lib/video/generate"),
      vid: typeof import("@/lib/video/import"),
      projectId: string,
    ) => Promise<(p: Project) => Project>,
    label: string,
  ) => {
    const current = getLatest();
    if (!current || busy.current) return;
    busy.current = true;
    player.stop();
    setImporting({ index: 1, total: 1, name, title });
    try {
      const mods =
        process.env.NEXT_PUBLIC_ENABLE_VIDEO === "true" // written out in full so the build can drop this when off
          ? await Promise.all([
              import("@/lib/video/generate"),
              import("@/lib/video/import"),
            ])
          : null;
      if (!mods) return;
      const [gen, vid] = mods;
      const place = await run(gen, vid, current.id);
      await commit(place, label, { immediate: true });
      void requestPersistence();
    } catch (err) {
      if (err instanceof ImportError && err.code === "no_space")
        setLowSpace(true);
      else
        message.error(
          err instanceof Error && err.name !== "AbortError"
            ? err.message
            : "Couldn't do that. Please try again.",
        );
    } finally {
      setImporting(null);
      busy.current = false;
    }
  };

  /** A new video from `make`, saved like an added one, then put in the project with `place`. */
  const makeClip = (
    name: string,
    title: string,
    make: (gen: typeof import("@/lib/video/generate")) => Promise<File>,
    place: (p: Project, res: Clip) => Project,
    label: string,
  ) =>
    makeFile(
      name,
      title,
      async (gen, vid, projectId) => {
        const res = await vid.importVideoFile(await make(gen), projectId, {
          limits: currentVideoLimits(),
          currentTotalSeconds: 0,
        });
        return (p) => place(p, res.clip);
      },
      label,
    );

  /** Holds the picture at `at` (seconds into the file) still for a few seconds, between the two halves of the clip. */
  const freezeClipAt = (clip: Clip, at: number) =>
    void makeClip(
      clip.name,
      "Making the freeze frame…",
      (gen) =>
        gen.freezeFrameFile({
          fileId: clip.fileId,
          time: at,
          seconds: FREEZE_SECONDS,
        }),
      (p, made) => {
        const i = p.clips.findIndex((c) => c.id === clip.id);
        if (i < 0) return p;
        const cur = p.clips[i];
        const hold: Clip = {
          ...made,
          name: `${cur.name} (freeze)`,
          rotate: cur.rotate,
          flip: cur.flip,
          fill: cur.fill,
          crop: cur.crop,
          filter: cur.filter,
          adjust: cur.adjust,
        };
        const next = [...p.clips];
        if (at <= cur.start + 0.05) next.splice(i, 0, hold);
        else if (at >= cur.end - 0.05) next.splice(i + 1, 0, hold);
        else
          next.splice(
            i,
            1,
            { ...cur, end: at, fadeOut: 0, transition: undefined },
            hold,
            { ...cur, id: uid(), start: at, fadeIn: 0 },
          );
        return { ...p, clips: next };
      },
      `Froze a frame of “${clip.name}”`,
    );

  /** Replaces the clip with a copy that plays backwards. */
  const reverseClip = (clip: Clip) =>
    void makeClip(
      clip.name,
      "Reversing the clip…",
      (gen) =>
        gen.reverseVideoFile({
          fileId: clip.fileId,
          start: clip.start,
          end: clip.end,
        }),
      (p, made) => ({
        ...p,
        clips: p.clips.map((c) =>
          c.id === clip.id
            ? {
                ...c,
                fileId: made.fileId,
                sourceDuration: made.sourceDuration,
                start: 0,
                end: made.end,
                // What faded in now fades out, and the other way round.
                fadeIn: c.fadeOut,
                fadeOut: c.fadeIn,
                name: c.name.endsWith("(reversed)")
                  ? c.name.replace(/ \(reversed\)$/, "")
                  : `${c.name} (reversed)`,
              }
            : c,
        ),
      }),
      `Reversed “${clip.name}”`,
    );

  /**
   * Holds the picture at `at` (seconds into the file) of a video on top: the video is cut there, and the picture
   * goes between the two halves as a picture on top, so its length can be changed.
   */
  /**
   * Takes the background away from a picture on top, leaving the subject. The cut-out is saved as a new PNG and
   * the layer is pointed at it, so the picture it came from is untouched and Undo puts it back.
   */
  const cutOutPip = (pip: Pip) => {
    // Shown over that very layer in the preview, so it is clear at once that the tap started something.
    setBusyPip({ id: pip.id, label: "Starting the cut-out tool…" });
    void makeFile(
      pip.name,
      "Cutting out the background…",
      async (gen, vid, projectId) => {
        const { cutOutBackground } = await import("@/lib/video/cutout");
        const source = await getAudioBlob(pip.fileId);
        const cut = await cutOutBackground(source, (title) => {
          setImporting({ index: 1, total: 1, name: pip.name, title });
          // Only the first clause goes over the layer; the sizes stay in the banner, where there is room.
          setBusyPip({ id: pip.id, label: `${title.split("…")[0]}…` });
        });
        setBusyPip({ id: pip.id, label: "Taking the background away…" });
        const img = await vid.importImageFile(
          new File([cut], `${pip.name}.png`, { type: "image/png" }),
          projectId,
        );
        return (p) => ({
          ...p,
          pips: p.pips?.map((x) =>
            x.id === pip.id
              ? { ...x, fileId: img.meta.id, name: `${x.name} (cut out)` }
              : x,
          ),
        });
      },
      `Cut out “${pip.name}”`,
    ).finally(() => setBusyPip(null));
  };

  const freezePipAt = (pip: Pip, at: number) =>
    void makeFile(
      pip.name,
      "Making the freeze frame…",
      async (gen, vid, projectId) => {
        const img = await vid.importImageFile(
          await gen.freezeFrameImage({ fileId: pip.fileId, time: at }),
          projectId,
        );
        return (p) => {
          const cur = p.pips?.find((x) => x.id === pip.id);
          if (!p.pips || !cur) return p;
          const first = at <= cur.start + 0.05;
          const last = !first && at >= cur.end - 0.05;
          // Where in the video the cut falls.
          const cut = first
            ? cur.at
            : last
              ? cur.at + clipLength(cur)
              : cur.at + (at - cur.start) / clipSpeed(cur);
          // It looks the same as the video it was taken from, and has no sound, speed or movement of its own.
          const hold: Pip = {
            ...cur,
            id: uid(),
            fileId: img.meta.id,
            name: `${cur.name} (freeze)`,
            kind: "image",
            sourceDuration: IMAGE_PIP_MAX_SECONDS,
            start: 0,
            end: FREEZE_SECONDS,
            at: cut,
            volume: 0,
            speed: undefined,
            // The way in or out goes to the picture when it is the first or last thing seen.
            fadeIn: first ? cur.fadeIn : undefined,
            animIn: first ? cur.animIn : undefined,
            fadeOut: last ? cur.fadeOut : undefined,
            animOut: last ? cur.animOut : undefined,
          };
          const noIn = { fadeIn: undefined, animIn: undefined };
          const noOut = { fadeOut: undefined, animOut: undefined };
          const pieces = first
            ? [hold, { ...cur, ...noIn, at: cut + FREEZE_SECONDS }]
            : last
              ? [{ ...cur, ...noOut }, hold]
              : [
                  { ...cur, ...noOut, end: at },
                  hold,
                  {
                    ...cur,
                    ...noIn,
                    id: uid(),
                    start: at,
                    at: cut + FREEZE_SECONDS,
                  },
                ];
          return {
            ...p,
            pips: p.pips.flatMap((x) => (x.id === cur.id ? pieces : [x])),
          };
        };
      },
      `Froze a frame of “${pip.name}”`,
    );

  /** Replaces a video on top with a copy that plays backwards. */
  const reversePip = (pip: Pip) =>
    void makeClip(
      pip.name,
      "Reversing the video…",
      (gen) =>
        gen.reverseVideoFile({
          fileId: pip.fileId,
          start: pip.start,
          end: pip.end,
        }),
      (p, made) => ({
        ...p,
        pips: p.pips?.map((x) =>
          x.id === pip.id
            ? {
                ...x,
                fileId: made.fileId,
                sourceDuration: made.sourceDuration,
                start: 0,
                end: made.end,
                // What came in now goes out, and the other way round.
                fadeIn: x.fadeOut,
                fadeOut: x.fadeIn,
                animIn: x.animOut,
                animOut: x.animIn,
                name: x.name.endsWith("(reversed)")
                  ? x.name.replace(/ \(reversed\)$/, "")
                  : `${x.name} (reversed)`,
              }
            : x,
        ),
      }),
      `Reversed “${pip.name}”`,
    );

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

  // Parts were saved one by one: there is no single file to hand back, so just ask whether it worked.
  const onPartsSaved = async (fileName: string) => {
    await update(
      (p) => ({ ...p, pendingFinish: { fileName, at: Date.now() } }),
      { immediate: true },
    );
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
      goHome();
    } catch {
      setFinishBusy(false);
      message.error("Couldn't remove the project. Please try again.");
    }
  };

  const deleteDamaged = async () => {
    if (!project) return;
    await deleteProject(project.id);
    stopSaving();
    goHome();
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

  const videoWs = isVideo && clips.length > 0;
  // Save: everything is saved by itself a moment after each change; this saves at once and says so.
  const saveNow = async () => {
    setSavingNow(true);
    try {
      if (await flush()) message.success({ content: "Saved", duration: 1.5 });
      else
        message.error(
          saveState === "full"
            ? "Couldn't save: this phone is out of space."
            : "Couldn't save. Please try again.",
        );
    } finally {
      setSavingNow(false);
    }
  };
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
      className={`flex flex-col ${videoWs ? "h-dvh overflow-hidden" : "min-h-dvh"}`}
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
            icon={savingNow ? <LoadingOutlined /> : <SaveOutlined />}
            onClick={() => void saveNow()}
            disabled={savingNow}
            aria-label="Save"
            title="Save"
            className="!h-10 !w-10 !shrink-0 !p-0 !text-heading"
            style={{
              boxShadow:
                "0 4px 12px color-mix(in srgb, var(--brand) 30%, transparent)",
            }}
          />
          {videoWs ? (
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={() => {
                player.stop();
                setExportOpen(true);
              }}
              disabled={damaged || !!importing}
              aria-label="Export"
              title="Export"
              className="!h-10 !w-10 !shrink-0 !p-0 !text-heading"
              style={{
                boxShadow:
                  "0 4px 12px color-mix(in srgb, var(--brand) 30%, transparent)",
              }}
            />
          ) : (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => fileInput.current?.click()}
              disabled={!!importing || editLocked}
              aria-label={isVideo ? "Add video or photo" : "Add audio"}
              className="!h-10 !w-10 !shrink-0 !p-0 !text-heading"
              style={{
                boxShadow:
                  "0 4px 12px color-mix(in srgb, var(--brand) 30%, transparent)",
              }}
            />
          )}
        </div>
      </header>

      <main
        className={`mx-auto flex w-full max-w-3xl flex-1 flex-col px-3 sm:px-6 ${
          videoWs
            ? "min-h-0 gap-2 pb-0 pt-2"
            : `gap-3 pt-3 ${clips.length === 0 ? "pb-5" : "pb-36"}`
        }`}
      >
        {damaged && (
          <Alert
            type="warning"
            showIcon
            title={`Some ${isVideo ? "videos" : "audio"} in this project ${isVideo ? "are" : "is"} missing`}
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
                {importing.title ??
                  `Adding ${importing.index} of ${importing.total}…`}
              </div>
              <div className="truncate text-muted">{importing.name}</div>
            </div>
          </div>
        )}

        {!videoWs &&
          (clips.length > 0 || history.undoLabel || history.redoLabel) && (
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
                      <span className="text-section-title font-bold">
                        {word}
                      </span>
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
            className={`mt-1 flex flex-1 cursor-pointer flex-col items-center justify-center gap-6 rounded-2xl border-2 border-dashed px-5 py-10 text-center text-fg ${
              dropActive ? "border-brand bg-brand/10" : "border-line bg-soft"
            }`}
          >
            {isVideo ? (
              // A small picture of the editor itself — a stage with a timeline under it — so it is plain at a
              // glance what this screen is for, before a single clip has been added.
              <span className="block w-full max-w-[18rem]">
                <span className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-canvas">
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-display-xs text-brand-contrast">
                      <VideoCameraOutlined />
                    </span>
                  </span>
                </span>
                <span className="mt-1.5 flex w-full gap-1">
                  <span className="h-6 flex-[3] rounded-md bg-fg/15" />
                  <span className="h-6 flex-[2] rounded-md bg-fg/15" />
                  <span className="h-6 flex-[4] rounded-md bg-fg/15" />
                </span>
                <span className="mt-1 flex w-full gap-1">
                  <span className="h-3 flex-[5] rounded bg-brand/25" />
                  <span className="h-3 flex-[3] rounded bg-fg/10" />
                </span>
              </span>
            ) : (
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-light text-empty-icon leading-3xl text-brand-contrast">
                <CustomerServiceOutlined />
              </span>
            )}
            <span className="flex flex-col items-center gap-1.5">
              <span className="text-empty-title leading-xl font-bold">
                {isVideo ? "Add videos or photos" : "Add your audio"}
              </span>
              <span className="max-w-xs text-message leading-sm text-muted">
                {isVideo
                  ? "Tap to choose videos and photos from your phone. Pick several at once, then trim, add text and music, and save them as one video."
                  : "Tap to choose songs, voice notes or ringtones. You can pick several at once, and videos too (we keep only the sound)."}
              </span>
            </span>
            {isVideo && (
              <span className="flex flex-wrap items-center justify-center gap-1.5">
                {[
                  "Trim & split",
                  "Text",
                  "Music",
                  "Keyframes",
                  "Effects",
                ].map((f) => (
                  <span
                    key={f}
                    className="rounded-full border border-line bg-surface px-2.5 py-1 text-badge font-semibold text-muted"
                  >
                    {f}
                  </span>
                ))}
              </span>
            )}
          </button>
        ) : videoWs && videoPlayer ? (
          <VideoWorkspace
            player={videoPlayer}
            clips={clips}
            thumbs={thumbs}
            aspect={aspect}
            following={active?.kind === "all"}
            locked={editLocked}
            undo={{
              onClick: doUndo,
              count: history.undoCount,
              label: history.undoLabel,
            }}
            redo={{
              onClick: doRedo,
              count: history.redoCount,
              label: history.redoLabel,
            }}
            onPlay={(from) =>
              startPlayback(
                clips.map((c, i) => ({
                  ...toItem(c),
                  ...edgesOf(clips, i, clipLength),
                })),
                { kind: "all" },
                from,
              )
            }
            onPause={() => player.stop()}
            onSplit={splitClipAt}
            onFreeze={freezeClipAt}
            onFreezePip={freezePipAt}
            onCutOutPip={cutOutPip}
            onReplace={askReplace}
            busyPip={busyPip}
            onRamp={rampClip}
            onSilences={cutSilences}
            onAnalyze={analyzeSound}
            onTemplate={applyLook}
            onReverse={reverseClip}
            onReversePip={reversePip}
            onTrim={trimClipEdges}
            onOpenSheet={(clip) => {
              player.stop();
              setRestoreSheet(null);
              setTrimId(clip.id);
            }}
            onDuplicate={duplicate}
            onRename={(clip) => setRenameClipId(clip.id)}
            onDelete={(clip) => void removeClips([clip.id], true)}
            onMove={moveClip}
            onEdit={editClip}
            overlays={project.overlays ?? EMPTY_OVERLAYS}
            onOverlays={editOverlays}
            tracks={project.audioTracks ?? EMPTY_TRACKS}
            peaks={peaks}
            onTracks={editTracks}
            ratio={project.ratio ?? "original"}
            onRatio={setRatio}
            background={project?.background}
            onBackground={setBackground}
            cover={project?.cover}
            coverBusy={coverBusy}
            onCover={useAsCover}
            onSavePicture={saveCoverPicture}
            onPickCover={coverFromPicture}
            onClearCover={clearCover}
            pips={project.pips ?? EMPTY_PIPS}
            onPips={editPips}
            onLayers={restackLayers}
            onAddPip={addPip}
            onAddTrack={addTrack}
            onAdd={() => fileInput.current?.click()}
          />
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
            {clips.length > 0 && (
              <AudioCoverRow
                cover={project?.cover}
                busy={coverBusy}
                disabled={editLocked}
                onPick={coverFromPicture}
                onClear={clearCover}
              />
            )}
            {clips.length > 1 && (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-surface py-1.5 pl-3 pr-1.5">
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-small font-semibold">
                    Smooth joins
                  </span>
                  <span className="block text-hint text-muted">
                    Blend the end of each clip into the next
                  </span>
                </span>
                <span
                  role="radiogroup"
                  aria-label="Smooth joins"
                  className="flex gap-1"
                >
                  {CROSSFADES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={crossfade === v}
                      onClick={() => setCrossfade(v)}
                      className={`h-8 min-w-9 cursor-pointer rounded-lg border px-2 text-button-sm font-semibold tabular-nums ${
                        crossfade === v
                          ? "border-brand bg-brand/15 text-brand-text"
                          : "border-line bg-surface text-fg"
                      }`}
                    >
                      {v === 0 ? "Off" : `${v}s`}
                    </button>
                  ))}
                </span>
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
                      filmstrip={
                        isVideo ? (thumbs[clip.fileId] ?? []) : undefined
                      }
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

      {!videoWs && clips.length > 0 && (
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
      )}

      <input
        ref={replaceInput}
        type="file"
        accept={`${VIDEO_ACCEPT_ATTR},${IMAGE_ACCEPT_ATTR}`}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          const target = replaceTarget.current;
          replaceTarget.current = null;
          if (file && target) void replaceMedia(target, file);
        }}
      />

      <input
        ref={fileInput}
        type="file"
        accept={
          isVideo ? `${VIDEO_ACCEPT_ATTR},${IMAGE_ACCEPT_ATTR}` : ACCEPT_ATTR
        }
        multiple
        hidden
        onChange={onPick}
      />

      <TrimSheet
        clip={trimClip}
        peaks={trimClip ? peaks[trimClip.fileId] : undefined}
        media={
          videoPlayer && trimClip
            ? {
                filmstrip: thumbs[trimClip.fileId] ?? [],
                stage: (
                  <VideoStage player={videoPlayer} aspect={aspect} maxVh={30} />
                ),
              }
            : undefined
        }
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
        media={
          videoPlayer && splitClip
            ? {
                filmstrip: thumbs[splitClip.fileId] ?? [],
                stage: (
                  <VideoStage player={videoPlayer} aspect={aspect} maxVh={30} />
                ),
              }
            : undefined
        }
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

      <ConfirmModal
        open={askCover}
        danger
        icon={<DeleteOutlined />}
        title="Remove the cover picture?"
        description="The project goes back to its automatic picture. This is not an undo step."
        confirmLabel="Remove"
        confirmIcon={<DeleteOutlined />}
        onConfirm={() => {
          setAskCover(false);
          doClearCover();
        }}
        onCancel={() => setAskCover(false)}
      />
      {isVideo ? (
        <VideoExportSheet
          open={exportOpen}
          project={project}
          onClose={() => setExportOpen(false)}
          onExported={onExported}
          onPartsSaved={onPartsSaved}
        />
      ) : (
        <ExportSheet
          open={exportOpen}
          project={project}
          onClose={() => setExportOpen(false)}
          onExported={onExported}
        />
      )}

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
