/**
 * A scratch file on this device's disk (the browser's private file area) for the video being made.
 * Writing the finished video there instead of holding it all in memory is what lets long videos finish
 * on a phone. Browsers without this area simply keep the video in memory, as before.
 */
const DIR = "video-export";

interface Writable {
  write(chunk: unknown): Promise<void>;
  close(): Promise<void>;
  abort(reason?: unknown): Promise<void>;
}
interface FileHandle {
  createWritable?: () => Promise<Writable>;
  getFile: () => Promise<File>;
}

async function folder(): Promise<{
  getDirectoryHandle: (
    n: string,
    o?: { create: boolean },
  ) => Promise<{
    getFileHandle: (n: string, o?: { create: boolean }) => Promise<FileHandle>;
    removeEntry: (n: string) => Promise<void>;
    entries?: () => AsyncIterable<[string, unknown]>;
  }>;
} | null> {
  try {
    if (!navigator.storage?.getDirectory) return null;
    return (await navigator.storage.getDirectory()) as unknown as Awaited<
      ReturnType<typeof folder>
    >;
  } catch {
    return null;
  }
}

/** Deletes videos left over from earlier exports (only those older than `olderThanMs`, so a download in progress is safe). */
export async function clearVideoTemp(olderThanMs = 0): Promise<void> {
  try {
    const root = await folder();
    if (!root) return;
    const dir = await root.getDirectoryHandle(DIR, { create: true });
    const names: string[] = [];
    for await (const [name] of (dir.entries?.() ?? []) as AsyncIterable<
      [string, unknown]
    >)
      names.push(name);
    const now = Date.now();
    for (const n of names) {
      const made = Number(n.match(/^video-(\d+)\.mp4$/)?.[1] ?? 0);
      if (now - made >= olderThanMs) await dir.removeEntry(n).catch(() => {});
    }
  } catch {
    /* nothing to clean */
  }
}

export interface TempOutput {
  /** For the video writer. */
  writable: WritableStream;
  /** The finished file (read from disk when needed, not copied into memory). */
  finish: () => Promise<Blob>;
  /** Throws the unfinished file away. */
  discard: () => Promise<void>;
}

/**
 * Opens an empty scratch file for the video, or null when this browser can't. Earlier scratch files are deleted
 * first, unless `keepEarlier` (the parts of one video are made one after another, and all must stay).
 */
export async function openVideoTemp(keepEarlier = false): Promise<TempOutput | null> {
  try {
    const root = await folder();
    if (!root) return null;
    if (!keepEarlier) await clearVideoTemp();
    const dir = await root.getDirectoryHandle(DIR, { create: true });
    const name = `video-${Date.now()}.mp4`;
    const handle = await dir.getFileHandle(name, { create: true });
    if (!handle.createWritable) return null;
    const writable = await handle.createWritable();
    return {
      writable: writable as unknown as WritableStream,
      finish: () => handle.getFile(),
      discard: async () => {
        await writable.abort().catch(() => {});
        await dir.removeEntry(name).catch(() => {});
      },
    };
  } catch {
    return null;
  }
}
