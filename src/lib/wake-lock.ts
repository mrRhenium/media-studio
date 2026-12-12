/**
 * Keeps the screen on while something long runs (an export), because a phone that turns its screen off
 * pauses the work. The browser lets go of the lock whenever the page is hidden, so it is asked for again
 * when the page comes back. Returns a function that gives the lock up. Quietly does nothing where the
 * browser has no Wake Lock.
 */
export async function keepAwake(): Promise<() => void> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator))
    return () => {};
  let lock: WakeLockSentinel | null = null;
  let done = false;
  const take = async () => {
    try {
      lock = await navigator.wakeLock.request("screen");
    } catch {
      lock = null; // not allowed right now (low battery, hidden page); carry on without it
    }
  };
  const back = () => {
    if (!done && document.visibilityState === "visible") void take();
  };
  document.addEventListener("visibilitychange", back);
  await take();
  return () => {
    done = true;
    document.removeEventListener("visibilitychange", back);
    void lock?.release().catch(() => {});
    lock = null;
  };
}
