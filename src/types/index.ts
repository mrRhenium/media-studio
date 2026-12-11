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
  /** 0 to 2 (1 = unchanged). */
  volume: number;
  /** Fade lengths in seconds. */
  fadeIn: number;
  fadeOut: number;
  /** Video clips only: the picture size in pixels (as shown, after rotation). */
  width?: number;
  height?: number;
  /** Video clips only: playing speed, 0.25 to 4 (missing = 1). */
  speed?: number;
  /** Video clips only: quarter turns clockwise (missing = 0). */
  rotate?: 0 | 90 | 180 | 270;
  /** Video clips only: mirrored left to right, after turning. */
  flip?: boolean;
  /** Video clips only: fill the picture (crops the edges) instead of fitting it with black bars. */
  fill?: boolean;
  /** Video clips only: a colour look (Vivid, Warm, B&W, ...) and how strongly it is applied. */
  filter?: ClipFilter;
  /** Video clips only: brightness, contrast and colour, each from -1 to 1 (0 = unchanged). */
  adjust?: ClipAdjust;
  /** Video clips only: what happens at the cut from this clip into the next one. */
  transition?: ClipTransition;
}

/** Video projects: music, a sound effect or a voice-over that plays on top of the clips' own sound. */
export interface AudioTrack {
  id: string;
  /** The stored audio file (pulled out of a video, or recorded). */
  fileId: string;
  name: string;
  /** Length of the whole stored file, in seconds. */
  sourceDuration: number;
  /** The part of the file that is used, in seconds. */
  start: number;
  end: number;
  /** When it begins in the video, in seconds from the start. */
  at: number;
  /** 0 to 2 (1 = unchanged). */
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** Recorded with the microphone (shown with a different label). */
  voice?: boolean;
}

export type FilterId =
  | "none"
  | "vivid"
  | "warm"
  | "fresh"
  | "fade"
  | "drama"
  | "bw"
  | "sepia";
export interface ClipFilter {
  id: FilterId;
  /** 0 to 1. */
  strength: number;
}
export interface ClipAdjust {
  brightness: number;
  contrast: number;
  saturation: number;
}
export type TransitionType = "fade" | "zoom" | "slide";
export interface ClipTransition {
  type: TransitionType;
  /** Seconds, split evenly between the end of this clip and the start of the next. */
  duration: number;
}

/** Text or a sticker placed on top of the picture for a stretch of the video. */
export interface Overlay {
  id: string;
  kind: "text" | "sticker";
  /** The words, or the emoji of a sticker. */
  text: string;
  /** Where it shows, in seconds of the finished video. */
  start: number;
  duration: number;
  /** Centre of it, as a share (0 to 1) of the picture's width and height. */
  x: number;
  y: number;
  /** Height of the text, as a share of the picture's width. */
  size: number;
  color: string;
  /** Text only: a box behind the words (colour in `boxColor`). */
  box: boolean;
  /** Text only. Everything below is optional: missing means the default look (see `textLook`). */
  font?: TextFontId;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  /** Text and stickers: 0 (see-through) to 1. */
  opacity?: number;
  /** Outline round the letters: colour, and width as a share of the text size. */
  strokeColor?: string;
  strokeWidth?: number;
  boxColor?: string;
  boxOpacity?: number;
}

export type TextFontId =
  | "classic"
  | "poppins"
  | "playfair"
  | "bebas"
  | "pacifico"
  | "caveat"
  | "mono";

export type ProjectKind = "audio" | "video";

export interface PendingFinish {
  fileName: string;
  at: number;
}

export interface Project {
  id: string;
  name: string;
  /** Missing means an audio project. */
  kind?: ProjectKind;
  createdAt: number;
  updatedAt: number;
  clips: Clip[];
  /** Video projects: text and stickers on top of the picture. */
  overlays?: Overlay[];
  /** Video projects: music and voice-overs. */
  audioTracks?: AudioTrack[];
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
  /** Video files only: the size, and small preview pictures spread evenly over the length. */
  width?: number;
  height?: number;
  thumbs?: Blob[];
}

export interface ProjectSummary {
  project: Project;
  sizeBytes: number;
  fileCount: number;
}

export type ExportFormat = "mp3" | "wav";
