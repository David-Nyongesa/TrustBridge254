import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";

import { api, API_URL } from "../api/client";
import { setApiStatus } from "../store";
import { formatDateTime } from "../utils/format";

// Calls GET /api/health so anyone can see that frontend and backend are connected.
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
        // 503 from /api/health means Flask is running but cannot reach PostgreSQL.
        const message =
          error.body?.database === "unavailable"
            ? "The API is running, but it cannot reach the database. Is PostgreSQL started?"
            : error.message;
        setResult({ state: "error", message });
        dispatch(setApiStatus("down"));
      });
  }, [dispatch]);

  return (
    <section className="flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight text-royal">System status</h1>
      <p className="text-muted">
        API address: <code className="rounded bg-white px-1.5 py-0.5 text-ink">{API_URL}</code>
      </p>
      {result.state === "checking" && (
        <p className="rounded-2xl border border-line bg-white p-5 text-muted">Checking…</p>
      )}
      {result.state === "ok" && (
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-ok">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#1e6b3a"
              strokeWidth="2.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M5 12l5 5 9-10" />
            </svg>
          </span>
          <div>
            <p className="font-bold text-royal">API is up · database {result.data.database}</p>
            <p className="text-sm text-muted">Checked {formatDateTime(result.data.timestamp)}</p>
          </div>
        </div>
      )}
      {result.state === "error" && (
        <p role="alert" className="rounded-2xl border border-danger/30 bg-red-50 p-5 text-danger">
          {result.message}
        </p>
      )}
    </section>
  );
}
