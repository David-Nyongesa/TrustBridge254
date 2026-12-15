import { CircleAlert } from "lucide-react";

import { formatKES } from "../../utils/format";
import { Alert, Skeleton } from "../ui";

function Row({ label, value, strong = false }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={strong ? "font-extrabold text-heading" : "text-muted"}>{label}</dt>
      <dd
        className={`whitespace-nowrap ${strong ? "text-lg font-extrabold text-heading" : "font-semibold text-ink"}`}
      >
        {value}
      </dd>
    </div>
  );
}

/** Every amount the renter will be asked for, straight from the quote endpoint. */
export default function FeeSummary({ quote, loading, error, totalLabel = "Total" }) {
  if (error) return <Alert tone="error">{error.details?.end_date || error.message}</Alert>;
  if (loading && !quote) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Working out the price…</span>
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-5/6" />
        <Skeleton className="h-8 w-2/3" />
      </div>
    );
  }
  if (!quote) {
    return <p className="text-sm text-muted">Choose your dates and the full price appears here.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {!quote.available && (
        <p className="flex items-start gap-2 rounded-2xl bg-danger-tint p-3 text-sm font-bold text-danger">
          <CircleAlert size={18} className="mt-0.5 flex-none" aria-hidden="true" />
          This is no longer free for those dates. Pick other dates or another unit.
        </p>
      )}
      <dl aria-label="Price breakdown" className="flex flex-col gap-2 text-[15px]">
        {quote.lines.map((line) => (
          <Row key={line.label} label={line.label} value={formatKES(line.amount)} />
        ))}
        <Row label="Refundable deposit" value={formatKES(quote.deposit)} />
        <div className="border-t border-line pt-3">
          <Row label={totalLabel} value={formatKES(quote.total)} strong />
        </div>
      </dl>
    </div>
  );
}
