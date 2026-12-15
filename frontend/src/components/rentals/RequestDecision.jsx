import { Check, X } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import { toast } from "../../lib/toast";
import { Alert, Button, Field } from "../ui";

const REASONS = [
  "The dates are no longer free.",
  "I have chosen another applicant.",
  "I need more details about the driver.",
  "The place is not available to let.",
];

export default function RequestDecision({ request, onDecided }) {
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");

  async function run(kind, body) {
    setBusy(kind);
    setError("");
    try {
      const updated = await api(`/api/rental-requests/${request.id}/${kind}`, {
        method: "POST",
        body,
      });
      toast.success(
        kind === "approve"
          ? "Approved. Draft the agreement next."
          : "Declined. The renter was told why.",
      );
      onDecided(updated);
    } catch (failure) {
      setError(failure.details?.reason || failure.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-5 border-t border-line pt-6">
      {error && <Alert tone="error">{error}</Alert>}
      <Field
        as="textarea"
        rows={2}
        label="Note to the renter (optional)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <Button
        variant="gold"
        icon={Check}
        busy={busy === "approve"}
        onClick={() => run("approve", { note: note.trim() || null })}
      >
        Approve request
      </Button>

      <div className="flex flex-col gap-3 border-t border-line pt-5">
        <div className="flex flex-wrap gap-2" aria-label="Common reasons">
          {REASONS.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => setReason(text)}
              className="rounded-full bg-subtle px-3 py-1.5 text-sm font-semibold text-ink ring-1 ring-line hover:ring-link"
            >
              {text}
            </button>
          ))}
        </div>
        <Field
          as="textarea"
          rows={2}
          label="Reason the renter will see (needed to decline)"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <Button
          variant="danger"
          icon={X}
          busy={busy === "reject"}
          disabled={reason.trim().length < 5}
          onClick={() => run("reject", { reason: reason.trim() })}
        >
          Decline request
        </Button>
      </div>
    </div>
  );
}
