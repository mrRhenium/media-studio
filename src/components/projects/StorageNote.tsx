"use client";

import { LockOutlined } from "@ant-design/icons";
import { useEffect, useState } from "react";
import { storageEstimate } from "@/lib/storage/space";
import { totalUsedBytes } from "@/lib/storage/projects";
import { formatBytes } from "@/lib/utils/format";

/** "Using 85 MB on this phone" plus the privacy promise. */
export default function StorageNote({ refreshKey }: { refreshKey: number }) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [used, est] = await Promise.all([
          totalUsedBytes(),
          storageEstimate(),
        ]);
        if (cancelled) return;
        setText(
          `Using ${formatBytes(used)} on this phone${est ? ` · about ${formatBytes(est.free)} free` : ""}`,
        );
      } catch {
        if (!cancelled) setText(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <div className="flex flex-col items-center gap-1 px-4 text-center text-hint leading-xs text-muted">
      {text && <div>{text}</div>}
      <div>
        <LockOutlined /> Your audio never leaves this phone.
      </div>
    </div>
  );
}
