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
  /** Video clips only: this clip is a photo (stored as a silent video that holds the picture still). */
  still?: boolean;
  /** "Even out volume": an extra gain worked out for the kept part (missing = off). Played on top of `volume`. */
  gain?: number;
  /** "Cut low rumble": a high-pass filter against wind and hum (missing = off). */
  clean?: boolean;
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
  /** Video clips only: the part of the picture that is kept (missing = all of it). */
  crop?: ClipCrop;
  /** Video clips only: a colour look (Vivid, Warm, B&W, ...) and how strongly it is applied. */
  filter?: ClipFilter;
  /** Video clips only: brightness, contrast and colour, each from -1 to 1 (0 = unchanged). */
  adjust?: ClipAdjust;
  /** Video clips only: what happens at the cut from this clip into the next one. */
  transition?: ClipTransition;
  /** Only the part inside this shape is kept (see src/lib/video/mask.ts). */
  mask?: LayerMask;
  /** Keyframes: properties that change over time (see src/lib/video/keyframes.ts). */
  kf?: KeyTracks;
}

/**
 * A part of a clip's picture, as fractions (0 to 1) of the whole picture as stored in the file, before the clip
 * is turned or mirrored. The crop page works on the picture as shown and converts (see src/lib/video/crop.ts).
 */
export interface ClipCrop {
  x: number;
  y: number;
  w: number;
  h: number;
  /** How round the corners are: 0 = square, 1 = fully round (a circle when the kept part is square). */
  round?: number;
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
  /** Keyframes: properties that change over time (see src/lib/video/keyframes.ts). */
  kf?: KeyTracks;
}

/** Video projects: a second video on top of the main one (picture in picture), optionally with a green screen removed. */
export interface Pip {
  id: string;
  fileId: string;
  name: string;
  /** Length of the whole stored file, in seconds. */
  sourceDuration: number;
  /** The part of the file that is used, in seconds. */
  start: number;
  end: number;
  /** When it appears in the video, in seconds from the start. */
  at: number;
  /** Centre of it, as a share (0 to 1) of the picture's width and height. */
  x: number;
  y: number;
  /** Its width, as a share of the picture's width. */
  width: number;
  /** Shape of its picture (width / height). */
  aspect: number;
  /** 0 (see-through) to 1. */
  opacity: number;
  /** 0 to 2; 0 mutes it. */
  volume: number;
  /** Makes one colour (a green screen) see-through. */
  chroma?: ChromaKey;
  /** A still picture instead of a video (missing = video). A picture has no sound. */
  kind?: "image";
  /** How it mixes with the picture below (missing = normal). */
  blend?: BlendMode;
  /** Place in the stack of things on top of the video, back to front (see src/lib/video/layers.ts). */
  layer?: number;
  /** The part of its picture that is kept (missing = all of it), with optional rounded corners. */
  crop?: ClipCrop;
  /** The same tools as a clip has; each is left out while it is not used. */
  speed?: number;
  rotate?: 0 | 90 | 180 | 270;
  flip?: boolean;
  filter?: ClipFilter;
  adjust?: ClipAdjust;
  /** Seconds the picture and sound take to come in and to go out. */
  fadeIn?: number;
  fadeOut?: number;
  /** How it comes in and goes out ("fade" is `fadeIn`/`fadeOut` above, and "type" is for text only). */
  animIn?: OverlayAnim;
  animOut?: OverlayAnim;
  /** Motion: where it ends up (place and size) when its time is over. It moves there smoothly from `x`/`y`/`width`. */
  to?: PipEnd;
  /** Motion: extra keyframes between the start and `to`, each at a share (0 to 1) of its time. Needs `to`. */
  keys?: PipKey[];
  /** Only the part inside this shape is kept (see src/lib/video/mask.ts). */
  mask?: LayerMask;
  /** Keyframes: properties that change over time (see src/lib/video/keyframes.ts). */
  kf?: KeyTracks;
}

/** Where a video or picture on top ends up: its place and its size. See-through-ness stays with `opacity`. */
export interface PipEnd {
  /** Centre of it, as a share (0 to 1) of the picture's width and height. */
  x: number;
  y: number;
  /** Its width, as a share of the picture's width. */
  width: number;
  /** How it arrives here (missing = even). */
  ease?: KeyEase;
}

/** One keyframe of a video or picture on top, at a share (0 to 1) of its time. */
export interface PipKey extends PipEnd {
  at: number;
}

