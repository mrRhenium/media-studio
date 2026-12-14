"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPeaks } from "@/lib/storage/file-store";
import { runStartupCheck } from "@/lib/storage/maintenance";
import { getProject, saveProject } from "@/lib/storage/projects";
import { isQuotaError } from "@/lib/storage/space";
import type { Project } from "@/types";

export type LoadState = "loading" | "ready" | "missing" | "error";
export type SaveState = "saved" | "saving" | "error" | "full";

const SAVE_DELAY_MS = 500;

/**
 * Holds the open project and saves it automatically: shortly after each change, and straight away
 * when the app goes to the background or closes. Edits are stored as instructions (cut points,
 * order), never as new audio.
 */
export function useProjectDoc(id: string | null) {
  const [load, setLoad] = useState<LoadState>("loading");
  const [project, setProject] = useState<Project | null>(null);
  const [peaks, setPeaks] = useState<Record<string, Uint8Array>>({});
  const [saveState, setSaveState] = useState<SaveState>("saved");

  const latest = useRef<Project | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const dirty = useRef(false);
  const stopped = useRef(false);

  useEffect(() => {
    let cancelled = false;
    stopped.current = false;
    (async () => {
      if (!id) {
        setLoad("missing");
        return;
      }
      try {
        await runStartupCheck();
        const p = await getProject(id);
        if (cancelled) return;
        if (!p) {
          setLoad("missing");
          return;
        }
        const map: Record<string, Uint8Array> = {};
        await Promise.all(
          [
            ...new Set([
              ...p.clips.map((c) => c.fileId),
              ...(p.audioTracks ?? []).map((t) => t.fileId),
            ]),
          ].map(async (fid) => {
            const data = await getPeaks(fid).catch(() => undefined);
            if (data) map[fid] = data;
          }),
        );
        if (cancelled) return;
        latest.current = p;
        setProject(p);
        setPeaks(map);
        setLoad("ready");
      } catch {
        if (!cancelled) setLoad("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  /** Saves now. Resolves to true when everything is saved (false if saving failed, e.g. the phone is full). */
  const writeNow = useCallback((): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    chain.current = chain.current.then(async () => {
      const p = latest.current;
      if (!p || stopped.current || !dirty.current) return;
      dirty.current = false;
      setSaveState("saving");
      try {
        await saveProject(p);
        if (!dirty.current) setSaveState("saved");
      } catch (err) {
        dirty.current = true;
        setSaveState(isQuotaError(err) ? "full" : "error");
      }
    });
    return chain.current.then(() => !dirty.current);
  }, []);

  /** Applies a change. It is saved after a short pause, or at once with `immediate`. */
  const update = useCallback(
    (
      fn: (p: Project) => Project,
      opts: { immediate?: boolean } = {},
    ): Promise<void> => {
      const current = latest.current;
      if (!current || stopped.current) return Promise.resolve();
      const next = fn(current);
      latest.current = next;
      dirty.current = true;
      setProject(next);
      setSaveState("saving");
      if (opts.immediate) return writeNow().then(() => undefined);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void writeNow(), SAVE_DELAY_MS);
      return Promise.resolve();
    },
    [writeNow],
  );

  const getLatest = useCallback(() => latest.current, []);

  /** Stops all further saving (used right after the project is deleted). */
  const stop = useCallback(() => {
    stopped.current = true;
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const setPeak = useCallback((fileId: string, data: Uint8Array) => {
    setPeaks((prev) => ({ ...prev, [fileId]: data }));
  }, []);

  // Save immediately when the app goes to the background or closes.
  useEffect(() => {
    const flush = () => void writeNow();
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush); // fires first on a refresh, so the save gets the most time
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      flush();
    };
  }, [writeNow]);

  return {
    load,
    project,
    peaks,
    saveState,
    update,
    flush: writeNow,
    getLatest,
    stop,
    setPeak,
  };
}
