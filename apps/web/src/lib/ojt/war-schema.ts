import { z } from "zod";

import { maxRangesPerDay, parseDayRanges } from "./war-ranges.js";
import { isValidIsoDate } from "./week.js";

/**
 * One time range of a day, as the form holds it. An empty pair adds no range.
 * The student can add more than one range for a split shift.
 */
export const timeRangeSchema = z.object({
  end: z.string().trim().max(5, "Use a time like 08:30."),
  start: z.string().trim().max(5, "Use a time like 08:30."),
});

/**
 * One day row of a WAR draft. The row carries its own text, so a later journal
 * edit does not change it. The ranges record when the student worked. They
 * never set the net minutes.
 */
export const warDaySchema = z.object({
  accomplishments: z
    .string()
    .trim()
    .max(2000, "Keep the task under 2000 characters."),
  hours: z.coerce
    .number()
    .int("Use whole hours.")
    .min(0, "Hours cannot be negative.")
    .max(24, "A day cannot hold more than 24 hours."),
  minutes: z.coerce
    .number()
    .int("Use whole minutes.")
    .min(0, "Minutes cannot be negative.")
    .max(59, "Use 0 to 59 minutes."),
  timeRanges: z
    .array(timeRangeSchema)
    .max(maxRangesPerDay, `Keep to ${maxRangesPerDay} ranges a day.`),
});

export type WarDayInput = z.infer<typeof warDaySchema>;

const netMinutesOf = (day: WarDayInput) => day.hours * 60 + day.minutes;

export const warDraftSchema = z
  .object({
    department: z
      .string()
      .trim()
      .max(120, "Keep the department under 120 characters."),
    days: z.array(warDaySchema).min(1).max(7),
    reportId: z.string().trim().default(""),
    supervisorContact: z
      .string()
      .trim()
      .max(160, "Keep the contact under 160 characters."),
    supervisorName: z
      .string()
      .trim()
      .min(1, "Add the supervisor name.")
      .max(160, "Keep the name under 160 characters."),
    weekEnd: z.string().trim().refine(isValidIsoDate, "Pick the week end."),
    weekNumber: z.coerce
      .number()
      .int("Use a whole week number.")
      .min(1, "Start at week 1.")
      .max(52, "A term holds 52 weeks at most."),
    weekStart: z.string().trim().refine(isValidIsoDate, "Pick the week start."),
  })
  .superRefine((value, context) => {
    for (const [index, day] of value.days.entries()) {
      const ranges = parseDayRanges(day.timeRanges);
      if (ranges.ok) {
        continue;
      }
      const [issue] = ranges.issues;
      context.addIssue({
        code: "custom",
        message: issue?.message ?? "Check the time ranges of this day.",
        path: ["days", index, "timeRanges"],
      });
    }

    const filled = value.days.filter((day) => netMinutesOf(day) > 0);
    if (filled.length === 0) {
      context.addIssue({
        code: "custom",
        message: "Add the net hours for at least one day.",
        path: ["days"],
      });
      return;
    }
    const missingText = value.days.find(
      (day) => netMinutesOf(day) > 0 && day.accomplishments.length === 0
    );
    if (missingText) {
      context.addIssue({
        code: "custom",
        message: "Describe the work for each day that has hours.",
        path: ["days"],
      });
    }
  });

export type WarDraftForm = typeof warDraftSchema;

/** A signed report. The student picks the covered week and one PDF. */
export const signedWarSchema = z.object({
  reportId: z.string().trim().default(""),
  weekEnd: z.string().trim().refine(isValidIsoDate, "Pick the week end."),
  weekNumber: z.coerce
    .number()
    .int("Use a whole week number.")
    .min(1, "Start at week 1.")
    .max(52, "A term holds 52 weeks at most."),
  weekStart: z.string().trim().refine(isValidIsoDate, "Pick the week start."),
});

export type SignedWarForm = typeof signedWarSchema;

export const narrativeSchema = z.object({
  acknowledged: z
    .boolean()
    .refine(
      (value) => value,
      "Confirm that the report holds every attachment."
    ),
});

export type NarrativeForm = typeof narrativeSchema;
