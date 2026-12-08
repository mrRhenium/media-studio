/** Minimal promise wrapper around IndexedDB. Everything MediaStudio stores lives in this one database. */

/** Kept as "clipmix" (the app's first name) so projects saved before the rename still open. */
const DB_NAME = "clipmix";
const DB_VERSION = 2;

export const STORES = {
  /** Project settings: clip order, cut points, volumes. Small. */
  projects: "projects",
  /** One small record per stored audio file (name, size, duration, where the bytes live). */
  files: "files",
  /** The original audio bytes (only used when a file's `storage` is "idb"). */
  blobs: "blobs",
  /** Waveform summary per file, so waveforms draw without decoding. */
  peaks: "peaks",
  /** Groups the user makes to organise projects (added in database version 2). */
  categories: "categories",
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const open = indexedDB.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(STORES.projects))
        db.createObjectStore(STORES.projects, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.files)) {
        db.createObjectStore(STORES.files, { keyPath: "id" }).createIndex(
          "projectId",
          "projectId",
        );
      }
      if (!db.objectStoreNames.contains(STORES.blobs))
        db.createObjectStore(STORES.blobs, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.peaks))
        db.createObjectStore(STORES.peaks, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORES.categories))
        db.createObjectStore(STORES.categories, { keyPath: "id" });
    };
    open.onsuccess = () => {
      const db = open.result;
      // If another tab upgrades the database later, step aside instead of blocking it.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    open.onerror = () =>
      reject(open.error ?? new Error("Could not open the database."));
    open.onblocked = () =>
      reject(
        new Error(
          "The database is busy. Close other MediaStudio tabs and try again.",
        ),
      );
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

export function req<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Runs `fn` inside one transaction and resolves once it has fully committed.
 * Inside `fn`, only await IndexedDB requests (via `req`), or the transaction closes early.
 * If `fn` throws, nothing in the transaction is saved.
 */
export async function withTx<T>(
  names: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(names, mode);
    let result: T;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () =>
      reject(
        tx.error ?? new DOMException("The save was cancelled.", "AbortError"),
      );
    fn(tx)
      .then((value) => {
        result = value;
      })
      .catch((err) => {
        reject(err);
        try {
          tx.abort();
        } catch {
          /* already finished */
        }
      });
  });
}
