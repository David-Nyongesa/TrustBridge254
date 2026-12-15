import { CalendarDays, FileText, Hourglass, KeyRound, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import Pagination from "../../components/Pagination";
import { ListingStrip } from "../../components/rentals/Detail";
import StatusPill from "../../components/rentals/StatusPill";
import Tabs from "../../components/Tabs";
import { Alert, ButtonLink, EmptyState, PageTitle, Skeleton } from "../../components/ui";
import useResource from "../../hooks/useResource";
import { formatDay, formatKES, formatRelative } from "../../utils/format";
import { AGREEMENT_STATUS, REQUEST_STATUS } from "../../utils/labels";

function Chips({ table, value, onChange }) {
  const options = [["", "All"], ...Object.entries(table).map(([key, { label }]) => [key, label])];
  return (
    <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`min-h-10 rounded-full px-4 text-sm font-bold transition ${
            value === key
              ? "bg-primary text-white"
              : "bg-surface text-ink ring-1 ring-line hover:bg-subtle"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function When({ item }) {
  if (item.kind === "tenancy") return `Move in ${formatDay(item.start_date)}`;
  return `${formatDay(item.start_date)} to ${formatDay(item.end_date)}`;
}

function RequestCard({ item }) {
  return (
    <Link
      to={`/account/rentals/requests/${item.id}`}
      className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      <ListingStrip listing={item.listing}>
        <p className="truncate text-sm font-semibold text-muted">
          <When item={item} />
        </p>
      </ListingStrip>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusPill status={item.status} />
        <span className="font-extrabold text-heading">{formatKES(item.quoted_total)}</span>
      </div>
      {item.status === "pending" && item.expires_at && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Hourglass size={16} aria-hidden="true" />
          Expires {formatRelative(item.expires_at)} if the owner does not answer
        </p>
      )}
    </Link>
  );
}

function AgreementCard({ item }) {
  return (
    <Link
      to={`/account/rentals/agreements/${item.id}`}
      className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      <ListingStrip listing={item.listing}>
        <p className="truncate text-sm font-semibold text-muted">{item.number}</p>
      </ListingStrip>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusPill kind="agreement" status={item.status} />
        <span className="font-extrabold text-heading">{formatKES(item.rate)}</span>
      </div>
      {item.can_sign && (
        <p className="flex items-center gap-2 text-sm font-bold text-accent">
          <KeyRound size={16} aria-hidden="true" />
          Waiting for your signature
        </p>
      )}
    </Link>
  );
}

function List({ path, table, card: Card, empty }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page, ...(status && { status }) });
  const list = useResource(`${path}?${query}`);

  if (list.error) return <Alert tone="error">{list.error.message}</Alert>;
  if (list.loading && !list.data) {
    return (
      <div role="status" className="grid gap-4 md:grid-cols-2">
        <span className="sr-only">Loading…</span>
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-40 rounded-3xl" />
        ))}
      </div>
    );
  }
  const items = list.data?.items || [];
  return (
    <div className="flex flex-col gap-5">
      {(items.length > 0 || status) && (
        <Chips
          table={table}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      )}
      {items.length === 0 ? (
        <EmptyState icon={empty.icon} title={empty.title} action={empty.action}>
          {status ? "Nothing matches this filter." : empty.text}
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id} item={item} />
          ))}
        </div>
      )}
      <Pagination page={list.data?.page || 1} pages={list.data?.pages || 1} onPage={setPage} />
    </div>
  );
}

export default function RentalsPage() {
  const [tab, setTab] = useState("requests");
  const browse = (
    <ButtonLink to="/houses" variant="royal" icon={Search}>
      Browse rentals
    </ButtonLink>
  );
  const tabs = [
    {
      id: "requests",
      label: "Requests",
      icon: CalendarDays,
      render: () => (
        <List
          key="requests"
          path="/api/me/rental-requests"
          table={REQUEST_STATUS}
          card={RequestCard}
          empty={{
            icon: CalendarDays,
            title: "No requests yet",
            text: "When you apply for a home or book a vehicle, it appears here.",
            action: browse,
          }}
        />
      ),
    },
    {
      id: "agreements",
      label: "Agreements",
      icon: FileText,
      render: () => (
        <List
          key="agreements"
          path="/api/me/agreements"
          table={AGREEMENT_STATUS}
          card={AgreementCard}
          empty={{
            icon: FileText,
            title: "No agreements yet",
            text: "Once an owner approves a request, the agreement to sign appears here.",
          }}
        />
      ),
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="My rentals">
        Your applications, bookings and signed agreements in one place.
      </PageTitle>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
    </div>
  );
}
