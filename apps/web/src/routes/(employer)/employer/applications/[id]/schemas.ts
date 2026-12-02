import { interviewModeSchema } from "@catalyst-v2/core/applications/contract";
import { z } from "zod";

/** The answer forms. Dates stay as Manila wall-clock strings until the action. */
export const reviewDraftSchema = z.object({
  applicationId: z.string().min(1),
  note: z.string().trim().max(500),
  status: z.enum(["under_review", "shortlisted", "interview", "rejected"]),
});

export const interviewDraftSchema = z.object({
  mode: interviewModeSchema,
  notes: z.string().trim().max(500),
  scheduledAt: z.string().min(1, "Enter the interview date and time."),
});

export const offerDraftSchema = z.object({
  applicationId: z.string().min(1),
  responseDeadline: z.string().min(1, "Pick the answer deadline."),
});

export const withdrawDraftSchema = z.object({
  offerId: z.string().min(1),
  reason: z.string().trim().min(1, "Enter the reason.").max(500),
});
