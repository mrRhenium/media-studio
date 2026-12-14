// Small and free of heavy imports: the panel uses these without loading the speech code.

/**
 * The speech models, from small and fast to big and accurate (a larger first download, and slower). Only the
 * biggest writes Hindi and the other Indian languages in their own script: the two smaller ones turn that speech
 * into English instead.
 */
export const CAPTION_MODELS = [
  { id: "fast", label: "Fast", model: "Xenova/whisper-tiny", size: "about 40 MB" },
  { id: "better", label: "Better", model: "Xenova/whisper-base", size: "about 80 MB" },
  { id: "best", label: "Best", model: "Xenova/whisper-small", size: "about 250 MB" },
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

/** The code the speech model gives for each language offered (what Auto-detect finds). */
export const LANGUAGE_CODES: Record<string, string> = {
  english: "en",
  hindi: "hi",
  urdu: "ur",
  bengali: "bn",
  tamil: "ta",
  telugu: "te",
  marathi: "mr",
  gujarati: "gu",
  punjabi: "pa",
  spanish: "es",
  french: "fr",
  arabic: "ar",
  portuguese: "pt",
  indonesian: "id",
};

/** Languages the Fast and Better models write in English instead (they need Best). */
export const NEEDS_BEST = new Set([
  "hindi",
  "urdu",
  "bengali",
  "tamil",
  "telugu",
  "marathi",
  "gujarati",
  "punjabi",
]);

/** The name of a language from the speech model's code (the code itself for one that is not offered). */
export const languageName = (code: string) =>
  Object.entries(LANGUAGE_CODES).find(([, c]) => c === code)?.[0] ?? code;

/** Most speech that is turned into captions at once, in seconds (the work is done on the phone and takes a while). */
export const MAX_CAPTION_SECONDS = 600;
export interface CaptionOptions {
  model: CaptionModel;
  language: string;
}
