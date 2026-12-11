import type { ReactNode } from "react";

/** What the Trim and Split sheets need to work on a video instead of audio. */
export interface SheetMedia {
  /** Pictures spread over the whole file, drawn where the waveform goes. */
  filmstrip: string[];
  /** The live picture, shown at the top of the sheet. */
  stage: ReactNode;
}
