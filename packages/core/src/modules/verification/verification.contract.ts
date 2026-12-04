import { z } from "zod";

import {
  recruitmentDecisions,
  recruitmentEvidenceLimit,
  recruitmentReasonMaxLength,
  recruitmentReasonMinLength,
  recruitmentReviewKinds,
  recruitmentSubmissionStatuses,
} from "./domain/recruitment-review";

export const verificationStatusSchema = z.enum([
  "draft",
  "submitted",
  "approved",
  "rejected",
  "closed_unapproved",
]);

export const caseListQuerySchema = z.object({
  search: z.string().max(120).default(""),
  status: verificationStatusSchema.optional(),
});

export const assignCaseSchema = z.object({
  auditorId: z.string().min(1),
  caseId: z.string().min(1),
});

export const reassignCaseSchema = z.object({
  auditorId: z.string().min(1),
  caseId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export const reopenCaseSchema = z.object({
  caseId: z.string().min(1),
  reason: z.string().min(1).max(2000),
});

export type CaseListQuery = z.infer<typeof caseListQuerySchema>;

export type AssignCaseInput = z.infer<typeof assignCaseSchema>;

export type ReassignCaseInput = z.infer<typeof reassignCaseSchema>;

export type ReopenCaseInput = z.infer<typeof reopenCaseSchema>;

export const recruitmentReviewKindSchema = z.enum(recruitmentReviewKinds);

export const recruitmentSubmissionStatusSchema = z.enum(
  recruitmentSubmissionStatuses
);

export const recruitmentDecisionSchema = z.enum(recruitmentDecisions);

const documentIdsSchema = z
  .array(z.string().trim().min(1))
  .min(1, "Attach at least one evidence file.")
  .max(recruitmentEvidenceLimit);

export const submitCompanyRegistrationSchema = z.object({
  companyName: z.string().trim().max(200).optional(),
  documentIds: documentIdsSchema,
  registrationNumber: z.string().trim().max(80).optional(),
});

export const submitRepresentativeEvidenceSchema = z.object({
  documentIds: documentIdsSchema,
});

export const claimReviewRequestSchema = z.object({
  requestId: z.string().trim().min(1),
});

export const assignReviewRequestSchema = z.object({
  auditorId: z.string().trim().min(1),
  requestId: z.string().trim().min(1),
});

export const decideReviewRequestSchema = z.object({
  decision: recruitmentDecisionSchema,
  decisionItem: z.string().trim().max(80).optional(),
  expectedRevision: z.coerce.number().int().positive(),
  reason: z
    .string()
    .trim()
    .min(recruitmentReasonMinLength)
    .max(recruitmentReasonMaxLength),
  requestId: z.string().trim().min(1),
});

export const declareReviewConflictSchema = z.object({
  requestId: z.string().trim().min(1),
});

export const reviewRequestQuerySchema = z.object({
  openOnly: z.coerce.boolean().default(true),
});

export type SubmitCompanyRegistrationPayload = z.infer<
  typeof submitCompanyRegistrationSchema
>;

export type SubmitRepresentativeEvidencePayload = z.infer<
  typeof submitRepresentativeEvidenceSchema
>;

export type AssignReviewRequestPayload = z.infer<
  typeof assignReviewRequestSchema
>;

export type DecideReviewRequestPayload = z.infer<
  typeof decideReviewRequestSchema
>;

export type ReviewRequestQuery = z.infer<typeof reviewRequestQuerySchema>;
