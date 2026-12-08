import type { Metadata } from "next";
import BottomNav from "@/components/layout/BottomNav";
import SettingsContent from "@/components/settings/SettingsContent";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <SettingsContent />
      <BottomNav />
    </>
  );
}
