import {
  decodeWarDayStatusesJson,
  deriveWarDays,
  encodeWarDayStatuses,
  normalizeWarWeek,
  warAuthorizedWeekStarts,
  warContentHash,
  warDayStatusKeys,
  warQualifiesAsRest,
  warRestProblem,
  warWeekDays,
  warWeekEnd,
} from "@core/modules/ojt-records/domain/war-report";
import type {
  WarDayStatusMap,
  WarDerivedDay,
  WarTimeRecordFact,
} from "@core/modules/ojt-records/domain/war-report";
import { describe, expect, it } from "vite-plus/test";

const weekStart = "2026-12-06";
const weekEnd = "2026-12-12";

const restProblem = (input: {
  officialStartDate?: string;
  statuses: WarDayStatusMap | null | undefined;
  upperDate?: string;
  workedDates?: readonly string[];
}) =>
  warRestProblem({
    officialStartDate: input.officialStartDate ?? weekStart,
    statuses: input.statuses,
    upperDate: input.upperDate ?? "2026-12-31",
    weekEnd,
    weekStart,
    workedDates: input.workedDates ?? [],
  });

const timeRecord = (overrides: Partial<WarTimeRecordFact> = {}) =>
  ({
    breakMinutes: 30,
    renderedMinutes: 420,
    slug: "record-one",
    status: "approved",
    timeIn: "2026-12-07T09:00:00.000Z",
    timeOut: "2026-12-07T17:00:00.000Z",
    workDate: "2026-12-07",
    ...overrides,
  }) satisfies WarTimeRecordFact;

const derivedDay = (overrides: Partial<WarDerivedDay> = {}) =>
  ({
    breakMinutes: 30,
    date: "2026-12-07",
    netMinutes: 420,
    records: [timeRecord()],
    statuses: ["approved"],
    timeIn: "2026-12-07T09:00:00.000Z",
    timeOut: "2026-12-07T17:00:00.000Z",
    worked: true,
    ...overrides,
  }) satisfies WarDerivedDay;

const hashInput = (
  overrides: Partial<Parameters<typeof warContentHash>[0]> = {}
) =>
  ({
    accomplishments: {
      "2026-12-07": "Prepared the weekly work summary.",
    },
    dayStatuses: { "2026-12-07": "worked" },
    days: [derivedDay()],
    placementId: "placement-one",
    studentId: "student-one",
    weekStart,
    ...overrides,
  }) satisfies Parameters<typeof warContentHash>[0];

