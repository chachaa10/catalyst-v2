import { z } from "zod";

import {
  postingDescriptionMinLength,
  postingSlotLimit,
  postingStatuses,
  postingTitleMinLength,
  workModes,
} from "./domain/posting-policy";

export const postingStatusSchema = z.enum(postingStatuses);
export const workModeSchema = z.enum(workModes);

/** The browser sends ISO 8601 strings. The use case reads the dates. */
export const postingFormSchema = z.object({
  applicationDeadline: z.string().trim().min(1, "Enter the deadline."),
  conditions: z.string().trim().max(2000).nullable().default(null),
  description: z
    .string()
    .trim()
    .min(
      postingDescriptionMinLength,
      `Use ${postingDescriptionMinLength} characters or more.`
    )
    .max(4000),
  endsAt: z.string().trim().min(1, "Enter the end date."),
  location: z.string().trim().min(1, "Enter the work location.").max(160),
  programId: z.string().trim().min(1, "Choose the program."),
  slots: z.coerce
    .number()
    .int()
    .min(1, "Enter one slot or more.")
    .max(postingSlotLimit),
  startsAt: z.string().trim().min(1, "Enter the start date."),
  title: z
    .string()
    .trim()
    .min(
      postingTitleMinLength,
      `Use ${postingTitleMinLength} characters or more.`
    )
    .max(140),
  workMode: workModeSchema,
});

export const closePostingSchema = z.object({
  postingId: z.string().trim().min(1),
  reason: z
    .string()
    .trim()
    .min(5, "Write a reason with 5 characters or more.")
    .max(500),
});

export const postingIdSchema = z.object({
  postingId: z.string().trim().min(1),
});

export const postingListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: postingStatusSchema.optional(),
});

export type PostingFormPayload = z.infer<typeof postingFormSchema>;
export type ClosePostingPayload = z.infer<typeof closePostingSchema>;
export type PostingListQuery = z.infer<typeof postingListQuerySchema>;
