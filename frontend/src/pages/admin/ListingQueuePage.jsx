import { CircleCheck, CircleX, ClipboardCheck, MapPin } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import Lightbox from "../../components/Lightbox";
import ReviewDecision from "../../components/ReviewDecision";
import { Alert, Avatar, Badge, Card, EmptyState, Loading, PageTitle } from "../../components/ui";
import useQueueKeys from "../../hooks/useQueueKeys";
import useResource from "../../hooks/useResource";
import { formatKES } from "../../utils/format";
import QueueList from "./QueueList";

const REASONS = [
  "Photos are blurry or too dark.",
  "Photos show a different property.",
  "The price looks wrong.",
  "The insurance certificate does not match the vehicle.",
];

function priceLine(listing) {
  if (listing.vehicle) return `${formatKES(listing.vehicle.daily_rate)} a day`;
  const rents = listing.units.map((unit) => Number(unit.monthly_rent));
  return rents.length ? `From ${formatKES(Math.min(...rents))} a month` : "No units yet";
}

function ListingDetail({ listing, onDecided }) {
  const [photo, setPhoto] = useState(null);
  const decide = (action, body) =>
    api(`/api/admin/listings/${listing.id}/${action}`, { method: "POST", body }).then(onDecided);
  const allPassed = listing.checks.every((check) => check.passed);

  return (
    <Card className="flex animate-fade-up flex-col gap-6">
      {listing.photos.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {listing.photos.slice(0, 5).map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Open photo ${index + 1}`}
              onClick={() => setPhoto(index)}
              className={`overflow-hidden rounded-2xl ${
                index === 0 ? "col-span-4 aspect-[16/7]" : "aspect-[4/3]"
              }`}
            >
              <img
                src={item.url}
                alt=""
                className="h-full w-full object-cover transition duration-500 hover:scale-105"
              />
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-extrabold text-heading">{listing.title}</h2>
          <p className="flex items-center gap-1.5 text-muted">
            <MapPin size={16} aria-hidden="true" /> {listing.town}, {listing.county.name} ·{" "}
            {priceLine(listing)}
          </p>
        </div>
        <Badge tone="gold">Pending review</Badge>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-subtle p-4">
        <Avatar name={listing.owner.full_name} />
        <div>
          <p className="font-bold text-ink">{listing.owner.full_name}</p>
          <p className="text-sm text-muted">{listing.owner.email}</p>
        </div>
      </div>
      {listing.description && <p className="leading-relaxed">{listing.description}</p>}
      <section aria-labelledby="checks-title">
        <h3 id="checks-title" className="font-bold text-heading">
          Checks
        </h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {listing.checks.map((check) => (
            <li
              key={check.label}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
                check.passed ? "bg-ok" : "bg-danger-tint"
              }`}
            >
              {check.passed ? (
                <CircleCheck size={20} className="flex-none text-ok-ink" aria-hidden="true" />
              ) : (
                <CircleX size={20} className="flex-none text-danger" aria-hidden="true" />
              )}
              <span className="font-semibold text-ink">
                <span className="sr-only">{check.passed ? "Passed: " : "Failed: "}</span>
                {check.label}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <ReviewDecision
        approveLabel="Approve and publish"
        approveDisabled={!allPassed}
        reasons={REASONS}
        onApprove={() => decide("approve")}
        onReject={(reason) => decide("reject", { reason })}
      />
      {photo !== null && (
        <Lightbox
          images={listing.photos}
          index={photo}
          onIndex={setPhoto}
          onClose={() => setPhoto(null)}
        />
      )}
    </Card>
  );
}

export default function ListingQueuePage() {
  const queue = useResource("/api/admin/listings");
  const [selectedId, setSelectedId] = useState(null);
  const items = queue.data || [];
  const selected = items.find((item) => item.id === selectedId) || items[0];
  useQueueKeys(items, selected?.id, setSelectedId);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Listings waiting for review">
        Oldest first. Approving publishes the listing straight away.
      </PageTitle>
      {queue.error && <Alert tone="error">{queue.error.message}</Alert>}
      {queue.loading && !queue.data && <Loading />}
      {queue.data && items.length === 0 && (
        <EmptyState icon={ClipboardCheck} title="Nothing to review">
          New listings appear here when owners submit them.
        </EmptyState>
      )}
      {selected && (
        <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <QueueList
            label="Review queue"
            items={items}
            selectedId={selected.id}
            onSelect={setSelectedId}
            title={(item) => item.title}
            subtitle={(item) => item.owner.full_name}
          />
          <ListingDetail key={selected.id} listing={selected} onDecided={queue.reload} />
        </div>
      )}
    </div>
  );
}
