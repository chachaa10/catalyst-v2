import { describe, expect, it } from "vitest";

import {
  formatClockTime,
  formatRange,
  maxRangesPerDay,
  parseClockTime,
  parseDayRanges,
  toRangeFields,
} from "@/lib/ojt/war-ranges";
import { warDraftSchema } from "@/lib/ojt/war-schema";

interface DraftDay {
  accomplishments: string;
  hours: number;
  minutes: number;
  timeRanges: { end: string; start: string }[];
}

const day = (timeRanges: DraftDay["timeRanges"]) => {
  const result: DraftDay = {
    accomplishments: "Cleaned 1 computer.",
    hours: 8,
    minutes: 0,
    timeRanges,
  };

  return result;
};

const draft = (overrides: { days?: ReturnType<typeof day>[] } = {}) => ({
  department: "IT",
  days: [day([{ end: "17:00", start: "08:00" }])],
  reportId: "",
  supervisorContact: "0917 000 0000",
  supervisorName: "Maria Cruz",
  weekEnd: "2026-01-18",
  weekNumber: 1,
  weekStart: "2026-01-12",
  ...overrides,
});

describe("the clock time parser", () => {
  it("reads a time as minutes from midnight", () => {
    expect(parseClockTime("08:30")).toBe(510);
    expect(parseClockTime("00:00")).toBe(0);
    expect(parseClockTime("23:59")).toBe(1439);
  });

  it("rejects a time that is not two digit hours and minutes", () => {
    expect(parseClockTime("8:30")).toBeNull();
    expect(parseClockTime("24:00")).toBeNull();
    expect(parseClockTime("08:60")).toBeNull();
    expect(parseClockTime("")).toBeNull();
  });

  it("writes minutes as a clock time", () => {
    expect(formatClockTime(510)).toBe("08:30");
    expect(formatClockTime(0)).toBe("00:00");
    expect(formatClockTime(1439)).toBe("23:59");
  });
});

describe("the day range parser", () => {
  it("adds no range for an empty pair", () => {
    const result = parseDayRanges([{ end: "", start: "" }]);

    expect(result).toStrictEqual({ ok: true, ranges: [] });
  });

  it("keeps both ranges of a split shift", () => {
    const result = parseDayRanges([
      { end: "12:00", start: "08:00" },
      { end: "21:00", start: "13:00" },
    ]);

    expect(result).toStrictEqual({
      ok: true,
      ranges: [
        { endMinute: 720, startMinute: 480 },
        { endMinute: 1260, startMinute: 780 },
      ],
    });
  });

  it("keeps the ranges in time order", () => {
    const result = parseDayRanges([
      { end: "21:00", start: "13:00" },
      { end: "12:00", start: "08:00" },
    ]);

    expect(
      result.ok && result.ranges.map((range) => range.startMinute)
    ).toStrictEqual([480, 780]);
  });

  it("never overwrites a range that the day already holds", () => {
    const fields = [
      { end: "12:00", start: "08:00" },
      { end: "", start: "" },
      { end: "20:00", start: "14:00" },
    ];

    const result = parseDayRanges(fields);

    expect(result.ok).toBeTruthy();
    expect(result.ok && result.ranges).toHaveLength(2);
    expect(fields[0]).toStrictEqual({ end: "12:00", start: "08:00" });
  });

  it("fails a range with one empty field and names the range", () => {
    const result = parseDayRanges([
      { end: "12:00", start: "08:00" },
      { end: "", start: "13:00" },
    ]);

    expect(result).toStrictEqual({
      issues: [
        {
          index: 1,
          message: "Add both the time in and the time out for this range.",
        },
      ],
      ok: false,
    });
  });

  it("fails a range that ends before it starts", () => {
    const result = parseDayRanges([{ end: "08:00", start: "12:00" }]);

    expect(result).toStrictEqual({
      issues: [
        { index: 0, message: "The time out must be after the time in." },
      ],
      ok: false,
    });
  });

  it("fails a range that ends at its start", () => {
    const result = parseDayRanges([{ end: "09:00", start: "09:00" }]);

    expect(result).toStrictEqual({
      issues: [
        { index: 0, message: "The time out must be after the time in." },
      ],
      ok: false,
    });
  });

  it("fails a range with a time that Catalyst cannot read", () => {
    const result = parseDayRanges([{ end: "5:00", start: "08:00" }]);

    expect(result).toStrictEqual({
      issues: [{ index: 0, message: "Use a time like 08:30." }],
      ok: false,
    });
  });

  it("fails a range that overlaps another range on the same day", () => {
    const result = parseDayRanges([
      { end: "12:00", start: "08:00" },
      { end: "13:00", start: "11:00" },
    ]);

    expect(result).toStrictEqual({
      issues: [
        {
          index: 1,
          message: "This range overlaps another range on the same day.",
        },
      ],
      ok: false,
    });
  });

  it("accepts two ranges that touch", () => {
    const result = parseDayRanges([
      { end: "12:00", start: "08:00" },
      { end: "17:00", start: "12:00" },
    ]);

    expect(result).toStrictEqual({
      ok: true,
      ranges: [
        { endMinute: 720, startMinute: 480 },
        { endMinute: 1020, startMinute: 720 },
      ],
    });
  });
});

