// Small and free of heavy imports: the panel uses these without loading the speech code.

/** The speech models: a small one (fast) and a bigger one (more accurate, slower, a larger first download). */
export const CAPTION_MODELS = [
  { id: "fast", label: "Fast", model: "Xenova/whisper-tiny", size: "about 40 MB" },
  { id: "better", label: "Better", model: "Xenova/whisper-base", size: "about 80 MB" },
] as const;
export type CaptionModel = (typeof CAPTION_MODELS)[number]["id"];

/** Languages offered (the model also guesses by itself with "Auto"). The value is what the model expects. */
export const CAPTION_LANGUAGES: Array<[string, string]> = [
  ["auto", "Auto-detect"],
  ["english", "English"],
  ["hindi", "Hindi"],
  ["urdu", "Urdu"],
  ["bengali", "Bengali"],
  ["tamil", "Tamil"],
  ["telugu", "Telugu"],
  ["marathi", "Marathi"],
  ["gujarati", "Gujarati"],
  ["punjabi", "Punjabi"],
  ["spanish", "Spanish"],
  ["french", "French"],
  ["arabic", "Arabic"],
  ["portuguese", "Portuguese"],
  ["indonesian", "Indonesian"],
];

/** Most speech that is turned into captions at once, in seconds (the work is done on the phone and takes a while). */
export const MAX_CAPTION_SECONDS = 600;
export interface CaptionOptions {
  model: CaptionModel;
  language: string;
}
