import type { Metadata } from "next";
import BottomNav from "@/components/layout/BottomNav";
import MoreContent from "@/components/more/MoreContent";

export const metadata: Metadata = { title: "More" };

export default function MorePage() {
  return (
    <>
      <MoreContent />
      <BottomNav />
    </>
  );
}