/** The ways a picture on top can mix with the one below (the same names as CSS mix-blend-mode). */
export type BlendMode =
  | "normal"
  | "darken"
  | "multiply"
  | "color-burn"
  | "lighten"
  | "screen"
  | "plus-lighter"
  | "color-dodge"
  | "overlay"
  | "soft-light"
  | "hard-light"
  | "difference"
  | "exclusion"
  | "hue"
  | "saturation"
  | "color"
  | "luminosity";

export interface ChromaKey {
  /** The colour to remove, like "#00ff00". */
  color: string;
  /** How far from that colour still counts as it, 0 to 1. */
  similarity: number;
  /** How soft the edge of the cut-out is, 0 to 1. */
  smooth: number;
}

export type FilterId =
  "none" | "vivid" | "warm" | "fresh" | "fade" | "drama" | "bw" | "sepia";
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
/** "dissolve" is the odd one: the next clip starts early, under the end of this one, and fades in over it. */
export type TransitionType = "fade" | "zoom" | "slide" | "dissolve";
/** How a cross-dissolve changes over its length: steadily, slow then fast, fast then slow, or slow at both ends. */
export type DissolveEase = "linear" | "in" | "out" | "smooth";
export interface ClipTransition {
  type: TransitionType;
  /**
   * Seconds. Split evenly between the end of this clip and the start of the next, except for a dissolve, where
   * it is how long the two clips overlap (and so how much shorter the video gets).
   */
  duration: number;
  /** Only for a dissolve (missing = linear). */
  ease?: DissolveEase;
}

/** Text or a sticker placed on top of the picture for a stretch of the video. */
export interface Overlay {
  id: string;
  kind: "text" | "sticker";
  /** Place in the stack of things on top of the video, back to front (see src/lib/video/layers.ts). */
  layer?: number;
  /** The words, or the emoji of a sticker. */
  text: string;
  /**
   * Text only: the year counter intro (see src/lib/video/counter.ts). The digits are windows into the video,
   * `color` is the sheet round them and `size` is the width of the number as a share of the picture's width.
   */
  counter?: { from: number; to: number };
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
  /** Text only: one of a set of subtitles, so a later set can offer to take its place. */
  sub?: true;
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
  /** A shadow behind the letters (missing = none). */
  shadow?: TextShadow;
  boxColor?: string;
  boxOpacity?: number;
  /** Motion: where it ends up (position, size, opacity) when its time is over. It moves there smoothly from the values above. */
  to?: OverlayEnd;
  /** Motion: extra keyframes between the start and `to`, each at a share (0 to 1) of the overlay's time. Needs `to`. */
  keys?: OverlayKey[];
  /** How it appears and disappears (missing = it just shows / goes). */
  animIn?: OverlayAnim;
  animOut?: OverlayAnim;
  /** Worked out while playing (never saved): the extra turn an animation gives at this moment. See `overlayAt`. */
  pose?: OverlayPose;
  /** Keyframes: properties that change over time (see src/lib/video/keyframes.ts). */
  kf?: KeyTracks;
}

export interface OverlayKey extends OverlayEnd {
  /** Where in the overlay's time (0 to 1) this keyframe sits. */
  at: number;
}

export type OverlayAnim = "fade" | "pop" | "slide" | "bounce" | "type";

export interface OverlayPose {
  /** Size multiplier. */
  scale: number;
  /** Shift, as a share of the picture's width and height. */
  dx: number;
  dy: number;
  /** Text only: the share (0 to 1) of the letters that are shown (typing). */
  reveal: number;
  /** Extra turn in degrees, from keyframes (missing = none). */
  spin?: number;
}

/**
 * The curve a keyframe is arrived on: even, or a cubic ease. It belongs to the keyframe being moved *towards*,
 * so each stretch between two keyframes can have its own feel.
 */
export type KeyEase = "linear" | "in" | "out" | "smooth";

/**
 * Everything that can be made to change over time with keyframes. `scale` is a multiplier of the layer's own
 * size, `x`/`y` a shift as a share of the picture's width and height, `rotate` an extra turn in degrees; the
 * rest stand on their own (see src/lib/video/keyframes.ts).
 */
/** The shapes a mask can take. "linear" keeps one side of a line; "mirror" keeps a band between two. */
export type MaskShape = "linear" | "mirror" | "circle" | "rect";

/**
 * A mask over a clip or a window: only the part inside the shape is kept (or outside it, inverted). Every
 * measurement is a share of the layer's own box, so a mask follows the layer whatever size it is drawn at.
 */
