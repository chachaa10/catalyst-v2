import { z } from "zod";

import {
  applicationStatuses,
  interviewModes,
  offerStatuses,
  reasonMaxLength,
  reasonMinLength,
} from "./domain/application-policy";

export const applicationStatusSchema = z.enum(applicationStatuses);
export const offerStatusSchema = z.enum(offerStatuses);
export const interviewModeSchema = z.enum(interviewModes);

/** The student records consent on the form before the files reach the company. */
export const applySchema = z.object({
  consent: z.literal(true, "Record the consent before you apply."),
  endorsementDocumentId: z
    .string()
    .trim()
    .min(1, "Attach the endorsement letter."),
  postingId: z.string().trim().min(1),
  resumeDocumentId: z.string().trim().min(1, "Attach the resume."),
});

export const withdrawApplicationSchema = z.object({
  applicationId: z.string().trim().min(1),
  reason: z.string().trim().max(reasonMaxLength).optional(),
});

export const reviewApplicationSchema = z.object({
  applicationId: z.string().trim().min(1),
  note: z.string().trim().max(reasonMaxLength).optional(),
  status: applicationStatusSchema,
});

export const scheduleInterviewSchema = z.object({
  applicationId: z.string().trim().min(1),
  mode: interviewModeSchema,
  notes: z.string().trim().max(reasonMaxLength).optional(),
  scheduledAt: z.string().trim().min(1, "Enter the interview time."),
});

export const sendOfferSchema = z.object({
  applicationId: z.string().trim().min(1),
  responseDeadline: z.string().trim().min(1, "Enter the response deadline."),
});

export const withdrawOfferSchema = z.object({
  offerId: z.string().trim().min(1),
  reason: z
    .string()
    .trim()
    .min(
      reasonMinLength,
      `Write a reason with ${reasonMinLength} characters or more.`
    )
    .max(reasonMaxLength),
});

export const respondOfferSchema = z.object({
  offerId: z.string().trim().min(1),
  response: z.enum(["accept", "decline"]),
});

/** The sweep reads a cutoff time. A test fixes the clock with it. */
export const expireOffersSchema = z.object({
  now: z.string().trim().min(1).optional(),
});

export const applicationListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: applicationStatusSchema.optional(),
});

export type ApplyPayload = z.infer<typeof applySchema>;
export type ReviewApplicationPayload = z.infer<typeof reviewApplicationSchema>;
export type ScheduleInterviewPayload = z.infer<typeof scheduleInterviewSchema>;
export type SendOfferPayload = z.infer<typeof sendOfferSchema>;
export type WithdrawOfferPayload = z.infer<typeof withdrawOfferSchema>;
export type RespondOfferPayload = z.infer<typeof respondOfferSchema>;
export type ApplicationListQuery = z.infer<typeof applicationListQuerySchema>;
export type ExpireOffersPayload = z.infer<typeof expireOffersSchema>;
