import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { api } from "../../api/client";
import { Alert, Button, CodeField, Field, PasswordField } from "../../components/ui";
import useCountdown, { formatCountdown } from "../../hooks/useCountdown";
import useForm from "../../hooks/useForm";
import { toast } from "../../lib/toast";
import { startSession } from "../../store/authSlice";
import AuthHeading from "./AuthHeading";

function safeNext(value) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/account";
}

export default function SignInPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [sent, setSent] = useState(null);
  const [wait, setWait] = useCountdown(0);
  const form = useForm({ email: "", password: "", code: "" });

  async function requestCode(channel) {
    const result = await form.submit(({ email, password }) =>
      api("/api/auth/login", { method: "POST", body: { email, password, channel } }),
    );
    if (result) {
      setSent(result);
      setWait(result.resend_in);
      form.setValue("code", "");
    }
  }

  async function handlePassword(event) {
    event.preventDefault();
    await requestCode("sms");
  }

  async function handleCode(event) {
    event.preventDefault();
    const session = await form.submit(({ email, code }) =>
      api("/api/auth/login/verify", { method: "POST", body: { email, code } }),
    );
    if (session) {
      dispatch(startSession(session));
      toast.success(`Welcome back, ${session.user.full_name.split(" ")[0]}.`);
      navigate(safeNext(params.get("next")), { replace: true });
    }
  }

  if (sent) {
    return (
      <form onSubmit={handleCode} noValidate className="flex flex-col gap-6">
        <button
          type="button"
          onClick={() => setSent(null)}
          className="flex w-fit items-center gap-2 text-sm font-semibold text-muted hover:text-heading"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Start again
        </button>
        <AuthHeading eyebrow="Step 2 of 2" title="Enter the 6-digit code">
          {sent.message} It works once and expires in 5 minutes.
        </AuthHeading>
        {form.formError && <Alert tone="error">{form.formError}</Alert>}
        <CodeField label="Sign-in code" autoFocus {...form.field("code")} />
        <Button type="submit" variant="gold" size="lg" busy={form.busy}>
          Verify and sign in
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3 text-[15px]">
          {wait > 0 ? (
            <span className="text-muted">
              You can ask for a new code in {formatCountdown(wait)}
            </span>
          ) : (
            <Button variant="quiet" onClick={() => requestCode(sent.channel)}>
              Send a new code
            </Button>
          )}
          {sent.channel === "sms" && (
            <Button
              variant="quiet"
              icon={Mail}
              disabled={wait > 0}
              onClick={() => requestCode("email")}
            >
              Send the code by email instead
            </Button>
          )}
        </div>
        <p className="flex gap-3 rounded-2xl bg-subtle p-4 text-sm leading-relaxed text-muted">
          <ShieldCheck size={20} className="flex-none text-accent" aria-hidden="true" />
          We never ask for this code by phone call. Anyone who does is not TrustBridge254.
        </p>
      </form>
    );
  }

  return (
    <form onSubmit={handlePassword} noValidate className="flex flex-col gap-6">
      <AuthHeading title="Welcome back">
        New here?{" "}
        <Link to="/register" className="font-bold text-link">
          Create an account
        </Link>
      </AuthHeading>
      {form.formError && <Alert tone="error">{form.formError}</Alert>}
      <Field label="Email" icon={Mail} type="email" autoComplete="email" {...form.field("email")} />
      <div className="flex flex-col gap-2">
        <PasswordField
          label="Password"
          autoComplete="current-password"
          {...form.field("password")}
        />
        <Link to="/forgot-password" className="self-end text-sm font-bold text-link">
          Forgot your password?
        </Link>
      </div>
      <Button type="submit" variant="gold" size="lg" busy={form.busy}>
        Continue
      </Button>
      <p className="text-center text-sm text-muted">We will send a one-time code to your phone.</p>
    </form>
  );
}
