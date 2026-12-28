import {
  computeTimeDays,
  validateTimeEntry,
} from "@core/modules/ojt-records/domain/time-record";
import type { TimeValidationInput } from "@core/modules/ojt-records/domain/time-record";
import { describe, expect, it } from "vite-plus/test";

const validationInput = (overrides: Partial<TimeValidationInput> = {}) =>
  ({
    breakMinutes: null,
    dailyLimitMinutes: 480,
    endTime: null,
    entryId: null,
    excessExplanation: "",
    intervals: [],
    mode: "intervals",
    nowMinute: 1439,
    officialCompletionDate: null,
    officialStartDate: null,
    offScheduleExplanation: "",
    schedule: null,
    startTime: null,
    today: "2026-12-10",
    workDate: "2026-12-06",
    ...overrides,
  }) satisfies TimeValidationInput;

describe("day splitting", () => {
  it("splits an overnight interval across two dates and allocates breaks in order", () => {
    const days = computeTimeDays({
      explicitBreakMinutes: 30,
      intervals: [{ endMinute: 26 * 60, startMinute: 23 * 60 }],
      scheduledWeekdays: [0],
      workDate: "2026-12-06",
    });

    expect(days).toStrictEqual([
      {
        breakMinutes: 30,
        date: "2026-12-06",
        dayOffset: 0,
        endMinute: 1440,
        excessMinutes: 0,
        offSchedule: false,
        renderedMinutes: 30,
        startMinute: 1380,
        timeInMinutes: 1380,
        timeOutMinutes: 1440,
      },
      {
        breakMinutes: 0,
        date: "2026-12-07",
        dayOffset: 1,
        endMinute: 120,
        excessMinutes: 0,
        offSchedule: true,
        renderedMinutes: 120,
        startMinute: 0,
        timeInMinutes: 0,
        timeOutMinutes: 120,
      },
    ]);
  });

  it("counts gaps between intervals as break minutes", () => {
    const [day] = computeTimeDays({
      explicitBreakMinutes: 30,
      intervals: [
        { endMinute: 660, startMinute: 540 },
        { endMinute: 840, startMinute: 720 },
      ],
      scheduledWeekdays: [1],
      workDate: "2026-12-07",
    });

    expect(day).toStrictEqual({
      breakMinutes: 90,
      date: "2026-12-07",
      dayOffset: 0,
      endMinute: 840,
      excessMinutes: 0,
      offSchedule: false,
      renderedMinutes: 210,
      startMinute: 540,
      timeInMinutes: 540,
      timeOutMinutes: 840,
    });
  });

  it("applies the configured daily limit to each split day", () => {
    const result = validateTimeEntry(
      validationInput({
        dailyLimitMinutes: 200,
        endTime: "03:00",
        excessExplanation: "Approved overnight duty.",
        mode: "simple",
        offScheduleExplanation: "Sunday coverage.",
        startTime: "20:00",
        workDate: "2026-12-06",
      })
    );

    expect(result.problems).toStrictEqual([]);
    expect(
      result.days.map((day) => ({
        date: day.date,
        excessMinutes: day.excessMinutes,
        renderedMinutes: day.renderedMinutes,
      }))
    ).toStrictEqual([
      {
        date: "2026-12-06",
        excessMinutes: 40,
        renderedMinutes: 240,
      },
      {
        date: "2026-12-07",
        excessMinutes: 0,
        renderedMinutes: 180,
      },
    ]);
  });
});
