import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import Providers from "@/components/providers/Providers";
import { getBrandColor, getFontSizes, getRadius } from "@/lib/brand";
import ServiceWorkerRegister from "@/components/pwa/ServiceWorkerRegister";
import { APP_NAME, APP_TAGLINE } from "@/constants/app";
import {
  FONT_FAMILY_COOKIE,
  FONT_SIZE_COOKIE,
  asFontFamily,
  asFontSize,
} from "@/lib/appearance";
import "./globals.css";

// Every font is bundled with the app (src/fonts), so builds and offline use never depend on Google Fonts.
// The main font is one variable file; the extra fonts for text on videos are only downloaded when a text uses one.
const inter = localFont({
  src: "../fonts/inter-latin-wght.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

// The app name's own font, Righteous (a small file, loaded right away so the name never jumps).
const brandFont = localFont({
  src: "../fonts/righteous-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-brand",
  display: "swap",
});
const poppins = localFont({
  src: [
    { path: "../fonts/poppins-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/poppins-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/poppins-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/poppins-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-poppins",
  display: "swap",
  preload: false,
});
const playfair = localFont({
  src: [
    { path: "../fonts/playfair-display-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/playfair-display-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-playfair",
  display: "swap",
  preload: false,
});
const bebas = localFont({
  src: [
    { path: "../fonts/bebas-neue-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-bebas",
  display: "swap",
  preload: false,
});
const pacifico = localFont({
  src: [
    { path: "../fonts/pacifico-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-pacifico",
  display: "swap",
  preload: false,
});
const caveat = localFont({
  src: [
    { path: "../fonts/caveat-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/caveat-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-caveat",
  display: "swap",
  preload: false,
});
const spaceMono = localFont({
  src: [
    { path: "../fonts/space-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/space-mono-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-space-mono",
  display: "swap",
  preload: false,
});
const nunito = localFont({
  src: [
    { path: "../fonts/nunito-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/nunito-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/nunito-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/nunito-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "../fonts/nunito-latin-800-normal.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-nunito",
  display: "swap",
  preload: false,
});
const textFonts = [
  nunito,
  poppins,
  playfair,
  bebas,
  pacifico,
  caveat,
  spaceMono,
];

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

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  const theme = jar.get("theme")?.value === "dark" ? "dark" : "light";
  const fontSize = asFontSize(jar.get(FONT_SIZE_COOKIE)?.value);
  const fontFamily = asFontFamily(jar.get(FONT_FAMILY_COOKIE)?.value);

  return (
    <html
      lang="en"
      className={[inter, brandFont, ...textFonts].map((f) => f.variable).join(" ")}
      data-theme={theme}
      data-font-size={fontSize === "default" ? undefined : fontSize}
      data-font={fontFamily === "inter" ? undefined : fontFamily}
      suppressHydrationWarning
    >
      <body>
        <AntdRegistry>
          <Providers
            initialTheme={theme}
            brand={getBrandColor()}
            radius={getRadius()}
            fonts={getFontSizes()}
            initialFontSize={fontSize}
            initialFontFamily={fontFamily}
          >
            {children}
          </Providers>
        </AntdRegistry>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
