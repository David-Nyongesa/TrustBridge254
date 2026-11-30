import { Search } from "lucide-react";

import { openCommandPalette } from "./CommandPalette";
import { Kbd } from "./ui";

export default function SearchButton({ tone = "dark" }) {
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      className={`hidden min-h-11 items-center gap-3 rounded-full px-4 text-sm font-semibold lg:flex ${
        tone === "dark"
          ? "bg-white/10 text-sky ring-1 ring-white/15 hover:bg-white/15"
          : "bg-surface text-muted ring-1 ring-line hover:bg-subtle"
      }`}
    >
      <Search size={16} aria-hidden="true" />
      <span className="pr-6">Search or jump to…</span>
      <Kbd className={tone === "dark" ? undefined : "border-line bg-subtle"}>
        {isMac ? "⌘" : "Ctrl"} K
      </Kbd>
    </button>
  );
}
