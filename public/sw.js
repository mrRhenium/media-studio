/* KiNiStudio service worker.
 * Everything runs on the device, so the app should work with no internet once opened.
 * - Pages: network first, and every page that loads is kept so it opens offline later.
 * - Build files (/_next/static): cache first (the file names are hashed, so they never go stale).
 * - Icons (/icons): network first, with the saved copy as the offline fallback. Their names are NOT hashed,
 *   so a new logo has to win over an old saved copy.
 * - Background workers (speech, MP3): every worker starts from the same file, and the part after "#" in its
 *   address says which code it loads. A saved copy keeps the "#..." of the worker it was first saved for, so it
 *   is handed over as a new response, which makes each worker use its own address (see `asWorker`). */
const VERSION = "v13";
const CACHE = `kinistudio-${VERSION}`;
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith("kinistudio-") || k.startsWith("media-studio-") || k.startsWith("clipmix-")) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// A response with no address of its own: the worker then keeps the address it was started with, "#..." included.
// (A saved response would bring the address of the worker it was first saved for, and that worker's code.)
const asWorker = (res) =>
  new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });

// The editor page is the same HTML for every project, so pages are stored without their query string.
const pageKey = (url) => new Request(url.origin + url.pathname);

// Files shared to the app ("Share" in the gallery or files app): kept for a moment, then the app picks them up.
const SHARED = "kinistudio-shared";
async function takeShare(req) {
  try {
    const form = await req.formData();
    const files = form.getAll("media").filter((f) => typeof f !== "string");
    await caches.delete(SHARED);
    const cache = await caches.open(SHARED);
    await Promise.all(
      files.map((f, i) =>
        cache.put(
          new Request(self.location.origin + "/shared/" + i),
          new Response(f, { headers: { "content-type": f.type || "application/octet-stream", "x-file-name": encodeURIComponent(f.name) } }),
        ),
      ),
    );
    return Response.redirect("/?shared=" + files.length, 303);
  } catch {
    return Response.redirect("/", 303);
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method === "POST" && new URL(req.url).pathname === "/share-target") {
    event.respondWith(takeShare(req));
    return;
  }
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(pageKey(url), copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(pageKey(url))) || (await caches.match(OFFLINE_URL)) || Response.error()),
    );
    return;
  }

  if (url.pathname.startsWith("/icons/")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || Response.error()),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    const worker = req.destination === "worker" || req.destination === "sharedworker";
    event.respondWith(
      caches
        .match(req)
        .then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              if (res.ok) {
                const copy = res.clone();
                caches.open(CACHE).then((c) => c.put(req, copy));
              }
              return res;
            }),
        )
        .then((res) => (worker ? asWorker(res) : res)),
    );
  }
});
