import {
  BadgeCheck,
  BedDouble,
  Bath,
  CalendarRange,
  ChevronRight,
  Cog,
  Fuel,
  MapPin,
  Navigation,
  Send,
  ShieldCheck,
  SteeringWheel,
  UserRound,
  Users,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";

import ContactOwner from "../../components/messages/ContactOwner";
import { Link, useParams } from "react-router-dom";

import AvailabilityCalendar from "../../components/listings/AvailabilityCalendar";
import Gallery from "../../components/listings/Gallery";
import { placeOf } from "../../components/listings/ListingCard";
import SaveButton from "../../components/listings/SaveButton";
import ShareButton from "../../components/ShareButton";
import { Alert, Avatar, Badge, ButtonLink, Card, Skeleton } from "../../components/ui";
import useResource from "../../hooks/useResource";
import { useRecent } from "../../lib/idStore";
import { formatKES } from "../../utils/format";
import { UNIT_TYPES } from "../../utils/labels";
import { vehicleQuote } from "../../utils/quote";

const PlaceMap = lazy(() => import("../../components/maps/PlaceMap"));

function Row({ label, value, strong = false }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className={strong ? "font-bold text-heading" : "text-muted"}>{label}</dt>
      <dd
        className={`text-right whitespace-nowrap ${strong ? "font-extrabold text-heading" : "font-semibold text-ink"}`}
      >
        {value}
      </dd>
    </div>
  );
}

function OwnerCard({ owner, role }) {
  return (
    <div className="flex items-center gap-4 rounded-3xl border border-line bg-surface p-5">
      <Avatar name={owner.first_name} size="h-14 w-14 text-lg" />
      <div className="flex-1">
        <p className="font-bold text-heading">
          {role} {owner.first_name}
        </p>
        <p className="text-sm text-muted">
          On TrustBridge254 since {new Date(owner.member_since).getFullYear()}
        </p>
      </div>
      {owner.verified ? (
        <Badge tone="gold" icon={BadgeCheck}>
          ID verified
        </Badge>
      ) : (
        <Badge tone="muted">Not yet verified</Badge>
      )}
    </div>
  );
}

