import type { Dayjs } from "dayjs";
import type { Project } from "@/types";

/** "any" = every date. "custom" = only projects created between `from` and `to`. */
export type DateRange = "any" | "custom";

export interface ProjectFilters {
  range: DateRange;
  /** For range "custom": first and last day (either can be empty). */
  from: Dayjs | null;
  to: Dayjs | null;
  /** Chosen categories: category ids, and "none" for projects with no category. Empty = all. */
  categories: string[];
}

export const NO_CATEGORY = "none";

export const NO_FILTERS: ProjectFilters = {
  range: "any",
  from: null,
  to: null,
  categories: [],
};

/** The created-date window as [from, to] in milliseconds, or null for "any date". */
export function createdWindow(f: ProjectFilters): [number, number] | null {
  if (f.range !== "custom" || (!f.from && !f.to)) return null;
  return [
    f.from ? f.from.startOf("day").valueOf() : -Infinity,
    f.to ? f.to.endOf("day").valueOf() : Infinity,
  ];
}

export function activeFilterCount(f: ProjectFilters): number {
  return (createdWindow(f) ? 1 : 0) + (f.categories.length > 0 ? 1 : 0);
}

export function matchesFilters(p: Project, f: ProjectFilters): boolean {
  const win = createdWindow(f);
  if (win && (p.createdAt < win[0] || p.createdAt > win[1])) return false;
  if (f.categories.length > 0) {
    const key = p.categoryId ?? NO_CATEGORY;
    if (!f.categories.includes(key)) return false;
  }
  return true;
}
