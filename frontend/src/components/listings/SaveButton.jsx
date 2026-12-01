import { Heart } from "lucide-react";

import { useShortlist } from "../../lib/idStore";
import { toast } from "../../lib/toast";

export default function SaveButton({ listing, variant = "icon", className = "" }) {
  const shortlist = useShortlist();
  const saved = shortlist.has(listing.id);

  function onClick(event) {
    event.preventDefault();
    event.stopPropagation();
    shortlist.toggle(listing.id);
    if (saved) toast.info("Removed from your shortlist.");
    else toast.success("Saved to your shortlist.");
  }

  const heart = (
    <Heart
      size={variant === "icon" ? 18 : 20}
      aria-hidden="true"
      className={`transition-transform duration-200 ${saved ? "scale-110 fill-current" : ""}`}
    />
  );

  if (variant === "icon") {
    return (
      <button
        type="button"
        aria-pressed={saved}
        aria-label={`Save ${listing.title}`}
        onClick={onClick}
        className={`z-10 flex h-10 w-10 items-center justify-center rounded-full shadow-card backdrop-blur transition hover:scale-105 active:scale-95 ${
          saved ? "bg-white text-danger" : "bg-white/85 text-royal hover:bg-white"
        } ${className}`}
      >
        {heart}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Save ${listing.title}`}
      onClick={onClick}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-bold ring-1 transition ${
        saved
          ? "bg-danger-tint text-danger ring-danger/30"
          : "bg-surface text-heading ring-line hover:bg-subtle"
      } ${className}`}
    >
      {heart}
      {saved ? "Saved" : "Save"}
    </button>
  );
}
