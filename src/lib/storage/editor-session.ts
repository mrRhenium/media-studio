import type { AudioTrack, Clip, Overlay, Pip, VideoRatio } from "@/types";

/**
 * What the editor remembers across a page refresh, per project and per browser tab (sessionStorage):
 *  - the Trim / Split sheet that was open, with the values the user had not applied yet
 *  - how the project looked when the visit began, so the Back button's Save / Discard still works
 *
 * The project itself is saved by useProjectDoc. This only covers what lives in the screen. The record
 * is deleted when the editor is left normally, so it is only ever used after a real refresh.
 */
export interface SessionTrimEdit {
  start: number;
  end: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  gain?: number;
  clean?: boolean;
}

export type SessionSheet =
  | { kind: "trim"; clipId: string; edit: SessionTrimEdit }
  | { kind: "split"; clipId: string; at: number };

export interface EditorSession {
  initial?: {
    name: string;
    clips: Clip[];
    overlays?: Overlay[];
    audioTracks?: AudioTrack[];
    pips?: Pip[];
    ratio?: VideoRatio;
    isNew: boolean;
  };
  sheet?: SessionSheet | null;
  savedAt: number;
}

const key = (id: string) => `media-studio:editor:${id}`;
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
const now = () => Date.now();

export function readSession(id: string): EditorSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key(id));
    if (!raw) return null;
    const s = JSON.parse(raw) as EditorSession;
    return now() - s.savedAt > MAX_AGE_MS ? null : s;
  } catch {
    return null;
  }
}

/** Updates only the given parts of the record. Failing to store it is fine: the refresh then just starts clean. */
export function patchSession(
  id: string,
  patch: Partial<Omit<EditorSession, "savedAt">>,
) {
  try {
    const next: EditorSession = {
      ...(readSession(id) ?? { savedAt: 0 }),
      ...patch,
      savedAt: now(),
    };
    window.sessionStorage.setItem(key(id), JSON.stringify(next));
  } catch {
    /* storage full or blocked */
  }
}

export function clearSession(id: string) {
  try {
    window.sessionStorage.removeItem(key(id));
  } catch {
    /* ignore */
  }
}
