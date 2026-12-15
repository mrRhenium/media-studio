import type { KeyEase } from "@/types";

/** The curves a keyframe can be arrived on, for the panels that offer them. */
export const KEY_EASES: Array<{ id: KeyEase; label: string }> = [
  { id: "linear", label: "Even" },
  { id: "in", label: "Slow start" },
  { id: "out", label: "Slow end" },
  { id: "smooth", label: "Both" },
];

/** Cubic easing: a stronger, more film-like curve than the squared one a dissolve uses. */
export const keyEase = (p: number, e: KeyEase) => {
  const k = Math.min(1, Math.max(0, p));
  if (e === "in") return k * k * k;
  if (e === "out") return 1 - Math.pow(1 - k, 3);
  if (e === "smooth")
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2;
  return k;
};
