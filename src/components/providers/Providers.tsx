"use client";

import MenuOutsideClickGuard from "@/components/providers/MenuOutsideClickGuard";
import { App, ConfigProvider, theme as antdTheme } from "antd";
import type { MapToken, SeedToken } from "antd/es/theme/interface";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

export type ThemeMode = "dark" | "light";

const ThemeContext = createContext<{ theme: ThemeMode; toggle: () => void }>({
  theme: "light",
  toggle: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export default function Providers({
  children,
  initialTheme,
  brand,
  radius,
  fonts,
}: {
  children: React.ReactNode;
  initialTheme: ThemeMode;
  /** The brand color, read from globals.css on the server (Ant Design needs a real color value). */
  brand: string;
  /** The corner size, read from globals.css on the server. */
  radius: number;
  /** Ant Design font sizes, read from the --fs-* typography tokens in globals.css on the server. */
  fonts: { ui: number; button: number; buttonLg: number };
}) {
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", next === "dark" ? "#0c0b16" : "#f5f4fb");
      return next;
    });
  }, []);

  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  const dark = theme === "dark";

  return (
    <ThemeContext.Provider value={value}>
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
            fontSize: fonts.ui,
            fontFamily:
              "var(--font-inter), 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          },
          components: {
            Button: {
              controlHeight: 38,
              controlHeightLG: 44,
              fontWeight: 600,
              contentFontSize: fonts.button,
              contentFontSizeLG: fonts.buttonLg,
            },
            Input: { controlHeightLG: 44 },
          },
        }}
      >
        <MenuOutsideClickGuard />
        <App message={{ top: 12, maxCount: 3, duration: 4 }}>{children}</App>
      </ConfigProvider>
    </ThemeContext.Provider>
  );
}
