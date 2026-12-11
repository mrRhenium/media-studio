"use client";

import { useCallback, useRef, useState } from "react";
import type {
  AudioTrack,
  Clip,
  Overlay,
  Pip,
  Project,
  VideoRatio,
} from "@/types";

/** How many steps can be undone. Each step is only a list of cut points, so this is cheap. */
const MAX_STEPS = 50;

/** The clip list as it was before an action, and a short description of that action. */
interface Step {
  clips: Clip[];
  /** Video projects: the text and stickers as they were. */
  overlays: Overlay[] | undefined;
  /** Video projects: the music and voice-overs as they were. */
  tracks: AudioTrack[] | undefined;
  /** Video projects: the videos on top of the main one, as they were. */
  pips: Pip[] | undefined;
  /** Video projects: the shape of the video as it was. */
  ratio: VideoRatio | undefined;
  label: string;
}

/** Every stored file a clip list and a list of music tracks need. */
const filesOf = (
  clips: Clip[],
  tracks: AudioTrack[] | undefined,
  pips?: Pip[],
) => [
  ...clips.map((c) => c.fileId),
  ...(tracks ?? []).map((t) => t.fileId),
  ...(pips ?? []).map((t) => t.fileId),
];

interface Options {
  getLatest: () => Project | null;
  update: (
    fn: (p: Project) => Project,
    opts?: { immediate?: boolean },
  ) => Promise<void>;
  /** Called with audio files that no step in the history needs any more, so they can be deleted. */
  onDiscard: (fileIds: string[]) => void;
}

/**
 * Undo and redo for the clip list (adding, cutting, volume, fades, order, duplicate, remove).
 * The project name is not part of it, so typing a name never gets mixed up with clip edits.
 *
 * History lives in memory only. Audio of a removed clip is kept until it can no longer be brought
 * back, then handed to `onDiscard`. Anything left behind by a reload is cleaned by the start-up check.
 */
export function useClipHistory({ getLatest, update, onDiscard }: Options) {
  const past = useRef<Step[]>([]);
  const future = useRef<Step[]>([]);
  /** Files that have left the current clip list and may be deletable once history lets go. */
  const maybe = useRef(new Set<string>());
  const [labels, setLabels] = useState<{
    undo: string | null;
    redo: string | null;
    undoCount: number;
    redoCount: number;
  }>({ undo: null, redo: null, undoCount: 0, redoCount: 0 });

  const publish = useCallback(() => {
    setLabels({
      undo: past.current.at(-1)?.label ?? null,
      redo: future.current.at(-1)?.label ?? null,
      undoCount: past.current.length,
      redoCount: future.current.length,
    });
  }, []);

  const track = useCallback((before: string[], after: string[]) => {
    const still = new Set(after);
    for (const f of before) if (!still.has(f)) maybe.current.add(f);
  }, []);

  const sweep = useCallback(() => {
    if (maybe.current.size === 0) return;
    const now = getLatest();
    const needed = new Set(filesOf(now?.clips ?? [], now?.audioTracks, now?.pips));
    for (const step of [...past.current, ...future.current])
      for (const f of filesOf(step.clips, step.tracks, step.pips)) needed.add(f);
    const gone = [...maybe.current].filter((f) => !needed.has(f));
    if (gone.length === 0) return;
    for (const f of gone) maybe.current.delete(f);
    onDiscard(gone);
  }, [getLatest, onDiscard]);

  /**
   * Applies a project change and remembers it. With `reset` the change cannot be undone and the
   * history is cleared (used when repairing a damaged project).
   */
  const commit = useCallback(
    async (
      fn: (p: Project) => Project,
      label: string,
      opts: { immediate?: boolean; reset?: boolean } = {},
    ) => {
      const was = getLatest();
      const before = was?.clips;
      if (!was || !before) return;
      const saving = update(fn, { immediate: opts.immediate });
      const now = getLatest();
      const after = now?.clips ?? before;
      if (
        after !== before ||
        now?.overlays !== was.overlays ||
        now?.audioTracks !== was.audioTracks ||
        now?.pips !== was.pips ||
        now?.ratio !== was.ratio
      ) {
        const afterFiles = filesOf(after, now?.audioTracks, now?.pips);
        track(filesOf(before, was.audioTracks, was.pips), afterFiles);
        if (opts.reset) {
          for (const step of [...past.current, ...future.current])
            track(filesOf(step.clips, step.tracks, step.pips), afterFiles);
          past.current = [];
          future.current = [];
        } else {
          past.current.push({
            clips: before,
            overlays: was.overlays,
            tracks: was.audioTracks,
            pips: was.pips,
            ratio: was.ratio,
            label,
          });
          if (past.current.length > MAX_STEPS) {
            // the oldest step falls out of reach; its files may now be free to delete
            const dropped = past.current.shift();
            if (dropped)
              track(filesOf(dropped.clips, dropped.tracks, dropped.pips), afterFiles);
          }
          // a new action ends the redo chain
          for (const step of future.current)
            track(filesOf(step.clips, step.tracks, step.pips), afterFiles);
          future.current = [];
        }
        sweep();
        publish();
      }
      await saving;
    },
    [getLatest, update, track, sweep, publish],
  );

  const move = useCallback(
    (dir: "undo" | "redo"): string | null => {
      const from = dir === "undo" ? past : future;
      const to = dir === "undo" ? future : past;
      const now = getLatest();
      const current = now?.clips;
      if (!now || !current || from.current.length === 0) return null;
      const step = from.current.pop()!;
      to.current.push({
        clips: current,
        overlays: now.overlays,
        tracks: now.audioTracks,
        pips: now.pips,
        ratio: now.ratio,
        label: step.label,
      });
      track(
        filesOf(current, now.audioTracks, now.pips),
        filesOf(step.clips, step.tracks, step.pips),
      );
      void update((p) => ({
        ...p,
        clips: step.clips,
        overlays: step.overlays,
        audioTracks: step.tracks,
        pips: step.pips,
        ratio: step.ratio,
      }));
      publish();
      return step.label;
    },
    [getLatest, update, track, publish],
  );

  /** Returns what was undone, or null when there was nothing to undo. */
  const undo = useCallback(() => move("undo"), [move]);
  /** Returns what was redone, or null when there was nothing to redo. */
  const redo = useCallback(() => move("redo"), [move]);

  return {
    commit,
    undo,
    redo,
    undoLabel: labels.undo,
    redoLabel: labels.redo,
    /** How many steps can still be undone / redone. */
    undoCount: labels.undoCount,
    redoCount: labels.redoCount,
  };
}
