import type { Metadata } from "next";
import { Suspense } from "react";
import EditorClient from "@/components/editor/EditorClient";

export const metadata: Metadata = { title: "Editor" };

export default function EditorPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <EditorClient />
    </Suspense>
  );
}
