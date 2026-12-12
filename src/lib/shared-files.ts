/*
 * Files shared to the app from the phone's Share menu. The service worker (public/sw.js) keeps them in a
 * cache for a moment; the home page looks at them to start the right kind of project, and the editor takes
 * them and adds them.
 */

const SHARED = "kinistudio-shared";

async function entries() {
  if (typeof caches === "undefined") return { cache: null, list: [] as Response[] };
  const cache = await caches.open(SHARED);
  const keys = await cache.keys();
  const list = (await Promise.all(keys.map((k) => cache.match(k)))).filter(
    (r): r is Response => !!r,
  );
  return { cache, list };
}

/** The kinds of the shared files ("video/mp4", "audio/mpeg", ...), without opening them. */
export async function sharedTypes(): Promise<string[]> {
  const { list } = await entries();
  return list.map((r) => r.headers.get("content-type") ?? "");
}

/** The shared files, and forgets them (so they are added only once). */
export async function takeSharedFiles(): Promise<File[]> {
  const { list } = await entries();
  const files = await Promise.all(
    list.map(async (r) => {
      const type = r.headers.get("content-type") ?? "";
      const name = decodeURIComponent(r.headers.get("x-file-name") ?? "shared");
      return new File([await r.blob()], name, { type });
    }),
  );
  if (typeof caches !== "undefined") await caches.delete(SHARED);
  return files;
}
