import { useEffect, useState } from "react";

import { api } from "../api/client";

export function toCard(detail) {
  const cover = detail.photos.find((photo) => photo.is_cover) || detail.photos[0];
  const lowest = detail.units.reduce(
    (best, unit) => (!best || Number(unit.monthly_rent) < Number(best.monthly_rent) ? unit : best),
    null,
  );
  return {
    ...detail,
    cover_url: cover?.url ?? null,
    photo_count: detail.photos.length,
    price: detail.vehicle ? detail.vehicle.daily_rate : (lowest?.monthly_rent ?? null),
    price_period: detail.vehicle ? "day" : "month",
    available_units: detail.units.length,
    move_in_total: lowest?.move_in_total ?? null,
  };
}

// Loads the public page of each id; listings that are no longer live are dropped.
export default function useListings(ids) {
  const [listings, setListings] = useState(null);
  const key = ids.join(",");

  useEffect(() => {
    let current = true;
    const wanted = key ? key.split(",") : [];
    Promise.all(wanted.map((id) => api(`/api/listings/${id}`).catch(() => null))).then((found) => {
      if (current) setListings(found.filter(Boolean).map(toCard));
    });
    return () => {
      current = false;
    };
  }, [key]);

  return listings;
}
