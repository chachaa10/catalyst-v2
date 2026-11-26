import type { Actor } from "@catalyst-v2/core/identity";

import type { WarWeekDetail } from "#lib/ojt/views.js";
import { weekDays } from "#lib/ojt/week.js";

import { saveWarDraft } from "./gateway.server.js";

const timeToMinutes = (value: string) => {
  if (!/^\d{2}:\d{2}$/u.test(value)) {
    return null;
  }
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
};

const minutesToTime = (value: number) => {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

const splitMinutes = (minutes: number) => ({
  hours: Math.floor(minutes / 60),
  minutes: minutes % 60,
});

/** The draft form fields that the screen shows for one saved week. */
export const draftFormFrom = (detail: WarWeekDetail) => {
  const dated = weekDays(detail.weekStart);

  return {
    department: detail.department ?? "",
    days: dated.map((row, index) => {
      const day = detail.days[index];
      const range = day?.timeRanges[0];
      return {
        accomplishments: day?.accomplishments ?? "",
        ...splitMinutes(day?.netMinutes ?? 0),
        timeIn: range ? minutesToTime(range.startMinute) : "",
        timeOut: range ? minutesToTime(range.endMinute) : "",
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

/**
 * Save the draft through the adapter. The day dates come from the chosen week
 * start, so a screen value never sets the covered week of a saved day alone.
 */
export interface WarDraftInput {
  department: string;
  days: {
    accomplishments: string;
    hours: number;
    minutes: number;
    timeIn: string;
    timeOut: string;
  }[];
  reportId: string;
  supervisorContact: string;
  supervisorName: string;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}

export const persistWarDraft = (actor: Actor, data: WarDraftInput) => {
  const dated = weekDays(data.weekStart);

  return saveWarDraft({
    actor,
    days: data.days.map((day, index) => {
      const start = timeToMinutes(day.timeIn);
      const end = timeToMinutes(day.timeOut);
      return {
        accomplishments: day.accomplishments,
        netMinutes: Number(day.hours) * 60 + Number(day.minutes),
        timeRanges:
          start === null || end === null || end <= start
            ? []
            : [{ endMinute: end, startMinute: start }],
        workDate: dated[index]?.date ?? data.weekStart,
      };
    }),
    department: data.department,
    reportId: data.reportId.length > 0 ? data.reportId : null,
    supervisorContact: data.supervisorContact,
    supervisorName: data.supervisorName,
    weekEnd: data.weekEnd,
    weekNumber: data.weekNumber,
    weekStart: data.weekStart,
  });
};
