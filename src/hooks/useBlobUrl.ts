import { useEffect, useState } from "react";

/**
 * A link a picture tag can show, made from a stored picture (a video's cover). It is a small data link, so there
 * is nothing to give back later. Null until it is ready, and when there is no picture.
 */
export function useBlobUrl(blob: Blob | null | undefined): string | null {
  const [made, setMade] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!blob) return;
    let alive = true;
    const reader = new FileReader();
    reader.onload = () => {
      if (alive && typeof reader.result === "string")
        setMade({ blob, url: reader.result });
    };
    reader.readAsDataURL(blob);
    return () => {
      alive = false;
    };
  }, [blob]);
  return blob && made?.blob === blob ? made.url : null;
}
