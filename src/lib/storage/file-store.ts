import { STORES, req, withTx } from "@/lib/storage/db";
import type { FileMeta, StorageKind } from "@/types";

/**
 * All audio storage goes through this file. The rest of the app never touches IndexedDB for audio
 * directly, and every file carries a `storage` marker. To add OPFS later, implement `BlobStore`
 * for it, register it in `blobStores`, and switch `DEFAULT_STORAGE`. Existing files keep reading
 * from where they are.
 */

export interface BlobEntry {
  id: string;
  /** When the bytes were written (ms), used to tell fresh writes from abandoned ones. */
  at: number;
}

export interface BlobStore {
  put(id: string, blob: Blob): Promise<void>;
  get(id: string): Promise<Blob | undefined>;
  delete(ids: string[]): Promise<void>;
  list(): Promise<BlobEntry[]>;
}

const idbBlobStore: BlobStore = {
  async put(id, blob) {
    await withTx([STORES.blobs], "readwrite", async (tx) => {
      await req(tx.objectStore(STORES.blobs).put({ id, blob, at: Date.now() }));
    });
  },
  async get(id) {
    const row = await withTx([STORES.blobs], "readonly", (tx) =>
      req<{ blob: Blob } | undefined>(tx.objectStore(STORES.blobs).get(id)),
    );
    return row?.blob;
  },
  async delete(ids) {
    if (ids.length === 0) return;
    await withTx([STORES.blobs], "readwrite", async (tx) => {
      const store = tx.objectStore(STORES.blobs);
      for (const id of ids) await req(store.delete(id));
    });
  },
  async list() {
    // Only the small id/time fields are used, but IndexedDB hands back whole rows; blobs are
    // lazy handles, so this does not read the audio itself.
    const rows = await withTx([STORES.blobs], "readonly", (tx) =>
      req<Array<{ id: string; at: number }>>(
        tx.objectStore(STORES.blobs).getAll(),
      ),
    );
    return rows.map((r) => ({ id: r.id, at: r.at ?? 0 }));
  },
};

export const blobStores: Partial<Record<StorageKind, BlobStore>> = {
  idb: idbBlobStore,
};
export const DEFAULT_STORAGE: StorageKind = "idb";

function storeFor(kind: StorageKind): BlobStore {
  const store = blobStores[kind];
  if (!store)
    throw new Error(`Storage "${kind}" is not available in this version.`);
  return store;
}

/**
 * Saves one audio file: bytes first, then its record and waveform together.
 * If the second step fails the bytes are removed again, so nothing half-saved is left behind.
 */
export async function saveAudioFile(
  meta: Omit<FileMeta, "storage" | "createdAt">,
  blob: Blob,
  peaks: Uint8Array,
): Promise<FileMeta> {
  const full: FileMeta = {
    ...meta,
    storage: DEFAULT_STORAGE,
    createdAt: Date.now(),
  };
  const store = storeFor(full.storage);
  await store.put(full.id, blob);
  try {
    await withTx([STORES.files, STORES.peaks], "readwrite", async (tx) => {
      await req(tx.objectStore(STORES.files).put(full));
      await req(tx.objectStore(STORES.peaks).put({ id: full.id, data: peaks }));
    });
  } catch (err) {
    await store.delete([full.id]).catch(() => {});
    throw err;
  }
  return full;
}

export async function getFileMeta(
  fileId: string,
): Promise<FileMeta | undefined> {
  return withTx([STORES.files], "readonly", (tx) =>
    req<FileMeta | undefined>(tx.objectStore(STORES.files).get(fileId)),
  );
}

export async function listFileMetas(): Promise<FileMeta[]> {
  return withTx([STORES.files], "readonly", (tx) =>
    req<FileMeta[]>(tx.objectStore(STORES.files).getAll()),
  );
}

export async function getAudioBlob(fileId: string): Promise<Blob> {
  const meta = await getFileMeta(fileId);
  if (!meta) throw new Error("This audio file is missing.");
  const blob = await storeFor(meta.storage).get(fileId);
  if (!blob) throw new Error("This audio file is missing.");
  return blob;
}

export async function getPeaks(
  fileId: string,
): Promise<Uint8Array | undefined> {
  const row = await withTx([STORES.peaks], "readonly", (tx) =>
    req<{ data: Uint8Array } | undefined>(
      tx.objectStore(STORES.peaks).get(fileId),
    ),
  );
  return row?.data;
}

/** Stores a waveform made later (video files are saved without one). */
export async function savePeaks(fileId: string, data: Uint8Array): Promise<void> {
  await withTx([STORES.peaks], "readwrite", async (tx) => {
    await req(tx.objectStore(STORES.peaks).put({ id: fileId, data }));
  });
}

/** Removes files completely: bytes, record and waveform. */
export async function removeFiles(fileIds: string[]): Promise<void> {
  if (fileIds.length === 0) return;
  const metas = (
    await Promise.all(fileIds.map((id) => getFileMeta(id)))
  ).filter((m): m is FileMeta => !!m);
  const byStorage = new Map<StorageKind, string[]>();
  for (const m of metas)
    byStorage.set(m.storage, [...(byStorage.get(m.storage) ?? []), m.id]);
  for (const [kind, ids] of byStorage) await storeFor(kind).delete(ids);

  await withTx([STORES.files, STORES.peaks], "readwrite", async (tx) => {
    for (const id of fileIds) {
      await req(tx.objectStore(STORES.files).delete(id));
      await req(tx.objectStore(STORES.peaks).delete(id));
    }
  });
}

/** Ids that have a peaks record. */
export async function listPeakIds(): Promise<string[]> {
  return withTx([STORES.peaks], "readonly", async (tx) =>
    (await req(tx.objectStore(STORES.peaks).getAllKeys())).map(String),
  );
}

export async function removePeaksOnly(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await withTx([STORES.peaks], "readwrite", async (tx) => {
    for (const id of ids) await req(tx.objectStore(STORES.peaks).delete(id));
  });
}

/** Bytes written for files not (yet) described by a record. Used by the start-up check. */
export async function listAllBlobEntries(): Promise<
  Array<BlobEntry & { storage: StorageKind }>
> {
  const out: Array<BlobEntry & { storage: StorageKind }> = [];
  for (const [kind, store] of Object.entries(blobStores) as Array<
    [StorageKind, BlobStore]
  >) {
    for (const entry of await store.list())
      out.push({ ...entry, storage: kind });
  }
  return out;
}

export async function deleteBlobEntries(
  entries: Array<{ id: string; storage: StorageKind }>,
): Promise<void> {
  const byStorage = new Map<StorageKind, string[]>();
  for (const e of entries)
    byStorage.set(e.storage, [...(byStorage.get(e.storage) ?? []), e.id]);
  for (const [kind, ids] of byStorage) await storeFor(kind).delete(ids);
}
