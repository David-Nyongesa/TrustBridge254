import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import useResource from "../../hooks/useResource";
import { addDays, daysBetween, formatDay } from "../../utils/format";
import { Alert, Skeleton } from "../ui";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function monthsBetween(start, end) {
  const months = [];
  let cursor = `${start.slice(0, 7)}-01`;
  while (cursor < end) {
    months.push(cursor);
    const d = new Date(`${cursor}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + 1);
    cursor = d.toISOString().slice(0, 10);
  }
  return months;
}

function Month({ first, dayState, onPick, onHover }) {
  const date = new Date(`${first}T00:00:00Z`);
  const title = date.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const offset = (date.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const days = Array.from({ length }, (_, i) => addDays(first, i));

  return (
    <div role="group" aria-label={title}>
      <h3 className="mb-3 text-center font-bold text-heading">{title}</h3>
      <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
        {WEEKDAYS.map((day) => (
          <span key={day} aria-hidden="true" className="py-1 text-xs font-bold text-muted">
            {day}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {days.map((day) => {
          const state = dayState(day);
          const edge = state.start || state.end;
          return (
            <span
              key={day}
              className={`flex justify-center ${
                state.inRange && !edge ? "bg-primary/10" : ""
              } ${state.start && state.rangeOpen ? "rounded-l-full bg-primary/10" : ""} ${
                state.end ? "rounded-r-full bg-primary/10" : ""
              }`}
            >
              <button
                type="button"
                disabled={state.disabled}
                aria-pressed={edge || state.inRange ? true : undefined}
                aria-label={`${formatDay(day)}${state.booked ? ", booked" : ""}`}
                onClick={() => onPick(day)}
                onMouseEnter={() => onHover(day)}
                className={`flex h-10 w-10 items-center justify-center rounded-full font-semibold transition ${
                  edge
                    ? "bg-primary text-white shadow-sm"
                    : state.booked
                      ? "cursor-not-allowed text-muted/60 line-through"
                      : state.disabled
                        ? "cursor-not-allowed text-line"
                        : "text-ink hover:bg-subtle hover:ring-1 hover:ring-primary"
                }`}
              >
                {Number(day.slice(8))}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

// `value` is { start, end } with `end` the return day (exclusive, like a hotel check-out).
export default function AvailabilityCalendar({ listingId, value, onChange }) {
  const availability = useResource(`/api/listings/${listingId}/availability`);
  const [page, setPage] = useState(0);
  const [hover, setHover] = useState(null);

  if (availability.error) return <Alert tone="error">{availability.error.message}</Alert>;
  if (!availability.data) return <Skeleton className="h-80 rounded-3xl" />;

  const { start: windowStart, end: windowEnd, booked } = availability.data;
  const isBooked = (day) => booked.some((period) => day >= period.start && day < period.end);
  const rangeIsFree = (from, to) => {
    for (let day = from; day < to; day = addDays(day, 1)) if (isBooked(day)) return false;
    return true;
  };
  const selection = value || { start: null, end: null };
  const previewEnd =
    selection.start &&
    !selection.end &&
    hover > selection.start &&
    rangeIsFree(selection.start, hover)
      ? hover
      : null;
  const rangeEnd = selection.end || previewEnd;

  function dayState(day) {
    const outside = day < windowStart || day >= windowEnd;
    const bookedDay = !outside && isBooked(day);
    return {
      booked: bookedDay,
      disabled: outside || bookedDay,
      start: day === selection.start,
      end: day === selection.end,
      rangeOpen: Boolean(rangeEnd),
      inRange: Boolean(selection.start && rangeEnd && day > selection.start && day <= rangeEnd),
    };
  }

  function pick(day) {
    if (!selection.start || selection.end || day <= selection.start) {
      onChange({ start: day, end: null });
    } else if (rangeIsFree(selection.start, day)) {
      onChange({ start: selection.start, end: day });
    } else {
      onChange({ start: day, end: null });
    }
  }

  const months = monthsBetween(windowStart, windowEnd);
  const shown = months.slice(page, page + 2);
  const summary = booked.length
    ? `Booked: ${booked.map((p) => `${formatDay(p.start)} to ${formatDay(addDays(p.end, -1))}`).join(", ")}.`
    : "Free every day for the next 60 days.";
  const arrow =
    "flex h-10 w-10 items-center justify-center rounded-full text-heading ring-1 ring-line transition hover:bg-subtle disabled:opacity-30";

  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card">
      <p className="sr-only">{summary}</p>
      <div className="flex items-center justify-between">
        <p className="font-bold text-heading" aria-live="polite">
          {selection.start && selection.end
            ? `${formatDay(selection.start)} → ${formatDay(selection.end)} · ${daysBetween(selection.start, selection.end)} days`
            : selection.start
              ? "Now pick the return day"
              : "Pick your pick-up day"}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className={arrow}
            aria-label="Earlier months"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={arrow}
            aria-label="Later months"
            disabled={page + 2 >= months.length}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="grid gap-8 sm:grid-cols-2" onMouseLeave={() => setHover(null)}>
        {shown.map((first) => (
          <Month key={first} first={first} dayState={dayState} onPick={pick} onHover={setHover} />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-muted">
        <span className="flex flex-wrap gap-4">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-primary" aria-hidden="true" /> Your dates
          </span>
          <span className="flex items-center gap-2">
            <span className="text-muted/60 line-through" aria-hidden="true">
              12
            </span>
            Booked
          </span>
        </span>
        {selection.start && (
          <button
            type="button"
            className="font-bold text-link underline-offset-4 hover:underline"
            onClick={() => onChange(null)}
          >
            Clear dates
          </button>
        )}
      </div>
    </div>
  );
}
