import { MAX_CATEGORY_NAME, listCategories } from "@/lib/storage/categories";
import { STORES, req, withTx } from "@/lib/storage/db";
import { listFileMetas } from "@/lib/storage/file-store";
import { clipLength } from "@/lib/clip";
import { deleteProject } from "@/lib/storage/projects";
import type { Category, Project } from "@/types";

/** How long deleted things stay in the Recycle Bin before they are removed for good. */
export const BIN_DAYS = 7;
export const DAY_MS = 86_400_000;

export type BinItem =
  | {
      kind: "project";
      id: string;
      name: string;
      deletedAt: number;
      expiresAt: number;
      sizeBytes: number;
      clips: number;
      seconds: number;
    }
  | {
      kind: "category";
      id: string;
      name: string;
      deletedAt: number;
      expiresAt: number;
      /** How many projects were in it. */
      projects: number;
    };

/** Puts a project in the Recycle Bin. Its audio stays stored, so it can be restored. */
export async function moveProjectToBin(id: string): Promise<boolean> {
  return withTx([STORES.projects], "readwrite", async (tx) => {
    const store = tx.objectStore(STORES.projects);
    const p = await req<Project | undefined>(store.get(id));
    if (!p || p.status === "deleting" || p.deletedAt) return false;
    await req(store.put({ ...p, deletedAt: Date.now() }));
    return true;
  });
}

/** Puts a category in the Recycle Bin. Its projects stay in the list, with no category for now. */
export async function moveCategoryToBin(id: string): Promise<boolean> {
  return withTx(
    [STORES.categories, STORES.projects],
    "readwrite",
    async (tx) => {
      const categories = tx.objectStore(STORES.categories);
      const projects = tx.objectStore(STORES.projects);
      const c = await req<Category | undefined>(categories.get(id));
      if (!c || c.deletedAt) return false;
      const all = await req<Project[]>(projects.getAll());
      const members: string[] = [];
      for (const p of all) {
        if (p.categoryId !== id) continue;
        if (!p.deletedAt && p.status !== "deleting") members.push(p.id);
        await req(projects.put({ ...p, categoryId: null }));
      }
      await req(
        categories.put({
          ...c,
          deletedAt: Date.now(),
          deletedProjectIds: members,
        }),
      );
      return true;
    },
  );
}

/** Everything in the Recycle Bin, newest deletion first. */
export async function listBin(): Promise<BinItem[]> {
  const [projects, categories, metas] = await Promise.all([
    withTx([STORES.projects], "readonly", (tx) =>
      req<Project[]>(tx.objectStore(STORES.projects).getAll()),
    ),
    withTx([STORES.categories], "readonly", (tx) =>
      req<Category[]>(tx.objectStore(STORES.categories).getAll()),
    ),
    listFileMetas(),
  ]);
  const bytes = new Map<string, number>();
  for (const m of metas)
    bytes.set(m.projectId, (bytes.get(m.projectId) ?? 0) + m.size);

  const items: BinItem[] = [];
  for (const p of projects) {
    if (!p.deletedAt || p.status === "deleting") continue;
    items.push({
      kind: "project",
      id: p.id,
      name: p.name,
      deletedAt: p.deletedAt,
      expiresAt: p.deletedAt + BIN_DAYS * DAY_MS,
      sizeBytes: bytes.get(p.id) ?? 0,
      clips: p.clips.length,
      seconds: p.clips.reduce((sum, c) => sum + clipLength(c), 0),
    });
  }
  for (const c of categories) {
    if (!c.deletedAt) continue;
    items.push({
      kind: "category",
      id: c.id,
      name: c.name,
      deletedAt: c.deletedAt,
      expiresAt: c.deletedAt + BIN_DAYS * DAY_MS,
      projects: c.deletedProjectIds?.length ?? 0,
    });
  }
  return items.sort((a, b) => b.deletedAt - a.deletedAt);
}

/** A name nobody else is using: "Work" becomes "Work (2)" if another "Work" exists now. */
function freeName(name: string, taken: Set<string>): string {
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const candidate = name.slice(0, MAX_CATEGORY_NAME - suffix.length) + suffix;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Takes an item out of the bin. Returns its name afterwards (a category may be renamed), or null if it is gone. */
export async function restoreFromBin(item: BinItem): Promise<string | null> {
  if (item.kind === "project") {
    return withTx(
      [STORES.projects, STORES.categories],
      "readwrite",
      async (tx) => {
        const store = tx.objectStore(STORES.projects);
        const p = await req<Project | undefined>(store.get(item.id));
        if (!p || !p.deletedAt) return null;
        let categoryId = p.categoryId ?? null;
        if (categoryId) {
          const c = await req<Category | undefined>(
            tx.objectStore(STORES.categories).get(categoryId),
          );
          if (!c || c.deletedAt) categoryId = null;
        }
        await req(store.put({ ...p, deletedAt: null, categoryId }));
        return p.name;
      },
    );
  }
  const taken = new Set(
    (await listCategories()).map((c) => c.name.toLowerCase()),
  );
  return withTx(
    [STORES.categories, STORES.projects],
    "readwrite",
    async (tx) => {
      const categories = tx.objectStore(STORES.categories);
      const projects = tx.objectStore(STORES.projects);
      const c = await req<Category | undefined>(categories.get(item.id));
      if (!c || !c.deletedAt) return null;
      const name = freeName(c.name, taken);
      for (const id of c.deletedProjectIds ?? []) {
        const p = await req<Project | undefined>(projects.get(id));
        if (p && !p.deletedAt && p.status !== "deleting" && !p.categoryId)
          await req(projects.put({ ...p, categoryId: c.id }));
      }
      await req(
        categories.put({
          id: c.id,
          name,
          createdAt: c.createdAt,
        } satisfies Category),
      );
      return name;
    },
  );
}

/** Removes an item for good: a project loses its audio, a category is forgotten. */
export async function deleteForever(item: BinItem): Promise<void> {
  if (item.kind === "project") {
    await deleteProject(item.id);
    return;
  }
  await withTx([STORES.categories], "readwrite", async (tx) => {
    await req(tx.objectStore(STORES.categories).delete(item.id));
  });
}

/** Empties the bin. Returns how many items were removed. */
export async function emptyBin(): Promise<number> {
  const items = await listBin();
  for (const item of items) await deleteForever(item);
  return items.length;
}

/** Removes everything that has been in the bin for 7 days. Returns how many items went. */
export async function purgeExpired(now = Date.now()): Promise<number> {
  const expired = (await listBin()).filter((i) => i.expiresAt <= now);
  for (const item of expired) await deleteForever(item);
  return expired.length;
}
