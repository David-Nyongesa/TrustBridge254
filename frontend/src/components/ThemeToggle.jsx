import { Moon, Sun } from "lucide-react";

import { useTheme } from "../lib/theme";
import { IconButton } from "./ui";

export default function ThemeToggle({ className = "" }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <IconButton
      label={dark ? "Switch to light mode" : "Switch to dark mode"}
      icon={dark ? Sun : Moon}
      onClick={toggle}
      className={className}
    />
  );
}
