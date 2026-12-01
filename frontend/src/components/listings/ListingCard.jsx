import { BadgeCheck, Building2, Camera, Car, Cog, MapPin, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { formatKES } from "../../utils/format";
import { Skeleton } from "../ui";
import SaveButton from "./SaveButton";

export function placeOf(listing) {
  return [
    ...new Set([listing.neighbourhood, listing.town, listing.county.name].filter(Boolean)),
  ].join(", ");
}

function Facts({ listing }) {
  const vehicle = listing.vehicle;
  const facts = vehicle
    ? [
        vehicle.transmission && [Cog, vehicle.transmission],
        vehicle.seats && [Users, `${vehicle.seats} seats`],
        [
          Car,
          [vehicle.self_drive && "Self-drive", vehicle.with_driver && "with driver"]
            .filter(Boolean)
            .join(" or "),
        ],
      ]
    : [
        [
          Building2,
          `${listing.available_units} unit${listing.available_units === 1 ? "" : "s"} free`,
        ],
      ];
  return (
    <ul className="flex flex-wrap gap-1.5">
      {facts
        .filter((fact) => fact && fact[1])
        .map(([Icon, text]) => (
          <li
            key={text}
            className="flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold text-muted first-letter:uppercase"
          >
            <Icon size={13} aria-hidden="true" />
            <span className="first-letter:uppercase">{text}</span>
          </li>
        ))}
    </ul>
  );
}

function Price({ listing }) {
  const isProperty = listing.price_period === "month";
  if (listing.price == null) return <p className="font-bold text-muted">No units free</p>;
  return (
    <p className="text-heading">
      {isProperty && <span className="text-sm text-muted">From </span>}
      <span className="text-lg font-extrabold">{formatKES(listing.price, { cents: false })}</span>
      <span className="text-sm text-muted"> / {listing.price_period}</span>
    </p>
  );
}

export default function ListingCard({ listing, layout = "grid", active = false, onHover }) {
  const isList = layout !== "grid";
  const compact = layout === "compact";
  const Placeholder = listing.vehicle ? Car : Building2;
  return (
    <article
      id={`card-${listing.id}`}
      onMouseEnter={() => onHover?.(listing.id)}
      onMouseLeave={() => onHover?.(null)}
      onFocus={() => onHover?.(listing.id)}
      className={`group relative flex overflow-hidden rounded-3xl border bg-surface shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lift ${
        active ? "border-gold ring-2 ring-gold/40" : "border-line"
      } ${isList ? "flex-col sm:flex-row" : "flex-col"}`}
    >
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-royal to-night ${
          isList
            ? `aspect-[4/3] sm:aspect-auto ${compact ? "sm:w-44" : "sm:w-72"} sm:flex-none`
            : "aspect-[4/3]"
        }`}
      >
        {listing.cover_url ? (
          <img
            src={listing.cover_url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-sky/60">
            <Placeholder size={44} aria-hidden="true" />
          </span>
        )}
        <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-night/60 to-transparent" />
        {listing.owner?.verified && (
          <span
            title="Verified owner"
            className={`absolute top-3 left-3 flex items-center gap-1 rounded-full bg-white/95 py-1 text-xs font-bold text-royal shadow-sm ${
              compact ? "px-1" : "px-2.5"
            }`}
          >
            <BadgeCheck size={14} className="text-gold-deep" aria-hidden="true" />
            <span className={compact ? "sr-only" : ""}>Verified owner</span>
          </span>
        )}
        <SaveButton listing={listing} className="absolute top-3 right-3" />
        {listing.photo_count > 1 && (
          <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-night/60 px-2 py-0.5 text-xs font-bold text-white backdrop-blur">
            <Camera size={13} aria-hidden="true" />
            {listing.photo_count}
            <span className="sr-only"> photos</span>
          </span>
        )}
      </div>
      <div className={`flex flex-1 flex-col gap-2 ${compact ? "p-4" : "p-5"}`}>
        <p className="flex items-center gap-1 text-sm text-muted">
          <MapPin size={14} aria-hidden="true" />
          {placeOf(listing)}
        </p>
        <h3 className={`font-bold text-ink ${compact ? "" : "text-lg"} leading-snug`}>
          <Link
            to={`/listings/${listing.id}`}
            className="rounded outline-none after:absolute after:inset-0 focus-visible:underline group-hover:text-link"
          >
            {listing.title}
          </Link>
        </h3>
        {listing.vehicle && (
          <p className="text-sm text-muted">
            {listing.vehicle.make} {listing.vehicle.model} · {listing.vehicle.year}
          </p>
        )}
        <Facts listing={listing} />
        <div className="mt-auto pt-2">
          <Price listing={listing} />
        </div>
      </div>
    </article>
  );
}

export function ListingCardSkeleton({ layout = "grid" }) {
  return (
    <div
      aria-hidden="true"
      className={`flex overflow-hidden rounded-3xl border border-line bg-surface ${
        layout === "grid" ? "flex-col" : "flex-col sm:flex-row"
      }`}
    >
      <Skeleton
        className={`rounded-none ${layout === "grid" ? "aspect-[4/3]" : "aspect-[4/3] sm:aspect-auto sm:h-44 sm:w-72"}`}
      />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="mt-2 h-6 w-1/3" />
      </div>
    </div>
  );
}
