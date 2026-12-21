import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import Providers from "@/components/providers/Providers";
import {
  getBrandColor,
  getCompactRadius,
  getFontSizes,
  getRadius,
} from "@/lib/brand";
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

// The app name's own font, Sora (a small file, loaded right away so the name never jumps).
const brandFont = localFont({
  src: [
    {
      path: "../fonts/sora-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../fonts/sora-latin-700-normal.woff2",
      weight: "700",
      style: "normal",
    },
  ],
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
const montserrat = localFont({
  src: [
    { path: "../fonts/montserrat-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/montserrat-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-montserrat",
  display: "swap",
  preload: false,
});
const oswald = localFont({
  src: [
    { path: "../fonts/oswald-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/oswald-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-oswald",
  display: "swap",
  preload: false,
});
const lato = localFont({
  src: [
    { path: "../fonts/lato-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/lato-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-lato",
  display: "swap",
  preload: false,
});
const raleway = localFont({
  src: [
    { path: "../fonts/raleway-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/raleway-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-raleway",
  display: "swap",
  preload: false,
});
const rubik = localFont({
  src: [
    { path: "../fonts/rubik-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/rubik-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-rubik",
  display: "swap",
  preload: false,
});
const josefinSans = localFont({
  src: [
    { path: "../fonts/josefin-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/josefin-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-josefin-sans",
  display: "swap",
  preload: false,
});
const comfortaa = localFont({
  src: [
    { path: "../fonts/comfortaa-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/comfortaa-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-comfortaa",
  display: "swap",
  preload: false,
});
const anton = localFont({
  src: [
    { path: "../fonts/anton-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-anton",
  display: "swap",
  preload: false,
});
const archivoBlack = localFont({
  src: [
    { path: "../fonts/archivo-black-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-archivo-black",
  display: "swap",
  preload: false,
});
const merriweather = localFont({
  src: [
    { path: "../fonts/merriweather-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/merriweather-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-merriweather",
  display: "swap",
  preload: false,
});
const lora = localFont({
  src: [
    { path: "../fonts/lora-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/lora-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-lora",
  display: "swap",
  preload: false,
});
const abrilFatface = localFont({
  src: [
    { path: "../fonts/abril-fatface-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-abril-fatface",
  display: "swap",
  preload: false,
});
const lobster = localFont({
  src: [
    { path: "../fonts/lobster-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-lobster",
  display: "swap",
  preload: false,
});
const bungee = localFont({
  src: [
    { path: "../fonts/bungee-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-bungee",
  display: "swap",
  preload: false,
});
const alfaSlab = localFont({
  src: [
    { path: "../fonts/alfa-slab-one-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-alfa-slab-one",
  display: "swap",
  preload: false,
});
const luckiestGuy = localFont({
  src: [
    { path: "../fonts/luckiest-guy-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-luckiest-guy",
  display: "swap",
  preload: false,
});
const permanentMarker = localFont({
  src: [
    { path: "../fonts/permanent-marker-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-permanent-marker",
  display: "swap",
  preload: false,
});
const bangers = localFont({
  src: [
    { path: "../fonts/bangers-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-bangers",
  display: "swap",
  preload: false,
});
const shrikhand = localFont({
  src: [
    { path: "../fonts/shrikhand-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-shrikhand",
  display: "swap",
  preload: false,
});
const titanOne = localFont({
  src: [
    { path: "../fonts/titan-one-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-titan-one",
  display: "swap",
  preload: false,
});
const dancingScript = localFont({
  src: [
    { path: "../fonts/dancing-script-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/dancing-script-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-dancing-script",
  display: "swap",
  preload: false,
});
const satisfy = localFont({
  src: [
    { path: "../fonts/satisfy-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-satisfy",
  display: "swap",
  preload: false,
});
const indieFlower = localFont({
  src: [
    { path: "../fonts/indie-flower-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-indie-flower",
  display: "swap",
  preload: false,
});
const greatVibes = localFont({
  src: [
    { path: "../fonts/great-vibes-latin-400-normal.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-great-vibes",
  display: "swap",
  preload: false,
});
const courierPrime = localFont({
  src: [
    { path: "../fonts/courier-prime-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/courier-prime-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-courier-prime",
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
  montserrat,
  oswald,
  lato,
  raleway,
  rubik,
  josefinSans,
  comfortaa,
  anton,
  archivoBlack,
  merriweather,
  lora,
  abrilFatface,
  lobster,
  bungee,
  alfaSlab,
  luckiestGuy,
  permanentMarker,
  bangers,
  shrikhand,
  titanOne,
  dancingScript,
  satisfy,
  indieFlower,
  greatVibes,
  courierPrime,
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
    themeColor: light ? "#f7f7f9" : "#0c0b16",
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
            compactRadius={getCompactRadius()}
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
