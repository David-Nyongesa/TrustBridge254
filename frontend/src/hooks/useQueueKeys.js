import { useEffect } from "react";

/* J and K move through a review queue, unless the person is typing. */
export default function useQueueKeys(items, selectedId, onSelect) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest("input, textarea, select, [role=dialog]")) return;
      const key = event.key.toLowerCase();
      if (key !== "j" && key !== "k") return;
      const index = items.findIndex((item) => item.id === selectedId);
      const next = items[index + (key === "j" ? 1 : -1)];
      if (next) onSelect(next.id);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [items, selectedId, onSelect]);
}
