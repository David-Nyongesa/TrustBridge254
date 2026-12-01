import { Share2 } from "lucide-react";
import { useLocation } from "react-router-dom";

import { toast } from "../lib/toast";

export default function ShareButton({ title, className = "" }) {
  const location = useLocation();

  async function share() {
    const url = `${window.location.origin}${location.pathname}${location.search}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // Closing the share sheet rejects; nothing to report.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-surface px-4 font-bold text-heading ring-1 ring-line transition hover:bg-subtle ${className}`}
    >
      <Share2 size={20} aria-hidden="true" />
      Share
    </button>
  );
}
