"use client";

import { useCallback, useEffect, useState } from "react";
import { listCategories } from "@/lib/storage/categories";
import type { Category } from "@/types";

/** Loads the user's categories once, and again whenever `reload` is called. */
export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let cancelled = false;
    listCategories()
      .then((list) => !cancelled && setCategories(list))
      .catch(() => !cancelled && setCategories([]));
    return () => {
      cancelled = true;
    };
  }, [version]);
  return { categories, reload };
}
