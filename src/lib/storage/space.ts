import { SPACE_MARGIN_BYTES } from "@/constants/limits";

export interface StorageEstimate {
  usage: number;
  quota: number;
  free: number;
}

export async function storageEstimate(): Promise<StorageEstimate | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    if (!quota) return null;
    return { usage, quota, free: Math.max(0, quota - usage) };
  } catch {
    return null;
  }
}

/**
 * True when there is room for `bytes` plus a safety margin. If the browser can't tell us,
 * we assume yes; a failed write is still caught and handled (see isQuotaError).
 */
export async function hasRoomFor(bytes: number): Promise<boolean> {
  const est = await storageEstimate();
  if (!est) return true;
  return est.free >= bytes + SPACE_MARGIN_BYTES + bytes * 0.1;
}

/** The browser's "out of space" error, in all the forms different browsers use. */
export function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22 ||
    /quota|not enough space|disk full/i.test(e.message ?? "")
  );
}

let persistAsked = false;

/** Asks the browser not to clear our data when the phone is low on space. Asked once per session. */
export async function requestPersistence(): Promise<void> {
  if (persistAsked) return;
  persistAsked = true;
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted()))
      await navigator.storage.persist();
  } catch {
    /* the browser decides; nothing to do */
  }
}

/**
 * Private / incognito windows forget everything when closed. There is no direct test, so this
 * checks for tiny storage quotas, which is how those windows usually show up.
 */
export async function looksLikePrivateMode(): Promise<boolean> {
  const est = await storageEstimate();
  return est !== null && est.quota < 120 * 1024 * 1024;
}
