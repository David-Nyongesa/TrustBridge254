import { describe, expect, it } from "vitest";

import {
  formatDateTime,
  formatKES,
  formatPhone,
  formatRelative,
  normalisePhone,
} from "../utils/format";

describe("format helpers", () => {
  it("shows money in KES with two decimals", () => {
    expect(formatKES(45000)).toBe("KES 45,000.00");
    expect(formatKES("1234.5")).toBe("KES 1,234.50");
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
