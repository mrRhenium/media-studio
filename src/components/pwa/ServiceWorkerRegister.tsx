"use client";

import { useEffect } from "react";

/** Registers the service worker in production only, so dev never serves stale files. */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      /* installing the app just won't be offered */
    });
  }, []);
  return null;
}
