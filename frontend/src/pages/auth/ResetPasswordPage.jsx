import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { api } from "../../api/client";
import { Alert, Button, ButtonLink, PasswordField } from "../../components/ui";
import useForm from "../../hooks/useForm";
import AuthHeading from "./AuthHeading";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [done, setDone] = useState(false);
  const form = useForm({ password: "" });

  async function handleSubmit(event) {
    event.preventDefault();
    const result = await form.submit(({ password }) =>
      api("/api/auth/password/reset", {
        method: "POST",
        body: { token: params.get("token"), password },
      }),
    );
    if (result) setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeading title="Password changed" />
        <Alert tone="success">
          You have been signed out everywhere. Sign in with your new password.
        </Alert>
        <ButtonLink to="/sign-in" variant="royal">
          Go to sign in
        </ButtonLink>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <AuthHeading title="Choose a new password" />
      {form.formError && <Alert tone="error">{form.formError}</Alert>}
      <PasswordField
        label="New password"
        autoComplete="new-password"
        hint="At least 8 characters, with a letter and a number."
        meter
        {...form.field("password")}
      />
      <Button type="submit" variant="gold" size="lg" busy={form.busy}>
        Save new password
      </Button>
    </form>
  );
}
