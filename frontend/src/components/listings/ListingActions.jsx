import { Archive, Pause, Play, Send } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import { toast } from "../../lib/toast";
import { Alert, Button, CloseButton, Modal } from "../ui";

const ACTIONS = {
  draft: [["submit", "Send for review", "gold", Send, "Sent for review."]],
  rejected: [["submit", "Send for review again", "gold", Send, "Sent for review."]],
  active: [["pause", "Pause", "outline", Pause, "Paused. It no longer shows in search."]],
  paused: [["resume", "Show in search again", "royal", Play, "Live again."]],
};

export default function ListingActions({ listing, onChange }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  async function run(action, success) {
    setBusy(action);
    setError("");
    try {
      onChange(await api(`/api/listings/${listing.id}/${action}`, { method: "POST" }));
      toast.success(success);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(null);
      setConfirming(false);
    }
  }

  if (listing.status === "archived") return null;
  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        {(ACTIONS[listing.status] || []).map(([action, label, variant, Icon, success]) => (
          <Button
            key={action}
            variant={variant}
            icon={Icon}
            busy={busy === action}
            onClick={() => run(action, success)}
          >
            {label}
          </Button>
        ))}
        <Button variant="ghost" icon={Archive} onClick={() => setConfirming(true)}>
          Archive
        </Button>
      </div>
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        label="Archive listing"
        className="max-w-md"
      >
        <div className="flex flex-col gap-5 p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-heading">Archive this listing?</h2>
              <p className="mt-1 text-sm text-muted">
                It leaves search for good and cannot be edited. Its history is kept.
              </p>
            </div>
            <CloseButton onClick={() => setConfirming(false)} />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              icon={Archive}
              busy={busy === "archive"}
              onClick={() => run("archive", "Archived.")}
            >
              Archive listing
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
