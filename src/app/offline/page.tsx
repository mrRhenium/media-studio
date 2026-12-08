import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-24 text-center">
      <div className="text-5xl" aria-hidden>
        📡
      </div>
      <h1 className="m-0 text-2xl font-bold text-fg">You&apos;re offline</h1>
      <p className="m-0 text-muted">
        This page hasn&apos;t been saved for offline use yet. Open the app once while online, then it works without
        internet.
      </p>
      <Link href="/" className="mt-2 rounded-full bg-brand px-6 py-3 font-semibold !text-brand-contrast no-underline">
        Try again
      </Link>
    </div>
  );
}
