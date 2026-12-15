import { useEffect, useState } from "react";

import { api } from "../api/client";

/** Price for a unit or a vehicle hire. Stays idle until `ready` says the details are complete. */
export default function useQuote(listingId, params, ready) {
  const [state, setState] = useState({ quote: null, error: null, loading: false });
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== "" && value != null && value !== false),
  ).toString();
  const active = Boolean(listingId && ready);

  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    setState((now) => ({ ...now, loading: true, error: null }));
    api(`/api/listings/${listingId}/quote?${query}`)
      .then((quote) => current && setState({ quote, error: null, loading: false }))
      .catch((error) => current && setState({ quote: null, error, loading: false }));
    return () => {
      current = false;
    };
  }, [listingId, query, active]);

  return active ? state : { quote: null, error: null, loading: false };
}
