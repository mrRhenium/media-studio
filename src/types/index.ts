export interface Clip {
  id: string;
  /** Which stored audio file this clip plays. Duplicated clips share one file. */
  fileId: string;
  name: string;
  /** Length of the whole stored file, in seconds. */
  sourceDuration: number;
  /** Cut points inside the file, in seconds. */
  start: number;
  end: number;
  /** 0 to 1.5 (1 = unchanged). */
  volume: number;
  /** Fade lengths in seconds. */
  fadeIn: number;
  fadeOut: number;
}

export interface PendingFinish {
  fileName: string;
  at: number;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  clips: Clip[];
  /** "deleting" projects are finished off by the start-up check. */
  status: "draft" | "deleting";
  /** Set by the start-up check when a clip's audio is missing. */
  damaged?: boolean;
  /** Set after an export until the user answers "Did it download?". */
  pendingFinish?: PendingFinish | null;
  /** The category this project was moved into. Missing or null means "no category". */
  categoryId?: string | null;
  /** When the user deleted it. It sits in the Recycle Bin until restored or 7 days pass. */
  deletedAt?: number | null;
}

/** A group of projects, made by the user. */
export interface Category {
  id: string;
  name: string;
  createdAt: number;
  /** When the user deleted it. It sits in the Recycle Bin until restored or 7 days pass. */
  deletedAt?: number | null;
  /** The projects that were in it when it was deleted, so restoring can put them back. */
  deletedProjectIds?: string[];
}

export type StorageKind = "idb" | "opfs";

/** Describes one stored audio file. The audio bytes live in a blob store, picked by `storage`. */
export interface FileMeta {
  id: string;
  projectId: string;
  name: string;
  type: string;
  size: number;
  duration: number;
  storage: StorageKind;
  createdAt: number;
}

export interface ProjectSummary {
  project: Project;
  sizeBytes: number;
  fileCount: number;
}

export type ExportFormat = "mp3" | "wav";
