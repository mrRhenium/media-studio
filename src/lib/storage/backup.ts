import { STORES, req, withTx } from "@/lib/storage/db";
import {
  getAudioBlob,
  getFileMeta,
  getPeaks,
  saveAudioFile,
  removeFiles,
} from "@/lib/storage/file-store";
import { createCategory, listCategories } from "@/lib/storage/categories";
import { getProject, listProjects } from "@/lib/storage/projects";
import { hasRoomFor } from "@/lib/storage/space";
import { safeFileName, uid } from "@/lib/utils/format";
import type { FileMeta, Project } from "@/types";

/**
 * A backup is one file with one or more projects and every file they use (so it also works after the app's data is
 * cleared, or on another phone). Layout: MAGIC, a 4-byte length, a JSON description, then the pieces of media one
 * after the other (the JSON says how long each one is). Nothing is read into memory while it is written: the browser
 * stitches the stored files together when the file is saved.
 *
 * Version 1 files hold one project; version 2 holds a list, each with the name of its category. Both are read.
 */
const MAGIC_V1 = "KINISTUDIO-BACKUP-1\n";
const MAGIC = "KINISTUDIO-BACKUP-2\n";
export const BACKUP_EXT = "kinistudio";

interface BackupFile {
  meta: Omit<FileMeta, "thumbs">;
  /** The waveform, as base64. */
  peaks: string;
  /** Which media pieces hold the file, and its small preview pictures. */
  blob: number;
  thumbs: number[];
}

/** One project in a backup. */
interface BackupEntry {
  /** The project without its cover picture. */
  project: Omit<Project, "cover">;
  /** Which media piece is the cover (missing = none). */
  cover?: number;
  files: BackupFile[];
  /** The name of its category (missing = none), so restoring can put it back in one of that name. */
  category?: string;
}

type Pieces = Array<{ type: string; size: number }>;

interface BackupHeadV1 extends BackupEntry {
  app: "KiNiStudio";
  version: 1;
  pieces: Pieces;
}

interface BackupHead {
  app: "KiNiStudio";
  version: 2;
  projects: BackupEntry[];
  /** Type and byte length of each media piece, in order. */
  pieces: Pieces;
}

const toBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (text: string) => {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};

/** Every stored file a project uses. */
function fileIdsOf(p: Project): string[] {
  return [
    ...new Set([
      ...p.clips.map((c) => c.fileId),
      ...(p.audioTracks ?? []).map((t) => t.fileId),
      ...(p.pips ?? []).map((x) => x.fileId),
    ]),
  ];
}

/** Packs projects and their media into one file. A project that can't be backed up (a file is missing) is left
 * out and named in `skipped`; when none can be, it fails. */
