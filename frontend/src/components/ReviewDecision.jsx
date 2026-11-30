import { Check, X } from "lucide-react";
import { useState } from "react";

import { toast } from "../lib/toast";
import { Alert, Button, Field } from "./ui";

export default function ReviewDecision({
  approveLabel,
  reasons = [],
  onApprove,
  onReject,
  approveDisabled,
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");

  async function run(kind, action, success) {
    setBusy(kind);
    setError("");
    try {
      await action();
      setReason("");
      toast.success(success);
    } catch (failure) {
      setError(failure.details?.reason || failure.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-6">
      {error && <Alert tone="error">{error}</Alert>}
      {reasons.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Common reasons">
          {reasons.map((text) => (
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
      )}
      <Field
        as="textarea"
        rows={3}
        label="Reason the owner will see (needed to reject)"
        placeholder="For example: the insurance certificate is for another vehicle."
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="gold"
          icon={Check}
          busy={busy === "approve"}
          disabled={approveDisabled}
          onClick={() => run("approve", onApprove, "Approved.")}
        >
          {approveLabel}
        </Button>
        <Button
          variant="danger"
          icon={X}
          busy={busy === "reject"}
          disabled={reason.trim().length < 5}
          onClick={() =>
            run("reject", () => onReject(reason.trim()), "Rejected. The owner has been told why.")
          }
        >
          Reject
        </Button>
        <span className="text-sm text-muted">Your decision and reason go to the audit log.</span>
      </div>
    </div>
  );
}
