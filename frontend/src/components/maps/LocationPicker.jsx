import "leaflet/dist/leaflet.css";

import { LocateFixed } from "lucide-react";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

import { Button } from "../ui";
import { NAIROBI, pinIcon } from "./pin";

function ClickToPlace({ onPick }) {
  useMapEvents({ click: (event) => onPick([event.latlng.lat, event.latlng.lng]) });
  return null;
}

function FlyTo({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.flyTo(position, Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [map, position]);
  return null;
}

const round = (value) => Math.round(value * 1e6) / 1e6;

export default function LocationPicker({ value, onChange }) {
  const [locating, setLocating] = useState(false);
  const position = value ? [value.latitude, value.longitude] : null;
  const pick = ([latitude, longitude]) =>
    onChange({ latitude: round(latitude), longitude: round(longitude) });

  function useMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        pick([coords.latitude, coords.longitude]);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative h-80 overflow-hidden rounded-2xl ring-1 ring-line">
        <MapContainer
          center={position || NAIROBI}
          zoom={position ? 15 : 11}
          minZoom={6}
          maxBounds={[
            [-5.5, 33],
            [5.8, 43],
          ]}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToPlace onPick={pick} />
          <FlyTo position={position} />
          {position && (
            <Marker
              position={position}
              icon={pinIcon()}
              draggable
              eventHandlers={{
                dragend: (event) =>
                  pick([event.target.getLatLng().lat, event.target.getLatLng().lng]),
              }}
            />
          )}
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Button
          size="sm"
          variant="outline"
          icon={LocateFixed}
          busy={locating}
          onClick={useMyLocation}
        >
          Use my location
        </Button>
        {position ? (
          <>
            <span className="font-mono text-muted">
              {position[0].toFixed(5)}, {position[1].toFixed(5)}
            </span>
            <Button size="sm" variant="quiet" onClick={() => onChange(null)}>
              Remove pin
            </Button>
          </>
        ) : (
          <span className="text-muted">Click the map to drop a pin. Drag it to adjust.</span>
        )}
      </div>
    </div>
  );
}
