import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import EditorClient from "@/components/editor/EditorClient";
import { VIDEO_ENABLED } from "@/lib/features";

export const metadata: Metadata = { title: "Video editor" };

export default function VideoEditorPage() {
  // Not released yet: the page doesn't exist until NEXT_PUBLIC_ENABLE_VIDEO=true.
  if (!VIDEO_ENABLED) notFound();
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <EditorClient kind="video" />
    </Suspense>
  );
}
