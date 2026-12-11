import { STORES, req, withTx } from "@/lib/storage/db";
import {
  deleteBlobEntries,
  listAllBlobEntries,
  listFileMetas,
  listPeakIds,
  removeFiles,
  removePeaksOnly,
} from "@/lib/storage/file-store";
import { purgeExpired } from "@/lib/storage/bin";
import { clearVideoTemp } from "@/lib/video/temp";
import type { Project } from "@/types";

const FRESH_MS = 10 * 60_000; // anything newer than this might belong to a tab that is mid-save

let ran: Promise<void> | null = null;

/**
 * Runs once per page load, before the app shows anything:
 *  1. finishes deleting projects that were interrupted,
 *  2. removes audio nobody refers to (leftovers of a crash),
 *  3. flags projects whose audio went missing, so they show as "damaged" instead of crashing.
 */
export function runStartupCheck(): Promise<void> {
  if (!ran) {
    ran = check().catch((err) => {
      console.warn("[KiNiStudio] start-up check failed", err);
    });
  }
  return ran;
}

async function check(): Promise<void> {
  const projects = await withTx([STORES.projects], "readonly", (tx) =>
    req<Project[]>(tx.objectStore(STORES.projects).getAll()),
  );
  const metas = await listFileMetas();
  const now = Date.now();

  // 1. interrupted deletes
  const deleting = projects.filter((p) => p.status === "deleting");
  if (deleting.length > 0) {
    const ids = new Set(deleting.map((p) => p.id));
    await removeFiles(
      metas.filter((m) => ids.has(m.projectId)).map((m) => m.id),
    );
    await withTx([STORES.projects], "readwrite", async (tx) => {
      for (const p of deleting)
        await req(tx.objectStore(STORES.projects).delete(p.id));
    });
  }
  const live = projects.filter((p) => p.status !== "deleting");

  // 2. leftovers
  const referenced = new Set(
    live.flatMap((p) => [
      ...p.clips.map((c) => c.fileId),
      ...(p.audioTracks ?? []).map((t) => t.fileId),
      ...(p.pips ?? []).map((t) => t.fileId),
    ]),
  );
  const remainingMetas = (await listFileMetas()).filter(
    (m) => !deleting.some((p) => p.id === m.projectId),
  );
  await removeFiles(
    remainingMetas
      .filter((m) => !referenced.has(m.id) && now - m.createdAt > FRESH_MS)
      .map((m) => m.id),
  );

  const finalMetas = await listFileMetas();
  const metaIds = new Set(finalMetas.map((m) => m.id));
  const blobs = await listAllBlobEntries();
  await deleteBlobEntries(
    blobs.filter((b) => !metaIds.has(b.id) && now - b.at > FRESH_MS),
  );
  await removePeaksOnly((await listPeakIds()).filter((id) => !metaIds.has(id)));

  // 3. damaged projects
  const blobIds = new Set((await listAllBlobEntries()).map((b) => b.id));
  const changed = live.filter((p) => {
    const damaged = [...p.clips, ...(p.audioTracks ?? []), ...(p.pips ?? [])].some(
      (c) => !metaIds.has(c.fileId) || !blobIds.has(c.fileId),
    );
    if (damaged === !!p.damaged) return false;
    p.damaged = damaged;
    return true;
  });
  if (changed.length > 0) {
    await withTx([STORES.projects], "readwrite", async (tx) => {
      for (const p of changed)
        await req(tx.objectStore(STORES.projects).put(p));
    });
  }

  // 4. the Recycle Bin: remove what has been there for 7 days
  await purgeExpired();

  // 5. video files left on disk by earlier downloads
  await clearVideoTemp(60 * 60_000);
}
