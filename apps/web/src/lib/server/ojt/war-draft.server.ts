import type { Actor } from "@catalyst-v2/core/identity";

import type { WarWeekDetail } from "#lib/features/ojt/views.js";
import type {
  TimeRangeFields,
  TimeRangeMinutes,
} from "#lib/features/ojt/war-ranges.js";
import { parseDayRanges, toRangeFields } from "#lib/features/ojt/war-ranges.js";
import { weekDays } from "#lib/features/ojt/week.js";

import type { OjtResult } from "./gateway.server.js";
import { saveWarDraft } from "./gateway.server.js";

const splitMinutes = (minutes: number) => ({
  hours: Math.floor(minutes / 60),
  minutes: minutes % 60,
});

export const draftFormFrom = (detail: WarWeekDetail) => {
  const dated = weekDays(detail.weekStart);

  return {
    department: detail.department ?? "",
    days: Array.from(dated.keys(), (index) => {
      const day = detail.days[index];

      return {
        accomplishments: day?.accomplishments ?? "",
        ...splitMinutes(day?.netMinutes ?? 0),
        timeRanges: toRangeFields(day?.timeRanges ?? []),
      };
    }),
    reportId: detail.id,
    supervisorContact: detail.supervisorContact ?? "",
    supervisorName: detail.supervisorName ?? "",
    weekEnd: detail.weekEnd,
    weekNumber: detail.weekNumber,
    weekStart: detail.weekStart,
  };
};

export interface WarDraftInput {
  department: string;
  days: {
    accomplishments: string;
    hours: number;
    minutes: number;
    timeRanges: TimeRangeFields[];
  }[];
  reportId: string;
  supervisorContact: string;
  supervisorName: string;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}

export const persistWarDraft = async (actor: Actor, data: WarDraftInput) => {
  const dated = weekDays(data.weekStart);
  const rangesByDay: TimeRangeMinutes[][] = [];

  for (const [index, day] of data.days.entries()) {
    const parsed = parseDayRanges(day.timeRanges);

    if (!parsed.ok) {
      const [issue] = parsed.issues;
      const dayLabel = dated[index]?.label ?? `Day ${index + 1}`;

      return {
        failure: {
          code: "VALIDATION",
          message: `${dayLabel}: ${issue?.message ?? "Check the time ranges."}`,
        },
        ok: false,
      } satisfies OjtResult<{ reportId: string }>;
    }

    rangesByDay.push(parsed.ranges);
  }

  return await saveWarDraft({
    actor,
    days: data.days.map((day, index) => ({
      accomplishments: day.accomplishments,
      netMinutes: day.hours * 60 + day.minutes,
      timeRanges: (rangesByDay[index] ?? []).map((range) => ({
        endMinute: range.endMinute,
        startMinute: range.startMinute,
      })),
      workDate: dated[index]?.date ?? data.weekStart,
    })),
    department: data.department,
    reportId: data.reportId.length > 0 ? data.reportId : null,
    supervisorContact: data.supervisorContact,
    supervisorName: data.supervisorName,
    weekEnd: data.weekEnd,
    weekNumber: data.weekNumber,
    weekStart: data.weekStart,
  });
};
