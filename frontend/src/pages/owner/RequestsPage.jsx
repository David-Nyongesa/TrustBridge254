import { CalendarDays, CircleCheck, FileText, IdCard, Inbox, ShieldCheck } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import DraftAgreement from "../../components/rentals/DraftAgreement";
import { Detail, ListingStrip } from "../../components/rentals/Detail";
import RequestDecision from "../../components/rentals/RequestDecision";
import StatusPill from "../../components/rentals/StatusPill";
import Pagination from "../../components/Pagination";
import {
  Alert,
  Badge,
  ButtonLink,
  Card,
  EmptyState,
  PageTitle,
  Skeleton,
} from "../../components/ui";
import useQueueKeys from "../../hooks/useQueueKeys";
import useResource from "../../hooks/useResource";
import QueueList from "../admin/QueueList";
import { formatDay, formatKES } from "../../utils/format";

const FILTERS = [
  ["pending", "Waiting"],
  ["approved", "Approved"],
  ["", "All"],
];

function Detailed({ id, onChanged }) {
  const request = useResource(`/api/rental-requests/${id}`);
  const item = request.data;
  if (request.error) {
    return <Alert tone="error">{request.error.message}</Alert>;
  }
  if (!item) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-48 rounded-3xl" />
      </div>
    );
  }
  const isTenancy = item.kind === "tenancy";
  const updated = (next) => {
    request.setData(next);
    onChanged();
  };
  return (
    <Card className="flex flex-col gap-6" aria-label="Request details">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ListingStrip listing={item.listing} />
        <StatusPill status={item.status} />
      </div>
      <dl className="grid gap-5 sm:grid-cols-2">
        <Detail icon={IdCard} label="Applicant">
          <span className="flex flex-wrap items-center gap-2">
            {item.renter.full_name}
            {item.renter.is_verified && (
              <Badge tone="ok" icon={ShieldCheck}>
                Identity verified
              </Badge>
            )}
          </span>
        </Detail>
        <Detail icon={CalendarDays} label={isTenancy ? "Move-in" : "Hire period"}>
          {isTenancy
            ? formatDay(item.start_date)
            : `${formatDay(item.start_date)} to ${formatDay(item.end_date)} (${item.days} days)`}
        </Detail>
        <Detail label="Quoted total">{formatKES(item.quoted_total)}</Detail>
        {item.unit && <Detail label="Unit">{item.unit.code}</Detail>}
        {isTenancy && item.occupants && <Detail label="People moving in">{item.occupants}</Detail>}
        {!isTenancy && (
          <Detail label="Driving">{item.with_driver ? "With your driver" : "Self-drive"}</Detail>
        )}
      </dl>
      {!isTenancy && !item.with_driver && (
        <ul className="flex flex-col gap-2 rounded-2xl bg-subtle p-4 text-[15px]">
          <li className="flex items-center gap-2 font-semibold text-ink">
            <CircleCheck size={18} className="text-ok-ink" aria-hidden="true" />
            Licence on file, valid until {formatDay(item.licence_expires_on)}
          </li>
          <li className="flex items-center gap-2 font-semibold text-ink">
            <CircleCheck size={18} className="text-ok-ink" aria-hidden="true" />
            Driver is {item.driver_age} years old on the pick-up day
          </li>
        </ul>
      )}
      {item.message && (
        <div>
          <p className="text-sm font-semibold text-muted">Note from the applicant</p>
          <p className="whitespace-pre-line text-ink">{item.message}</p>
        </div>
      )}
      {item.decision_note && (
        <Alert tone="info">
          <span className="font-bold">Your note: </span>
          {item.decision_note}
        </Alert>
      )}
      {item.status === "pending" && <RequestDecision request={item} onDecided={updated} />}
      {item.status === "approved" && !item.agreement_id && <DraftAgreement request={item} />}
      {item.agreement_id && (
        <ButtonLink
          to={`/account/rentals/agreements/${item.agreement_id}`}
          variant="royal"
          icon={FileText}
        >
          Open the agreement
        </ButtonLink>
      )}
    </Card>
  );
}

export default function RequestsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page, ...(status && { status }) });
  const list = useResource(`/api/owner/rental-requests?${query}`);
  const items = list.data?.items || [];
  const selectedId = id ? Number(id) : items[0]?.id;
  const select = useCallback((next) => navigate(`/owner/requests/${next}`), [navigate]);
  useQueueKeys(items, selectedId, select);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Requests">
        Applications and bookings sent to your listings. Unanswered vehicle bookings expire after 24
        hours.
      </PageTitle>
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
            className={`min-h-10 rounded-full px-4 text-sm font-bold transition ${
              status === value
                ? "bg-primary text-white"
                : "bg-surface text-ink ring-1 ring-line hover:bg-subtle"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.error && <Alert tone="error">{list.error.message}</Alert>}
      {list.loading && !list.data && (
        <div role="status" className="grid gap-4 lg:grid-cols-[20rem_1fr]">
          <span className="sr-only">Loading…</span>
          <Skeleton className="h-64 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      )}
      {list.data && items.length === 0 && !id && (
        <EmptyState
          icon={Inbox}
          title={status === "pending" ? "No requests waiting" : "No requests here"}
          action={
            <ButtonLink to="/account/listings" variant="royal">
              My listings
            </ButtonLink>
          }
        >
          When a renter applies or books, it appears here and you get a notification.
        </EmptyState>
      )}
      {(items.length > 0 || id) && (
        <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
          <div>
            <QueueList
              label="Requests"
              items={items}
              selectedId={selectedId}
              onSelect={select}
              title={(item) => item.renter.full_name}
              subtitle={(item) => `${item.listing.title} · ${formatKES(item.quoted_total)}`}
            />
            <Pagination
              page={list.data?.page || 1}
              pages={list.data?.pages || 1}
              onPage={setPage}
            />
          </div>
          {selectedId && <Detailed key={selectedId} id={selectedId} onChanged={list.reload} />}
        </div>
      )}
      <p className="text-sm text-muted">
        Need to change a listing?{" "}
        <Link to="/account/listings" className="font-bold text-link underline">
          Open my listings
        </Link>
      </p>
    </div>
  );
}
