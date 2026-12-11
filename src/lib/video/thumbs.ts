"use client";

import { useEffect, useRef, useState } from "react";
import { getFileMeta } from "@/lib/storage/file-store";

/**
 * The filmstrip pictures of each video file, as image addresses ready for <img>. Loaded once per file and
 * released when the screen closes.
 */
export function useThumbs(fileIds: string[], enabled: boolean) {
  const [map, setMap] = useState<Record<string, string[]>>({});
  const urls = useRef<string[]>([]);
  const asked = useRef(new Set<string>());
  const alive = useRef(true);
  const key = [...new Set(fileIds)].sort().join("|");

  useEffect(() => {
    if (!enabled) return;
    for (const id of key ? key.split("|") : []) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      getFileMeta(id)
        .then((meta) => {
          if (!alive.current || !meta?.thumbs?.length) return;
          const made = meta.thumbs.map((b) => URL.createObjectURL(b));
          urls.current.push(...made);
          setMap((prev) => ({ ...prev, [id]: made }));
        })
        .catch(() => asked.current.delete(id));
    }
  }, [key, enabled]);

  useEffect(() => {
    alive.current = true;
    const all = urls.current;
    return () => {
      alive.current = false;
      for (const u of all) URL.revokeObjectURL(u);
    };
  }, []);

  return map;
}
