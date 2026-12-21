"use client";

import MenuOutsideClickGuard from "@/components/providers/MenuOutsideClickGuard";
import { startBackStack } from "@/lib/back-stack";
import {
  FONT_FAMILY_COOKIE,
  FONT_SIZES,
  FONT_SIZE_COOKIE,
  type FontFamilyId,
  type FontSizeId,
} from "@/lib/appearance";
import { App, ConfigProvider, theme as antdTheme } from "antd";
import type { MapToken, SeedToken } from "antd/es/theme/interface";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type ThemeMode = "dark" | "light";

const ThemeContext = createContext<{ theme: ThemeMode; toggle: () => void }>({
  theme: "light",
  toggle: () => {},
});

export const useTheme = () => useContext(ThemeContext);

interface Look {
  size: FontSizeId;
  font: FontFamilyId;
}

/** The saved font size and family, plus `preview` (try a look without saving) and `restore` (drop the trial). */
const AppearanceContext = createContext<{
  saved: Look;
  apply: (look: Look) => void;
  preview: (look: Look) => void;
  restore: () => void;
}>({
  saved: { size: "default", font: "inter" },
  apply: () => {},
  preview: () => {},
  restore: () => {},
});

export const useAppearance = () => useContext(AppearanceContext);

/** Puts a look on <html> (the attributes globals.css reads). The default look has no attribute at all. */
function paint(look: Look) {
  const d = document.documentElement.dataset;
  if (look.size === "default") delete d.fontSize;
  else d.fontSize = look.size;
  if (look.font === "inter") delete d.font;
  else d.font = look.font;
}

export default function Providers({
  children,
  initialTheme,
  brand,
  radius,
  compactRadius,
  fonts,
  initialFontSize,
  initialFontFamily,
}: {
  children: React.ReactNode;
  initialTheme: ThemeMode;
  /** The brand color, read from globals.css on the server (Ant Design needs a real color value). */
  brand: string;
  /** The corner size, read from globals.css on the server. */
  radius: number;
  /** The tighter corner popups keep (`--radius-compact`), read from globals.css on the server. */
  compactRadius: number;
  /** Ant Design font sizes, read from the --fs-* typography tokens in globals.css on the server. */
  fonts: { ui: number; button: number; buttonLg: number };
  initialFontSize: FontSizeId;
  initialFontFamily: FontFamilyId;
}) {
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);

  // Phone Back closes the popup or page on top first (see src/lib/back-stack.ts).
  useEffect(() => startBackStack(), []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", next === "dark" ? "#0c0b16" : "#f7f7f9");
      return next;
    });
  }, []);

  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);

  // Font size and family. `live` is what is on screen (it differs from `saved` while a choice is being tried).
  const [saved, setSaved] = useState<Look>({
    size: initialFontSize,
    font: initialFontFamily,
  });
  const [live, setLive] = useState<Look>(saved);
  const savedRef = useRef(saved);
  const appearance = useMemo(
    () => ({
      saved,
      apply: (look: Look) => {
        savedRef.current = look;
        setSaved(look);
        setLive(look);
        paint(look);
        const year = 31536000;
        document.cookie = `${FONT_SIZE_COOKIE}=${look.size}; path=/; max-age=${year}; samesite=lax`;
        document.cookie = `${FONT_FAMILY_COOKIE}=${look.font}; path=/; max-age=${year}; samesite=lax`;
      },
      preview: (look: Look) => {
        setLive(look);
        paint(look);
      },
      restore: () => {
        setLive(savedRef.current);
        paint(savedRef.current);
      },
    }),
    [saved],
  );
  const scale = FONT_SIZES.find((f) => f.id === live.size)?.scale ?? 1;
  const dark = theme === "dark";

  return (
    <ThemeContext.Provider value={value}>
      <AppearanceContext.Provider value={appearance}>
        <ConfigProvider
          theme={{
            // The dark algorithm darkens the primary color on purpose. Pin it back to the exact brand color so
            // buttons and sliders match the rest of the app in both themes.
            algorithm: dark
              ? [
                  antdTheme.darkAlgorithm,
                  (seed: SeedToken, map?: MapToken) => ({
                    ...(map as MapToken),
                    colorPrimary: seed.colorPrimary,
                  }),
                ]
              : antdTheme.defaultAlgorithm,
            token: {
              colorPrimary: brand,
              colorBgBase: dark ? "#0c0b16" : "#ffffff",
              borderRadius: radius,
              fontSize: Math.round(fonts.ui * scale),
              fontFamily: "var(--app-font)",
            },
            components: {
              Button: {
                controlHeight: 34,
                controlHeightLG: 40,
                fontWeight: 600,
                contentFontSize: Math.round(fonts.button * scale),
                contentFontSizeLG: Math.round(fonts.buttonLg * scale),
              },
              Input: { controlHeightLG: 40 },
              // Popups keep the tighter corners they were designed with (Ant Design's own steps for that base).
              Modal: {
                borderRadiusLG: compactRadius + 2,
                borderRadiusSM: compactRadius - 2,
              },
            },
          }}
        >
          <MenuOutsideClickGuard />
          <App message={{ top: 12, maxCount: 3, duration: 4 }}>{children}</App>
        </ConfigProvider>
      </AppearanceContext.Provider>
    </ThemeContext.Provider>
  );
}
