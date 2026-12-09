import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Geist, Outfit } from "next/font/google";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import Providers from "@/components/providers/Providers";
import { getBrandColor, getRadius } from "@/lib/brand";
import ServiceWorkerRegister from "@/components/pwa/ServiceWorkerRegister";
import { APP_NAME, APP_TAGLINE } from "@/constants/app";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Used only for the app name in the header.
const brandFont = Outfit({
  variable: "--font-brand",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} – ${APP_TAGLINE}`,
    template: `%s · ${APP_NAME}`,
  },
  description:
    "Cut, arrange and merge music, voice recordings and ringtones right on your phone. Everything stays on your device.",
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export async function generateViewport(): Promise<Viewport> {
  // Light unless the user has chosen dark in App Theme.
  const light = (await cookies()).get("theme")?.value !== "dark";
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: light ? "#f5f4fb" : "#0c0b16",
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";

  return (
    <html lang="en" className={`${geistSans.variable} ${brandFont.variable}`} data-theme={theme} suppressHydrationWarning>
      <body>
        <AntdRegistry>
          <Providers initialTheme={theme} brand={getBrandColor()} radius={getRadius()}>{children}</Providers>
        </AntdRegistry>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
