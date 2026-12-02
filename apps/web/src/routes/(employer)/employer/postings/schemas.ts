import {
  postingDescriptionMinLength,
  postingSlotLimit,
  postingTitleMinLength,
} from "@catalyst-v2/core/internships";
import { z } from "zod";

/**
 * The browser form uses Manila wall-clock strings for dates. The action turns
 * those into ISO instants and runs the core posting schema before the write.
 */
export const postingDraftSchema = z.object({
  applicationDeadline: z.string().min(1, "Enter the deadline."),
  conditions: z.string().max(2000),
  description: z
    .string()
    .trim()
    .min(
      postingDescriptionMinLength,
      `Use ${postingDescriptionMinLength} characters or more.`
    )
    .max(4000),
  endsAt: z.string().min(1, "Enter the end date."),
  location: z.string().trim().min(1, "Enter the work location.").max(160),
  programId: z.string().min(1, "Choose the program."),
  slots: z
    .string()
    .refine(
      (value) =>
        Number.isInteger(Number(value)) &&
        Number(value) >= 1 &&
        Number(value) <= postingSlotLimit,
      "Enter one slot or more."
    ),
  startsAt: z.string().min(1, "Enter the start date."),
  title: z
    .string()
    .trim()
    .min(
      postingTitleMinLength,
      `Use ${postingTitleMinLength} characters or more.`
    )
    .max(140),
  workMode: z.enum(["onsite", "remote", "hybrid"]),
});

export const closePostingDraftSchema = z.object({
  postingId: z.string().min(1),
  reason: z
    .string()
    .trim()
    .min(5, "Write a reason with 5 characters or more.")
    .max(500),
});
