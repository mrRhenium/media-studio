"use client";

import { useCallback, useRef, useState } from "react";
import type { Clip, Overlay, Project } from "@/types";

/** How many steps can be undone. Each step is only a list of cut points, so this is cheap. */
const MAX_STEPS = 50;

/** The clip list as it was before an action, and a short description of that action. */
interface Step {
  clips: Clip[];
  /** Video projects: the text and stickers as they were. */
  overlays: Overlay[] | undefined;
  label: string;
}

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

  const track = useCallback((before: Clip[], after: Clip[]) => {
    const still = new Set(after.map((c) => c.fileId));
    for (const c of before)
      if (!still.has(c.fileId)) maybe.current.add(c.fileId);
  }, []);

  const sweep = useCallback(() => {
    if (maybe.current.size === 0) return;
    const needed = new Set((getLatest()?.clips ?? []).map((c) => c.fileId));
    for (const step of [...past.current, ...future.current])
      for (const c of step.clips) needed.add(c.fileId);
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
      if (after !== before || now?.overlays !== was.overlays) {
        track(before, after);
        if (opts.reset) {
          for (const step of [...past.current, ...future.current])
            track(step.clips, after);
          past.current = [];
          future.current = [];
        } else {
          past.current.push({ clips: before, overlays: was.overlays, label });
          if (past.current.length > MAX_STEPS) {
            // the oldest step falls out of reach; its files may now be free to delete
            const dropped = past.current.shift();
            if (dropped) track(dropped.clips, after);
          }
          // a new action ends the redo chain
          for (const step of future.current) track(step.clips, after);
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
        label: step.label,
      });
      track(current, step.clips);
      void update((p) => ({
        ...p,
        clips: step.clips,
        overlays: step.overlays,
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
