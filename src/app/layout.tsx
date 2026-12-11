import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import {
  Bebas_Neue,
  Caveat,
  Inter,
  Nunito,
  Pacifico,
  Playfair_Display,
  Poppins,
  Space_Mono,
} from "next/font/google";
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

// The one font for the whole app (loaded and served with the app, so it also works offline).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

// Extra fonts for text on videos. They are only downloaded when a text uses one, and are cached for offline use.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
  preload: false,
});
const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-playfair",
  display: "swap",
  preload: false,
});
const bebas = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-bebas",
  display: "swap",
  preload: false,
});
const pacifico = Pacifico({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-pacifico",
  display: "swap",
  preload: false,
});
const caveat = Caveat({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-caveat",
  display: "swap",
  preload: false,
});
const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
  preload: false,
});
const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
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
      className={[inter, ...textFonts].map((f) => f.variable).join(" ")}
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
