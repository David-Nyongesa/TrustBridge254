import { Inbox, MessageSquare, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import Pagination from "../../components/Pagination";
import Thread from "../../components/messages/Thread";
import {
  Alert,
  Avatar,
  Badge,
  ButtonLink,
  EmptyState,
  PageTitle,
  Skeleton,
} from "../../components/ui";
import useResource from "../../hooks/useResource";
import { formatRelative } from "../../utils/format";

function Row({ item, active }) {
  const last = item.last_message;
  return (
    <li>
      <Link
        to={`/account/messages/${item.id}`}
        aria-current={active ? "true" : undefined}
        className={`flex items-center gap-3 rounded-2xl p-3 transition ${
          active ? "bg-subtle ring-1 ring-line" : "hover:bg-subtle"
        }`}
      >
        <Avatar name={item.other.full_name} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-extrabold text-heading">{item.other.full_name}</span>
            <span className="flex-none text-xs text-muted">
              {formatRelative(item.last_message_at)}
            </span>
          </span>
          <span className="block truncate text-sm text-muted">{item.listing.title}</span>
          {last && (
            <span
              className={`block truncate text-sm ${item.unread ? "font-bold text-ink" : "text-muted"}`}
            >
              {last.mine ? "You: " : ""}
              {last.body}
            </span>
          )}
        </span>
        {item.unread > 0 && (
          <Badge tone="gold">
            <span aria-hidden="true">{item.unread}</span>
            <span className="sr-only">{item.unread} unread</span>
          </Badge>
        )}
      </Link>
    </li>
  );
}

export default function MessagesPage() {
  const { id } = useParams();
  const [page, setPage] = useState(1);
  const list = useResource(`/api/conversations?page=${page}`);
  const reload = list.reload;
  const refreshList = useCallback(() => reload(), [reload]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) reload();
    }, 30000);
    return () => clearInterval(timer);
  }, [reload]);

  const items = list.data?.items || [];
  const unread = items.reduce((sum, item) => sum + item.unread, 0);
  const selected = id ? Number(id) : null;

  if (list.error) {
    return <Alert tone="error">{list.error.message}</Alert>;
  }
  if (list.loading && !list.data) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-80 rounded-3xl" />
      </div>
    );
  }
  if (items.length === 0 && !selected) {
    return (
      <div className="flex flex-col gap-6">
        <PageTitle title="Messages" />
        <EmptyState
          icon={MessageSquare}
          title="No conversations yet"
          action={
            <ButtonLink to="/houses" variant="royal" icon={Search}>
              Browse rentals
            </ButtonLink>
          }
        >
          Message an owner from any listing, and replies appear here.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Messages">
        {unread > 0 ? `${unread} unread on this page.` : "Everything is read."}
      </PageTitle>
      <div className="grid overflow-hidden rounded-3xl border border-line bg-surface shadow-card lg:grid-cols-[22rem_1fr]">
        <div className={`${selected ? "hidden lg:block" : ""} border-line lg:border-r`}>
          <nav aria-label="Conversations" className="flex flex-col gap-1 p-3">
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <Row key={item.id} item={item} active={item.id === selected} />
              ))}
            </ul>
            <Pagination
              page={list.data?.page || 1}
              pages={list.data?.pages || 1}
              onPage={setPage}
            />
          </nav>
        </div>
        <div className={`min-w-0 ${selected ? "" : "hidden lg:block"}`}>
          {selected ? (
            <Thread key={selected} id={selected} onChanged={refreshList} />
          ) : (
            <EmptyState icon={Inbox} title="Choose a conversation">
              Pick one from the list to read and reply.
            </EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
