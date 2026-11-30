import { CircleCheck, CircleDashed, ImageOff, MapPin } from "lucide-react";
import { useSelector } from "react-redux";

import { selectUser } from "../../store/authSlice";
import { Alert, Card } from "../ui";
import ListingActions from "./ListingActions";
import StatusBadge from "./StatusBadge";

function readiness(listing, user) {
  const items = [["At least one photo", listing.photos.length > 0]];
  if (!user.permissions.includes("can_manage_for_landlords")) {
    items.unshift(["Identity verified", user.kyc_status === "verified"]);
  }
  if (listing.units) items.push(["At least one unit", listing.units.length > 0]);
  if (listing.vehicle) {
    items.push([
      "Insurance still valid",
      new Date(listing.vehicle.insurance_expires_on) > new Date(),
    ]);
  }
  return items;
}

export default function ListingHeader({ eyebrow, listing, subtitle, onChange }) {
  const user = useSelector(selectUser);
  const cover = listing.photos.find((photo) => photo.is_cover) || listing.photos[0];
  const checks = readiness(listing, user);
  const showChecks = ["draft", "rejected"].includes(listing.status);

  return (
    <Card flush className="overflow-hidden">
      <div className="relative h-44 bg-gradient-to-br from-royal to-night md:h-56">
        {cover ? (
          <img src={cover.url} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sky">
            <ImageOff size={36} aria-hidden="true" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-night/85 via-night/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-5 text-white md:p-7">
          <div>
            <p className="text-sm font-bold tracking-wide text-gold uppercase">{eyebrow}</p>
            <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">{listing.title}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sky">
              <MapPin size={16} aria-hidden="true" /> {subtitle}
            </p>
          </div>
          <StatusBadge status={listing.status} />
        </div>
      </div>
      <div className="flex flex-col gap-4 p-5 md:p-7">
        {listing.status === "rejected" && listing.review_note && (
          <Alert tone="error">Changes needed: {listing.review_note}</Alert>
        )}
        {listing.status === "pending_review" && (
          <Alert tone="info">An administrator is reviewing this listing.</Alert>
        )}
        {showChecks && (
          <ul
            className="flex flex-wrap gap-x-6 gap-y-2 text-sm"
            aria-label="Before you send it for review"
          >
            {checks.map(([label, done]) => (
              <li key={label} className="flex items-center gap-2">
                {done ? (
                  <CircleCheck size={18} className="text-ok-ink" aria-label="Done" />
                ) : (
                  <CircleDashed size={18} className="text-accent" aria-label="To do" />
                )}
                <span className={done ? "text-muted" : "font-semibold text-ink"}>{label}</span>
              </li>
            ))}
          </ul>
        )}
        <ListingActions
          listing={listing}
          onChange={(updated) => onChange({ status: updated.status })}
        />
      </div>
    </Card>
  );
}
