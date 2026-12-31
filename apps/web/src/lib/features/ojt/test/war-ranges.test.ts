import { Result, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  formatClockTime,
  parseClockTime,
  parseDayRanges,
  toRangeFields,
} from "@/lib/features/ojt/war-ranges";
import { schemaIssues, warDraftSchema } from "@/lib/features/ojt/war-schema";
import { isValidIsoDate } from "@/lib/features/ojt/week";

const parseDraft = (input: (typeof warDraftSchema)["Encoded"]) =>
  Schema.decodeResult(warDraftSchema)(input);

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

const draft = (
  overrides: { days?: ReturnType<typeof day>[]; weekStart?: string } = {}
) => ({
  department: "IT",
  days: [day([{ end: "17:00", start: "08:00" }])],
  reportId: "",
  supervisorContact: "0917 000 0000",
  supervisorName: "Maria Cruz",
  weekEnd: "2026-01-17",
  weekNumber: 1,
  weekStart: "2026-01-11",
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

    expect(parseDayRanges(fields)).toStrictEqual({
      ok: true,
      ranges: [
        { endMinute: 720, startMinute: 480 },
        { endMinute: 1200, startMinute: 840 },
      ],
    });
    expect(fields).toStrictEqual([
      { end: "12:00", start: "08:00" },
      { end: "", start: "" },
      { end: "20:00", start: "14:00" },
    ]);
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

  it("fails a day with more than the allowed number of ranges", () => {
    const ranges = [
      { end: "01:00", start: "00:00" },
      { end: "03:00", start: "02:00" },
      { end: "05:00", start: "04:00" },
      { end: "07:00", start: "06:00" },
      { end: "09:00", start: "08:00" },
      { end: "11:00", start: "10:00" },
      { end: "13:00", start: "12:00" },
    ];

    expect(parseDayRanges(ranges)).toStrictEqual({
      issues: [{ index: 6, message: "Keep to 6 ranges a day." }],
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
});

describe("the draft schema with split shifts", () => {
  it("accepts a day with two ranges", () => {
    const result = parseDraft(
      draft({
        days: [
          day([
            { end: "12:00", start: "08:00" },
            { end: "21:00", start: "13:00" },
          ]),
        ],
      })
    );

    expect(Result.isSuccess(result)).toBeTruthy();
    expect(
      result._tag === "Success" ? result.success.days[0]?.timeRanges : undefined
    ).toStrictEqual([
      { end: "12:00", start: "08:00" },
      { end: "21:00", start: "13:00" },
    ]);
  });

  it("reports an overlapping range on the day that holds it", () => {
    const result = parseDraft(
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

    expect(Result.isFailure(result)).toBeTruthy();

    const issues =
      result._tag === "Failure" ? schemaIssues(result.failure) : [];

    const overlap = issues.find((entry) =>
      entry.message.includes("overlaps another range")
    );

    expect(overlap?.path).toStrictEqual(["days", 1, "timeRanges"]);
    expect(overlap?.message).toBe(
      "This range overlaps another range on the same day."
    );
  });

  it("keeps the net time separate from the ranges", () => {
    const result = parseDraft(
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

    expect(Result.isSuccess(result)).toBeTruthy();
    expect(
      result._tag === "Success" ? result.success.days[0]?.hours : undefined
    ).toBe(15);
    expect(
      result._tag === "Success" ? result.success.days[0]?.minutes : undefined
    ).toBe(30);
  });

  it("fails a day with more ranges than the screen allows", () => {
    const ranges = [
      { end: "10:00", start: "09:00" },
      { end: "11:00", start: "10:00" },
      { end: "12:00", start: "11:00" },
      { end: "13:00", start: "12:00" },
      { end: "14:00", start: "13:00" },
      { end: "15:00", start: "14:00" },
      { end: "16:00", start: "15:00" },
    ];

    const result = parseDraft(draft({ days: [day(ranges)] }));

    expect(Result.isFailure(result)).toBeTruthy();

    const issues =
      result._tag === "Failure" ? schemaIssues(result.failure) : [];

    expect(issues.map((entry) => entry.path)).toStrictEqual([
      ["days", 0, "timeRanges"],
    ]);
  });
});

describe("the ISO date validator", () => {
  it("accepts real calendar dates", () => {
    expect(isValidIsoDate("2026-01-12")).toBeTruthy();
    expect(isValidIsoDate("2024-02-29")).toBeTruthy();
    expect(isValidIsoDate("2026-02-28")).toBeTruthy();
  });

  it("rejects dates that roll into another month", () => {
    expect(isValidIsoDate("2026-02-31")).toBeFalsy();
    expect(isValidIsoDate("2026-04-31")).toBeFalsy();
    expect(isValidIsoDate("2026-02-29")).toBeFalsy();
  });

  it("rejects malformed dates", () => {
    expect(isValidIsoDate("2026-13-01")).toBeFalsy();
    expect(isValidIsoDate("2026-1-01")).toBeFalsy();
    expect(isValidIsoDate("")).toBeFalsy();
  });

  it("keeps rolled dates out of the draft schema", () => {
    const result = parseDraft(draft({ weekStart: "2026-02-31" }));

    expect(Result.isFailure(result)).toBeTruthy();
    expect(
      result._tag === "Failure" ? schemaIssues(result.failure) : []
    ).toStrictEqual([{ message: "Pick the week start.", path: ["weekStart"] }]);
  });
});
