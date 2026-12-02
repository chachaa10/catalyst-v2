/**
 * The shapes of the adviser forms. One schema serves the browser validator
 * and the SvelteKit action, so a field reads the same rule on both sides.
 * Business rules stay in the core use case.
 */
import { z } from "zod";

import {
  missingRevisionMessage,
  returnReasonMinLength,
} from "#lib/ojt/clearance-decision.js";

export const returnReasonMessage =
  "Name the problem in 10 characters or more. The student reads it.";

const wholeNumber = (message: string) => z.string().regex(/^\d+$/u, message);

const calendarDay = (message: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/u, message)
    .refine(
      (value) => {
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0));
        return (
          date.getUTCFullYear() === year &&
          date.getUTCMonth() === (month ?? 0) - 1 &&
          date.getUTCDate() === day
        );
      },
      { message }
    );

const scope = { assignment: z.string() };

export const clearanceDecisionSchema = z
  .object({
    ...scope,
    decision: z.enum(["cleared", "returned"]),
    endsAt: z.string(),
    expectedRevision: z.string().regex(/^\d+$/u, missingRevisionMessage),
    reason: z.string(),
    startsAt: z.string(),
    supervisorName: z.string(),
  })
  .superRefine((value, context) => {
    if (value.decision === "returned") {
      if (value.reason.trim().length < returnReasonMinLength) {
        context.addIssue({
          code: "custom",
          message: `Name the item to correct in ${returnReasonMinLength} characters or more.`,
          path: ["reason"],
        });
      }
      return;
    }
    const startsAt = calendarDay("Enter the OJT start date.").safeParse(
      value.startsAt
    );
    if (!startsAt.success) {
      context.addIssue({
        code: "custom",
        message:
          startsAt.error.issues[0]?.message ?? "Enter the OJT start date.",
        path: ["startsAt"],
      });
    }
    const endsAt = calendarDay("Enter the OJT end date.").safeParse(
      value.endsAt
    );
    if (!endsAt.success) {
      context.addIssue({
        code: "custom",
        message: endsAt.error.issues[0]?.message ?? "Enter the OJT end date.",
        path: ["endsAt"],
      });
    } else if (
      startsAt.success &&
      value.endsAt.length === 10 &&
      value.startsAt.length === 10 &&
      value.endsAt <= value.startsAt
    ) {
      context.addIssue({
        code: "custom",
        message: "The end date must follow the start date.",
        path: ["endsAt"],
      });
    }
    if (value.supervisorName.trim().length < 2) {
      context.addIssue({
        code: "custom",
        message: "Enter the company supervisor name.",
        path: ["supervisorName"],
      });
    }
  });

export const warHoursSchema = z
  .object({
    ...scope,
    hours: wholeNumber(
      "Enter the total hours and minutes that the signed report shows."
    ),
    minutes: wholeNumber(
      "Enter the total hours and minutes that the signed report shows."
    ),
  })
  .superRefine((value, context) => {
    const hours = Number(value.hours);
    const minutes = Number(value.minutes);
    if (
      !Number.isSafeInteger(hours) ||
      !Number.isSafeInteger(minutes) ||
      minutes > 59 ||
      hours * 60 + minutes === 0
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Enter the total hours and minutes that the signed report shows.",
        path: ["hours"],
      });
    }
  });

export const reasonSchema = z.object({
  ...scope,
  reason: z.string().trim().min(returnReasonMinLength, returnReasonMessage),
});

export const narrativeDecisionSchema = z
  .object({
    ...scope,
    decision: z.enum(["accepted", "returned"]),
    reason: z.string(),
    submissionId: z.string().min(1, "Choose the report."),
  })
  .superRefine((value, context) => {
    if (value.decision === "returned" && value.reason.trim().length < 10) {
      context.addIssue({
        code: "custom",
        message: returnReasonMessage,
        path: ["reason"],
      });
    }
  });

export const programTargetSchema = z.object({
  ...scope,
  hours: wholeNumber(
    "Enter the target in whole hours between 1 and 2000."
  ).refine(
    (value) => Number(value) >= 1 && Number(value) <= 2000,
    "Enter the target in whole hours between 1 and 2000."
  ),
  programId: z.string(),
});

export const announcementPostSchema = z.object({
  ...scope,
  sectionCourseId: z.string().min(1, "Choose the section course."),
  title: z
    .string()
    .trim()
    .min(5, "Write a title with 5 characters or more.")
    .max(80, "The title is too long."),
  body: z
    .string()
    .trim()
    .min(10, "Write the notice with 10 characters or more.")
    .max(1000, "The notice is too long."),
  endsAt: z.string(),
});

export const announcementUpdateSchema = z.object({
  ...scope,
  announcementId: z.string(),
  title: z
    .string()
    .trim()
    .min(5, "Write a title with 5 characters or more.")
    .max(80, "The title is too long."),
  body: z
    .string()
    .trim()
    .min(10, "Write the notice with 10 characters or more.")
    .max(1000, "The notice is too long."),
  endsAt: z.string(),
});

export const announcementRemoveSchema = z.object({
  ...scope,
  announcementId: z.string(),
  reason: z
    .string()
    .trim()
    .min(10, "Write a reason with 10 characters or more."),
});

export const templatePublishSchema = z.object({
  ...scope,
  sectionCourseId: z.string().min(1, "Choose the section course."),
  kind: z.string().min(1, "Choose the school form."),
  instructions: z
    .string()
    .trim()
    .min(10, "Write the instructions with 10 characters or more."),
});

/** Read one field error map from a safe parse. */
export const fieldErrorsOf = (result: {
  success: false;
  error: z.ZodError;
}): Record<string, string> => {
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in errors)) {
      errors[key] = issue.message;
    }
  }
  return errors;
};
