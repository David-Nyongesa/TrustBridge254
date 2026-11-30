const kes = new Intl.NumberFormat("en-KE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatKES(amount) {
  return `KES ${kes.format(Number(amount))}`;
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
