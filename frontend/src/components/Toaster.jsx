import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useEffect, useState } from "react";

import { subscribe } from "../lib/toast";

const TONES = {
  success: [CircleCheck, "text-ok-ink"],
  error: [CircleAlert, "text-danger"],
  info: [Info, "text-accent"],
};

export default function Toaster() {
  const [items, setItems] = useState([]);

  useEffect(
    () =>
      subscribe((item) => {
        setItems((current) => [...current.slice(-3), item]);
        setTimeout(
          () => setItems((current) => current.filter((i) => i.id !== item.id)),
          item.duration,
        );
      }),
    [],
  );

  const dismiss = (id) => setItems((current) => current.filter((i) => i.id !== id));

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:right-6 md:bottom-6 md:left-auto md:items-end"
    >
      {items.map((item) => {
        const [Icon, colour] = TONES[item.tone];
        return (
          <div
            key={item.id}
            role={item.tone === "error" ? "alert" : "status"}
            className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-lift"
          >
            <Icon size={20} className={`mt-px flex-none ${colour}`} aria-hidden="true" />
            <p className="flex-1 text-[15px] font-semibold text-ink">{item.message}</p>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismiss(item.id)}
              className="rounded-lg p-1 text-muted hover:bg-subtle"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