export interface LayerMask {
  shape: MaskShape;
  /** Centre of the shape. */
  x: number;
  y: number;
  /** Its size. For "mirror" only the height counts; for "linear" neither does. */
  width: number;
  height: number;
  /** Turn, in degrees. */
  angle: number;
  /** How soft the edge is, as a share of the layer's smaller side (0 = a hard edge). */
  feather: number;
  /** Keep what is outside the shape instead of inside it. */
  invert?: boolean;
}

export type KeyProp =
  | "scale"
  | "x"
  | "y"
  | "rotate"
  | "opacity"
  | "volume"
  | "brightness"
  | "contrast"
  | "saturation"
  | "maskX"
  | "maskY"
  | "maskSize"
  | "maskAngle"
  | "maskFeather";

export interface Keyframe {
  /** Seconds from the start of the layer, so its movement follows it along the timeline. */
  at: number;
  value: number;
  /** The curve this keyframe is arrived on (missing = even). */
  ease?: KeyEase;
}

/**
 * Keyframes of one layer, a list per property. A property with no list is simply whatever the layer's own
 * setting says; a property with one is driven by it, and the setting is left alone.
 */
export type KeyTracks = Partial<Record<KeyProp, Keyframe[]>>;

/** The last keyframe of a text or sticker (the first one is the overlay's own x, y, size and opacity). */
export interface OverlayEnd {
  x: number;
  y: number;
  size: number;
  opacity: number;
  /** How it arrives here (missing = the old behaviour: even, or eased both ends when it is the only move). */
  ease?: KeyEase;
}

/**
 * A shadow behind a text. `blur`, `x` and `y` are shares of the text's size, so the shadow keeps its look
 * whatever size the words are. A blur of 0 with an offset gives the hard shadow used for cut-out titles.
 */
export interface TextShadow {
  color: string;
  /** 0 (invisible) to 1. */
  opacity: number;
  blur: number;
  x: number;
  y: number;
}

export type TextFontId =
  | "classic"
  | "poppins"
  | "playfair"
  | "bebas"
  | "pacifico"
  | "caveat"
  | "mono"
  | "montserrat"
  | "oswald"
  | "lato"
  | "raleway"
  | "rubik"
  | "josefin"
  | "comfortaa"
  | "anton"
  | "archivo"
  | "merriweather"
  | "lora"
  | "abril"
  | "lobster"
  | "bungee"
  | "alfaslab"
  | "luckiest"
  | "marker"
  | "bangers"
  | "shrikhand"
  | "titan"
  | "dancing"
  | "satisfy"
  | "indie"
  | "greatvibes"
  | "courier";

/**
 * What fills the bars around a picture that does not fill the shape: missing is black, `"blur"` is a blurred copy
 * of the picture, `"#rrggbb"` is a plain colour, `"blend:<id>"` is one of the ready-made colour templates, and
 * `"grad:<linear|radial>:<angle>:<c1>,<c2>[,<c3>]"` is a template the user built (see src/lib/video/backdrop.ts).
 */
export type VideoBackground = "blur" | string;

export type ProjectKind = "audio" | "video";

/** The shape of a finished video: Reels / Shorts (9:16), square, feed (4:5), YouTube (16:9) ... "original" follows the first clip. */
export type VideoRatio = "original" | "9:16" | "1:1" | "4:5" | "16:9" | "4:3";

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
  /** Video projects: videos on top of the main one. */
  pips?: Pip[];
  /** Video projects: the shape of the finished video (missing = "original"). */
  ratio?: VideoRatio;
  /** Video projects: what fills the bars around a picture that does not fill the shape (missing = black). */
  background?: VideoBackground;
  /** Audio projects: seconds the end of each clip overlaps the start of the next, so they blend (missing or 0 = off). */
  crossfade?: number;
  /** Video projects: the picture chosen to stand for the video (a small JPEG). Missing = a frame of the first clip. */
  cover?: Blob;
  /** "deleting" projects are finished off by the start-up check. */
  status: "draft" | "deleting";
  /** Set by the start-up check when a clip's audio is missing. */
  damaged?: boolean;
  /** Set after an export until the user answers "Did it download?". */
  pendingFinish?: PendingFinish | null;
  /** Set on a project brought back from a backup: the project it was backed up from, so the same backup is not
   * restored twice. */
  restoredFrom?: { id: string; updatedAt: number };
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
  /** Video projects: the picture shown on the project's card (its cover, or a frame of the first clip). */
  thumb?: Blob;
}

export type ExportFormat = "mp3" | "wav";
