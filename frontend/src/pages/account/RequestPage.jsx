import {
  CalendarDays,
  CarFront,
  CircleAlert,
  FileText,
  Gauge,
  Hourglass,
  Undo2,
  UsersRound,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "../../api/client";
import { Detail, ListingStrip } from "../../components/rentals/Detail";
import StatusPill from "../../components/rentals/StatusPill";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  CloseButton,
  EmptyState,
  Modal,
  PageTitle,
  Skeleton,
} from "../../components/ui";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";
import { formatDay, formatKES } from "../../utils/format";

function Step({ done, current, title, children }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className={`mt-1 h-3 w-3 flex-none rounded-full ${
          done ? "bg-ok-ink" : current ? "bg-gold ring-4 ring-gold/25" : "bg-line"
        }`}
      />
      <div>
        <p className={`font-bold ${done || current ? "text-heading" : "text-muted"}`}>{title}</p>
        {children && <p className="text-sm text-muted">{children}</p>}
      </div>
    </li>
  );
}

export default function RequestPage() {
  const { id } = useParams();
  const request = useResource(`/api/rental-requests/${id}`);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const item = request.data;

  async function withdraw() {
    setBusy(true);
    try {
      request.setData(await api(`/api/rental-requests/${id}/withdraw`, { method: "POST" }));
      toast.success("Request withdrawn.");
      setConfirming(false);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (request.error) {
    const forbidden = request.error.status === 403;
    return (
      <EmptyState
        icon={CircleAlert}
        title={forbidden ? "This request is not yours" : "Request not found"}
        action={
          <ButtonLink to="/account/rentals" variant="royal">
            Back to my rentals
          </ButtonLink>
        }
      >
        {forbidden
          ? "Only the renter and the owner of the listing can open a request."
          : request.error.message}
      </EmptyState>
    );
  }
  if (!item) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  const decided = item.status !== "pending";
  const approved = item.status === "approved";
  const isTenancy = item.kind === "tenancy";
  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        eyebrow={isTenancy ? "Application" : "Booking request"}
        title={item.listing.title}
        actions={<StatusPill status={item.status} />}
      >
        <Link to="/account/rentals" className="font-bold text-link underline">
          Back to my rentals
        </Link>
      </PageTitle>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <Card className="flex flex-col gap-6">
          <ListingStrip listing={item.listing} />
          <dl className="grid gap-5 sm:grid-cols-2">
            <Detail icon={CalendarDays} label={isTenancy ? "Move-in" : "Hire period"}>
              {isTenancy
                ? formatDay(item.start_date)
                : `${formatDay(item.start_date)} to ${formatDay(item.end_date)} (${item.days} days)`}
            </Detail>
            <Detail icon={Gauge} label="Quoted total">
              {formatKES(item.quoted_total)}
            </Detail>
            {item.unit && (
              <Detail icon={FileText} label="Unit">
                {item.unit.code}
              </Detail>
            )}
            {isTenancy && item.occupants && (
              <Detail icon={UsersRound} label="People moving in">
                {item.occupants}
              </Detail>
            )}
            {!isTenancy && (
              <Detail icon={CarFront} label="Driving">
                {item.with_driver ? "With a driver" : "Self-drive"}
              </Detail>
            )}
          </dl>
          {item.message && (
            <div>
              <p className="text-sm font-semibold text-muted">Your note</p>
              <p className="whitespace-pre-line text-ink">{item.message}</p>
            </div>
          )}
          {item.decision_note && (
            <Alert tone={approved ? "success" : "info"}>
              <span className="font-bold">The owner wrote: </span>
              {item.decision_note}
            </Alert>
          )}
        </Card>

        <aside aria-label="Progress" className="flex flex-col gap-4">
          <Card className="flex flex-col gap-5">
            <h2 className="text-lg font-extrabold text-heading">Where this stands</h2>
            <ol className="flex flex-col gap-4">
              <Step done title="Sent">
                The owner has been told.
              </Step>
              <Step
                done={decided && item.status !== "expired"}
                current={!decided}
                title={
                  item.status === "expired"
                    ? "Expired"
                    : item.status === "withdrawn"
                      ? "Withdrawn"
                      : item.status === "rejected"
                        ? "Declined"
                        : "Owner decides"
                }
              >
                {!decided && item.expires_at
                  ? "Unanswered booking requests expire after 24 hours."
                  : null}
              </Step>
              <Step
                done={Boolean(item.agreement_id)}
                current={approved && !item.agreement_id}
                title="Agreement"
              >
                {approved && !item.agreement_id ? "The owner is preparing it." : null}
              </Step>
            </ol>
            {item.agreement_id && (
              <ButtonLink
                to={`/account/rentals/agreements/${item.agreement_id}`}
                variant="gold"
                icon={FileText}
              >
                Read and sign
              </ButtonLink>
            )}
            {item.status === "pending" && (
              <Button variant="ghost" icon={Undo2} onClick={() => setConfirming(true)}>
                Withdraw request
              </Button>
            )}
            {item.status === "pending" && item.expires_at && (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Hourglass size={16} aria-hidden="true" />
                No answer yet
              </p>
            )}
          </Card>
        </aside>
      </div>

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        label="Withdraw request"
        className="max-w-md"
      >
        <div className="flex flex-col gap-4 p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-xl font-extrabold text-heading">Withdraw this request?</h2>
            <CloseButton onClick={() => setConfirming(false)} />
          </div>
          <p className="text-muted">The owner will be told. You can apply again later.</p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button variant="danger" busy={busy} onClick={withdraw}>
              Withdraw
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
