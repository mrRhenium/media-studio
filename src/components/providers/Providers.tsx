"use client";

import { App, ConfigProvider, theme as antdTheme } from "antd";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { ACCENT } from "@/constants/app";

export type ThemeMode = "dark" | "light";

const ThemeContext = createContext<{ theme: ThemeMode; toggle: () => void }>({
  theme: "dark",
  toggle: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export default function Providers({
  children,
  initialTheme,
}: {
  children: React.ReactNode;
  initialTheme: ThemeMode;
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
          algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            colorPrimary: ACCENT,
            colorBgBase: dark ? "#0c0b16" : "#ffffff",
            borderRadius: 14,
            fontSize: 15,
            fontFamily:
              "var(--font-geist-sans), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          },
          components: {
            Button: { controlHeight: 40, controlHeightLG: 48, fontWeight: 600 },
            Input: { controlHeightLG: 48 },
          },
        }}
      >
        <App message={{ top: 12, maxCount: 3, duration: 4 }}>{children}</App>
      </ConfigProvider>
    </ThemeContext.Provider>
  );
}
