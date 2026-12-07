import { LARGE_LIMITS, PHONE_LIMITS, type Limits } from "@/constants/limits";

/** Phones and tablets get the tighter memory limits. */
export function currentLimits(): Limits {
  if (typeof window === "undefined") return PHONE_LIMITS;
  const large = window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches;
  return large ? LARGE_LIMITS : PHONE_LIMITS;
}
