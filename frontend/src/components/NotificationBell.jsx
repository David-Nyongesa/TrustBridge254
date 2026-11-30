import { Bell, CheckCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../api/client";
import { formatRelative } from "../utils/format";

const POLL_MS = 60_000;

export default function NotificationBell({ tone = "light" }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ unread: 0, items: [] });
  const root = useRef(null);

  const load = useCallback(() => {
    api("/api/me/notifications")
      .then(setData)
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => !root.current?.contains(event.target) && setOpen(false);
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead(ids) {
    setData(await api("/api/me/notifications/read", { method: "POST", body: ids ? { ids } : {} }));
  }

  async function openItem(item) {
    setOpen(false);
    if (!item.is_read) await markRead([item.id]);
    if (item.link) navigate(item.link);
  }

  const label = data.unread ? `Notifications, ${data.unread} unread` : "Notifications";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`relative inline-flex h-11 w-11 items-center justify-center rounded-xl transition ${
          tone === "dark"
            ? "text-sky hover:bg-white/10 hover:text-white"
            : "text-muted hover:bg-subtle"
        }`}
      >
        <Bell size={20} aria-hidden="true" />
        {data.unread > 0 && (
          <span className="absolute top-1.5 right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[11px] font-extrabold text-royal ring-2 ring-surface">
            {data.unread > 9 ? "9+" : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] animate-scale-in overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-bold text-heading">Notifications</p>
            {data.unread > 0 && (
              <button
                type="button"
                onClick={() => markRead()}
                className="flex items-center gap-1.5 text-sm font-bold text-link"
              >
                <CheckCheck size={16} aria-hidden="true" /> Mark all read
              </button>
            )}
          </div>
          {data.items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">You are all caught up.</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {data.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openItem(item)}
                    className="flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-subtle"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-2 h-2 w-2 flex-none rounded-full ${item.is_read ? "bg-transparent" : "bg-gold"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-ink">{item.title}</span>
                      <span className="line-clamp-2 block text-sm text-muted">{item.body}</span>
                      <span className="mt-1 block text-xs text-muted">
                        {formatRelative(item.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
