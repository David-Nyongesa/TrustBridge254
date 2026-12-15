import { ArrowLeft, CircleAlert, Send, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { api } from "../../api/client";
import { toast } from "../../lib/toast";
import { formatDateTime } from "../../utils/format";
import { Alert, Avatar, Button, EmptyState, Skeleton } from "../ui";

const POLL_MS = 15000;
const MAX = 2000;

function Bubble({ message }) {
  return (
    <li className={`flex ${message.mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-3xl px-4 py-3 sm:max-w-[70%] ${
          message.mine ? "rounded-br-lg bg-primary text-white" : "rounded-bl-lg bg-subtle text-ink"
        }`}
      >
        {!message.mine && (
          <p className="mb-0.5 text-xs font-bold opacity-80">{message.sender_name}</p>
        )}
        <p className="break-words whitespace-pre-line">{message.body}</p>
        <p className={`mt-1 text-xs ${message.mine ? "text-white/75" : "text-muted"}`}>
          {formatDateTime(message.created_at)}
          {message.mine && message.read ? " · Read" : ""}
        </p>
        {message.masked && (
          <p className="mt-1 flex items-center gap-1 text-xs font-bold">
            <ShieldAlert size={12} aria-hidden="true" />
            Contact details hidden
          </p>
        )}
      </div>
    </li>
  );
}

export default function Thread({ id, onChanged }) {
  const [state, setState] = useState({
    loading: true,
    error: null,
    conversation: null,
    latest: [],
  });
  const [older, setOlder] = useState({ items: [], page: 1, pages: 1 });
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const end = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api(`/api/conversations/${id}?page=1`);
      setState({
        loading: false,
        error: null,
        conversation: data.conversation,
        latest: data.items,
      });
      setOlder((now) => ({ ...now, pages: Math.max(now.pages, data.pages) }));
      if (data.conversation.unread > 0) {
        await api(`/api/conversations/${id}/read`, { method: "POST" });
        onChanged();
      }
    } catch (error) {
      setState((now) => ({ ...now, loading: false, error }));
    }
  }, [id, onChanged]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const total = older.items.length + state.latest.length;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [state.latest.length]);

  async function loadOlder() {
    setLoadingOlder(true);
    try {
      const page = older.page + 1;
      const data = await api(`/api/conversations/${id}?page=${page}`);
      setOlder((now) => ({ items: [...data.items, ...now.items], page, pages: data.pages }));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      const message = await api(`/api/conversations/${id}/messages`, {
        method: "POST",
        body: { body },
      });
      setState((now) => ({ ...now, latest: [...now.latest, message] }));
      setBody("");
      onChanged();
    } catch (error) {
      toast.error(error.details?.body || error.message);
    } finally {
      setSending(false);
    }
  }

  if (state.error && !state.conversation) {
    const forbidden = state.error.status === 403;
    return (
      <EmptyState
        icon={CircleAlert}
        title={forbidden ? "This conversation is not yours" : "Conversation not found"}
      >
        {forbidden ? "Only the two people in a conversation can read it." : state.error.message}
      </EmptyState>
    );
  }
  if (state.loading) {
    return (
      <div role="status" className="flex flex-col gap-3 p-4">
        <span className="sr-only">Loading the conversation…</span>
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="ml-auto h-12 w-1/2" />
        <Skeleton className="h-12 w-3/5" />
      </div>
    );
  }

  const { conversation } = state;
  const messages = [...older.items, ...state.latest];
  return (
    <section aria-label="Conversation" className="flex h-full min-h-[28rem] min-w-0 flex-col">
      <header className="flex items-center gap-3 border-b border-line p-4">
        <Link
          to="/account/messages"
          aria-label="Back to conversations"
          className="flex h-10 w-10 flex-none items-center justify-center rounded-full hover:bg-subtle lg:hidden"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <Avatar name={conversation.other.full_name} />
        <div className="min-w-0">
          <h2 className="truncate font-extrabold text-heading">{conversation.other.full_name}</h2>
          <Link
            to={`/listings/${conversation.listing.id}`}
            className="block truncate text-sm text-link underline"
          >
            {conversation.listing.title}
          </Link>
        </div>
      </header>

      {!conversation.contacts_unlocked && (
        <p className="flex items-center gap-2 bg-gold-tint px-4 py-2 text-sm font-semibold text-accent">
          <ShieldAlert size={16} aria-hidden="true" />
          Phone numbers and emails stay hidden until you have an agreement.
        </p>
      )}

      <div className="flex-1 overflow-y-auto p-4" aria-live="polite">
        {older.page < older.pages && (
          <div className="mb-4 flex justify-center">
            <Button variant="ghost" size="sm" busy={loadingOlder} onClick={loadOlder}>
              Load earlier messages
            </Button>
          </div>
        )}
        {total === 0 ? (
          <p className="py-10 text-center text-muted">No messages yet. Say hello.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {messages.map((message) => (
              <Bubble key={message.id} message={message} />
            ))}
          </ul>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={send} className="flex flex-col gap-2 border-t border-line p-4">
        {state.error && <Alert tone="error">{state.error.message}</Alert>}
        <label htmlFor="reply" className="sr-only">
          Your reply
        </label>
        <div className="flex items-end gap-3">
          <textarea
            id="reply"
            rows={2}
            maxLength={MAX}
            value={body}
            placeholder="Write a message"
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) send(event);
            }}
            className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-line bg-surface px-4 py-3 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
          />
          <Button
            type="submit"
            variant="gold"
            icon={Send}
            busy={sending}
            disabled={!body.trim()}
            className="flex-none"
          >
            Send
          </Button>
        </div>
        <p className="text-xs text-muted">
          Enter sends, Shift+Enter adds a line.
          {body.length > MAX - 200 && ` ${MAX - body.length} characters left.`}
        </p>
      </form>
    </section>
  );
}
