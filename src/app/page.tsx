import HomeContent from "@/components/projects/HomeContent";
import BottomNav from "@/components/layout/BottomNav";
import SiteHeader from "@/components/layout/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4 sm:px-6">
        <HomeContent />
      </main>
      <BottomNav />
    </>
  );
}
