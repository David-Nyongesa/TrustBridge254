import L from "leaflet";

export const NAIROBI = [-1.2864, 36.8172];
export const KENYA = { center: [0.25, 37.9], zoom: 6 };

export function pinIcon() {
  return L.divIcon({
    className: "",
    iconSize: [32, 42],
    iconAnchor: [16, 41],
    html: `<svg width="32" height="42" viewBox="0 0 32 42" style="filter:drop-shadow(0 4px 6px rgb(7 19 65 / .35))"><path d="M16 41C16 41 30 26 30 15A14 14 0 1 0 2 15C2 26 16 41 16 41Z" fill="#d4a72c" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15" r="5" fill="#0b1e5b"/></svg>`,
  });
}
