import Image from "next/image";
import Link from "next/link";
import InstallButton from "@/components/pwa/InstallButton";
import { APP_NAME, POWERED_BY } from "@/constants/app";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          aria-label={`${APP_NAME} home`}
        >
          {/* Served as-is (not through the image optimizer): the optimizer keeps old copies for hours after the file changes. */}
          <Image
            src="/icons/icon-192.png"
            alt=""
            width={36}
            height={36}
            priority
            unoptimized
            className="h-9 w-9 rounded-[22%]"
          />
          <span className="flex flex-col leading-none">
            <span className="font-brand text-site-brand font-semibold leading-[1.1] tracking-tight text-fg">
              {APP_NAME}
            </span>
            <span className="mt-px whitespace-nowrap text-site-tagline font-medium leading-tight tracking-wide text-muted">
              {POWERED_BY}
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <InstallButton />
        </div>
      </div>
    </header>
  );
}
