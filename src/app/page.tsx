import HomeContent from "@/components/projects/HomeContent";
import SiteHeader from "@/components/layout/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-4 pb-12 pt-4 sm:px-6">
        <HomeContent />
      </main>
    </>
  );
}
