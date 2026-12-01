import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";

import { formatCompactKES, formatKES } from "../../utils/format";
import { KENYA } from "./pin";

function priceIcon(listing, active) {
  return L.divIcon({
    className: "",
    iconSize: [88, 36],
    iconAnchor: [44, 36],
    html: `<span class="tb-price-pin${active ? " is-active" : ""}">KES ${formatCompactKES(listing.price)}</span>`,
  });
}

function FitToPins({ pinned }) {
  const map = useMap();
  useEffect(() => {
    if (!pinned.length) return;
    const bounds = L.latLngBounds(pinned.map((l) => [l.latitude, l.longitude]));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14, animate: true });
  }, [map, pinned]);
  return null;
}

export default function ResultsMap({ listings, activeId, onSelect }) {
  const pinned = useMemo(
    () => listings.filter((listing) => listing.latitude != null && listing.longitude != null),
    [listings],
  );
  return (
    <MapContainer center={KENYA.center} zoom={KENYA.zoom} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitToPins pinned={pinned} />
      {pinned.map((listing) => (
        <Marker
          key={listing.id}
          position={[listing.latitude, listing.longitude]}
          icon={priceIcon(listing, listing.id === activeId)}
          zIndexOffset={listing.id === activeId ? 1000 : 0}
          title={listing.title}
          eventHandlers={{ click: () => onSelect(listing.id) }}
        >
          <Popup closeButton={false} className="tb-popup">
            <Link to={`/listings/${listing.id}`} className="block w-56">
              {listing.cover_url && (
                <img src={listing.cover_url} alt="" className="h-28 w-full object-cover" />
              )}
              <span className="block p-3">
                <span className="block font-bold text-ink">{listing.title}</span>
                <span className="block text-sm text-muted">
                  {formatKES(listing.price, { cents: false })} / {listing.price_period}
                </span>
              </span>
            </Link>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
