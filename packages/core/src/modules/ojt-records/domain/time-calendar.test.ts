import {
  addDaysToDateOnly,
  endOfWeek,
  endOfWeekDateOnly,
  startOfWeek,
  startOfWeekDateOnly,
  utcToDateOnly,
  weekdayOfDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import { describe, expect, it } from "vite-plus/test";

describe("time calendar week boundaries", () => {
  it("starts weeks on Sunday and ends on Saturday", () => {
    expect(startOfWeekDateOnly("2026-12-09")).toBe("2026-12-06");
    expect(startOfWeekDateOnly("2026-12-06")).toBe("2026-12-06");
    expect(endOfWeekDateOnly("2026-12-06")).toBe("2026-12-12");
    expect(weekdayOfDateOnly("2026-12-06")).toBe(0);
    expect(weekdayOfDateOnly("2026-12-12")).toBe(6);
  });

  it("matches Date helpers with date-only helpers", () => {
    for (const dateOnly of ["2026-12-06", "2026-12-09", "2026-12-12"]) {
      const date = new Date(`${dateOnly}T15:30:00.000Z`);
      const weekStart = startOfWeekDateOnly(dateOnly);

      expect(utcToDateOnly(startOfWeek(date))).toBe(weekStart);
      expect(utcToDateOnly(endOfWeek(startOfWeek(date)))).toBe(
        endOfWeekDateOnly(weekStart)
      );
    }
  });

  it("crosses month and year boundaries", () => {
    expect(startOfWeekDateOnly("2026-01-01")).toBe("2025-12-28");
    expect(addDaysToDateOnly("2025-12-28", 6)).toBe("2026-01-03");
  });
});