function UnitPicker({ units, selected, onSelect }) {
  if (units.length === 0) {
    return (
      <Alert tone="info">Every unit is taken right now. Save this listing to check back.</Alert>
    );
  }
  return (
    <div role="radiogroup" aria-label="Vacant units" className="grid gap-3 sm:grid-cols-2">
      {units.map((unit) => {
        const checked = unit.id === selected?.id;
        return (
          <button
            key={unit.id}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onSelect(unit)}
            className={`flex flex-col gap-2 rounded-2xl border p-4 text-left transition ${
              checked
                ? "border-primary bg-primary/5 ring-2 ring-primary/30"
                : "border-line bg-surface hover:border-primary/40"
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-bold text-heading">Unit {unit.code}</span>
              <span className="text-sm font-semibold text-muted">{UNIT_TYPES[unit.unit_type]}</span>
            </span>
            <span className="flex gap-3 text-sm text-muted">
              {unit.bedrooms != null && (
                <span className="flex items-center gap-1">
                  <BedDouble size={15} aria-hidden="true" />{" "}
                  {unit.bedrooms === 0 ? "Studio" : `${unit.bedrooms} bed`}
                </span>
              )}
              {unit.bathrooms != null && (
                <span className="flex items-center gap-1">
                  <Bath size={15} aria-hidden="true" /> {unit.bathrooms} bath
                </span>
              )}
            </span>
            <span className="font-extrabold text-heading">
              {formatKES(unit.monthly_total, { cents: false })}
              <span className="text-sm font-semibold text-muted"> / month</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function VehicleSpecs({ vehicle }) {
  const specs = [
    [Cog, "Transmission", vehicle.transmission],
    [Fuel, "Fuel", vehicle.fuel_type],
    [Users, "Seats", vehicle.seats],
    [UserRound, "Driver age", vehicle.min_driver_age && `${vehicle.min_driver_age}+`],
    [
      SteeringWheel,
      "Hire",
      [vehicle.self_drive && "self-drive", vehicle.with_driver && "with driver"]
        .filter(Boolean)
        .join(" or "),
    ],
    [
      ShieldCheck,
      "Insurance",
      `${vehicle.insurance_type === "comprehensive" ? "Comprehensive" : "Third party"}, to ${new Date(
        vehicle.insurance_expires_on,
      ).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`,
    ],
  ].filter(([, , value]) => value);
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {specs.map(([Icon, label, value]) => (
        <li
          key={label}
          className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4"
        >
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gold-tint text-accent">
            <Icon size={20} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-xs font-bold tracking-wide text-muted uppercase">
              {label}
            </span>
            <span className="block font-bold text-ink first-letter:uppercase">{value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function PropertyPrice({ unit }) {
  if (!unit) return <p className="font-bold text-muted">No units free right now</p>;
  return (
    <>
      <div>
        <p className="text-sm font-bold text-muted">Unit {unit.code}, every month</p>
        <p className="text-3xl font-extrabold text-heading">{formatKES(unit.monthly_total)}</p>
      </div>
      <dl className="flex flex-col gap-2 text-[15px]">
        <Row label="Rent" value={formatKES(unit.monthly_rent)} />
        <Row label="Service charge" value={formatKES(unit.service_charge)} />
        <Row label="Refundable deposit" value={formatKES(unit.deposit)} />
        <div className="border-t border-line pt-2">
          <Row label="To move in" value={formatKES(unit.move_in_total)} strong />
        </div>
      </dl>
    </>
  );
}

function VehiclePrice({ vehicle, dates, driver, onDriver }) {
  const quote = dates?.end ? vehicleQuote(vehicle, dates.start, dates.end, { driver }) : null;
  return (
    <>
      <p className="text-3xl font-extrabold text-heading">
        {formatKES(vehicle.daily_rate, { cents: false })}
        <span className="text-base font-semibold text-muted"> / day</span>
      </p>
      {vehicle.with_driver && vehicle.driver_daily_rate && (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-subtle p-3">
          <span>
            <span className="block font-bold text-ink">Add a driver</span>
            <span className="text-sm text-muted">
              {formatKES(vehicle.driver_daily_rate, { cents: false })} a day
            </span>
          </span>
          <input
            type="checkbox"
            checked={driver}
            onChange={(event) => onDriver(event.target.checked)}
            className="h-5 w-5 accent-[var(--color-primary)]"
          />
        </label>
      )}
      {quote ? (
        <dl aria-label="Estimate" className="flex flex-col gap-2 text-[15px]">
          {quote.lines.map((line) => (
            <Row key={line.label} label={line.label} value={formatKES(line.amount)} />
          ))}
          {quote.saving > 0 && (
            <p className="text-sm font-bold text-ok-ink">
              Weekly rate saves you {formatKES(quote.saving, { cents: false })}
            </p>
          )}
          <Row label="Refundable deposit" value={formatKES(quote.deposit)} />
          <div className="border-t border-line pt-2">
            <Row label={`Total for ${quote.days} days`} value={formatKES(quote.total)} strong />
          </div>
        </dl>
      ) : (
        <a
          href="#dates"
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary font-bold text-white transition hover:bg-primary-hover"
        >
          <CalendarRange size={18} aria-hidden="true" />
          Choose dates for a price
        </a>
      )}
    </>
  );
}

function ApplyButton({ item, unit, dates, driver }) {
  const isProperty = item.category === "property";
  let to = null;
  if (isProperty && unit) to = `/account/apply/${item.id}?unit=${unit.id}`;
  if (!isProperty && dates?.end) {
    to = `/account/apply/${item.id}?start=${dates.start}&end=${dates.end}${driver ? "&driver=1" : ""}`;
  }
  if (!to) return null;
  return (
    <ButtonLink to={to} variant="gold" size="lg" icon={Send}>
      {isProperty ? `Apply for unit ${unit.code}` : "Request these dates"}
    </ButtonLink>
  );
}

function Section({ id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-24 flex-col gap-4">
      <h2 id={`${id}-title`} className="text-xl font-bold text-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ListingSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Loading listing…</span>
      <Skeleton className="h-64 rounded-3xl md:h-[30rem]" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    </div>
  );
}

export default function ListingPage() {
  const { id } = useParams();
  const listing = useResource(`/api/listings/${id}`);
  const recent = useRecent();
  const [unit, setUnit] = useState(null);
  const [dates, setDates] = useState(null);
  const [driver, setDriver] = useState(false);
  const item = listing.data;
  const push = recent.push;

  useEffect(() => {
    if (item) push(item.id);
  }, [item, push]);

  if (listing.error?.status === 404) {
    return (
      <section className="flex flex-col items-start gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight text-heading">
          Listing not available
        </h1>
        <p className="text-muted">It may have been rented out or paused by the owner.</p>
        <ButtonLink to="/houses" variant="royal">
          Search other listings
        </ButtonLink>
      </section>
    );
  }
  if (listing.error) return <Alert tone="error">{listing.error.message}</Alert>;
  if (!item) return <ListingSkeleton />;

  const isProperty = item.category === "property";
  const section = isProperty ? ["/houses", "Houses"] : ["/vehicles", "Cars and motorcycles"];
  const chosenUnit = unit || item.units[0] || null;
  const hasPin = item.latitude != null && item.longitude != null;

  return (
    <div className="flex animate-fade-up flex-col gap-6">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
          <li>
            <Link to="/" className="font-semibold hover:text-heading">
              Home
            </Link>
          </li>
          <ChevronRight size={14} aria-hidden="true" />
          <li>
            <Link to={section[0]} className="font-semibold hover:text-heading">
              {section[1]}
            </Link>
          </li>
          <ChevronRight size={14} aria-hidden="true" />
          <li aria-current="page">{item.county.name}</li>
        </ol>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-1 text-sm font-semibold text-muted">
            <MapPin size={15} aria-hidden="true" />
            {placeOf(item)}
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-heading md:text-4xl">
            {item.title}
          </h1>
          {item.vehicle && (
            <p className="mt-1 text-muted">
              {item.vehicle.make} {item.vehicle.model}, {item.vehicle.year} ·{" "}
              {item.vehicle.registration_no}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <ShareButton title={item.title} />
          <SaveButton listing={item} variant="full" />
        </div>
      </div>

      <Gallery photos={item.photos} title={item.title} vehicle={!isProperty} />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-10">
          <OwnerCard owner={item.owner} role={isProperty ? "Landlord" : "Owner"} />
          {item.description && (
            <Section id="about" title="About">
              <p className="leading-relaxed whitespace-pre-line text-ink">{item.description}</p>
            </Section>
          )}
          {isProperty ? (
            <Section id="units" title={`Vacant units (${item.units.length})`}>
              <UnitPicker units={item.units} selected={chosenUnit} onSelect={setUnit} />
            </Section>
          ) : (
            <>
              <Section id="specs" title="What you get">
                <VehicleSpecs vehicle={item.vehicle} />
              </Section>
              <Section id="dates" title="Choose your dates">
                <AvailabilityCalendar listingId={item.id} value={dates} onChange={setDates} />
              </Section>
            </>
          )}
          <Section id="location" title="Where it is">
            {hasPin ? (
              <>
                <div className="h-80 overflow-hidden rounded-3xl border border-line">
                  <Suspense fallback={<Skeleton className="h-full rounded-none" />}>
                    <PlaceMap latitude={item.latitude} longitude={item.longitude} />
                  </Suspense>
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-fit items-center gap-2 font-bold text-link underline-offset-4 hover:underline"
                >
                  <Navigation size={16} aria-hidden="true" />
                  Get directions
                </a>
              </>
            ) : (
              <p className="text-muted">
                {placeOf(item)}. The owner shares the exact spot once you book.
              </p>
            )}
          </Section>
        </div>

        <aside aria-label="Price">
          <Card className="flex flex-col gap-5 lg:sticky lg:top-24">
            {isProperty ? (
              <PropertyPrice unit={chosenUnit} />
            ) : (
              <VehiclePrice
                vehicle={item.vehicle}
                dates={dates}
                driver={driver}
                onDriver={setDriver}
              />
            )}
            <ApplyButton item={item} unit={chosenUnit} dates={dates} driver={driver} />
            <ContactOwner listing={item} />
            <p className="flex items-start gap-2 text-sm text-muted">
              <ShieldCheck size={18} className="mt-0.5 flex-none text-ok-ink" aria-hidden="true" />
              Every fee is shown here. Nothing is charged until you and the owner both sign.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
