import { Mail, MessageSquareText } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { api } from "../../api/client";
import { Alert, Button, Field } from "../../components/ui";
import useForm from "../../hooks/useForm";
import AuthHeading from "./AuthHeading";

const CHANNELS = [
  ["email", "Email", Mail],
  ["sms", "SMS", MessageSquareText],
];

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const form = useForm({ email: "", channel: "email" });

  async function handleSubmit(event) {
    event.preventDefault();
    const result = await form.submit((values) =>
      api("/api/auth/password/forgot", { method: "POST", body: values }),
    );
    if (result) setMessage(result.message);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <AuthHeading title="Reset your password">
        We will send a link that works once, for 1 hour.
      </AuthHeading>
      {form.formError && <Alert tone="error">{form.formError}</Alert>}
      {message && <Alert tone="success">{message}</Alert>}
      <Field label="Email" icon={Mail} type="email" autoComplete="email" {...form.field("email")} />
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Send the link by</legend>
        <div className="grid grid-cols-2 gap-3">
          {CHANNELS.map(([value, label, Icon]) => (
            <label
              key={value}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-4 font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-link/20 ${
                form.values.channel === value ? "border-link bg-link/5" : "border-line"
              }`}
            >
              <input
                type="radio"
                name="channel"
                value={value}
                checked={form.values.channel === value}
                onChange={() => form.setValue("channel", value)}
                className="sr-only"
              />
              <Icon size={18} aria-hidden="true" className="text-muted" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" variant="gold" size="lg" busy={form.busy}>
        Send reset link
      </Button>
      <Link to="/sign-in" className="text-center font-bold text-link">
        Back to sign in
      </Link>
    </form>
  );
}