describe("war week boundaries", () => {
  it("normalizes dates to Sunday week starts", () => {
    expect(normalizeWarWeek("2026-12-09")).toBe("2026-12-06");
    expect(normalizeWarWeek("2026-12-06")).toBe("2026-12-06");
    expect(normalizeWarWeek("not-a-date")).toBeNull();
  });

  it("lists Sunday through Saturday week days and authorized weeks", () => {
    expect(warWeekDays(weekStart)).toStrictEqual([
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(warWeekEnd(weekStart)).toBe(weekEnd);
    expect(
      warAuthorizedWeekStarts({
        officialStartDate: "2026-12-09",
        upperDate: "2026-12-16",
      })
    ).toStrictEqual(["2026-12-06", "2026-12-13"]);
  });
});

describe("war rest qualification", () => {
  it("accepts day off, no duty and holiday markers only", () => {
    expect({
      containsHoliday: warDayStatusKeys.includes("holiday"),
      dayOff: warQualifiesAsRest("day_off"),
      noDuty: warQualifiesAsRest("no_duty"),
      holiday: warQualifiesAsRest("holiday"),
      worked: warQualifiesAsRest("worked"),
      absent: warQualifiesAsRest("absent"),
      missing: warQualifiesAsRest(undefined),
    }).toStrictEqual({
      absent: false,
      containsHoliday: true,
      dayOff: true,
      holiday: true,
      missing: false,
      noDuty: true,
      worked: false,
    });
  });

  it("round-trips the holiday marker in stored day statuses", () => {
    const statuses: WarDayStatusMap = { "2026-12-08": "holiday" };

    expect(
      decodeWarDayStatusesJson(encodeWarDayStatuses(statuses))
    ).toStrictEqual(statuses);
  });

  it("requires a qualifying rest day in a full week", () => {
    expect({
      missing: restProblem({ statuses: {} }),
      spentWorked: restProblem({
        statuses: { "2026-12-07": "worked" },
      }),
      spentAbsent: restProblem({
        statuses: { "2026-12-07": "absent" },
      }),
      dayOff: restProblem({
        statuses: { "2026-12-12": "day_off" },
      }),
      noDuty: restProblem({
        statuses: { "2026-12-12": "no_duty" },
      }),
      holiday: restProblem({
        statuses: { "2026-12-12": "holiday" },
      }),
    }).toStrictEqual({
      dayOff: null,
      holiday: null,
      missing: "war_rest_day_required",
      noDuty: null,
      spentAbsent: "war_rest_day_required",
      spentWorked: "war_rest_day_required",
    });
  });

  it("does not count worked dates marked absent or no duty as rest", () => {
    expect(
      restProblem({
        statuses: { "2026-12-07": "no_duty" },
        workedDates: ["2026-12-07"],
      })
    ).toBe("war_rest_day_required");
    expect(
      restProblem({
        statuses: { "2026-12-07": "absent" },
        workedDates: ["2026-12-07"],
      })
    ).toBe("war_rest_day_required");
    expect(
      restProblem({
        statuses: { "2026-12-07": "day_off" },
        workedDates: ["2026-12-07"],
      })
    ).toBe("war_rest_day_required");
    expect(
      restProblem({
        statuses: {
          "2026-12-07": "no_duty",
          "2026-12-12": "day_off",
        },
        workedDates: ["2026-12-07"],
      })
    ).toBeNull();
  });

  it("does not skip missing day statuses for full weeks", () => {
    expect(restProblem({ statuses: null })).toBe("war_rest_day_required");
    expect(restProblem({ statuses: undefined })).toBe("war_rest_day_required");
  });

  it("exempts partial first and last weeks", () => {
    expect(
      restProblem({
        officialStartDate: "2026-12-08",
        statuses: null,
      })
    ).toBeNull();
    expect(
      restProblem({
        statuses: null,
        upperDate: "2026-12-10",
      })
    ).toBeNull();
    expect(
      restProblem({
        statuses: null,
        upperDate: weekEnd,
      })
    ).toBe("war_rest_day_required");
  });
});

describe("war content hash", () => {
  it("is deterministic across object key order", () => {
    const first = warContentHash(
      hashInput({
        accomplishments: {
          "2026-12-08": "Second day summary.",
          "2026-12-07": "Prepared the weekly work summary.",
        },
        dayStatuses: {
          "2026-12-07": "worked",
          "2026-12-08": "worked",
        },
        days: [derivedDay(), derivedDay({ date: "2026-12-08" })],
      })
    );

    const second = warContentHash(
      hashInput({
        accomplishments: {
          "2026-12-07": "Prepared the weekly work summary.",
          "2026-12-08": "Second day summary.",
        },
        dayStatuses: {
          "2026-12-08": "worked",
          "2026-12-07": "worked",
        },
        days: [derivedDay(), derivedDay({ date: "2026-12-08" })],
      })
    );

    expect(first).toBe(second);
  });

  it("changes when material content or day statuses change", () => {
    const base = warContentHash(hashInput());

    const changedHashes = [
      warContentHash(
        hashInput({
          accomplishments: {
            "2026-12-07": "Updated the weekly work summary.",
          },
        })
      ),
      warContentHash(hashInput({ dayStatuses: { "2026-12-07": "day_off" } })),
      warContentHash(hashInput({ days: [derivedDay({ breakMinutes: 45 })] })),
      warContentHash(
        hashInput({
          days: [derivedDay({ timeIn: "2026-12-07T08:30:00.000Z" })],
        })
      ),
      warContentHash(
        hashInput({
          days: [derivedDay({ timeOut: "2026-12-07T17:30:00.000Z" })],
        })
      ),
      warContentHash(
        hashInput({
          days: [
            derivedDay({
              records: [timeRecord({ renderedMinutes: 390 })],
            }),
          ],
        })
      ),
      warContentHash(
        hashInput({
          days: [derivedDay({ records: [timeRecord({ breakMinutes: 60 })] })],
        })
      ),
      warContentHash(
        hashInput({
          days: [
            derivedDay({
              records: [timeRecord({ timeIn: "2026-12-07T08:30:00.000Z" })],
            }),
          ],
        })
      ),
      warContentHash(
        hashInput({
          days: [
            derivedDay({
              records: [timeRecord({ timeOut: "2026-12-07T17:30:00.000Z" })],
            }),
          ],
        })
      ),
      warContentHash(
        hashInput({
          days: [derivedDay({ records: [timeRecord({ slug: "record-two" })] })],
        })
      ),
    ];

    for (const hash of changedHashes) {
      expect(hash).not.toBe(base);
    }
  });

  it("derives day times and break minutes from records", () => {
    const day = deriveWarDays(weekStart, [
      timeRecord({
        slug: "morning",
        timeIn: "2026-12-07T08:00:00.000Z",
        timeOut: "2026-12-07T12:00:00.000Z",
      }),
      timeRecord({
        breakMinutes: 15,
        slug: "afternoon",
        timeIn: "2026-12-07T13:00:00.000Z",
        timeOut: "2026-12-07T17:00:00.000Z",
      }),
    ]).find((entry) => entry.date === "2026-12-07");

    expect(day).toMatchObject({
      breakMinutes: 45,
      date: "2026-12-07",
      netMinutes: 840,
      timeIn: "2026-12-07T08:00:00.000Z",
      timeOut: "2026-12-07T17:00:00.000Z",
      worked: true,
    });
  });
});
