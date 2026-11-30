import { Building2, CarFront, CircleDashed, Clock3, Eye, Plus } from "lucide-react";
import { useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";

import StatusBadge from "../../components/listings/StatusBadge";
import { Alert, ButtonLink, EmptyState, PageTitle, Skeleton } from "../../components/ui";
import useResource from "../../hooks/useResource";
import { selectUser } from "../../store/authSlice";
import { formatKES } from "../../utils/format";

const FILTERS = [
  ["all", "All"],
  ["active", "Live"],
  ["pending_review", "In review"],
  ["draft", "Drafts"],
  ["rejected", "Needs changes"],
  ["paused", "Paused"],
  ["archived", "Archived"],
];

function price(listing) {
  if (listing.vehicle) return `${formatKES(listing.vehicle.daily_rate)} / day`;
  const rents = listing.units.map((unit) => Number(unit.monthly_rent));
  return rents.length ? `From ${formatKES(Math.min(...rents))} / month` : "No units yet";
}

function manageUrl(listing) {
  return listing.vehicle ? `/account/vehicles/${listing.id}` : `/account/properties/${listing.id}`;
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gold-tint text-accent">
        <Icon size={22} aria-hidden="true" />
      </span>
      <span>
        <span className="block text-2xl font-extrabold text-heading">{value}</span>
        <span className="text-sm font-semibold text-muted">{label}</span>
      </span>
    </div>
  );
}

function ListingTile({ listing }) {
  const cover = listing.photos.find((photo) => photo.is_cover);
  const vacant = listing.units?.filter((unit) => unit.status === "vacant").length;
  const headingId = `listing-${listing.id}`;
  return (
    <Link
      to={manageUrl(listing)}
      aria-labelledby={headingId}
      aria-describedby={`${headingId}-meta`}
      className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-card transition hover:-translate-y-1 hover:shadow-lift"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-royal to-night">
        {cover && (
          <img
            src={cover.url}
            alt=""
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        )}
        <span className="absolute top-3 left-3">
          <StatusBadge status={listing.status} />
        </span>
      </div>
      <div id={`${headingId}-meta`} className="flex flex-1 flex-col gap-1 p-5">
        <p className="text-sm text-muted">
          {listing.town}, {listing.county.name}
        </p>
        <h2 id={headingId} className="font-bold text-ink group-hover:text-link">
          {listing.title}
          <span className="sr-only">, manage</span>
        </h2>
        <p className="mt-auto pt-3 font-extrabold text-heading">{price(listing)}</p>
        {listing.units && (
          <p className="text-sm text-muted">
            {listing.units.length} unit{listing.units.length === 1 ? "" : "s"} · {vacant} vacant
          </p>
        )}
      </div>
    </Link>
  );
}

export default function MyListingsPage() {
  const user = useSelector(selectUser);
  const [filter, setFilter] = useState("all");
  const isVehicleOwner = user.permissions.includes("can_list_vehicles");
  const listings = useResource(isVehicleOwner ? "/api/vehicles" : "/api/properties");
  const canCreate = isVehicleOwner || user.permissions.includes("can_list_properties");
  const newUrl = isVehicleOwner ? "/account/vehicles/new" : "/account/properties/new";
  const newLabel = isVehicleOwner ? "Add a vehicle" : "Add a property";
  const items = listings.data || [];
  const shown = filter === "all" ? items : items.filter((item) => item.status === filter);
  const count = (status) => items.filter((item) => item.status === status).length;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title={
          isVehicleOwner
            ? "My vehicles"
            : user.permissions.includes("can_list_properties")
              ? "My properties"
              : "Managed properties"
        }
        actions={
          canCreate && (
            <ButtonLink to={newUrl} variant="gold" icon={Plus}>
              {newLabel}
            </ButtonLink>
          )
        }
      >
        Drafts stay private until you send them for review.
      </PageTitle>

      {listings.error && <Alert tone="error">{listings.error.message}</Alert>}

      {listings.loading && !listings.data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status">
          <span className="sr-only">Loading…</span>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-72 rounded-3xl" />
          ))}
        </div>
      )}

      {listings.data && items.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              icon={isVehicleOwner ? CarFront : Building2}
              label="Listings"
              value={items.length}
            />
            <Stat icon={Eye} label="Live" value={count("active")} />
            <Stat icon={Clock3} label="In review" value={count("pending_review")} />
            <Stat icon={CircleDashed} label="Drafts" value={count("draft") + count("rejected")} />
          </div>
          <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
            {FILTERS.filter(([value]) => value === "all" || count(value) > 0).map(
              ([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={`min-h-10 rounded-full px-4 text-sm font-bold transition ${
                    filter === value
                      ? "bg-primary text-white"
                      : "bg-surface text-ink ring-1 ring-line hover:bg-subtle"
                  }`}
                >
                  {label} {value !== "all" && <span className="opacity-70">{count(value)}</span>}
                </button>
              ),
            )}
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((listing) => (
              <ListingTile key={listing.id} listing={listing} />
            ))}
          </div>
        </>
      )}

      {listings.data?.length === 0 && (
        <EmptyState
          icon={isVehicleOwner ? CarFront : Building2}
          title={isVehicleOwner ? "No vehicles yet" : "No properties yet"}
          action={
            canCreate && (
              <ButtonLink to={newUrl} variant="royal" icon={Plus}>
                {newLabel}
              </ButtonLink>
            )
          }
        >
          {canCreate
            ? "Add your first listing with its prices and photos, then send it for review."
            : "Landlords can give you access to a property they own."}
        </EmptyState>
      )}
    </div>
  );
}