export async function backupProjects(
  ids: string[],
): Promise<{ blob: Blob; count: number; skipped: string[] }> {
  const pieces: Pieces = [];
  const media: Blob[] = [];
  const add = (b: Blob) => {
    pieces.push({ type: b.type, size: b.size });
    media.push(b);
    return pieces.length - 1;
  };
  const categories = new Map(
    (await listCategories()).map((c) => [c.id, c.name]),
  );
  const entries: BackupEntry[] = [];
  const skipped: string[] = [];
  let lastError: Error | null = null;
  for (const id of ids) {
    const project = await getProject(id);
    if (!project) continue;
    // The pieces this project adds are taken back if one of its files turns out to be missing.
    const mark = pieces.length;
    try {
      if (project.damaged)
        throw new Error(
          "A file of this project is missing, so it can't be backed up.",
        );
      const files: BackupFile[] = [];
      for (const fileId of fileIdsOf(project)) {
        const meta = await getFileMeta(fileId);
        if (!meta)
          throw new Error(
            "A file of this project is missing, so it can't be backed up.",
          );
        const { thumbs = [], ...rest } = meta;
        files.push({
          meta: rest,
          peaks: toBase64((await getPeaks(fileId)) ?? new Uint8Array()),
          blob: add(await getAudioBlob(fileId)),
          thumbs: thumbs.map(add),
        });
      }
      const { cover, ...rest } = project;
      entries.push({
        project: rest,
        cover: cover ? add(cover) : undefined,
        files,
        category: project.categoryId
          ? categories.get(project.categoryId)
          : undefined,
      });
    } catch (err) {
      pieces.length = mark;
      media.length = mark;
      skipped.push(project.name);
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  if (entries.length === 0)
    throw lastError ?? new Error("These projects no longer exist.");
  const head: BackupHead = {
    app: "KiNiStudio",
    version: 2,
    projects: entries,
    pieces,
  };
  const json = new TextEncoder().encode(JSON.stringify(head));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, json.length);
  return {
    blob: new Blob([MAGIC, length, json, ...media], {
      type: "application/octet-stream",
    }),
    count: entries.length,
    skipped,
  };
}

/** Packs one project and its media into one file. */
export async function backupProject(id: string): Promise<Blob> {
  return (await backupProjects([id])).blob;
}

/** The file name for a backup: the project's name for one, the date and count for several. */
export function backupFileName(names: string[]): string {
  if (names.length === 1) return `${safeFileName(names[0])}.${BACKUP_EXT}`;
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `KiNiStudio backup ${day} (${names.length} projects).${BACKUP_EXT}`;
}

/** Reads a backup file's description, and how to get each piece of media out of it. */
async function readBackup(file: Blob) {
  const bad = () => new Error("This isn't a KiNiStudio backup file.");
  const magic = await file.slice(0, MAGIC.length).text();
  if (magic !== MAGIC && magic !== MAGIC_V1) throw bad();
  const lenBytes = await file
    .slice(MAGIC.length, MAGIC.length + 4)
    .arrayBuffer();
  if (lenBytes.byteLength < 4) throw bad();
  const jsonLen = new DataView(lenBytes).getUint32(0);
  let head: BackupHead | BackupHeadV1;
  try {
    const at = MAGIC.length + 4;
    head = JSON.parse(await file.slice(at, at + jsonLen).text());
  } catch {
    throw bad();
  }
  if (head?.app !== "KiNiStudio") throw bad();
  let entries: BackupEntry[];
  if (head.version === 1 && head.project) {
    const { project, cover, files } = head;
    entries = [{ project, cover, files }];
  } else if (head.version === 2 && Array.isArray(head.projects))
    entries = head.projects;
  else throw bad();

  // Where each media piece sits in the file.
  let offset = MAGIC.length + 4 + jsonLen;
  const at = head.pieces.map((p) => {
    const start = offset;
    offset += p.size;
    return start;
  });
  if (offset > file.size) throw new Error("This backup file is incomplete.");
  const piece = (i: number) =>
    file.slice(at[i], at[i] + head.pieces[i].size, head.pieces[i].type);
  return { entries, piece };
}

/** What a restore did: how many projects came back, which were already here, and which files failed and why. */
export interface RestoreResult {
  restored: Project[];
  /** Names of projects left out because they are already in the app (the same backup was restored before). */
  already: string[];
  failed: Array<{ file: string; message: string }>;
}

/**
 * Puts the projects of one or more backup files back as new projects (the originals are never touched), each in a
 * category of the name it had (made if there is none). A file that can't be read is skipped and the others go on.
 * `progress` tells which project is being restored, counting all files together.
 */
export async function restoreBackups(
  files: File[],
  progress?: (done: number, total: number) => void,
): Promise<RestoreResult> {
  const result: RestoreResult = { restored: [], already: [], failed: [] };
  const read: Array<{
    file: File;
    entries: BackupEntry[];
    piece: (i: number) => Blob;
  }> = [];
  for (const file of files) {
    try {
      read.push({ file, ...(await readBackup(file)) });
    } catch (err) {
      result.failed.push({
        file: file.name,
        message: err instanceof Error ? err.message : "It couldn't be read.",
      });
    }
  }
  if (read.length === 0) return result;
  const bytes = read.reduce((s, r) => s + r.file.size, 0);
  if (!(await hasRoomFor(bytes)))
    throw new Error(
      read.length === 1
        ? "There isn't enough free space on this device to restore it."
        : "There isn't enough free space on this device to restore these files. Try fewer at a time.",
    );

  const here = (await listProjects()).map((s) => s.project);
  const isHere = (p: BackupEntry["project"]) =>
    here.some(
      (h) =>
        (h.id === p.id && h.updatedAt === p.updatedAt) ||
        (h.restoredFrom?.id === p.id &&
          h.restoredFrom.updatedAt === p.updatedAt),
    );
  const total = read.reduce((s, r) => s + r.entries.length, 0);
  let done = 0;
  const categoryIds = new Map<string, string>();
  const categoryFor = async (name?: string) => {
    if (!name) return null;
    const key = name.toLowerCase();
    if (!categoryIds.has(key)) {
      const found = (await listCategories()).find(
        (c) => c.name.toLowerCase() === key,
      );
      categoryIds.set(key, found ? found.id : (await createCategory(name)).id);
    }
    return categoryIds.get(key) ?? null;
  };
  for (const r of read) {
    for (const entry of r.entries) {
      progress?.(done, total);
      done++;
      if (isHere(entry.project)) {
        result.already.push(entry.project.name);
        continue;
      }
      try {
        const categoryId = await categoryFor(entry.category).catch(() => null);
        const project = await restoreEntry(entry, r.piece, categoryId);
        result.restored.push(project);
        here.push(project);
      } catch (err) {
        result.failed.push({
          file: `${entry.project.name} (${r.file.name})`,
          message:
            err instanceof Error ? err.message : "It couldn't be restored.",
        });
      }
    }
  }
  progress?.(total, total);
  return result;
}

/** Puts one project of a backup back as a new project. */
async function restoreEntry(
  entry: BackupEntry,
  piece: (i: number) => Blob,
  categoryId: string | null,
): Promise<Project> {
  const projectId = uid();
  const ids = new Map<string, string>();
  const saved: string[] = [];
  try {
    for (const f of entry.files) {
      const newId = uid();
      ids.set(f.meta.id, newId);
      await saveAudioFile(
        {
          ...f.meta,
          id: newId,
          projectId,
          thumbs: f.thumbs.length ? f.thumbs.map(piece) : undefined,
        },
        piece(f.blob),
        fromBase64(f.peaks),
      );
      saved.push(newId);
    }
    const swap = (id: string) => ids.get(id) ?? id;
    const old = entry.project;
    const now = Date.now();
    const project: Project = {
      ...old,
      id: projectId,
      // Its own dates come back too, so the list (newest edit first) is in the same order as before.
      createdAt: old.createdAt ?? now,
      updatedAt: old.updatedAt ?? now,
      status: "draft",
      damaged: false,
      pendingFinish: null,
      categoryId,
      deletedAt: null,
      restoredFrom: { id: old.id, updatedAt: old.updatedAt },
      clips: old.clips.map((c) => ({ ...c, fileId: swap(c.fileId) })),
      audioTracks: old.audioTracks?.map((t) => ({
        ...t,
        fileId: swap(t.fileId),
      })),
      pips: old.pips?.map((x) => ({ ...x, fileId: swap(x.fileId) })),
      cover: entry.cover !== undefined ? piece(entry.cover) : undefined,
    };
    await withTx([STORES.projects], "readwrite", async (tx) => {
      await req(tx.objectStore(STORES.projects).put(project));
    });
    return project;
  } catch (err) {
    await removeFiles(saved).catch(() => {});
    throw err;
  }
}
