import { BadgeCheck, Heart, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";

import ListingCard, { ListingCardSkeleton, placeOf } from "../../components/listings/ListingCard";
import { Button, ButtonLink, EmptyState, PageTitle } from "../../components/ui";
import useListings from "../../hooks/useListings";
import { useShortlist } from "../../lib/idStore";
import { formatKES } from "../../utils/format";

const ROWS = {
  property: [
    [
      "From, per month",
      (l) => (l.price == null ? "None free" : formatKES(l.price, { cents: false })),
    ],
    [
      "To move in",
      (l) => (l.move_in_total == null ? "—" : formatKES(l.move_in_total, { cents: false })),
    ],
    ["Units free", (l) => l.available_units],
    ["Area", placeOf],
    ["Owner", (l) => (l.owner.verified ? "ID verified" : "Not yet verified")],
  ],
  vehicle: [
    ["Per day", (l) => formatKES(l.vehicle.daily_rate, { cents: false })],
    [
      "Per week",
      (l) => (l.vehicle.weekly_rate ? formatKES(l.vehicle.weekly_rate, { cents: false }) : "—"),
    ],
    ["Deposit", (l) => formatKES(l.vehicle.deposit, { cents: false })],
    ["Vehicle", (l) => `${l.vehicle.make} ${l.vehicle.model}, ${l.vehicle.year}`],
    ["Gearbox", (l) => l.vehicle.transmission || "—"],
    ["Pick-up", placeOf],
    ["Owner", (l) => (l.owner.verified ? "ID verified" : "Not yet verified")],
  ],
};

function Compare({ kind, listings }) {
  const cheapest = Math.min(...listings.map((l) => Number(l.price ?? Infinity)));
  return (
    <section aria-labelledby={`compare-${kind}`} className="flex flex-col gap-3">
      <h2 id={`compare-${kind}`} className="text-xl font-bold text-heading">
        Compare {kind === "property" ? "homes" : "vehicles"}
      </h2>
      <div className="overflow-x-auto rounded-3xl border border-line bg-surface shadow-card">
        <table className="w-full min-w-[560px] text-left text-[15px]">
          <thead>
            <tr className="border-b border-line">
              <td className="w-40 p-4" />
              {listings.map((listing) => (
                <th key={listing.id} scope="col" className="p-4 align-bottom">
                  <Link
                    to={`/listings/${listing.id}`}
                    className="font-bold text-heading hover:text-link"
                  >
                    {listing.title}
                  </Link>
                  {Number(listing.price) === cheapest && listings.length > 1 && (
                    <span className="mt-1 block w-fit rounded-full bg-ok px-2 py-0.5 text-xs font-bold text-ok-ink">
                      Lowest price
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS[kind].map(([label, value]) => (
              <tr key={label} className="border-b border-line last:border-0 odd:bg-subtle/40">
                <th scope="row" className="p-4 text-sm font-bold text-muted">
                  {label}
                </th>
                {listings.map((listing) => (
                  <td
                    key={listing.id}
                    className="p-4 font-semibold text-ink first-letter:uppercase"
                  >
                    {label === "Owner" && listing.owner.verified ? (
                      <span className="flex items-center gap-1">
                        <BadgeCheck size={16} className="text-accent" aria-hidden="true" />
                        {value(listing)}
                      </span>
                    ) : (
                      value(listing)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function ShortlistPage() {
  const shortlist = useShortlist();
  const listings = useListings(shortlist.ids);
  const homes = listings?.filter((l) => l.category === "property") || [];
  const vehicles = listings?.filter((l) => l.category !== "property") || [];

  return (
    <div className="flex flex-col gap-8">
      <PageTitle
        title="Your shortlist"
        actions={
          shortlist.ids.length > 0 && (
            <Button variant="ghost" icon={Trash2} onClick={shortlist.clear}>
              Clear all
            </Button>
          )
        }
      >
        Saved on this device so you can compare before you decide.
      </PageTitle>
      {listings === null && shortlist.ids.length > 0 && (
        <div role="status" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <span className="sr-only">Loading saved listings…</span>
          {shortlist.ids.slice(0, 3).map((id) => (
            <ListingCardSkeleton key={id} />
          ))}
        </div>
      )}
      {(shortlist.ids.length === 0 || listings?.length === 0) && (
        <EmptyState
          icon={Heart}
          title="Nothing saved yet"
          action={
            <ButtonLink to="/houses" variant="royal">
              Find a house
            </ButtonLink>
          }
        >
          Tap the heart on any listing to keep it here.
        </EmptyState>
      )}
      {listings?.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}
      {homes.length > 1 && <Compare kind="property" listings={homes} />}
      {vehicles.length > 1 && <Compare kind="vehicle" listings={vehicles} />}
    </div>
  );
}
