import { STORES, req, withTx } from "@/lib/storage/db";
import { uid } from "@/lib/utils/format";
import type { Category, Project } from "@/types";

export const MAX_CATEGORY_NAME = 24;

/** Trims and collapses spaces, so "  Work   songs " becomes "Work songs". */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_CATEGORY_NAME);
}

export async function listCategories(): Promise<Category[]> {
  const all = await withTx([STORES.categories], "readonly", (tx) =>
    req<Category[]>(tx.objectStore(STORES.categories).getAll()),
  );
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export class DuplicateCategoryError extends Error {
  constructor() {
    super("A category with this name already exists.");
  }
}

/** Throws DuplicateCategoryError when another category already has this name (capital letters ignored). */
async function assertFreeName(name: string, exceptId?: string) {
  const taken = (await listCategories()).some(
    (c) => c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) throw new DuplicateCategoryError();
}

export async function createCategory(rawName: string): Promise<Category> {
  const name = cleanName(rawName);
  if (!name) throw new Error("Please type a name.");
  await assertFreeName(name);
  const category: Category = { id: uid(), name, createdAt: Date.now() };
  await withTx([STORES.categories], "readwrite", async (tx) => {
    await req(tx.objectStore(STORES.categories).put(category));
  });
  return category;
}

export async function renameCategory(
  id: string,
  rawName: string,
): Promise<void> {
  const name = cleanName(rawName);
  if (!name) throw new Error("Please type a name.");
  await assertFreeName(name, id);
  await withTx([STORES.categories], "readwrite", async (tx) => {
    const store = tx.objectStore(STORES.categories);
    const existing = await req<Category | undefined>(store.get(id));
    if (existing) await req(store.put({ ...existing, name }));
  });
}

/** Removes the category. Its projects stay, and simply have no category any more. */
export async function deleteCategory(id: string): Promise<void> {
  await withTx(
    [STORES.categories, STORES.projects],
    "readwrite",
    async (tx) => {
      const projects = tx.objectStore(STORES.projects);
      const all = await req<Project[]>(projects.getAll());
      for (const p of all)
        if (p.categoryId === id)
          await req(projects.put({ ...p, categoryId: null }));
      await req(tx.objectStore(STORES.categories).delete(id));
    },
  );
}

/** Moves a project into a category (null = no category). The "edited" time does not change. */
export async function setProjectCategory(
  projectId: string,
  categoryId: string | null,
): Promise<boolean> {
  return withTx(
    [STORES.projects, STORES.categories],
    "readwrite",
    async (tx) => {
      const store = tx.objectStore(STORES.projects);
      const p = await req<Project | undefined>(store.get(projectId));
      if (!p || p.status === "deleting") return false;
      if (
        categoryId &&
        !(await req(tx.objectStore(STORES.categories).get(categoryId)))
      )
        return false;
      await req(store.put({ ...p, categoryId }));
      return true;
    },
  );
}

/** How many projects sit in each category (key = category id). */
export async function countByCategory(): Promise<Map<string, number>> {
  const all = await withTx([STORES.projects], "readonly", (tx) =>
    req<Project[]>(tx.objectStore(STORES.projects).getAll()),
  );
  const counts = new Map<string, number>();
  for (const p of all)
    if (p.status !== "deleting" && p.categoryId)
      counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
  return counts;
}
