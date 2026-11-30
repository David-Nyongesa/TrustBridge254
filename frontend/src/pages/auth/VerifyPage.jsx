import { MailCheck, Smartphone } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { api } from "../../api/client";
import { Alert, Button, ButtonLink, CodeField } from "../../components/ui";
import useCountdown, { formatCountdown } from "../../hooks/useCountdown";
import useForm from "../../hooks/useForm";
import { toast } from "../../lib/toast";
import AuthHeading from "./AuthHeading";

export default function VerifyPage() {
  const [params] = useSearchParams();
  const email = params.get("email") || "";
  const [confirmed, setConfirmed] = useState(false);
  const [wait, setWait] = useCountdown(60);
  const form = useForm({ code: "" });

  async function handleSubmit(event) {
    event.preventDefault();
    const result = await form.submit((values) =>
      api("/api/auth/verify-phone", { method: "POST", body: { email, code: values.code } }),
    );
    if (result) setConfirmed(true);
  }

  async function resend(channel) {
    const result = await form.submit(() =>
      api("/api/auth/verify/resend", { method: "POST", body: { email, channel } }),
    );
    if (result) {
      toast.success(
        channel === "sms" ? "A new code is on its way." : "A new email link is on its way.",
      );
      if (channel === "sms") setWait(60);
    }
  }

  if (confirmed) {
    return (
      <div className="flex flex-col gap-6">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ok text-ok-ink">
          <MailCheck size={28} aria-hidden="true" />
        </span>
        <AuthHeading title="Phone confirmed">
          Open the link we emailed to <b className="text-ink">{email}</b> to confirm your email. You
          can sign in once both are confirmed.
        </AuthHeading>
        <Button variant="outline" onClick={() => resend("email")} busy={form.busy}>
          Email the link again
        </Button>
        <ButtonLink to="/sign-in" variant="royal">
          Go to sign in
        </ButtonLink>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-tint text-accent">
        <Smartphone size={28} aria-hidden="true" />
      </span>
      <AuthHeading eyebrow="Almost done" title="Confirm your phone and email">
        We sent a 6-digit code by SMS and a link to <b className="text-ink">{email}</b>. The code
        expires in 10 minutes.
      </AuthHeading>
      {form.formError && <Alert tone="error">{form.formError}</Alert>}
      <CodeField label="SMS code" {...form.field("code")} />
      <Button type="submit" variant="gold" size="lg" busy={form.busy}>
        Confirm phone
      </Button>
      <div className="flex flex-col items-center gap-2 text-[15px]">
        {wait > 0 ? (
          <p className="text-muted">You can ask for a new code in {formatCountdown(wait)}</p>
        ) : (
          <Button variant="quiet" onClick={() => resend("sms")}>
            Send a new code
          </Button>
        )}
        <Button variant="quiet" onClick={() => resend("email")}>
          Email the link again
        </Button>
        <Link to="/sign-in" className="text-sm text-muted hover:text-heading">
          Already confirmed? Sign in
        </Link>
      </div>
    </form>
  );
}
