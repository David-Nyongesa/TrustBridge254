import { CircleCheck, Server } from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";

import { api, API_URL } from "../api/client";
import { Alert, Card, Loading, PageTitle } from "../components/ui";
import { setApiStatus } from "../store";
import { formatDateTime } from "../utils/format";

export default function StatusPage() {
  const dispatch = useDispatch();
  const [result, setResult] = useState({ state: "checking" });

  useEffect(() => {
    api("/api/health")
      .then((data) => {
        setResult({ state: "ok", data });
        dispatch(setApiStatus("ok"));
      })
      .catch((error) => {
        // 503 means Flask is running but cannot reach PostgreSQL.
        const message =
          error.body?.database === "unavailable"
            ? "The API is running, but it cannot reach the database. Is PostgreSQL started?"
            : error.message;
        setResult({ state: "error", message });
        dispatch(setApiStatus("down"));
      });
  }, [dispatch]);

  return (
    <section className="flex max-w-xl flex-col gap-6">
      <PageTitle title="System status">
        <span className="inline-flex items-center gap-2">
          <Server size={16} aria-hidden="true" /> API address:{" "}
          <code className="rounded bg-subtle px-1.5 py-0.5 text-ink">{API_URL}</code>
        </span>
      </PageTitle>
      {result.state === "checking" && <Loading label="Checking…" rows={2} />}
      {result.state === "ok" && (
        <Card className="flex items-center gap-4">
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-ok text-ok-ink">
            <CircleCheck size={26} aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold text-heading">API is up · database {result.data.database}</p>
            <p className="text-sm text-muted">Checked {formatDateTime(result.data.timestamp)}</p>
          </div>
        </Card>
      )}
      {result.state === "error" && <Alert tone="error">{result.message}</Alert>}
    </section>
  );
}
