const kes = new Intl.NumberFormat("en-KE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const kesWhole = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

export function formatKES(amount, { cents = true } = {}) {
  const value = Number(amount);
  return `KES ${(cents ? kes : kesWhole).format(value)}`;
}

export function formatCompactKES(amount) {
  const value = Number(amount);
  if (value >= 1e6) return `${Number((value / 1e6).toFixed(1))}M`;
  if (value >= 1e3) return `${Number((value / 1e3).toFixed(value >= 1e4 ? 0 : 1))}K`;
  return String(Math.round(value));
}

const day = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function formatDay(isoDate) {
  return day.format(new Date(`${isoDate}T00:00:00Z`)).replace(",", "");
}

export function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(start, end) {
  return Math.round((new Date(`${end}T00:00:00Z`) - new Date(`${start}T00:00:00Z`)) / 86400000);
}

const nairobiDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Nairobi",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDateTime(iso) {
  const parts = Object.fromEntries(
    nairobiDate.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute}`;
}

export function normalisePhone(input) {
  const digits = String(input).replace(/[\s-]/g, "").replace(/^\+/, "");
  const local = digits.match(/^0([17]\d{8})$/);
  if (local) return `254${local[1]}`;
  return /^254[17]\d{8}$/.test(digits) ? digits : null;
}

export function formatPhone(stored) {
  const rest = String(stored).slice(3);
  return `0${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`;
}

const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });

export function formatRelative(iso, now = new Date()) {
  const seconds = Math.round((new Date(iso) - now) / 1000);
  const minutes = Math.round(seconds / 60);
  const hours = Math.round(minutes / 60);
  const days = Math.round(hours / 24);
  if (Math.abs(seconds) < 60) return "just now";
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  if (Math.abs(days) < 7) return relative.format(days, "day");
  return formatDateTime(iso).split(",")[0];
}
