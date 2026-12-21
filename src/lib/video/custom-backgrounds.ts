"use client";

import { useSyncExternalStore } from "react";
import { customOf } from "@/lib/video/backdrop";

/*
 * The colour templates the user has built, kept on this device so they can be used again in any project. Only
 * a shortcut: each project keeps its own complete copy of the template it uses (see customId in backdrop.ts),
 * so deleting one here never changes a video that already uses it.
 */

const KEY = "kinistudio-custom-backgrounds";
/** The newest few; an older one falls off the end once there are more. */
const MAX = 12;

const listeners = new Set<() => void>();
let cache: string[] | null = null;
const EMPTY: string[] = [];

function read(): string[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw)
      ? raw.filter((v): v is string => typeof v === "string" && !!customOf(v))
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(list: string[]) {
  cache = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage full or switched off: the list still works until the page closes.
  }
  for (const fn of listeners) fn();
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** The saved templates, newest first. Empty on the server and until the page has loaded. */
export function useCustomBackgrounds(): string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Keeps a built template, moving it to the front if it is already saved. */
export function saveCustomBackground(id: string) {
  if (!customOf(id)) return;
  write([id, ...read().filter((v) => v !== id)].slice(0, MAX));
}

export function removeCustomBackground(id: string) {
  write(read().filter((v) => v !== id));
}