describe("the range fields of a saved day", () => {
  it("returns one empty row when the day holds no range", () => {
    expect(toRangeFields([])).toStrictEqual([{ end: "", start: "" }]);
  });

  it("keeps every saved range in order", () => {
    expect(
      toRangeFields([
        { endMinute: 720, startMinute: 480 },
        { endMinute: 1260, startMinute: 780 },
      ])
    ).toStrictEqual([
      { end: "12:00", start: "08:00" },
      { end: "21:00", start: "13:00" },
    ]);
  });

  it("shows one range as a readable line", () => {
    expect(formatRange({ endMinute: 720, startMinute: 480 })).toBe(
      "08:00 to 12:00"
    );
  });
});

describe("the draft schema with split shifts", () => {
  it("accepts a day with two ranges", () => {
    const result = warDraftSchema.safeParse(
      draft({
        days: [
          day([
            { end: "12:00", start: "08:00" },
            { end: "21:00", start: "13:00" },
          ]),
        ],
      })
    );

    expect(result.success).toBeTruthy();
    expect(result.data?.days[0]?.timeRanges).toStrictEqual([
      { end: "12:00", start: "08:00" },
      { end: "21:00", start: "13:00" },
    ]);
  });

  it("reports an overlapping range on the day that holds it", () => {
    const result = warDraftSchema.safeParse(
      draft({
        days: [
          day([{ end: "17:00", start: "08:00" }]),
          day([
            { end: "12:00", start: "08:00" },
            { end: "13:00", start: "11:00" },
          ]),
        ],
      })
    );

    expect(result.success).toBeFalsy();
    expect(result.error?.issues[0]?.path).toStrictEqual([
      "days",
      1,
      "timeRanges",
    ]);
    expect(result.error?.issues[0]?.message).toBe(
      "This range overlaps another range on the same day."
    );
  });

  it("keeps the net time separate from the ranges", () => {
    const result = warDraftSchema.safeParse(
      draft({
        days: [
          {
            accomplishments: "Cleaned 1 computer.",
            hours: 15,
            minutes: 30,
            timeRanges: [{ end: "12:00", start: "08:00" }],
          },
        ],
      })
    );

    expect(result.success).toBeTruthy();
    expect(result.data?.days[0]?.hours).toBe(15);
    expect(result.data?.days[0]?.minutes).toBe(30);
  });

  it("fails a day with more ranges than the screen allows", () => {
    const ranges = Array.from(
      Array.from({ length: maxRangesPerDay + 1 }).keys(),
      (index) => ({
        end: `${String(10 + index).padStart(2, "0")}:00`,
        start: `${String(9 + index).padStart(2, "0")}:00`,
      })
    );

    const result = warDraftSchema.safeParse(draft({ days: [day(ranges)] }));

    expect(result.success).toBeFalsy();
  });
});
