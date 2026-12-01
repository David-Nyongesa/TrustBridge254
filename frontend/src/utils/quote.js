import { daysBetween } from "./format";

// Hire estimate: whole weeks at the weekly rate when the owner set one, the rest by the day.
export function vehicleQuote(vehicle, start, end, { driver = false } = {}) {
  const days = daysBetween(start, end);
  const daily = Number(vehicle.daily_rate);
  const weekly = vehicle.weekly_rate ? Number(vehicle.weekly_rate) : null;
  const weeks = weekly ? Math.floor(days / 7) : 0;
  const rest = days - weeks * 7;
  const lines = [];
  if (weeks)
    lines.push({ label: `${weeks} week${weeks === 1 ? "" : "s"}`, amount: weeks * weekly });
  if (rest) lines.push({ label: `${rest} day${rest === 1 ? "" : "s"}`, amount: rest * daily });
  if (driver && vehicle.driver_daily_rate) {
    lines.push({
      label: `Driver, ${days} day${days === 1 ? "" : "s"}`,
      amount: days * Number(vehicle.driver_daily_rate),
    });
  }
  const hire = lines.reduce((sum, line) => sum + line.amount, 0);
  const deposit = Number(vehicle.deposit);
  return {
    days,
    lines,
    hire,
    deposit,
    total: hire + deposit,
    saving: days * daily - (weeks * weekly + rest * daily),
  };
}
