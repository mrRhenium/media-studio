import {
  LARGE_LIMITS,
  PHONE_LIMITS,
  VIDEO_LIMITS,
  type Limits,
} from "@/constants/limits";

/** Phones and tablets get the tighter memory limits. */
export function currentLimits(): Limits {
  if (typeof window === "undefined") return PHONE_LIMITS;
  const large = window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches;
  return large ? LARGE_LIMITS : PHONE_LIMITS;
}

/** The video editor's limits: the same on phones and computers (see VIDEO_LIMITS). */
export const currentVideoLimits = (): Limits => VIDEO_LIMITS;
