import {
  Ban,
  CalendarX2,
  CircleAlert,
  CircleCheck,
  Download,
  Hourglass,
  Mail,
  PenLine,
  Phone,
  ScrollText,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { downloadFile } from "../../api/download";
import { CancelDialog, NoticeDialog, SignDialog } from "../../components/rentals/AgreementDialogs";
import { ListingStrip } from "../../components/rentals/Detail";
import HandoverPanel from "../../components/rentals/HandoverPanel";
import StatusPill from "../../components/rentals/StatusPill";
import { Button, ButtonLink, Card, EmptyState, PageTitle, Skeleton } from "../../components/ui";
import useResource from "../../hooks/useResource";
import { toast } from "../../lib/toast";
import { formatDateTime, formatRelative } from "../../utils/format";

function Signature({ party }) {
  const signed = Boolean(party.signed_at);
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-line p-4">
      <span
        className={`mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-full ${
          signed ? "bg-ok text-ok-ink" : "bg-subtle text-muted"
        }`}
      >
        {signed ? (
          <CircleCheck size={18} aria-hidden="true" />
        ) : (
          <Hourglass size={16} aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-muted">{party.label}</p>
        <p className="font-bold text-heading">{party.full_name}</p>
        <p className="text-sm text-muted">
          {signed ? `Signed ${formatDateTime(party.signed_at)}` : "Has not signed yet"}
        </p>
      </div>
    </li>
  );
}

function Document({ terms }) {
  return (
    <Card className="flex flex-col gap-7">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-gold-tint text-accent">
          <ScrollText size={22} aria-hidden="true" />
        </span>
        <h2 className="text-2xl font-extrabold text-heading">{terms.title}</h2>
      </div>
      <dl className="grid gap-x-8 gap-y-3 rounded-2xl bg-subtle p-5 sm:grid-cols-2">
        {terms.figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm font-semibold text-muted">{label}</dt>
            <dd className="font-bold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {terms.sections.map((section, index) => (
        <section key={section.heading} aria-labelledby={`clause-${index}`}>
          <h3 id={`clause-${index}`} className="mb-2 text-lg font-extrabold text-heading">
            {index + 1}. {section.heading}
          </h3>
          <ol className="flex flex-col gap-2 text-[15px] leading-relaxed text-ink">
            {section.clauses.map((clause, position) => (
              <li key={clause} className="flex gap-3">
                <span className="w-9 flex-none font-bold text-muted">
                  {index + 1}.{position + 1}
                </span>
                <span>{clause}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </Card>
  );
}

export default function AgreementPage() {
  const { id } = useParams();
  const agreement = useResource(`/api/agreements/${id}`);
  const [dialog, setDialog] = useState(null);
  const item = agreement.data;

  async function pdf() {
    try {
      await downloadFile(`/api/agreements/${id}/pdf`, `${item.number}.pdf`);
    } catch (error) {
      toast.error(error.message);
    }
  }

  if (agreement.error) {
    const forbidden = agreement.error.status === 403;
    return (
      <EmptyState
        icon={CircleAlert}
        title={forbidden ? "This agreement is not yours" : "Agreement not found"}
        action={
          <ButtonLink to="/account/rentals" variant="royal">
            Back to my rentals
          </ButtonLink>
        }
      >
        {forbidden
          ? "Only the two people who are party to an agreement, and the agent managing the property, can open it."
          : agreement.error.message}
      </EmptyState>
    );
  }
  if (!item) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const party = ["owner", "renter"].includes(item.my_side);
  const today = new Date().toISOString().slice(0, 10);
  const cancellable =
    party &&
    (["awaiting_signature", "awaiting_payment"].includes(item.status) ||
      (item.status === "active" && item.start_date > today));
  const canGiveNotice = party && item.kind === "tenancy" && item.status === "active";
  const showHandovers = ["active", "notice_given", "ended"].includes(item.status);
  const close = () => setDialog(null);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        eyebrow={item.number}
        title={item.terms.title}
        actions={<StatusPill kind="agreement" status={item.status} />}
      >
        <Link to="/account/rentals" className="font-bold text-link underline">
          Back to my rentals
        </Link>
      </PageTitle>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-6">
          <Document terms={item.terms} />
          {showHandovers && <HandoverPanel agreement={item} onChanged={agreement.reload} />}
        </div>

        <aside
          aria-label="Signatures and actions"
          className="flex flex-col gap-4 lg:sticky lg:top-24"
        >
          <Card className="flex flex-col gap-4">
            <ListingStrip listing={item.listing} />
            <ul className="flex flex-col gap-3" aria-label="Signatures">
              <Signature party={item.owner} />
              <Signature party={item.renter} />
            </ul>
            {item.status === "awaiting_signature" && (
              <p className="flex items-start gap-2 text-sm text-muted">
                <Hourglass size={16} className="mt-0.5 flex-none" aria-hidden="true" />
                Sign {formatRelative(item.sign_by)}, or this agreement lapses and the dates are
                released.
              </p>
            )}
            {item.can_sign && (
              <Button variant="gold" size="lg" icon={PenLine} onClick={() => setDialog("sign")}>
                Sign agreement
              </Button>
            )}
            {item.fully_signed && (
              <Button variant="royal" icon={Download} onClick={pdf}>
                Download PDF
              </Button>
            )}
            {item.status === "awaiting_payment" && (
              <p className="rounded-2xl bg-subtle p-3 text-sm text-ink">
                Both sides have signed. Payment comes next, and the agreement becomes active when
                the first payment is received.
              </p>
            )}
          </Card>

          <Card className="flex flex-col gap-2">
            <h2 className="font-extrabold text-heading">
              {item.my_side === "renter" ? "Contact the owner" : "Contact the renter"}
            </h2>
            <p className="font-semibold text-ink">{item.counterpart.full_name}</p>
            <a
              className="flex items-center gap-2 text-link underline"
              href={`tel:+${item.counterpart.phone}`}
            >
              <Phone size={16} aria-hidden="true" />+{item.counterpart.phone}
            </a>
            <a
              className="flex items-center gap-2 break-all text-link underline"
              href={`mailto:${item.counterpart.email}`}
            >
              <Mail size={16} aria-hidden="true" />
              {item.counterpart.email}
            </a>
          </Card>

          {(cancellable || canGiveNotice) && (
            <Card className="flex flex-col gap-3">
              <h2 className="font-extrabold text-heading">Change of plans</h2>
              {canGiveNotice && (
                <Button variant="ghost" icon={CalendarX2} onClick={() => setDialog("notice")}>
                  Give notice
                </Button>
              )}
              {cancellable && (
                <Button variant="danger" icon={Ban} onClick={() => setDialog("cancel")}>
                  Cancel agreement
                </Button>
              )}
            </Card>
          )}
        </aside>
      </div>

      {dialog === "sign" && (
        <SignDialog agreement={item} open onClose={close} onChanged={agreement.setData} />
      )}
      {dialog === "cancel" && (
        <CancelDialog agreement={item} open onClose={close} onChanged={agreement.setData} />
      )}
      {dialog === "notice" && (
        <NoticeDialog agreement={item} open onClose={close} onChanged={agreement.setData} />
      )}
    </div>
  );
}
