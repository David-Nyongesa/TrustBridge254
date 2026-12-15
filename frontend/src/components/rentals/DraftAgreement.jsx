import { FileText } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { api } from "../../api/client";
import useForm from "../../hooks/useForm";
import { toast } from "../../lib/toast";
import { POLICY_LABELS } from "../../utils/labels";
import { Alert, Button, Field } from "../ui";

const POLICY_HINT = {
  flexible: "Full refund up to 48 hours before the start; half after.",
  moderate: "Full refund up to 7 days before, half up to 48 hours before.",
  strict: "Half refund up to 14 days before, nothing after.",
};

export default function DraftAgreement({ request }) {
  const navigate = useNavigate();
  const isTenancy = request.kind === "tenancy";
  const form = useForm({
    due_day: "",
    grace_days: "5",
    late_fee: "0",
    notice_days: "30",
    billing_cycle: "daily",
    cancellation_policy: isTenancy ? "moderate" : "flexible",
  });
  const { values } = form;

  function submit(event) {
    event.preventDefault();
    return form.submit(async () => {
      const body = { cancellation_policy: values.cancellation_policy };
      if (isTenancy) {
        body.due_day = values.due_day ? Number(values.due_day) : null;
        body.grace_days = Number(values.grace_days);
        body.late_fee = values.late_fee || "0";
        body.notice_days = Number(values.notice_days);
      } else {
        body.billing_cycle = values.billing_cycle;
      }
      const agreement = await api(`/api/rental-requests/${request.id}/agreement`, {
        method: "POST",
        body,
      });
      toast.success("Agreement drafted. The renter has 72 hours to sign.");
      navigate(`/account/rentals/agreements/${agreement.id}`);
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 border-t border-line pt-6">
      <div>
        <h3 className="text-lg font-extrabold text-heading">Draft the agreement</h3>
        <p className="text-muted">
          The {isTenancy ? "unit" : "vehicle"} is held for these dates as soon as you draft it.
        </p>
      </div>
      {form.formError && <Alert tone="error">{form.formError}</Alert>}
      {isTenancy ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            type="number"
            min="1"
            max="28"
            label="Rent due on day"
            hint="Leave empty to use the move-in day."
            {...form.field("due_day")}
          />
          <Field type="number" min="0" max="30" label="Grace days" {...form.field("grace_days")} />
          <Field type="number" min="0" label="Late fee (KES)" {...form.field("late_fee")} />
          <Field
            type="number"
            min="7"
            max="90"
            label="Notice period (days)"
            {...form.field("notice_days")}
          />
        </div>
      ) : (
        <Field as="select" label="Billing" {...form.field("billing_cycle")}>
          <option value="daily">By the day</option>
          <option value="weekly">By the week</option>
        </Field>
      )}
      <Field
        as="select"
        label="Cancellation policy"
        hint={POLICY_HINT[values.cancellation_policy]}
        {...form.field("cancellation_policy")}
      >
        {Object.entries(POLICY_LABELS).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </Field>
      <Button type="submit" variant="gold" icon={FileText} busy={form.busy}>
        Draft agreement
      </Button>
    </form>
  );
}
