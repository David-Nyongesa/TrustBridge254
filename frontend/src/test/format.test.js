import { describe, expect, it } from "vitest";

import {
  addDays,
  daysBetween,
  formatCompactKES,
  formatDateTime,
  formatDay,
  formatKES,
  formatPhone,
  formatRelative,
  normalisePhone,
} from "../utils/format";
import { vehicleQuote } from "../utils/quote";

describe("format helpers", () => {
  it("shows money in KES with two decimals", () => {
    expect(formatKES(45000)).toBe("KES 45,000.00");
    expect(formatKES("1234.5")).toBe("KES 1,234.50");
  });

  it("drops cents on whole prices and shortens map labels", () => {
    expect(formatKES("30000.00", { cents: false })).toBe("KES 30,000");
    expect(formatCompactKES("30000.00")).toBe("30K");
    expect(formatCompactKES(3500)).toBe("3.5K");
    expect(formatCompactKES(1250000)).toBe("1.3M");
    expect(formatCompactKES(800)).toBe("800");
  });

  it("works with calendar dates", () => {
    expect(formatDay("2026-12-01")).toBe("Tue 1 Dec");
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("estimates a hire with weekly pricing, a driver and the deposit", () => {
    const vehicle = {
      daily_rate: "3500.00",
      weekly_rate: "21000.00",
      driver_daily_rate: "2000.00",
      deposit: "10000.00",
    };
    const quote = vehicleQuote(vehicle, "2026-12-01", "2026-12-10", { driver: true });

    expect(quote.days).toBe(9);
    expect(quote.lines).toEqual([
      { label: "1 week", amount: 21000 },
      { label: "2 days", amount: 7000 },
      { label: "Driver, 9 days", amount: 18000 },
    ]);
    expect([quote.hire, quote.total, quote.saving]).toEqual([46000, 56000, 3500]);
    expect(
      vehicleQuote({ ...vehicle, weekly_rate: null }, "2026-12-01", "2026-12-03").lines,
    ).toEqual([{ label: "2 days", amount: 7000 }]);
  });

  it("shows UTC timestamps in Nairobi time", () => {
    expect(formatDateTime("2026-11-29T06:30:00Z")).toBe("29 Nov 2026, 09:30");
    expect(formatDateTime("2026-12-31T22:15:00Z")).toBe("01 Jan 2027, 01:15");
  });

  it("accepts the usual ways Kenyans write a mobile number", () => {
    expect(normalisePhone("0712 345 678")).toBe("254712345678");
    expect(normalisePhone("+254712345678")).toBe("254712345678");
    expect(normalisePhone("0110-000-004")).toBe("254110000004");
    expect(normalisePhone("254712345678")).toBe("254712345678");
  });

  it("refuses numbers that are not Kenyan mobiles", () => {
    expect(normalisePhone("0201234567")).toBeNull();
    expect(normalisePhone("07123")).toBeNull();
    expect(normalisePhone("447911123456")).toBeNull();
  });

  it("shows stored numbers the way people write them", () => {
    expect(formatPhone("254712345678")).toBe("0712 345 678");
  });
});

describe("formatRelative", () => {
  const now = new Date("2026-12-02T09:00:00Z");

  it("describes recent times in words", () => {
    expect(formatRelative("2026-12-02T08:59:30Z", now)).toBe("just now");
    expect(formatRelative("2026-12-02T08:45:00Z", now)).toBe("15 minutes ago");
    expect(formatRelative("2026-12-02T06:00:00Z", now)).toBe("3 hours ago");
    expect(formatRelative("2026-12-01T09:00:00Z", now)).toBe("yesterday");
  });

  it("falls back to the date after a week", () => {
    expect(formatRelative("2026-11-20T09:00:00Z", now)).toBe("20 Nov 2026");
  });
});
