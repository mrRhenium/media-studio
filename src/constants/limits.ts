/**
 * Memory limits. A decoded clip takes about 21 MB per minute (stereo), so these are deliberately
 * conservative on phones. Tune after testing on real devices.
 */
export interface Limits {
  /** Longest single clip that can be added (minutes). */
  clipMinutes: number;
  /** Longest total mix (minutes), for MP3. */
  totalMinutes: number;
}

export const PHONE_LIMITS: Limits = { clipMinutes: 10, totalMinutes: 30 };
export const LARGE_LIMITS: Limits = { clipMinutes: 20, totalMinutes: 60 };

/**
 * Video editor. A video is kept as its own file and read a frame at a time — never decoded whole the way an
 * audio clip is — and the finished file is written to disk as it is made, so the audio limits above (which
 * are about decoded sound filling memory) don't apply. The same on every device.
 */
export const VIDEO_LIMITS: Limits = { clipMinutes: 30, totalMinutes: 60 };

/** WAV is about 10 MB per minute, so it has a shorter cap than MP3. */
export const WAV_TOTAL_MINUTES = 15;

/** Smallest allowed cut, in seconds. */
export const MIN_CLIP_SECONDS = 0.1;

/** Waveform summary resolution: values per second of audio. */
export const PEAKS_PER_SECOND = 20;

/** Output sample rate for exports. */
export const EXPORT_SAMPLE_RATE = 44100;

/** Seconds of audio rendered and encoded at a time during export. */
export const EXPORT_SEGMENT_SECONDS = 30;

export const MP3_QUALITIES = [128, 192, 256, 320] as const;

/** Extra room we want free, on top of what a new file needs. */
export const SPACE_MARGIN_BYTES = 25 * 1024 * 1024;

export const ACCEPT_ATTR =
  "audio/*,video/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.weba,.mp4,.mov,.webm,.m4v,.3gp";

/** What the picker offers when adding videos. */
/** Pictures that can be put on top of a video. */
export const IMAGE_ACCEPT_ATTR =
  "image/png,image/jpeg,image/webp,image/gif,image/avif";
export const VIDEO_ACCEPT_ATTR = "video/*,.mp4,.mov,.m4v,.webm,.3gp,.mkv";

/** Video editor: how long a photo shows when it is added, and the longest it can be made to show (seconds). */
export const PHOTO_SECONDS = 3;
export const MAX_PHOTO_SECONDS = 60;

/** Video editor: a clip played backwards is held in memory while it is made, so it can be this long at most. */
export const MAX_REVERSE_SECONDS = 30;
