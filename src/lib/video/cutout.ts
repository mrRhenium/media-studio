import type { CutoutIn, CutoutOut } from "@/workers/cutout.worker";

/**
 * Taking the background away from a picture on top, so only the subject is left. The work is done by a worker
 * (see src/workers/cutout.worker.ts) that is started for the job and let go after it, because a picture is cut
 * out now and then rather than all the time.
 */

/** How long the download may go without any sign of life before it is given up on. */
const STALL_MS = 25000;
/** The model is let go this long after the last picture, so the phone has its memory back. */
const IDLE_MS = 60000;

let worker: Worker | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let busy = false;

function start(): Worker {
  clearTimeout(idle);
  worker ??= new Worker(
    new URL("../../workers/cutout.worker.ts", import.meta.url),
    { type: "module" },
  );
  return worker;
}

/** Stops the worker; the model goes with it. */
export function releaseCutout() {
  clearTimeout(idle);
  worker?.terminate();
  worker = null;
}

/** Lets it go after a while unused. */
function rest() {
  clearTimeout(idle);
  idle = setTimeout(() => {
    if (!busy) releaseCutout();
  }, IDLE_MS);
}

const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

/**
 * The picture with its background taken away, as a PNG. `status` says what is happening; the first time it is
 * used it downloads the model (about 6 MB), after which it works offline.
 */
export function cutOutBackground(
  picture: Blob,
  status: (message: string) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  if (busy)
    return Promise.reject(
      new Error("One picture is already being cut out. Please wait for it."),
    );
  busy = true;
  const w = start();
  return new Promise<Blob>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (fn: () => void) => {
      clearTimeout(timer);
      w.onmessage = null;
      w.onerror = null;
      signal?.removeEventListener("abort", stop);
      busy = false;
      fn();
    };
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        releaseCutout();
        done(() =>
          reject(
            new Error(
              "The cut-out tool is not downloading. Check your internet connection (it needs to reach huggingface.co once) and try again.",
            ),
          ),
        );
      }, STALL_MS);
    };
    function stop() {
      releaseCutout();
      done(() => reject(new DOMException("Cancelled", "AbortError")));
    }
    signal?.addEventListener("abort", stop);
    w.onmessage = (m: MessageEvent<CutoutOut>) => {
      const d = m.data;
      if (d.type === "up") return;
      arm();
      if (d.type === "download")
        status(
          `Downloading the cut-out model… ${mb(d.loaded)} of ${mb(d.total)}`,
        );
      else if (d.type === "alive") status("Loading the cut-out model…");
      else if (d.type === "error") done(() => reject(new Error(d.message)));
      else if (d.type === "done") {
        rest();
        done(() => resolve(d.picture));
      }
    };
    w.onerror = (e) =>
      done(() => {
        releaseCutout();
        reject(new Error(e.message || "The cut-out tool stopped."));
      });
    arm();
    status("Starting the cut-out tool…");
    w.postMessage({ type: "cut", picture } satisfies CutoutIn);
  });
}
