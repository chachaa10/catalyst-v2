import { describe, expect, it } from "vite-plus/test";

import {
  formatManilaDate,
  formatManilaDateTime,
  manilaDateToIso,
  manilaDateTimeToIso,
  toManilaDateInput,
  toManilaDateTimeInput,
  todayManilaDate,
} from "@/lib/features/ojt/manila";

describe("the Manila date input helpers", () => {
  it("shows the Manila day of a UTC instant", () => {
    expect(toManilaDateInput("2026-01-11T16:00:00.000Z")).toBe("2026-01-12");
  });

  it("keeps the day for a Manila midnight instant", () => {
    expect(toManilaDateInput("2026-01-12T00:00:00+08:00")).toBe("2026-01-12");
  });

  it("shows the Manila wall clock for a time input", () => {
    expect(toManilaDateTimeInput("2026-01-12T00:30:00.000Z")).toBe(
      "2026-01-12T08:30"
    );
  });

  it("returns an empty value for a missing date", () => {
    expect(toManilaDateInput(null)).toBe("");
    expect(toManilaDateTimeInput("not-a-date")).toBe("");
  });

  it("reads today in Manila, not in the server zone", () => {
    expect(todayManilaDate(new Date("2026-01-11T16:30:00.000Z"))).toBe(
      "2026-01-12"
    );
    expect(todayManilaDate(new Date("2026-01-11T15:30:00.000Z"))).toBe(
      "2026-01-11"
    );
  });
});

describe("the Manila date input parser", () => {
  it("writes a date input as the Manila midnight", () => {
    expect(manilaDateToIso("2026-01-12")).toBe("2026-01-12T00:00:00+08:00");
  });

  it("writes a time input with the Manila offset", () => {
    expect(manilaDateTimeToIso("2026-01-12T08:30")).toBe(
      "2026-01-12T08:30:00+08:00"
    );
  });

  it("keeps the seconds of a time input", () => {
    expect(manilaDateTimeToIso("2026-01-12T08:30:15")).toBe(
      "2026-01-12T08:30:15+08:00"
    );
  });

  it("rejects a value that is not a date", () => {
    expect(manilaDateToIso("")).toBeNull();
    expect(manilaDateToIso("12/01/2026")).toBeNull();
    expect(manilaDateToIso("2026-02-31")).toBeNull();
  });

  it("rejects a value that is not a wall clock time", () => {
    expect(manilaDateTimeToIso("2026-01-12")).toBeNull();
    expect(manilaDateTimeToIso("2026-01-12T24:00")).toBeNull();
    expect(manilaDateTimeToIso("2026-01-12T08:75")).toBeNull();
  });
});

describe("the Manila display", () => {
  it("writes a date for a reader", () => {
    expect(formatManilaDate("2026-01-11T16:00:00.000Z")).toBe("Jan 12, 2026");
  });

  it("writes a time for a reader", () => {
    expect(formatManilaDateTime("2026-01-12T00:30:00.000Z")).toBe(
      "Jan 12, 2026, 8:30 AM"
    );
  });

  it("states a missing value", () => {
    expect(formatManilaDate(null)).toBe("Not set");
    expect(formatManilaDateTime(undefined)).toBe("Not set");
  });
});
