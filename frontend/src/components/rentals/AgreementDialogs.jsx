import { Ban, CalendarX2, PenLine } from "lucide-react";
import { useState } from "react";

import { api, fieldErrors } from "../../api/client";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";
import { addDays } from "../../utils/format";
import { formatDay, formatKES } from "../../utils/format";
import { Alert, Button, Checkbox, CloseButton, Field, Loading, Modal } from "../ui";

function Frame({ open, onClose, label, children }) {
  return (
    <Modal open={open} onClose={onClose} label={label} className="max-w-lg">
      <div className="flex flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-extrabold text-heading">{label}</h2>
          <CloseButton onClick={onClose} />
        </div>
        {children}
      </div>
    </Modal>
  );
}

function useAction(action, success, onDone, onClose) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState({});
  async function run() {
    setBusy(true);
    setError("");
    setErrors({});
    try {
      onDone(await action());
      toast.success(success);
      onClose();
    } catch (failure) {
      setError(failure.message);
      setErrors(fieldErrors(failure));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, errors, run };
}

export function SignDialog({ agreement, open, onClose, onChanged }) {
  const [name, setName] = useState("");
  const [read, setRead] = useState(false);
  const { busy, error, errors, run } = useAction(
    () =>
      api(`/api/agreements/${agreement.id}/sign`, {
        method: "POST",
        body: { typed_name: name },
      }),
    "Signed.",
    onChanged,
    onClose,
  );
  return (
    <Frame open={open} onClose={onClose} label="Sign the agreement">
      <p className="text-muted">
        Type your full name exactly as it appears on your account. We record your name, the time and
        the network address you typed it from.
      </p>
      {error && !errors.typed_name && <Alert tone="error">{error}</Alert>}
      <Field
        label="Your full name"
        icon={PenLine}
        autoComplete="name"
        value={name}
        error={errors.typed_name}
        onChange={(event) => setName(event.target.value)}
      />
      <Checkbox
        label={`I have read agreement ${agreement.number} and I agree to it.`}
        checked={read}
        onChange={(event) => setRead(event.target.checked)}
      />
      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          Not yet
        </Button>
        <Button variant="gold" busy={busy} disabled={!read || name.trim().length < 2} onClick={run}>
          Sign agreement
        </Button>
      </div>
    </Frame>
  );
}

export function CancelDialog({ agreement, open, onClose, onChanged }) {
  const preview = useResource(open ? `/api/agreements/${agreement.id}/cancellation` : null);
  const [reason, setReason] = useState("");
  const { busy, error, errors, run } = useAction(
    () =>
      api(`/api/agreements/${agreement.id}/cancel`, { method: "POST", body: { reason } }).then(
        (result) => result.agreement,
      ),
    "Agreement cancelled.",
    onChanged,
    onClose,
  );
  const terms = preview.data;
  return (
    <Frame open={open} onClose={onClose} label="Cancel the agreement">
      {preview.error && <Alert tone="error">{preview.error.message}</Alert>}
      {!terms && !preview.error && <Loading label="Checking the cancellation policy…" rows={2} />}
      {terms && (
        <div className="flex flex-col gap-2 rounded-2xl bg-subtle p-4 text-[15px]">
          <p className="font-bold text-heading">{terms.policy_text}</p>
          <p className="text-ink">
            {terms.cancelled_by === "owner"
              ? "When the owner cancels, the renter is refunded in full."
              : `Cancelling now returns ${terms.refund_percent}% of the first payment (${formatKES(
                  terms.refund_amount,
                )}). The deposit of ${formatKES(terms.deposit_returned)} is returned in full.`}
          </p>
          <p className="text-sm text-muted">Refunds apply to money already paid.</p>
        </div>
      )}
      {error && !errors.reason && <Alert tone="error">{error}</Alert>}
      <Field
        as="textarea"
        rows={3}
        label="Why are you cancelling? The other side sees this."
        value={reason}
        error={errors.reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          Keep the agreement
        </Button>
        <Button
          variant="danger"
          icon={Ban}
          busy={busy}
          disabled={reason.trim().length < 5}
          onClick={run}
        >
          Cancel agreement
        </Button>
      </div>
    </Frame>
  );
}

export function NoticeDialog({ agreement, open, onClose, onChanged }) {
  const today = new Date().toISOString().slice(0, 10);
  const earliest = addDays(today, agreement.notice_days);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const { busy, error, errors, run } = useAction(
    () =>
      api(`/api/agreements/${agreement.id}/notice`, {
        method: "POST",
        body: { move_out_date: date, reason: reason || null },
      }),
    "Notice given.",
    onChanged,
    onClose,
  );
  return (
    <Frame open={open} onClose={onClose} label="Give notice">
      <p className="text-muted">
        This tenancy needs {agreement.notice_days} days&apos; notice. The earliest move-out day is{" "}
        <b className="text-heading">{formatDay(earliest)}</b>.
      </p>
      {error && !errors.move_out_date && <Alert tone="error">{error}</Alert>}
      <Field
        type="date"
        label="Move-out day"
        min={earliest}
        icon={CalendarX2}
        value={date}
        error={errors.move_out_date}
        onChange={(event) => setDate(event.target.value)}
      />
      <Field
        as="textarea"
        rows={2}
        label="Reason (optional)"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
        <Button variant="royal" busy={busy} disabled={!date} onClick={run}>
          Give notice
        </Button>
      </div>
    </Frame>
  );
}
