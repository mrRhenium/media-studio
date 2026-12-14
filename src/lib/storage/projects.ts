import { STORES, req, withTx } from "@/lib/storage/db";
import { listFileMetas, removeFiles } from "@/lib/storage/file-store";
import { uid } from "@/lib/utils/format";
import type { FileMeta, Project, ProjectKind, ProjectSummary } from "@/types";

export async function createProject(
  name = "Untitled mix",
  kind: ProjectKind = "audio",
): Promise<Project> {
  const now = Date.now();
  const project: Project = {
    id: uid(),
    name,
    ...(kind === "video" ? { kind } : {}),
    createdAt: now,
    updatedAt: now,
    clips: [],
    status: "draft",
    pendingFinish: null,
  };
  await withTx([STORES.projects], "readwrite", async (tx) => {
    await req(tx.objectStore(STORES.projects).put(project));
  });
  return project;
}

export async function getProject(id: string): Promise<Project | undefined> {
  const p = await withTx([STORES.projects], "readonly", (tx) =>
    req<Project | undefined>(tx.objectStore(STORES.projects).get(id)),
  );
  return p && p.status !== "deleting" && !p.deletedAt ? p : undefined;
}

/**
 * Saves changes to an existing project. It never brings back a project that was deleted (or is
 * being deleted), so a late autosave can't resurrect it.
 */
export async function saveProject(project: Project): Promise<boolean> {
  return withTx([STORES.projects], "readwrite", async (tx) => {
    const store = tx.objectStore(STORES.projects);
    const existing = await req<Project | undefined>(store.get(project.id));
    if (!existing || existing.status === "deleting") return false;
    await req(
      store.put({
        ...project,
        updatedAt: Date.now(),
        status: "draft",
        // A late save must never take a project out of the Recycle Bin.
        deletedAt: existing.deletedAt ?? null,
      }),
    );
    return true;
  });
}

/** Changes only the name. Returns false when the project no longer exists. */
export async function renameProject(
  id: string,
  name: string,
): Promise<boolean> {
  const existing = await getProject(id);
  if (!existing) return false;
  return saveProject({ ...existing, name });
}

/** A frame from the first clip's preview pictures (not the very first, which is often black). */
function firstThumb(project: Project, files: Map<string, FileMeta>) {
  const thumbs = project.clips
    .map((c) => files.get(c.fileId)?.thumbs)
    .find((t) => t && t.length > 0);
  return thumbs ? thumbs[Math.min(thumbs.length - 1, 2)] : undefined;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const [projects, metas] = await Promise.all([
    withTx([STORES.projects], "readonly", (tx) =>
      req<Project[]>(tx.objectStore(STORES.projects).getAll()),
    ),
    listFileMetas(),
  ]);
  const byId = new Map(metas.map((m) => [m.id, m]));
  const sizes = new Map<string, { bytes: number; count: number }>();
  for (const m of metas) {
    const s = sizes.get(m.projectId) ?? { bytes: 0, count: 0 };
    s.bytes += m.size;
    s.count += 1;
    sizes.set(m.projectId, s);
  }
  return projects
    .filter((p) => p.status !== "deleting" && !p.deletedAt)
    .map((project) => ({
      project,
      sizeBytes: sizes.get(project.id)?.bytes ?? 0,
      fileCount: sizes.get(project.id)?.count ?? 0,
      thumb:
        project.kind === "video"
          ? (project.cover ?? firstThumb(project, byId))
          : project.cover,
    }))
    .sort((a, b) => b.project.updatedAt - a.project.updatedAt);
}

/**
 * Deletes a project and all its audio. The project is marked "deleting" first, so if the app is
 * closed halfway, the start-up check finishes the job.
 */
export async function deleteProject(id: string): Promise<void> {
  await withTx([STORES.projects], "readwrite", async (tx) => {
    const store = tx.objectStore(STORES.projects);
    const p = await req<Project | undefined>(store.get(id));
    if (p) await req(store.put({ ...p, status: "deleting" }));
  });
  const files = (await listFileMetas()).filter((m) => m.projectId === id);
  await removeFiles(files.map((f) => f.id));
  await withTx([STORES.projects], "readwrite", async (tx) => {
    await req(tx.objectStore(STORES.projects).delete(id));
  });
}

export async function totalUsedBytes(): Promise<number> {
  return (await listFileMetas()).reduce((sum, m) => sum + m.size, 0);
}
