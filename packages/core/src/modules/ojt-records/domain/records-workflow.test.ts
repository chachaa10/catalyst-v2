import { warDayProblemReasons } from "@core/modules/ojt-records/domain/records-workflow";
import type { WarDayInput } from "@core/modules/ojt-records/domain/records-workflow";
import { describe, expect, it } from "vite-plus/test";

const weekStart = new Date("2024-02-26T00:00:00.000Z");

const day = (overrides: Partial<WarDayInput> = {}) =>
  ({
    accomplishments: "Worked on the placement tasks",
    netMinutes: 60,
    ranges: [{ endMinute: 600, startMinute: 480 }],
    workDate: "2024-02-29T00:00:00.000Z",
    ...overrides,
  }) satisfies WarDayInput;

describe("war day problem reasons", () => {
  it("flags overlapping ranges", () => {
    const result = warDayProblemReasons(
      day({
        ranges: [
          { endMinute: 600, startMinute: 480 },
          { endMinute: 660, startMinute: 540 },
        ],
      }),
      weekStart
    );

    expect(result).toStrictEqual([{ reason: "war_day_range_overlap" }]);
  });

  it("flags overlapping ranges that are out of order", () => {
    const result = warDayProblemReasons(
      day({
        ranges: [
          { endMinute: 660, startMinute: 540 },
          { endMinute: 600, startMinute: 480 },
        ],
      }),
      weekStart
    );

    expect(result).toStrictEqual([{ reason: "war_day_range_overlap" }]);
  });

  it("accepts non-overlapping ranges with a break", () => {
    const result = warDayProblemReasons(
      day({
        netMinutes: 180,
        ranges: [
          { endMinute: 600, startMinute: 480 },
          { endMinute: 840, startMinute: 660 },
        ],
      }),
      weekStart
    );

    expect(result).toStrictEqual([]);
  });
});

describe("war day week boundaries", () => {
  const boundaryWeekStart = new Date("2026-01-12T00:00:00.000Z");

  it("rejects a work date one hour before the week starts", () => {
    const result = warDayProblemReasons(
      day({ workDate: "2026-01-11T23:00:00.000Z" }),
      boundaryWeekStart
    );

    expect(result).toStrictEqual([{ reason: "war_day_outside_week" }]);
  });

  it("accepts a late timestamp on the last day of the week", () => {
    const result = warDayProblemReasons(
      day({ workDate: "2026-01-18T23:00:00.000Z" }),
      boundaryWeekStart
    );

    expect(result).toStrictEqual([]);
  });

  it("rejects a work date at the start of the next week", () => {
    const result = warDayProblemReasons(
      day({ workDate: "2026-01-19T00:00:00.000Z" }),
      boundaryWeekStart
    );

    expect(result).toStrictEqual([{ reason: "war_day_outside_week" }]);
  });
});
