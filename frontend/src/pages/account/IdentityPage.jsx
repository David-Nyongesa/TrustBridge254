import { Check, Lock, Send } from "lucide-react";
import { useState } from "react";
import { useDispatch } from "react-redux";

import { api } from "../../api/client";
import DropZone, { usePreview } from "../../components/DropZone";
import { Alert, Button, Card, Loading, PageTitle } from "../../components/ui";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";
import { loadCurrentUser } from "../../store/authSlice";
import { formatDateTime } from "../../utils/format";

const DOCUMENTS = [
  { name: "id_front", label: "Front of your ID or passport" },
  { name: "id_back", label: "Back of your ID (or the passport photo page again)" },
  { name: "selfie", label: "A selfie holding the ID" },
];

const STAGES = ["Upload documents", "Administrator review", "Verified"];

function stageOf(kyc) {
  return { not_started: 0, rejected: 0, pending: 1, verified: 2 }[kyc];
}

function Stepper({ kyc }) {
  const current = stageOf(kyc);
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Verification progress">
      {STAGES.map((stage, index) => {
        const done = index < current || kyc === "verified";
        const active = index === current && kyc !== "verified";
        return (
          <li
            key={stage}
            className="flex flex-col gap-2"
            aria-current={active ? "step" : undefined}
          >
            <span className={`h-1.5 rounded-full ${done || active ? "bg-gold" : "bg-line"}`} />
            <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
              {done && <Check size={16} className="text-ok-ink" aria-hidden="true" />}
              {stage}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function DocumentPicker({ doc, file, onPick }) {
  const preview = usePreview(file);
  return (
    <DropZone
      label={doc.label}
      name={doc.name}
      preview={preview}
      className="aspect-[4/3]"
      onFiles={([picked]) => onPick(doc.name, picked)}
    />
  );
}

export default function IdentityPage() {
  const dispatch = useDispatch();
  const status = useResource("/api/me/identity");
  const [files, setFiles] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const body = new FormData();
    for (const { name } of DOCUMENTS) body.append(name, files[name]);
    setBusy(true);
    setError("");
    try {
      await api("/api/me/identity", { method: "POST", body });
      setFiles({});
      toast.success("Documents sent. We will email you when they are checked.");
      await Promise.all([status.reload(), dispatch(loadCurrentUser())]);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (status.loading && !status.data) return <Loading />;
  if (status.error) return <Alert tone="error">{status.error.message}</Alert>;

  const { kyc_status: kyc, latest } = status.data;
  const canSubmit = kyc === "not_started" || kyc === "rejected";
  const ready = DOCUMENTS.every(({ name }) => files[name]);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle title="Verify your identity">
        Owners and renters see a verified badge next to your name. It usually takes one working day.
      </PageTitle>

      <Card className="flex flex-col gap-4">
        <Stepper kyc={kyc} />
        {latest && (
          <p className="text-sm text-muted">Last sent {formatDateTime(latest.created_at)}</p>
        )}
      </Card>

      {kyc === "rejected" && latest?.reason && (
        <Alert tone="error">Your last check was rejected: {latest.reason}</Alert>
      )}
      {kyc === "pending" && (
        <Alert tone="info">
          We are checking your documents. This usually takes one working day.
        </Alert>
      )}
      {kyc === "verified" && <Alert tone="success">Your identity is verified.</Alert>}

      {canSubmit && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-4 md:grid-cols-3">
            {DOCUMENTS.map((doc) => (
              <DocumentPicker
                key={doc.name}
                doc={doc}
                file={files[doc.name]}
                onPick={(name, file) => setFiles((current) => ({ ...current, [name]: file }))}
              />
            ))}
          </div>
          <p className="flex items-center gap-2 text-sm text-muted">
            <Lock size={16} aria-hidden="true" />
            Stored privately. Only TrustBridge254 administrators can open these files.
          </p>
          <Button
            type="submit"
            variant="gold"
            icon={Send}
            busy={busy}
            disabled={!ready}
            className="w-fit"
          >
            Send for review
          </Button>
        </form>
      )}
    </div>
  );
}
