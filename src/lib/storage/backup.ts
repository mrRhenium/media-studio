import { STORES, req, withTx } from "@/lib/storage/db";
import {
  getAudioBlob,
  getFileMeta,
  getPeaks,
  saveAudioFile,
  removeFiles,
} from "@/lib/storage/file-store";
import { getProject } from "@/lib/storage/projects";
import { hasRoomFor } from "@/lib/storage/space";
import { uid } from "@/lib/utils/format";
import type { FileMeta, Project } from "@/types";

/**
 * A backup is one file with a project and every file it uses (so it also works after the app's data is cleared,
 * or on another phone). Layout: MAGIC, a 4-byte length, a JSON description, then the pieces of media one after the
 * other (the JSON says how long each one is). Nothing is read into memory while it is written: the browser
 * stitches the stored files together when the file is saved.
 */
const MAGIC = "KINISTUDIO-BACKUP-1\n";
export const BACKUP_EXT = "kinistudio";

interface BackupFile {
  meta: Omit<FileMeta, "thumbs">;
  /** The waveform, as base64. */
  peaks: string;
  /** Which media pieces hold the file, and its small preview pictures. */
  blob: number;
  thumbs: number[];
}

interface BackupHead {
  app: "KiNiStudio";
  version: 1;
  /** The project without its cover picture. */
  project: Omit<Project, "cover">;
  /** Which media piece is the cover (missing = none). */
  cover?: number;
  files: BackupFile[];
  /** Type and byte length of each media piece, in order. */
  pieces: Array<{ type: string; size: number }>;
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

/** Packs a project and its media into one file. */
export async function backupProject(id: string): Promise<Blob> {
  const project = await getProject(id);
  if (!project) throw new Error("This project no longer exists.");
  const pieces: BackupHead["pieces"] = [];
  const media: Blob[] = [];
  const add = (b: Blob) => {
    pieces.push({ type: b.type, size: b.size });
    media.push(b);
    return pieces.length - 1;
  };
  const files: BackupFile[] = [];
  for (const fileId of fileIdsOf(project)) {
    const meta = await getFileMeta(fileId);
    if (!meta) throw new Error("A file of this project is missing, so it can't be backed up.");
    const { thumbs = [], ...rest } = meta;
    files.push({
      meta: rest,
      peaks: toBase64((await getPeaks(fileId)) ?? new Uint8Array()),
      blob: add(await getAudioBlob(fileId)),
      thumbs: thumbs.map(add),
    });
  }
  const { cover, ...rest } = project;
  const head: BackupHead = {
    app: "KiNiStudio",
    version: 1,
    project: rest,
    cover: cover ? add(cover) : undefined,
    files,
    pieces,
  };
  const json = new TextEncoder().encode(JSON.stringify(head));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, json.length);
  return new Blob([MAGIC, length, json, ...media], {
    type: "application/octet-stream",
  });
}

/** Puts a backup back as a new project (the original is never touched). Returns the new project. */
export async function restoreBackup(file: Blob): Promise<Project> {
  const bad = () => new Error("This isn't a KiNiStudio backup file.");
  const magic = await file.slice(0, MAGIC.length).text();
  if (magic !== MAGIC) throw bad();
  const lenBytes = await file.slice(MAGIC.length, MAGIC.length + 4).arrayBuffer();
  const jsonLen = new DataView(lenBytes).getUint32(0);
  let head: BackupHead;
  try {
    const at = MAGIC.length + 4;
    head = JSON.parse(await file.slice(at, at + jsonLen).text());
  } catch {
    throw bad();
  }
  if (head.app !== "KiNiStudio" || head.version !== 1 || !head.project) throw bad();
  if (!(await hasRoomFor(file.size)))
    throw new Error("There isn't enough free space on this device to restore it.");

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

  const projectId = uid();
  const ids = new Map<string, string>();
  const saved: string[] = [];
  try {
    for (const f of head.files) {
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
    const old = head.project;
    const now = Date.now();
    const project: Project = {
      ...old,
      id: projectId,
      createdAt: now,
      updatedAt: now,
      status: "draft",
      damaged: false,
      pendingFinish: null,
      categoryId: null,
      deletedAt: null,
      clips: old.clips.map((c) => ({ ...c, fileId: swap(c.fileId) })),
      audioTracks: old.audioTracks?.map((t) => ({ ...t, fileId: swap(t.fileId) })),
      pips: old.pips?.map((x) => ({ ...x, fileId: swap(x.fileId) })),
      cover: head.cover !== undefined ? piece(head.cover) : undefined,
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
