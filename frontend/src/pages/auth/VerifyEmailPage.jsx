import { CircleAlert, MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { api } from "../../api/client";
import { Alert, ButtonLink, Loading } from "../../components/ui";
import AuthHeading from "./AuthHeading";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [result, setResult] = useState({ state: "checking" });

  useEffect(() => {
    api("/api/auth/verify-email", { method: "POST", body: { token } })
      .then(() => setResult({ state: "done" }))
      .catch((error) => setResult({ state: "failed", message: error.message }));
  }, [token]);

  const Icon = result.state === "failed" ? CircleAlert : MailCheck;
  return (
    <div className="flex flex-col gap-6">
      <span
        className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
          result.state === "failed" ? "bg-danger-tint text-danger" : "bg-ok text-ok-ink"
        }`}
      >
        <Icon size={28} aria-hidden="true" />
      </span>
      <AuthHeading title="Confirm your email" />
      {result.state === "checking" && <Loading label="Confirming…" rows={2} />}
      {result.state === "done" && <Alert tone="success">Email confirmed. Thank you.</Alert>}
      {result.state === "failed" && <Alert tone="error">{result.message}</Alert>}
      {result.state !== "checking" && (
        <ButtonLink to="/sign-in" variant="royal">
          Go to sign in
        </ButtonLink>
      )}
    </div>
  );
}
