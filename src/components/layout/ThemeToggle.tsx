"use client";

import { MoonFilled, SunFilled } from "@ant-design/icons";
import { Button, Tooltip } from "antd";
import { useTheme } from "@/components/providers/Providers";

export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <Tooltip title={label} placement="bottomRight">
      <Button
        shape="circle"
        onClick={toggle}
        aria-label={label}
        icon={isDark ? <SunFilled style={{ color: "#fadb14" }} /> : <MoonFilled style={{ color: "#6a5cff" }} />}
      />
    </Tooltip>
  );
}
