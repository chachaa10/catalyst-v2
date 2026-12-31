import { describe, expect, it } from "vite-plus/test";

import {
  isValidIsoDate,
  nextWeek,
  todayIso,
  weekDays,
  weekStartOf,
} from "@/lib/features/ojt/week";

describe("the Sunday-to-Saturday week helper", () => {
  it("keeps a Sunday as the week start", () => {
    expect(weekStartOf("2026-11-01")).toBe("2026-11-01");
  });

  it("snaps a midweek date back to Sunday", () => {
    expect(weekStartOf("2026-11-04")).toBe("2026-11-01");
    expect(weekStartOf("2026-11-07")).toBe("2026-11-01");
  });

  it("snaps a Saturday to the same Sunday week and nextWeek to the next Sunday", () => {
    expect(weekStartOf("2026-12-26")).toBe("2026-12-20");
    expect(nextWeek("2026-12-26")).toBe("2026-12-27");
    expect(nextWeek("2026-12-27")).toBe("2027-01-03");
  });

  it("crosses a month boundary when computing the week start", () => {
    expect(weekStartOf("2026-12-02")).toBe("2026-11-29");
  });

  it("labels seven days from Sunday through Saturday", () => {
    expect(weekDays("2026-11-01").map((day) => day.label)).toStrictEqual([
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ]);
    expect(weekDays("2026-11-01").map((day) => day.date)).toStrictEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      "2026-11-06",
      "2026-11-07",
    ]);
  });

  it("formats today as an ISO date", () => {
    expect(todayIso(new Date("2026-11-01T23:30:00.000Z"))).toBe("2026-11-01");
  });

  it("rejects calendar dates that roll over", () => {
    expect(isValidIsoDate("2026-02-29")).toBeFalsy();
    expect(isValidIsoDate("2024-02-29")).toBeTruthy();
  });
});
